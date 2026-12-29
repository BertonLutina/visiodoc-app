// Palette VisioDoc — marque (logo + mockup) ; les couleurs d'espace (patient / praticien) sont dans tones.ts
export const colors = {
  primary: '#0F6E56', // vert émeraude VisioDoc
  primaryDark: '#085041',
  primaryLight: '#E1F5EE',
  mint: '#9FE1CB',
  soft: '#2E9B79', // vert moyen — actions secondaires
  clay: '#9A3412', // accent terre/orange — méta / dates
  accent: '#D9500A', // orange — rôle médecin praticien (texte blanc lisible)
  accentLight: '#FFF0E4',
  ink: '#111111',
  body: '#33413C', // texte secondaire fort
  muted: '#5F6B67',
  faint: '#7B8782', // chevrons, repères discrets
  hairline: '#EDF1EF', // trait entre deux lignes d'une carte
  line: '#E5E7EB',
  bg: '#F8FAFB',
  white: '#FFFFFF',
  danger: '#DC2626',
  warning: '#D9A441',
  success: '#15846A',
  star: '#E0A53B',
  // teintes douces des vignettes
  peach: '#FFF7ED',
  lavender: '#E6F1FB',
  sage: '#E1F5EE',
  sand: '#EAF3DE',
};

// Familles de polices chargées dans _layout.tsx (pour les props style hors className)
export const fonts = {
  sansLight: 'Mulish_300Light',
  sans: 'Mulish_400Regular',
  sansMedium: 'Mulish_500Medium',
  sansSemibold: 'Mulish_600SemiBold',
  sansBold: 'Mulish_700Bold',
  sansExtrabold: 'Mulish_800ExtraBold',
};

export type AppColors = typeof colors;
