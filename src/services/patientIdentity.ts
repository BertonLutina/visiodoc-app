import { supabase, supabaseConfigured } from '@/lib/supabase';
import { translate } from '@/i18n/core';
import { isGender, mapCountryNotOpenError, type Gender } from '@/services/registration';
import { COUNTRIES, countryUsesPostnom } from '@/config/countries';
import { FALLBACK_COUNTRY_CODE, resolveCountryId } from '@/services/activeCountries';
import { generatePatientPublicId } from '@/utils/publicId';
import { identityNamesIssue } from '@/utils/identityNames';
import { birthDateIssue, birthDateMessage, normalizePlace } from '@/utils/birthDate';
import { healthConsentIssue, recordPhoneSignupAcceptances } from '@/services/legal';
import type { User } from '@/types';
import { mapInvalidPhoneError } from '@/utils/phone';

/**
 * Valeur de `patients.country` selon le pays du compte. La base attend `RDC` pour la RDC (format du web) ; table
 * explicite, les autres pays retombent sur leur code ISO (aucun autre pays n'est encore ouvert aux inscriptions).
 */
const PATIENTS_COUNTRY_VALUE: Record<string, string> = { CD: 'RDC' };
export function patientsCountryValue(code?: string): string {
  const c = (code ?? '').trim().toUpperCase();
  return PATIENTS_COUNTRY_VALUE[c] ?? c;
}

/** Pays du compte : celui choisi/affiché à l'inscription ; repli documenté sur le repli de `activeCountries` (RDC). */
const identityCountryCode = (input: { countryCode?: string }): string => input.countryCode || FALLBACK_COUNTRY_CODE;

/**
 * Complétion d'identité d'un patient inscrit par téléphone (MOB-1211-1, §2) : même règle que
 * l'inscription par e-mail, date de naissance obligatoire (18 ans révolus), ville obligatoire,
 * commune facultative. Le genre saisi ici est écrit UNE fois et repris dans `users` ET `patients`.
 */
export interface PhoneIdentityInput {
  firstName: string;
  lastName: string;
  /** Post-nom (`users.post_nom`), pays congolais ; vide = `null` en base. */
  postNom?: string;
  gender: Gender | null;
  /** `AAAA-MM-JJ`. */
  dateOfBirth: string;
  city?: string;
  commune?: string;
  /** Case « données de santé » cochée (MOB-1811-6), obligatoire. */
  healthConsent?: boolean;
  /** Code ISO du pays du compte (choisi ou affiché grisé à l'inscription), ex: 'CD'. */
  countryCode?: string;
}

/** Un patient connecté par code sans nom de famille n'a pas encore complété son identité. */
export function needsPhoneIdentity(user: Pick<User, 'role' | 'lastName'> | null | undefined): boolean {
  return !!user && user.role === 'patient' && !user.lastName.trim();
}

/** Message d'erreur du premier champ invalide, ou `null` ; vérifié AVANT tout appel réseau. */
export function phoneIdentityIssue(input: PhoneIdentityInput, today?: Date): string | null {
  const consent = healthConsentIssue(input.healthConsent);
  if (consent) return consent;
  const names = identityNamesIssue(input, countryUsesPostnom(identityCountryCode(input)));
  if (names) return names;
  if (!isGender(input.gender)) return translate('Choisis ton genre : Masculin ou Féminin.');
  const dob = birthDateIssue(input.dateOfBirth, today);
  if (dob) return birthDateMessage(dob);
  const city = normalizePlace(input.city);
  if (city === null) return translate('La ville ne doit pas dépasser 100 caractères.');
  if (!city) return translate('La ville est obligatoire.');
  if (normalizePlace(input.commune) === null) return translate('La commune ne doit pas dépasser 100 caractères.');
  return null;
}

/** Ligne `patients` (même forme que le web : upsert sur `user_id`, pays dérivé du pays du compte). */
export function buildPatientsRow(userId: string, input: PhoneIdentityInput) {
  return {
    user_id: userId,
    date_of_birth: input.dateOfBirth.trim(),
    gender: input.gender,
    city: normalizePlace(input.city) ?? null,
    commune: normalizePlace(input.commune) ?? null,
    country: patientsCountryValue(identityCountryCode(input)),
  };
}

