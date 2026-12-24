import Phaser from 'phaser';
import { loadGame, newGame } from '../core/state';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, RES, SERIF } from '../ui/layout';
import { skipTutorial } from '../core/tutorial';
import { isTestMode, resume, setState } from '../ui/store';
import { loadIcons } from '../render/uiIcons';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'Élytra', { fontFamily: SERIF, fontSize: '48px', color: COLORS.text, resolution: RES }).setOrigin(0.5);
    const now = Date.now();
    let saved = null;
    try {
      saved = loadGame(localStorage);
    } catch {
      saved = null;
    }
    // en mode test, la partie guidée ne s'affiche que si on la demande (?test=1&tuto=1)
    const guided = !isTestMode() || new URLSearchParams(location.search).has('tuto');
    const start = saved ?? newGame((now ^ 0x9e3779b9) >>> 0, now);
    const { state, absence } = resume(guided ? start : skipTutorial(start), now);
    if (saved && absence) this.registry.set('absence', absence);
    setState(this, state);
    // les icônes dessinées de l'interface sont prêtes avant le premier écran
    loadIcons(this).then(() => this.scene.start('Habitat'));
  }
}
