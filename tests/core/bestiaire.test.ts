import { describe, expect, it } from 'vitest';
import { doBreed } from '../../src/core/actions';
import { buyEnclosure } from '../../src/core/enclosure';
import { rollVendor, shopInsects, unlockedFamilies, insectValue } from '../../src/core/economy';
import { FAMILIES, FAMILY_IDS, speciesLocus } from '../../src/core/families';
import { canBreed, expressed, randomGenome, speciesName } from '../../src/core/genetics';
import { makeFighter, resolveTurn, startFight } from '../../src/core/fight';
import { feed } from '../../src/core/lifecycle';
import { Rng } from '../../src/core/rng';
import { deserialize, newGame, serialize } from '../../src/core/state';
import { dailyPowers } from '../../src/core/time';
import { genomeOf, makeInsect, stats } from './helpers';

const sp = (family: Parameters<typeof genomeOf>[0], id: string) => genomeOf(family, { espece: [id, id] });

describe('bestiaire', () => {
  it('5 familles et 48 espèces, chacune avec un nom, une rareté et un texte de pouvoir', () => {
    expect(FAMILY_IDS).toEqual(['scarabee', 'mante', 'araignee', 'scorpion', 'sauteur']);
    const all = FAMILY_IDS.flatMap((f) => speciesLocus(FAMILIES[f]).alleles);
    expect(all).toHaveLength(48);
    for (const s of all) {
      expect(s.rarity).toBeDefined();
      expect(s.powerText?.length).toBeGreaterThan(5);
    }
    expect(new Set(all.map((s) => s.label)).size).toBe(48);
  });
  it('l\'espèce impose ses versions : le Rhino a toujours une longue corne', () => {
    const g = { ...sp('scarabee', 'rhino'), cornes: ['aucune', 'aucune'] as [string, string] };
    expect(expressed(FAMILIES.scarabee, g).cornes.id).toBe('longue');
    expect(speciesName(FAMILIES.scarabee, g)).toBe('Rhino des souches');
  });
  it('pas de croisement entre deux espèces différentes, mais oui dans la même', () => {
    const a = makeInsect({ sex: 'M', genome: sp('scarabee', 'rhino') });
    const b = makeInsect({ sex: 'F', genome: sp('scarabee', 'rouleCrotte') });
    const c = makeInsect({ sex: 'F', genome: sp('scarabee', 'rhino') });
    expect(canBreed(a, b, 0)).toEqual({ ok: false, reason: 'Pas de la même espèce' });
    expect(canBreed(a, c, 0).ok).toBe(true);
  });
  it('le bébé garde l\'espèce de ses parents', () => {
    const s = newGame(3, 0);
    s.insects = [
      makeInsect({ id: 'p', sex: 'M', genome: sp('scarabee', 'cetoine') }),
      makeInsect({ id: 'q', sex: 'F', genome: sp('scarabee', 'cetoine') }),
    ];
    const out = doBreed(s, 'q', 'p');
    const egg = out.insects.find((i) => i.parents)!;
    expect(egg.genome.espece).toEqual(['cetoine', 'cetoine']);
  });
  it('randomGenome donne l\'espèce demandée, l\'espèce de base sinon', () => {
    expect(randomGenome(FAMILIES.mante, new Rng(1)).espece).toEqual(['pres', 'pres']);
    expect(randomGenome(FAMILIES.mante, new Rng(1), { species: 'orchidee' }).espece).toEqual(['orchidee', 'orchidee']);
  });
});

describe('déblocage et marché', () => {
  it('le terrarium amène araignées et scorpions, la serre les sauteurs', () => {
    let s = newGame(1, 0);
    s.money = 5000;
    expect(unlockedFamilies(s)).toEqual(['scarabee']);
    s = buyEnclosure(s);
    expect(unlockedFamilies(s)).toEqual(['scarabee', 'araignee', 'scorpion']);
    s = buyEnclosure(s);
    expect(unlockedFamilies(s)).toContain('sauteur');
    expect(shopInsects(s).map((o) => o.insect.family)).toContain('sauteur');
  });
  it('la boutique ne vend que des espèces communes, en couple de la même espèce', () => {
    const s = newGame(2, 0);
    s.mantisGiftDone = true;
    const offers = shopInsects(s);
    for (const o of offers) {
      const species = speciesLocus(FAMILIES[o.insect.family]).alleles.find((x) => x.id === o.insect.genome.espece[0])!;
      expect(species.rarity).toBe('commune');
    }
    expect(offers[0].insect.genome.espece).toEqual(offers[1].insect.genome.espece);
  });
  it('jamais de légendaire chez le vendeur, et des rares de temps en temps', () => {
    let rares = 0;
    for (let k = 0; k < 300; k++) {
      const s = newGame(k + 1, 0);
      for (const o of rollVendor(s, new Rng(k)).offers) {
        const species = speciesLocus(FAMILIES[o.insect.family]).alleles.find((x) => x.id === o.insect.genome.espece[0])!;
        expect(species.rarity).not.toBe('legendaire');
        if (species.rarity === 'rare') rares++;
      }
    }
    expect(rares).toBeGreaterThan(10);
    expect(rares).toBeLessThan(120);
  });
  it('une espèce rare vaut plus cher', () => {
    const base = makeInsect({ genome: sp('scarabee', 'commun') });
    const rare = makeInsect({ genome: sp('scarabee', 'bijou') });
    expect(insectValue(rare, FAMILIES.scarabee)).toBeGreaterThan(insectValue(base, FAMILIES.scarabee) + 150);
  });
});

