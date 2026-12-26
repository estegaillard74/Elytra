import { cardStats, type CardBook } from './cards';
import { FAMILIES } from './families';
import { effectiveStats } from './lifecycle';
import { damageFactor, personalityOf, type PersonalityId } from './personality';
import { powerOf, talentOf } from './powers';
import type { Rng } from './rng';
import type { CardId, FamilyId, Hand, Insect, PowerId, Stats, TalentId, TechniqueId } from './types';

/**
 * La mêlée : des insectes se battent en direct sur une souche, chacun selon ses cartes (core/cards.ts).
 * Aucun dessin ici : la scène appelle `step` à chaque image, lit `units`/`zones` pour dessiner
 * et `events` pour les effets et les sons. Avec la même graine, le combat est toujours le même.
 */

const PI = Math.PI;
const hyp = Math.hypot;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Angle le plus court de `a` vers `b`. */
export const turnTo = (a: number, b: number): number => {
  let d = (b - a) % (2 * PI);
  if (d > PI) d -= 2 * PI;
  if (d < -PI) d += 2 * PI;
  return d;
};
/** L'élément qui a la plus grande note. */
const best = <T>(list: readonly T[], note: (x: T) => number): T | null => list.reduce<T | null>((b, v) => (b === null || note(v) > note(b) ? v : b), null);

// ---------- Façons de se battre des adversaires ----------

export type FightStyle = 'equilibre' | 'prudent' | 'vif' | 'brutal' | 'ruse';

export interface StyleInfo {
  label: string;
  text: string;
  /** Secondes (de / à) entre deux coups forts, et leur puissance. */
  every: [number, number];
  strong: number;
  /** Dégâts reçus, vitesse et recharge du talent (×). */
  taken: number;
  speed: number;
  gauge: number;
}

export const STYLES: Record<FightStyle, StyleInfo> = {
  equilibre: { label: 'Équilibré', text: 'Un peu de tout.', every: [4.6, 6.6], strong: 2.6, taken: 1, speed: 1, gauge: 1 },
  prudent: { label: 'Prudent', text: 'Dur à blesser, mais lent.', every: [5.4, 7.4], strong: 2.6, taken: 0.86, speed: 0.92, gauge: 0.9 },
  vif: { label: 'Vif', text: 'Rapide, avec beaucoup de coups forts.', every: [3.2, 4.6], strong: 2.1, taken: 1, speed: 1.2, gauge: 1 },
  brutal: { label: 'Brutal', text: 'Des coups forts terribles : esquive !', every: [5, 7], strong: 3.4, taken: 1.08, speed: 1, gauge: 0.9 },
  ruse: { label: 'Rusé', text: 'Son talent revient très vite.', every: [5.4, 7.6], strong: 2.3, taken: 1, speed: 1, gauge: 1.5 },
};

// ---------- Combattants ----------

/** `tete` : le petit coup de tête des scarabées sans cornes, qui n'ont pas de vrai talent. */
export type MeleeTalent = TalentId | 'tete';

export const MELEE_TALENTS: Record<MeleeTalent, { name: string; text: string }> = {
  charge: { name: 'Charge', text: 'fonce et projette les ennemis' },
  eclair: { name: 'Éclair', text: 'trois coups de suite' },
  toile: { name: 'Toile', text: 'englue tous ceux qui sont dedans' },
  dard: { name: 'Dard', text: 'pique et empoisonne' },
  bond: { name: 'Bond', text: 'retombe sur les ennemis et les sonne' },
  jet: { name: 'Jet brûlant', text: 'brûle tous ceux qui sont devant lui' },
  tete: { name: 'Coup de tête', text: 'un bon coup, faute de cornes' },
};

export interface FighterSpec {
  id: string;
  name: string;
  family: FamilyId;
  insect: Insect;
  /** Qualités, cartes comprises. */
  stats: Stats;
  talent: MeleeTalent;
  power?: PowerId;
  personality: PersonalityId;
  technique?: TechniqueId;
  hand: Hand;
  levels: CardBook['levels'];
  /** Dégâts et points de vie (×). */
  dmg: number;
  hp: number;
  /** Seulement pour les adversaires : ils annoncent des coups forts. */
  style?: FightStyle;
}

/** Points de vie de base : règle la durée des combats. */
export const HP_SCALE = 3.4;

export function makeSpec(insect: Insect, levels: CardBook['levels'], opts: { dmg?: number; hp?: number; style?: FightStyle } = {}): FighterSpec {
  const stats = effectiveStats(insect, FAMILIES[insect.family]);
  const hand = insect.cards ?? {};
  const plus = cardStats(hand, levels);
  for (const k of Object.keys(stats) as (keyof Stats)[]) stats[k] += plus[k];
  return {
    id: insect.id, name: insect.name, family: insect.family, insect, stats, talent: talentOf(insect) ?? 'tete', power: powerOf(insect),
    personality: personalityOf(insect), technique: insect.technique, hand, levels, dmg: opts.dmg ?? 1, hp: opts.hp ?? 1, style: opts.style,
  };
}

const WEIGHT: Record<FamilyId, number> = { scarabee: 1.5, mante: 0.9, araignee: 1, scorpion: 1.2, sauteur: 0.8 };

type Mode = 'libre' | 'fonce' | 'charge' | 'eclair' | 'dard' | 'saut' | 'elan' | 'dehors' | 'ko';

/** Zone rouge d'un coup fort annoncé : un cône devant l'insecte, ou un rond au sol. */
export interface Danger { shape: 'rond' | 'cone'; x: number; y: number; r: number; a: number; o: number }

export interface Order { u?: Unit; x: number; y: number; wait?: number }

export class Unit {
  readonly weight: number;
  readonly max: number;
  readonly force: number;
  readonly speed: number;
  readonly agility: number;
  hp: number;
  /** Vie affichée (rejoint la vraie en douceur). */
  shown = 1;
  a: number;
  mode: Mode = 'libre';
  /** Temps restant dans ce mode. */
  t = 0;
  alive = true;
  dead = 0;
  cd: number;
  gauge = 0.35;
  full = 0;
  order: Order | null = null;
  kx = 0;
  ky = 0;
  stun = 0;
  slow = 0;
  trip = 0;
  tripBy = 0;
  poison = 0;
  poisonT = 0;
  poisonDmg = 6;
  shield = 0;
  z = 0;
  /** Pas (pour l'animation des pattes), élan du coup, éclair rouge quand il est touché, chute de la souche. */
  steps = 0;
  lunge = 0;
  hurt = 0;
  fall = 0;
  danger: Danger | null = null;
  aimed: Unit[] = [];
  strongIn: number;
  /** Vient d'utiliser son talent : ses coups comptent comme des coups de talent. */
  talentOn = 0;
  power = 1;
  bubble: CardId | null = null;
  bubbleT = 0;
  techT = 0;
  /** Sous les ordres du joueur encore ce temps-là. */
  manual = 0;
  hidden = 0;
  decoy = false;
  decoyLeft = 0;
  techUsed = false;
  stats = { dealt: 0, dodged: 0, taken: 0, talents: 0, falls: 0 };
  // rangement interne
  target: Unit | null = null;
  spot = { x: 0, y: 0, sx: 0, sy: 0, d: 0 };
  hits = 0;
  touched: Unit[] = [];
  rest = 0;
  think = 0;
  rule = -1;
  reflex = 0.8;
  breath = 2.5;
  revived = false;
  shed = false;
  every = 0;
  hideCd = 0;
  chain = 0;
  chainOn: Unit | null = null;
  blows = 0;
  cracks = 0;
  crackT = 0;
  kos = 0;
  fresh = new Map<Unit, number>();
  echo: { t: number; x: number; y: number; k: number } | null = null;
  back = 0;
  ambush = false;
  charged = 1;
  rules: [Cond, Act, CardId | null][] = [];

  readonly spec: FighterSpec;
  readonly side: 0 | 1;
  readonly rank: number;
  x: number;
  y: number;

