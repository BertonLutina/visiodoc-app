import { translate } from '@/i18n/core';

/** Formats et taille acceptés par le stockage « medical-record-attachments » (correctif serveur du 28/11). */
export const ATTACHMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
] as const;

export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

export type AttachmentIssue = 'format' | 'size';

/** Contrôle avant envoi ; taille inconnue : le serveur tranche. */
export function attachmentIssue(mimeType: string, size: number | null | undefined): AttachmentIssue | null {
  if (!(ATTACHMENT_MIME_TYPES as readonly string[]).includes(mimeType.toLowerCase())) return 'format';
  if (typeof size === 'number' && size > ATTACHMENT_MAX_BYTES) return 'size';
  return null;
}

export function attachmentIssueMessage(issue: AttachmentIssue): string {
  return issue === 'size'
    ? translate('Fichier trop lourd : 10 Mo maximum.')
    : translate('Format non accepté : PDF, JPEG, PNG, WebP, HEIC ou HEIF uniquement.');
}

/** Refus du serveur de stockage (format ou taille) → message compréhensible ; `null` pour toute autre erreur. */
export function attachmentServerMessage(error: any): string | null {
  const message = String(error?.message ?? '');
  const status = String(error?.statusCode ?? error?.status ?? '');
  if (status === '413' || /exceeded the maximum allowed size|payload too large/i.test(message)) {
    return attachmentIssueMessage('size');
  }
  if (status === '415' || /mime type .* is not supported|invalid_mime_type/i.test(message)) {
    return attachmentIssueMessage('format');
  }
  return null;
}
