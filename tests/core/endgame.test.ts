import { describe, expect, it } from 'vitest';
import { doBreed, doTrain } from '../../src/core/actions';
import { newEnclosure } from '../../src/core/enclosure';
import { salePrice, vendorRarity } from '../../src/core/economy';
import { finishExpedition, startLegend } from '../../src/core/expedition';
import { FAMILIES } from '../../src/core/families';
import { availableActions, makeFighter, resolveTurn, withStyle } from '../../src/core/fight';
import { expressed, speciesOf } from '../../src/core/genetics';
import { applyEndless, arenaOf, ENDLESS, endlessFoe, endlessOpen, LEAGUES, matchReward } from '../../src/core/league';
import { clueKnown, LEGEND_MINUTES, legendFound, LEGENDS, legendSpecies, matchesLegend } from '../../src/core/legends';
import { deliver, fitsOrder, ORDER_COUNT, orderPay, rollOrder, skipOrder } from '../../src/core/orders';
import { Rng } from '../../src/core/rng';
import { deserialize, newGame, serialize } from '../../src/core/state';
import { knownTechniques, teach, TECHNIQUES } from '../../src/core/techniques';
import { tickOnline, DAY_MS } from '../../src/core/time';
import { drillScore } from '../../src/core/training';
import type { GameState, Insect } from '../../src/core/types';
import { genomeOf, makeInsect, stats } from './helpers';

const champion = (n: number, finals = 0): GameState => ({ ...newGame(3, 0), arena: { wins: [], champions: n, finals } });
const pretender = (k: number, extra: Partial<Insect> = {}): Insect =>
  makeInsect({ family: LEGENDS[k].family, genome: genomeOf(LEGENDS[k].family, Object.fromEntries(LEGENDS[k].needs.map(([l, a]) => [l, [a, a]]))), ...extra });

describe('les légendaires', () => {
  it('un par famille, dans l\'ordre des ligues, avec deux caractères rares qu\'on peut montrer', () => {
    expect(LEGENDS).toHaveLength(LEAGUES.length);
    expect(new Set(LEGENDS.map((l) => l.family)).size).toBe(5);
    LEGENDS.forEach((l, k) => {
      expect(legendSpecies(l).rarity).toBe('legendaire');
      const shown = expressed(FAMILIES[l.family], pretender(k).genome);
      for (const [locus, allele] of l.needs) expect(shown[locus]).toMatchObject({ id: allele, mutant: true });
      expect(matchesLegend(l, pretender(k))).toBe(true);
      expect(matchesLegend(l, makeInsect({ family: l.family }))).toBe(false);
    });
  });

  it('il faut l\'indice et les deux caractères ; 4 h plus tard, l\'œuf légendaire', () => {
    LEGENDS.forEach((l, k) => {
      const me = pretender(k, { inherited: stats(70) });
      const locked = { ...champion(k), insects: [me] };
      expect(clueKnown(locked, k)).toBe(false);
      expect(() => startLegend(locked, me.id, 0)).toThrow(/indice/);
      const s = { ...champion(k + 1), insects: [me, makeInsect({ id: 'autre', family: l.family })] };
      expect(() => startLegend(s, 'autre', 0)).toThrow(/caractères/);
      const gone = startLegend(s, me.id, 0);
      const end = LEGEND_MINUTES * 60_000;
      expect(() => finishExpedition(gone, me.id, end - 1, new Rng(1))).toThrow();
      const { state, loot } = finishExpedition(gone, me.id, end, new Rng(1));
      const egg = state.insects.find((i) => i.id === loot.eggId)!;
      expect(speciesOf(FAMILIES[l.family], egg.genome).id).toBe(l.species);
      expect(egg.ageDays).toBe(0);
      expect(Math.min(...Object.values(egg.inherited))).toBeGreaterThanOrEqual(65);
      // il compte au carnet quand il éclot
      expect(legendFound(state, l)).toBe(false);
      expect(legendFound(tickOnline(state, DAY_MS * 1.1, false), l)).toBe(true);
    });
  });

  it('le deuxième œuf est de l\'autre sexe : on peut faire un couple', () => {
    const me = pretender(0);
    let s: GameState = { ...champion(1), insects: [me] };
    const eggs: Insect[] = [];
    for (let k = 0; k < 2; k++) {
      s.insects.find((i) => i.id === me.id)!.needs.sante = 100;
      const r = finishExpedition(startLegend(s, me.id, 0), me.id, 1e9, new Rng(k + 5));
      s = r.state;
      eggs.push(s.insects.find((i) => i.id === r.loot.eggId)!);
    }
    expect(eggs[0].sex).not.toBe(eggs[1].sex);
    for (const e of s.insects) e.ageDays = 10;
    const [f, m] = eggs[0].sex === 'F' ? eggs : [eggs[1], eggs[0]];
    expect(doBreed(s, f.id, m.id).births).toBeGreaterThan(0);
  });
});

