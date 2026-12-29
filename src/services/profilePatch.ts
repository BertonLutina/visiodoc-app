import { resolveCountryId } from '@/services/activeCountries';

export type ProfileUpdate = {
  firstName?: string;
  lastName?: string;
  phone?: string;
  countryCode?: string;
  preferredLanguage?: string;
};

/**
 * Colonnes `users` à mettre à jour pour une modification de profil. Le pays est envoyé sous forme d'UUID
 * `countries.id` lu en base par son code (jamais l'UUID de la config, qui est celui de Pro) ; introuvable :
 * la colonne est omise, le pays du compte reste inchangé (aucun repli sur un autre pays).
 */
export async function buildProfilePatch(partial: ProfileUpdate): Promise<Record<string, unknown>> {
  const patch: Record<string, unknown> = {};
  if (partial.firstName !== undefined) patch.first_name = partial.firstName;
  if (partial.lastName !== undefined) patch.last_name = partial.lastName;
  if (partial.phone !== undefined) patch.phone = partial.phone || null;
  if (partial.countryCode !== undefined) {
    const countryId = await resolveCountryId(partial.countryCode);
    if (countryId) patch.country_id = countryId;
  }
  if (partial.preferredLanguage !== undefined) patch.preferred_language = partial.preferredLanguage || null;
  return patch;
}
