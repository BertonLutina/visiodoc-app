import * as Crypto from 'expo-crypto';
import { supabase, supabaseConfigured } from '@/lib/supabase';
import { translate } from '@/i18n/core';
import { calculateAge } from './providerApi';
import type { PrescriptionStatus } from './prescriptions';

/* ------------------------------------------------------------------------------------------------
 * Rédaction d'une ordonnance par le prestataire : même contrat que le web (brouillon, lignes, signature
 * avec hash du jeton QR, événement, `notify-prescription-issued`). Les règles sont appliquées par le serveur
 * (migration 20261119300000) : patient déjà consulté, signature réservée à un praticien validé,
 * patient / praticien / consultation immuables. Les contenus ne sont jamais journalisés.
 * ---------------------------------------------------------------------------------------------- */

export type WriterErrorKind = 'patient_not_consulted' | 'provider_not_validated' | 'immutable' | 'conflict' | 'not_found' | 'unavailable';

/** Erreur dont le message est déjà traduit et affichable tel quel. */
export class PrescriptionWriteError extends Error {
  kind: WriterErrorKind;
  constructor(kind: WriterErrorKind) {
    super(translate(MESSAGES[kind]));
    this.name = 'PrescriptionWriteError';
    this.kind = kind;
  }
}

const MESSAGES: Record<WriterErrorKind, string> = {
  patient_not_consulted: 'Vous ne pouvez créer une ordonnance que pour un patient que vous avez déjà consulté.',
  provider_not_validated: 'Votre compte doit être validé avant de pouvoir signer une ordonnance.',
  immutable: "Le patient, le praticien et la consultation d'une ordonnance ne peuvent pas être modifiés.",
  conflict: "Cette ordonnance n'est plus un brouillon. Rechargez la page.",
  not_found: 'Consultation introuvable ou accès refusé.',
  unavailable: 'Opération impossible pour le moment. Vérifie ta connexion et réessaie.',
};

function writeError(e: { code?: string; message?: string } | null, step: 'create' | 'sign'): PrescriptionWriteError {
  const message = e?.message ?? '';
  if (/Signature interdite|pas encore validé/.test(message)) return new PrescriptionWriteError('provider_not_validated');
  if (/Modification interdite|immuables/.test(message)) return new PrescriptionWriteError('immutable');
  if (e?.code === '42501') return new PrescriptionWriteError(step === 'sign' ? 'provider_not_validated' : 'patient_not_consulted');
  return new PrescriptionWriteError('unavailable');
}

export type DraftLine = {
  name: string;
  dosage: string;
  frequency: string;
  durationDays: number | null;
  instructions: string;
  /** Renseignés quand la ligne vient du catalogue (ou d'un brouillon créé sur le web) : conservés tels quels. */
  medicationId?: string | null;
  activeIngredient?: string | null;
  form?: string | null;
  route?: string | null;
  dosePerIntake?: string | null;
  totalQuantity?: string | null;
};

export type SignIssue = 'license' | 'empty' | 'name' | 'duration';

function lineIssue(lines: DraftLine[]): 'name' | 'duration' | null {
  if (lines.some((l) => !l.name.trim())) return 'name';
  if (lines.some((l) => l.durationDays !== null && !(Number.isInteger(l.durationDays) && l.durationDays > 0))) return 'duration';
  return null;
}

export function signIssue(license: string, lines: DraftLine[]): SignIssue | null {
  if (!license.trim()) return 'license';
  if (lines.length === 0) return 'empty';
  return lineIssue(lines);
}

export { lineIssue };

export function newPrescriptionNumber(now: Date = new Date(), random: () => number = Math.random): string {
  const day = now.toISOString().slice(0, 10).replace(/-/g, '');
  return `RX-${day}-${Math.floor(1000 + random() * 9000)}`;
}

const orNull = (v: string | null | undefined) => v?.trim() || null;

