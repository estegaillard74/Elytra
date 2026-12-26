import Phaser from 'phaser';
import { FAMILIES, RARITY_LABELS } from '../core/families';
import { speciesOf } from '../core/genetics';
import { effectiveStats, stage } from '../core/lifecycle';
import { PERSONALITIES, personalityOf } from '../core/personality';
import { STAT_KEYS, type GameState, type Insect, type Rarity } from '../core/types';
import { ensureInsectTexture, insectImage } from '../render/textures';
import { backdropKey, backdropSvg, fallbackTones } from '../render/habitatBackdrop';
import { rasterize } from '../render/rasterize';
import { icon } from '../render/uiIcons';
import { THEME } from './theme';
import { BOARD, COLORS, CONTENT_BOTTOM, FONT, FULL, GAME_HEIGHT, GAME_WIDTH, HUD_HEIGHT, NAV, NAV_HEIGHT, RES, SERIF, TOP_BAR_HEIGHT } from './layout';
import { deviceName, openFeedback } from './feedback';
import { Culler, setSpan, type Row } from './cull';
import { ScrollPhysics } from './scrollPhysics';
import { playCue, soundSettings } from './sound';
import { openSoundPanel } from './soundPanel';
import { setTarget } from './targets';
import { getState, setState } from './store';
import { BUILD_ID } from './update';

/** Deux touchers plus rapprochés que ça comptent pour un seul (pas de double achat ni de sprint gâché). */
export const TAP_LOCK_MS = 350;
let lastTapAt = -Infinity;
/** Vrai pendant qu'on fait glisser une liste : le doigt qui se lève ne déclenche pas de bouton. */
let scrolling = false;
/** Vrai pendant qu'une liste continue sur son élan. */
let gliding = false;

export interface ButtonOpts {
  /** Pas de liseré (boutons de la barre du haut). */
  noOutline?: boolean;
  w?: number;
  h?: number;
  color?: number;
  textColor?: string;
  fontSize?: number;
  disabled?: boolean;
  bold?: boolean;
  /** Nom du bouton pour la première partie guidée (voir ui/targets.ts). */
  target?: string;
  /** Icône dessinée (voir render/uiIcons.ts) : à gauche du texte, ou seule au centre. */
  icon?: string;
  iconSize?: number;
  /** Prix affiché sous le texte, avec une pièce. */
  price?: number;
  /** Arrondi des coins (sinon celui du thème). */
  radius?: number;
  /** Bouton rond sombre de la bande du haut, posé sur le décor. */
  hud?: boolean;
}

/** Couleur du texte posé sur un bouton de cette couleur. */
function textOn(color: number, opts: ButtonOpts): string {
  if (color === COLORS.warm) return '#FFFFFF';
  if (color === COLORS.accent) return COLORS.onAccent;
  return opts.textColor ?? COLORS.text;
}

/** Vrai pendant qu'un doigt fait défiler une liste (un toucher qui finit ne compte pas). */
export const isScrolling = () => scrolling;
/** Vrai pendant qu'une liste file encore sur son élan (ne pas la redessiner à ce moment-là). */
export const isGliding = () => gliding;

/** À appeler quand un toucher se termine : faux si on faisait défiler ou si un autre toucher vient d'avoir lieu. */
export function tapAllowed(): boolean {
  if (scrolling) return false;
  const now = performance.now();
  if (now - lastTapAt < TAP_LOCK_MS) return false;
  lastTapAt = now;
  return true;
}

