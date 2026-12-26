import Phaser from 'phaser';
import { ANT_SPECIES, buyAnthill, granaryCap, harvestAnthill, harvestable, queenLevel } from '../core/anthill';
import { FAMILIES } from '../core/families';
import { canExplore, expeditionLabel, finishExpedition, PLACE_IDS, PLACES, startExpedition, startLegend } from '../core/expedition';
import {
  buyColony, collectionBeauty, COLONIES, COLONY_MAX_LEVEL, colonyCapacity, colonyRate, coinsPerVisitor, emptyBox, harvest,
  trophyBeauty, upgradeColony, visitorsPerDay,
} from '../core/garden';
import { clueKnown, LEGENDS, legendChecks, legendFound, legendSpecies, matchesLegend } from '../core/legends';
import { LEAGUES } from '../core/league';
import { effectiveStats, stage } from '../core/lifecycle';
import { PERSONALITIES, personalityOf } from '../core/personality';
import { Rng } from '../core/rng';
import { randomGenome } from '../core/genetics';
import { STAT_KEYS, type ColonyId, type GameState, type Insect, type Trophy } from '../core/types';
import { ensureInsectTexture, insectImage } from '../render/textures';
import { COLORS, FULL, GAME_WIDTH, TOP_BAR_HEIGHT } from '../ui/layout';
import { act, getState } from '../ui/store';
import { button, fitText, insectPicture, isGliding, label, board, panel, scrollable, toast, topBar } from '../ui/widgets';

type Tab = 'colonies' | 'expeditions' | 'trophees' | 'visiteurs';
const TABS: [Tab, string][] = [
  ['colonies', 'Colonies'],
  ['expeditions', 'Expéditions'],
  ['trophees', 'Trophées'],
  ['visiteurs', 'Visiteurs'],
];
const FOOD_NAMES: Record<string, string> = {
  pomme: 'pomme', seve: 'sève', ver: 'ver de farine', salade: 'salade', mouche: 'mouche', vitamine: 'vitamine', miel: 'miel', proie: 'insecte mort',
};

