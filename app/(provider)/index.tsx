import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import {
  AlertTriangle,
  CalendarClock,
  CalendarOff,
  ChevronRight,
  Coins,
  FolderHeart,
  Info,
  Star,
  Users,
  Video,
  Wallet,
} from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { Avatar, Badge, Button, Rating } from '@/components/ui';
import { BigTitle, FilledCard, ListGroup, ListRow, Panel, QuickActions, Ring, Screen, SectionHeader } from '@/components/layout';
import { NotificationBell } from '@/components/NotificationBell';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import {
  getDashboardOverview,
  getProviderConsultations,
  getReviewSummary,
  getTodayConsultations,
  getValidationStatus,
} from '@/services/providerApi';
import { launchProviderCall, useStartWindow } from '@/hooks/useStartWindow';
import { canStartNow, startReminderBanner, startWindowMessage } from '@/utils/startWindow';
import { buildAlerts, countdownLabel } from '@/services/dashboardMetrics';
import { currentProvider } from '@/data/mockProvider';
import { formatAmountInCurrency, isProviderAbsent, providerAbsentLabel, typeLabel } from '@/utils/format';
import { translate } from '@/i18n';
import { AcceptsChildrenPrompt } from '@/components/AcceptsChildren';
import { clockTime, pickNextConsultation } from '@/utils/nextConsultation';
import type { ProviderConsultation } from '@/types/provider';
import { useLanguage, useT } from '@/i18n';

const SHORTCUTS: { label: string; icon: typeof Users; href: Href }[] = [
  { label: 'Disponibilités', icon: CalendarClock, href: '/provider/availability' },
  { label: 'Congés', icon: CalendarOff, href: '/provider/availability-overrides' },
  { label: 'Patients', icon: Users, href: '/(provider)/patients' },
  { label: 'Dossiers', icon: FolderHeart, href: '/(provider)/records' },
  { label: 'Abonnement', icon: Wallet, href: '/provider/subscription' },
  { label: 'Tarif consultation', icon: Coins, href: '/provider/fee' },
];

const ALERT_STYLE = {
  info: { bg: '#EFF6FF', fg: '#1E40AF', Icon: Info },
  warning: { bg: '#FFF4E5', fg: '#8A3A0C', Icon: AlertTriangle },
  danger: { bg: '#FDECEC', fg: '#B42318', Icon: AlertTriangle },
} as const;

function statusBadge(c: ProviderConsultation) {
  switch (c.rawStatus) {
    case 'completed':
      return <Badge label={translate('Terminée')} tone="green" />;
    case 'in_progress':
      return <Badge label={translate('En cours')} tone="green" />;
    case 'cancelled':
      return isProviderAbsent(c.rawStatus, c.cancelReason) ? (
        <Badge label={providerAbsentLabel()} tone="red" />
      ) : (
        <Badge label={translate('Annulée')} tone="red" />
      );
    case 'no_show':
      return <Badge label={translate('Absent')} tone="red" />;
    case 'pending_payment':
      return <Badge label={translate('Paiement en attente')} tone="amber" />;
    default:
      return <Badge label={c.status === 'pending' ? translate('En attente') : translate('Confirmée')} tone={c.status === 'pending' ? 'amber' : 'green'} />;
  }
}

function Stat({ value, label, hint, hintTone = 'muted', onPress }: { value: string; label: string; hint?: string; hintTone?: 'muted' | 'success'; onPress?: () => void }) {
  return (
    <View style={{ width: '50%', padding: 6 }}>
      <Panel onPress={onPress} style={{ flex: 1 }}>
        <Text className="font-sans-extrabold text-ink" style={{ fontSize: value.length > 7 ? 20 : 27, letterSpacing: -0.6 }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
        <Text className="font-sans-bold text-ink mt-1" style={{ fontSize: 14 }}>{label}</Text>
        {hint ? <Text className={`font-sans-medium mt-0.5 ${hintTone === 'success' ? 'text-success' : 'text-muted'}`} style={{ fontSize: 12.5 }}>{hint}</Text> : null}
      </Panel>
    </View>
  );
}

function RingStat({ value, label, hint, onPress }: { value: number | null | undefined; label: string; hint: string; onPress?: () => void }) {
  return (
    <View style={{ width: '50%', padding: 6 }}>
      <Panel onPress={onPress} style={{ flex: 1 }}>
        <Ring value={value ?? 0} size={84}>
          <Text className="font-sans-extrabold text-ink" style={{ fontSize: 18 }}>{value != null ? `${value}%` : '—'}</Text>
        </Ring>
        <Text className="font-sans-extrabold text-ink mt-2.5" style={{ fontSize: 15 }}>{label}</Text>
        <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 12.5 }}>{hint}</Text>
      </Panel>
    </View>
  );
}

