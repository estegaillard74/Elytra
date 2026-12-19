// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { FAMILIES } from '../../src/core/families';
import { insectSvg } from '../../src/render/insectSvg';
import { genomeOf } from '../core/helpers';

const adult = { stage: 'adulte' as const, size: 120 };

function parse(svg: string): Document {
  return new DOMParser().parseFromString(svg, 'image/svg+xml');
}

function ids(svg: string): string[] {
  return [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
}

describe('insectSvg', () => {
  it('XML valide avec un dégradé radial, pour chaque famille et chaque stade', () => {
    for (const family of Object.values(FAMILIES)) {
      for (const stage of ['oeuf', 'larve', 'adulte'] as const) {
        const svg = insectSvg(family, genomeOf(family.id), { stage, size: 120 });
        const doc = parse(svg);
        expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
        expect(doc.documentElement.getAttribute('viewBox')).toBe('0 0 200 220');
        expect(svg).toContain('radialGradient');
      }
    }
  });
  it('les cornes changent le dessin ; triple = 3 cornes', () => {
    const none = insectSvg(FAMILIES.scarabee, genomeOf('scarabee', { cornes: ['aucune', 'aucune'] }), adult);
    const short = insectSvg(FAMILIES.scarabee, genomeOf('scarabee', { cornes: ['courte', 'courte'] }), adult);
    const triple = insectSvg(FAMILIES.scarabee, genomeOf('scarabee', { cornes: ['triple', 'triple'] }), adult);
    expect(none).not.toBe(short);
    expect(none.match(/data-part="corne"/g)).toBeNull();
    expect(triple.match(/data-part="corne"/g)).toHaveLength(3);
  });
  it('toujours le même dessin pour le même génome', () => {
    const g = genomeOf('mante', { pattes: ['epineuses', 'epineuses'] });
    expect(insectSvg(FAMILIES.mante, g, adult)).toBe(insectSvg(FAMILIES.mante, g, adult));
  });
  it('aucun identifiant partagé entre deux génomes', () => {
    const a = ids(insectSvg(FAMILIES.scarabee, genomeOf('scarabee'), adult));
    const b = ids(insectSvg(FAMILIES.scarabee, genomeOf('scarabee', { couleur: ['vert', 'vert'] }), adult));
    expect(a.length).toBeGreaterThan(0);
    expect(a.filter((x) => b.includes(x))).toEqual([]);
    expect(new Set(a).size).toBe(a.length);
  });
  it('chaque version visible change le dessin', () => {
    for (const family of Object.values(FAMILIES)) {
      for (const locus of family.loci) {
        const seen = new Set<string>();
        // une espèce qui n'impose pas ce gène (le Rhino a toujours une longue corne…)
        const free = family.loci[0].alleles.find((sp) => !sp.look?.[locus.id])!.id;
        for (const allele of locus.alleles) {
          const genome = genomeOf(family.id, { espece: [free, free], [locus.id]: [allele.id, allele.id] });
          seen.add(insectSvg(family, genome, adult).replace(/id="[^"]+"|url\(#[^)]+\)/g, ''));
        }
        expect(seen.size, `${family.id}.${locus.id}`).toBe(locus.alleles.length);
      }
    }
  });
});
