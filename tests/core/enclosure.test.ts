import { describe, expect, it } from 'vitest';
import { doBreed, eatNearbyFood, placeFood } from '../../src/core/actions';
import {
  buyEnclosure, buyEquipment, comfort, comfortRate, humidity, install, moveInsect, newEnclosure, setHeat, uninstall,
} from '../../src/core/enclosure';
import { deserialize, newGame, serialize } from '../../src/core/state';
import { tickOnline } from '../../src/core/time';
import { makeInsect } from './helpers';

describe('aménagement', () => {
  it('un bocal neuf : terre, 22 °C, 50 % d\'humidité, confort moyen', () => {
    const e = newEnclosure('e0', 'bocal');
    expect(humidity(e)).toBe(50);
    const c = comfort(e, 'scarabee');
    expect(c).toBeGreaterThan(20);
    expect(c).toBeLessThan(70);
  });
  it('un enclos idéal pour scarabées dépasse 90', () => {
    const e = { ...newEnclosure('e0', 'bocal'), substrat: 'terreau', plants: ['fougere', 'champignon'], decor: ['souche', 'ecorce'] };
    expect(comfort(e, 'scarabee')).toBeGreaterThanOrEqual(90);
    expect(comfort(e, 'mante')).toBeLessThan(60);
  });
  it('acheter, installer, retirer, régler la chaleur', () => {
    let s = newGame(1, 0);
    s = install(s, 'e0', 'terreau');
    expect(s.money).toBe(470);
    expect(s.enclosures[0].substrat).toBe('terreau');
    s = install(s, 'e0', 'fougere');
    expect(() => install(s, 'e0', 'fougere')).toThrow('Déjà installé');
    s = uninstall(s, 'e0', 'fougere');
    expect(s.enclosures[0].plants).toEqual([]);
    expect(() => setHeat(s, 'e0', 28)).toThrow('lampe');
    s = buyEquipment(s, 'e0', 'lamp');
    s = setHeat(s, 'e0', 50);
    expect(s.enclosures[0].heat).toBe(34);
  });
  it('confort : de ×1,3 (nul) à ×0,6 (parfait)', () => {
    expect(comfortRate(0)).toBeCloseTo(1.3);
    expect(comfortRate(100)).toBeCloseTo(0.6);
  });
});

describe('plusieurs enclos', () => {
  it('on achète un terrarium et on y déménage un insecte', () => {
    let s = newGame(1, 0);
    s.money = 1000;
    s = buyEnclosure(s);
    expect(s.enclosures).toHaveLength(2);
    const id = s.enclosures[1].id;
    s = moveInsect(s, s.insects[0].id, id);
    expect(s.insects[0].enclosureId).toBe(id);
  });
  it('un insecte ne mange que dans son enclos', () => {
    let s = newGame(1, 0);
    s.money = 1000;
    s.foods = [];
    s = buyEnclosure(s);
    const other = s.enclosures[1].id;
    s.insects = [makeInsect({ needs: { faim: 10, bienEtre: 80, sante: 100 } })];
    s.inventory.pomme = 1;
    s = placeFood(s, 'pomme', 100, 400, other);
    expect(eatNearbyFood(s).foods).toHaveLength(1);
    s = moveInsect(s, s.insects[0].id, other);
    expect(eatNearbyFood(s).foods).toHaveLength(0);
  });
  it('les déchets tombent dans l\'enclos de chaque adulte', () => {
    let s = newGame(1, 0);
    s.money = 1000;
    s = buyEnclosure(s);
    s = moveInsect(s, s.insects[0].id, s.enclosures[1].id);
    s.droppings = [];
    s = tickOnline(s, 120_000 * 8, false);
    expect(new Set(s.droppings.map((d) => d.enclosureId))).toEqual(new Set(['e0', s.enclosures[1].id]));
  });
  it('dans un enclos très confortable, des jumeaux arrivent parfois', () => {
    let twins = 0;
    for (let seed = 1; seed < 60; seed++) {
      const s = newGame(seed, 0);
      s.enclosures[0] = { ...s.enclosures[0], substrat: 'terreau', plants: ['fougere', 'champignon'], decor: ['souche', 'ecorce'] };
      const [m, f] = [s.insects.find((i) => i.sex === 'M')!, s.insects.find((i) => i.sex === 'F')!];
      if (doBreed(s, f.id, m.id).insects.length === 4) twins++;
    }
    expect(twins).toBeGreaterThan(2);
    expect(twins).toBeLessThan(30);
  });
});

describe('vieille sauvegarde', () => {
  it('reçoit un bocal (avec sa branche) et des caractères', () => {
    const s = newGame(3, 0) as unknown as Record<string, unknown>;
    delete s.enclosures;
    (s.inventory as Record<string, number>).branche = 1;
    for (const i of s.insects as Record<string, unknown>[]) delete i.personality;
    const back = deserialize(serialize(s as never))!;
    expect(back.enclosures[0].decor).toEqual(['branche']);
    expect(back.inventory.branche).toBeUndefined();
    expect(back.insects.every((i) => i.personality)).toBe(true);
  });
});
