import type { Rng } from './rng';
import type { Allele, Family, Genome, Locus } from './types';

export function findAllele(locus: Locus, id: string): Allele {
  const allele = locus.alleles.find((x) => x.id === id);
  if (!allele) throw new Error(`Version inconnue ${locus.id}:${id}`);
  return allele;
}

/** La version qui se voit pour chaque gène (la plus dominante, la première à égalité). */
export function expressed(family: Family, genome: Genome): Record<string, Allele> {
  const out: Record<string, Allele> = {};
  for (const locus of family.loci) {
    const [x, y] = genome[locus.id];
    const ax = findAllele(locus, x);
    const ay = findAllele(locus, y);
    out[locus.id] = ay.dominance > ax.dominance ? ay : ax;
  }
  return out;
}

export function speciesName(family: Family, genome: Genome): string {
  const shown = expressed(family, genome);
  for (const sp of family.species) {
    if (Object.entries(sp.when).every(([locus, id]) => shown[locus]?.id === id)) return sp.name;
  }
  return family.species[family.species.length - 1].name;
}

export function isRareSpecies(family: Family, genome: Genome): boolean {
  return Object.values(expressed(family, genome)).some((x) => x.rare === true);
}

export function randomGenome(family: Family, rng: Rng, opts: { allowMutant?: boolean } = {}): Genome {
  const g: Genome = {};
  for (const locus of family.loci) {
    const pool = locus.alleles.filter((x) => opts.allowMutant || !x.mutant);
    g[locus.id] = [rng.pick(pool).id, rng.pick(pool).id];
  }
  return g;
}
