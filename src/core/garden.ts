import { anthillBeauty } from './anthill';
import { beauty } from './enclosure';
import { FAMILIES } from './families';
import { expressed, isRareSpecies, speciesName } from './genetics';
import { speciesBeauty } from './powers';
import type { Rng } from './rng';
import type { ColonyId, GameState, Trophy } from './types';

// ---------- Colonies ----------

export interface ColonyKind {
  id: ColonyId;
  label: string;
  price: number;
  product: 'miel' | 'proie';
  productLabel: string;
  text: string;
}

export const COLONIES: Record<ColonyId, ColonyKind> = {
  ruche: {
    id: 'ruche',
    label: 'Ruche',
    price: 300,
    product: 'miel',
    productLabel: 'Miel',
    text: 'Les abeilles font du miel : les scarabées l\'adorent (faim et bien-être).',
  },
  fourmiliere: {
    id: 'fourmiliere',
    label: 'Fourmilière',
    price: 250,
    product: 'proie',
    productLabel: 'Insecte mort',
    text: 'Les fourmis ramassent des insectes morts : un vrai festin pour les mantes.',
  },
};

export const COLONY_MAX_LEVEL = 5;

/** Production par jour de jeu : 2 au niveau 1, puis +1 par niveau. */
export function colonyRate(level: number): number {
  return 1 + level;
}

export function colonyCapacity(level: number): number {
  return 6 + 4 * level;
}

export function upgradeCost(level: number): number {
  return 200 * level;
}

function clone(s: GameState): GameState {
  return structuredClone(s);
}

function pay(s: GameState, price: number): void {
  if (s.money < price) throw new Error('Pas assez d\'argent');
  s.money -= price;
}

export function buyColony(s: GameState, id: ColonyId): GameState {
  if (s.colonies?.[id]) throw new Error('Déjà construite');
  const out = clone(s);
  pay(out, COLONIES[id].price);
  out.colonies = { ...(out.colonies ?? {}), [id]: { level: 1, stock: 0 } };
  return out;
}

export function upgradeColony(s: GameState, id: ColonyId): GameState {
  const c = s.colonies?.[id];
  if (!c) throw new Error('Construis-la d\'abord');
  if (c.level >= COLONY_MAX_LEVEL) throw new Error('La reine est au niveau maximum');
  const out = clone(s);
  pay(out, upgradeCost(c.level));
  out.colonies![id]!.level += 1;
  return out;
}

/** Ramasse la production : elle va dans le stock de nourriture. */
export function harvest(s: GameState, id: ColonyId): GameState {
  const c = s.colonies?.[id];
  if (!c) throw new Error('Construis-la d\'abord');
  const n = Math.floor(c.stock);
  if (n < 1) throw new Error('Rien à récolter pour l\'instant');
  const out = clone(s);
  const product = COLONIES[id].product;
  out.inventory[product] = (out.inventory[product] ?? 0) + n;
  out.colonies![id]!.stock -= n;
  return out;
}

// ---------- Trophées ----------

/** Un insecte qui meurt entre dans la salle des trophées avec sa fiche complète. */
export function makeTrophy(s: GameState, insectId: string): Trophy | null {
  const i = s.insects.find((x) => x.id === insectId);
  if (!i) return null;
  const family = FAMILIES[i.family];
  const parent = (id: string) => s.insects.find((x) => x.id === id)?.name ?? s.trophyRoom?.find((t) => t.id === id)?.name ?? '?';
  return {
    id: i.id,
    name: i.name,
    family: i.family,
    sex: i.sex,
    species: speciesName(family, i.genome),
    genome: i.genome,
    personality: i.personality,
    wins: i.trophies,
    ageDays: Math.floor(i.ageDays),
    diedDay: Math.floor(s.day),
    parents: i.parents ? [parent(i.parents[0]), parent(i.parents[1])] : undefined,
    stats: { ...i.inherited },
  };
}

