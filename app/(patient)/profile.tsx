import React from 'react';
import { Linking, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  User as UserIcon,
  FileText,
  Baby,
  Wallet,
  Bell,
  HelpCircle,
  LogOut,
} from 'lucide-react-native';
import { AvatarPicker } from '@/components/AvatarPicker';
import { Button } from '@/components/ui';
import { BigTitle, ListGroup, ListRow, QuickActions, Screen } from '@/components/layout';
import { getCountry } from '@/config/countries';
import { useAuth } from '@/contexts/AuthContext';
import { BiometricToggleRow } from '@/components/BiometricToggleRow';
import { PreferencesSection } from '@/components/PreferencesSection';
import { LegalAccountSection } from '@/components/LegalAccountSection';
import { PhoneInvite } from '@/components/PhoneInvite';
import { useT } from '@/i18n';

const initialsOf = (a?: string, b?: string) =>
  `${(a ?? '').charAt(0)}${(b ?? '').charAt(0)}`.toUpperCase() || 'VD';

type Row = {
  icon: typeof UserIcon;
  label: string;
  onPress?: () => void;
};

export default function PatientProfile() {
  const t = useT();
  const { user, logout } = useAuth();
  const country = getCountry(user?.countryCode ?? 'CD');
  const fullName = user ? `${user.firstName} ${user.lastName}`.trim() : t('Mon compte');

  const shortcuts: Row[] = [
    { icon: UserIcon, label: 'Modifier le profil', onPress: () => router.push('/profile-edit') },
    { icon: Baby, label: 'Mes enfants', onPress: () => router.push('/children') },
    { icon: FileText, label: 'Dossier médical', onPress: () => router.push('/records') },
  ];
  const actions: Row[] = [
    { icon: Wallet, label: 'Portefeuille', onPress: () => router.push('/(patient)/wallet') },
    { icon: Bell, label: 'Notifications', onPress: () => router.push('/notifications') },
    {
      icon: HelpCircle,
      label: 'Aide & Support',
      onPress: () => Linking.openURL('mailto:support@visiodoc.app?subject=Aide%20VisioDoc'),
    },
  ];

  const onLogout = async () => {
    await logout();
    router.replace('/(auth)/login');
  };

  return (
    <Screen tabs>
      <View className="flex-row items-center mt-2 mb-6">
        <AvatarPicker initials={initialsOf(user?.firstName, user?.lastName)} size={88} />
        <View className="flex-1 ml-4">
          <BigTitle text={fullName} size={28} className="" />
          <Text className="font-sans text-muted mt-1" style={{ fontSize: 14 }}>
            {t('Patient')} · {country.capital}, {country.name}
          </Text>
          {user?.email ? <Text className="font-sans text-xs text-muted mt-0.5">{user.email}</Text> : null}
        </View>
      </View>

      <PhoneInvite />

      <QuickActions className="mb-4" items={shortcuts.map((r) => ({ key: r.label, icon: r.icon, label: t(r.label), onPress: r.onPress }))} />
      <ListGroup>
        {actions.map((r) => (
          <ListRow key={r.label} icon={r.icon} title={t(r.label)} onPress={r.onPress} />
        ))}
      </ListGroup>

      <PreferencesSection />
      <BiometricToggleRow />
      <LegalAccountSection />

      <Button label={t('Se déconnecter')} variant="danger" icon={LogOut} className="mt-6" onPress={onLogout} />
    </Screen>
  );
}
