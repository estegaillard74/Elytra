import { THEME } from './theme';

export const GAME_WIDTH = 390;
/**
 * Hauteur du jeu : 844 points par défaut, mais calée sur la forme de l'écran du téléphone
 * (largeur toujours 390) pour que le jeu le remplisse en entier, sans bandes sur les côtés.
 * Entre MIN_GAME_HEIGHT et 1000 : chaque écran du jeu doit tenir dans MIN_GAME_HEIGHT
 * (l'appli iPhone de l'écran d'accueil ne laisse qu'environ 700 une fois l'heure évitée).
 */
export const MIN_GAME_HEIGHT = 700;

/**
 * Bande sous l'heure du téléphone (en points du jeu) : le décor y passe, mais aucun bouton.
 * Le jeu y dessine aux y négatifs (de -SAFE_TOP à 0) : tout le reste garde ses coordonnées.
 */
export const SAFE_TOP = safeTop();
export const GAME_HEIGHT = gameHeight();
/** Rectangle qui couvre tout l'écran, bande sous l'heure comprise (fonds, voiles des fenêtres). */
export const FULL = { y: -SAFE_TOP, h: GAME_HEIGHT + SAFE_TOP, cy: (GAME_HEIGHT - SAFE_TOP) / 2 } as const;

function safeTop(): number {
  if (typeof document === 'undefined') return 0;
  const e = (window as unknown as { __elytraEcran?: { haut?: number } }).__elytraEcran;
  const box = document.getElementById('jeu')?.getBoundingClientRect();
  if (!e?.haut || !box || box.width < 100) return 0;
  return Math.round((e.haut * GAME_WIDTH) / box.width);
}

/** Hauteur utile (sous la bande de l'heure) qui remplirait l'écran tel qu'il est maintenant (sert aussi à voir s'il a changé). */
export function gameHeight(): number {
  if (typeof document === 'undefined') return 844;
  const box = document.getElementById('jeu')?.getBoundingClientRect();
  if (!box || box.width < 100 || box.height < 100) return 844;
  return Math.round(Math.min(1000, Math.max(MIN_GAME_HEIGHT, (GAME_WIDTH * box.height) / box.width - safeTop())));
}

/**
 * Résolution de rendu : le jeu garde ses coordonnées 390 × 844, mais le canvas est dessiné
 * avec autant de pixels réels que l'écran (écran Retina d'iPhone = 3 pixels par point).
 * Plafonnée à 3 pour ne pas trop charger le téléphone.
 */
export const RES = renderResolution();

function renderResolution(): number {
  if (typeof window === 'undefined') return 1;
  const fit = Math.min(window.innerWidth / GAME_WIDTH, window.innerHeight / (GAME_HEIGHT + SAFE_TOP)) || 1;
  const r = (window.devicePixelRatio || 1) * Math.max(1, fit);
  return Math.min(3, Math.max(1, Math.round(r * 4) / 4));
}

/**
 * Couleurs et polices de l'interface : viennent du thème choisi dans ui/theme.ts
 * (un seul réglage, THEME_PAR_DEFAUT, pour revenir à l'ancien aspect).
 * Les enclos, eux, ont un décor réaliste et lumineux (render/habitatBackdrop.ts).
 */
export const COLORS = { ...THEME.colors };

/** Police du jeu ; repli sur celle du téléphone. */
export const FONT = THEME.font;
/** Police des titres. */
export const SERIF = THEME.titleFont;

/** Hauteur de la bande du haut (argent, jour, son, guide, note, vitesse), posée sur le décor. */
export const HUD_HEIGHT = 58;
/** Hauteur de la barre de navigation en bois, en bas de l'écran. */
export const NAV_HEIGHT = 84;

/** Boutons de navigation de la barre du bas (centres), fixes pour les tests de bout en bout. */
export const NAV = {
  y: GAME_HEIGHT - 40,
  items: [
    { key: 'Habitat', label: 'Enclos', x: 42 },
    { key: 'Market', label: 'Marché', x: 118 },
    { key: 'Garden', label: 'Jardin', x: 195 },
    { key: 'Arena', label: 'Arène', x: 272 },
    { key: 'Codex', label: 'Carnet', x: 348 },
  ],
  w: 74,
  h: 70,
} as const;

/**
 * Haut du contenu des écrans à menus : sous l'argent et la plaque du titre, au bord du panneau crème.
 * (L'écran des enclos, lui, montre le décor dès le haut de l'écran.)
 */
export const TOP_BAR_HEIGHT = 100;
/** Grand panneau crème cerclé de bois qui porte le contenu des écrans à menus. */
export const BOARD = { x: 5, top: TOP_BAR_HEIGHT, bottom: GAME_HEIGHT - NAV_HEIGHT + 4 } as const;
/** Bas de la zone utile (au-dessus de la barre du bas). */
export const CONTENT_BOTTOM = GAME_HEIGHT - NAV_HEIGHT;
