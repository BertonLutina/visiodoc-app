import React, { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Lock, Mail } from 'lucide-react-native';
import { Button, ErrorNote, Field } from '@/components/ui';
import { BigTitle, Screen, TopBar } from '@/components/layout';
import { authErrorMessage, isEmailNotConfirmed, providerRefusal, providerRefusalMessage } from '@/utils/authError';
import { providerHomeHref } from '@/services/accessPolicy';
import { ResendConfirmation } from '@/components/ResendConfirmation';
import { useAuth, type OAuthProvider } from '@/contexts/AuthContext';
import { SocialButtons } from '@/components/SocialButtons';
import { useT } from '@/i18n';

export default function PasswordLoginProvider() {
  const t = useT();
  const { loginProvider, signInWithProvider, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Connexion refusée parce que l'adresse n'est pas encore confirmée : propose le renvoi de l'e-mail.
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);

  const handleError = (e: any) => {
    if (isEmailNotConfirmed(e)) {
      setUnconfirmedEmail(email.trim());
      setErrorMsg(authErrorMessage(e));
    } else {
      const refusal = providerRefusal(e);
      if (refusal) Alert.alert(t('Connexion impossible'), providerRefusalMessage(refusal));
      else setErrorMsg(authErrorMessage(e));
    }
  };

  const onSubmit = async () => {
    setErrorMsg(null);
    setUnconfirmedEmail(null);
    try {
      const u = await loginProvider(email, password);
      router.replace(providerHomeHref(u));
    } catch (e: any) {
      handleError(e);
    }
  };

  const onSocial = async (provider: OAuthProvider) => {
    setErrorMsg(null);
    setUnconfirmedEmail(null);
    setBusy(true);
    try {
      const u = await signInWithProvider(provider, 'provider');
      if (u) router.replace(providerHomeHref(u));
    } catch (e: any) {
      handleError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen form tone="provider" header={<TopBar title={t('Email et mot de passe')} />}>
      <BigTitle
        text={t('Connexion praticien')}
        lightWords={1}
        sub={t('Portail praticien')}
        className="mt-2 mb-6"
      />

        <Field
          label={t('Email professionnel')}
          placeholder="a.diallo@clinic.cd"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          valid={email.includes('@') && email.includes('.')}
          icon={Mail}
        />
        <Field
          label={t('Mot de passe')}
          placeholder="••••••••"
          secureTextEntry
          icon={Lock}
          value={password}
          onChangeText={setPassword}
        />

        <Pressable className="self-end mb-6" onPress={() => router.push('/(auth)/forgot-password')}>
          <Text className="font-sans-bold text-sm text-accent">{t('Mot de passe oublié ?')}</Text>
        </Pressable>

        <ErrorNote>{errorMsg}</ErrorNote>

        {unconfirmedEmail ? (
          <View className="mb-3">
            <ResendConfirmation email={unconfirmedEmail} variant="accent" />
          </View>
        ) : null}

        <Button
          label={t('Se connecter')}
          variant="accent"
          loading={loading && !busy}
          disabled={!(email.includes('@') && email.includes('.')) || password.length === 0}
          onPress={onSubmit}
          arrow
        />
        <Button
          label={t('Créer un compte praticien')}
          variant="outline"
          className="mt-3"
          onPress={() => router.push('/(auth)/register-provider')}
        />

        <SocialButtons disabled={busy} onPress={onSocial} />

        <View className="p-4 mt-5" style={{ backgroundColor: '#FFF4E5', borderRadius: 22 }}>
          <Text className="font-sans-semibold text-amber-800 text-sm text-center">
            {t("⏳ L'accès est activé après vérification de votre compte par l'administrateur.")}
          </Text>
        </View>
    </Screen>
  );
}
