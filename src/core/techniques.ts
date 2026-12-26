import { FAMILIES } from './families';
import { arenaOf } from './league';
import { stage } from './lifecycle';
import type { GameState, TechniqueId } from './types';

/** Un coup spécial appris d'un champion : une seule fois par combat, tout seul, au bon moment. */
export interface Technique {
  id: TechniqueId;
  label: string;
  text: string;
}

/** Dans l'ordre des ligues : chaque champion battu apprend la sienne. */
export const TECHNIQUES: Technique[] = [
  { id: 'carapace', label: 'Carapace', text: 'Presque à terre, il reprend 25 % de sa vie.' },
  { id: 'fil', label: 'Fil de soie', text: 'Ligote un ennemi juste avant son coup fort.' },
  { id: 'contre', label: 'Contre-bond', text: 'Interrompt un coup fort et frappe plus de deux fois plus fort.' },
  { id: 'lames', label: 'Double lame', text: 'Deux gros coups d\'un seul geste.' },
  { id: 'venin', label: 'Venin des cimes', text: 'Un coup, puis un gros poison qui dure.' },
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