  constructor(spec: FighterSpec, side: 0 | 1, rank: number, x: number, y: number, rng: Rng) {
    this.spec = spec;
    this.side = side;
    this.rank = rank;
    this.x = x;
    this.y = y;
    const st = spec.stats;
    this.weight = WEIGHT[spec.family] * (this.has('ancrage') ? 2 : 1);
    this.max = (60 + st.endurance) * HP_SCALE * spec.hp;
    this.hp = this.max;
    this.force = (5 + st.force / 5) * spec.dmg * damageFactor(spec.personality);
    this.speed = (30 + st.vitesse / 1.2) * (spec.style ? STYLES[spec.style].speed : 1);
    this.agility = st.agilite + (spec.personality === 'peureux' ? 25 : 0);
    this.a = side ? PI / 2 : -PI / 2;
    this.cd = 0.2 + rng.next() * 0.4;
    this.strongIn = 2.5 + rng.next() * 2 + rank * 1.3;
    this.rules = rulesOf(spec.hand);
    if (this.has('depart')) this.gauge = 1;
  }

  /** Niveau de cette carte, 0 s'il ne la porte pas. */
  has(id: CardId): number {
    const h = this.spec.hand;
    return h.d === id || h.t === id || h.a === id ? this.spec.levels[id] ?? 1 : 0;
  }

  get inPlay(): boolean {
    return this.alive && this.mode !== 'dehors';
  }
}

export interface Zone { x: number; y: number; r: number; t: number; d: number; side: 0 | 1; by: Unit; next: number }

export type MeleeEvent =
  | { k: 'text'; x: number; y: number; text: string; tone: 'blanc' | 'rouge' | 'or' | 'vert'; size: number }
  | { k: 'sparks'; x: number; y: number; n: number; tone: 'bois' | 'vert' | 'or' }
  | { k: 'ring'; x: number; y: number; r: number; tone: 'blanc' | 'or' }
  | { k: 'claw'; x: number; y: number; a: number }
  | { k: 'line'; x: number; y: number; x2: number; y2: number; tone: 'blanc' | 'vert' }
  | { k: 'shake'; v: number }
  | { k: 'stop'; v: number }
  | { k: 'sound'; cue: 'coup' | 'gros' | 'alerte' | 'talent' | 'esquive' | 'chute' | 'vague' };

// ---------- Ce que les cartes font faire ----------

type Cond = 'danger' | 'sonne' | 'prepare' | 'groupe' | 'bord' | 'allie' | 'vie50' | 'toujours' | 'plein' | 'neuf' | 'souffle';
type Act = 'esquive' | 'talent' | 'lui' | 'faible' | 'fort' | 'dos' | 'commun' | 'protege' | 'recule' | 'ecarte';

const CARD_RULES: Partial<Record<CardId, [Cond, Act][]>> = {
  repli: [['vie50', 'recule']],
  garde: [['allie', 'protege']],
  furie: [['toujours', 'talent']],
  depart: [['toujours', 'talent']],
  echo: [['toujours', 'talent']],
  contre: [['prepare', 'talent']],
  balaie: [['groupe', 'talent']],
  froid: [['sonne', 'talent'], ['sonne', 'lui']],
  bascule: [['bord', 'talent']],
  tonnerre: [['groupe', 'talent']],
  embuscade: [['toujours', 'dos']],
  grace: [['toujours', 'faible']],
  meute: [['toujours', 'commun']],
  colosse: [['toujours', 'fort']],
  harcele: [['souffle', 'ecarte']],
  premier: [['neuf', 'lui']],
};
/** Avec ces cartes, le talent attend le bon moment ; sinon il part dès qu'il est prêt. */
const WAITS: CardId[] = ['contre', 'balaie', 'froid', 'bascule', 'tonnerre', 'patience'];

/** Du plus urgent au moins urgent ; la première règle possible gagne. */
function rulesOf(hand: Hand): [Cond, Act, CardId | null][] {
  const out: [Cond, Act, CardId | null][] = [['danger', 'esquive', hand.d === 'reflexe' ? 'reflexe' : null]];
  for (const slot of ['d', 't'] as const) {
    const id = hand[slot];
    if (id) for (const [c, a] of CARD_RULES[id] ?? []) out.push([c, a, id]);
  }
  out.push(['plein', 'talent', null]);
  if (hand.a) for (const [c, a] of CARD_RULES[hand.a] ?? []) out.push([c, a, hand.a]);
  return out;
}

const REACH = 50;
export const WINDUP = 1.2;
const GAUGE = { mine: 10, foe: 13 };
const FALL_LOSS = 0.15;
const MAX_TIME = 150;

export const inDanger = (z: Danger, v: { x: number; y: number }): boolean =>
  z.shape === 'rond'
    ? hyp(v.x - z.x, v.y - z.y) < z.r + 6
    : hyp(v.x - z.x, v.y - z.y) < z.r + 8 && Math.abs(turnTo(z.a, Math.atan2(v.y - z.y, v.x - z.x))) < z.o + 0.12;

export interface MeleeOpts {
  mine: FighterSpec[];
  /** Adversaires, vague après vague. */
  waves: FighterSpec[][];
  /** Tournoi sans fin : la vague suivante, toujours. */
  next?: (wave: number) => FighterSpec[];
  /** Part de vie reprise entre deux vagues. */
  heal?: number;
  rng: Rng;
  arena?: { x: number; y: number; rx: number; ry: number };
  auto?: boolean;
}

export class Melee {
  readonly arena: { x: number; y: number; rx: number; ry: number };
  units: Unit[] = [];
  zones: Zone[] = [];
  events: MeleeEvent[] = [];
  auto: boolean;
  /** Ennemi montré du doigt : toute l'équipe l'attaque. */
  focus: Unit | null = null;
  time = 0;
  wave = 0;
  /** Adversaires mis K.-O. depuis le début. */
  beaten = 0;
  /** Plus grand que 0 : la vague suivante arrive. */
  breather = 0;
  over: 'gagne' | 'perdu' | null = null;
  private rng: Rng;
  private opts: MeleeOpts;

  constructor(opts: MeleeOpts) {
    this.opts = opts;
    this.rng = opts.rng;
    this.auto = opts.auto ?? true;
    this.arena = opts.arena ?? { x: 195, y: 330, rx: 176, ry: 205 };
    this.enter(opts.mine, 0);
    this.enter(opts.waves[0], 1);
    this.opening();
  }

  // ---------- Petits outils ----------

  private rand(a: number, b: number): number {
    return a + this.rng.next() * (b - a);
  }

  /** 0 au centre de la souche, 1 au bord. */
  edge(x: number, y: number): number {
    return hyp((x - this.arena.x) / this.arena.rx, (y - this.arena.y) / this.arena.ry);
  }

  team(side: 0 | 1): Unit[] {
    return this.units.filter((u) => u.side === side && u.alive && !u.decoy);
  }

  /** Ceux que `u` peut attaquer. */
  foes(u: Unit): Unit[] {
    const all = this.units.filter((v) => v.side !== u.side && v.inPlay);
    const seen = all.filter((v) => v.hidden <= 0);
    return seen.length ? seen : all;
  }

  private friends(u: Unit): Unit[] {
    return this.units.filter((v) => v !== u && v.side === u.side && v.inPlay && !v.decoy);
  }

  private near(p: { x: number; y: number }, list: Unit[]): Unit | null {
    return best(list, (v) => -hyp(v.x - p.x, v.y - p.y));
  }

  private text(x: number, y: number, text: string, tone: 'blanc' | 'rouge' | 'or' | 'vert' = 'blanc', size = 17): void {
    this.events.push({ k: 'text', x, y: y - 14, text, tone, size });
  }

  private sound(cue: Extract<MeleeEvent, { k: 'sound' }>['cue']): void {
    this.events.push({ k: 'sound', cue });
  }

  private show(u: Unit, id: CardId | null): void {
    if (!id || (u.bubble === id && u.bubbleT > 0)) return;
    u.bubble = id;
    u.bubbleT = 1.3;
  }

  // ---------- Entrée en scène ----------

  private enter(specs: FighterSpec[], side: 0 | 1): void {
    const { x, y, ry } = this.arena;
    const n = specs.length;
    specs.forEach((spec, k) => {
      const px = x + (k - (n - 1) / 2) * 92;
      const py = y + (side ? -1 : 1) * ry * (n === 1 ? 0.55 : n === 3 && k !== 1 ? 0.5 : 0.62);
      this.units.push(new Unit(spec, side, k, px, py, this.rng));
    });
  }

