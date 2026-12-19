import { baseSpecies, FAMILIES, geneLoci, speciesLocus } from './families';
import { inheritPersonality, personalityOf } from './personality';
import type { Rng } from './rng';
import { STAT_KEYS, type Allele, type Family, type Genome, type Insect, type Locus, type Stats } from './types';

export function findAllele(locus: Locus, id: string): Allele {
  const allele = locus.alleles.find((x) => x.id === id);
  if (!allele) throw new Error(`Version inconnue ${locus.id}:${id}`);
  return allele;
}

/** La version qui se voit pour chaque gène (la plus dominante, la première à égalité).
 * L'espèce impose certaines versions (le Rhino a toujours une longue corne…). */
export function expressed(family: Family, genome: Genome): Record<string, Allele> {
  const out: Record<string, Allele> = {};
  for (const locus of family.loci) {
    const pair = genome[locus.id] ?? (locus.fixed ? [baseSpecies(family), baseSpecies(family)] : undefined);
    if (!pair) throw new Error(`Gène manquant ${locus.id}`);
    const [x, y] = pair;
    const ax = findAllele(locus, x);
    const ay = findAllele(locus, y);
    out[locus.id] = ay.dominance > ax.dominance ? ay : ax;
  }
  const look = out.espece?.look ?? {};
  for (const [locusId, alleleId] of Object.entries(look)) {
    const locus = family.loci.find((l) => l.id === locusId);
    if (locus) out[locusId] = findAllele(locus, alleleId);
  }
  return out;
}

/** L'espèce d'un insecte (avec sa rareté et son pouvoir). */
export function speciesOf(family: Family, genome: Genome): Allele {
  const locus = speciesLocus(family);
  return findAllele(locus, genome.espece?.[0] ?? baseSpecies(family));
}

export function speciesName(family: Family, genome: Genome): string {
  return speciesOf(family, genome).label;
}

export function isRareSpecies(family: Family, genome: Genome): boolean {
  return Object.values(expressed(family, genome)).some((x) => x.rare === true);
}

export function randomGenome(family: Family, rng: Rng, opts: { allowMutant?: boolean; species?: string } = {}): Genome {
  const species = opts.species ?? baseSpecies(family);
  findAllele(speciesLocus(family), species);
  const g: Genome = { espece: [species, species] };
  for (const locus of geneLoci(family)) {
    const pool = locus.alleles.filter((x) => opts.allowMutant || !x.mutant);
    g[locus.id] = [rng.pick(pool).id, rng.pick(pool).id];
  }
  return g;
}

// ---------- Croisement ----------

export const EGG_DAYS = 1;
export const ADULT_DAYS = 3;
export const FEMALE_REST_DAYS = 2;

/** Âge adulte en jours : 3, doublé pour une espèce rare. */
export function adultAgeDays(family: Family, genome: Genome): number {
  return ADULT_DAYS * (isRareSpecies(family, genome) ? 2 : 1);
}

export function previewOdds(family: Family, a: Genome, b: Genome): Record<string, { allele: Allele; p: number }[]> {
  const out: Record<string, { allele: Allele; p: number }[]> = {};
  for (const locus of geneLoci(family)) {
    const counts = new Map<string, number>();
    for (const x of a[locus.id]) {
      for (const y of b[locus.id]) {
        const shown = expressed({ ...family, loci: [locus] }, { [locus.id]: [x, y] })[locus.id];
        counts.set(shown.id, (counts.get(shown.id) ?? 0) + 1);
      }
    }
    out[locus.id] = [...counts.entries()]
      .map(([id, c]) => ({ allele: findAllele(locus, id), p: c / 4 }))
      .sort((p, q) => q.p - p.p);
  }
  return out;
}

export function canBreed(a: Insect, b: Insect, today: number): { ok: true } | { ok: false; reason: string } {
  if (a.family !== b.family) return { ok: false, reason: 'Pas de la même famille' };
  if (speciesOf(FAMILIES[a.family], a.genome).id !== speciesOf(FAMILIES[b.family], b.genome).id) {
    return { ok: false, reason: 'Pas de la même espèce' };
  }
  if (a.sex === b.sex) return { ok: false, reason: 'Il faut un mâle et une femelle' };
  if (!a.alive || !b.alive) return { ok: false, reason: 'Pas encore adulte' };
  for (const x of [a, b]) {
    if (x.ageDays < adultAgeDays(FAMILIES[x.family], x.genome)) return { ok: false, reason: 'Pas encore adulte' };
  }
  const female = a.sex === 'F' ? a : b;
  if (female.restUntilDay > today) return { ok: false, reason: 'La femelle se repose' };
  return { ok: true };
}

export function breed(
  mother: Insect,
  father: Insect,
  ctx: { rng: Rng; today: number; mutationChance: number; newId: () => string },
): { egg: Insect; mutated: string | null } {
  const family = FAMILIES[mother.family];
  const { rng } = ctx;
  const species = speciesOf(family, mother.genome).id;
  const genome: Genome = { espece: [species, species] };
  for (const locus of geneLoci(family)) {
    genome[locus.id] = [rng.pick(mother.genome[locus.id]), rng.pick(father.genome[locus.id])];
  }
  let mutated: string | null = null;
  if (rng.chance(ctx.mutationChance)) {
    const candidates = geneLoci(family).filter((l) => l.alleles.some((x) => x.mutant));
    const locus = rng.pick(candidates);
    const mutant = rng.pick(locus.alleles.filter((x) => x.mutant));
    const pair = genome[locus.id];
    pair[rng.int(0, 1)] = mutant.id;
    mutated = locus.id;
  }
  const inherited = {} as Stats;
  for (const k of STAT_KEYS) {
    const avg = (mother.inherited[k] + father.inherited[k]) / 2;
    const raw = Math.round(avg + rng.int(-8, 10));
    const floor = Math.min(mother.inherited[k], father.inherited[k]) - 5;
    inherited[k] = clamp(Math.max(raw, floor), 1, 100);
  }
  // le grillon des bois se reproduit vite
  mother.restUntilDay = ctx.today + (speciesOf(family, mother.genome).power === 'reproRapide' ? 1 : FEMALE_REST_DAYS);
  const egg: Insect = {
    id: ctx.newId(),
    name: 'Œuf',
    family: family.id,
    sex: rng.chance(0.5) ? 'M' : 'F',
    genome,
    inherited,
    training: { force: 0, vitesse: 0, endurance: 0, agilite: 0 },
    bornDay: ctx.today,
    ageDays: 0,
    needs: { faim: 100, bienEtre: 100, sante: 100 },
    statsHidden: false,
    observedDays: 0,
    exceptional: false,
    restUntilDay: 0,
    lastTrainingDay: -1,
    trophies: 0,
    alive: true,
    parents: [mother.id, father.id],
    personality: inheritPersonality(personalityOf(mother), personalityOf(father), rng),
  };
  return { egg, mutated };
}

export function nextMutationChance(current: number, novelty: boolean): number {
  if (novelty) return 0.05;
  return Math.min(Math.round((current + 0.05) * 100) / 100, 0.3);
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
