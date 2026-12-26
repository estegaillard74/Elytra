import { recordInsect } from './codex';
import { buy, claimGift, salePrice, sell } from './economy';
import { FAMILIES } from './families';
import { breed, canBreed, speciesName } from './genetics';
import { affinity, INSEPARABLE, INSEPARABLE_BABY_BONUS } from './affinity';
import { makeTrophy } from './garden';
import { comfortOf, enclosureOf, inEnclosure, TWINS_CHANCE, TWINS_COMFORT } from './enclosure';
import { feed, stage, train } from './lifecycle';
import { Rng } from './rng';
import { hasPower, withPowerIn } from './powers';
import { makeRandomInsect, nextId } from './state';
import type { DrillScore } from './training';
import { STAT_KEYS, type FamilyId, type FoodId, type GameState, type Insect, type Offer, type StatKey } from './types';

const HUNGRY_BELOW = 70;
const NAME_MAX = 16;
const COUPLE_COST = 240;
const CLEAN_BONUS = 3;
export const LOUP_TWINS_CHANCE = 0.5;
export const LUCKY_MUTATION = 0.1;

function clone(s: GameState): GameState {
  return structuredClone(s);
}

function find(s: GameState, id: string): Insect {
  const insect = s.insects.find((i) => i.id === id);
  if (!insect) throw new Error('Insecte introuvable');
  return insect;
}

function withRng<T>(s: GameState, f: (rng: Rng) => T): T {
  const rng = Rng.fromState(s.rngState);
  const result = f(rng);
  s.rngState = rng.state;
  return result;
}

function recordArrivals(s: GameState, before: Set<string>): GameState {
  for (const insect of s.insects) {
    if (before.has(insect.id) || stage(insect, FAMILIES[insect.family]) === 'oeuf') continue;
    s.codex = recordInsect(s.codex, insect, FAMILIES[insect.family]).codex;
  }
  return s;
}

export function placeFood(s: GameState, food: FoodId, x: number, y: number, enclosureId?: string): GameState {
  if ((s.inventory[food] ?? 0) < 1) throw new Error(`Plus de ${food}`);
  const out = clone(s);
  out.inventory[food] -= 1;
  out.foods.push({ id: nextId(out, 'f'), food, x, y, enclosureId: enclosureId ?? out.enclosures[0].id });
  return out;
}

/** Ramasse une nourriture posée (trop de nourriture, ou mauvais enclos) : elle retourne dans la réserve. */
export function pickUpFood(s: GameState, id: string): GameState {
  const out = clone(s);
  const index = out.foods.findIndex((f) => f.id === id);
  if (index < 0) return out;
  const [food] = out.foods.splice(index, 1);
  out.inventory[food.food] = (out.inventory[food.food] ?? 0) + 1;
  return out;
}

/** Chaque insecte affamé (faim < 70) mange une nourriture de sa famille posée dans l'habitat. */
export function eatNearbyFood(s: GameState): GameState {
  const out = clone(s);
  let changed = false;
  out.insects = out.insects.map((insect) => {
    if (!insect.alive || insect.awayUntilMs || insect.needs.faim >= HUNGRY_BELOW) return insect;
    if (stage(insect, FAMILIES[insect.family]) === 'oeuf') return insect;
    const foods = FAMILIES[insect.family].foods;
    const home = enclosureOf(out, insect).id;
    const index = out.foods.findIndex((f) => (foods.includes(f.food) || f.food === 'vitamine') && inEnclosure(out, f, home));
    if (index < 0) return insect;
    const [food] = out.foods.splice(index, 1);
    changed = true;
    return feed(insect, food.food);
  });
  return changed ? out : s;
}

/** Donner une nourriture du stock directement à un insecte (la vitamine surtout). */
export function feedInsect(s: GameState, id: string, food: FoodId): GameState {
  if ((s.inventory[food] ?? 0) < 1) throw new Error(`Plus de ${food}`);
  const out = clone(s);
  const fed = feed(find(out, id), food);
  out.insects = out.insects.map((i) => (i.id === id ? fed : i));
  out.inventory[food] -= 1;
  return out;
}

/** Nettoyer un déchet fait plaisir à tout le bocal : +3 de bien-être pour chaque insecte. */
export function cleanDropping(s: GameState, id: string): GameState {
  const out = clone(s);
  const dropping = out.droppings.find((d) => d.id === id);
  if (!dropping) return out;
  out.droppings = out.droppings.filter((d) => d.id !== id);
  const home = enclosureOf(out, dropping).id;
  for (const insect of out.insects) {
    if (!insect.alive || stage(insect, FAMILIES[insect.family]) === 'oeuf' || !inEnclosure(out, insect, home)) continue;
    insect.needs.bienEtre = Math.min(100, insect.needs.bienEtre + CLEAN_BONUS);
  }
  return out;
}

