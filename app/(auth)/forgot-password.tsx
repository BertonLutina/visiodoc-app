import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { KeyRound, Mail, MailCheck } from 'lucide-react-native';
import { Button, ErrorNote, Field } from '@/components/ui';
import { colors } from '@/theme/colors';
import { BigTitle, Ring, Screen, TopBar } from '@/components/layout';
import { authErrorMessage } from '@/utils/authError';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/i18n';

export default function ForgotPassword() {
  const t = useT();
  const { sendPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const emailValid = email.includes('@') && email.includes('.');

  const onSend = async () => {
    setErrorMsg(null);
    setSending(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
    } catch (e: any) {
      setErrorMsg(authErrorMessage(e));
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen form header={<TopBar title={t('Mot de passe oublié')} />}>
      <View className="items-center mt-6 mb-7">
        <Ring value={sent ? 100 : 72} size={150} stroke={10}>
          {sent ? <MailCheck color={colors.primary} size={50} /> : <KeyRound color={colors.primary} size={50} />}
        </Ring>
      </View>
      <BigTitle
        text={sent ? t('Email envoyé') : t('Réinitialiser')}
        sub={
          sent
            ? t('Si un compte existe pour {email}, vous recevrez un lien pour choisir un nouveau mot de passe.', { email })
            : t('Entrez votre email, on vous envoie un lien de réinitialisation.')
        }
        className="mb-6"
      />

        {sent ? (
          <Button label={t('Retour à la connexion')} onPress={() => router.back()} />
        ) : (
          <>
            <Field
              label={t('Adresse email')}
              placeholder="marie.konate@gmail.com"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              valid={emailValid}
              icon={Mail}
            />
            <ErrorNote>{errorMsg}</ErrorNote>
            <Button label={t('Envoyer le lien')} loading={sending} disabled={!emailValid} onPress={onSend} arrow />
          </>
        )}
    </Screen>
  );
}
