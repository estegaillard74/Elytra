import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    const { width, height } = this.scale;
    this.add
      .text(width / 2, height / 2, 'Élytra', { fontFamily: 'Georgia, serif', fontSize: '48px', color: '#ECEDE6' })
      .setOrigin(0.5);
  }
}
