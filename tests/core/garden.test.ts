import { describe, expect, it } from 'vitest';
import { affinity, affinityTick, friendsOf, hasFriendNearby } from '../../src/core/affinity';
import { buryDead, doBreed } from '../../src/core/actions';
import { buyEnclosure, moveInsect } from '../../src/core/enclosure';
import { canExplore, finishExpedition, startExpedition } from '../../src/core/expedition';
import {
  buyColony, coloniesTick, collectionBeauty, emptyBox, harvest, upgradeColony, visitorsTick,
} from '../../src/core/garden';
import { canCompete } from '../../src/core/league';
import { Rng } from '../../src/core/rng';
import { newGame } from '../../src/core/state';
import { applyOffline, tickOnline } from '../../src/core/time';

describe('affinités', () => {
  it('deux insectes du même enclos deviennent amis en quelques jours', () => {
    const s = newGame(1, 0);
    const [a, b] = s.insects;
    affinityTick(s, 7);
    expect(affinity(s, a.id, b.id)).toBe(56);
    expect(friendsOf(s, a)[0].insect.id).toBe(b.id);
    expect(hasFriendNearby(s, a)).toBe(true);
  });
  it('séparés, ils ne progressent plus et ne s\'encouragent plus', () => {
    let s = newGame(1, 0);
    s.money = 1000;
    s = buyEnclosure(s);
    affinityTick(s, 7);
    s = moveInsect(s, s.insects[0].id, s.enclosures[1].id);
    affinityTick(s, 7);
    expect(affinity(s, s.insects[0].id, s.insects[1].id)).toBe(56);
    expect(hasFriendNearby(s, s.insects[0])).toBe(false);
  });
  it('les bébés de parents inséparables héritent de +3', () => {
    const base = newGame(4, 0);
    const [m, f] = [base.insects.find((i) => i.sex === 'M')!, base.insects.find((i) => i.sex === 'F')!];
    const plain = doBreed(base, f.id, m.id);
    const close = structuredClone(base);
    affinityTick(close, 20);
    const loved = doBreed(close, f.id, m.id);
    const egg = (st: typeof base) => st.insects[st.insects.length - 1];
    expect(egg(loved).inherited.force - egg(plain).inherited.force).toBe(3);
  });
});

describe('colonies', () => {
  it('construire, produire, récolter, améliorer', () => {
    let s = newGame(1, 0);
    s.money = 2000;
    s = buyColony(s, 'ruche');
    expect(s.money).toBe(1700);
    coloniesTick(s, 2);
    expect(s.colonies!.ruche!.stock).toBe(4);
    s = harvest(s, 'ruche');
    expect(s.inventory.miel).toBe(4);
    s = upgradeColony(s, 'ruche');
    expect(s.colonies!.ruche!.level).toBe(2);
    coloniesTick(s, 100);
    expect(s.colonies!.ruche!.stock).toBe(14);
  });
  it('la production continue jeu fermé', () => {
    let s = newGame(1, 0);
    s.money = 1000;
    s = buyColony(s, 'ruche');
    s = applyOffline(s, 3_600_000).state; // 1 h = 2 jours
    expect(s.colonies!.ruche!.stock).toBeCloseTo(4);
  });
});

describe('trophées et visiteurs', () => {
  it('un insecte mort entre dans la salle des trophées avec sa fiche', () => {
    const s = newGame(1, 0);
    s.insects[0].alive = false;
    s.insects[0].trophies = 3;
    const out = buryDead(s);
    expect(out.trophyRoom).toHaveLength(1);
    expect(out.trophyRoom![0]).toMatchObject({ name: s.insects[0].name, wins: 3 });
  });
  it('des visiteurs remplissent la tirelire chaque jour', () => {
    let s = newGame(1, 0);
    const b = collectionBeauty(s);
    expect(b).toBeGreaterThan(0);
    visitorsTick(s, 2, new Rng(3));
    expect(s.visits!.box).toBeGreaterThan(0);
    expect(s.visits!.log).toHaveLength(2);
    const money = s.money;
    s = emptyBox(s);
    expect(s.money).toBeGreaterThan(money);
    expect(() => emptyBox(s)).toThrow('vide');
  });
  it('les visiteurs passent aussi pendant le jeu', () => {
    const s = tickOnline(newGame(1, 0), 120_000 * 2, false);
    expect(s.visits?.log.length).toBe(2);
  });
});

describe('expéditions', () => {
  it('partir, être absent, rentrer avec un butin', () => {
    let s = newGame(1, 0);
    const id = s.insects[0].id;
    s = startExpedition(s, id, 'prairie', 1000);
    expect(canCompete(s, id).ok).toBe(false);
    expect(canExplore(s, s.insects[0], 2000).ok).toBe(false);
    expect(() => finishExpedition(s, id, 1000 + 29 * 60_000, new Rng(1))).toThrow('Pas encore');
    const money = s.money;
    const r = finishExpedition(s, id, 1000 + 30 * 60_000, new Rng(1));
    expect(r.state.money).toBeGreaterThan(money);
    expect(r.state.insects[0].awayUntilMs).toBeUndefined();
    expect(r.state.expeditions).toHaveLength(0);
    expect(r.loot.text).toContain('rentre');
  });
  it('absent, il ne meurt pas et ne mange pas', () => {
    let s = newGame(1, 0);
    const id = s.insects[0].id;
    s.insects[0].needs = { faim: 5, bienEtre: 5, sante: 5 };
    s = startExpedition({ ...s, insects: s.insects.map((i) => ({ ...i, needs: { faim: 80, bienEtre: 80, sante: 100 } })) }, id, 'montagne', 0);
    s.insects[0].needs = { faim: 1, bienEtre: 1, sante: 1 };
    s = tickOnline(s, 120_000 * 3, false);
    expect(s.insects[0].alive).toBe(true);
  });
  it('parfois un œuf sauvage', () => {
    let eggs = 0;
    // les œufs sont rares (6 % en montagne)
    for (let k = 0; k < 300; k++) {
      let s = newGame(k + 1, 0);
      s = startExpedition(s, s.insects[0].id, 'montagne', 0);
      if (finishExpedition(s, s.insects[0].id, 4 * 3_600_000, new Rng(k)).loot.eggId) eggs++;
    }
    expect(eggs).toBeGreaterThan(2);
  });
});
