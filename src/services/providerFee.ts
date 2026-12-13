import { supabase, supabaseConfigured } from '@/lib/supabase';

export type ProviderFee = {
  /** Tarif fixé par la plateforme (`public_provider_listing`) ; `null` si non publié. */
  gross: number | null;
  currency: string | null;
  /** Part de la plateforme, en fraction (0.04 = 4 %) ; `null` si non configurée. */
  feePercent: number | null;
  net: number | null;
};

export function parseFeePercent(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n < 1 ? n : null;
}

/** Même formule que le serveur (migration 20261029233000) : net = brut × (1 − frais). */
export function netAmount(gross: number | null, feePercent: number | null): number | null {
  if (gross === null || feePercent === null) return null;
  return Math.round(gross * (1 - feePercent) * 100) / 100;
}

/** Lecture seule avec la session du praticien. Aucune valeur par défaut inventée. */
export async function getProviderFee(providerId: string): Promise<ProviderFee> {
  const unknown: ProviderFee = { gross: null, currency: null, feePercent: null, net: null };
  if (!supabaseConfigured || !supabase) return unknown;

  const listing = await supabase
    .from('public_provider_listing')
    .select('consultation_fee, currency_code, country_id')
    .eq('id', providerId)
    .maybeSingle();
  if (listing.error) throw listing.error;
  const row = listing.data as { consultation_fee: unknown; currency_code: string | null; country_id: string | null } | null;
  if (!row) return unknown;

  const gross = row.consultation_fee === null || row.consultation_fee === undefined ? null : Number(row.consultation_fee);

  let feePercent: number | null = null;
  if (row.country_id) {
    const config = await supabase
      .from('payment_fee_config')
      .select('integrator_fee_percent')
      .eq('country_id', row.country_id)
      .maybeSingle();
    if (config.error) throw config.error;
    feePercent = parseFeePercent((config.data as { integrator_fee_percent?: unknown } | null)?.integrator_fee_percent);
  }

  const safeGross = gross !== null && Number.isFinite(gross) ? gross : null;
  return { gross: safeGross, currency: row.currency_code, feePercent, net: netAmount(safeGross, feePercent) };
}
