import type { Enclosure } from '../core/types';
import { decorSvg, furnitureDefs, plantSvg } from './furnitureArt';

/**
 * Décor réaliste d'un enclos, dessiné en SVG puis chargé comme une image (voir HabitatScene).
 * Vue en trois quarts : un fond éclairé en haut (vitre, paroi ou serre), puis le sol vu de dessus
 * sur lequel les insectes se promènent. Chaque type d'enclos a sa propre lumière.
 */

/** Clé de cache : change dès que l'enclos est réaménagé. */
export function backdropKey(e: Enclosure): string {
  return `decor-${e.id}-${e.kind}-${e.substrat}-${e.plants.join('.')}-${e.decor.join('.')}-${e.lamp ? 1 : 0}${e.mister ? 1 : 0}`;
}

/** Hauteur (depuis le haut du décor) où le fond rejoint le sol. */
export const HORIZON = 112;

type Tone = [string, string, string];

/** Couleurs du sol : loin (éclairé), milieu, près (dans l'ombre). */
const FLOORS: Record<string, Tone> = {
  terre: ['#8A6A44', '#5E4428', '#33220F'],
  terreau: ['#5A4028', '#3A2716', '#1E130A'],
  feuilles: ['#9A6A34', '#6E4720', '#3A2410'],
  copeaux: ['#A87A4A', '#7A5230', '#45291A'],
  sable: ['#EBD3A0', '#D2B27A', '#9E7E4E'],
  mousse: ['#8DB04E', '#5A8A34', '#2C4A1A'],
  argile: ['#C27048', '#954A2C', '#5A2814'],
};

/** Couleurs simples (fond, sol) pour dessiner un décor de secours sans SVG. */
export function fallbackTones(e: Enclosure): { wall: number; floor: [number, number, number] } {
  const tone = FLOORS[e.substrat] ?? FLOORS.terre;
  const hex = (c: string) => parseInt(c.slice(1), 16);
  const wall = e.kind === 'serre' ? 0xcfe3b8 : e.kind === 'terrarium' ? 0x9a7a58 : 0xeee6cf;
  return { wall, floor: [hex(tone[0]), hex(tone[1]), hex(tone[2])] };
}

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const f1 = (v: number) => v.toFixed(1);

function backWall(e: Enclosure, w: number, rnd: () => number): { defs: string; body: string } {
  const H = HORIZON + 30;
  if (e.kind === 'serre') {
    const leaves = Array.from({ length: 7 }, (_, k) => {
      const x = (k / 6) * w + (rnd() - 0.5) * 40;
      const s = 0.7 + rnd() * 0.6;
      const r = (rnd() - 0.5) * 60;
      return `<g transform="translate(${f1(x)} ${H + 10}) rotate(${f1(r)}) scale(${f1(s)})"><path d="M0 0 C-60 -10 -70 -90 -20 -120 C0 -130 10 -128 20 -120 C70 -90 60 -10 0 0 Z" fill="${['#2F6A3A', '#3A7A40', '#285A30'][k % 3]}"/></g>`;
    }).join('');
    const panes = Array.from({ length: 6 }, (_, k) => `<line x1="${f1((k * w) / 5)}" y1="0" x2="${f1((k * w) / 5)}" y2="${H}"/>`).join('') +
      `<line x1="0" y1="${H * 0.45}" x2="${w}" y2="${H * 0.45}"/>`;
    return {
      defs: `<linearGradient id="bk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E4F4DE"/><stop offset="0.6" stop-color="#9CCB98"/><stop offset="1" stop-color="#4E8A54"/></linearGradient>`,
      body: `<rect width="${w}" height="${H}" fill="url(#bk)"/><g stroke="#F4FAF0" stroke-width="3" opacity="0.6">${panes}</g>` +
        `<g filter="url(#flou)" opacity="0.85">${leaves}</g>` +
        Array.from({ length: 5 }, () => `<ellipse cx="${f1(rnd() * w)}" cy="${f1(30 + rnd() * 80)}" rx="${f1(50 + rnd() * 50)}" ry="${f1(10 + rnd() * 10)}" fill="#fff" opacity="0.2" filter="url(#flou)"/>`).join(''),
    };
  }
  if (e.kind === 'terrarium') {
    const cracks = Array.from({ length: 9 }, () => {
      const x = rnd() * w;
      const y = rnd() * H;
      return `<path d="M${f1(x)} ${f1(y)} l${f1((rnd() - 0.5) * 40)} ${f1(10 + rnd() * 20)} l${f1((rnd() - 0.5) * 30)} ${f1(8 + rnd() * 16)}" stroke="#3A2412" stroke-width="1.4" opacity="0.5" fill="none"/>`;
    }).join('');
    return {
      defs: `<linearGradient id="bk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7A5434"/><stop offset="1" stop-color="#4A301C"/></linearGradient>`,
      body: `<rect width="${w}" height="${H}" fill="url(#bk)"/>` +
        Array.from({ length: 14 }, () => `<ellipse cx="${f1(rnd() * w)}" cy="${f1(rnd() * H)}" rx="${f1(20 + rnd() * 40)}" ry="${f1(10 + rnd() * 18)}" fill="${['#8A6240', '#6A4428', '#9A7050'][Math.floor(rnd() * 3)]}" opacity="0.55" filter="url(#flou)"/>`).join('') +
        cracks,
    };
  }
  // bocal : intérieur de verre clair et lumineux
  return {
    defs: `<linearGradient id="bk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FBF5DA"/><stop offset="0.7" stop-color="#D9CDA0"/><stop offset="1" stop-color="#9E9064"/></linearGradient>`,
    body: `<rect width="${w}" height="${H}" fill="url(#bk)"/>` +
      Array.from({ length: 10 }, () => `<circle cx="${f1(rnd() * w)}" cy="${f1(rnd() * H)}" r="${f1(10 + rnd() * 24)}" fill="#FFF8D8" opacity="0.35" filter="url(#flou)"/>`).join(''),
  };
}