  /** Pouvoirs et cartes qui agissent dès que les insectes se font face. */
  private opening(): void {
    for (const u of this.units) {
      if (!u.alive) continue;
      const arrived = this.wave === 0 || u.side === 1;
      if (!arrived) continue;
      if (u.spec.power === 'peur') for (const v of this.foes(u)) v.stun = Math.max(v.stun, 1.6);
      if (u.has('bouclier')) this.bubbleShield(u, u.max * (0.055 + 0.027 * u.has('bouclier')));
      if (u.has('cercle')) for (const v of [u, ...this.friends(u)]) this.bubbleShield(v, v.max * (0.03 + 0.016 * u.has('cercle')));
    }
  }

  private bubbleShield(u: Unit, v: number): void {
    u.shield = Math.max(u.shield, v);
    this.events.push({ k: 'ring', x: u.x, y: u.y, r: 40, tone: 'blanc' });
  }

  private heal(u: Unit, v: number, quiet = false): void {
    if (!u.alive || v <= 0) return;
    const real = Math.min(v, u.max - u.hp);
    u.hp += real;
    if (!quiet && real >= 1) this.text(u.x, u.y - 8, `+${Math.round(real)}`, 'vert', 16);
  }

  // ---------- Coups ----------

  /** Ce que les cartes et les pouvoirs changent aux dégâts de `u` sur `v`. */
  private boost(u: Unit, v: Unit, blow: boolean): number {
    let k = u.power;
    const { power } = u.spec;
    if (power === 'rage' && u.hp < u.max / 2) k *= 1.3;
    if (power === 'premier') k *= 1.1;
    const n = (id: CardId) => u.has(id);
    if (u.talentOn > 0 && !blow) {
      if (n('froid')) k *= v.stun > 0 ? 1.5 + 0.25 * n('froid') : 1.15 + 0.05 * n('froid');
      if (n('contre')) k *= 1.25 + 0.1 * n('contre');
      if (n('balaie')) k *= 1.05 + 0.08 * n('balaie');
      if (n('bascule')) k *= 1.1 + 0.1 * n('bascule');
      if (n('patience')) k *= u.charged;
    }
    if (n('grace')) k *= v.hp < v.max * 0.45 ? 1.14 + 0.1 * n('grace') : 1.05;
    if (n('colosse')) k *= v.max >= Math.max(...this.foes(u).map((w) => w.max)) ? 1.1 + 0.08 * n('colosse') : 1.05;
    if (n('meute')) k *= 1.1 + 0.04 * n('meute') + (0.07 + 0.06 * n('meute')) * this.friends(u).filter((w) => w.order?.u === v || hyp(w.x - v.x, w.y - v.y) < 70).length;
    if (n('rage')) k *= 1.04 + (0.2 + 0.13 * n('rage')) * (1 - u.hp / u.max);
    if (n('festin')) k *= 1.05 + 0.03 * n('festin') + Math.min(3, u.kos) * (0.04 + 0.03 * n('festin'));
    if (n('harcele')) k *= 1.16 + 0.08 * n('harcele');
    if (v.crackT > 0) k *= 1 + 0.01 * v.cracks;
    return k;
  }

  private hit(v: Unit, dmg: number, by: Unit | null, o: { big?: boolean; strong?: boolean; quiet?: boolean; blow?: boolean; pierce?: boolean; back?: boolean } = {}): number {
    if (!v.inPlay || this.over) return 0;
    let d = dmg;
    if (by) d *= this.boost(by, v, !!o.blow);
    const n = (id: CardId) => v.has(id);
    if (v.spec.style) d *= STYLES[v.spec.style].taken;
    if (!o.pierce) {
      if (v.spec.power === 'encaisse') d *= 0.82;
      if (n('carapace')) {
        d *= o.strong || o.big ? 0.72 - 0.1 * n('carapace') : 0.95 - 0.02 * n('carapace');
        if (o.strong) this.show(v, 'carapace');
      }
      if (n('garde')) d *= 0.93 - 0.03 * n('garde');
      if (n('ancrage')) d *= 0.92 - 0.05 * n('ancrage');
      if (n('harcele')) d *= 0.92;
      const guard = this.friends(v).find((w) => w.has('garde') && hyp(w.x - v.x, w.y - v.y) < 95);
      if (guard) d *= 0.92 - 0.05 * guard.has('garde');
    }
    if (o.blow && by && !v.decoy && v.stun <= 0 && v.mode !== 'elan') {
      const dodge = (v.spec.power === 'esquive' ? 0.14 : 0) + (v.spec.style === 'vif' ? 0.06 : 0) + (v.spec.personality === 'peureux' ? 0.08 : 0);
      if (dodge && this.rng.chance(dodge)) {
        this.text(v.x, v.y, 'Esquive', 'vert', 15);
        return 0;
      }
      if (n('parade') && this.rng.chance(0.12 + 0.06 * n('parade'))) {
        this.show(v, 'parade');
        this.text(v.x, v.y, 'Paré !', 'vert', 16);
        v.a = Math.atan2(by.y - v.y, by.x - v.x);
        this.claw(v);
        this.hit(by, v.force * (0.7 + 0.1 * n('parade')), v);
        return 0;
      }
    }
    if (v.shield > 0) {
      const s = Math.min(v.shield, d);
      v.shield -= s;
      d -= s;
      if (v.shield <= 0) this.events.push({ k: 'ring', x: v.x, y: v.y, r: 46, tone: 'blanc' });
      if (d < 1) return 0;
    }
    d = Math.max(1, Math.round(d));
    const real = Math.min(d, v.hp);
    if (by) by.stats.dealt += real;
    v.hp -= real;
    v.hurt = 0.18;
    this.text(v.x + this.rand(-8, 8), v.y - 12, `−${d}`, v.side ? 'blanc' : 'rouge', o.big ? 25 : 17);
    if (o.big) {
      this.events.push({ k: 'shake', v: 7 }, { k: 'stop', v: 0.07 }, { k: 'ring', x: v.x, y: v.y, r: 46, tone: 'blanc' }, { k: 'sparks', x: v.x, y: v.y, n: 12, tone: 'bois' });
      this.sound('gros');
    } else if (!o.quiet) {
      this.events.push({ k: 'sparks', x: v.x, y: v.y, n: 4, tone: 'bois' });
      this.sound('coup');
    }
    if (by && by.inPlay) this.after(by, v, real, !!o.blow);
    if (v.hp <= 0) this.fallen(v);
    else if (v.has('mue') && !v.shed && v.hp < v.max * 0.55) this.moult(v);
    else if (v.has('camouflage') && v.hideCd <= 0 && by) {
      v.hidden = 1.5 + 0.5 * n('camouflage');
      v.hideCd = 8;
      v.ambush = true;
      this.show(v, 'camouflage');
    }
    return real;
  }

  /** Suites d'un coup : soin, épines, poison, glu… */
  private after(u: Unit, v: Unit, dealt: number, blow: boolean): void {
    const n = (id: CardId) => u.has(id);
    if (v.has('epines') && hyp(v.x - u.x, v.y - u.y) < 75) this.prick(u, dealt * (0.11 + 0.05 * v.has('epines')), v);
    if (v.spec.power === 'urticant' && blow) this.prick(u, dealt * 0.12, v);
    if (n('morsure')) this.heal(u, dealt * (0.07 + 0.05 * n('morsure')), true);
    if (blow || u.talentOn <= 0) return;
    // le reste ne concerne que les coups de talent
    if (n('sangsue')) this.heal(u, dealt * (0.28 + 0.14 * n('sangsue')));
    if (n('venin')) this.envenom(v, 2 + n('venin'), 3 + u.force * 0.12);
    if (n('glu')) v.slow = Math.max(v.slow, 1 + 0.6 * n('glu'));
    if (n('contre') && v.mode === 'elan') this.stun(v, 0.8 + 0.3 * n('contre'));
    if (n('bascule') && this.edge(v.x, v.y) > 0.6) this.push(v, Math.atan2(v.y - this.arena.y, v.x - this.arena.x), 400 + 140 * n('bascule'));
    if (n('balaie')) {
      const side = this.foes(u).filter((w) => w !== v && !u.touched.includes(w) && hyp(w.x - v.x, w.y - v.y) < 80);
      for (const w of side) {
        u.touched.push(w);
        this.hit(w, u.force * (0.5 + 0.2 * n('balaie')), u, { blow: true });
      }
    }
  }

  private prick(u: Unit, v: number, by: Unit): void {
    const d = Math.min(Math.round(v), u.hp - 1);
    if (d < 1) return;
    u.hp -= d;
    by.stats.dealt += d;
    this.text(u.x + 14, u.y - 4, `−${d}`, 'vert', 14);
  }

