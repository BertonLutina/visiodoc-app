import { supabase } from '@/lib/supabase';

/**
 * Consentement d'accès au dossier médical (guide mobile, étape 9.2) : lecture seule.
 * - Table `medical_record_consent` (patient_id, doctor_id, consent_status 'granted' | 'revoked' | 'expired',
 *   granted_at, revoked_at, expires_at). Le consentement est créé par le trigger serveur à la réservation :
 *   le mobile n'insère ni ne modifie rien ici.
 * - L'accès réel d'un médecin reste décidé par `has_medical_record_consent(patient_id, doctor_id)` côté serveur.
 * - Les noms viennent de la vue `provider_identity` (jamais e-mail ni téléphone).
 */
export type ConsentState = 'granted' | 'revoked' | 'expired' | 'pending';

export type RecordConsent = {
  id: string;
  doctorId: string;
  doctorName: string;
  state: ConsentState;
  grantedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
};

type ConsentRow = {
  id?: unknown;
  doctor_id?: unknown;
  consent_status?: unknown;
  granted_at?: unknown;
  revoked_at?: unknown;
  expires_at?: unknown;
};

const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

/** Un consentement « accordé » dont la date d'expiration est passée vaut « expiré ». */
export function consentState(row: ConsentRow, now: number = Date.now()): ConsentState {
  const status = row.consent_status;
  if (status === 'revoked') return 'revoked';
  if (status === 'expired') return 'expired';
  if (status === 'granted') {
    const exp = str(row.expires_at);
    if (exp && new Date(exp).getTime() < now) return 'expired';
    return 'granted';
  }
  return 'pending';
}

export function mapConsentRows(
  rows: unknown,
  names: Record<string, string>,
  fallbackName: string,
  now: number = Date.now(),
): RecordConsent[] {
  const list = Array.isArray(rows) ? (rows as ConsentRow[]) : [];
  const order: Record<ConsentState, number> = { granted: 0, pending: 1, expired: 2, revoked: 3 };
  return list
    .filter((r) => typeof r?.doctor_id === 'string')
    .map((r) => {
      const doctorId = r.doctor_id as string;
      return {
        id: String(r.id ?? doctorId),
        doctorId,
        doctorName: names[doctorId] || fallbackName,
        state: consentState(r, now),
        grantedAt: str(r.granted_at),
        expiresAt: str(r.expires_at),
        revokedAt: str(r.revoked_at),
      };
    })
    .sort((a, b) => order[a.state] - order[b.state] || (b.grantedAt ?? '').localeCompare(a.grantedAt ?? ''));
}

export async function listMyRecordConsents(patientId: string, fallbackName: string): Promise<RecordConsent[]> {
  if (!supabase || !patientId) return [];
  const { data, error } = await supabase
    .from('medical_record_consent')
    .select('id, doctor_id, consent_status, granted_at, revoked_at, expires_at')
    .eq('patient_id', patientId);
  if (error) throw error;
  const ids = [...new Set((data ?? []).map((r: any) => r.doctor_id).filter(Boolean))] as string[];
  const names: Record<string, string> = {};
  if (ids.length) {
    const { data: docs } = await supabase.from('provider_identity').select('id, first_name, last_name').in('id', ids);
    for (const d of (docs ?? []) as any[]) {
      const full = [d.first_name, d.last_name].filter(Boolean).join(' ').trim();
      if (full) names[d.id] = full;
    }
  }
  return mapConsentRows(data, names, fallbackName);
}
