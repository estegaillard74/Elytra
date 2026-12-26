import Phaser from 'phaser';
import { FAMILIES } from '../core/families';
import {
  arenaOf, canChallenge, canCompete, championFight, ENDLESS, endlessOpen, endlessWave, FINAL, finalFight, hasBeaten, isOpen, leagueFights, LEAGUES,
  leagueWins, matchReward, raceOpponents, REMATCH, teamRule, WINS_FOR_CHAMPION, type Fight, type MatchKind, type RaceEntry,
} from '../core/league';
import { stage } from '../core/lifecycle';
import { STYLES } from '../core/melee';
import { bookOf } from '../core/cards';
import { raceBookOf } from '../core/raceCards';
import type { Insect } from '../core/types';
import { COLORS, GAME_WIDTH, TOP_BAR_HEIGHT } from '../ui/layout';
import { getState } from '../ui/store';
import { button, fitText, label, panel, personalityLabel, portrait, scrollable, statBars, titlePlate, topBar } from '../ui/widgets';
import { openCardChoice } from '../ui/cards';
import { icon } from '../render/uiIcons';

export interface RaceMatch {
  insectId: string;
  league: number;
  /** Numéro de la course dans la ligue, de 0 à 2. */
  n: number;
  reward: number;
  /** Inscription choisie (aucune : la course est gratuite). */
  entry?: RaceEntry;
}

export interface FightMatch extends Fight {
  kind: Exclude<MatchKind, 'race'>;
  league: number;
  reward: number;
  rule: { size: number; families: number };
  /** Tournoi sans fin : tirage des adversaires. */
  seed?: number;
  /** Insectes choisis dans l'écran de préparation. */
  team?: string[];
}

/** Page du tournoi final, après les ligues. */
const FINAL_PAGE = LEAGUES.length;
const ENDLESS_PAGE = FINAL_PAGE + 1;

