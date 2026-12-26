import type Phaser from 'phaser';
import { CARDS, SLOTS } from '../core/cards';
import type { CardId, FamilyId } from '../core/types';
import { loadSvg, plainGenome, walkerSvg } from './walkers';

/** Images des cartes : de petites scènes faites avec les insectes du jeu. */

const SIZE = 200;
const PI = Math.PI;
const DARK = '#3a2412';
const PALE = '#dff2c4';
const GOLD = '#ffe48a';

/** Les acteurs : deux espèces par famille. */
const CAST: [FamilyId, string][] = [
  ['scarabee', 'rhino'], ['mante', 'orchidee'], ['araignee', 'mygaleBleue'], ['scorpion', 'empereur'], ['sauteur', 'verte'],
  ['scarabee', 'goliath'], ['araignee', 'veuve'], ['mante', 'pres'], ['scorpion', 'queueFeu'], ['sauteur', 'voyageur'],
];
const [RHINO, ORCHID, SPIDER, SCORPION, HOPPER, GOLIATH, WIDOW, MANTIS, , LOCUST] = CAST.keys();

export const cardArtKey = (id: CardId): string => `carte-${id}`;
/** La même image, ronde : pour les bulles pendant le combat et les petites pastilles. */
export const cardDotKey = (id: CardId): string => `carte-ronde-${id}`;
const DOT = 120;

