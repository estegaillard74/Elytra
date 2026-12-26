import type { Anthill } from './anthill';
import type { CardBook } from './cards';
import type { RaceBook } from './raceCards';
import type { PersonalityId } from './personality';

export type FamilyId = 'scarabee' | 'mante' | 'araignee' | 'scorpion' | 'sauteur';

/** Rareté d'une espèce : plus elle est rare, plus elle est chère, belle et lente à grandir. */
export type Rarity = 'commune' | 'peu-commune' | 'rare' | 'legendaire';

/** Pouvoir propre à une espèce (voir core/powers.ts). */
export type PowerId =
  | 'mangeCrottes' | 'mutation' | 'chargeForte' | 'pince' | 'lumiere' | 'jet' | 'assomme' | 'encaisse' | 'rage'
  | 'esquive' | 'premier' | 'eclairFort' | 'licorne' | 'peur' | 'mouches' | 'soieOr' | 'creuse' | 'portee'
  | 'longevite' | 'venin' | 'veninFort' | 'urticant' | 'chaleur' | 'calme' | 'chant' | 'reproRapide'
  | 'grandBond' | 'voyageur' | 'colosse';
export type Sex = 'M' | 'F';
export type StatKey = 'force' | 'vitesse' | 'endurance' | 'agilite';
export type Stats = Record<StatKey, number>;

export const STAT_KEYS: readonly StatKey[] = ['force', 'vitesse', 'endurance', 'agilite'];
export const STAT_LABELS: Record<StatKey, string> = {
  force: 'Force',
  vitesse: 'Vitesse',
  endurance: 'Endurance',
  agilite: 'Agilité',
};

export interface Allele {
  id: string;
  label: string;
  dominance: number;
  mutant: boolean;
  statBonus?: Partial<Stats>;
  rare?: boolean;
  /** Pour une espèce : sa rareté, son pouvoir, sa beauté (visiteurs) et le texte de son pouvoir. */
  rarity?: Rarity;
  power?: PowerId;
  powerText?: string;
  beauty?: number;
  /** Pour une espèce : les versions qu'elle impose aux autres gènes (dessin et qualités). */
  look?: Record<string, string>;
  /** Pour une espèce : détails de dessin en plus (mandibules, lueur…). */
  extras?: string[];
  /** Pour une espèce de jour : elle vit pourtant la nuit. */
  nocturnal?: boolean;
}

export interface Locus {
  id: string;
  label: string;
  alleles: Allele[];
  /** L'espèce : transmise telle quelle, jamais de mutation, pas montrée comme un gène. */
  fixed?: boolean;
}

/** Pour chaque gène : la version reçue de chaque parent. */
export type Genome = Record<string, [string, string]>;

export interface Species {
  name: string;
  when: Record<string, string>;
}

export interface Family {
  id: FamilyId;
  label: string;
  loci: Locus[];
  baseStats: Stats;
  foods: string[];
  talent: TalentId;
  /** Texte court du talent de combat. */
  talentText: string;
  /** Vit la nuit (dort le jour). */
  nocturnal: boolean;
  species: Species[];
}

export type TalentId = 'charge' | 'eclair' | 'toile' | 'dard' | 'bond' | 'jet';

/** Talent en course : comme en combat, ou un coup de collier pour qui n'en a pas. */
export type RaceTalentId = TalentId | 'collier';

/** Emplacement d'une carte de combat : défense, talent ou attaque. */
export type CardSlot = 'd' | 't' | 'a';

/** Cartes de combat (voir core/cards.ts). */
export type CardId =
  | 'reflexe' | 'carapace' | 'garde' | 'rosee' | 'repli' | 'parade' | 'epines' | 'bouclier' | 'soigneur' | 'mue' | 'ancrage'
  | 'sursaut' | 'camouflage' | 'cercle'
  | 'furie' | 'contre' | 'balaie' | 'froid' | 'bascule' | 'venin' | 'echo' | 'sangsue' | 'glu' | 'depart' | 'relais' | 'tonnerre' | 'patience'
  | 'embuscade' | 'meute' | 'grace' | 'bousculade' | 'serie' | 'colosse' | 'croc' | 'morsure' | 'harcele' | 'critique' | 'eclabousse'
  | 'rage' | 'brise' | 'premier' | 'festin';

/** Emplacement d'une carte de course : départ, piste ou arrivée. */
export type RaceSlot = 'd' | 'p' | 'a';

/** Cartes de course (voir core/raceCards.ts). */
export type RaceCardId =
  | 'fusee' | 'bourru' | 'crampons' | 'teteDure' | 'gourmand' | 'sillage' | 'ressort' | 'glisse' | 'souffle' | 'revanche' | 'echappee' | 'encore';

export type RaceHand = Partial<Record<RaceSlot, RaceCardId>>;

/** Les cartes portées par un insecte : une par emplacement. */
export type Hand = Partial<Record<CardSlot, CardId>>;

/** Coup spécial appris d'un champion (voir core/techniques.ts). */
export type TechniqueId = 'carapace' | 'fil' | 'contre' | 'lames' | 'venin';

export interface Needs {
  faim: number;
  bienEtre: number;
  sante: number;
}

