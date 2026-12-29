import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router } from 'expo-router';
import { FileText, Pill, QrCode } from 'lucide-react-native';
import { ErrorNote } from '@/components/ui';
import { EmptyState, FilledCard, ListRow, Panel, Screen, TopBar } from '@/components/layout';
import { PrescriptionStatusBadge } from '@/components/PrescriptionStatusBadge';
import { colors } from '@/theme/colors';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { getMyPrescriptions } from '@/services/prescriptions';
import { listPatientChildren } from '@/services/childrenApi';
import { appLocale, useT } from '@/i18n';

export default function Prescriptions() {
  const t = useT();
  const { user } = useAuth();
  const uid = user?.id ?? '';
  const { data, loading, error, refresh, refreshing } = useAsync(() => getMyPrescriptions(uid), [uid]);
  const { data: children } = useAsync(() => listPatientChildren(), [uid]);
  const childName = (id: string) => children?.find((c) => c.id === id)?.firstName ?? t('Enfant');

  const open = (id: string) => router.push({ pathname: '/prescriptions/[id]', params: { id } });
  const day = (iso: string) => new Date(iso).toLocaleDateString(appLocale(), { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <Screen header={<TopBar title={t('Mes ordonnances')} />} refreshing={refreshing} onRefresh={refresh}>
      {loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} /> : null}
      <ErrorNote>{error}</ErrorNote>
      {!loading && !error && (data ?? []).length === 0 ? <EmptyState icon={Pill} title={t('Aucune ordonnance pour le moment.')} /> : null}
      {(data ?? []).map((rx) => {
        const who = rx.childId ? t('Pour : {name}', { name: childName(rx.childId) }) : null;
        const when = rx.prescribedAt ? day(rx.prescribedAt) : null;
        // Avec QR code : utilisable chez le pharmacien, donc mise en avant.
        return rx.qrUrl ? (
          <FilledCard key={rx.id} className="mb-3" onPress={() => open(rx.id)}>
            <View className="flex-row items-center justify-between">
              <PrescriptionStatusBadge status={rx.status} />
              <QrCode color={colors.white} size={28} />
            </View>
            <Text className="font-sans-extrabold text-white mt-4" style={{ fontSize: 20 }}>{rx.doctorName ? `Dr. ${rx.doctorName}` : rx.number}</Text>
            <Text className="font-sans-medium text-white/80 mt-1" style={{ fontSize: 14 }}>
              {[rx.doctorName ? rx.number : null, who, when].filter(Boolean).join(' · ')}
            </Text>
          </FilledCard>
        ) : (
          <Panel key={rx.id} className="mb-3" style={{ paddingVertical: 5 }}>
            <ListRow
              icon={FileText}
              title={rx.doctorName ? `Dr. ${rx.doctorName}` : rx.number}
              sub={[rx.doctorName ? rx.number : null, who, when].filter(Boolean).join(' · ')}
              right={<PrescriptionStatusBadge status={rx.status} />}
              onPress={() => open(rx.id)}
            />
          </Panel>
        );
      })}
    </Screen>
  );
}
