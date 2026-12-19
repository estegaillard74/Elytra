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

/**
 * Style « cabinet de curiosités » pour les menus : noyer, velours vert, laiton, étiquettes crème.
 * Les enclos, eux, ont un décor réaliste et lumineux (render/habitatBackdrop.ts).
 */
export const COLORS = {
  bg: 0x24150c,
  panel: 0x1e3b2f,
  panelLight: 0x3a2414,
  line: 0x8a6a2e,
  text: '#F1E4C6',
  muted: '#C4AE86',
  accent: 0xd8b76a,
  accentText: '#E8C87E',
  warm: 0xc9a45c,
  warmText: '#E8C87E',
  danger: 0xa8432a,
  dangerText: '#F2A488',
  faim: 0xe2b04a,
  bienEtre: 0x7fb2d9,
  sante: 0x6fbf8e,
};

/** Polices chargées depuis Google Fonts (index.html) ; repli sur celles du téléphone. */
export const FONT = 'Karla, -apple-system, "Helvetica Neue", Arial, sans-serif';
export const SERIF = '"Cormorant Garamond", Georgia, "Times New Roman", serif';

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
