import { describe, expect, it } from 'vitest';
import { buy, claimGift, insectValue, salePrice, mantisGift, reveal, rollVendor, sell, shopInsects, SHOP_ITEMS } from '../../src/core/economy';
import { FAMILIES } from '../../src/core/families';
import { Rng } from '../../src/core/rng';
import { newGame } from '../../src/core/state';
import { tickOnline, DAY_MS } from '../../src/core/time';
import { STAT_KEYS } from '../../src/core/types';
import { genomeOf, makeInsect } from './helpers';

describe('vendeur de passage', () => {
  it('3 offres, ~50 % mystère dont ~8 % exceptionnels, vraiment plus forts', () => {
    let offers = 0, mystery = 0, exceptional = 0;
    for (let seed = 1; seed <= 2000; seed++) {
      const s = newGame(seed, 0);
      const v = rollVendor(s, new Rng(seed * 7919));
      expect(v.offers).toHaveLength(3);
      for (const o of v.offers) {
        offers++;
        const base = FAMILIES[o.insect.family].baseStats;
        if (o.mystery) {
          mystery++;
          expect(o.insect.statsHidden).toBe(true);
          expect(o.price).toBe(Math.round(insectValue(o.insect, FAMILIES[o.insect.family]) * 0.6));
        } else {
          expect(o.insect.statsHidden).toBe(false);
        }
        if (o.insect.exceptional) {
          exceptional++;
          expect(o.mystery).toBe(true);
          for (const k of STAT_KEYS) expect(o.insect.inherited[k]).toBeGreaterThanOrEqual(Math.min(100, base[k] + 25));
        } else {
          for (const k of STAT_KEYS) expect(o.insect.inherited[k]).toBeLessThanOrEqual(base[k] + 5);
        }
      }
    }
    expect(mystery / offers).toBeGreaterThan(0.45);
    expect(mystery / offers).toBeLessThan(0.55);
    expect(exceptional / mystery).toBeGreaterThan(0.05);
    expect(exceptional / mystery).toBeLessThan(0.11);
  });
  it('passe chaque jour avec tickOnline', () => {
    let s = newGame(1, 0);
    s = tickOnline(s, 1000, false);
    expect(s.vendor?.offers).toHaveLength(3);
    const first = s.vendor?.offers[0].id;
    s = tickOnline(s, DAY_MS, false);
    expect(s.vendor?.offers[0].id).not.toBe(first);
  });
});

describe('boutique', () => {
  it('prix fixés', () => {
    expect(SHOP_ITEMS.pomme.price).toBe(5);
    expect(SHOP_ITEMS.loupe.price).toBe(80);
    expect(SHOP_ITEMS.microscope.price).toBe(300);
  });
  it('2 scarabées communs visibles à 120, les mantes après le cadeau', () => {
    const s = newGame(1, 0);
    const offers = shopInsects(s);
    expect(offers).toHaveLength(2);
    expect(offers.every((o) => o.price === 120 && !o.insect.statsHidden && o.insect.family === 'scarabee')).toBe(true);
    expect(shopInsects({ ...s, mantisGiftDone: true }).filter((o) => o.insect.family === 'mante').map((o) => o.price)).toEqual([150, 150]);
  });
  it('acheter retire l\'argent et range l\'objet', () => {
    const s = buy(newGame(1, 0), 'pomme');
    expect(s.money).toBe(495);
    expect(s.inventory.pomme).toBe(1);
    expect(buy(newGame(1, 0), 'loupe').loupe).toBe(true);
  });
  it('pas assez d\'argent', () => {
    expect(() => buy({ ...newGame(1, 0), money: 3 }, 'pomme')).toThrow('Pas assez d\'argent');
  });
  it('microscope après 3 naissances', () => {
    expect(() => buy(newGame(1, 0), 'microscope')).toThrow('Le microscope se débloque après 3 naissances');
    expect(buy({ ...newGame(1, 0), births: 3 }, 'microscope').microscope).toBe(true);
  });
  it('un insecte de la boutique rejoint l\'habitat avec un nouvel identifiant', () => {
    const s = newGame(1, 0);
    const after = buy(s, shopInsects(s)[0]);
    expect(after.insects).toHaveLength(3);
    expect(after.money).toBe(380);
    expect(new Set(after.insects.map((i) => i.id)).size).toBe(3);
  });
  it('une offre du vendeur ne se vend qu\'une fois', () => {
    let s = tickOnline(newGame(1, 0), 1000, false);
    s = { ...s, money: 100000 };
    const offer = s.vendor!.offers[0];
    s = buy(s, offer);
    expect(s.insects.some((i) => i.id === offer.insect.id)).toBe(true);
    expect(() => buy(s, offer)).toThrow('Déjà vendu');
  });
});

