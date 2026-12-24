import Phaser from 'phaser';
import { doTrain } from '../core/actions';
import { FAMILIES } from '../core/families';
import { TRAINING_CAP } from '../core/lifecycle';
import { personalityOf, trainingBonus } from '../core/personality';
import { Rng } from '../core/rng';
import { DRILLS, drillScore } from '../core/training';
import { STAT_LABELS, type Insect, type StatKey } from '../core/types';
import { ensureInsectTexture, insectImage } from '../render/textures';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../ui/layout';
import { playCue } from '../ui/sound';
import { act, getState } from '../ui/store';
import { blurredBackdrop, button, label, board, toast } from '../ui/widgets';

export interface TrainRequest {
  insectId: string;
  stat: StatKey;
}

/** Terrain de jeu : tout ce qui bouge reste dedans. */
const FIELD = { x: 12, y: 112, w: GAME_WIDTH - 24, h: GAME_HEIGHT - 112 - 96 };
const MID_Y = FIELD.y + FIELD.h / 2;
const LEFT = FIELD.x + 30;
const RIGHT = FIELD.x + FIELD.w - 30;

interface Pad {
  down: boolean;
  x: number;
}

/** Un mini-jeu : il avance, réagit au doigt, se dessine, et dit à la fin quelle part a été réussie (0 à 1). */
interface Game {
  update(dt: number, pad: Pad): void;
  press?(): void;
  release?(): void;
  draw(g: Phaser.GameObjects.Graphics): void;
  /** Place de l'insecte. */
  spot(): { x: number; y: number };
  /** Petit texte sous le terrain. */
  status(): string;
  done(): boolean;
  success(): number;
}

const seconds = (t: number) => `${Math.max(0, Math.ceil(t))} s`;

/** Vitesse : des points défilent, il faut toucher quand ils passent dans le cercle. */
function rhythm(rng: Rng): Game {
  const HIT_X = LEFT + 70;
  const SPEED = 210;
  const PERFECT = 0.12;
  const NEAR = 0.22;
  const notes: { t: number; score: number | null }[] = [];
  for (let k = 0, t = 1.6; k < 10; k++, t += rng.pick([0.6, 0.75, 0.9])) notes.push({ t, score: null });
  let time = 0;
  let wrong = 0;
  let flash = 0;
  return {
    update(dt) {
      time += dt;
      flash = Math.max(0, flash - dt);
      for (const n of notes) if (n.score === null && time - n.t > NEAR) n.score = 0;
    },
    press() {
      const next = notes.filter((n) => n.score === null).sort((a, b) => Math.abs(a.t - time) - Math.abs(b.t - time))[0];
      const gap = next ? Math.abs(next.t - time) : 9;
      if (next && gap <= NEAR) {
        next.score = gap <= PERFECT ? 1 : 0.6;
        flash = 0.15;
        playCue('sprint');
      } else {
        // toucher sans arrêt ne sert à rien
        wrong += 0.3;
      }
    },
    draw(g) {
      g.lineStyle(6, 0xffffff, 0.35).lineBetween(LEFT, MID_Y, RIGHT, MID_Y);
      g.fillStyle(COLORS.accent, flash > 0 ? 0.9 : 0.35).fillCircle(HIT_X, MID_Y, 30);
      g.lineStyle(4, 0xffffff, 1).strokeCircle(HIT_X, MID_Y, 30);
      for (const n of notes) {
        const x = HIT_X + (n.t - time) * SPEED;
        if (x > RIGHT || x < LEFT || (n.score ?? 0) > 0) continue;
        g.fillStyle(n.score === 0 ? COLORS.danger : COLORS.faim, n.score === 0 ? 0.5 : 1).fillCircle(x, MID_Y, 14);
      }
    },
    spot: () => ({ x: GAME_WIDTH / 2, y: MID_Y + 110 - (flash > 0 ? 10 : 0) }),
    status: () => `${notes.filter((n) => (n.score ?? 0) > 0).length} sur ${notes.length}`,
    done: () => time > notes.at(-1)!.t + 0.5,
    success: () => Math.max(0, notes.reduce((n, x) => n + (x.score ?? 0), 0) - wrong) / notes.length,
  };
}