/** Bouton arrondi touchable (au moins 44 px de haut). */
export function button(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onTap: () => void,
  opts: ButtonOpts = {},
): Phaser.GameObjects.Container {
  const w = opts.w ?? 120;
  const h = Math.max(44, opts.h ?? 44);
  const color = opts.disabled ? COLORS.panelLight : (opts.color ?? COLORS.accent);
  const g = scene.add.graphics();
  const st = THEME.button;
  const r = opts.radius ?? (st.radius === 'pilule' ? Math.min(h / 2, 22) : Math.min(h / 2, st.radius));
  const outline = opts.noOutline ? 0 : st.outline;
  if (opts.hud) {
    // rond sombre et translucide, liseré clair : lisible sur n'importe quel décor
    g.fillStyle(color, 0.78).fillRoundedRect(-w / 2, -h / 2, w, h, r);
    g.lineStyle(2, 0xffffff, 0.3).strokeRoundedRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2, Math.min(r - 1, (h - 2) / 2 - 0.5));
  } else {
    // relief (ou ombre douce) sous le bouton, puis le bouton
    g.fillStyle(st.relief.color, opts.disabled ? st.relief.alpha * 0.4 : st.relief.alpha);
    g.fillRoundedRect(-w / 2, -h / 2 + st.relief.dy, w, h, r);
    g.fillStyle(color, opts.disabled ? 0.6 : 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
    if (st.shine > 0 && !opts.disabled) {
      // reflet clair sur le haut
      g.fillStyle(0xffffff, st.shine);
      g.fillRoundedRect(-w / 2 + 5, -h / 2 + 4, w - 10, h * 0.3, Math.min(8, r, h * 0.15)); // au-delà de la moitié de sa hauteur, l'arrondi se superpose à lui-même
    }
    if (outline > 0) {
      g.lineStyle(outline, COLORS.line, opts.disabled ? 0.5 : 1);
      // Rayon réduit de la moitié du trait (sinon la couleur du bouton dépasse du contour dans les coins),
      // et jamais plus de la moitié de la hauteur du contour : au-delà, Phaser ne trace plus le bord du haut
      // (onglets « tranchés à plat » sur iPhone).
      const sr = Math.max(1, Math.min(r - outline / 2, (h - outline) / 2 - 0.5, (w - outline) / 2 - 0.5));
      g.strokeRoundedRect(-w / 2 + outline / 2, -h / 2 + outline / 2, w - outline, h - outline, sr);
    }
  }
  const parts: Phaser.GameObjects.GameObject[] = [g];
  const ink = opts.disabled ? COLORS.muted : textOn(color, opts);
  const iconSize = opts.iconSize ?? Math.min(h - 14, 30);
  const textY = opts.price !== undefined ? -9 : 0;
  const t = scene.add
    .text(0, textY, label, {
      fontFamily: FONT,
      fontSize: `${opts.fontSize ?? 16}px`,
      color: ink,
      fontStyle: opts.bold === false ? 'normal' : 'bold',
      align: 'center',
      wordWrap: { width: w - 8 - (opts.icon && label ? iconSize + 4 : 0) },
      resolution: RES,
    })
    .setOrigin(0.5);
  if (ink === '#FFFFFF' && !opts.hud) t.setShadow(0, 1, '#1F6B35', 0, false, true);
  if (opts.icon) {
    const img = icon(scene, opts.icon, 0, textY, iconSize);
    if (opts.disabled) img.setAlpha(0.5);
    if (label) {
      // icône puis texte, centrés ensemble
      const total = iconSize + 4 + t.width;
      img.x = -total / 2 + iconSize / 2;
      t.x = img.x + iconSize / 2 + 4 + t.width / 2;
    }
    parts.push(img);
  }
  parts.push(t);
  if (opts.price !== undefined) {
    const pt = scene.add
      .text(0, 12, `${opts.price}`, { fontFamily: FONT, fontSize: '14px', color: ink, fontStyle: 'bold', resolution: RES })
      .setOrigin(0.5);
    if (ink === '#FFFFFF') pt.setShadow(0, 1, '#1F6B35', 0, false, true);
    const coin = icon(scene, 'piece', 0, 12, 15);
    coin.x = -(pt.width + 18) / 2 + 7;
    pt.x = coin.x + 9 + pt.width / 2;
    parts.push(coin, pt);
  }
  const zone = scene.add.zone(0, 0, w, h);
  const c = scene.add.container(x, y, [...parts, zone]);
  c.setSize(w, h).setName(`bouton ${label}`);
  if (opts.target && !opts.disabled) setTarget(scene, opts.target, c);
  if (!opts.disabled) {
    zone.setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => c.setScale(0.96));
    zone.on('pointerout', () => c.setScale(1));
    zone.on('pointerup', () => {
      c.setScale(1);
      if (scrolling) return;
      const now = performance.now();
      if (now - lastTapAt < TAP_LOCK_MS) return;
      lastTapAt = now;
      playCue('tap');
      onTap();
    });
  }
  return c;
}

export function label(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  opts: { size?: number; color?: string; serif?: boolean; bold?: boolean; width?: number; align?: 'left' | 'center' | 'right' } = {},
): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, text, {
    fontFamily: opts.serif ? SERIF : FONT,
    fontSize: `${opts.size ?? 15}px`,
    color: opts.color ?? COLORS.text,
    fontStyle: opts.bold ? 'bold' : 'normal',
    align: opts.align ?? 'left',
    wordWrap: opts.width ? { width: opts.width } : undefined,
    lineSpacing: 3,
    resolution: RES,
  });
  // ♂ et ♀ viennent d'une autre police, plus haute : sur iPhone le haut du signe était coupé.
  // Un peu de marge en haut et en bas (le texte reste au même endroit).
  if (/[♂♀]/.test(text)) {
    const pad = Math.ceil((opts.size ?? 15) * 0.35);
    t.setPadding(0, pad, 0, pad).setY(y - pad);
  }
  return t;
}