function duration(ms: number): string {
  const min = Math.max(0, Math.ceil(ms / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return `${h} h ${String(min % 60).padStart(2, '0')}`;
}

/** Le jardin : colonies, expéditions, salle des trophées et visiteurs. */
export class GardenScene extends Phaser.Scene {
  private tab: Tab = 'colonies';
  private layer: Phaser.GameObjects.Container | null = null;
  private refreshBar: () => void = () => {};
  private pick = 0;
  private page = 0;
  private sinceDraw = 0;
  /** Page des légendaires ouverte dans l'onglet Expéditions. */
  private legends = false;

  constructor() {
    super('Garden');
  }

  create(): void {
    this.layer = null;
    this.legends = false;
    this.refreshBar = topBar(this, 'Garden');
    const s = getState(this);
    if (s.expeditions?.some((e) => Date.now() >= e.endMs)) this.tab = 'expeditions';
    this.draw();
  }

  update(_t: number, delta: number): void {
    // le temps des expéditions défile
    this.sinceDraw += delta;
    if (this.tab === 'expeditions' && this.sinceDraw > 5000 && !this.input.activePointer.isDown && !isGliding()) this.draw();
  }

  private run(f: (s: GameState) => GameState, ok?: string): void {
    if (act(this, f, (m) => toast(this, m, 760))) {
      if (ok) toast(this, ok, 760);
      this.refreshBar();
      this.draw();
    }
  }

  private draw(): void {
    this.sinceDraw = 0;
    const keep = this.layer?.y ?? 0;
    this.layer?.destroy();
    const c = this.add.container(0, 0);
    this.layer = c;
    const y0 = TOP_BAR_HEIGHT + 40;
    TABS.forEach(([t, name], k) => {
      const active = t === this.tab;
      c.add(button(this, 57 + k * 92, y0, name, () => {
        this.tab = t;
        this.page = 0;
        this.legends = false;
        if (this.layer) this.layer.y = 0;
        this.draw();
      }, { w: 84, color: active ? COLORS.warm : COLORS.panelLight, textColor: active ? '#FFFFFF' : '#6B4218', fontSize: 13 }));
    });
    const y = y0 + 28;
    if (this.tab === 'colonies') this.drawColonies(c, y);
    else if (this.tab === 'expeditions') scrollable(this, c, this.legends ? this.drawLegends(c, y) : this.drawExpeditions(c, y), keep);
    else if (this.tab === 'trophees') this.drawTrophies(c, y);
    else this.drawVisitors(c, y);
  }

  // ---------- Colonies ----------

  private drawColonies(c: Phaser.GameObjects.Container, y: number): void {
    const s = getState(this);
    c.add(label(this, 16, y, 'Des colonies qui travaillent pour toi, même jeu fermé.', { size: 13, color: COLORS.mutedOnBg, width: 358 }));
    y += 30;
    // la fourmilière : un jeu dans le jeu
    const ants = s.anthills?.[0];
    const info = ANT_SPECIES.noires;
    c.add(panel(this, 12, y, GAME_WIDTH - 24, 230));
    this.drawColonyArt(c, 'fourmiliere', 70, y + 70, ants ? queenLevel(ants) : 0);
    c.add(label(this, 130, y + 14, 'Fourmilière', { serif: true, size: 20 }));
    if (!ants) {
      c.add(label(this, 130, y + 44, `${info.label} : ${info.text} On entre dedans pour creuser les galeries et régler le travail des fourmis.`, { size: 12, color: COLORS.muted, width: 236 }));
      c.add(button(this, GAME_WIDTH / 2, y + 180, `Construire (${info.price})`, () => this.run((x) => buyAnthill(x), 'Fourmilière construite ! Entre pour creuser.'), { w: 240 }));
    } else {
      c.add(label(this, 130, y + 44, `${info.label} · reine niveau ${queenLevel(ants)}`, { size: 13, color: COLORS.accentText, width: 236 }));
      c.add(label(this, 130, y + 70, `${Math.floor(ants.ants)} fourmis · ${Math.floor(ants.brood)} bébés\n${ants.tasks.length ? `${ants.tasks.length} chantier(s) en cours` : 'Aucun chantier en cours'}`, { size: 13, width: 236 }));
      c.add(label(this, 130, y + 116, `Grenier : ${Math.floor(ants.food)} / ${granaryCap(ants)}`, { size: 14, bold: true, color: COLORS.warmText }));
      const n = harvestable(ants);
      c.add(button(this, 110, y + 180, `Récolter (${n})`, () => this.run((x) => harvestAnthill(x, ants.id), `${n} insecte(s) mort(s) ajouté(s) à ta nourriture !`), { w: 170, disabled: n < 1 }));
      c.add(button(this, 286, y + 180, 'Entrer', () => this.scene.start('Anthill', { id: ants.id }), { w: 160, color: COLORS.warm, textColor: '#1C1208' }));
    }
    y += 242;
    // la ruche reste simple jusqu'à l'étape 4
    const id: ColonyId = 'ruche';
    const kind = COLONIES[id];
    const col = s.colonies?.[id];
    c.add(panel(this, 12, y, GAME_WIDTH - 24, 230));
    this.drawColonyArt(c, id, 70, y + 70, col?.level ?? 0);
    c.add(label(this, 130, y + 14, kind.label, { serif: true, size: 20 }));
    c.add(label(this, 130, y + 44, kind.text, { size: 12, color: COLORS.muted, width: 236 }));
    if (!col) {
      c.add(button(this, GAME_WIDTH / 2, y + 180, `Construire (${kind.price})`, () => this.run((x) => buyColony(x, id), `${kind.label} construite !`), { w: 240 }));
    } else {
      const cap = colonyCapacity(col.level);
      c.add(label(this, 130, y + 96, `Reine niveau ${col.level}/${COLONY_MAX_LEVEL} · ${colonyRate(col.level)} ${kind.productLabel.toLowerCase()} par jour`, { size: 13, width: 236 }));
      c.add(label(this, 130, y + 120, `En réserve : ${Math.floor(col.stock)} / ${cap}`, { size: 14, bold: true, color: col.stock >= cap ? COLORS.dangerText : COLORS.warmText }));
      c.add(button(this, 110, y + 180, `Récolter (${Math.floor(col.stock)})`, () => this.run((x) => harvest(x, id), `${kind.productLabel} ajouté à ta nourriture !`), { w: 170, disabled: col.stock < 1 }));
      const max = col.level >= COLONY_MAX_LEVEL;
      c.add(button(this, 286, y + 180, max ? 'Reine au max' : `Améliorer (${200 * col.level})`, () => this.run((x) => upgradeColony(x, id), 'La reine grandit !'), { w: 160, disabled: max, color: COLORS.warm, textColor: '#1C1208', fontSize: 14 }));
    }
    y += 242;
    c.add(label(this, 16, y, 'Le miel se donne aux scarabées, les insectes morts aux mantes : pose-les dans un enclos depuis l\'Habitat.', { size: 12, color: COLORS.mutedOnBg, width: 358 }));
  }

  private drawColonyArt(c: Phaser.GameObjects.Container, id: ColonyId, x: number, y: number, level: number): void {
    const g = this.add.graphics();
    if (id === 'ruche') {
      for (let k = 0; k < 4; k++) g.fillStyle([0xd9a441, 0xc99a5b, 0xe0b25a, 0xb8862e][k], level ? 1 : 0.35).fillEllipse(x, y + 30 - k * 16, 80 - k * 12, 22);
      g.fillStyle(0x3b2c1b, 1).fillCircle(x, y + 30, 6);
      for (let k = 0; k < Math.min(level * 2, 8); k++) {
        const a = (k / 8) * Math.PI * 2;
        g.fillStyle(0xf2c230, 1).fillEllipse(x + Math.cos(a) * 46, y - 4 + Math.sin(a) * 30, 8, 5);
        g.fillStyle(0x222222, 1).fillRect(x + Math.cos(a) * 46 - 1, y - 6 + Math.sin(a) * 30, 2, 4);
      }
    } else {
      g.fillStyle(0x7a5530, level ? 1 : 0.35).fillTriangle(x - 50, y + 44, x + 50, y + 44, x, y - 30);
      g.fillStyle(0x2a1a0c, 1).fillEllipse(x, y + 34, 14, 10);
      for (let k = 0; k < Math.min(level * 2, 14); k++) g.fillStyle(0x1a120a, 1).fillCircle(x - 44 + ((k * 37) % 88), y + 50 + (k % 3) * 4, 2.5);
    }
    c.add(g);
  }

  // ---------- Expéditions ----------

  private adults(): Insect[] {
    const s = getState(this);
    return s.insects.filter((i) => i.alive && stage(i, FAMILIES[i.family]) === 'adulte' && !i.awayUntilMs);
  }

  private drawExpeditions(c: Phaser.GameObjects.Container, y: number): number {
    const s = getState(this);
    const now = Date.now();
    const away = s.expeditions ?? [];
    if (away.length) {
      c.add(label(this, 16, y, 'En route', { size: 15, bold: true }));
      y += 26;
      for (const e of away) {
        const insect = s.insects.find((i) => i.id === e.insectId);
        if (!insect) continue;
        const back = now >= e.endMs;
        c.add(panel(this, 12, y, GAME_WIDTH - 24, 60));
        insectPicture(this, c, insect, 44, y + 30, 46);
        c.add(label(this, 78, y + 10, `${insect.name} · ${expeditionLabel(e, insect)}`, { size: 14, bold: true, width: 190 }));
        c.add(label(this, 78, y + 32, back ? 'Rentré ! Il t\'attend.' : `Retour dans ${duration(e.endMs - now)}`, { size: 13, color: back ? COLORS.accentText : COLORS.muted }));
        c.add(button(this, 318, y + 30, back ? 'Butin' : '…', () => {
          let text = '';
          if (act(this, (x) => {
            const rng = Rng.fromState(x.rngState);
            const r = finishExpedition(x, e.insectId, Date.now(), rng);
            r.state.rngState = rng.state;
            text = r.loot.text;
            return r.state;
          }, (m) => toast(this, m, 760))) {
            this.refreshBar();
            this.draw();
            this.showLoot(text);
          }
        }, { w: 90, disabled: !back }));
        y += 66;
      }
      y += 6;
    }
    const list = this.adults();
    c.add(label(this, 16, y, 'Envoyer en expédition (le temps passe même jeu fermé, il ne risque rien)', { size: 13, color: COLORS.mutedOnBg, width: 358 }));
    y += 40;
    if (!list.length) {
      c.add(label(this, 16, y, 'Aucun adulte disponible.', { size: 15 }));
      return this.legendRow(c, y + 34);
    }
    this.pick = ((this.pick % list.length) + list.length) % list.length;
    const me = list[this.pick];
    const check = canExplore(s, me, now);
    c.add(panel(this, 12, y, GAME_WIDTH - 24, 74));
    insectPicture(this, c, me, 50, y + 37, 58);
    c.add(label(this, 92, y + 12, `${me.name} · ${PERSONALITIES[personalityOf(me)].label}`, { size: 14, bold: true, width: 190 }));
    c.add(label(this, 92, y + 38, check.ok ? 'Prêt à partir' : check.reason, { size: 13, color: check.ok ? COLORS.accentText : COLORS.dangerText, width: 190 }));
    c.add(button(this, 322, y + 37, '‹ ›', () => {
      this.pick += 1;
      this.draw();
    }, { w: 84, color: COLORS.panelLight, textColor: COLORS.text }));
    y += 84;
    if (away.length) {
      // version courte pour laisser la place à la liste « En route »
      PLACE_IDS.forEach((id, k) => {
        const p = PLACES[id];
        c.add(button(this, 102 + (k % 2) * 188, y + 28 + Math.floor(k / 2) * 62, `${p.label} · ${duration(p.minutes * 60_000)}`, () => this.run((x) => startExpedition(x, me.id, id, Date.now()), `${me.name} part vers : ${p.label.toLowerCase()} !`), { w: 178, h: 54, disabled: !check.ok, fontSize: 14 }));
      });
      return this.legendRow(c, y + 124);
    }
    for (const id of PLACE_IDS) {
      const p = PLACES[id];
      c.add(panel(this, 12, y, GAME_WIDTH - 24, 70));
      c.add(label(this, 26, y + 8, `${p.label} · ${duration(p.minutes * 60_000)}`, { size: 14, bold: true }));
      c.add(label(this, 26, y + 30, `${p.text} Utile : ${p.stat}.`, { size: 11, color: COLORS.muted, width: 250 }));
      c.add(button(this, 322, y + 35, 'Partir', () => this.run((x) => startExpedition(x, me.id, id, Date.now()), `${me.name} part vers : ${p.label.toLowerCase()} !`), { w: 84, disabled: !check.ok }));
      y += 76;
    }
    return this.legendRow(c, y);
  }

  /** L'entrée vers la page des légendaires. */
  private legendRow(c: Phaser.GameObjects.Container, y: number): number {
    const s = getState(this);
    const found = LEGENDS.filter((l) => legendFound(s, l)).length;
    c.add(panel(this, 12, y, GAME_WIDTH - 24, 64, COLORS.panelLight));
    c.add(label(this, 26, y + 10, `Les légendaires · ${found} sur ${LEGENDS.length}`, { size: 15, bold: true, color: COLORS.warmText }));
    c.add(label(this, 26, y + 34, 'Chaque champion battu donne un indice.', { size: 12, color: COLORS.muted, width: 250 }));
    c.add(button(this, 322, y + 32, 'Voir', () => this.showLegends(true), { w: 84, color: COLORS.warm }));
    return y + 70;
  }

  private showLegends(open: boolean): void {
    this.legends = open;
    if (this.layer) this.layer.y = 0;
    this.draw();
  }

  /** Les cinq légendaires : l'indice, puis l'insecte à envoyer. */
  private drawLegends(c: Phaser.GameObjects.Container, y: number): number {
    const s = getState(this);
    const now = Date.now();
    c.add(label(this, 16, y + 2, 'Les légendaires', { serif: true, size: 22 }));
    c.add(button(this, 322, y + 14, 'Retour', () => this.showLegends(false), { w: 104, color: COLORS.panelLight, textColor: COLORS.text }));
    y += 44;
    c.add(label(this, 16, y, 'Fais naître l\'insecte de l\'indice, puis envoie-le chercher l\'œuf. Le voyage dure 4 h, même jeu fermé, sans risque.', { size: 13, color: COLORS.mutedOnBg, width: 358 }));
    y += 44;
    LEGENDS.forEach((l, k) => {
      const sp = legendSpecies(l);
      const known = clueKnown(s, k);
      const found = legendFound(s, l);
      const strength = (i: Insect) => STAT_KEYS.reduce((n, q) => n + effectiveStats(i, FAMILIES[i.family])[q], 0);
      const mine = s.insects.filter((i) => i.alive && matchesLegend(l, i));
      const away = mine.find((i) => s.expeditions?.some((e) => e.legend && e.insectId === i.id));
      const ready = mine.filter((i) => canExplore(s, i, now).ok).sort((a, b) => strength(b) - strength(a))[0];
      const check = mine[0] && canExplore(s, mine[0], now);
      const blocked = check && !check.ok ? `${mine[0].name} : ${check.reason.toLowerCase()}.` : '';
      const h = known ? 112 : 78;
      c.add(panel(this, 12, y, GAME_WIDTH - 24, h));
      const picture = { family: l.family, genome: randomGenome(FAMILIES[l.family], new Rng(7), { species: l.species }), ageDays: 99 } as Insect;
      insectPicture(this, c, picture, 54, y + h / 2, known ? 66 : 54, !found);
      c.add(fitText(label(this, 98, y + 10, found ? `✓ ${sp.label}` : known ? sp.label : '? ? ?', { size: 15, bold: true, color: found ? COLORS.accentText : COLORS.text }), 268));
      if (!known) {
        c.add(label(this, 98, y + 34, `Bats ${LEAGUES[k].champion.name}, champion de la ligue ${k + 1}, pour avoir l'indice.`, { size: 12, color: COLORS.muted, width: 268 }));
      } else {
        c.add(label(this, 98, y + 32, l.clue, { size: 12, color: COLORS.muted, width: 268 }));
        const best = s.insects.filter((i) => i.alive && i.family === l.family).map((i) => ({ i, n: legendChecks(l, i).filter((x) => x.ok).length })).sort((a, b) => b.n - a.n)[0];
        const state = away ? `${away.name} est parti : ${l.place.toLowerCase()}.` : ready ? `${ready.name} peut partir.` : mine.length ? blocked : best?.n ? `${best.i.name} a déjà un des deux caractères.` : 'Personne ne lui ressemble encore.';
        c.add(label(this, 98, y + 66, state, { size: 12, color: ready || away ? COLORS.accentText : COLORS.muted, width: 160 }));
        c.add(button(this, 316, y + 82, away ? 'En route' : 'Envoyer', () => this.run((x) => startLegend(x, ready.id, Date.now()), `${ready.name} part vers : ${l.place.toLowerCase()} !`), { w: 96, disabled: !ready || !!away, color: COLORS.warm }));
      }
      y += h + 8;
    });
    return y;
  }

  private showLoot(text: string): void {
    const c = this.add.container(0, 0).setDepth(900);
    c.add(this.add.rectangle(GAME_WIDTH / 2, FULL.cy, GAME_WIDTH, FULL.h, 0x000000, 0.55).setInteractive());
    c.add(board(this, 30, 280, GAME_WIDTH - 60, 250));
    c.add(label(this, 50, 300, 'Retour d\'expédition', { serif: true, size: 22 }));
    const pretty = Object.entries(FOOD_NAMES).reduce((t, [k, v]) => t.replace(new RegExp(`(\\d+) ${k}\\b`, 'g'), (_m, n: string) => `${n} ${+n > 1 ? v.replace(/(\S+)/, '$1s').replace(' mort', ' morts') : v}`), text);
    c.add(label(this, 50, 344, pretty, { size: 15, width: GAME_WIDTH - 100 }));
    c.add(button(this, GAME_WIDTH / 2, 490, 'Super !', () => c.destroy(), { w: 160 }));
  }

  // ---------- Trophées ----------

  private drawTrophies(c: Phaser.GameObjects.Container, y: number): void {
    const s = getState(this);
    const room = [...(s.trophyRoom ?? [])].reverse();
    c.add(label(this, 16, y, `Salle des trophées · ${room.length} conservé(s). Chacun attire les visiteurs.`, { size: 13, color: COLORS.mutedOnBg, width: 358 }));
    y += 44;
    if (!room.length) {
      c.add(label(this, 16, y + 10, 'Personne pour l\'instant. Quand un insecte s\'éteint, il est conservé ici avec sa fiche : nom, victoires, parents.', { size: 14, width: 358 }));
      return;
    }
    const per = 5;
    const pages = Math.ceil(room.length / per);
    this.page = Math.min(this.page, pages - 1);
    room.slice(this.page * per, this.page * per + per).forEach((t) => {
      this.trophyCard(c, t, y);
      y += 112;
    });
    if (pages > 1) {
      c.add(button(this, 100, y + 26, '‹ Avant', () => {
        this.page = (this.page - 1 + pages) % pages;
        this.draw();
      }, { w: 120, color: COLORS.panelLight, textColor: COLORS.text }));
      c.add(label(this, GAME_WIDTH / 2, y + 16, `${this.page + 1}/${pages}`, { size: 14 }).setOrigin(0.5, 0));
      c.add(button(this, 290, y + 26, 'Après ›', () => {
        this.page = (this.page + 1) % pages;
        this.draw();
      }, { w: 120, color: COLORS.panelLight, textColor: COLORS.text }));
    }
  }

  private trophyCard(c: Phaser.GameObjects.Container, t: Trophy, y: number): void {
    c.add(panel(this, 12, y, GAME_WIDTH - 24, 104, COLORS.panelLight));
    const g = this.add.graphics();
    g.fillStyle(COLORS.panel, 1).fillRoundedRect(22, y + 10, 84, 84, 12);
    g.lineStyle(2, COLORS.warm, 1).strokeRoundedRect(22, y + 10, 84, 84, 10);
    c.add(g);
    ensureInsectTexture(this, FAMILIES[t.family], t.genome, 'adulte', 74).then((key) => {
      if (c.active) c.add(insectImage(this, 64, y + 52, key));
    });
    const perso = t.personality ? PERSONALITIES[t.personality].label : '';
    c.add(label(this, 118, y + 8, `${t.name} ${t.sex === 'M' ? '♂' : '♀'}`, { size: 15, bold: true, color: COLORS.warmText, width: 250 }));
    c.add(label(this, 118, y + 30, `${t.species}${perso ? ` · ${perso}` : ''}`, { size: 12, color: COLORS.accentText, width: 250 }));
    const lines = [
      `${t.wins} victoire(s) · vécu ${t.ageDays} j · parti le jour ${t.diedDay + 1}`,
      t.parents ? `Parents : ${t.parents[0]} et ${t.parents[1]}` : 'Parents inconnus',
      `Beauté ${trophyBeauty(t)} · F ${t.stats.force} V ${t.stats.vitesse} E ${t.stats.endurance} A ${t.stats.agilite}`,
    ];
    c.add(label(this, 118, y + 50, lines.join('\n'), { size: 11, color: COLORS.muted, width: 252 }));
  }

  // ---------- Visiteurs ----------

  private drawVisitors(c: Phaser.GameObjects.Container, y: number): void {
    const s = getState(this);
    const b = collectionBeauty(s);
    const v = s.visits ?? { box: 0, gifts: {}, log: [] };
    c.add(panel(this, 12, y, GAME_WIDTH - 24, 150));
    c.add(label(this, 26, y + 12, `Beauté de ta collection : ${b}`, { size: 17, bold: true, color: COLORS.warmText }));
    c.add(label(this, 26, y + 40, `${visitorsPerDay(b)} visiteur(s) par jour · environ ${coinsPerVisitor(b)} pièces chacun.\nPlus belle la collection (enclos aménagés, trophées, espèces différentes), plus il en vient.`, { size: 12, color: COLORS.muted, width: 340 }));
    const gifts = Object.entries(v.gifts).map(([k, n]) => `${n} ${FOOD_NAMES[k] ?? k}`).join(', ');
    c.add(label(this, 26, y + 98, `Tirelire : ${Math.floor(v.box)} pièces${gifts ? ` + cadeaux : ${gifts}` : ''}`, { size: 14, bold: true, width: 220 }));
    c.add(button(this, 306, y + 112, 'Vider', () => this.run(emptyBox, 'Tirelire vidée !'), { w: 100, disabled: v.box < 1 && !gifts }));
    y += 164;
    c.add(label(this, 16, y, 'Derniers jours', { size: 15, bold: true }));
    y += 26;
    if (!v.log.length) c.add(label(this, 16, y, 'Les premiers visiteurs arrivent à la fin de la journée.', { size: 13, color: COLORS.mutedOnBg, width: 358 }));
    for (const entry of v.log) {
      c.add(panel(this, 12, y, GAME_WIDTH - 24, 64));
      c.add(label(this, 26, y + 8, `Jour ${entry.day + 1} · ${entry.coins} pièces`, { size: 14, bold: true }));
      c.add(label(this, 26, y + 30, entry.visitors.join(', '), { size: 12, color: COLORS.muted, width: 340 }));
      y += 70;
    }
  }
}
