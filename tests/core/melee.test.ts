import { describe, expect, it } from 'vitest';
import { CARDS, fillCards } from '../../src/core/cards';
import { applyTeamResult, championFight, endlessWave, finalFight, LEAGUES, leagueFights, rivalSpec } from '../../src/core/league';
import { inDanger, makeSpec, Melee, playOut, WINDUP, type FighterSpec } from '../../src/core/melee';
import { Rng } from '../../src/core/rng';
import { newGame } from '../../src/core/state';
import type { FamilyId, Hand, Insect, TechniqueId } from '../../src/core/types';
import { genomeOf, makeInsect, stats } from './helpers';

const LEVELS = Object.fromEntries(CARDS.map((c) => [c.id, 2]));
const bug = (family: FamilyId, level: number, extra: Partial<Insect> = {}) => makeInsect({ family, inherited: stats(level), genome: genomeOf(family, family === 'scarabee' ? { espece: ['rhino', 'rhino'] } : {}), ...extra });
const spec = (family: FamilyId, level: number, cards: Hand = {}, extra: Partial<Insect> = {}): FighterSpec => makeSpec(bug(family, level, { cards, ...extra }), LEVELS);
const foe = (family: FamilyId, level: number): FighterSpec => makeSpec(bug(family, level), {}, { style: 'equilibre' });
const game = (mine: FighterSpec[], foes: FighterSpec[], seed = 1, auto = true) => new Melee({ mine, waves: [foes], rng: new Rng(seed), auto });
const rate = (n: number, play: (seed: number) => Melee) => Array.from({ length: n }, (_, k) => playOut(play(k + 1))).filter((m) => m.over === 'gagne').length / n;

