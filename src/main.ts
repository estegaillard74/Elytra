import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { HabitatScene } from './scenes/HabitatScene';
import { GAME_HEIGHT, GAME_WIDTH } from './ui/layout';
import { isTestMode } from './ui/store';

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
  scene: [BootScene, HabitatScene],
});

if (isTestMode()) (window as unknown as { __elytra: Phaser.Game }).__elytra = game;
