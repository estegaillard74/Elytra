import { describe, expect, it } from 'vitest';
import { newGame } from '../../src/core/state';
import { DAY_MS, OFFLINE_DAY_MS, applyOffline, tickOnline } from '../../src/core/time';

describe('tickOnline', () => {
  it('2 minutes réelles = 1 jour à vitesse ×1', () => {
    const s = newGame(1, 0);
    expect(tickOnline(s, DAY_MS, false).day).toBeCloseTo(s.day + 1, 9);
  });
  it('mode test ×20 et vitesse ×2', () => {
    const s = newGame(1, 0);
    expect(tickOnline(s, DAY_MS, true).day).toBeCloseTo(s.day + 20, 9);
    expect(tickOnline({ ...s, speed: 2 }, DAY_MS, false).day).toBeCloseTo(s.day + 2, 9);
  });
  it('un déchet par adulte vivant et par jour entier', () => {
    const s = newGame(1, 0);
    const after = tickOnline(s, DAY_MS, false);
    expect(after.droppings.length - s.droppings.length).toBe(2);
    expect(after.insects[0].needs.faim).toBeLessThan(s.insects[0].needs.faim);
  });
  it('ne modifie pas l\'état d\'origine', () => {
    const s = newGame(1, 0);
    tickOnline(s, DAY_MS, false);
    expect(s.day).toBe(0);
  });
});

describe('applyOffline', () => {
  it('3 h réelles d\'absence → 6 jours, plafonné à 12 h = 24 jours', () => {
    const s = newGame(1, 0);
    expect(applyOffline(s, 3 * 3600_000).days).toBe(6);
    expect(applyOffline(s, 3 * 24 * 3600_000).days).toBe(24);
  });
  it('personne ne meurt hors ligne, même affamé', () => {
    const s = newGame(1, 0);
    s.insects = s.insects.map((i) => ({ ...i, needs: { faim: 0, bienEtre: 0, sante: 5 } }));
    const { state } = applyOffline(s, 3 * 24 * 3600_000);
    expect(state.insects.every((i) => i.alive)).toBe(true);
    expect(state.day).toBe(24);
    expect(state.lastSeenMs).toBe(3 * 24 * 3600_000);
  });
  it('aucun déchet créé hors ligne', () => {
    const s = newGame(1, 0);
    expect(applyOffline(s, OFFLINE_DAY_MS * 5).state.droppings).toHaveLength(s.droppings.length);
  });
  it('horloge reculée → 0 jour, rien ne casse', () => {
    const s = newGame(1, 10 * 3600_000);
    const r = applyOffline(s, 9 * 3600_000);
    expect(r.days).toBe(0);
    expect(r.state.day).toBe(s.day);
  });
  it('un œuf éclot pendant l\'absence', () => {
    const s = newGame(1, 0);
    s.insects.push({ ...s.insects[0], id: 'egg', ageDays: 0, name: 'Œuf' });
    const { state } = applyOffline(s, OFFLINE_DAY_MS * 2);
    expect(state.insects.find((i) => i.id === 'egg')?.ageDays).toBe(2);
  });
});
