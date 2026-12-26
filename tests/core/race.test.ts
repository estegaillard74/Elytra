import { describe, expect, it } from 'vitest';
import { applyRaceResult, entryFee, LEAGUES, raceField, racePrize, startRace } from '../../src/core/league';
import { FAMILIES } from '../../src/core/families';
import { effectiveStats } from '../../src/core/lifecycle';
import { makeRacer, Race, RACE_TALENTS, raceRivals, raceTrack } from '../../src/core/race';
import { drawRaceCards, equipRace, offerRaceCards, raceBookOf, raceCardLevel, RACE_CARDS, raceHandOf, takeRaceCard } from '../../src/core/raceCards';
import { Rng } from '../../src/core/rng';
import { loadGame, newGame, saveGame } from '../../src/core/state';
import type { RaceHand, RaceTalentId } from '../../src/core/types';
import { MemoryStorage } from './memoryStorage';

const s = newGame(5, 0);
const ALL: RaceHand = { d: 'fusee', p: 'gourmand', a: 'souffle' };

/** Une course automatique : un insecte de ce niveau, avec ce talent. */
function run(level: number, seed: number, opts: { league?: number; n?: number; talent?: RaceTalentId; skill?: number; hand?: RaceHand } = {}): Race {
  const { league = 0, n = 0, talent = 'collier', skill, hand = ALL } = opts;
  const spec = makeRacer(s.insects[0], hand, { fusee: 1, gourmand: 1, souffle: 1 }, { skill });
  spec.talent = talent;
  spec.punch = spec.long = 1;
  for (const k of ['force', 'vitesse', 'endurance', 'agilite'] as const) spec.stats[k] = level + 5;
  const race = new Race(raceTrack(league, n), [spec, ...raceRivals(s, league, n)], new Rng(seed), true);
  for (let k = 0; k < 4000 && !race.over; k++) race.step(1 / 30);
  return race;
}
const wins = (count: number, f: (seed: number) => Race) => Array.from({ length: count }, (_, k) => f(k + 1)).filter((r) => r.me.place === 1).length / count;

describe('pistes', () => {
  it('sont toujours les mêmes pour une course donnée, et chaque ligue montre les trois lieux', () => {
    expect(raceTrack(2, 1).items).toEqual(raceTrack(2, 1).items);
    for (let l = 0; l < LEAGUES.length; l++) expect(new Set([0, 1, 2].map((n) => raceTrack(l, n).theme.id)).size).toBe(3);
  });

  it('tous les obstacles sont entre le départ et l\'arrivée', () => {
    for (let l = 0; l < LEAGUES.length; l++) {
      for (let n = 0; n < 3; n++) {
        const t = raceTrack(l, n);
        expect(t.items.length).toBeGreaterThan(60);
        expect(t.items.every((o) => o.d > 200 && o.d < t.length)).toBe(true);
      }
    }
  });
});

describe('course', () => {
  it('oppose quatre adversaires aux noms différents, celui du jour en premier', () => {
    for (let l = 0; l < LEAGUES.length; l++) {
      for (let n = 0; n < 3; n++) {
        const names = raceField(s, l, n).map((i) => i.name);
        expect(new Set(names).size).toBe(4);
      }
    }
  });

  it('arrive toujours au bout, en moins d\'une minute', () => {
    for (let l = 0; l < LEAGUES.length; l++) {
      const r = run(50, 3, { league: l, n: l % 3 });
      expect(r.over).toBe(true);
      expect(r.time).toBeLessThan(60);
      expect([...r.runners].map((x) => x.place).sort()).toEqual([1, 2, 3, 4, 5]);
    }
  });

  it('un insecte plus fort gagne plus souvent', () => {
    const at = (level: number) => wins(14, (k) => run(level, k, { league: 1, n: 1 }));
    expect(at(65)).toBeGreaterThan(at(35) + 0.5);
  });

  it('à qualités égales, chaque talent gagne souvent, dans toutes les ligues', () => {
    for (const talent of Object.keys(RACE_TALENTS) as RaceTalentId[]) {
      const w = wins(20, (k) => {
        const [league, n] = [k % LEAGUES.length, k % 3];
        const foe = effectiveStats(raceField(s, league, n)[0], FAMILIES[raceField(s, league, n)[0].family]);
        return run(Object.values(foe).reduce((a, b) => a + b) / 4, k, { league, n, talent });
      });
      expect(w, talent).toBeGreaterThan(0.35);
    }
  }, 30_000);

  it('on peut diriger, mais pas sortir de la piste', () => {
    const r = new Race(raceTrack(0, 0), [makeRacer(s.insects[0], {}, {}), ...raceRivals(s, 0, 0)], new Rng(1), false);
    expect(r.steer(9999)).toBeLessThan(140);
    while (!r.started) r.step(1 / 30);
    const before = r.me.u;
    for (let k = 0; k < 20; k++) r.step(1 / 30);
    expect(r.me.u).toBeGreaterThan(before + 20);
  });

  it('toucher juste avant « Partez ! » donne un départ parfait', () => {
    const start = (tapAt: number) => {
      const r = new Race(raceTrack(0, 0), [makeRacer(s.insects[0], {}, {}), ...raceRivals(s, 0, 0)], new Rng(1), false);
      while (!r.started) {
        if (r.countdown < tapAt && r.countdown > tapAt - 0.04) r.tapStart();
        r.step(1 / 30);
      }
      return r.me.boost > 0;
    };
    expect(start(0.3)).toBe(true);
    expect(start(1.5)).toBe(false);
  });

  it('le talent attend que la jauge soit pleine', () => {
    const r = new Race(raceTrack(0, 0), [makeRacer(s.insects[0], {}, {}), ...raceRivals(s, 0, 0)], new Rng(1), false);
    while (!r.started) r.step(1 / 30);
    expect(r.cast(r.me)).toBe(false);
    r.me.gauge = 1;
    expect(r.cast(r.me)).toBe(true);
    expect(r.me.gauge).toBe(0);
  });
});

