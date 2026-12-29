import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { KeyboardForm } from '@/components/KeyboardForm';
import { Link, router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Field, ScreenTitle } from '@/components/ui';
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
      <SafeAreaView className="flex-1 bg-bg" edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
          <View className="items-center mb-7 mt-2">
            <View className="mb-4"><BrandLogo size={48} withWordmark /></View>
            <ScreenTitle center>{t('Vérifie ta boîte e-mail')}</ScreenTitle>
            <Text className="font-sans text-base text-muted mt-3 text-center">
              {t('Nous avons envoyé un lien de confirmation à')}
            </Text>
            <Text className="font-sans-bold text-base text-ink mt-1 text-center">{sent.email}</Text>
            <Text className="font-sans text-base text-muted mt-3 text-center">
              {t("Clique sur le lien reçu par e-mail, puis reviens dans l'application pour te connecter.")}
            </Text>
          </View>

          <ResendConfirmation email={sent.email} initialSentAt={sent.at} />

          <Button
            label={t('Se connecter')}
            className="mt-3"
            onPress={() => router.replace('/(auth)/login')}
          />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['top', 'bottom']}>
      <KeyboardForm contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <View className="items-center mb-7 mt-2">
          <View className="mb-4"><BrandLogo size={48} withWordmark /></View>
          <ScreenTitle center>{t('Créons votre compte')}</ScreenTitle>
          <Text className="font-sans text-base text-muted mt-2">{t('Quelques détails pour commencer')}</Text>
        </View>

        <Field label={t('Prénom')} placeholder="Marie" value={form.firstName} onChangeText={set('firstName')} />
        <Field label={t('Nom')} placeholder="Konaté" value={form.lastName} onChangeText={set('lastName')} />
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

        {errorMsg ? (
          <View className="bg-red-50 rounded-2xl px-4 py-3 mb-3">
            <Text className="font-sans-medium text-sm text-danger text-center">{errorMsg}</Text>
          </View>
        ) : null}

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
          className="mt-2"
        />
        <LegalNotice className="mt-3" />

        <View className="flex-row justify-center mt-5">
          <Text className="font-sans text-muted">{t('Déjà inscrit ?')} </Text>
          <Link href="/(auth)/login" className="font-sans-bold text-primary">
            {t('Se connecter')}
          </Link>
        </View>
      </KeyboardForm>
    </SafeAreaView>
  );
}
