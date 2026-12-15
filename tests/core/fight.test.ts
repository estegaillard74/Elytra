import { describe, expect, it } from 'vitest';
import { FAMILIES } from '../../src/core/families';
import { applyFightResult, availableActions, makeFighter, resolveTurn, type Fighter } from '../../src/core/fight';
import { Rng } from '../../src/core/rng';
import { newGame } from '../../src/core/state';
import { genomeOf, makeInsect, stats } from './helpers';

function fighter(v: number, over: Partial<Fighter> = {}): Fighter {
  return {
    ...makeFighter(makeInsect({ inherited: stats(v), genome: genomeOf('scarabee', { cornes: ['courte', 'courte'] }) }), FAMILIES.scarabee),
    ...over,
  };
}

describe('combattants', () => {
  it('PV = 50 + endurance', () => {
    const f = makeFighter(makeInsect({ inherited: stats(40) }), FAMILIES.scarabee);
    expect(f.maxHp).toBe(90);
    expect(f.hp).toBe(90);
  });
  it('pas de talent pour un scarabée sans cornes', () => {
    const f = makeFighter(makeInsect({ genome: genomeOf('scarabee', { cornes: ['aucune', 'aucune'] }) }), FAMILIES.scarabee);
    expect(f.hasHorns).toBe(false);
    expect(availableActions(f)).not.toContain('talent');
  });
  it('talent pour une mante, puis recharge', () => {
    const m = makeFighter(makeInsect({ family: 'mante', genome: genomeOf('mante') }), FAMILIES.mante);
    expect(availableActions(m)).toContain('talent');
    expect(availableActions({ ...m, talentCooldown: 2 })).not.toContain('talent');
  });
});

describe('tours', () => {
  it('le fort bat le faible au moins 9 fois sur 10', () => {
    let wins = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const rng = new Rng(seed);
      let p = fighter(80);
      let e = fighter(30);
      let winner: string | null = null;
      for (let t = 0; t < 200 && !winner; t++) {
        const r = resolveTurn(p, e, 'attaquer', rng);
        p = r.player;
        e = r.enemy;
        winner = r.winner;
      }
      if (winner === 'player') wins++;
    }
    expect(wins / 300).toBeGreaterThanOrEqual(0.9);
  });
  it('esquiver n\'inflige aucun dégât', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = resolveTurn(fighter(50), fighter(50), 'esquiver', new Rng(seed));
      expect(r.enemy.hp).toBe(r.enemy.maxHp);
    }
  });
  it('le talent met 3 tours à revenir et le journal est en français', () => {
    const r = resolveTurn(fighter(50), fighter(50), 'talent', new Rng(1));
    expect(r.player.talentCooldown).toBe(3);
    expect(r.log.length).toBeGreaterThan(0);
    expect(() => resolveTurn(r.player, r.enemy, 'talent', new Rng(1))).toThrow();
  });
});

describe('applyFightResult', () => {
  it('défaite : santé −20 jamais sous 10, jamais de mort, mise perdue', () => {
    const s = newGame(1, 0);
    s.insects[0].needs.sante = 15;
    const after = applyFightResult(s, s.insects[0].id, false, 80, 50);
    expect(after.insects[0].needs.sante).toBe(10);
    expect(after.insects[0].alive).toBe(true);
    expect(after.money).toBe(450);
  });
  it('victoire : trophée, gain et mise doublée', () => {
    const s = newGame(1, 0);
    const after = applyFightResult(s, s.insects[0].id, true, 80, 50);
    expect(after.insects[0].trophies).toBe(1);
    expect(after.money).toBe(500 + 80 + 50);
  });
  it('mise plus grande que l\'argent refusée', () => {
    const s = newGame(1, 0);
    expect(() => applyFightResult(s, s.insects[0].id, true, 80, 600)).toThrow('Pas assez d\'argent');
  });
});
