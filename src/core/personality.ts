import type { Rng } from './rng';
import type { Insect } from './types';

/** Caractère d'un insecte : il se transmet aux bébés et change sa façon de vivre et de concourir. */
export type PersonalityId =
  | 'courageux'
  | 'peureux'
  | 'fonceur'
  | 'glouton'
  | 'calme'
  | 'joueur'
  | 'paresseux'
  | 'noctambule'
  | 'sociable';

export interface Personality {
  id: PersonalityId;
  label: string;
  /** Ce que ça change, en une phrase, pour la fiche. */
  effect: string;
}

export const PERSONALITIES: Record<PersonalityId, Personality> = {
  courageux: { id: 'courageux', label: 'Courageux', effect: 'Frappe 15 % plus fort en combat.' },
  peureux: { id: 'peureux', label: 'Peureux', effect: 'Esquive bien mieux, mais frappe 10 % moins fort.' },
  fonceur: { id: 'fonceur', label: 'Fonceur', effect: 'Son sprint de course est 25 % plus puissant.' },
  glouton: { id: 'glouton', label: 'Glouton', effect: 'A faim plus vite, mais chaque repas lui fait du bien.' },
  calme: { id: 'calme', label: 'Calme', effect: 'Son bien-être baisse 30 % moins vite.' },
  joueur: { id: 'joueur', label: 'Joueur', effect: 'Gagne 1 point de plus à chaque entraînement.' },
  paresseux: { id: 'paresseux', label: 'Paresseux', effect: 'A faim moins vite, mais s\'entraîne moins bien.' },
  noctambule: { id: 'noctambule', label: 'Noctambule', effect: 'Vit la nuit et court plus vite dans les courses de nuit.' },
  sociable: { id: 'sociable', label: 'Sociable', effect: 'Se lie d\'amitié deux fois plus vite.' },
};

export const PERSONALITY_IDS = Object.keys(PERSONALITIES) as PersonalityId[];

/** Chance qu'un bébé ait un caractère nouveau, ni celui de sa mère ni celui de son père. */
export const NEW_PERSONALITY_CHANCE = 0.1;

export function randomPersonality(rng: Rng): PersonalityId {
  return rng.pick(PERSONALITY_IDS);
}

/** 45 % celui de la mère, 45 % celui du père, 10 % un nouveau. */
export function inheritPersonality(mother: PersonalityId, father: PersonalityId, rng: Rng): PersonalityId {
  if (rng.chance(NEW_PERSONALITY_CHANCE)) return randomPersonality(rng);
  return rng.chance(0.5) ? mother : father;
}

/** Caractère d'un insecte d'une ancienne sauvegarde : tiré de son identifiant, toujours le même. */
export function personalityFromId(id: string): PersonalityId {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return PERSONALITY_IDS[(h >>> 0) % PERSONALITY_IDS.length];
}

export function personalityOf(insect: Pick<Insect, 'id' | 'personality'>): PersonalityId {
  return insect.personality ?? personalityFromId(insect.id);
}

/** Multiplicateurs de la baisse des jauges. */
export function needRates(p: PersonalityId): { faim: number; bienEtre: number } {
  return {
    faim: p === 'glouton' ? 1.25 : p === 'paresseux' ? 0.8 : 1,
    bienEtre: p === 'calme' ? 0.7 : 1,
  };
}

/** Points d'entraînement en plus (ou en moins). */
export function trainingBonus(p: PersonalityId): number {
  return p === 'joueur' ? 1 : p === 'paresseux' ? -1 : 0;
}

export function damageFactor(p: PersonalityId): number {
  return p === 'courageux' ? 1.15 : p === 'peureux' ? 0.9 : 1;
}

/** Part des coups qui passent quand il esquive (plus petit = meilleure esquive). */
export function dodgeFactor(p: PersonalityId): number {
  return p === 'peureux' ? 0.25 : 0.4;
}

export function sprintFactor(p: PersonalityId): number {
  return p === 'fonceur' ? 1.25 : 1;
}
