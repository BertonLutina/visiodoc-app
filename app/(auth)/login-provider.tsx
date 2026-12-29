import React from 'react';
import { Text, View } from 'react-native';
import { Link, router } from 'expo-router';
import { Mail, Smartphone, Lock } from 'lucide-react-native';
import { BackButton, BigTitle, ListRow, Panel, Screen } from '@/components/layout';
import { BrandLogo } from '@/components/BrandLogo';
import { WhatsAppIcon } from '@/components/WhatsAppIcon';
import { useT } from '@/i18n';
import { useOtpDeliveryInfo } from '@/hooks/useOtpDeliveryInfo';
import { phoneEntryDisplay } from '@/services/otpDelivery';

type Method = {
  icon: typeof Mail;
  label: string;
  sub: string;
  href: '/(auth)/password-login-provider' | '/(auth)/phone-login';
};

const methods: Method[] = [
  // Sous-titre et logo de l'entrée téléphone : canal du code donné par le serveur (voir phoneEntryDisplay).
  { icon: Smartphone, label: 'Numéro de téléphone', sub: '', href: '/(auth)/phone-login' },
  { icon: Lock, label: 'Email et mot de passe', sub: 'Connexion classique', href: '/(auth)/password-login-provider' },
];

export default function LoginProvider() {
  const t = useT();
  const phoneDisplay = phoneEntryDisplay(useOtpDeliveryInfo());
  return (
    <Screen tone="provider" header={<View className="flex-row"><BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /></View>}>
      <View className="mt-2 mb-7">
        <BrandLogo size={52} withWordmark />
      </View>
      <BigTitle
        text={t('Connexion praticien')}
        lightWords={1}
        sub={t('Portail praticien — choisissez votre méthode')}
        className="mb-6"
      />

      {methods.map((m) => {
        const isPhone = m.href === '/(auth)/phone-login';
        const sub = isPhone ? phoneDisplay.sub : m.sub;
        const whatsapp = isPhone && phoneDisplay.whatsapp;
        return (
          <Panel key={`${m.href}-${m.label}`} className="mb-3" style={{ paddingVertical: 6 }}>
            <ListRow
              left={whatsapp ? <View className="items-center justify-center" style={{ width: 46, height: 46 }}><WhatsAppIcon size={34} /></View> : undefined}
              icon={m.icon}
              title={t(m.label)}
              sub={sub ? t(sub) : null}
              onPress={() => router.push({ pathname: m.href, params: { role: 'provider' } })}
            />
          </Panel>
        );
      })}

      <View className="flex-row flex-wrap justify-center mt-6">
        <Text className="font-sans text-muted" style={{ fontSize: 15 }}>{t('Pas encore inscrit ?')} </Text>
        <Link href="/(auth)/register-provider" className="font-sans-extrabold text-accent" style={{ fontSize: 15 }}>
          {t('Créer un compte praticien')}
        </Link>
      </View>

      <Link href="/" className="text-center font-sans-medium text-muted mt-6">
        {t("← Retour à l'accueil")}
      </Link>
    </Screen>
  );
}
