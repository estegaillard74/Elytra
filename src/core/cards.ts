import { arenaOf } from './league';
import { Rng } from './rng';
import type { CardId, CardSlot, GameState, Hand, Insect, StatKey, Stats } from './types';

/**
 * Les cartes de combat : elles disent comment un insecte se bat dans la mêlée (voir core/melee.ts).
 * Trois emplacements par insecte : défense, talent, attaque. Une carte n'est portée que par un seul insecte.
 */
export interface Card {
  id: CardId;
  slot: CardSlot;
  name: string;
  /** Ce qu'elle fait, en quelques mots. */
  text: string;
  /** Qualité qu'elle augmente. */
  stat: StatKey;
  /** Ligue (de 0 à 4) à partir de laquelle on peut la gagner. Une carte tardive n'est pas plus forte : elle est différente. */
  tier: number;
}

export const SLOTS: Record<CardSlot, { label: string; color: number }> = {
  d: { label: 'Défense', color: 0x7f9f63 },
  t: { label: 'Talent', color: 0xd0a648 },
  a: { label: 'Attaque', color: 0xc27c59 },
};
export const SLOT_IDS: readonly CardSlot[] = ['d', 't', 'a'];

const card = (id: CardId, slot: CardSlot, tier: number, stat: StatKey, name: string, text: string): Card => ({ id, slot, tier, stat, name, text });

export const CARDS: Card[] = [
  card('reflexe', 'd', 0, 'agilite', 'Réflexe', 'Bondit hors du danger'),
  card('carapace', 'd', 0, 'endurance', 'Carapace', 'Encaisse les gros coups'),
  card('garde', 'd', 0, 'endurance', 'Gardien', 'Protège ses amis'),
  card('rosee', 'd', 0, 'endurance', 'Rosée', 'Se soigne petit à petit'),
  card('repli', 'd', 0, 'vitesse', 'Repli', 'Blessé, il part se soigner'),
  card('parade', 'd', 1, 'agilite', 'Parade', 'Bloque et riposte'),
  card('epines', 'd', 1, 'force', 'Épines', 'Qui le frappe se pique'),
  card('bouclier', 'd', 2, 'endurance', 'Bouclier', 'Une bulle qui revient'),
  card('soigneur', 'd', 2, 'agilite', 'Soigneur', 'Soigne le plus blessé'),
  card('mue', 'd', 3, 'agilite', 'Mue', 'Laisse sa vieille peau en leurre'),
  card('ancrage', 'd', 3, 'endurance', 'Ancrage', 'Ni poussé, ni sonné'),
  card('sursaut', 'd', 4, 'endurance', 'Sursaut', 'Se relève une fois'),
  card('camouflage', 'd', 4, 'agilite', 'Camouflage', 'Touché, il disparaît'),
  card('cercle', 'd', 4, 'endurance', 'Cercle d’amis', 'Une bulle pour toute l’équipe'),

  card('furie', 't', 0, 'vitesse', 'Furie', 'Talent bien plus souvent'),
  card('contre', 't', 0, 'agilite', 'Contre', 'Brise les coups forts'),
  card('balaie', 't', 0, 'force', 'Balayage', 'Touche aussi les voisins'),
  card('froid', 't', 0, 'force', 'Sang-froid', 'Frappe l’ennemi sonné'),
  card('bascule', 't', 1, 'force', 'Bascule', 'Pousse hors de la souche'),
  card('venin', 't', 1, 'force', 'Venin', 'Son talent empoisonne'),
  card('echo', 't', 2, 'vitesse', 'Écho', 'Son talent frappe deux fois'),
  card('sangsue', 't', 2, 'endurance', 'Sangsue', 'Son talent le soigne'),
  card('glu', 't', 3, 'agilite', 'Glu', 'Son talent englue'),
  card('depart', 't', 3, 'vitesse', 'Départ canon', 'Talent prêt dès le début'),
  card('relais', 't', 3, 'vitesse', 'Relais', 'Charge le talent des amis'),
  card('tonnerre', 't', 4, 'force', 'Tonnerre', 'Onde de choc tout autour'),
  card('patience', 't', 4, 'force', 'Patience', 'Attend, puis frappe très fort'),

  card('embuscade', 'a', 0, 'agilite', 'Embuscade', 'Attaque dans le dos'),
  card('meute', 'a', 0, 'vitesse', 'Meute', 'Plus fort à plusieurs'),
  card('grace', 'a', 0, 'force', 'Coup de grâce', 'Achève les blessés'),
  card('bousculade', 'a', 0, 'force', 'Bousculade', 'Pousse un coup sur trois'),
  card('serie', 'a', 0, 'agilite', 'Série', 'De plus en plus fort'),
  card('colosse', 'a', 1, 'force', 'Colosse', 'Fait tomber les gros'),
  card('croc', 'a', 1, 'agilite', 'Croc-en-jambe', 'Ralentit l’ennemi'),
  card('morsure', 'a', 1, 'endurance', 'Morsure', 'Se soigne en frappant'),
  card('harcele', 'a', 2, 'vitesse', 'Harcèlement', 'Frappe et recule'),
  card('critique', 'a', 2, 'agilite', 'Point faible', 'Parfois un coup énorme'),
  card('eclabousse', 'a', 2, 'force', 'Grand coup', 'Touche plusieurs ennemis'),
  card('rage', 'a', 3, 'force', 'Rage', 'Plus fort quand il souffre'),
  card('brise', 'a', 3, 'force', 'Brise-armure', 'Fragilise l’ennemi pour tous'),
  card('premier', 'a', 4, 'vitesse', 'Premier sang', 'Premier coup terrible'),
  card('festin', 'a', 4, 'endurance', 'Festin', 'Chaque K.-O. le renforce'),
];

const BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c])) as Record<CardId, Card>;
export const cardOf = (id: CardId): Card => BY_ID[id];

export const MAX_LEVEL = 3;
/** Points de qualité donnés par une carte selon son niveau. */
export const cardGain = (level: number): number => 2 + 3 * level;

/** Cartes d'une nouvelle partie. */
export const STARTERS: CardId[] = ['reflexe', 'carapace', 'furie', 'contre', 'embuscade', 'serie'];

export interface CardBook {
  levels: Partial<Record<CardId, number>>;
  /** Jour de la dernière carte gagnée contre un adversaire déjà battu (une par jour). */
  lastDay?: number;
  /** Cartes proposées après une victoire, pas encore choisies. */
  pending?: CardId[];
  /** Réglages du combat, gardés d'une fois à l'autre. */
  auto?: boolean;
  speed?: number;
  /** Combats commencés (les premiers montrent une aide). */
  fights?: number;
}

/** Niveau le plus haut qu'on peut gagner dans une ligue : les fortes cartes viennent des grands combats. */
export const levelCap = (league: number): number => (league >= 3 ? 3 : league >= 1 ? 2 : 1);

/** Trois cartes au choix après une victoire : surtout des nouvelles, parfois une qu'on a déjà et qui monte de niveau. */
export function drawCards(levels: CardBook['levels'], league: number, rng: Rng): CardId[] {
  const pool = CARDS.filter((c) => c.tier <= league && (levels[c.id] ?? 0) < levelCap(league)).map((c) => c.id);
  const fresh = pool.filter((id) => !levels[id]);
  const out: CardId[] = [];
  const take = (from: CardId[]) => {
    const left = from.filter((id) => !out.includes(id));
    if (left.length) out.push(rng.pick(left));
  };
  take(fresh);
  take(fresh);
  while (out.length < Math.min(3, pool.length)) take(pool);
  return out;
}

/** Le carnet de cartes d'une partie d'avant les cartes : celles de départ, et de quoi suivre son avancée dans l'arène. */
export function starterBook(s: GameState): CardBook {
  const levels: CardBook['levels'] = Object.fromEntries(STARTERS.map((id) => [id, 1]));
  const a = arenaOf(s);
  const rng = new Rng((s.seed + 31) >>> 0);
  for (let k = 0; k < a.wins.length + a.champions * 4; k++) {
    const id = drawCards(levels, Math.min(4, a.champions), rng)[0];
    if (id) levels[id] = (levels[id] ?? 0) + 1;
  }
  return { levels };
}

