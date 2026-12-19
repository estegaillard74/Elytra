import { expressed, speciesOf } from '../core/genetics';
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
  noir: ['#8A8F99', '#23252B', '#050506'],
  jaune: ['#FFF1B0', '#C9A23A', '#3E2C08'],
  blanc: ['#FFFFFF', '#D9D6CC', '#3A3833'],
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

function beetleSvg(p: string, shown: Record<string, string>, size: number, extras: string[], name: string): string {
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
      : '') +
    `<filter id="${p}soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>`;

  const legs =
    `<g stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `<polyline points="78,102 56,90 40,74 30,68"/><polyline points="76,128 50,130 30,142 20,144"/><polyline points="80,156 58,174 46,198 40,206"/>` +
    `<polyline points="122,102 144,90 160,74 170,68"/><polyline points="124,128 150,130 170,142 180,144"/><polyline points="120,156 142,174 154,198 160,206"/>` +
    `<polyline points="90,56 80,40 70,30 64,22" stroke-width="1.6"/><polyline points="110,56 120,40 130,30 136,22" stroke-width="1.6"/>` +
    `</g>`;
  const round = extras.includes('ronde');
  const elytra = round
    ? `M54 116 Q56 100 100 98 Q144 100 146 116 Q150 170 128 198 Q112 212 100 212 Q88 212 72 198 Q50 170 54 116 Z`
    : `M60 114 Q60 102 100 100 Q140 102 140 114 L136 180 Q130 210 100 214 Q70 210 64 180 Z`;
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
  const neck = extras.includes('cou');
  const headY = neck ? 34 : 62;
  const proFill = extras.includes('bombardier') ? '#E0782A' : `url(#${p}pro)`;
  const body =
    `<ellipse cx="104" cy="${116 + 90 * FIT * scale}" rx="${52 * FIT * scale}" ry="${12 * scale}" fill="#000" opacity="0.32" filter="url(#${p}soft)"/>` +
    `<g transform="translate(100 110) scale(${FIT * scale}) translate(-100 -108)">` +
    (extras.includes('boule') ? `<circle cx="100" cy="196" r="34" fill="#6B4A2A" stroke="${INK}" stroke-width="1.5"/><g fill="#4A3018" opacity="0.6"><circle cx="88" cy="186" r="4"/><circle cx="112" cy="204" r="5"/><circle cx="104" cy="182" r="3"/></g>` : '') +
    (extras.includes('lueur') ? `<ellipse cx="100" cy="200" rx="34" ry="22" fill="#FFF27A" opacity="0.35"/><ellipse cx="100" cy="200" rx="22" ry="14" fill="#FFF7A8" opacity="0.6"/>` : '') +
    legs +
    `<path d="${elytra}" fill="url(#${p}ely)" stroke="${INK}" stroke-width="1.5"/>` +
    (extras.includes('lueur') ? `<path d="M74 186 Q100 200 126 186 Q122 210 100 213 Q78 210 74 186 Z" fill="#FFF27A" stroke="${INK}" stroke-width="1"/>` : '') +
    (iridescent ? `<path d="${elytra}" fill="url(#${p}iri)" opacity="0.42"/>` : '') +
    pattern +
    `<path d="M100 102 L100 213" stroke="${INK}" stroke-width="1.5"/>` +
    shine +
    // reflets doux de la lumière sur la carapace
    `<ellipse cx="80" cy="134" rx="6" ry="20" fill="#FFFFFF" opacity="${metallic ? 0.45 : 0.28}" filter="url(#${p}soft)"/>` +
    `<ellipse cx="120" cy="150" rx="4" ry="12" fill="#FFFFFF" opacity="0.14" filter="url(#${p}soft)"/>` +
    `<path d="M64 102 Q64 74 100 72 Q136 74 136 102 Q118 108 100 108 Q82 108 64 102 Z" fill="${proFill}" stroke="${INK}" stroke-width="1.5"/>` +
    `<ellipse cx="88" cy="84" rx="12" ry="5" fill="#FFFFFF" opacity="0.38" filter="url(#${p}soft)"/>` +
    (neck ? `<path d="M93 74 L95 42 L105 42 L107 74 Z" fill="${tone[1]}" stroke="${INK}" stroke-width="1.3"/>` : '') +
    jaws(extras) +
    `<ellipse cx="100" cy="${headY}" rx="16" ry="12" fill="${extras.includes('bombardier') ? '#E0782A' : tone[2]}" stroke="${INK}" stroke-width="1.5"/>` +
    (neck ? '' : horns(p, shown.cornes)) +
    (extras.includes('hercule') ? `<path d="M94 78 Q90 30 98 -6 Q100 -10 102 -6 Q110 30 106 78 Z" fill="url(#${p}horn)" stroke="${INK}" stroke-width="1.5" data-part="corne"/>` : '') +
    `<ellipse cx="89" cy="${headY - 1}" rx="3" ry="4" fill="#020202"/><ellipse cx="111" cy="${headY - 1}" rx="3" ry="4" fill="#020202"/>` +
    `</g>`;
  return wrap(size, name, defs, body);
}

