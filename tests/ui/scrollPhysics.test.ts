import { describe, expect, it } from 'vitest';
import { ScrollPhysics } from '../../src/ui/scrollPhysics';

/** Fait glisser le doigt de `from` à `to` en `ms`, un relevé toutes les 16 ms ; renvoie l'heure de fin. */
function drag(s: ScrollPhysics, from: number, to: number, ms: number, t0 = 0): number {
  s.press(from, t0);
  const n = Math.round(ms / 16);
  for (let i = 1; i <= n; i++) s.move(from + ((to - from) * i) / n, t0 + i * 16);
  return t0 + n * 16;
}
/** Laisse la liste finir son mouvement ; renvoie les positions, image par image. */
function settle(s: ScrollPhysics, dt = 16): number[] {
  const out = [s.offset];
  for (let i = 0; i < 2000 && s.moving; i++) {
    s.step(dt);
    out.push(s.offset);
  }
  expect(s.moving).toBe(false);
  return out;
}

describe('défilement des listes', () => {
  it('ne bouge pas pour un simple toucher, et part sans saut', () => {
    const s = new ScrollPhysics(1000);
    s.press(500, 0);
    s.move(493, 16);
    expect(s.offset).toBe(0);
    expect(s.dragging).toBe(false);
    s.move(488, 32); // seuil de 10 franchi : la liste part de sa place
    expect(s.dragging).toBe(true);
    expect(Math.abs(s.offset)).toBeLessThanOrEqual(2);
    s.move(468, 48);
    expect(s.offset).toBeCloseTo(-22, 5); // puis suit le doigt exactement
  });

  it('continue sur son élan en ralentissant quand le doigt se lève', () => {
    const s = new ScrollPhysics(5000);
    const t = drag(s, 600, 400, 160);
    const at = s.offset;
    s.release(t);
    expect(s.moving).toBe(true);
    const path = settle(s);
    expect(path.at(-1)!).toBeLessThan(at - 200);
    const steps = path.slice(1).map((y, i) => path[i] - y);
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeLessThanOrEqual(steps[i - 1] + 1e-9);
  });

  it('même distance à 60 et à 30 images par seconde', () => {
    const run = (dt: number) => {
      const s = new ScrollPhysics(5000);
      s.release(drag(s, 600, 400, 160));
      return settle(s, dt).at(-1)!;
    };
    expect(Math.abs(run(16) - run(33))).toBeLessThan(3);
  });

  it('garde l\'élan quand les relevés du doigt sont espacés (téléphone qui rame)', () => {
    const s = new ScrollPhysics(5000);
    s.press(600, 0);
    s.move(500, 120);
    s.move(400, 240);
    s.release(245);
    expect(s.moving).toBe(true);
    expect(settle(s).at(-1)!).toBeLessThan(-400);
  });

  it('pas d\'élan si le doigt s\'arrête avant de se lever', () => {
    const s = new ScrollPhysics(5000);
    const t = drag(s, 600, 400, 160);
    const at = s.offset;
    s.release(t + 200);
    expect(s.moving).toBe(false);
    expect(s.offset).toBe(at);
  });

  it('résiste au-delà des bouts, puis revient exactement au bord', () => {
    const top = new ScrollPhysics(1000);
    const t = drag(top, 200, 410, 320);
    expect(top.offset).toBeGreaterThan(20);
    expect(top.offset).toBeLessThan(150);
    top.release(t + 200);
    expect(settle(top).at(-1)).toBe(0);
    const end = new ScrollPhysics(300);
    end.release(drag(end, 600, 300, 96));
    const path = settle(end);
    expect(Math.min(...path)).toBeGreaterThan(-300 - 150);
    expect(path.at(-1)).toBe(-300);
  });

  it('un toucher arrête l\'élan ; press le signale seulement si la liste filait', () => {
    const s = new ScrollPhysics(5000);
    s.release(drag(s, 600, 400, 160));
    s.step(16);
    expect(s.press(300, 1000)).toBe(true);
    expect(s.moving).toBe(false);
    s.release(1050);
    expect(s.press(300, 2000)).toBe(false);
  });

  it('reprendre une liste au-delà du bord ne la fait pas sauter', () => {
    const s = new ScrollPhysics(1000);
    s.release(drag(s, 200, 410, 320) + 200);
    s.step(16);
    const at = s.offset;
    s.press(300, 1000);
    s.move(310.001, 1016);
    expect(s.offset).toBeCloseTo(at, 1);
  });
});
