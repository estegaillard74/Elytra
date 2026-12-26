import type Phaser from 'phaser';
import { Rng } from '../core/rng';
import type { ThemeId, Track, TrackTheme } from '../core/track';
import { GAME_WIDTH } from '../ui/layout';

/** Dessins des pistes de course : objets, sentier peint par morceaux, voile de lumière et bandeau de présentation. */

/** Planche des objets : des cases de 240, cinq par ligne. */
const CELL = 240;
const OBJECTS = [
  'rocbois', 'rocmare', 'rocdune', 'champi', 'goutte', 'elan', 'brindille', 'pomme', 'grenouille', 'machoires',
  'd_bois1', 'd_bois2', 'd_mare1', 'd_mare2', 'd_dune1', 'd_dune2', 'fleurbois',
] as const;
export type TrackObject = (typeof OBJECTS)[number];
export const OBJECTS_KEY = 'course-objets';

const PI = Math.PI;

interface Look {
  /** Boue, eau ou sable mou : milieu, clair, foncé. */
  wet: [string, string, string];
  edge: string;
  plants: TrackObject[];
  rock: TrackObject;
  shade: string;
}

const LOOKS: Record<ThemeId, Look> = {
  bois: { wet: ['#4d3418', '#6b4a24', '#35220f'], edge: '#3a2712', plants: ['d_bois1', 'd_bois2', 'd_bois2', 'fleurbois'], rock: 'rocbois', shade: '11,20,5' },
  mare: { wet: ['#2f7f82', '#58adab', '#1d5557'], edge: '#3d3a22', plants: ['d_mare1', 'd_mare1', 'd_mare2'], rock: 'rocmare', shade: '5,25,26' },
  dune: { wet: ['#c98f4a', '#e0ac68', '#9a6630'], edge: '#a56a34', plants: ['d_dune1', 'd_dune1', 'd_dune2'], rock: 'rocdune', shade: '44,20,4' },
};

export const rockOf = (theme: ThemeId): TrackObject => LOOKS[theme].rock;
export const plantOf = (theme: ThemeId): TrackObject => LOOKS[theme].plants[0];

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image introuvable'));
    img.src = url;
  });
}

/** Charge les images dont une piste a besoin (herbe et sentier), ou seulement la planche d'objets. */
export async function ensureTrackImages(scene: Phaser.Scene, theme?: ThemeId): Promise<void> {
  const { textures } = scene.sys;
  const files: [string, string][] = [[OBJECTS_KEY, 'objets']];
  if (theme) files.push([`course-${theme}-h`, `${theme}_h`], [`course-${theme}-p`, `${theme}_p`]);
  await Promise.all(files.map(async ([key, file]) => {
    if (textures.exists(key)) return;
    const img = await loadImage(`course/${file}.webp`);
    if (textures.exists(key)) return;
    const texture = textures.addImage(key, img);
    if (key === OBJECTS_KEY) OBJECTS.forEach((name, i) => texture?.add(name, 0, (i % 5) * CELL, Math.floor(i / 5) * CELL, CELL, CELL));
  }));
}

const source = (scene: Phaser.Scene, key: string) => scene.textures.get(key).getSourceImage() as HTMLImageElement;

/** Dessine un objet de la planche sur un canvas. */
export function stamp(q: CanvasRenderingContext2D, sheet: CanvasImageSource, name: TrackObject, x: number, y: number, size: number, a = 0): void {
  const i = OBJECTS.indexOf(name);
  q.save();
  q.translate(x, y);
  q.rotate(a);
  q.drawImage(sheet, (i % 5) * CELL, Math.floor(i / 5) * CELL, CELL, CELL, -size / 2, -size / 2, size, size);
  q.restore();
}

export const objectSheet = (scene: Phaser.Scene): HTMLImageElement => source(scene, OBJECTS_KEY);

/** Le sable qui descend vers le fourmilion. */
function pit(q: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ['#f6dba6', '#e0b476', '#cf9d5c', '#b98348', '#9d6a36', '#7c4f26', '#4b2c12'].forEach((color, k) => {
    q.fillStyle = color;
    q.beginPath();
    q.ellipse(x + Math.sin(k * 2) * 1.5, y + k * 0.8, r * (1 - k / 7.6) * 1.06, r * (1 - k / 7.6), 0, 0, 7);
    q.fill();
  });
}

