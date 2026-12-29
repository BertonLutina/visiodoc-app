import React from 'react';
import { Linking, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  User as UserIcon,
  Stethoscope,
  CalendarClock,
  Star,
  Brain,
  Bell,
  FileText,
  HelpCircle,
  LogOut,
  CheckCircle2,
} from 'lucide-react-native';
import { AvatarPicker } from '@/components/AvatarPicker';
import { colors } from '@/theme/colors';
import { Button } from '@/components/ui';
import { BigTitle, ListGroup, ListRow, Panel, QuickActions, Screen } from '@/components/layout';
import { useAuth } from '@/contexts/AuthContext';
import { BiometricToggleRow } from '@/components/BiometricToggleRow';
import { PreferencesSection } from '@/components/PreferencesSection';
import { LegalAccountSection, SUPPORT_EMAIL } from '@/components/LegalAccountSection';
import { AcceptsChildrenSwitch } from '@/components/AcceptsChildren';
import { providerGate } from '@/services/accessPolicy';
import { useAsync } from '@/hooks/useAsync';
import { useFocusEffect } from 'expo-router';
import { getMySpecializations } from '@/services/providerApi';
import { joinSpecializations } from '@/services/specializations';
import { PhoneInvite } from '@/components/PhoneInvite';
import { useT } from '@/i18n';

export default function ProviderProfile() {
  const t = useT();
  const { user, logout } = useAuth();
  // Seules les données réelles du compte s'affichent ici : aucun tarif, plan ou horaire inventé par le client.
  const fullAccess = !!user && providerGate(user.doctorStatus, user.isActive) === 'full';
  const { data: specs, refresh: refreshSpecs } = useAsync(() => getMySpecializations(user?.id ?? ''), [user?.id]);
  useFocusEffect(
    React.useCallback(() => {
      refreshSpecs();
    }, [user?.id]),
  );
  const specLabel = specs && specs.length ? joinSpecializations(specs) : undefined;

  const displayName = user
    ? `Dr. ${user.firstName} ${user.lastName}`.trim()
    : 'Dr.';
  const initials = user
    ? `${(user.firstName ?? '').charAt(0)}${(user.lastName ?? '').charAt(0)}`.toUpperCase() || 'DR'
    : 'DR';

  const rows = [
    { icon: UserIcon, label: 'Mon profil', value: 'Infos personnelles', onPress: () => router.push('/profile-edit') },
    { icon: Stethoscope, label: 'Spécialisation', value: specLabel, onPress: () => router.push('/provider/specializations') },
    { icon: CalendarClock, label: 'Disponibilités', onPress: () => router.push('/provider/availability') },
    {
      icon: Star,
      label: 'Abonnement',
      value: fullAccess ? 'Abonnement actif' : undefined,
      onPress: () => router.push('/provider/subscription'),
    },
    { icon: Brain, label: 'Analyse IA', value: 'Bientôt disponible', disabled: true },
    { icon: FileText, label: 'Mon dossier', value: 'Documents à fournir', onPress: () => router.push('/provider/documents') },
    { icon: Bell, label: 'Notifications', onPress: () => router.push('/notifications') },
    {
      icon: HelpCircle,
      label: 'Aide & Support',
      onPress: () => Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=Aide%20VisioDoc`),
    },
  ];

  const onLogout = async () => {
    await logout();
    router.replace('/(auth)/login-provider');
  };

  return (
    <Screen tone="provider" tabs>
      <View className="flex-row items-center mt-2 mb-4">
        <AvatarPicker initials={initials} size={88} tone="clay" />
        <View className="flex-1 ml-4">
          <BigTitle text={displayName} lightWords={2} size={25} className="" />
          <Text className="font-sans text-muted mt-1" style={{ fontSize: 14.5 }}>{specLabel ?? t('Praticien')}</Text>
        </View>
      </View>
      {fullAccess ? (
        <Panel className="mb-4 flex-row items-center" style={{ paddingVertical: 14 }}>
          <CheckCircle2 color={colors.primary} size={22} />
          <Text className="font-sans-extrabold text-primary ml-2.5" style={{ fontSize: 15 }}>{t('✓ Compte validé · Actif').replace(/^✓\s*/, '')}</Text>
        </Panel>
      ) : null}

      <PhoneInvite />

      <QuickActions items={rows.slice(0, 3).map((r) => ({ key: r.label, label: t(r.label), icon: r.icon, onPress: r.onPress }))} />
      <ListGroup className="mt-5">
        {rows.slice(3).map((r) => (
          <ListRow key={r.label} icon={r.icon} title={t(r.label)} sub={r.value ? t(r.value) : null} disabled={r.disabled} onPress={r.disabled ? undefined : r.onPress} />
        ))}
      </ListGroup>

      {user?.id ? <AcceptsChildrenSwitch userId={user.id} /> : null}

      <PreferencesSection tone="accent" />
      <BiometricToggleRow tone="accent" />
      <LegalAccountSection />

      <Button label={t('Se déconnecter')} variant="danger" icon={LogOut} onPress={onLogout} className="mt-5" />
    </Screen>
  );
}
