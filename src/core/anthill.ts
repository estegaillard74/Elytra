import { Rng } from './rng';
import type { GameState } from './types';

/**
 * La fourmilière, un jeu dans le jeu (étape 1) : une vue en coupe découpée en cases,
 * des ouvrières qui creusent, des salles qui montent de niveau, une reine qui pond,
 * trois rôles (ouvrières, soldats, éclaireuses) et un grenier. Personne ne meurt jamais.
 */

export type AntSpecies = 'noires';
export type RoomKind = 'reine' | 'nurserie' | 'grenier' | 'caserne';
export type CellKind = 'terre' | 'caillou' | 'racine' | 'couloir' | RoomKind;
export type RoleId = 'ouvrieres' | 'soldats' | 'eclaireuses';

export interface Cell {
  k: CellKind;
  /** Niveau de la salle (1 à 5). */
  lvl?: number;
}

export interface DigTask {
  cell: number;
  /** Ce que deviendra la case : un couloir ou une salle. */
  build: 'couloir' | RoomKind;
  /** Creuser une nouvelle case, ou agrandir une salle existante. */
  kind: 'creuser' | 'agrandir';
  work: number;
  done: number;
}

export interface Anthill {
  id: string;
  species: AntSpecies;
  grid: Cell[];
  /** Fourmis adultes (fractionnaire en interne). */
  ants: number;
  /** Œufs et larves dans la nurserie. */
  brood: number;
  /** Nourriture dans le grenier (insectes morts). */
  food: number;
  /** Part de chaque rôle, en %, total 100. */
  roles: Record<RoleId, number>;
  tasks: DigTask[];
}

export interface AntSpeciesInfo {
  id: AntSpecies;
  label: string;
  price: number;
  product: 'proie';
  productLabel: string;
  text: string;
}

export const ANT_SPECIES: Record<AntSpecies, AntSpeciesInfo> = {
  noires: {
    id: 'noires',
    label: 'Fourmis noires',
    price: 250,
    product: 'proie',
    productLabel: 'Insecte mort',
    text: 'Elles creusent, chassent et rapportent des insectes morts : un festin pour les mantes.',
  },
};

export const COLS = 6;
export const ROWS = 8;
export const ENTRANCE = 2;
export const QUEEN_CELL = COLS + 2;
export const MAX_TASKS = 3;
export const MAX_ROOM_LEVEL = 5;
export const START_ANTS = 12;
export const START_FOOD = 5;

export const ROLE_IDS: RoleId[] = ['ouvrieres', 'soldats', 'eclaireuses'];
export const ROLE_LABELS: Record<RoleId, string> = { ouvrieres: 'Ouvrières', soldats: 'Soldats', eclaireuses: 'Éclaireuses' };
export const ROOM_LABELS: Record<RoomKind, string> = { reine: 'Salle de la reine', nurserie: 'Nurserie', grenier: 'Grenier', caserne: 'Caserne' };
export const ROOM_TEXT: Record<RoomKind, string> = {
  reine: 'Plus elle est grande, plus la reine pond.',
  nurserie: 'Les œufs y deviennent larves puis fourmis : plus de bébés à la fois.',
  grenier: 'Garde la nourriture de la colonie et ce qu\'elle produit pour toi.',
  caserne: 'Loge les soldats. Ils escortent la chasse et aident à rapporter plus d\'insectes.',
};
/** Seules ces salles peuvent être creusées (la salle de la reine existe dès le début). */
export const BUILDABLE_ROOMS: RoomKind[] = ['nurserie', 'grenier', 'caserne'];

// ---------- Règles chiffrées ----------

