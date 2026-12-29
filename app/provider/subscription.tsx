import React, { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { router } from 'expo-router';
import { CheckCircle2, CreditCard, Lock, Smartphone } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { Button } from '@/components/ui';
import { BigTitle, EmptyState, FilledCard, IconTile, Panel, Screen, TopBar } from '@/components/layout';
import { appLocale, useT } from '@/i18n';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { supabaseConfigured } from '@/lib/supabase';
import { getCountry } from '@/config/countries';
import { formatMoney } from '@/utils/format';
import { createBusyLock } from '@/utils/busyLock';
import { createOpenPaymentWidget, paymentWidgetPreflight } from '@/services/paymentWidget';
import { subscriptionScreenState } from '@/services/accessPolicy';
import {
  createSingleSuccessNotifier,
  getSubscriptionState,
  paySubscriptionWithCard,
  startSubscriptionPayment,
  type SubscriptionPaymentChannel,
  type SubscriptionPlan,
} from '@/services/subscription';
import { MobileMoneyModal } from '@/components/MobileMoneyModal';

export default function Subscription() {
  const t = useT();
  const { user, logout } = useAuth();
  const { showLogout, showBack } = subscriptionScreenState(user);
  const country = getCountry(user?.countryCode ?? 'CD');
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan>('monthly');
  const [submitting, setSubmitting] = useState(false);
  const [mmSubscriptionId, setMmSubscriptionId] = useState<string | null>(null);
  const payLock = useRef(createBusyLock()).current;
  const successGuardRef = useRef<(() => Promise<void>) | null>(null);

  const {
    data: subState,
    loading,
    reload,
  } = useAsync(
    () => (supabaseConfigured && user?.id ? getSubscriptionState(user.id) : Promise.resolve({ prices: null, active: null })),
    [user?.id],
  );

  const onLogout = async () => {
    await logout();
    router.replace('/(auth)/login-provider');
  };

  const resetSuccessGuard = () => {
    successGuardRef.current = createSingleSuccessNotifier(async () => {
      await reload();
      Alert.alert(t('Abonnement activé'), t('Ton abonnement praticien est maintenant actif.'));
    });
  };

  const triggerSuccessOnce = async () => {
    if (!successGuardRef.current) {
      resetSuccessGuard();
    }
    await successGuardRef.current?.();
  };

  const prices = subState?.prices ?? null;
  const active = subState?.active ?? null;
  const selectedAmount = prices ? (selectedPlan === 'monthly' ? prices.monthly : prices.annual) : 0;
  const amountLabel = prices ? formatMoney(selectedAmount, country) : undefined;
  const isCdf = prices?.currencyCode === 'CDF';

  const startPayment = (channel: SubscriptionPaymentChannel) => {
    if (!user?.id || !prices) return;
    if (channel === 'card' && !paymentWidgetPreflight(prices.currencyCode).ok) {
      Alert.alert(t('Paiement indisponible.'), t("Le paiement n'est pas disponible pour le moment. Réessaie plus tard."));
      return;
    }

    resetSuccessGuard();

    void payLock.run(async () => {
      setSubmitting(true);
      try {
        const res = await startSubscriptionPayment({
          providerId: user.id,
          plan: selectedPlan,
          amount: selectedAmount,
          currencyCode: prices.currencyCode,
          channel,
          openPaymentWidget: createOpenPaymentWidget({
            amount: selectedAmount,
            currency: prices.currencyCode,
            customerId: user.id,
            customerName: `${user.firstName} ${user.lastName}`.trim(),
            customerEmail: user.email ?? '',
            payItemName: selectedPlan === 'monthly' ? t('Abonnement mensuel') : t('Abonnement annuel'),
          }),
        });

        if (res.channel === 'mobile_money') {
          setMmSubscriptionId(res.subscriptionId);
        } else if (res.status === 'confirmed') {
          await triggerSuccessOnce();
        }
      } catch (e: any) {
        Alert.alert(t('Erreur'), e?.message ?? t('Impossible de démarrer le paiement.'));
      } finally {
        setSubmitting(false);
      }
    });
  };

  const switchToCardFromModal = () => {
    const subscriptionId = mmSubscriptionId;
    setMmSubscriptionId(null);
    if (!subscriptionId || !user?.id || !prices) return;

    if (!paymentWidgetPreflight(prices.currencyCode).ok) {
      Alert.alert(t('Paiement indisponible.'), t("Le paiement n'est pas disponible pour le moment. Réessaie plus tard."));
      return;
    }

    void payLock.run(async () => {
      setSubmitting(true);
      try {
        const res = await paySubscriptionWithCard(
          subscriptionId,
          createOpenPaymentWidget({
            amount: selectedAmount,
            currency: prices.currencyCode,
            customerId: user.id,
            customerName: `${user.firstName} ${user.lastName}`.trim(),
            customerEmail: user.email ?? '',
            payItemName: selectedPlan === 'monthly' ? t('Abonnement mensuel') : t('Abonnement annuel'),
          }),
        );
        if (res.status === 'confirmed') {
          await triggerSuccessOnce();
        }
      } catch (e: any) {
        Alert.alert(t('Erreur'), e?.message ?? t('Impossible de démarrer le paiement.'));
      } finally {
        setSubmitting(false);
      }
    });
  };

  const payButtons = prices && !loading ? (
    <>
      {isCdf ? <Button label={t('Payer par Mobile Money')} icon={Smartphone} loading={submitting} onPress={() => startPayment('mobile_money')} /> : null}
      <Button
        label={t('Payer par carte bancaire')}
        icon={CreditCard}
        variant={isCdf ? 'outline' : 'primary'}
        disabled={isCdf && submitting}
        loading={!isCdf && submitting}
        onPress={() => startPayment('card')}
      />
    </>
  ) : null;

  return (
    <Screen
      tone="provider"
      header={
        showBack ? (
          <TopBar title={t('Abonnement')} />
        ) : (
          <Text className="font-sans-extrabold text-ink text-center" style={{ fontSize: 18, lineHeight: 48 }} accessibilityRole="header">{t('Abonnement')}</Text>
        )
      }
      footer={
        payButtons || showLogout ? (
          <>
            {payButtons}
            {showLogout ? <Button label={t('Se déconnecter')} variant="ghost" small onPress={onLogout} /> : null}
          </>
        ) : undefined
      }
    >
      {loading ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 48 }} />
      ) : !prices ? (
        <EmptyState icon={Lock} title={t("L'abonnement sera bientôt disponible dans l'application. Ton accès est limité en attendant.")} />
      ) : (
        <>
          {active ? (
            <Panel className="mb-5 flex-row items-center">
              <IconTile icon={CheckCircle2} color={colors.primary} bg="#E1F5EE" />
              <View className="flex-1 ml-3">
                <Text className="font-sans-extrabold text-ink" style={{ fontSize: 15.5 }}>
                  {active.plan === 'annual' ? t('Abonnement annuel actif') : t('Abonnement mensuel actif')}
                </Text>
                {active.expiresAt ? (
                  <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13.5 }}>
                    {t("Valable jusqu'au {date}", { date: new Date(active.expiresAt).toLocaleDateString(appLocale()) })}
                  </Text>
                ) : null}
              </View>
            </Panel>
          ) : null}

          <BigTitle text={t('Choisis ton forfait')} size={30} />

          {(['monthly', 'annual'] as const).map((plan) => {
            const price = formatMoney(plan === 'monthly' ? prices.monthly : prices.annual, country);
            const on = selectedPlan === plan;
            const fg = on ? 'text-white' : 'text-ink';
            const body = (
              <>
                <View className="flex-row items-center justify-between">
                  <Text className={`font-sans-extrabold ${fg}`} style={{ fontSize: 18 }}>{plan === 'monthly' ? t('Forfait mensuel') : t('Forfait annuel')}</Text>
                  {on ? <CheckCircle2 color={colors.white} size={26} /> : <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#CFD8D4' }} />}
                </View>
                <Text className={`font-sans-extrabold mt-3 ${fg}`} style={{ fontSize: 32, letterSpacing: -0.9 }} numberOfLines={1} adjustsFontSizeToFit>{price}</Text>
                <Text className={`font-sans-medium mt-0.5 ${on ? 'text-white' : 'text-muted'}`} style={{ fontSize: 14 }}>{plan === 'monthly' ? t('Renouvellement 30 jours') : t('Accès complet 12 mois')}</Text>
              </>
            );
            return (
              <View key={plan} className="mb-3" accessibilityState={{ selected: on }}>
                {on ? <FilledCard onPress={() => setSelectedPlan(plan)}>{body}</FilledCard> : <Panel onPress={() => setSelectedPlan(plan)} style={{ padding: 18 }}>{body}</Panel>}
              </View>
            );
          })}
        </>
      )}

      <MobileMoneyModal
        visible={mmSubscriptionId !== null}
        target={mmSubscriptionId ? { kind: 'subscription', subscriptionId: mmSubscriptionId } : null}
        userPhone={user?.phone}
        amountLabel={amountLabel}
        onClose={() => setMmSubscriptionId(null)}
        onPaid={async () => {
          setMmSubscriptionId(null);
          await triggerSuccessOnce();
        }}
        onSwitchToCard={switchToCardFromModal}
      />
    </Screen>
  );
}
