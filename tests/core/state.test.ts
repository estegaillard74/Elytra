import { describe, expect, it } from 'vitest';
import { BROKEN_KEY, SAVE_KEY, deserialize, loadGame, newGame, saveGame, serialize } from '../../src/core/state';
import { MemoryStorage } from './memoryStorage';

describe('newGame', () => {
  it('500 d\'argent, un couple adulte visible et 2 pommes', () => {
    const s = newGame(42, 1000);
    expect(s.money).toBe(500);
    expect(s.insects).toHaveLength(2);
    expect(new Set(s.insects.map((i) => i.sex))).toEqual(new Set(['M', 'F']));
    expect(s.insects.every((i) => i.ageDays === 5 && !i.statsHidden && i.family === 'scarabee')).toBe(true);
    expect(s.foods.filter((f) => f.food === 'pomme')).toHaveLength(2);
    expect(s.lastSeenMs).toBe(1000);
  });
});

describe('sauvegarde', () => {
  it('serialize puis deserialize redonne le même état', () => {
    const s = newGame(7, 0);
    expect(deserialize(serialize(s))).toEqual(s);
  });
  it('JSON abîmé ou version inconnue → null', () => {
    expect(deserialize('{')).toBeNull();
    expect(deserialize('{"version":99}')).toBeNull();
  });
  it('saveGame puis loadGame', () => {
    const st = new MemoryStorage();
    const s = newGame(3, 0);
    saveGame(s, st);
    expect(loadGame(st)).toEqual(s);
  });
  it('une sauvegarde illisible est gardée de côté', () => {
    const st = new MemoryStorage();
    st.setItem(SAVE_KEY, '{"version":99}');
    expect(loadGame(st)).toBeNull();
    expect(st.getItem(BROKEN_KEY)).toBe('{"version":99}');
  });
  it('pas de sauvegarde → null sans rien copier', () => {
    const st = new MemoryStorage();
    expect(loadGame(st)).toBeNull();
    expect(st.getItem(BROKEN_KEY)).toBeNull();
  });
});
