import { supabase } from '@/lib/supabase';
import { translate } from '@/i18n/core';

/**
 * Demande de changement de spécialité (guide mobile, étape 9.6 ; API Reference §3).
 * - La spécialité d'un praticien (`healthcare_professionals.service_type_id`, FK vers `specialties.id`) ne change
 *   JAMAIS en direct : seule l'insertion dans `specialty_change_requests` est faite côté client.
 *   Spécialité du catalogue : { provider_id, current_service_type_id, requested_service_type_id, status: 'pending' }.
 *   Proposition en texte libre : { provider_id, current_service_type_id, requested_label, status: 'pending' }
 *   (requested_service_type_id reste null).
 * - Le validateur (spécialité existante) ou l'administrateur pays (nouvelle spécialité) traite la demande ; le statut
 *   (pending / approved / rejected) se lit sur la même table.
 * - Catalogue : table globale `specialties` (id, labels jsonb { fr: '…' }).
 */
export type SpecialtyRequestStatus = 'pending' | 'approved' | 'rejected';

export type Specialty = { id: string; label: string };

export type SpecialtyRequest = {
  id: string;
  status: SpecialtyRequestStatus;
  /** Libellé affiché : spécialité choisie, ou texte proposé. */
  label: string;
  isProposal: boolean;
  createdAt: string | null;
};

export type SpecialtyChoice = { serviceTypeId: string } | { label: string };

export const MAX_PROPOSED_LABEL = 80;

/** Libellé d'une ligne `specialties` dans la langue demandée, sinon le français, sinon la première valeur. */
export function specialtyLabel(labels: unknown, lang: string): string {
  if (!labels || typeof labels !== 'object') return '';
  const map = labels as Record<string, unknown>;
  const pick = (k: string) => (typeof map[k] === 'string' && (map[k] as string).trim() ? (map[k] as string).trim() : '');
  return pick(lang) || pick('fr') || Object.keys(map).map(pick).find(Boolean) || '';
}

export function mapSpecialties(rows: unknown, lang: string): Specialty[] {
  const list = Array.isArray(rows) ? (rows as any[]) : [];
  return list
    .map((r) => ({ id: typeof r?.id === 'string' ? r.id : String(r?.id ?? ''), label: specialtyLabel(r?.labels, lang) }))
    .filter((s) => s.id && s.label)
    .sort((a, b) => a.label.localeCompare(b.label, lang));
}

export function mapRequests(rows: unknown, specialties: Specialty[]): SpecialtyRequest[] {
  const list = Array.isArray(rows) ? (rows as any[]) : [];
  const byId = new Map(specialties.map((s) => [s.id, s.label]));
  return list.map((r) => {
    const status: SpecialtyRequestStatus = r?.status === 'approved' || r?.status === 'rejected' ? r.status : 'pending';
    const proposed = typeof r?.requested_label === 'string' && r.requested_label.trim() ? r.requested_label.trim() : '';
    const fromCatalog = r?.requested_service_type_id ? byId.get(String(r.requested_service_type_id)) : undefined;
    return {
      id: String(r?.id ?? ''),
      status,
      label: proposed || fromCatalog || '',
      isProposal: !!proposed && !r?.requested_service_type_id,
      createdAt: typeof r?.created_at === 'string' ? r.created_at : null,
    };
  });
}

export type RequestIssue = 'EMPTY' | 'TOO_LONG' | 'SAME_AS_CURRENT' | 'ALREADY_PENDING';

/** Contrôles avant l'envoi ; `null` si la demande peut partir. */
export function specialtyRequestIssue(
  choice: SpecialtyChoice | null,
  currentServiceTypeId: string | null,
  pending: SpecialtyRequest[],
): RequestIssue | null {
  if (pending.some((r) => r.status === 'pending')) return 'ALREADY_PENDING';
  if (!choice) return 'EMPTY';
  if ('serviceTypeId' in choice) {
    if (!choice.serviceTypeId) return 'EMPTY';
    return choice.serviceTypeId === currentServiceTypeId ? 'SAME_AS_CURRENT' : null;
  }
  const label = choice.label.trim();
  if (!label) return 'EMPTY';
  return label.length > MAX_PROPOSED_LABEL ? 'TOO_LONG' : null;
}

export function specialtyRequestIssueMessage(issue: RequestIssue): string {
  switch (issue) {
    case 'ALREADY_PENDING':
      return translate('Une demande est déjà en cours de traitement.');
    case 'SAME_AS_CURRENT':
      return translate('Cette spécialité est déjà la vôtre.');
    case 'TOO_LONG':
      return translate('Le nom de la spécialité est trop long.');
    default:
      return translate('Choisissez une spécialité ou proposez-en une.');
  }
}

export async function listSpecialties(lang: string): Promise<Specialty[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('specialties').select('id, labels');
  if (error) throw error;
  return mapSpecialties(data, lang);
}

export async function getMyServiceTypeId(userId: string): Promise<string | null> {
  if (!supabase || !userId) return null;
  const { data } = await supabase.from('healthcare_professionals').select('service_type_id').eq('user_id', userId).maybeSingle();
  return data?.service_type_id ? String(data.service_type_id) : null;
}

export async function listMySpecialtyRequests(userId: string, specialties: Specialty[]): Promise<SpecialtyRequest[]> {
  if (!supabase || !userId) return [];
  const { data, error } = await supabase
    .from('specialty_change_requests')
    .select('id, status, requested_service_type_id, requested_label, created_at')
    .eq('provider_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return mapRequests(data, specialties);
}

export function buildRequestRow(
  providerId: string,
  currentServiceTypeId: string | null,
  choice: SpecialtyChoice,
): Record<string, unknown> {
  return 'serviceTypeId' in choice
    ? {
        provider_id: providerId,
        current_service_type_id: currentServiceTypeId,
        requested_service_type_id: choice.serviceTypeId,
        status: 'pending' as const,
      }
    : {
        provider_id: providerId,
        current_service_type_id: currentServiceTypeId,
        requested_label: choice.label.trim(),
        status: 'pending' as const,
      };
}

export async function requestSpecialtyChange(
  providerId: string,
  currentServiceTypeId: string | null,
  choice: SpecialtyChoice,
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('specialty_change_requests').insert(buildRequestRow(providerId, currentServiceTypeId, choice));
  if (error) throw error;
}