/** Texte sur une seule ligne, rapetissé (jusqu'à 11 px) s'il dépasse `maxWidth`. */
export function fitText(t: Phaser.GameObjects.Text, maxWidth: number): Phaser.GameObjects.Text {
  t.setWordWrapWidth(null);
  let size = parseInt(String(t.style.fontSize), 10) || 15;
  while (t.width > maxWidth && size > 11) t.setFontSize(--size);
  return t;
}

/** Jauge horizontale (valeur 0–100). */
export function gauge(scene: Phaser.Scene, x: number, y: number, w: number, value: number, color: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(0xead9ae, 1);
  g.fillRoundedRect(x, y, w, 10, 5);
  const v = Math.max(0, Math.min(100, value));
  if (v > 0) {
    g.fillStyle(color, 1);
    g.fillRoundedRect(x, y, Math.max(10, (w * v) / 100), 10, 5);
  }
  return g;
}

/** Carte blanche bordée de beige, posée sur un panneau crème (une ligne de liste, un objet…). */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, color = 0xffffff): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(CARD_EDGE, 1).fillRoundedRect(x, y + 3, w, h, 16);
  g.fillStyle(color === COLORS.panel ? 0xffffff : color, 1).fillRoundedRect(x, y, w, h, 16);
  g.lineStyle(2, CARD_EDGE, 1).strokeRoundedRect(x + 1, y + 1, w - 2, h - 2, 15);
  return setSpan(g, y, y + h + 3);
}

/** Bord beige des cartes. */
export const CARD_EDGE = 0xe2c98e;

/** Grand panneau crème cerclé de bois (fenêtres, fiches). */
export function board(scene: Phaser.Scene, x: number, y: number, w: number, h: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const st = THEME.panel;
  if (st.shadow.alpha > 0) g.fillStyle(0x000000, st.shadow.alpha).fillRoundedRect(x, y + st.shadow.dy, w, h, st.radius);
  g.fillStyle(COLORS.panel, 1).fillRoundedRect(x, y, w, h, st.radius);
  // liseré intérieur plus clair, puis le cadre en bois
  g.lineStyle(5, 0xf3e2b3, 1).strokeRoundedRect(x + 5.5, y + 5.5, w - 11, h - 11, Math.max(4, st.radius - 5));
  g.lineStyle(st.outline, COLORS.line, 1).strokeRoundedRect(x + st.outline / 2, y + st.outline / 2, w - st.outline, h - st.outline, Math.max(1, st.radius - st.outline / 2));
  return g;
}

/**
 * Rend un conteneur déroulable au doigt (et à la molette) quand son contenu dépasse le bas de l'écran.
 * `bottom` = bas du contenu (coordonnées sans défilement) ; `view` = zone visible (écrans sans barre de navigation).
 */
export function scrollable(scene: Phaser.Scene, c: Phaser.GameObjects.Container, bottom: number, startOffset = 0, view = { top: TOP_BAR_HEIGHT as number, bottom: CONTENT_BOTTOM as number }): void {
  const max = Math.max(0, bottom - (view.bottom - 14));
  const list = new ScrollPhysics(max, startOffset);
  // calé sur les pixels réels de l'écran : les textes restent nets pendant le mouvement
  const cull = new Culler(view.top, view.bottom);
  let drawnY = NaN;
  let drawnRows = -1;
  const place = () => {
    c.y = Math.round(list.offset * RES) / RES;
    // les dessins d'insectes arrivent un peu après le reste : on refait le tri quand la liste grandit
    if (c.y === drawnY && c.list.length === drawnRows) return;
    drawnY = c.y;
    drawnRows = c.list.length;
    cull.apply(c.list as unknown as Row[], c.y);
  };
  if (max <= 0) {
    c.y = list.offset;
    return;
  }
  place();
  let finger: Phaser.Input.Pointer | null = null;
  const onDown = (p: Phaser.Input.Pointer) => {
    if (finger) return; // un deuxième doigt ne compte pas
    scrolling = false;
    if (p.worldY <= view.top || p.worldY >= view.bottom) return;
    finger = p;
    // toucher une liste lancée l'arrête, sans appuyer sur le bouton qui passe dessous
    scrolling = list.press(p.worldY, p.event.timeStamp);
  };
  const onMove = (p: Phaser.Input.Pointer) => {
    if (p !== finger || !p.isDown) return;
    list.move(p.worldY, p.event.timeStamp);
    if (list.dragging) scrolling = true;
    place();
  };
  // heure du geste lui-même : le jeu peut le recevoir en retard, et croirait que le doigt s'était arrêté
  const letGo = (at: number) => {
    finger = null;
    list.release(at);
    gliding = list.moving;
    // le bouton sous le doigt reçoit son « pointerup » avant la scène : on peut remettre à zéro juste après
    scene.time.delayedCall(0, () => (scrolling = false));
  };
  const onUp = (p: Phaser.Input.Pointer) => {
    if (p === finger) letGo(p.event.timeStamp);
  };
  const onWheel = (_p: unknown, _o: unknown, _dx: number, dy: number) => {
    list.jump(-dy);
    place();
  };
  const onUpdate = () => {
    // doigt levé sans que le jeu l'apprenne (appel, geste de l'iPhone…)
    if (finger && !finger.isDown) letGo(performance.now());
    if (list.moving) {
      // temps réel depuis l'image d'avant : celui de Phaser est une moyenne, qui ferait avancer la liste par à-coups
      list.step(Math.min(scene.game.loop.rawDelta, 50));
    }
    place();
    gliding = list.moving;
  };
  scene.input.on('pointerdown', onDown);
  scene.input.on('pointermove', onMove);
  scene.input.on('pointerup', onUp);
  scene.input.on('pointerupoutside', onUp);
  scene.input.on('wheel', onWheel);
  scene.events.on('update', onUpdate);
  c.once('destroy', () => {
    scrolling = gliding = false;
    scene.input.off('pointerdown', onDown);
    scene.input.off('pointermove', onMove);
    scene.input.off('pointerup', onUp);
    scene.input.off('pointerupoutside', onUp);
    scene.input.off('wheel', onWheel);
    scene.events.off('update', onUpdate);
  });
}