/** Outils de dessin, sur un carré de 200. */
function brush(q: CanvasRenderingContext2D, cast: HTMLImageElement[]) {
  const line = (color: string, w: number, path: () => void) => {
    q.strokeStyle = color;
    q.lineWidth = w;
    q.lineCap = 'round';
    q.lineJoin = 'round';
    q.beginPath();
    path();
    q.stroke();
  };
  /** Même tracé en foncé dessous, puis en couleur. */
  const inked = (color: string, w: number, path: () => void) => {
    line(DARK, w + 7, path);
    line(color, w, path);
  };
  const disc = (x: number, y: number, r: number, fill: string, ink = '', w = 4) => {
    q.beginPath();
    q.arc(x, y, r, 0, 7);
    q.fillStyle = fill;
    q.fill();
    if (ink) {
      q.strokeStyle = ink;
      q.lineWidth = w;
      q.stroke();
    }
  };
  return {
    q, line, inked, disc,
    bug(who: number, x: number, y: number, s: number, a: number, alpha = 1) {
      q.save();
      q.globalAlpha = alpha * 0.3;
      q.fillStyle = '#1c0f05';
      q.beginPath();
      q.ellipse(x + 5, y + 8, s * 0.2, s * 0.3, a, 0, 7);
      q.fill();
      q.globalAlpha = alpha;
      q.translate(x, y);
      q.rotate(a);
      q.drawImage(cast[who], -s / 2, -s / 2, s, s);
      q.restore();
    },
    arrow(x: number, y: number, x2: number, y2: number, color: string) {
      const a = Math.atan2(y2 - y, x2 - x);
      const path = () => {
        q.moveTo(x, y);
        q.lineTo(x2, y2);
        q.moveTo(x2 - Math.cos(a - 0.7) * 24, y2 - Math.sin(a - 0.7) * 24);
        q.lineTo(x2, y2);
        q.lineTo(x2 - Math.cos(a + 0.7) * 24, y2 - Math.sin(a + 0.7) * 24);
      };
      line(DARK, 17, path);
      line(color, 9, path);
    },
    danger(x: number, y: number, a: number, l: number) {
      q.beginPath();
      q.moveTo(x, y);
      q.arc(x, y, l, a - 0.5, a + 0.5);
      q.closePath();
      q.fillStyle = '#c23a2488';
      q.fill();
      q.strokeStyle = '#a82c18';
      q.lineWidth = 5;
      q.stroke();
    },
    star(x: number, y: number, r: number, color = '#ffe27a') {
      q.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * PI) / 5 - PI / 2;
        const z = i % 2 ? r * 0.45 : r;
        q.lineTo(x + Math.cos(a) * z, y + Math.sin(a) * z);
      }
      q.closePath();
      q.fillStyle = color;
      q.strokeStyle = '#6b4218';
      q.lineWidth = 3;
      q.fill();
      q.stroke();
    },
    burst(x: number, y: number, r: number, color: string) {
      q.beginPath();
      for (let i = 0; i < 22; i++) {
        const a = (i * PI) / 11;
        const z = i % 2 ? r * 0.62 : r;
        q.lineTo(x + Math.cos(a) * z, y + Math.sin(a) * z);
      }
      q.closePath();
      q.fillStyle = color;
      q.fill();
    },
    claw(x: number, y: number, a: number, r = 46) {
      for (const d of [-13, 0, 13]) line('#fff', 8, () => q.arc(x - Math.cos(a) * d, y - Math.sin(a) * d, r, a - 0.6, a + 0.6));
    },
    plus(x: number, y: number, k = 1) {
      const s = 30 * k;
      const t = 10 * k;
      q.beginPath();
      for (const [px, py] of [[-t, -s], [t, -s], [t, -t], [s, -t], [s, t], [t, t], [t, s], [-t, s], [-t, t], [-s, t], [-s, -t], [-t, -t]]) q.lineTo(x + px, y + py);
      q.closePath();
      q.fillStyle = '#5fa54c';
      q.strokeStyle = DARK;
      q.lineWidth = 5;
      q.fill();
      q.stroke();
    },
    heart(x: number, y: number, s: number) {
      q.beginPath();
      q.moveTo(x, y + s);
      q.bezierCurveTo(x - s * 1.7, y - s * 0.1, x - s * 0.9, y - s * 1.2, x, y - s * 0.35);
      q.bezierCurveTo(x + s * 0.9, y - s * 1.2, x + s * 1.7, y - s * 0.1, x, y + s);
      q.fillStyle = '#e85a6a';
      q.strokeStyle = DARK;
      q.lineWidth = 5;
      q.fill();
      q.stroke();
    },
    drop(x: number, y: number, s: number, color: string) {
      q.beginPath();
      q.moveTo(x, y - s * 1.4);
      q.quadraticCurveTo(x + s * 1.2, y + s * 0.2, x, y + s);
      q.quadraticCurveTo(x - s * 1.2, y + s * 0.2, x, y - s * 1.4);
      q.fillStyle = color;
      q.strokeStyle = DARK;
      q.lineWidth = 4;
      q.fill();
      q.stroke();
    },
    bubble(x: number, y: number, r: number) {
      const f = q.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      f.addColorStop(0, '#ffffff66');
      f.addColorStop(0.75, '#d8f0ff22');
      f.addColorStop(1, '#e8f8ffaa');
      disc(x, y, r, '#00000000');
      q.beginPath();
      q.arc(x, y, r, 0, 7);
      q.fillStyle = f;
      q.fill();
      line('#ffffffdd', 5, () => q.arc(x, y, r, 0, 7));
      line('#ffffff', 7, () => q.arc(x, y, r * 0.78, PI * 1.1, PI * 1.4));
    },
    bolt(x: number, y: number, k: number, color = '#ffe27a') {
      q.beginPath();
      for (const [px, py] of [[8, -40], [-22, 6], [-2, 6], [-10, 40], [22, -10], [2, -10]]) q.lineTo(x + px * k, y + py * k);
      q.closePath();
      q.fillStyle = color;
      q.strokeStyle = DARK;
      q.lineWidth = 5;
      q.lineJoin = 'round';
      q.stroke();
      q.fill();
    },
    stump(x: number, y: number, r: number) {
      disc(x, y, r, '#c69a63', DARK, 9);
      line('#8b5f36', 3, () => {
        q.arc(x, y, r * 0.71, 0, 7);
        q.moveTo(x + r * 0.45, y);
        q.arc(x, y, r * 0.45, 0, 7);
      });
    },
    web(x: number, y: number, r: number) {
      line('#ffffffdd', 3, () => {
        for (let i = 0; i < 10; i++) {
          q.moveTo(x, y);
          q.lineTo(x + Math.cos((i * PI) / 5) * r, y + Math.sin((i * PI) / 5) * r);
        }
        for (let k = 0.3; k <= 1; k += 0.23) {
          for (let i = 0; i <= 10; i++) {
            const a = (i * PI) / 5;
            const p = [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k] as const;
            if (i) q.lineTo(...p);
            else q.moveTo(...p);
          }
        }
      });
    },
    /** Barre de vie : `v` de 0 à 1. */
    life(x: number, y: number, w: number, v: number) {
      q.fillStyle = DARK;
      q.fillRect(x, y, w, 22);
      q.fillStyle = '#d8664c';
      q.fillRect(x + 5, y + 5, (w - 10) * v, 12);
    },
  };
}
type Brush = ReturnType<typeof brush>;

