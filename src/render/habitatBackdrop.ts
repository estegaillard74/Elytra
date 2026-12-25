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

/**
 * Hauteur (depuis le haut du décor, qui commence en haut de l'écran) où le fond rejoint le sol.
 * Le fond de l'enclos (verre, roche, serre) occupe le haut de l'écran, sous les boutons.
 */
export function horizonOf(h: number): number {
  return Math.round(h * 0.3);
}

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
  const wall = e.kind === 'serre' ? 0x6e9a78 : e.kind === 'terrarium' ? 0x7a5a3c : 0xb7a57a;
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

/** Fond de l'enclos, du haut de l'écran jusqu'au sol (`top`). */
function backWall(e: Enclosure, w: number, top: number, rnd: () => number): { defs: string; body: string } {
  const H = top + 30;
  if (e.kind === 'serre') {
    // serre tropicale : verrière dans la brume, feuillage sombre et flou au fond, rayon de lumière
    const arcs =
      `<path d="M0 ${f1(H * 0.42)} Q${w / 2} ${f1(-H * 0.05)} ${w} ${f1(H * 0.42)}"/>` +
      Array.from({ length: 5 }, (_, k) => `<path d="M${f1(((k + 0.5) * w) / 5)} 0 V${H}"/>`).join('') +
      `<path d="M0 ${f1(H * 0.66)} H${w}"/>`;
    const blobs = Array.from({ length: 6 }, (_, k) => `<ellipse cx="${f1((k / 5) * w + (rnd() - 0.5) * 40)}" cy="${f1(top - 10 + rnd() * 30)}" rx="${f1(60 + rnd() * 50)}" ry="${f1(40 + rnd() * 30)}" fill="${['#2E5A2A', '#2A522A', '#3E6E36'][k % 3]}"/>`).join('');
    return {
      defs: `<linearGradient id="bk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A9C9B8"/><stop offset="0.75" stop-color="#4E7A52"/><stop offset="1" stop-color="#2E4E2A"/></linearGradient>` +
        `<radialGradient id="shaft" cx="0.55" cy="0" r="1"><stop offset="0" stop-color="#F4FFE0" stop-opacity="0.45"/><stop offset="1" stop-color="#F4FFE0" stop-opacity="0"/></radialGradient>`,
      body: `<rect width="${w}" height="${H}" fill="url(#bk)"/>` +
        `<g stroke="#DDEBE0" stroke-opacity="0.45" stroke-width="3" fill="none">${arcs}</g>` +
        `<g filter="url(#flou)" opacity="0.85">${blobs}</g>` +
        `<rect width="${w}" height="${H}" fill="url(#shaft)"/>`,
    };
  }
  if (e.kind === 'terrarium') {
    // paroi de roche sur toute la largeur, en couches, plus sombre en haut
    const ridge = (y: number, amp: number) => {
      let d = `M0 ${f1(y)}`;
      for (let k = 1; k <= 6; k++) d += ` Q${f1(((k - 0.5) * w) / 6)} ${f1(y - amp * (0.4 + rnd()))} ${f1((k * w) / 6)} ${f1(y + (rnd() - 0.5) * amp * 0.5)}`;
      return d;
    };
    const r1 = ridge(top * 0.45, 26);
    const r2 = ridge(top * 0.75, 30);
    const cracks = Array.from({ length: 12 }, () => {
      const x = rnd() * w;
      const y = rnd() * H;
      return `<path d="M${f1(x)} ${f1(y)} l${f1((rnd() - 0.5) * 40)} ${f1(10 + rnd() * 20)} l${f1((rnd() - 0.5) * 30)} ${f1(8 + rnd() * 16)}" stroke="#2E1A0C" stroke-width="1.4" opacity="0.45" fill="none"/>`;
    }).join('');
    const spots = Array.from({ length: 22 }, () => `<ellipse cx="${f1(rnd() * w)}" cy="${f1(rnd() * H)}" rx="${f1(14 + rnd() * 34)}" ry="${f1(8 + rnd() * 14)}" fill="${['#8A6240', '#5E3E24', '#A27A52'][Math.floor(rnd() * 3)]}" opacity="0.5" filter="url(#flou)"/>`).join('');
    return {
      defs: `<linearGradient id="bk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5E4028"/><stop offset="1" stop-color="#9A7650"/></linearGradient>`,
      body: `<rect width="${w}" height="${H}" fill="url(#bk)"/>${spots}` +
        `<path d="${r1} V${H} H0 Z" fill="#7A563A"/><path d="${r1}" stroke="#3E2814" stroke-width="4" fill="none" opacity="0.55"/>` +
        `<path d="${r2} V${H} H0 Z" fill="#8E6844"/><path d="${r2}" stroke="#3E2814" stroke-width="4" fill="none" opacity="0.5"/>` +
        cracks +
        // coins du terrarium : vitres de côté plus sombres
        `<path d="M0 0 L36 0 L36 ${top - 10} L0 ${top + 30} Z" fill="#000" opacity="0.22"/><path d="M${w} 0 L${w - 36} 0 L${w - 36} ${top - 10} L${w} ${top + 30} Z" fill="#000" opacity="0.22"/>`,
    };
  }
  // bocal : la pièce, floue et un peu teintée, vue à travers le verre du fond
  return {
    defs: `<linearGradient id="bk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CBBE92"/><stop offset="1" stop-color="#9E8C62"/></linearGradient>`,
    body: `<rect width="${w}" height="${H}" fill="url(#bk)"/>` +
      `<g filter="url(#flou)"><rect x="20" y="${f1(top * 0.15)}" width="120" height="${f1(top * 0.7)}" rx="6" fill="#F2EAD0"/>` +
      `<rect x="40" y="${f1(top * 0.18)}" width="34" height="${f1(top * 0.62)}" fill="#DCD2B0"/><rect x="88" y="${f1(top * 0.18)}" width="34" height="${f1(top * 0.62)}" fill="#DCD2B0"/>` +
      `<circle cx="${w - 70}" cy="${f1(top * 0.5)}" r="55" fill="#7FA35A" opacity="0.6"/><rect x="0" y="${top - 30}" width="${w}" height="40" fill="#9A6A3C"/></g>` +
      `<rect width="${w}" height="${H}" fill="#8FB8B4" opacity="0.2"/>` +
      // courbe du verre du fond, au bord de la terre
      `<path d="M0 ${top - 8} Q${w / 2} ${top - 58} ${w} ${top - 8}" stroke="#fff" stroke-opacity="0.5" stroke-width="3" fill="none"/>`,
  };
}

