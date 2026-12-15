import Phaser from 'phaser';
import { FAMILIES } from '../core/families';
import { stage } from '../core/lifecycle';
import { loadGame, newGame } from '../core/state';
import { applyOffline } from '../core/time';
import { COLORS, SERIF } from '../ui/layout';
import { setState } from '../ui/store';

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
    const eggs = start.insects.filter((i) => i.alive && stage(i, FAMILIES[i.family]) === 'oeuf').length;
    const { state, days } = applyOffline(start, now);
    const eggsAfter = state.insects.filter((i) => i.alive && stage(i, FAMILIES[i.family]) === 'oeuf').length;
    if (saved && days > 0) {
      this.registry.set('absence', { days, hatched: Math.max(0, eggs - eggsAfter), gift: !start.mantisGiftDone && state.mantisGiftDone });
    }
    setState(this, state);
    this.scene.start('Habitat');
  }
}
