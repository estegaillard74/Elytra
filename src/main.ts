import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { AnthillScene } from './scenes/AnthillScene';
import { ArenaScene } from './scenes/ArenaScene';
import { CodexScene } from './scenes/CodexScene';
import { FightScene } from './scenes/FightScene';
import { GardenScene } from './scenes/GardenScene';
import { HabitatScene } from './scenes/HabitatScene';
import { MarketScene } from './scenes/MarketScene';
import { RaceScene } from './scenes/RaceScene';
import { GAME_HEIGHT, GAME_WIDTH, RES } from './ui/layout';
import { isTestMode, persist, RESUMED_EVENT, resume } from './ui/store';
import type { GameState } from './core/types';
import { checkForUpdate } from './ui/update';

/** Chaque écran garde ses coordonnées 390 × 844 : la caméra agrandit tout de RES (net sur Retina). */
class SharpCamera extends Phaser.Plugins.ScenePlugin {
  boot(): void {
    this.systems?.events.on(Phaser.Scenes.Events.CREATE, () => {
      this.scene?.cameras.main.setZoom(RES).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    });
  }
}

/** Attend les polices (livrées avec le jeu ; 1,5 s au plus, sinon celles du téléphone) pour que les textes du jeu les utilisent. */
async function fontsReady(): Promise<void> {
  if (!document.fonts) return;
  const load = Promise.all(['400 16px "Bricolage Grotesque"', '700 16px "Bricolage Grotesque"'].map((f) => document.fonts.load(f))).catch(() => undefined);
  await Promise.race([load, new Promise((r) => setTimeout(r, 1500))]);
}
await fontsReady();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'jeu',
  backgroundColor: '#E4EBD3',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_WIDTH * RES,
    height: GAME_HEIGHT * RES,
  },
  plugins: { scene: [{ key: 'sharpCamera', plugin: SharpCamera }] },
  scene: [BootScene, HabitatScene, MarketScene, GardenScene, AnthillScene, ArenaScene, RaceScene, FightScene, CodexScene],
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
  void checkForUpdate(() => persist(game.registry.get('state') as GameState));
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

// nouvelle version en ligne ? (au lancement, après le chargement de la partie)
setTimeout(() => {
  void checkForUpdate(() => {
    const s = game.registry.get('state') as GameState | undefined;
    if (s) persist(s);
  });
}, 2000);
