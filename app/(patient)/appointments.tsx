import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Calendar, MessageCircle, Phone, Smartphone, Video } from 'lucide-react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Avatar, Badge, Button } from '@/components/ui';
import { BigTitle, Chips, EmptyState, Panel, Screen } from '@/components/layout';
import { colors } from '@/theme/colors';
import { formatMoney, isProviderAbsent, providerAbsentLabel, typeLabel } from '@/utils/format';
import { getCountry, type CountryConfig } from '@/config/countries';
import { useAuth } from '@/contexts/AuthContext';
import { supabaseConfigured } from '@/lib/supabase';
import { MobileMoneyModal } from '@/components/MobileMoneyModal';
import { useAsync } from '@/hooks/useAsync';
import {
  getPastConsultations,
  getUpcomingConsultations,
  payExistingConsultation,
} from '@/services/patientApi';
import {
  cancelScheduledConsultation,
  buildCancellationMessage,
  getCancellationCreditPreview,
} from '@/services/consultationCancel';
import { PaymentConfirmationError, reconcilePendingPayments } from '@/services/paymentAttempt';
import { listPendingAttempts } from '@/services/pendingPaymentAttempt';
import { createOpenPaymentWidget, paymentWidgetPreflight } from '@/services/paymentWidget';
import { createBusyLock } from '@/utils/busyLock';
import { canPayNow } from '@/utils/canPayNow';
import { canPatientCancel } from '@/utils/canPatientCancel';
import { showDismissedPaymentPrompt } from '@/utils/paymentPrompts';
import { supportCaseNotifier } from '@/utils/supportCaseNotice';
import type { Consultation, ConsultationStatus } from '@/types';
import { useLanguage, useT } from '@/i18n';

const statusBadge: Record<ConsultationStatus, { label: string; tone: 'green' | 'amber' | 'slate' }> = {
  confirmed: { label: 'Confirmée', tone: 'green' },
  pending: { label: 'En attente', tone: 'amber' },
  in_progress: { label: 'En cours', tone: 'green' },
  completed: { label: 'Terminée', tone: 'slate' },
  cancelled: { label: 'Annulée', tone: 'slate' },
};

function Row({
  c,
  joinable,
  country,
  onPay,
  paying,
  canPay,
  canCancel,
  onCancel,
  cancelling,
  supportRef,
}: {
  c: Consultation;
  joinable: boolean;
  country: CountryConfig;
  onPay: (c: Consultation) => void;
  paying: boolean;
  canPay: boolean;
  canCancel: boolean;
  onCancel: (c: Consultation) => void;
  cancelling: boolean;
  /** `txnRef` d'un paiement reçu dont la consultation n'a pas pu être confirmée (cas support). */
  supportRef?: string;
}) {
  const t = useT();
  // `pending_payment` : réservée mais pas payée → jamais présentée comme confirmée ni rejoignable.
  const sb = c.awaitingPayment ? { label: 'Paiement en attente', tone: 'amber' as const } : statusBadge[c.status];
  // Médecin absent ([MOB-1611-1]) : annulée par le serveur, patient remboursé en avoir (libellé du guide).
  const TypeIcon = c.type === 'chat' ? MessageCircle : c.type === 'phone' ? Phone : Video;
  const badgeLabel = isProviderAbsent(c.status, c.cancelReason) ? providerAbsentLabel() : t(sb.label);
  const when = [c.dateLabel, `${c.durationMin} ${t('min')}`].join(' · ');
  return (
    <Panel className="mb-3">
      <View className="flex-row items-center">
        <Avatar initials={c.doctor.initials} uri={c.doctor.avatarUrl} size={56} />
        <View className="flex-1 ml-3">
          <Text className="font-sans-extrabold text-ink" style={{ fontSize: 16.5 }}>
            Dr. {c.doctor.firstName} {c.doctor.lastName}
          </Text>
          <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13.5 }}>
            {c.doctor.specialty}
            {c.childFirstName ? ` · ${t('Pour : {name}', { name: c.childFirstName })}` : ''}
          </Text>
        </View>
      </View>
      {/* Statut (et mention « remboursé en avoir ») sous l'identité, jamais tassés dans la colonne du nom. */}
      <View className="flex-row flex-wrap items-center mt-3">
        <Badge label={badgeLabel} tone={sb.tone} />
      </View>
      <Panel tint={c.awaitingPayment ? 'warning' : 'soft'} className="mt-3 flex-row items-center" style={{ borderRadius: 18, padding: 12 }}>
        <TypeIcon color={c.awaitingPayment ? '#8A4B08' : colors.primary} size={19} />
        <View className="flex-1 ml-2.5">
          <Text className="font-sans-bold text-ink" style={{ fontSize: 14.5 }}>{when}</Text>
          <Text className="font-sans-medium text-muted" style={{ fontSize: 13 }}>{typeLabel(c.type)} · {formatMoney(c.fee, country)}</Text>
        </View>
      </Panel>
      {supportRef && (
        <Text className="font-sans-bold text-xs mt-3" style={{ color: '#8A4B08' }}>
          {t('Paiement reçu, contacte le support')} ({t('réf.')} {supportRef})
        </Text>
      )}
      {canPay && (
        <Button label={t('Payer maintenant')} icon={Smartphone} className="mt-3" loading={paying} disabled={paying} onPress={() => onPay(c)} />
      )}
      {joinable && c.status !== 'pending' && !c.awaitingPayment && (
        <Button label={t('Rejoindre la consultation')} icon={Video} className="mt-3" onPress={() => router.push(`/call/${c.roomId ?? c.id}`)} />
      )}
      {canCancel && (
        <Button label={t('Annuler la consultation')} variant="ghost" small className="mt-1.5" loading={cancelling} disabled={cancelling} onPress={() => onCancel(c)} />
      )}
    </Panel>
  );
}

