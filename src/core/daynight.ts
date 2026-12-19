import { FAMILIES } from './families';
import { speciesOf } from './genetics';
import { personalityOf } from './personality';
import type { Insect } from './types';

/** Chaque jour de jeu : le jour de 0 à 0,7, la nuit de 0,7 à 1 (aube et crépuscule autour). */
export const NIGHT_START = 0.7;
export const DAWN_END = 0.06;
const TWILIGHT = 0.06;

export type Phase = 'aube' | 'jour' | 'crepuscule' | 'nuit';

export const PHASE_LABELS: Record<Phase, string> = {
  aube: 'aube',
  jour: 'jour',
  crepuscule: 'crépuscule',
  nuit: 'nuit',
};

function frac(day: number): number {
  return ((day % 1) + 1) % 1;
}

export function phase(day: number): Phase {
  const f = frac(day);
  if (f >= NIGHT_START) return 'nuit';
  if (f < DAWN_END) return 'aube';
  if (f >= NIGHT_START - TWILIGHT) return 'crepuscule';
  return 'jour';
}

export function isNight(day: number): boolean {
  return phase(day) === 'nuit';
}

/** Obscurité de 0 (plein jour) à 1 (pleine nuit), avec des transitions douces. */
export function darkness(day: number): number {
  const f = frac(day);
  if (f >= NIGHT_START) return 1;
  if (f < DAWN_END) return 1 - f / DAWN_END;
  if (f >= NIGHT_START - TWILIGHT) return (f - (NIGHT_START - TWILIGHT)) / TWILIGHT;
  return 0;
}

/** Vit-il la nuit ? Araignées, scorpions, lanternes et noctambules. */
export function isNocturnal(insect: Pick<Insect, 'id' | 'family' | 'personality'> & { genome?: Insect['genome'] }): boolean {
  const family = FAMILIES[insect.family];
  const species = insect.genome ? speciesOf(family, insect.genome) : undefined;
  return family.nocturnal || species?.nocturnal === true || personalityOf(insect) === 'noctambule';
}

/** Dort-il en ce moment ? Un insecte de nuit dort le jour, et inversement (pas à l'aube ni au crépuscule). */
export function isAsleep(insect: Pick<Insect, 'id' | 'family' | 'personality'> & { genome?: Insect['genome'] }, day: number): boolean {
  const p = phase(day);
  if (p === 'aube' || p === 'crepuscule') return false;
  return isNocturnal(insect) ? p === 'jour' : p === 'nuit';
}

/** En dormant, il a faim moins vite. */
export const SLEEP_HUNGER_FACTOR = 0.5;

/** Course de nuit : les insectes de nuit vont plus vite, les autres moins. */
export function nightRaceFactor(insect: Pick<Insect, 'id' | 'family' | 'personality'> & { genome?: Insect['genome'] }): number {
  return isNocturnal(insect) ? 1.08 : 0.94;
}
