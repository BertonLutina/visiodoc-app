/**
 * Version minimale supportée (ticket « Version minimale supportée de l'application »).
 * Le serveur renvoie `get_mobile_min_supported_versions()` : { ios, android, ios_store_url, android_store_url }.
 * Une version minimale à `0.0.0` (ou illisible) ne bloque jamais : l'écran « Mise à jour requise » n'apparaît que
 * lorsqu'un seuil strictement positif est dépassé par le bas.
 */

/** « 1.2.3 » → [1, 2, 3] ; « v1.2 » → [1, 2, 0] ; illisible → null. Les suffixes (« -beta ») sont ignorés. */
export function parseVersion(value: unknown): [number, number, number] | null {
  if (typeof value !== 'string') return null;
  const m = /^\s*v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(value);
  if (!m) return null;
  return [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)];
}

/** Négatif si a < b, 0 si égales, positif si a > b. Une version illisible vaut 0.0.0. */
export function compareVersions(a: unknown, b: unknown): number {
  const pa = parseVersion(a) ?? [0, 0, 0];
  const pb = parseVersion(b) ?? [0, 0, 0];
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

export type MinVersionPayload = {
  ios?: unknown;
  android?: unknown;
  ios_store_url?: unknown;
  android_store_url?: unknown;
};

export type MinVersionDecision = { required: boolean; storeUrl: string | null };

/** Lien de boutique accepté : https uniquement (jamais un schéma venant d'une réponse réseau). */
export function safeStoreUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const url = value.trim();
  return /^https:\/\/[^\s]+$/i.test(url) ? url : null;
}

/** Décision pour une plateforme (`ios` | `android`) ; toute autre plateforme ou charge illisible : pas de blocage. */
export function evaluateMinVersion(
  payload: unknown,
  platform: string,
  currentVersion: string | null | undefined,
): MinVersionDecision {
  if ((platform !== 'ios' && platform !== 'android') || !payload || typeof payload !== 'object') {
    return { required: false, storeUrl: null };
  }
  const p = payload as MinVersionPayload;
  const min = platform === 'ios' ? p.ios : p.android;
  const storeUrl = safeStoreUrl(platform === 'ios' ? p.ios_store_url : p.android_store_url);
  const minParsed = parseVersion(min);
  if (!minParsed || !currentVersion || !parseVersion(currentVersion)) return { required: false, storeUrl };
  return { required: compareVersions(currentVersion, min) < 0, storeUrl };
}
