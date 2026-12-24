import Phaser from 'phaser';
import { FAMILIES } from '../core/families';
import { STYLES } from '../core/fight';
import {
  arenaOf, canChallenge, canCompete, championTeam, checkTeam, ENDLESS, endlessFoe, endlessOpen, FINAL, fightOpponents, finalTeam, hasBeaten, isOpen, LEAGUES,
  leagueWins, matchReward, raceOpponents, REMATCH, teamRule, WINS_FOR_CHAMPION, type MatchKind, type Opponent,
} from '../core/league';
import { effectiveStats, stage } from '../core/lifecycle';
import { STAT_KEYS, type Insect } from '../core/types';
import { COLORS, GAME_WIDTH, TOP_BAR_HEIGHT } from '../ui/layout';
import { getState } from '../ui/store';
import { button, fitText, insectPicture, label, panel, personalityLabel, scrollable, statLine, toast, topBar } from '../ui/widgets';

export interface RaceMatch {
  insectId: string;
  opponent: Insect;
  others: Insect[];
  league: number;
  reward: number;
}

export interface FightMatch {
  kind: Exclude<MatchKind, 'race'>;
  /** Insectes du joueur, dans l'ordre où ils se battent. */
  team: string[];
  foes: Opponent[];
  league: number;
  reward: number;
  /** Tournoi sans fin : tirage des adversaires. */
  seed?: number;
}

/** Page du tournoi final, après les ligues. */
const FINAL_PAGE = LEAGUES.length;
const ENDLESS_PAGE = FINAL_PAGE + 1;
const strength = (i: Insect) => STAT_KEYS.reduce((n, k) => n + effectiveStats(i, FAMILIES[i.family])[k], 0);

