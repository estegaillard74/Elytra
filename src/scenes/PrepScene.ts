import Phaser from 'phaser';
import { bearer, cardLevel, CARDS, equip, fillCards, freeCards, ownedCards, SLOT_IDS, SLOTS } from '../core/cards';
import { FAMILIES } from '../core/families';
import { canCompete, checkTeam, FINAL, type Opponent } from '../core/league';
import { effectiveStats, stage } from '../core/lifecycle';
import { MELEE_TALENTS, STYLES } from '../core/melee';
import { talentOf } from '../core/powers';
import { STAT_KEYS, type CardSlot, type GameState, type Insect, type Stats } from '../core/types';
import { cardDotKey, ensureCardArt } from '../render/cardArt';
import { cardBack, cardFace, CARD_H, CARD_W, cardSlot, fightBars, fightLook, touchable } from '../ui/cards';
import { COLORS, FULL, GAME_HEIGHT, GAME_WIDTH } from '../ui/layout';
import { act, getState } from '../ui/store';
import { board, button, fitText, label, panel, personalityLabel, portrait, RARITY_TONES, rarityOf, insectPicture, scrollable, toast } from '../ui/widgets';
import type { FightMatch } from './ArenaScene';

const COL_W = 114;
const STEP = 121;
const strength = (i: Insect) => STAT_KEYS.reduce((n, k) => n + effectiveStats(i, FAMILIES[i.family])[k], 0);

/** Charge le sol de forêt et la souche (partagés avec le combat). */
export function loadArena(scene: Phaser.Scene): void {
  for (const key of ['sol', 'souche']) if (!scene.textures.exists(key)) scene.load.image(key, `arene/${key}.webp`);
}

/** Sol de la forêt sur tout l'écran, bande de l'heure comprise. */
export function forestFloor(scene: Phaser.Scene, dark = 0): void {
  scene.add.rectangle(GAME_WIDTH / 2, FULL.cy, GAME_WIDTH, FULL.h, 0x3b321b).setDepth(-30);
  if (scene.textures.exists('sol')) {
    const img = scene.add.image(GAME_WIDTH / 2, FULL.cy, 'sol').setDepth(-29);
    img.setScale(Math.max(GAME_WIDTH / img.width, FULL.h / img.height));
  }
  if (dark) scene.add.rectangle(GAME_WIDTH / 2, FULL.cy, GAME_WIDTH, FULL.h, 0x0a1206, dark).setDepth(-28);
}

/** Fond crème, liste qui défile, et en-tête fixe par-dessus. Renvoie la liste et l'en-tête. */
export function sheetPage(scene: Phaser.Scene, c: Phaser.GameObjects.Container, title: string, headH: number, close: () => void): { list: Phaser.GameObjects.Container; head: Phaser.GameObjects.Container } {
  const back = scene.add.graphics().fillStyle(COLORS.panel, 1).fillRect(0, FULL.y, GAME_WIDTH, FULL.h);
  const list = scene.add.container(0, 0);
  const head = scene.add.container(0, 0);
  const g = scene.add.graphics();
  g.fillStyle(COLORS.panel, 1).fillRect(0, FULL.y, GAME_WIDTH, headH - FULL.y);
  g.fillStyle(COLORS.line, 0.25).fillRect(0, headH, GAME_WIDTH, 3);
  head.add([g, fitText(label(scene, 16, 34, title, { serif: true, size: 25 }).setOrigin(0, 0.5), 250)]);
  head.add(button(scene, GAME_WIDTH - 60, 34, 'Fermer', () => close(), { w: 100, color: COLORS.panelLight, textColor: COLORS.text }));
  c.add([back, list, head]);
  return { list, head };
}

export interface InsectRowOpts {
  chosen: boolean;
  /** Pourquoi il ne peut pas venir aujourd'hui. */
  reason?: string;
  talent: string;
  /** Images rondes de ses cartes. */
  dots?: string[];
  /** Ce que ses cartes ajoutent (sinon : ses cartes de combat). */
  plus?: Stats;
  onTap: () => void;
}

