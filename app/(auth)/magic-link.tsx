import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Mail, MailCheck } from 'lucide-react-native';
import { Button, ErrorNote, Field } from '@/components/ui';
import { colors } from '@/theme/colors';
import { BigTitle, Ring, Screen, TopBar } from '@/components/layout';
import { magicLinkCooldownRemaining, magicLinkErrorMessage } from '@/services/magicLink';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/i18n';

/**
 * Lien magique patient (même flux que le web) : on demande l'e-mail, la personne ouvre le lien reçu
 * sur cet appareil (`/auth/verify?token=…`, écran `app/auth/verify.tsx`). Aucun code à saisir.
 */
export default function MagicLinkLogin() {
  const t = useT();
  const { sendMagicLink } = useAuth();

  const [step, setStep] = useState<'email' | 'sent'>('email');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // Temporisation de 60 s entre deux envois (règle du serveur), par adresse et conservée hors de l'écran.
  const [now, setNow] = useState(() => Date.now());

  const emailValid = email.includes('@') && email.includes('.');
  const remaining = magicLinkCooldownRemaining(email, now);

  useEffect(() => {
    if (remaining <= 0) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [remaining > 0]);

  const onSend = async () => {
    if (sending || remaining > 0) return;
    setErrorMsg(null);
    setSending(true);
    try {
      await sendMagicLink(email);
      setNow(Date.now());
      setStep('sent');
    } catch (e: any) {
      setErrorMsg(magicLinkErrorMessage(e));
    } finally {
      setSending(false);
    }
  };

  const tint = colors.primary;

  return (
    <Screen
      form
      header={<TopBar title={t('Connexion sans mot de passe')} onBack={() => (step === 'sent' ? setStep('email') : router.back())} />}
    >
      <View className="items-center mt-6 mb-7">
        <Ring value={step === 'sent' ? 100 : 72} size={150} stroke={10}>
          {step === 'sent' ? <MailCheck color={tint} size={50} /> : <Mail color={tint} size={50} />}
        </Ring>
      </View>
      <BigTitle
        text={step === 'email' ? t('Recevez un lien magique') : t('Vérifiez vos e-mails')}
        sub={
          step === 'email'
            ? t('On vous envoie un lien de connexion par email. Ouvrez-le sur cet appareil.')
            : t(
                "Si un compte patient existe pour {email}, un lien de connexion vient d'être envoyé. Il est valable 15 minutes et ne s'utilise qu'une fois.",
                { email: email.trim() },
              )
        }
        className="mb-6"
      />

        {step === 'email' ? (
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
            <Text className="font-sans text-sm text-muted mb-3">
              {t('Réservé aux patients. Les praticiens se connectent avec leur mot de passe ou leur numéro de téléphone.')}
            </Text>
            <ErrorNote>{errorMsg}</ErrorNote>
            <Button
              label={remaining > 0 ? t('Renvoyer le lien ({seconds} s)', { seconds: remaining }) : t('Envoyer le lien')}
              loading={sending}
              disabled={!emailValid || remaining > 0}
              onPress={onSend}
              arrow
            />
          </>
        ) : (
          <>
            <ErrorNote>{errorMsg}</ErrorNote>
            <Pressable onPress={onSend} disabled={sending || remaining > 0} className="mt-2 items-center">
              <Text className="font-sans-semibold text-sm" style={{ color: remaining > 0 ? colors.muted : tint }}>
                {sending
                  ? t('Envoi…')
                  : remaining > 0
                    ? t('Renvoyer le lien ({seconds} s)', { seconds: remaining })
                    : t('Renvoyer le lien')}
              </Text>
            </Pressable>
            <Pressable onPress={() => setStep('email')} className="mt-4 items-center">
              <Text className="font-sans-semibold text-sm text-muted">{t("Changer d'adresse")}</Text>
            </Pressable>
          </>
        )}
    </Screen>
  );
}
