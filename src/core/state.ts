import { migrateAnthill } from './anthill';
import { CARDS, starterBook } from './cards';
import { RACE_CARDS, starterRaceBook } from './raceCards';
import { recordInsect } from './codex';
import { baseSpecies, FAMILIES, FAMILY_IDS } from './families';
import { newEnclosure } from './enclosure';
import { adultAgeDays, randomGenome, speciesName } from './genetics';
import { personalityFromId, randomPersonality } from './personality';
import { Rng } from './rng';
import type { Codex, FamilyId, GameState, Genome, Insect, Sex } from './types';

export const SAVE_KEY = 'elytra.save.v1';
export const BROKEN_KEY = 'elytra.save.broken';
export const START_MONEY = 500;

/** Zone de l'habitat où l'on pose nourriture et déchets (coordonnées de l'écran 390×844). */
export const HABITAT_AREA = { x: 40, y: 330, w: 310, h: 330 };

export type SaveStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function emptyCodex(): Codex {
  return {
    seen: Object.fromEntries(FAMILY_IDS.map((f) => [f, { species: [] as string[], alleles: [] as string[] }])) as Codex['seen'],
    ancestors: [],
  };
}

export function nextId(s: GameState, prefix: string): string {
  return `${prefix}${s.nextId++}`;
}

export function randomSpot(rng: Rng): { x: number; y: number } {
  return {
    x: HABITAT_AREA.x + rng.int(0, HABITAT_AREA.w),
    y: HABITAT_AREA.y + rng.int(0, HABITAT_AREA.h),
  };
}

/** Insecte neuf avec un génome au hasard et des stats autour de la base de sa famille. */
export function makeRandomInsect(
  s: GameState,
  rng: Rng,
  family: FamilyId,
  opts: { sex?: Sex; ageDays?: number; allowMutant?: boolean; statsHidden?: boolean; species?: string } = {},
): Insect {
  const fam = FAMILIES[family];
  const id = nextId(s, 'i');
  const genome = randomGenome(fam, rng, { allowMutant: opts.allowMutant, species: opts.species });
  // un insecte acheté ou offert est toujours adulte, même une espèce rare qui grandit lentement
  const ageDays = Math.max(opts.ageDays ?? 5, adultAgeDays(fam, genome) + 2);
  return {
    id,
    name: `${fam.label.slice(0, -1)} ${id.slice(1)}`,
    family,
    sex: opts.sex ?? (rng.chance(0.5) ? 'M' : 'F'),
    genome,
    inherited: {
      force: fam.baseStats.force + rng.int(-5, 5),
      vitesse: fam.baseStats.vitesse + rng.int(-5, 5),
      endurance: fam.baseStats.endurance + rng.int(-5, 5),
      agilite: fam.baseStats.agilite + rng.int(-5, 5),
    },
    training: { force: 0, vitesse: 0, endurance: 0, agilite: 0 },
    bornDay: s.day - ageDays,
    ageDays,
    needs: { faim: 80, bienEtre: 80, sante: 100 },
    statsHidden: opts.statsHidden ?? false,
    observedDays: 0,
    exceptional: false,
    restUntilDay: 0,
    lastTrainingDay: -1,
    trophies: 0,
    alive: true,
    personality: randomPersonality(rng),
  };
}

export function newGame(seed: number, nowMs: number): GameState {
  const s: GameState = {
    version: 1,
    seed,
    rngState: seed,
    day: 0,
    speed: 1,
    money: START_MONEY,
    insects: [],
    enclosures: [newEnclosure('e0', 'bocal')],
    foods: [],
    droppings: [],
    inventory: {},
    mutationChance: Object.fromEntries(FAMILY_IDS.map((f) => [f, 0.05])) as GameState['mutationChance'],
    births: 0,
    microscope: false,
    loupe: false,
    mantisGiftDone: false,
    vendor: null,
    codex: emptyCodex(),
    lastSeenMs: nowMs,
    nextId: 1,
    tutorial: { step: 'bienvenue' },
  };
  const rng = Rng.fromState(seed);
  s.insects.push(makeRandomInsect(s, rng, 'scarabee', { sex: 'M' }));
  s.insects.push(makeRandomInsect(s, rng, 'scarabee', { sex: 'F' }));
  // chacun commence avec une carte de combat ; les autres attendent dans l'écran de préparation
  s.cards = starterBook(s);
  s.raceCards = starterRaceBook(s);
  s.insects[0].cards = { t: 'furie' };
  s.insects[1].cards = { d: 'reflexe' };
  for (let k = 0; k < 2; k++) s.foods.push({ id: nextId(s, 'f'), food: 'pomme', ...randomSpot(rng) });
  for (const insect of s.insects) s.codex = recordInsect(s.codex, insect, FAMILIES[insect.family]).codex;
  s.rngState = rng.state;
  return s;
}