export class ArenaScene extends Phaser.Scene {
  private pick = 0;
  /** Ligue affichée (null : la plus haute ouverte) ; gardée d'un match à l'autre. */
  private page: number | null = null;
  /** Champions battus la dernière fois qu'on est venu. */
  private known = 0;
  private layer: Phaser.GameObjects.Container | null = null;
  /** Plaque du titre et flèches des ligues (fixes, ne défilent pas). */
  private header: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('Arena');
  }

  create(): void {
    this.layer = null;
    this.header = null;
    topBar(this, 'Arena', { title: '' });
    // une nouvelle ligue vient de s'ouvrir : on la montre
    const { champions, finals } = arenaOf(getState(this));
    if (champions + Math.min(1, finals) > this.known) this.page = null;
    this.known = champions + Math.min(1, finals);
    this.draw();
    this.pendingCards();
  }

  /** Carte gagnée mais pas encore choisie (jeu fermé juste après la victoire). */
  private pendingCards(): void {
    const s = getState(this);
    if (bookOf(s).pending?.length) openCardChoice(this, 'combat', () => this.pendingCards());
    else if (raceBookOf(s).pending?.length) openCardChoice(this, 'course', () => this.draw());
  }

  private candidates(): Insect[] {
    const s = getState(this);
    return s.insects.filter((i) => i.alive && stage(i, FAMILIES[i.family]) === 'adulte');
  }

  private draw(offset = 0): void {
    this.layer?.destroy();
    const c = this.add.container(0, 0);
    this.layer = c;
    const s = getState(this);
    const page = Math.min(this.page ?? (endlessOpen(s) ? ENDLESS_PAGE : arenaOf(s).champions), ENDLESS_PAGE);
    const list = this.candidates();
    let y = TOP_BAR_HEIGHT + 16;
    const title = page === ENDLESS_PAGE ? ENDLESS.label : page === FINAL_PAGE ? FINAL.label : `Ligue ${page + 1} · ${LEAGUES[page].label}`;
    const turn = (to: number) => () => {
      this.page = to;
      this.draw();
    };
    this.setHeader(title, [
      button(this, 30, 74, '<', turn(page - 1), { w: 44, h: 36, disabled: page === 0, color: COLORS.panel, textColor: COLORS.text, fontSize: 20 }),
      button(this, GAME_WIDTH - 30, 74, '>', turn(page + 1), { w: 44, h: 36, disabled: page === ENDLESS_PAGE, color: COLORS.panel, textColor: COLORS.text, fontSize: 20 }),
    ]);
    if (page === ENDLESS_PAGE) return this.drawEndless(c, y);
    if (!isOpen(s, page)) {
      const boss = LEAGUES[page - 1];
      c.add(panel(this, 14, y, GAME_WIDTH - 28, 96));
      c.add(label(this, 30, y + 18, `Fermé pour l'instant.\nBats ${boss.champion.name}, champion de la ligue ${page} · ${boss.label}, pour l'ouvrir.`, { size: 15, width: 330 }));
      return;
    }
    if (page === FINAL_PAGE) {
      y = this.drawChampion(c, y, 'final', page);
      scrollable(this, c, y, offset);
      return;
    }
    // bandeau vert : ton insecte contre le champion de la ligue
    const bh = 136;
    const banner = this.add.graphics();
    banner.fillStyle(0x1f3b14, 1).fillRoundedRect(14, y + 4, GAME_WIDTH - 28, bh, 18);
    banner.fillStyle(0x2f9a45, 1).fillRoundedRect(14, y, GAME_WIDTH - 28, bh, 18);
    banner.fillStyle(0x45b34c, 1).fillRoundedRect(14, y, GAME_WIDTH - 28, bh * 0.45, { tl: 18, tr: 18, bl: 0, br: 0 });
    banner.lineStyle(3, 0x1f3b14, 1).strokeRoundedRect(15.5, y + 1.5, GAME_WIDTH - 31, bh - 3, 17);
    c.add(banner);
    if (!list.length) {
      c.add(label(this, 30, y + 24, 'Aucun adulte pour concourir. Fais grandir tes larves !', { size: 15, width: 320, bold: true, color: '#FFFFFF' }));
      return;
    }
    this.pick = ((this.pick % list.length) + list.length) % list.length;
    const me = list[this.pick];
    const check = canCompete(s, me.id);
    portrait(this, c, me, 64, y + 45, 66);
    c.add(fitText(label(this, 110, y + 12, `${me.name} ${me.sex === 'M' ? '♂' : '♀'}`, { size: 16, bold: true, color: '#FFFFFF' }), 140).setShadow(0, 1, '#1F3B14', 0));
    c.add(fitText(label(this, 110, y + 34, check.ok ? `Santé ${Math.round(me.needs.sante)} · prêt !` : check.reason, { size: 13, bold: true, color: check.ok ? '#FFF1A0' : '#FFD0D0' }), 150));
    c.add(label(this, 110, y + 52, personalityLabel(me), { size: 12, color: '#E4F5D4' }));
    c.add(button(this, 62, y + 107, 'Changer', () => {
      this.pick += 1;
      this.draw(c.y);
    }, { w: 84, h: 30, fontSize: 13, color: COLORS.panel, textColor: COLORS.text }));
    const boss = championFight(page).boss.insect;
    c.add(label(this, 276, y + 54, 'VS', { serif: true, size: 30, color: '#FFFFFF' }).setOrigin(0.5).setShadow(0, 3, '#1F3B14', 0));
    portrait(this, c, boss, 334, y + 50, 68);
    c.add(fitText(label(this, 334, y + 96, boss.name, { size: 12, bold: true, color: '#FFFFFF' }).setOrigin(0.5, 0), 90));
    c.add(label(this, 334, y + 112, 'champion', { size: 10, color: '#E4F5D4' }).setOrigin(0.5, 0));
    const meStats = this.add.container(0, 0);
    statBars(this, meStats, me, 110, y + 74, 140, '#FFFFFF');
    c.add(meStats);
    y += bh + 16;

    const row = (kind: 'race' | 'fight', foe: Insect, action: string, on: boolean, onTap: (reward: number) => void, target?: string) => {
      const beaten = hasBeaten(s, page, foe.name);
      const reward = matchReward(s, kind, page, foe.name);
      c.add(panel(this, 14, y, GAME_WIDTH - 28, 82));
      portrait(this, c, foe, 54, y + 41, 62);
      c.add(fitText(label(this, 94, y + 9, `${beaten ? '✓ ' : ''}${foe.name}`, { size: 15, bold: true, color: beaten ? COLORS.accentText : COLORS.text }), 170));
      c.add(button(this, 322, y + 41, action, () => onTap(reward), { w: 94, h: 56, fontSize: 14, price: reward, disabled: !on, color: COLORS.warm, target }));
    };
    const heading = (title: string, kind: 'race' | 'fight') => {
      const full = matchReward(s, kind, page);
      c.add(label(this, 18, y, `${title} · gain ${full} (${Math.round(full * REMATCH)} si déjà battu)`, { size: 15, bold: true, color: '#6B4218' }));
      y += 26;
    };
    heading('Courses', 'race');
    const runner = check.ok ? me : list.find((i) => canCompete(s, i.id).ok);
    raceOpponents(s, page).forEach((foe, k) => {
      row('race', foe, 'Courir', !!runner, (reward) => {
        this.page = page;
        this.registry.set('match', { insectId: runner!.id, league: page, n: k, reward } satisfies RaceMatch);
        this.scene.start('RacePrep');
      }, k === 0 ? 'arena-courir' : undefined);
      for (let n = 0; n < 3; n++) c.add(icon(this, 'etoile', 101 + n * 16, y + 36, 14).setAlpha(n <= k ? 1 : 0.25));
      statBars(this, c, foe, 94, y + 46, 168);
      y += 90;
    });
    y += 4;
    heading('Combats', 'fight');
    for (const f of leagueFights(s, page)) {
      const foes = f.waves[0];
      const rule = teamRule('fight', page, foes.length);
      row('fight', f.boss.insect, 'Combattre', true, (reward) => this.prepare({ ...f, kind: 'fight', league: page, reward, rule }));
      const mates = foes.filter((o) => o !== f.boss);
      c.add(label(this, 94, y + 46, mates.length ? `${foes.length} contre ${foes.length}` : 'Un contre un', { size: 14, color: COLORS.muted }).setOrigin(0, 0));
      mates.forEach((o, k) => portrait(this, c, o.insect, 205 + k * 42, y + 53, 38));
      y += 90;
    }
    y += 4;
    y = this.drawChampion(c, y, 'champion', page);
    scrollable(this, c, y, offset);
  }

  /** Titre sur la plaque en bois, avec les boutons posés à côté (ne défilent pas). */
  private setHeader(title: string, extra: Phaser.GameObjects.GameObject[] = []): void {
    this.header?.destroy(true);
    this.header = this.add.container(0, 0, [titlePlate(this, title), ...extra]).setDepth(490);
  }

  /** Ouvre l'écran où l'on choisit ses insectes et leurs cartes ; on reviendra sur la même ligue. */
  private prepare(match: FightMatch): void {
    this.page = match.kind === 'endless' ? ENDLESS_PAGE : match.kind === 'final' ? FINAL_PAGE : match.league;
    this.registry.set('match', match);
    this.scene.start('Prep');
  }

  /** Le champion de la ligue (ou les cinq du tournoi final) et ce qu'il faut pour le défier. */
  private drawChampion(c: Phaser.GameObjects.Container, y: number, kind: 'champion' | 'final', page: number): number {
    const s = getState(this);
    const fight = kind === 'final' ? finalFight() : championFight(page);
    const { boss } = fight;
    const foes = kind === 'final' ? fight.waves.flat().filter((o) => LEAGUES.some((l) => l.champion.name === o.insect.name)) : fight.waves[0];
    const rule = teamRule(kind, page);
    const beaten = kind === 'final' ? arenaOf(s).finals > 0 : page < arenaOf(s).champions;
    const ready = kind === 'final' || canChallenge(s, page);
    const box = this.add.container(0, 0);
    let yy = y + 12;
    const line = (text: string, opts: Parameters<typeof label>[4]) => {
      const l = label(this, 28, yy, text, { width: 334, ...opts });
      box.add(l);
      yy += l.height + 4;
    };
    line(kind === 'final' ? 'Les cinq champions' : `${beaten ? '✓ ' : ''}Champion : ${boss.insect.name}`, { serif: true, size: 20 });
    foes.forEach((o, k) => portrait(this, box, o.insect, GAME_WIDTH / 2 + (k - (foes.length - 1) / 2) * 66, yy + 34, o === boss ? 62 : 52));
    yy += 72;
    line(kind === 'final' ? 'En trois vagues, et bien mieux entraînés qu\'avant.' : `${STYLES[boss.style].label} : ${STYLES[boss.style].text}`, { size: 13 });
    line(`Ton équipe : ${rule.size} insectes${rule.families > 1 ? `, d'au moins ${rule.families} familles` : ''}.`, { size: 13 });
    line(`Gain : ${matchReward(s, kind, page)} pièces${beaten || kind === 'final' ? '' : ' et deux œufs'}`, { size: 13, bold: true, color: COLORS.accentText });
    if (!ready) line(`Gagne ${WINS_FOR_CHAMPION} épreuves de cette ligue pour le défier : ${leagueWins(s, page)} sur ${WINS_FOR_CHAMPION}.`, { size: 13, color: COLORS.muted });
    box.add(button(this, GAME_WIDTH / 2, yy + 30, 'Défier', () => {
      this.prepare({ ...fight, kind, league: page, reward: matchReward(getState(this), kind, page), rule });
    }, { w: 200, disabled: !ready, color: COLORS.warm }));
    const h = yy + 66 - y;
    c.add([panel(this, 14, y, GAME_WIDTH - 28, h), box]);
    return y + h + 12;
  }

  private drawEndless(c: Phaser.GameObjects.Container, y: number): void {
    const s = getState(this);
    const open = endlessOpen(s);
    const best = arenaOf(s).best ?? 0;
    c.add(panel(this, 14, y, GAME_WIDTH - 28, open ? 236 : 86));
    if (!open) {
      c.add(label(this, 28, y + 18, 'Fermé pour l\'instant.\nGagne le tournoi final pour l\'ouvrir.', { size: 15, width: 334 }));
      return;
    }
    c.add(label(this, 28, y + 14, best ? `Ton record : ${best} adversaire${best > 1 ? 's' : ''}` : 'Pas encore de record', { serif: true, size: 20 }));
    const rule = teamRule('endless', ENDLESS_PAGE);
    c.add(label(this, 28, y + 48, [
      'Des équipes de trois, de plus en plus fortes, jusqu\'à ce que la tienne tombe. Entre deux vagues, tes insectes reprennent des forces.',
      `Ton équipe : ${rule.size} insectes de ${rule.families} familles.`,
      'Personne n\'est blessé.',
    ].join('\n'), { size: 13, width: 334 }));
    c.add(label(this, 28, y + 148, `Gain : ${ENDLESS.reward} pièces par adversaire battu`, { size: 13, bold: true, color: COLORS.accentText }));
    c.add(button(this, GAME_WIDTH / 2, y + 200, 'Commencer', () => {
      const seed = Math.floor(Math.random() * 1e9);
      const first = endlessWave(0, seed);
      this.prepare({ boss: first[0], waves: [first], kind: 'endless', league: LEAGUES.length - 1, reward: ENDLESS.reward, rule, seed });
    }, { w: 200, color: COLORS.warm }));
  }
}