const DRAW: Record<CardId, (b: Brush) => void> = {
  // défense
  reflexe: (b) => {
    b.danger(18, 30, 0.75, 150);
    b.bug(RHINO, 92, 104, 118, 0.9, 0.28);
    b.bug(RHINO, 138, 74, 128, 0.9);
    b.arrow(70, 176, 142, 142, PALE);
  },
  carapace: (b) => {
    b.danger(100, 2, PI / 2, 110);
    b.bug(GOLIATH, 100, 124, 172, 0);
    b.line('#fff', 9, () => b.q.arc(100, 118, 78, PI * 1.18, PI * 1.82));
    b.line(PALE, 5, () => b.q.arc(100, 118, 90, PI * 1.25, PI * 1.75));
  },
  garde: (b) => {
    b.bug(ORCHID, 100, 152, 88, 0);
    b.bug(RHINO, 100, 84, 138, 0);
    b.inked(PALE, 9, () => b.q.arc(100, 96, 82, PI * 1.2, PI * 1.8));
  },
  rosee: (b) => {
    b.bug(HOPPER, 96, 112, 146, 0.35);
    for (const [x, y, s] of [[44, 48, 15], [150, 40, 18], [168, 110, 13], [36, 130, 12], [146, 164, 16]]) b.drop(x, y, s, '#9fd8ef');
  },
  repli: (b) => {
    b.bug(HOPPER, 104, 92, 140, 0.5);
    b.arrow(60, 128, 34, 172, PALE);
    b.plus(150, 150);
  },
  parade: (b) => {
    b.bug(WIDOW, 146, 50, 104, 3.9);
    b.bug(ORCHID, 62, 140, 130, 0.8);
    b.inked('#fff', 11, () => b.q.arc(62, 140, 84, -PI * 0.42, -PI * 0.08));
    b.star(118, 84, 20, '#fff');
  },
  epines: (b) => {
    b.q.fillStyle = PALE;
    b.q.strokeStyle = DARK;
    b.q.lineWidth = 4;
    for (let i = 0; i < 14; i++) {
      const a = (i * PI) / 7;
      b.q.beginPath();
      b.q.moveTo(100 + Math.cos(a - 0.17) * 56, 100 + Math.sin(a - 0.17) * 56);
      b.q.lineTo(100 + Math.cos(a) * 96, 100 + Math.sin(a) * 96);
      b.q.lineTo(100 + Math.cos(a + 0.17) * 56, 100 + Math.sin(a + 0.17) * 56);
      b.q.closePath();
      b.q.stroke();
      b.q.fill();
    }
    b.disc(100, 100, 60, '#7f9f63');
    b.bug(SCORPION, 100, 104, 142, 0);
  },
  bouclier: (b) => {
    b.bug(RHINO, 100, 104, 128, 0.2);
    b.bubble(100, 100, 80);
  },
  soigneur: (b) => {
    b.bug(SPIDER, 60, 130, 116, 0.8);
    b.bug(HOPPER, 148, 60, 98, 3.6);
    b.inked('#a9d67c', 7, () => {
      b.q.moveTo(84, 108);
      b.q.quadraticCurveTo(96, 70, 124, 74);
    });
    b.plus(156, 148, 0.85);
  },
  mue: (b) => {
    b.q.save();
    b.q.filter = 'sepia(1) brightness(1.5) saturate(.6)';
    b.bug(MANTIS, 66, 108, 136, -0.25, 0.55);
    b.q.restore();
    b.bug(MANTIS, 146, 100, 122, 0.5);
    b.arrow(84, 172, 146, 172, PALE);
  },
  ancrage: (b) => {
    b.stump(100, 112, 84);
    b.bug(GOLIATH, 100, 104, 148, 0);
    for (const s of [-1, 1]) b.inked('#8b5f36', 7, () => {
      b.q.moveTo(100 + s * 40, 130);
      b.q.quadraticCurveTo(100 + s * 72, 134, 100 + s * 74, 178);
    });
  },
  sursaut: (b) => {
    b.burst(100, 104, 96, '#fff3c4');
    b.bug(SCORPION, 100, 116, 140, 0);
    b.heart(100, 40, 24);
  },
  camouflage: (b) => {
    b.bug(MANTIS, 100, 104, 150, 0.2, 0.42);
    b.q.strokeStyle = '#2e5e14';
    b.q.lineWidth = 4;
    for (const [x, y, a, s, c] of [[40, 52, 0.6, 62, '#7bb356'], [160, 60, 2.4, 64, '#5d9440'], [44, 156, -0.7, 66, '#5d9440'], [154, 158, -2.4, 62, '#7bb356']] as const) {
      b.q.save();
      b.q.translate(x, y);
      b.q.rotate(a);
      b.q.beginPath();
      b.q.moveTo(-s / 2, 0);
      b.q.quadraticCurveTo(0, -s * 0.5, s / 2, 0);
      b.q.quadraticCurveTo(0, s * 0.5, -s / 2, 0);
      b.q.fillStyle = c;
      b.q.fill();
      b.q.stroke();
      b.q.restore();
    }
  },
  cercle: (b) => {
    b.bug(RHINO, 100, 66, 84, 0);
    b.bug(SPIDER, 62, 128, 84, -0.5);
    b.bug(HOPPER, 138, 128, 84, 0.5);
    b.bubble(100, 104, 90);
  },
  // talent
  furie: (b) => {
    b.burst(100, 100, 98, '#fff0b0');
    b.burst(100, 100, 74, '#e8923c');
    b.bug(RHINO, 100, 104, 160, 0);
  },
  contre: (b) => {
    b.danger(152, 30, 2.35, 112);
    b.bug(MANTIS, 150, 46, 110, 3.9);
    b.bug(RHINO, 52, 150, 116, 0.8);
    b.burst(100, 98, 42, '#fff');
    b.burst(100, 98, 28, '#f0a83c');
  },
  balaie: (b) => {
    b.bug(WIDOW, 58, 58, 92, 2.7);
    b.bug(MANTIS, 142, 58, 96, 3.6);
    b.inked('#fff', 15, () => b.q.arc(100, 150, 92, PI * 1.17, PI * 1.83));
    b.bug(SCORPION, 100, 150, 108, 0);
  },
  froid: (b) => {
    b.bug(GOLIATH, 100, 108, 140, 2.6);
    b.star(52, 48, 20);
    b.star(100, 28, 24);
    b.star(150, 50, 20);
    b.inked('#fff', 5, () => {
      b.q.arc(100, 112, 50, 0, 7);
      for (const [x, y, x2, y2] of [[100, 46, 100, 76], [100, 148, 100, 180], [34, 112, 64, 112], [136, 112, 166, 112]]) {
        b.q.moveTo(x, y);
        b.q.lineTo(x2, y2);
      }
    });
  },
  bascule: (b) => {
    b.stump(48, 170, 112);
    b.bug(RHINO, 74, 138, 112, 0.8);
    b.bug(MANTIS, 152, 52, 96, 5.2);
    b.arrow(98, 104, 124, 78, GOLD);
  },
  venin: (b) => {
    b.bug(SCORPION, 86, 118, 150, 0.25);
    b.drop(146, 46, 26, '#9fce5a');
    b.drop(172, 104, 15, '#9fce5a');
    b.drop(108, 26, 12, '#9fce5a');
  },
  echo: (b) => {
    for (const r of [92, 68]) b.line('#fff0b0', 7, () => b.q.arc(66, 140, r, -PI * 0.48, -PI * 0.02));
    b.bug(ORCHID, 84, 122, 116, 0.8, 0.35);
    b.bug(ORCHID, 60, 146, 116, 0.8);
    b.claw(118, 80, -0.8, 40);
    b.claw(150, 48, -0.8, 34);
  },
  sangsue: (b) => {
    b.bug(WIDOW, 100, 122, 146, 0);
    b.heart(100, 42, 28);
    for (const x of [58, 142]) b.drop(x, 60, 12, '#e85a6a');
  },
  glu: (b) => {
    b.web(100, 100, 92);
    b.bug(LOCUST, 100, 104, 126, 2.4);
  },
  depart: (b) => {
    for (const x of [54, 100, 146]) b.line('#fff0b0', 8, () => {
      b.q.moveTo(x, 196);
      b.q.lineTo(x, 150);
    });
    b.bug(LOCUST, 100, 100, 150, 0);
    b.bolt(156, 54, 0.8);
  },
  relais: (b) => {
    b.bug(SPIDER, 56, 136, 104, 0.6);
    b.bug(RHINO, 148, 140, 104, -0.4);
    b.inked('#ffe27a', 7, () => b.q.arc(102, 104, 58, PI * 1.12, PI * 1.88));
    b.bolt(102, 46, 0.95);
  },
  tonnerre: (b) => {
    for (const [r, c] of [[92, '#fff3c4'], [66, '#ffd96b']] as const) b.line(c, 9, () => b.q.arc(100, 106, r, 0, 7));
    b.bug(GOLIATH, 100, 108, 128, 0);
    b.bolt(38, 48, 0.75);
    b.bolt(164, 48, 0.75);
  },
  patience: (b) => {
    b.bug(HOPPER, 100, 128, 132, 0);
    b.disc(100, 48, 34, '#fff6dc', DARK, 7);
    b.line(DARK, 6, () => {
      b.q.moveTo(100, 28);
      b.q.lineTo(100, 48);
      b.q.lineTo(114, 56);
    });
  },
  // attaque
  embuscade: (b) => {
    b.bug(GOLIATH, 100, 68, 122, 0);
    b.bug(ORCHID, 100, 152, 106, 0);
    b.claw(100, 146, -PI / 2, 40);
  },
  meute: (b) => {
    b.bug(GOLIATH, 100, 96, 92, 0.4);
    b.bug(RHINO, 40, 54, 88, 2.2);
    b.bug(SPIDER, 160, 60, 88, 4.1);
    b.bug(HOPPER, 100, 166, 88, 0);
  },
  grace: (b) => {
    b.bug(WIDOW, 122, 82, 108, 2.2, 0.75);
    b.life(66, 20, 112, 0.22);
    b.bug(ORCHID, 62, 148, 108, 0.7);
    b.claw(76, 128, -0.75, 38);
  },
  bousculade: (b) => {
    b.bug(RHINO, 62, 126, 126, 1.2);
    b.bug(LOCUST, 152, 88, 92, 4.6);
    b.burst(112, 106, 26, '#fff');
    b.arrow(118, 34, 172, 26, '#ffd2b8');
  },
  serie: (b) => {
    b.bug(MANTIS, 60, 146, 116, 0.8);
    b.claw(88, 116, -0.8, 30);
    b.claw(116, 84, -0.8, 44);
    b.claw(140, 52, -0.8, 60);
  },
  colosse: (b) => {
    b.bug(GOLIATH, 114, 78, 190, 3.3);
    b.bug(HOPPER, 52, 158, 88, 0.6);
    b.star(158, 160, 26);
  },
  croc: (b) => {
    b.bug(LOCUST, 128, 70, 118, 2.2);
    b.inked('#fff', 8, () => {
      b.q.moveTo(52, 138);
      b.q.quadraticCurveTo(66, 88, 108, 98);
      b.q.quadraticCurveTo(128, 104, 118, 122);
    });
    b.bug(SPIDER, 48, 150, 96, 0.6);
  },
  morsure: (b) => {
    b.bug(WIDOW, 126, 66, 104, 3.6);
    b.bug(SCORPION, 62, 134, 124, 0.7);
    b.heart(150, 150, 22);
  },
  harcele: (b) => {
    b.bug(GOLIATH, 142, 58, 112, 3.9);
    b.bug(LOCUST, 84, 114, 96, 0.8, 0.35);
    b.bug(LOCUST, 50, 152, 100, 0.8);
    b.arrow(118, 172, 76, 188, '#ffd2b8');
  },
  critique: (b) => {
    b.bug(GOLIATH, 100, 100, 150, 0.3);
    b.disc(112, 92, 30, '#ffffff55', DARK, 9);
    b.line('#ff5a3c', 6, () => b.q.arc(112, 92, 30, 0, 7));
    b.disc(112, 92, 9, '#ff5a3c', DARK, 4);
    b.star(156, 40, 24);
  },
  eclabousse: (b) => {
    b.bug(WIDOW, 44, 60, 78, 2.6);
    b.bug(LOCUST, 102, 40, 78, 3.1);
    b.bug(MANTIS, 160, 64, 78, 3.7);
    b.burst(100, 104, 44, '#fff');
    b.burst(100, 104, 28, '#f08a4c');
    b.bug(RHINO, 100, 154, 98, 0);
  },
  rage: (b) => {
    b.burst(100, 108, 96, '#ff9a6b');
    b.burst(100, 108, 70, '#c8321e');
    b.bug(SCORPION, 100, 112, 140, 0);
    b.life(48, 14, 104, 0.25);
  },
  brise: (b) => {
    b.bug(GOLIATH, 104, 104, 172, 0);
    b.inked('#fff', 5, () => {
      b.q.moveTo(108, 60);
      for (const [x, y] of [[92, 84], [118, 102], [90, 126], [112, 152]]) b.q.lineTo(x, y);
      b.q.moveTo(92, 84);
      b.q.lineTo(70, 80);
      b.q.moveTo(118, 102);
      b.q.lineTo(142, 108);
    });
  },
  premier: (b) => {
    b.bug(LOCUST, 128, 64, 104, 3.8);
    b.burst(100, 100, 48, '#fff');
    b.burst(100, 100, 32, '#ff6a4a');
    b.bug(ORCHID, 58, 148, 114, 0.8);
    b.disc(158, 156, 24, '#ffe27a', DARK, 5);
    b.q.fillStyle = DARK;
    b.q.font = '700 34px Fredoka, sans-serif';
    b.q.textAlign = 'center';
    b.q.textBaseline = 'middle';
    b.q.fillText('1', 158, 158);
  },
  festin: (b) => {
    b.bug(WIDOW, 52, 60, 78, 2, 0.4);
    b.bug(LOCUST, 156, 56, 78, 4.2, 0.4);
    b.bug(GOLIATH, 100, 124, 152, 0);
    b.star(100, 28, 22);
    for (const x of [30, 170]) b.star(x, 158, 18);
  },
};