/** Mandibules de lucane (cerf-volant) ou grandes mandibules en scie (titan). */
function jaws(extras: string[]): string {
  const fill = `fill="#5A2E14" stroke="${INK}" stroke-width="1.4"`;
  if (extras.includes('grandesMandibules')) {
    const side = (k: 1 | -1) => {
      const x = (v: number) => 100 + k * v;
      return `<path d="M${x(8)} 56 Q${x(30)} 30 ${x(26)} 0 Q${x(22)} -10 ${x(16)} -4 Q${x(20)} 24 ${x(2)} 52 Z" ${fill}/>` +
        `<g stroke="${INK}" stroke-width="1.6">${[8, 18, 28, 38].map((y) => `<line x1="${x(20)}" y1="${y}" x2="${x(13)}" y2="${y + 3}"/>`).join('')}</g>`;
    };
    return side(-1) + side(1);
  }
  if (extras.includes('mandibules')) {
    const side = (k: 1 | -1) => {
      const x = (v: number) => 100 + k * v;
      return `<path d="M${x(8)} 56 Q${x(26)} 40 ${x(22)} 18 L${x(30)} 24 L${x(24)} 12 Q${x(16)} 8 ${x(14)} 20 Q${x(16)} 40 ${x(2)} 52 Z" ${fill}/>`;
    };
    return side(-1) + side(1);
  }
  return '';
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

function mantisSvg(p: string, shown: Record<string, string>, size: number, extras: string[], name: string): string {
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
      (spines ? `<g stroke="${INK}" stroke-width="1.5" stroke-linecap="round">${spines}</g>` : '') +
      (extras.includes('petales') ? `<ellipse cx="${x(26)}" cy="86" rx="9" ry="6" fill="${tone[0]}" stroke="${leg}" stroke-width="1"/>` : '') +
      (extras.includes('diable') ? `<ellipse cx="${x(17)}" cy="80" rx="5" ry="9" fill="#C8283C" stroke="${INK}" stroke-width="1"/><ellipse cx="${x(17)}" cy="80" rx="2.5" ry="4" fill="#3F4FD8"/>` : '')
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
  const leafy = extras.includes('feuille')
    ? `<path d="M100 100 Q64 120 72 170 Q86 200 100 196 Q114 200 128 170 Q136 120 100 100 Z" fill="${tone[1]}" stroke="${leg}" stroke-width="1.2" opacity="0.85"/><path d="M100 104 L100 194 M100 130 L80 146 M100 130 L120 146 M100 160 L84 176 M100 160 L116 176" stroke="${tone[2]}" stroke-width="1" fill="none" opacity="0.7"/>`
    : '';
  const petals = extras.includes('petales')
    ? `<g fill="${tone[0]}" stroke="${leg}" stroke-width="1" opacity="0.95"><ellipse cx="54" cy="126" rx="12" ry="7"/><ellipse cx="146" cy="126" rx="12" ry="7"/><ellipse cx="50" cy="170" rx="12" ry="7"/><ellipse cx="150" cy="170" rx="12" ry="7"/></g>`
    : '';
  const head =
    (extras.includes('crete') ? `<path d="M92 30 L100 -6 L108 30 Z" fill="${tone[1]}" stroke="${leg}" stroke-width="1.2"/>` : '') +
    (extras.includes('corneTete') ? `<path d="M96 28 Q94 6 100 -10 Q106 6 104 28 Z" fill="${tone[2]}" stroke="${INK}" stroke-width="1.2"/>` : '');
  const body =
    `<ellipse cx="100" cy="${110 + 104 * FIT * scale}" rx="${30 * FIT * scale}" ry="5" fill="#000" opacity="0.25"/>` +
    `<g transform="translate(100 110) scale(${FIT * scale}) translate(-100 -106)">` +
    walking +
    petals +
    `<path d="M100 96 Q84 110 86 160 Q90 206 100 210 Q110 206 114 160 Q116 110 100 96 Z" fill="url(#${p}abd)" stroke="${leg}" stroke-width="1.4"/>` +
    `<g stroke="${leg}" stroke-width="0.9" opacity="0.45" fill="none"><path d="M88 130 Q100 134 112 130"/><path d="M87 150 Q100 154 113 150"/><path d="M88 170 Q100 174 112 170"/><path d="M90 190 Q100 194 110 190"/></g>` +
    wings +
    leafy +
    `<path d="M95 100 L96 52 Q100 46 104 52 L105 100 Z" fill="url(#${p}abd)" stroke="${leg}" stroke-width="1.3"/>` +
    forelegs +
    head +
    `<path d="M80 34 Q100 20 120 34 Q110 52 100 56 Q90 52 80 34 Z" fill="url(#${p}head)" stroke="${leg}" stroke-width="1.4"/>` +
    `<ellipse cx="84" cy="34" rx="5" ry="6" fill="${mix(tone[1], '#C9B26A')}" stroke="${leg}" stroke-width="1"/><ellipse cx="116" cy="34" rx="5" ry="6" fill="${mix(tone[1], '#C9B26A')}" stroke="${leg}" stroke-width="1"/>` +
    `<circle cx="84" cy="33" r="1.6" fill="${INK}"/><circle cx="116" cy="33" r="1.6" fill="${INK}"/>` +
    `<g stroke="${leg}" stroke-width="1.2" fill="none" stroke-linecap="round"><path d="M95 26 Q88 10 78 2"/><path d="M105 26 Q112 10 122 2"/></g>` +
    `</g>`;
  return wrap(size, name, defs, body);
}

// ---------- Araignée ----------

const SPIDER_TONES: Record<string, Tone> = {
  brun: ['#D6A56E', '#7A4E2A', '#24140A'],
  gris: ['#D9DAD4', '#7C7E78', '#1F201D'],
  noir: ['#6E6E74', '#1E1E22', '#040405'],
  roux: ['#FFB98A', '#B5552C', '#3A1408'],
  jaune: ['#FFF7B8', '#E8C53A', '#4A3A06'],
  bleu: ['#B9E4FF', '#2E6FC4', '#08182E'],
  blanc: ['#FFFFFF', '#E6E4DE', '#6E6B62'],
};

function spiderSvg(p: string, shown: Record<string, string>, size: number, extras: string[], name: string): string {
  const tone = SPIDER_TONES[shown.couleur] ?? SPIDER_TONES.brun;
  const scale = SCALE[shown.taille] ?? 1;
  const hairy = shown.poils === 'velus' || shown.poils === 'dores';
  const hair = shown.poils === 'dores' ? '#F2C84B' : tone[0];
  const defs =
    radial(`${p}abd`, tone, { cx: '40%', cy: '30%', mid: 0.45 }) +
    radial(`${p}ceph`, tone, { cx: '45%', cy: '35%', mid: 0.5 });
  const long = extras.includes('longuesPattes') ? 1.3 : 1;
  const crab = extras.includes('crabe');
  const legW = hairy ? 5 : 3;
  // 4 paires de pattes : genou en haut, pied au bout
  const legs = [
    [-60, 40], [-30, 70], [10, 80], [45, 70],
  ].map(([angle, reach], k) => {
    const r = reach * long * (crab && k < 2 ? 1.25 : 1);
    return [1, -1].map((side) => {
      const a = ((angle - 90) * Math.PI) / 180;
      const ox = 100 + side * 14;
      const oy = 92 + k * 8;
      const kx = ox + side * Math.cos(a + Math.PI / 2) * 0 + side * r * 0.55;
      const ky = oy - 26 + k * 14;
      const fx = ox + side * r * (crab && k < 2 ? 1.1 : 0.95);
      const fy = oy + (k - 1.5) * 34 * long;
      return `<polyline points="${ox},${oy} ${kx.toFixed(1)},${ky.toFixed(1)} ${fx.toFixed(1)},${fy.toFixed(1)}"/>`;
    }).join('');
  }).join('');
  const legGroup =
    `<g stroke="${tone[2]}" stroke-width="${legW}" fill="none" stroke-linecap="round" stroke-linejoin="round">${legs}</g>` +
    (hairy ? `<g stroke="${hair}" stroke-width="1.2" fill="none" opacity="0.7" stroke-dasharray="2 3">${legs}</g>` : '');
  let pattern = '';
  if (shown.motif === 'croix') {
    pattern = `<g stroke="#FFFFFF" stroke-width="4" opacity="0.8" stroke-linecap="round"><line x1="100" y1="128" x2="100" y2="172"/><line x1="84" y1="142" x2="116" y2="142"/></g><g fill="#FFFFFF" opacity="0.6"><circle cx="86" cy="160" r="3"/><circle cx="114" cy="160" r="3"/></g>`;
  } else if (shown.motif === 'rayures') {
    pattern = `<g stroke="${tone[2]}" stroke-width="5" opacity="0.55" fill="none"><path d="M76 138 Q100 146 124 138"/><path d="M74 156 Q100 164 126 156"/><path d="M78 174 Q100 182 122 174"/></g>`;
  } else if (shown.motif === 'sablier') {
    pattern = `<path d="M92 140 L108 140 L100 152 L108 164 L92 164 L100 152 Z" fill="#D0202A" stroke="${INK}" stroke-width="0.8"/>`;
  }
  const fan = extras.includes('eventail')
    ? `<path d="M64 140 Q100 96 136 140 Q120 150 100 150 Q80 150 64 140 Z" fill="#2E6FC4" stroke="${INK}" stroke-width="1.2"/><path d="M72 138 Q100 108 128 138" stroke="#F28A2E" stroke-width="5" fill="none"/><path d="M80 138 Q100 118 120 138" stroke="#5FD3C8" stroke-width="4" fill="none"/>`
    : '';
  const bigEyes = extras.includes('grosYeux')
    ? `<circle cx="93" cy="72" r="5" fill="#050505"/><circle cx="107" cy="72" r="5" fill="#050505"/><circle cx="91.5" cy="70.5" r="1.6" fill="#FFF"/><circle cx="105.5" cy="70.5" r="1.6" fill="#FFF"/>`
    : `<circle cx="96" cy="72" r="2.2" fill="#050505"/><circle cx="104" cy="72" r="2.2" fill="#050505"/>`;
  const body =
    `<ellipse cx="100" cy="${110 + 100 * FIT * scale}" rx="${50 * FIT * scale}" ry="6" fill="#000" opacity="0.25"/>` +
    `<g transform="translate(100 110) scale(${FIT * scale}) translate(-100 -110)">` +
    legGroup +
    `<ellipse cx="100" cy="152" rx="${hairy ? 32 : 28}" ry="${hairy ? 40 : 36}" fill="url(#${p}abd)" stroke="${INK}" stroke-width="1.5"/>` +
    (hairy ? `<ellipse cx="100" cy="152" rx="32" ry="40" fill="none" stroke="${hair}" stroke-width="2" stroke-dasharray="1 3" opacity="0.8"/>` : '') +
    pattern +
    fan +
    `<ellipse cx="100" cy="94" rx="20" ry="22" fill="url(#${p}ceph)" stroke="${INK}" stroke-width="1.5"/>` +
    `<g stroke="${tone[2]}" stroke-width="3" stroke-linecap="round" fill="none"><path d="M94 74 Q88 62 92 54"/><path d="M106 74 Q112 62 108 54"/></g>` +
    bigEyes +
    `<g fill="#050505"><circle cx="90" cy="80" r="1.4"/><circle cx="110" cy="80" r="1.4"/><circle cx="94" cy="82" r="1.2"/><circle cx="106" cy="82" r="1.2"/></g>` +
    `</g>`;
  return wrap(size, name, defs, body);
}

// ---------- Scorpion ----------

const SCORPION_TONES: Record<string, Tone> = {
  brun: ['#D9A66A', '#80512A', '#26150A'],
  noir: ['#6A6D74', '#1B1C20', '#030304'],
  jaune: ['#FFF2B0', '#D8B048', '#4A3608'],
  bleu: ['#A9C8E8', '#2D4E78', '#08121F'],
  blanc: ['#FFFFFF', '#DDE6E2', '#5E6A66'],
};

function scorpionSvg(p: string, shown: Record<string, string>, size: number, extras: string[], name: string): string {
  const tone = SCORPION_TONES[shown.couleur] ?? SCORPION_TONES.brun;
  const scale = SCALE[shown.taille] ?? 1;
  const defs = radial(`${p}body`, tone, { cx: '40%', cy: '30%', mid: 0.45 }) + radial(`${p}claw`, tone, { cx: '35%', cy: '30%', mid: 0.5 });
  const claw: Record<string, [number, number]> = { fines: [10, 15], normales: [14, 18], larges: [18, 21], geantes: [23, 26] };
  const [cw, ch] = claw[shown.pinces] ?? claw.normales;
  const pincer = (side: 1 | -1) => {
    const x = (v: number) => 100 + side * v;
    return (
      `<polyline points="${x(14)},88 ${x(34)},74 ${x(40)},54" stroke="${tone[1]}" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<polyline points="${x(14)},88 ${x(34)},74 ${x(40)},54" stroke="${INK}" stroke-width="1" fill="none" stroke-linejoin="round" opacity="0.6"/>` +
      `<ellipse cx="${x(42)}" cy="${42 - ch / 3}" rx="${cw}" ry="${ch}" fill="url(#${p}claw)" stroke="${INK}" stroke-width="1.4"/>` +
      `<path d="M${x(42 - cw / 2)} ${30 - ch} Q${x(40)} ${14 - ch} ${x(34)} ${18 - ch}" stroke="${tone[2]}" stroke-width="${3 + cw / 6}" fill="none" stroke-linecap="round"/>` +
      `<path d="M${x(46 + cw / 3)} ${30 - ch} Q${x(48)} ${12 - ch} ${x(54)} ${16 - ch}" stroke="${tone[2]}" stroke-width="${3 + cw / 6}" fill="none" stroke-linecap="round"/>`
    );
  };
  const legs =
    `<g stroke="${tone[2]}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    [0, 1, 2, 3].map((k) => [1, -1].map((side) => {
      const x = (v: number) => 100 + side * v;
      const y = 104 + k * 14;
      return `<polyline points="${x(16)},${y} ${x(42)},${y - 8 + k * 2} ${x(56)},${y + 10 + k * 4}"/>`;
    }).join('')).join('') +
    `</g>`;
  const tailSegs = shown.queue === 'longue' ? 6 : 5;
  const thick = shown.queue === 'epaisse' ? 1.35 : 1;
  const segs: string[] = [];
  for (let k = 0; k < tailSegs; k++) {
    const y = 162 + k * 12;
    const r = (10 - k * 0.8) * thick;
    segs.push(`<ellipse cx="100" cy="${y}" rx="${r.toFixed(1)}" ry="8" fill="url(#${p}body)" stroke="${INK}" stroke-width="1.2"/>`);
  }
  const endY = 162 + tailSegs * 12;
  const stinger =
    `<ellipse cx="100" cy="${endY + 2}" rx="${(8 * thick).toFixed(1)}" ry="9" fill="${tone[1]}" stroke="${INK}" stroke-width="1.2"/>` +
    `<path d="M96 ${endY + 8} Q100 ${endY + 24} 110 ${endY + 18}" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  const glow = extras.includes('lueurBleue')
    ? `<ellipse cx="100" cy="140" rx="70" ry="110" fill="#7FF7FF" opacity="0.18"/><ellipse cx="100" cy="140" rx="46" ry="80" fill="#B8FFFF" opacity="0.22"/>`
    : '';
  const plates = [96, 112, 128, 144].map((y) => `<path d="M80 ${y} Q100 ${y + 5} 120 ${y}" stroke="${tone[2]}" stroke-width="1" fill="none" opacity="0.6"/>`).join('');
  const body =
    `<ellipse cx="100" cy="${110 + 104 * FIT * scale}" rx="${44 * FIT * scale}" ry="6" fill="#000" opacity="0.25"/>` +
    `<g transform="translate(100 110) scale(${FIT * scale * 0.92}) translate(-100 -122)">` +
    glow +
    legs +
    pincer(-1) +
    pincer(1) +
    segs.join('') +
    stinger +
    `<path d="M80 84 Q100 74 120 84 L124 150 Q100 164 76 150 Z" fill="url(#${p}body)" stroke="${INK}" stroke-width="1.5"/>` +
    plates +
    `<g fill="#050505"><circle cx="96" cy="84" r="2"/><circle cx="104" cy="84" r="2"/></g>` +
    `</g>`;
  return wrap(size, name, defs, body);
}

// ---------- Sauteurs : grillons, criquets, sauterelles ----------

const HOPPER_TONES: Record<string, Tone> = {
  vert: ['#E0F7A8', '#6FAF34', '#1F3A0C'],
  brun: ['#E2C08A', '#8C6236', '#2B1A0B'],
  gris: ['#E0E0DA', '#86887F', '#25261F'],
  noir: ['#77767A', '#232226', '#050505'],
  rose: ['#FFE0EE', '#E58AB4', '#5E2341'],
};

function hopperSvg(p: string, shown: Record<string, string>, size: number, extras: string[], name: string): string {
  const tone = HOPPER_TONES[shown.couleur] ?? HOPPER_TONES.vert;
  const scale = SCALE[shown.taille] ?? 1;
  const cricket = extras.includes('grillon');
  const defs =
    radial(`${p}body`, tone, { cx: '40%', cy: '30%', mid: 0.45 }) +
    radial(`${p}wing`, [mix(tone[0], '#FFFFFF'), mix(tone[1], tone[0]), tone[1]], { cx: '30%', cy: '20%', r: '90%', mid: 0.5 }) +
    (extras.includes('arcenciel')
      ? `<linearGradient id="${p}rain" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D8302A"/><stop offset="0.3" stop-color="#F2C12E"/><stop offset="0.6" stop-color="#2E8BD8"/><stop offset="1" stop-color="#D8302A"/></linearGradient>`
      : '');
  const fill = extras.includes('arcenciel') ? `url(#${p}rain)` : `url(#${p}body)`;
  const femur = shown.pattes === 'geantes' ? 13 : shown.pattes === 'puissantes' ? 10 : 7;
  const bodyEnd = cricket ? 180 : 200;
  const hind = (side: 1 | -1) => {
    const x = (v: number) => 100 + side * v;
    const spikes = extras.includes('epines')
      ? `<g stroke="${INK}" stroke-width="1.6">${[0, 1, 2, 3].map((k) => `<line x1="${x(40 + k * 0.5)}" y1="${146 + k * 10}" x2="${x(48 + k * 0.5)}" y2="${144 + k * 10}"/>`).join('')}</g>`
      : '';
    return (
      `<path d="M${x(12)} 116 Q${x(44 + femur)} 136 ${x(38)} ${bodyEnd - 10} Q${x(34)} ${bodyEnd - 2} ${x(29)} ${bodyEnd - 12} Q${x(28)} 140 ${x(8)} 126 Z" fill="${fill}" stroke="${INK}" stroke-width="1.3"/>` +
      `<path d="M${x(18)} 124 Q${x(32 + femur / 2)} 140 ${x(33)} ${bodyEnd - 16}" stroke="${tone[2]}" stroke-width="1" fill="none" opacity="0.6"/>` +
      `<polyline points="${x(36)},${bodyEnd - 8} ${x(24)},${bodyEnd + 14} ${x(30)},${bodyEnd + 18}" stroke="${tone[2]}" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
      spikes
    );
  };
  const front = extras.includes('pelles')
    ? `<g fill="${tone[1]}" stroke="${INK}" stroke-width="1.3"><path d="M84 70 L60 62 L56 74 L64 70 L62 82 L82 80 Z"/><path d="M116 70 L140 62 L144 74 L136 70 L138 82 L118 80 Z"/></g>`
    : `<g stroke="${tone[2]}" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="88,78 70,74 60,60"/><polyline points="112,78 130,74 140,60"/><polyline points="88,94 66,98 54,88"/><polyline points="112,94 134,98 146,88"/></g>`;
  const wingEnd = shown.ailes === 'longues' ? bodyEnd + 14 : shown.ailes === 'colorees' ? bodyEnd + 4 : bodyEnd - 30;
  const leaf = extras.includes('feuille');
  const wings =
    (shown.ailes === 'colorees' ? `<g fill="#D8302A" opacity="0.85"><path d="M100 96 Q70 120 78 ${wingEnd} L100 ${wingEnd - 10} Z"/><path d="M100 96 Q130 120 122 ${wingEnd} L100 ${wingEnd - 10} Z"/></g>` : '') +
    (leaf
      ? `<path d="M100 92 Q64 120 74 ${wingEnd + 6} Q90 ${wingEnd + 22} 100 ${wingEnd + 18} Q110 ${wingEnd + 22} 126 ${wingEnd + 6} Q136 120 100 92 Z" fill="url(#${p}wing)" stroke="${INK}" stroke-width="1.2"/><path d="M100 96 L100 ${wingEnd + 16} M100 126 L80 140 M100 126 L120 140 M100 156 L82 170 M100 156 L118 170" stroke="${tone[2]}" stroke-width="1" fill="none" opacity="0.7"/>`
      : `<path d="M98 94 Q84 110 88 ${wingEnd} Q94 ${wingEnd + 6} 100 ${wingEnd} Z" fill="url(#${p}wing)" stroke="${INK}" stroke-width="1.1" opacity="0.92"/>` +
        `<path d="M102 94 Q116 110 112 ${wingEnd} Q106 ${wingEnd + 6} 100 ${wingEnd} Z" fill="url(#${p}wing)" stroke="${INK}" stroke-width="1.1" opacity="0.92"/>`);
  const antennaLen = extras.includes('longuesAntennes') || cricket ? 1 : 0.35;
  const antennae =
    `<g stroke="${tone[2]}" stroke-width="1.3" fill="none" stroke-linecap="round">` +
    `<path d="M94 52 Q${80 - 30 * antennaLen} ${40 - 30 * antennaLen} ${70 - 50 * antennaLen} ${10 - 50 * antennaLen}"/>` +
    `<path d="M106 52 Q${120 + 30 * antennaLen} ${40 - 30 * antennaLen} ${130 + 50 * antennaLen} ${10 - 50 * antennaLen}"/></g>`;
  const cerci = cricket
    ? `<g stroke="${tone[2]}" stroke-width="2" stroke-linecap="round"><line x1="94" y1="${bodyEnd}" x2="86" y2="${bodyEnd + 24}"/><line x1="106" y1="${bodyEnd}" x2="114" y2="${bodyEnd + 24}"/></g>`
    : '';
  const bodyW = cricket ? 24 : 18;
  const body =
    `<ellipse cx="100" cy="${110 + 104 * FIT * scale}" rx="${40 * FIT * scale}" ry="6" fill="#000" opacity="0.25"/>` +
    `<g transform="translate(100 110) scale(${FIT * scale}) translate(-100 -118)">` +
    antennae +
    cerci +
    hind(-1) +
    hind(1) +
    front +
    `<path d="M100 84 Q${100 - bodyW} 100 ${100 - bodyW + 4} 150 Q${100 - bodyW / 2} ${bodyEnd} 100 ${bodyEnd + 4} Q${100 + bodyW / 2} ${bodyEnd} ${100 + bodyW - 4} 150 Q${100 + bodyW} 100 100 84 Z" fill="${fill}" stroke="${INK}" stroke-width="1.4"/>` +
    wings +
    `<path d="M82 66 Q100 58 118 66 L120 94 Q100 100 80 94 Z" fill="${fill}" stroke="${INK}" stroke-width="1.4"/>` +
    `<ellipse cx="100" cy="56" rx="${cricket ? 16 : 13}" ry="14" fill="${fill}" stroke="${INK}" stroke-width="1.4"/>` +
    `<ellipse cx="90" cy="54" rx="3.5" ry="4.5" fill="#1A1208"/><ellipse cx="110" cy="54" rx="3.5" ry="4.5" fill="#1A1208"/>` +
    `</g>`;
  return wrap(size, name, defs, body);
}

const TONES: Record<Family['id'], Record<string, Tone>> = {
  scarabee: BEETLE_TONES,
  mante: MANTIS_TONES,
  araignee: SPIDER_TONES,
  scorpion: SCORPION_TONES,
  sauteur: HOPPER_TONES,
};

/** Dessin réaliste, vue de dessus, tête en haut, calculé à partir des gènes (et de l'espèce). */
export function insectSvg(family: Family, genome: Genome, opts: { stage: DrawStage; size: number }): string {
  const p = `g${genomeHash(family, genome, opts.stage)}-`;
  const shown: Record<string, string> = {};
  for (const [locus, allele] of Object.entries(expressed(family, genome))) shown[locus] = allele.id;
  if (opts.stage === 'oeuf') return eggSvg(p, opts.size);
  const sp = speciesOf(family, genome);
  const extras = sp.extras ?? [];
  const tones = TONES[family.id];
  const tone = tones[shown.couleur] ?? Object.values(tones)[0];
  if (opts.stage === 'larve') return larvaSvg(p, tone, opts.size);
  const name = `${sp.label} ${shown.couleur}`;
  switch (family.id) {
    case 'mante':
      return mantisSvg(p, shown, opts.size, extras, name);
    case 'araignee':
      return spiderSvg(p, shown, opts.size, extras, name);
    case 'scorpion':
      return scorpionSvg(p, shown, opts.size, extras, name);
    case 'sauteur':
      return hopperSvg(p, shown, opts.size, extras, name);
    default:
      return beetleSvg(p, shown, opts.size, extras, name);
  }
}
