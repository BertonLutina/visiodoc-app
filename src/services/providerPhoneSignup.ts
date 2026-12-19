import { supabase, supabaseConfigured } from '@/lib/supabase';
import { translate } from '@/i18n/core';
import { countryUsesPostnom } from '@/config/countries';
import { FALLBACK_COUNTRY_CODE, resolveCountryId } from '@/services/activeCountries';
import { identityNamesIssue } from '@/utils/identityNames';
import { normalizePlace } from '@/utils/birthDate';
import { getServiceTypeCatalog } from '@/services/specializationCatalog';
import { isGender, resolveSpecialty, type Gender } from '@/services/registration';
import { provisionUser } from '@/services/provisionUser';
import type { User } from '@/types';

/**
 * Création du praticien par téléphone (tâche B1) : après le code OTP d'un numéro neuf, la ligne `public.users`
 * (role provider, doctor_status profil_incomplet, public_id prv_…) est créée par la fonction serveur
 * `provision-user`, jamais par l'app. Le praticien arrive ensuite sur la complétion du profil existante
 * (spécialité, documents), comme après l'inscription par e-mail.
 */
export interface ProviderPhoneIdentityInput {
  firstName: string;
  lastName: string;
  postNom?: string;
  gender: Gender | null;
  city?: string;
  /** Libellé de la spécialité choisie (résolu en `serviceTypeId`, sinon proposé et signalé par `specialtyWarning`). */
  specialization: string;
  licenseNumber: string;
  /** Code ISO du pays du compte. */
  countryCode?: string;
}

/** Même règle que le serveur (`INVALID_LICENSE_NUMBER`) : 3 à 40 caractères, lettres, chiffres, tiret, barre oblique. */
export const LICENSE_FORMAT = /^[A-Za-z0-9\-/]{3,40}$/;

/** Un praticien connecté par code sans nom de famille n'a pas encore de ligne `users` complète. */
export function needsProviderIdentity(user: Pick<User, 'role' | 'lastName'> | null | undefined): boolean {
  return !!user && user.role === 'provider' && !user.lastName.trim();
}

/** Message d'erreur du premier champ invalide, ou `null` ; vérifié AVANT tout appel réseau. */
export function providerPhoneIdentityIssue(input: ProviderPhoneIdentityInput): string | null {
  const countryCode = input.countryCode || FALLBACK_COUNTRY_CODE;
  const names = identityNamesIssue(input, countryUsesPostnom(countryCode));
  if (names) return names;
  if (!isGender(input.gender)) return translate('Choisis ton genre : Masculin ou Féminin.');
  const city = normalizePlace(input.city);
  if (city === null) return translate('La ville ne doit pas dépasser 100 caractères.');
  if (!city) return translate('La ville est obligatoire.');
  if (!input.specialization.trim()) return translate('Choisis ta spécialisation.');
  if (!LICENSE_FORMAT.test(input.licenseNumber.trim())) {
    return translate('Numéro de licence invalide (3 à 40 caractères : lettres, chiffres, tiret, barre oblique).');
  }
  return null;
}

/** Crée le compte praticien via `provision-user`. Renvoie `specialtyWarning` (spécialité à valider par un administrateur). */
export async function completeProviderPhoneProfile(input: ProviderPhoneIdentityInput): Promise<{ specialtyWarning: boolean }> {
  const issue = providerPhoneIdentityIssue(input);
  if (issue) throw new Error(issue);
  if (!supabaseConfigured || !supabase) return { specialtyWarning: false };

  const { serviceTypeId } = resolveSpecialty(input.specialization, await getServiceTypeCatalog());
  const result = await provisionUser({
    role: 'provider',
    countryId: await resolveCountryId(input.countryCode || FALLBACK_COUNTRY_CODE),
    firstName: input.firstName,
    lastName: input.lastName,
    postNom: input.postNom,
    gender: input.gender as Gender,
    city: input.city,
    specialization: input.specialization,
    serviceTypeId,
    licenseNumber: input.licenseNumber,
  });
  return { specialtyWarning: result.specialtyWarning };
}
