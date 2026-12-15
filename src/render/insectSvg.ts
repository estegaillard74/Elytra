import { expressed } from '../core/genetics';
import type { Family, Genome } from '../core/types';

export type DrawStage = 'oeuf' | 'larve' | 'adulte';

/** Trois teintes : reflet clair, couleur, ombre presque noire. */
type Tone = [string, string, string];

const BEETLE_TONES: Record<string, Tone> = {
  brun: ['#C99A5B', '#7A4E24', '#2B170A'],
  vert: ['#C9F0A0', '#3F7F2A', '#0F2609'],
  rouge: ['#FFB693', '#A8321A', '#330A04'],
  bleu: ['#B8FFF1', '#2F7FB3', '#071E2A'],
  or: ['#FFF4B8', '#D1A22B', '#4A2F05'],
};

const MANTIS_TONES: Record<string, Tone> = {
  vert: ['#E2F7B0', '#79B040', '#26420F'],
  brun: ['#E2C397', '#8C6338', '#2E1D0C'],
  rose: ['#FFE6F0', '#DE8AB0', '#6E2C4A'],
  blanc: ['#FFFFFF', '#E4E7DC', '#8E968A'],
};

const SCALE: Record<string, number> = { petite: 0.85, moyenne: 1, grande: 1.12, geante: 1.25 };
const INK = '#140C06';
/** Le dessin de base est réduit pour qu'un géant tienne dans le cadre. */
const FIT = 0.8;

/** Petit hachage stable (FNV-1a) pour préfixer les identifiants internes. */
export function genomeHash(family: Family, genome: Genome, stage: DrawStage): string {
  const text = `${family.id}|${stage}|${family.loci.map((l) => `${l.id}=${genome[l.id]?.join(',')}`).join(';')}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function radial(id: string, tone: Tone, opts: { cx?: string; cy?: string; r?: string; mid?: number; shine?: boolean } = {}): string {
  const mid = opts.mid ?? 0.35;
  const stops = opts.shine
    ? `<stop offset="0" stop-color="#FFFFFF"/><stop offset="0.12" stop-color="${tone[0]}"/><stop offset="${mid}" stop-color="${tone[1]}"/><stop offset="1" stop-color="${tone[2]}"/>`
    : `<stop offset="0" stop-color="${tone[0]}"/><stop offset="${mid}" stop-color="${tone[1]}"/><stop offset="1" stop-color="${tone[2]}"/>`;
  return `<radialGradient id="${id}" cx="${opts.cx ?? '35%'}" cy="${opts.cy ?? '30%'}" r="${opts.r ?? '80%'}">${stops}</radialGradient>`;
}

function wrap(size: number, label: string, defs: string, body: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 220" width="${size}" height="${Math.round(size * 1.1)}" role="img" aria-label="${label}">` +
    `<defs>${defs}</defs>${body}</svg>`
  );
}

// ---------- Œuf et larve ----------

function eggSvg(p: string, size: number): string {
  const defs = radial(`${p}egg`, ['#FFFBEA', '#EFE3C0', '#A8956A'], { mid: 0.45 });
  const body =
    `<ellipse cx="100" cy="190" rx="42" ry="10" fill="#000" opacity="0.25"/>` +
    `<ellipse cx="100" cy="115" rx="44" ry="62" fill="url(#${p}egg)" stroke="#6E5E3C" stroke-width="1.5"/>` +
    `<g stroke="#B9A57A" stroke-width="1.2" fill="none" opacity="0.7">` +
    `<path d="M80 70 Q92 100 84 130 Q78 150 90 168"/><path d="M118 66 Q108 96 116 120"/><path d="M110 140 Q122 152 116 170"/></g>` +
    `<ellipse cx="84" cy="88" rx="10" ry="16" fill="#FFFFFF" opacity="0.45"/>`;
  return wrap(size, 'Œuf', defs, body);
}

