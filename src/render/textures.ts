import type Phaser from 'phaser';
import { RES } from '../ui/layout';
import type { Family, Genome } from '../core/types';
import { genomeHash, insectSvg, type DrawStage } from './insectSvg';

const pending = new Map<string, Promise<string>>();

/** Adresse data: d'un SVG, en base64 (UTF-8). */
export function svgDataUrl(svg: string): string {
  const bytes = new TextEncoder().encode(svg);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return 'data:image/svg+xml;base64,' + btoa(binary);
}

/**
 * Charge (une seule fois) la texture (à afficher avec insectImage) d'un insecte dessiné à partir de ses gènes ; renvoie sa clé.
 * L'image est décodée par le navigateur puis ajoutée au gestionnaire de textures du jeu entier,
 * sans passer par le chargeur d'une scène : quitter un écran pendant le chargement ne perd rien.
 */
export function ensureInsectTexture(
  scene: Phaser.Scene,
  family: Family,
  genome: Genome,
  stage: DrawStage,
  size: number,
): Promise<string> {
  const key = `insect-${genomeHash(family, genome, stage)}-${size}`;
  const textures = scene.sys.textures;
  if (textures.exists(key)) return Promise.resolve(key);
  const waiting = pending.get(key);
  if (waiting) return waiting;
  const promise = new Promise<string>((resolve, reject) => {
    const px = Math.round(size * RES);
    const img = new Image(px, Math.round(px * 1.1));
    img.onload = () => {
      pending.delete(key);
      if (!textures.exists(key)) textures.addImage(key, img);
      resolve(key);
    };
    img.onerror = () => {
      pending.delete(key);
      reject(new Error(`Dessin impossible : ${key}`));
    };
    img.src = svgDataUrl(insectSvg(family, genome, { stage, size: px }));
  });
  pending.set(key, promise);
  return promise;
}

/** Image d'insecte : la texture est dessinée RES fois plus grande (net sur Retina), affichée à sa taille normale. */
export function insectImage(scene: Phaser.Scene, x: number, y: number, key: string): Phaser.GameObjects.Image {
  return scene.add.image(x, y, key).setScale(1 / RES);
}
