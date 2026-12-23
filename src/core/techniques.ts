import { FAMILIES } from './families';
import { arenaOf } from './league';
import { stage } from './lifecycle';
import type { GameState, TechniqueId } from './types';

/** Un coup spécial appris d'un champion : une seule fois par combat. */
export interface Technique {
  id: TechniqueId;
  label: string;
  text: string;
}

/** Dans l'ordre des ligues : chaque champion battu apprend la sienne. */
export const TECHNIQUES: Technique[] = [
  { id: 'carapace', label: 'Carapace', text: 'Se protège et reprend 25 % de ses points de vie.' },
  { id: 'fil', label: 'Fil de soie', text: 'L\'adversaire perd deux tours, même son coup fort.' },
  { id: 'contre', label: 'Contre-bond', text: 'Évite tous les coups du tour, puis riposte deux fois plus fort.' },
  { id: 'lames', label: 'Double lame', text: 'Deux coups qui touchent à tous les coups.' },
  { id: 'venin', label: 'Venin des cimes', text: 'Un coup sûr, puis un gros poison pendant 4 tours.' },
];

export function techniqueOf(id: TechniqueId): Technique {
  return TECHNIQUES.find((t) => t.id === id)!;
}

/** Les techniques connues de l'éleveur : une par champion battu. */
export function knownTechniques(s: GameState): Technique[] {
  return TECHNIQUES.slice(0, arenaOf(s).champions);
}

/** Apprend une technique à un adulte (une seule à la fois) : ça prend sa séance du jour. */
export function teach(s: GameState, insectId: string, id: TechniqueId): GameState {
  const out = structuredClone(s);
  const insect = out.insects.find((i) => i.id === insectId);
  if (!insect || !insect.alive) throw new Error('Insecte introuvable');
  if (!knownTechniques(out).some((t) => t.id === id)) throw new Error('Bats d\'abord le champion qui l\'enseigne');
  if (stage(insect, FAMILIES[insect.family]) !== 'adulte') throw new Error('Seuls les adultes s\'entraînent');
  if (insect.awayUntilMs) throw new Error('Il est en expédition');
  if (insect.technique === id) throw new Error('Il la connaît déjà');
  if (insect.lastTrainingDay === Math.floor(out.day)) throw new Error('Déjà entraîné aujourd\'hui');
  insect.technique = id;
  insect.lastTrainingDay = Math.floor(out.day);
  return out;
}