/** Message bref qui s'efface tout seul. */
export function toast(scene: Phaser.Scene, text: string, at = 640): void {
  // jamais sur la barre du bas
  const y = Math.min(at, CONTENT_BOTTOM - 40);
  const t = label(scene, GAME_WIDTH / 2, y, text, { size: 15, width: 330, align: 'center', bold: true, color: '#FFFFFF' }).setOrigin(0.5);
  const bg = scene.add.graphics();
  bg.fillStyle(COLORS.moss, 0.95);
  bg.fillRoundedRect(GAME_WIDTH / 2 - t.width / 2 - 14, y - t.height / 2 - 10, t.width + 28, t.height + 20, 14);
  // un seul message à la fois : le nouveau remplace l'ancien
  scene.children.getByName('toast')?.destroy();
  const c = scene.add.container(0, 0, [bg, t]).setDepth(1000).setName('toast');
  scene.tweens.add({ targets: c, alpha: 0, delay: 2200, duration: 500, onComplete: () => c.destroy() });
}

export function formatMoney(n: number): string {
  return `${Math.floor(n)} pièces`;
}

/** Mesures de l'écran (envoyées avec les remarques pour régler l'affichage sur iPhone). */
function screenInfo(): string {
  const e = (window as unknown as { __elytraEcran?: { envTop: number; innerH: number; screenH: number; standalone: boolean; fix: boolean; haut?: number } }).__elytraEcran;
  if (!e) return '';
  return `écran ${e.screenH}, page ${e.innerH}, zone heure ${e.envTop}, appli ${e.standalone ? 'oui' : 'non'}, plein écran ${e.fix ? "oui" : "non"}, bande du haut ${e.haut ?? '?'}`;
}

/** Boutons ronds de la bande du haut (centres et largeurs), fixes pour les tests de bout en bout. */
export const TOOLS = { y: 30, sound: { x: 222, w: 40 }, guide: { x: 266, w: 40 }, note: { x: 310, w: 40 }, speed: { x: 356, w: 44 } } as const;

/** Titres des écrans, sur la plaque en bois. */
const TITLES: Record<string, string> = { Market: 'Marché', Garden: 'Jardin', Arena: 'Arène', Codex: 'Carnet' };

export interface TopBarOpts {
  /** Titre de la plaque en bois (par défaut, le nom de l'écran ; '' pour aucun). */
  title?: string;
  /** Grand panneau crème sous le contenu (par défaut : oui, sauf dans les enclos). */
  board?: boolean;
}

/**
 * Habillage d'un écran : décor flouté de l'enclos, argent et jour en jetons, boutons ronds (son, guide, note, vitesse),
 * plaque du titre, grand panneau crème et barre de navigation en bois en bas. Renvoie une fonction pour rafraîchir l'argent.
 */