/** Beauté d'un trophée pour les visiteurs : victoires, mutations, espèce rare. */
export function trophyBeauty(t: Trophy): number {
  const family = FAMILIES[t.family];
  const mutants = Object.values(expressed(family, t.genome)).filter((a) => a.mutant).length;
  return 8 + 4 * Math.min(t.wins, 10) + 12 * mutants + (isRareSpecies(family, t.genome) ? 10 : 0);
}

// ---------- Visiteurs ----------

/** Beauté de toute la collection : enclos, trophées, espèces vivantes différentes. */
export function collectionBeauty(s: GameState): number {
  const enclosures = s.enclosures.reduce((n, e) => n + beauty(e), 0);
  const trophies = (s.trophyRoom ?? []).reduce((n, t) => n + trophyBeauty(t), 0);
  const alive = s.insects.filter((i) => i.alive);
  const species = new Set(alive.map((i) => speciesName(FAMILIES[i.family], i.genome))).size;
  // les belles espèces (cétoine, orchidée, sauteuse paon…) attirent les visiteurs
  const pretty = alive.reduce((n, i) => n + speciesBeauty(i), 0);
  const colonies = (s.anthills ?? []).reduce((n, a) => n + anthillBeauty(a), 0);
  return enclosures + trophies + 10 * species + pretty + colonies;
}

/** Visiteurs par jour : 1, plus 1 tous les 60 points de beauté (5 au plus). */
export function visitorsPerDay(b: number): number {
  return Math.min(5, 1 + Math.floor(b / 60));
}

/** Pièces laissées par visiteur. */
export function coinsPerVisitor(b: number): number {
  return 3 + Math.floor(b / 15);
}

const VISITORS = [
  'Une classe d\'école',
  'Un vieux naturaliste',
  'Une famille en balade',
  'Une photographe',
  'Un collectionneur',
  'Deux enfants curieux',
  'Une entomologiste',
  'Un touriste perdu',
];

const GIFTS = ['vitamine', 'pomme', 'ver', 'seve', 'mouche'];
export const GIFT_CHANCE = 0.15;

/** Chaque jour entier qui passe : des visiteurs déposent des pièces (et parfois un cadeau) dans la tirelire. */
export function visitorsTick(s: GameState, fullDays: number, rng: Rng): void {
  if (fullDays <= 0) return;
  s.visits ??= { box: 0, gifts: {}, log: [] };
  const b = collectionBeauty(s);
  for (let d = 0; d < fullDays; d++) {
    const n = visitorsPerDay(b);
    let coins = 0;
    const who: string[] = [];
    for (let k = 0; k < n; k++) {
      coins += coinsPerVisitor(b) + rng.int(0, 3);
      who.push(rng.pick(VISITORS));
      if (rng.chance(GIFT_CHANCE)) {
        const g = rng.pick(GIFTS);
        s.visits.gifts[g] = (s.visits.gifts[g] ?? 0) + 1;
      }
    }
    s.visits.box += coins;
    s.visits.log.unshift({ day: Math.floor(s.day) - fullDays + d + 1, visitors: who, coins });
    s.visits.log = s.visits.log.slice(0, 5);
  }
}

export function emptyBox(s: GameState): GameState {
  const v = s.visits;
  if (!v || (v.box < 1 && Object.keys(v.gifts).length === 0)) throw new Error('La tirelire est vide');
  const out = clone(s);
  out.money += Math.floor(out.visits!.box);
  for (const [k, n] of Object.entries(out.visits!.gifts)) out.inventory[k] = (out.inventory[k] ?? 0) + n;
  out.visits!.box = 0;
  out.visits!.gifts = {};
  return out;
}

/** Production des colonies (en jours de jeu, aussi jeu fermé). */
export function coloniesTick(s: GameState, days: number): void {
  for (const c of Object.values(s.colonies ?? {})) {
    if (!c) continue;
    c.stock = Math.min(colonyCapacity(c.level), c.stock + colonyRate(c.level) * days);
  }
}
