import type Phaser from 'phaser';
import { FAMILIES } from '../core/families';
import { stage } from '../core/lifecycle';
import { saveGame } from '../core/state';
import { applyOffline } from '../core/time';
import { cueFor } from '../core/cues';
import { advanceTutorial } from '../core/tutorial';
import type { GameState } from '../core/types';
import { playCue } from './sound';

export function getState(scene: Phaser.Scene): GameState {
  return scene.registry.get('state') as GameState;
}

/** Remplace l'état partagé et sauvegarde (avec l'heure, pour le temps hors ligne). */
export function setState(scene: Phaser.Scene, s: GameState, save = true): void {
  const next = advanceTutorial(s);
  scene.registry.set('state', next);
  if (save || next !== s) persist(next);
}

export function persist(s: GameState): void {
  s.lastSeenMs = Date.now();
  try {
    saveGame(s, localStorage);
  } catch {
    // stockage plein ou interdit (navigation privée) : on continue sans sauvegarder
  }
}

export function isTestMode(): boolean {
  return new URLSearchParams(location.search).get('test') === '1';
}

/** Exécute une action du cœur ; en cas de refus, montre le message et renvoie false. */
export function act(scene: Phaser.Scene, f: (s: GameState) => GameState, onError: (msg: string) => void): boolean {
  try {
    const before = getState(scene);
    const after = f(before);
    setState(scene, after);
    const cue = cueFor(before, after);
    if (cue) playCue(cue);
    return true;
  } catch (e) {
    playCue('refus');
    onError(e instanceof Error ? e.message : String(e));
    return false;
  }
}

export interface Absence {
  days: number;
  hatched: number;
  gift: boolean;
  /** Fourmis nées dans la fourmilière pendant l'absence. */
  ants?: number;
}

function eggCount(s: GameState): number {
  return s.insects.filter((i) => i.alive && stage(i, FAMILIES[i.family]) === 'oeuf').length;
}

function antCount(s: GameState): number {
  return (s.anthills ?? []).reduce((n, a) => n + a.ants, 0);
}

/** Applique le temps passé loin du jeu (appli fermée ou onglet en arrière-plan). */
export function resume(s: GameState, nowMs: number): { state: GameState; absence: Absence | null } {
  const { state, days } = applyOffline(s, nowMs);
  if (days < 0.05) return { state, absence: null };
  return {
    state,
    absence: {
      days,
      hatched: Math.max(0, eggCount(s) - eggCount(state)),
      gift: !s.mantisGiftDone && state.mantisGiftDone,
      ants: Math.floor(antCount(state)) - Math.floor(antCount(s)),
    },
  };
}

export const RESUMED_EVENT = 'elytra-resumed';