export function topBar(scene: Phaser.Scene, current: string, opts: TopBarOpts = {}): () => void {
  const tb = THEME.topBar;
  const withBoard = opts.board ?? current !== 'Habitat';
  if (withBoard) menuFrame(scene, opts.title ?? TITLES[current] ?? '');
  // jetons : argent et jour
  const chipBg = scene.add.graphics().setDepth(500);
  const coin = icon(scene, 'piece', 0, TOOLS.y, 24).setDepth(501);
  const sun = icon(scene, 'soleil', 0, TOOLS.y, 20).setDepth(501);
  const money = label(scene, 0, TOOLS.y, '', { size: 16, bold: true, color: tb.money }).setOrigin(0, 0.5).setDepth(501);
  const day = label(scene, 0, TOOLS.y, '', { size: 14, bold: true, color: tb.day }).setOrigin(0, 0.5).setDepth(501);
  const layoutChips = () => {
    chipBg.clear();
    let x = 8;
    for (const [img, text, iw] of [[coin, money, 24], [sun, day, 20]] as const) {
      const w = 6 + iw + 6 + text.width + 12;
      chipBg.fillStyle(0x142d19, 0.74).fillRoundedRect(x, TOOLS.y - 16, w, 32, 16);
      chipBg.lineStyle(2, 0xffffff, 0.25).strokeRoundedRect(x + 1, TOOLS.y - 15, w - 2, 30, 14.5);
      img.x = x + 6 + iw / 2;
      text.x = x + 6 + iw + 6;
      x += w + 6;
    }
  };
  const tool = { h: 40, color: tb.tool, hud: true, radius: 20 } as const;
  let speedBtn: Phaser.GameObjects.Container | null = null;
  const drawSpeed = (s: GameState) => {
    speedBtn?.destroy();
    speedBtn = button(
      scene,
      TOOLS.speed.x,
      TOOLS.y,
      `×${s.speed}`,
      () => {
        const st = getState(scene);
        const next = st.speed === 1 ? 2 : st.speed === 2 ? 4 : 1;
        setState(scene, { ...st, speed: next });
        refresh();
      },
      { ...tool, w: TOOLS.speed.w, textColor: tb.toolText, fontSize: 15 },
    ).setDepth(501);
  };
  // haut-parleur : ouvre le réglage du son
  const speaker = scene.add.graphics();
  const drawSpeaker = () => {
    const { effets, ambiance } = soundSettings();
    const ink = Phaser.Display.Color.HexStringToColor(tb.toolText).color;
    speaker.clear().fillStyle(ink, 1).fillRect(-9, -4, 5, 8).fillTriangle(-7, 0, 1, -8, 1, 8);
    speaker.lineStyle(2.2, ink, 1);
    if (effets + ambiance === 0) speaker.lineBetween(4, -4, 11, 4).lineBetween(11, -4, 4, 4);
    else for (const r of [5, 9]) speaker.beginPath().arc(2, 0, r, -0.8, 0.8).strokePath();
  };
  drawSpeaker();
  button(scene, TOOLS.sound.x, TOOLS.y, '', () => openSoundPanel(() => speaker.active && drawSpeaker()), { ...tool, w: TOOLS.sound.w })
    .setDepth(501)
    .setName('bouton Son')
    .add(speaker);
  // « Guide » : ouvre le guide du jeu (copie publique servie avec le jeu, dans guide/)
  button(scene, TOOLS.guide.x, TOOLS.y, '?', () => {
    window.open(new URL('guide/', location.href).href, '_blank');
  }, { ...tool, w: TOOLS.guide.w, textColor: tb.toolText, fontSize: 21 }).setDepth(501).setName('bouton Guide');
  // « Note » : écrire une remarque sur le jeu (envoyée au formulaire Google d'Esteban, sans quitter le jeu)
  button(
    scene,
    TOOLS.note.x,
    TOOLS.y,
    '',
    () =>
      openFeedback({
        screen: scene.scene.key,
        day: getState(scene).day,
        build: BUILD_ID,
        device: `${deviceName(navigator.userAgent)} · ${screenInfo()}`,
        save: {
          current: () => getState(scene),
          onImport: (s) => {
            // la partie chargée devient la partie en cours, puis on relance le jeu dessus
            scene.registry.set('state', s);
            location.reload();
          },
        },
      }),
    { ...tool, w: TOOLS.note.w, icon: 'note', iconSize: 22 },
  ).setDepth(501).setName('bouton Note');
  navBar(scene, current);
  let lastSpeed = -1;
  const refresh = () => {
    const s = getState(scene);
    money.setText(`${Math.floor(s.money)}`);
    day.setText(`Jour ${Math.floor(s.day) + 1}`);
    layoutChips();
    if (s.speed !== lastSpeed) {
      lastSpeed = s.speed;
      drawSpeed(s);
    }
  };
  refresh();
  return refresh;
}

