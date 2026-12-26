import { cardOf, CARDS, SLOT_IDS } from './cards';
import { FAMILIES, FAMILY_IDS, speciesLocus } from './families';
import { stage } from './lifecycle';
import { makeSpec, STYLES, type FighterSpec, type FightStyle } from './melee';
import { Rng } from './rng';
import { makeRandomInsect } from './state';
import { STAT_KEYS, type ArenaProgress, type CardId, type FamilyId, type GameState, type Hand, type Insect } from './types';

export const LEAGUE1 = { raceReward: 40, fightReward: 50, minStat: 25, maxStat: 45, minHealth: 30 };

const RACE_NAMES = ['Brindille', 'Comète', 'Fusée des talus'];
const FIGHT_NAMES = ['Caillou', 'Grand Rouge', 'Mâchoire'];

function opponent(s: GameState, rng: Rng, family: FamilyId, name: string, level: number): Insect {
  const insect = makeRandomInsect({ ...s, nextId: 0 }, rng, family, { ageDays: 10 });
  const lo = LEAGUE1.minStat + level * 6;
  for (const k of STAT_KEYS) insect.inherited[k] = rng.int(lo, Math.min(LEAGUE1.maxStat, lo + 8));
  return { ...insect, id: `ligue-${name}`, name };
}

/** Les adversaires de la ligue 1, toujours les mêmes pour une partie, du plus facile au plus dur ; `mate` aide le troisième. */
export function leagueOpponents(s: GameState): { race: Insect[]; fight: Insect[]; mate: Insect } {
  const rng = new Rng((s.seed * 97 + 4242) >>> 0);
  return {
    race: RACE_NAMES.map((n, k) => opponent(s, rng, rng.chance(0.5) ? 'scarabee' : k === 2 ? 'sauteur' : 'mante', n, k)),
    fight: FIGHT_NAMES.map((n, k) => opponent(s, rng, k === 1 ? 'mante' : 'scarabee', n, k)),
    mate: opponent(s, rng, 'mante', 'Brin de Fer', 0),
  };
}

export function canCompete(s: GameState, id: string): { ok: true } | { ok: false; reason: string } {
  const insect = s.insects.find((i) => i.id === id);
  if (!insect || !insect.alive) return { ok: false, reason: 'Insecte introuvable' };
  if (stage(insect, FAMILIES[insect.family]) !== 'adulte') return { ok: false, reason: 'Pas encore adulte' };
  if (insect.awayUntilMs) return { ok: false, reason: 'En expédition' };
  if (insect.needs.sante < LEAGUE1.minHealth) return { ok: false, reason: 'Santé trop basse (30 minimum)' };
  if (insect.lastMatchDay === Math.floor(s.day)) return { ok: false, reason: 'Déjà concouru aujourd\'hui' };
  return { ok: true };
}

export function markCompeted(s: GameState, id: string): GameState {
  const out = structuredClone(s);
  const insect = out.insects.find((i) => i.id === id);
  if (insect) insect.lastMatchDay = Math.floor(out.day);
  return out;
}

// ---------- Les cinq ligues ----------

/** Un adversaire écrit à l'avance : son niveau est la moyenne de ses qualités de naissance. */
interface Foe {
  name: string;
  family: FamilyId;
  species: string;
  level: number;
  style?: FightStyle;
  /** Cartes qu'il porte : une lettre de plus à lire dans l'image, un insecte de plus en plus malin. */
  cards?: CardId[];
}

/** Un combat contre une équipe : l'adversaire principal et ceux qui l'accompagnent. */
interface Bout {
  foe: Foe;
  mates: Foe[];
  /** Force de toute l'équipe (points de vie et dégâts ×), réglée avec des milliers de combats automatiques. */
  power: number;
}