describe('le dressage', () => {
  it('bien joué 3 points, moyen 2, raté 1', () => {
    expect([1, 0.75, 0.6, 0.4, 0.2, 0].map(drillScore)).toEqual([3, 3, 2, 2, 1, 1]);
    const me = makeInsect();
    const s = { ...newGame(3, 0), insects: [me] };
    for (const score of [1, 2, 3] as const) expect(doTrain(s, me.id, 'force', score).insects[0].training.force).toBe(score);
  });

  it('l\'entraînement rapide donne 1 ou 2 points', () => {
    const me = makeInsect();
    const gains = new Set(Array.from({ length: 40 }, (_, k) => doTrain({ ...newGame(3, 0), rngState: k + 1, insects: [me] }, me.id, 'force').insects[0].training.force));
    expect([...gains].sort()).toEqual([1, 2]);
  });
});

describe('les techniques des champions', () => {
  it('une par champion battu, à apprendre pendant la séance du jour', () => {
    expect(TECHNIQUES).toHaveLength(LEAGUES.length);
    const me = makeInsect();
    const s = { ...champion(1), insects: [me] };
    expect(knownTechniques(s).map((t) => t.id)).toEqual(['carapace']);
    expect(() => teach(s, me.id, 'fil')).toThrow();
    const after = teach(s, me.id, 'carapace');
    expect(after.insects[0].technique).toBe('carapace');
    expect(() => doTrain(after, me.id, 'force')).toThrow();
    expect(deserialize(serialize(after))!.insects[0].technique).toBe('carapace');
  });

  const duel = (technique: Insect['technique'], strong = true) => {
    const p = { ...makeFighter(makeInsect({ technique }), FAMILIES.scarabee), hp: 40 };
    const e = { ...withStyle(makeFighter(makeInsect(), FAMILIES.scarabee), 'brutal', new Rng(1)), strong };
    return { p, e, r: resolveTurn(p, e, 'technique', new Rng(2)) };
  };

  it('chacune fait son effet, une seule fois par combat', () => {
    for (const t of TECHNIQUES) {
      const { p, r } = duel(t.id);
      expect(availableActions(p)).toContain('technique');
      expect(availableActions(r.player)).not.toContain('technique');
    }
    expect(duel('fil').r.player.hp).toBe(40);
    expect(duel('fil').r.enemy.strong).toBe(false);
    expect(duel('contre').r.player).toMatchObject({ hp: 40, opening: true });
    const shell = duel('carapace', false);
    expect(shell.r.player.hp).toBeGreaterThan(40);
    const blades = duel('lames', false);
    expect(blades.r.log.filter((l) => l.startsWith('Test touche')).length).toBeGreaterThanOrEqual(2);
    expect(duel('venin').r.enemy.poison).toBe(3);
  });
});

