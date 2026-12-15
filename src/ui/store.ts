import type Phaser from 'phaser';
import { saveGame } from '../core/state';
import type { GameState } from '../core/types';

export function getState(scene: Phaser.Scene): GameState {
  return scene.registry.get('state') as GameState;
}

/** Remplace l'état partagé et sauvegarde (avec l'heure, pour le temps hors ligne). */
export function setState(scene: Phaser.Scene, s: GameState, save = true): void {
  scene.registry.set('state', s);
  if (save) persist(s);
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
    setState(scene, f(getState(scene)));
    return true;
  } catch (e) {
    onError(e instanceof Error ? e.message : String(e));
    return false;
  }
}
