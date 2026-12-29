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
  href: '/(auth)/password-login' | '/(auth)/magic-link' | '/(auth)/phone-login';
};

const methods: Method[] = [
  {
    icon: Smartphone,
    label: 'Numéro de téléphone',
    // Sous-titre et logo : canal du code donné par le serveur (voir phoneEntryDisplay).
    sub: '',
    href: '/(auth)/phone-login',
  },
  {
    icon: Lock,
    label: 'Email et mot de passe',
    sub: 'Connexion classique',
    href: '/(auth)/password-login',
  },
  {
    icon: Mail,
    label: 'Lien magique par email',
    sub: 'Sans mot de passe',
    href: '/(auth)/magic-link',
  },
];

export default function LoginPatient() {
  const t = useT();
  const phoneDisplay = phoneEntryDisplay(useOtpDeliveryInfo());
  return (
    <Screen header={<View className="flex-row"><BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /></View>}>
      <View className="mt-2 mb-7">
        <BrandLogo size={52} withWordmark />
      </View>
      <BigTitle
        text={t('Content de vous revoir')}
        lightWords={2}
        sub={t('Choisissez votre méthode de connexion')}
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
              onPress={() => router.push({ pathname: m.href, params: { role: 'patient' } })}
            />
          </Panel>
        );
      })}

      <View className="flex-row flex-wrap justify-center mt-6">
        <Text className="font-sans text-muted" style={{ fontSize: 15 }}>{t('Pas encore de compte ?')} </Text>
        <Link href="/(auth)/register" className="font-sans-extrabold text-primary" style={{ fontSize: 15 }}>
          {t('Créer un compte')}
        </Link>
      </View>

      <Link href="/" className="text-center font-sans-medium text-muted mt-6">
        {t("← Retour à l'accueil")}
      </Link>
    </Screen>
  );
}
