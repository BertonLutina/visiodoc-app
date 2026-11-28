import type { AppEnv } from './appEnv';

/** Références (sous-domaines) des projets Supabase de VisioDoc. Non secrètes. */
export const UAT_PROJECT_REF = 'pslypdfjmjetjhtpzwip';
export const PRO_PROJECT_REF = 'cftqxuxhsellvquidpxr';

/** Projet attendu par environnement : `development` et `uat` visent UAT, `production` vise Pro. */
export const expectedProjectRef = (appEnv: AppEnv): string =>
  appEnv === 'production' ? PRO_PROJECT_REF : UAT_PROJECT_REF;

export type SupabaseTargetProblem = {
  message: string;
  /** `true` : écran bloquant (development / uat). `false` : journal d'erreur seul (production). */
  blocking: boolean;
};

type TargetInput = { url?: string; anonKey?: string; appEnv: AppEnv };

/** Référence de projet d'une URL `https://<ref>.supabase.co`, ou `null` si l'URL n'a pas cette forme. */
export function projectRefFromUrl(url: string | undefined): string | null {
  if (!url) return null;
  const match = /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/i.exec(url.trim());
  return match ? match[1].toLowerCase() : null;
}

function decodeBase64Url(segment: string): string | null {
  try {
    const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    return typeof atob === 'function' ? atob(padded) : null;
  } catch {
    return null;
  }
}

/**
 * Référence de projet portée par une clé JWT (champ `ref`, non secret), ou `null` pour toute clé
 * qui n'est pas un JWT lisible (ex. clé `sb_publishable_...`). Ne renvoie jamais la clé elle-même.
 */
export function projectRefFromKey(key: string | undefined): string | null {
  if (!key) return null;
  const parts = key.trim().split('.');
  if (parts.length !== 3) return null;
  const json = decodeBase64Url(parts[1]);
  if (!json) return null;
  try {
    const ref = (JSON.parse(json) as { ref?: unknown }).ref;
    return typeof ref === 'string' ? ref.toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * Vérifie que l'URL Supabase (et le `ref` de la clé anon, si lisible) correspondent au projet attendu
 * pour l'environnement du build. Renvoie `null` si tout est cohérent ou si l'URL est absente (c'est alors
 * `configurationProblem` qui parle). Les messages ne contiennent que des références de projet, jamais la clé.
 *
 * Comportement : development / uat => `blocking` (écran d'erreur) ; production => journal d'erreur seul,
 * pour ne pas rendre l'app inutilisable sur une simple erreur de variable, sans jamais être silencieux.
 */
export function supabaseTargetProblem({ url, anonKey, appEnv }: TargetInput): SupabaseTargetProblem | null {
  const urlRef = projectRefFromUrl(url);
  const expected = expectedProjectRef(appEnv);
  const blocking = appEnv !== 'production';
  const target = appEnv === 'production' ? 'Pro' : 'UAT';

  if (url && url.trim() !== '' && urlRef === null) {
    return {
      blocking,
      message: `Configuration incohérente : EXPO_PUBLIC_SUPABASE_URL n'a pas la forme https://<projet>.supabase.co (build ${appEnv}).`,
    };
  }
  if (urlRef !== null && urlRef !== expected) {
    return {
      blocking,
      message: `Configuration incohérente : le build ${appEnv} doit viser le projet ${target} (${expected}) mais EXPO_PUBLIC_SUPABASE_URL vise ${urlRef}. Corrigez la variable EAS de ce profil.`,
    };
  }
  const keyRef = projectRefFromKey(anonKey);
  if (keyRef !== null && urlRef !== null && keyRef !== urlRef) {
    return {
      blocking,
      message: `Configuration incohérente : la clé anonyme appartient au projet ${keyRef} alors que l'URL vise ${urlRef} (build ${appEnv}). Corrigez EXPO_PUBLIC_SUPABASE_ANON_KEY dans les variables EAS de ce profil.`,
    };
  }
  return null;
}
