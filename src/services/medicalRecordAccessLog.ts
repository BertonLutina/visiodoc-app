import { supabase, supabaseConfigured } from '@/lib/supabase';

/**
 * Journal d'accès au dossier médical (qui a consulté, quand), côté serveur.
 *
 * Le mobile n'écrit JAMAIS directement dans `medical_record_access_logs` : un seul appel RPC par ouverture du dossier,
 * avec TOUS les dossiers affichés. Le praticien est `auth.uid()` (non envoyé). `p_channel` vaut exactement 'mobile'
 * (contrainte en base : 'web' ou 'mobile').
 * Disponible sur UAT ; pas encore sur Pro (migrations 20261216170000 et 20261216170500).
 */
export type AccessLogInput = {
  patientId: string;
  /** Dossiers réellement affichés. Tableau vide : rien n'est consulté, aucun appel. */
  medicalRecordIds: string[];
  /** Dossier d'un enfant, sinon `null`. */
  childId: string | null;
};

export type AccessLogOutcome = 'logged' | 'skipped' | 'denied' | 'unavailable' | 'failed';

/**
 * Échec NON bloquant : ne jamais empêcher l'affichage du dossier ; l'erreur est seulement journalisée.
 * - 42501 : pas de consentement ou pas praticien → on ne réessaie pas.
 * - fonction absente (environnement non migré : PGRST202 / 42883) → on s'abstient ; aucune écriture directe n'est
 *   tentée (le mobile n'en faisait aucune, et la période de transition n'a donc rien à rattraper).
 */
export async function logMedicalRecordAccess(input: AccessLogInput): Promise<AccessLogOutcome> {
  if (!supabaseConfigured || !supabase) return 'skipped';
  const ids = Array.from(new Set(input.medicalRecordIds.filter(Boolean)));
  if (!input.patientId || ids.length === 0) return 'skipped';
  try {
    const { error } = await supabase.rpc('log_medical_record_access', {
      p_patient_id: input.patientId,
      p_medical_record_ids: ids,
      p_child_id: input.childId ?? null,
      p_channel: 'mobile',
    });
    if (!error) return 'logged';
    if (error.code === '42501') {
      console.warn('[journal d\'accès] refusé (consentement ou rôle)', error.code);
      return 'denied';
    }
    if (error.code === 'PGRST202' || error.code === '42883') {
      console.warn("[journal d'accès] fonction absente sur cet environnement", error.code);
      return 'unavailable';
    }
    console.warn("[journal d'accès] échec", error.code ?? 'inconnu');
    return 'failed';
  } catch (e) {
    console.warn("[journal d'accès] échec réseau", (e as { message?: string })?.message ?? 'inconnu');
    return 'failed';
  }
}

/** Clé stable d'une ouverture de dossier : sert à n'appeler le serveur qu'une fois par ouverture. */
export function accessLogKey(input: AccessLogInput): string {
  return `${input.patientId}|${input.childId ?? ''}|${[...new Set(input.medicalRecordIds)].sort().join(',')}`;
}