function larvaSvg(p: string, tone: Tone, size: number): string {
  const pale: Tone = ['#FFF8EC', mix(tone[0], '#F4E7CF'), mix(tone[1], '#9C8058')];
  const defs = radial(`${p}lar`, pale, { cx: '35%', cy: '30%', r: '75%', mid: 0.55 });
  const segments: string[] = [];
  const count = 11;
  for (let k = count - 1; k >= 0; k--) {
    const a = -1.0 + (k / (count - 1)) * 3.6;
    const r = 15 + 14 * Math.sin((Math.PI * (k + 1.5)) / (count + 2));
    const cx = 100 + Math.cos(a) * 52;
    const cy = 118 + Math.sin(a) * 52;
    segments.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="url(#${p}lar)" stroke="#7A6342" stroke-width="1.4"/>`);
  }
  const ha = -1.0 - 0.32;
  const hx = 100 + Math.cos(ha) * 52;
  const hy = 118 + Math.sin(ha) * 52;
  const body =
    `<ellipse cx="100" cy="196" rx="62" ry="8" fill="#000" opacity="0.25"/>` +
    segments.join('') +
    `<circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="14" fill="${tone[1]}" stroke="${INK}" stroke-width="1.5"/>` +
    `<circle cx="${(hx + 5).toFixed(1)}" cy="${(hy - 4).toFixed(1)}" r="2.4" fill="${INK}"/>` +
    `<g stroke="${tone[2]}" stroke-width="2" stroke-linecap="round"><line x1="${(hx - 4).toFixed(1)}" y1="${(hy + 12).toFixed(1)}" x2="${(hx - 12).toFixed(1)}" y2="${(hy + 22).toFixed(1)}"/><line x1="${(hx + 4).toFixed(1)}" y1="${(hy + 13).toFixed(1)}" x2="${(hx + 2).toFixed(1)}" y2="${(hy + 25).toFixed(1)}"/></g>`;
  return wrap(size, 'Larve', defs, body);
}

/** Mélange deux couleurs hexadécimales à parts égales. */
function mix(a: string, b: string): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `#${pa.map((v, i) => Math.round((v + pb[i]) / 2).toString(16).padStart(2, '0')).join('')}`;
}

// ---------- Scarabée ----------

function beetleSvg(p: string, shown: Record<string, string>, size: number): string {
  const tone = BEETLE_TONES[shown.couleur] ?? BEETLE_TONES.brun;
  const metallic = shown.reflets === 'metallique';
  const iridescent = shown.reflets === 'irise';
  const scale = SCALE[shown.taille] ?? 1;
  const defs =
    radial(`${p}ely`, tone, metallic ? { r: '95%', mid: 0.28, shine: true } : { mid: 0.38 }) +
    radial(`${p}pro`, [mix(tone[0], tone[1]), tone[1], tone[2]], { cx: '40%', mid: 0.4 }) +
    `<linearGradient id="${p}horn" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#1A0F08"/><stop offset="1" stop-color="${mix(tone[1], '#6B4A2A')}"/></linearGradient>` +
    (iridescent
      ? `<linearGradient id="${p}iri" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#B36BFF"/><stop offset="0.35" stop-color="#3FE0C5"/><stop offset="0.65" stop-color="#FFD84A"/><stop offset="1" stop-color="#FF5FA2"/></linearGradient>`
      : '');

  const legs =
    `<g stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `<polyline points="78,102 56,90 40,74 30,68"/><polyline points="76,128 50,130 30,142 20,144"/><polyline points="80,156 58,174 46,198 40,206"/>` +
    `<polyline points="122,102 144,90 160,74 170,68"/><polyline points="124,128 150,130 170,142 180,144"/><polyline points="120,156 142,174 154,198 160,206"/>` +
    `<polyline points="90,56 80,40 70,30 64,22" stroke-width="1.6"/><polyline points="110,56 120,40 130,30 136,22" stroke-width="1.6"/>` +
    `</g>`;
  const elytra = `M60 114 Q60 102 100 100 Q140 102 140 114 L136 180 Q130 210 100 214 Q70 210 64 180 Z`;
  let pattern = '';
  if (shown.motif === 'taches') {
    pattern =
      `<g fill="${INK}" opacity="0.35">` +
      `<ellipse cx="80" cy="130" rx="7" ry="9"/><ellipse cx="120" cy="130" rx="7" ry="9"/><ellipse cx="84" cy="168" rx="8" ry="10"/>` +
      `<ellipse cx="116" cy="168" rx="8" ry="10"/><ellipse cx="92" cy="196" rx="5" ry="6"/><ellipse cx="108" cy="196" rx="5" ry="6"/></g>`;
  } else if (shown.motif === 'rayures') {
    pattern =
      `<g stroke="${INK}" stroke-width="5" opacity="0.35" fill="none" stroke-linecap="round">` +
      `<path d="M74 112 Q72 160 80 204"/><path d="M88 106 Q86 160 92 210"/><path d="M112 106 Q114 160 108 210"/><path d="M126 112 Q128 160 120 204"/></g>`;
  }
  const shine = metallic
    ? `<path d="M70 118 Q72 160 80 200" stroke="#FFFFFF" stroke-width="5" opacity="0.5" fill="none" stroke-linecap="round"/><path d="M130 122 Q128 150 124 176" stroke="#FFFFFF" stroke-width="2" opacity="0.3" fill="none"/>`
    : `<path d="M72 120 Q76 160 82 196" stroke="${tone[0]}" stroke-width="2" opacity="0.35" fill="none"/>`;
  const body =
    `<ellipse cx="100" cy="${110 + 106 * FIT * scale}" rx="${46 * FIT * scale}" ry="6" fill="#000" opacity="0.25"/>` +
    `<g transform="translate(100 110) scale(${FIT * scale}) translate(-100 -108)">` +
    legs +
    `<path d="${elytra}" fill="url(#${p}ely)" stroke="${INK}" stroke-width="1.5"/>` +
    (iridescent ? `<path d="${elytra}" fill="url(#${p}iri)" opacity="0.42"/>` : '') +
    pattern +
    `<path d="M100 102 L100 213" stroke="${INK}" stroke-width="1.5"/>` +
    shine +
    `<path d="M64 102 Q64 74 100 72 Q136 74 136 102 Q118 108 100 108 Q82 108 64 102 Z" fill="url(#${p}pro)" stroke="${INK}" stroke-width="1.5"/>` +
    `<ellipse cx="100" cy="62" rx="16" ry="12" fill="${tone[2]}" stroke="${INK}" stroke-width="1.5"/>` +
    horns(p, shown.cornes) +
    `<ellipse cx="89" cy="61" rx="3" ry="4" fill="#020202"/><ellipse cx="111" cy="61" rx="3" ry="4" fill="#020202"/>` +
    `</g>`;
  return wrap(size, `Scarabée ${shown.couleur}`, defs, body);
}

function horns(p: string, kind: string): string {
  const fill = `fill="url(#${p}horn)" stroke="${INK}" stroke-width="1.5" data-part="corne"`;
  switch (kind) {
    case 'courte':
      return `<path d="M95 54 Q94 40 100 32 Q106 40 105 54 Z" ${fill}/>`;
    case 'longue':
      return `<path d="M94 56 Q90 30 96 8 Q100 2 104 8 Q110 30 106 56 Z" ${fill}/><path d="M96 22 Q100 16 104 22" stroke="${INK}" stroke-width="1.2" fill="none"/>`;
    case 'triple':
      return (
        `<path d="M95 56 Q92 32 97 10 Q100 4 103 10 Q108 32 105 56 Z" ${fill}/>` +
        `<path d="M84 60 Q72 44 66 26 Q70 22 74 28 Q82 44 90 56 Z" ${fill}/>` +
        `<path d="M116 60 Q128 44 134 26 Q130 22 126 28 Q118 44 110 56 Z" ${fill}/>`
      );
    default:
      return '';
  }
}

// ---------- Mante ----------

function mantisSvg(p: string, shown: Record<string, string>, size: number): string {
  const tone = MANTIS_TONES[shown.couleur] ?? MANTIS_TONES.vert;
  const scale = SCALE[shown.taille] ?? 1;
  const wingTone: Tone = [mix(tone[0], '#FFFFFF'), mix(tone[1], tone[0]), tone[1]];
  const defs =
    radial(`${p}abd`, tone, { cx: '40%', cy: '30%', mid: 0.45 }) +
    radial(`${p}wing`, wingTone, { cx: '30%', cy: '20%', r: '90%', mid: 0.5 }) +
    radial(`${p}head`, tone, { cx: '45%', cy: '35%', mid: 0.5 });
  const leg = tone[2];
  const thin = `stroke="${leg}" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  const walking =
    `<g ${thin}>` +
    `<polyline points="92,104 66,96 44,108 30,128"/><polyline points="108,104 134,96 156,108 170,128"/>` +
    `<polyline points="92,118 62,132 44,162 36,196"/><polyline points="108,118 138,132 156,162 164,196"/>` +
    `</g>`;
  const wide = shown.pattes === 'larges' || shown.pattes === 'epineuses';
  const half = wide ? 6 : 4;
  const foreleg = (side: 1 | -1): string => {
    const x = (v: number) => 100 + side * v;
    const femur = `M${x(3)} 60 L${x(16 + half)} 74 L${x(22)} 96 L${x(16 - half / 2)} 98 L${x(10)} 76 Z`;
    const tibia = `M${x(22)} 96 L${x(10)} 64 L${x(8)} 66 L${x(17)} 96 Z`;
    const spines =
      shown.pattes === 'epineuses'
        ? [70, 78, 86, 93].map((y, k) => `<line x1="${x(12 + k * 2.2)}" y1="${y}" x2="${x(6 + k * 2.2)}" y2="${y + 3}"/>`).join('')
        : '';
    return (
      `<path d="${femur}" fill="${tone[1]}" stroke="${leg}" stroke-width="1.3" stroke-linejoin="round"/>` +
      `<path d="${tibia}" fill="${mix(tone[1], tone[2])}" stroke="${leg}" stroke-width="1.1" stroke-linejoin="round"/>` +
      (spines ? `<g stroke="${INK}" stroke-width="1.5" stroke-linecap="round">${spines}</g>` : '')
    );
  };
  const forelegs = foreleg(-1) + foreleg(1);
  const wingEnd = shown.ailes === 'courtes' ? 160 : 204;
  const wings =
    `<path d="M100 98 Q78 104 80 ${wingEnd - 20} Q86 ${wingEnd} 100 ${wingEnd} Z" fill="url(#${p}wing)" stroke="${leg}" stroke-width="1.2" opacity="0.9"/>` +
    `<path d="M100 98 Q122 104 120 ${wingEnd - 20} Q114 ${wingEnd} 100 ${wingEnd} Z" fill="url(#${p}wing)" stroke="${leg}" stroke-width="1.2" opacity="0.9"/>` +
    `<g stroke="${leg}" stroke-width="0.8" opacity="0.5" fill="none"><path d="M96 104 Q88 140 92 ${wingEnd - 6}"/><path d="M104 104 Q112 140 108 ${wingEnd - 6}"/></g>` +
    (shown.ailes === 'ocellees'
      ? `<g><circle cx="88" cy="150" r="8" fill="#F4E3A1" stroke="${INK}" stroke-width="1"/><circle cx="88" cy="150" r="4" fill="${INK}"/><circle cx="86.5" cy="148.5" r="1.3" fill="#FFF"/>` +
        `<circle cx="112" cy="150" r="8" fill="#F4E3A1" stroke="${INK}" stroke-width="1"/><circle cx="112" cy="150" r="4" fill="${INK}"/><circle cx="110.5" cy="148.5" r="1.3" fill="#FFF"/></g>`
      : '');
  const body =
    `<ellipse cx="100" cy="${110 + 104 * FIT * scale}" rx="${30 * FIT * scale}" ry="5" fill="#000" opacity="0.25"/>` +
    `<g transform="translate(100 110) scale(${FIT * scale}) translate(-100 -106)">` +
    walking +
    `<path d="M100 96 Q84 110 86 160 Q90 206 100 210 Q110 206 114 160 Q116 110 100 96 Z" fill="url(#${p}abd)" stroke="${leg}" stroke-width="1.4"/>` +
    `<g stroke="${leg}" stroke-width="0.9" opacity="0.45" fill="none"><path d="M88 130 Q100 134 112 130"/><path d="M87 150 Q100 154 113 150"/><path d="M88 170 Q100 174 112 170"/><path d="M90 190 Q100 194 110 190"/></g>` +
    wings +
    `<path d="M95 100 L96 52 Q100 46 104 52 L105 100 Z" fill="url(#${p}abd)" stroke="${leg}" stroke-width="1.3"/>` +
    forelegs +
    `<path d="M80 34 Q100 20 120 34 Q110 52 100 56 Q90 52 80 34 Z" fill="url(#${p}head)" stroke="${leg}" stroke-width="1.4"/>` +
    `<ellipse cx="84" cy="34" rx="5" ry="6" fill="${mix(tone[1], '#C9B26A')}" stroke="${leg}" stroke-width="1"/><ellipse cx="116" cy="34" rx="5" ry="6" fill="${mix(tone[1], '#C9B26A')}" stroke="${leg}" stroke-width="1"/>` +
    `<circle cx="84" cy="33" r="1.6" fill="${INK}"/><circle cx="116" cy="33" r="1.6" fill="${INK}"/>` +
    `<g stroke="${leg}" stroke-width="1.2" fill="none" stroke-linecap="round"><path d="M95 26 Q88 10 78 2"/><path d="M105 26 Q112 10 122 2"/></g>` +
    `</g>`;
  return wrap(size, `Mante ${shown.couleur}`, defs, body);
}

/** Dessin réaliste, vue de dessus, tête en haut, calculé à partir des gènes. */
export function insectSvg(family: Family, genome: Genome, opts: { stage: DrawStage; size: number }): string {
  const p = `g${genomeHash(family, genome, opts.stage)}-`;
  const shown: Record<string, string> = {};
  for (const [locus, allele] of Object.entries(expressed(family, genome))) shown[locus] = allele.id;
  if (opts.stage === 'oeuf') return eggSvg(p, opts.size);
  const tone = (family.id === 'mante' ? MANTIS_TONES : BEETLE_TONES)[shown.couleur] ?? BEETLE_TONES.brun;
  if (opts.stage === 'larve') return larvaSvg(p, tone, opts.size);
  return family.id === 'mante' ? mantisSvg(p, shown, opts.size) : beetleSvg(p, shown, opts.size);
}