  private envenom(v: Unit, ticks: number, dmg: number): void {
    v.poison = Math.max(v.poison, ticks);
    v.poisonT = 0.6;
    v.poisonDmg = Math.max(dmg, v.poison > 0 ? v.poisonDmg : 0);
  }

  private stun(v: Unit, t: number): void {
    v.stun = Math.max(v.stun, t * (v.has('ancrage') ? 0.35 : 1));
  }

  private fallen(v: Unit): void {
    if (v.has('sursaut') && !v.revived) {
      v.revived = true;
      v.hp = v.max * (0.1 + 0.06 * v.has('sursaut'));
      v.poison = 0;
      this.show(v, 'sursaut');
      this.events.push({ k: 'ring', x: v.x, y: v.y, r: 64, tone: 'or' });
      this.text(v.x, v.y - 20, 'Debout !', 'or', 22);
      for (const w of this.foes(v)) if (hyp(w.x - v.x, w.y - v.y) < 80) this.push(w, Math.atan2(w.y - v.y, w.x - v.x), 260);
      return;
    }
    v.alive = false;
    v.hp = 0;
    v.dead = 0.001;
    v.mode = 'ko';
    v.danger = null;
    if (this.focus === v) this.focus = null;
    if (v.decoy) {
      v.dead = 0.6;
      return;
    }
    if (v.side) this.beaten++;
    this.events.push({ k: 'ring', x: v.x, y: v.y, r: 60, tone: 'or' }, { k: 'shake', v: 9 });
    this.text(v.x, v.y - 26, 'K.-O.', 'or', 24);
    for (const u of this.units) {
      if (u.side === v.side || !u.alive || !u.has('festin')) continue;
      u.kos++;
      this.show(u, 'festin');
      this.heal(u, u.max * (0.05 + 0.03 * u.has('festin')));
    }
  }

  /** Mue : sa vieille peau reste sur place et prend les coups pendant qu'il s'écarte. */
  private moult(v: Unit): void {
    v.shed = true;
    this.show(v, 'mue');
    const skin = new Unit({ ...v.spec, hand: {}, technique: undefined, style: undefined }, v.side, v.rank, v.x, v.y, this.rng);
    skin.decoy = true;
    skin.a = v.a;
    skin.hp = Math.max(1, skin.max * (0.3 + 0.12 * v.has('mue')));
    skin.decoyLeft = 7;
    this.units.push(skin);
    v.poison = 0;
    v.slow = 0;
    this.heal(v, v.max * (0.03 + 0.03 * v.has('mue')));
    const from = this.near(v, this.foes(v));
    const a = from ? Math.atan2(v.y - from.y, v.x - from.x) : v.a + PI;
    this.dash(v, v.x + Math.cos(a) * 90, v.y + Math.sin(a) * 90, true);
    for (const w of this.units) if (w.side !== v.side && w.order?.u === v) w.order = null;
  }

  private push(v: Unit, a: number, f: number): void {
    if (v.mode === 'saut' || v.mode === 'dehors' || v.has('ancrage') || v.decoy) return;
    v.kx += (Math.cos(a) * f) / v.weight;
    v.ky += (Math.sin(a) * f) / v.weight;
  }

  private offStump(v: Unit): void {
    v.stats.falls++;
    this.text(clamp(v.x, 70, 320), v.y - 10, 'Tombé de la souche !', 'or', 20);
    this.sound('chute');
    v.kx = v.ky = 0;
    v.danger = null;
    this.hit(v, v.max * FALL_LOSS, null, { quiet: true, pierce: true });
    if (v.alive) {
      v.mode = 'dehors';
      v.t = 2.2;
      v.order = null;
    }
    v.fall = 0.45;
  }

  private claw(u: Unit): void {
    u.lunge = 0.18;
    this.events.push({ k: 'claw', x: u.x + Math.cos(u.a) * 40, y: u.y + Math.sin(u.a) * 40, a: u.a });
  }

  // ---------- Talents ----------

  /** Lance le talent s'il est prêt. Sans cible, c'est celle de son ordre, ou l'ennemi le plus proche. */
  cast(u: Unit, on?: Unit | null): boolean {
    if (u.gauge < 1 || !(u.mode === 'libre' || u.mode === 'fonce') || !u.alive || u.stun > 0) return false;
    const foes = this.foes(u);
    const c = on ?? (u.order?.u?.inPlay ? u.order.u : this.near(u, foes));
    if (!c) return false;
    u.charged = u.has('patience') ? 1 + Math.min(5, u.full) * (0.14 + 0.05 * u.has('patience')) : 1;
    u.gauge = u.has('depart') ? 0.08 + 0.06 * u.has('depart') : 0;
    if (u.has('relais')) {
      u.gauge = Math.max(u.gauge, 0.08 + 0.05 * u.has('relais'));
      for (const w of this.friends(u)) {
        w.gauge = Math.min(1, w.gauge + 0.12 + 0.06 * u.has('relais'));
        this.events.push({ k: 'line', x: u.x, y: u.y, x2: w.x, y2: w.y, tone: 'vert' });
      }
    }
    u.full = 0;
    u.stats.talents++;
    u.talentOn = 0.95;
    u.touched = [];
    this.sound('talent');
    this.text(u.x, u.y - 26, `${MELEE_TALENTS[u.spec.talent].name} !`, 'or', 22);
    if (u.spec.hand.t && !WAITS.includes(u.spec.hand.t)) this.show(u, u.spec.hand.t);
    u.a = Math.atan2(c.y - u.y, c.x - u.x);
    const d = hyp(c.x - u.x, c.y - u.y);
    switch (u.spec.talent) {
      case 'charge':
        u.mode = 'charge';
        u.t = 0.5;
        break;
      case 'eclair':
        u.mode = 'eclair';
        u.t = 0.6;
        u.target = c;
        u.hits = 0;
        this.events.push({ k: 'line', x: u.x, y: u.y, x2: c.x, y2: c.y, tone: 'blanc' });
        if (d > 44) {
          u.x = c.x - Math.cos(u.a) * 42;
          u.y = c.y - Math.sin(u.a) * 42;
        }
        break;
      case 'toile':
        this.zones.push({ x: c.x, y: c.y, r: 66, t: 0, d: 4.5, side: u.side, by: u, next: 0 });
        break;
      case 'dard':
      case 'tete':
        u.mode = 'dard';
        u.t = u.spec.talent === 'dard' ? 0.28 : 0.2;
        u.target = c;
        break;
      case 'bond':
        u.mode = 'saut';
        u.t = 0.55;
        u.spot = { x: c.x, y: c.y, sx: u.x, sy: u.y, d: 0.55 };
        break;
      case 'jet': {
        const z: Danger = { shape: 'cone', x: u.x, y: u.y, a: u.a, r: 135, o: 0.5 };
        for (let k = 0; k < 14; k++) {
          const a = u.a + this.rand(-0.45, 0.45);
          const r = this.rand(30, 130);
          this.events.push({ k: 'sparks', x: u.x + Math.cos(a) * r, y: u.y + Math.sin(a) * r, n: 2, tone: 'or' });
        }
        u.lunge = 0.2;
        const hot = this.foes(u).filter((v) => inDanger(z, v));
        for (const v of hot.length ? hot : [c]) {
          this.hit(v, u.force * 1.9, u, { big: true, pierce: true });
          this.push(v, u.a, 200);
        }
        break;
      }
    }
    if (u.has('tonnerre')) {
      const k = u.has('tonnerre');
      this.events.push({ k: 'ring', x: u.x, y: u.y, r: 95, tone: 'or' });
      for (const v of this.foes(u)) {
        if (hyp(v.x - u.x, v.y - u.y) > 95) continue;
        this.hit(v, u.force * (0.35 + 0.18 * k), u, { blow: true, quiet: true });
        this.stun(v, 0.35 + 0.1 * k);
      }
    }
    if (u.has('echo')) u.echo = { t: 1.1, x: c.x, y: c.y, k: 0.75 + 0.4 * u.has('echo') };
    return true;
  }