function toRow(prescriptionId: string, l: DraftLine, index: number) {
  return {
    prescription_id: prescriptionId,
    medication_id: l.medicationId ?? null,
    medication_name: l.name.trim(),
    active_ingredient: orNull(l.activeIngredient),
    dosage: orNull(l.dosage),
    pharmaceutical_form: orNull(l.form),
    route: orNull(l.route) ?? 'orale',
    dose_per_intake: orNull(l.dosePerIntake),
    frequency: orNull(l.frequency),
    duration_days: l.durationDays,
    total_quantity: orNull(l.totalQuantity),
    instructions: orNull(l.instructions),
    sort_order: index + 1,
  };
}

function fromRow(r: any): DraftLine {
  return {
    name: r.medication_name ?? '',
    dosage: r.dosage ?? '',
    frequency: r.frequency ?? '',
    durationDays: typeof r.duration_days === 'number' ? r.duration_days : null,
    instructions: r.instructions ?? '',
    medicationId: r.medication_id ?? null,
    activeIngredient: r.active_ingredient ?? null,
    form: r.pharmaceutical_form ?? null,
    route: r.route ?? null,
    dosePerIntake: r.dose_per_intake ?? null,
    totalQuantity: r.total_quantity ?? null,
  };
}

export type WritingContext = {
  patientId: string;
  patientName: string;
  isChild: boolean;
  age: number | null;
  weightKg: number | null;
  /** `''` : aucune allergie renseignée ; `null` : information illisible (ne jamais afficher « aucune »). */
  allergies: string | null;
  license: string;
  prescription: { id: string; status: PrescriptionStatus; number: string; lines: DraftLine[] } | null;
};

const asOne = (v: any) => (Array.isArray(v) ? v[0] : v) ?? null;

/** Mode démonstration (aucun backend configuré) : consultation factice, rien n'est enregistré. */
function demoContext(): WritingContext {
  return { patientId: 'p-demo', patientName: 'Marie Ilunga', isChild: false, age: 34, weightKg: null, allergies: 'Pénicilline', license: 'CD-MG-2019-0042', prescription: null };
}

