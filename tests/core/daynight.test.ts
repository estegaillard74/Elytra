import { describe, expect, it } from 'vitest';
import { darkness, isAsleep, isNight, nightRaceFactor, phase } from '../../src/core/daynight';
import { advanceInsect } from '../../src/core/lifecycle';
import { makeInsect } from './helpers';

describe('jour et nuit', () => {
  it('la nuit commence à 0,7 du jour', () => {
    expect(phase(3.2)).toBe('jour');
    expect(phase(3.66)).toBe('crepuscule');
    expect(isNight(3.8)).toBe(true);
    expect(phase(4.01)).toBe('aube');
    expect(darkness(3.3)).toBe(0);
    expect(darkness(3.9)).toBe(1);
  });
  it('on dort la nuit, sauf les noctambules qui dorment le jour', () => {
    const beetle = makeInsect({ family: 'scarabee', personality: 'calme' });
    const mantis = makeInsect({ family: 'mante', personality: 'calme' });
    const owl = makeInsect({ family: 'mante', personality: 'noctambule' });
    expect(isAsleep(beetle, 0.3)).toBe(false);
    expect(isAsleep(beetle, 0.8)).toBe(true);
    expect(isAsleep(mantis, 0.8)).toBe(true);
    expect(isAsleep(owl, 0.3)).toBe(true);
    expect(isAsleep(owl, 0.8)).toBe(false);
  });
  it('qui dort a moins faim', () => {
    const beetle = makeInsect({ family: 'scarabee', personality: 'calme' });
    const asleep = advanceInsect(beetle, 0.1, { offline: false, droppings: 0, day: 0.75 });
    const awake = advanceInsect(beetle, 0.1, { offline: false, droppings: 0, day: 0.2 });
    expect(asleep.needs.faim).toBeGreaterThan(awake.needs.faim);
  });
  it('en course de nuit, les insectes de nuit sont avantagés', () => {
    expect(nightRaceFactor(makeInsect({ family: 'scarabee', personality: 'noctambule' }))).toBeGreaterThan(1);
    expect(nightRaceFactor(makeInsect({ family: 'mante', personality: 'calme' }))).toBeLessThan(1);
  });
});
