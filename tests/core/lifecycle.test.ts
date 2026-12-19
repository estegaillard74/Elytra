import { describe, expect, it } from 'vitest';
import { FAMILIES } from '../../src/core/families';
import { advanceInsect, effectiveStats, feed, stage, train } from '../../src/core/lifecycle';
import { Rng } from '../../src/core/rng';
import { genomeOf, makeInsect } from './helpers';

const beetle = FAMILIES.scarabee;
const online = { offline: false, droppings: 0 };

describe('stage', () => {
  it('œuf, larve puis adulte à 3 jours', () => {
    expect(stage(makeInsect({ ageDays: 0.5 }), beetle)).toBe('oeuf');
    expect(stage(makeInsect({ ageDays: 2 }), beetle)).toBe('larve');
    expect(stage(makeInsect({ ageDays: 3 }), beetle)).toBe('adulte');
  });
  it('deux fois plus lent pour une espèce rare', () => {
    const rare = makeInsect({ ageDays: 4, genome: genomeOf('scarabee', { cornes: ['triple', 'triple'] }) });
    expect(stage(rare, beetle)).toBe('larve');
  });
});

describe('effectiveStats', () => {
  it('ajoute entraînement et bonus des versions exprimées, borné à 100', () => {
    const i = makeInsect({
      inherited: { force: 95, vitesse: 40, endurance: 40, agilite: 40 },
      training: { force: 3, vitesse: 2, endurance: 0, agilite: 0 },
      genome: genomeOf('scarabee', { cornes: ['longue', 'longue'] }),
    });
    expect(effectiveStats(i, beetle)).toEqual({ force: 100, vitesse: 42, endurance: 40, agilite: 40 });
  });
});

describe('advanceInsect', () => {
  it('la faim baisse de 30 par jour', () => {
    expect(advanceInsect(makeInsect(), 1, online).needs.faim).toBe(50);
  });
  it('bocal propre et insecte nourri : le bien-être remonte de 10 par jour', () => {
    expect(advanceInsect(makeInsect({ needs: { faim: 100, bienEtre: 50, sante: 100 } }), 1, online).needs.bienEtre).toBe(60);
  });
  it('affamé : le bien-être baisse de 10 par jour', () => {
    expect(advanceInsect(makeInsect({ needs: { faim: 30, bienEtre: 50, sante: 100 } }), 1, online).needs.bienEtre).toBe(40);
  });
  it('chaque déchet enlève 2 de bien-être en plus par jour', () => {
    expect(advanceInsect(makeInsect({ needs: { faim: 100, bienEtre: 50, sante: 100 } }), 1, { offline: false, droppings: 2 }).needs.bienEtre).toBe(36);
  });
  it('meurt de faim en jeu', () => {
    const i = makeInsect({ needs: { faim: 10, bienEtre: 80, sante: 100 } });
    expect(advanceInsect(i, 10, online).alive).toBe(false);
  });
  it('ne meurt jamais hors ligne et garde ses jauges à 40 au moins', () => {
    const i = makeInsect({ needs: { faim: 10, bienEtre: 10, sante: 10 } });
    const after = advanceInsect(i, 10, { offline: true, droppings: 3 });
    expect(after.alive).toBe(true);
    expect(after.needs.faim).toBeGreaterThanOrEqual(40);
    expect(after.needs.bienEtre).toBeGreaterThanOrEqual(40);
    expect(after.needs.sante).toBeGreaterThanOrEqual(40);
  });
  it('hors ligne, l\'âge ne dépasse jamais 118 jours', () => {
    const after = advanceInsect(makeInsect({ ageDays: 117 }), 5, { offline: true, droppings: 0 });
    expect(after.ageDays).toBe(118);
    expect(after.alive).toBe(true);
  });
  it('meurt de vieillesse à 120 jours en jeu', () => {
    expect(advanceInsect(makeInsect({ ageDays: 119.5 }), 1, online).alive).toBe(false);
  });
  it('un œuf ne réclame rien', () => {
    const egg = makeInsect({ ageDays: 0, needs: { faim: 100, bienEtre: 100, sante: 100 } });
    expect(advanceInsect(egg, 0.5, online).needs.faim).toBe(100);
  });
  it('ne modifie pas l\'insecte d\'origine', () => {
    const i = makeInsect();
    advanceInsect(i, 1, online);
    expect(i.needs.faim).toBe(80);
  });
});

describe('feed', () => {
  it('pomme : faim +25 pour un scarabée', () => {
    expect(feed(makeInsect({ needs: { faim: 10, bienEtre: 50, sante: 50 } }), 'pomme').needs.faim).toBe(35);
  });
  it('sève : bien-être +20', () => {
    expect(feed(makeInsect({ needs: { faim: 10, bienEtre: 30, sante: 50 } }), 'seve').needs.bienEtre).toBe(50);
  });
  it('refuse la nourriture d\'une autre famille', () => {
    expect(() => feed(makeInsect(), 'grillon')).toThrow('Il ne mange pas ça');
  });
  it('vitamine : santé +10 et accélère un peu la larve', () => {
    const larve = makeInsect({ ageDays: 2, needs: { faim: 50, bienEtre: 50, sante: 50 } });
    const after = feed(larve, 'vitamine');
    expect(after.needs.sante).toBe(60);
    expect(after.ageDays).toBe(2.5);
    expect(feed(makeInsect({ ageDays: 2.8 }), 'vitamine').ageDays).toBe(3);
  });
});

describe('train', () => {
  it('ajoute 1 à 3, une fois par jour', () => {
    const i = train(makeInsect(), 'force', 5, new Rng(1));
    expect(i.training.force).toBeGreaterThanOrEqual(1);
    expect(i.training.force).toBeLessThanOrEqual(3);
    expect(() => train(i, 'vitesse', 5, new Rng(1))).toThrow();
    expect(() => train(i, 'vitesse', 6, new Rng(1))).not.toThrow();
  });
  it('plafond de +20 et adultes seulement', () => {
    const tired = makeInsect({ training: { force: 20, vitesse: 0, endurance: 0, agilite: 0 } });
    expect(() => train(tired, 'force', 5, new Rng(1))).toThrow();
    expect(() => train(makeInsect({ ageDays: 1 }), 'force', 5, new Rng(1))).toThrow();
  });
});