export interface League {
  id: string;
  label: string;
  raceReward: number;
  fightReward: number;
  championReward: number;
  /** Niveau des cartes de ses combattants (1 à 3). */
  cardLevel: number;
  /** Le champion se bat le dernier, après ses équipiers. */
  champion: Foe & { style: FightStyle };
  mates: Foe[];
  /** Force de l'équipe du champion. */
  power: number;
  /** Combat de champion : combien d'insectes, de combien de familles au moins. */
  team: number;
  families: number;
  /** Espèce des deux œufs offerts la première fois que son champion est battu. */
  gift: { family: FamilyId; species: string };
  race: Foe[];
  fight: Bout[];
}

const foe = (name: string, family: FamilyId, species: string, level: number, style?: FightStyle, cards?: CardId[]): Foe => ({ name, family, species, level, style, cards });

export const LEAGUES: League[] = [
  {
    id: 'bocal', label: 'Bocal', raceReward: LEAGUE1.raceReward, fightReward: LEAGUE1.fightReward, championReward: 250, cardLevel: 1, power: 1,
    champion: { name: 'Vieux Chêne', family: 'scarabee', species: 'rhino', level: 46, style: 'prudent', cards: ['carapace'] },
    mates: [foe('Glandine', 'mante', 'pres', 34)], team: 2, families: 1,
    gift: { family: 'scarabee', species: 'cerfVolant' },
    // les adversaires de cette ligue sont tirés au sort au début de la partie (leagueOpponents)
    race: [], fight: [],
  },
  {
    id: 'terrarium', label: 'Terrarium', raceReward: 60, fightReward: 75, championReward: 500, cardLevel: 1, power: 1.02,
    champion: { name: 'Dame Soie', family: 'araignee', species: 'mygaleRose', level: 62, style: 'ruse', cards: ['parade', 'venin'] },
    mates: [foe('Ourlet', 'araignee', 'loup', 48, 'equilibre'), foe('Cocon', 'scarabee', 'rhino', 50, 'prudent')], team: 3, families: 1,
    gift: { family: 'araignee', species: 'mygaleBleue' },
    race: [foe('Zigzag', 'araignee', 'sauteuse', 46), foe('Vent de sable', 'scorpion', 'sables', 51), foe('Flèche', 'mante', 'fantome', 56)],
    fight: [
      { foe: foe('Velue', 'araignee', 'loup', 46, 'equilibre', ['furie']), mates: [foe('Patte-folle', 'mante', 'pres', 42)], power: 1.21 },
      { foe: foe('Pince-fer', 'scorpion', 'bleu', 51, 'prudent', ['carapace']), mates: [foe('Sablier', 'scorpion', 'sables', 46)], power: 1.22 },
      { foe: foe('Gros Rhino', 'scarabee', 'rhino', 56, 'brutal', ['bousculade']), mates: [foe('Teigne', 'araignee', 'loup', 48), foe('Copeau', 'scarabee', 'rhino', 48)], power: 1.17 },
    ],
  },
  {
    id: 'serre', label: 'Serre', raceReward: 85, fightReward: 110, championReward: 800, cardLevel: 1, power: 1.13,
    champion: { name: 'Reine Ressort', family: 'sauteur', species: 'courtiliere', level: 72, style: 'vif', cards: ['bouclier', 'echo', 'harcele'] },
    mates: [foe('Bourdine', 'araignee', 'fleur', 64, 'ruse', ['venin']), foe('Lierre', 'mante', 'feuilleMorte', 67, 'equilibre', ['embuscade'])],
    team: 3, families: 2,
    gift: { family: 'sauteur', species: 'feuille' },
    race: [foe('Trèfle', 'sauteur', 'verte', 57), foe('Cavaleur', 'sauteur', 'voyageur', 62), foe('Éclair vert', 'sauteur', 'grillonBois', 67)],
    fight: [
      { foe: foe('Fumerolle', 'scarabee', 'bombardier', 57, 'ruse', ['sangsue']), mates: [foe('Vrille', 'sauteur', 'verte', 52), foe('Fougère', 'mante', 'feuilleMorte', 52)], power: 1.37 },
      { foe: foe('Ronce', 'mante', 'geante', 62, 'brutal', ['epines', 'critique']), mates: [foe('Bouton', 'araignee', 'fleur', 56), foe('Rosace', 'mante', 'pres', 56)], power: 1.31 },
      { foe: foe('Cisaille', 'scarabee', 'cerfVolant', 67, 'equilibre', ['bascule', 'eclabousse']), mates: [foe('Tuteur', 'scarabee', 'rhino', 60, 'prudent'), foe('Liseron', 'sauteur', 'verte', 60)], power: 1.25 },
    ],
  },
  {
    id: 'mare', label: 'Mare', raceReward: 115, fightReward: 145, championReward: 1200, cardLevel: 2, power: 1.03,
    champion: { name: 'Lame d\'Eau', family: 'mante', species: 'licorne', level: 82, style: 'brutal', cards: ['mue', 'glu', 'rage'] },
    mates: [foe('Roseau', 'sauteur', 'feuille', 74, 'vif', ['croc', 'depart']), foe('Vase', 'scorpion', 'empereur', 77, 'prudent', ['garde', 'brise'])],
    team: 3, families: 2,
    gift: { family: 'mante', species: 'orchidee' },
    race: [foe('Libellune', 'mante', 'fantome', 68), foe('Ricochet', 'sauteur', 'verte', 73), foe('Nénuphar', 'araignee', 'sauteuse', 78)],
    fight: [
      { foe: foe('Croque-boue', 'sauteur', 'courtiliere', 68, 'brutal', ['ancrage', 'tonnerre']), mates: [foe('Têtard', 'sauteur', 'verte', 62), foe('Limon', 'scorpion', 'bleu', 62)], power: 1.23 },
      { foe: foe('Ombre bleue', 'araignee', 'mygaleBleue', 73, 'ruse', ['camouflage', 'glu']), mates: [foe('Reflet', 'araignee', 'sauteuse', 67, 'vif'), foe('Brouillard', 'mante', 'fantome', 67)], power: 1.27 },
      { foe: foe('Yeux d\'or', 'mante', 'ocelles', 78, 'vif', ['reflexe', 'depart', 'premier']), mates: [foe('Galet', 'scarabee', 'cerfVolant', 72, 'prudent', ['ancrage']), foe('Plouf', 'sauteur', 'feuille', 72)], power: 1.26 },
    ],
  },
  {
    id: 'montagne', label: 'Montagne', raceReward: 150, fightReward: 190, championReward: 1800, cardLevel: 2, power: 1.01,
    champion: { name: 'Roi des Cimes', family: 'scorpion', species: 'queueFeu', level: 94, style: 'ruse', cards: ['sursaut', 'venin', 'festin'] },
    mates: [foe('Avalanche', 'scarabee', 'hercule', 86, 'brutal', ['carapace', 'bousculade']), foe('Brume', 'araignee', 'veuve', 88, 'ruse', ['soigneur', 'relais'])],
    team: 3, families: 3,
    gift: { family: 'scorpion', species: 'queueFeu' },
    race: [foe('Bourrasque', 'sauteur', 'voyageur', 79), foe('Chamois', 'sauteur', 'verte', 84), foe('Foudre', 'mante', 'ocelles', 89)],
    fight: [
      { foe: foe('Givre', 'mante', 'licorne', 80, 'vif', ['parade', 'bascule', 'serie']), mates: [foe('Flocon', 'sauteur', 'feuille', 75, 'vif', ['croc']), foe('Congère', 'scarabee', 'rhino', 75, 'prudent', ['rosee'])], power: 1.19 },
      { foe: foe('Précipice', 'scarabee', 'atlas', 87, 'brutal', ['epines', 'tonnerre', 'rage']), mates: [foe('Éboulis', 'scarabee', 'cerfVolant', 80, 'brutal', ['bousculade']), foe('Corniche', 'araignee', 'mygaleBleue', 80, 'ruse', ['cercle'])], power: 1.12 },
      { foe: foe('Roc', 'scarabee', 'goliath', 82, 'prudent', ['ancrage', 'patience', 'colosse']), mates: [foe('Gravier', 'scorpion', 'empereur', 77, 'prudent', ['garde']), foe('Vertige', 'mante', 'fantome', 77, 'vif', ['embuscade'])], power: 1.11 },
    ],
  },
];