export interface Insect {
  id: string;
  name: string;
  family: FamilyId;
  sex: Sex;
  genome: Genome;
  inherited: Stats;
  training: Stats;
  bornDay: number;
  ageDays: number;
  needs: Needs;
  statsHidden: boolean;
  observedDays: number;
  exceptional: boolean;
  restUntilDay: number;
  lastTrainingDay: number;
  trophies: number;
  alive: boolean;
  parents?: [string, string];
  /** Jour (entier) de sa dernière course ou de son dernier combat. */
  lastMatchDay?: number;
  /** Caractère, hérité des parents (absent dans les très vieilles sauvegardes). */
  personality?: PersonalityId;
  /** Enclos où il vit (le premier si absent). */
  enclosureId?: string;
  /** Technique apprise d'un champion. */
  technique?: TechniqueId;
  /** Cartes de combat qu'il porte. */
  cards?: Hand;
  /** Cartes de course choisies pour lui (sinon les meilleures du joueur). */
  raceCards?: RaceHand;
  /** En expédition jusqu'à cette heure (vraie heure, en ms). */
  awayUntilMs?: number;
}

export type ColonyId = 'ruche' | 'fourmiliere';

export interface Colony {
  /** Niveau de la reine (1 à 5). */
  level: number;
  /** Production en attente (fractionnaire). */
  stock: number;
}

export type ExpeditionPlace = 'prairie' | 'foret' | 'mare' | 'montagne';

export interface Expedition {
  insectId: string;
  place: ExpeditionPlace;
  startMs: number;
  endMs: number;
  /** Parti chercher l'œuf légendaire de sa famille. */
  legend?: boolean;
}

/** Un insecte disparu, conservé dans la salle des trophées. */
export interface Trophy {
  id: string;
  name: string;
  family: FamilyId;
  sex: Sex;
  species: string;
  genome: Genome;
  personality?: PersonalityId;
  wins: number;
  ageDays: number;
  diedDay: number;
  parents?: [string, string];
  stats: Stats;
}

export interface Visits {
  /** Pièces dans la tirelire. */
  box: number;
  gifts: Record<string, number>;
  log: { day: number; visitors: string[]; coins: number }[];
}

export interface Enclosure {
  id: string;
  kind: 'bocal' | 'terrarium' | 'serre';
  name: string;
  substrat: string;
  plants: string[];
  decor: string[];
  /** Lampe chauffante installée, et sa température (°C). */
  lamp: boolean;
  heat: number;
  /** Brumisateur installé, et l'humidité qu'il ajoute. */
  mister: boolean;
  mist: number;
}

export type FoodId = 'pomme' | 'seve' | 'ver' | 'mouche' | 'vitamine' | 'miel' | 'proie' | 'salade';

export interface Dropping {
  id: string;
  x: number;
  y: number;
  enclosureId?: string;
}

export interface PlacedFood {
  id: string;
  food: FoodId;
  x: number;
  y: number;
  enclosureId?: string;
}

export interface Offer {
  id: string;
  insect: Insect;
  price: number;
  mystery: boolean;
}

export interface VendorVisit {
  arrivesDay: number;
  leavesDay: number;
  offers: Offer[];
  gift?: Insect[];
}

export interface Codex {
  seen: Record<FamilyId, { species: string[]; alleles: string[] }>;
  ancestors: { name: string; family: FamilyId; species: string; diedDay: number }[];
}

/** Étapes de la première partie guidée (voir core/tutorial.ts). */
export type TutorialStep = 'bienvenue' | 'acheter' | 'nourrir' | 'pondre' | 'course' | 'eclosion' | 'fin';

export interface ArenaProgress {
  /** Épreuves gagnées au moins une fois (clé « ligue:adversaire »). */
  wins: string[];
  /** Champions battus : la ligue suivante est ouverte. */
  champions: number;
  /** Tournois finaux remportés. */
  finals: number;
  /** Tournoi sans fin : record d'adversaires battus à la suite. */
  best?: number;
}

/** Commande d'un client : un adulte de cette famille qui montre ces caractères. */
export interface Order {
  id: string;
  client: string;
  family: FamilyId;
  /** Gène et version demandés. */
  needs: [string, string][];
  /** Prime ajoutée au prix. */
  bonus: number;
}

export interface GameState {
  version: 1;
  seed: number;
  rngState: number;
  /** Jour de jeu, fractionnaire. */
  day: number;
  speed: 1 | 2 | 4;
  money: number;
  insects: Insect[];
  enclosures: Enclosure[];
  foods: PlacedFood[];
  droppings: Dropping[];
  inventory: Record<string, number>;
  mutationChance: Record<FamilyId, number>;
  births: number;
  microscope: boolean;
  loupe: boolean;
  mantisGiftDone: boolean;
  vendor: VendorVisit | null;
  codex: Codex;
  lastSeenMs: number;
  nextId: number;
  /** Amitié entre deux insectes (clé « a|b »), de 0 à 100. */
  affinities?: Record<string, number>;
  colonies?: Partial<Record<ColonyId, Colony>>;
  /** Fourmilières (une par espèce de reine). */
  anthills?: Anthill[];
  trophyRoom?: Trophy[];
  visits?: Visits;
  /** Arène : épreuves gagnées, champions battus et tournois finaux remportés. */
  arena?: ArenaProgress;
  /** Cartes de combat gagnées (voir core/cards.ts). */
  cards?: CardBook;
  /** Cartes de course gagnées (voir core/raceCards.ts). */
  raceCards?: RaceBook;
  /** Commandes de clients affichées au marché, et nombre livré. */
  orders?: Order[];
  ordersDone?: number;
  expeditions?: Expedition[];
  expeditionsDone?: number;
  /** Première partie guidée ; absent quand elle est finie ou passée. */
  tutorial?: { step: TutorialStep; pommes?: number };
}