export function serialize(s: GameState): string {
  return JSON.stringify(s);
}

export function deserialize(json: string): GameState | null {
  try {
    const data = JSON.parse(json) as Partial<GameState> | null;
    if (!data || typeof data !== 'object' || data.version !== 1) return null;
    if (!Array.isArray(data.insects) || typeof data.day !== 'number' || typeof data.money !== 'number') return null;
    return migrate(data as GameState);
  } catch {
    return null;
  }
}

/** Complète une sauvegarde d'une version plus ancienne du jeu (enclos, caractères…). */
export function migrate(s: GameState): GameState {
  if (!Array.isArray(s.enclosures) || s.enclosures.length === 0) {
    const bocal = newEnclosure('e0', 'bocal');
    // la branche et l'écorce de l'ancienne boutique deviennent du décor du bocal
    for (const item of ['branche', 'ecorce']) {
      if ((s.inventory?.[item] ?? 0) > 0) {
        bocal.decor.push(item);
        delete s.inventory[item];
      }
    }
    s.enclosures = [bocal];
  }
  for (const insect of s.insects) {
    insect.personality ??= personalityFromId(insect.id);
  }
  // le bestiaire : chaque insecte reçoit son espèce (l'espèce de base pour les anciens)
  const withSpecies = (x: { family: FamilyId; genome: Genome }) => {
    if (!x.genome.espece) x.genome.espece = [baseSpecies(FAMILIES[x.family]), baseSpecies(FAMILIES[x.family])];
  };
  s.insects.forEach(withSpecies);
  s.trophyRoom?.forEach(withSpecies);
  s.vendor?.offers.forEach((o) => withSpecies(o.insect));
  s.vendor?.gift?.forEach(withSpecies);
  for (const f of FAMILY_IDS) {
    s.mutationChance[f] ??= 0.05;
    s.codex.seen[f] ??= { species: [], alleles: [] };
    // les anciens noms d'espèces (tirés des gènes) ne comptent plus
    const names = FAMILIES[f].species.map((x) => x.name);
    s.codex.seen[f].species = s.codex.seen[f].species.filter((n) => names.includes(n));
    s.codex.seen[f].alleles = s.codex.seen[f].alleles.filter((k) => !k.startsWith('espece:'));
  }
  for (const insect of s.insects) {
    const name = speciesName(FAMILIES[insect.family], insect.genome);
    if (insect.alive && insect.ageDays >= 1 && !s.codex.seen[insect.family].species.includes(name)) s.codex.seen[insect.family].species.push(name);
  }
  // les grillons à manger deviennent des vers de farine
  const renameFood = (bag: Record<string, number> | undefined) => {
    if (!bag || !bag.grillon) return;
    bag.ver = (bag.ver ?? 0) + bag.grillon;
    delete bag.grillon;
  };
  renameFood(s.inventory);
  renameFood(s.visits?.gifts);
  for (const food of s.foods) if ((food.food as string) === 'grillon') food.food = 'ver';
  migrateAnthill(s);
  // les cartes de combat : une partie d'avant reçoit de quoi suivre ses victoires
  s.cards ??= starterBook(s);
  const known = new Set<string>(CARDS.map((c) => c.id));
  for (const id of Object.keys(s.cards.levels)) if (!known.has(id)) delete (s.cards.levels as Record<string, number>)[id];
  // de même pour les cartes de course
  s.raceCards ??= starterRaceBook(s);
  const races = new Set<string>(RACE_CARDS.map((c) => c.id));
  for (const id of Object.keys(s.raceCards.levels)) if (!races.has(id)) delete (s.raceCards.levels as Record<string, number>)[id];
  return s;
}

export function saveGame(s: GameState, storage: SaveStorage): void {
  storage.setItem(SAVE_KEY, serialize(s));
}

/** Lit la sauvegarde ; une sauvegarde illisible est copiée sous `elytra.save.broken` et l'on renvoie null. */
export function loadGame(storage: SaveStorage): GameState | null {
  const raw = storage.getItem(SAVE_KEY);
  if (raw === null) return null;
  const s = deserialize(raw);
  if (!s) storage.setItem(BROKEN_KEY, raw);
  return s;
}
