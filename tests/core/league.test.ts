import { describe, expect, it } from 'vitest';
import { applyRaceResult, canCompete, leagueOpponents, markCompeted, LEAGUE1 } from '../../src/core/league';
import { newGame } from '../../src/core/state';
import { STAT_KEYS } from '../../src/core/types';

describe('ligue 1', () => {
  it('3 adversaires de course et 3 de combat, stats 25 à 45, toujours les mêmes', () => {
    const s = newGame(9, 0);
    const a = leagueOpponents(s);
    expect(a.race).toHaveLength(3);
    expect(a.fight).toHaveLength(3);
    for (const o of [...a.race, ...a.fight]) {
      expect(o.statsHidden).toBe(false);
      for (const k of STAT_KEYS) {
        expect(o.inherited[k]).toBeGreaterThanOrEqual(25);
        expect(o.inherited[k]).toBeLessThanOrEqual(45);
      }
    }
    expect(leagueOpponents(s)).toEqual(a);
    expect(LEAGUE1.raceReward).toBe(60);
    expect(LEAGUE1.fightReward).toBe(80);
  });
  it('course : victoire = trophée + gain + mise ; défaite = mise perdue, pas de blessure', () => {
    const s = newGame(1, 0);
    const id = s.insects[0].id;
    const won = applyRaceResult(s, id, true, 60, 20);
    expect(won.money).toBe(580);
    expect(won.insects[0].trophies).toBe(1);
    const lost = applyRaceResult(s, id, false, 60, 20);
    expect(lost.money).toBe(480);
    expect(lost.insects[0].needs.sante).toBe(s.insects[0].needs.sante);
  });
  it('une épreuve par insecte et par jour, adulte en bonne santé', () => {
    const s = newGame(1, 0);
    const id = s.insects[0].id;
    expect(canCompete(s, id)).toEqual({ ok: true });
    const after = markCompeted(s, id);
    expect(canCompete(after, id).ok).toBe(false);
    expect(canCompete({ ...after, day: after.day + 1 }, id).ok).toBe(true);
    const sick = newGame(1, 0);
    sick.insects[0].needs.sante = 20;
    expect(canCompete(sick, id)).toEqual({ ok: false, reason: 'Santé trop basse (30 minimum)' });
  });
});
