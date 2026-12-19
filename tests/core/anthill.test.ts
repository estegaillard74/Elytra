import { describe, expect, it } from 'vitest';
import {
  anthillTick, broodCap, buyAnthill, canDig, cancelTask, COLS, ENTRANCE, granaryCap, harvestAnthill, harvestable, housing,
  isDug, nudgeRole, orderDig, orderUpgrade, QUEEN_CELL, queenLevel, roleCounts, START_ANTS, type Anthill,
} from '../../src/core/anthill';
import { collectionBeauty } from '../../src/core/garden';
import { deserialize, newGame, serialize } from '../../src/core/state';
import { applyOffline, tickOnline } from '../../src/core/time';
import type { GameState } from '../../src/core/types';

function withAnthill(seed = 1): { s: GameState; a: () => Anthill } {
  const s0 = newGame(seed, 0);
  s0.money = 5000;
  const s = buyAnthill(s0);
  return { s, a: () => s.anthills![0] };
}

/** Première case de terre qu'on peut creuser à côté de `from`. */
function diggable(a: Anthill, from = QUEEN_CELL): number {
  for (const d of [COLS, -1, 1, -COLS]) {
    const i = from + d;
    if (a.grid[i]?.k === 'terre' && canDig(a, i).ok) return i;
  }
  return a.grid.findIndex((_, i) => canDig(a, i).ok && a.grid[i].k === 'terre');
}

describe('fourmilière : départ', () => {
  it('coûte 250 pièces et commence avec la reine, un couloir et 12 fourmis', () => {
    const { s, a } = withAnthill();
    expect(s.money).toBe(4750);
    expect(a().ants).toBe(START_ANTS);
    expect(a().grid[ENTRANCE].k).toBe('couloir');
    expect(a().grid[QUEEN_CELL]).toEqual({ k: 'reine', lvl: 1 });
    expect(a().grid.filter(isDug)).toHaveLength(2);
    expect(a().grid.some((c) => c.k === 'caillou')).toBe(true);
    expect(a().grid.some((c) => c.k === 'racine')).toBe(true);
    expect(() => buyAnthill(s)).toThrow('déjà');
  });
});

describe('creuser', () => {
  it('on ne creuse qu\'à côté d\'un couloir, jamais une racine', () => {
    const { a } = withAnthill();
    const far = COLS * 7 + 5;
    expect(canDig(a(), far).ok).toBe(false);
    const root = a().grid.findIndex((c) => c.k === 'racine');
    expect(canDig(a(), root)).toMatchObject({ ok: false });
  });
  it('les ouvrières creusent un couloir en un jour environ, la place pour loger grandit', () => {
    let { s, a } = withAnthill();
    const i = diggable(a());
    s = orderDig(s, a().id, i, 'couloir');
    const before = housing(s.anthills![0]);
    anthillTick(s, 0.5);
    expect(s.anthills![0].grid[i].k).toBe('terre');
    anthillTick(s, 0.75);
    expect(s.anthills![0].grid[i].k).toBe('couloir');
    expect(s.anthills![0].tasks).toHaveLength(0);
    expect(housing(s.anthills![0])).toBeGreaterThan(before);
  });
  it('un caillou prend trois fois plus de travail', () => {
    const { s, a } = withAnthill();
    const rock = a().grid.findIndex((c, i) => c.k === 'caillou' && i >= COLS);
    a().grid[rock - COLS] = { k: 'couloir' }; // on le relie pour le test
    const out = orderDig(s, a().id, rock, 'couloir');
    expect(out.anthills![0].tasks[0].work).toBe(3);
  });
  it('une seule salle de chaque sorte, qu\'on agrandit ensuite', () => {
    let { s, a } = withAnthill();
    const i = diggable(a());
    s = orderDig(s, a().id, i, 'nurserie');
    expect(() => orderDig(s, a().id, diggable(s.anthills![0]), 'nurserie')).toThrow('agrandis');
    anthillTick(s, 2);
    expect(s.anthills![0].grid[i]).toEqual({ k: 'nurserie', lvl: 1 });
    expect(broodCap(s.anthills![0])).toBe(12);
    s = orderUpgrade(s, a().id, i);
    anthillTick(s, 3);
    expect(s.anthills![0].grid[i].lvl).toBe(2);
  });
  it('on peut annuler un chantier', () => {
    let { s, a } = withAnthill();
    const i = diggable(a());
    s = orderDig(s, a().id, i, 'couloir');
    s = cancelTask(s, a().id, i);
    expect(s.anthills![0].tasks).toHaveLength(0);
  });
});

