import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Link, router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Mail, Smartphone, Lock, ChevronRight } from 'lucide-react-native';
import { ScreenTitle } from '@/components/ui';
import { colors } from '@/theme/colors';
import { BrandGlyph } from '@/components/BrandGlyph';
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
    <SafeAreaView className="flex-1 bg-bg" edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 56 }}>
        <View className="items-center mb-10">
          <View className="w-14 h-14 rounded-3xl bg-accent items-center justify-center mb-4">
            <BrandGlyph size={36} color={colors.white} cameraColor={colors.accent} />
          </View>
          <ScreenTitle center>{t('Connexion praticien')}</ScreenTitle>
          <Text className="font-sans text-base text-muted mt-2 text-center">
            {t('Portail praticien — choisissez votre méthode')}
          </Text>
        </View>

        {methods.map((m) => {
          const isPhone = m.href === '/(auth)/phone-login';
          const sub = isPhone ? phoneDisplay.sub : m.sub;
          const whatsapp = isPhone && phoneDisplay.whatsapp;
          return (
          <Pressable
            key={`${m.href}-${m.label}`}
            onPress={() => router.push({ pathname: m.href, params: { role: 'provider' } })}
            className="flex-row items-center bg-surface border border-line rounded-3xl p-4 mb-3"
          >
            <View className="w-12 h-12 rounded-2xl items-center justify-center mr-3.5 bg-accent-50">
              {whatsapp ? <WhatsAppIcon size={30} /> : <m.icon color={colors.accent} size={22} />}
            </View>
            <View className="flex-1">
              <Text className="font-sans-bold text-ink text-base">{t(m.label)}</Text>
              <Text className="font-sans text-sm text-muted mt-0.5">{t(sub)}</Text>
            </View>
            <ChevronRight color={colors.muted} size={20} />
          </Pressable>
          );
        })}

        <View className="flex-row justify-center mt-6">
          <Text className="font-sans text-muted">{t('Pas encore inscrit ?')} </Text>
          <Link href="/(auth)/register-provider" className="font-sans-bold text-accent">
            {t('Créer un compte praticien')}
          </Link>
        </View>

        <Link href="/" className="text-center font-sans-medium text-muted mt-8">
          {t("← Retour à l'accueil")}
        </Link>
      </ScrollView>
    </SafeAreaView>
  );
}