export default function Appointments() {
  const t = useT();
  const { code: lang } = useLanguage();
  const { user } = useAuth();
  const uid = user?.id ?? 'patient-1';
  const country = getCountry(user?.countryCode ?? 'CD');
  // `?tab=past|upcoming` : l'accueil ouvre directement l'onglet voulu (les ouvertures suivantes réappliquent le paramètre).
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<'upcoming' | 'past'>(params.tab === 'past' ? 'past' : 'upcoming');
  useEffect(() => {
    if (params.tab === 'past' || params.tab === 'upcoming') setTab(params.tab);
  }, [params.tab]);
  const up = useAsync(() => getUpcomingConsultations(uid), [uid, lang]);
  const pastReq = useAsync(() => getPastConsultations(uid), [uid, lang]);
  const data = (tab === 'upcoming' ? up.data : pastReq.data) ?? [];

  // Tentatives de paiement mémorisées (AsyncStorage) : débit possible sans confirmation reçue.
  // Filtrées par utilisateur : rien n'est effacé à la déconnexion, on ne voit que celles du compte courant.
  const attempts = useAsync(() => (user?.id ? listPendingAttempts(user.id) : Promise.resolve([])), [user?.id]);
  const attemptIds = new Set((attempts.data ?? []).map((a) => a.consultationId));

  // Cas support (payé mais consultation expirée / annulée) : ligne persistante sur la carte concernée.
  const [supportRefs, setSupportRefs] = useState<Record<string, string>>({});

  // Au retour sur l'écran : rejoue `confirm` pour un paiement resté non confirmé (même txnRef / payRef), puis
  // relit la base (après un paiement, `scheduled`/`paid` viennent du serveur).
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        const supportCases = await reconcilePendingPayments();
        if (!active) return;
        setSupportRefs(supportCaseNotifier.byConsultation(supportCases));
        // Alerte : UNE fois par txnRef et par session (la ligne de la carte, elle, reste affichée).
        const fresh = supportCaseNotifier.takeNew(supportCases);
        if (fresh.length > 0) {
          Alert.alert(
            t('Paiement en cours de confirmation'),
            `${t('Paiement reçu mais consultation non confirmée : contacte le support avec la référence')} ${fresh
              .map((c) => c.txnRef)
              .join(', ')}`,
          );
        }
        if (!active) return;
        await Promise.all([up.refresh(), pastReq.refresh(), attempts.refresh()]);
      })();
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const { user: payer } = useAuth();
  const payLock = useRef(createBusyLock()).current; // verrou synchrone : un double appui ne lance qu'un paiement
  const [payingId, setPayingId] = useState<string | null>(null);
  const [mmConsultation, setMmConsultation] = useState<Consultation | null>(null);

  const pay = async (c: Consultation, override: boolean) => {
    const check = paymentWidgetPreflight(c.currency);
    if (!check.ok) {
      Alert.alert(t('Paiement indisponible.'), t("Le paiement n'est pas disponible pour le moment. Réessaie plus tard."));
      return;
    }
    try {
      const result = await payExistingConsultation(
        c.id,
        createOpenPaymentWidget({
          amount: c.fee,
          currency: c.currency!,
          customerId: payer?.id ?? '',
          customerName: payer ? `${payer.firstName} ${payer.lastName}` : '',
          customerEmail: payer?.email ?? '',
          payItemName: t('Consultation'),
        }),
        { override },
      );
      if (result.status === 'cancelled') {
        Alert.alert(
          t('Paiement non effectué'),
          t('Ta consultation est réservée mais en attente de paiement. Tu peux payer plus tard depuis Mes consultations.'),
        );
      } else if (result.status === 'dismissed') {
        showDismissedPaymentPrompt(c.id, result.reason, t);
      } else if (result.status === 'verifying') {
        const message = t('Paiement en cours de vérification, ne repaie pas. Réessaie dans quelques minutes.');
        if (result.canOverride) {
          // Plus de 15 min : reprise possible mais explicite (le serveur libère alors le créneau).
          Alert.alert(t('Paiement en cours de confirmation'), message, [
            { text: t('Annuler'), style: 'cancel' },
            { text: t('Payer quand même'), style: 'destructive', onPress: () => void payLock.run(() => pay(c, true)) },
          ]);
        } else {
          Alert.alert(t('Paiement en cours de confirmation'), message);
        }
      }
    } catch (e: any) {
      Alert.alert(
        e instanceof PaymentConfirmationError ? t('Paiement en cours de confirmation') : t('Paiement non démarré'),
        e?.message ?? t('Réessayez plus tard.'),
      );
    } finally {
      await Promise.all([up.refresh(), pastReq.refresh(), attempts.refresh()]);
    }
  };

  const onPay = (c: Consultation) => {
    if (supabaseConfigured && c.currency === 'CDF') {
      setMmConsultation(c);
      return;
    }
    void payLock.run(async () => {
      setPayingId(c.id);
      try {
        await pay(c, false);
      } finally {
        setPayingId(null);
      }
    });
  };

  const cancelLock = useRef(createBusyLock()).current; // verrou synchrone : un double appui ne lance qu'une annulation
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const refreshAll = () => Promise.all([up.refresh(), pastReq.refresh()]);

  const confirmCancel = (c: Consultation, message: string) =>
    new Promise<boolean>((resolve) => {
      Alert.alert(
        t('Annuler la consultation'),
        message,
        [
          { text: t('Garder'), style: 'cancel', onPress: () => resolve(false) },
          { text: t('Annuler la consultation'), style: 'destructive', onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      );
    });

  const onCancel = (c: Consultation) => {
    void cancelLock.run(async () => {
      setCancellingId(c.id);
      try {
        const preview = await getCancellationCreditPreview(c.id);
        if (!(await confirmCancel(c, buildCancellationMessage(preview)))) return;
        try {
          await cancelScheduledConsultation(c.id);
          Alert.alert(t('Consultation annulée'));
        } catch (e: any) {
          Alert.alert(t('Annulation impossible'), e?.message ?? t('Réessayez plus tard.'));
        } finally {
          await refreshAll();
        }
      } finally {
        setCancellingId(null);
      }
    });
  };

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([up.refresh(), pastReq.refresh()]);
    setRefreshing(false);
  };

  return (
    <Screen tabs refreshing={refreshing} onRefresh={onRefresh}>
      <BigTitle text={t('Mes consultations')} />
      <Chips
        items={[
          { key: 'upcoming', label: t('À venir') },
          { key: 'past', label: t('Passées') },
        ]}
        value={tab}
        onChange={setTab}
      />
      {data.map((c) => (
        <Row
          key={c.id}
          c={c}
          joinable={tab === 'upcoming'}
          country={country}
          onPay={onPay}
          paying={payingId === c.id}
          canPay={canPayNow(c, Date.now(), attemptIds.has(c.id))}
          canCancel={tab === 'upcoming' && canPatientCancel(c, Date.now())}
          onCancel={onCancel}
          cancelling={cancellingId === c.id}
          supportRef={supportRefs[c.id]}
        />
      ))}
      {data.length === 0 && (
        <EmptyState icon={Calendar} title={tab === 'upcoming' ? t('Aucune consultation à venir.') : t('Aucune consultation passée.')}>
          {tab === 'upcoming' ? <Button label={t('Trouver un praticien')} arrow onPress={() => router.push('/(patient)/doctors')} /> : null}
        </EmptyState>
      )}

      <MobileMoneyModal
        visible={mmConsultation !== null}
        target={mmConsultation ? { kind: 'consultation', consultationId: mmConsultation.id } : null}
        userPhone={payer?.phone}
        amountLabel={mmConsultation ? formatMoney(mmConsultation.fee, country) : undefined}
        onClose={() => setMmConsultation(null)}
        onPaid={async () => {
          setMmConsultation(null);
          await Promise.all([up.refresh(), pastReq.refresh(), attempts.refresh()]);
        }}
        onSwitchToCard={() => {
          const c = mmConsultation;
          setMmConsultation(null);
          if (!c) return;
          void payLock.run(async () => {
            setPayingId(c.id);
            try {
              await pay(c, false);
            } finally {
              setPayingId(null);
            }
          });
        }}
      />
    </Screen>
  );
}