export async function getWritingContext(consultationId: string, doctorId: string): Promise<WritingContext> {
  if (!supabaseConfigured || !supabase) return demoContext();
  const consultation = await supabase
    .from('consultations')
    .select(
      'id, patient_id, child_id, patient:users!consultations_patient_id_fkey ( first_name, last_name, date_of_birth, allergies ), ' +
        'child:patient_children!child_id ( first_name, last_name, date_of_birth, allergies )',
    )
    .eq('id', consultationId)
    .eq('doctor_id', doctorId)
    .maybeSingle();
  if (consultation.error) throw new PrescriptionWriteError('unavailable');
  if (!consultation.data) throw new PrescriptionWriteError('not_found');
  const row = consultation.data as any;
  const isChild = Boolean(row.child_id);
  const person = asOne(isChild ? row.child : row.patient);

  const [professional, prescription, measure] = await Promise.all([
    supabase.from('healthcare_professionals').select('license_number').eq('user_id', doctorId).maybeSingle(),
    supabase
      .from('prescriptions')
      .select('id, status, prescription_number, prescription_items(*)')
      .eq('consultation_id', consultationId)
      .eq('doctor_id', doctorId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    isChild
      ? supabase
          .from('patient_child_measurements')
          .select('weight_kg')
          .eq('child_id', row.child_id)
          .not('weight_kg', 'is', null)
          .order('measured_at', { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  // Sans cette lecture, un brouillon ou une ordonnance déjà signée passerait pour absente.
  if (prescription.error) throw new PrescriptionWriteError('unavailable');
  const rx = prescription.data as any;
  const weight = (measure.data as any)?.weight_kg;

  return {
    patientId: row.patient_id,
    patientName: person ? `${person.first_name ?? ''} ${person.last_name ?? ''}`.trim() : '',
    isChild,
    age: calculateAge(person?.date_of_birth),
    weightKg: weight != null ? Number(weight) : null,
    allergies: person ? (person.allergies?.trim() ?? '') : null,
    license: (professional.data as any)?.license_number?.trim() ?? '',
    prescription: rx
      ? {
          id: rx.id,
          status: rx.status,
          number: rx.prescription_number,
          lines: [...(rx.prescription_items ?? [])].sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map(fromRow),
        }
      : null,
  };
}

export type CatalogMedication = {
  id: string;
  name: string;
  activeIngredient: string | null;
  strength: string | null;
  form: string | null;
  route: string | null;
};

export async function searchMedications(query: string): Promise<CatalogMedication[]> {
  // Les caractères réservés du filtre PostgREST sont retirés de la saisie.
  const term = query.replace(/[,()%*\\"']/g, ' ').trim();
  if (!term || !supabaseConfigured || !supabase) return [];
  const { data, error } = await supabase
    .from('medication_catalog')
    .select('id, name, active_ingredient, strength, pharmaceutical_form, administration_route')
    .eq('is_active', true)
    .or(`name.ilike.%${term}%,generic_name.ilike.%${term}%,active_ingredient.ilike.%${term}%`)
    .order('name', { ascending: true })
    .limit(10);
  if (error) return [];
  return ((data ?? []) as any[]).map((m) => ({
    id: m.id,
    name: m.name,
    activeIngredient: m.active_ingredient ?? null,
    strength: m.strength ?? null,
    form: m.pharmaceutical_form ?? null,
    route: m.administration_route ?? null,
  }));
}

/** Enregistre le brouillon (création si besoin) et remplace ses lignes. Retourne l'id de l'ordonnance. */
export async function saveDraft(input: {
  consultationId: string;
  patientId: string;
  doctorId: string;
  prescriptionId: string | null;
  lines: DraftLine[];
}): Promise<string> {
  if (!supabaseConfigured || !supabase) throw new PrescriptionWriteError('unavailable');
  let id = input.prescriptionId;
  if (!id) {
    const created = await supabase
      .from('prescriptions')
      .insert({
        prescription_number: newPrescriptionNumber(),
        consultation_id: input.consultationId,
        patient_id: input.patientId,
        doctor_id: input.doctorId,
        status: 'draft',
      })
      .select('id')
      .single();
    if (created.error || !created.data) throw writeError(created.error, 'create');
    id = (created.data as any).id as string;
  }
  const removed = await supabase.from('prescription_items').delete().eq('prescription_id', id);
  if (removed.error) throw writeError(removed.error, 'create');
  if (input.lines.length > 0) {
    const added = await supabase.from('prescription_items').insert(input.lines.map((l, i) => toRow(id!, l, i)));
    if (added.error) throw writeError(added.error, 'create');
  }
  return id;
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Signe un brouillon : action définitive. Seul le hash SHA-256 du jeton aléatoire est conservé (QR). */
export async function signPrescription(input: { prescriptionId: string; doctorId: string; license: string }): Promise<void> {
  if (!supabaseConfigured || !supabase) throw new PrescriptionWriteError('unavailable');
  const license = input.license.trim();
  const token = hex(await Crypto.getRandomBytesAsync(16));
  const tokenHash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, token);
  const signed = await supabase
    .from('prescriptions')
    .update({
      status: 'signed',
      signed_at: new Date().toISOString(),
      signed_by: input.doctorId,
      doctor_license_snapshot: license,
      qr_token_hash: tokenHash,
    })
    .eq('id', input.prescriptionId)
    .eq('doctor_id', input.doctorId)
    .eq('status', 'draft')
    .select('id');
  if (signed.error) throw writeError(signed.error, 'sign');
  if (!signed.data || (signed.data as any[]).length === 0) throw new PrescriptionWriteError('conflict');

  // Journal et notification : au mieux, l'ordonnance est déjà signée.
  try {
    await supabase.from('prescription_events').insert({
      prescription_id: input.prescriptionId,
      actor_id: input.doctorId,
      event_type: 'signed',
      previous_status: 'draft',
      new_status: 'signed',
      metadata: { license },
    });
    await supabase.functions.invoke('notify-prescription-issued', { body: { prescriptionId: input.prescriptionId } });
  } catch {
    /* ne remet pas la signature en cause */
  }
}
