import { anthillTick } from './anthill';
import { economyTick } from './economy';
import { eggIdsOf, processHatches } from './hatch';
import { affinityTick, FRIEND_COMFORT, hasFriendNearby } from './affinity';
import { comfortRate, comfortOf, enclosureOf, inEnclosure } from './enclosure';
import { coloniesTick, visitorsTick } from './garden';
import { advanceInsect, stage } from './lifecycle';
import { FAMILIES } from './families';
import { ordersTick } from './orders';
import { powerOf } from './powers';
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

/** Nombre de déchets dans l'enclos de l'insecte. */
function droppingsNear(s: GameState, insect: { enclosureId?: string }): number {
  const id = enclosureOf(s, insect).id;
  return s.droppings.filter((d) => inEnclosure(s, d, id)).length;
}

/** Baisse du bien-être selon l'enclos et la présence d'un ami. */
function comfortFor(s: GameState, insect: GameState['insects'][number]): number {
  return comfortRate(comfortOf(s, insect)) * (hasFriendNearby(s, insect) ? FRIEND_COMFORT : 1);
}

/** Ce qui vit autour des insectes : amitiés, colonies, visiteurs, clients. */
function worldTick(s: GameState, days: number, before: number, rng: Rng): void {
  affinityTick(s, days);
  coloniesTick(s, days);
  anthillTick(s, days);
  visitorsTick(s, Math.floor(s.day) - Math.floor(before), rng);
  ordersTick(s, Math.floor(s.day) - Math.floor(before), rng);
}

/** Mouches attrapées par une toile ou une fleur : 3 au plus par enclos. */
const MAX_FREE_FLIES = 3;
export const GOLD_SILK_COINS = 25;

/** Chaque jour : pouvoirs des espèces (roule-crotte, toiles, soie d'or, courtilière). */
export function dailyPowers(s: GameState, adults: GameState['insects'], rng: Rng): void {
  for (const insect of adults) {
    const home = enclosureOf(s, insect).id;
    const power = powerOf(insect);
    if (power === 'mangeCrottes') {
      // il mange jusqu'à 2 crottes de son enclos
      for (let k = 0; k < 2; k++) {
        const index = s.droppings.findIndex((d) => inEnclosure(s, d, home));
        if (index >= 0) s.droppings.splice(index, 1);
      }
    } else if (power === 'mouches') {
      const flies = s.foods.filter((f) => f.food === 'mouche' && inEnclosure(s, f, home)).length;
      if (flies < MAX_FREE_FLIES) s.foods.push({ id: nextId(s, 'f'), food: 'mouche', ...randomSpot(rng), enclosureId: home });
    } else if (power === 'soieOr') {
      s.money += GOLD_SILK_COINS;
    } else if (power === 'creuse' && rng.chance(0.4)) {
      s.money += rng.int(10, 30);
    }
  }
}

/** Fait avancer la partie pendant qu'on joue. */
export function tickOnline(s: GameState, realMs: number, testMode: boolean): GameState {
  const out = clone(s);
  if (realMs <= 0) return out;
  const days = (realMs * out.speed * (testMode ? TEST_SPEED : 1)) / DAY_MS;
  const before = out.day;
  const eggs = eggIdsOf(out);
  out.insects = out.insects.map((i) => advanceInsect(i, days, {
    // en expédition : on ne s'en occupe pas, il ne risque rien
    offline: !!i.awayUntilMs,
    droppings: droppingsNear(out, i),
    day: before,
    comfort: comfortFor(out, i),
  }));
  out.day += days;
  const fullDays = Math.floor(out.day) - Math.floor(before);
  const rng = Rng.fromState(out.rngState);
  if (fullDays > 0) {
    const adults = out.insects.filter((i) => i.alive && !i.awayUntilMs && stage(i, FAMILIES[i.family]) === 'adulte');
    for (let d = 0; d < fullDays; d++) {
      for (const adult of adults) {
        const home = enclosureOf(out, adult).id;
        if (out.droppings.filter((x) => inEnclosure(out, x, home)).length >= MAX_DROPPINGS) continue;
        if (rng.chance(DROPPING_CHANCE)) out.droppings.push({ id: nextId(out, 'd'), ...randomSpot(rng), enclosureId: home });
      }
      dailyPowers(out, adults, rng);
    }
  }
  economyTick(out, days, rng);
  worldTick(out, days, before, rng);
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
    out.insects = out.insects.map((i) => advanceInsect(i, days, {
      offline: true,
      droppings: droppingsNear(out, i),
      comfort: comfortFor(out, i),
    }));
    const before = out.day;
    out.day += days;
    const rng = Rng.fromState(out.rngState);
    economyTick(out, days, rng);
    worldTick(out, days, before, rng);
    const hatched = processHatches(out, eggs, rng);
    hatched.rngState = rng.state;
    return { state: hatched, days };
  }
  return { state: out, days };
}