function floorDetails(sub: string, w: number, top: number, h: number, rnd: () => number): string {
  const out: string[] = [];
  const y = () => top + 20 + rnd() * (h - 30);
  const x = () => rnd() * w;
  const depth = (yy: number) => 0.6 + ((yy - top) / h) * 0.6; // plus gros près de nous
  switch (sub) {
    case 'feuilles':
      for (let k = 0; k < 70; k++) {
        const yy = y();
        const s = depth(yy);
        out.push(`<g transform="translate(${f1(x())} ${f1(yy)}) rotate(${f1(rnd() * 360)}) scale(${f1(s)})"><path d="M-14 0 C-8 -8 8 -8 14 0 C8 8 -8 8 -14 0 Z" fill="${['#B36D2A', '#9A5A22', '#C98A3A', '#7A4518', '#D9A441'][Math.floor(rnd() * 5)]}"/><path d="M-12 0 L12 0" stroke="#5A3410" stroke-width="0.8" opacity="0.6"/></g>`);
      }
      break;
    case 'copeaux':
      for (let k = 0; k < 90; k++) {
        const yy = y();
        const s = depth(yy);
        out.push(`<rect x="-8" y="-3" width="16" height="6" rx="2" transform="translate(${f1(x())} ${f1(yy)}) rotate(${f1(rnd() * 180)}) scale(${f1(s)})" fill="${['#B88A58', '#8A5E34', '#C9A06A', '#6E4626'][Math.floor(rnd() * 4)]}"/>`);
      }
      break;
    case 'sable':
      for (let k = 0; k < 8; k++) {
        const yy = top + 30 + k * ((h - 40) / 8);
        out.push(`<path d="M0 ${f1(yy)} C${f1(w * 0.3)} ${f1(yy - 8)} ${f1(w * 0.6)} ${f1(yy + 8)} ${w} ${f1(yy - 2)}" stroke="#FFF2D0" stroke-width="2" opacity="0.35" fill="none"/>`);
      }
      for (let k = 0; k < 260; k++) out.push(`<circle cx="${f1(x())}" cy="${f1(y())}" r="${f1(0.5 + rnd() * 1.2)}" fill="${rnd() < 0.5 ? '#8A6A3A' : '#FFF4DA'}" opacity="0.5"/>`);
      break;
    case 'mousse':
      for (let k = 0; k < 160; k++) {
        const yy = y();
        out.push(`<circle cx="${f1(x())}" cy="${f1(yy)}" r="${f1((3 + rnd() * 6) * depth(yy))}" fill="${['#7FAE3E', '#9BC24E', '#5E8C2E', '#4A7A28'][Math.floor(rnd() * 4)]}" opacity="0.85"/>`);
      }
      break;
    case 'argile':
      for (let k = 0; k < 16; k++) {
        let px = x();
        let py = y();
        let d = `M${f1(px)} ${f1(py)}`;
        for (let j = 0; j < 4; j++) {
          px += (rnd() - 0.5) * 50;
          py += (rnd() - 0.5) * 24;
          d += ` L${f1(px)} ${f1(py)}`;
        }
        out.push(`<path d="${d}" stroke="#4A1E0C" stroke-width="1.4" fill="none" opacity="0.55"/>`);
      }
      break;
    default: // terre, terreau : miettes et petits cailloux
      for (let k = 0; k < 180; k++) {
        const yy = y();
        out.push(`<circle cx="${f1(x())}" cy="${f1(yy)}" r="${f1((0.8 + rnd() * 2.6) * depth(yy))}" fill="${['#2A170A', '#5A3A1E', '#7A5432', '#9A7A54'][Math.floor(rnd() * 4)]}" opacity="0.75"/>`);
      }
      for (let k = 0; k < 10; k++) {
        const yy = y();
        out.push(`<ellipse cx="${f1(x())}" cy="${f1(yy)}" rx="${f1(5 * depth(yy))}" ry="${f1(3.4 * depth(yy))}" fill="#9A8E7A"/>`);
      }
  }
  return out.join('');
}

