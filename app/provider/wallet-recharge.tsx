import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Coins } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { shadows } from '@/theme/tones';
import { Button, ErrorNote } from '@/components/ui';
import { EmptyState, ListRow, Panel, Screen, SectionHeader, TopBar } from '@/components/layout';
import { useT } from '@/i18n';
import { useAuth } from '@/contexts/AuthContext';
import { MobileMoneyModal } from '@/components/MobileMoneyModal';
import {
  computeWalletRechargeTotal,
  getMyWalletRechargePrice,
  type WalletRechargePrice,
} from '@/services/mobileMoney';

const QUANTITIES: readonly (5 | 10 | 20 | 50 | 100)[] = [5, 10, 20, 50, 100];

export default function WalletRechargeScreen() {
  const t = useT();
  const { user } = useAuth();
  const [price, setPrice] = useState<WalletRechargePrice | null>(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState<5 | 10 | 20 | 50 | 100>(10);
  const [showMobileMoney, setShowMobileMoney] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getMyWalletRechargePrice()
      .then((res) => {
        if (!cancelled) setPrice(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const payCurrency: 'USD' | 'CDF' = price?.priceCurrency === 'USD' ? 'USD' : 'CDF';
  const total = price
    ? computeWalletRechargeTotal(price.unitPrice, quantity, price.priceCurrency, payCurrency)
    : null;

  return (
    <Screen
      tone="provider"
      header={<TopBar title={t("Recharger mes appels IA")} />}
      footer={
        total && 'amount' in total ? (
          <Button label={`${t('Payer')} ${total.amount.toLocaleString('fr-FR')} ${total.currency}`} arrow onPress={() => setShowMobileMoney(true)} />
        ) : undefined
      }
    >
      {loading ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 32 }} />
      ) : !price ? (
        <EmptyState icon={Coins} title={t("Le tarif de recharge n'est pas disponible pour le moment.")} />
      ) : (
        <>
          <Panel style={{ paddingVertical: 5 }}>
            <ListRow icon={Coins} title={`${price.unitPrice.toLocaleString('fr-FR')} ${price.priceCurrency}`} sub={t("Tarif unitaire par appel")} />
          </Panel>

          <SectionHeader title={t("Choisis un forfait d'appels")} />
          <View className="flex-row flex-wrap" style={{ margin: -5 }}>
            {QUANTITIES.map((q) => {
              const on = quantity === q;
              return (
                <View key={q} style={{ width: `${100 / 3}%`, padding: 5 }}>
                  <Pressable
                    onPress={() => setQuantity(q)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    className="items-center justify-center"
                    style={[{ minHeight: 100, borderRadius: 24, backgroundColor: on ? colors.accent : colors.white }, shadows.card]}
                  >
                    <Text className={`font-sans-extrabold ${on ? 'text-white' : 'text-ink'}`} style={{ fontSize: 28 }}>{q}</Text>
                    <Text className={`font-sans-semibold ${on ? 'text-white' : 'text-muted'}`} style={{ fontSize: 13 }}>{t('appels')}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
          {total && 'error' in total ? <ErrorNote className="mt-5">{total.error}</ErrorNote> : null}
        </>
      )}

      <MobileMoneyModal
        visible={showMobileMoney}
        target={{ kind: 'wallet_recharge', quantity, currency: payCurrency }}
        userPhone={user?.phone}
        amountLabel={
          total && 'amount' in total
            ? `${total.amount.toLocaleString('fr-FR')} ${total.currency}`
            : undefined
        }
        onClose={() => setShowMobileMoney(false)}
        onPaid={() => {
          setShowMobileMoney(false);
          Alert.alert(t('Paiement confirmé'), t('Tes appels IA ont été crédités.'));
          router.back();
        }}
      />
    </Screen>
  );
}