const nameOf = (c: ProviderConsultation) =>
  c.child ? `${c.child.firstName} ${c.child.lastName}` : `${c.patient.firstName} ${c.patient.lastName}`;

export default function ProviderDashboard() {
  const t = useT();
  const { code: lang } = useLanguage();
  const { user } = useAuth();
  const uid = user?.id ?? currentProvider.id;
  const overviewReq = useAsync(() => getDashboardOverview(uid), [uid, lang]);
  const todayReq = useAsync(() => getTodayConsultations(uid), [uid, lang]);
  const upcomingReq = useAsync(() => getProviderConsultations(uid, ['scheduled', 'in_progress']), [uid, lang]);
  const reviewsReq = useAsync(() => getReviewSummary(uid), [uid]);
  const statusReq = useAsync(() => getValidationStatus(uid), [uid]);

  // Retour sur l'accueil (ex. après « Terminer » et le rapport) : relit les listes, sinon la consultation terminée
  // resterait affichée comme « prochaine ». Le premier focus est couvert par le chargement initial.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void Promise.all([overviewReq.refresh(), todayReq.refresh(), upcomingReq.refresh()]);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const ov = overviewReq.data;
  const reviews = reviewsReq.data;
  const today = todayReq.data ?? [];
  const validationStatus = statusReq.data ?? null;

  const [refreshing, setRefreshing] = useState(false);
  const [starting, setStarting] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([overviewReq.refresh(), todayReq.refresh(), upcomingReq.refresh(), reviewsReq.refresh(), statusReq.refresh()]);
    setRefreshing(false);
  };

  const displayName = user
    ? `Dr. ${user.firstName} ${user.lastName}`.trim()
    : `Dr. ${currentProvider.firstName} ${currentProvider.lastName}`;
  const initials = user
    ? `${(user.firstName ?? '').charAt(0)}${(user.lastName ?? '').charAt(0)}`.toUpperCase() || 'DR'
    : currentProvider.initials;

  const alerts = ov ? buildAlerts({ validationStatus, overview: ov }) : [];
  // Bloc « Prochaine consultation » : la consultation en cours, sinon la plus proche à venir. Bouton grisé jusqu'à l'ouverture.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  const next = pickNextConsultation(upcomingReq.data ?? [], now);
  const nextWin = useStartWindow(next?.scheduledAt, next?.rawStatus);
  const nextStartable = canStartNow(nextWin);
  const nextWinMessage = startWindowMessage(nextWin);
  const nextBanner = startReminderBanner(nextWin, next?.scheduledAt);
  const maxRevenue = Math.max(1, ...(ov?.revenueSeries.map((m) => m.amount) ?? [1]));
  const subtitle = !ov
    ? ''
    : today.length > 0
      ? today.length > 1
        ? t("Vous avez {n} consultations aujourd'hui.", { n: today.length })
        : t("Vous avez 1 consultation aujourd'hui.")
      : t("Aucune consultation aujourd'hui.");

  const onStart = async (c: ProviderConsultation) => {
    setStarting(true);
    try {
      await launchProviderCall(c);
    } finally {
      setStarting(false);
    }
  };

  return (
    <Screen
      tone="provider"
      tabs
      refreshing={refreshing}
      onRefresh={onRefresh}
      header={
        <View className="flex-row items-center justify-between">
          <Pressable onPress={() => router.push('/(provider)/profile')} accessibilityRole="button" accessibilityLabel={t('Profil')}>
            <Avatar initials={initials} size={54} tone="clay" uri={user?.avatarUrl} />
          </Pressable>
          <NotificationBell />
        </View>
      }
    >
      <BigTitle light={t('Bonjour')} bold={displayName} sub={subtitle || undefined} />

      {user?.id ? <AcceptsChildrenPrompt userId={user.id} /> : null}

      {overviewReq.loading && !ov ? <ActivityIndicator color={colors.accent} style={{ marginVertical: 32 }} /> : null}
      {!!overviewReq.error && !ov && (
        <Panel className="mb-4">
          <Text className="font-sans-bold text-ink">{t('Impossible de charger le tableau de bord.')}</Text>
          <Text className="font-sans text-xs text-muted mt-1 mb-3">{overviewReq.error}</Text>
          <Button label={t('Réessayer')} variant="outline" small onPress={onRefresh} />
        </Panel>
      )}

      {/* Alertes à traiter */}
      {alerts.map((a) => {
        const st = ALERT_STYLE[a.tone];
        return (
          <Pressable
            key={a.id}
            onPress={() => router.push(a.href as Href)}
            accessibilityRole="button"
            className="px-4 mb-3 flex-row items-center"
            style={{ backgroundColor: st.bg, borderRadius: 22, minHeight: 56, paddingVertical: 12 }}
          >
            <st.Icon size={20} color={st.fg} />
            <Text className="flex-1 font-sans-bold mx-3" style={{ color: st.fg, fontSize: 14.5, lineHeight: 20 }}>{a.message}</Text>
            <ChevronRight size={18} color={st.fg} />
          </Pressable>
        );
      })}

      {/* Prochaine consultation */}
      {next && (
        <>
          {!!nextBanner && (
            <View accessibilityRole="alert" className="px-4 py-3 mb-3 flex-row items-center" style={{ backgroundColor: ALERT_STYLE.danger.bg, borderRadius: 22 }}>
              <AlertTriangle size={18} color={ALERT_STYLE.danger.fg} />
              <Text className="flex-1 font-sans-bold text-sm ml-3" style={{ color: ALERT_STYLE.danger.fg }}>{nextBanner}</Text>
            </View>
          )}
          <FilledCard className="mb-1">
            <View className="flex-row items-center justify-between">
              <View className="rounded-full px-3 py-1.5" style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}>
                <Text className="font-sans-extrabold text-white" style={{ fontSize: 12.5 }}>{t('Prochaine consultation')}</Text>
              </View>
              {next.scheduledAt ? (
                <Text className="font-sans-extrabold text-white" style={{ fontSize: 14 }}>{countdownLabel(new Date(next.scheduledAt), new Date())}</Text>
              ) : null}
            </View>
            <View className="flex-row items-center my-4">
              <Avatar initials={next.patient.initials} size={58} />
              <View className="flex-1 ml-3.5">
                <Text className="font-sans-extrabold text-white" style={{ fontSize: 20 }}>{nameOf(next)}</Text>
                {next.child ? (
                  <Text className="font-sans-semibold text-white mt-0.5" style={{ fontSize: 13 }}>
                    {t('Enfant · {age} ans · Parent : {parent}', {
                      age: next.child.ageYears ?? '?',
                      parent: `${next.patient.firstName} ${next.patient.lastName}`.trim(),
                    })}
                  </Text>
                ) : null}
                <Text className="font-sans-medium text-white mt-0.5" style={{ fontSize: 14, opacity: 0.88 }} numberOfLines={1}>
                  {next.reason || t('Motif non précisé')}
                </Text>
                <Text className="font-sans-medium text-white mt-0.5" style={{ fontSize: 14, opacity: 0.88 }}>
                  {next.dateLabel} · {typeLabel(next.type)} · {next.durationMin} {t('min')}
                </Text>
              </View>
            </View>
            {nextStartable ? (
              <Button variant="white" icon={Video} label={t('Consultation de {time}', { time: clockTime(next.scheduledAt ?? now) })} loading={starting} onPress={() => onStart(next)} />
            ) : (
              <View
                accessible
                accessibilityRole="button"
                accessibilityState={{ disabled: true }}
                className="items-center justify-center rounded-full px-4 py-2"
                style={{ minHeight: 58, backgroundColor: 'rgba(255,255,255,0.2)' }}
              >
                <Text className="font-sans-extrabold text-white" style={{ fontSize: 16 }}>{t('Consultation de {time}', { time: clockTime(next.scheduledAt ?? now) })}</Text>
                {nextWin.phase === 'before' && next.scheduledAt ? (
                  <Text className="font-sans-semibold text-white" style={{ fontSize: 13 }}>{t('Disponible à {time}', { time: clockTime(next.scheduledAt) })}</Text>
                ) : null}
              </View>
            )}
            {!!nextWinMessage && <Text className="font-sans-semibold text-white text-center mt-3" style={{ fontSize: 13 }}>{nextWinMessage}</Text>}
          </FilledCard>
        </>
      )}

      {ov && (
        <>
          <SectionHeader title={t('Cette semaine')} />
          <Panel style={{ paddingHorizontal: 8 }}>
            <View className="flex-row">
              {ov.weekAgenda.map((d) => (
                <View key={d.date} className="flex-1 items-center py-2.5" style={{ borderRadius: 18, backgroundColor: d.isToday ? colors.accent : 'transparent' }}>
                  <Text className="font-sans-semibold" style={{ fontSize: 12, color: d.isToday ? colors.white : colors.muted }}>{t(d.label)}</Text>
                  <Text className="font-sans-extrabold mt-1" style={{ fontSize: 17, color: d.isToday ? colors.white : colors.ink }}>{d.dayNumber}</Text>
                  <View className="items-center justify-center mt-1.5 rounded-full" style={{ minWidth: 24, height: 22, paddingHorizontal: 6, backgroundColor: d.isToday ? 'rgba(255,255,255,0.22)' : d.count > 0 ? colors.accentLight : 'transparent' }}>
                    <Text className="font-sans-extrabold" style={{ fontSize: 12, color: d.isToday ? colors.white : d.count > 0 ? colors.clay : colors.muted }}>{d.count > 0 ? d.count : '–'}</Text>
                  </View>
                </View>
              ))}
            </View>
          </Panel>
        </>
      )}

      <SectionHeader title={t("Consultations aujourd'hui")} />
      {today.length === 0 && !todayReq.loading ? (
        <Panel>
          <Text className="font-sans text-muted" style={{ fontSize: 14, lineHeight: 21 }}>{t("Rien de prévu aujourd'hui. Profitez-en pour mettre à jour vos dossiers.")}</Text>
        </Panel>
      ) : null}
      {today.length > 0 ? (
        <ListGroup>
          {today.map((c) => (
            <ListRow
              key={c.id}
              left={<Avatar initials={c.patient.initials} size={46} />}
              title={nameOf(c)}
              sub={`${c.child ? `${t('Enfant')} · ${c.child.ageYears ?? '?'} ${t('ans')} · ` : ''}${c.dateLabel} · ${typeLabel(c.type)}`}
              right={statusBadge(c)}
            />
          ))}
        </ListGroup>
      ) : null}

      <SectionHeader title={t('Raccourcis')} />
      <QuickActions items={SHORTCUTS.map(({ label, icon, href }) => ({ key: label, label: t(label), icon, onPress: () => router.push(href) }))} />

      {ov && (
        <>
          <View className="flex-row flex-wrap mt-5" style={{ marginHorizontal: -6 }}>
            <RingStat
              value={ov.fillRate}
              label={t('Remplissage')}
              hint={ov.fillRate != null ? t('{booked}/{cap} créneaux · 7 j', { booked: ov.weekBooked, cap: ov.weekCapacity }) : t('Aucune disponibilité')}
              onPress={() => router.push('/provider/availability')}
            />
            <RingStat
              value={ov.cancellationRate}
              label={t('Annulations')}
              hint={ov.noShowRate != null ? t("{n}% d'absences · 90 j", { n: ov.noShowRate }) : t('90 derniers jours')}
            />
            <Stat
              value={String(ov.patientsTotal)}
              label={t('Patients total')}
              hint={t('ce mois +{n}', { n: ov.patientsNew })}
              hintTone="success"
              onPress={() => router.push('/(provider)/patients')}
            />
            <Stat value={String(ov.consultationsThisMonth)} label={t('Consult./mois')} hint={ov.consultationsTrend} hintTone="success" onPress={() => router.push('/(provider)/consultations')} />
            <Stat value={formatAmountInCurrency(ov.netRevenue, ov.revenueCurrency)} label={t('Revenus du mois')} hint={t('consultations payées')} />
            <Stat value={reviews?.average != null ? reviews.average.toFixed(1) : '—'} label={t('Note moyenne')} hint={reviews ? `${reviews.count} ${t('avis')}` : undefined} />
          </View>

          <SectionHeader title={t('Revenus · 6 mois')} />
          <Panel>
            <View className="flex-row items-end" style={{ height: 124, gap: 10 }}>
              {ov.revenueSeries.map((m, i) => {
                const last = i === ov.revenueSeries.length - 1;
                return (
                  <View key={`${m.label}-${i}`} className="items-center flex-1">
                    <View
                      style={{ alignSelf: 'stretch', borderRadius: 12, height: Math.max(6, Math.round((m.amount / maxRevenue) * 96)), backgroundColor: last ? colors.accent : colors.accentLight }}
                    />
                    <Text className={`mt-2 ${last ? 'font-sans-extrabold text-ink' : 'font-sans-medium text-muted'}`} style={{ fontSize: 12 }}>{t(m.label)}</Text>
                  </View>
                );
              })}
            </View>
            {ov.revenueSeries.every((m) => m.amount === 0) && (
              <Text className="font-sans text-xs text-muted mt-3">{t('Aucun revenu encaissé sur la période (consultations payées).')}</Text>
            )}
          </Panel>
          {ov.earningsError ? (
            <Text className="font-sans text-xs text-muted mt-3">{t('Revenus indisponibles')}</Text>
          ) : (ov.earnings.inProgress.length > 0 || ov.earnings.paid.length > 0) && (
            <Panel className="mt-3">
              <Text className="font-sans-semibold text-sm text-muted">{t('Encaissé brut, avant frais de service')}</Text>
              {ov.earnings.inProgress.length === 0 ? (
                <Text className="font-sans text-xs text-muted mt-1">—</Text>
              ) : (
                ov.earnings.inProgress.map((e) => (
                  <Text key={`ip-${e.currency ?? ''}`} className="font-sans-extrabold text-ink mt-1" style={{ fontSize: 20 }}>{formatAmountInCurrency(e.amount, e.currency)}</Text>
                ))
              )}
              <Text className="font-sans-semibold text-sm text-muted mt-4">{t('Net versé')}</Text>
              {ov.earnings.paid.length === 0 ? (
                <Text className="font-sans text-xs text-muted mt-1">—</Text>
              ) : (
                ov.earnings.paid.map((e) => (
                  <Text key={`pd-${e.currency ?? ''}`} className="font-sans-extrabold text-ink mt-1" style={{ fontSize: 20 }}>{formatAmountInCurrency(e.amount, e.currency)}</Text>
                ))
              )}
            </Panel>
          )}
        </>
      )}

      <SectionHeader title={t('Avis récents')} />
      {reviews && reviews.count > 0 && (
        <Panel className="mb-3">
          <View className="flex-row items-center">
            <Star size={24} color={colors.star} fill={colors.star} />
            <Text className="font-sans-extrabold text-ink ml-2" style={{ fontSize: 27 }}>{reviews.average != null ? reviews.average.toFixed(1) : '—'}</Text>
            <Text className="font-sans text-sm text-muted ml-2">{reviews.count} {t('avis')}</Text>
          </View>
          <View className="mt-3">
            {[5, 4, 3, 2, 1].map((n) => {
              const total = reviews.distribution.reduce((a, b) => a + b, 0) || 1;
              const pct = Math.round((reviews.distribution[n - 1] / total) * 100);
              return (
                <View key={n} className="flex-row items-center mb-1.5">
                  <Text className="font-sans-semibold text-xs text-muted w-4">{n}</Text>
                  <View className="flex-1 h-2 rounded-full mx-2 overflow-hidden" style={{ backgroundColor: colors.hairline }}>
                    <View className="h-2 rounded-full" style={{ width: `${pct}%`, backgroundColor: colors.star }} />
                  </View>
                  <Text className="font-sans text-xs text-muted text-right" style={{ width: 36 }}>{pct}%</Text>
                </View>
              );
            })}
          </View>
        </Panel>
      )}
      {reviews && reviews.recent.length === 0 && (
        <Panel>
          <Text className="font-sans text-sm text-muted leading-5">{t("Pas encore d'avis. Ils apparaîtront ici après vos premières consultations notées.")}</Text>
        </Panel>
      )}
      {reviews?.recent.map((r) => (
        <Panel key={r.id} className="mb-3">
          <View className="flex-row items-center justify-between">
            <Text className="font-sans-extrabold text-ink flex-1 mr-3" style={{ fontSize: 15 }}>{r.author}</Text>
            <Rating value={r.rating} />
          </View>
          <Text className="font-sans text-ink mt-2" style={{ fontSize: 15, lineHeight: 22 }}>{r.comment}</Text>
          <Text className="font-sans text-xs text-muted mt-2">{r.date}</Text>
        </Panel>
      ))}
    </Screen>
  );
}
