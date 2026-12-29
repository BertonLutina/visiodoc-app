import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Link, router } from 'expo-router';
import { Mail, MailCheck } from 'lucide-react-native';
import { Button, ErrorNote, Field } from '@/components/ui';
import { BackButton, BigTitle, Ring, Screen } from '@/components/layout';
import { colors } from '@/theme/colors';
import { CountryPicker } from '@/components/CountryPicker';
import { PhoneField } from '@/components/PhoneField';
import { CityCommuneFields } from '@/components/CityCommuneFields';
import { countryUsesPostnom } from '@/config/countries';
import { identityNamesComplete } from '@/utils/identityNames';
import { PasswordField } from '@/components/PasswordField';
import { GenderField } from '@/components/GenderField';
import { DateField } from '@/components/DateField';
import { ResendConfirmation } from '@/components/ResendConfirmation';
import { passwordIssue } from '@/services/passwordPolicy';
import { registerPatientErrorMessage, type Gender } from '@/services/registration';
import { birthDateIssue, birthDateMessage } from '@/utils/birthDate';
import { LegalNotice, HealthConsentCheckbox } from '@/components/LegalConsent';
import { healthConsentIssue } from '@/services/legal';
import { HEALTH_CONSENT_DEFAULT } from '@/config/legalVersions';
import { useAuth } from '@/contexts/AuthContext';
import { BrandLogo } from '@/components/BrandLogo';
import { useT } from '@/i18n';

export default function RegisterPatient() {
  const t = useT();
  const { registerPatient, loading } = useAuth();
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    postNom: '',
    email: '',
    phone: '',
    password: '',
    city: '',
    commune: '',
  });
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [healthConsent, setHealthConsent] = useState<boolean>(HEALTH_CONSENT_DEFAULT); // décision produit, voir legalVersions.ts
  const [gender, setGender] = useState<Gender | null>(null); // aucun choix par défaut
  const [countryCode, setCountryCode] = useState('CD'); // RD Congo par défaut
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // Renseigné après un 200 `requiresEmailConfirmation` : on affiche « Vérifie ta boîte e-mail ».
  const [sent, setSent] = useState<{ email: string; at: number } | null>(null);
  const usesPostnom = countryUsesPostnom(countryCode);

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const onSubmit = async () => {
    setErrorMsg(null);
    if (!gender) return;
    // Consentement santé : contrôlé avant tout appel réseau.
    const consentIssue = healthConsentIssue(healthConsent);
    if (consentIssue) {
      setErrorMsg(consentIssue);
      return;
    }
    // Contrôle des 18 ans révolus avant l'appel (le serveur le refait).
    const dobIssue = birthDateIssue(dateOfBirth);
    if (dobIssue) {
      setErrorMsg(birthDateMessage(dobIssue));
      return;
    }
    try {
      const result = await registerPatient({
        firstName: form.firstName,
        lastName: form.lastName,
        postNom: usesPostnom ? form.postNom : undefined,
        email: form.email,
        phone: form.phone,
        password: form.password,
        gender,
        countryCode,
        dateOfBirth,
        city: form.city,
        commune: form.commune,
        healthConsent,
      });
      // Pas de connexion ni de redirection automatique tant que l'adresse n'est pas confirmée.
      if (result.requiresEmailConfirmation) setSent({ email: form.email.trim(), at: Date.now() });
      else router.replace('/(patient)'); // mode mock (sans Supabase) : patient connecté
    } catch (e: any) {
      setErrorMsg(registerPatientErrorMessage(e));
    }
  };

  if (sent) {
    return (
      <Screen header={<BrandLogo size={36} withWordmark />}>
        <View className="items-center mt-8 mb-7">
          <Ring value={100} size={150} stroke={10}>
            <MailCheck color={colors.primary} size={50} />
          </Ring>
        </View>
        <BigTitle text={t('Vérifie ta boîte e-mail')} sub={t('Nous avons envoyé un lien de confirmation à')} className="mb-1" />
        <Text className="font-sans-extrabold text-ink" style={{ fontSize: 17 }}>{sent.email}</Text>
        <Text className="font-sans text-muted mt-3 mb-6" style={{ fontSize: 15, lineHeight: 22 }}>
          {t("Clique sur le lien reçu par e-mail, puis reviens dans l'application pour te connecter.")}
        </Text>

          <ResendConfirmation email={sent.email} initialSentAt={sent.at} />

          <Button
            label={t('Se connecter')}
            className="mt-3"
            onPress={() => router.replace('/(auth)/login')}
          />
      </Screen>
    );
  }

  return (
    <Screen form header={<View className="flex-row"><BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /></View>}>
      <BigTitle text={t('Créons votre compte')} sub={t('Quelques détails pour commencer')} className="mt-2 mb-6" />

        <View className="flex-row" style={{ gap: 12 }}>
          <Field className="flex-1" label={t('Prénom')} placeholder="Marie" value={form.firstName} onChangeText={set('firstName')} />
          <Field className="flex-1" label={t('Nom')} placeholder="Konaté" value={form.lastName} onChangeText={set('lastName')} />
        </View>
        {usesPostnom ? (
          <Field label={t('Post-nom')} placeholder="Mbala" value={form.postNom} onChangeText={set('postNom')} />
        ) : null}
        <Field
          label={t('Email')}
          placeholder="marie.konate@gmail.com"
          autoCapitalize="none"
          keyboardType="email-address"
          value={form.email}
          onChangeText={set('email')}
          icon={Mail}
        />
        <PhoneField label={t('Téléphone (facultatif)')} onChange={set('phone')} />
        <GenderField value={gender} onChange={setGender} />
        <DateField
          label={t('Date de naissance')}
          value={dateOfBirth}
          onChange={setDateOfBirth}
          placeholder={t('Choisir une date')}
          maximumDate={new Date()}
          startOnYearSelection
        />
        <PasswordField label={t('Mot de passe')} value={form.password} onChangeText={set('password')} />
        <CountryPicker label={t('Visiodoc du compte')} value={countryCode} onSelect={(c) => setCountryCode(c.code)} />
        <CityCommuneFields
          city={form.city}
          commune={form.commune}
          countryCode={countryCode}
          onCityChange={set('city')}
          onCommuneChange={set('commune')}
        />

        <HealthConsentCheckbox checked={healthConsent} onChange={setHealthConsent} />

        <ErrorNote>{errorMsg}</ErrorNote>

        <Button
          label={t('Créer mon compte')}
          loading={loading}
          disabled={
            passwordIssue(form.password) !== null ||
            !identityNamesComplete({ ...form, postNom: usesPostnom ? form.postNom : '' }, usesPostnom) ||
            !form.city.trim() ||
            !gender ||
            !dateOfBirth ||
            !healthConsent
          }
          onPress={onSubmit}
          arrow
          className="mt-2"
        />
        <LegalNotice className="mt-3" />

        <View className="flex-row justify-center mt-5">
          <Text className="font-sans text-muted">{t('Déjà inscrit ?')} </Text>
          <Link href="/(auth)/login" className="font-sans-bold text-primary">
            {t('Se connecter')}
          </Link>
        </View>
    </Screen>
  );
}
