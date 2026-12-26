import type { Cue } from './cues';
import { FAMILIES } from './families';
import { LEAGUES, raceField } from './league';
import { effectiveStats } from './lifecycle';
import { personalityOf, sprintFactor } from './personality';
import { raceTalentLength, raceTalentOf } from './powers';
import { RACE_CARDS, RACE_SLOT_IDS, raceCardStats, type RaceBook } from './raceCards';
import { Rng } from './rng';
import { Track, TRACKS, type Item } from './track';
import type { GameState, Insect, RaceCardId, RaceHand, RaceTalentId, Stats } from './types';

/**
 * La course en direct, vue de dessus : cinq insectes sur un sentier plein d'obstacles.
 * Tout se calcule ici, sans dessin ; l'écran (scenes/RaceScene.ts) montre l'état et joue les événements.
 */

export interface RaceTalent {
  name: string;
  text: string;
  /** Durée (secondes) et accélération. Réglées pour que tous se valent à qualités égales. */
  time: number;
  boost: number;
}

export const RACE_TALENTS: Record<RaceTalentId, RaceTalent> = {
  charge: { name: 'Charge', text: 'Casse tout sur son passage', time: 1.7, boost: 0.31 },
  eclair: { name: 'Éclair', text: 'Trois accélérations de suite', time: 1.8, boost: 1.33 },
  toile: { name: 'Fil', text: 'S\'accroche au coureur de devant et le freine', time: 1.8, boost: 0.78 },
  dard: { name: 'Dard', text: 'Ralentit tous ceux qui sont autour', time: 1.3, boost: 0.24 },
  bond: { name: 'Bond', text: 'Saute par-dessus tout', time: 1.2, boost: 0.67 },
  jet: { name: 'Jet brûlant', text: 'File en brûlant ceux de derrière', time: 1.5, boost: 0.28 },
  collier: { name: 'Coup de collier', text: 'Une longue accélération', time: 2, boost: 0.36 },
};

export interface RacerSpec {
  id: string;
  name: string;
  insect: Insect;
  stats: Stats;
  talent: RaceTalentId;
  hand: RaceHand;
  levels: RaceBook['levels'];
  /** Multiplie la vitesse (ami qui encourage, niveau de la ligue). */
  pace: number;
  /** Adresse de la conduite automatique, de 0 à 1. */
  skill: number;
  /** Multiplie la force des accélérations (caractère fonceur). */
  punch: number;
  /** Multiplie la durée du talent (grand bond). */
  long: number;
}

export function makeRacer(insect: Insect, hand: RaceHand, levels: RaceBook['levels'], opts: { pace?: number; skill?: number } = {}): RacerSpec {
  const stats = effectiveStats(insect, FAMILIES[insect.family]);
  const plus = raceCardStats(hand, levels);
  for (const k of Object.keys(stats) as (keyof Stats)[]) stats[k] += plus[k];
  return {
    id: insect.id, name: insect.name, insect, stats, talent: raceTalentOf(insect), hand, levels,
    pace: opts.pace ?? 1, skill: opts.skill ?? AUTO_SKILL, punch: sprintFactor(personalityOf(insect)), long: raceTalentLength(insect),
  };
}

/** Adresse de ton insecte quand un essai le fait courir seul. */
export const AUTO_SKILL = 0.85;

/** Allure des adversaires, course après course (réglée avec des milliers de courses automatiques, voir tests/core/race.test.ts). */
const PACE = [
  [0.999, 0.994, 0.945],
  [0.912, 0.917, 1.004],
  [0.959, 0.975, 1.008],
  [1.004, 1.041, 0.952],
  [1.071, 1.006, 1.074],
];
const SKILL = [0.35, 0.5, 0.62, 0.75, 0.88];

/** La piste de la n-ième course d'une ligue, toujours la même. */
export function raceTrack(league: number, n: number): Track {
  return new Track(TRACKS[(league + n) % TRACKS.length], league * 10 + n + 1, 8200 + 300 * league);
}

/** Les quatre adversaires d'une course, avec de plus en plus de cartes. */
export function raceRivals(s: GameState, league: number, n: number): RacerSpec[] {
  const level = LEAGUES[league].cardLevel;
  const levels = Object.fromEntries(RACE_CARDS.map((c) => [c.id, level])) as RaceBook['levels'];
  const slots = RACE_SLOT_IDS.slice(0, Math.min(3, league + n));
  return raceField(s, league, n).map((insect, k) => {
    const hand: RaceHand = {};
    for (const slot of slots) hand[slot] = RACE_CARDS.filter((c) => c.slot === slot)[(league * 3 + n + k) % 4].id;
    return makeRacer(insect, hand, levels, { pace: PACE[league][n], skill: SKILL[league] });
  });
}