describe('inscription', () => {
  it('plus elle est chère, plus le podium rapporte ; sans inscription, seul le premier gagne', () => {
    const fees = [undefined, 'petite', 'moyenne', 'grosse'] as const;
    const prize = (place: number) => fees.map((e) => racePrize(place, 100, entryFee(e, 100)));
    expect(prize(1)).toEqual([100, 140, 180, 220]);
    expect(prize(2)).toEqual([0, 20, 40, 60]);
    expect(prize(3)).toEqual([0, 10, 20, 30]);
    expect(prize(4)).toEqual([0, 0, 0, 0]);
  });

  it('se paie au départ, si on a assez de pièces', () => {
    const id = s.insects[0].id;
    const after = startRace(s, id, 30);
    expect(after.money).toBe(s.money - 30);
    expect(after.insects[0].lastMatchDay).toBe(Math.floor(s.day));
    expect(() => startRace({ ...s, money: 10 }, id, 30)).toThrow('Pas assez');
  });

  it('une deuxième place rend l\'inscription sans donner de trophée', () => {
    const id = s.insects[0].id;
    const after = applyRaceResult(s, id, false, racePrize(2, 100, 40));
    expect(after.money).toBe(s.money + 40);
    expect(after.insects[0].trophies).toBe(s.insects[0].trophies);
  });
});

describe('cartes de course', () => {
  it('une nouvelle partie en a quatre, déjà portées', () => {
    expect(Object.keys(raceBookOf(s).levels)).toHaveLength(4);
    expect(raceHandOf(s, s.insects[0].id)).toEqual({ d: 'fusee', p: 'gourmand', a: 'souffle' });
  });

  it('une victoire en propose trois, on en garde une', () => {
    const won = offerRaceCards(s, 0, true);
    const offered = raceBookOf(won).pending!;
    expect(new Set(offered).size).toBe(3);
    const after = takeRaceCard(won, offered[0]);
    expect(raceCardLevel(after, offered[0])).toBe(raceCardLevel(s, offered[0]) + 1);
    expect(raceBookOf(after).pending).toBeUndefined();
    expect(() => takeRaceCard(after, offered[1])).toThrow();
  });

  it('un adversaire déjà battu n\'en donne qu\'une par jour', () => {
    const one = offerRaceCards(s, 0, false);
    const taken = takeRaceCard(one, raceBookOf(one).pending![0]);
    expect(offerRaceCards(taken, 0, false)).toBe(taken);
    expect(raceBookOf(offerRaceCards(taken, 0, true)).pending).toHaveLength(3);
  });

  it('on ne porte que celles qu\'on a, au bon endroit', () => {
    const id = s.insects[0].id;
    expect(raceHandOf(equipRace(s, id, 'd', 'crampons'), id).d).toBe('crampons');
    expect(raceHandOf(equipRace(s, id, 'd', null), id).d).toBeUndefined();
    expect(() => equipRace(s, id, 'd', 'bourru')).toThrow();
    expect(() => equipRace(s, id, 'p', 'fusee')).toThrow();
  });

  it('plus aucune à proposer quand elles sont toutes au maximum', () => {
    expect(drawRaceCards(Object.fromEntries(RACE_CARDS.map((c) => [c.id, 3])), 4, new Rng(1))).toEqual([]);
  });

  it('une ancienne partie reçoit des cartes selon ses courses gagnées', () => {
    const storage = new MemoryStorage();
    const old = structuredClone(newGame(8, 0));
    delete old.raceCards;
    old.arena = { champions: 1, finals: 0, wins: raceField(old, 0, 0).slice(0, 3).map((i) => `${LEAGUES[0].id}:${i.name}`) };
    saveGame(old, storage);
    const back = loadGame(storage)!;
    const total = Object.values(raceBookOf(back).levels).reduce((a, b) => a + b!, 0);
    expect(total).toBe(4 + 3);
  });
});