  private land(u: Unit): void {
    u.x = u.spot.x;
    u.y = u.spot.y;
    u.z = 0;
    u.mode = 'libre';
    u.talentOn = Math.max(u.talentOn, 0.2);
    this.events.push({ k: 'ring', x: u.x, y: u.y, r: 66, tone: 'blanc' }, { k: 'shake', v: 6 });
    for (const v of this.foes(u)) {
      if (hyp(v.x - u.x, v.y - u.y) > 78) continue;
      this.hit(v, u.force * 1.7, u, { big: true });
      this.stun(v, 1);
      this.push(v, Math.atan2(v.y - u.y, v.x - u.x), 120);
    }
  }

  // ---------- Techniques apprises des champions : une fois par combat, au bon moment ----------

  private technique(u: Unit): void {
    const id = u.spec.technique;
    if (!id || u.techUsed || u.decoy) return;
    const c = u.order?.u?.inPlay ? u.order.u : this.near(u, this.foes(u));
    if (!c) return;
    const close = hyp(c.x - u.x, c.y - u.y) < 75;
    const use = (name: string) => {
      u.techUsed = true;
      this.sound('talent');
      this.text(u.x, u.y - 30, name, 'or', 20);
      this.events.push({ k: 'ring', x: u.x, y: u.y, r: 48, tone: 'or' });
    };
    if (id === 'carapace' && u.hp < u.max * 0.4) {
      use('Carapace !');
      this.heal(u, u.max * 0.25);
    } else if (id === 'fil' && c.mode === 'elan' && hyp(c.x - u.x, c.y - u.y) < 170) {
      use('Fil de soie !');
      this.events.push({ k: 'line', x: u.x, y: u.y, x2: c.x, y2: c.y, tone: 'blanc' });
      this.stun(c, 2.6);
    } else if (id === 'contre' && close && c.mode === 'elan') {
      use('Contre-bond !');
      this.claw(u);
      this.hit(c, u.force * 2.4, u, { big: true });
      this.stun(c, 0.8);
    } else if (id === 'lames' && close && this.time > 4) {
      use('Double lame !');
      this.claw(u);
      this.hit(c, u.force * 1.5, u, { big: true });
      this.hit(c, u.force * 1.5, u, { big: true });
    } else if (id === 'venin' && close && this.time > 3) {
      use('Venin des cimes !');
      this.claw(u);
      this.hit(c, u.force, u);
      this.envenom(c, 6, 5 + u.force * 0.25);
    }
  }

  // ---------- Mode auto : les cartes décident ----------

  private check(k: Cond, u: Unit): Unit | true | null {
    const foes = this.foes(u);
    const d = (v: Unit) => hyp(v.x - u.x, v.y - u.y);
    const waits = !!u.spec.hand.t && WAITS.includes(u.spec.hand.t);
    switch (k) {
      case 'toujours': return true;
      // il finit toujours par s'en servir
      case 'plein': return u.full > (waits ? 4.5 : u.spec.hand.t ? 0 : 2) || null;
      case 'danger': return foes.find((v) => v.danger && inDanger(v.danger, u) && WINDUP - v.t > u.reflex) ?? null;
      case 'sonne': return this.near(u, foes.filter((v) => v.stun > 0.4 && !v.decoy));
      case 'prepare': return this.near(u, foes.filter((v) => v.mode === 'elan' && WINDUP - v.t > 0.3));
      case 'groupe': return best(foes.filter((v) => foes.some((w) => w !== v && hyp(w.x - v.x, w.y - v.y) < 75)), (v) => -d(v));
      case 'bord': return foes.find((v) => this.edge(v.x, v.y) > 0.66 && this.edge(u.x, u.y) < this.edge(v.x, v.y) - 0.1 && d(v) < 170) ?? null;
      case 'allie': return this.friends(u).some((v) => v.hp < v.max * 0.55) || null;
      case 'vie50': return u.hp < u.max * 0.5 || null;
      case 'neuf': return this.near(u, foes.filter((v) => !v.decoy && !u.fresh.has(v)));
      case 'souffle': return u.back > 0 || null;
    }
  }

  /** Fait l'action si c'est possible ; sinon on essaie la règle suivante. */
  private doIt(k: Act, u: Unit, who: Unit | true): boolean {
    const foes = this.foes(u);
    if (!foes.length) return false;
    const him = who === true ? null : who;
    const aim = (v: Unit | null): boolean => {
      if (!v) return false;
      const t = u.side === 0 && this.focus && foes.includes(this.focus) ? this.focus : v;
      u.order = { u: t, x: t.x, y: t.y };
      return true;
    };
    const keep = (v: Unit) => (u.order?.u === v ? 25 : 0);
    switch (k) {
      case 'esquive': {
        const m = him;
        if (!m?.danger || u.rest > 0 || u.slow > 0) return false;
        const z = m.danger;
        const from = Math.atan2(u.y - z.y, u.x - z.x);
        const a0 = z.shape === 'rond' ? from : z.a + (turnTo(z.a, from) >= 0 ? 1 : -1) * 1.5;
        const a = best([0, 0.5, -0.5, 1, -1, 3.1].map((q) => a0 + q), (q) => {
          const p = { x: u.x + Math.cos(q) * 95, y: u.y + Math.sin(q) * 95 };
          return (inDanger(z, p) ? -5 : 0) - (this.edge(p.x, p.y) > 0.9 ? 2 : 0) - Math.abs(turnTo(a0, q));
        })!;
        const old = u.order;
        this.dash(u, u.x + Math.cos(a) * 95, u.y + Math.sin(a) * 95);
        if ((u.mode as Mode) !== 'fonce') {
          u.order = old;
          return false;
        }
        return true;
      }
      case 'talent': {
        if (u.gauge < 1) return false;
        const c = him ?? (u.side === 0 && this.focus && foes.includes(this.focus) ? this.focus : this.near(u, foes))!;
        const far = hyp(c.x - u.x, c.y - u.y);
        const range = u.spec.talent === 'toile' || u.spec.talent === 'bond' ? (u.side ? 190 : 400) : u.spec.talent === 'jet' ? 110 : u.spec.talent === 'tete' ? 90 : 175;
        return far <= range && this.cast(u, c);
      }
      case 'lui': return aim(him ?? this.near(u, foes));
      case 'faible': return aim(best(foes, (v) => -v.hp - hyp(v.x - u.x, v.y - u.y) * 0.9 + keep(v)));
      case 'fort': return aim(best(foes, (v) => v.max - hyp(v.x - u.x, v.y - u.y) * 0.6 + keep(v)));
      case 'commun': {
        const a = this.friends(u).find((v) => v.order?.u && foes.includes(v.order.u));
        return aim(a?.order?.u ?? this.near(u, foes));
      }
      case 'protege': {
        const a = best(this.friends(u), (v) => -v.hp / v.max);
        const m = a && this.near(a, foes);
        return !!m && hyp(m.x - a.x, m.y - a.y) < 80 && hyp(m.x - u.x, m.y - u.y) < 170 && aim(m);
      }
      case 'recule': {
        if (u.breath <= 0) return false;
        u.breath -= 0.12;
        this.heal(u, u.max * (0.008 + 0.004 * u.has('repli')), true);
        if (this.rng.chance(0.25)) this.events.push({ k: 'sparks', x: u.x, y: u.y, n: 1, tone: 'vert' });
        if (u.breath <= 0) u.breath = -6;
        return this.stepBack(u, 150, 70);
      }
      case 'ecarte': return this.stepBack(u, 95, 60);
      case 'dos': {
        const f = this.focus;
        const c = (u.side === 0 && f && foes.includes(f) && f) || (u.order?.u && foes.includes(u.order.u) ? u.order.u : u.target && foes.includes(u.target) ? u.target : this.near(u, foes)!);
        u.target = c;
        const a = Math.atan2(u.y - c.y, u.x - c.x);
        const e = turnTo(c.a + PI, a); // 0 : pile dans son dos
        // il me regarde déjà : inutile de tourner autour
        if (this.near(c, this.foes(c)) === u || Math.abs(e) < 0.9 || (c.stun > 0.6 && hyp(u.x - c.x, u.y - c.y) < 60)) return aim(c);
        const b = a - Math.sign(e) * Math.min(0.9, Math.abs(e));
        const x = c.x + Math.cos(b) * 54;
        const y = c.y + Math.sin(b) * 54;
        if (this.edge(x, y) > 0.92) return aim(c);
        u.order = { x, y, wait: 0 };
        return true;
      }
    }
  }

