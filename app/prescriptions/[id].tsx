import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft } from 'lucide-react-native';
import QRCode from 'react-native-qrcode-svg';
import { Card, SectionTitle } from '@/components/ui';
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
    <SafeAreaView className="flex-1 bg-bg" edges={['top']}>
      <View className="flex-row items-center px-5 pt-2 pb-2">
        <Pressable onPress={() => router.back()} className="p-1 mr-2" accessibilityRole="button" accessibilityLabel={t('Retour')}>
          <ChevronLeft color={colors.ink} size={26} />
        </Pressable>
        <Text className="font-sans-bold text-lg text-ink">{t('Ordonnance')}</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 12 }}>
        {loading ? <ActivityIndicator color={colors.primary} /> : null}
        {error ? <Text className="font-sans-semibold text-sm text-danger mb-3">{error}</Text> : null}
        {!loading && !error && !rx ? <Text className="text-center text-muted mt-6">{t('Ordonnance introuvable.')}</Text> : null}
        {rx ? (
          <>
            <Card className="mb-4">
              <View className="flex-row items-center justify-between">
                <Text className="font-sans-bold text-ink flex-1 mr-3">{rx.number}</Text>
                <PrescriptionStatusBadge status={rx.status} />
              </View>
              {rx.doctorName ? <Text className="font-sans text-sm text-ink mt-1">Dr. {rx.doctorName}</Text> : null}
              {rx.childId ? (
                <Text className="font-sans text-sm text-primary mt-0.5">
                  {t('Pour : {name}', { name: children?.find((c) => c.id === rx.childId)?.firstName ?? t('Enfant') })}
                </Text>
              ) : null}
              {rx.prescribedAt ? <Text className="font-sans text-xs text-muted mt-0.5">{t('Prescrite le {date}', { date: day(rx.prescribedAt) })}</Text> : null}
              {rx.expiresAt ? <Text className="font-sans text-xs text-muted mt-0.5">{t("Valable jusqu'au {date}", { date: day(rx.expiresAt) })}</Text> : null}
            </Card>

            {rx.qrUrl ? (
              <Card className="mb-4 items-center">
                {/* Fond blanc et marge : indispensables à la lecture par le pharmacien. */}
                <View className="bg-white p-4 rounded-2xl" accessible accessibilityLabel={t("QR code de vérification de l'ordonnance")}>
                  <QRCode value={rx.qrUrl} size={200} />
                </View>
                <Text className="font-sans text-sm text-muted text-center mt-3">{t('Présentez ce QR code au pharmacien.')}</Text>
              </Card>
            ) : (
              <Text className="font-sans text-sm text-muted mb-4">{t("Pas de QR code : cette ordonnance ne peut pas être délivrée dans son état actuel.")}</Text>
            )}

            <SectionTitle>{t('Médicaments')}</SectionTitle>
            {rx.items.map((m) => (
              <Card key={m.id} className="mb-2">
                <Text className="font-sans-bold text-ink">{[m.name, m.dosage].filter(Boolean).join(' · ')}</Text>
                <Text className="font-sans text-sm text-ink mt-0.5">
                  {[m.form, m.dosePerIntake, m.frequency, m.durationDays ? t('{days} j', { days: m.durationDays }) : null, m.totalQuantity]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
                {m.instructions ? <Text className="font-sans text-xs text-muted mt-0.5">{m.instructions}</Text> : null}
              </Card>
            ))}
            {rx.items.length === 0 ? <Text className="text-muted">{t('Aucun médicament renseigné.')}</Text> : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
