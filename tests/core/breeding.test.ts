import { describe, expect, it } from 'vitest';
import { FAMILIES } from '../../src/core/families';
import { breed, canBreed, nextMutationChance, previewOdds } from '../../src/core/genetics';
import { Rng } from '../../src/core/rng';
import { STAT_KEYS } from '../../src/core/types';
import { genomeOf, makeInsect } from './helpers';

const beetle = FAMILIES.scarabee;

describe('previewOdds', () => {
  it('donne les chances exactes d\'apparence par gène', () => {
    const a = genomeOf('scarabee', { cornes: ['aucune', 'longue'] });
    const b = genomeOf('scarabee', { cornes: ['aucune', 'longue'] });
    const odds = previewOdds(beetle, a, b).cornes;
    expect(odds.map((o) => [o.allele.id, o.p])).toEqual([
      ['aucune', 0.75],
      ['longue', 0.25],
    ]);
  });
});

describe('canBreed', () => {
  it('refuse deux mâles', () => {
    const r = canBreed(makeInsect({ sex: 'M' }), makeInsect({ sex: 'M' }), 20);
    expect(r).toEqual({ ok: false, reason: 'Il faut un mâle et une femelle' });
  });
  it('refuse deux familles', () => {
    const r = canBreed(makeInsect({ sex: 'M' }), makeInsect({ sex: 'F', family: 'mante' }), 20);
    expect(r).toEqual({ ok: false, reason: 'Pas de la même famille' });
  });
  it('refuse une larve', () => {
    const r = canBreed(makeInsect({ sex: 'M', ageDays: 2 }), makeInsect({ sex: 'F' }), 20);
    expect(r).toEqual({ ok: false, reason: 'Pas encore adulte' });
  });
  it('refuse une femelle au repos', () => {
    const r = canBreed(makeInsect({ sex: 'M' }), makeInsect({ sex: 'F', restUntilDay: 21 }), 20);
    expect(r).toEqual({ ok: false, reason: 'La femelle se repose' });
  });
  it('accepte un couple adulte', () => {
    expect(canBreed(makeInsect({ sex: 'F' }), makeInsect({ sex: 'M' }), 20)).toEqual({ ok: true });
  });
});

describe('breed', () => {
  it('un seul œuf, stats jamais catastrophiques, sans mutation à 0 %', () => {
    for (let seed = 0; seed < 500; seed++) {
      const mother = makeInsect({ sex: 'F', inherited: { force: 20, vitesse: 60, endurance: 95, agilite: 1 } });
      const father = makeInsect({ sex: 'M', inherited: { force: 80, vitesse: 40, endurance: 99, agilite: 3 } });
      const { egg, mutated } = breed(mother, father, { rng: new Rng(seed), today: 20, mutationChance: 0, newId: () => 'e' });
      expect(mutated).toBeNull();
      expect(egg.ageDays).toBe(0);
      expect(egg.parents).toEqual([mother.id, father.id]);
      for (const k of STAT_KEYS) {
        expect(egg.inherited[k]).toBeGreaterThanOrEqual(Math.max(1, Math.min(mother.inherited[k], father.inherited[k]) - 5));
        expect(egg.inherited[k]).toBeLessThanOrEqual(100);
      }
      for (const locus of beetle.loci) {
        for (const id of egg.genome[locus.id]) expect(locus.alleles.find((a) => a.id === id)!.mutant).toBe(false);
      }
      expect(mother.restUntilDay).toBe(22);
    }
  });

  it('chaque version vient d\'un parent', () => {
    const mother = makeInsect({ sex: 'F', genome: genomeOf('scarabee', { couleur: ['vert', 'vert'] }) });
    const father = makeInsect({ sex: 'M', genome: genomeOf('scarabee', { couleur: ['rouge', 'rouge'] }) });
    const { egg } = breed(mother, father, { rng: new Rng(1), today: 20, mutationChance: 0, newId: () => 'e' });
    expect([...egg.genome.couleur].sort()).toEqual(['rouge', 'vert']);
  });

  it('à 100 %, exactement un gène porte une version mutante', () => {
    for (let seed = 0; seed < 100; seed++) {
      const { egg, mutated } = breed(makeInsect({ sex: 'F' }), makeInsect({ sex: 'M' }), {
        rng: new Rng(seed),
        today: 20,
        mutationChance: 1,
        newId: () => 'e',
      });
      let count = 0;
      for (const locus of beetle.loci) {
        for (const id of egg.genome[locus.id]) if (locus.alleles.find((a) => a.id === id)!.mutant) count++;
      }
      expect(count).toBe(1);
      expect(mutated).not.toBeNull();
    }
  });
});

describe('nextMutationChance', () => {
  it('monte de 5 % jusqu\'à 30 % et retombe à 5 % après une nouveauté', () => {
    expect(nextMutationChance(0.05, false)).toBeCloseTo(0.1);
    expect(nextMutationChance(0.3, false)).toBe(0.3);
    expect(nextMutationChance(0.2, true)).toBe(0.05);
  });
});