/** Enregistre l'identité du patient (nom, genre une seule fois, date de naissance, ville, commune). */
export async function completePhoneIdentity(userId: string, input: PhoneIdentityInput): Promise<void> {
  const issue = phoneIdentityIssue(input);
  if (issue) throw new Error(issue);
  if (!supabaseConfigured || !supabase) return;

  // Pays du compte : UUID lu en base (omis si introuvable, la ligne `users` garde alors son pays).
  const accountCountryId = await resolveCountryId(identityCountryCode(input));
  const profilePatch = {
    ...(accountCountryId ? { country_id: accountCountryId } : {}),
    first_name: input.firstName.trim(),
    last_name: input.lastName.trim(),
    post_nom: input.postNom?.trim() || null,
    gender: input.gender,
    identity_completed_at: new Date().toISOString(),
  };
  const updateProfile = () => supabase!.from('users').update(profilePatch).eq('id', userId).select('id');
  const failed = () => new Error(translate("Ton profil n'a pas pu être enregistré. Réessaie dans un instant."));

  const { data: updatedUsers, error: userError } = await updateProfile();
  if (userError) throw mapCountryNotOpenError(userError);
  // Un update qui ne touche aucune ligne ne renvoie pas d'erreur : ne jamais conclure à un succès silencieux.
  if (!updatedUsers || updatedUsers.length === 0) {
    // Ligne `users` absente (compte auth créé par téléphone sans ligne publique) : on la crée, rôle patient uniquement.
    const insertError = await insertPatientUserRow(userId, profilePatch, identityCountryCode(input));
    if (insertError) {
      // Numéro refusé par la base (22023) : message clair, pas l'erreur générique.
      if (insertError.code === '22023') throw mapInvalidPhoneError(insertError);
      if (insertError.code !== '23505') throw failed();
      // Ligne créée entre-temps : une seule nouvelle mise à jour, sans boucle.
      const retry = await updateProfile();
      if (retry.error) throw mapCountryNotOpenError(retry.error);
      if (!retry.data || retry.data.length === 0) throw failed();
    }
  }

  const { error: patientError } = await supabase
    .from('patients')
    .upsert(buildPatientsRow(userId, input), { onConflict: 'user_id' });
  if (patientError) {
    // MOB-1711-3 : la base refuse un patient mineur (trigger, code 23514, message PATIENT_MUST_BE_ADULT).
    if (/PATIENT_MUST_BE_ADULT/.test(`${patientError.message ?? ''} ${patientError.details ?? ''}`)) {
      throw new Error(translate('Vous devez avoir au moins 18 ans révolus pour vous inscrire.'));
    }
    throw mapCountryNotOpenError(patientError);
  }

  // Preuve légale (CGU patient, confidentialité, consentement santé) : bloquante, voir `recordPhoneSignupAcceptances`.
  await recordPhoneSignupAcceptances();

  await recordPlacesBestEffort(input);
}

/** Insère la ligne `users` d'un patient téléphone ; renvoie l'erreur éventuelle (jamais un autre rôle). */
async function insertPatientUserRow(
  userId: string,
  profile: Record<string, unknown>,
  countryCode: string,
): Promise<{ code?: string; message?: string } | null> {
  if (!supabase) return { message: 'no client' };
  const { data: authData, error: authError } = await supabase.auth.getUser();
  const rawPhone = authData?.user?.phone;
  const digits = (rawPhone ?? '').replace(/\D/g, '');
  if (authError || !digits) return { message: 'no phone' };
  // L'UUID de `countries` diffère entre UAT et Pro : on le lit en base par le code du pays du compte (essai UAT du
  // 12/12 : l'UUID de la config, celui de Pro, était refusé par COUNTRY_NOT_OPEN). Aucun repli sur la config.
  const countryId = await resolveCountryId(countryCode);
  const { error } = await supabase.from('users').insert({
    id: userId,
    email: `${digits}@phone.visiodoc.local`,
    ...profile,
    role: 'patient',
    phone: `+${digits}`,
    is_active: true,
    public_id: generatePatientPublicId(),
    country_id: countryId,
    preferred_currency: COUNTRIES[countryCode]?.currency.code ?? 'CDF',
  });
  return error ?? null;
}

/** Villes et communes inconnues : enregistrées par RPC, sans jamais bloquer l'inscription. */
async function recordPlacesBestEffort(input: PhoneIdentityInput): Promise<void> {
  const city = normalizePlace(input.city);
  if (!city || !supabase) return;
  try {
    const { data: cityId } = await supabase.rpc('record_city_if_not_exists', { p_name: city, p_country_code: identityCountryCode(input) });
    const commune = normalizePlace(input.commune);
    if (cityId && commune) {
      await supabase.rpc('record_commune_if_not_exists', { p_city_id: cityId, p_name: commune });
    }
  } catch {
    /* suggestions seulement */
  }
}
