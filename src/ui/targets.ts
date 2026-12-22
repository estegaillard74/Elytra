import type Phaser from 'phaser';

/** Un objet du jeu que la première partie guidée peut montrer du doigt. */
export type Target = Phaser.GameObjects.Container | Phaser.GameObjects.Image | Phaser.GameObjects.Zone;

const byScene = new WeakMap<Phaser.Scene, Map<string, Target>>();

/** Donne un nom à un bouton ou un dessin de l'écran (null : il n'est plus à montrer). */
export function setTarget(scene: Phaser.Scene, name: string, object: Target | null): void {
  let map = byScene.get(scene);
  if (!map) byScene.set(scene, (map = new Map()));
  if (object) map.set(name, object);
  else map.delete(name);
}

/** L'objet portant ce nom, s'il est toujours à l'écran. */
export function getTarget(scene: Phaser.Scene, name: string): Target | null {
  const object = byScene.get(scene)?.get(name);
  return object?.active ? object : null;
}
