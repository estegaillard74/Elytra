import { FAMILIES, geneLoci } from './families';
import { expressed, speciesName } from './genetics';
import type { Codex, Family, Insect } from './types';

/** Ajoute l'espèce et les versions visibles de l'insecte ; `novelty` si l'une est nouvelle. */
export function recordInsect(c: Codex, insect: Insect, family: Family): { codex: Codex; novelty: boolean } {
  const seen = c.seen[family.id];
  const species = speciesName(family, insect.genome);
  const alleles = Object.entries(expressed(family, insect.genome)).filter(([locus]) => locus !== 'espece').map(([locus, a]) => `${locus}:${a.id}`);
  const newSpecies = seen.species.includes(species) ? [] : [species];
  const newAlleles = alleles.filter((a) => !seen.alleles.includes(a));
  if (newSpecies.length === 0 && newAlleles.length === 0) return { codex: c, novelty: false };
  return {
    codex: {
      ...c,
      seen: {
        ...c.seen,
        [family.id]: { species: [...seen.species, ...newSpecies], alleles: [...seen.alleles, ...newAlleles] },
      },
    },
    novelty: true,
  };
}

export function codexProgress(c: Codex): { found: number; total: number } {
  let found = 0;
  let total = 0;
  for (const family of Object.values(FAMILIES)) {
    total += family.species.length + geneLoci(family).reduce((n, l) => n + l.alleles.length, 0);
    found += c.seen[family.id].species.length + c.seen[family.id].alleles.length;
  }
  return { found, total };
}