export type RaceTone = 'blanc' | 'rouge' | 'or' | 'bleu' | 'vert' | 'terre' | 'talent';

/** Ce que l'écran doit montrer ou faire entendre. */
export type RaceEvent =
  | { k: 'text'; who: Runner; text: string; tone: RaceTone; size: number }
  | { k: 'sparks'; d: number; u: number; n: number; tone: RaceTone; v: number }
  | { k: 'ring'; d: number; u: number; r: number; tone: RaceTone }
  | { k: 'shake'; v: number }
  | { k: 'sound'; cue: Cue };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Compte à rebours avant le départ, et moment où un toucher donne un départ parfait. */
export const COUNTDOWN = 3.2;
export const PERFECT_START = 0.45;
/** Départs : le joueur au milieu devant, les autres autour de lui. */
const GRID = [0, -84, 84, -42, 42];
/** Peloton groupé : on accélère ou freine un peu les adversaires selon leur écart avec le joueur. */
const PACK = { reach: 1600, most: 0.11 };
export const TIMERS = { cone: 1.15, tongue: 0.85, shot: 0.34 };

export class Runner {
  d: number;
  u: number;
  /** Où il veut aller. */
  aim: number;
  v = 0;
  vu = 0;
  /** Hauteur du saut, de 0 à 1, et temps restant en l'air. */
  z = 0;
  air = 0;
  airTime = 1;
  boost = 0;
  boostK = 0;
  stun = 0;
  /** Répit après un choc. */
  safe = 0;
  /** Prison du fourmilion. */
  stuck = 0;
  shoved = 0;
  gauge = 0.3;
  /** Talent en cours. */
  cast = 0;
  castTime = 1;
  thread: Runner | null = null;
  slowed = 0;
  /** Aspiration derrière un autre, de 0 à 1. */
  draft = 0;
  place: number;
  finish = 0;
  steps = 0;
  /** Carte en train de servir. */
  used: RaceCardId | null = null;
  usedT = 0;
  hits = 0;
  think = 0;
  wait = 1;
  last: Item | null = null;

  readonly spec: RacerSpec;
  readonly index: number;

  constructor(spec: RacerSpec, index: number) {
    this.spec = spec;
    this.index = index;
    this.d = index > 2 ? -58 : 0;
    this.u = this.aim = GRID[index];
    this.place = index + 1;
  }

  get talent(): RaceTalent {
    return RACE_TALENTS[this.spec.talent];
  }

  /** Niveau de cette carte s'il la porte, sinon 0. */
  card(id: RaceCardId): number {
    return Object.values(this.spec.hand).includes(id) ? (this.spec.levels[id] ?? 0) : 0;
  }

  /** L'endurance fait durer les accélérations et le talent. */
  get lasting(): number {
    return 0.72 + this.spec.stats.endurance / 200;
  }

  get charging(): boolean {
    return this.cast > 0 && this.spec.talent === 'charge';
  }
}

export class Race {
  readonly runners: Runner[];
  readonly me: Runner;
  events: RaceEvent[] = [];
  time = 0;
  countdown = COUNTDOWN;
  /** Moment du toucher avant le départ (temps qui restait). */
  private early: number | null = null;
  private beep = 4;
  private later: { at: number; run: () => void }[] = [];

  readonly track: Track;
  /** L'insecte du joueur court seul : pour les essais seulement, le jeu ne le propose pas. */
  auto: boolean;
  private readonly rng: Rng;

  constructor(track: Track, specs: RacerSpec[], rng: Rng, auto = false) {
    this.track = track;
    this.auto = auto;
    this.rng = rng;
    this.runners = specs.map((s, k) => new Runner(s, k));
    this.me = this.runners[0];
    for (const r of this.runners) r.wait = 0.5 + rng.next() * 1.5;
  }

  get started(): boolean {
    return this.countdown <= 0;
  }

  /** La course du joueur est finie. */
  get over(): boolean {
    return this.me.finish > 0;
  }