export function bookOf(s: GameState): CardBook {
  return s.cards ?? starterBook(s);
}

export const cardLevel = (s: GameState, id: CardId): number => bookOf(s).levels[id] ?? 0;
export const ownedCards = (s: GameState): Card[] => CARDS.filter((c) => cardLevel(s, c.id) > 0);

/** L'insecte vivant qui porte cette carte. */
export function bearer(s: GameState, id: CardId): Insect | undefined {
  const { slot } = cardOf(id);
  return s.insects.find((i) => i.alive && i.cards?.[slot] === id);
}

export function freeCards(s: GameState, slot: CardSlot): Card[] {
  return ownedCards(s).filter((c) => c.slot === slot && !bearer(s, c.id));
}

/** Donne une carte à un insecte (ou la retire avec null). Si un autre la portait, ils échangent. */
export function equip(s: GameState, insectId: string, slot: CardSlot, id: CardId | null): GameState {
  const out = structuredClone(s);
  const me = out.insects.find((i) => i.id === insectId && i.alive);
  if (!me) throw new Error('Insecte introuvable');
  const mine = me.cards?.[slot];
  const hand: Hand = { ...me.cards };
  if (id === null) delete hand[slot];
  else {
    if (cardOf(id).slot !== slot) throw new Error('Pas le bon emplacement');
    if (!cardLevel(s, id)) throw new Error('Tu n\'as pas encore cette carte');
    const other = bearer(out, id);
    if (other && other.id !== insectId) {
      other.cards = { ...other.cards };
      if (mine) other.cards[slot] = mine;
      else delete other.cards[slot];
    }
    hand[slot] = id;
  }
  me.cards = hand;
  return out;
}

/** Remplit les emplacements vides avec les meilleures cartes que personne de l'équipe ne porte. */
export function fillCards(s: GameState, ids: string[]): GameState {
  let out = s;
  for (const id of ids) {
    for (const slot of SLOT_IDS) {
      if (out.insects.find((i) => i.id === id)?.cards?.[slot]) continue;
      const usable = ownedCards(out).filter((c) => c.slot === slot && !ids.includes(bearer(out, c.id)?.id ?? ''));
      const best = usable.sort((a, b) => cardLevel(out, b.id) - cardLevel(out, a.id) || Number(!!bearer(out, a.id)) - Number(!!bearer(out, b.id)))[0];
      if (best) out = equip(out, id, slot, best.id);
    }
  }
  return out;
}

/**
 * Après une victoire : trois cartes à choisir, gardées dans la partie jusqu'au choix (même si on ferme le jeu).
 * Toujours la première fois qu'on bat un adversaire (`first`), sinon une fois par jour.
 */
export function offerCards(s: GameState, league: number, first: boolean): GameState {
  const book = bookOf(s);
  const today = Math.floor(s.day);
  if (!first && book.lastDay === today) return s;
  const rng = Rng.fromState(s.rngState);
  const pending = drawCards(book.levels, Math.min(4, league), rng);
  if (!pending.length) return s;
  const out = structuredClone(s);
  out.rngState = rng.state;
  out.cards = { ...structuredClone(book), pending };
  if (!first) out.cards.lastDay = today;
  return out;
}

export function takeCard(s: GameState, id: CardId): GameState {
  const out = structuredClone(s);
  const book = (out.cards = structuredClone(bookOf(s)));
  if (!book.pending?.includes(id)) throw new Error('Cette carte n\'est pas proposée');
  delete book.pending;
  book.levels[id] = Math.min(MAX_LEVEL, (book.levels[id] ?? 0) + 1);
  return out;
}

/** Ce que les cartes ajoutent aux qualités d'un insecte. */
export function cardStats(hand: Hand | undefined, levels: CardBook['levels']): Stats {
  const out: Stats = { force: 0, vitesse: 0, endurance: 0, agilite: 0 };
  for (const id of Object.values(hand ?? {})) if (levels[id]) out[cardOf(id).stat] += cardGain(levels[id]!);
  return out;
}
