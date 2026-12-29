import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Mail } from 'lucide-react-native';
import { Button, ErrorNote, Field } from '@/components/ui';
import { AvatarPicker } from '@/components/AvatarPicker';
import { CountryPicker } from '@/components/CountryPicker';
import { PhoneField } from '@/components/PhoneField';
import { toneForRole } from '@/theme/tones';
import { Screen, TopBar } from '@/components/layout';
import { authErrorMessage } from '@/utils/authError';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/i18n';

export default function ProfileEdit() {
  const t = useT();
  const { user, updateProfile, loading } = useAuth();
  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [countryCode, setCountryCode] = useState(user?.countryCode ?? 'CD');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const onSave = async () => {
    setErrorMsg(null);
    try {
      // Un champ vidé n'efface pas le numéro existant (suppression non proposée : un compte créé par téléphone
      // n'aurait plus de moyen de connexion).
      await updateProfile({ firstName, lastName, ...(phone ? { phone } : {}), countryCode });
      router.back();
    } catch (e: any) {
      setErrorMsg(authErrorMessage(e));
    }
  };

  return (
    <Screen form tone={toneForRole(user?.role)} header={<TopBar title={t('Modifier le profil')} />}>
      <View className="items-center mt-2 mb-7">
        <AvatarPicker
          initials={`${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || 'VD'}
          size={116}
          tone={user?.role === 'provider' ? 'clay' : 'primary'}
        />
        <Text className="font-sans text-muted mt-3" style={{ fontSize: 14 }}>{t('Touchez la photo pour la modifier')}</Text>
      </View>
        <Field label={t('Prénom')} placeholder="Marie" value={firstName} onChangeText={setFirstName} />
        <Field label={t('Nom')} placeholder="Konaté" value={lastName} onChangeText={setLastName} />
        <PhoneField label={t('Téléphone (facultatif)')} initialValue={user?.phone ?? ''} onChange={setPhone} />
        <CountryPicker label={t('Visiodoc du compte')} value={countryCode} onSelect={(c) => setCountryCode(c.code)} />

        {user?.email ? (
          <Field label={t('Email')} value={user.email} icon={Mail} editable={false} hint={t("L'email ne peut pas être modifié ici.")} />
        ) : null}

        <ErrorNote>{errorMsg}</ErrorNote>

        <Button label={t('Enregistrer')} loading={loading} onPress={onSave} arrow className="mt-2" />
    </Screen>
  );
}
