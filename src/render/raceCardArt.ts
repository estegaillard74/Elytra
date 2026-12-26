import type Phaser from 'phaser';
import { RACE_CARDS, RACE_SLOTS } from '../core/raceCards';
import type { FamilyId, RaceCardId } from '../core/types';
import { ensureTrackImages, objectSheet, stamp, type TrackObject } from './trackArt';
import { loadSvg, plainGenome, walkerSvg } from './walkers';

/** Images des cartes de course : les insectes du jeu avec les objets de la piste. */

const W = 236;
const H = 200;
const INK = '#6b4218';

export const raceCardArtKey = (id: RaceCardId): string => `carte-course-${id}`;

const CAST = {
  rhino: ['scarabee', 'rhino'], orchidee: ['mante', 'orchidee'], mygale: ['araignee', 'mygaleBleue'], empereur: ['scorpion', 'empereur'], verte: ['sauteur', 'verte'],
  goliath: ['scarabee', 'goliath'], veuve: ['araignee', 'veuve'], pres: ['mante', 'pres'], queueFeu: ['scorpion', 'queueFeu'], voyageur: ['sauteur', 'voyageur'],
} satisfies Record<string, [FamilyId, string]>;
type Actor = keyof typeof CAST;
type Step = -1 | 0 | 1;

function brush(q: CanvasRenderingContext2D, sheet: HTMLImageElement, cast: Map<string, HTMLImageElement>) {
  return {
    q,
    bug(who: Actor, step: Step, x: number, y: number, size: number, a = 0) {
      q.save();
      q.translate(x, y);
      q.rotate(a);
      q.drawImage(cast.get(`${who}${step}`)!, -size / 2, -size / 2, size, size);
      q.restore();
    },
    thing: (name: TrackObject, x: number, y: number, size: number, a = 0) => stamp(q, sheet, name, x, y, size, a),
    /** Traits de vitesse. */
    dashes(x: number, y: number, n = 5) {
      q.lineCap = 'round';
      q.lineWidth = 5;
      q.strokeStyle = 'rgba(255,255,255,.75)';
      for (let j = 0; j < n; j++) {
        const at = x + (j - (n - 1) / 2) * 17;
        q.beginPath();
        q.moveTo(at, y);
        q.lineTo(at, y + 44 + (j % 2) * 22);
        q.stroke();
      }
    },
    shadow(x: number, y: number) {
      q.fillStyle = '#0005';
      q.beginPath();
      q.ellipse(x, y, 30, 40, 0.4, 0, 7);
      q.fill();
    },
    burst(x: number, y: number, r: number, color: string) {
      q.fillStyle = color;
      q.beginPath();
      for (let j = 0; j < 18; j++) {
        const a = (j / 9) * Math.PI;
        const k = j % 2 ? r * 0.62 : r;
        q.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
      }
      q.fill();
    },
    shape(points: [number, number][], fill: string, ink: string) {
      q.beginPath();
      for (const [x, y] of points) q.lineTo(x, y);
      q.closePath();
      q.fillStyle = fill;
      q.fill();
      q.strokeStyle = ink;
      q.lineWidth = 5;
      q.lineJoin = 'round';
      q.stroke();
    },
  };
}
type Brush = ReturnType<typeof brush>;

