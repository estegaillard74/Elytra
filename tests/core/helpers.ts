import { FAMILIES } from '../../src/core/families';
import type { FamilyId, Genome, Insect, Sex, Stats } from '../../src/core/types';

export function genomeOf(family: FamilyId, overrides: Record<string, [string, string]> = {}): Genome {
  const g: Genome = {};
  for (const locus of FAMILIES[family].loci) {
    const top = locus.alleles.filter((a) => !a.mutant).sort((a, b) => b.dominance - a.dominance)[0];
    g[locus.id] = [top.id, top.id];
  }
  return { ...g, ...overrides };
}

export function stats(v: number): Stats {
  return { force: v, vitesse: v, endurance: v, agilite: v };
}

let n = 0;
export function makeInsect(partial: Partial<Insect> & { family?: FamilyId; sex?: Sex } = {}): Insect {
  const family = partial.family ?? 'scarabee';
  return {
    id: `t${n++}`,
    name: 'Test',
    family,
    sex: 'M',
    genome: genomeOf(family),
    inherited: stats(40),
    training: stats(0),
    bornDay: 0,
    ageDays: 10,
    needs: { faim: 80, bienEtre: 80, sante: 100 },
    statsHidden: false,
    observedDays: 0,
    exceptional: false,
    restUntilDay: 0,
    lastTrainingDay: -1,
    trophies: 0,
    alive: true,
    // caractère sans effet sur les jauges, l'entraînement, les combats et les courses
    personality: 'sociable',
    ...partial,
  };
}
