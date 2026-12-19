import { supabase } from '@/lib/supabase';
import { translate } from '@/i18n/core';
import { readHttpError } from '@/utils/authError';
import { INVALID_PHONE_MESSAGE } from '@/utils/phone';
import { COUNTRY_NOT_OPEN_MESSAGE, type Gender } from '@/services/registration';

/**
 * Fonction serveur `provision-user` (décision de Chris du 18/12/2026) : seul chemin de création de la ligne
 * `public.users`, pour le patient comme pour le praticien. L'app n'écrit plus jamais cette ligne elle-même.
 * Contrat : page Notion « Contrat : fonction serveur provision-user (création de compte web et mobile) ».
 *
 * L'utilisateur doit déjà être authentifié (OTP, e-mail ou OAuth) : id, e-mail et téléphone viennent du jeton.
 * Le serveur calcule `public_id` (pat_ ou prv_), `doctor_status`, `is_active`… : on ne les envoie JAMAIS.
 */
export type ProvisionRole = 'patient' | 'provider';

export interface ProvisionUserInput {
  role: ProvisionRole;
  /** UUID du pays, lu en base par son code (`resolveCountryId`), sinon `null`. */
  countryId?: string | null;
  firstName: string;
  lastName: string;
  postNom?: string;
  gender: Gender;
  /** `AAAA-MM-JJ`. */
  dateOfBirth?: string;
  city?: string;
  commune?: string;
  /** Praticien seulement. */
  specialization?: string;
  serviceTypeId?: string | null;
  licenseNumber?: string;
}

export interface ProvisionUserResult {
  userId: string;
  publicId: string;
  /** Le compte existait déjà avec ce rôle (appel idempotent). */
  alreadyProvisioned: boolean;
  /** Compte créé, spécialité à valider par un administrateur : à afficher. */
  specialtyWarning: boolean;
}

/** Civilité demandée par le serveur, déduite du genre (une seule saisie côté utilisateur). */
export const civilityFor = (gender: Gender): 'M' | 'Mme' => (gender === 'male' ? 'M' : 'Mme');

const clean = (v?: string | null): string | undefined => {
  const s = (v ?? '').trim();
  return s ? s : undefined;
};

/** Corps de l'appel : liste stricte du contrat, champs vides omis, aucun champ calculé par le serveur. */
export function buildProvisionBody(input: ProvisionUserInput): Record<string, unknown> {
  const body: Record<string, unknown> = {
    role: input.role,
    countryId: input.countryId ?? null,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    civility: civilityFor(input.gender),
    gender: input.gender,
  };
  const optional: Record<string, string | undefined> = {
    postNom: clean(input.postNom),
    dateOfBirth: clean(input.dateOfBirth),
    city: clean(input.city),
    commune: clean(input.commune),
  };
  if (input.role === 'provider') {
    optional.specialization = clean(input.specialization);
    optional.licenseNumber = clean(input.licenseNumber);
    if (input.serviceTypeId) optional.serviceTypeId = input.serviceTypeId;
  }
  for (const [k, v] of Object.entries(optional)) if (v !== undefined) body[k] = v;
  return body;
}

export type ProvisionErrorCode =
  | 'INVALID_ROLE'
  | 'INVALID_PHONE_FORMAT'
  | 'MISSING_CONTACT'
  | 'INCOMPLETE_IDENTITY'
  | 'INVALID_LICENSE_NUMBER'
  | 'COUNTRY_NOT_OPEN'
  | 'UNAUTHORIZED'
  | 'PHONE_TAKEN'
  | 'EMAIL_TAKEN'
  | 'ROLE_MISMATCH'
  | 'RATE_LIMITED'
  | 'UNKNOWN';

const KNOWN: ProvisionErrorCode[] = [
  'INVALID_ROLE',
  'INVALID_PHONE_FORMAT',
  'MISSING_CONTACT',
  'INCOMPLETE_IDENTITY',
  'INVALID_LICENSE_NUMBER',
  'COUNTRY_NOT_OPEN',
  'UNAUTHORIZED',
  'PHONE_TAKEN',
  'EMAIL_TAKEN',
  'ROLE_MISMATCH',
  'RATE_LIMITED',
];