/** Force des adversaires de la ligue 1, combat après combat : un débutant doit gagner les premiers. */
const FIRST_POWER = [1, 1.02, 1.06];

/** Tournoi final : les cinq champions en trois vagues, avec la même équipe. */
export const FINAL = { label: 'Tournoi final', team: 3, families: 3, reward: 2500, level: 80, power: 0.98, heal: 0.4 };
/** Épreuves à gagner dans une ligue (sur six) pour pouvoir défier son champion. */
export const WINS_FOR_CHAMPION = 4;
/** Part du gain quand on rebat un adversaire, un champion ou le tournoi final. */
export const REMATCH = 0.25;

/** Tournoi sans fin, ouvert après le tournoi final : des vagues de trois adversaires, on tient le plus longtemps possible. */
export const ENDLESS = {
  label: 'Tournoi sans fin', team: 3, families: 3,
  /** Qualités et force de la première vague, puis ce qu'elles gagnent à chaque vague. */
  level: 70, step: 5, power: 0.8, powerStep: 0.16, size: 3,
  /** Pièces par adversaire battu, et part de vie reprise entre deux vagues. */
  reward: 35, heal: 0.3,
};

export type MatchKind = 'race' | 'fight' | 'champion' | 'final' | 'endless';

export function arenaOf(s: GameState): ArenaProgress {
  return s.arena ?? { wins: [], champions: 0, finals: 0 };
}

