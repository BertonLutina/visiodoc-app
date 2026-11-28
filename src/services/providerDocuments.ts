import { supabase } from '@/lib/supabase';
import { translate } from '@/i18n/core';
import { readHttpError } from '@/utils/authError';

/**
 * Documents d'onboarding du prestataire (page Notion « Parcours du nouveau prestataire », sections 2 et 5).
 * - Lecture : `rpc('list_provider_onboarding_documents', { p_provider })` → 3 lignes (identity, diploma,
 *   order_registration), `status` missing | received | refused, `refusal_reason`, `received_at`.
 * - Dépôt : `POST /functions/v1/upload-provider-document` (multipart : file, documentType ; jeton prestataire).
 *   5 Mo max, PDF / JPEG / PNG. Le serveur contrôle le contenu, la lisibilité et la sécurité.
 * - Consultation : `POST /functions/v1/get-provider-document-url` { documentType } → lien signé de 120 s.
 * Le mobile ne lit que ses propres documents : jamais set_provider_document_status ni claim_provider_application.
 */
export const DOCUMENT_TYPES = ['identity', 'diploma', 'order_registration'] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];
export type DocumentStatus = 'missing' | 'received' | 'refused';

export type OnboardingDocument = {
  documentType: DocumentType;
  status: DocumentStatus;
  refusalReason: string | null;
  receivedAt: string | null;
};

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const ALLOWED_DOCUMENT_MIME = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const VALIDATION_EMAIL = 'validation@visiodoc.online';

type Row = { document_type?: unknown; status?: unknown; refusal_reason?: unknown; received_at?: unknown };

/** Toujours 3 lignes dans l'ordre fixe ; une ligne absente ou un statut inconnu vaut « manquant ». */
export function normalizeDocuments(rows: unknown): OnboardingDocument[] {
  const list = Array.isArray(rows) ? (rows as Row[]) : [];
  return DOCUMENT_TYPES.map((documentType) => {
    const row = list.find((r) => r?.document_type === documentType);
    const status: DocumentStatus = row?.status === 'received' || row?.status === 'refused' ? row.status : 'missing';
    return {
      documentType,
      status,
      refusalReason: status === 'refused' && typeof row?.refusal_reason === 'string' && row.refusal_reason.trim() ? row.refusal_reason : null,
      receivedAt: status === 'received' && typeof row?.received_at === 'string' ? row.received_at : null,
    };
  });
}

/** « 1 sur 3 reçu » : nombre de documents reçus. */
export const receivedCount = (docs: OnboardingDocument[]): number => docs.filter((d) => d.status === 'received').length;

export async function listProviderOnboardingDocuments(userId: string): Promise<OnboardingDocument[]> {
  if (!supabase || !userId) return normalizeDocuments([]);
  const { data, error } = await supabase.rpc('list_provider_onboarding_documents', { p_provider: userId });
  if (error) throw error;
  return normalizeDocuments(data);
}

export type PickedDocument = { uri: string; name: string; mimeType: string; size?: number | null };

export type UploadFailureCode =
  | 'FILE_EMPTY'
  | 'FILE_TOO_LARGE'
  | 'UNSUPPORTED_FILE_TYPE'
  | 'PDF_EMPTY_OR_CORRUPTED'
  | 'IMAGE_CORRUPTED'
  | 'IMAGE_RESOLUTION_TOO_LOW'
  | 'IMAGE_TOO_SMALL_OR_BLANK'
  | 'SECURITY_SCAN_REJECTED'
  | 'RATE_LIMITED'
  | 'NOT_AVAILABLE'
  | 'UNKNOWN';

export class DocumentUploadError extends Error {
  code: UploadFailureCode;
  constructor(code: UploadFailureCode, message: string) {
    super(message);
    this.name = 'DocumentUploadError';
    this.code = code;
  }
}

/** Vérifications avant envoi (évite un téléversement inutile ; le serveur reste juge). */
export function precheckDocument(file: PickedDocument): UploadFailureCode | null {
  if (file.size === 0) return 'FILE_EMPTY';
  if (typeof file.size === 'number' && file.size > MAX_DOCUMENT_BYTES) return 'FILE_TOO_LARGE';
  if (!(ALLOWED_DOCUMENT_MIME as readonly string[]).includes(file.mimeType)) return 'UNSUPPORTED_FILE_TYPE';
  return null;
}