describe('les commandes de clients', () => {
  it('trois commandes, sans limite de temps ; la place libre se remplit le lendemain', () => {
    let s = tickOnline(newGame(3, 0), 250, false);
    expect(s.orders).toHaveLength(ORDER_COUNT);
    expect(new Set(s.orders!.map((o) => o.client)).size).toBe(ORDER_COUNT);
    expect(s.orders!.every((o) => o.family === 'scarabee' && o.needs.length === 2 && o.needs[0][0] !== o.needs[1][0])).toBe(true);
    const kept = s.orders!.slice(1).map((o) => o.id);
    s = skipOrder(s, s.orders![0].id);
    s = tickOnline(s, 250, false);
    expect(s.orders).toHaveLength(ORDER_COUNT - 1);
    s = tickOnline(s, DAY_MS, false);
    expect(s.orders).toHaveLength(ORDER_COUNT);
    expect(s.orders!.slice(0, 2).map((o) => o.id)).toEqual(kept);
  });

  it('livrer : l\'insecte part et paie plus que la vente', () => {
    const s = tickOnline(newGame(3, 0), 250, false);
    const o = s.orders![0];
    const good = makeInsect({ genome: genomeOf('scarabee', Object.fromEntries(o.needs.map(([l, a]) => [l, [a, a]]))) });
    s.insects.push(good);
    expect(fitsOrder(o, good)).toBe(true);
    expect(fitsOrder(o, { ...good, ageDays: 1 })).toBe(false);
    expect(orderPay(o, good)).toBeGreaterThan(salePrice(good));
    const after = deliver(s, o.id, good.id);
    expect(after.money).toBe(s.money + orderPay(o, good));
    expect(after.insects.some((i) => i.id === good.id)).toBe(false);
    expect(after.ordersDone).toBe(1);
    expect(() => deliver(s, s.orders![1].id, 'inconnu')).toThrow();
  });
});

it('le vendeur apporte plus d\'espèces rares après chaque champion', () => {
  const rare = (champions: number) => vendorRarity({ ...newGame(1, 0), arena: { wins: [], champions, finals: 0 } }).find(([r]) => r === 'rare')![1];
  expect(rare(0)).toBeCloseTo(0.06);
  expect(rare(5)).toBeCloseTo(0.26);
});

it('une commande est toujours possible, pour les cinq familles', () => {
  const s = newGame(4, 0);
  s.mantisGiftDone = true;
  s.enclosures = (['bocal', 'terrarium', 'serre'] as const).map((k, i) => newEnclosure(`e${i}`, k));
  const rng = new Rng(8);
  const families = new Set<string>();
  for (let k = 0; k < 500; k++) {
    const o = rollOrder(s, rng);
    families.add(o.family);
    expect(new Set(o.needs.map(([l]) => l)).size).toBe(2);
  }
  expect(families.size).toBe(5);
});

it('un adversaire déjà battu rapporte quatre fois moins', () => {
  const s = { ...newGame(1, 0), arena: { wins: ['terrarium:Zigzag'], champions: 1, finals: 0 } };
  expect(matchReward(s, 'race', 1, 'Zigzag')).toBe(15);
  expect(matchReward(s, 'race', 1, 'Flèche')).toBe(60);
});

describe('le tournoi sans fin', () => {
  it('ouvert après le tournoi final, de plus en plus dur, garde le record', () => {
    expect(endlessOpen(champion(5))).toBe(false);
    const s = champion(5, 1);
    expect(endlessOpen(s)).toBe(true);
    const power = (n: number) => Object.values(endlessFoe(n, 9).insect.inherited).reduce((a, b) => a + b, 0) * endlessFoe(n, 9).hp;
    expect(power(10)).toBeGreaterThan(power(0));
    expect(power(30)).toBeGreaterThan(power(10));
    expect(endlessFoe(4, 9)).toEqual(endlessFoe(4, 9));
    const ids = [s.insects[0].id];
    const after = applyEndless(s, ids, 6);
    expect(after.money).toBe(s.money + 6 * ENDLESS.reward);
    expect(arenaOf(after).best).toBe(6);
    expect(after.insects[0].trophies).toBe(1);
    const worse = applyEndless(after, ids, 3);
    expect(arenaOf(worse).best).toBe(6);
    expect(worse.insects[0].trophies).toBe(1);
  });
});
