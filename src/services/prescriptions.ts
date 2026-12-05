import { supabase, supabaseConfigured } from '@/lib/supabase';

/** Ordonnances du patient : lecture seule (`prescriptions` + `prescription_items`, guide étape 9.1). */
export const PRESCRIPTION_STATUSES = [
  'draft',
  'signed',
  'issued',
  'partially_dispensed',
  'dispensed',
  'cancelled',
  'expired',
] as const;

export type PrescriptionStatus = (typeof PRESCRIPTION_STATUSES)[number];

export type PrescriptionItem = {
  id: string;
  name: string;
  dosage: string | null;
  form: string | null;
  dosePerIntake: string | null;
  frequency: string | null;
  durationDays: number | null;
  totalQuantity: string | null;
  instructions: string | null;
};

export type Prescription = {
  id: string;
  number: string;
  status: PrescriptionStatus;
  prescribedAt: string | null;
  expiresAt: string | null;
  doctorName: string;
  /** Enfant concerné (consultation avec `child_id`) ; `null` = le patient lui-même. */
  childId: string | null;
  /** Page publique du pharmacien ; `null` si l'ordonnance ne peut pas être délivrée. */
  qrUrl: string | null;
  items: PrescriptionItem[];
};

const VERIFY_URL = 'https://visiodoc.cd/?verify_rx=';
const DELIVERABLE: readonly string[] = ['signed', 'issued', 'partially_dispensed'];

/** Statut affiché : inconnu = brouillon (jamais de QR) ; délivrable mais échue = expirée. */
export function effectiveStatus(status: unknown, expiresAt: string | null | undefined, now: number = Date.now()): PrescriptionStatus {
  const known = (PRESCRIPTION_STATUSES as readonly unknown[]).includes(status) ? (status as PrescriptionStatus) : 'draft';
  if (DELIVERABLE.includes(known) && expiresAt && Date.parse(expiresAt) <= now) return 'expired';
  return known;
}

export function prescriptionQrUrl(status: string, hash: string | null | undefined): string | null {
  if (!DELIVERABLE.includes(status) || !hash || !/^[0-9a-f]{64}$/.test(hash)) return null;
  return `${VERIFY_URL}${hash}`;
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

function mapItem(row: any): PrescriptionItem {
  return {
    id: row.id,
    name: row.medication_name ?? '',
    dosage: text(row.dosage),
    form: text(row.pharmaceutical_form),
    dosePerIntake: text(row.dose_per_intake),
    frequency: text(row.frequency),
    durationDays: typeof row.duration_days === 'number' ? row.duration_days : null,
    totalQuantity: text(row.total_quantity),
    instructions: text(row.instructions),
  };
}

/** Mode démonstration (aucun backend configuré) : une ordonnance factice, jamais vérifiable. */
function demoPrescription(): Prescription {
  return {
    id: 'rx-demo',
    number: 'RX-DEMO-001',
    status: 'signed',
    prescribedAt: '2026-12-01T09:00:00Z',
    expiresAt: null,
    doctorName: 'Jean Kabasele',
    childId: null,
    qrUrl: prescriptionQrUrl('signed', '0'.repeat(64)),
    items: [
      mapItem({ id: 'm-1', medication_name: 'Paracétamol', dosage: '500 mg', pharmaceutical_form: 'Comprimé', frequency: '3x/jour', duration_days: 5 }),
    ],
  };
}

export async function getMyPrescriptions(patientId: string, now: number = Date.now()): Promise<Prescription[]> {
  if (!supabaseConfigured || !supabase) return [demoPrescription()];
  const { data, error } = await supabase
    .from('prescriptions')
    .select(
      'id, prescription_number, status, prescribed_at, expires_at, qr_token_hash, doctor_id, ' +
        'consultation:consultations!consultation_id(child_id), ' +
        'prescription_items(id, medication_name, dosage, pharmaceutical_form, dose_per_intake, frequency, duration_days, total_quantity, instructions, sort_order)',
    )
    .eq('patient_id', patientId)
    .order('prescribed_at', { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as any[];
  if (rows.length === 0) return [];

  // Identité du praticien : uniquement par la vue `provider_identity` (jamais `users`).
  const doctorIds = [...new Set(rows.map((r) => r.doctor_id).filter(Boolean))];
  const doctors = await supabase.from('provider_identity').select('id, first_name, last_name').in('id', doctorIds);
  if (doctors.error) throw doctors.error;
  const names = new Map(
    ((doctors.data ?? []) as any[]).map((d) => [d.id, `${d.first_name ?? ''} ${d.last_name ?? ''}`.trim()]),
  );

  return rows.map((r) => {
    const status = effectiveStatus(r.status, r.expires_at, now);
    return {
      id: r.id,
      number: r.prescription_number,
      status,
      prescribedAt: r.prescribed_at ?? null,
      expiresAt: r.expires_at ?? null,
      doctorName: names.get(r.doctor_id) ?? '',
      childId: r.consultation?.child_id ?? null,
      qrUrl: prescriptionQrUrl(status, r.qr_token_hash),
      items: [...(r.prescription_items ?? [])]
        .sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        .map(mapItem),
    };
  });
}