/** Un adversaire écrit à l'avance devient un insecte, toujours le même. */
function build(f: Foe, seed: number): Insect {
  const rng = new Rng(seed >>> 0);
  const insect = makeRandomInsect({ nextId: 0, day: 0 } as GameState, rng, f.family, { ageDays: 10, species: f.species });
  for (const k of STAT_KEYS) insect.inherited[k] = Math.min(100, f.level + rng.int(-3, 3));
  return { ...insect, id: `ligue-${f.name}`, name: f.name };
}

export interface Opponent {
  insect: Insect;
  style: FightStyle;
  /** Points de vie et dégâts (×). */
  power: number;
  cardLevel: number;
}

/** Un combat prêt à être joué : l'adversaire principal et les vagues d'ennemis. */
export interface Fight {
  boss: Opponent;
  waves: Opponent[][];
}

export function raceOpponents(s: GameState, league: number): Insect[] {
  if (league === 0) return leagueOpponents(s).race;
  return LEAGUES[league].race.map((f, k) => build(f, league * 100 + k));
}

/** Le quatrième concurrent des courses, un par ligue. */
const EXTRA_RACERS: Foe[] = [
  foe('Gravelot', 'araignee', 'loup', 30), foe('Copal', 'scarabee', 'rhino', 50), foe('Pollen', 'araignee', 'fleur', 62),
  foe('Clapotis', 'scorpion', 'bleu', 73), foe('Névé', 'scarabee', 'cerfVolant', 84),
];

/** Les quatre concurrents d'une course : l'adversaire du jour d'abord, puis trois autres un peu moins doués que lui. */
export function raceField(s: GameState, league: number, n: number): Insect[] {
  const all = raceOpponents(s, league);
  const mean = (i: Insect) => STAT_KEYS.reduce((t, k) => t + i.inherited[k], 0) / STAT_KEYS.length;
  const goal = mean(all[n]) - 4;
  const others = [...all.filter((_, k) => k !== n), build(EXTRA_RACERS[league], league * 100 + 9)];
  return [all[n], ...others.map((i) => {
    const shift = Math.round(goal - mean(i));
    const inherited = { ...i.inherited };
    for (const k of STAT_KEYS) inherited[k] = Math.max(1, Math.min(100, inherited[k] + shift));
    return { ...i, inherited };
  })];
}