describe('nourriture', () => {
  it('vers de farine pour mantes, araignées, scorpions ; salade pour les sauteurs', () => {
    for (const f of ['mante', 'araignee', 'scorpion'] as const) expect(() => feed(makeInsect({ family: f, genome: genomeOf(f) }), 'ver')).not.toThrow();
    expect(() => feed(makeInsect({ family: 'sauteur', genome: genomeOf('sauteur') }), 'salade')).not.toThrow();
    expect(() => feed(makeInsect(), 'ver')).toThrow();
  });
});

describe('pouvoirs', () => {
  it('le roule-crotte mange les crottes de son enclos', () => {
    const s = newGame(1, 0);
    s.insects = [makeInsect({ genome: sp('scarabee', 'rouleCrotte') })];
    s.droppings = [{ id: 'd1', x: 0, y: 0 }, { id: 'd2', x: 0, y: 0 }, { id: 'd3', x: 0, y: 0 }];
    dailyPowers(s, s.insects, new Rng(1));
    expect(s.droppings).toHaveLength(1);
  });
  it('la toile de l\'épeire attrape des mouches (3 au plus)', () => {
    const s = newGame(1, 0);
    s.foods = [];
    s.insects = [makeInsect({ family: 'araignee', genome: sp('araignee', 'epeire') })];
    for (let k = 0; k < 6; k++) dailyPowers(s, s.insects, new Rng(k));
    expect(s.foods.filter((f) => f.food === 'mouche')).toHaveLength(3);
  });
  it('la tisseuse dorée rapporte de la soie d\'or chaque jour', () => {
    const s = newGame(1, 0);
    s.insects = [makeInsect({ family: 'araignee', genome: sp('araignee', 'tisseuse') })];
    const before = s.money;
    dailyPowers(s, s.insects, new Rng(1));
    expect(s.money).toBe(before + 25);
  });
  it('la toile fait perdre un tour à l\'adversaire', () => {
    const spider = makeFighter(makeInsect({ family: 'araignee', inherited: stats(80), genome: sp('araignee', 'epeire') }), FAMILIES.araignee);
    const foe = makeFighter(makeInsect({ inherited: stats(40), genome: sp('scarabee', 'commun') }), FAMILIES.scarabee);
    let caught = false;
    for (let seed = 1; seed < 30 && !caught; seed++) {
      const r = resolveTurn(spider, foe, 'talent', new Rng(seed));
      caught = (r.enemy.stunned ?? 0) > 0;
    }
    expect(caught).toBe(true);
  });
  it('le dard empoisonne pendant 3 tours', () => {
    const sc = makeFighter(makeInsect({ family: 'scorpion', inherited: stats(90), genome: sp('scorpion', 'pierres') }), FAMILIES.scorpion);
    const foe = makeFighter(makeInsect({ inherited: stats(20), genome: sp('scarabee', 'commun') }), FAMILIES.scarabee);
    let poisoned = 0;
    for (let seed = 1; seed < 30 && !poisoned; seed++) {
      const r = resolveTurn(sc, foe, 'talent', new Rng(seed));
      poisoned = r.enemy.poison ?? 0;
    }
    expect(poisoned).toBe(2);
  });
  it('la peur : l\'adversaire perd son premier tour', () => {
    const m = makeFighter(makeInsect({ family: 'mante', genome: sp('mante', 'ocelles') }), FAMILIES.mante);
    const foe = makeFighter(makeInsect({ genome: sp('scarabee', 'commun') }), FAMILIES.scarabee);
    const start = startFight(m, foe);
    expect(start.enemy.stunned).toBe(1);
    const r = resolveTurn(start.player, start.enemy, 'esquiver', new Rng(1));
    expect(r.player.hp).toBe(r.player.maxHp);
    expect(r.enemy.stunned).toBe(0);
  });
  it('un scarabée à mandibules a la charge, même sans corne', () => {
    const f = makeFighter(makeInsect({ genome: sp('scarabee', 'cerfVolant') }), FAMILIES.scarabee);
    expect(f.talent).toBe('charge');
  });
  it('la luciole vit la nuit', async () => {
    const { isNocturnal } = await import('../../src/core/daynight');
    expect(isNocturnal(makeInsect({ genome: sp('scarabee', 'lanterne') }))).toBe(true);
    expect(isNocturnal(makeInsect({ genome: sp('scarabee', 'commun') }))).toBe(false);
  });
});

describe('ancienne sauvegarde', () => {
  it('chaque insecte reçoit l\'espèce de base, les grillons deviennent des vers', () => {
    const s = newGame(1, 0);
    for (const i of s.insects) delete (i.genome as Record<string, unknown>).espece;
    (s.inventory as Record<string, number>).grillon = 4;
    (s.mutationChance as Record<string, number>) = { scarabee: 0.1, mante: 0.05 };
    (s.codex.seen as Record<string, unknown>) = { scarabee: { species: ['Cornu trident'], alleles: ['cornes:triple'] }, mante: { species: [], alleles: [] } };
    const out = deserialize(serialize(s))!;
    expect(out.insects[0].genome.espece).toEqual(['commun', 'commun']);
    expect(out.inventory.ver).toBe(4);
    expect(out.inventory.grillon).toBeUndefined();
    expect(out.mutationChance.araignee).toBe(0.05);
    expect(out.codex.seen.scarabee.species).toEqual(['Scarabée commun']);
    expect(out.codex.seen.scarabee.alleles).toEqual(['cornes:triple']);
    expect(out.codex.seen.sauteur).toEqual({ species: [], alleles: [] });
  });
});
