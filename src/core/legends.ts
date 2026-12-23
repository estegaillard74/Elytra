import { FAMILIES } from './families';
import { expressed, findAllele, speciesOf } from './genetics';
import { arenaOf } from './league';
import type { Rng } from './rng';
import { makeRandomInsect } from './state';
import { STAT_KEYS, type Allele, type FamilyId, type GameState, type Insect } from './types';

/**
 * Les cinq légendaires. Battre le champion d'une ligue donne l'indice du sien : il faut faire naître un insecte
 * qui montre deux caractères rares, puis l'envoyer dans une expédition de 4 h dont il rapporte l'œuf.
 */
export interface Legend {
  family: FamilyId;
  species: string;
  /** Là où il se cache. */
  place: string;
  /** Les deux caractères à montrer : gène et version. */
  needs: [string, string][];
  /** Ce que dit le champion battu. */
  clue: string;
}

/** Dans l'ordre des ligues. */
export const LEGENDS: Legend[] = [
  { family: 'scarabee', species: 'titan', place: 'Vieille forêt', needs: [['couleur', 'or'], ['taille', 'geante']], clue: 'Il ne se montre qu\'à un Scarabée commun géant et doré.' },
  { family: 'araignee', species: 'tisseuse', place: 'Grotte aux fils', needs: [['poils', 'dores'], ['taille', 'geante']], clue: 'Elle attend une Épeire géante aux poils dorés.' },
  { family: 'sauteur', species: 'weta', place: 'Île brumeuse', needs: [['pattes', 'geantes'], ['taille', 'geante']], clue: 'Il respecte les sauteurs géants aux pattes géantes.' },
  { family: 'mante', species: 'fleurDiable', place: 'Marais blanc', needs: [['couleur', 'blanc'], ['ailes', 'ocellees']], clue: 'Elle suit les mantes blanches aux ailes ocellées.' },
  { family: 'scorpion', species: 'lunaire', place: 'Cratère de lune', needs: [['couleur', 'blanc'], ['pinces', 'geantes']], clue: 'Il sort pour un Scorpion des pierres blanc aux pinces géantes.' },
];

export const LEGEND_MINUTES = 240;
/** Écart au hasard entre les qualités de l'œuf et celles de l'insecte parti le chercher. */
const EGG_SPREAD = 5;

export function legendOf(family: FamilyId): Legend {
  return LEGENDS.find((l) => l.family === family)!;
}

export function legendSpecies(l: Legend): Allele {
  return speciesOf(FAMILIES[l.family], { espece: [l.species, l.species] });
}

/** L'indice est connu : le champion de la ligue du même rang a été battu. */
export function clueKnown(s: GameState, index: number): boolean {
  return arenaOf(s).champions > index;
}

/** Le légendaire est déjà né dans l'élevage. */
export function legendFound(s: GameState, l: Legend): boolean {
  return s.codex.seen[l.family].species.includes(legendSpecies(l).label);
}

/** Les caractères demandés, et s'il les montre. */
export function legendChecks(l: Legend, insect: Insect): { text: string; ok: boolean }[] {
  const shown = expressed(FAMILIES[l.family], insect.genome);
  return l.needs.map(([locusId, alleleId]) => {
    const locus = FAMILIES[l.family].loci.find((x) => x.id === locusId)!;
    return { text: `${locus.label} : ${findAllele(locus, alleleId).label.toLowerCase()}`, ok: shown[locusId].id === alleleId };
  });
}

export function matchesLegend(l: Legend, insect: Insect): boolean {
  return insect.family === l.family && legendChecks(l, insect).every((c) => c.ok);
}

/** L'œuf légendaire : aussi doué que l'insecte qui l'a trouvé, et de l'autre sexe que le dernier pour pouvoir faire un couple. */
export function legendaryEgg(s: GameState, finder: Insect, rng: Rng): Insect {
  const l = legendOf(finder.family);
  const mates = s.insects.filter((i) => i.alive && i.family === l.family && speciesOf(FAMILIES[l.family], i.genome).id === l.species);
  const last = mates.at(-1);
  const egg = makeRandomInsect(s, rng, l.family, { allowMutant: true, species: l.species, sex: last && (last.sex === 'M' ? 'F' : 'M') });
  for (const k of STAT_KEYS) egg.inherited[k] = Math.min(100, Math.max(egg.inherited[k], finder.inherited[k] + rng.int(-EGG_SPREAD, EGG_SPREAD)));
  return egg;
}