/** Ce qui fait reconnaître l'enclos, par-dessus tout le reste : verre bombé, cadre noir, feuilles géantes. */
function frontFrame(e: Enclosure, w: number, h: number, top: number, rnd: () => number): { defs: string; body: string } {
  if (e.kind === 'serre') {
    const leaf = `<path d="M0 0 C-40 -10 -70 -50 -60 -90 C-50 -130 -10 -140 0 -120 C10 -140 50 -130 60 -90 C70 -50 40 -10 0 0Z" fill="#2E6A2A"/>` +
      `<g fill="#22401E"><ellipse cx="-30" cy="-70" rx="8" ry="4" transform="rotate(30 -30 -70)"/><ellipse cx="30" cy="-70" rx="8" ry="4" transform="rotate(-30 30 -70)"/><ellipse cx="-24" cy="-40" rx="7" ry="3"/><ellipse cx="24" cy="-40" rx="7" ry="3"/></g>` +
      `<path d="M0 0 V-120" stroke="#4E8A3A" stroke-width="3"/>`;
    const drops = Array.from({ length: 14 }, () => {
      const x = rnd() * w;
      const y = rnd() * top;
      return `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(1.5 + rnd() * 1.6)}" fill="#fff" opacity="0.7"/><path d="M${f1(x)} ${f1(y + 3)} v${f1(6 + rnd() * 12)}" stroke="#fff" stroke-opacity="0.3" stroke-width="1.5"/>`;
    }).join('');
    return {
      defs: `<linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E8F4EC" stop-opacity="0"/><stop offset="0.5" stop-color="#E8F4EC" stop-opacity="0.26"/><stop offset="1" stop-color="#E8F4EC" stop-opacity="0"/></linearGradient>`,
      body: `<rect y="${top - 60}" width="${w}" height="260" fill="url(#mist)"/>` +
        // feuilles géantes qui encadrent l'écran, sur les bords (les insectes marchent au milieu)
        `<g transform="translate(-30 ${f1(top + 150)}) rotate(45) scale(1.4)">${leaf}</g>` +
        `<g transform="translate(${w + 30} ${f1(top + 110)}) rotate(-52) scale(1.5)">${leaf}</g>` +
        `<g transform="translate(${w + 20} ${f1(h - 150)}) rotate(-35) scale(1.1)">${leaf}</g>` +
        `<g fill="#3E7A2E"><path d="M${w} ${f1(top * 0.4)} Q${w - 90} ${f1(top * 0.55)} ${w - 140} ${f1(top * 0.95)} Q${w - 70} ${f1(top * 0.7)} ${w} ${f1(top * 0.6)}z"/><path d="M0 ${f1(top * 0.3)} Q90 ${f1(top * 0.5)} 120 ${f1(top * 0.9)} Q60 ${f1(top * 0.65)} 0 ${f1(top * 0.52)}z"/></g>` +
        drops,
    };
  }
  if (e.kind === 'terrarium') {
    return {
      defs: '',
      body: `<rect x="0" y="0" width="${w}" height="10" fill="#141414"/><rect x="40" y="10" width="${w - 80}" height="5" rx="2" fill="#FFF0B8"/>` +
        `<rect x="0" y="0" width="7" height="${h}" fill="#141414"/><rect x="${w - 7}" y="0" width="7" height="${h}" fill="#141414"/>` +
        `<path d="M30 0 L90 0 L30 ${h} L10 ${h} Z" fill="#fff" opacity="0.07"/><path d="M${w - 90} 0 L${w - 60} 0 L${w - 140} ${h} L${w - 155} ${h} Z" fill="#fff" opacity="0.06"/>`,
    };
  }
  // bocal : verre bombé qui brille sur les bords (le droit reste discret)
  return {
    defs: `<linearGradient id="edgeL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#CFE9EC" stop-opacity="0.7"/><stop offset="0.35" stop-color="#fff" stop-opacity="0.3"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
      `<linearGradient id="edgeR" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#9FC4C8" stop-opacity="0.3"/><stop offset="0.35" stop-color="#fff" stop-opacity="0.08"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`,
    body: `<path d="M0 0 H70 Q30 ${f1(h * 0.4)} 34 ${h} H0 Z" fill="url(#edgeL)"/>` +
      `<path d="M${w} 0 H${w - 60} Q${w - 24} ${f1(h * 0.4)} ${w - 28} ${h} H${w} Z" fill="url(#edgeR)"/>` +
      `<path d="M20 0 Q4 ${f1(h / 2)} 18 ${h}" stroke="#fff" stroke-opacity="0.6" stroke-width="5" fill="none"/>` +
      `<path d="M44 ${f1(h * 0.1)} Q30 ${f1(h / 2)} 40 ${f1(h * 0.92)}" stroke="#fff" stroke-opacity="0.3" stroke-width="10" fill="none" stroke-linecap="round"/>` +
      `<path d="M${w - 16} 0 Q${w - 4} ${f1(h / 2)} ${w - 16} ${h}" stroke="#fff" stroke-opacity="0.3" stroke-width="2.5" fill="none"/>`,
  };
}