export class ArenaScene extends Phaser.Scene {
  private pick = 0;
  /** Ligue affichée (null : la plus haute ouverte) ; gardée d'un match à l'autre. */
  private page: number | null = null;
  /** Combat de champion en préparation : on choisit son équipe. */
  private squad: { kind: 'champion' | 'final' | 'endless'; ids: string[] } | null = null;
  private layer: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('Arena');
  }

  create(): void {
    this.layer = null;
    this.squad = null;
    topBar(this, 'Arena');
    this.draw();
  }

  private candidates(): Insect[] {
    const s = getState(this);
    return s.insects.filter((i) => i.alive && stage(i, FAMILIES[i.family]) === 'adulte');
  }

  private draw(offset = 0): void {
    this.layer?.destroy();
    const c = this.add.container(0, 0);
    this.layer = c;
    if (this.squad) return this.drawSquad(c, offset);
    const s = getState(this);
    const page = Math.min(this.page ?? (endlessOpen(s) ? ENDLESS_PAGE : arenaOf(s).champions), ENDLESS_PAGE);
    const list = this.candidates();
    let y = TOP_BAR_HEIGHT + 14;
    const title = page === ENDLESS_PAGE ? ENDLESS.label : page === FINAL_PAGE ? FINAL.label : `Ligue ${page + 1} · ${LEAGUES[page].label}`;
    c.add(fitText(label(this, 16, y, title, { serif: true, size: 22 }), 250));
    const turn = (to: number) => () => {
      this.page = to;
      this.draw();
    };
    c.add(button(this, 300, y + 12, '<', turn(page - 1), { w: 46, disabled: page === 0, color: COLORS.panelLight, textColor: COLORS.text }));
    c.add(button(this, 352, y + 12, '>', turn(page + 1), { w: 46, disabled: page === ENDLESS_PAGE, color: COLORS.panelLight, textColor: COLORS.text }));
    y += 38;
    if (page === ENDLESS_PAGE) return this.drawEndless(c, y);
    if (!isOpen(s, page)) {
      const boss = LEAGUES[page - 1];
      c.add(panel(this, 12, y, GAME_WIDTH - 24, 96));
      c.add(label(this, 28, y + 18, `Fermé pour l'instant.\nBats ${boss.champion.name}, champion de la ligue ${page} · ${boss.label}, pour l'ouvrir.`, { size: 15, width: 334 }));
      return;
    }
    if (page === FINAL_PAGE) {
      y = this.drawChampion(c, y, 'final', page);
      scrollable(this, c, y, offset);
      return;
    }
    c.add(panel(this, 12, y, GAME_WIDTH - 24, 112));
    if (!list.length) {
      c.add(label(this, 28, y + 20, 'Aucun adulte pour concourir. Fais grandir tes larves !', { size: 15, width: 330 }));
      return;
    }
    this.pick = ((this.pick % list.length) + list.length) % list.length;
    const me = list[this.pick];
    const check = canCompete(s, me.id);
    insectPicture(this, c, me, 64, y + 56, 76);
    c.add(label(this, 112, y + 10, `${me.name} ${me.sex === 'M' ? '♂' : '♀'}`, { size: 16, bold: true, width: 170 }));
    c.add(label(this, 112, y + 34, statLine(me), { size: 12, color: COLORS.muted, width: 170 }));
    c.add(label(this, 112, y + 70, `${check.ok ? `Santé ${Math.round(me.needs.sante)} · prêt !` : check.reason}\n${personalityLabel(me)}`, { size: 13, color: check.ok ? COLORS.accentText : COLORS.dangerText, width: 170 }));
    c.add(button(this, 312, y + 56, '‹ ›', () => {
      this.pick += 1;
      this.draw(c.y);
    }, { w: 84, color: COLORS.panelLight, textColor: COLORS.text }));
    y += 126;

    const section = (title: string, kind: 'race' | 'fight', foes: Opponent[]) => {
      const full = matchReward(s, kind, page);
      const again = Math.round(full * REMATCH);
      c.add(label(this, 16, y, `${title} · gain ${full} pièces (${again} si déjà battu)`, { size: 15, bold: true }));
      y += 28;
      foes.forEach((o, k) => {
        const foe = o.insect;
        const beaten = hasBeaten(s, page, foe.name);
        const reward = matchReward(s, kind, page, foe.name);
        c.add(panel(this, 12, y, GAME_WIDTH - 24, 74));
        insectPicture(this, c, foe, 48, y + 37, 58);
        c.add(fitText(label(this, 86, y + 10, `${beaten ? '✓ ' : ''}${foe.name} · ${kind === 'fight' ? STYLES[o.style].label.toLowerCase() : `niveau ${k + 1}`}`, { size: 14, bold: true, color: beaten ? COLORS.accentText : COLORS.text }), 188));
        c.add(label(this, 86, y + 34, statLine(foe), { size: 12, color: COLORS.muted, width: 190 }));
        c.add(button(this, 326, y + 37, kind === 'race' ? 'Courir' : 'Combattre', () => {
          const ok = canCompete(getState(this), me.id);
          if (!ok.ok) return toast(this, ok.reason, 760);
          if (kind === 'race') {
            const others = foes.filter((f) => f !== o).map((f) => f.insect);
            this.play('Race', { insectId: me.id, opponent: foe, others, league: page, reward } satisfies RaceMatch);
          } else this.play('Fight', { kind, team: [me.id], foes: [o], league: page, reward } satisfies FightMatch);
        }, { w: 92, fontSize: 14, disabled: !check.ok, target: kind === 'race' && k === 0 ? 'arena-courir' : undefined }));
        y += 80;
      });
      y += 6;
    };
    section('Courses', 'race', raceOpponents(s, page).map((insect) => ({ insect, style: 'equilibre', hp: 1 })));
    section('Combats', 'fight', fightOpponents(s, page));
    y = this.drawChampion(c, y, 'champion', page);
    scrollable(this, c, y, offset);
  }

  private play(scene: 'Race' | 'Fight', match: RaceMatch | FightMatch): void {
    // on revient sur la même ligue, sauf si une nouvelle vient de s'ouvrir
    this.page = scene === 'Fight' && 'kind' in match && match.kind !== 'fight' && match.kind !== 'endless' ? null : match.league;
    this.registry.set('match', match);
    this.scene.start(scene);
  }

  /** Le champion de la ligue (ou les cinq du tournoi final) et ce qu'il faut pour le défier. */
  private drawChampion(c: Phaser.GameObjects.Container, y: number, kind: 'champion' | 'final', page: number): number {
    const s = getState(this);
    const foes = kind === 'final' ? finalTeam() : championTeam(page);
    const boss = foes.at(-1)!;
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
    foes.forEach((o, k) => insectPicture(this, box, o.insect, GAME_WIDTH / 2 + (k - (foes.length - 1) / 2) * 66, yy + 34, o === boss ? 66 : 54));
    yy += 72;
    line(kind === 'final' ? 'Les cinq à la suite, sans repos, et bien mieux entraînés qu\'avant.' : `${STYLES[boss.style].label} : ${STYLES[boss.style].text}`, { size: 13 });
    line(rule.size === 1 ? 'Combat : un contre un.' : `Ton équipe : ${rule.size} insectes, d'au moins ${rule.families} familles.`, { size: 13 });
    line(`Gain : ${matchReward(s, kind, page)} pièces${beaten || kind === 'final' ? '' : ' et deux œufs'}`, { size: 13, bold: true, color: COLORS.accentText });
    if (!ready) line(`Gagne ${WINS_FOR_CHAMPION} épreuves de cette ligue pour le défier : ${leagueWins(s, page)} sur ${WINS_FOR_CHAMPION}.`, { size: 13, color: COLORS.muted });
    box.add(button(this, GAME_WIDTH / 2, yy + 30, 'Défier', () => {
      this.squad = { kind, ids: this.suggest(rule) };
      this.page = page;
      this.draw();
    }, { w: 200, disabled: !ready, color: COLORS.warm }));
    const h = yy + 66 - y;
    c.add([panel(this, 12, y, GAME_WIDTH - 24, h), box]);
    return y + h + 12;
  }

  private drawEndless(c: Phaser.GameObjects.Container, y: number): void {
    const s = getState(this);
    const open = endlessOpen(s);
    const best = arenaOf(s).best ?? 0;
    c.add(panel(this, 12, y, GAME_WIDTH - 24, open ? 236 : 86));
    if (!open) {
      c.add(label(this, 28, y + 18, 'Fermé pour l\'instant.\nGagne le tournoi final pour l\'ouvrir.', { size: 15, width: 334 }));
      return;
    }
    c.add(label(this, 28, y + 14, best ? `Ton record : ${best} adversaire${best > 1 ? 's' : ''}` : 'Pas encore de record', { serif: true, size: 20 }));
    const rule = teamRule('endless', ENDLESS_PAGE);
    c.add(label(this, 28, y + 48, [
      'Des adversaires de plus en plus forts, l\'un après l\'autre, jusqu\'à ce que ton équipe tombe. Entre deux, ton insecte reprend un peu de vie.',
      `Ton équipe : ${rule.size} insectes de ${rule.families} familles.`,
      'Personne n\'est blessé.',
    ].join('\n'), { size: 13, width: 334 }));
    c.add(label(this, 28, y + 148, `Gain : ${ENDLESS.reward} pièces par adversaire battu`, { size: 13, bold: true, color: COLORS.accentText }));
    c.add(button(this, GAME_WIDTH / 2, y + 200, 'Commencer', () => {
      this.squad = { kind: 'endless', ids: this.suggest(rule) };
      this.page = ENDLESS_PAGE;
      this.draw();
    }, { w: 200, color: COLORS.warm }));
  }

  /** Équipe proposée : les plus forts qui respectent la règle des familles. */
  private suggest(rule: { size: number; families: number }): string[] {
    const s = getState(this);
    const ready = this.candidates().filter((i) => canCompete(s, i.id).ok).sort((a, b) => strength(b) - strength(a));
    const team: Insect[] = [];
    for (const i of ready) {
      const families = new Set([...team, i].map((x) => x.family)).size;
      // il doit rester assez de places pour les familles qui manquent
      if (team.length < rule.size && rule.families - families <= rule.size - team.length - 1) team.push(i);
    }
    return team.reverse().map((i) => i.id);
  }

  private drawSquad(c: Phaser.GameObjects.Container, offset: number): void {
    const { kind, ids } = this.squad!;
    const s = getState(this);
    const page = this.page ?? arenaOf(s).champions;
    const rule = teamRule(kind, page);
    let y = TOP_BAR_HEIGHT + 14;
    c.add(label(this, 16, y, rule.size > 1 ? 'Ton équipe' : 'Ton insecte', { serif: true, size: 22 }));
    c.add(button(this, 322, y + 12, 'Retour', () => {
      this.squad = null;
      this.draw();
    }, { w: 104, color: COLORS.panelLight, textColor: COLORS.text }));
    y += 42;
    const check = checkTeam(s, ids, rule);
    c.add(label(this, 16, y, rule.size > 1 ? `Le n° 1 commence ; les autres entrent s'il tombe. ${check.ok ? 'Équipe prête !' : `${check.reason}.`}` : check.ok ? 'Prêt !' : `${check.reason}.`, { size: 14, width: 358, color: check.ok ? COLORS.mutedOnBg : COLORS.titleOnBg }));
    y += 44;
    c.add(button(this, GAME_WIDTH / 2, y + 24, 'Au combat !', () => {
      const now = getState(this);
      const ok = checkTeam(now, ids, rule);
      if (!ok.ok) return toast(this, ok.reason, 760);
      const seed = Math.floor(Math.random() * 1e9);
      this.play('Fight', kind === 'endless' ? { kind, team: ids, foes: [endlessFoe(0, seed)], league: page, reward: ENDLESS.reward, seed } : { kind, team: ids, foes: kind === 'final' ? finalTeam() : championTeam(page), league: page, reward: matchReward(now, kind, page) });
    }, { w: 220, h: 48, disabled: !check.ok, color: COLORS.warm }));
    y += 64;
    const list = this.candidates().sort((a, b) => strength(b) - strength(a));
    if (!list.length) c.add(label(this, 16, y, 'Aucun adulte pour concourir. Fais grandir tes larves !', { size: 15, width: 358 }));
    for (const i of list) {
      const rank = ids.indexOf(i.id);
      const can = canCompete(s, i.id);
      c.add(panel(this, 12, y, GAME_WIDTH - 24, 74, rank >= 0 ? COLORS.panelLight : COLORS.panel));
      insectPicture(this, c, i, 48, y + 37, 58);
      c.add(fitText(label(this, 86, y + 10, `${i.name} ${i.sex === 'M' ? '♂' : '♀'}`, { size: 14, bold: true }), 188));
      c.add(label(this, 86, y + 34, can.ok ? statLine(i) : can.reason, { size: 12, color: can.ok ? COLORS.muted : COLORS.dangerText, width: 190 }));
      c.add(button(this, 326, y + 37, rank >= 0 ? `N° ${rank + 1}` : 'Choisir', () => {
        if (rank >= 0) ids.splice(rank, 1);
        else {
          // équipe pleine : le nouveau prend la dernière place
          if (ids.length >= rule.size) ids.pop();
          ids.push(i.id);
        }
        this.draw(c.y);
      }, { w: 92, fontSize: 14, disabled: !can.ok, color: rank >= 0 ? COLORS.warm : COLORS.accent }));
      y += 80;
    }
    scrollable(this, c, y, offset);
  }
}