describe('loupe et vente', () => {
  it('révéler exige la loupe puis coûte 15', () => {
    const s = newGame(1, 0);
    s.insects[0].statsHidden = true;
    const id = s.insects[0].id;
    expect(() => reveal(s, id)).toThrow();
    const after = reveal({ ...s, loupe: true }, id);
    expect(after.money).toBe(485);
    expect(after.insects[0].statsHidden).toBe(false);
  });
  it('l\'observation révèle après 3 jours', () => {
    let s = newGame(1, 0);
    s.insects[0].statsHidden = true;
    s = tickOnline(s, DAY_MS * 2, false);
    expect(s.insects[0].statsHidden).toBe(true);
    s = tickOnline(s, DAY_MS * 1.01, false);
    expect(s.insects[0].statsHidden).toBe(false);
  });
  it('valeur : 40 + stats/2 + 50 par gène mutant visible + 20 par trophée', () => {
    const plain = makeInsect({ genome: genomeOf('scarabee', { cornes: ['aucune', 'aucune'] }) });
    expect(insectValue(plain, FAMILIES.scarabee)).toBe(40 + 80);
    const gold = makeInsect({ trophies: 2, genome: genomeOf('scarabee', { couleur: ['or', 'or'], cornes: ['aucune', 'aucune'] }) });
    expect(insectValue(gold, FAMILIES.scarabee)).toBe(40 + 80 + 50 + 40);
  });
  it('vendre ajoute exactement la valeur', () => {
    const s = newGame(1, 0);
    const i = s.insects[0];
    const after = sell(s, i.id);
    expect(after.money).toBe(500 + salePrice(i));
    // vendre rapporte bien moins que la valeur : racheter pour revendre ne fait rien gagner
    expect(salePrice(i)).toBeLessThan(insectValue(i, FAMILIES.scarabee) * 0.6);
    expect(after.insects).toHaveLength(1);
  });
});

describe('cadeau de mantes', () => {
  it('un couple, une seule fois, à récupérer', () => {
    const s = mantisGift(newGame(1, 0), new Rng(3));
    expect(s.mantisGiftDone).toBe(true);
    expect(s.vendor?.gift?.map((i) => i.sex).sort()).toEqual(['F', 'M']);
    const again = mantisGift(s, new Rng(4));
    expect(again.vendor?.gift).toEqual(s.vendor?.gift);
    const claimed = claimGift(s);
    expect(claimed.insects.filter((i) => i.family === 'mante')).toHaveLength(2);
    expect(claimed.vendor?.gift).toBeUndefined();
  });
  it('le cadeau reste quand le vendeur change', () => {
    let s = mantisGift(tickOnline(newGame(1, 0), 1000, false), new Rng(3));
    s = tickOnline(s, DAY_MS * 2, false);
    expect(s.vendor?.gift).toHaveLength(2);
  });
});

describe('revente sans abus', () => {
  it('on ne vend pas un insecte aux statistiques cachées', () => {
    const s = newGame(1, 0);
    s.insects[0].statsHidden = true;
    expect(() => sell(s, s.insects[0].id)).toThrow('Révèle ses statistiques avant de le vendre');
  });
  it('on ne vend ni œuf ni larve', () => {
    const s = newGame(1, 0);
    s.insects[0].ageDays = 0.2;
    expect(() => sell(s, s.insects[0].id)).toThrow('Trop jeune pour être vendu');
    s.insects[0].ageDays = 2;
    expect(() => sell(s, s.insects[0].id)).toThrow('Trop jeune pour être vendu');
  });
});