/** Petits éléments propres à chaque lieu, au pied du fond (toujours là, en plus de ce qu'on achète). */
function ambient(e: Enclosure, w: number, h: number, top: number, rnd: () => number): string {
  if (e.kind === 'serre') {
    // broméliacée rouge, racines et touffes de mousse
    return `<g transform="translate(${w * 0.62} ${top + 6})"><g fill="#3E7A2E"><path d="M0 0 q-30 -10 -40 -40 q20 20 40 30z"/><path d="M0 0 q30 -10 40 -40 q-20 20 -40 30z"/><path d="M0 0 q-6 -30 0 -50 q6 20 0 50z"/></g><path d="M-6 -20 q6 -30 12 0z" fill="#D2403A"/></g>` +
      `<path d="M${w - 80} ${h} Q${w - 100} ${f1(h - 140)} ${w - 50} ${f1(h - 240)} Q${w - 20} ${f1(h - 300)} ${w + 10} ${f1(h - 320)}" stroke="#5A3A1C" stroke-width="11" fill="none" stroke-linecap="round" opacity="0.9"/>` +
      `<g fill="#4E7A26" opacity="0.9"><path d="M0 ${top + 30} q60 -20 120 0 q40 -14 80 0 q-80 24 -200 10z"/><path d="M${w * 0.4} ${f1(h - 200)} q30 -20 70 -10 q30 -12 60 4 q-70 24 -130 6z"/></g>`;
  }
  if (e.kind === 'terrarium') {
    const tuft = (x: number) => `<g stroke="#B8954A" stroke-width="2.5" fill="none" stroke-linecap="round" transform="translate(${f1(x)} ${top + 12})"><path d="M0 0 q-8 -50 -2 -90"/><path d="M6 0 q6 -46 20 -76"/><path d="M-6 0 q-18 -40 -30 -56"/><path d="M12 0 q12 -26 30 -38"/></g>`;
    const pebbles = Array.from({ length: 5 }, () => {
      const x = 30 + rnd() * (w - 60);
      const y = top + 60 + rnd() * (h - top - 260);
      const r = 8 + rnd() * 10;
      return `<ellipse cx="${f1(x)}" cy="${f1(y + 3)}" rx="${f1(r)}" ry="${f1(r * 0.55)}" fill="#6E6860"/><ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(r * 0.92)}" ry="${f1(r * 0.45)}" fill="#A39C92"/>`;
    }).join('');
    return tuft(w * 0.82) + tuft(w * 0.12) + pebbles;
  }
  // bocal : mousse et champignons contre le verre, quelques feuilles mortes
  return `<path d="M-10 ${top + 38} q12 -34 50 -30 q18 -20 44 -8 q30 -8 38 16 q18 8 8 24 q-80 16 -140 -2z" fill="#4E7A26"/><path d="M4 ${top + 28} q12 -22 38 -18 q18 -12 36 -2 q20 0 22 14 q-50 12 -96 6z" fill="#7DAA3C"/>` +
    `<g transform="translate(${w - 72} ${top - 6})"><path d="M0 20 v-34" stroke="#EFE7CC" stroke-width="5"/><ellipse cx="0" cy="-16" rx="20" ry="10" fill="#C9472E"/><circle cx="-7" cy="-18" r="3" fill="#fff"/><circle cx="6" cy="-14" r="2.5" fill="#fff"/><path d="M20 22 v-20" stroke="#EFE7CC" stroke-width="4"/><ellipse cx="20" cy="2" rx="12" ry="6" fill="#D2603A"/></g>` +
    Array.from({ length: 5 }, () => {
      const x = 30 + rnd() * (w - 60);
      const y = top + 60 + rnd() * (h - top - 260);
      return `<path d="M${f1(x)} ${f1(y)} q18 -12 34 2 q-16 14 -34 -2z" fill="${['#B5652A', '#C98A3A', '#9A5A28', '#D9A24A'][Math.floor(rnd() * 4)]}"/>`;
    }).join('');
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
function lighting(e: Enclosure, w: number, h: number, top: number, rnd: () => number): { defs: string; body: string } {
  const spots = e.kind === 'terrarium' ? 0 : 7;
  const sun = Array.from({ length: spots }, () => `<ellipse cx="${f1(rnd() * w)}" cy="${f1(top + 40 + rnd() * (h - top - 120))}" rx="${f1(18 + rnd() * 30)}" ry="${f1(8 + rnd() * 12)}" fill="#FFF4C0" opacity="${f1(0.12 + rnd() * 0.12)}" filter="url(#flou)"/>`).join('');
  const glow = e.kind === 'terrarium'
    ? `<radialGradient id="lamp" cx="50%" cy="0%" r="90%"><stop offset="0" stop-color="#FFE7A0" stop-opacity="0.6"/><stop offset="0.45" stop-color="#FFD27A" stop-opacity="0.18"/><stop offset="1" stop-color="#FFD27A" stop-opacity="0"/></radialGradient>`
    : e.lamp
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
function furnishings(e: Enclosure, w: number, h: number, top: number): string {
  // les décors se répartissent sur la hauteur du sol (écran plus ou moins haut)
  const stretch = Math.max(0.8, (h - top - 180) / 420);
  const left = 12;
  const span = w - 24;
  const plants = e.plants.map((id, k) => {
    const x = e.plants.length === 1 ? left + span * 0.3 : left + 40 + (k * (span - 80)) / (e.plants.length - 1);
    return plantSvg(id, x, top + 16);
  }).join('');
  const spots = [[0.28, 230], [0.72, 330], [0.5, 120], [0.2, 400], [0.8, 160]];
  const decor = e.decor.map((id, k) => {
    const [fx, dy] = spots[k % spots.length];
    return decorSvg(id, left + span * fx, top + dy * stretch, w, top);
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
  const top = horizonOf(h);
  const back = backWall(e, w, top, rnd);
  const light = lighting(e, w, h, top, rnd);
  const frame = frontFrame(e, w, h, top, rnd);
  const edge = e.kind === 'bocal'
    ? `M0 ${top + 10} Q${w / 2} ${top - 40} ${w} ${top + 10}`
    : `M0 ${top + 10} C${f1(w * 0.3)} ${top - 6} ${f1(w * 0.7)} ${top + 6} ${w} ${top + 2}`;
  const floor =
    `<path d="${edge} L${w} ${h} L0 ${h} Z" fill="url(#sol)"/>` +
    // ombre au pied du fond
    `<path d="${edge}" stroke="#2E1C0C" stroke-width="8" fill="none" opacity="0.4" filter="url(#flou)"/>` +
    grain(w, top, h - top, rnd) +
    floorDetails(e.substrat, w, top, h - top, rnd) +
    ambient(e, w, h, top, rnd) +
    // herbes au premier plan, contre la vitre (pas dans le terrarium, plus sec)
    (e.kind === 'terrarium' ? '' : Array.from({ length: 40 }, () => {
      const x = rnd() * w;
      const hh = 20 + rnd() * 50;
      const b = (rnd() - 0.5) * 24;
      return `<path d="M${f1(x)} ${h} q${f1(b / 2)} ${f1(-hh / 2)} ${f1(b)} ${f1(-hh)}" stroke="${['#5E8C2E', '#7AA43E', '#3E6A22'][Math.floor(rnd() * 3)]}" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.9"/>`;
    }).join(''));
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${w} ${h}" width="${px}" height="${Math.round((px * h) / w)}">` +
    `<defs>${back.defs}${light.defs}${frame.defs}` +
    `<linearGradient id="sol" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${tone[0]}"/><stop offset="0.45" stop-color="${tone[1]}"/><stop offset="1" stop-color="${tone[2]}"/></linearGradient>` +
    `<filter id="flou" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>` +
    furnitureDefs() +
    `</defs>${back.body}${floor}${furnishings(e, w, h, top)}${frame.body}${light.body}</svg>`
  );
}