function rival(f: Foe, seed: number, power: number, cardLevel: number): Opponent {
  const cards: Hand = {};
  for (const id of f.cards ?? []) cards[cardOf(id).slot] = id;
  return { insect: { ...build(f, seed), cards }, style: f.style ?? 'equilibre', power, cardLevel };
}

/** Les trois combats d'une ligue. Le meneur se tient au milieu de son équipe. */
export function leagueFights(s: GameState, league: number): Fight[] {
  const line = (boss: Opponent, mates: Opponent[]): Fight => ({ boss, waves: [mates.length > 1 ? [mates[0], boss, ...mates.slice(1)] : [boss, ...mates]] });
  if (league === 0) {
    const { fight, mate } = leagueOpponents(s);
    const plain = (insect: Insect, k: number): Opponent => ({ insect, style: 'equilibre', power: FIRST_POWER[k], cardLevel: 1 });
    return fight.map((insect, k) => line(plain(insect, k), k === 2 ? [plain(mate, k)] : []));
  }
  const l = LEAGUES[league];
  return l.fight.map((b, k) => line(rival(b.foe, league * 100 + 10 + k, b.power, l.cardLevel), b.mates.map((f, j) => rival(f, league * 1000 + k * 10 + j, b.power, l.cardLevel))));
}

/** Le champion d'une ligue et ses équipiers. */
export function championFight(league: number): Fight {
  const l = LEAGUES[league];
  const boss = rival(l.champion, league * 100 + 20 + l.mates.length, l.power, l.cardLevel);
  const mates = l.mates.map((f, k) => rival(f, league * 100 + 20 + k, l.power, l.cardLevel));
  return { boss, waves: [mates.length > 1 ? [mates[0], boss, ...mates.slice(1)] : [boss, ...mates]] };
}

/** Le tournoi final : deux champions, deux autres, puis le Roi des Cimes et sa garde. */
export function finalFight(): Fight {
  // ils se sont entraînés depuis la dernière fois
  const kings = LEAGUES.map((l, k) => rival({ ...l.champion, level: Math.max(l.champion.level, FINAL.level + 4 * k) }, 900 + k, FINAL.power, 3));
  const guard = LEAGUES[4].mates.map((f, k) => rival(f, 910 + k, FINAL.power, 2));
  return { boss: kings[4], waves: [[kings[0], kings[1]], [kings[2], kings[3]], [guard[0], kings[4], guard[1]]] };
}

const ENDLESS_NAMES = ['Rafale', 'Mastoc', 'Éclisse', 'Grondin', 'Pelote', 'Sabre', 'Tonnerre', 'Ombrelle', 'Rocaille', 'Vif-argent'];

/** La n-ième vague (à partir de 0) du tournoi sans fin, différente à chaque tournoi (`seed`). */
export function endlessWave(n: number, seed: number): Opponent[] {
  const rng = new Rng((seed + n * 7919) >>> 0);
  return Array.from({ length: ENDLESS.size }, (_, k) => {
    const family = rng.pick(FAMILY_IDS);
    const species = rng.pick(speciesLocus(FAMILIES[family]).alleles).id;
    // une carte de plus toutes les deux vagues, jusqu'à trois
    const cards = SLOT_IDS.slice(0, Math.min(3, 1 + Math.floor(n / 2))).map((slot) => rng.pick(CARDS.filter((c) => c.slot === slot)).id);
    const f = foe(ENDLESS_NAMES[(n * ENDLESS.size + k) % ENDLESS_NAMES.length], family, species, Math.min(100, ENDLESS.level + ENDLESS.step * n), rng.pick(Object.keys(STYLES) as FightStyle[]), cards);
    return rival(f, seed + n * 10 + k, ENDLESS.power + ENDLESS.powerStep * n, 2);
  });
}

/** Un adversaire de l'arène prêt pour la mêlée. */
export function rivalSpec(o: Opponent): FighterSpec {
  const levels = Object.fromEntries(Object.values(o.insect.cards ?? {}).map((id) => [id, o.cardLevel]));
  return makeSpec(o.insect, levels, { hp: o.power, dmg: o.power, style: o.style });
}

