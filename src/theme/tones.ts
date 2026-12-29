// Couleurs d'espace : vert côté patient, orange côté praticien.
// POINT UNIQUE : tout l'habillage (halo, boutons, onglets, pastilles) lit ces valeurs via `useTone()`.

export type Tone = 'patient' | 'provider';

export type ToneColors = {
  /** Boutons, onglet actif, icônes. */
  main: string;
  /** Fin du dégradé des cartes pleines, texte sur fond doux. */
  dark: string;
  /** Fond doux des pastilles et des cartes teintées. */
  soft: string;
  /** Contour des boutons secondaires. */
  outline: string;
  /** Halo du fond, en haut à droite puis en haut à gauche. */
  glow: string;
  glow2: string;
  /** Fond de l'écran : presque blanc, la couleur ne se voit que dans les coins du haut. */
  base: string;
};

export const tones: Record<Tone, ToneColors> = {
  patient: {
    main: '#0F6E56',
    dark: '#085041',
    soft: '#E1F5EE',
    outline: '#B3D2CA',
    glow: '#A9E2CF',
    glow2: '#DDE3FA',
    base: '#FCFEFD',
  },
  provider: {
    main: '#D9500A',
    dark: '#9A3412',
    soft: '#FFF0E4',
    outline: '#F3C8AE',
    glow: '#FFD3B2',
    glow2: '#E1F5EE',
    base: '#FFFDFB',
  },
};

export const toneForRole = (role?: string | null): Tone => (role === 'provider' ? 'provider' : 'patient');

/** Ombres douces, avec un filet très fin : sans lui, les cartes blanches se perdent sur le fond presque blanc (New Architecture : `boxShadow` est rendu pareil sur iOS, Android et web). */
export const shadows = {
  card: { boxShadow: '0px 0px 0px 1px rgba(12, 60, 48, 0.07), 0px 10px 26px -16px rgba(12, 60, 48, 0.30)' },
  float: { boxShadow: '0px 12px 30px -12px rgba(12, 60, 48, 0.38)' },
  soft: { boxShadow: '0px 0px 0px 1px rgba(12, 60, 48, 0.07), 0px 6px 16px -10px rgba(12, 60, 48, 0.30)' },
} as const;
