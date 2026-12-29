import React from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { Coins, Percent } from 'lucide-react-native';
import { ErrorNote } from '@/components/ui';
import { FilledCard, ListGroup, ListRow, Screen, TopBar } from '@/components/layout';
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
    <Screen tone="provider" header={<TopBar title={t('Tarif consultation')} />}>
      {loading ? <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} /> : null}
      <ErrorNote>{error}</ErrorNote>
      {!loading && !error ? (
        <>
          <FilledCard className="mb-4">
            <Text className="font-sans-semibold text-white" style={{ fontSize: 14.5 }}>{t('Montant net perçu')}</Text>
            <Text className="font-sans-extrabold text-white mt-1" style={{ fontSize: 38, letterSpacing: -1.2 }} numberOfLines={1} adjustsFontSizeToFit>{amount(data?.net)}</Text>
          </FilledCard>
          <ListGroup>
            <ListRow icon={Coins} title={t('Tarif de la consultation')} right={<Text className="font-sans-extrabold text-ink" style={{ fontSize: 16 }}>{amount(data?.gross)}</Text>} />
            <ListRow icon={Percent} title={t('Frais de service de la plateforme')} right={<Text className="font-sans-extrabold text-ink" style={{ fontSize: 16 }}>{percent}</Text>} />
          </ListGroup>
          <Text className="font-sans text-muted mt-4 mx-1" style={{ fontSize: 14, lineHeight: 21 }}>{t('Le tarif est fixé par la plateforme et ne peut pas être modifié ici.')}</Text>
        </>
      ) : null}
    </Screen>
  );
}