/** Barre de navigation en bois : cinq icônes, l'écran en cours relevé dans un rond jaune. */
function navBar(scene: Phaser.Scene, current: string): void {
  const top = GAME_HEIGHT - NAV_HEIGHT;
  const g = scene.add.graphics().setDepth(500);
  g.fillStyle(0x000000, 0.18).fillRoundedRect(0, top - 6, GAME_WIDTH, NAV_HEIGHT + 6, { tl: 22, tr: 22, bl: 0, br: 0 });
  g.fillStyle(0xa96f38, 1).fillRoundedRect(0, top, GAME_WIDTH, NAV_HEIGHT, { tl: 22, tr: 22, bl: 0, br: 0 });
  g.fillStyle(0xc98b4e, 1).fillRoundedRect(0, top + 3, GAME_WIDTH, NAV_HEIGHT * 0.55, { tl: 20, tr: 20, bl: 0, br: 0 });
  g.fillStyle(0xe9b26e, 1).fillRoundedRect(0, top + 3, GAME_WIDTH, 12, { tl: 20, tr: 20, bl: 0, br: 0 });
  // planches
  g.fillStyle(0x50280a, 0.12);
  for (let x = 47; x < GAME_WIDTH; x += 48) g.fillRect(x, top + 6, 2, NAV_HEIGHT);
  g.lineStyle(3, 0x6b4218, 1).beginPath();
  g.moveTo(0, top + 22).arc(22, top + 22, 22, Math.PI, Math.PI * 1.5).lineTo(GAME_WIDTH - 22, top).arc(GAME_WIDTH - 22, top + 22, 22, Math.PI * 1.5, 0).strokePath();
  for (const item of NAV.items) {
    const active = item.key === current;
    const dy = active ? -12 : 0;
    const parts: Phaser.GameObjects.GameObject[] = [];
    if (active) {
      const ring = scene.add.graphics();
      ring.fillStyle(0x6b4218, 1).fillCircle(0, dy - 6, 33);
      ring.fillStyle(0xffc928, 1).fillCircle(0, dy - 6, 30);
      ring.fillStyle(0xffe88a, 1).fillCircle(-4, dy - 11, 18);
      parts.push(ring);
    }
    parts.push(icon(scene, `nav-${item.key}`, 0, dy - 8, active ? 44 : 40));
    const t = label(scene, 0, dy + 23, item.label, { size: 13, bold: true, color: active ? '#FFFFFF' : '#3B2108' }).setOrigin(0.5);
    if (active) t.setStroke('#6B4218', 4);
    parts.push(t);
    const zone = scene.add.zone(0, 0, NAV.w, NAV.h);
    parts.push(zone);
    const c = scene.add.container(item.x, NAV.y, parts).setDepth(501).setSize(NAV.w, NAV.h).setName(`bouton ${item.label}`);
    setTarget(scene, `nav-${item.key}`, c);
    if (!active) {
      zone.setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => c.setScale(0.94));
      zone.on('pointerout', () => c.setScale(1));
      zone.on('pointerup', () => {
        c.setScale(1);
        if (!tapAllowed()) return;
        playCue('tap');
        scene.scene.start(item.key);
      });
    }
  }
}

/** Enclos dont le décor sert de fond flouté aux écrans à menus. */
function backdropEnclosure(scene: Phaser.Scene) {
  const s = getState(scene);
  const wanted = scene.registry.get('enclosure') as string | undefined;
  return s.enclosures.find((e) => e.id === wanted) ?? s.enclosures[0];
}

/**
 * Décor de l'enclos en fond d'écran, dessiné tout petit puis agrandi (donc flou) et un peu assombri.
 * `cover` : le haut du décor est aussi redessiné par-dessus le contenu qui défile (écrans à menus).
 */
export function blurredBackdrop(scene: Phaser.Scene, cover = false): void {
  const e = backdropEnclosure(scene);
  const tones = fallbackTones(e);
  // tout l'écran, bande sous l'heure comprise (y négatifs)
  const { y: y0, h: fh } = FULL;
  const coverH = BOARD.top + 2 - y0;
  const back = scene.add.graphics().setDepth(-30);
  back.fillStyle(tones.wall, 1).fillRect(0, y0, GAME_WIDTH, fh * 0.3);
  back.fillStyle(tones.floor[1], 1).fillRect(0, y0 + fh * 0.3, GAME_WIDTH, fh * 0.7);
  if (cover) {
    const top = scene.add.graphics().setDepth(480);
    top.fillStyle(tones.wall, 1).fillRect(0, y0, GAME_WIDTH, coverH);
    scene.add.graphics().setDepth(482).fillStyle(0x0e2412, 0.28).fillRect(0, y0, GAME_WIDTH, coverH);
  }
  back.fillStyle(0x0e2412, 0.28).fillRect(0, y0, GAME_WIDTH, fh);
  const key = `flou-${backdropKey(e)}-${fh}`;
  const w = 78;
  const h = Math.round((w * fh) / GAME_WIDTH);
  const show = () => {
    if (!back.active || !scene.textures.exists(key)) return;
    scene.add.image(0, y0, key).setOrigin(0).setDisplaySize(GAME_WIDTH, fh).setDepth(-29);
    scene.add.graphics().setDepth(-28).fillStyle(0x0e2412, 0.28).fillRect(0, y0, GAME_WIDTH, fh);
    if (cover) scene.add.image(0, y0, key).setOrigin(0).setCrop(0, 0, w, Math.ceil((coverH * h) / fh)).setDisplaySize(GAME_WIDTH, fh).setDepth(481);
  };
  if (scene.textures.exists(key)) show();
  else
    rasterize(backdropSvg(e, GAME_WIDTH, fh, w), w, h)
      .then((canvas) => {
        if (!scene.textures.exists(key)) scene.textures.addCanvas(key, canvas);
        show();
      })
      .catch(() => undefined);
}