  setAuto(auto: boolean): void {
    this.auto = auto;
    this.me.aim = this.me.u;
  }

  /** Dirige l'insecte du joueur ; renvoie où il va vraiment (il reste sur la piste). */
  steer(u: number): number {
    const h = this.track.half(this.me.d) - 6;
    return (this.me.aim = clamp(u, -h, h));
  }

  /** Toucher pendant le compte à rebours : le dernier compte. */
  tapStart(): void {
    if (!this.started) this.early = this.countdown;
  }

  // ---------- Événements ----------

  private sound(cue: Cue, at = this.me.d): void {
    if (Math.abs(at - this.me.d) < 420) this.events.push({ k: 'sound', cue });
  }

  private say(who: Runner, text: string, tone: RaceTone, size = 18): void {
    this.events.push({ k: 'text', who, text, tone, size });
  }

  private sparks(d: number, u: number, n: number, tone: RaceTone, v = 120): void {
    this.events.push({ k: 'sparks', d, u, n, tone, v });
  }

  private shake(v: number): void {
    this.events.push({ k: 'shake', v });
  }

  /** Montre la carte qui sert. */
  private use(r: Runner, id: RaceCardId): void {
    if (r.usedT > 0 && r.used === id) return;
    r.used = id;
    r.usedT = 1.4;
  }

  // ---------- Talents, sauts et chocs ----------

  private push(r: Runner, time: number, k: number): void {
    r.boost = Math.max(r.boost, time * r.lasting);
    r.boostK = k * r.spec.punch;
  }

  private jump(r: Runner, time: number): void {
    r.air = r.airTime = time;
    r.stun = 0;
    if (r === this.me) this.sound('saut');
  }

  /** Lance le talent si la jauge est pleine. */
  cast(r: Runner): boolean {
    if (r.gauge < 1 || r.finish || r.stun > 0 || !this.started) return false;
    const again = r.card('encore');
    r.gauge = again ? 0.15 + 0.13 * again : 0;
    if (again) this.use(r, 'encore');
    r.castTime = r.cast = r.talent.time * r.lasting * r.spec.long;
    if (r === this.me) {
      this.sound('talent');
      this.shake(4);
    }
    this.say(r, `${r.talent.name} !`, 'talent', 25);
    this.events.push({ k: 'ring', d: r.d, u: r.u, r: 60, tone: 'or' });
    const others = this.runners.filter((v) => v !== r && !v.finish);
    if (r.spec.talent === 'bond') this.jump(r, r.castTime);
    if (r.spec.talent === 'toile') r.thread = others.filter((v) => v.d > r.d + 10 && v.d < r.d + 480).sort((a, b) => a.d - b.d)[0] ?? null;
    if (r.spec.talent === 'dard') {
      this.events.push({ k: 'ring', d: r.d, u: r.u, r: 200, tone: 'vert' });
      for (const v of others) if (Math.hypot(v.d - r.d, v.u - r.u) < 200) this.slow(v, 2.3, 'Piqué !');
    }
    if (r.spec.talent === 'jet') for (const v of others) if (v.d < r.d && v.d > r.d - 240 && Math.abs(v.u - r.u) < 70) this.slow(v, 2.3, 'Brûlé !');
    return true;
  }

  private slow(v: Runner, time: number, text: string): void {
    v.slowed = Math.max(v.slowed, time);
    this.say(v, text, 'vert', 16);
  }

  private hit(r: Runner, time: number, keep: number, text: string): void {
    const hard = r.card('teteDure');
    if (hard) {
      time *= 0.6 - 0.12 * hard;
      keep += (1 - keep) * (0.35 + 0.12 * hard);
      this.use(r, 'teteDure');
    }
    // plus il est fort, moins le choc le freine
    r.v *= clamp(keep + (r.spec.stats.force - 50) / 220, 0, 0.92);
    r.safe = time + 0.8;
    r.stun = Math.max(r.stun, time);
    r.boost = 0;
    r.hits++;
    if (r === this.me) {
      this.sound('coup');
      this.shake(9);
    }
    this.say(r, text, r === this.me ? 'rouge' : 'blanc');
  }

  private smash(o: Item): void {
    o.gone = true;
    this.sparks(o.d, o.u, 16, 'terre', 190);
    this.sound('touche', o.d);
  }

  // ---------- Conduite automatique ----------

