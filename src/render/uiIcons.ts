import type Phaser from 'phaser';
import { RES } from '../ui/layout';
import { svgDataUrl } from './textures';

/**
 * Icônes dessinées de l'interface (barre du bas, nourriture, objets, forces…).
 * Chaque icône est un petit SVG carré, chargé une fois en texture « ic-<nom> » au lancement.
 */
const COIN_GRAD = '<radialGradient id="gc" cx=".35" cy=".3"><stop offset="0" stop-color="#FFF1A0"/><stop offset=".6" stop-color="#FFC928"/><stop offset="1" stop-color="#D08A00"/></radialGradient>';
const GLASS_GRAD = '<linearGradient id="gw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C6E8F7"/><stop offset="1" stop-color="#7DBFDE"/></linearGradient>';

const ICONS: Record<string, { box: number; body: string; defs?: string }> = {
  piece: { box: 32, defs: COIN_GRAD, body: '<circle cx="16" cy="16" r="14" fill="url(#gc)" stroke="#8A5A00" stroke-width="2"/><circle cx="16" cy="16" r="9" fill="none" stroke="#B87800" stroke-width="1.5"/><path d="M13 10q3-2 6 0v12q-3 2-6 0z" fill="#B87800" opacity=".5"/>' },
  soleil: { box: 32, body: '<g stroke="#FFD23F" stroke-width="3" stroke-linecap="round"><path d="M16 2v4M16 26v4M2 16h4M26 16h4M6 6l3 3M23 23l3 3M26 6l-3 3M9 23l-3 3"/></g><circle cx="16" cy="16" r="7" fill="#FFD23F"/>' },
  guide: { box: 24, body: '<path d="M3 5q5-2 9 1q4-3 9-1v14q-5-2-9 1q-4-3-9-1z" fill="#fff"/><path d="M12 6v14" stroke="#1F6B35" stroke-width="1.5"/>' },
  note: { box: 24, body: '<path d="M5 19l1-5L16 4l4 4-10 10z" fill="#fff"/><path d="M14 6l4 4" stroke="#1F6B35" stroke-width="1.6"/><path d="M4 21h16" stroke="#fff" stroke-width="2" stroke-linecap="round"/>' },
  // barre du bas
  'nav-Habitat': { box: 48, defs: GLASS_GRAD, body: '<rect x="13" y="5" width="22" height="6" rx="2" fill="#8A5A2B" stroke="#3B2108" stroke-width="2"/><path d="M11 13h26q3 0 3 4v22q0 5-5 5H13q-5 0-5-5V17q0-4 3-4z" fill="url(#gw)" stroke="#3B2108" stroke-width="2.5"/><path d="M9 33q15-6 30 0v6q0 5-5 5H13q-4 0-4-5z" fill="#7A5230"/><path d="M18 33q-2-10 4-16M26 32q2-8 7-12" stroke="#3E8E2E" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="33" cy="21" rx="4" ry="2.5" fill="#5DBB4A" transform="rotate(-30 33 21)"/><path d="M14 16v14" stroke="#fff" stroke-width="2.5" opacity=".7" stroke-linecap="round"/>' },
  'nav-Market': { box: 48, body: '<path d="M14 20q10-16 20 0" stroke="#8A5A2B" stroke-width="3.5" fill="none"/><circle cx="18" cy="18" r="6" fill="#E2412F" stroke="#3B2108" stroke-width="2"/><circle cx="29" cy="17" r="5.5" fill="#7BC043" stroke="#3B2108" stroke-width="2"/><path d="M5 21h38l-5 21H10z" fill="#D9A25E" stroke="#3B2108" stroke-width="2.5"/><path d="M8 28h32M10 35h28M16 21l2 21M24 21v21M32 21l-2 21" stroke="#9A6A30" stroke-width="2"/>' },
  'nav-Garden': { box: 48, body: '<rect x="20" y="28" width="8" height="16" rx="2" fill="#8A5A2B" stroke="#3B2108" stroke-width="2"/><circle cx="24" cy="18" r="13" fill="#4CB548" stroke="#1F3B14" stroke-width="2.5"/><circle cx="14" cy="24" r="8" fill="#3E9E3E" stroke="#1F3B14" stroke-width="2.5"/><circle cx="34" cy="24" r="8" fill="#3E9E3E" stroke="#1F3B14" stroke-width="2.5"/><circle cx="20" cy="13" r="3" fill="#9BE07A"/>' },
  'nav-Arena': { box: 48, defs: COIN_GRAD, body: '<path d="M13 6h22v10q0 12-11 13Q13 28 13 16z" fill="url(#gc)" stroke="#6B4218" stroke-width="2.5"/><path d="M13 10H6q0 9 9 10M35 10h7q0 9-9 10" fill="none" stroke="#6B4218" stroke-width="3"/><rect x="20" y="29" width="8" height="7" fill="#E0A800" stroke="#6B4218" stroke-width="2"/><rect x="13" y="36" width="22" height="7" rx="2" fill="#8A5A2B" stroke="#3B2108" stroke-width="2"/><path d="M19 10v8" stroke="#fff" stroke-width="2.5" opacity=".7" stroke-linecap="round"/>' },
  'nav-Codex': { box: 48, body: '<rect x="8" y="6" width="32" height="38" rx="4" fill="#3E8E4A" stroke="#1F3B14" stroke-width="2.5"/><rect x="12" y="6" width="28" height="34" rx="3" fill="#FFF6DC" stroke="#1F3B14" stroke-width="2"/><rect x="8" y="6" width="8" height="38" rx="3" fill="#2E7A3A" stroke="#1F3B14" stroke-width="2"/><ellipse cx="27" cy="22" rx="6" ry="8" fill="#C0392B" stroke="#1F3B14" stroke-width="1.5"/><path d="M27 14v16" stroke="#1F3B14" stroke-width="1.5"/><circle cx="24.5" cy="20" r="1.5" fill="#1F3B14"/><circle cx="29.5" cy="25" r="1.5" fill="#1F3B14"/>' },
  // nourriture et objets
  pomme: { box: 32, body: '<path d="M16 9q-7-4-11 2-4 8 2 15 4 4 9 1 5 3 9-1 6-7 2-15-4-6-11-2z" fill="#E2412F" stroke="#7A1A10" stroke-width="1.5"/><path d="M16 9q0-4 3-6" stroke="#6B4218" stroke-width="2" fill="none"/><ellipse cx="21" cy="5" rx="4" ry="2" fill="#5DBB4A" transform="rotate(-20 21 5)"/><ellipse cx="10" cy="14" rx="2" ry="3.5" fill="#fff" opacity=".5"/>' },
  seve: { box: 32, body: '<path d="M16 3q9 12 9 18a9 9 0 0 1-18 0q0-6 9-18z" fill="#E59A2A" stroke="#7A4A00" stroke-width="1.5"/><ellipse cx="12.5" cy="20" rx="2" ry="4" fill="#FFE0A0" opacity=".8"/>' },
  miel: { box: 32, body: '<path d="M8 10h16l1 15q0 4-4 4H11q-4 0-4-4z" fill="#F2A922" stroke="#7A4A00" stroke-width="1.5"/><rect x="7" y="6" width="18" height="5" rx="2" fill="#C0392B" stroke="#6B1A10" stroke-width="1.5"/><path d="M10 14h12" stroke="#FFD97A" stroke-width="2"/><path d="M11 6q2 6 0 9" stroke="#F2A922" stroke-width="3" fill="none"/>' },
  salade: { box: 32, body: '<path d="M16 28q-12-2-11-12 1-8 6-10 2 4 5 4 3 0 5-4 5 2 6 10 1 10-11 12z" fill="#7BC043" stroke="#2E5E14" stroke-width="1.5"/><path d="M16 27V12M16 18l-5-4M16 22l5-5" stroke="#C8EBA0" stroke-width="1.6" fill="none"/>' },
  ver: { box: 32, body: '<path d="M5 22q4-8 9-3t9-4 5 2" stroke="#7A4A20" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M5 22q4-8 9-3t9-4 5 2" stroke="#E4B67A" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M9 17v5M13 17l1 5M18 18l-1 4M22 14v5" stroke="#B9874A" stroke-width="1.2"/><circle cx="27.5" cy="16" r="1" fill="#3B2108"/>' },
  mouche: { box: 32, body: '<ellipse cx="10" cy="12" rx="7" ry="4.5" fill="#CFE6F5" stroke="#5A7A8A" stroke-width="1" transform="rotate(-25 10 12)"/><ellipse cx="22" cy="12" rx="7" ry="4.5" fill="#CFE6F5" stroke="#5A7A8A" stroke-width="1" transform="rotate(25 22 12)"/><ellipse cx="16" cy="19" rx="5" ry="7" fill="#2A2E33"/><circle cx="16" cy="12" r="4" fill="#2A2E33"/><circle cx="14" cy="11" r="1.6" fill="#B33"/><circle cx="18" cy="11" r="1.6" fill="#B33"/>' },
  proie: { box: 32, body: '<g stroke="#3B2614" stroke-width="1.8" stroke-linecap="round"><path d="M11 12l-5-4M11 17l-6 0M11 21l-5 4M21 12l5-4M21 17l6 0M21 21l5 4"/></g><ellipse cx="16" cy="17" rx="7" ry="9" fill="#7A5232" stroke="#3B2614" stroke-width="1.5"/><ellipse cx="16" cy="19" rx="4" ry="5" fill="#A57A50"/><circle cx="16" cy="7" r="3.5" fill="#3B2614"/>' },
  vitamine: { box: 32, body: '<g transform="rotate(-35 16 16)"><rect x="4" y="11" width="24" height="10" rx="5" fill="#fff" stroke="#6B4218" stroke-width="1.5"/><path d="M9 11h7v10H9a5 5 0 0 1 0-10z" fill="#E2412F"/></g>' },
  loupe: { box: 32, body: '<circle cx="13" cy="13" r="8" fill="#DFF2FB" stroke="#6B4218" stroke-width="3"/><path d="M19 19l8 8" stroke="#8A5A2B" stroke-width="5" stroke-linecap="round"/><path d="M9 10q2-3 5-3" stroke="#fff" stroke-width="2" fill="none"/>' },
  microscope: { box: 32, body: '<rect x="7" y="26" width="20" height="4" rx="1" fill="#6B4218"/><path d="M12 26q-4-8 4-14" stroke="#2F6F9F" stroke-width="3" fill="none"/><rect x="15" y="3" width="6" height="13" rx="2" fill="#3E86C0" stroke="#1E4A6E" stroke-width="1.5" transform="rotate(25 18 10)"/><rect x="17" y="20" width="8" height="2" fill="#1E4A6E"/>' },
  // forces
  force: { box: 16, body: '<path d="M3 9l4-5 2 2-2 2 5 1-1 4H5z" fill="#E2412F"/>' },
  vitesse: { box: 16, body: '<path d="M9 1L3 9h4l-1 6 7-9H8z" fill="#F2A922"/>' },
  endurance: { box: 16, body: '<path d="M8 15C2 11 1 7 3 4.5S8 4 8 6c0-2 3-3.5 5-1.5S14 11 8 15z" fill="#E85A8A"/>' },
  agilite: { box: 16, body: '<path d="M2 12q5 0 8-8M6 13q5-1 8-8" stroke="#3E86C0" stroke-width="2.2" fill="none" stroke-linecap="round"/>' },
  // besoins
  faim: { box: 16, body: '<path d="M8 4q-4-2-6 1-2 5 2 9 2 1 4 0 2 1 4 0 4-4 2-9-2-3-6-1z" fill="#E2412F"/>' },
  bienEtre: { box: 16, body: '<circle cx="8" cy="8" r="7" fill="#FFC928"/><circle cx="5.5" cy="6.5" r="1" fill="#6B4218"/><circle cx="10.5" cy="6.5" r="1" fill="#6B4218"/><path d="M4.5 9.5q3.5 3.5 7 0" stroke="#6B4218" stroke-width="1.3" fill="none"/>' },
  sante: { box: 16, body: '<path d="M6 2h4v4h4v4h-4v4H6v-4H2V6h4z" fill="#3DAE4A"/>' },
  coeur: { box: 16, body: '<path d="M8 14C2 10 1 6.5 3 4.2S7.5 3.5 8 5.5c.5-2 3-3.3 5-1.3S14 10 8 14z" fill="#FF6B9A" stroke="#9A2050" stroke-width="1"/>' },
  outil: { box: 32, body: '<path d="M6 26l11-11M4 28l4-1 1-4-3 1z" stroke="#6B4218" stroke-width="3" stroke-linecap="round"/><path d="M17 15q-2-6 3-9 4-2 7 0l-4 4 1 3 3 1 4-4q2 3 0 7-3 5-9 3" fill="#8A97A0" stroke="#3B2108" stroke-width="1.5"/>' },
  etoile: { box: 16, body: '<path d="M8 1l2 5h5l-4 3 1.5 5L8 11l-4.5 3L5 9 1 6h5z" fill="#FFC928" stroke="#B07A1A" stroke-width=".8"/>' },
};

