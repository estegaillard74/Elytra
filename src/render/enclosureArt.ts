import type Phaser from 'phaser';
import type { Enclosure } from '../core/types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Couleurs du sol : de haut en bas (le fond du bocal reste sombre en haut). */
const SOILS: Record<string, number[]> = {
  terre: [0x463723, 0x4d3a24, 0x3b2c1b],
  terreau: [0x2e2216, 0x35281a, 0x241a10],
  feuilles: [0x6b4a24, 0x7a4f22, 0x5a3b1c],
  copeaux: [0x7a5530, 0x6e4a2a, 0x5c3c20],
  sable: [0xb59a68, 0xc4aa75, 0xa38957],
  mousse: [0x3f6a2c, 0x4f7a32, 0x355a25],
  argile: [0x8a4a2c, 0x9a5634, 0x7a3e24],
};

/** Petite graine fixe pour que le décor ne bouge pas d'un affichage à l'autre. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function drawEnclosure(g: Phaser.GameObjects.Graphics, e: Enclosure, r: Rect): void {
  const sky = e.kind === 'serre' ? [0x24361f, 0x2a3f24, 0x2f4527] : e.kind === 'terrarium' ? [0x1d2a24, 0x203029, 0x23352c] : [0x1f2a1d, 0x223020, 0x253421];
  const soil = SOILS[e.substrat] ?? SOILS.terre;
  const soilTop = r.y + r.h - 170;
  const bandH = (soilTop - r.y) / sky.length;
  sky.forEach((c, k) => g.fillStyle(c, 1).fillRect(r.x, r.y + k * bandH, r.w, bandH + 1));
  const soilBand = 170 / soil.length;
  soil.forEach((c, k) => g.fillStyle(c, 1).fillRect(r.x, soilTop + k * soilBand, r.w, soilBand + 1));
  // grains du sol
  const rnd = seeded(e.substrat.length * 97 + e.id.length * 13 + 7);
  for (let k = 0; k < 80; k++) {
    const c = soil[Math.floor(rnd() * soil.length)];
    g.fillStyle(e.substrat === 'sable' ? 0xd9c79a : c, 0.6);
    g.fillCircle(r.x + 6 + rnd() * (r.w - 12), soilTop + 6 + rnd() * 160, 1.5 + rnd() * 4);
  }
  if (e.substrat === 'feuilles') {
    for (let k = 0; k < 22; k++) {
      g.fillStyle([0x9a5a22, 0xb36d2a, 0x7a4518][k % 3], 0.85);
      g.fillEllipse(r.x + 10 + rnd() * (r.w - 20), soilTop + 4 + rnd() * 150, 14, 7);
    }
  }
  if (e.substrat === 'mousse') {
    for (let k = 0; k < 40; k++) {
      g.fillStyle([0x5d8f3a, 0x6fa046, 0x4a7a2e][k % 3], 0.8);
      g.fillCircle(r.x + 6 + rnd() * (r.w - 12), soilTop + rnd() * 20, 4 + rnd() * 5);
    }
  }

  // plantes au fond, réparties sur la largeur
  e.plants.forEach((id, k) => {
    const x = r.x + 40 + (k * (r.w - 80)) / Math.max(1, e.plants.length - 1 || 1);
    drawPlant(g, id, e.plants.length === 1 ? r.x + r.w * 0.3 : x, soilTop + 10);
  });
  // décor : emplacements fixes
  const spots = [
    { x: r.x + r.w * 0.28, y: soilTop + 70 },
    { x: r.x + r.w * 0.72, y: soilTop + 110 },
    { x: r.x + r.w * 0.5, y: soilTop + 30 },
    { x: r.x + r.w * 0.18, y: soilTop + 135 },
    { x: r.x + r.w * 0.82, y: soilTop + 40 },
  ];
  e.decor.forEach((id, k) => drawDecor(g, id, spots[k % spots.length].x, spots[k % spots.length].y, r));

  // brins d'herbe
  const grass = seeded(3);
  for (let k = 0; k < 18; k++) {
    const x = r.x + 10 + grass() * (r.w - 20);
    const y = r.y + r.h - grass() * 16;
    g.lineStyle(2, [0x4f7a32, 0x3d6427, 0x66903f][k % 3], 0.8);
    g.lineBetween(x, y, x + (grass() - 0.5) * 20, y - 18 - grass() * 26);
  }
  // lampe et brumisateur
  if (e.lamp) {
    g.fillStyle(0x3a3a3a, 1).fillRect(r.x + r.w - 70, r.y + 4, 44, 10);
    g.fillStyle(0xffb347, 0.22).fillTriangle(r.x + r.w - 48, r.y + 12, r.x + r.w - 120, r.y + 200, r.x + r.w + 10, r.y + 200);
    g.fillStyle(0xffc870, 1).fillCircle(r.x + r.w - 48, r.y + 16, 6);
  }
  if (e.mister) {
    g.fillStyle(0x9fb7c4, 1).fillRect(r.x + 30, r.y + 4, 22, 14);
    for (let k = 0; k < 10; k++) g.fillStyle(0xcfe8f5, 0.4).fillCircle(r.x + 30 + k * 6, r.y + 26 + (k % 3) * 8, 2);
  }
  // verre
  g.lineStyle(3, 0xbfe9e0, 0.35);
  g.strokeRoundedRect(r.x, r.y, r.w, r.h, e.kind === 'bocal' ? 22 : 8);
  g.fillStyle(0xffffff, 0.05);
  g.fillRoundedRect(r.x + 10, r.y + 14, 18, r.h - 40, 9);
  if (e.kind === 'serre') {
    g.lineStyle(2, 0xbfe9e0, 0.18);
    for (let k = 1; k < 4; k++) g.lineBetween(r.x + (r.w * k) / 4, r.y, r.x + (r.w * k) / 4, r.y + r.h);
  }
}

function drawPlant(g: Phaser.GameObjects.Graphics, id: string, x: number, y: number): void {
  switch (id) {
    case 'fougere':
      for (let k = -3; k <= 3; k++) {
        g.lineStyle(3, 0x4f8a3a, 1).lineBetween(x, y, x + k * 14, y - 70 + Math.abs(k) * 10);
        for (let j = 1; j < 5; j++) g.fillStyle(0x5fa046, 1).fillEllipse(x + (k * 14 * j) / 5, y - ((70 - Math.abs(k) * 10) * j) / 5, 8, 4);
      }
      break;
    case 'lierre':
      g.lineStyle(2, 0x2f5a25, 1).lineBetween(x, y, x - 10, y - 120);
      for (let k = 0; k < 8; k++) g.fillStyle(0x3d7a2f, 1).fillTriangle(x - 10 + (k % 2 ? 8 : -8), y - k * 15, x - 4, y - k * 15 - 8, x - 16, y - k * 15 - 6);
      break;
    case 'orchidee':
      g.lineStyle(3, 0x4a6b2e, 1).lineBetween(x, y, x + 6, y - 80);
      g.fillStyle(0x3d6b2a, 1).fillEllipse(x - 12, y - 6, 28, 10).fillEllipse(x + 14, y - 8, 28, 10);
      for (let k = 0; k < 3; k++) {
        const fy = y - 50 - k * 14;
        g.fillStyle(0xf2b6d8, 1).fillCircle(x + 10 + k * 4, fy, 7);
        g.fillStyle(0xd9649e, 1).fillCircle(x + 10 + k * 4, fy, 3);
      }
      break;
    case 'bambou':
      for (let k = 0; k < 3; k++) {
        g.fillStyle(0x8fae4a, 1).fillRect(x - 12 + k * 10, y - 100 + k * 12, 6, 100 - k * 12);
        for (let j = 1; j < 5; j++) g.fillStyle(0x6b8a34, 1).fillRect(x - 13 + k * 10, y - j * 22, 8, 2);
      }
      g.fillStyle(0x7aa044, 1).fillEllipse(x + 12, y - 90, 22, 6);
      break;
    case 'trefle':
      for (let k = 0; k < 5; k++) {
        const cx = x - 20 + k * 10;
        g.fillStyle(0x5fa046, 1).fillCircle(cx - 3, y - 10, 4).fillCircle(cx + 3, y - 10, 4).fillCircle(cx, y - 15, 4);
      }
      break;
    case 'bruyere':
      for (let k = -2; k <= 2; k++) {
        g.lineStyle(2, 0x5a4a2a, 1).lineBetween(x, y, x + k * 8, y - 40);
        for (let j = 0; j < 4; j++) g.fillStyle(0xb07ac0, 1).fillCircle(x + k * 8 * (j / 4 + 0.3), y - 18 - j * 7, 3);
      }
      break;
    case 'cactus':
      g.fillStyle(0x4f8a4a, 1).fillRoundedRect(x - 8, y - 56, 16, 56, 8);
      g.fillRoundedRect(x - 22, y - 38, 10, 22, 5).fillRoundedRect(x + 12, y - 44, 10, 26, 5);
      g.fillStyle(0xf28aa0, 1).fillCircle(x, y - 58, 4);
      break;
    case 'champignon':
      for (const [dx, s] of [[-10, 1], [8, 0.8], [0, 0.6]] as const) {
        g.fillStyle(0xeae0cc, 1).fillRect(x + dx - 3 * s, y - 20 * s, 6 * s, 20 * s);
        g.fillStyle(0xc0392b, 1).fillEllipse(x + dx, y - 20 * s, 26 * s, 14 * s);
        g.fillStyle(0xffffff, 1).fillCircle(x + dx - 5 * s, y - 22 * s, 2).fillCircle(x + dx + 4 * s, y - 20 * s, 2);
      }
      break;
    default:
      g.fillStyle(0x4f8a3a, 1).fillCircle(x, y - 10, 10);
  }
}

function drawDecor(g: Phaser.GameObjects.Graphics, id: string, x: number, y: number, r: Rect): void {
  switch (id) {
    case 'branche':
      g.lineStyle(12, 0x5a3b1f, 1).lineBetween(r.x + 30, r.y + 300, r.x + 250, r.y + 230);
      g.lineStyle(6, 0x5a3b1f, 1).lineBetween(r.x + 170, r.y + 256, r.x + 220, r.y + 190);
      break;
    case 'ecorce':
      g.fillStyle(0x6e4a2a, 1).fillRoundedRect(x - 60, y - 17, 120, 34, 14);
      g.lineStyle(2, 0x3b2614, 1).strokeRoundedRect(x - 60, y - 17, 120, 34, 14);
      break;
    case 'souche':
      g.fillStyle(0x5a3b1f, 1).fillRoundedRect(x - 34, y - 40, 68, 52, 10);
      g.fillStyle(0x8a6a44, 1).fillEllipse(x, y - 40, 68, 20);
      g.lineStyle(2, 0x5a3b1f, 1).strokeCircle(x, y - 40, 6).strokeCircle(x, y - 40, 14);
      break;
    case 'pierre':
      g.fillStyle(0x7a7f7a, 1).fillEllipse(x, y, 90, 26);
      g.fillStyle(0x9aa09a, 1).fillEllipse(x - 6, y - 4, 70, 14);
      break;
    case 'galets':
      for (const [dx, dy, w] of [[-24, 4, 26], [0, -4, 32], [24, 6, 22], [8, 10, 18]] as const) {
        g.fillStyle([0x8a8f88, 0x6f7570, 0xa3a79e][Math.abs(dx) % 3], 1).fillEllipse(x + dx, y + dy, w, w * 0.6);
      }
      break;
    case 'coquille':
      g.fillStyle(0xd9b98a, 1).fillCircle(x, y, 16);
      g.lineStyle(3, 0x8a6a44, 1).strokeCircle(x + 2, y + 1, 10).strokeCircle(x + 3, y + 2, 5);
      break;
    case 'pont':
      g.lineStyle(5, 0x8a6a44, 1);
      g.beginPath();
      g.arc(x, y + 30, 60, Math.PI * 1.15, Math.PI * 1.85);
      g.strokePath();
      for (let k = 0; k < 7; k++) {
        const a = Math.PI * (1.15 + (0.7 * k) / 6);
        g.fillStyle(0x6e4a2a, 1).fillRect(x + Math.cos(a) * 60 - 3, y + 30 + Math.sin(a) * 60 - 8, 6, 12);
      }
      break;
    case 'tunnel':
      g.fillStyle(0x8a5a34, 1).fillEllipse(x, y, 80, 36);
      g.fillStyle(0x1a120a, 1).fillEllipse(x - 26, y, 16, 22);
      break;
    case 'flaque':
      g.fillStyle(0x4a7a9a, 0.8).fillEllipse(x, y, 80, 22);
      g.fillStyle(0xcfe8f5, 0.5).fillEllipse(x - 12, y - 3, 26, 5);
      break;
    case 'lanterne':
      g.fillStyle(0xfff0a0, 0.15).fillCircle(x, y - 30, 40);
      g.fillStyle(0x3a3a3a, 1).fillRect(x - 2, y - 10, 4, 14);
      g.fillStyle(0xffe680, 1).fillRoundedRect(x - 10, y - 40, 20, 30, 6);
      break;
    default:
      g.fillStyle(0x7a7f7a, 1).fillCircle(x, y, 10);
  }
}

/** Ciel de nuit : voile bleu, étoiles et lune (alpha réglé selon l'obscurité). */
export function drawNight(g: Phaser.GameObjects.Graphics, r: Rect): void {
  g.fillStyle(0x0a1030, 0.45).fillRoundedRect(r.x, r.y, r.w, r.h, 22);
  const rnd = seeded(99);
  for (let k = 0; k < 24; k++) g.fillStyle(0xffffff, 0.5 + rnd() * 0.5).fillCircle(r.x + 20 + rnd() * (r.w - 40), r.y + 60 + rnd() * 180, 0.8 + rnd() * 1.4);
  g.fillStyle(0xf4f1d0, 0.95).fillCircle(r.x + r.w * 0.55, r.y + 84, 16);
  g.fillStyle(0x0a1030, 1).fillCircle(r.x + r.w * 0.55 + 8, r.y + 79, 14);
}
