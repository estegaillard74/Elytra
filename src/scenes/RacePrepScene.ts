import Phaser from 'phaser';
import { hasFriendNearby } from '../core/affinity';
import { FAMILIES } from '../core/families';
import { canCompete, entryFee, RACE_ENTRIES, racePrize, type RaceEntry } from '../core/league';
import { effectiveStats, stage } from '../core/lifecycle';
import { raceTalentOf } from '../core/powers';
import { RACE_TALENTS, raceRivals, raceTrack, type RacerSpec } from '../core/race';
import { equipRace, raceBookOf, raceCardLevel, RACE_CARDS, raceCardStats, raceHandOf, RACE_SLOT_IDS, RACE_SLOTS } from '../core/raceCards';
import type { TrackTheme } from '../core/track';
import type { Insect, RaceSlot } from '../core/types';
import { ensureRaceCardArt } from '../render/raceCardArt';
import { icon } from '../render/uiIcons';
import { BANNER, ensureBanner, ensureTrackImages } from '../render/trackArt';
import { cardBack, cardFace, CARD_H, CARD_W, emptyCard, fightBars, raceLook, touchable } from '../ui/cards';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../ui/layout';
import { act, getState } from '../ui/store';
import { blurredBackdrop, board, button, fitText, insectPicture, label, portrait, scrollable, toast } from '../ui/widgets';
import type { RaceMatch } from './ArenaScene';
import { insectRow, sheetPage } from './PrepScene';

