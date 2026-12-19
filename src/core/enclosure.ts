import { FAMILIES } from './families';
import { comfortBonus } from './powers';
import type { Enclosure, FamilyId, GameState, Insect } from './types';

/** Tout ce qu'on peut mettre dans un enclos. `price` en pièces ; `kind` dit où ça va. */
export type FurnitureKind = 'substrat' | 'plante' | 'decor';

export interface Furniture {
  id: string;
  label: string;
  kind: FurnitureKind;
  price: number;
  /** Humidité apportée (substrat : valeur de base ; plante/décor : ajout). */
  humidity?: number;
  /** Familles qui l'adorent. */
  likedBy: FamilyId[];
  /** Points de beauté pour les visiteurs. */
  beauty: number;
}

function f(id: string, label: string, kind: FurnitureKind, price: number, likedBy: FamilyId[], beauty: number, humidity?: number): Furniture {
  return { id, label, kind, price, likedBy, beauty, humidity };
}

export const FURNITURE: Record<string, Furniture> = Object.fromEntries(
  [
    // sols : chacun donne une humidité de base
    f('terre', 'Terre du jardin', 'substrat', 0, [], 0, 50),
    f('terreau', 'Terreau forestier', 'substrat', 30, ['scarabee'], 2, 70),
    f('feuilles', 'Feuilles mortes', 'substrat', 25, ['scarabee'], 3, 65),
    f('copeaux', 'Copeaux d\'écorce', 'substrat', 35, ['scarabee', 'mante', 'araignee'], 2, 55),
    f('sable', 'Sable fin', 'substrat', 20, ['mante', 'scorpion'], 2, 30),
    f('mousse', 'Tapis de mousse', 'substrat', 40, ['mante'], 4, 75),
    f('argile', 'Argile rouge', 'substrat', 45, ['scorpion'], 5, 45),
    // plantes
    f('fougere', 'Fougère', 'plante', 30, ['scarabee'], 4, 5),
    f('lierre', 'Lierre grimpant', 'plante', 25, ['mante'], 3, 3),
    f('orchidee', 'Orchidée', 'plante', 90, ['mante'], 9, 4),
    f('bambou', 'Bambou nain', 'plante', 50, ['mante'], 5, 2),
    f('trefle', 'Trèfle', 'plante', 15, ['scarabee', 'sauteur'], 2, 2),
    f('bruyere', 'Bruyère', 'plante', 35, ['sauteur', 'araignee'], 5, 0),
    f('cactus', 'Petit cactus', 'plante', 40, ['scorpion'], 6, -8),
    f('herbes', 'Hautes herbes', 'plante', 20, ['sauteur'], 3, 3),
    f('champignon', 'Champignons', 'plante', 45, ['scarabee'], 6, 6),
    // décor
    f('branche', 'Branche', 'decor', 40, ['mante', 'araignee'], 3),
    f('ecorce', 'Morceau d\'écorce', 'decor', 40, ['scarabee'], 3),
    f('souche', 'Vieille souche', 'decor', 70, ['scarabee'], 6, 4),
    f('pierre', 'Pierre plate', 'decor', 20, ['scorpion', 'araignee'], 2, -2),
    f('galets', 'Galets de rivière', 'decor', 30, ['scorpion'], 4),
    f('coquille', 'Coquille d\'escargot', 'decor', 25, [], 5),
    f('pont', 'Pont en bois', 'decor', 60, ['mante', 'sauteur'], 6),
    f('tunnel', 'Tunnel en liège', 'decor', 55, ['scarabee', 'araignee'], 4),
    f('flaque', 'Petite flaque', 'decor', 50, [], 5, 10),
    f('lanterne', 'Lanterne-luciole', 'decor', 120, [], 12),
  ].map((x) => [x.id, x]),
);

export const MAX_PLANTS = 4;
export const MAX_DECOR = 5;

/** Chaleur réglable (lampe chauffante) et brumisateur : objets d'enclos à acheter une fois par enclos. */
export const LAMP_PRICE = 80;
export const MISTER_PRICE = 80;
export const BASE_HEAT = 22;
export const HEAT_RANGE = { min: 18, max: 34 };
export const MIST_STEP = 10;