  /** Note treize trajectoires et prend la meilleure. */
  private decide(r: Runner): void {
    const { track, rng } = this;
    const { items } = track;
    const { skill, stats } = r.spec;
    const h = track.half(r.d) - 16;
    const see = 250 + 60 * skill;
    const bend = track.curve(r.d + 90);
    const first = track.from(r.d);
    let best = 0;
    let least = Infinity;
    for (let i = 0; i <= 12; i++) {
      const u = -h + (2 * h * i) / 12;
      let cost = Math.abs(u - r.u) * 0.1 - u * bend * 45 * skill;
      for (let j = first; j < items.length && items[j].d < r.d + see; j++) {
        const o = items[j];
        const dd = o.d - r.d;
        const du = Math.abs(o.u - u);
        if (dd < -20 || o.gone || dd < du * 0.2) continue;
        const near = 1 - dd / (see + 40);
        if (o.k === 'roc' && du < o.r + 19 && !r.charging) cost += 60 * near;
        else if (o.k === 'brindille' && du < o.r + 8 && !r.charging) cost += (stats.force > 74 ? 8 : 30) * near;
        else if (o.k === 'pomme' && du < (o.state === 'pose' ? 38 : 48)) cost += 55 * near;
        else if (o.k === 'fourmilion' && du < o.r + 4) cost += 62 * near;
        else if (o.k === 'grenouille' && o.side * u > -30) cost += 26 * near * skill;
        else if (o.k === 'goutte' && du < 24 && r.gauge < 1) cost -= (r.card('gourmand') ? 9 : 6) * near;
        else if (o.k === 'elan' && du < 26) cost -= (r.card('glisse') ? 46 : 32) * near;
        else if (o.k === 'champi' && du < 26) cost -= (r.card('ressort') ? 42 : 24) * near;
      }
      if (!r.card('crampons')) for (const q of [40, 90, 150]) if (track.muddy(r.d + q, u)) cost += 13;
      for (const v of this.runners) {
        if (v === r || v.finish) continue;
        const dd = v.d - r.d;
        if (dd > 20 && dd < 60 && Math.abs(v.u - u) < 22) cost += 5;
        else if (dd >= 60 && dd < 150 && Math.abs(v.u - u) < 20) cost -= r.card('sillage') ? 16 : 5;
      }
      cost += rng.next() * 26 * (1 - skill);
      if (cost < least) {
        least = cost;
        best = u;
      }
    }
    r.aim = best;
  }

  private drive(r: Runner, dt: number): void {
    const { skill } = r.spec;
    r.think -= dt;
    if (r.think <= 0) {
      r.think = 0.34 - 0.24 * skill;
      this.decide(r);
    }
    if (r.gauge < 1) return;
    r.wait -= dt;
    // le premier attend un peu d'avoir quelqu'un devant pour lancer son fil
    if (r.wait <= 0 && r.air <= 0 && (r.spec.talent !== 'toile' || r.place > 1 || r.wait < -2.5) && this.cast(r)) r.wait = 0.2 + this.rng.next() * (2.2 - 2 * skill);
  }

  // ---------- Une fraction de seconde de course (1/30 au plus) ----------

  step(dt: number): void {
    if (!this.started) return this.count(dt);
    this.time += dt;
    this.rank();
    for (const r of this.runners) this.move(r, dt);
    this.collide(dt);
    this.dangers(dt);
  }

  private count(dt: number): void {
    this.countdown -= dt;
    const top = Math.ceil(this.countdown);
    if (top !== this.beep && top > 0 && top < 4) {
      this.beep = top;
      this.sound('bip');
    }
    if (this.countdown > 0) return;
    this.sound('partez');
    for (const r of this.runners) {
      const good = r === this.me && !this.auto ? this.early !== null && this.early < PERFECT_START : this.rng.chance(0.35 + 0.4 * r.spec.skill);
      r.v = 60;
      if (good) this.push(r, 1, 0.4);
      const rocket = r.card('fusee');
      if (rocket) {
        this.push(r, 1.1 + 0.3 * rocket, 0.42 + 0.1 * rocket);
        this.use(r, 'fusee');
      }
      if (good && r === this.me) this.say(r, 'Départ parfait !', 'or', 24);
    }
  }

  private rank(): void {
    const order = [...this.runners].sort((a, b) => (a.finish && b.finish ? a.finish - b.finish || b.d - a.d : a.finish ? -1 : b.finish ? 1 : b.d - a.d));
    order.forEach((r, i) => {
      if (r === this.me && !r.finish && this.time > 1.5 && i + 1 < r.place) this.sound('depasse');
      r.place = i + 1;
    });
  }

