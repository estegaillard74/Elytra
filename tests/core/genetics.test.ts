import { describe, expect, it } from 'vitest';
import { FAMILIES } from '../../src/core/families';
import { expressed, randomGenome, speciesName } from '../../src/core/genetics';
import { Rng } from '../../src/core/rng';
import type { Genome } from '../../src/core/types';

const beetle = FAMILIES.scarabee;

function dominantGenome(): Genome {
  const g: Genome = {};
  for (const locus of beetle.loci) {
    const top = locus.alleles.filter((a) => !a.mutant).sort((a, b) => b.dominance - a.dominance)[0];
    g[locus.id] = [top.id, top.id];
  }
  return g;
}

describe('expressed', () => {
  it('la version dominante s\'exprime', () => {
    const g = { ...dominantGenome(), cornes: ['aucune', 'longue'] as [string, string] };
    expect(expressed(beetle, g).cornes.id).toBe('aucune');
  });

  it('une version récessive en double s\'exprime', () => {
    const g = { ...dominantGenome(), cornes: ['longue', 'longue'] as [string, string] };
    expect(expressed(beetle, g).cornes.id).toBe('longue');
  });

  it('à dominance égale, la première version l\'emporte', () => {
    const g = { ...dominantGenome(), couleur: ['rouge', 'bleu'] as [string, string] };
    expect(expressed(beetle, g).couleur.id).toBe('rouge');
    const g2 = { ...dominantGenome(), couleur: ['bleu', 'rouge'] as [string, string] };
    expect(expressed(beetle, g2).couleur.id).toBe('bleu');
  });
});

describe('randomGenome', () => {
  it('ne produit aucune version mutante par défaut', () => {
    const rng = new Rng(3);
    for (const fam of Object.values(FAMILIES)) {
      for (let i = 0; i < 200; i++) {
        const g = randomGenome(fam, rng);
        for (const locus of fam.loci) {
          for (const id of g[locus.id]) {
            const allele = locus.alleles.find((a) => a.id === id);
            expect(allele, `${locus.id}:${id}`).toBeDefined();
            expect(allele!.mutant).toBe(false);
          }
        }
      }
    }
  });
});

describe('speciesName', () => {
  it('l\'espèce vient du gène « espèce », pas des autres gènes', () => {
    expect(speciesName(beetle, dominantGenome())).toBe('Scarabée commun');
    expect(speciesName(beetle, { ...dominantGenome(), espece: ['rhino', 'rhino'] })).toBe('Rhino des souches');
  });

  it('chaque famille a au moins 4 espèces', () => {
    for (const fam of Object.values(FAMILIES)) expect(fam.species.length).toBeGreaterThanOrEqual(4);
  });
});