describe('la mêlée', () => {
  it('même graine, même combat ; il finit toujours', () => {
    const play = () => playOut(game([spec('mante', 50), spec('scarabee', 50)], [foe('scorpion', 50), foe('sauteur', 50)], 7));
    const a = play();
    const b = play();
    expect(a.over).not.toBeNull();
    expect([a.over, a.time, a.units.map((u) => u.hp)]).toEqual([b.over, b.time, b.units.map((u) => u.hp)]);
  });

  it('le fort bat le faible, et les cartes aident vraiment', () => {
    expect(rate(40, (k) => game([spec('mante', 80)], [foe('mante', 40)], k))).toBeGreaterThan(0.95);
    const team = (cards: boolean) => [spec('mante', 60, cards ? { d: 'carapace', a: 'serie' } : {}), spec('scarabee', 60, cards ? { t: 'furie', a: 'rage' } : {})];
    const foes = () => [foe('mante', 68), foe('scarabee', 68)];
    expect(rate(60, (k) => game(team(true), foes(), k))).toBeGreaterThan(rate(60, (k) => game(team(false), foes(), k)) + 0.2);
  });

  it('une carte ajoute ses points à une qualité', () => {
    const bare = spec('mante', 50).stats;
    const card = CARDS.find((c) => c.id === 'carapace')!;
    expect(spec('mante', 50, { d: 'carapace' }).stats[card.stat]).toBe(bare[card.stat] + 8);
  });

  it('chacune des 42 cartes se joue sans casser le combat', () => {
    expect(CARDS).toHaveLength(42);
    for (const c of CARDS) {
      const m = playOut(game([spec('scorpion', 60, { [c.slot]: c.id }), spec('mante', 60)], [foe('scarabee', 60), foe('araignee', 60)], 3));
      expect(m.over, c.id).not.toBeNull();
      for (const u of m.units) expect(Number.isFinite(u.x + u.y + u.hp), c.id).toBe(true);
    }
  });

  it('un coup fort est annoncé plus d\'une seconde avant de tomber', () => {
    const m = game([makeSpec(bug('scarabee', 60), LEVELS, { hp: 9, dmg: 0.2 })], [foe('scarabee', 60)], 4);
    let seen = 0;
    let since = -1;
    for (let k = 0; k < 6000 && !m.over; k++) {
      const u = m.units.find((v) => v.side === 1)!;
      const before = u.mode === 'elan';
      m.step(1 / 60);
      const now = u.mode === 'elan';
      if (now && !before) since = m.time;
      if (before && !now && u.alive && u.stun <= 0) {
        expect(m.time - since).toBeGreaterThan(WINDUP - 0.05);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(1);
  });

  it('le joueur commande : bondir ailleurs, montrer une cible à tous, lancer un talent', () => {
    const m = game([spec('mante', 60), spec('scarabee', 60)], [foe('scarabee', 60), foe('mante', 60)], 2, false);
    const [me] = m.team(0);
    const y = me.y;
    expect(m.command(me, me.x, me.y - 60)).toBe('sol');
    for (let k = 0; k < 20; k++) m.step(1 / 60);
    expect(me.y).toBeLessThan(y - 30);
    const target = m.team(1)[1];
    expect(m.command(me, target.x, target.y)).toBe('cible');
    expect(me.order?.u).toBe(target);
    expect(m.cast(me)).toBe(false); // jauge pas pleine
    for (let k = 0; k < 90; k++) m.step(1 / 60);
    me.gauge = 1;
    me.stun = 0;
    me.mode = 'libre';
    expect(m.cast(me)).toBe(true);
    m.setAuto(true);
    m.aimAll(target);
    for (let k = 0; k < 20; k++) m.step(1 / 60);
    expect(m.team(0).some((u) => u.order?.u === target)).toBe(true);
  });

  it('zones de danger : rond et cône', () => {
    expect(inDanger({ shape: 'rond', x: 0, y: 0, r: 50, a: 0, o: 0 }, { x: 40, y: 0 })).toBe(true);
    expect(inDanger({ shape: 'rond', x: 0, y: 0, r: 50, a: 0, o: 0 }, { x: 80, y: 0 })).toBe(false);
    expect(inDanger({ shape: 'cone', x: 0, y: 0, r: 90, a: 0, o: 0.5 }, { x: 60, y: 0 })).toBe(true);
    expect(inDanger({ shape: 'cone', x: 0, y: 0, r: 90, a: 0, o: 0.5 }, { x: 0, y: 60 })).toBe(false);
  });

  it('pouvoirs et talents des espèces : peur, toile, poison, mandibules', () => {
    const scary = game([spec('mante', 60, {}, { genome: genomeOf('mante', { espece: ['ocelles', 'ocelles'] }) })], [foe('scarabee', 60)]);
    expect(scary.team(1)[0].stun).toBeGreaterThan(1);
    const web = game([spec('araignee', 60)], [foe('scarabee', 60)]);
    web.team(0)[0].gauge = 1;
    web.cast(web.team(0)[0]);
    web.step(1 / 60);
    expect(web.zones).toHaveLength(1);
    expect(web.team(1)[0].slow).toBeGreaterThan(0);
    const sting = game([spec('scorpion', 60)], [foe('scarabee', 60)], 3);
    const [u] = sting.team(0);
    const [v] = sting.team(1);
    [u.x, u.y] = [v.x, v.y + 60];
    u.gauge = 1;
    sting.cast(u, v);
    for (let k = 0; k < 25; k++) sting.step(1 / 60);
    expect(v.poison).toBeGreaterThan(0);
    expect(spec('scarabee', 60, {}, { genome: genomeOf('scarabee', { espece: ['cerfVolant', 'cerfVolant'] }) }).talent).toBe('charge');
    expect(spec('scarabee', 60, {}, { genome: genomeOf('scarabee', { cornes: ['aucune', 'aucune'] }) }).talent).toBe('tete');
  });

  it('les cinq techniques servent toutes seules, une fois par combat', () => {
    for (const technique of ['carapace', 'fil', 'contre', 'lames', 'venin'] as TechniqueId[]) {
      let used = 0;
      for (let seed = 1; seed <= 12; seed++) used += Number(playOut(game([spec('scarabee', 60, {}, { technique })], [foe('scarabee', 62)], seed)).units.find((u) => u.side === 0)!.techUsed);
      expect(used, technique).toBeGreaterThan(5);
    }
  });

  it('les vagues s\'enchaînent ; sans fin, ça continue jusqu\'à la défaite', () => {
    const strong = ['mante', 'scarabee', 'scorpion'].map((f) => makeSpec(bug(f as FamilyId, 100), LEVELS, { dmg: 4, hp: 6 }));
    const f = finalFight();
    const end = playOut(new Melee({ mine: strong, waves: f.waves.map((w) => w.map(rivalSpec)), heal: 0.4, rng: new Rng(2) }));
    expect([end.over, end.wave, end.beaten]).toEqual(['gagne', 2, 7]);
    const mine = ['mante', 'scarabee', 'scorpion'].map((x) => spec(x as FamilyId, 85, { d: 'carapace', t: 'furie', a: 'rage' }));
    const run = playOut(new Melee({ mine, waves: [endlessWave(0, 5).map(rivalSpec)], next: (n) => endlessWave(n, 5).map(rivalSpec), heal: 0.3, rng: new Rng(2) }));
    expect(run.over).toBe('perdu');
    expect(run.beaten).toBeGreaterThan(2);
  });
});

describe('l\'équilibre des ligues', () => {
  /** Équipe du niveau de l'adversaire, avec des cartes ordinaires : ni gagné d'avance, ni impossible. */
  const chance = (waves: FighterSpec[][], level: number, size: number, cards: boolean, level2 = true): number => {
    const levels = level2 ? LEVELS : {}; // sinon toutes au niveau 1
    const hands: Hand[] = cards ? [{ d: 'carapace', t: 'furie', a: 'serie' }, { d: 'reflexe', t: 'venin', a: 'meute' }, { d: 'epines', t: 'balaie', a: 'morsure' }] : [{}, {}, {}];
    let wins = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const mine = (['scarabee', 'mante', 'scorpion'] as const).slice(0, size).map((f, k) => makeSpec(bug(f, level, { cards: hands[k] }), levels));
      if (playOut(new Melee({ mine, waves, heal: 0.4, rng: new Rng(seed * 11) })).over === 'gagne') wins++;
    }
    return wins / 60;
  };
  it('les champions se battent à niveau égal, et presque jamais avec une équipe trop faible', () => {
    LEAGUES.forEach((l, k) => {
      const waves = championFight(k).waves.map((w) => w.map(rivalSpec));
      const even = chance(waves, l.champion.level, l.team, true, k > 1);
      expect(even, l.champion.name).toBeGreaterThan(0.1);
      // le premier champion est une leçon : à son niveau, avec des cartes, on le bat
      if (k > 0) expect(even, l.champion.name).toBeLessThan(0.98);
      expect(chance(waves, l.champion.level - 25, l.team, false), l.champion.name).toBeLessThan(0.2);
    });
  }, 60_000);
  it('un débutant gagne le plus souvent ses premiers combats, et mieux encore avec toutes ses cartes', () => {
    const beginner = (n: number, fill: boolean): number => {
      let wins = 0;
      for (let seed = 1; seed <= 80; seed++) {
        const s = fill ? fillCards(newGame(seed * 37, 0), ['i1', 'i2']) : newGame(seed * 37, 0);
        const f = leagueFights(s, 0)[n];
        const mine = s.insects.slice(0, f.waves[0].length).map((i) => makeSpec(i, s.cards!.levels));
        if (playOut(new Melee({ mine, waves: f.waves.map((w) => w.map(rivalSpec)), rng: new Rng(seed) })).over === 'gagne') wins++;
      }
      return wins / 80;
    };
    expect(beginner(0, false)).toBeGreaterThan(0.65);
    expect(beginner(2, true)).toBeGreaterThan(beginner(2, false) + 0.15);
  });
});

describe('après le combat', () => {
  it('défaite : santé −20 jamais sous 10, jamais de mort, pas d\'argent perdu ; victoire : trophée et gain', () => {
    const s = newGame(1, 0);
    s.insects[0].needs.sante = 15;
    const { id } = s.insects[0];
    const lost = applyTeamResult(s, [id], [id], false, 80);
    expect([lost.insects[0].needs.sante, lost.insects[0].alive, lost.money]).toEqual([10, true, 500]);
    const won = applyTeamResult(s, [id], [], true, 80);
    expect([won.insects[0].trophies, won.money]).toEqual([1, 580]);
  });
});
