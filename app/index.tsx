import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Brain, FolderHeart, MessageCircle, Phone, Stethoscope, User, Video, Wallet, X } from 'lucide-react-native';
import { Avatar, Button } from '@/components/ui';
import { BigTitle, IconButton, IconTile, ListRow, Panel, Screen, SectionHeader } from '@/components/layout';
import { DoctorCard } from '@/components/DoctorCard';
import { colors } from '@/theme/colors';
import { shadows, tones } from '@/theme/tones';
import { BrandLogo } from '@/components/BrandLogo';
import { BootSplash } from '@/components/BootSplash';
import { BrandGlyph } from '@/components/BrandGlyph';
import type { Doctor } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { SignInForPricing } from '@/components/SignInForPricing';
import { getDoctors } from '@/services/patientApi';
import { useT } from '@/i18n';
import { providerHomeHref } from '@/services/accessPolicy';

const services = [
  { icon: Stethoscope, title: 'Consulter', subtitle: 'Praticiens dispo.' },
  { icon: FolderHeart, title: 'Dossiers', subtitle: 'Historique médical' },
  { icon: Wallet, title: 'Wallet', subtitle: 'Recharger, payer' },
  { icon: Brain, title: 'IA Médicale', subtitle: 'Analyse symptômes' },
];

export default function PublicHome() {
  const t = useT();
  const { user, initializing } = useAuth();
  const [roleModalVisible, setRoleModalVisible] = useState(false);
  const { data: doctors, loading: doctorsLoading } = useAsync(() => getDoctors({ signedIn: !!user }), [!!user]);
  const featured = (doctors ?? []).slice(0, 2);

  const chooseRole = (href: '/(auth)/login' | '/(auth)/login-provider') => {
    setRoleModalVisible(false);
    router.push(href);
  };

  // Restauration de la session persistée : on attend avant de décider où aller.
  if (initializing) {
    return <BootSplash />;
  }

  // Déjà connecté (session restaurée) → direct vers l'espace, sans re-login.
  if (user) {
    return <Redirect href={providerHomeHref(user)} />;
  }

  return (
    <Screen
      header={
        <View className="flex-row items-center justify-between">
          <BrandLogo size={36} withWordmark />
          <Button label={t('Connexion')} variant="outline" small onPress={() => setRoleModalVisible(true)} />
        </View>
      }
    >
      <DoctorOrbit doctors={(doctors ?? []).slice(0, 4)} />
      <BigTitle
        center
        light={t('Ton professionnel de santé,')}
        bold={t('où que tu sois')}
        size={32}
        sub={t('Consulte des praticiens qualifiés par vidéo, chat ou téléphone.')}
        className="mb-6"
      />
      <Button label={t('Trouver un praticien')} arrow onPress={() => router.push('/(auth)/register')} />

      <SectionHeader title={t('Services')} />
      <View className="flex-row flex-wrap" style={{ margin: -6 }}>
        {services.map((s) => (
          <View key={s.title} style={{ width: '50%', padding: 6 }}>
            <Panel style={{ flex: 1 }}>
              <IconTile icon={s.icon} />
              <Text className="font-sans-extrabold text-ink mt-3" style={{ fontSize: 16 }}>{t(s.title)}</Text>
              <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13 }}>{t(s.subtitle)}</Text>
            </Panel>
          </View>
        ))}
      </View>

      <SectionHeader title={t('Praticiens en vedette')} />
      {doctorsLoading ? (
        <ActivityIndicator color={colors.primary} />
      ) : featured.length === 0 ? (
        <Text className="font-sans text-muted">{t('Aucun praticien trouvé.')}</Text>
      ) : (
        <>
          {featured.map((d) => (
            <DoctorCard key={d.id} doctor={d} signedIn={false} onPress={() => router.push('/(auth)/login')} />
          ))}
          <SignInForPricing signedIn={false} />
        </>
      )}

      <Modal visible={roleModalVisible} transparent animationType="slide" onRequestClose={() => setRoleModalVisible(false)}>
        <Pressable className="flex-1 justify-end" style={{ backgroundColor: 'rgba(11,42,34,0.62)' }} onPress={() => setRoleModalVisible(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{ backgroundColor: '#F8FBFA', borderTopLeftRadius: 36, borderTopRightRadius: 36, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 36 }}
          >
            <View className="self-center rounded-full mb-4" style={{ width: 44, height: 5, backgroundColor: '#CFD8D4' }} />
            <View className="flex-row items-center justify-between mb-5">
              <BigTitle bold={t('Connexion')} size={28} className="" />
              <IconButton icon={X} label={t('Fermer')} onPress={() => setRoleModalVisible(false)} />
            </View>
            <Text className="font-sans text-muted mb-4" style={{ fontSize: 15, marginTop: -14 }}>{t('Choisis ton profil')}</Text>
            <Panel className="mb-3" style={{ paddingVertical: 8 }}>
              <ListRow
                left={<IconTile icon={User} size={56} />}
                title={t('Patient')}
                sub={t('Consulter un praticien')}
                onPress={() => chooseRole('/(auth)/login')}
              />
            </Panel>
            <Panel style={{ paddingVertical: 8 }}>
              <ListRow
                left={<IconTile icon={Stethoscope} size={56} color={tones.provider.main} bg={tones.provider.soft} />}
                title={t('Praticien')}
                sub={t('Espace professionnel')}
                onPress={() => chooseRole('/(auth)/login-provider')}
              />
            </Panel>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

/** Praticiens réels de la plateforme, en orbite ; sans praticien chargé, le logo et les moyens de consultation. */
function DoctorOrbit({ doctors }: { doctors: Doctor[] }) {
  const [main, ...others] = doctors;
  const spots = [
    { left: 26, top: 34 },
    { right: 22, top: 56 },
    { left: 52, bottom: 0 },
  ] as const;
  const fallback = [Video, MessageCircle, Phone];
  const ring = (d: number) => ({
    position: 'absolute' as const,
    width: d,
    height: d,
    borderRadius: d / 2,
    borderWidth: 1.5,
    borderColor: 'rgba(15,110,86,0.18)',
    left: 150 - d / 2,
    top: 140 - d / 2,
  });
  return (
    <View className="self-center mb-4" style={{ width: 300, height: 280 }} accessible={false}>
      <View style={ring(280)} />
      <View style={ring(188)} />
      <View style={{ position: 'absolute', width: 14, height: 14, borderRadius: 7, right: 62, bottom: 38, backgroundColor: colors.soft }} />
      <View style={{ position: 'absolute', width: 9, height: 9, borderRadius: 5, left: 154, top: 8, backgroundColor: colors.accent }} />
      <View style={[{ position: 'absolute', left: 89, top: 79, borderRadius: 61, borderWidth: 5, borderColor: colors.white, backgroundColor: colors.white }, shadows.float]}>
        {main ? (
          <Avatar initials={main.initials} uri={main.avatarUrl} size={112} />
        ) : (
          <View style={{ width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryLight }}>
            <BrandGlyph size={66} color={colors.primary} cameraColor={colors.primaryLight} />
          </View>
        )}
      </View>
      {spots.map((spot, i) => {
        const d = others[i];
        const Icon = fallback[i];
        return (
          <View key={i} style={[{ position: 'absolute', borderRadius: 36, borderWidth: 4, borderColor: colors.white, backgroundColor: colors.white, ...spot }, shadows.float]}>
            {d ? (
              <Avatar initials={d.initials} uri={d.avatarUrl} size={62} />
            ) : (
              <View style={{ width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryLight }}>
                <Icon color={colors.primary} size={26} />
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}
