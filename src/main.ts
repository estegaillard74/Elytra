import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { ArenaScene } from './scenes/ArenaScene';
import { CodexScene } from './scenes/CodexScene';
import { FightScene } from './scenes/FightScene';
import { HabitatScene } from './scenes/HabitatScene';
import { MarketScene } from './scenes/MarketScene';
import { RaceScene } from './scenes/RaceScene';
import { GAME_HEIGHT, GAME_WIDTH } from './ui/layout';
import { isTestMode, persist, RESUMED_EVENT, resume } from './ui/store';
import type { GameState } from './core/types';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'jeu',
  backgroundColor: '#1C1F1A',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
  },
  scene: [BootScene, HabitatScene, MarketScene, ArenaScene, RaceScene, FightScene, CodexScene],
});

if (isTestMode()) (window as unknown as { __elytra: Phaser.Game }).__elytra = game;

/** Sauvegarde quand on quitte l'onglet (iOS ne prévient pas toujours avant de fermer) ;
 * au retour, le temps passé dehors est appliqué comme si le jeu avait été fermé. */
function onVisibility(): void {
  const s = game.registry.get('state') as GameState | undefined;
  if (!s) return;
  if (document.visibilityState === 'hidden') {
    persist(s);
    return;
  }
  const { state, absence } = resume(s, Date.now());
  game.registry.set('state', state);
  persist(state);
  if (absence) {
    game.registry.set('absence', absence);
    game.events.emit(RESUMED_EVENT);
  }
}
document.addEventListener('visibilitychange', onVisibility);
window.addEventListener('pagehide', () => {
  const s = game.registry.get('state') as GameState | undefined;
  if (s) persist(s);
});