  private timers(r: Runner, dt: number): void {
    const air = r.air;
    for (const k of ['air', 'boost', 'stun', 'cast', 'slowed', 'shoved', 'stuck', 'safe', 'usedT'] as const) r[k] = Math.max(0, r[k] - dt);
    if (air > 0 && !r.air) {
      if (r === this.me) this.sound('poser');
      this.sparks(r.d, r.u, 8, 'terre', 80);
    }
    r.z = r.air > 0 ? Math.sin(Math.PI * (1 - r.air / r.airTime)) : 0;
  }

  private pace(r: Runner, dt: number): number {
    const { track } = this;
    const ground = r.air <= 0;
    let m = 1;
    if (r.boost > 0) m += r.boostK;
    if (r.cast > 0) {
      const p = 1 - r.cast / r.castTime;
      const k = r.spec.talent === 'eclair' ? Math.max(0, Math.sin(p * Math.PI * 6)) : r.spec.talent === 'toile' && !r.thread ? 0.75 : 1;
      m += r.talent.boost * k * r.spec.punch;
    }
    if (r.slowed > 0) m *= 0.68;
    if (this.runners.some((v) => v.cast > 0 && v.thread === r)) m *= 0.68;
    if (ground && !r.charging && track.muddy(r.d, r.u)) {
      const grip = r.card('crampons');
      m *= grip ? 0.84 + 0.08 * grip : 0.56;
      if (grip) this.use(r, 'crampons');
      if (this.rng.chance(24 * dt)) this.sparks(r.d - 12, r.u, 1, 'terre', 60);
    }
    if (ground && Math.abs(r.u) > track.half(r.d) - 9) m *= 0.8;
    // aspiration derrière un autre
    const wind = r.card('sillage');
    const behind = ground && this.runners.some((v) => v !== r && v.d - r.d > 24 && v.d - r.d < 135 && Math.abs(v.u - r.u) < 24);
    r.draft = clamp(r.draft + (behind ? 1.6 : -1.1) * dt, 0, 1);
    if (r.draft > 0.3) {
      m += r.draft * (0.09 + 0.05 * wind);
      if (wind) this.use(r, 'sillage');
    }
    const revenge = r.card('revanche');
    if (revenge && r.place >= 4 && this.time > 4) {
      m += 0.05 + 0.035 * revenge;
      this.use(r, 'revanche');
    }
    const lead = r.card('echappee');
    if (lead && r.place === 1 && this.time > 4) {
      m += 0.03 + 0.02 * lead;
      this.use(r, 'echappee');
    }
    if (r.d > track.length * 0.72) {
      const breath = r.card('souffle');
      if (breath) {
        m += 0.06 + 0.04 * breath;
        this.use(r, 'souffle');
      } else m -= Math.max(0, 0.1 - r.spec.stats.endurance / 900); // la fatigue
    }
    if (r !== this.me) m += clamp((this.me.d - r.d) / PACK.reach, -PACK.most, PACK.most);
    return r.stuck > 0 ? 0 : r.stun > 0 ? 20 : (178 + r.spec.stats.vitesse * 0.62) * r.spec.pace * m;
  }

  private move(r: Runner, dt: number): void {
    const { track } = this;
    this.timers(r, dt);
    if (r.finish) {
      r.v = Math.max(r.v * (1 - 1.6 * dt), 45);
      r.d += r.v * dt;
      r.steps += r.v * dt;
      return;
    }
    if ((r !== this.me || this.auto) && r.stun <= 0) this.drive(r, dt);
    const goal = this.pace(r, dt);
    r.v += (goal - r.v) * Math.min(1, dt * (goal > r.v ? 3.2 : 4.5));
    // l'intérieur du virage est plus court
    r.d += r.v * dt * (1 + clamp(r.u * track.curve(r.d) * 0.7, -0.14, 0.14));
    r.steps += r.v * dt;
    const h = track.half(r.d) - 6;
    const most = (150 + r.spec.stats.agilite * 2.4) * (r.stun > 0 ? 0.15 : r.air > 0 ? 0.8 : 1);
    r.vu += (clamp((r.aim - r.u) * 9, -most, most) - r.vu) * Math.min(1, dt * 12);
    r.u = clamp(r.u + r.vu * dt, -h, h);
    r.gauge = Math.min(1, r.gauge + dt * 0.012);
    if (r.boost > 0 && this.rng.chance(30 * dt)) this.sparks(r.d - 24, r.u, 1, 'or', 40);
    this.meet(r, dt);
    if (r.d >= track.length) this.arrive(r);
  }

