/** Planche de contrôle des dessins : `npm run sheet` écrit dist-sheet/index.html. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { FAMILIES } from '../src/core/families';
import { speciesName } from '../src/core/genetics';
import type { FamilyId, Genome } from '../src/core/types';
import { insectSvg } from '../src/render/insectSvg';

function g(family: FamilyId, over: Record<string, string>): Genome {
  const out: Genome = {};
  for (const locus of FAMILIES[family].loci) {
    const id = over[locus.id] ?? locus.alleles[0].id;
    out[locus.id] = [id, id];
  }
  return out;
}

const samples: [FamilyId, Record<string, string>, 'oeuf' | 'larve' | 'adulte'][] = [];
// chaque espèce de chaque famille, en adulte
for (const family of Object.values(FAMILIES)) {
  for (const sp of family.loci.find((l) => l.fixed)!.alleles) samples.push([family.id, { espece: sp.id }, 'adulte']);
}
samples.push(['scarabee', { couleur: 'or', reflets: 'irise', cornes: 'triple', taille: 'geante' }, 'adulte']);
samples.push(['araignee', { espece: 'loup', couleur: 'blanc', poils: 'dores', motif: 'sablier' }, 'adulte']);
samples.push(['scarabee', {}, 'oeuf']);
samples.push(['sauteur', { couleur: 'vert' }, 'larve']);

const cells = samples
  .map(([family, over, stage]) => {
    const genome = g(family, over);
    const label = stage === 'adulte' ? speciesName(FAMILIES[family], genome) : stage;
    return `<figure>${insectSvg(FAMILIES[family], genome, { stage, size: 160 })}<figcaption>${label}<br><small>${Object.values(over).join(' · ') || 'base'}</small></figcaption></figure>`;
  })
  .join('\n');

mkdirSync('dist-sheet', { recursive: true });
writeFileSync(
  'dist-sheet/index.html',
  `<!doctype html><meta charset="utf-8"><title>Planche Élytra</title><style>body{background:#1C1F1A;color:#ECEDE6;font:14px Georgia;display:grid;grid-template-columns:repeat(6,200px);gap:16px;padding:16px}figure{margin:0;background:#2A2E27;border-radius:12px;padding:8px;text-align:center}small{color:#9A9E92}</style>${cells}`,
);
console.log('dist-sheet/index.html');