export function endlessOpen(s: GameState): boolean {
  return arenaOf(s).finals > 0;
}

/** Fin du tournoi sans fin : des pièces par adversaire battu, pas de blessure ; un trophée chacun pour un nouveau record. */
export function applyEndless(s: GameState, ids: string[], beaten: number): GameState {
  const out = structuredClone(s);
  const a = (out.arena = structuredClone(arenaOf(s)));
  out.money += beaten * ENDLESS.reward;
  if (beaten > (a.best ?? 0)) {
    a.best = beaten;
    for (const i of out.insects) if (ids.includes(i.id)) i.trophies += 1;
  }
  return out;
}

/** Ligues ouvertes : la première, puis une de plus par champion battu. Le tournoi final après les cinq. */
export function isOpen(s: GameState, league: number): boolean {
  return league <= arenaOf(s).champions;
}

const winKey = (league: number, name: string) => `${LEAGUES[league].id}:${name}`;

export function hasBeaten(s: GameState, league: number, name: string): boolean {
  return arenaOf(s).wins.includes(winKey(league, name));
}

/** Épreuves gagnées dans une ligue (hors champion), sur six. */
export function leagueWins(s: GameState, league: number): number {
  const prefix = `${LEAGUES[league].id}:`;
  return arenaOf(s).wins.filter((w) => w.startsWith(prefix)).length;
}

export function canChallenge(s: GameState, league: number): boolean {
  return isOpen(s, league) && (league < arenaOf(s).champions || leagueWins(s, league) >= WINS_FOR_CHAMPION);
}

/** Gain d'une épreuve : un adversaire (`name`) ou un champion déjà battu rapporte moins. */
export function matchReward(s: GameState, kind: MatchKind, league: number, name?: string): number {
  const a = arenaOf(s);
  if (kind === 'endless') return ENDLESS.reward;
  if (kind === 'final') return Math.round(FINAL.reward * (a.finals > 0 ? REMATCH : 1));
  const l = LEAGUES[league];
  if (kind === 'champion') return Math.round(l.championReward * (league < a.champions ? REMATCH : 1));
  return Math.round((kind === 'race' ? l.raceReward : l.fightReward) * (name && hasBeaten(s, league, name) ? REMATCH : 1));
}

/** Combien d'insectes au plus, et de combien de familles au moins. `foes` : nombre d'adversaires (épreuves des ligues). */
export function teamRule(kind: MatchKind, league: number, foes = 1): { size: number; families: number } {
  if (kind === 'final') return { size: FINAL.team, families: FINAL.families };
  if (kind === 'endless') return { size: ENDLESS.team, families: ENDLESS.families };
  if (kind === 'champion') return { size: LEAGUES[league].team, families: LEAGUES[league].families };
  return { size: foes, families: 1 };
}

/** On peut venir à moins que le maximum (c'est plus dur), mais avec assez de familles. */
export function checkTeam(s: GameState, ids: string[], rule: { size: number; families: number }): { ok: true } | { ok: false; reason: string } {
  const n = new Set(ids).size;
  if (n !== ids.length || n > rule.size) return { ok: false, reason: `${rule.size} insecte${rule.size > 1 ? 's' : ''} au plus` };
  if (!n) return { ok: false, reason: 'Choisis un insecte' };
  for (const id of ids) {
    const c = canCompete(s, id);
    if (!c.ok) return c;
  }
  const families = new Set(ids.map((id) => s.insects.find((i) => i.id === id)!.family)).size;
  if (families < rule.families) return { ok: false, reason: `Il faut ${rule.families} familles différentes` };
  return { ok: true };
}

/** Œufs offerts par un champion : un mâle et une femelle, un peu plus doués que des œufs ordinaires. */
export const GIFT_BONUS_PER_LEAGUE = 8;

