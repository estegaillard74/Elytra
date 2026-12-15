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
}
