import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { FolderHeart, Stethoscope, Wallet, Calendar, Video, CalendarPlus, ChevronDown, ChevronUp } from 'lucide-react-native';
import { Avatar, Badge, Button } from '@/components/ui';
import { BigTitle, FilledCard, Panel, QuickActions, Screen, SectionHeader } from '@/components/layout';
import { DoctorGrid, DoctorTile } from '@/components/DoctorCard';
import { NotificationBell } from '@/components/NotificationBell';
import { colors } from '@/theme/colors';
import { useAuth } from '@/contexts/AuthContext';
import { greetingName } from '@/utils/identityNames';
import { useAsync } from '@/hooks/useAsync';
import { useAvatarUri } from '@/hooks/useAvatarUri';
import { getDoctors, getUpcomingConsultations, getPastConsultations } from '@/services/patientApi';
import { useLanguage, useT } from '@/i18n';
import { clockTime, joinButtonState } from '@/utils/nextConsultation';
import { formatMoney } from '@/utils/format';
import { getCountry } from '@/config/countries';

const quick = [
  { icon: Stethoscope, label: 'Praticien', href: '/(patient)/doctors' as const },
  { icon: FolderHeart, label: 'Dossiers', href: '/records' as const },
  { icon: Wallet, label: 'Wallet', href: '/(patient)/wallet' as const },
  { icon: Calendar, label: 'RDV', href: '/(patient)/appointments' as const },
];

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row justify-between py-1">
      <Text className="font-sans text-white/70 text-sm">{label}</Text>
      <Text className="font-sans-semibold text-white text-sm flex-1 text-right ml-3">{value}</Text>
    </View>
  );
}

