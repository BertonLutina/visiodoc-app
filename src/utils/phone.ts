import { isValidPhoneNumber } from 'libphonenumber-js';
import { translate } from '@/i18n/core';

/**
 * Numéro saisi → format E.164 attendu par les Edge Functions (`+243899999999`, sans espace).
 *
 * - `+…` : déjà international, on retire seulement espaces et séparateurs (jamais de double indicatif).
 * - `00…` : préfixe d'appel international → `+…`.
 * - sinon numéro local : indicatif du pays choisi + chiffres sans le(s) zéro(s) de tête.
 * Renvoie `undefined` si la saisie ne contient aucun chiffre utile, zéros seuls compris (le champ est alors omis du corps).
 */
/** Longueur du numéro national (sans zéro de tête) des pays pris en charge, par indicatif. */
const NATIONAL_LENGTH: Record<string, number> = { '243': 9, '227': 8, '32': 9, '33': 9, '351': 9 };

export function toE164(input: string | null | undefined, dialCode: string | null | undefined): string | undefined {
  const raw = (input ?? '').trim();
  const digits = raw.replace(/\D/g, '');
  if (!digits) return undefined;
  if (raw.startsWith('+')) return `+${digits}`;
  if (digits.startsWith('00')) {
    const international = digits.replace(/^0+/, '');
    return international ? `+${international}` : undefined;
  }
  const national = digits.replace(/^0+/, '');
  if (!national) return undefined;
  const dial = (dialCode ?? '').replace(/\D/g, '');
  // Indicatif déjà saisi sans « + » (`243899999999`) : international si le reste a la longueur
  // d'un numéro national du pays (sinon `243123456` serait un numéro local commençant par 243).
  const expected = NATIONAL_LENGTH[dial];
  if (dial && expected && digits.startsWith(dial) && digits.length - dial.length === expected) {
    return `+${digits}`;
  }
  return dial ? `+${dial}${national}` : national;
}

/**
 * Le serveur (et la base) refusent tout numéro hors E.164 valide pour son pays (`INVALID_PHONE_FORMAT`, Postgres 22023).
 * Même bibliothèque et même version que le backend (libphonenumber-js).
 */
export function isValidE164(value: string | null | undefined): boolean {
  const v = (value ?? '').trim();
  if (!v.startsWith('+')) return false;
  try {
    return isValidPhoneNumber(v);
  } catch {
    return false;
  }
}

/** Texte affiché quand le numéro n'est pas valide pour son pays. */
export const INVALID_PHONE_MESSAGE = 'Numéro invalide pour ce pays. Vérifie l’indicatif et le numéro.';

/** Raison du refus d'un numéro facultatif : `null` s'il est vide ou valide. */
export function phoneIssue(e164: string | null | undefined): string | null {
  if (!e164 || !e164.trim()) return null;
  return isValidE164(e164) ? null : translate(INVALID_PHONE_MESSAGE);
}

/**
 * Erreur `INVALID_PHONE_FORMAT` (corps `{ code }` d'une Edge Function) ou Postgres `22023` → erreur au message clair.
 * Toute autre erreur est rendue telle quelle.
 */
export function mapInvalidPhoneError<E>(error: E): E | Error {
  const e = error as { code?: string; error_code?: string; message?: string; details?: string; hint?: string } | null | undefined;
  const text = `${e?.message ?? ''} ${e?.details ?? ''} ${e?.hint ?? ''}`;
  if (e?.code === '22023' || e?.code === 'INVALID_PHONE_FORMAT' || e?.error_code === 'INVALID_PHONE_FORMAT' || /INVALID_PHONE_FORMAT/.test(text)) {
    return new Error(translate(INVALID_PHONE_MESSAGE));
  }
  return error;
}
