import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Video, MapPin, MessageCircle, Phone, CalendarX, Stethoscope } from 'lucide-react-native';
import { Button, Eyebrow, Rating } from '@/components/ui';
import { BackButton, BigTitle, EmptyState, IconTile, Panel, QuickActions, Screen, SectionHeader, TopBar } from '@/components/layout';
import { SlotGrid } from '@/components/SlotGrid';
import { MonthCalendar } from '@/components/MonthCalendar';
import { formatDoctorFee } from '@/utils/format';
import { SignInForPricing } from '@/components/SignInForPricing';
import { getCountry } from '@/config/countries';
import { colors } from '@/theme/colors';
import { shadows } from '@/theme/tones';
import { useAuth } from '@/contexts/AuthContext';
import { supabaseConfigured } from '@/lib/supabase';
import { useAsync } from '@/hooks/useAsync';
import { BookingForSelector } from '@/components/BookingForSelector';
import {
  ChildBookingError,
  childErrorMessage,
  getLatestChildMeasurements,
  listPatientChildren,
  parseMeasurementInput,
  recordChildMeasurement,
  validateMeasurements,
} from '@/services/childrenApi';
import { effectiveBookingFor, measurementsToRecord, resolveBookingTarget, type BookingFor } from '@/utils/bookingFor';
import {
  bookAndPayConsultation,
  bookConsultation,
  getConsultationById,
  getDoctor,
  payExistingConsultation,
  shouldHideCommercialInfo,
  BookingRejectedError,
  SlotUnavailableError,
} from '@/services/patientApi';
import { MobileMoneyModal } from '@/components/MobileMoneyModal';
import { PaymentConfirmationError } from '@/services/paymentAttempt';
import { createOpenPaymentWidget, paymentWidgetPreflight } from '@/services/paymentWidget';
import { createBusyLock } from '@/utils/busyLock';
import { showDismissedPaymentPrompt } from '@/utils/paymentPrompts';
import { getDaySlots, getMonthAvailability } from '@/services/availabilityApi';
import { appLocale } from '@/i18n';
import type { ConsultationType } from '@/types';
import { useT } from '@/i18n';

const types: { key: ConsultationType; icon: typeof Video; label: string }[] = [
  { key: 'video', icon: Video, label: 'Vidéo' },
  { key: 'chat', icon: MessageCircle, label: 'Chat' },
  { key: 'phone', icon: Phone, label: 'Tél.' },
];

