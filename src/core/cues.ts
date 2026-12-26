import type { GameState } from './types';

/** Sons du jeu (fabriqués dans ui/sound.ts). */
export type Cue =
  | 'tap' | 'refus' | 'achat' | 'piece' | 'poser' | 'manger' | 'nettoyer' | 'ponte' | 'eclosion' | 'decouverte'
  | 'entrainer' | 'adieu' | 'depart' | 'sprint' | 'coup' | 'touche' | 'gros' | 'alerte' | 'talent' | 'chute' | 'vague' | 'esquive' | 'victoire' | 'defaite'
  | 'bip' | 'partez' | 'goutte' | 'saut' | 'langue' | 'depasse';

const total = (s: GameState, f: (i: GameState['insects'][number]) => number) => s.insects.reduce((n, i) => n + f(i), 0);
const trained = (s: GameState) => total(s, (i) => i.training.force + i.training.vitesse + i.training.endurance + i.training.agilite);

/** Son à jouer après une action, d'après ce qu'elle a changé dans la partie (null : rien de plus que le toucher). */
export function cueFor(before: GameState, after: GameState): Cue | null {
  if (after.births > before.births) return 'ponte';
  if (after.insects.length >= before.insects.length && total(after, (i) => i.trophies) > total(before, (i) => i.trophies)) return 'victoire';
  if (after.money > before.money) return 'piece';
  if (after.money < before.money) return 'achat';
  if (after.droppings.length < before.droppings.length) return 'nettoyer';
  if (after.foods.length !== before.foods.length) return 'poser'; // poser ou ramasser
  if (trained(after) > trained(before)) return 'entrainer';
  if ((after.inventory.vitamine ?? 0) < (before.inventory.vitamine ?? 0)) return 'manger';
  return null;
}
