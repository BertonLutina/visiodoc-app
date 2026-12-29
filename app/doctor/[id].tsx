import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, Video, MessageCircle, Phone, CalendarX } from 'lucide-react-native';
import { KeyboardForm } from '@/components/KeyboardForm';
import { Avatar, Button, SectionTitle, Stars } from '@/components/ui';
import { MonthCalendar } from '@/components/MonthCalendar';
import { formatDoctorFee } from '@/utils/format';
import { SignInForPricing } from '@/components/SignInForPricing';
import { getCountry } from '@/config/countries';
import { colors } from '@/theme/colors';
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
      <SafeAreaView className="flex-1 bg-bg" edges={['top']}>
        <View className="flex-row items-center px-5 pt-2 pb-2">
          <Pressable onPress={() => router.back()} className="p-1 mr-2">
            <ChevronLeft color={colors.ink} size={26} />
          </Pressable>
          <Text className="font-sans-bold text-lg text-ink">{t('Profil du praticien')}</Text>
        </View>
        <View className="flex-1 items-center justify-center px-8">
          {doctorLoading ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <>
              <Text className="font-sans text-muted text-center mb-4">
                {doctorError ?? t("Ce praticien n'est plus réservable.")}
              </Text>
              {doctorError ? <Button label={t('Réessayer')} variant="outline" onPress={reloadDoctor} /> : null}
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['top']}>
      <View className="flex-row items-center px-5 pt-2 pb-2">
        <Pressable onPress={() => router.back()} className="p-1 mr-2">
          <ChevronLeft color={colors.ink} size={26} />
        </Pressable>
        <Text className="font-sans-bold text-lg text-ink">{t('Profil du praticien')}</Text>
      </View>

      <KeyboardForm contentContainerStyle={{ padding: 20, paddingBottom: 32 }}>
        <View className="items-center mb-6">
          <Avatar initials={doctor.initials} size={80} uri={doctor.avatarUrl} />
          <Text className="font-serif-bold text-2xl text-ink mt-3">
            Dr. {doctor.firstName} {doctor.lastName}
          </Text>
          <Text className="font-sans text-sm text-muted mt-0.5">
            {t(doctor.specialty)} · {doctor.city}
          </Text>
          <View className="mt-2">
            <Stars rating={doctor.rating} />
          </View>
          <Text className="font-sans text-xs text-muted mt-1">{doctor.reviewsCount} {t('avis')}</Text>
        </View>

        <View className="flex-row justify-between mb-6">
          {[
            { v: `${doctor.yearsOfExperience} ${t('ans')}`, l: t('Expérience') },
            { v: `${doctor.patientsCount}`, l: t('Patients') },
            ...(!hideCommercial && feeText ? [{ v: feeText, l: t('Tarif') }] : []),
          ].map((s) => (
            <View key={s.l} className="flex-1 items-center bg-surface border border-line rounded-3xl py-4 mx-1">
              <Text className="font-serif-bold text-xl text-ink">{s.v}</Text>
              <Text className="font-sans text-xs text-muted mt-0.5">{s.l}</Text>
            </View>
          ))}
        </View>

        {hideCommercial ? (
          <SignInForPricing signedIn={signedIn} />
        ) : (
          <>
            <SectionTitle>{t('Choisir un créneau')}</SectionTitle>
            {monthError ? (
              <View className="bg-sand rounded-2xl px-4 py-4 items-center mb-4">
                <Text className="font-sans-medium text-sm text-clay text-center mb-3">
                  {t('Impossible de charger le calendrier.')} {monthError}
                </Text>
                <Button label={t('Réessayer')} variant="outline" onPress={reloadMonth} />
              </View>
            ) : !monthLoading && Object.keys(monthStatus ?? {}).length > 0 && Object.values(monthStatus ?? {}).every((s) => s === 'unavailable') ? (
              <View className="bg-surface border border-line rounded-3xl p-6 items-center mb-4">
                <View className="w-12 h-12 rounded-2xl bg-sand items-center justify-center mb-3">
                  <CalendarX color={colors.clay} size={22} />
                </View>
                <Text className="font-sans-semibold text-ink text-center">{t('Aucune disponibilité ce mois-ci')}</Text>
              </View>
            ) : null}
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

            {selectedDate ? (
              <View className="mt-4 mb-4">
                <Text className="font-sans-bold text-ink mb-3">
                  {new Date(selectedDate + 'T00:00:00').toLocaleDateString(appLocale(), {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  })}
                </Text>
                {dayLoading ? (
                  <Text className="font-sans text-muted">{t('Chargement des créneaux…')}</Text>
                ) : dayError ? (
                  <View className="bg-sand rounded-2xl px-4 py-4 items-center">
                    <Text className="font-sans-medium text-sm text-clay text-center mb-3">
                      {t('Impossible de charger les créneaux.')} {dayError}
                    </Text>
                    <Button label={t('Réessayer')} variant="outline" onPress={reloadDay} />
                  </View>
                ) : (daySlots ?? []).length === 0 ? (
                  <View className="bg-surface border border-line rounded-3xl p-6 items-center">
                    <View className="w-12 h-12 rounded-2xl bg-sand items-center justify-center mb-3">
                      <CalendarX color={colors.clay} size={22} />
                    </View>
                    <Text className="font-sans-semibold text-ink text-center">{t('Aucun créneau ce jour-là')}</Text>
                  </View>
                ) : (
                  <View className="flex-row flex-wrap">
                    {(daySlots ?? []).map((s) => {
                      const label = timeLabel(s.start);
                      const on = time === label;
                      return (
                        <Pressable
                          key={label}
                          disabled={!s.available}
                          onPress={() => setTime(label)}
                          className={`w-[31%] mr-[2.33%] py-3 rounded-2xl items-center mb-2 ${
                            !s.available ? 'bg-line' : on ? 'bg-primary' : 'bg-surface border border-line'
                          }`}
                        >
                          <Text
                            className={`font-sans-bold ${
                              !s.available ? 'text-muted' : on ? 'text-white' : 'text-ink'
                            }`}
                          >
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            ) : null}

            <SectionTitle>{t('Type de consultation')}</SectionTitle>
            <View className="flex-row justify-between mb-6">
              {types.map((ty) => {
                const on = type === ty.key;
                return (
                  <Pressable
                    key={ty.key}
                    onPress={() => setType(ty.key)}
                    className={`flex-1 items-center py-4 rounded-3xl mx-1 ${on ? 'bg-primary' : 'bg-surface border border-line'}`}
                  >
                    <ty.icon color={on ? colors.white : colors.primary} size={22} />
                    <Text className={`text-sm mt-1 font-sans-semibold ${on ? 'text-white' : 'text-ink'}`}>{t(ty.label)}</Text>
                  </Pressable>
                );
              })}
            </View>

            {signedIn ? (
              <>
                <SectionTitle>{t('Pour qui ?')}</SectionTitle>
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
              disabled={!activeSlot || booking}
              loading={booking}
              onPress={onBook}
            />
          </>
        )}
      </KeyboardForm>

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
    </SafeAreaView>
  );
}
