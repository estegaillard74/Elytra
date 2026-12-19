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
  bg: 0xe4ebd3,
  panel: 0xfafbf3,
  panelLight: 0xeef2e1,
  line: 0xc8d3b0,
  text: '#1F2E1A',
  muted: '#5E6B52',
  accent: 0x8fa98a,
  accentText: '#4E6B47',
  warm: 0x8fa98a,
  warmText: '#4E6B47',
  danger: 0xd2553f,
  dangerText: '#B83A26',
  faim: 0xe0a030,
  bienEtre: 0x3f7fb0,
  sante: 0x3f8a5a,
  moss: 0x2c4a23,
  /** Texte posé sur un bouton principal (accent / warm). */
  onAccent: '#1F2E1A',
};

/** Police du jeu (fichiers dans public/fonts, déclarés dans index.html) ; repli sur celle du téléphone. */
export const FONT = '"Bricolage Grotesque", -apple-system, "Helvetica Neue", Arial, sans-serif';
export const SERIF = FONT;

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
