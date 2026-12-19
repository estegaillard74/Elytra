import { describe, expect, it } from 'vitest';
import { breed } from '../../src/core/genetics';
import { advanceInsect, train } from '../../src/core/lifecycle';
import { damage, makeFighter } from '../../src/core/fight';
import { FAMILIES } from '../../src/core/families';
import { inheritPersonality, personalityFromId, personalityOf, PERSONALITY_IDS } from '../../src/core/personality';
import { Rng } from '../../src/core/rng';
import { makeInsect } from './helpers';

describe('caractère héréditaire', () => {
  it('le bébé a presque toujours le caractère d\'un parent', () => {
    const rng = new Rng(5);
    let fromParent = 0;
    for (let k = 0; k < 1000; k++) {
      const p = inheritPersonality('courageux', 'calme', rng);
      if (p === 'courageux' || p === 'calme') fromParent++;
    }
    // 90 % + la part des « nouveaux » qui retombent sur un parent
    expect(fromParent).toBeGreaterThan(880);
    expect(fromParent).toBeLessThan(990);
  });
  it('l\'œuf reçoit un caractère', () => {
    const mother = makeInsect({ sex: 'F', personality: 'glouton' });
    const father = makeInsect({ sex: 'M', personality: 'glouton' });
    const seen = new Set<string>();
    for (let k = 0; k < 50; k++) {
      const { egg } = breed(mother, father, { rng: new Rng(k), today: 0, mutationChance: 0, newId: () => 'x' });
      seen.add(egg.personality!);
    }
    expect(seen.has('glouton')).toBe(true);
  });
  it('une vieille sauvegarde reçoit toujours le même caractère', () => {
    expect(personalityFromId('i12')).toBe(personalityFromId('i12'));
    expect(PERSONALITY_IDS).toContain(personalityOf({ id: 'i7' }));
  });
});

describe('effets du caractère', () => {
  it('un glouton a faim plus vite, un paresseux moins vite', () => {
    const ctx = { offline: false, droppings: 0 };
    expect(advanceInsect(makeInsect({ personality: 'glouton' }), 1, ctx).needs.faim).toBeCloseTo(42.5);
    expect(advanceInsect(makeInsect({ personality: 'paresseux' }), 1, ctx).needs.faim).toBeCloseTo(56);
  });
  it('un calme perd moins de bien-être', () => {
    const ctx = { offline: false, droppings: 1 };
    const calm = advanceInsect(makeInsect({ personality: 'calme' }), 1, ctx).needs.bienEtre;
    const other = advanceInsect(makeInsect(), 1, ctx).needs.bienEtre;
    expect(80 - calm).toBeCloseTo((80 - other) * 0.7);
  });
  it('un joueur gagne au moins 2 à l\'entraînement', () => {
    for (let k = 0; k < 20; k++) {
      const t = train(makeInsect({ personality: 'joueur' }), 'force', 0, new Rng(k));
      expect(t.training.force).toBeGreaterThanOrEqual(2);
    }
  });
  it('un courageux frappe plus fort qu\'un peureux', () => {
    const brave = makeFighter(makeInsect({ personality: 'courageux' }), FAMILIES.scarabee);
    const shy = makeFighter(makeInsect({ personality: 'peureux' }), FAMILIES.scarabee);
    expect(damage(brave)).toBeGreaterThan(damage(shy));
  });
});