/**
 * Fond des écrans à menus : le décor de l'enclos, dessiné tout petit puis agrandi (donc flou) et un peu assombri,
 * la plaque du titre, et le grand panneau crème. Le haut du décor est redessiné par-dessus le contenu qui défile.
 */
function menuFrame(scene: Phaser.Scene, title: string): void {
  blurredBackdrop(scene, true);
  // grand panneau : le corps sous le contenu, le bord du haut par-dessus le contenu qui défile
  const { x, top, bottom } = BOARD;
  const bw = GAME_WIDTH - 2 * x;
  const r = 20;
  const body = scene.add.graphics().setDepth(-10);
  body.fillStyle(0x000000, 0.25).fillRoundedRect(x, top + 5, bw, bottom - top, r);
  body.fillStyle(COLORS.panel, 1).fillRoundedRect(x, top, bw, bottom - top, r);
  body.lineStyle(3, COLORS.line, 1).strokeRoundedRect(x + 1.5, top + 1.5, bw - 3, bottom - top - 3, r - 1.5);
  const edge = scene.add.graphics().setDepth(483);
  // Tracé à la main : fillRoundedRect descendrait jusqu'à top + r (20) au lieu de top + 14, et couperait
  // le haut des onglets et des cadres posés juste dessous.
  const EDGE = 14;
  const cut = Math.acos((r - EDGE) / r); // angle où l'arrondi atteint top + EDGE
  edge.fillStyle(COLORS.panel, 1).beginPath();
  edge.arc(x + r, top + r, r, Math.PI * 1.5 - cut, Math.PI * 1.5).arc(x + bw - r, top + r, r, Math.PI * 1.5, Math.PI * 1.5 + cut).closePath().fillPath();
  edge.lineStyle(3, COLORS.line, 1).beginPath();
  edge.arc(x + r, top + r, r - 1.5, Math.PI * 1.5 - cut, Math.PI * 1.5).arc(x + bw - r, top + r, r - 1.5, Math.PI * 1.5, Math.PI * 1.5 + cut).strokePath();
  if (title) titlePlate(scene, title);
}

/** Plaque en bois du titre de l'écran (entre les jetons du haut et le panneau). */
export function titlePlate(scene: Phaser.Scene, title: string): Phaser.GameObjects.Container {
  const y = (HUD_HEIGHT + BOARD.top) / 2 - 1;
  const t = scene.add.text(0, 0, title, { fontFamily: SERIF, fontSize: '22px', color: '#FFFFFF', resolution: RES }).setOrigin(0.5);
  t.setShadow(0, 2, '#3B2108', 0, false, true);
  const w = Math.min(GAME_WIDTH - 40, t.width + 48);
  const g = scene.add.graphics();
  g.fillStyle(0x3b2108, 1).fillRoundedRect(-w / 2, -17 + 4, w, 34, 12);
  g.fillStyle(0x8a5a2b, 1).fillRoundedRect(-w / 2, -17, w, 34, 12);
  g.fillStyle(0xffffff, 0.2).fillRoundedRect(-w / 2 + 5, -14, w - 10, 9, 4.5);
  g.lineStyle(3, 0x5a3510, 1).strokeRoundedRect(-w / 2 + 1.5, -15.5, w - 3, 31, 11);
  if (t.width > w - 20) t.setScale((w - 20) / t.width);
  return scene.add.container(GAME_WIDTH / 2, y, [g, t]).setDepth(490).setName('titre');
}

/** Couleurs de fond des portraits selon la rareté : bord foncé, centre clair. */
export const RARITY_TONES: Record<Rarity | 'mystere', [number, number]> = {
  commune: [0x9cc97c, 0xe9f5da],
  'peu-commune': [0x6fa3e8, 0xdcebff],
  rare: [0xa974d8, 0xf6e2ff],
  legendaire: [0xeaa52a, 0xfff3c4],
  mystere: [0x9a8a70, 0xece4d2],
};

export function rarityOf(insect: Insect): Rarity {
  return speciesOf(FAMILIES[insect.family], insect.genome).rarity ?? 'commune';
}