/** Une ligne pour choisir un insecte : portrait, talent, cartes et qualités. */
export function insectRow(scene: Phaser.Scene, i: Insect, y: number, opts: InsectRowOpts): Phaser.GameObjects.Container {
  const ok = !opts.reason;
  const row = scene.add.container(GAME_WIDTH / 2, y + 46, [panel(scene, 12 - GAME_WIDTH / 2, -46, GAME_WIDTH - 24, 92, opts.chosen ? 0xe4f5d4 : 0xffffff)]);
  portrait(scene, row, i, -142, 0, 74);
  row.add(fitText(label(scene, -96, -38, `${i.name} ${i.sex === 'M' ? '♂' : '♀'}`, { size: 15, bold: true }), 120));
  row.add(label(scene, -96, -14, opts.reason ?? opts.talent, { size: 13, width: 112, color: ok ? COLORS.accentText : COLORS.dangerText }));
  if (ok) row.add(label(scene, -96, 3, personalityLabel(i), { size: 12, color: COLORS.muted }));
  opts.dots?.forEach((key, k) => {
    if (scene.textures.exists(key)) row.add(scene.add.image(-86 + k * 25, 32, key).setDisplaySize(22, 22));
  });
  fightBars(scene, row, i, 26, -36, 142, 19, false, opts.plus);
  return ok ? touchable(scene, row, GAME_WIDTH - 24, 92, `choix ${i.name}`, opts.onTap) : row.setSize(GAME_WIDTH - 24, 92).setAlpha(0.6);
}

