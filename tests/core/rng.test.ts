import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core/rng';

describe('Rng', () => {
  it('donne la même suite pour la même graine', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    const sa = Array.from({ length: 5 }, () => a.next());
    const sb = Array.from({ length: 5 }, () => b.next());
    expect(sa).toEqual(sb);
    for (const v of sa) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('int reste dans les bornes incluses et sort chaque valeur', () => {
    const r = new Rng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) {
      const v = r.int(1, 6);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
      seen.add(v);
    }
    expect(seen.size).toBe(6);
  });

  it('reprend exactement la suite depuis son état', () => {
    const r = new Rng(123);
    r.next();
    r.next();
    const copy = Rng.fromState(r.state);
    expect([copy.next(), copy.next(), copy.next()]).toEqual([r.next(), r.next(), r.next()]);
  });

  it('pick et chance', () => {
    const r = new Rng(1);
    expect(['a', 'b']).toContain(r.pick(['a', 'b']));
    expect(r.chance(1)).toBe(true);
    expect(r.chance(0)).toBe(false);
  });
});