const CHUNK_W = 640;
const CHUNK_H = 512;
/** Finesse de la peinture (pixels par point). */
const FINE = 1.5;
const SLOTS = 5;

/** Le sol, peint par morceaux de 512 au fur et à mesure qu'on avance. */
export class Ground {
  private readonly slots: { index: number | null; tex: Phaser.Textures.CanvasTexture; img: Phaser.GameObjects.Image }[] = [];
  private readonly scene: Phaser.Scene;
  private readonly track: Track;

  constructor(scene: Phaser.Scene, track: Track) {
    this.scene = scene;
    this.track = track;
    for (let k = 0; k < SLOTS; k++) {
      const key = `course-sol-${k}`;
      const tex = (scene.textures.exists(key) ? scene.textures.get(key) : scene.textures.createCanvas(key, CHUNK_W * FINE, CHUNK_H * FINE)) as Phaser.Textures.CanvasTexture;
      this.slots.push({ index: null, tex, img: scene.add.image(0, 0, key).setOrigin(0.5, 0).setDisplaySize(CHUNK_W, CHUNK_H + 0.7).setDepth(-10).setVisible(false) });
    }
  }

  /** Montre le sol entre deux distances ; peint d'avance le morceau suivant, un seul par image. */
  show(from: number, to: number, x: number, yOf: (d: number) => number): void {
    const first = Math.floor(from / CHUNK_H);
    const last = Math.floor(to / CHUNK_H);
    for (let i = first; i <= last; i++) this.paint(i, first, last);
    this.paint(last + 1, first, last + 1);
    for (const s of this.slots) {
      const seen = s.index !== null && s.index >= first && s.index <= last;
      s.img.setVisible(seen);
      if (seen) s.img.setPosition(x, yOf((s.index! + 1) * CHUNK_H));
    }
  }

  private paint(index: number, first: number, last: number): void {
    if (this.slots.some((s) => s.index === index)) return;
    const free = this.slots.find((s) => s.index === null || s.index < first || s.index > last);
    if (!free) return;
    free.index = index;
    const q = free.tex.getContext();
    q.setTransform(FINE, 0, 0, FINE, 0, 0);
    this.draw(q, index);
    q.setTransform(1, 0, 0, 1, 0, 0);
    free.tex.refresh();
  }

  /** Le morceau i couvre les distances de i × 512 à (i + 1) × 512 ; son haut est le plus loin. */
  private draw(q: CanvasRenderingContext2D, i: number): void {
    const { track, scene } = this;
    const { id } = track.theme;
    const look = LOOKS[id];
    const sheet = objectSheet(scene);
    const cx = CHUNK_W / 2;
    const y = (d: number) => (i + 1) * CHUNK_H - d;
    const d0 = i * CHUNK_H - 40;
    const d1 = (i + 1) * CHUNK_H + 40;
    const path = (more: number) => {
      q.beginPath();
      for (let d = d0; d <= d1; d += 14) q.lineTo(cx + track.middle(d) - track.half(d) - more - 5 * Math.sin(d / 17) - 3 * Math.sin(d / 7), y(d));
      for (let d = d1; d >= d0; d -= 14) q.lineTo(cx + track.middle(d) + track.half(d) + more + 5 * Math.sin(d / 19 + 2) + 3 * Math.sin(d / 8), y(d));
      q.closePath();
    };
    q.drawImage(source(scene, `course-${id}-h`), 0, 0, CHUNK_W, CHUNK_H);
    q.fillStyle = '#0005';
    path(17);
    q.fill();
    q.fillStyle = look.edge;
    path(10);
    q.fill();
    q.save();
    path(4);
    q.clip();
    q.drawImage(source(scene, `course-${id}-p`), 0, 0, CHUNK_W, CHUNK_H);
    // usé au milieu, ombré sur les bords
    q.strokeStyle = 'rgba(255,255,255,.012)';
    q.beginPath();
    for (let d = d0; d <= d1; d += 14) q.lineTo(cx + track.middle(d), y(d));
    for (let w = 20; w < 180; w += 12) {
      q.lineWidth = w;
      q.stroke();
    }
    for (const [w, a] of [[38, 0.025], [33, 0.03], [28, 0.03], [23, 0.035], [19, 0.04], [15, 0.045], [11, 0.05], [8, 0.06], [5, 0.08]]) {
      q.strokeStyle = `rgba(30,16,4,${a})`;
      q.lineWidth = w * 2;
      path(4);
      q.stroke();
    }
    for (const p of track.patches) if (p.d + p.ry > d0 - 40 && p.d - p.ry < d1 + 40) this.wet(q, look, p, cx + track.middle(p.d) + p.u, y(p.d));
    for (const o of track.items) if (o.k === 'fourmilion' && o.d > d0 - 80 && o.d < d1 + 80) pit(q, cx + track.middle(o.d) + o.u, y(o.d), o.r);
    q.restore();
    this.line(q, cx, y, d0, d1, track.length, true);
    this.line(q, cx, y, d0, d1, 34, false);
    this.plants(q, look, sheet, cx, y, d0, d1);
  }