  /** S'éloigne de l'ennemi le plus proche sans tourner le dos au vide. */
  private stepBack(u: Unit, enough: number, stride: number): boolean {
    const foes = this.foes(u);
    const c = this.near(u, foes);
    if (!c) return false;
    if (hyp(c.x - u.x, c.y - u.y) > enough) {
      u.order = { x: u.x, y: u.y, wait: 0.15 };
      return true;
    }
    const a0 = Math.atan2(u.y - c.y, u.x - c.x);
    const a = best([0, 0.7, -0.7, 1.4, -1.4].map((q) => a0 + q), (q) => {
      const x = u.x + Math.cos(q) * stride;
      const y = u.y + Math.sin(q) * stride;
      return Math.min(...foes.map((v) => hyp(v.x - x, v.y - y))) - (this.edge(x, y) > 0.88 ? 80 : 0);
    })!;
    this.dash(u, u.x + Math.cos(a) * stride, u.y + Math.sin(a) * stride, true);
    return true;
  }

  private brain(u: Unit, dt: number): void {
    u.manual = Math.max(0, u.manual - dt);
    u.think -= dt;
    if (u.side === 0 && !this.auto) return;
    if (u.manual > 0 || u.think > 0 || u.mode !== 'libre' || u.stun > 0) return;
    u.think = 0.12;
    if (u.breath < 0) {
      u.breath += 0.12;
      if (u.breath >= 0) u.breath = 2.5;
    }
    for (const [i, [cond, act, id]] of u.rules.entries()) {
      const who = this.check(cond, u);
      if (!who || !this.doIt(act, u, who)) continue;
      if (id && (u.rule !== i || act === 'talent')) this.show(u, id);
      u.rule = i;
      return;
    }
    if (u.side === 0 && this.focus?.inPlay) u.order = { u: this.focus, x: 0, y: 0 };
    else if (!u.order?.u) u.order = null; // rien de spécial : il attaque le plus proche
  }

  // ---------- Ordres du joueur ----------

  /** Le doigt lâché en (x, y) : sur un ennemi, il l'attaque ; ailleurs, il y bondit. */
  command(u: Unit, x: number, y: number): 'cible' | 'sol' | null {
    if (!u.inPlay) return null;
    const v = this.foes(u).find((e) => hyp(e.x - x, e.y - y) < 36);
    if (v) {
      u.manual = 6;
      u.order = { u: v, x: v.x, y: v.y };
      this.events.push({ k: 'ring', x: v.x, y: v.y, r: 38, tone: 'or' });
      return 'cible';
    }
    u.manual = 3;
    this.dash(u, x, y);
    return 'sol';
  }

  /** Montre (ou oublie) l'ennemi que toute l'équipe doit attaquer. */
  aimAll(v: Unit | null): void {
    this.focus = v;
    for (const u of this.team(0)) if (u.order?.u) u.order = null;
    if (v) this.events.push({ k: 'ring', x: v.x, y: v.y, r: 44, tone: 'or' });
  }

  setAuto(auto: boolean): void {
    this.auto = auto;
    this.focus = null;
    for (const u of this.team(0)) {
      u.manual = 0;
      u.order = null;
    }
  }

  private dash(u: Unit, x0: number, y0: number, walk = false): void {
    let x = x0;
    let y = y0;
    const b = this.edge(x, y);
    if (b > 0.9) {
      x = this.arena.x + ((x - this.arena.x) * 0.9) / b;
      y = this.arena.y + ((y - this.arena.y) * 0.9) / b;
    }
    u.order = { x, y };
    if (!walk && u.mode === 'libre' && u.stun <= 0 && u.rest <= 0) {
      u.mode = 'fonce';
      u.t = 0.6;
      u.rest = 1;
      this.events.push({ k: 'sparks', x: u.x, y: u.y, n: 5, tone: 'bois' });
    }
  }

  // ---------- Le temps passe ----------

  step(dt: number): void {
    this.time += dt;
    for (const u of this.units) {
      u.hurt = Math.max(0, u.hurt - dt);
      if (u.fall > 0) u.fall -= dt;
      if (!u.alive) u.dead += dt;
      u.shown += (u.hp / u.max - u.shown) * Math.min(1, dt * 7);
    }
    this.units = this.units.filter((u) => !(u.decoy && u.dead > 1.4) && !(u.side === 1 && u.dead > 3 && this.wave > 0));
    if (this.over) return;
    if (this.breather > 0) {
      this.breather -= dt;
      if (this.breather <= 0) this.nextWave();
      else for (const u of this.team(0)) this.calm(u, dt);
      return;
    }
    this.webs(dt);
    for (const u of [...this.units]) if (u.alive) this.live(u, dt);
    this.spread();
    this.referee();
  }

  /** Entre deux vagues : tout le monde reprend sa place et son souffle. */
  private calm(u: Unit, dt: number): void {
    if (u.mode === 'dehors') {
      u.mode = 'libre';
      u.x = this.arena.x;
      u.y = this.arena.y;
    }
    u.mode = 'libre';
    u.z = 0;
    const n = this.opts.mine.length;
    const x = this.arena.x + (u.rank - (n - 1) / 2) * 92;
    const y = this.arena.y + this.arena.ry * 0.55;
    if (hyp(x - u.x, y - u.y) > 6) this.walk(u, x, y, 130, dt);
    else u.a += clamp(turnTo(u.a, -PI / 2), -5 * dt, 5 * dt);
  }

  private nextWave(): void {
    this.wave++;
    const specs = this.opts.waves[this.wave] ?? this.opts.next?.(this.wave);
    if (!specs) return;
    this.enter(specs, 1);
    for (const u of this.team(0)) {
      this.heal(u, u.max * (this.opts.heal ?? 0.25));
      u.order = null;
      u.fresh.clear();
      u.poison = u.stun = u.slow = 0;
    }
    this.opening();
  }

  private referee(): void {
    if (!this.team(0).length) this.over = 'perdu';
    else if (!this.team(1).length) {
      this.zones = [];
      if (this.opts.next || this.wave + 1 < this.opts.waves.length) {
        this.breather = 1.9;
        this.sound('vague');
      } else this.over = 'gagne';
    } else if (this.time > MAX_TIME * (this.wave + 1)) {
      // personne n'arrive à finir : le camp le moins blessé l'emporte
      const left = (side: 0 | 1) => this.team(side).reduce((n, u) => n + u.hp / u.max, 0);
      if (left(0) > left(1)) for (const v of this.team(1)) this.hit(v, 1e6, null, { pierce: true });
      else this.over = 'perdu';
    }
  }

  private webs(dt: number): void {
    for (const z of this.zones) {
      z.t += dt;
      z.next -= dt;
      const bite = z.next <= 0;
      for (const v of this.units) {
        if (v.side === z.side || !v.inPlay || v.mode === 'saut' || hyp(v.x - z.x, v.y - z.y) > z.r) continue;
        v.slow = Math.max(v.slow, 0.15);
        if (v.mode === 'elan') this.cancel(v, 4);
        if (!bite) continue;
        z.by.talentOn = Math.max(z.by.talentOn, 0.05);
        this.hit(v, z.by.force * 0.42, z.by, { quiet: true });
        if (z.by.spec.power === 'venin') this.envenom(v, 3, 4);
      }
      if (bite) z.next = 0.9;
    }
    this.zones = this.zones.filter((z) => z.t < z.d);
  }

  private cancel(v: Unit, next: number): void {
    v.mode = 'libre';
    v.danger = null;
    v.strongIn = next;
  }

