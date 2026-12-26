import { describe, expect, it } from 'vitest';
import { bearer, bookOf, cardLevel, CARDS, drawCards, equip, fillCards, freeCards, levelCap, MAX_LEVEL, offerCards, ownedCards, STARTERS, takeCard } from '../../src/core/cards';
import { LEAGUES, recordWin } from '../../src/core/league';
import { Rng } from '../../src/core/rng';
import { deserialize, newGame, serialize } from '../../src/core/state';
import type { CardId, GameState } from '../../src/core/types';

describe('les cartes de combat', () => {
  it('42 cartes différentes, dans trois familles, avec un texte court', () => {
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(42);
    expect(new Set(CARDS.map((c) => c.name)).size).toBe(42);
    for (const slot of ['d', 't', 'a']) expect(CARDS.filter((c) => c.slot === slot).length).toBeGreaterThan(12);
    for (const c of CARDS) expect(c.text.length, c.name).toBeLessThan(40);
  });

  it('une nouvelle partie a six cartes, dont deux déjà posées', () => {
    const s = newGame(1, 0);
    expect(ownedCards(s).map((c) => c.id).sort()).toEqual([...STARTERS].sort());
    expect(bearer(s, 'furie')?.id).toBe(s.insects[0].id);
    expect(freeCards(s, 't').map((c) => c.id)).toEqual(['contre']);
  });

  it('une carte n\'est portée que par un insecte : la donner à un autre échange les deux', () => {
    let s = newGame(1, 0);
    const [a, b] = s.insects.map((i) => i.id);
    s = equip(s, b, 't', 'contre');
    s = equip(s, b, 't', 'furie');
    expect(s.insects.map((i) => i.cards?.t)).toEqual(['contre', 'furie']);
    s = equip(s, b, 't', null);
    expect(s.insects[1].cards?.t).toBeUndefined();
    expect(() => equip(s, a, 'a', 'rage')).toThrow(); // pas encore gagnée
  });

  it('« Remplir » met les cartes libres dans les places vides, sans rien retirer', () => {
    const s = newGame(1, 0);
    const out = fillCards(s, s.insects.map((i) => i.id));
    expect(out.insects[0].cards?.t).toBe('furie');
    expect(out.insects.flatMap((i) => Object.values(i.cards ?? {}))).toHaveLength(6);
  });

  it('après une victoire : trois cartes au choix, gardées si on ferme le jeu ; une fois par jour pour une revanche', () => {
    let s = offerCards(newGame(1, 0), 0, true);
    const { pending } = bookOf(s);
    expect(new Set(pending).size).toBe(3);
    expect(deserialize(serialize(s))!.cards!.pending).toEqual(pending);
    const other = CARDS.find((c) => !pending!.includes(c.id))!.id;
    expect(() => takeCard(s, other)).toThrow();
    const had = cardLevel(s, pending![0]);
    s = takeCard(s, pending![0]);
    expect(cardLevel(s, pending![0])).toBe(had + 1);
    expect(bookOf(s).pending).toBeUndefined();
    s = offerCards(s, 0, false);
    s = takeCard(s, bookOf(s).pending![0]);
    expect(bookOf(offerCards(s, 0, false)).pending).toBeUndefined();
    expect(bookOf(offerCards({ ...s, day: s.day + 1 }, 0, false)).pending).toHaveLength(3);
  });

  it('on peut finir la collection : toutes les cartes à trois étoiles, puis plus rien à proposer', () => {
    const rng = new Rng(4);
    const levels: Partial<Record<CardId, number>> = {};
    for (let k = 0; k < 42 * MAX_LEVEL; k++) {
      const [id] = drawCards(levels, 4, rng);
      levels[id] = (levels[id] ?? 0) + 1;
    }
    expect(CARDS.every((c) => levels[c.id] === MAX_LEVEL)).toBe(true);
    expect(drawCards(levels, 4, rng)).toEqual([]);
    for (let l = 0; l < 5; l++) for (const id of drawCards({}, l, rng)) expect(CARDS.find((c) => c.id === id)!.tier).toBeLessThanOrEqual(l);
    expect([0, 1, 3].map(levelCap)).toEqual([1, 2, 3]);
  });

  it('une partie d\'avant les cartes en reçoit selon ses victoires', () => {
    const old = (n: number): GameState => {
      let s = newGame(3, 0);
      for (let k = 0; k < n; k++) s = recordWin(s, 'champion', k, LEAGUES[k].champion.name);
      const raw = JSON.parse(serialize(s));
      delete raw.cards;
      for (const i of raw.insects) delete i.cards;
      return deserialize(JSON.stringify(raw))!;
    };
    expect(ownedCards(old(0))).toHaveLength(6);
    expect(ownedCards(old(4)).length).toBeGreaterThan(12);
  });
});