/** Avant une course : la piste, qui court, et avec quelles cartes. */
export class RacePrepScene extends Phaser.Scene {
  private match!: RaceMatch;
  private theme!: TrackTheme;
  private rivals: RacerSpec[] = [];
  private sheet: RaceSlot | 'insecte' | null = null;
  private layer: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('RacePrep');
  }

  create(): void {
    this.match = this.registry.get('match') as RaceMatch;
    const { league, n } = this.match;
    this.theme = raceTrack(league, n).theme;
    this.rivals = raceRivals(getState(this), league, n);
    this.sheet = null;
    this.layer = null;
    blurredBackdrop(this);
    Promise.all([ensureTrackImages(this, this.theme.id), ensureRaceCardArt(this)]).then(() => {
      if (this.sys.isActive()) this.draw();
    }).catch(() => {
      if (!this.sys.isActive()) return;
      toast(this, 'La piste n\'a pas pu se charger. Vérifie ta connexion.');
      this.time.delayedCall(1600, () => this.scene.start('Arena'));
    });
  }

  private runner(): Insect | undefined {
    return getState(this).insects.find((i) => i.id === this.match.insectId && i.alive);
  }

  private draw(): void {
    this.layer?.destroy();
    this.layer = this.add.container(0, 0);
    const me = this.runner();
    if (!me) return void this.scene.start('Arena');
    if (this.sheet === 'insecte') this.drawInsects(this.layer);
    else if (this.sheet) this.drawCards(this.layer, me, this.sheet);
    else this.drawRunner(this.layer, me);
  }

  private open(sheet: RacePrepScene['sheet']): void {
    this.sheet = sheet;
    this.draw();
  }

  private drawRunner(c: Phaser.GameObjects.Container, me: Insect): void {
    const s = getState(this);
    const { theme } = this;
    const book = raceBookOf(s);
    // la hauteur en plus aère l'écran
    const gap = Math.min(26, Math.max(0, GAME_HEIGHT - 700) / 6);
    c.add(button(this, 54, 34, 'Retour', () => this.scene.start('Arena'), { w: 92, color: COLORS.panel, textColor: COLORS.text }));
    c.add(fitText(label(this, 112, 34, theme.name, { serif: true, size: 27, color: '#FFFFFF' }).setOrigin(0, 0.5), 160).setShadow(0, 3, '#1F2A0E', 0));
    const owned = Object.values(book.levels).filter(Boolean).length;
    c.add(label(this, GAME_WIDTH - 12, 34, `Cartes ${owned}/${RACE_CARDS.length}`, { size: 14, bold: true, color: '#F4EBD0' }).setOrigin(1, 0.5));

    let y = 64;
    c.add(this.add.image(GAME_WIDTH / 2, y + BANNER.h / 2, ensureBanner(this, theme)).setDisplaySize(BANNER.w, BANNER.h));
    const edge = this.add.graphics().lineStyle(3, COLORS.line, 1).strokeRoundedRect(GAME_WIDTH / 2 - BANNER.w / 2 + 1.5, y + 1.5, BANNER.w - 3, BANNER.h - 3, 16.5);
    c.add(edge);
    c.add(label(this, 28, y + BANNER.h / 2, theme.warning, { size: 18, bold: true, width: 150, color: '#FFFFFF' }).setOrigin(0, 0.5).setShadow(0, 2, '#1F1408', 2));
    y += BANNER.h + 32 + gap / 2;
    this.rivals.forEach((r, k) => this.rival(c, r, GAME_WIDTH / 2 + (k - 1.5) * 92, y, k === 0));
    y += 42 + gap / 2;

    const h = 12 + 88 + 12 + CARD_H + 14;
    c.add(board(this, 5, y, GAME_WIDTH - 10, h));
    const talent = RACE_TALENTS[raceTalentOf(me)];
    const who = this.add.container(110, y + 56);
    portrait(this, who, me, -56, 0, 78);
    who.add(fitText(label(this, -10, -36, me.name, { size: 17, bold: true }), 112));
    if (hasFriendNearby(s, me)) who.add(icon(this, 'coeur', -26, -30, 20)); // son ami l'encourage
    who.add(fitText(label(this, -10, -13, talent.name, { size: 14, bold: true, color: COLORS.accentText }), 112));
    who.add(label(this, -10, 5, talent.text, { size: 12, width: 112, color: COLORS.muted }).setLineSpacing(0));
    c.add(touchable(this, who, 200, 88, 'insecte', () => this.open('insecte')));
    const hand = raceHandOf(s, me.id);
    fightBars(this, c, me, 218, y + 20, 156, 19, false, raceCardStats(hand, book.levels));
    const cy = y + 112 + CARD_H / 2;
    RACE_SLOT_IDS.forEach((slot, k) => {
      const x = GAME_WIDTH / 2 + (k - 1) * (CARD_W + 10);
      const id = hand[slot];
      c.add(id
        ? cardFace(this, x, cy, raceLook(id), raceCardLevel(s, id), { onTap: () => this.open(slot) })
        : emptyCard(this, x, cy, RACE_SLOTS[slot].label, RACE_SLOTS[slot].color, () => this.open(slot)));
    });
    y += h;

    const check = canCompete(s, me.id);
    const { reward } = this.match;
    // plus assez de pièces pour l'inscription choisie : on revient à la course gratuite
    if (entryFee(this.match.entry, reward) > s.money) this.setEntry(undefined);
    const { entry } = this.match;
    const fee = entryFee(entry, reward);
    const room = GAME_HEIGHT - y;
    c.add(label(this, 14, y + room * 0.21, 'Inscription', { size: 14, bold: true, color: '#F4EBD0' }).setOrigin(0, 0.5));
    RACE_ENTRIES.forEach((e, k) => {
      const cost = entryFee(e.id, reward);
      const on = entry === e.id;
      c.add(button(this, 143 + k * 93, y + room * 0.21, e.label, () => {
        this.setEntry(on ? undefined : e.id);
        this.draw();
      }, { w: 87, fontSize: 14, price: cost, disabled: cost > s.money, color: on ? COLORS.warm : COLORS.panel, textColor: on ? '#FFFFFF' : COLORS.text }));
    });
    const prizes = [1, 2, 3].map((p) => racePrize(p, reward, fee));
    const info = !check.ok ? check.reason : fee ? `1er : ${prizes[0]}   ·   2e : ${prizes[1]}   ·   3e : ${prizes[2]} pièces` : `Course gratuite, ${reward} pièces au premier`;
    c.add(fitText(label(this, GAME_WIDTH / 2, y + room * 0.455, info, { size: 14, bold: true, color: check.ok ? '#F4EBD0' : '#FFD0C0' }).setOrigin(0.5), 366));
    c.add(button(this, GAME_WIDTH / 2, y + room * 0.74, 'À vos marques !', () => this.scene.start('Race'), { w: GAME_WIDTH - 24, h: 58, fontSize: 22, disabled: !check.ok, color: COLORS.warm, target: 'race-partir' }));
  }

  private setEntry(entry: RaceEntry | undefined): void {
    this.match = { ...this.match, entry };
    this.registry.set('match', this.match);
  }

  private rival(c: Phaser.GameObjects.Container, r: RacerSpec, x: number, y: number, main: boolean): void {
    const size = main ? 54 : 46;
    const g = this.add.graphics();
    g.fillStyle(0x6b2416, 1).fillCircle(x, y, size / 2 + 3);
    g.fillStyle(main ? 0xe08a5c : 0xc27c64, 1).fillCircle(x, y, size / 2);
    c.add(g);
    insectPicture(this, c, r.insect, x, y, size);
    c.add(fitText(label(this, x, y + 34, r.name, { size: 13, bold: true, color: main ? '#FFE48A' : '#FFFFFF' }).setOrigin(0.5), 88).setShadow(0, 2, '#1F1408', 0));
  }

  /** Les cartes d'un emplacement : celles qu'on a, puis celles à gagner. */
  private drawCards(c: Phaser.GameObjects.Container, me: Insect, slot: RaceSlot): void {
    const s = getState(this);
    const headH = 142;
    const close = () => this.open(null);
    const { list, head } = sheetPage(this, c, RACE_SLOTS[slot].label, headH, close);
    const hand = raceHandOf(s, me.id);
    portrait(this, head, me, 48, 97, 68);
    fightBars(this, head, me, 96, 64, 260, 18, true, raceCardStats(hand, raceBookOf(s).levels));
    const cards = RACE_CARDS.filter((x) => x.slot === slot).sort((a, b) => Number(raceCardLevel(s, b.id) > 0) - Number(raceCardLevel(s, a.id) > 0));
    cards.forEach((card, k) => {
      const x = GAME_WIDTH / 2 + ((k % 3) - 1) * (CARD_W + 13);
      const y = headH + 14 + CARD_H / 2 + Math.floor(k / 3) * (CARD_H + 13);
      const level = raceCardLevel(s, card.id);
      if (!level) return void list.add(cardBack(this, x, y, RACE_SLOTS[slot].color));
      const mine = hand[slot] === card.id;
      list.add(cardFace(this, x, y, raceLook(card.id), level, {
        mine,
        onTap: () => {
          act(this, (st) => equipRace(st, me.id, slot, mine ? null : card.id), (m) => toast(this, m));
          close();
        },
      }));
    });
  }

  private drawInsects(c: Phaser.GameObjects.Container): void {
    const s = getState(this);
    const headH = 66;
    const { list } = sheetPage(this, c, 'Qui court ?', headH, () => this.open(null));
    const speed = (i: Insect) => {
      const st = effectiveStats(i, FAMILIES[i.family]);
      return st.vitesse * 2 + st.endurance + st.agilite;
    };
    const { levels } = raceBookOf(s);
    let y = headH + 14;
    const all = s.insects.filter((i) => i.alive && stage(i, FAMILIES[i.family]) === 'adulte')
      .sort((a, b) => Number(canCompete(s, b.id).ok) - Number(canCompete(s, a.id).ok) || speed(b) - speed(a));
    for (const i of all) {
      const can = canCompete(s, i.id);
      list.add(insectRow(this, i, y, {
        chosen: i.id === this.match.insectId, reason: can.ok ? undefined : can.reason, talent: RACE_TALENTS[raceTalentOf(i)].name, plus: raceCardStats(raceHandOf(s, i.id), levels),
        onTap: () => {
          this.match = { ...this.match, insectId: i.id };
          this.registry.set('match', this.match);
          this.open(null);
        },
      }));
      y += 102;
    }
    scrollable(this, list, y + 14, 0, { top: headH, bottom: GAME_HEIGHT });
  }
}
