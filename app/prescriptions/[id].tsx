import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Pill } from 'lucide-react-native';
import QRCode from 'react-native-qrcode-svg';
import { ErrorNote } from '@/components/ui';
import { EmptyState, IconTile, Panel, Screen, SectionHeader, TopBar } from '@/components/layout';
import { PrescriptionStatusBadge } from '@/components/PrescriptionStatusBadge';
import { colors } from '@/theme/colors';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { getMyPrescriptions } from '@/services/prescriptions';
import { listPatientChildren } from '@/services/childrenApi';
import { appLocale, useT } from '@/i18n';

export default function PrescriptionDetail() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const uid = user?.id ?? '';
  const { data, loading, error } = useAsync(() => getMyPrescriptions(uid), [uid]);
  const { data: children } = useAsync(() => listPatientChildren(), [uid]);
  const rx = data?.find((p) => p.id === id);
  const day = (iso: string) => new Date(iso).toLocaleDateString(appLocale());

  return (
    <Screen header={<TopBar title={t('Ordonnance')} />}>
      {loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} /> : null}
      <ErrorNote>{error}</ErrorNote>
      {!loading && !error && !rx ? <EmptyState icon={Pill} title={t('Ordonnance introuvable.')} /> : null}
      {rx ? (
        <>
          {rx.qrUrl ? (
            <Panel className="mb-3 items-center">
              {/* Fond blanc et marge : indispensables à la lecture par le pharmacien. */}
              <View className="bg-white p-4" accessible accessibilityLabel={t("QR code de vérification de l'ordonnance")}>
                <QRCode value={rx.qrUrl} size={210} />
              </View>
              <Text className="font-sans-bold text-ink text-center mt-1 mb-1" style={{ fontSize: 15 }}>{t('Présentez ce QR code au pharmacien.')}</Text>
            </Panel>
          ) : (
            <Panel tint="warning" className="mb-3">
              <Text className="font-sans-semibold text-sm leading-5" style={{ color: '#8A3A0C' }}>{t("Pas de QR code : cette ordonnance ne peut pas être délivrée dans son état actuel.")}</Text>
            </Panel>
          )}

          <Panel>
            <View className="flex-row items-center justify-between">
              <Text className="font-sans-extrabold text-ink flex-1 mr-3" style={{ fontSize: 16 }}>{rx.number}</Text>
              <PrescriptionStatusBadge status={rx.status} />
            </View>
            {rx.doctorName ? <Text className="font-sans-semibold text-ink mt-2">Dr. {rx.doctorName}</Text> : null}
            {rx.childId ? (
              <Text className="font-sans-semibold text-sm text-primary mt-0.5">
                {t('Pour : {name}', { name: children?.find((c) => c.id === rx.childId)?.firstName ?? t('Enfant') })}
              </Text>
            ) : null}
            {rx.prescribedAt ? <Text className="font-sans text-sm text-muted mt-1">{t('Prescrite le {date}', { date: day(rx.prescribedAt) })}</Text> : null}
            {rx.expiresAt ? <Text className="font-sans text-sm text-muted mt-0.5">{t("Valable jusqu'au {date}", { date: day(rx.expiresAt) })}</Text> : null}
          </Panel>

          <SectionHeader title={t('Médicaments')} />
          {rx.items.map((m) => (
            <Panel key={m.id} className="mb-3 flex-row items-center">
              <IconTile icon={Pill} />
              <View className="flex-1 ml-3">
                <Text className="font-sans-bold text-ink" style={{ fontSize: 16 }}>{[m.name, m.dosage].filter(Boolean).join(' · ')}</Text>
                <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13.5, lineHeight: 19 }}>
                  {[m.form, m.dosePerIntake, m.frequency, m.durationDays ? t('{days} j', { days: m.durationDays }) : null, m.totalQuantity]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
                {m.instructions ? <Text className="font-sans-medium text-ink mt-1" style={{ fontSize: 13 }}>{m.instructions}</Text> : null}
              </View>
            </Panel>
          ))}
          {rx.items.length === 0 ? <Text className="font-sans text-muted">{t('Aucun médicament renseigné.')}</Text> : null}
        </>
      ) : null}
    </Screen>
  );
}
