/**
 * Thèmes de l'interface (couleurs, polices, forme des boutons et des cadres).
 * Les dessins d'insectes et les décors d'enclos ne dépendent pas du thème.
 *
 * POUR CHANGER D'ASPECT : modifier seulement THEME_PAR_DEFAUT ci-dessous
 * ('jungle' = vert vif façon jeu, 'sousBois' = ancien aspect sauge et vert mousse).
 * Pour essayer sans rien changer : ajouter ?theme=sousBois (ou ?theme=jungle) à l'adresse du jeu.
 */
export const THEME_PAR_DEFAUT: ThemeName = 'jungle';

export type ThemeName = 'sousBois' | 'jungle';

export interface Theme {
  /** Couleurs de base (reprises telles quelles dans COLORS). */
  colors: {
    bg: number;
    panel: number;
    panelLight: number;
    line: number;
    text: string;
    muted: string;
    accent: number;
    accentText: string;
    warm: number;
    warmText: string;
    danger: number;
    dangerText: string;
    faim: number;
    bienEtre: number;
    sante: number;
    /** Couleur sombre : messages qui s'effacent, ombres. */
    moss: number;
    /** Texte posé sur un bouton principal (accent / warm). */
    onAccent: string;
    /** Petits textes d'aide posés directement sur le fond de l'écran (pas dans un cadre). */
    mutedOnBg: string;
    /** Chiffre mis en avant posé sur le fond (compteur du carnet). */
    titleOnBg: string;
  };
  /** Police des textes, police des titres (fichiers dans public/fonts, déclarés dans index.html). */
  font: string;
  titleFont: string;
  /** Polices à attendre avant de lancer le jeu. */
  fontsToLoad: string[];
  button: {
    /** Arrondi des coins ; 'pilule' = bouts tout ronds. */
    radius: number | 'pilule';
    /** Épaisseur du contour (couleur `line`). */
    outline: number;
    /** Relief : bande sombre sous le bouton (décalage en px et opacité). */
    relief: { dy: number; color: number; alpha: number };
    /** Reflet clair sur le haut du bouton (0 = aucun). */
    shine: number;
  };
  panel: { radius: number; outline: number; shadow: { dy: number; alpha: number } };
  topBar: {
    bg: number;
    /** Trait sous la barre (0 = aucun). */
    bottomLine: number;
    money: string;
    day: string;
    /** Boutons Guide, Note, vitesse. */
    tool: number;
    toolText: string;
    nav: number;
    navText: string;
    navActive: number;
    navActiveText: string;
    navOutline: boolean;
  };
  /** Fond de la page autour du jeu (sous l'heure et la batterie de l'iPhone). */
  pageBg: string;
}

export const hexCss = (n: number) => `#${n.toString(16).padStart(6, '0').toUpperCase()}`;

export const THEMES: Record<ThemeName, Theme> = {
  /** Ancien aspect (du 19/12/2026) : sauge, fond vert très clair, barre vert mousse, Bricolage Grotesque. */
  sousBois: {
    colors: {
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
      onAccent: '#1F2E1A',
      mutedOnBg: '#5E6B52',
      titleOnBg: '#4E6B47',
    },
    font: '"Bricolage Grotesque", -apple-system, "Helvetica Neue", Arial, sans-serif',
    titleFont: '"Bricolage Grotesque", -apple-system, "Helvetica Neue", Arial, sans-serif',
    fontsToLoad: ['400 16px "Bricolage Grotesque"', '700 16px "Bricolage Grotesque"'],
    button: { radius: 'pilule', outline: 1, relief: { dy: 2, color: 0x2c4a23, alpha: 0.12 }, shine: 0 },
    panel: { radius: 16, outline: 1, shadow: { dy: 0, alpha: 0 } },
    topBar: {
      bg: 0x2c4a23,
      bottomLine: 0,
      money: '#FFFFFF',
      day: '#CFDDBA',
      tool: 0x2c4a23,
      toolText: '#F7F9EF',
      nav: 0x2c4a23,
      navText: '#E8EFD9',
      navActive: 0x8fa98a,
      navActiveText: '#1F2E1A',
      navOutline: false,
    },
    pageBg: '#2C4A23',
  },
  /** Aspect « jeu » (24/12/2026) : décor flouté, panneaux crème cerclés de bois, boutons jaunes et verts en relief, Fredoka + Lilita One. */
  jungle: {
    colors: {
      bg: 0x2e9e4f,
      panel: 0xfff6dc,
      panelLight: 0xead9ae,
      line: 0x6b4218,
      text: '#1F3B14',
      muted: '#6E5B3E',
      accent: 0xffd23f,
      accentText: '#2E8A3E',
      warm: 0x45b34c,
      warmText: '#C2306A',
      danger: 0xff5a5f,
      dangerText: '#C0263A',
      faim: 0xe2412f,
      bienEtre: 0xffc928,
      sante: 0x3dae4a,
      moss: 0x1f3b14,
      onAccent: '#3B2108',
      mutedOnBg: '#7A5A30',
      titleOnBg: '#C2306A',
    },
    font: '"Fredoka", -apple-system, "Helvetica Neue", Arial, sans-serif',
    titleFont: '"Lilita One", "Fredoka", -apple-system, "Helvetica Neue", Arial, sans-serif',
    fontsToLoad: ['400 16px "Fredoka"', '700 16px "Fredoka"', '400 16px "Lilita One"'],
    button: { radius: 14, outline: 3, relief: { dy: 4, color: 0x6b4218, alpha: 1 }, shine: 0.3 },
    panel: { radius: 18, outline: 3, shadow: { dy: 5, alpha: 0.3 } },
    topBar: {
      bg: 0x6b4218,
      bottomLine: 0,
      money: '#FFFFFF',
      day: '#FFFFFF',
      tool: 0x234a2b,
      toolText: '#FFFFFF',
      nav: 0xc98b4e,
      navText: '#3B2108',
      navActive: 0xffc928,
      navActiveText: '#FFFFFF',
      navOutline: false,
    },
    pageBg: '#2E9E4F',
  },
};

function chosenTheme(): ThemeName {
  if (typeof location !== 'undefined') {
    const asked = new URLSearchParams(location.search).get('theme');
    if (asked && asked in THEMES) return asked as ThemeName;
  }
  return THEME_PAR_DEFAUT;
}

export const THEME_NAME: ThemeName = chosenTheme();
export const THEME: Theme = THEMES[THEME_NAME];

/** Couleurs du thème en CSS, pour les fenêtres en HTML (remarque, partie). */
export const CSS = {
  panel: hexCss(THEME.colors.panel),
  panelLight: hexCss(THEME.colors.panelLight),
  line: hexCss(THEME.colors.line),
  text: THEME.colors.text,
  muted: THEME.colors.muted,
  accent: hexCss(THEME.colors.accent),
  onAccent: THEME.colors.onAccent,
  dark: hexCss(THEME.colors.moss),
  onDark: '#F7F9EF',
  font: THEME.font,
  border: `${Math.min(2, THEME.button.outline)}px solid ${hexCss(THEME.colors.line)}`,
};