/** Travail pour creuser une case : la terre va vite, un caillou trois fois moins, une racine bloque. */
export const DIG_WORK: Partial<Record<CellKind, number>> = { terre: 1, caillou: 3 };
export const ROOM_EXTRA_WORK = 0.5;
/** Travail par jour de jeu pour chaque ouvrière. */
export const DIG_PER_WORKER = 0.1;
/** Fourmis logées par case creusée, plus par niveau de salle au-delà du premier. */
export const HOUSING_PER_CELL = 8;
export const HOUSING_PER_ROOM_LEVEL = 4;
/** Ce que rapporte chaque fourmi par jour, en insectes morts. */
export const GATHER_SCOUT = 0.3;
export const GATHER_WORKER = 0.03;
/** Sans pistes (étape 2), la chasse autour de la fourmilière est limitée. */
export const GATHER_CAP = 14;
/** Chaque soldat escorte la chasse : la colonie rapporte 1 % de plus. */
export const ESCORT_BONUS = 0.01;
/** Ce que mange chaque fourmi par jour. */
export const EAT_PER_ANT = 0.02;
/** Prix d'un œuf en nourriture. */
export const EGG_COST = 0.1;
/** Jours pour qu'un œuf devienne fourmi. */
export const GROW_DAYS = 2;
export const SOLDIERS_PER_CASERNE_LEVEL = 10;
/** Seuils de population pour les niveaux de la reine (1 à 10). */
export const QUEEN_LEVELS = [0, 20, 35, 55, 80, 110, 150, 200, 260, 330];

// ---------- Lecture ----------

const neighbours = (i: number): number[] => {
  const r = Math.floor(i / COLS);
  const c = i % COLS;
  const out: number[] = [];
  if (r > 0) out.push(i - COLS);
  if (r < ROWS - 1) out.push(i + COLS);
  if (c > 0) out.push(i - 1);
  if (c < COLS - 1) out.push(i + 1);
  return out;
};

export function isDug(c: Cell): boolean {
  return c.k !== 'terre' && c.k !== 'caillou' && c.k !== 'racine';
}

export function isRoom(c: Cell): c is Cell & { k: RoomKind } {
  return c.k === 'reine' || c.k === 'nurserie' || c.k === 'grenier' || c.k === 'caserne';
}

export function roomLevel(a: Anthill, kind: RoomKind): number {
  return a.grid.reduce((n, c) => n + (c.k === kind ? (c.lvl ?? 1) : 0), 0);
}

export function hasRoom(a: Anthill, kind: RoomKind): boolean {
  return a.grid.some((c) => c.k === kind) || a.tasks.some((t) => t.kind === 'creuser' && t.build === kind);
}

export function housing(a: Anthill): number {
  return a.grid.reduce((n, c) => n + (isDug(c) ? HOUSING_PER_CELL + (isRoom(c) ? HOUSING_PER_ROOM_LEVEL * ((c.lvl ?? 1) - 1) : 0) : 0), 0);
}

/** Bébés à la fois : 4 dans la salle de la reine, plus 8 par niveau de nurserie. */
export function broodCap(a: Anthill): number {
  return 4 + 8 * roomLevel(a, 'nurserie');
}

/** Place dans le grenier : 12 dans la salle de la reine, plus 30 par niveau de grenier. */
export function granaryCap(a: Anthill): number {
  return 12 + 30 * roomLevel(a, 'grenier');
}

/** Œufs par jour : 2, plus 2 par niveau de la salle de la reine. */
export function layRate(a: Anthill): number {
  return 2 + 2 * roomLevel(a, 'reine');
}

export function soldierCap(a: Anthill): number {
  return SOLDIERS_PER_CASERNE_LEVEL * roomLevel(a, 'caserne');
}

/** Nombre de fourmis par rôle. Les soldats en trop (pas assez de caserne) deviennent ouvrières. */
export function roleCounts(a: Anthill): Record<RoleId, number> {
  const soldats = Math.min(a.ants * a.roles.soldats / 100, soldierCap(a));
  const eclaireuses = a.ants * a.roles.eclaireuses / 100;
  return { ouvrieres: a.ants - soldats - eclaireuses, soldats, eclaireuses };
}

export function queenLevel(a: Anthill): number {
  return QUEEN_LEVELS.filter((t) => a.ants >= t).length;
}

