import Phaser from 'phaser';
import { FAMILIES } from '../core/families';
import { effectiveStats, stage } from '../core/lifecycle';
import { PERSONALITIES, personalityOf } from '../core/personality';
import type { GameState, Insect } from '../core/types';
import { ensureInsectTexture, insectImage } from '../render/textures';
import { THEME } from './theme';
import { COLORS, FONT, GAME_HEIGHT, GAME_WIDTH, NAV, RES, SERIF, TOP_BAR_HEIGHT } from './layout';
import { deviceName, openFeedback } from './feedback';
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
  const r = st.radius === 'pilule' ? Math.min(h / 2, 22) : Math.min(h / 2, st.radius);
  const outline = opts.noOutline ? 0 : st.outline;
  // relief (ou ombre douce) sous le bouton, puis le bouton
  g.fillStyle(st.relief.color, opts.disabled ? st.relief.alpha * 0.4 : st.relief.alpha);
  g.fillRoundedRect(-w / 2, -h / 2 + st.relief.dy, w, h, r);
  g.fillStyle(color, opts.disabled ? 0.6 : 1);
  g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
  if (st.shine > 0 && !opts.disabled) {
    // reflet clair sur le haut
    g.fillStyle(0xffffff, st.shine);
    g.fillRoundedRect(-w / 2 + 6, -h / 2 + 4, w - 12, h * 0.32, Math.min(8, r));
  }
  if (outline > 0) {
    g.lineStyle(outline, COLORS.line, 1);
    g.strokeRoundedRect(-w / 2 + outline / 2, -h / 2 + outline / 2, w - outline, h - outline, r);
  }
  const t = scene.add
    .text(0, 0, label, {
      fontFamily: FONT,
      fontSize: `${opts.fontSize ?? 16}px`,
      color: opts.disabled ? COLORS.muted : color === COLORS.accent || color === COLORS.warm ? COLORS.onAccent : (opts.textColor ?? COLORS.text),
      fontStyle: opts.bold === false ? 'normal' : 'bold',
      align: 'center',
      wordWrap: { width: w - 8 },
      resolution: RES,
    })
    .setOrigin(0.5);
  const zone = scene.add.zone(0, 0, w, h);
  const c = scene.add.container(x, y, [g, t, zone]);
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
  return scene.add.text(x, y, text, {
    fontFamily: opts.serif ? SERIF : FONT,
    fontSize: `${opts.size ?? 15}px`,
    color: opts.color ?? COLORS.text,
    fontStyle: opts.bold ? 'bold' : 'normal',
    align: opts.align ?? 'left',
    wordWrap: opts.width ? { width: opts.width } : undefined,
    lineSpacing: 3,
    resolution: RES,
  });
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
  g.fillStyle(COLORS.line, 0.7);
  g.fillRoundedRect(x, y, w, 10, 5);
  const v = Math.max(0, Math.min(100, value));
  if (v > 0) {
    g.fillStyle(color, 1);
    g.fillRoundedRect(x, y, Math.max(10, (w * v) / 100), 10, 5);
  }
  return g;
}

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, color = COLORS.panel): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const st = THEME.panel;
  if (st.shadow.alpha > 0) {
    g.fillStyle(COLORS.line, st.shadow.alpha);
    g.fillRoundedRect(x, y + st.shadow.dy, w, h, st.radius);
  }
  g.fillStyle(color, 1);
  g.fillRoundedRect(x, y, w, h, st.radius);
  g.lineStyle(st.outline, COLORS.line, 1);
  g.strokeRoundedRect(x + st.outline / 2, y + st.outline / 2, w - st.outline, h - st.outline, st.radius);
  return g;
}

/**
 * Rend un conteneur déroulable au doigt (et à la molette) quand son contenu dépasse le bas de l'écran.
 * `bottom` = bas du contenu (coordonnées sans défilement). Renvoie le décalage de départ appliqué.
 */
export function scrollable(scene: Phaser.Scene, c: Phaser.GameObjects.Container, bottom: number, startOffset = 0): void {
  const max = Math.max(0, bottom - (GAME_HEIGHT - 16));
  c.y = Math.max(-max, Math.min(0, startOffset));
  if (max <= 0) return;
  let startY = 0;
  let startC = 0;
  let down = false;
  const onDown = (p: Phaser.Input.Pointer) => {
    down = p.worldY > TOP_BAR_HEIGHT;
    scrolling = false;
    startY = p.worldY;
    startC = c.y;
  };
  const onMove = (p: Phaser.Input.Pointer) => {
    if (!down || !p.isDown) return;
    const dy = p.worldY - startY;
    if (Math.abs(dy) > 10) scrolling = true;
    if (scrolling) c.y = Math.max(-max, Math.min(0, startC + dy));
  };
  const onUp = () => {
    down = false;
    // le bouton sous le doigt reçoit son « pointerup » avant la scène : on peut remettre à zéro juste après
    scene.time.delayedCall(0, () => (scrolling = false));
  };
  const onWheel = (_p: unknown, _o: unknown, _dx: number, dy: number) => {
    c.y = Math.max(-max, Math.min(0, c.y - dy));
  };
  scene.input.on('pointerdown', onDown);
  scene.input.on('pointermove', onMove);
  scene.input.on('pointerup', onUp);
  scene.input.on('wheel', onWheel);
  c.once('destroy', () => {
    scene.input.off('pointerdown', onDown);
    scene.input.off('pointermove', onMove);
    scene.input.off('pointerup', onUp);
    scene.input.off('wheel', onWheel);
  });
}