/** Force : la jauge monte tant qu'on appuie, il faut lâcher dans la zone verte. */
function push(rng: Rng): Game {
  const TRIES = 3;
  const ZONE = 0.17;
  const NEAR = 0.1;
  const scores: number[] = [];
  let power = 0;
  let held = false;
  let wait = 0;
  let zone = 0.5;
  let shift = 0;
  const nextZone = () => (zone = 0.5 + rng.next() * 0.3);
  nextZone();
  const result = (score: number) => {
    scores.push(score);
    shift += 10 + score * 40;
    held = false;
    wait = 0.7;
    playCue(score > 0 ? 'coup' : 'refus');
  };
  return {
    update(dt) {
      if (wait > 0) {
        wait -= dt;
        if (wait <= 0) {
          power = 0;
          nextZone();
        }
      } else if (held) {
        // de plus en plus vite à chaque essai
        power += dt * (0.55 + 0.12 * scores.length + power * 0.5);
        if (power >= 1) {
          power = 1;
          result(0);
        }
      }
    },
    press() {
      if (wait <= 0 && scores.length < TRIES) held = true;
    },
    release() {
      if (!held) return;
      const off = Math.max(zone - power, power - (zone + ZONE), 0);
      result(off === 0 ? 1 : off <= NEAR ? 0.5 : 0);
    },
    draw(g) {
      const x = RIGHT - 40;
      const top = FIELD.y + 40;
      const h = FIELD.h - 80;
      g.fillStyle(0x000000, 0.45).fillRoundedRect(x, top, 34, h, 10);
      g.fillStyle(COLORS.sante, 1).fillRect(x, top + h * (1 - zone - ZONE), 34, h * ZONE);
      g.fillStyle(COLORS.faim, 1).fillRect(x + 7, top + h * (1 - power), 20, h * power);
      g.lineStyle(3, 0xffffff, 1).strokeRoundedRect(x, top, 34, h, 10);
      const cx = LEFT + 100 + shift;
      g.fillStyle(0x6f6a60, 1).fillCircle(cx, MID_Y, 34);
      g.fillStyle(0x8c867a, 1).fillCircle(cx - 8, MID_Y - 10, 14);
    },
    spot: () => ({ x: LEFT + 34 + shift + (held ? 4 : 0), y: MID_Y }),
    status: () => `Essai ${Math.min(scores.length + 1, TRIES)} sur ${TRIES}`,
    done: () => scores.length >= TRIES && wait <= 0,
    success: () => scores.reduce((n, x) => n + x, 0) / TRIES,
  };
}

/** Endurance : monter et descendre pour rester dans une zone qui bouge. */
function hold(rng: Rng): Game {
  const TIME = 10;
  const HALF = 0.15;
  const WARMUP = 1.5;
  const phase = rng.next() * 6;
  let time = 0;
  let pos = 0.5;
  let speed = 0;
  let inside = 0;
  const center = () => 0.5 + 0.24 * Math.sin(time * 0.8 + phase) + 0.08 * Math.sin(time * 1.9);
  const at = (v: number) => FIELD.y + 40 + (FIELD.h - 80) * (1 - v);
  const good = () => Math.abs(pos - center()) <= HALF;
  return {
    update(dt, pad) {
      time += dt;
      speed = Phaser.Math.Clamp(speed + (pad.down ? 1.5 : -1.3) * dt, -0.55, 0.55);
      pos += speed * dt;
      if (pos < 0 || pos > 1) {
        pos = Phaser.Math.Clamp(pos, 0, 1);
        speed = 0;
      }
      if (time > WARMUP && good()) inside += dt;
    },
    draw(g) {
      const c = center();
      g.fillStyle(COLORS.sante, good() ? 0.75 : 0.4).fillRoundedRect(LEFT, at(c + HALF), RIGHT - LEFT, at(c - HALF) - at(c + HALF), 14);
      g.lineStyle(2, 0xffffff, 0.5).lineBetween(LEFT, at(pos), RIGHT, at(pos));
    },
    spot: () => ({ x: GAME_WIDTH / 2, y: at(pos) }),
    status: () => `Encore ${seconds(TIME - time)}`,
    done: () => time >= TIME,
    success: () => Math.min(1, inside / (TIME - WARMUP) / 0.95),
  };
}

