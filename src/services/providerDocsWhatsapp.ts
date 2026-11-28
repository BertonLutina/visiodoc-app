import { supabase } from '@/lib/supabase';
import { translate } from '@/i18n/core';
import { readHttpError } from '@/utils/authError';

/**
 * Liste des documents à fournir par WhatsApp (ticket « Inscription par téléphone »).
 * Contrat : `POST /functions/v1/send-provider-docs-whatsapp`, sans corps, jeton du prestataire en Bearer
 * (verify_jwt actif). Répond 200 `{ ok, sent, reason }` avec `reason` parmi `phone_not_verified`,
 * `already_sent_recently` (au plus une fois par 24 h) et `template_not_configured` : jamais une erreur
 * bloquante. Erreurs possibles : 401/403/405/429. Le numéro n'est jamais affiché ni journalisé ici.
 */
export type DocsWhatsappKind =
  | 'sent'
  | 'already_sent_recently'
  | 'phone_not_verified'
  | 'template_not_configured'
  | 'rate_limited'
  | 'unauthorized'
  | 'unknown';

const KNOWN_REASONS = ['already_sent_recently', 'phone_not_verified', 'template_not_configured'] as const;

/** Classe une réponse du serveur (statut HTTP éventuel + corps JSON). */
export function docsWhatsappKind(status: number | undefined, body: unknown): DocsWhatsappKind {
  if (status === 429) return 'rate_limited';
  if (status === 401 || status === 403) return 'unauthorized';
  if (status !== undefined && status >= 400) return 'unknown';
  const b = (body && typeof body === 'object' ? body : {}) as { ok?: unknown; sent?: unknown; reason?: unknown };
  if (b.ok === true && b.sent === true) return 'sent';
  const reason = typeof b.reason === 'string' ? b.reason : '';
  return (KNOWN_REASONS as readonly string[]).includes(reason) ? (reason as DocsWhatsappKind) : 'unknown';
}

/** Appelle la fonction ; ne lève jamais (appel de fond ou lien « Recevoir la liste sur WhatsApp »). */
export async function sendProviderDocsWhatsapp(): Promise<DocsWhatsappKind> {
  if (!supabase) return 'unknown';
  try {
    const { data, error } = await supabase.functions.invoke('send-provider-docs-whatsapp');
    if (error) {
      const { status, body } = await readHttpError(error);
      return docsWhatsappKind(status ?? 500, body);
    }
    return docsWhatsappKind(200, data);
  } catch {
    return 'unknown';
  }
}

/** Message affiché pour le lien « Recevoir la liste sur WhatsApp » (jamais le numéro). */
export function docsWhatsappMessage(kind: DocsWhatsappKind): string {
  switch (kind) {
    case 'sent':
      return translate('La liste des documents à fournir t’a été envoyée sur WhatsApp.');
    case 'already_sent_recently':
      return translate('La liste t’a déjà été envoyée récemment. Réessaie dans 24 heures.');
    case 'phone_not_verified':
      return translate('Ton numéro n’est pas encore vérifié : nous ne pouvons pas t’écrire sur WhatsApp.');
    case 'template_not_configured':
      return translate('L’envoi sur WhatsApp n’est pas disponible pour le moment. Écris-nous à validation@visiodoc.online.');
    case 'rate_limited':
      return translate('Trop de demandes. Réessaie plus tard.');
    default:
      return translate('Une erreur est survenue. Réessaie.');
  }
}

const calledFor = new Set<string>();

/**
 * Appel unique par prestataire et par lancement de l'app, en tâche de fond : aucune erreur n'est affichée,
 * même si `sent` est faux (le serveur décide : numéro vérifié, une fois par 24 h).
 */
export function sendProviderDocsOnce(userId: string): void {
  if (!userId || calledFor.has(userId)) return;
  calledFor.add(userId);
  void sendProviderDocsWhatsapp();
}

/** Pour les tests. */
export function resetProviderDocsCalls(): void {
  calledFor.clear();
}
