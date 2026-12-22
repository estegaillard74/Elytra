import type { Rng } from './rng';
import type { Stats } from './types';

export interface Racer {
  id: string;
  name: string;
  stats: Stats;
  isPlayer: boolean;
  /** Multiplicateur de vitesse (amis côte à côte…). 1 par défaut. */
  speedFactor?: number;
  /** Multiplicateur de la puissance du sprint (caractère fonceur). 1 par défaut. */
  sprintFactor?: number;
  /** Adversaire : chance de sprinter et puissance de son sprint (ligues supérieures). */
  ai?: { chance: number; power: number };
}

export interface RaceState {
  length: 100;
  /** Modificateur de chaque couloir : −0,1 (sable), 0 (herbe), +0,1 (pierre). */
  lanes: [number, number, number];
  /** Indexés comme le tableau des coureurs. */
  positions: number[];
  laneOf: number[];
  sprintGauge: number;
  sprintLeft: number;
  sprintUsed: boolean;
  sprintPower: number;
  /** Distance où chaque adversaire sprinte (null : jamais, ou déjà fait). */
  aiSprintAt: (number | null)[];
  aiSprintLeft: number[];
  time: number;
  finished: string[];
}

export const RACE_LENGTH = 100;
export const SPRINT_FILL_S = 3;
export const SPRINT_S = 2;
export const SPRINT_BONUS = 0.6;
const TIRED_AFTER_M = 60;
const TIRED_FACTOR = 0.85;
const TIRED_ENDURANCE = 40;
const AI_SPRINT_CHANCE = 0.6;
const AI_SPRINT_POWER = 0.6;
const AI_SPRINT_FROM_M = 50;

/** Tire les modificateurs des 3 couloirs (à montrer avant le départ). */
export function drawLanes(rng: Rng): [number, number, number] {
  const pool = [-0.1, 0, 0.1];
  const out: number[] = [];
  while (pool.length) out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
  return out as [number, number, number];
}

export function newRace(racers: Racer[], playerLane: 0 | 1 | 2, rng: Rng, lanes?: [number, number, number]): RaceState {
  const others = [0, 1, 2].filter((l) => l !== playerLane);
  let next = 0;
  return {
    length: 100,
    lanes: lanes ?? drawLanes(rng),
    positions: racers.map(() => 0),
    laneOf: racers.map((r) => (r.isPlayer ? playerLane : others[next++ % others.length])),
    sprintGauge: 0,
    sprintLeft: 0,
    sprintUsed: false,
    sprintPower: 0,
    aiSprintAt: racers.map((r) =>
      !r.isPlayer && rng.chance(r.ai?.chance ?? AI_SPRINT_CHANCE) ? AI_SPRINT_FROM_M + rng.int(0, 40) : null,
    ),
    aiSprintLeft: racers.map(() => 0),
    time: 0,
    finished: [],
  };
}

export function baseSpeed(stats: Stats, laneMod: number): number {
  return (4 + stats.vitesse / 20) * (1 + laneMod);
}

export function stepRace(r: RaceState, racers: Racer[], dt: number, _rng: Rng): RaceState {
  const out: RaceState = {
    ...r,
    positions: [...r.positions],
    aiSprintAt: [...r.aiSprintAt],
    aiSprintLeft: [...r.aiSprintLeft],
    finished: [...r.finished],
  };
  out.time += dt;
  if (!out.sprintUsed) out.sprintGauge = Math.min(1, out.sprintGauge + dt / SPRINT_FILL_S);
  racers.forEach((racer, i) => {
    if (out.finished.includes(racer.id)) return;
    let speed = baseSpeed(racer.stats, out.lanes[out.laneOf[i]]) * (racer.speedFactor ?? 1);
    if (out.positions[i] > TIRED_AFTER_M && racer.stats.endurance < TIRED_ENDURANCE) speed *= TIRED_FACTOR;
    if (racer.isPlayer) {
      if (out.sprintLeft > 0) speed *= 1 + SPRINT_BONUS * out.sprintPower * (racer.sprintFactor ?? 1);
    } else {
      const at = out.aiSprintAt[i];
      if (at !== null && out.positions[i] >= at) {
        out.aiSprintAt[i] = null;
        out.aiSprintLeft[i] = SPRINT_S;
      }
      if (out.aiSprintLeft[i] > 0) {
        speed *= 1 + SPRINT_BONUS * (racer.ai?.power ?? AI_SPRINT_POWER) * (racer.sprintFactor ?? 1);
        out.aiSprintLeft[i] = Math.max(0, out.aiSprintLeft[i] - dt);
      }
    }
    out.positions[i] = Math.min(RACE_LENGTH, out.positions[i] + speed * dt);
    if (out.positions[i] >= RACE_LENGTH) out.finished.push(racer.id);
  });
  if (out.sprintLeft > 0) out.sprintLeft = Math.max(0, out.sprintLeft - dt);
  return out;
}

export function triggerSprint(r: RaceState): RaceState {
  if (r.sprintUsed) return r;
  return { ...r, sprintUsed: true, sprintPower: r.sprintGauge, sprintLeft: SPRINT_S };
}
