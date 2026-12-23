import type { StatKey } from './types';

/** Résultat d'une séance : 3 points si c'est bien joué, 2 si c'est moyen, 1 si c'est raté. */
export type DrillScore = 1 | 2 | 3;

export interface Drill {
  title: string;
  rule: string;
}

/** Le mini-jeu de chaque qualité. */
export const DRILLS: Record<StatKey, Drill> = {
  force: { title: 'Pousser le caillou', rule: 'Garde le doigt appuyé, et lâche dans la zone verte. Trois essais.' },
  vitesse: { title: 'Courir en rythme', rule: 'Touche l\'écran quand un point passe dans le cercle.' },
  endurance: { title: 'Tenir l\'effort', rule: 'Appuie pour monter, lâche pour descendre. Reste dans la zone verte.' },
  agilite: { title: 'Éviter les cailloux', rule: 'Glisse le doigt de gauche à droite pour éviter les cailloux.' },
};

/** Part réussie (0 à 1) à atteindre pour 3 points et pour 2 points. */
export const DRILL_GOOD = 0.75;
export const DRILL_OK = 0.4;

export function drillScore(success: number): DrillScore {
  return success >= DRILL_GOOD ? 3 : success >= DRILL_OK ? 2 : 1;
}