  private arrive(r: Runner): void {
    r.finish = this.time;
    if (r !== this.me) return;
    this.rank();
    if (r.place === 1) {
      const tones: RaceTone[] = ['or', 'rouge', 'vert', 'bleu'];
      for (let i = 0; i < 5; i++) this.sparks(r.d + i * 14 - 20, this.rng.next() * 180 - 90, 16, tones[i % 4], 240);
    }
  }

  /** Ce que rencontre un coureur : rosée, feuilles, champignons, cailloux… */
  private meet(r: Runner, dt: number): void {
    const { items } = this.track;
    for (let j = this.track.from(r.d); j < items.length && items[j].d < r.d + 90; j++) {
      const o = items[j];
      if (o.gone) continue;
      const dd = o.d - r.d;
      const du = o.u - r.u;
      const dist = Math.hypot(dd, du);
      if (o.k === 'goutte') {
        if (dist < 32) this.drink(r, o);
        continue;
      }
      if (r.air > 0) continue;
      const safe = r.safe > 0 && !r.charging;
      if (o.k === 'elan' && dist < 36 && r.last !== o) {
        r.last = o;
        const g = r.card('glisse');
        if (g) this.use(r, 'glisse');
        this.push(r, 0.95 + 0.25 * g, 0.5 + 0.08 * g);
        if (r === this.me) this.sound('sprint');
      } else if (o.k === 'champi' && dist < 38 && r.last !== o) {
        r.last = o;
        o.t = 0.3;
        const g = r.card('ressort');
        if (g) this.use(r, 'ressort');
        this.jump(r, 0.85 + 0.18 * g);
        this.push(r, 0.8 + 0.2 * g, 0.24 + 0.1 * g);
      } else if (o.k === 'roc' && !safe && dist < o.r + 13) {
        if (r.charging) this.smash(o);
        else {
          this.hit(r, 0.32, 0.3, 'Aïe !');
          const away = du > 0 ? -1 : 1;
          r.u += away * 10;
          r.aim = clamp(o.u + away * (o.r + 30), -100, 100);
        }
      } else if (o.k === 'brindille' && !safe && Math.abs(dd) < 13 && Math.abs(du) < o.r) {
        this.smash(o);
        if (r.charging) continue;
        if (r.spec.stats.force > 74) {
          r.v *= 0.88;
          this.say(r, 'Crac !', 'or', 17);
        } else this.hit(r, 0.2, 0.42, 'Crac !');
      } else if (o.k === 'pomme' && o.state === 'pose' && !safe && dist < 32) {
        this.smash(o);
        if (!r.charging) this.hit(r, 0.3, 0.35, 'Aïe !');
      } else if (o.k === 'fourmilion' && dist < o.r && !r.charging) this.sink(r, o, dist, du, dt);
    }
  }

  private drink(r: Runner, o: Item): void {
    o.gone = true;
    const g = r.card('gourmand');
    if (g) this.use(r, 'gourmand');
    const before = r.gauge;
    r.gauge = Math.min(1, r.gauge + 0.11 * (1 + 0.28 * g));
    this.sparks(o.d, o.u, 4, 'bleu', 70);
    if (r !== this.me) return;
    this.sound('goutte');
    if (before < 1 && r.gauge >= 1 && !this.auto) this.say(r, 'Talent prêt !', 'talent', 20);
  }

  /** Le sable glisse vers le fourmilion ; au fond, il attrape un instant. */
  private sink(r: Runner, o: Item, dist: number, du: number, dt: number): void {
    r.u += (du / (dist || 1)) * 46 * dt;
    r.v *= Math.exp(-2.1 * dt);
    o.t = 0.4;
    if (dist > 19 || r.last === o) return;
    r.last = o;
    r.stuck = r.stun = 0.75;
    r.hits++;
    r.v = 0;
    if (r === this.me) {
      this.sound('gros');
      this.shake(10);
    }
    this.say(r, 'Attrapé !', r === this.me ? 'rouge' : 'blanc', 20);
    this.later.push({ at: this.time + 0.75, run: () => {
      this.push(r, 0.5, 0.5);
      this.jump(r, 0.5);
    } });
  }