  /** Cartes qui travaillent toutes seules avec le temps. */
  private passive(u: Unit, dt: number): void {
    const before = u.every;
    u.every += dt;
    const beat = (s: number) => Math.floor(before / s) !== Math.floor(u.every / s);
    if (u.has('rosee') && beat(1)) {
      this.heal(u, u.max * (0.0045 + 0.0025 * u.has('rosee')), true);
      this.events.push({ k: 'sparks', x: u.x, y: u.y, n: 1, tone: 'vert' });
    }
    if (u.has('bouclier') && beat(11)) {
      this.bubbleShield(u, u.max * (0.055 + 0.027 * u.has('bouclier')));
      this.show(u, 'bouclier');
    }
    if (u.has('cercle') && beat(15)) {
      for (const v of [u, ...this.friends(u)]) this.bubbleShield(v, v.max * (0.03 + 0.016 * u.has('cercle')));
      this.show(u, 'cercle');
    }
    if (u.has('soigneur') && beat(4)) {
      const v = best([u, ...this.friends(u)], (w) => -w.hp / w.max)!;
      if (v.hp < v.max * 0.9) {
        this.show(u, 'soigneur');
        if (v !== u) this.events.push({ k: 'line', x: u.x, y: u.y, x2: v.x, y2: v.y, tone: 'vert' });
        this.heal(v, v.max * (0.026 + 0.012 * u.has('soigneur')));
      }
    }
    u.hidden = Math.max(0, u.hidden - dt);
    u.hideCd = Math.max(0, u.hideCd - dt);
    u.crackT = Math.max(0, u.crackT - dt);
    if (u.crackT <= 0) u.cracks = 0;
    if (u.echo) {
      u.echo.t -= dt;
      if (u.echo.t <= 0) {
        const e = u.echo;
        u.echo = null;
        this.show(u, 'echo');
        const c = this.near(e, this.foes(u));
        if (c) {
          this.events.push({ k: 'line', x: u.x, y: u.y, x2: c.x, y2: c.y, tone: 'blanc' });
          u.talentOn = Math.max(u.talentOn, 0.1);
          this.hit(c, u.force * e.k, u, { big: true });
        }
      }
    }
  }

  private live(u: Unit, dt: number): void {
    const { arena } = this;
    u.t -= dt;
    u.cd -= dt * (u.trip > 0 ? 1 - u.tripBy : 1) * (u.slow > 0 ? 0.6 : 1);
    u.stun = Math.max(0, u.stun - dt);
    u.slow = Math.max(0, u.slow - dt);
    u.trip = Math.max(0, u.trip - dt);
    u.lunge = Math.max(0, u.lunge - dt);
    u.rest = Math.max(0, u.rest - dt);
    u.back = Math.max(0, u.back - dt);
    if (u.decoy) {
      u.decoyLeft -= dt;
      if (u.decoyLeft <= 0) {
        u.alive = false;
        u.mode = 'ko';
        u.dead = 0.6;
      }
      return;
    }
    if (u.mode === 'dehors') {
      if (u.t > 0) return;
      const a = Math.atan2(u.y - arena.y, u.x - arena.x);
      u.x = arena.x + Math.cos(a) * arena.rx * 0.84;
      u.y = arena.y + Math.sin(a) * arena.ry * 0.84;
      u.mode = 'libre';
      u.a = a + PI;
      return;
    }
    this.passive(u, dt);
    if (u.poison > 0) {
      u.poisonT -= dt;
      if (u.poisonT <= 0) {
        u.poisonT = 0.8;
        u.poison--;
        this.hit(u, u.poisonDmg, null, { quiet: true, pierce: true });
        this.events.push({ k: 'sparks', x: u.x, y: u.y, n: 3, tone: 'vert' });
        if (!u.alive) return;
      }
    }
    const rate = (u.side ? 1 / GAUGE.foe : 1 / GAUGE.mine) * (u.spec.style ? STYLES[u.spec.style].gauge : 1) * (u.has('furie') ? 1.15 + 0.12 * u.has('furie') : 1);
    u.gauge = Math.min(1, u.gauge + dt * rate);
    u.full = u.gauge >= 1 ? u.full + dt : 0;
    u.talentOn = Math.max(0, u.talentOn - dt);
    u.bubbleT = Math.max(0, u.bubbleT - dt);
    // recul, et chute si on est poussé trop fort au bord
    const kv = hyp(u.kx, u.ky);
    if (kv > 4) {
      u.x += u.kx * dt;
      u.y += u.ky * dt;
      const f = Math.exp(-4.2 * dt);
      u.kx *= f;
      u.ky *= f;
    }
    const b = this.edge(u.x, u.y);
    if (b > 1 && kv > 95 && u.mode !== 'saut') return this.offStump(u);
    if (b > 0.95 && u.mode !== 'saut') {
      u.x = arena.x + ((u.x - arena.x) * 0.95) / b;
      u.y = arena.y + ((u.y - arena.y) * 0.95) / b;
    }
    if (u.stun > 0 && u.mode !== 'saut') {
      if (u.mode === 'elan') this.cancel(u, 3);
      u.mode = 'libre';
      return;
    }
    if (this.special(u, dt)) return;

    this.technique(u);
    this.brain(u, dt);
    if (u.mode !== 'libre' && u.mode !== 'fonce') return;
    const speed = u.speed * (u.slow > 0 ? 0.25 : 1) * (u.trip > 0 ? 0.6 : 1);
    if (u.mode === 'fonce') {
      const o = u.order;
      const d = o ? hyp(o.x - u.x, o.y - u.y) : 0;
      if (!o || o.u || d < 6 || u.t <= 0) u.mode = 'libre';
      else {
        const a = Math.atan2(o.y - u.y, o.x - u.x);
        u.a += clamp(turnTo(u.a, a), -14 * dt, 14 * dt);
        const v = Math.min(d / dt, u.slow > 0 ? 80 : 255);
        u.x += Math.cos(a) * v * dt;
        u.y += Math.sin(a) * v * dt;
        u.steps += dt * 26;
        return;
      }
    }
    if (u.order?.u && (!u.order.u.inPlay || (u.order.u.hidden > 0 && u.manual <= 0))) u.order = null;
    if (u.order && !u.order.u) {
      // aller à un endroit, y rester un instant
      const o = u.order;
      if (hyp(o.x - u.x, o.y - u.y) > 8) return this.walk(u, o.x, o.y, speed * 1.2, dt);
      o.wait = (o.wait ?? 0.35) - dt;
      if (o.wait <= 0) u.order = null;
      return;
    }
    const c = u.order?.u ?? this.near(u, this.foes(u));
    if (!c) return;
    const d = hyp(c.x - u.x, c.y - u.y);
    const a = Math.atan2(c.y - u.y, c.x - u.x);
    if (u.spec.style && this.windUp(u, c, d, a, dt)) return;
    if (d > REACH) {
      // on contourne un peu pour ne pas s'empiler
      const crowd = this.friends(u).filter((v) => hyp(v.x - c.x, v.y - c.y) < 60).length;
      const turn = crowd ? (u.rank % 2 ? 1 : -1) * Math.min(1, crowd * 0.6) * (d < 120 ? 1 : 0.3) : 0;
      this.walk(u, u.x + Math.cos(a + turn) * 40, u.y + Math.sin(a + turn) * 40, speed, dt);
      return;
    }
    u.a += clamp(turnTo(u.a, a), -6 * dt, 6 * dt);
    if (u.cd <= 0 && Math.abs(turnTo(u.a, a)) < 0.5) this.strike(u, c, a);
  }

  /** Un coup normal. */
  private strike(u: Unit, c: Unit, a: number): void {
    const n = (id: CardId) => u.has(id);
    const pace = this.rand(0.85, 1.05) * (1.1 - u.spec.stats.agilite / 500);
    u.cd = pace;
    this.claw(u);
    const behind = Math.abs(turnTo(c.a, a)) < 1 && !c.decoy;
    const dizzy = c.stun > 0.4;
    let k = (behind ? 1.5 + 0.2 * n('embuscade') : n('embuscade') ? 1.13 : 1) * (dizzy ? 2 : 1) * this.rand(0.9, 1.1);
    let big = dizzy;
    let show: CardId | null = behind && n('embuscade') ? 'embuscade' : null;
    if (n('serie')) {
      u.chain = u.chainOn === c ? Math.min(5, u.chain + 1) : 0;
      u.chainOn = c;
      k *= 1.02 + u.chain * (0.035 + 0.02 * n('serie'));
      if (u.chain === 4) show = 'serie';
    }
    if (n('critique') && this.rng.chance(0.09 + 0.045 * n('critique'))) {
      k *= 2.4;
      big = true;
      show = 'critique';
    }
    if (n('premier') && !c.decoy && !u.fresh.has(c)) {
      k *= 1.7 + 0.35 * n('premier');
      big = true;
      show = 'premier';
      u.fresh.set(c, this.time);
    }
    if (u.ambush) {
      u.ambush = false;
      u.hidden = 0;
      k *= 1.9;
      big = true;
    }
    this.show(u, show);
    const dealt = this.hit(c, u.force * k, u, { big, blow: true, back: behind });
    if (behind && u.side === 0 && this.rng.chance(0.4)) this.text(c.x, c.y - 34, 'Dans le dos !', 'or', 15);
    this.push(c, a, 45);
    u.gauge = Math.min(1, u.gauge + 0.03);
    c.gauge = Math.min(1, c.gauge + 0.02);
    if (u.spec.power === 'pince') this.trip(c, 0.6, 0.3);
    if (dealt && n('croc')) this.trip(c, 1.6, 0.2 + 0.08 * n('croc'));
    if (dealt && n('brise')) {
      c.cracks = Math.min(12 + 4 * n('brise'), c.cracks + 3 + n('brise'));
      c.crackT = 4;
      if (u.blows % 4 === 0) this.show(u, 'brise');
    }
    u.blows++;
    if (n('bousculade') && u.blows % 3 === 0) {
      this.show(u, 'bousculade');
      const out = Math.atan2(c.y - this.arena.y, c.x - this.arena.x);
      this.push(c, a + turnTo(a, out) * 0.5, 230 + 50 * n('bousculade'));
      this.hit(c, u.force * (0.12 + 0.08 * n('bousculade')), u, { quiet: true });
    }
    if (n('eclabousse')) {
      for (const w of this.foes(u)) {
        if (w === c || hyp(w.x - c.x, w.y - c.y) > 78) continue;
        this.show(u, 'eclabousse');
        this.hit(w, u.force * (0.25 + 0.13 * n('eclabousse')), u, { quiet: true, blow: true });
      }
    }
    if (n('harcele')) u.back = pace * 0.6;
    // Premier sang : les ennemis redeviennent « neufs » après un moment
    for (const [v, t] of u.fresh) if (this.time - t > 11) u.fresh.delete(v);
  }