/** Lumière propre à chaque lieu : taches de soleil, lampe chaude, reflets du verre. */
function lighting(e: Enclosure, w: number, h: number, rnd: () => number): { defs: string; body: string } {
  const spots = e.kind === 'terrarium' ? 0 : 7;
  const sun = Array.from({ length: spots }, () => `<ellipse cx="${f1(rnd() * w)}" cy="${f1(HORIZON + 40 + rnd() * (h - HORIZON - 120))}" rx="${f1(18 + rnd() * 30)}" ry="${f1(8 + rnd() * 12)}" fill="#FFF4C0" opacity="${f1(0.12 + rnd() * 0.12)}" filter="url(#flou)"/>`).join('');
  const glow = e.kind === 'terrarium' || e.lamp
    ? `<radialGradient id="lamp" cx="78%" cy="8%" r="75%"><stop offset="0" stop-color="#FFD58A" stop-opacity="0.55"/><stop offset="0.5" stop-color="#FFB050" stop-opacity="0.12"/><stop offset="1" stop-color="#FFB050" stop-opacity="0"/></radialGradient>`
    : `<radialGradient id="lamp" cx="35%" cy="0%" r="85%"><stop offset="0" stop-color="#FFF8D8" stop-opacity="0.45"/><stop offset="1" stop-color="#FFF8D8" stop-opacity="0"/></radialGradient>`;
  const rays = e.kind === 'terrarium' ? '' :
    `<polygon points="${f1(w * 0.1)},0 ${f1(w * 0.32)},0 ${f1(w * 0.8)},${h} ${f1(w * 0.4)},${h}" fill="url(#ray)" opacity="0.35"/>`;
  return {
    defs: glow +
      `<linearGradient id="ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF8D2" stop-opacity="0.6"/><stop offset="1" stop-color="#FFF8D2" stop-opacity="0"/></linearGradient>` +
      `<linearGradient id="bas" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#140A04" stop-opacity="0"/><stop offset="1" stop-color="#140A04" stop-opacity="0.7"/></linearGradient>` +
      `<radialGradient id="vig" cx="50%" cy="42%" r="75%"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#0E0804" stop-opacity="0.6"/></radialGradient>`,
    body: sun + rays + `<rect width="${w}" height="${h}" fill="url(#lamp)"/>` + `<rect width="${w}" height="${h}" fill="url(#vig)"/>` +
      // bas assombri : la nourriture reste lisible par-dessus le décor
      `<rect y="${h - 200}" width="${w}" height="200" fill="url(#bas)"/>`,
  };
}