/** Avant un combat : qui se bat, et avec quelles cartes. */
export class PrepScene extends Phaser.Scene {
  private match!: FightMatch;
  /** Les places de l'équipe : un insecte, ou rien. */
  private places: (string | null)[] = [];
  private sheet: { kind: 'carte'; place: number; slot: CardSlot } | { kind: 'insecte'; place: number } | null = null;
  private layer: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('Prep');
  }

  preload(): void {
    loadArena(this);
  }

  create(): void {
    this.match = this.registry.get('match') as FightMatch;
    this.layer = null;
    this.sheet = null;
    forestFloor(this, 0.25);
    this.places = this.suggest();
    ensureCardArt(this).catch(() => undefined).then(() => this.sys.isActive() && this.draw());
  }

  private candidates(): Insect[] {
    return getState(this).insects.filter((i) => i.alive && stage(i, FAMILIES[i.family]) === 'adulte');
  }

  /** L'équipe d'avant si elle peut se battre, complétée par les plus forts qui respectent la règle des familles. */
  private suggest(): (string | null)[] {
    const s = getState(this);
    const { rule } = this.match;
    const last = (this.registry.get('team') as string[] | undefined) ?? [];
    const rank = (i: Insect) => (last.includes(i.id) ? 1000 : 0) + strength(i);
    const ready = this.candidates().filter((i) => canCompete(s, i.id).ok).sort((a, b) => rank(b) - rank(a));
    const team: Insect[] = [];
    for (const i of ready) {
      const families = new Set([...team, i].map((x) => x.family)).size;
      // il doit rester assez de places pour les familles qui manquent
      if (team.length < rule.size && rule.families - families <= rule.size - team.length - 1) team.push(i);
    }
    return Array.from({ length: rule.size }, (_, k) => team[k]?.id ?? null);
  }

  private team(): string[] {
    return this.places.filter((id): id is string => id !== null);
  }

  private who(place: number): Insect | undefined {
    return getState(this).insects.find((i) => i.id === this.places[place] && i.alive);
  }

  private change(f: (s: GameState) => GameState): void {
    act(this, f, (m) => toast(this, m));
  }

  private draw(offset = 0): void {
    this.layer?.destroy();
    this.layer = this.add.container(0, 0);
    if (this.sheet) this.drawSheet(this.layer, offset);
    else this.drawTeam(this.layer);
  }

  // ---------- L'équipe ----------

  private drawTeam(c: Phaser.GameObjects.Container): void {
    const s = getState(this);
    const { kind, league, rule } = this.match;
    const title = kind === 'final' ? FINAL.label : kind === 'endless' ? 'Sans fin' : kind === 'champion' ? 'Champion' : `Ligue ${league + 1}`;
    c.add(button(this, 54, 34, 'Retour', () => this.scene.start('Arena'), { w: 92, color: COLORS.panel, textColor: COLORS.text }));
    c.add(fitText(label(this, 112, 34, title, { serif: true, size: 27, color: '#FFFFFF' }).setOrigin(0, 0.5), 150).setShadow(0, 3, '#1F2A0E', 0));
    c.add(label(this, GAME_WIDTH - 12, 34, `Cartes ${ownedCards(s).length}/${CARDS.length}`, { size: 14, bold: true, color: '#F4EBD0' }).setOrigin(1, 0.5));
    this.drawRivals(c, 98);

    // la hauteur en plus va aux cartes
    const extra = Math.min(150, Math.max(0, GAME_HEIGHT - 700));
    const slotH = 50 + extra / 8;
    const top = 164 + extra / 10;
    const photo = 96 + extra / 8;
    const h = 20 + photo + 78 + 3 * (slotH + 9) + 4;
    c.add(board(this, 5, top, GAME_WIDTH - 10, h));
    this.places.forEach((_, k) => {
      const x = GAME_WIDTH / 2 + (k - (rule.size - 1) / 2) * STEP;
      const me = this.who(k);
      let y = top + 14;
      if (!me) {
        const g = this.add.graphics();
        g.fillStyle(0xf1e4c0, 1).fillRoundedRect(-COL_W / 2, -photo / 2, COL_W, photo, 14);
        g.lineStyle(3, 0xd9c08a, 1).strokeRoundedRect(-COL_W / 2 + 1.5, -photo / 2 + 1.5, COL_W - 3, photo - 3, 13);
        c.add(touchable(this, this.add.container(x, y + photo / 2, [g, label(this, 0, -8, '+', { size: 34, bold: true, color: '#9A7C4C' }).setOrigin(0.5), label(this, 0, 22, 'Choisir', { size: 14, bold: true, color: '#9A7C4C' }).setOrigin(0.5)]), COL_W, photo, 'Choisir', () => this.open({ kind: 'insecte', place: k })));
        return;
      }
      const [edge, light] = RARITY_TONES[rarityOf(me)];
      const g = this.add.graphics();
      g.fillStyle(edge, 1).fillRoundedRect(-COL_W / 2, -photo / 2, COL_W, photo, 14);
      g.fillStyle(light, 0.6).fillCircle(0, -10, 36);
      g.lineStyle(3, COLORS.line, 1).strokeRoundedRect(-COL_W / 2 + 1.5, -photo / 2 + 1.5, COL_W - 3, photo - 3, 13);
      const pic = this.add.container(x, y + photo / 2, [g]);
      insectPicture(this, pic, me, 0, -11, 74);
      pic.add(fitText(label(this, 0, photo / 2 - 14, me.name, { size: 14, bold: true, color: '#FFFFFF' }).setOrigin(0.5), COL_W - 10).setStroke('#3B2108', 4));
      c.add(touchable(this, pic, COL_W, photo, `insecte ${k + 1}`, () => this.open({ kind: 'insecte', place: k })));
      y += photo + 7;
      fightBars(this, c, me, x - COL_W / 2 + 2, y, COL_W - 4);
      y += 74;
      for (const slot of SLOT_IDS) {
        const id = me.cards?.[slot];
        c.add(cardSlot(this, x, y + slotH / 2, COL_W, slotH, slot, id, id ? cardLevel(s, id) : 0, !id && freeCards(s, slot).length > 0, () => this.open({ kind: 'carte', place: k, slot })));
        y += slotH + 9;
      }
    });

    const y = top + h;
    const check = checkTeam(s, this.team(), rule);
    const room = GAME_HEIGHT - y;
    const hint = !check.ok ? check.reason : rule.size > 1 && this.team().length < rule.size ? `Tu peux venir à ${rule.size}` : rule.families > 1 ? `Au moins ${rule.families} familles` : 'Touche une case pour changer de carte';
    c.add(label(this, 16, y + room * 0.24, hint, { size: 14, bold: true, width: 218, color: check.ok ? '#F4EBD0' : '#FFD0C0' }).setOrigin(0, 0.5));
    const usable = SLOT_IDS.some((slot) => this.team().some((id) => !s.insects.find((i) => i.id === id)?.cards?.[slot]) && ownedCards(s).some((x) => x.slot === slot && !this.team().includes(bearer(s, x.id)?.id ?? '')));
    c.add(button(this, 312, y + room * 0.24, 'Remplir', () => {
      this.change((x) => fillCards(x, this.team()));
      this.draw();
    }, { w: 132, disabled: !usable, color: COLORS.accent }));
    c.add(button(this, GAME_WIDTH / 2, y + room * 0.68, 'Au combat !', () => this.go(), { w: GAME_WIDTH - 24, h: 60, fontSize: 22, disabled: !check.ok, color: COLORS.warm }));
  }

  private go(): void {
    const check = checkTeam(getState(this), this.team(), this.match.rule);
    if (!check.ok) return toast(this, check.reason);
    this.registry.set('team', this.team());
    this.registry.set('match', { ...this.match, team: this.team() });
    this.scene.start('Fight');
  }

  /** Les adversaires : leur portrait, leurs cartes, et comment se bat le meneur. */
  private drawRivals(c: Phaser.GameObjects.Container, y: number): void {
    const { kind, waves, boss } = this.match;
    if (kind === 'endless') {
      c.add(label(this, GAME_WIDTH / 2, y + 10, 'Des équipes de trois, de plus en plus fortes.\nJusqu\'où iras-tu ?', { size: 16, bold: true, align: 'center', color: '#F4EBD0' }).setOrigin(0.5));
      return;
    }
    const list = waves.flat();
    const size = list.length > 3 ? 46 : 58;
    const gap = list.length > 3 ? 53 : 112;
    list.forEach((o, k) => this.rival(c, o, GAME_WIDTH / 2 + (k - (list.length - 1) / 2) * gap, y, size, list.length <= 3));
    if (list.length > 3) return void c.add(label(this, GAME_WIDTH / 2, y + 40, 'Trois vagues, l\'une après l\'autre', { size: 14, bold: true, color: '#F4EBD0' }).setOrigin(0.5));
    if (list.length === 1) c.add(label(this, 250, y, `${STYLES[boss.style].label} :\n${STYLES[boss.style].text}`, { size: 13, color: '#F4EBD0', width: 130 }).setOrigin(0, 0.5));
  }

  private rival(c: Phaser.GameObjects.Container, o: Opponent, x: number, y: number, size: number, named: boolean): void {
    const g = this.add.graphics();
    const boss = o === this.match.boss;
    g.fillStyle(0x6b2416, 1).fillCircle(x, y, size / 2 + 3);
    g.fillStyle(boss ? 0xe08a5c : 0xc27c64, 1).fillCircle(x, y, size / 2);
    c.add(g);
    insectPicture(this, c, o.insect, x, y, size);
    if (named) c.add(fitText(label(this, x, y + size / 2 + 13, o.insect.name, { size: 14, bold: true, color: boss ? '#FFE48A' : '#FFFFFF' }).setOrigin(0.5), 108).setShadow(0, 2, '#1F1408', 0));
    Object.values(o.insect.cards ?? {}).forEach((id, k) => {
      if (named && this.textures.exists(cardDotKey(id))) c.add(this.add.image(x + size / 2 + 4, y - 20 + k * 20, cardDotKey(id)).setDisplaySize(21, 21));
    });
  }

  // ---------- Choisir une carte ou un insecte (page entière) ----------

  private open(sheet: NonNullable<PrepScene['sheet']>): void {
    this.sheet = sheet;
    this.draw();
  }

  private close(): void {
    this.sheet = null;
    this.draw();
  }

  private drawSheet(c: Phaser.GameObjects.Container, offset: number): void {
    const s = getState(this);
    const sheet = this.sheet!;
    const me = this.who(sheet.place);
    if (sheet.kind === 'insecte') return this.drawInsects(c, sheet.place, offset);
    if (!me) return this.close();
    const { slot } = sheet;
    const headH = 142;
    const { list, head } = sheetPage(this, c, SLOTS[slot].label, headH, () => this.close());
    portrait(this, head, me, 48, 97, 68);
    fightBars(this, head, me, 96, 64, 180, 18, true);
    const talent = MELEE_TALENTS[talentOf(me) ?? 'tete'];
    head.add(label(this, 288, 66, talent.name, { size: 14, bold: true, width: 96 }));
    head.add(label(this, 288, 66 + 20 * Math.ceil(talent.name.length / 13), talent.text, { size: 11, width: 98, color: COLORS.muted }).setLineSpacing(0));
    // d'abord celles qu'il peut porter, puis celles à gagner
    const cards = CARDS.filter((x) => x.slot === slot).sort((a, b) => Number(cardLevel(s, b.id) > 0) - Number(cardLevel(s, a.id) > 0));
    cards.forEach((card, k) => {
      const x = GAME_WIDTH / 2 + ((k % 3) - 1) * (CARD_W + 13);
      const y = headH + 14 + CARD_H / 2 + Math.floor(k / 3) * (CARD_H + 13);
      const level = cardLevel(s, card.id);
      if (!level) return void list.add(cardBack(this, x, y, SLOTS[slot].color));
      const by = bearer(s, card.id);
      const mine = by?.id === me.id;
      list.add(cardFace(this, x, y, fightLook(card.id), level, {
        mine,
        worn: by,
        onTap: () => {
          this.change((st) => equip(st, me.id, slot, mine ? null : card.id));
          this.close();
        },
      }));
    });
    const bottom = headH + 14 + Math.ceil(cards.length / 3) * (CARD_H + 13);
    scrollable(this, list, bottom + 14, offset, { top: headH, bottom: GAME_HEIGHT });
  }

  private drawInsects(c: Phaser.GameObjects.Container, place: number, offset: number): void {
    const s = getState(this);
    const headH = 66;
    const { list } = sheetPage(this, c, 'Qui se bat ?', headH, () => this.close());
    const now = this.places[place];
    let y = headH + 14;
    const all = this.candidates().sort((a, b) => Number(canCompete(s, b.id).ok) - Number(canCompete(s, a.id).ok) || strength(b) - strength(a));
    if (!all.length) list.add(label(this, 20, y, 'Aucun adulte pour l\'instant. Fais grandir tes larves !', { size: 16, width: 350 }));
    if (now && this.team().length > 1) {
      list.add(button(this, GAME_WIDTH / 2, y + 22, 'Laisser la place vide', () => {
        this.places[place] = null;
        this.close();
      }, { w: 220, color: COLORS.panelLight, textColor: COLORS.text }));
      y += 58;
    }
    for (const i of all) {
      const can = canCompete(s, i.id);
      const at = this.places.indexOf(i.id);
      const dots = SLOT_IDS.flatMap((slot) => (i.cards?.[slot] ? [cardDotKey(i.cards[slot])] : []));
      list.add(insectRow(this, i, y, { chosen: at >= 0, reason: can.ok ? undefined : can.reason, talent: MELEE_TALENTS[talentOf(i) ?? 'tete'].name, dots, onTap: () => {
        // déjà dans l'équipe : ils échangent leurs places
        if (at >= 0) this.places[at] = now;
        this.places[place] = i.id;
        this.close();
      } }));
      y += 102;
    }
    scrollable(this, list, y + 14, offset, { top: headH, bottom: GAME_HEIGHT });
  }
}
