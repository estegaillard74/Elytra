import { arenaOf, LEAGUES, raceOpponents } from './league';
import { cardGain, levelCap, MAX_LEVEL } from './cards';
import { Rng } from './rng';
import type { GameState, RaceCardId, RaceHand, RaceSlot, StatKey, Stats } from './types';

/**
 * Les cartes de course : trois emplacements par insecte (départ, piste, arrivée).
 * Un seul insecte court à la fois : une même carte peut servir à plusieurs.
 */
export interface RaceCard {
  id: RaceCardId;
  slot: RaceSlot;
  name: string;
  text: string;
  /** Qualité qu'elle augmente, comme une carte de combat. */
  stat: StatKey;
}

export const RACE_SLOTS: Record<RaceSlot, { label: string; color: number }> = {
  d: { label: 'Départ', color: 0x7f9f63 },
  p: { label: 'Piste', color: 0xd0a648 },
  a: { label: 'Arrivée', color: 0xc27c59 },
};
export const RACE_SLOT_IDS: readonly RaceSlot[] = ['d', 'p', 'a'];

const card = (id: RaceCardId, slot: RaceSlot, stat: StatKey, name: string, text: string): RaceCard => ({ id, slot, stat, name, text });

export const RACE_CARDS: RaceCard[] = [
  card('fusee', 'd', 'vitesse', 'Fusée', 'Démarre comme une flèche'),
  card('bourru', 'd', 'force', 'Bourru', 'Bouscule bien plus fort'),
  card('crampons', 'd', 'agilite', 'Crampons', 'Court dans la boue'),
  card('teteDure', 'd', 'endurance', 'Tête dure', 'Les chocs le freinent peu'),
  card('gourmand', 'p', 'endurance', 'Gourmand', 'La rosée remplit plus'),
  card('sillage', 'p', 'vitesse', 'Sillage', 'File derrière les autres'),
  card('ressort', 'p', 'agilite', 'Ressort', 'Rebondit plus loin'),
  card('glisse', 'p', 'vitesse', 'Glisse', 'Fuse sur les feuilles'),
  card('souffle', 'a', 'endurance', 'Dernier souffle', 'Accélère à la fin'),
  card('revanche', 'a', 'force', 'Revanche', 'Plus rapide si dernier'),
  card('echappee', 'a', 'agilite', 'Échappée', 'Plus rapide si premier'),
  card('encore', 'a', 'force', 'Encore !', 'Le talent revient plus vite'),
];

const BY_ID = Object.fromEntries(RACE_CARDS.map((c) => [c.id, c])) as Record<RaceCardId, RaceCard>;
export const raceCardOf = (id: RaceCardId): RaceCard => BY_ID[id];

export const RACE_STARTERS: RaceCardId[] = ['fusee', 'crampons', 'gourmand', 'souffle'];

export interface RaceBook {
  levels: Partial<Record<RaceCardId, number>>;
  /** Jour de la dernière carte gagnée contre un adversaire déjà battu (une par jour). */
  lastDay?: number;
  /** Cartes proposées après une victoire, pas encore choisies. */
  pending?: RaceCardId[];
  /** Réglages de la course, gardés d'une fois à l'autre. */
  auto?: boolean;
  speed?: number;
  /** Courses commencées (la première montre une aide). */
  races?: number;
}

/** Trois cartes au choix : au moins une nouvelle s'il en reste. */
export function drawRaceCards(levels: RaceBook['levels'], league: number, rng: Rng): RaceCardId[] {
  const pool = RACE_CARDS.filter((c) => (levels[c.id] ?? 0) < levelCap(league)).map((c) => c.id);
  const out: RaceCardId[] = [];
  const take = (from: RaceCardId[]) => {
    const left = from.filter((id) => !out.includes(id));
    if (left.length) out.push(rng.pick(left));
  };
  take(pool.filter((id) => !levels[id]));
  while (out.length < Math.min(3, pool.length)) take(pool);
  return out;
}

/** Le carnet d'une partie d'avant les cartes de course : celles de départ, et une par course déjà gagnée. */
export function starterRaceBook(s: GameState): RaceBook {
  const levels: RaceBook['levels'] = Object.fromEntries(RACE_STARTERS.map((id) => [id, 1]));
  const { wins, champions } = arenaOf(s);
  if (wins.length) {
    const races = new Set(LEAGUES.flatMap((l, k) => raceOpponents(s, k).map((i) => `${l.id}:${i.name}`)));
    const rng = new Rng((s.seed + 77) >>> 0);
    for (const w of wins) {
      if (!races.has(w)) continue;
      const id = drawRaceCards(levels, Math.min(4, champions), rng)[0];
      if (id) levels[id] = (levels[id] ?? 0) + 1;
    }
  }
  return { levels };
}

export const raceBookOf = (s: GameState): RaceBook => s.raceCards ?? starterRaceBook(s);
export const raceCardLevel = (s: GameState, id: RaceCardId): number => raceBookOf(s).levels[id] ?? 0;

/** Les cartes d'un insecte ; tant qu'il n'a rien choisi, les meilleures du joueur. */
export function raceHandOf(s: GameState, insectId: string): RaceHand {
  const own = s.insects.find((i) => i.id === insectId)?.raceCards;
  if (own) return own;
  const { levels } = raceBookOf(s);
  const hand: RaceHand = {};
  for (const c of RACE_CARDS) {
    const now = hand[c.slot];
    if (levels[c.id] && (!now || levels[c.id]! > levels[now]!)) hand[c.slot] = c.id;
  }
  return hand;
}

export function equipRace(s: GameState, insectId: string, slot: RaceSlot, id: RaceCardId | null): GameState {
  const hand: RaceHand = { ...raceHandOf(s, insectId) };
  if (id === null) delete hand[slot];
  else {
    if (raceCardOf(id).slot !== slot) throw new Error('Pas le bon emplacement');
    if (!raceCardLevel(s, id)) throw new Error('Tu n\'as pas encore cette carte');
    hand[slot] = id;
  }
  const out = structuredClone(s);
  const me = out.insects.find((i) => i.id === insectId && i.alive);
  if (!me) throw new Error('Insecte introuvable');
  me.raceCards = hand;
  return out;
}

/** Après une victoire : trois cartes à choisir, comme pour les combats (une fois par jour pour une revanche). */
export function offerRaceCards(s: GameState, league: number, first: boolean): GameState {
  const book = raceBookOf(s);
  const today = Math.floor(s.day);
  if (!first && book.lastDay === today) return s;
  const rng = Rng.fromState(s.rngState);
  const pending = drawRaceCards(book.levels, league, rng);
  if (!pending.length) return s;
  const out = structuredClone(s);
  out.rngState = rng.state;
  out.raceCards = { ...structuredClone(book), pending };
  if (!first) out.raceCards.lastDay = today;
  return out;
}

export function takeRaceCard(s: GameState, id: RaceCardId): GameState {
  const out = structuredClone(s);
  const book = (out.raceCards = structuredClone(raceBookOf(s)));
  if (!book.pending?.includes(id)) throw new Error('Cette carte n\'est pas proposée');
  delete book.pending;
  book.levels[id] = Math.min(MAX_LEVEL, (book.levels[id] ?? 0) + 1);
  return out;
}

/** Ce que les cartes ajoutent aux qualités pendant une course. */
export function raceCardStats(hand: RaceHand, levels: RaceBook['levels']): Stats {
  const out: Stats = { force: 0, vitesse: 0, endurance: 0, agilite: 0 };
  for (const id of Object.values(hand)) if (levels[id]) out[raceCardOf(id).stat] += cardGain(levels[id]!);
  return out;
}
