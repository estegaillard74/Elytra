import Phaser from 'phaser';
import type { Family, Genome } from '../core/types';
import { genomeHash, insectSvg, type DrawStage } from './insectSvg';

const pending = new Map<string, Promise<string>>();

/** Charge (une seule fois) la texture d'un insecte dessiné à partir de ses gènes ; renvoie sa clé. */
export function ensureInsectTexture(
  scene: Phaser.Scene,
  family: Family,
  genome: Genome,
  stage: DrawStage,
  size: number,
): Promise<string> {
  const key = `insect-${genomeHash(family, genome, stage)}-${size}`;
  if (scene.textures.exists(key)) return Promise.resolve(key);
  const waiting = pending.get(key);
  if (waiting) return waiting;
  const promise = new Promise<string>((resolve) => {
    const svg = insectSvg(family, genome, { stage, size });
    scene.load.svg(key, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), {
      width: size,
      height: Math.round(size * 1.1),
    });
    scene.load.once(Phaser.Loader.Events.COMPLETE, () => {
      pending.delete(key);
      resolve(key);
    });
    scene.load.start();
  });
  pending.set(key, promise);
  return promise;
}
