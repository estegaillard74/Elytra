import { describe, expect, it } from 'vitest';
import { cleanDropping, doBreed, doBuy, doSell, doTrain, placeFood, rename } from '../../src/core/actions';
import { applyRaceResult } from '../../src/core/league';
import { cueFor } from '../../src/core/cues';
import { newGame } from '../../src/core/state';

describe('son joué après une action', () => {
  const s = newGame(5, 0);
  s.inventory.pomme = 1;
  s.droppings.push({ id: 'd1', x: 1, y: 1 });
  const [m, f] = s.insects;
  it.each([
    ['achat', () => doBuy(s, 'pomme')],
    ['piece', () => doSell(s, m.id)],
    ['poser', () => placeFood(s, 'pomme', 1, 1)],
    ['nettoyer', () => cleanDropping(s, 'd1')],
    ['ponte', () => doBreed(s, f.id, m.id)],
    ['entrainer', () => doTrain(s, m.id, 'force')],
    ['victoire', () => applyRaceResult(s, m.id, true, 60)],
    [null, () => rename(s, m.id, 'Zébulon')],
    [null, () => applyRaceResult(s, m.id, false, 60)],
  ])('%s', (cue, f) => {
    expect(cueFor(s, f())).toBe(cue);
  });
});