/** Portrait d'un insecte : carré arrondi couleur de sa rareté, l'insecte dessus, et le nom de la rareté si `tag`. */
export function portrait(
  scene: Phaser.Scene,
  into: Phaser.GameObjects.Container,
  insect: Insect,
  x: number,
  y: number,
  size: number,
  opts: { mystery?: boolean; silhouette?: boolean; tag?: boolean; rarity?: Rarity } = {},
): void {
  const rarity = opts.rarity ?? rarityOf(insect);
  const [edge, light] = RARITY_TONES[opts.mystery ? 'mystere' : rarity];
  const g = scene.add.graphics();
  const r = Math.min(16, size * 0.22);
  g.fillStyle(edge, 1).fillRoundedRect(x - size / 2, y - size / 2, size, size, r);
  g.fillStyle(light, 0.55).fillCircle(x, y - size * 0.06, size * 0.42);
  g.fillStyle(light, 0.6).fillCircle(x, y - size * 0.08, size * 0.28);
  into.add(setSpan(g, y - size / 2, y + size / 2));
  insectPicture(scene, into, insect, x, y - (opts.tag ? 5 : 0), size * (opts.tag ? 1.02 : 1.12), opts.mystery || opts.silhouette);
  if (opts.tag) {
    const text = opts.mystery ? 'Mystère' : RARITY_LABELS[rarity];
    const t = label(scene, x, y + size / 2 - 10, text, { size: 10, bold: true, color: '#FFFFFF' }).setOrigin(0.5);
    const bg = scene.add.graphics();
    bg.fillStyle(0x000000, 0.35).fillRoundedRect(x - size / 2 + 4, y + size / 2 - 17, size - 8, 14, 7);
    into.add([setSpan(bg, y - size / 2, y + size / 2), t]);
    // l'insecte se charge après : l'étiquette reste au-dessus
    scene.time.delayedCall(60, () => into.active && into.bringToTop(bg) && into.bringToTop(t));
  }
}

export const STAT_ICON_COLORS: Record<string, number> = { force: 0xe2412f, vitesse: 0xf2a922, endurance: 0xe85a8a, agilite: 0x3e86c0 };

/** Les quatre forces d'un insecte en petites barres avec icônes (deux colonnes), ou « Forces inconnues ». */
export function statBars(scene: Phaser.Scene, into: Phaser.GameObjects.Container, insect: Insect, x: number, y: number, w: number, color: string = COLORS.muted): void {
  if (insect.statsHidden) {
    into.add(label(scene, x, y, 'Forces inconnues', { size: 12, color }));
    return;
  }
  const st = effectiveStats(insect, FAMILIES[insect.family]);
  const col = (w - 10) / 2;
  STAT_KEYS.forEach((key, k) => {
    const cx = x + (k % 2) * (col + 10);
    const cy = y + Math.floor(k / 2) * 18;
    into.add(icon(scene, key, cx + 7, cy + 7, 14));
    const g = scene.add.graphics();
    const bw = col - 40;
    g.fillStyle(0xeee3c4, 1).fillRoundedRect(cx + 18, cy + 4, bw, 7, 3.5);
    g.fillStyle(STAT_ICON_COLORS[key], 1).fillRoundedRect(cx + 18, cy + 4, Math.max(7, (bw * st[key]) / 100), 7, 3.5);
    into.add(setSpan(g, cy, cy + 14));
    into.add(label(scene, cx + col, cy + 7, `${st[key]}`, { size: 11, bold: true, color }).setOrigin(1, 0.5));
  });
}

/** Ajoute le dessin d'un insecte (chargé à la demande) dans un conteneur ; `silhouette` = forme noire. */
export function insectPicture(
  scene: Phaser.Scene,
  into: Phaser.GameObjects.Container,
  insect: Insect,
  x: number,
  y: number,
  size: number,
  silhouette: boolean | 'ghost' = false,
): void {
  const family = FAMILIES[insect.family];
  ensureInsectTexture(scene, family, insect.genome, stage(insect, family), size).then((key) => {
    if (!into.active) return;
    const img = insectImage(scene, x, y, key);
    if (silhouette === 'ghost') img.setTint(0x5a4220).setAlpha(0.28);
    else if (silhouette) img.setTint(0x101210).setAlpha(0.95);
    into.add(img);
  });
}

export function personalityLabel(insect: Insect): string {
  return PERSONALITIES[personalityOf(insect)].label;
}

export function statLine(insect: Insect): string {
  if (insect.statsHidden) return 'Statistiques inconnues';
  const st = effectiveStats(insect, FAMILIES[insect.family]);
  return `Force ${st.force} · Vitesse ${st.vitesse}\nEndurance ${st.endurance} · Agilité ${st.agilite}`;
}
