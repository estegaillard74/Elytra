import { describe, expect, it } from 'vitest';
import { FAMILIES, speciesLocus } from '../../src/core/families';
import { makeFighter, resolveTurn, withStyle, type Fighter } from '../../src/core/fight';
import {
  applyTeamResult, arenaOf, canChallenge, championTeam, checkTeam, fightOpponents, finalTeam, hasBeaten, isOpen, LEAGUES,
  leagueWins, matchReward, raceOpponents, recordWin, WINS_FOR_CHAMPION,
} from '../../src/core/league';
import { Rng } from '../../src/core/rng';
import { deserialize, newGame, serialize } from '../../src/core/state';
import type { GameState } from '../../src/core/types';
import { makeInsect, stats } from './helpers';

const winAll = (s: GameState, league: number, n: number): GameState => {
  const names = [...raceOpponents(s, league).map((i) => i.name), ...fightOpponents(s, league).map((o) => o.insect.name)];
  return names.slice(0, n).reduce((x, name) => recordWin(x, 'fight', league, name), s);
};

describe('les ligues', () => {
  it('cinq ligues de plus en plus fortes, 3 courses et 3 combats chacune, espèces connues', () => {
    const s = newGame(3, 0);
    expect(LEAGUES).toHaveLength(5);
    let last = 0;
    LEAGUES.forEach((l, k) => {
      expect(raceOpponents(s, k)).toHaveLength(3);
      expect(fightOpponents(s, k)).toHaveLength(3);
      const team = championTeam(k);
      expect(team).toHaveLength(l.team);
      expect(team.at(-1)!.insect.name).toBe(l.champion.name);
      expect(l.champion.level).toBeGreaterThan(last);
      last = l.champion.level;
      expect(speciesLocus(FAMILIES[l.gift.family]).alleles.map((a) => a.id)).toContain(l.gift.species);
    });
    expect(championTeam(2)).toEqual(championTeam(2));
    const names = LEAGUES.flatMap((_, k) => [...raceOpponents(s, k), ...fightOpponents(s, k).map((o) => o.insect), ...championTeam(k).map((o) => o.insect)].map((i) => i.name));
    expect(new Set(names).size).toBe(names.length);
    expect(finalTeam().map((o) => o.insect.name)).toEqual(LEAGUES.map((l) => l.champion.name));
  });

  it('il faut 4 victoires pour défier le champion ; le battre ouvre la ligue suivante et donne deux œufs', () => {
    let s = newGame(3, 0);
    expect(isOpen(s, 0)).toBe(true);
    expect(isOpen(s, 1)).toBe(false);
    s = winAll(s, 0, WINS_FOR_CHAMPION - 1);
    expect(canChallenge(s, 0)).toBe(false);
    s = winAll(s, 0, WINS_FOR_CHAMPION);
    expect(leagueWins(s, 0)).toBe(WINS_FOR_CHAMPION);
    expect(canChallenge(s, 0)).toBe(true);
    expect(matchReward(s, 'champion', 0)).toBe(250);
    const n = s.insects.length;
    s = recordWin(s, 'champion', 0, 'Vieux Chêne');
    expect(isOpen(s, 1)).toBe(true);
    const eggs = s.insects.slice(n);
    expect(eggs.map((i) => [i.sex, i.ageDays, i.genome.espece[0]])).toEqual([['M', 0, 'cerfVolant'], ['F', 0, 'cerfVolant']]);
    // revanche : moins de pièces, pas de nouveaux œufs, pas de ligue en plus
    expect(matchReward(s, 'champion', 0)).toBe(63);
    const again = recordWin(s, 'champion', 0, 'Vieux Chêne');
    expect(again.insects).toHaveLength(s.insects.length);
    expect(arenaOf(again).champions).toBe(1);
  });

  it('une victoire répétée ne compte qu\'une fois', () => {
    const s = recordWin(recordWin(newGame(3, 0), 'race', 0, 'Brindille'), 'race', 0, 'Brindille');
    expect(leagueWins(s, 0)).toBe(1);
    expect(hasBeaten(s, 0, 'Brindille')).toBe(true);
  });

  it('le tournoi final s\'ouvre après les cinq champions et se garde dans la sauvegarde', () => {
    let s = newGame(3, 0);
    for (let k = 0; k < 5; k++) {
      expect(isOpen(s, 5)).toBe(false);
      s = recordWin(s, 'champion', k, LEAGUES[k].champion.name);
    }
    expect(isOpen(s, 5)).toBe(true);
    s = recordWin(s, 'final', 5, '');
    expect(arenaOf(deserialize(serialize(s))!)).toEqual({ wins: [], champions: 5, finals: 1 });
  });

  it('une vieille partie sans arène commence à la première ligue', () => {
    const s = deserialize(serialize(newGame(3, 0)))!;
    expect(arenaOf(s)).toEqual({ wins: [], champions: 0, finals: 0 });
  });
});

