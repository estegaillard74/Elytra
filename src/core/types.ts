import type { Anthill } from './anthill';
import type { PersonalityId } from './personality';

export type FamilyId = 'scarabee' | 'mante';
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
}

export interface Locus {
  id: string;
  label: string;
  alleles: Allele[];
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
  talent: 'charge' | 'eclair';
  /** Vit la nuit (dort le jour). */
  nocturnal: boolean;
  species: Species[];
}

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

export type FoodId = 'pomme' | 'seve' | 'grillon' | 'mouche' | 'vitamine' | 'miel' | 'proie';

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
  expeditions?: Expedition[];
  expeditionsDone?: number;
}
