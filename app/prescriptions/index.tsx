import React from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft } from 'lucide-react-native';
import { Card } from '@/components/ui';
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

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['top']}>
      <View className="flex-row items-center px-5 pt-2 pb-2">
        <Pressable onPress={() => router.back()} className="p-1 mr-2" accessibilityRole="button" accessibilityLabel={t('Retour')}>
          <ChevronLeft color={colors.ink} size={26} />
        </Pressable>
        <Text className="font-sans-bold text-lg text-ink">{t('Mes ordonnances')}</Text>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingTop: 12 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
      >
        {loading ? <ActivityIndicator color={colors.primary} /> : null}
        {error ? <Text className="font-sans-semibold text-sm text-danger mb-3">{error}</Text> : null}
        {!loading && !error && (data ?? []).length === 0 ? (
          <Text className="text-center text-muted mt-6">{t('Aucune ordonnance pour le moment.')}</Text>
        ) : null}
        {(data ?? []).map((rx) => (
          <Pressable key={rx.id} onPress={() => router.push({ pathname: '/prescriptions/[id]', params: { id: rx.id } })} accessibilityRole="button">
            <Card className="mb-3">
              <View className="flex-row items-center justify-between">
                <Text className="font-sans-bold text-ink flex-1 mr-3" numberOfLines={1}>{rx.number}</Text>
                <PrescriptionStatusBadge status={rx.status} />
              </View>
              {rx.doctorName ? <Text className="font-sans text-sm text-ink mt-1">Dr. {rx.doctorName}</Text> : null}
              {rx.childId ? <Text className="font-sans text-xs text-primary mt-0.5">{t('Pour : {name}', { name: childName(rx.childId) })}</Text> : null}
              {rx.prescribedAt ? (
                <Text className="font-sans text-xs text-muted mt-0.5">{new Date(rx.prescribedAt).toLocaleDateString(appLocale())}</Text>
              ) : null}
            </Card>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
