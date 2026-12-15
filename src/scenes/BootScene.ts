import Phaser from 'phaser';
import { loadGame, newGame } from '../core/state';
import { COLORS, SERIF } from '../ui/layout';
import { resume, setState } from '../ui/store';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    const { width, height } = this.scale;
    this.add.text(width / 2, height / 2, 'Élytra', { fontFamily: SERIF, fontSize: '48px', color: COLORS.text }).setOrigin(0.5);
    const now = Date.now();
    let saved = null;
    try {
      saved = loadGame(localStorage);
    } catch {
      saved = null;
    }
    const start = saved ?? newGame((now ^ 0x9e3779b9) >>> 0, now);
    const { state, absence } = resume(start, now);
    if (saved && absence) this.registry.set('absence', absence);
    setState(this, state);
    this.scene.start('Habitat');
  }
}