  /** Deux coureurs qui se touchent : le plus fort garde sa place. */
  private collide(dt: number): void {
    const power = (r: Runner) => r.spec.stats.force * (1 + 0.35 * r.card('bourru')) * (r.charging ? 4 : 1);
    this.runners.forEach((a, i) => {
      for (const b of this.runners.slice(i + 1)) {
        if (a.finish || b.finish || a.air > 0 || b.air > 0) continue;
        const du = b.u - a.u;
        if (Math.abs(b.d - a.d) > 40 || Math.abs(du) > 30) continue;
        const fa = power(a);
        const fb = power(b);
        const s = du >= 0 ? 1 : -1;
        const p = (30 - Math.abs(du)) * Math.min(1, dt * 14);
        a.u -= (s * p * fb) / (fa + fb);
        b.u += (s * p * fa) / (fa + fb);
        if ((a.vu - b.vu) * s <= 70 && !a.charging && !b.charging) continue;
        const [win, lose, way] = fa >= fb ? [a, b, s] : [b, a, -s];
        if (lose.shoved > 0 || lose.charging) continue;
        const rough = win.card('bourru');
        lose.shoved = 0.5;
        lose.vu = way * 260;
        lose.aim = clamp(lose.u + way * 60, -110, 110);
        lose.v *= win.charging ? 0.5 : 0.8 - 0.05 * rough;
        if (rough) this.use(win, 'bourru');
        if (win !== this.me && lose !== this.me) continue;
        this.sound('touche');
        this.shake(4);
        this.say(lose, lose === this.me ? 'Bousculé !' : 'Poussé !', lose === this.me ? 'rouge' : 'or', 17);
      }
    });
  }

  private dangers(dt: number): void {
    for (const l of this.later.filter((x) => x.at <= this.time)) l.run();
    this.later = this.later.filter((x) => x.at > this.time);
    const racing = this.runners.filter((r) => !r.finish);
    for (const o of this.track.items) {
      if (o.gone) continue;
      if (o.k === 'champi' || o.k === 'fourmilion') o.t = Math.max(0, o.t - dt);
      else if (o.k === 'pomme') this.cone(o, racing, dt);
      else if (o.k === 'grenouille') this.frog(o, racing, dt);
    }
  }

  private cone(o: Item, racing: Runner[], dt: number): void {
    if (o.state === 'calme' && racing.some((r) => o.d > r.d && o.d - r.d < 270)) {
      o.state = 'vise';
      o.t = TIMERS.cone;
    }
    if (o.state !== 'vise') return;
    o.t -= dt;
    if (o.t > 0) return;
    o.state = 'pose';
    this.events.push({ k: 'ring', d: o.d, u: o.u, r: 60, tone: 'terre' });
    this.sparks(o.d, o.u, 14, 'terre', 170);
    this.sound('touche', o.d);
    for (const r of racing) if (r.air <= 0 && !r.charging && Math.hypot(r.d - o.d, r.u - o.u) < 46) this.hit(r, 0.6, 0.25, 'Écrasé !');
  }

  /** Celui que la langue a attrapé, s'il y en a un. */
  readonly caught = new Map<Item, Runner>();

  private frog(o: Item, racing: Runner[], dt: number): void {
    o.t = Math.max(0, o.t - dt);
    if (o.state === 'calme') {
      if (o.t <= 0 && racing.some((r) => o.d - r.d < 190 && o.d > r.d - 10)) {
        o.state = 'vise';
        o.t = TIMERS.tongue;
      }
    } else if (o.state === 'vise') {
      if (o.t > 0) return;
      o.state = 'tire';
      o.t = TIMERS.shot;
      this.sound('langue', o.d);
    } else {
      if (!this.caught.has(o)) {
        const r = racing.find((v) => v.air <= 0 && !v.charging && Math.abs(v.d - o.d) < 24 && o.side * v.u > -45);
        if (r) {
          this.caught.set(o, r);
          this.hit(r, 0.75, 0.05, 'Gluant !');
        }
      }
      const r = this.caught.get(o);
      if (r) r.aim = r.u += o.side * 90 * dt;
      if (o.t > 0) return;
      o.state = 'calme';
      o.t = 1.5;
      this.caught.delete(o);
    }
  }
}