export function gatherPerDay(a: Anthill): number {
  const r = roleCounts(a);
  return Math.min(GATHER_CAP, GATHER_SCOUT * r.eclaireuses + GATHER_WORKER * r.ouvrieres) * (1 + ESCORT_BONUS * r.soldats);
}

export function eatPerDay(a: Anthill): number {
  return EAT_PER_ANT * a.ants;
}

export function digPerDay(a: Anthill): number {
  return DIG_PER_WORKER * roleCounts(a).ouvrieres;
}

/** Ce que les fourmis gardent pour elles au grenier (un jour de repas). */
export function reserve(a: Anthill): number {
  return Math.ceil(eatPerDay(a));
}

export function harvestable(a: Anthill): number {
  return Math.max(0, Math.floor(a.food - reserve(a)));
}

/** Beauté pour les visiteurs : une grande colonie bien creusée attire du monde. */
export function anthillBeauty(a: Anthill): number {
  return 6 * queenLevel(a) + 2 * a.grid.filter(isRoom).length;
}

export function anthillOf(s: GameState, id: string): Anthill | undefined {
  return s.anthills?.find((a) => a.id === id);
}

/** Une case peut être creusée si elle touche une case déjà creusée (ou qui le sera). */
export function canDig(a: Anthill, idx: number): { ok: true } | { ok: false; reason: string } {
  const c = a.grid[idx];
  if (!c) return { ok: false, reason: 'Case introuvable' };
  if (c.k === 'racine') return { ok: false, reason: 'Une racine bloque : impossible de creuser ici' };
  if (isDug(c)) return { ok: false, reason: 'Déjà creusée' };
  if (a.tasks.some((t) => t.cell === idx)) return { ok: false, reason: 'Les ouvrières y travaillent déjà' };
  const reach = new Set(a.tasks.filter((t) => t.kind === 'creuser').map((t) => t.cell));
  if (!neighbours(idx).some((n) => isDug(a.grid[n]) || reach.has(n))) return { ok: false, reason: 'Trop loin : creuse à côté d\'un couloir' };
  if (a.tasks.length >= MAX_TASKS) return { ok: false, reason: `Pas plus de ${MAX_TASKS} chantiers à la fois` };
  return { ok: true };
}

// ---------- Création ----------

function makeGrid(rng: Rng): Cell[] {
  for (;;) {
    const grid: Cell[] = Array.from({ length: COLS * ROWS }, () => ({ k: 'terre' as CellKind }));
    grid[ENTRANCE] = { k: 'couloir' };
    grid[QUEEN_CELL] = { k: 'reine', lvl: 1 };
    const free = () => {
      for (;;) {
        const i = rng.int(COLS, COLS * ROWS - 1);
        if (grid[i].k === 'terre' && !neighbours(QUEEN_CELL).includes(i)) return i;
      }
    };
    for (let k = 0; k < 9; k++) grid[free()] = { k: 'caillou' };
    for (let k = 0; k < 4; k++) grid[free()] = { k: 'racine' };
    // toute case sans racine doit rester atteignable depuis l'entrée
    const seen = new Set([ENTRANCE]);
    const todo = [ENTRANCE];
    while (todo.length) {
      for (const n of neighbours(todo.pop()!)) {
        if (!seen.has(n) && grid[n].k !== 'racine') {
          seen.add(n);
          todo.push(n);
        }
      }
    }
    if (grid.every((c, i) => c.k === 'racine' || seen.has(i))) return grid;
  }
}

export function newAnthill(id: string, species: AntSpecies, rng: Rng): Anthill {
  return {
    id,
    species,
    grid: makeGrid(rng),
    ants: START_ANTS,
    brood: 0,
    food: START_FOOD,
    roles: { ouvrieres: 80, soldats: 0, eclaireuses: 20 },
    tasks: [],
  };
}