describe('les équipes', () => {
  const team = (...families: ('scarabee' | 'mante' | 'araignee')[]) => {
    const s = newGame(1, 0);
    s.insects = families.map((family) => makeInsect({ family }));
    return { s, ids: s.insects.map((i) => i.id) };
  };
  it('le bon nombre, sans doublon, et assez de familles', () => {
    const a = team('scarabee', 'scarabee', 'mante');
    expect(checkTeam(a.s, a.ids, { size: 3, families: 2 })).toEqual({ ok: true });
    expect(checkTeam(a.s, a.ids, { size: 3, families: 3 }).ok).toBe(false);
    expect(checkTeam(a.s, a.ids.slice(0, 2), { size: 3, families: 2 }).ok).toBe(false);
    expect(checkTeam(a.s, [a.ids[0], a.ids[0], a.ids[2]], { size: 3, families: 2 }).ok).toBe(false);
    a.s.insects[1].needs.sante = 10;
    expect(checkTeam(a.s, a.ids, { size: 3, families: 2 }).ok).toBe(false);
  });
  it('victoire : gain une fois, trophée pour chacun ; ceux qui sont tombés sont blessés', () => {
    const { s, ids } = team('scarabee', 'mante', 'araignee');
    const won = applyTeamResult(s, ids, [ids[0]], true, 1000);
    expect(won.money).toBe(s.money + 1000);
    expect(won.insects.map((i) => i.trophies)).toEqual([1, 1, 1]);
    expect(won.insects.map((i) => i.needs.sante)).toEqual([80, 100, 100]);
    const lost = applyTeamResult(s, ids, ids, false, 1000);
    expect(lost.money).toBe(s.money);
    expect(lost.insects.map((i) => i.trophies)).toEqual([0, 0, 0]);
  });
});

describe('le coup fort', () => {
  const fighter = (over: Partial<Fighter> = {}): Fighter => ({ ...makeFighter(makeInsect({ inherited: stats(50) }), FAMILIES.scarabee), ...over });
  const strongFoe = (seed: number) => ({ ...withStyle(fighter({ name: 'Foe' }), 'brutal', new Rng(seed)), strong: true });

  it('est toujours annoncé un tour avant', () => {
    const rng = new Rng(4);
    let p = fighter({ hp: 9999, maxHp: 9999 });
    let e = withStyle(fighter({ name: 'Foe', hp: 9999, maxHp: 9999 }), 'equilibre', rng);
    let seen = 0;
    for (let t = 0; t < 60; t++) {
      const announced = e.strong === true;
      const r = resolveTurn(p, e, 'defendre', rng);
      expect(r.log.includes('Foe lance son coup fort !')).toBe(announced);
      if (announced) seen++;
      p = r.player;
      e = r.enemy;
    }
    expect(seen).toBeGreaterThan(10);
  });
  it('esquiver l\'évite toujours et prépare une riposte qui touche à coup sûr', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const r = resolveTurn(fighter(), strongFoe(seed), 'esquiver', new Rng(seed));
      expect(r.player.hp).toBe(r.player.maxHp);
      expect(r.player.opening).toBe(true);
      const next = resolveTurn(r.player, { ...r.enemy, strong: false }, 'attaquer', new Rng(seed));
      expect(next.enemy.hp).toBeLessThan(r.enemy.hp);
      expect(next.player.opening).toBe(false);
    }
  });
  it('assommer ou entoiler l\'adversaire lui fait perdre son coup fort', () => {
    const r = resolveTurn(fighter(), { ...strongFoe(1), stunned: 1 }, 'defendre', new Rng(1));
    expect(r.player.hp).toBe(r.player.maxHp);
    expect(r.enemy.strong).toBe(false);
  });
});
