import Phaser from 'phaser';
import { codexProgress } from '../core/codex';
import { FAMILIES } from '../core/families';
import { COLORS, GAME_WIDTH, TOP_BAR_HEIGHT } from '../ui/layout';
import { getState } from '../ui/store';
import { label, panel, topBar } from '../ui/widgets';

export class CodexScene extends Phaser.Scene {
  constructor() {
    super('Codex');
  }

  create(): void {
    topBar(this, 'Codex');
    const s = getState(this);
    const { found, total } = codexProgress(s.codex);
    let y = TOP_BAR_HEIGHT + 14;
    label(this, 16, y, 'Carnet de découvertes', { serif: true, size: 22 });
    label(this, GAME_WIDTH - 16, y + 6, `${found} / ${total}`, { size: 16, bold: true, color: COLORS.warmText }).setOrigin(1, 0);
    y += 34;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.4).fillRoundedRect(16, y, GAME_WIDTH - 32, 10, 5);
    g.fillStyle(COLORS.warm, 1).fillRoundedRect(16, y, Math.max(10, ((GAME_WIDTH - 32) * found) / total), 10, 5);
    y += 22;

    for (const family of Object.values(FAMILIES)) {
      const seen = s.codex.seen[family.id];
      const unlocked = seen.species.length > 0;
      const chipsPerRow = 3;
      const alleles = family.loci.flatMap((l) => l.alleles.map((a) => ({ key: `${l.id}:${a.id}`, text: `${l.label} ${a.label.toLowerCase()}`, mutant: a.mutant })));
      const h = 44 + Math.ceil(family.species.length / 2) * 22 + Math.ceil(alleles.length / chipsPerRow) * 24 + 12;
      panel(this, 12, y, GAME_WIDTH - 24, h);
      label(this, 26, y + 10, `${family.label} · ${seen.species.length}/${family.species.length} espèces`, { size: 15, bold: true, color: unlocked ? COLORS.text : COLORS.muted });
      let yy = y + 36;
      family.species.forEach((sp, k) => {
        const known = seen.species.includes(sp.name);
        label(this, 26 + (k % 2) * 175, yy + Math.floor(k / 2) * 22, known ? `✓ ${sp.name}` : '? ? ?', { size: 13, color: known ? COLORS.accentText : COLORS.muted });
      });
      yy += Math.ceil(family.species.length / 2) * 22 + 4;
      alleles.forEach((a, k) => {
        const known = seen.alleles.includes(a.key);
        const x = 26 + (k % chipsPerRow) * 116;
        const cy = yy + Math.floor(k / chipsPerRow) * 24;
        label(this, x, cy, known ? a.text : '—', { size: 11, color: known ? (a.mutant ? COLORS.warmText : COLORS.text) : COLORS.muted });
      });
      y += h + 10;
    }

    label(this, 16, y, 'Ancêtres', { size: 15, bold: true });
    y += 24;
    const ancestors = s.codex.ancestors.slice(-6).reverse();
    if (!ancestors.length) label(this, 16, y, 'Personne pour l\'instant. Ceux qui partent sont gardés ici.', { size: 13, color: COLORS.muted, width: 358 });
    ancestors.forEach((a, k) => {
      label(this, 16, y + k * 20, `${a.name} · ${a.species} · jour ${a.diedDay + 1}`, { size: 13, color: COLORS.muted });
    });
  }
}
