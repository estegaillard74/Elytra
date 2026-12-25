import Phaser from 'phaser';
import { codexProgress } from '../core/codex';
import { FAMILIES, geneLoci, RARITY_LABELS, speciesLocus } from '../core/families';
import { randomGenome } from '../core/genetics';
import { Rng } from '../core/rng';
import type { Insect } from '../core/types';
import { COLORS, GAME_WIDTH, TOP_BAR_HEIGHT } from '../ui/layout';
import { getState } from '../ui/store';
import { insectPicture, label, panel, portrait, scrollable, topBar } from '../ui/widgets';

const RARITY_MARK: Record<string, string> = { commune: '', 'peu-commune': '◆', rare: '★', legendaire: '♛' };
/** Cases des espèces : quatre par ligne. */
const PER_ROW = 4;
const CELL = 80;
const GAP = 6;

export class CodexScene extends Phaser.Scene {
  constructor() {
    super('Codex');
  }

  create(): void {
    const s = getState(this);
    const { found, total } = codexProgress(s.codex);
    topBar(this, 'Codex', { title: `Carnet · ${found} / ${total}` });
    const c = this.add.container(0, 0);
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      c.add(o);
      return o;
    };
    let y = TOP_BAR_HEIGHT + 16;
    // barre de progression
    const g = add(this.add.graphics());
    g.fillStyle(0xead9ae, 1).fillRoundedRect(18, y, GAME_WIDTH - 36, 14, 7);
    g.fillStyle(0x45b34c, 1).fillRoundedRect(18, y, Math.max(14, ((GAME_WIDTH - 36) * found) / total), 14, 7);
    g.lineStyle(2, 0xc9a86a, 1).strokeRoundedRect(18, y, GAME_WIDTH - 36, 14, 6.5);
    y += 22;
    add(label(this, 18, y, found >= total ? 'Carnet complet ! Tu as tout découvert. Bravo !' : 'En couleur : les espèces trouvées. Les ombres restent à découvrir.', { size: found >= total ? 14 : 12, bold: found >= total, color: COLORS.mutedOnBg, width: 354 }));
    y += 26;

    const left = (GAME_WIDTH - (PER_ROW * CELL + (PER_ROW - 1) * GAP)) / 2;
    for (const family of Object.values(FAMILIES)) {
      const seen = s.codex.seen[family.id] ?? { species: [], alleles: [] };
      const species = speciesLocus(family).alleles;
      const alleles = geneLoci(family).flatMap((l) => l.alleles.map((a) => ({ key: `${l.id}:${a.id}`, text: `${l.label} ${a.label.toLowerCase()}`, mutant: a.mutant })));
      const knownAlleles = alleles.filter((a) => seen.alleles.includes(a.key));
      add(label(this, 18, y, family.label, { serif: true, size: 20, color: '#6B4218' }));
      add(label(this, GAME_WIDTH - 18, y + 4, `${seen.species.length} / ${species.length} espèces`, { size: 13, bold: true, color: COLORS.muted }).setOrigin(1, 0));
      y += 30;
      species.forEach((sp, k) => {
        const known = seen.species.includes(sp.label);
        const x = left + (k % PER_ROW) * (CELL + GAP);
        const cy = y + Math.floor(k / PER_ROW) * (CELL + 34);
        const rarity = sp.rarity ?? 'commune';
        const genome = { ...randomGenome(family, new Rng(7 + k)), [speciesLocus(family).id]: [sp.id, sp.id] as [string, string] };
        const insect = { family: family.id, genome, ageDays: 99 } as unknown as Insect;
        if (known) portrait(this, c, insect, x + CELL / 2, cy + CELL / 2, CELL, { rarity });
        else {
          // espèce pas encore trouvée : son ombre sur un fond neutre
          add(panel(this, x, cy, CELL, CELL, 0xf4ead0));
          insectPicture(this, c, insect, x + CELL / 2, cy + CELL / 2, CELL - 8, 'ghost');
        }
        const mark = RARITY_MARK[rarity];
        if (mark) {
          const m = add(label(this, x + CELL - 7, cy + 4, mark, { size: 13, bold: true, color: known ? '#FFFFFF' : '#B07A1A' }).setOrigin(1, 0));
          if (known) m.setShadow(0, 1, '#000000', 2);
        }
        add(label(this, x + CELL / 2, cy + CELL + 4, known ? sp.label : '? ? ?', { size: 11, bold: known, color: known ? COLORS.text : COLORS.muted, align: 'center', width: CELL + 4 }).setOrigin(0.5, 0).setLineSpacing(0));
      });
      y += Math.ceil(species.length / PER_ROW) * (CELL + 34) - 6;
      // gènes vus : la liste de ceux qu'on a trouvés
      const text = knownAlleles.length ? knownAlleles.map((a) => `${a.text}${a.mutant ? ' ★' : ''}`).join(' · ') : 'aucun pour l\'instant';
      const genes = add(label(this, 18, y, `Gènes vus (${knownAlleles.length} / ${alleles.length}) : ${text}`, { size: 12, color: COLORS.muted, width: 354 }));
      y += genes.height + 18;
    }

    add(label(this, 18, y, 'Ancêtres', { serif: true, size: 20, color: '#6B4218' }));
    y += 30;
    const ancestors = s.codex.ancestors.slice(-6).reverse();
    if (!ancestors.length) add(label(this, 18, y, 'Personne pour l\'instant. Ceux qui partent sont gardés ici.', { size: 13, color: COLORS.mutedOnBg, width: 354 }));
    ancestors.forEach((a, k) => {
      add(label(this, 18, y + k * 20, `${a.name} · ${a.species} · jour ${a.diedDay + 1}`, { size: 13, color: COLORS.mutedOnBg }));
    });
    y += Math.max(1, ancestors.length) * 20 + 16;
    add(label(this, 18, y, `Marques : ${(['peu-commune', 'rare', 'legendaire'] as const).map((r) => `${RARITY_MARK[r]} ${RARITY_LABELS[r].toLowerCase()}`).join(' · ')}`, { size: 12, color: COLORS.muted }));
    y += 30;
    scrollable(this, c, y);
  }
}
