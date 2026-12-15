import { describe, expect, it } from 'vitest';
import { newRace, stepRace, triggerSprint, type RaceState, type Racer } from '../../src/core/race';
import { Rng } from '../../src/core/rng';
import { stats } from './helpers';

function racer(id: string, vitesse: number, isPlayer = false, endurance = 50): Racer {
  return { id, name: id, stats: { ...stats(50), vitesse, endurance }, isPlayer };
}

/** Fait courir jusqu'au bout ; `sprintAt` = seconde où le joueur sprinte (ou jamais). */
function run(racers: Racer[], seed: number, sprintAt: number | null, flat = true): RaceState {
  const rng = new Rng(seed);
  let r = newRace(racers, 1, rng, flat ? [0, 0, 0] : undefined);
  while (r.finished.length < racers.length && r.time < 120) {
    if (sprintAt !== null && r.time >= sprintAt && !r.sprintUsed) r = triggerSprint(r);
    r = stepRace(r, racers, 0.05, rng);
  }
  return r;
}

describe('course', () => {
  it('le plus rapide gagne sans sprint', () => {
    const r = run([racer('moi', 40, true), racer('a', 60), racer('b', 50)], 1, null);
    expect(r.finished).toEqual(['a', 'b', 'moi']);
  });
  it('tout le monde finit en moins de 60 s', () => {
    const r = run([racer('moi', 1, true, 10), racer('a', 1, false, 10)], 2, null, false);
    expect(r.finished).toHaveLength(2);
    expect(r.time).toBeLessThan(60);
  });
  it('un sprint à jauge pleine bat un adversaire un peu plus rapide', () => {
    const racers = [racer('moi', 50, true), racer('a', 56)];
    let swung = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const without = run(racers, seed, null);
      const withSprint = run(racers, seed, 5);
      expect(without.finished[0]).toBe('a');
      if (withSprint.finished[0] === 'moi') swung++;
    }
    expect(swung).toBeGreaterThanOrEqual(10);
  });
  it('la jauge se remplit en 3 s', () => {
    let r = newRace([racer('moi', 50, true)], 0, new Rng(1), [0, 0, 0]);
    r = stepRace(r, [racer('moi', 50, true)], 1.5, new Rng(1));
    expect(r.sprintGauge).toBeCloseTo(0.5, 5);
    r = stepRace(r, [racer('moi', 50, true)], 3, new Rng(1));
    expect(r.sprintGauge).toBe(1);
  });
  it('un seul sprint', () => {
    let r = newRace([racer('moi', 50, true)], 0, new Rng(1), [0, 0, 0]);
    r = stepRace(r, [racer('moi', 50, true)], 3, new Rng(1));
    r = triggerSprint(r);
    const left = r.sprintLeft;
    r = stepRace(r, [racer('moi', 50, true)], 1, new Rng(1));
    r = triggerSprint(r);
    expect(left).toBe(2);
    expect(r.sprintLeft).toBeCloseTo(1, 5);
  });
  it('couloirs : un tirage de −0,1 / 0 / +0,1, le joueur dans le sien', () => {
    const r = newRace([racer('moi', 50, true), racer('a', 50), racer('b', 50)], 2, new Rng(9));
    expect([...r.lanes].sort()).toEqual([-0.1, 0, 0.1].sort());
    expect(r.laneOf[0]).toBe(2);
    expect(new Set(r.laneOf).size).toBe(3);
  });
});
