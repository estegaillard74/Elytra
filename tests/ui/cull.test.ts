import { describe, expect, it } from 'vitest';
import { Culler, setSpan, type Row } from '../../src/ui/cull';

const row = (type: string, y: number, h: number, originY = 0): Row => ({
  type, y, displayHeight: h, originY, visible: true,
  setVisible(v: boolean) { this.visible = v; },
});

describe('éléments hors de l\'écran', () => {
  it('cache ce qui est loin, et le remontre quand la liste arrive dessus', () => {
    const near = row('Text', 200, 20);
    const far = row('Image', 1500, 60, 0.5);
    const cull = new Culler(100, 700);
    cull.apply([near, far], 0);
    expect([near.visible, far.visible]).toEqual([true, false]);
    cull.apply([near, far], -1000);
    expect([near.visible, far.visible]).toEqual([false, true]);
  });

  it('garde un élément à moitié visible, au bord', () => {
    const edge = row('Container', 740, 100);
    new Culler(100, 700).apply([edge], 0);
    expect(edge.visible).toBe(true);
  });

  it('dessine toujours un tracé dont on ne connaît pas la hauteur', () => {
    const unknown = row('Graphics', 0, 0);
    const known = setSpan(row('Graphics', 0, 0), 1500, 1600);
    new Culler(100, 700).apply([unknown, known], 0);
    expect([unknown.visible, known.visible]).toEqual([true, false]);
  });

  it('ne remontre pas un élément caché par l\'écran lui-même', () => {
    const own = row('Text', 200, 20);
    own.visible = false;
    const cull = new Culler(100, 700);
    cull.apply([own], -2000);
    cull.apply([own], 0);
    expect(own.visible).toBe(false);
  });
});