/** Ce que chaque famille préfère. */
export const PREFERENCES: Record<FamilyId, { heat: [number, number]; humidity: [number, number] }> = {
  scarabee: { heat: [21, 26], humidity: [60, 80] },
  mante: { heat: [25, 30], humidity: [35, 60] },
  araignee: { heat: [22, 27], humidity: [50, 70] },
  scorpion: { heat: [27, 32], humidity: [20, 40] },
  sauteur: { heat: [24, 30], humidity: [30, 50] },
};

export interface EnclosureKind {
  id: Enclosure['kind'];
  label: string;
  price: number;
}

/** Les enclos qu'on peut posséder, dans l'ordre où on les achète. */
export const ENCLOSURE_KINDS: EnclosureKind[] = [
  { id: 'bocal', label: 'Bocal', price: 0 },
  { id: 'terrarium', label: 'Terrarium', price: 400 },
  { id: 'serre', label: 'Petite serre', price: 1200 },
];

export function newEnclosure(id: string, kind: Enclosure['kind']): Enclosure {
  const k = ENCLOSURE_KINDS.find((x) => x.id === kind)!;
  return { id, kind, name: k.label, substrat: 'terre', plants: [], decor: [], lamp: false, heat: BASE_HEAT, mister: false, mist: 0 };
}

export function humidity(e: Enclosure): number {
  let h = FURNITURE[e.substrat]?.humidity ?? 50;
  for (const id of [...e.plants, ...e.decor]) h += FURNITURE[id]?.humidity ?? 0;
  h += e.mister ? e.mist : 0;
  return Math.max(0, Math.min(100, Math.round(h)));
}

export function heat(e: Enclosure): number {
  return e.lamp ? e.heat : BASE_HEAT;
}

function rangeScore(v: number, [lo, hi]: [number, number], soft: number): number {
  if (v >= lo && v <= hi) return 1;
  const gap = v < lo ? lo - v : v - hi;
  return Math.max(0, 1 - gap / soft);
}

/** Confort de 0 à 100 pour une famille : sol 25, chaleur 25, humidité 25, plantes et décor aimés 25. */
export function comfort(e: Enclosure, family: FamilyId): number {
  const pref = PREFERENCES[family];
  const sol = FURNITURE[e.substrat]?.likedBy.includes(family) ? 25 : 8;
  const chaleur = 25 * rangeScore(heat(e), pref.heat, 6);
  const eau = 25 * rangeScore(humidity(e), pref.humidity, 25);
  const liked = [...e.plants, ...e.decor].filter((id) => FURNITURE[id]?.likedBy.includes(family)).length;
  const any = e.plants.length + e.decor.length;
  const deco = Math.min(25, liked * 7 + (any - liked) * 2);
  return Math.round(sol + chaleur + eau + deco);
}

/** Multiplicateur de baisse du bien-être : ×1,3 dans un enclos nu et inconfortable, ×0,6 dans un enclos parfait. */
export function comfortRate(c: number): number {
  return 1.3 - (0.7 * Math.max(0, Math.min(100, c))) / 100;
}

/** À partir de ce confort, la femelle peut pondre des jumeaux. */
export const TWINS_COMFORT = 75;
export const TWINS_CHANCE = 0.2;

export function beauty(e: Enclosure): number {
  return [e.substrat, ...e.plants, ...e.decor].reduce((n, id) => n + (FURNITURE[id]?.beauty ?? 0), 0);
}

export function enclosureOf(s: GameState, thing: { enclosureId?: string }): Enclosure {
  return s.enclosures.find((e) => e.id === thing.enclosureId) ?? s.enclosures[0];
}

/** Vrai si la chose (insecte, nourriture, déchet) est dans cet enclos. */
export function inEnclosure(s: GameState, thing: { enclosureId?: string }, enclosureId: string): boolean {
  return enclosureOf(s, thing).id === enclosureId;
}

export function comfortOf(s: GameState, insect: Insect): number {
  const e = enclosureOf(s, insect);
  // une luciole ou un grillon chanteur rend l'enclos plus agréable
  return Math.min(100, comfort(e, insect.family) + comfortBonus(s, e.id));
}

// ---------- Actions ----------

function clone(s: GameState): GameState {
  return structuredClone(s);
}