/** Plantes au fond, décor sur le sol, lampe et brumisateur. */
function furnishings(e: Enclosure, w: number): string {
  const top = HORIZON;
  const left = 12;
  const span = w - 24;
  const plants = e.plants.map((id, k) => {
    const x = e.plants.length === 1 ? left + span * 0.3 : left + 40 + (k * (span - 80)) / (e.plants.length - 1);
    return plantSvg(id, x, top + 16);
  }).join('');
  const spots = [[0.28, 230], [0.72, 330], [0.5, 120], [0.2, 400], [0.8, 160]];
  const decor = e.decor.map((id, k) => {
    const [fx, dy] = spots[k % spots.length];
    return decorSvg(id, left + span * fx, top + dy, w, top);
  }).join('');
  const lamp = e.lamp
    ? `<polygon points="${w - 52},14 ${w - 150},${top + 180} ${w + 30},${top + 180}" fill="#FFC870" opacity="0.18" filter="url(#flou)"/>` +
      `<rect x="${w - 80}" y="2" width="56" height="12" rx="3" fill="#2A2A2A"/><ellipse cx="${w - 52}" cy="16" rx="10" ry="6" fill="#FFE2A0"/><circle cx="${w - 52}" cy="16" r="22" fill="#FFD27A" opacity="0.35" filter="url(#flou)"/>`
    : '';
  const mister = e.mister
    ? `<rect x="30" y="2" width="26" height="14" rx="3" fill="#9FB7C4"/><circle cx="43" cy="18" r="3" fill="#5A7484"/>` +
      Array.from({ length: 16 }, (_, k) => `<circle cx="${30 + (k % 8) * 7}" cy="${24 + Math.floor(k / 8) * 10 + (k % 3) * 4}" r="${1.4 + (k % 3) * 0.6}" fill="#E4F4FF" opacity="0.5"/>`).join('') +
      `<ellipse cx="60" cy="60" rx="60" ry="30" fill="#fff" opacity="0.12" filter="url(#flou)"/>`
    : '';
  return plants + decor + lamp + mister;
}

/** Grain du sol en petits points (sans feTurbulence, que Safari iPhone ne dessine pas). */
function grain(w: number, top: number, hh: number, rnd: () => number): string {
  return Array.from({ length: 260 }, () => {
    const y = top + rnd() * hh;
    const dark = rnd() < 0.6;
    return `<circle cx="${f1(rnd() * w)}" cy="${f1(y)}" r="${f1(0.6 + rnd() * 1.4)}" fill="${dark ? '#1A0F06' : '#F4E2B8'}" opacity="${f1(dark ? 0.25 : 0.12)}"/>`;
  }).join('');
}

/** Version sans aucun filtre (secours si le navigateur n'arrive pas à dessiner la version complète). */
export function liteSvg(svg: string): string {
  return svg.replace(/ filter="url\(#[^)]+\)"/g, '');
}

export function backdropSvg(e: Enclosure, w: number, h: number, px: number): string {
  const rnd = seeded(e.id.length * 131 + e.substrat.length * 17 + e.kind.length * 7);
  const tone = FLOORS[e.substrat] ?? FLOORS.terre;
  const back = backWall(e, w, rnd);
  const light = lighting(e, w, h, rnd);
  const top = HORIZON;
  const floor =
    `<path d="M0 ${top + 18} C${f1(w * 0.3)} ${top - 6} ${f1(w * 0.7)} ${top + 8} ${w} ${top - 2} L${w} ${h} L0 ${h} Z" fill="url(#sol)"/>` +
    grain(w, top, h - top, rnd) +
    floorDetails(e.substrat, w, top, h - top, rnd) +
    // herbes au premier plan, contre la vitre
    Array.from({ length: 50 }, () => {
      const x = rnd() * w;
      const hh = 20 + rnd() * 50;
      const b = (rnd() - 0.5) * 24;
      return `<path d="M${f1(x)} ${h} q${f1(b / 2)} ${f1(-hh / 2)} ${f1(b)} ${f1(-hh)}" stroke="${['#5E8C2E', '#7AA43E', '#3E6A22'][Math.floor(rnd() * 3)]}" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.9"/>`;
    }).join('');
  const glass = e.kind === 'bocal'
    ? `<path d="M22 0 C10 ${h * 0.3} 10 ${h * 0.7} 22 ${h}" stroke="#fff" stroke-width="14" opacity="0.14" fill="none" filter="url(#flou)"/><path d="M${w - 26} 0 C${w - 14} ${h * 0.3} ${w - 14} ${h * 0.7} ${w - 26} ${h}" stroke="#fff" stroke-width="8" opacity="0.1" fill="none" filter="url(#flou)"/>`
    : `<polygon points="0,${h * 0.25} ${w * 0.18},0 ${w * 0.24},0 0,${h * 0.36}" fill="#fff" opacity="0.06"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${px}" height="${Math.round((px * h) / w)}">` +
    `<defs>${back.defs}${light.defs}` +
    `<linearGradient id="sol" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${tone[0]}"/><stop offset="0.45" stop-color="${tone[1]}"/><stop offset="1" stop-color="${tone[2]}"/></linearGradient>` +
    `<filter id="flou" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>` +
    furnitureDefs() +
    `</defs>${back.body}${floor}${furnishings(e, w)}${light.body}${glass}</svg>`
  );
}