export const ICON_NAMES = Object.keys(ICONS);

/** SVG complet d'une icône, dessinée sur `px` pixels de côté. */
export function iconSvg(name: string, px: number): string {
  const ic = ICONS[name];
  if (!ic) throw new Error(`Icône inconnue : ${name}`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${ic.box} ${ic.box}">${ic.defs ? `<defs>${ic.defs}</defs>` : ''}${ic.body}</svg>`;
}

/** Taille (en points du jeu) à laquelle les icônes sont dessinées : assez pour rester nettes jusqu'à 56 points. */
const ICON_PT = 56;

/** Charge toutes les icônes en textures (à attendre une fois, au lancement). Une icône ratée est simplement absente. */
export function loadIcons(scene: Phaser.Scene): Promise<void> {
  const px = Math.round(ICON_PT * Math.min(RES, 3));
  const textures = scene.sys.textures;
  return Promise.all(
    ICON_NAMES.map(
      (name) =>
        new Promise<void>((resolve) => {
          const key = `ic-${name}`;
          if (textures.exists(key)) return resolve();
          const img = new Image(px, px);
          img.onload = () => {
            if (!textures.exists(key)) textures.addImage(key, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = svgDataUrl(iconSvg(name, px));
        }),
    ),
  ).then(() => undefined);
}

/** Image d'une icône, centrée en (x, y), de `size` points de côté (rien si l'icône n'a pas pu être chargée). */
export function icon(scene: Phaser.Scene, name: string, x: number, y: number, size: number): Phaser.GameObjects.Image {
  const key = `ic-${name}`;
  const img = scene.add.image(x, y, scene.textures.exists(key) ? key : '__MISSING');
  if (!scene.textures.exists(key)) img.setVisible(false);
  return img.setDisplaySize(size, size);
}
