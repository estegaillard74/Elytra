import { economyTick } from './economy';
import { eggIdsOf, processHatches } from './hatch';
import { advanceInsect, stage } from './lifecycle';
import { FAMILIES } from './families';
import { Rng } from './rng';
import { nextId, randomSpot } from './state';
import type { GameState } from './types';

/** Durée réelle d'un jour de jeu à vitesse ×1. */
export const DAY_MS = 120_000;
/** Hors ligne, 30 minutes réelles = 1 jour de jeu. */
export const OFFLINE_DAY_MS = 1_800_000;
export const OFFLINE_CAP_MS = 12 * 3600_000;
export const TEST_SPEED = 20;
/** Chaque adulte fait un déchet environ tous les deux jours. */
export const DROPPING_CHANCE = 0.5;
/** Le bocal n'accumule jamais plus de déchets que ça. */
export const MAX_DROPPINGS = 5;

function clone(s: GameState): GameState {
  return structuredClone(s);
}

/** Fait avancer la partie pendant qu'on joue. */
export function tickOnline(s: GameState, realMs: number, testMode: boolean): GameState {
  const out = clone(s);
  if (realMs <= 0) return out;
  const days = (realMs * out.speed * (testMode ? TEST_SPEED : 1)) / DAY_MS;
  const before = out.day;
  const eggs = eggIdsOf(out);
  out.day += days;
  const droppings = out.droppings.length;
  out.insects = out.insects.map((i) => advanceInsect(i, days, { offline: false, droppings }));
  const fullDays = Math.floor(out.day) - Math.floor(before);
  const rng = Rng.fromState(out.rngState);
  if (fullDays > 0) {
    const adults = out.insects.filter((i) => i.alive && stage(i, FAMILIES[i.family]) === 'adulte');
    for (let d = 0; d < fullDays; d++) {
      for (let k = 0; k < adults.length; k++) {
        if (out.droppings.length >= MAX_DROPPINGS) break;
        if (rng.chance(DROPPING_CHANCE)) out.droppings.push({ id: nextId(out, 'd'), ...randomSpot(rng) });
      }
    }
  }
  economyTick(out, days, rng);
  const hatched = processHatches(out, eggs, rng);
  hatched.rngState = rng.state;
  return hatched;
}

/** Applique le temps passé jeu fermé : rien ne meurt, aucun déchet. */
export function applyOffline(s: GameState, nowMs: number): { state: GameState; days: number } {
  const out = clone(s);
  const elapsed = Math.max(0, Math.min(nowMs - out.lastSeenMs, OFFLINE_CAP_MS));
  const days = elapsed / OFFLINE_DAY_MS;
  out.lastSeenMs = Math.max(out.lastSeenMs, nowMs);
  if (days > 0) {
    const eggs = eggIdsOf(out);
    out.day += days;
    const droppings = out.droppings.length;
    out.insects = out.insects.map((i) => advanceInsect(i, days, { offline: true, droppings }));
    const rng = Rng.fromState(out.rngState);
    economyTick(out, days, rng);
    const hatched = processHatches(out, eggs, rng);
    hatched.rngState = rng.state;
    return { state: hatched, days };
  }
  return { state: out, days };
}