function giveEggs(out: GameState, league: number): void {
  const rng = Rng.fromState(out.rngState);
  const { family, species } = LEAGUES[league].gift;
  for (const sex of ['M', 'F'] as const) {
    const egg = makeRandomInsect(out, rng, family, { sex, species });
    for (const k of STAT_KEYS) egg.inherited[k] = Math.min(100, egg.inherited[k] + GIFT_BONUS_PER_LEAGUE * (league + 1));
    egg.ageDays = 0;
    egg.bornDay = out.day;
    egg.name = 'Œuf';
    egg.enclosureId = out.enclosures[0].id;
    out.insects.push(egg);
  }
  out.rngState = rng.state;
}

/** Note une victoire : épreuve gagnée, champion battu (ligue suivante ouverte, œufs offerts) ou tournoi remporté. */
export function recordWin(s: GameState, kind: MatchKind, league: number, name: string): GameState {
  const out = structuredClone(s);
  const a = (out.arena = structuredClone(arenaOf(s)));
  if (kind === 'final') a.finals += 1;
  else if (kind === 'champion') {
    if (league === a.champions) {
      a.champions += 1;
      giveEggs(out, league);
    }
  } else if (!a.wins.includes(winKey(league, name))) a.wins.push(winKey(league, name));
  return out;
}

/** Arrivée d'une course : `prize` compte tout ce qu'elle rapporte, un trophée seulement pour le premier. */
export function applyRaceResult(s: GameState, insectId: string, won: boolean, prize: number): GameState {
  const out = structuredClone(s);
  const insect = out.insects.find((i) => i.id === insectId);
  if (!insect) throw new Error('Insecte introuvable');
  if (won) insect.trophies += 1;
  out.money += prize;
  return out;
}

/**
 * Inscription à une course, au choix et seulement pour son propre insecte : on la paie au départ,
 * et plus elle est chère, plus le podium rapporte. Elle suit le gain de la course (petite contre un adversaire déjà battu).
 */
export const RACE_ENTRIES = [
  { id: 'petite', label: 'Petite', share: 0.2 },
  { id: 'moyenne', label: 'Moyenne', share: 0.4 },
  { id: 'grosse', label: 'Grosse', share: 0.6 },
] as const;
export type RaceEntry = (typeof RACE_ENTRIES)[number]['id'];

/** Ce que l'inscription rend au premier, au deuxième et au troisième. */
export const ENTRY_PRIZES = [2, 1, 0.5];

export function entryFee(entry: RaceEntry | undefined, reward: number): number {
  const e = RACE_ENTRIES.find((x) => x.id === entry);
  return e ? Math.max(1, Math.round(reward * e.share)) : 0;
}

/** Pièces gagnées à cette place : le gain de la course pour le premier, plus ce que rend l'inscription. */
export function racePrize(place: number, reward: number, fee: number): number {
  return (place === 1 ? reward : 0) + Math.floor(fee * (ENTRY_PRIZES[place - 1] ?? 0));
}

/** Départ d'une course : l'insecte a concouru aujourd'hui, et l'inscription est payée. */
export function startRace(s: GameState, insectId: string, fee: number): GameState {
  if (fee > s.money) throw new Error('Pas assez de pièces pour cette inscription');
  const out = markCompeted(s, insectId);
  out.money -= fee;
  return out;
}

const DEFEAT_HEALTH_LOSS = 20;
const DEFEAT_HEALTH_FLOOR = 10;

/** Fin d'un combat : un trophée pour chacun, ou des blessures pour ceux qui sont tombés. */
export function applyTeamResult(s: GameState, ids: string[], fallen: string[], won: boolean, reward: number): GameState {
  const out = structuredClone(s);
  if (won) out.money += reward;
  for (const id of ids) {
    if (won) {
      const insect = out.insects.find((i) => i.id === id);
      if (insect) insect.trophies += 1;
    }
    const hurt = fallen.includes(id) && out.insects.find((i) => i.id === id);
    if (hurt) hurt.needs.sante = Math.max(Math.min(hurt.needs.sante, DEFEAT_HEALTH_FLOOR), hurt.needs.sante - DEFEAT_HEALTH_LOSS);
  }
  return out;
}
