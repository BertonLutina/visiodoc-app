import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Plus, Send, Clock, Smartphone, ArrowDownLeft, ArrowUpRight } from 'lucide-react-native';
import { ErrorNote } from '@/components/ui';
import { BigTitle, FilledCard, IconTile, ListGroup, ListRow, Panel, QuickActions, Screen, SectionHeader } from '@/components/layout';
import { formatMoney } from '@/utils/format';
import { colors } from '@/theme/colors';
import { getCountry } from '@/config/countries';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { getWallet } from '@/services/patientApi';
import { appLocale, useT } from '@/i18n';

export default function WalletScreen() {
  const t = useT();
  const { user } = useAuth();
  const country = getCountry(user?.countryCode ?? 'CD');
  const uid = user?.id ?? '';
  const { data: wallet, loading, error, refresh, refreshing } = useAsync(() => getWallet(uid), [uid]);
  const transactions = wallet?.transactions ?? [];

  // Retour sur l'écran (ex. après une annulation crédité) : relit solde et transactions.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const [pulling, setPulling] = useState(false);
  const onRefresh = async () => {
    setPulling(true);
    await refresh();
    setPulling(false);
  };

  return (
    <Screen tabs refreshing={pulling || refreshing} onRefresh={onRefresh}>
      <BigTitle bold={t('Portefeuille')} />

      <FilledCard>
        <Text className="text-white/80 font-sans-semibold" style={{ fontSize: 14 }}>{t('Solde de ton avoir')}</Text>
        {loading ? (
          <ActivityIndicator color={colors.white} style={{ marginTop: 16, marginBottom: 8, alignSelf: 'flex-start' }} />
        ) : (
          <Text className="text-white font-sans-extrabold mt-1" style={{ fontSize: 42, letterSpacing: -1.2 }} adjustsFontSizeToFit numberOfLines={1}>
            {(wallet?.balance ?? 0).toLocaleString(appLocale())}
            <Text className="font-sans" style={{ fontSize: 22 }}> {country.currency.symbol}</Text>
          </Text>
        )}
        <Text className="text-white/80 text-sm font-sans">{country.name}</Text>
        <View className="flex-row justify-between mt-5">
          {[
            { icon: Plus, label: 'Recharger' },
            { icon: Send, label: 'Envoyer' },
            { icon: Clock, label: 'Historique' },
          ].map((a) => (
            <Pressable key={a.label} className="items-center flex-1">
              <View className="items-center justify-center mb-2" style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(255,255,255,0.2)' }}>
                <a.icon color={colors.white} size={22} />
              </View>
              <Text className="text-white font-sans-bold" style={{ fontSize: 13 }}>{t(a.label)}</Text>
            </Pressable>
          ))}
        </View>
      </FilledCard>

      {/* Moyens de paiement du pays du patient (RDC : M-Pesa, Orange Money, Airtel Money) */}
      <SectionHeader title={t('Méthodes de paiement')} />
      <QuickActions items={country.paymentMethods.map((label) => ({ icon: Smartphone, label }))} />

      <SectionHeader title={t('Transactions récentes')} />
      <ErrorNote>{error}</ErrorNote>
      {loading && transactions.length === 0 ? <ActivityIndicator color={colors.primary} style={{ marginTop: 16 }} /> : null}
      {!loading && transactions.length === 0 ? (
        <Panel>
          <Text className="text-center font-sans text-muted py-2">{t('Aucune transaction pour le moment.')}</Text>
        </Panel>
      ) : null}
      {transactions.length > 0 ? (
        <ListGroup>
          {transactions.map((tx) => {
            const credit = tx.amount > 0;
            return (
              <ListRow
                key={tx.id}
                left={<IconTile icon={credit ? ArrowDownLeft : ArrowUpRight} danger={!credit} />}
                title={`${t(tx.label)}${tx.method ? ` · Dr. ${tx.method}` : ''}`}
                sub={tx.date}
                right={
                  <Text className="font-sans-extrabold" style={{ fontSize: 15, color: credit ? colors.primary : '#C22020' }}>
                    {credit ? '+' : ''}
                    {formatMoney(tx.amount, country)}
                  </Text>
                }
              />
            );
          })}
        </ListGroup>
      ) : null}
    </Screen>
  );
}