export function doBreed(s: GameState, motherId: string, fatherId: string): GameState {
  const out = clone(s);
  const a = find(out, motherId);
  const b = find(out, fatherId);
  const check = canBreed(a, b, out.day);
  if (!check.ok) throw new Error(check.reason);
  if (enclosureOf(out, a).id !== enclosureOf(out, b).id) throw new Error('Ils ne sont pas dans le même enclos');
  if (a.awayUntilMs || b.awayUntilMs) throw new Error('Il est en expédition');
  const inseparable = affinity(out, a.id, b.id) >= INSEPARABLE;
  const mother = a.sex === 'F' ? a : b;
  const father = a.sex === 'F' ? b : a;
  const home = enclosureOf(out, mother).id;
  const cozy = comfortOf(out, mother) >= TWINS_COMFORT;
  // l'araignée-loup porte ses petits : souvent deux œufs
  const twinsChance = hasPower(mother, 'portee') ? LOUP_TWINS_CHANCE : cozy ? TWINS_CHANCE : 0;
  // une coccinelle dans l'enclos porte bonheur : plus de mutations
  const lucky = withPowerIn(out, home, 'mutation').length > 0 ? LUCKY_MUTATION : 0;
  const eggs = withRng(out, (rng) => {
    const ctx = { rng, today: out.day, mutationChance: Math.min(0.5, out.mutationChance[mother.family] + lucky), newId: () => nextId(out, 'i') };
    const first = breed(mother, father, ctx).egg;
    // dans un enclos très confortable, parfois des jumeaux
    return rng.chance(twinsChance) ? [first, breed(mother, father, ctx).egg] : [first];
  });
  for (const egg of eggs) {
    // bébé de parents inséparables : un peu plus fort
    if (inseparable) for (const k of STAT_KEYS) egg.inherited[k] = Math.min(100, egg.inherited[k] + INSEPARABLE_BABY_BONUS);
    out.insects.push({ ...egg, enclosureId: home });
  }
  out.births += eggs.length;
  return out;
}

export function doTrain(s: GameState, id: string, stat: StatKey, score?: DrillScore): GameState {
  const out = clone(s);
  const trained = withRng(out, (rng) => train(find(out, id), stat, Math.floor(out.day), rng, score));
  out.insects = out.insects.map((i) => (i.id === id ? trained : i));
  return out;
}

export function rename(s: GameState, id: string, name: string): GameState {
  const clean = name.trim();
  if (clean.length < 1 || clean.length > NAME_MAX) throw new Error('Le nom doit faire de 1 à 16 caractères');
  const out = clone(s);
  find(out, id).name = clean;
  return out;
}

export function doBuy(s: GameState, itemOrOffer: string | Offer): GameState {
  const before = new Set(s.insects.map((i) => i.id));
  return recordArrivals(buy(s, itemOrOffer), before);
}

export function doClaimGift(s: GameState): GameState {
  const before = new Set(s.insects.map((i) => i.id));
  return recordArrivals(claimGift(s), before);
}

export function doSell(s: GameState, id: string): GameState {
  return rescueIfStuck(sell(s, id));
}

export function buryDead(s: GameState): GameState {
  const dead = s.insects.filter((i) => !i.alive);
  if (dead.length === 0) return s;
  const out = clone(s);
  // chacun entre dans la salle des trophées avec sa fiche
  out.trophyRoom ??= [];
  for (const insect of dead) {
    const t = makeTrophy(out, insect.id);
    if (t && stage(insect, FAMILIES[insect.family]) !== 'oeuf') out.trophyRoom.push(t);
  }
  out.insects = out.insects.filter((i) => i.alive);
  for (const insect of dead) {
    const family = FAMILIES[insect.family];
    out.codex.ancestors.push({ name: insect.name, family: family.id, species: speciesName(family, insect.genome), diedDay: Math.floor(out.day) });
  }
  return rescueIfStuck(out);
}

function hasCouple(s: GameState): boolean {
  const alive = s.insects.filter((i) => i.alive);
  return (Object.keys(FAMILIES) as FamilyId[]).some(
    (f) => alive.some((i) => i.family === f && i.sex === 'M') && alive.some((i) => i.family === f && i.sex === 'F'),
  );
}

/** Si plus aucun couple n'est possible et qu'on ne peut pas en racheter un, un couple de scarabées est offert. */
export function rescueIfStuck(s: GameState): GameState {
  if (hasCouple(s)) return s;
  const resale = s.insects.filter((i) => i.alive).reduce((n, i) => n + salePrice(i), 0);
  if (s.money + resale >= COUPLE_COST) return s;
  const out = clone(s);
  withRng(out, (rng) => {
    out.insects.push(makeRandomInsect(out, rng, 'scarabee', { sex: 'M' }));
    out.insects.push(makeRandomInsect(out, rng, 'scarabee', { sex: 'F' }));
  });
  return out;
}