/** Creuse tout seul assez de couloirs pour loger `ants` fourmis (reprise d'une ancienne fourmilière). */
function autoDig(a: Anthill, ants: number): void {
  while (housing(a) < ants) {
    const next = a.grid.findIndex((c, i) => c.k === 'terre' && neighbours(i).some((n) => isDug(a.grid[n])));
    if (next < 0) return;
    a.grid[next] = { k: 'couloir' };
  }
}

/** Les fourmilières de l'ancienne version deviennent des fourmis noires, avec un peuple selon leur niveau. */
export function migrateAnthill(s: GameState): void {
  const old = s.colonies?.fourmiliere;
  if (!old) return;
  if (!s.anthills?.length) {
    const rng = new Rng(s.seed + 7);
    const a = newAnthill('a1', 'noires', rng);
    a.ants = START_ANTS + 20 * (old.level - 1);
    a.food = Math.min(granaryCap(a), START_FOOD + Math.floor(old.stock));
    autoDig(a, a.ants);
    s.anthills = [a];
  }
  delete s.colonies!.fourmiliere;
}

// ---------- Actions ----------

function clone(s: GameState): GameState {
  return structuredClone(s);
}

function mine(s: GameState, id: string): Anthill {
  const a = anthillOf(s, id);
  if (!a) throw new Error('Fourmilière introuvable');
  return a;
}

export function buyAnthill(s: GameState, species: AntSpecies = 'noires'): GameState {
  if (s.anthills?.some((a) => a.species === species)) throw new Error('Tu as déjà cette colonie');
  const info = ANT_SPECIES[species];
  if (s.money < info.price) throw new Error('Pas assez d\'argent');
  const out = clone(s);
  out.money -= info.price;
  const rng = new Rng(out.rngState ^ 0x5a17);
  out.anthills ??= [];
  out.anthills.push(newAnthill(`a${out.nextId++}`, species, rng));
  return out;
}

/** Les ouvrières creusent une case pour en faire un couloir ou une salle. */
export function orderDig(s: GameState, id: string, idx: number, build: 'couloir' | RoomKind): GameState {
  const out = clone(s);
  const a = mine(out, id);
  const check = canDig(a, idx);
  if (!check.ok) throw new Error(check.reason);
  if (build === 'reine') throw new Error('Il n\'y a qu\'une reine');
  if (build !== 'couloir' && hasRoom(a, build)) throw new Error(`Tu as déjà une ${ROOM_LABELS[build].toLowerCase()} : agrandis-la`);
  const work = DIG_WORK[a.grid[idx].k]! + (build === 'couloir' ? 0 : ROOM_EXTRA_WORK);
  a.tasks.push({ cell: idx, build, kind: 'creuser', work, done: 0 });
  return out;
}

/** Agrandir une salle : chaque niveau demande plus de travail. */
export function upgradeWork(level: number): number {
  return 1.5 * level;
}

export function orderUpgrade(s: GameState, id: string, idx: number): GameState {
  const out = clone(s);
  const a = mine(out, id);
  const c = a.grid[idx];
  if (!c || !isRoom(c)) throw new Error('Ce n\'est pas une salle');
  if ((c.lvl ?? 1) >= MAX_ROOM_LEVEL) throw new Error('Salle déjà au niveau maximum');
  if (a.tasks.some((t) => t.cell === idx)) throw new Error('Les ouvrières y travaillent déjà');
  if (a.tasks.length >= MAX_TASKS) throw new Error(`Pas plus de ${MAX_TASKS} chantiers à la fois`);
  a.tasks.push({ cell: idx, build: c.k, kind: 'agrandir', work: upgradeWork(c.lvl ?? 1), done: 0 });
  return out;
}

export function cancelTask(s: GameState, id: string, idx: number): GameState {
  const out = clone(s);
  const a = mine(out, id);
  const t = a.tasks.find((x) => x.cell === idx);
  if (!t) throw new Error('Aucun chantier ici');
  // on ne peut pas annuler un chantier dont dépend un autre (case pas encore reliée)
  const others = a.tasks.filter((x) => x !== t);
  const blocked = others.some((o) => o.kind === 'creuser'
    && !neighbours(o.cell).some((n) => isDug(a.grid[n]) || others.some((x) => x.kind === 'creuser' && x.cell === n && x !== o)));
  if (blocked) throw new Error('Un autre chantier passe par ici');
  a.tasks = others;
  return out;
}

