import { FAMILIES } from './families';
import { speciesOf } from './genetics';
import { personalityOf } from './personality';
import type { Insect } from './types';

/**
 * Le cycle jour/nuit a été retiré du jeu (demande d'Esteban, 19/12/2026).
 * Reste ici le seul trait « de nuit » des espèces, affiché dans le bestiaire.
 */

/** Vit-il la nuit ? Araignées, scorpions, lanternes et noctambules. */
export function isNocturnal(insect: Pick<Insect, 'id' | 'family' | 'personality'> & { genome?: Insect['genome'] }): boolean {
  const family = FAMILIES[insect.family];
  const species = insect.genome ? speciesOf(family, insect.genome) : undefined;
  return family.nocturnal || species?.nocturnal === true || personalityOf(insect) === 'noctambule';
}