/** Les acteurs de chaque carte, puis son dessin. */
const DRAW: Record<RaceCardId, { cast: [Actor, Step][]; draw: (b: Brush) => void }> = {
  fusee: { cast: [['mygale', 1]], draw: (b) => {
    b.q.fillStyle = '#fffbea';
    b.q.fillRect(0, 150, W, 9);
    b.burst(118, 150, 66, '#ff9a3a');
    b.burst(118, 150, 42, '#ffe27a');
    b.shadow(126, 88);
    b.bug('mygale', 1, 118, 78, 190);
    b.dashes(118, 134);
  } },
  bourru: { cast: [['goliath', 1], ['veuve', -1]], draw: (b) => {
    b.burst(150, 96, 74, '#e2412f');
    b.burst(150, 96, 50, '#ffe27a');
    b.bug('goliath', 1, 82, 104, 210, 1.2);
    b.bug('veuve', -1, 192, 78, 110, 2.2);
  } },
  crampons: { cast: [['empereur', -1]], draw: (b) => {
    const { q } = b;
    q.fillStyle = '#4d3418';
    q.beginPath();
    q.ellipse(118, 126, 112, 66, 0, 0, 7);
    q.fill();
    q.strokeStyle = '#a98254';
    q.lineWidth = 5;
    for (const r of [44, 66]) {
      q.beginPath();
      q.ellipse(118, 116, r, r * 0.6, 0, 0, 7);
      q.stroke();
    }
    b.bug('empereur', -1, 118, 98, 190, 0.5);
    q.fillStyle = '#6b4a24';
    for (const [x, y] of [[40, 60], [66, 36], [186, 52], [204, 92], [30, 104]]) {
      q.beginPath();
      q.arc(x, y, 9, 0, 7);
      q.fill();
    }
  } },
  teteDure: { cast: [['rhino', 0]], draw: (b) => {
    b.thing('rocbois', 150, 62, 160);
    b.burst(108, 104, 40, '#ffe27a');
    b.bug('rhino', 0, 86, 128, 190, 0.6);
  } },
  gourmand: { cast: [['verte', 0]], draw: (b) => {
    for (const [x, y, s] of [[60, 50, 74], [118, 34, 90], [180, 58, 70]]) b.thing('goutte', x, y, s);
    b.shadow(124, 138);
    b.bug('verte', 0, 118, 130, 170);
  } },
  sillage: { cast: [['goliath', 0], ['orchidee', 1]], draw: (b) => {
    b.bug('goliath', 0, 118, 38, 130);
    for (const x of [58, 78, 158, 178]) b.dashes(x, 60, 1);
    b.bug('orchidee', 1, 118, 138, 160);
  } },
  ressort: { cast: [['verte', 1]], draw: (b) => {
    b.thing('champi', 118, 148, 150);
    b.q.strokeStyle = '#fff';
    b.q.lineWidth = 6;
    b.q.beginPath();
    b.q.arc(118, 150, 84, 3.7, 5.7);
    b.q.stroke();
    b.bug('verte', 1, 118, 68, 170);
  } },
  glisse: { cast: [['voyageur', 1]], draw: (b) => {
    b.thing('elan', 118, 100, 230, 0.35);
    b.shadow(132, 104);
    b.bug('voyageur', 1, 122, 90, 165, 0.35);
  } },
  souffle: { cast: [['pres', 1]], draw: (b) => {
    for (let row = 0; row < 3; row++) {
      for (let j = 0; j < 14; j++) {
        b.q.fillStyle = (row + j) % 2 ? '#fffbea' : '#2a1b0c';
        b.q.fillRect(j * 17, 18 + row * 17, 17, 17);
      }
    }
    b.dashes(118, 140);
    b.bug('pres', 1, 118, 112, 175);
  } },
  revanche: { cast: [['rhino', 0], ['empereur', 0], ['queueFeu', 1]], draw: (b) => {
    b.bug('rhino', 0, 180, 50, 100);
    b.bug('empereur', 0, 52, 40, 100);
    b.shape([[118, 14], [156, 64], [134, 64], [134, 110], [102, 110], [102, 64], [80, 64]], '#ffe27a', INK);
    b.bug('queueFeu', 1, 118, 142, 160);
  } },
  echappee: { cast: [['veuve', 1]], draw: (b) => {
    b.shadow(126, 130);
    b.bug('veuve', 1, 118, 122, 190);
    b.shape([[78, 62], [70, 18], [96, 38], [118, 8], [140, 38], [166, 18], [158, 62]], '#ffd23f', '#8a5a10');
  } },
  encore: { cast: [['mygale', 0]], draw: (b) => {
    const { q } = b;
    b.burst(118, 100, 96, '#f2a922');
    b.burst(118, 100, 70, '#fff3cf');
    b.bug('mygale', 0, 118, 104, 200);
    q.strokeStyle = q.fillStyle = '#c4327a';
    q.lineWidth = 11;
    q.lineCap = 'round';
    q.beginPath();
    q.arc(118, 100, 82, 3.6, 5.6);
    q.stroke();
    q.beginPath();
    q.moveTo(196, 62);
    q.lineTo(160, 58);
    q.lineTo(188, 26);
    q.fill();
  } },
};

let ready: Promise<void> | null = null;

async function drawAll(scene: Phaser.Scene): Promise<void> {
  await ensureTrackImages(scene);
  const cast = new Map<string, HTMLImageElement>();
  const actors = new Map(Object.values(DRAW).flatMap((d) => d.cast.map((a) => [a.join(''), a] as const)));
  await Promise.all([...actors].map(async ([key, [who, step]]) => {
    const [family, species] = CAST[who];
    cast.set(key, await loadSvg(walkerSvg({ family, genome: plainGenome(family, species) }, step, 400), 400));
  }));
  for (const c of RACE_CARDS) {
    const canvas = document.createElement('canvas');
    canvas.width = W * 1.5;
    canvas.height = H * 1.5;
    const q = canvas.getContext('2d')!;
    q.scale(1.5, 1.5);
    const f = q.createRadialGradient(118, 80, 10, 118, 100, 150);
    f.addColorStop(0, '#fff3cf');
    f.addColorStop(0.45, `#${RACE_SLOTS[c.slot].color.toString(16)}`);
    f.addColorStop(1, '#3a2712');
    q.fillStyle = f;
    q.fillRect(0, 0, W, H);
    DRAW[c.id].draw(brush(q, objectSheet(scene), cast));
    scene.textures.addCanvas(raceCardArtKey(c.id), canvas);
  }
}

/** Prépare les images de toutes les cartes de course (une seule fois). */
export function ensureRaceCardArt(scene: Phaser.Scene): Promise<void> {
  return (ready ??= drawAll(scene).catch((e) => {
    ready = null;
    throw e;
  }));
}