/** Change d'un cran (10 %) la part d'un rôle ; la différence est prise ou rendue aux autres. */
export function nudgeRole(s: GameState, id: string, role: RoleId, delta: 10 | -10): GameState {
  const out = clone(s);
  const a = mine(out, id);
  const r = a.roles;
  const next = r[role] + delta;
  if (next < 0 || next > 100) throw new Error(delta > 0 ? 'Déjà au maximum' : 'Déjà à zéro');
  if (role === 'soldats' && delta > 0 && soldierCap(a) === 0) throw new Error('Creuse d\'abord une caserne pour loger des soldats');
  const others = ROLE_IDS.filter((x) => x !== role);
  // on prend au rôle le plus nombreux, on rend aux ouvrières en priorité
  const giver = delta > 0
    ? others.reduce((m, x) => (r[x] > r[m] ? x : m), others[0])
    : (others.includes('ouvrieres') ? 'ouvrieres' : others[0]);
  if (r[giver] - delta < 0) throw new Error('Plus personne à déplacer');
  r[role] = next;
  r[giver] -= delta;
  return out;
}

/** Le surplus du grenier part dans ta nourriture. Les fourmis gardent un jour de repas. */
export function harvestAnthill(s: GameState, id: string): GameState {
  const out = clone(s);
  const a = mine(out, id);
  const n = harvestable(a);
  if (n < 1) throw new Error('Rien à récolter : les fourmis gardent leur réserve');
  const product = ANT_SPECIES[a.species].product;
  out.inventory[product] = (out.inventory[product] ?? 0) + n;
  a.food -= n;
  return out;
}

// ---------- Le temps qui passe ----------

function finishTask(a: Anthill, t: DigTask): void {
  if (t.kind === 'creuser') a.grid[t.cell] = t.build === 'couloir' ? { k: 'couloir' } : { k: t.build, lvl: 1 };
  else a.grid[t.cell].lvl = (a.grid[t.cell].lvl ?? 1) + 1;
}

function step(a: Anthill, dt: number): void {
  // creuser : les chantiers avancent l'un après l'autre
  let work = digPerDay(a) * dt;
  while (work > 0 && a.tasks.length) {
    const t = a.tasks[0];
    const use = Math.min(work, t.work - t.done);
    t.done += use;
    work -= use;
    if (t.done >= t.work - 1e-9) {
      finishTask(a, t);
      a.tasks.shift();
    }
  }
  // chasse et repas
  a.food = Math.min(granaryCap(a), a.food + gatherPerDay(a) * dt);
  a.food = Math.max(0, a.food - eatPerDay(a) * dt);
  // les bébés grandissent s'il y a de la place pour les loger
  const room = Math.max(0, housing(a) - a.ants);
  const grown = Math.min(a.brood * (dt / GROW_DAYS), room);
  a.brood -= grown;
  a.ants += grown;
  // la reine pond s'il y a de quoi manger (moins si la colonie a faim)
  const hungry = a.food < 1;
  const wanted = Math.min(layRate(a) * dt * (hungry ? 0.25 : 1), Math.max(0, broodCap(a) - a.brood));
  const eggs = Math.min(wanted, a.food / EGG_COST);
  a.brood += eggs;
  a.food -= eggs * EGG_COST;
}

/** Fait vivre les fourmilières pendant `days` jours de jeu (aussi jeu fermé : rien ne meurt, pas de guerre). */
export function anthillTick(s: GameState, days: number): void {
  for (const a of s.anthills ?? []) {
    let left = days;
    while (left > 1e-9) {
      const dt = Math.min(0.25, left);
      step(a, dt);
      left -= dt;
    }
  }
}
