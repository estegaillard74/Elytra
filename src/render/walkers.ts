import type Phaser from 'phaser';
import { FAMILIES } from '../core/families';
import type { FamilyId, Genome, Insect } from '../core/types';
import { RES } from '../ui/layout';
import { genomeHash, insectSvg } from './insectSvg';
import { svgDataUrl } from './textures';

/**
 * Insectes qui marchent, vus de dessus : trois images par insecte, faites avec son dessin habituel,
 * sans son ombre et avec les pattes tournées autour de leur attache (−11°, 0°, +11°).
 */

/** Largeur affichée d'un combattant (le dessin a une marge pour les pattes écartées). */
export const WALKER_SIZE = 113;
const SWING = 11;

/** Le dessin d'un pas : `step` vaut -1, 0 ou 1. */
export function walkerSvg(insect: Pick<Insect, 'family' | 'genome'>, step: number, px: number): string {
  let leg = 0;
  return insectSvg(FAMILIES[insect.family], insect.genome, { stage: 'adulte', size: px })
    .replace(/(<\/defs>)\s*<ellipse[^>]*\/>/, '$1')
    .replace(/<polyline points="([\d.-]+),([\d.-]+)([^"]*)"\/>/g, (_m, x: string, y: string, rest: string) => {
      const way = (leg % 2 ? 1 : -1) * (Math.floor(leg / 2) % 2 ? 1 : -1);
      leg++;
      return `<polyline points="${x},${y}${rest}" transform="rotate(${way * step * SWING} ${x} ${y})"/>`;
    })
    .replace(/viewBox="[^"]*" width="\d+" height="\d+"/, `viewBox="-25 -15 250 250" width="${px}" height="${px}"`);
}

export function loadSvg(svg: string, px: number): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image(px, px);
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Dessin impossible'));
    img.src = svgDataUrl(svg);
  });
}

/** Clés des trois images (pattes en arrière, au repos, en avant), dessinées au premier appel. */
export async function ensureWalker(scene: Phaser.Scene, insect: Pick<Insect, 'family' | 'genome'>): Promise<string[]> {
  const base = `marche-${genomeHash(FAMILIES[insect.family], insect.genome, 'adulte')}`;
  const { textures } = scene.sys;
  const px = Math.round(WALKER_SIZE * RES);
  return Promise.all([-1, 0, 1].map(async (step) => {
    const key = `${base}-${step + 1}`;
    if (!textures.exists(key)) {
      const img = await loadSvg(walkerSvg(insect, step, px), px);
      if (!textures.exists(key)) textures.addImage(key, img);
    }
    return key;
  }));
}

/** Un génome ordinaire de cette espèce (pour les dessins des cartes). */
export function plainGenome(family: FamilyId, species: string): Genome {
  const g: Genome = {};
  for (const locus of FAMILIES[family].loci) {
    const top = locus.alleles.filter((a) => !a.mutant).sort((a, b) => b.dominance - a.dominance)[0];
    g[locus.id] = [top.id, top.id];
  }
  g.espece = [species, species];
  return g;
}
