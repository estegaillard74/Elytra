import Phaser from 'phaser';
import { cardGain, cardLevel, cardOf, cardStats, bookOf, MAX_LEVEL, SLOTS, takeCard } from '../core/cards';
import { raceBookOf, raceCardLevel, raceCardOf, RACE_SLOTS, takeRaceCard } from '../core/raceCards';
import { FAMILIES } from '../core/families';
import { effectiveStats } from '../core/lifecycle';
import { STAT_KEYS, STAT_LABELS, type CardId, type CardSlot, type GameState, type Insect, type RaceCardId, type StatKey } from '../core/types';
import { cardArtKey, ensureCardArt } from '../render/cardArt';
import { ensureRaceCardArt, raceCardArtKey } from '../render/raceCardArt';
import { icon } from '../render/uiIcons';
import { COLORS, FULL, GAME_HEIGHT, GAME_WIDTH } from './layout';
import { playCue } from './sound';
import { act, getState } from './store';
import { board, fitText, label, portrait, STAT_ICON_COLORS, tapAllowed } from './widgets';

/** Les cartes de combat et de course à l'écran : la carte entière, l'emplacement d'un insecte, le choix après une victoire. */

type Box = Phaser.GameObjects.Container;
const GREEN = '#2E8A3E';

/** Ce qu'il faut pour dessiner une carte, de combat ou de course. */
export interface CardLook {
  name: string;
  text: string;
  stat: StatKey;
  tone: number;
  art: string;
}

export const fightLook = (id: CardId): CardLook => {
  const card = cardOf(id);
  return { ...card, tone: SLOTS[card.slot].color, art: cardArtKey(id) };
};
export const raceLook = (id: RaceCardId): CardLook => {
  const card = raceCardOf(id);
  return { ...card, tone: RACE_SLOTS[card.slot].color, art: raceCardArtKey(id) };
};

/** Rend un rectangle touchable (il s'enfonce un peu sous le doigt). */
export function touchable(scene: Phaser.Scene, c: Box, w: number, h: number, name: string, onTap: () => void): Box {
  const zone = scene.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
  zone.on('pointerdown', () => c.setScale(0.96));
  zone.on('pointerout', () => c.setScale(1));
  zone.on('pointerup', () => {
    c.setScale(1);
    if (!tapAllowed()) return;
    playCue('tap');
    onTap();
  });
  c.add(zone);
  return c.setSize(w, h).setName(`bouton ${name}`);
}

/** Étoiles du niveau d'une carte. */
function stars(scene: Phaser.Scene, c: Box, x: number, y: number, level: number, size: number): void {
  for (let k = 0; k < MAX_LEVEL; k++) c.add(icon(scene, 'etoile', x + (k - 1) * (size + 1), y, size).setAlpha(k < level ? 1 : 0.28));
}

/** Image de la carte, recadrée dans un rectangle (centre en 0, y). */
function art(scene: Phaser.Scene, c: Box, key: string, y: number, w: number, h: number): void {
  const img = scene.add.image(0, y, key);
  const k = w / img.width;
  const cut = h / k;
  img.setScale(k).setCrop(0, (img.height - cut) / 2, img.width, cut);
  c.add(img);
}

export const CARD_W = 112;
export const CARD_H = 172;

export interface CardOpts {
  /** « Mieux ! » : elle monte de niveau. */
  better?: boolean;
  /** Petit portrait de l'insecte qui la porte déjà. */
  worn?: Insect;
  /** Il la porte lui-même. */
  mine?: boolean;
  onTap?: () => void;
}

/** Carte entière, centrée en (x, y) : image, nom, étoiles, ce qu'elle fait, qualité qu'elle augmente. */
export function cardFace(scene: Phaser.Scene, x: number, y: number, card: CardLook, level: number, opts: CardOpts = {}): Box {
  const { tone } = card;
  const w = CARD_W;
  const h = CARD_H;
  const g = scene.add.graphics();
  g.fillStyle(0x6b4218, 0.35).fillRoundedRect(-w / 2, -h / 2 + 4, w, h, 13);
  g.fillStyle(opts.mine ? 0xe4f5d4 : 0xfffaf0, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 13);
  const c = scene.add.container(x, y, [g]);
  art(scene, c, card.art, -h / 2 + 42, w - 6, 76);
  const frame = scene.add.graphics();
  frame.lineStyle(4, tone, 1).strokeRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 11);
  frame.fillStyle(tone, 1).fillRect(-w / 2 + 3, -h / 2 + 79, w - 6, 3);
  c.add(frame);
  const top = -h / 2 + 84;
  c.add(fitText(label(scene, 0, top, card.name, { size: 14, bold: true }).setOrigin(0.5, 0), w - 10));
  stars(scene, c, -22, top + 27, level, 13);
  c.add(icon(scene, card.stat, 22, top + 27, 14));
  c.add(label(scene, 31, top + 27, `+${cardGain(level)}`, { size: 12, bold: true, color: GREEN }).setOrigin(0, 0.5));
  c.add(label(scene, 0, top + 37, card.text, { size: 12, width: w - 12, align: 'center', color: COLORS.muted }).setOrigin(0.5, 0).setLineSpacing(0));
  if (opts.better) {
    const t = label(scene, 0, -h / 2 + 68, 'Mieux !', { size: 13, bold: true, color: '#FFFFFF' }).setOrigin(0.5);
    const b = scene.add.graphics().fillStyle(0x45b34c, 1).fillRoundedRect(-t.width / 2 - 9, -h / 2 + 58, t.width + 18, 20, 10);
    c.add([b, t]);
  }
  if (opts.worn) portrait(scene, c, opts.worn, w / 2 - 19, -h / 2 + 20, 32);
  if (opts.onTap) touchable(scene, c, w, h, card.name, opts.onTap);
  return c;
}