export class ProvisionUserError extends Error {
  code: ProvisionErrorCode;
  status?: number;
  constructor(code: ProvisionErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'ProvisionUserError';
    this.code = code;
    this.status = status;
  }
}

/** Message affiché selon le code. Le message du serveur n'est repris que pour `ROLE_MISMATCH` (il dit quelle porte utiliser). */
export function provisionErrorMessage(code: ProvisionErrorCode, serverMessage?: string): string {
  switch (code) {
    case 'INVALID_ROLE':
      return translate('Type de compte invalide. Réessaie.');
    case 'INVALID_PHONE_FORMAT':
      return translate(INVALID_PHONE_MESSAGE);
    case 'MISSING_CONTACT':
      return translate('Aucun numéro ni e-mail sur ce compte. Reconnecte-toi.');
    case 'INCOMPLETE_IDENTITY':
      return translate('Identité incomplète : renseigne prénom, nom, genre, date de naissance et ville.');
    case 'INVALID_LICENSE_NUMBER':
      return translate('Numéro de licence invalide (3 à 40 caractères : lettres, chiffres, tiret, barre oblique).');
    case 'COUNTRY_NOT_OPEN':
      return translate(COUNTRY_NOT_OPEN_MESSAGE);
    case 'UNAUTHORIZED':
      return translate('Ta session a expiré. Reconnecte-toi.');
    case 'PHONE_TAKEN':
      return translate('Ce numéro de téléphone est déjà utilisé par un autre compte.');
    case 'EMAIL_TAKEN':
      return translate('Cette adresse e-mail est déjà utilisée par un autre compte.');
    case 'ROLE_MISMATCH':
      return serverMessage?.trim() || translate("Ce numéro appartient à l'autre type de compte. Utilise l'autre entrée.");
    case 'RATE_LIMITED':
      return translate('Trop de tentatives. Réessaie dans quelques minutes.');
    default:
      return translate("Ton profil n'a pas pu être enregistré. Réessaie dans un instant.");
  }
}

/** Convertit la réponse d'erreur de `functions.invoke` en `ProvisionUserError`. */
export async function toProvisionError(error: unknown): Promise<ProvisionUserError> {
  const { status, body } = await readHttpError(error);
  const raw = typeof body?.code === 'string' ? body.code : typeof body?.error_code === 'string' ? body.error_code : '';
  let code: ProvisionErrorCode = (KNOWN as string[]).includes(raw) ? (raw as ProvisionErrorCode) : 'UNKNOWN';
  if (code === 'UNKNOWN') {
    if (status === 401) code = 'UNAUTHORIZED';
    else if (status === 429) code = 'RATE_LIMITED';
  }
  const serverMessage = typeof body?.error === 'string' ? body.error : typeof body?.message === 'string' ? body.message : undefined;
  return new ProvisionUserError(code, provisionErrorMessage(code, serverMessage), status);
}

/**
 * Crée (ou confirme) la ligne `users` du compte connecté. Idempotent : `alreadyProvisioned` si elle existe déjà
 * avec le même rôle. Aucun repli par écriture directe : si l'appel échoue, l'erreur remonte.
 */
export async function provisionUser(input: ProvisionUserInput): Promise<ProvisionUserResult> {
  if (!supabase) throw new Error(translate('Backend non configuré.'));
  const { data, error } = await supabase.functions.invoke('provision-user', { body: buildProvisionBody(input) });
  if (error) throw await toProvisionError(error);
  if (data?.success !== true || typeof data?.userId !== 'string') {
    const code: ProvisionErrorCode = typeof data?.code === 'string' && (KNOWN as string[]).includes(data.code) ? data.code : 'UNKNOWN';
    throw new ProvisionUserError(code, provisionErrorMessage(code, data?.error));
  }
  return {
    userId: data.userId,
    publicId: typeof data.publicId === 'string' ? data.publicId : '',
    alreadyProvisioned: data.alreadyProvisioned === true,
    specialtyWarning: Boolean(data.specialtyWarning),
  };
}