describe('le peuple', () => {
  it('la reine pond, les bébés grandissent, la colonie s\'agrandit jusqu\'à remplir la place', () => {
    const { s, a } = withAnthill();
    anthillTick(s, 6);
    expect(a().ants).toBeGreaterThan(START_ANTS);
    expect(a().ants).toBeLessThanOrEqual(housing(a()) + 1e-6);
  });
  it('les rôles suivent les curseurs ; pas de soldats sans caserne', () => {
    let { s, a } = withAnthill();
    expect(() => nudgeRole(s, a().id, 'soldats', 10)).toThrow('caserne');
    s = nudgeRole(s, a().id, 'eclaireuses', 10);
    expect(s.anthills![0].roles).toEqual({ ouvrieres: 70, soldats: 0, eclaireuses: 30 });
    const r = roleCounts(s.anthills![0]);
    expect(r.eclaireuses).toBeCloseTo(3.6);
    s.anthills![0].grid[diggable(s.anthills![0])] = { k: 'caserne', lvl: 1 };
    s = nudgeRole(s, a().id, 'soldats', 10);
    expect(s.anthills![0].roles.soldats).toBe(10);
  });
  it('sans nourriture, personne ne meurt', () => {
    const { s, a } = withAnthill();
    a().food = 0;
    a().roles = { ouvrieres: 100, soldats: 0, eclaireuses: 0 };
    a().ants = 50;
    anthillTick(s, 10);
    expect(a().ants).toBeGreaterThanOrEqual(50);
    expect(a().food).toBeGreaterThanOrEqual(0);
  });
  it('la reine prend des niveaux avec la population', () => {
    const { a } = withAnthill();
    expect(queenLevel(a())).toBe(1);
    a().ants = 120;
    expect(queenLevel(a())).toBe(6);
  });
  it('une grande colonie bien creusée rapporte plus qu\'une petite', () => {
    const small = withAnthill();
    const big = withAnthill();
    const b = big.a();
    b.ants = 200;
    b.grid = b.grid.map((c) => (c.k === 'terre' ? { k: 'couloir' } : c));
    b.grid[b.grid.findIndex((c) => c.k === 'couloir' && b.grid.indexOf(c) > COLS * 3)] = { k: 'grenier', lvl: 3 };
    anthillTick(small.s, 5);
    anthillTick(big.s, 5);
    expect(harvestable(b)).toBeGreaterThan(harvestable(small.a()) + 10);
  });
});

describe('grenier et récolte', () => {
  it('la récolte laisse aux fourmis leur réserve et donne des insectes morts', () => {
    let { s, a } = withAnthill();
    a().food = 10;
    s = harvestAnthill(s, a().id);
    expect(s.inventory.proie).toBe(9);
    expect(s.anthills![0].food).toBeCloseTo(1);
    expect(() => harvestAnthill(s, a().id)).toThrow('réserve');
  });
  it('le grenier a une limite', () => {
    const { s, a } = withAnthill();
    anthillTick(s, 30);
    expect(a().food).toBeLessThanOrEqual(granaryCap(a()));
  });
});

describe('avec le reste du jeu', () => {
  it('continue jeu fermé et pendant le jeu', () => {
    const { s } = withAnthill();
    const off = applyOffline(s, 3 * 3_600_000).state; // 6 jours
    expect(off.anthills![0].ants).toBeGreaterThan(START_ANTS);
    const on = tickOnline(s, 120_000 * 3, false);
    expect(on.anthills![0].ants).toBeGreaterThan(START_ANTS);
  });
  it('compte dans la beauté de la collection', () => {
    const base = newGame(1, 0);
    base.money = 1000;
    expect(collectionBeauty(buyAnthill(base))).toBeGreaterThan(collectionBeauty(base));
  });
  it('se sauvegarde', () => {
    const { s } = withAnthill();
    expect(deserialize(serialize(s))!.anthills).toEqual(s.anthills);
  });
  it('une ancienne fourmilière est reprise : niveau → peuple, stock → grenier', () => {
    const old = newGame(1, 0) as GameState;
    old.colonies = { fourmiliere: { level: 3, stock: 7 }, ruche: { level: 1, stock: 2 } };
    const s = deserialize(serialize(old))!;
    expect(s.colonies!.fourmiliere).toBeUndefined();
    expect(s.colonies!.ruche).toEqual({ level: 1, stock: 2 });
    const a = s.anthills![0];
    expect(a.species).toBe('noires');
    expect(a.ants).toBe(52);
    expect(a.food).toBe(12);
    expect(housing(a)).toBeGreaterThanOrEqual(52);
  });
});