/** Une carte pas encore gagnée. */
export function cardBack(scene: Phaser.Scene, x: number, y: number, tone: number): Box {
  const w = CARD_W;
  const h = CARD_H;
  const g = scene.add.graphics();
  g.fillStyle(0xead9ae, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 13);
  g.lineStyle(4, tone, 0.5).strokeRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 11);
  return scene.add.container(x, y, [g, label(scene, 0, 0, '?', { size: 44, serif: true, color: '#B99B62' }).setOrigin(0.5)]).setSize(w, h);
}

/** Une place vide, en pointillés. */
function dashedBox(g: Phaser.GameObjects.Graphics, w: number, h: number, tone: number): void {
  g.fillStyle(0xf1e4c0, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 11);
  g.fillStyle(tone, 1);
  for (let k = -w / 2 + 12; k < w / 2 - 14; k += 13) g.fillRect(k, -h / 2, 8, 3).fillRect(k, h / 2 - 3, 8, 3);
  for (let k = -h / 2 + 11; k < h / 2 - 12; k += 13) g.fillRect(-w / 2, k, 3, 8).fillRect(w / 2 - 3, k, 3, 8);
}

/** Pastille verte « + » : une carte peut aller là. */
function plusBadge(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Graphics {
  const b = scene.add.graphics();
  b.fillStyle(0xffffff, 1).fillCircle(x, y, 13);
  b.fillStyle(0x45b34c, 1).fillCircle(x, y, 11);
  return b.fillStyle(0xffffff, 1).fillRect(x - 6, y - 1.5, 12, 3).fillRect(x - 1.5, y - 6, 3, 12);
}

/** Une place vide de la taille d'une carte entière. */
export function emptyCard(scene: Phaser.Scene, x: number, y: number, name: string, tone: number, onTap: () => void): Box {
  const g = scene.add.graphics();
  dashedBox(g, CARD_W, CARD_H, tone);
  const c = scene.add.container(x, y, [g, label(scene, 0, 0, name, { size: 16, bold: true, color: '#9A7C4C' }).setOrigin(0.5), plusBadge(scene, CARD_W / 2 - 14, -CARD_H / 2 + 14)]);
  return touchable(scene, c, CARD_W, CARD_H, name, onTap);
}

/** Emplacement d'un insecte : la carte qu'il porte (image en bandeau), ou une place vide à remplir. */
export function cardSlot(scene: Phaser.Scene, x: number, y: number, w: number, h: number, slot: CardSlot, id: CardId | undefined, level: number, free: boolean, onTap: () => void): Box {
  const c = scene.add.container(x, y);
  const tone = SLOTS[slot].color;
  const g = scene.add.graphics();
  if (id) {
    g.fillStyle(0x6b4218, 0.35).fillRoundedRect(-w / 2, -h / 2 + 3, w, h, 11);
    c.add(g);
    art(scene, c, cardArtKey(id), 0, w - 4, h - 4);
    const over = scene.add.graphics();
    over.fillStyle(0x20130a, 0.5).fillRect(-w / 2 + 3, h / 2 - 23, w - 6, 20);
    over.lineStyle(5, COLORS.panel, 1).strokeRoundedRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2, 11);
    over.lineStyle(4, tone, 1).strokeRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 9);
    over.fillStyle(0x20130a, 0.5).fillRoundedRect(-w / 2 + 5, -h / 2 + 5, 42, 16, 8);
    c.add(over);
    c.add(fitText(label(scene, 0, h / 2 - 13, cardOf(id).name, { size: 14, bold: true, color: '#FFFFFF' }).setOrigin(0.5), w - 12).setShadow(0, 1, '#20130A', 2));
    stars(scene, c, -w / 2 + 25, -h / 2 + 13, level, 12);
  } else {
    dashedBox(g, w, h, tone);
    c.add([g, label(scene, 0, 0, SLOTS[slot].label, { size: 14, bold: true, color: '#9A7C4C' }).setOrigin(0.5)]);
    if (free) c.add(plusBadge(scene, w / 2 - 9, -h / 2 + 7));
  }
  return touchable(scene, c, w, h, id ? cardOf(id).name : SLOTS[slot].label, onTap);
}

