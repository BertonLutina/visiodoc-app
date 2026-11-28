import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { supabase } from '@/lib/supabase';
import { evaluateMinVersion, type MinVersionDecision } from '@/utils/appVersion';

const NOT_REQUIRED: MinVersionDecision = { required: false, storeUrl: null };
const TIMEOUT_MS = 6000;

/** Version de l'application installée (app.json). */
export const currentAppVersion = (): string | null => Constants.expoConfig?.version ?? null;

/**
 * Lit la version minimale (`get_mobile_min_supported_versions`, RPC publique en lecture seule, sans connexion)
 * et décide si l'écran « Mise à jour requise » doit bloquer. Toute panne (réseau, délai, serveur) laisse
 * l'application démarrer : on ne bloque jamais un utilisateur sur une erreur.
 */
export async function checkMinVersion(): Promise<MinVersionDecision> {
  if (!supabase) return NOT_REQUIRED;
  try {
    const call = supabase.rpc('get_mobile_min_supported_versions');
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS));
    const { data, error } = (await Promise.race([call, timeout])) as { data: unknown; error: unknown };
    if (error) return NOT_REQUIRED;
    return evaluateMinVersion(data, Platform.OS, currentAppVersion());
  } catch {
    return NOT_REQUIRED;
  }
}