export default function PatientDashboard() {
  const t = useT();
  const { code: lang } = useLanguage();
  const { user } = useAuth();
  const avatarUri = useAvatarUri(user);
  const uid = user?.id ?? 'patient-1';
  const up = useAsync(() => getUpcomingConsultations(uid), [uid, lang]);
  const pastReq = useAsync(() => getPastConsultations(uid), [uid, lang]);
  // Deux praticiens proposés sous la prochaine consultation ; une lecture en échec laisse le bouton de recherche.
  const doctorsReq = useAsync(() => getDoctors({ signedIn: !!user }), [!!user]);
  const recommended = (doctorsReq.data ?? []).slice(0, 2);
  const country = getCountry(user?.countryCode ?? 'CD');
  const { data: upcoming, loading: upLoading } = up;
  const { data: past } = pastReq;

  // Retour sur l'accueil (ex. après une annulation) : relit les consultations. Le premier focus est déjà couvert
  // par le chargement initial de useAsync.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void Promise.all([up.refresh(), pastReq.refresh()]);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  // Bouton « Rejoindre » grisé avant l'heure prévue (même règle que le prestataire et le serveur).
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([up.refresh(), pastReq.refresh(), doctorsReq.refresh()]);
    setRefreshing(false);
  };

  const upList = upcoming ?? [];
  const pastList = past ?? [];
  // Une consultation `pending_payment` n'est pas confirmée : elle ne peut pas être « la prochaine » à rejoindre.
  const next = upList.find((c) => !c.awaitingPayment);

  const join = next
    ? joinButtonState({ rawStatus: next.status === 'in_progress' ? 'in_progress' : 'scheduled', scheduledAt: next.date }, now)
    : null;
  const joinEnabled = join?.enabled ?? false;
  const statusLabel = next?.status === 'in_progress' ? t('En cours') : t('Confirmée');

  const greeting = user ? greetingName(user) : '';
  const initials =
    `${(user?.firstName ?? '').charAt(0)}${(user?.lastName ?? '').charAt(0)}`.toUpperCase() || 'VD';

  return (
    <Screen tabs refreshing={refreshing} onRefresh={onRefresh}>
      <View className="flex-row items-center justify-between mb-5">
        <Pressable onPress={() => router.push('/(patient)/profile')} accessibilityRole="button" accessibilityLabel={t('Profil')}>
          <Avatar initials={initials} uri={avatarUri} size={54} />
        </Pressable>
        <NotificationBell />
      </View>
      <BigTitle text={greeting ? t('Bonjour {name}', { name: greeting }) : t('Bienvenue')} />

      {/* Prochaine consultation */}
      {upLoading ? (
        <FilledCard>
          <View className="items-center justify-center" style={{ minHeight: 150 }}>
            <ActivityIndicator color={colors.white} />
          </View>
        </FilledCard>
      ) : next ? (
        <FilledCard>
          <View className="flex-row items-center justify-between">
            <View className="rounded-full px-3 py-1.5" style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}>
              <Text className="font-sans-extrabold text-white text-xs">{t('Prochaine consultation')}</Text>
            </View>
            <Text className="font-sans-semibold text-white/80 text-xs ml-2">{statusLabel}</Text>
          </View>
          <View className="flex-row items-center my-4">
            <Avatar initials={next.doctor.initials} uri={next.doctor.avatarUrl} size={58} />
            <View className="flex-1 ml-3">
              <Text className="font-sans-extrabold text-white" style={{ fontSize: 20, lineHeight: 25 }}>
                Dr. {next.doctor.firstName} {next.doctor.lastName}
              </Text>
              <Text className="font-sans-medium text-white/80 mt-0.5" style={{ fontSize: 14 }}>{next.dateLabel} · {t('Vidéo')}</Text>
            </View>
          </View>
          <Button
            label={t('Rejoindre la consultation')}
            variant="white"
            icon={Video}
            disabled={!joinEnabled}
            onPress={() => router.push(`/call/${next.roomId ?? next.id}`)}
          />
          {join && !join.enabled ? (
            <Text className="font-sans-semibold text-white/90 text-xs text-center mt-2.5">
              {t('Disponible à {time}', { time: clockTime(join.opensAt) })}
            </Text>
          ) : null}
          <Pressable
            onPress={() => setDetailsOpen((v) => !v)}
            className="flex-row items-center justify-center pt-4"
            hitSlop={8}
            accessibilityRole="button"
            accessibilityState={{ expanded: detailsOpen }}
          >
            <Text className="font-sans-bold text-white text-sm mr-1">
              {detailsOpen ? t('Masquer les détails') : t('Voir les détails')}
            </Text>
            {detailsOpen ? <ChevronUp color={colors.white} size={16} /> : <ChevronDown color={colors.white} size={16} />}
          </Pressable>
          {detailsOpen ? (
            <View className="mt-3 p-4" style={{ borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)' }}>
              <DetailRow label={t('Praticien')} value={`Dr. ${next.doctor.firstName} ${next.doctor.lastName}`} />
              {next.doctor.specialty ? <DetailRow label={t('Spécialité')} value={next.doctor.specialty} /> : null}
              <DetailRow label={t('Date et heure')} value={next.dateLabel} />
              <DetailRow label={t('Durée')} value={`${next.durationMin} ${t('min')}`} />
              <DetailRow label={t('Statut')} value={statusLabel} />
              {next.fee > 0 ? <DetailRow label={t('Tarif')} value={formatMoney(next.fee)} /> : null}
            </View>
          ) : null}
        </FilledCard>
      ) : (
        <FilledCard>
          <CalendarPlus color={colors.white} size={30} />
          <Text className="font-sans-extrabold text-white mt-3" style={{ fontSize: 20 }}>{t('Aucune consultation à venir')}</Text>
          <Text className="font-sans text-white/80 mt-1 mb-4" style={{ fontSize: 14.5, lineHeight: 21 }}>
            {t('Trouve un praticien et prends rendez-vous en quelques minutes.')}
          </Text>
          <Button label={t('Prendre rendez-vous')} variant="white" onPress={() => router.push('/(patient)/doctors')} />
        </FilledCard>
      )}

      {/* Accès rapides */}
      <QuickActions
        className="mt-4"
        columns={4}
        items={quick.map((q) => ({ key: q.label, icon: q.icon, label: t(q.label), onPress: () => router.push(q.href) }))}
      />

      {/* Praticiens recommandés */}
      <SectionHeader title={t('Réserver une consultation')} action={t('Voir tout')} onAction={() => router.push('/(patient)/doctors')} />
      {recommended.length > 0 ? (
        <DoctorGrid>
          {recommended.map((d) => (
            <DoctorTile key={d.id} doctor={d} country={country} signedIn={!!user} onPress={() => router.push(`/doctor/${d.id}`)} />
          ))}
        </DoctorGrid>
      ) : (
        <Button label={t('Trouver un praticien')} variant="outline" onPress={() => router.push('/(patient)/doctors')} />
      )}

      {/* Compteurs */}
      <View className="flex-row mt-3" style={{ gap: 12 }}>
        {[
          { n: upList.filter((c) => !c.awaitingPayment).length, l: t('À venir'), s: t('consultations'), href: '/(patient)/appointments?tab=upcoming' },
          { n: pastList.length, l: t('Consultations'), s: t('au total'), href: '/(patient)/appointments?tab=past' },
        ].map((x) => (
          <Panel key={x.href} style={{ flex: 1 }} onPress={() => router.push(x.href as never)}>
            <Text className="font-sans-extrabold text-ink" style={{ fontSize: 28, letterSpacing: -0.5 }}>{x.n}</Text>
            <Text className="font-sans-bold text-ink" style={{ fontSize: 14 }}>{x.l}</Text>
            <Text className="font-sans text-xs text-muted">{x.s}</Text>
          </Panel>
        ))}
      </View>

      {/* Récentes */}
      <SectionHeader title={t('Récentes')} />
      {pastList.length === 0 ? (
        <Panel>
          <Text className="font-sans text-sm text-muted text-center py-2">{t('Aucune consultation récente.')}</Text>
        </Panel>
      ) : (
        pastList.map((c) => (
          <Panel key={c.id} className="mb-3 flex-row items-center">
            <Avatar initials={c.doctor.initials} uri={c.doctor.avatarUrl} size={52} />
            <View className="flex-1 mx-3">
              <Text className="font-sans-bold text-ink" style={{ fontSize: 16 }}>
                Dr. {c.doctor.firstName} {c.doctor.lastName}
              </Text>
              <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13 }}>{c.doctor.specialty}</Text>
              <Text className="font-sans-semibold text-muted mt-0.5" style={{ fontSize: 12.5 }}>
                {c.dateLabel} · {c.durationMin} {t('min')}
              </Text>
            </View>
            <Badge label={t('Terminée')} tone="slate" />
          </Panel>
        ))
      )}
    </Screen>
  );
}
