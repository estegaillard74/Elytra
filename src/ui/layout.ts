export const GAME_WIDTH = 390;
export const GAME_HEIGHT = 844;

/**
 * Résolution de rendu : le jeu garde ses coordonnées 390 × 844, mais le canvas est dessiné
 * avec autant de pixels réels que l'écran (écran Retina d'iPhone = 3 pixels par point).
 * Plafonnée à 3 pour ne pas trop charger le téléphone.
 */
export const RES = renderResolution();

function renderResolution(): number {
  if (typeof window === 'undefined') return 1;
  const fit = Math.min(window.innerWidth / GAME_WIDTH, window.innerHeight / GAME_HEIGHT) || 1;
  const r = (window.devicePixelRatio || 1) * Math.max(1, fit);
  return Math.min(3, Math.max(1, Math.round(r * 4) / 4));
}

export const COLORS = {
  bg: 0x1c1f1a,
  panel: 0x2a2e27,
  panelLight: 0x363b32,
  line: 0x4a5044,
  text: '#ECEDE6',
  muted: '#9A9E92',
  accent: 0x2fb3a1,
  accentText: '#7FE3D3',
  warm: 0xc99a5b,
  warmText: '#E9C98F',
  danger: 0xb4482e,
  dangerText: '#F4A58A',
  faim: 0xd9a441,
  bienEtre: 0x5fb0d8,
  sante: 0x6fbf5a,
};

export const FONT = '-apple-system, "Helvetica Neue", Arial, sans-serif';
export const SERIF = 'Georgia, "Times New Roman", serif';

/** Boutons de navigation de la barre du haut (centres), fixes pour les tests de bout en bout. */
export const NAV = {
  y: 76,
  items: [
    { key: 'Habitat', label: 'Habitat', x: 42 },
    { key: 'Market', label: 'Marché', x: 118 },
    { key: 'Garden', label: 'Jardin', x: 195 },
    { key: 'Arena', label: 'Arène', x: 272 },
    { key: 'Codex', label: 'Carnet', x: 348 },
  ],
  w: 72,
  h: 44,
} as const;

export const TOP_BAR_HEIGHT = 104;
