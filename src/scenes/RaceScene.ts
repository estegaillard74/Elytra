import Phaser from 'phaser';
import { FAMILIES } from '../core/families';
import { raceSprintBonus } from '../core/powers';
import { applyRaceResult, LEAGUES, markCompeted, recordWin } from '../core/league';
import { effectiveStats } from '../core/lifecycle';
import { drawLanes, newRace, stepRace, triggerSprint, type RaceState, type Racer } from '../core/race';
import { Rng } from '../core/rng';
import { CHEER_SPEED, friendsOf, hasFriendNearby } from '../core/affinity';
import { personalityOf, sprintFactor } from '../core/personality';
import type { Insect } from '../core/types';
import { ensureInsectTexture, insectImage } from '../render/textures';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../ui/layout';
import { act, getState, isTestMode } from '../ui/store';
import { playCue } from '../ui/sound';
import { setTarget } from '../ui/targets';
import { blurredBackdrop, button, label, board, toast } from '../ui/widgets';
import type { RaceMatch } from './ArenaScene';
import { championHint } from './FightScene';

const START_Y = GAME_HEIGHT - 154; // 690 sur un écran de 844
const FINISH_Y = 150;
const LANE_X = [80, 195, 310];
const LANE_W = 108;
const TERRAIN: Record<string, { name: string; color: number }> = {
  '-0.1': { name: 'Sable −10 %', color: 0x8a7446 },
  '0': { name: 'Herbe', color: 0x3f6a2c },
  '0.1': { name: 'Pierre +10 %', color: 0x5c615c },
};

export class RaceScene extends Phaser.Scene {
  private match!: RaceMatch;
  private racers: Racer[] = [];
  private insects: Insect[] = [];
  private race: RaceState | null = null;
  private lanes: [number, number, number] = [0, 0, 0];
  private rng = new Rng(1);
  private sprites: (Phaser.GameObjects.Image | null)[] = [];
  private ui: Phaser.GameObjects.Container | null = null;
  private gaugeGfx: Phaser.GameObjects.Graphics | null = null;
  private done = false;

  constructor() {
    super('Race');
  }

  create(): void {
    this.match = this.registry.get('match') as RaceMatch;
    blurredBackdrop(this);
    const s = getState(this);
    const me = s.insects.find((i) => i.id === this.match.insectId);
    if (!me) return void this.scene.start('Arena');
    this.insects = [me, this.match.opponent, ...this.match.others.slice(0, 1)];
    this.racers = this.insects.map((i, k) => ({
      id: i.id,
      name: i.name,
      stats: effectiveStats(i, FAMILIES[i.family]),
      isPlayer: k === 0,
      speedFactor: (k === 0 && hasFriendNearby(s, i) ? CHEER_SPEED : 1),
      sprintFactor: sprintFactor(personalityOf(i)) * raceSprintBonus(i),
      ai: LEAGUES[this.match.league].ai,
    }));
    this.rng = new Rng((Date.now() ^ 0x5bd1e995) >>> 0);
    this.lanes = drawLanes(this.rng);
    this.race = null;
    this.done = false;
    this.sprites = this.insects.map(() => null);
    this.ui = null;
    this.drawTrack();
    this.insects.forEach((insect, k) => {
      ensureInsectTexture(this, FAMILIES[insect.family], insect.genome, 'adulte', 64).then((key) => {
        if (!this.sys.isActive()) return;
        const img = insectImage(this, LANE_X[k], START_Y, key).setDepth(10);
        this.sprites[k] = img;
        this.placeSprites();
      });
    });
    this.chooseLane();
  }

  private drawTrack(): void {
    const g = this.add.graphics();
    this.lanes.forEach((mod, k) => {
      const t = TERRAIN[String(mod)];
      g.fillStyle(t.color, 1);
      g.fillRect(LANE_X[k] - LANE_W / 2, FINISH_Y - 30, LANE_W, START_Y - FINISH_Y + 70);
      label(this, LANE_X[k], FINISH_Y - 46, t.name, { size: 14, bold: true }).setOrigin(0.5);
    });
    g.lineStyle(4, 0xffffff, 0.9).lineBetween(16, FINISH_Y, GAME_WIDTH - 16, FINISH_Y);
    g.lineStyle(2, 0xffffff, 0.5).lineBetween(16, START_Y + 30, GAME_WIDTH - 16, START_Y + 30);
    label(this, 16, 14, `Course · ${this.match.opponent.name}`, { serif: true, size: 22, color: '#FFFFFF' }).setShadow(0, 2, '#1F3B14', 0);
    label(this, 16, 46, `Gain : ${this.match.reward} pièces`, { size: 14, color: '#F4EBD0' });
  }

