import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { CalendarClock, Clock, FileText, Video } from 'lucide-react-native';
import { router } from 'expo-router';
import { Avatar, Badge, Button } from '@/components/ui';
import { BigTitle, Chips, EmptyState, Panel, Screen } from '@/components/layout';
import { isProviderAbsent, providerAbsentLabel, typeLabel } from '@/utils/format';
import { canStartConsultation, canWriteReport } from '@/utils/canStart';
import { clockTime } from '@/utils/nextConsultation';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { getProviderConsultations, getTodayConsultations } from '@/services/providerApi';
import { launchProviderCall, useStartWindow } from '@/hooks/useStartWindow';
import { canStartNow, startWindowMessage } from '@/utils/startWindow';
import { currentProvider } from '@/data/mockProvider';
import { ChildConsultationInfo } from '@/components/ChildConsultationInfo';
import type { ProviderConsultation } from '@/types/provider';
import { useLanguage, useT } from '@/i18n';

type Tab = 'upcoming' | 'inprogress' | 'past';

function Row({ c, canStart }: { c: ProviderConsultation; canStart: boolean }) {
  const t = useT();
  // `pending_payment` : réservée par le patient mais pas payée → ni confirmée, ni démarrable.
  const unpaid = c.rawStatus === 'pending_payment';
  const win = useStartWindow(c.scheduledAt, c.rawStatus);
  const startable = canStartNow(win);
  const winMessage = startWindowMessage(win);
  const showStart = canStart && canStartConsultation(c.rawStatus);
  // Rapport : seulement quand le patient s'est connecté (en cours ou terminée).
  const canWrite = canWriteReport(c.rawStatus);
  const startLabel = startable || win.phase !== 'before' || !c.scheduledAt ? t('Démarrer') : t('Disponible à {time}', { time: clockTime(c.scheduledAt) });
  return (
    <Panel className="mb-3">
      <View className="flex-row items-center">
        <Avatar initials={c.patient.initials} size={56} />
        <View className="flex-1 mx-3">
          <Text className="font-sans-extrabold text-ink" style={{ fontSize: 16.5 }}>
            {c.child ? `${c.child.firstName} ${c.child.lastName}` : `${c.patient.firstName} ${c.patient.lastName}`}
          </Text>
          {c.reason ? <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13.5 }}>{c.reason}</Text> : null}
        </View>
        {unpaid ? (
          <Badge label={t('Paiement en attente')} tone="amber" />
        ) : isProviderAbsent(c.rawStatus, c.cancelReason) ? (
          <Badge label={providerAbsentLabel()} tone="red" />
        ) : c.rawStatus === 'cancelled' ? (
          <Badge label={t('Annulée')} tone="red" />
        ) : c.rawStatus === 'no_show' ? (
          <Badge label={t('Absent')} tone="red" />
        ) : c.rawStatus === 'completed' ? (
          <Badge label={t('Terminée')} tone="green" />
        ) : (
          <Badge label={c.status === 'pending' ? t('En attente') : t('Confirmée')} tone={c.status === 'pending' ? 'amber' : 'green'} />
        )}
      </View>
      <Panel tint="soft" className="mt-3.5" style={{ borderRadius: 18, padding: 13 }}>
        <Text className="font-sans-bold text-clay" style={{ fontSize: 14.5 }}>{c.dateLabel} · {typeLabel(c.type)} · {c.durationMin} {t('min')}</Text>
      </Panel>
      {c.child && !['cancelled', 'no_show'].includes(c.rawStatus ?? '') ? (
        <ChildConsultationInfo
          child={c.child}
          parentName={`${c.patient.firstName} ${c.patient.lastName}`.trim()}
          consultationId={c.id}
        />
      ) : null}
      {(showStart || canWrite) && (
        <View className="flex-row mt-3.5" style={{ gap: 10 }}>
          {showStart && <Button small className="flex-1" icon={startable ? Video : Clock} label={startLabel} disabled={!startable} onPress={() => launchProviderCall(c)} />}
          {canWrite && <Button small className="flex-1" variant="outline" icon={FileText} label={t('Notes')} onPress={() => router.push(`/provider/consultation-report/${c.id}`)} />}
        </View>
      )}
      {showStart && !!winMessage && (
        <Text className={`font-sans-semibold text-xs mt-2.5 ${win.phase === 'before' ? 'text-muted' : 'text-danger'}`}>{winMessage}</Text>
      )}
    </Panel>
  );
}

export default function ProviderConsultations() {
  const t = useT();
  const { code: lang } = useLanguage();
  const { user } = useAuth();
  const uid = user?.id ?? currentProvider.id;
  const [tab, setTab] = useState<Tab>('upcoming');
  const tabs: { key: Tab; label: string }[] = [
    { key: 'upcoming', label: 'À venir' },
    { key: 'inprogress', label: 'En cours' },
    { key: 'past', label: 'Passées' },
  ];

  const upcomingReq = useAsync(
    () => getProviderConsultations(uid, ['pending_payment', 'scheduled']),
    [uid, lang],
  );
  const inProgressReq = useAsync(() => getTodayConsultations(uid), [uid, lang]);
  const pastReq = useAsync(
    () => getProviderConsultations(uid, ['completed', 'cancelled']),
    [uid, lang],
  );

  const data =
    (tab === 'inprogress' ? inProgressReq.data : tab === 'past' ? pastReq.data : upcomingReq.data) ?? [];

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([upcomingReq.refresh(), inProgressReq.refresh(), pastReq.refresh()]);
    setRefreshing(false);
  };

  return (
    <Screen tone="provider" tabs form refreshing={refreshing} onRefresh={onRefresh}>
      <BigTitle text={t('Mes consultations')} />
      <Chips items={tabs.map((tb) => ({ key: tb.key, label: t(tb.label) }))} value={tab} onChange={setTab} />
      {data.map((c) => (
        <Row key={c.id} c={c} canStart={tab !== 'past'} />
      ))}
      {data.length === 0 && <EmptyState icon={CalendarClock} title={t('Aucune consultation.')} />}
    </Screen>
  );
}