function findEnclosure(s: GameState, id: string): Enclosure {
  const e = s.enclosures.find((x) => x.id === id);
  if (!e) throw new Error('Enclos introuvable');
  return e;
}

function pay(s: GameState, price: number): void {
  if (s.money < price) throw new Error('Pas assez d\'argent');
  s.money -= price;
}

/** Achète et installe un élément ; un sol remplace l'ancien. */
export function install(s: GameState, enclosureId: string, itemId: string): GameState {
  const item = FURNITURE[itemId];
  if (!item) throw new Error('Objet inconnu');
  const out = clone(s);
  const e = findEnclosure(out, enclosureId);
  if (item.kind === 'substrat') {
    if (e.substrat === itemId) throw new Error('Déjà installé');
    pay(out, item.price);
    e.substrat = itemId;
    return out;
  }
  const list = item.kind === 'plante' ? e.plants : e.decor;
  const max = item.kind === 'plante' ? MAX_PLANTS : MAX_DECOR;
  if (list.includes(itemId)) throw new Error('Déjà installé');
  if (list.length >= max) throw new Error(item.kind === 'plante' ? `${MAX_PLANTS} plantes au plus : retires-en une` : `${MAX_DECOR} décors au plus : retires-en un`);
  pay(out, item.price);
  list.push(itemId);
  return out;
}

/** Retire une plante ou un décor (sans remboursement). */
export function uninstall(s: GameState, enclosureId: string, itemId: string): GameState {
  const out = clone(s);
  const e = findEnclosure(out, enclosureId);
  e.plants = e.plants.filter((x) => x !== itemId);
  e.decor = e.decor.filter((x) => x !== itemId);
  return out;
}

export function buyEquipment(s: GameState, enclosureId: string, what: 'lamp' | 'mister'): GameState {
  const out = clone(s);
  const e = findEnclosure(out, enclosureId);
  if (e[what]) throw new Error('Déjà installé');
  pay(out, what === 'lamp' ? LAMP_PRICE : MISTER_PRICE);
  e[what] = true;
  if (what === 'mister') e.mist = MIST_STEP;
  return out;
}

export function setHeat(s: GameState, enclosureId: string, value: number): GameState {
  const out = clone(s);
  const e = findEnclosure(out, enclosureId);
  if (!e.lamp) throw new Error('Il faut une lampe chauffante');
  e.heat = Math.max(HEAT_RANGE.min, Math.min(HEAT_RANGE.max, Math.round(value)));
  return out;
}

export function setMist(s: GameState, enclosureId: string, value: number): GameState {
  const out = clone(s);
  const e = findEnclosure(out, enclosureId);
  if (!e.mister) throw new Error('Il faut un brumisateur');
  e.mist = Math.max(0, Math.min(40, Math.round(value)));
  return out;
}

export function buyEnclosure(s: GameState): GameState {
  const next = ENCLOSURE_KINDS[s.enclosures.length];
  if (!next) throw new Error('Tu as déjà tous les enclos');
  const out = clone(s);
  pay(out, next.price);
  out.enclosures.push(newEnclosure(`e${out.nextId++}`, next.id));
  return out;
}

export function moveInsect(s: GameState, insectId: string, enclosureId: string): GameState {
  const out = clone(s);
  findEnclosure(out, enclosureId);
  const insect = out.insects.find((i) => i.id === insectId);
  if (!insect) throw new Error('Insecte introuvable');
  if (insect.enclosureId === enclosureId) throw new Error('Il y est déjà');
  insect.enclosureId = enclosureId;
  return out;
}

export function renameEnclosure(s: GameState, enclosureId: string, name: string): GameState {
  const clean = name.trim();
  if (clean.length < 1 || clean.length > 20) throw new Error('Le nom doit faire de 1 à 20 caractères');
  const out = clone(s);
  findEnclosure(out, enclosureId).name = clean;
  return out;
}

export function familyLikes(family: FamilyId): string {
  const p = PREFERENCES[family];
  const liked = Object.values(FURNITURE).filter((x) => x.likedBy.includes(family)).map((x) => x.label.toLowerCase());
  return `${FAMILIES[family].label} : ${p.heat[0]}–${p.heat[1]} °C, humidité ${p.humidity[0]}–${p.humidity[1]} %. Adorent : ${liked.join(', ')}.`;
}