  private wet(q: CanvasRenderingContext2D, look: Look, p: Track['patches'][number], x: number, y: number): void {
    const blob = (k: number) => {
      q.beginPath();
      for (let n = 0; n <= 40; n++) {
        const a = (n / 40) * 2 * PI;
        const w = 1 + 0.06 * Math.sin(a * 3 + p.phase) + 0.04 * Math.sin(a * 7 + p.phase * 2);
        q.lineTo(x + Math.cos(a) * p.rx * w * k, y + Math.sin(a) * p.ry * w * k);
      }
    };
    q.fillStyle = '#0003';
    blob(1.06);
    q.fill();
    const f = q.createLinearGradient(x - p.rx, y - p.ry, x + p.rx, y + p.ry);
    f.addColorStop(0, look.wet[1]);
    f.addColorStop(0.5, look.wet[0]);
    f.addColorStop(1, look.wet[2]);
    q.fillStyle = f;
    blob(1);
    q.fill();
    q.save();
    blob(1);
    q.clip();
    q.strokeStyle = 'rgba(255,255,255,.16)';
    q.lineCap = 'round';
    for (let k = 0; k < 9; k++) {
      q.lineWidth = 2 + (k % 3);
      const w = 10 + ((k * 13) % 18);
      q.beginPath();
      q.ellipse(x + Math.sin(k * 7.3 + p.phase) * 0.6 * p.rx, y + Math.cos(k * 4.1 + p.phase) * 0.75 * p.ry, w, w * 0.3, 0, 3.4, 5.6);
      q.stroke();
    }
    q.restore();
  }

  /** Ligne de départ, ou damier de l'arrivée. */
  private line(q: CanvasRenderingContext2D, cx: number, y: (d: number) => number, d0: number, d1: number, at: number, end: boolean): void {
    if (at < d0 - 30 || at > d1 + 30) return;
    const x = cx + this.track.middle(at);
    const h = this.track.half(at) + 4;
    const size = end ? 13 : 7;
    for (let row = 0; row < (end ? 3 : 1); row++) {
      for (let k = 0; k * size < h * 2; k++) {
        q.fillStyle = end && (k + row) % 2 === 0 ? '#2a1b0c' : '#fffbea';
        q.fillRect(x - h + k * size, y(at) - (end ? 20 : 4) + row * size, Math.min(size, h * 2 - k * size) + 0.5, end ? size + 0.5 : 7);
      }
    }
  }

  /** Le tirage dépend de la distance : deux morceaux voisins se raccordent. */
  private plants(q: CanvasRenderingContext2D, look: Look, sheet: HTMLImageElement, cx: number, y: (d: number) => number, d0: number, d1: number): void {
    const { track } = this;
    for (let k = Math.floor((d0 - 60) / 46); k * 46 < d1 + 60; k++) {
      for (const side of [-1, 1]) {
        const rng = new Rng((Math.abs(k * 977 + side * 131 + track.seed * 53) + 17) >>> 0);
        const between = (a: number, b: number) => a + rng.next() * (b - a);
        const d = k * 46 + between(-14, 14);
        const e = track.half(d) + between(16, 74);
        if (Math.abs(d - track.length) < 40) continue;
        const plant = rng.pick(look.plants);
        const x = cx + track.middle(d);
        stamp(q, sheet, plant, x + side * e, y(d), plant === 'fleurbois' ? between(34, 46) : between(66, 118), between(0, 6));
        if (rng.chance(0.22)) stamp(q, sheet, look.rock, x + side * (e + 30), y(d) + 20, between(40, 80), between(0, 6));
      }
    }
  }
}