const KNOWN_CODES: UploadFailureCode[] = [
  'FILE_EMPTY', 'FILE_TOO_LARGE', 'UNSUPPORTED_FILE_TYPE', 'PDF_EMPTY_OR_CORRUPTED', 'IMAGE_CORRUPTED',
  'IMAGE_RESOLUTION_TOO_LOW', 'IMAGE_TOO_SMALL_OR_BLANK', 'SECURITY_SCAN_REJECTED',
];

/** Message affiché pour un refus : texte traduit par code ; pour la résolution, le texte du serveur (il donne les pixels). */
export function uploadFailureMessage(code: UploadFailureCode, serverMessage?: string): string {
  switch (code) {
    case 'FILE_EMPTY':
      return translate('Le fichier est vide. Choisis un document valide (PDF, JPEG ou PNG).');
    case 'FILE_TOO_LARGE':
      return translate('Le fichier dépasse la taille maximale de 5 Mo.');
    case 'UNSUPPORTED_FILE_TYPE':
      return translate('Format non pris en charge. Seuls les fichiers PDF, JPEG et PNG sont acceptés.');
    case 'PDF_EMPTY_OR_CORRUPTED':
      return translate('Ce PDF semble vide ou illisible. Exporte un document lisible et réessaie.');
    case 'IMAGE_CORRUPTED':
    case 'IMAGE_TOO_SMALL_OR_BLANK':
      return translate('L’image est illisible ou trop floue. Reprends une photo nette du document.');
    case 'IMAGE_RESOLUTION_TOO_LOW':
      return serverMessage?.trim() || translate('Image trop petite : minimum 400×400 pixels. Prends une photo plus nette et plus proche.');
    case 'SECURITY_SCAN_REJECTED':
      return translate('Le fichier n’a pas passé le contrôle de sécurité. Envoie un autre document.');
    case 'RATE_LIMITED':
      return translate('Trop de téléversements. Réessaie plus tard.');
    case 'NOT_AVAILABLE':
      return translate('Le dépôt direct n’est pas encore disponible. Envoie ce document à validation@visiodoc.online.');
    default:
      return translate('Une erreur est survenue. Réessaie.');
  }
}

/** Classe la réponse d'erreur de `upload-provider-document` (statut HTTP + corps JSON). */
export function classifyUploadError(status: number | undefined, body: unknown): DocumentUploadError {
  const b = (body && typeof body === 'object' ? body : {}) as { code?: unknown; error?: unknown };
  if (status === 429) return new DocumentUploadError('RATE_LIMITED', uploadFailureMessage('RATE_LIMITED'));
  if (status === 404 || status === 405) return new DocumentUploadError('NOT_AVAILABLE', uploadFailureMessage('NOT_AVAILABLE'));
  const code = typeof b.code === 'string' && (KNOWN_CODES as string[]).includes(b.code) ? (b.code as UploadFailureCode) : 'UNKNOWN';
  const serverMessage = typeof b.error === 'string' ? b.error : undefined;
  return new DocumentUploadError(code, uploadFailureMessage(code, serverMessage));
}

/** Envoie un document ; lève `DocumentUploadError` avec un message précis. Le fichier local n'est jamais journalisé. */
export async function uploadProviderDocument(documentType: DocumentType, file: PickedDocument): Promise<void> {
  const pre = precheckDocument(file);
  if (pre) throw new DocumentUploadError(pre, uploadFailureMessage(pre));
  if (!supabase) throw new DocumentUploadError('UNKNOWN', uploadFailureMessage('UNKNOWN'));
  const form = new FormData();
  form.append('file', { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
  form.append('documentType', documentType);
  const { error } = await supabase.functions.invoke('upload-provider-document', { body: form });
  if (error) {
    const { status, body } = await readHttpError(error);
    throw classifyUploadError(status, body);
  }
}

/** Lien signé (120 s) d'un document déjà envoyé ; https uniquement. */
export async function getProviderDocumentUrl(documentType: DocumentType): Promise<string> {
  if (!supabase) throw new Error(translate('Une erreur est survenue. Réessaie.'));
  const { data, error } = await supabase.functions.invoke('get-provider-document-url', { body: { documentType } });
  const url = (data as { signedUrl?: unknown } | null)?.signedUrl;
  if (error || typeof url !== 'string' || !/^https:\/\//i.test(url)) {
    throw new Error(translate('Une erreur est survenue. Réessaie.'));
  }
  return url;
}