  /** Avant le départ : on voit les terrains et on choisit son couloir ; les adversaires prennent les autres. */
  private placeSprites(): void {
    if (!this.race) {
      this.sprites.forEach((sp, k) => sp?.setPosition(LANE_X[k], START_Y).setAlpha(k === 0 ? 1 : 0.35));
      return;
    }
    this.sprites.forEach((sp, k) => {
      if (!sp || !this.race) return;
      const lane = this.race.laneOf[k];
      sp.setAlpha(1).setPosition(LANE_X[lane], START_Y - ((START_Y - FINISH_Y) * this.race.positions[k]) / 100);
    });
  }

  private chooseLane(): void {
    const c = this.add.container(0, 0).setDepth(50);
    this.ui = c;
    const st = getState(this);
    const friend = hasFriendNearby(st, this.insects[0]) ? friendsOf(st, this.insects[0])[0] : undefined;
    c.add(label(this, 16, 68, `Choisis ton couloir : le terrain change la vitesse.${friend ? `\n${friend.insect.name} l'encourage : +5 % de vitesse !` : ''}`, { size: 14, width: 360, color: '#FFFFFF' }));
    [0, 1, 2].forEach((lane) => {
      c.add(button(this, LANE_X[lane], START_Y + 66, 'Ici', () => this.start(lane as 0 | 1 | 2), { w: 96, target: this.lanes[lane] === Math.max(...this.lanes) ? 'race-couloir' : undefined }));
    });
  }

  private start(lane: 0 | 1 | 2): void {
    this.ui?.destroy();
    act(this, (x) => markCompeted(x, this.match.insectId), () => {});
    playCue('depart');
    this.race = newRace(this.racers, lane, this.rng, this.lanes);
    this.placeSprites();
    const c = this.add.container(0, 0).setDepth(50);
    this.ui = c;
    c.add(button(this, GAME_WIDTH / 2, START_Y + 66, 'SPRINT', () => {
      if (this.race && !this.race.sprintUsed) {
        this.race = triggerSprint(this.race);
        playCue('sprint');
        setTarget(this, 'race-sprint', null);
        toast(this, `Sprint à ${Math.round(this.race.sprintPower * 100)} % !`, 400);
      }
    }, { w: 200, h: 52, color: COLORS.warm, textColor: '#1C1208', fontSize: 20, target: 'race-sprint' }));
    this.gaugeGfx = this.add.graphics().setDepth(51);
  }

  update(_t: number, delta: number): void {
    if (!this.race || this.done) return;
    const dt = Math.min(0.1, delta / 1000) * (isTestMode() ? 3 : 1);
    this.race = stepRace(this.race, this.racers, dt, this.rng);
    this.placeSprites();
    const g = this.gaugeGfx;
    if (g) {
      g.clear();
      const x = GAME_WIDTH / 2 - 100;
      const value = this.race.sprintUsed ? this.race.sprintLeft / 2 : this.race.sprintGauge;
      g.fillStyle(0x000000, 0.5).fillRoundedRect(x, START_Y + 112, 200, 10, 5);
      if (value > 0) g.fillStyle(this.race.sprintUsed ? COLORS.accent : COLORS.faim, 1).fillRoundedRect(x, START_Y + 112, Math.max(10, 200 * value), 10, 5);
    }
    if (this.race.finished.includes(this.racers[0].id) || this.race.finished.length === this.racers.length || this.race.time > 60) this.finish();
  }

  private finish(): void {
    if (!this.race) return;
    this.done = true;
    this.gaugeGfx?.destroy();
    const place = this.race.finished.indexOf(this.racers[0].id) + 1 || this.racers.length;
    const won = place === 1;
    act(this, (s) => {
      const after = applyRaceResult(s, this.match.insectId, won, this.match.reward);
      return won ? recordWin(after, 'race', this.match.league, this.match.opponent.name) : after;
    }, (m) => toast(this, m));
    if (!won) playCue('defaite');
    this.ui?.destroy();
    const c = this.add.container(0, 0).setDepth(100);
    c.add(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.5).setInteractive());
    c.add(board(this, 30, 300, GAME_WIDTH - 60, 240));
    c.add(label(this, 50, 320, won ? 'Victoire !' : `${place}ᵉ place`, { serif: true, size: 28, color: won ? COLORS.warmText : COLORS.text }));
    const lines = won
      ? [`+${this.match.reward} pièces`, 'Un trophée de plus !', ...championHint(getState(this), this.match.league)]
      : ['Pas cette fois.', 'Entraîne sa vitesse et son endurance.'];
    c.add(label(this, 50, 370, lines.join('\n'), { size: 16, width: 290 }));
    c.add(button(this, GAME_WIDTH / 2, 500, 'Retour à l\'arène', () => this.scene.start('Arena'), { w: 220, target: 'race-retour' }));
  }
}