const timeLabel = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export default function DoctorProfile() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const signedIn = !!user;
  const country = getCountry(user?.countryCode ?? 'CD');
  const {
    data: doctor,
    loading: doctorLoading,
    error: doctorError,
    reload: reloadDoctor,
  } = useAsync(() => (id ? getDoctor(id, { signedIn }) : Promise.resolve(null)), [id, signedIn]);

  // Visiteur ou tarif null : ni tarif, ni créneaux, et aucune requête de disponibilité.
  const hideCommercial = shouldHideCommercialInfo(doctor?.fee ?? null, signedIn);
  const feeText = doctor ? formatDoctorFee(doctor.fee, doctor.currencyCode, country) : null;

  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [type, setType] = useState<ConsultationType>('video');
  const [booking, setBooking] = useState(false);
  const [mmConsultationId, setMmConsultationId] = useState<string | null>(null);

  // « Pour moi » / « Pour mon enfant » : `child_id` n'est envoyé que pour un enfant.
  const [bookingForRaw, setBookingFor] = useState<BookingFor>('self');
  const [childId, setChildId] = useState<string | null>(null);
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');
  const bookingFor = effectiveBookingFor(bookingForRaw, doctor?.acceptsChildren);
  const childrenReq = useAsync(() => (signedIn ? listPatientChildren() : Promise.resolve([])), [signedIn]);
  const childList = childrenReq.data ?? [];
  useFocusEffect(
    React.useCallback(() => {
      childrenReq.reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );
  const measurementsReq = useAsync(
    () => (bookingFor === 'child' && childId ? getLatestChildMeasurements(childId) : Promise.resolve(null)),
    [bookingFor, childId],
  );
  const knownMeasurements = measurementsReq.data ?? null;
  useEffect(() => {
    // Préremplissage avec les dernières mesures connues (modifiables).
    setWeight(knownMeasurements?.weightKg != null ? String(knownMeasurements.weightKg) : '');
    setHeight(knownMeasurements?.heightCm != null ? String(knownMeasurements.heightCm) : '');
  }, [knownMeasurements, childId]);
  useEffect(() => {
    if (bookingFor === 'child' && !childId && childList.length > 0) setChildId(childList[0].id);
  }, [bookingFor, childId, childList]);

  const {
    data: monthStatus,
    loading: monthLoading,
    error: monthError,
    reload: reloadMonth,
  } = useAsync(
    () => (doctor && !hideCommercial ? getMonthAvailability(doctor.id, year, month, { signedIn }) : Promise.resolve({})),
    [doctor?.id, hideCommercial, signedIn, year, month],
  );

  const {
    data: daySlots,
    loading: dayLoading,
    error: dayError,
    reload: reloadDay,
  } = useAsync(
    () =>
      doctor && !hideCommercial && selectedDate
        ? getDaySlots(doctor.id, new Date(selectedDate + 'T00:00:00'), { signedIn })
        : Promise.resolve([]),
    [doctor?.id, hideCommercial, signedIn, selectedDate],
  );

  const maxDate = new Date(today);
  maxDate.setDate(maxDate.getDate() + 3650); // le vrai horizon vient du statut jour-par-jour

  const activeSlot = (daySlots ?? []).find((s) => timeLabel(s.start) === time) ?? null;

  const bookLock = useRef(createBusyLock()).current; // verrou synchrone anti double appui

  const doBook = async () => {
    if (!doctor || !activeSlot || doctor.fee === null || !doctor.currencyCode || hideCommercial) return;
    // « Pour moi » / « pour mon enfant » : résolu AVANT toute branche de paiement, sinon la réservation Mobile Money
    // (CDF) partirait au nom du parent même quand un enfant est choisi.
    const target = resolveBookingTarget({ bookingFor, childId, providerAcceptsChildren: doctor.acceptsChildren });
    if (!target.ok) {
      Alert.alert(
        t('Réservation impossible'),
        target.reason === 'child_required'
          ? t('Veuillez sélectionner ou ajouter un enfant pour continuer.')
          : childErrorMessage('provider_does_not_accept_children'),
      );
      return;
    }
    // Mesures facultatives : enregistrées (RPC) seulement si elles ont changé, avant la réservation.
    let toRecord: { weightKg: number | null; heightCm: number | null } | null = null;
    if (target.childId) {
      const w = parseMeasurementInput(weight);
      const h = parseMeasurementInput(height);
      if (Number.isNaN(w) || Number.isNaN(h) || validateMeasurements(w, h, { required: false })) {
        Alert.alert(t('Réservation impossible'), childErrorMessage('measurement_out_of_range'));
        return;
      }
      toRecord = measurementsToRecord({ weightKg: w, heightCm: h }, knownMeasurements);
    }
    if (supabaseConfigured && doctor.currencyCode === 'CDF') {
      setBooking(true);
      try {
        if (target.childId && toRecord) {
          try {
            await recordChildMeasurement(target.childId, toRecord.weightKg, toRecord.heightCm, null);
          } catch (mErr) {
            // Les mesures sont facultatives : un échec ne bloque pas la réservation.
            console.warn('[enfants] mesure non enregistrée', (mErr as { code?: unknown } | null)?.code ?? 'inconnue');
          }
        }
        const created = await bookConsultation({
          patientId: user?.id ?? 'patient-1',
          doctorId: doctor.id,
          scheduledAt: activeSlot.start.toISOString(),
          duration: Math.round((activeSlot.end.getTime() - activeSlot.start.getTime()) / 60000),
          type,
          fee: doctor.fee,
          currencyCode: doctor.currencyCode,
          childId: target.childId,
        });
        setMmConsultationId(created.id);
      } catch (e: any) {
        if (e instanceof SlotUnavailableError) {
          Alert.alert(t('Créneau indisponible'), e.message);
          setTime(null);
          reloadDay();
          reloadMonth();
        } else {
          Alert.alert(t('Erreur'), e?.message ?? t('Impossible de réserver ce créneau.'));
        }
      } finally {
        setBooking(false);
      }
      return;
    }
    // Widget non configuré OU devise inconnue : on ne crée pas de consultation impayable (avant l'insert).
    if (supabaseConfigured && !paymentWidgetPreflight(doctor.currencyCode).ok) {
      Alert.alert(t('Paiement indisponible.'), t("Le paiement n'est pas disponible pour le moment. Réessaie plus tard."));
      return;
    }
    setBooking(true);
    try {
      if (target.childId && toRecord) {
        try {
          await recordChildMeasurement(target.childId, toRecord.weightKg, toRecord.heightCm, null);
        } catch (mErr) {
          // Les mesures sont facultatives : un échec ne bloque pas la réservation.
          console.warn('[enfants] mesure non enregistrée', (mErr as { code?: unknown } | null)?.code ?? 'inconnue');
        }
      }
      // insert pending_payment → register-payment-attempt → widget → confirm-consultation-payment
      const result = await bookAndPayConsultation(
        {
          patientId: user?.id ?? 'patient-1',
          doctorId: doctor.id,
          scheduledAt: activeSlot.start.toISOString(),
          duration: Math.round((activeSlot.end.getTime() - activeSlot.start.getTime()) / 60000),
          type,
          fee: doctor.fee,
          currencyCode: doctor.currencyCode,
          childId: target.childId,
        },
        createOpenPaymentWidget({
          amount: doctor.fee,
          currency: doctor.currencyCode,
          customerId: user?.id ?? '',
          customerName: user ? `${user.firstName} ${user.lastName}` : '',
          customerEmail: user?.email ?? '',
          payItemName: t('Consultation'),
        }),
      );
      if (result.payment === 'confirmed') {
        // Le statut affiché vient de la base (relue), jamais d'un état local.
        const reread = await getConsultationById(result.id).catch(() => null);
        if (reread && reread.awaitingPayment) {
          Alert.alert(t('Paiement en cours de confirmation'), t("Ton paiement est en cours de confirmation. Vérifie tes rendez-vous dans quelques instants."));
        }
      } else if (result.payment === 'dismissed') {
        // Issue inconnue (écran quitté…) : pas de « non effectué », tentative conservée.
        showDismissedPaymentPrompt(result.id, result.reason, t);
      } else {
        Alert.alert(
          t('Paiement non effectué'),
          t('Ta consultation est réservée mais en attente de paiement. Tu peux payer plus tard depuis Mes consultations.'),
        );
      }
      router.replace('/(patient)/appointments');
    } catch (e: any) {
      if (e instanceof SlotUnavailableError) {
        Alert.alert(t('Créneau indisponible'), e.message);
        setTime(null);
        reloadDay();
        reloadMonth();
      } else if (e instanceof PaymentConfirmationError) {
        Alert.alert(t('Paiement en cours de confirmation'), e.message);
        router.replace('/(patient)/appointments');
      } else if (e?.consultationId) {
        // Consultation créée mais paiement non démarré : elle reste `pending_payment`.
        Alert.alert(t('Paiement non démarré'), e.message);
        router.replace('/(patient)/appointments');
      } else {
        Alert.alert(
          t('Réservation impossible'),
          e instanceof ChildBookingError || e instanceof BookingRejectedError ? e.message : childErrorMessage(e),
        );
      }
    } finally {
      setBooking(false);
    }
  };

  const onBook = () => {
    void bookLock.run(doBook);
  };

  if (doctorLoading || !doctor) {
    return (
      <Screen header={<TopBar title={t('Profil du praticien')} />} contentStyle={{ justifyContent: 'center' }}>
        {doctorLoading ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <EmptyState icon={Stethoscope} title={doctorError ?? t("Ce praticien n'est plus réservable.")}>
            {doctorError ? <Button label={t('Réessayer')} variant="outline" onPress={reloadDoctor} /> : null}
          </EmptyState>
        )}
      </Screen>
    );
  }

  const noSlots = (label: string) => (
    <Panel className="flex-row items-center mb-4">
      <IconTile icon={CalendarX} />
      <Text className="flex-1 font-sans-bold text-ink ml-3">{label}</Text>
    </Panel>
  );
  const retry = (label: string, onPress: () => void) => (
    <Panel tint="warning" className="mb-4">
      <Text className="font-sans-semibold text-sm text-center mb-3" style={{ color: '#8A3A0C' }}>{label}</Text>
      <Button label={t('Réessayer')} variant="outline" small onPress={onPress} />
    </Panel>
  );

  return (
    <Screen form header={<View className="flex-row"><BackButton /></View>}>
      <View className="flex-row items-end mb-6">
        <View className="flex-1 pr-3 pb-2">
          <Eyebrow>{t(doctor.specialty)}</Eyebrow>
          <BigTitle light={`Dr. ${doctor.firstName}`} bold={doctor.lastName} size={33} className="mt-3" />
          <View className="flex-row items-center mt-2.5">
            <MapPin color={colors.muted} size={17} />
            <Text className="font-sans-medium text-muted ml-1.5" style={{ fontSize: 14.5 }}>{doctor.city}</Text>
          </View>
          <View className="mt-2.5">
            <Rating value={doctor.rating} suffix={`· ${doctor.reviewsCount} ${t('avis')}`} />
          </View>
        </View>
        <DoctorPortrait uri={doctor.avatarUrl} initials={doctor.initials} />
      </View>

      <View className="flex-row mb-2" style={{ gap: 10 }}>
        {[
          { v: `${doctor.yearsOfExperience} ${t('ans')}`, l: t('Expérience') },
          { v: `${doctor.patientsCount}`, l: t('Patients') },
          ...(!hideCommercial && feeText ? [{ v: feeText, l: t('Tarif') }] : []),
        ].map((s) => (
          <Panel key={s.l} className="items-center" style={{ flex: 1, paddingHorizontal: 6 }}>
            <Text className="font-sans-extrabold text-ink" style={{ fontSize: 16.5 }} numberOfLines={1} adjustsFontSizeToFit>{s.v}</Text>
            <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 12.5 }}>{s.l}</Text>
          </Panel>
        ))}
      </View>

      {hideCommercial ? (
        <SignInForPricing signedIn={signedIn} className="mt-3" />
      ) : (
        <>
          <SectionHeader title={t('Choisir un créneau')} />
          {monthError
            ? retry(`${t('Impossible de charger le calendrier.')} ${monthError}`, reloadMonth)
            : !monthLoading && Object.keys(monthStatus ?? {}).length > 0 && Object.values(monthStatus ?? {}).every((s) => s === 'unavailable')
              ? noSlots(t('Aucune disponibilité ce mois-ci'))
              : null}
          <Panel>
            <MonthCalendar
              year={year}
              month={month}
              monthStatus={monthStatus ?? {}}
              selectedDate={selectedDate}
              onSelectDate={(key) => {
                setSelectedDate(key);
                setTime(null);
              }}
              onChangeMonth={(y, m) => {
                setYear(y);
                setMonth(m);
                setSelectedDate(null);
                setTime(null);
              }}
              minDate={today}
              maxDate={maxDate}
              loading={monthLoading}
            />
          </Panel>

          {selectedDate ? (
            <View className="mt-5">
              <Text className="font-sans-extrabold text-ink mb-3" style={{ fontSize: 16, textTransform: 'capitalize' }}>
                {new Date(selectedDate + 'T00:00:00').toLocaleDateString(appLocale(), {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
              </Text>
              {dayLoading ? (
                <Text className="font-sans text-muted">{t('Chargement des créneaux…')}</Text>
              ) : dayError ? (
                retry(`${t('Impossible de charger les créneaux.')} ${dayError}`, reloadDay)
              ) : (daySlots ?? []).length === 0 ? (
                noSlots(t('Aucun créneau ce jour-là'))
              ) : (
                <SlotGrid
                  slots={(daySlots ?? []).map((s) => ({ key: timeLabel(s.start), label: timeLabel(s.start), state: !s.available ? 'off' : time === timeLabel(s.start) ? 'on' : 'free' }))}
                  onPress={setTime}
                />
              )}
            </View>
          ) : null}

          <SectionHeader title={t('Type de consultation')} />
          <QuickActions items={types.map((ty) => ({ key: ty.key, icon: ty.icon, label: t(ty.label), active: type === ty.key, onPress: () => setType(ty.key) }))} />

          {signedIn ? (
            <>
              <SectionHeader title={t('Pour qui ?')} />
              <BookingForSelector
                providerAcceptsChildren={doctor.acceptsChildren === true}
                bookingFor={bookingFor}
                onChangeBookingFor={setBookingFor}
                children={childList}
                selectedChildId={childId}
                onSelectChild={setChildId}
                measurements={knownMeasurements}
                weight={weight}
                height={height}
                onChangeWeight={setWeight}
                onChangeHeight={setHeight}
              />
            </>
          ) : null}

          <Button
            label={
              activeSlot && selectedDate
                ? t('Réserver {date} à {time} — {price}', {
                    date: new Date(selectedDate + 'T00:00:00').toLocaleDateString(appLocale(), { weekday: 'long', day: 'numeric' }),
                    time: timeLabel(activeSlot.start),
                    price: feeText ?? '',
                  })
                : t('Réserver — {price}', { price: feeText ?? '' })
            }
            arrow
            disabled={!activeSlot || booking}
            loading={booking}
            onPress={onBook}
          />
        </>
      )}

      <MobileMoneyModal
        visible={mmConsultationId !== null}
        target={mmConsultationId ? { kind: 'consultation', consultationId: mmConsultationId } : null}
        userPhone={user?.phone}
        amountLabel={feeText ?? undefined}
        onClose={() => setMmConsultationId(null)}
        onPaid={async () => {
          const idPaid = mmConsultationId;
          setMmConsultationId(null);
          if (idPaid) {
            const reread = await getConsultationById(idPaid).catch(() => null);
            if (reread && reread.awaitingPayment) {
              Alert.alert(
                t('Paiement en cours de confirmation'),
                t("Ton paiement est en cours de confirmation. Vérifie tes rendez-vous dans quelques instants."),
              );
            }
          }
          router.replace('/(patient)/appointments');
        }}
        onSwitchToCard={() => {
          const idPay = mmConsultationId;
          setMmConsultationId(null);
          if (!idPay || !doctor || doctor.fee === null || !doctor.currencyCode) return;
          void bookLock.run(async () => {
            const check = paymentWidgetPreflight(doctor.currencyCode!);
            if (!check.ok) {
              Alert.alert(t('Paiement indisponible.'), t("Le paiement n'est pas disponible pour le moment. Réessaie plus tard."));
              return;
            }
            setBooking(true);
            try {
              const r = await payExistingConsultation(
                idPay,
                createOpenPaymentWidget({
                  amount: doctor.fee!,
                  currency: doctor.currencyCode!,
                  customerId: user?.id ?? '',
                  customerName: user ? `${user.firstName} ${user.lastName}` : '',
                  customerEmail: user?.email ?? '',
                  payItemName: t('Consultation'),
                }),
              );
              if (r.status === 'confirmed') {
                router.replace('/(patient)/appointments');
              } else if (r.status === 'dismissed') {
                showDismissedPaymentPrompt(idPay, r.reason, t);
              }
            } catch (e: any) {
              Alert.alert(t('Erreur'), e?.message ?? t('Impossible de démarrer le paiement.'));
            } finally {
              setBooking(false);
            }
          });
        }}
      />
    </Screen>
  );
}

/** Portrait en grand ; sans photo (ou si elle ne charge pas), les initiales dans le même cadre. */
function DoctorPortrait({ uri, initials }: { uri?: string | null; initials: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  const frame = { width: 148, height: 184, borderRadius: 40 } as const;
  return (
    <View style={[frame, { backgroundColor: colors.primaryLight, borderWidth: 5, borderColor: colors.white, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, shadows.float]}>
      {uri && !failed ? (
        <Image source={{ uri }} onError={() => setFailed(true)} resizeMode="cover" style={{ width: '100%', height: '100%' }} accessibilityIgnoresInvertColors />
      ) : (
        <Text className="font-sans-extrabold text-primary" style={{ fontSize: 50 }}>{initials}</Text>
      )}
    </View>
  );
}
