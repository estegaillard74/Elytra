import Phaser from 'phaser';
import { FAMILIES } from '../core/families';
import { canCompete, leagueOpponents, LEAGUE1 } from '../core/league';
import { stage } from '../core/lifecycle';
import { isNight } from '../core/daynight';
import type { Insect } from '../core/types';
import { COLORS, GAME_WIDTH, TOP_BAR_HEIGHT } from '../ui/layout';
import { getState } from '../ui/store';
import { button, insectPicture, label, panel, personalityLabel, statLine, toast, topBar } from '../ui/widgets';

export interface Match {
  kind: 'race' | 'fight';
  insectId: string;
  opponent: Insect;
  others: Insect[];
  bet: number;
  /** Course de nuit : les insectes de nuit sont avantagés, le gain est plus gros. */
  night?: boolean;
  reward?: number;
}

const BETS = [0, 10, 25, 50, 100];

export class ArenaScene extends Phaser.Scene {
  private pick = 0;
  private betIndex = 0;
  private layer: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('Arena');
  }

  create(): void {
    this.layer = null;
    topBar(this, 'Arena');
    this.draw();
  }

  private candidates(): Insect[] {
    const s = getState(this);
    return s.insects.filter((i) => i.alive && stage(i, FAMILIES[i.family]) === 'adulte');
  }

  private draw(): void {
    this.layer?.destroy();
    const c = this.add.container(0, 0);
    this.layer = c;
    const s = getState(this);
    const list = this.candidates();
    let y = TOP_BAR_HEIGHT + 14;
    c.add(label(this, 16, y, 'Ligue 1 · Bocal', { serif: true, size: 22 }));
    y += 38;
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
    c.add(button(this, 312, y + 30, '‹ ›', () => {
      this.pick += 1;
      this.draw();
    }, { w: 84, color: COLORS.panelLight, textColor: COLORS.text }));
    const bet = Math.min(BETS[this.betIndex], s.money);
    c.add(button(this, 312, y + 82, `Mise ${bet}`, () => {
      this.betIndex = (this.betIndex + 1) % BETS.length;
      this.draw();
    }, { w: 84, color: COLORS.warm, textColor: '#1C1208', fontSize: 14 }));
    y += 126;

    const league = leagueOpponents(s);
    const section = (title: string, reward: number, foes: Insect[], kind: 'race' | 'fight') => {
      c.add(label(this, 16, y, `${title} · gain ${reward} pièces, mise rendue ×2`, { size: 15, bold: true }));
      y += 28;
      foes.forEach((foe, k) => {
        c.add(panel(this, 12, y, GAME_WIDTH - 24, 74));
        insectPicture(this, c, foe, 48, y + 37, 58);
        c.add(label(this, 86, y + 10, `${foe.name} · niveau ${k + 1}`, { size: 14, bold: true }));
        c.add(label(this, 86, y + 34, statLine(foe), { size: 12, color: COLORS.muted, width: 200 }));
        c.add(button(this, 326, y + 37, kind === 'race' ? 'Courir' : 'Combattre', () => {
          const now = getState(this);
          const ok = canCompete(now, me.id);
          if (!ok.ok) return toast(this, ok.reason, 760);
          const night = kind === 'race' && isNight(now.day);
          const reward = kind === 'fight' ? LEAGUE1.fightReward : night ? LEAGUE1.nightRaceReward : LEAGUE1.raceReward;
          const match: Match = { kind, insectId: me.id, opponent: foe, others: foes.filter((f) => f !== foe), bet: Math.min(BETS[this.betIndex], now.money), night, reward };
          this.registry.set('match', match);
          this.scene.start(kind === 'race' ? 'Race' : 'Fight');
        }, { w: 92, fontSize: 14, disabled: !check.ok }));
        y += 80;
      });
      y += 6;
    };
    // la nuit, les courses deviennent des courses de nuit (gain plus gros, insectes de nuit avantagés)
    if (isNight(s.day)) section('☾ Courses de nuit', LEAGUE1.nightRaceReward, league.race, 'race');
    else section('Courses', LEAGUE1.raceReward, league.race, 'race');
    section('Combats', LEAGUE1.fightReward, league.fight, 'fight');
  }
}
