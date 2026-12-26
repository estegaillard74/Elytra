import { describe, expect, it } from 'vitest';
import {
  buryDead, cleanDropping, doBreed, pickUpFood, doBuy, doClaimGift, doSell, doTrain, eatNearbyFood, feedInsect, placeFood, rename, rescueIfStuck,
} from '../../src/core/actions';
import { shopInsects } from '../../src/core/economy';
import { newGame } from '../../src/core/state';
import { DAY_MS, applyOffline, tickOnline } from '../../src/core/time';
import type { GameState } from '../../src/core/types';

function couple(): { s: GameState; m: string; f: string } {
  const s = newGame(5, 0);
  const f = s.insects.find((i) => i.sex === 'F')!.id;
  const m = s.insects.find((i) => i.sex === 'M')!.id;
  return { s, m, f };
}

describe('nourriture et propreté', () => {
  it('poser une pomme consomme le stock', () => {
    const s = { ...newGame(1, 0), inventory: { pomme: 1 } };
    const after = placeFood(s, 'pomme', 100, 400);
    expect(after.inventory.pomme).toBe(0);
    expect(after.foods).toHaveLength(3);
    expect(() => placeFood(after, 'pomme', 100, 400)).toThrow('Plus de pomme');
  });
  it('un insecte affamé mange une nourriture de sa famille', () => {
    const s = newGame(1, 0);
    s.insects[0].needs.faim = 30;
    const after = eatNearbyFood(s);
    expect(after.insects[0].needs.faim).toBe(55);
    expect(after.foods).toHaveLength(1);
  });
  it('un insecte rassasié ne mange pas', () => {
    expect(eatNearbyFood(newGame(1, 0)).foods).toHaveLength(2);
  });
  it('vitamine donnée à la main', () => {
    const s = { ...newGame(1, 0), inventory: { vitamine: 1 } };
    s.insects[0].needs.sante = 50;
    const after = feedInsect(s, s.insects[0].id, 'vitamine');
    expect(after.insects[0].needs.sante).toBe(60);
    expect(after.inventory.vitamine).toBe(0);
  });
  it('nettoyer un déchet rend 3 de bien-être à chaque insecte', () => {
    const s = tickOnline(newGame(1, 0), DAY_MS * 4, false);
    s.insects[0].needs.bienEtre = 50;
    const after = cleanDropping(s, s.droppings[0].id);
    expect(after.droppings).toHaveLength(s.droppings.length - 1);
    expect(after.insects[0].needs.bienEtre).toBe(53);
  });
});

describe('croisement et éclosion', () => {
  it('un seul œuf, une naissance comptée, femelle au repos', () => {
    const { s, m, f } = couple();
    const after = doBreed(s, f, m);
    expect(after.births).toBe(1);
    expect(after.insects).toHaveLength(3);
    expect(after.insects.filter((i) => i.ageDays === 0)).toHaveLength(1);
    expect(() => doBreed(after, f, m)).toThrow('La femelle se repose');
  });
  it('la première éclosion de scarabée amène le cadeau de mantes, une fois', () => {
    const { s, m, f } = couple();
    let after = tickOnline(doBreed(s, f, m), DAY_MS * 1.2, false);
    const baby = after.insects.find((i) => i.parents)!;
    expect(baby.name).not.toBe('Œuf');
    expect(after.mantisGiftDone).toBe(true);
    expect(after.vendor?.gift).toHaveLength(2);
    expect(after.codex.seen.scarabee.species.length).toBeGreaterThan(0);
    after = doClaimGift(after);
    expect(after.codex.seen.mante.species.length).toBeGreaterThan(0);
  });
  it('éclosion aussi hors ligne', () => {
    const { s, m, f } = couple();
    const { state } = applyOffline(doBreed(s, f, m), 1_800_000 * 2);
    expect(state.mantisGiftDone).toBe(true);
  });
});

describe('divers', () => {
  it('entraîner une fois par jour', () => {
    const s = newGame(1, 0);
    const after = doTrain(s, s.insects[0].id, 'force');
    expect(after.insects[0].training.force).toBeGreaterThan(0);
    expect(() => doTrain(after, s.insects[0].id, 'force')).toThrow();
  });
  it('renommer : 1 à 16 caractères', () => {
    const s = newGame(1, 0);
    expect(rename(s, s.insects[0].id, '  Hercule ').insects[0].name).toBe('Hercule');
    expect(() => rename(s, s.insects[0].id, '')).toThrow();
    expect(() => rename(s, s.insects[0].id, 'x'.repeat(17))).toThrow();
  });
  it('enterrer les morts dans le carnet des ancêtres', () => {
    const s = newGame(1, 0);
    s.insects[0].alive = false;
    const after = buryDead(s);
    expect(after.insects.every((i) => i.alive)).toBe(true);
    expect(after.codex.ancestors).toHaveLength(1);
  });
  it('acheter enregistre l\'espèce dans le carnet', () => {
    const s = newGame(1, 0);
    s.codex.seen.scarabee.species = [];
    expect(doBuy(s, shopInsects(s)[0]).codex.seen.scarabee.species.length).toBe(1);
  });
});

describe('jamais bloqué', () => {
  it('vendre le dernier insecte sans argent → un couple offert', () => {
    let s = { ...newGame(1, 0), money: 0 };
    s = doSell(s, s.insects[0].id);
    s = doSell(s, s.insects[0].id);
    const alive = s.insects.filter((i) => i.alive);
    expect(new Set(alive.map((i) => i.sex))).toEqual(new Set(['M', 'F']));
  });
  it('pas de cadeau si on peut encore se débrouiller', () => {
    const s = newGame(1, 0);
    expect(rescueIfStuck(s)).toBe(s);
  });
});

describe('ramasser la nourriture posée', () => {
  it('remet l\'aliment dans la réserve et le retire de l\'enclos', () => {
    const s = newGame(5, 0);
    const food = s.foods[0];
    const before = s.inventory[food.food] ?? 0;
    const after = pickUpFood(s, food.id);
    expect(after.foods.find((f) => f.id === food.id)).toBeUndefined();
    expect(after.inventory[food.food]).toBe(before + 1);
  });

  it('un aliment déjà mangé ne change rien', () => {
    const s = newGame(5, 0);
    expect(pickUpFood(s, 'inconnu')).toEqual(s);
  });
});
