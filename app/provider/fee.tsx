import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft } from 'lucide-react-native';
import { Card } from '@/components/ui';
import { colors } from '@/theme/colors';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { getProviderFee } from '@/services/providerFee';
import { formatAmountInCurrency } from '@/utils/format';
import { useT } from '@/i18n';

/** Tarif fixé par la plateforme et montant net perçu : lecture seule, rien n'est modifiable ici. */
export default function FeeScreen() {
  const t = useT();
  const { user } = useAuth();
  const uid = user?.id ?? '';
  const { data, loading, error } = useAsync(() => getProviderFee(uid), [uid]);
  const amount = (value: number | null | undefined) =>
    value === null || value === undefined ? t('Non disponible') : formatAmountInCurrency(value, data?.currency);
  const percent =
    data?.feePercent === null || data?.feePercent === undefined
      ? t('Non disponible')
      : `${Math.round(data.feePercent * 1000) / 10} %`;

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['top']}>
      <View className="flex-row items-center px-5 pt-2 pb-2">
        <Pressable onPress={() => router.back()} className="p-1 mr-2" accessibilityRole="button" accessibilityLabel={t('Retour')}>
          <ChevronLeft color={colors.ink} size={26} />
        </Pressable>
        <Text className="font-sans-bold text-lg text-ink">{t('Tarif consultation')}</Text>
      </View>
      <View className="px-5 pt-2">
        {loading ? <ActivityIndicator color={colors.accent} /> : null}
        {error ? <Text className="font-sans-semibold text-sm text-danger mb-3">{error}</Text> : null}
        {!loading && !error ? (
          <>
            {[
              { label: t('Tarif de la consultation'), value: amount(data?.gross) },
              { label: t('Frais de service de la plateforme'), value: percent },
              { label: t('Montant net perçu'), value: amount(data?.net) },
            ].map((row) => (
              <Card key={row.label} className="mb-3">
                <Text className="font-sans text-xs text-muted">{row.label}</Text>
                <Text className="font-serif-bold text-2xl text-ink mt-1">{row.value}</Text>
              </Card>
            ))}
            <Text className="font-sans text-sm text-muted">
              {t('Le tarif est fixé par la plateforme et ne peut pas être modifié ici.')}
            </Text>
          </>
        ) : null}
      </View>
    </SafeAreaView>
  );
}
