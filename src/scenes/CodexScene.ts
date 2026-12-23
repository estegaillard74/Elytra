import Phaser from 'phaser';
import { codexProgress } from '../core/codex';
import { FAMILIES, geneLoci, speciesLocus } from '../core/families';
import { COLORS, GAME_WIDTH, TOP_BAR_HEIGHT } from '../ui/layout';
import { getState } from '../ui/store';
import { label, panel, scrollable, topBar } from '../ui/widgets';

const RARITY_MARK: Record<string, string> = { commune: '', 'peu-commune': ' ◆', rare: ' ★', legendaire: ' ♛' };

export class CodexScene extends Phaser.Scene {
  constructor() {
    super('Codex');
  }

  create(): void {
    topBar(this, 'Codex');
    const s = getState(this);
    const c = this.add.container(0, 0);
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      c.add(o);
      return o;
    };
    const { found, total } = codexProgress(s.codex);
    let y = TOP_BAR_HEIGHT + 14;
    add(label(this, 16, y, 'Carnet de découvertes', { serif: true, size: 22 }));
    add(label(this, GAME_WIDTH - 16, y + 6, `${found} / ${total}`, { size: 16, bold: true, color: COLORS.titleOnBg }).setOrigin(1, 0));
    y += 34;
    const g = add(this.add.graphics());
    g.fillStyle(0x000000, 0.4).fillRoundedRect(16, y, GAME_WIDTH - 32, 10, 5);
    g.fillStyle(COLORS.warm, 1).fillRoundedRect(16, y, Math.max(10, ((GAME_WIDTH - 32) * found) / total), 10, 5);
    y += 18;
    add(label(this, 16, y, found >= total ? 'Carnet complet ! Tu as tout découvert. Bravo !' : '◆ peu commune · ★ rare · ♛ légendaire. Glisse pour voir la suite.', { size: found >= total ? 14 : 12, bold: found >= total, color: COLORS.mutedOnBg }));
    y += 24;

    for (const family of Object.values(FAMILIES)) {
      const seen = s.codex.seen[family.id] ?? { species: [], alleles: [] };
      const unlocked = seen.species.length > 0;
      const chipsPerRow = 3;
      const species = speciesLocus(family).alleles;
      const alleles = geneLoci(family).flatMap((l) => l.alleles.map((a) => ({ key: `${l.id}:${a.id}`, text: `${l.label} ${a.label.toLowerCase()}`, mutant: a.mutant })));
      const h = 44 + Math.ceil(species.length / 2) * 22 + Math.ceil(alleles.length / chipsPerRow) * 24 + 12;
      add(panel(this, 12, y, GAME_WIDTH - 24, h));
      add(label(this, 26, y + 10, `${family.label} · ${seen.species.length}/${species.length} espèces`, { size: 15, bold: true, color: unlocked ? COLORS.text : COLORS.muted }));
      let yy = y + 36;
      species.forEach((sp, k) => {
        const known = seen.species.includes(sp.label);
        const mark = RARITY_MARK[sp.rarity ?? 'commune'];
        add(label(this, 26 + (k % 2) * 175, yy + Math.floor(k / 2) * 22, known ? `✓ ${sp.label}${mark}` : `? ? ?${mark}`, { size: 13, color: known ? COLORS.accentText : COLORS.muted, width: 170 }));
      });
      yy += Math.ceil(species.length / 2) * 22 + 4;
      alleles.forEach((a, k) => {
        const known = seen.alleles.includes(a.key);
        const x = 26 + (k % chipsPerRow) * 116;
        const cy = yy + Math.floor(k / chipsPerRow) * 24;
        add(label(this, x, cy, known ? a.text : '—', { size: 11, color: known ? (a.mutant ? COLORS.warmText : COLORS.text) : COLORS.muted }));
      });
      y += h + 10;
    }

    add(label(this, 16, y, 'Ancêtres', { size: 15, bold: true }));
    y += 24;
    const ancestors = s.codex.ancestors.slice(-6).reverse();
    if (!ancestors.length) add(label(this, 16, y, 'Personne pour l\'instant. Ceux qui partent sont gardés ici.', { size: 13, color: COLORS.mutedOnBg, width: 358 }));
    ancestors.forEach((a, k) => {
      add(label(this, 16, y + k * 20, `${a.name} · ${a.species} · jour ${a.diedDay + 1}`, { size: 13, color: COLORS.mutedOnBg }));
    });
    y += Math.max(1, ancestors.length) * 20 + 20;
    scrollable(this, c, y);
  }
}
