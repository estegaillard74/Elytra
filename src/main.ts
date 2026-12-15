import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { ArenaScene } from './scenes/ArenaScene';
import { CodexScene } from './scenes/CodexScene';
import { FightScene } from './scenes/FightScene';
import { HabitatScene } from './scenes/HabitatScene';
import { MarketScene } from './scenes/MarketScene';
import { RaceScene } from './scenes/RaceScene';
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
  scene: [BootScene, HabitatScene, MarketScene, ArenaScene, RaceScene, FightScene, CodexScene],
});

if (isTestMode()) (window as unknown as { __elytra: Phaser.Game }).__elytra = game;