let ready: Promise<void> | null = null;

/** Prépare les images de toutes les cartes (une seule fois). */
export function ensureCardArt(scene: Phaser.Scene): Promise<void> {
  const { textures } = scene.sys;
  return (ready ??= Promise.all(CAST.map(([family, species]) => loadSvg(walkerSvg({ family, genome: plainGenome(family, species) }, 0, 2 * SIZE), 2 * SIZE)))
    .then((cast) => {
      for (const c of CARDS) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1.5 * SIZE;
        const q = canvas.getContext('2d')!;
        q.scale(1.5, 1.5);
        const f = q.createRadialGradient(100, 90, 10, 100, 100, 140);
        f.addColorStop(0, '#fff2cf');
        f.addColorStop(0.55, `#${SLOTS[c.slot].color.toString(16)}`);
        f.addColorStop(1, '#3d2a16');
        q.fillStyle = f;
        q.fillRect(0, 0, SIZE, SIZE);
        DRAW[c.id](brush(q, cast));
        textures.addCanvas(cardArtKey(c.id), canvas);
        const dot = document.createElement('canvas');
        dot.width = dot.height = DOT;
        const d = dot.getContext('2d')!;
        d.beginPath();
        d.arc(DOT / 2, DOT / 2, DOT / 2 - 1, 0, 7);
        d.clip();
        d.drawImage(canvas, 0, 0, DOT, DOT);
        textures.addCanvas(cardDotKey(c.id), dot);
      }
    })
    .catch((e) => {
      ready = null;
      throw e;
    }));
}