/** Agilité : des cailloux tombent, on glisse le doigt pour passer entre eux. */
function dodge(rng: Rng): Game {
  const TIME = 10;
  const y = FIELD.y + FIELD.h - 56;
  const stones: { x: number; y: number; r: number; hit: boolean }[] = [];
  let time = 0;
  let next = 0.8;
  let x = GAME_WIDTH / 2;
  let hits = 0;
  let hurt = 0;
  return {
    update(dt, pad) {
      time += dt;
      hurt = Math.max(0, hurt - dt);
      if (pad.down) x += (Phaser.Math.Clamp(pad.x, LEFT, RIGHT) - x) * Math.min(1, dt * 14);
      next -= dt;
      if (next <= 0 && time < TIME - 1.4) {
        // un caillou sur deux vise l'insecte : rester sur place ne marche pas
        stones.push({ x: rng.chance(0.5) ? x : LEFT + rng.next() * (RIGHT - LEFT), y: FIELD.y + 20, r: rng.int(13, 21), hit: false });
        next = 0.62 - time * 0.02;
      }
      for (const s of stones) {
        s.y += dt * (250 + time * 12);
        if (!s.hit && Math.hypot(s.x - x, s.y - y) < s.r + 20) {
          s.hit = true;
          hits += 1;
          hurt = 0.3;
          playCue('touche');
        }
      }
    },
    draw(g) {
      for (const s of stones) {
        if (s.hit || s.y > FIELD.y + FIELD.h - s.r) continue;
        g.fillStyle(0x6f6a60, 1).fillCircle(s.x, s.y, s.r);
        g.fillStyle(0x9a9488, 1).fillCircle(s.x - s.r * 0.25, s.y - s.r * 0.3, s.r * 0.4);
      }
      if (hurt > 0) g.lineStyle(4, COLORS.danger, 1).strokeCircle(x, y, 34);
    },
    spot: () => ({ x, y }),
    status: () => `Touché ${hits} fois · encore ${seconds(TIME - time)}`,
    done: () => time >= TIME,
    success: () => Math.max(0, 1 - hits * 0.13),
  };
}

const GAMES: Record<StatKey, (rng: Rng) => Game> = { force: push, vitesse: rhythm, endurance: hold, agilite: dodge };

/** Le dressage : un mini-jeu de dix secondes par qualité. */
export class TrainScene extends Phaser.Scene {
  private request!: TrainRequest;
  private game_!: Game;
  private phase: 'pret' | 'jeu' | 'fini' = 'pret';
  private pad: Pad = { down: false, x: GAME_WIDTH / 2 };
  private art!: Phaser.GameObjects.Graphics;
  private status!: Phaser.GameObjects.Text;
  private sprite: Phaser.GameObjects.Image | null = null;

  constructor() {
    super('Train');
  }

