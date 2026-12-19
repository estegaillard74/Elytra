import type Phaser from 'phaser';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Petite graine fixe pour que le décor ne bouge pas d'un affichage à l'autre. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Ciel de nuit : voile bleu, étoiles et lune (alpha réglé selon l'obscurité). */
export function drawNight(g: Phaser.GameObjects.Graphics, r: Rect): void {
  g.fillStyle(0x0a1030, 0.5).fillRect(r.x, r.y, r.w, r.h);
  const rnd = seeded(99);
  for (let k = 0; k < 24; k++) g.fillStyle(0xffffff, 0.5 + rnd() * 0.5).fillCircle(r.x + 20 + rnd() * (r.w - 40), r.y + 60 + rnd() * 180, 0.8 + rnd() * 1.4);
  g.fillStyle(0xf4f1d0, 0.95).fillCircle(r.x + r.w * 0.55, r.y + 84, 16);
  g.fillStyle(0x0a1030, 1).fillCircle(r.x + r.w * 0.55 + 8, r.y + 79, 14);
}
