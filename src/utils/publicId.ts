const CHARSET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const ID_LENGTH = 10;

/** Identifiant public d'un patient, même format que le web : `pat_` + 10 caractères [a-z0-9]. */
export function generatePatientPublicId(random: () => number = Math.random): string {
  const part = Array.from({ length: ID_LENGTH }, () => CHARSET[Math.floor(random() * CHARSET.length)]).join('');
  return `pat_${part}`;
}