  create(data: TrainRequest): void {
    this.request = data;
    blurredBackdrop(this);
    const me = this.insect();
    if (!me) return void this.scene.start('Habitat');
    this.phase = 'pret';
    this.pad = { down: false, x: GAME_WIDTH / 2 };
    this.sprite = null;
    this.game_ = GAMES[data.stat](new Rng((Date.now() ^ 0x1f83d9ab) >>> 0));
    const drill = DRILLS[data.stat];
    label(this, 16, 14, `${STAT_LABELS[data.stat]} · ${drill.title}`, { serif: true, size: 22, color: '#FFFFFF' }).setShadow(0, 2, '#1F3B14', 0);
    label(this, 16, 50, drill.rule, { size: 15, color: '#F4EBD0', width: 358 });
    const g = this.add.graphics();
    g.fillStyle(0x3b3022, 1).fillRoundedRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h, 20);
    g.lineStyle(3, 0x6b5235, 1).strokeRoundedRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h, 20);
    this.art = this.add.graphics().setDepth(2);
    this.status = label(this, GAME_WIDTH / 2, FIELD.y + FIELD.h + 14, '', { size: 16, bold: true, align: 'center' }).setOrigin(0.5, 0).setDepth(3);
    ensureInsectTexture(this, FAMILIES[me.family], me.genome, 'adulte', 64).then((key) => {
      if (!this.sys.isActive()) return;
      const { x, y } = this.game_.spot();
      this.sprite = insectImage(this, x, y, key).setDepth(4);
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.pad = { down: true, x: p.worldX };
      if (this.phase === 'jeu') this.game_.press?.();
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => (this.pad.x = p.worldX));
    const up = () => {
      this.pad.down = false;
      if (this.phase === 'jeu') this.game_.release?.();
    };
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', up);
    this.game_.draw(this.art);
    const ready = this.add.container(0, 0).setDepth(20);
    ready.add(button(this, 112, GAME_HEIGHT - 44, 'Retour', () => this.leave(), { w: 150, color: COLORS.panelLight, textColor: COLORS.text }));
    ready.add(button(this, 278, GAME_HEIGHT - 44, 'Commencer', () => {
      ready.destroy();
      this.pad.down = false;
      this.phase = 'jeu';
      playCue('depart');
    }, { w: 150, color: COLORS.warm }));
  }

  private insect(): Insect | undefined {
    return getState(this).insects.find((i) => i.id === this.request.insectId);
  }

  update(_t: number, delta: number): void {
    if (this.phase !== 'jeu') return;
    this.game_.update(Math.min(0.05, delta / 1000), this.pad);
    this.game_.draw(this.art.clear());
    const { x, y } = this.game_.spot();
    this.sprite?.setPosition(x, y);
    this.status.setText(this.game_.status());
    if (this.game_.done()) this.finish();
  }

  private finish(): void {
    this.phase = 'fini';
    this.status.setText('');
    const { stat, insectId } = this.request;
    const score = drillScore(this.game_.success());
    const before = this.insect()?.training[stat] ?? 0;
    act(this, (s) => doTrain(s, insectId, stat, score), (m) => toast(this, m));
    const me = this.insect()!;
    const gain = me.training[stat] - before;
    const c = this.add.container(0, 0).setDepth(100);
    c.add(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.5).setInteractive());
    const y0 = GAME_HEIGHT / 2 - 120;
    c.add(board(this, 30, y0, GAME_WIDTH - 60, 240));
    c.add(label(this, 50, y0 + 20, ['Raté…', 'Pas mal !', 'Parfait !'][score - 1], { serif: true, size: 28, color: score === 3 ? COLORS.warmText : COLORS.text }));
    const bonus = trainingBonus(personalityOf(me));
    const why = bonus > 0 ? '\nJoueur : un point de plus.' : bonus < 0 && score > 1 ? '\nParesseux : un point de moins.' : '';
    c.add(label(this, 50, y0 + 74, `${STAT_LABELS[stat]} +${gain} (${me.training[stat]} sur ${TRAINING_CAP})${why}`, { size: 16, width: 290 }));
    c.add(button(this, GAME_WIDTH / 2, y0 + 196, 'Continuer', () => this.leave(), { w: 200 }));
  }

  /** Retour à la fiche de l'insecte. */
  private leave(): void {
    this.registry.set('sheet', this.request.insectId);
    this.scene.start('Habitat');
  }
}