/** Les quatre qualités d'un insecte, l'une sous l'autre ; la part donnée par ses cartes (de combat, sauf avis contraire) est en vert. */
export function fightBars(scene: Phaser.Scene, into: Box, insect: Insect, x: number, y: number, w: number, step = 17, names = false, plus = cardStats(insect.cards, bookOf(getState(scene)).levels)): void {
  const st = effectiveStats(insect, FAMILIES[insect.family]);
  const left = names ? 86 : 18;
  STAT_KEYS.forEach((key, k) => {
    const cy = y + k * step;
    into.add(icon(scene, key, x + 7, cy + 7, 14));
    if (names) into.add(label(scene, x + 18, cy + 7, STAT_LABELS[key], { size: 12, color: COLORS.muted }).setOrigin(0, 0.5));
    if (insect.statsHidden) {
      into.add(label(scene, x + left, cy + 7, '?', { size: 12, bold: true, color: COLORS.muted }).setOrigin(0, 0.5));
      return;
    }
    const total = st[key] + plus[key];
    const bw = w - left - 26;
    const g = scene.add.graphics();
    // la barre va jusqu'à 130 : une très bonne qualité et ses cartes tiennent dedans
    const len = (v: number) => Math.max(7, (bw * Math.min(130, v)) / 130);
    g.fillStyle(0xeadbb4, 1).fillRoundedRect(x + left, cy + 3, bw, 8, 4);
    if (plus[key]) g.fillStyle(0x45b34c, 1).fillRoundedRect(x + left, cy + 3, len(total), 8, 4);
    g.fillStyle(STAT_ICON_COLORS[key], 1).fillRoundedRect(x + left, cy + 3, len(st[key]), 8, 4);
    into.add(g);
    into.add(label(scene, x + w, cy + 7, `${total}`, { size: 12, bold: true, color: plus[key] ? GREEN : COLORS.text }).setOrigin(1, 0.5));
  });
}

/** Une carte proposée après une victoire. */
export interface CardChoice {
  look: CardLook;
  /** Niveau qu'on a déjà (0 : elle est nouvelle). */
  had: number;
  take: (s: GameState) => GameState;
}

export const fightChoices = (s: GameState): CardChoice[] =>
  (bookOf(s).pending ?? []).map((id) => ({ look: fightLook(id), had: cardLevel(s, id), take: (x) => takeCard(x, id) }));
export const raceChoices = (s: GameState): CardChoice[] =>
  (raceBookOf(s).pending ?? []).map((id) => ({ look: raceLook(id), had: raceCardLevel(s, id), take: (x) => takeRaceCard(x, id) }));

/** Les trois cartes proposées, côte à côte ; appelle `done` quand le joueur a choisi. */
export function cardRow(scene: Phaser.Scene, into: Box, y: number, choices: CardChoice[], done: () => void): void {
  const faces: Box[] = [];
  let taken = false;
  choices.forEach(({ look, had, take }, k) => {
    const c = cardFace(scene, GAME_WIDTH / 2 + (k - (choices.length - 1) / 2) * (CARD_W + 6), y, look, had + 1, {
      better: had > 0,
      onTap: () => {
        if (taken || !act(scene, take, () => undefined)) return;
        taken = true;
        playCue('decouverte');
        faces.forEach((f) => scene.tweens.add({ targets: f, alpha: f === c ? 1 : 0.25, y: f === c ? y - 8 : y, duration: 200 }));
        scene.time.delayedCall(650, done);
      },
    });
    faces.push(c);
    into.add(c);
    c.setAlpha(0).setY(y + 30);
    scene.tweens.add({ targets: c, alpha: 1, y, delay: 120 * k, duration: 260, ease: 'Back.easeOut' });
  });
}

/** Fenêtre « Prends une carte » (si le jeu a été fermé avant le choix). */
export function openCardChoice(scene: Phaser.Scene, kind: 'combat' | 'course', done: () => void): void {
  const [art, choices] = kind === 'combat' ? [ensureCardArt, fightChoices] : [ensureRaceCardArt, raceChoices];
  art(scene).then(() => {
    if (!scene.sys.isActive()) return;
    const c = scene.add.container(0, 0).setDepth(900);
    c.add(scene.add.rectangle(GAME_WIDTH / 2, FULL.cy, GAME_WIDTH, FULL.h, 0x0a0f05, 0.6).setInteractive());
    const y = GAME_HEIGHT / 2;
    c.add(board(scene, 8, y - 150, GAME_WIDTH - 16, 290));
    c.add(label(scene, GAME_WIDTH / 2, y - 112, 'Prends une carte !', { serif: true, size: 25 }).setOrigin(0.5));
    cardRow(scene, c, y + 20, choices(getState(scene)), () => {
      c.destroy();
      done();
    });
  }).catch(() => undefined);
}
