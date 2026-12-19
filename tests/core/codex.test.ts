import { describe, expect, it } from 'vitest';
import { codexProgress, recordInsect } from '../../src/core/codex';
import { FAMILIES, geneLoci } from '../../src/core/families';
import { emptyCodex } from '../../src/core/state';
import { makeInsect } from './helpers';

describe('carnet', () => {
  it('nouveauté la première fois seulement', () => {
    const i = makeInsect();
    const first = recordInsect(emptyCodex(), i, FAMILIES.scarabee);
    expect(first.novelty).toBe(true);
    expect(first.codex.seen.scarabee.species).toHaveLength(1);
    expect(recordInsect(first.codex, i, FAMILIES.scarabee).novelty).toBe(false);
  });
  it('progression : trouvées sur total des espèces et versions', () => {
    const total = Object.values(FAMILIES).reduce((n, f) => n + f.species.length + geneLoci(f).reduce((m, l) => m + l.alleles.length, 0), 0);
    expect(codexProgress(emptyCodex())).toEqual({ found: 0, total });
    const { codex } = recordInsect(emptyCodex(), makeInsect(), FAMILIES.scarabee);
    expect(codexProgress(codex).found).toBe(1 + geneLoci(FAMILIES.scarabee).length);
  });
});