  private trip(v: Unit, t: number, by: number): void {
    v.trip = Math.max(v.trip, t);
    v.tripBy = Math.max(by, v.trip > 0 ? v.tripBy : 0);
  }

  /** Les adversaires annoncent un coup fort : on a une seconde pour sortir de la zone rouge. */
  private windUp(u: Unit, c: Unit, d: number, a: number, dt: number): boolean {
    u.strongIn -= dt;
    if (u.strongIn > 0 || d > 112 || u.slow > 0 || this.units.filter((v) => v.mode === 'elan').length >= 2) return false;
    const round = u.spec.family === 'araignee' || u.spec.family === 'sauteur';
    u.mode = 'elan';
    u.t = WINDUP;
    u.a = a;
    u.danger = round ? { shape: 'rond', x: c.x, y: c.y, r: 50, a: 0, o: 0 } : { shape: 'cone', x: u.x, y: u.y, a, r: 104, o: 0.62 };
    u.aimed = this.foes(u).filter((v) => inDanger(u.danger!, v));
    // il réagit plus ou moins vite, et parfois trop tard
    for (const v of u.aimed) v.reflex = (v.has('reflexe') ? this.rand(0.22, 0.75) - 0.08 * v.has('reflexe') : this.rand(0.55, 1.3)) - 0.04 - v.agility / 1100;
    this.sound('alerte');
    return true;
  }

  private strong(u: Unit): void {
    const z = u.danger!;
    const list = this.foes(u);
    u.x += z.shape === 'rond' ? (z.x - u.x) * 0.6 : Math.cos(z.a) * 34;
    u.y += z.shape === 'rond' ? (z.y - u.y) * 0.6 : Math.sin(z.a) * 34;
    u.lunge = 0.2;
    const st = STYLES[u.spec.style!];
    let hits = 0;
    for (const v of list) {
      if (v.mode === 'saut' || !inDanger(z, v)) continue;
      hits++;
      v.stats.taken++;
      this.hit(v, u.force * st.strong, u, { big: true, strong: true, blow: false });
      this.push(v, z.shape === 'cone' ? z.a : Math.atan2(v.y - z.y, v.x - z.x), 420);
      this.stun(v, 0.35);
    }
    for (const v of u.aimed) if (v.inPlay && !inDanger(z, v)) v.stats.dodged++;
    u.mode = 'libre';
    u.danger = null;
    u.strongIn = this.rand(...st.every);
    if (hits) return;
    this.stun(u, 2);
    this.sound('esquive');
    this.text(u.x, u.y - 26, 'Raté !', 'vert', 20);
  }

  /** Mouvements spéciaux en cours (charge, éclair, saut, élan…). Vrai si l'insecte ne fait rien d'autre. */
  private special(u: Unit, dt: number): boolean {
    switch (u.mode) {
      case 'charge':
        u.x += Math.cos(u.a) * 430 * dt;
        u.y += Math.sin(u.a) * 430 * dt;
        u.steps += dt * 30;
        for (const v of this.foes(u)) {
          if (u.touched.includes(v) || hyp(v.x - u.x, v.y - u.y) >= 46) continue;
          u.touched.push(v);
          this.hit(v, u.force * (u.spec.power === 'chargeForte' ? 2.5 : 2.1), u, { big: true });
          this.push(v, Math.atan2(v.y - u.y, v.x - u.x) * 0.3 + u.a * 0.7, 1000);
          this.stun(v, u.spec.power === 'assomme' ? 1.4 : 0.5);
        }
        if (u.t <= 0 || this.edge(u.x, u.y) > 0.93) u.mode = 'libre';
        return true;
      case 'eclair': {
        const c = u.target;
        if (u.t < 0.45 - u.hits * 0.15 && u.hits < 3) {
          u.hits++;
          if (c?.inPlay) {
            u.a = Math.atan2(c.y - u.y, c.x - u.x);
            this.claw(u);
            this.hit(c, u.force * (u.spec.power === 'eclairFort' ? 1.25 : 1.02), u, { big: u.hits === 3 });
          }
        }
        if (u.t <= 0) u.mode = 'libre';
        return true;
      }
      case 'dard': {
        const c = u.target;
        if (u.t > 0) return true;
        u.mode = 'libre';
        if (!c?.inPlay || hyp(c.x - u.x, c.y - u.y) > 230) return true;
        u.a = Math.atan2(c.y - u.y, c.x - u.x);
        u.x = c.x - Math.cos(u.a) * 44;
        u.y = c.y - Math.sin(u.a) * 44;
        u.lunge = 0.2;
        if (u.spec.talent === 'tete') {
          this.hit(c, u.force * 1.8, u, { big: true });
          this.push(c, u.a, 420);
          return true;
        }
        this.hit(c, u.force * 1.1, u, { big: true });
        this.envenom(c, 6, (u.spec.power === 'veninFort' ? 0.5 : 0.34) * u.force);
        this.text(c.x, c.y - 40, 'Empoisonné', 'vert', 16);
        return true;
      }
      case 'saut': {
        const s = u.spot;
        const p = 1 - Math.max(0, u.t) / s.d;
        u.z = Math.sin(p * PI) * 60;
        u.x = s.sx + (s.x - s.sx) * p;
        u.y = s.sy + (s.y - s.sy) * p;
        if (u.t <= 0) this.land(u);
        return true;
      }
      case 'elan':
        if (u.danger!.shape === 'cone') {
          u.danger!.x = u.x;
          u.danger!.y = u.y;
        }
        if (u.t <= 0) this.strong(u);
        return true;
      default:
        return false;
    }
  }

  private walk(u: Unit, x: number, y: number, v: number, dt: number): void {
    const a = Math.atan2(y - u.y, x - u.x);
    const e = turnTo(u.a, a);
    u.a += clamp(e, -5.5 * dt, 5.5 * dt);
    const k = v * (Math.abs(e) > 1.4 ? 0.35 : 1);
    u.x += Math.cos(a) * k * dt;
    u.y += Math.sin(a) * k * dt;
    u.steps += (dt * k) / 6;
  }

  /** On ne se marche pas dessus. */
  private spread(): void {
    const list = this.units.filter((u) => u.inPlay && u.mode !== 'saut' && u.mode !== 'charge');
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = hyp(dx, dy) || 1;
        const m = 43 - d;
        if (m <= 0) continue;
        a.x -= ((dx / d) * m) / 2;
        a.y -= ((dy / d) * m) / 2;
        b.x += ((dx / d) * m) / 2;
        b.y += ((dy / d) * m) / 2;
      }
    }
  }
}

/** Joue tout le combat d'un coup, sans dessin (équilibrage et tests). */
export function playOut(m: Melee, dt = 1 / 30, limit = 3000): Melee {
  while (!m.over && m.time < limit) {
    m.step(dt);
    m.events = [];
  }
  return m;
}
