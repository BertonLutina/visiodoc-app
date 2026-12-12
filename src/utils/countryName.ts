import { COUNTRIES } from '@/config/countries';

/**
 * Nom complet d'un pays pour l'affichage, traduit (clé = texte français de `COUNTRIES[code].nameLong`,
 * p. ex. « République démocratique du Congo »). Ne lit jamais `countries.name` en base (casse variable)
 * ni le nom court. Pays hors config : repli sur le nom fourni.
 */
export function countryFullName(code: string, fallbackName: string, t: (key: string) => string): string {
  const long = COUNTRIES[code]?.nameLong;
  return long ? t(long) : fallbackName;
}