/** Coins sombres et rayons de lumière, sur tout l'écran (hauteur h). */
export function ensureVeil(scene: Phaser.Scene, theme: ThemeId, h: number): string {
  const key = `course-voile-${theme}`;
  if (scene.textures.exists(key)) return key;
  const canvas = document.createElement('canvas');
  canvas.width = GAME_WIDTH / 2;
  canvas.height = Math.round(h / 2);
  const q = canvas.getContext('2d')!;
  const [w, hh] = [canvas.width, canvas.height];
  const { shade } = LOOKS[theme];
  let f = q.createRadialGradient(w / 2, hh * 0.55, hh * 0.3, w / 2, hh * 0.5, hh * 0.75);
  f.addColorStop(0, `rgba(${shade},0)`);
  f.addColorStop(1, `rgba(${shade},.69)`);
  q.fillStyle = f;
  q.fillRect(0, 0, w, hh);
  q.rotate(0.45);
  for (const [x, wide, a] of [[60, 22, 0.09], [104, 10, 0.07], [150, 34, 0.08]]) {
    f = q.createLinearGradient(x, 0, x + wide, 0);
    f.addColorStop(0, 'rgba(255,246,200,0)');
    f.addColorStop(0.5, `rgba(255,246,200,${a})`);
    f.addColorStop(1, 'rgba(255,246,200,0)');
    q.fillStyle = f;
    q.fillRect(x, -120, wide, hh * 2);
  }
  scene.textures.addCanvas(key, canvas);
  return key;
}

/** Herbe floue, tout près de la caméra : une plante réduite à 22 pixels puis agrandie. */
export function ensureBlur(scene: Phaser.Scene, theme: ThemeId): string {
  const key = `course-flou-${theme}`;
  if (scene.textures.exists(key)) return key;
  const big = document.createElement('canvas');
  big.width = big.height = 60;
  stamp(big.getContext('2d')!, objectSheet(scene), plantOf(theme), 30, 30, 60);
  const small = document.createElement('canvas');
  small.width = small.height = 22;
  small.getContext('2d')!.drawImage(big, 0, 0, 22, 22);
  scene.textures.addCanvas(key, small);
  return key;
}

export const BANNER = { w: 366, h: 112 };

/** Image de présentation d'une piste : un bout de sentier et son danger. */
export function ensureBanner(scene: Phaser.Scene, theme: TrackTheme): string {
  const key = `course-bandeau-${theme.id}`;
  if (scene.textures.exists(key)) return key;
  const look = LOOKS[theme.id];
  const sheet = objectSheet(scene);
  const { w, h } = BANNER;
  const canvas = document.createElement('canvas');
  canvas.width = w * 2;
  canvas.height = h * 2;
  const q = canvas.getContext('2d')!;
  q.scale(2, 2);
  q.beginPath();
  q.roundRect(0, 0, w, h, 18);
  q.clip();
  q.drawImage(source(scene, `course-${theme.id}-h`), 0, 0, CHUNK_W, CHUNK_H);
  q.save();
  q.beginPath();
  q.moveTo(180, 0);
  q.bezierCurveTo(230, h * 0.38, 190, h * 0.76, 240, h);
  q.lineTo(w, h);
  q.lineTo(w, 0);
  q.closePath();
  q.strokeStyle = look.edge;
  q.lineWidth = 12;
  q.stroke();
  q.clip();
  q.drawImage(source(scene, `course-${theme.id}-p`), 0, 0, CHUNK_W, CHUNK_H);
  q.restore();
  stamp(q, sheet, look.plants[0], 198, 14, 84, 1);
  stamp(q, sheet, look.plants[1], 222, 100, 74);
  if (theme.hazard === 'fourmilion') {
    pit(q, 302, 54, 56);
    stamp(q, sheet, 'machoires', 302, 58, 78);
  } else stamp(q, sheet, theme.hazard, 302, 56, 104, theme.hazard === 'grenouille' ? -0.5 : 0);
  // fondu sombre à gauche, sous le texte
  const f = q.createLinearGradient(0, 0, 210, 0);
  f.addColorStop(0, `rgba(${look.shade},.72)`);
  f.addColorStop(1, `rgba(${look.shade},0)`);
  q.fillStyle = f;
  q.fillRect(0, 0, 210, h);
  scene.textures.addCanvas(key, canvas);
  return key;
}