/** Message bref qui s'efface tout seul. */
export function toast(scene: Phaser.Scene, text: string, y = 640): void {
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
  const e = (window as unknown as { __elytraEcran?: { envTop: number; innerH: number; screenH: number; standalone: boolean; fix: boolean } }).__elytraEcran;
  if (!e) return '';
  return `écran ${e.screenH}, page ${e.innerH}, zone heure ${e.envTop}, appli ${e.standalone ? 'oui' : 'non'}, plein écran ${e.fix ? "oui" : "non"}`;
}

/** Outils de la barre du haut (centres et largeurs), fixes pour les tests de bout en bout. */
const TOOLS = { sound: { x: 200, w: 44 }, guide: { x: 253, w: 58 }, note: { x: 310, w: 50 }, speed: { x: 361, w: 46 } } as const;

/** Barre du haut : argent, jour, son, vitesse, navigation. Renvoie une fonction pour la rafraîchir. */
export function topBar(scene: Phaser.Scene, current: string): () => void {
  const bg = scene.add.graphics().setDepth(500);
  const tb = THEME.topBar;
  bg.fillStyle(tb.bg, 1);
  bg.fillRect(0, 0, GAME_WIDTH, TOP_BAR_HEIGHT);
  if (tb.bottomLine > 0) {
    bg.fillStyle(COLORS.line, 1);
    bg.fillRect(0, TOP_BAR_HEIGHT - tb.bottomLine, GAME_WIDTH, tb.bottomLine);
  }
  // pièce dorée devant l'argent
  bg.fillStyle(0xf2b33d, 1).fillCircle(24, 19, 9);
  bg.lineStyle(2, 0xa86a0e, 1).strokeCircle(24, 19, 6);
  const money = label(scene, 40, 8, '', { size: 18, bold: true, color: tb.money }).setDepth(501);
  // le jour passe sous l'argent pour laisser la place au bouton « Guide »
  const day = label(scene, 40, 31, '', { size: 13, color: tb.day }).setDepth(501);
  let speedBtn: Phaser.GameObjects.Container | null = null;
  const drawSpeed = (s: GameState) => {
    speedBtn?.destroy();
    speedBtn = button(
      scene,
      TOOLS.speed.x,
      26,
      `×${s.speed}`,
      () => {
        const st = getState(scene);
        const next = st.speed === 1 ? 2 : st.speed === 2 ? 4 : 1;
        setState(scene, { ...st, speed: next });
        refresh();
      },
      { w: TOOLS.speed.w, h: 44, color: tb.tool, textColor: tb.toolText },
    ).setDepth(501);
  };
  // haut-parleur : ouvre le réglage du son
  const speaker = scene.add.graphics();
  const drawSpeaker = () => {
    const { effets, ambiance } = soundSettings();
    const ink = Phaser.Display.Color.HexStringToColor(tb.toolText).color;
    speaker.clear().fillStyle(ink, 1).fillRect(-11, -4, 6, 8).fillTriangle(-9, 0, 1, -10, 1, 10);
    speaker.lineStyle(2.5, ink, 1);
    if (effets + ambiance === 0) speaker.lineBetween(5, -5, 13, 5).lineBetween(13, -5, 5, 5);
    else for (const r of [6, 11]) speaker.beginPath().arc(2, 0, r, -0.8, 0.8).strokePath();
  };
  drawSpeaker();
  button(scene, TOOLS.sound.x, 26, '', () => openSoundPanel(() => speaker.active && drawSpeaker()), { w: TOOLS.sound.w, h: 44, color: tb.tool })
    .setDepth(501)
    .add(speaker);
  // « Guide » : ouvre le guide du jeu (copie publique servie avec le jeu, dans guide/)
  button(
    scene,
    TOOLS.guide.x,
    26,
    'Guide',
    () => {
      window.open(new URL('guide/', location.href).href, '_blank');
    },
    { w: TOOLS.guide.w, h: 44, color: tb.tool, textColor: tb.toolText, fontSize: 15 },
  ).setDepth(501);
  // « Note » : écrire une remarque sur le jeu (envoyée au formulaire Google d'Esteban, sans quitter le jeu)
  button(
    scene,
    TOOLS.note.x,
    26,
    'Note',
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
    { w: TOOLS.note.w, h: 44, color: tb.tool, textColor: tb.toolText, fontSize: 15 },
  ).setDepth(501);
  for (const item of NAV.items) {
    const active = item.key === current;
    button(scene, item.x, NAV.y, item.label, () => {
      if (!active) scene.scene.start(item.key);
    }, { w: NAV.w, h: NAV.h, color: active ? tb.navActive : tb.nav, textColor: active ? tb.navActiveText : tb.navText, fontSize: 14, noOutline: !tb.navOutline, target: `nav-${item.key}` }).setDepth(501);
  }
  let lastSpeed = -1;
  const refresh = () => {
    const s = getState(scene);
    money.setText(formatMoney(s.money));
    day.setText(`Jour ${Math.floor(s.day) + 1}`);
    if (s.speed !== lastSpeed) {
      lastSpeed = s.speed;
      drawSpeed(s);
    }
  };
  refresh();
  return refresh;
}

/** Ajoute le dessin d'un insecte (chargé à la demande) dans un conteneur ; `silhouette` = forme noire. */
export function insectPicture(
  scene: Phaser.Scene,
  into: Phaser.GameObjects.Container,
  insect: Insect,
  x: number,
  y: number,
  size: number,
  silhouette = false,
): void {
  const family = FAMILIES[insect.family];
  ensureInsectTexture(scene, family, insect.genome, stage(insect, family), size).then((key) => {
    if (!into.active) return;
    const img = insectImage(scene, x, y, key);
    if (silhouette) img.setTint(0x101210).setAlpha(0.95);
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
