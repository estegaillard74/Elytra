import { FAMILIES } from './families';
import { stage } from './lifecycle';
import type { GameState, TutorialStep } from './types';

/**
 * Première partie guidée : une nouvelle partie passe par ces étapes, l'une après l'autre.
 * Une étape est finie quand la partie le montre (pomme achetée, œuf pondu…), quel que soit le chemin
 * pris par le joueur. Les parties d'avant n'ont pas de champ `tutorial` : elles ne sont pas guidées.
 */

/** Âge du premier œuf : il éclot en une vingtaine de secondes au lieu de deux minutes. */
export const TUTORIAL_EGG_AGE = 0.83;

const hatched = (s: GameState) => s.insects.some((i) => i.parents && stage(i, FAMILIES[i.family]) !== 'oeuf');

/** L'étape en cours est-elle finie ? */
function done(s: GameState): boolean {
  const pommes = s.inventory.pomme ?? 0;
  switch (s.tutorial?.step) {
    case 'acheter': return pommes > 0;
    case 'nourrir': return pommes < (s.tutorial.pommes ?? 1);
    case 'pondre': return s.births > 0;
    case 'course': return s.insects.some((i) => i.lastMatchDay !== undefined);
    case 'eclosion': return hatched(s);
    default: return false; // accueil et fin : le joueur touche le bouton
  }
}

const NEXT: Partial<Record<TutorialStep, TutorialStep>> = {
  acheter: 'nourrir', nourrir: 'pondre', pondre: 'course', course: 'eclosion', eclosion: 'fin',
};

/** Passe à l'étape suivante si celle en cours est finie. Renvoie `s` tel quel si rien ne change. */
export function advanceTutorial(s: GameState): GameState {
  const t = s.tutorial;
  if (!t) return s;
  const pommes = s.inventory.pomme ?? 0;
  // il en achète plusieurs : on retient le plus grand stock vu, en poser une suffit
  if (t.step === 'nourrir' && pommes > (t.pommes ?? 0)) return { ...s, tutorial: { ...t, pommes } };
  const next = done(s) && NEXT[t.step];
  if (!next) return s;
  const out: GameState = { ...s, tutorial: { step: next, ...(next === 'nourrir' ? { pommes } : {}) } };
  if (next === 'course') {
    out.insects = s.insects.map((i) => (stage(i, FAMILIES[i.family]) === 'oeuf' ? { ...i, ageDays: Math.max(i.ageDays, TUTORIAL_EGG_AGE) } : i));
  }
  return out;
}

/** Le joueur touche « Commencer ». */
export function startTutorial(s: GameState): GameState {
  return { ...s, tutorial: { step: 'acheter' } };
}

/** Le joueur touche « Passer », ou a fini. */
export function skipTutorial(s: GameState): GameState {
  const { tutorial: _, ...rest } = s;
  return rest;
}

export interface TutorialHint {
  /** Ce qu'il faut toucher (nom donné au bouton ou au dessin par l'écran). */
  target: string;
  text: string;
  /** Bulle en haut de l'écran, qui laisse passer les touchers : la cible bouge, ou il y a des choses à voir près d'elle. */
  top?: boolean;
  /** Étape affichée dans la bulle, si ce n'est pas celle en cours. */
  step?: TutorialStep;
}

const CLOSE: TutorialHint = { target: 'fermer', text: 'Ferme cette fenêtre pour continuer.' };
const home = (text: string): TutorialHint => ({ target: 'nav-Habitat', text });

/** Pour chaque étape, du plus précis au plus général : on montre la première cible présente à l'écran. */
const HINTS: Partial<Record<TutorialStep, TutorialHint[]>> = {
  acheter: [
    { target: 'market-pomme', text: 'Achète une pomme : c\'est ce que mangent tes scarabées.' },
    { target: 'market-boutique', text: 'La nourriture est dans la boutique.' },
    CLOSE,
    { target: 'nav-Market', text: 'Tes scarabées vont avoir faim. Va au Marché.' },
  ],
  nourrir: [
    CLOSE,
    { target: 'enclos', text: 'Maintenant, touche l\'enclos pour poser la pomme.', top: true },
    { target: 'tray-pomme', text: 'Choisis la pomme.' },
    home('Reviens dans l\'Habitat pour la donner.'),
  ],
  pondre: [
    { target: 'pondre', text: 'Voilà à quoi pourra ressembler le bébé. Touche « Pondre ».', top: true },
    { target: 'partenaire', text: 'Choisis l\'autre scarabée.' },
    { target: 'croiser', text: 'Sa fiche : besoins, qualités et gènes. Touche « Croiser » pour avoir un bébé.' },
    CLOSE,
    { target: 'insecte', text: 'Bien ! Ils mangeront quand ils auront faim. Touche un scarabée pour ouvrir sa fiche.', top: true },
    home('Reviens dans l\'Habitat voir tes scarabées.'),
  ],
  course: [
    { target: 'race-couloir', text: 'Prends ce couloir : on court plus vite sur la pierre.', top: true },
    { target: 'arena-courir', text: 'Voici ton premier adversaire, le plus facile. Touche « Courir ».' },
    CLOSE,
    { target: 'nav-Arena', text: 'Un œuf ! Pendant qu\'il se prépare, va faire une course à l\'Arène.' },
  ],
  eclosion: [
    CLOSE,
    { target: 'oeuf', text: 'Ton œuf va éclore dans quelques secondes. Regarde bien !', top: true },
    home('Reviens dans l\'Habitat : ton œuf va éclore.'),
  ],
};

/** Pendant une course, quelle que soit l'étape. */
const RACE_HINTS: TutorialHint[] = [
  { target: 'race-sprint', text: 'Attends que la jauge soit pleine, puis touche « SPRINT ».', top: true, step: 'course' },
  { target: 'race-retour', text: 'Course finie ! Gagner rapporte des pièces, perdre ne coûte rien.', step: 'course' },
];

export function tutorialHint(s: GameState, present: (target: string) => boolean): TutorialHint | null {
  if (!s.tutorial) return null;
  return [...RACE_HINTS, ...(HINTS[s.tutorial.step] ?? [])].find((h) => present(h.target)) ?? null;
}
