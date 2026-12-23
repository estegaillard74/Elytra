import { FAMILIES } from './families';
import { clamp, expressed } from './genetics';
import { effectiveStats } from './lifecycle';
import { damageFactor, dodgeFactor, personalityOf, type PersonalityId } from './personality';
import type { Rng } from './rng';
import { powerOf, talentOf } from './powers';
import type { Family, FamilyId, GameState, Insect, PowerId, Stats, TalentId, TechniqueId } from './types';

export type FightAction = 'attaquer' | 'esquiver' | 'defendre' | 'talent' | 'technique';

export interface Fighter {
  id: string;
  name: string;
  family: FamilyId;
  stats: Stats;
  hasHorns: boolean;
  /** Talent de combat (null : aucun). Absent : celui de la famille. */
  talent?: TalentId | null;
  power?: PowerId;
  personality: PersonalityId;
  /** Multiplicateur de dégâts (encouragé par un ami…). */
  bonus?: number;
  hp: number;
  maxHp: number;
  talentCooldown: number;
  /** Technique apprise d'un champion ; retirée dès qu'elle a servi (une fois par combat). */
  technique?: TechniqueId;
  /** Tours où il ne peut rien faire (toile, peur, assommé). */
  stunned?: number;
  /** Tours de poison restants, et dégâts par tour. */
  poison?: number;
  poisonDmg?: number;
  /** Façon de se battre d'un adversaire. Absente : il choisit au hasard, sans coup fort. */
  style?: FightStyle;
  /** Tours avant d'annoncer son prochain coup fort. */
  charge?: number;
  /** Coup fort annoncé : il part au prochain tour. */
  strong?: boolean;
  /** Il vient d'esquiver un coup fort : sa prochaine attaque touche à coup sûr et fait plus mal. */
  opening?: boolean;
  /** Puissance de cette riposte (×1,3 si absente, plus après un contre-bond). */
  openingPower?: number;
}

/** Façon de se battre des adversaires de l'arène. */
export type FightStyle = 'equilibre' | 'prudent' | 'vif' | 'brutal' | 'ruse';

export interface StyleInfo {
  label: string;
  text: string;
  /** Chances d'attaquer, de se protéger et d'esquiver ; le reste est pour le talent. */
  attack: number;
  defend: number;
  dodge: number;
  /** Nombre de tours (de / à) entre deux coups forts. */
  every: [number, number];
  /** Puissance du coup fort. */
  strong: number;
}

export const STYLES: Record<FightStyle, StyleInfo> = {
  equilibre: { label: 'Équilibré', text: 'Un peu de tout.', attack: 0.6, defend: 0.15, dodge: 0.1, every: [3, 4], strong: 1.8 },
  prudent: { label: 'Prudent', text: 'Se protège beaucoup et se soigne.', attack: 0.4, defend: 0.35, dodge: 0.1, every: [3, 4], strong: 2 },
  vif: { label: 'Vif', text: 'Esquive souvent et frappe fort à répétition.', attack: 0.5, defend: 0.05, dodge: 0.25, every: [2, 3], strong: 1.6 },
  brutal: { label: 'Brutal', text: 'Coups forts terribles, mais il se protège peu.', attack: 0.75, defend: 0.05, dodge: 0.05, every: [3, 4], strong: 2.4 },
  ruse: { label: 'Rusé', text: 'Utilise son talent dès qu\'il le peut.', attack: 0.35, defend: 0.15, dodge: 0.1, every: [3, 5], strong: 1.8 },
};

/** Riposte après avoir esquivé un coup fort. */
export const OPENING_FACTOR = 1.3;

export const TALENT_COOLDOWN = 3;
const CHARGE_FACTOR = 1.8;
const CHARGE_STRONG = 2.2;
const POISON_TURNS = 3;
const DODGE_FACTOR = 0.4;
/** Techniques des champions (voir core/techniques.ts). */
const SHELL_HEAL = 0.25;
const LEAP_FACTOR = 2;
const BLADE_FACTOR = 0.9;
const PEAK_POISON = { turns: 4, dmg: 8 };
const DEFEND_FACTOR = 0.5;
const DEFEND_HEAL = 5;
const DEFEAT_HEALTH_LOSS = 20;
const DEFEAT_HEALTH_FLOOR = 10;

export const ACTION_LABELS: Record<FightAction, string> = {
  attaquer: 'Attaquer',
  esquiver: 'Esquiver',
  defendre: 'Se protéger',
  talent: 'Talent',
  technique: 'Technique',
};

export function makeFighter(insect: Insect, family: Family): Fighter {
  const stats = effectiveStats(insect, family);
  const maxHp = 50 + stats.endurance;
  const talent = talentOf(insect);
  return {
    id: insect.id,
    name: insect.name,
    family: family.id,
    stats,
    hasHorns: family.id === 'scarabee' && expressed(family, insect.genome).cornes?.id !== 'aucune',
    talent,
    technique: insect.technique,
    power: powerOf(insect),
    personality: personalityOf(insect),
    hp: maxHp,
    maxHp,
    talentCooldown: 0,
    stunned: 0,
    poison: 0,
    poisonDmg: 0,
  };
}

/** Début du combat : pouvoirs qui agissent tout de suite (peur, poils urticants). */
export function startFight(player: Fighter, enemy: Fighter): { player: Fighter; enemy: Fighter; log: string[] } {
  const p = { ...player, stats: { ...player.stats } };
  const e = { ...enemy, stats: { ...enemy.stats } };
  const log: string[] = [];
  for (const [a, d] of [[p, e], [e, p]] as const) {
    if (a.power === 'peur') {
      d.stunned = Math.max(d.stunned ?? 0, 1);
      log.push(`${a.name} fait peur à ${d.name}, qui n'ose pas attaquer.`);
    }
    if (a.power === 'urticant') {
      d.stats.agilite = Math.max(1, d.stats.agilite - 10);
      log.push(`Les poils de ${a.name} piquent ${d.name} : −10 d'agilité.`);
    }
  }
  return { player: p, enemy: e, log };
}

function hasTalent(f: Fighter): boolean {
  if (f.talent !== undefined) return f.talent !== null;
  return FAMILIES[f.family].talent === 'eclair' || f.hasHorns;
}

function talentKind(f: Fighter): TalentId {
  return f.talent ?? FAMILIES[f.family].talent;
}

export function availableActions(f: Fighter): FightAction[] {
  const out: FightAction[] = ['attaquer', 'esquiver', 'defendre'];
  if (f.talentCooldown === 0 && hasTalent(f)) out.push('talent');
  if (f.technique) out.push('technique');
  return out;
}

export function hitChance(attacker: Fighter, defender: Fighter): number {
  let c = 0.75 + (attacker.stats.agilite - defender.stats.agilite) / 200;
  if (attacker.power === 'premier') c += 0.1;
  if (defender.power === 'esquive') c -= 0.12;
  return clamp(c, 0.3, 0.95);
}

export function damage(attacker: Fighter): number {
  let d = (5 + attacker.stats.force / 5) * damageFactor(attacker.personality ?? 'calme') * (attacker.bonus ?? 1);
  // l'Atlas frappe plus fort quand il est blessé
  if (attacker.power === 'rage' && attacker.hp < attacker.maxHp / 2) d *= 1.3;
  return Math.round(d);
}

/** Prépare un adversaire de l'arène : sa façon de se battre, ses points de vie et son premier coup fort. */
export function withStyle(f: Fighter, style: FightStyle, rng: Rng, hp = 1): Fighter {
  const maxHp = Math.round(f.maxHp * hp);
  return { ...f, maxHp, hp: maxHp, style, charge: rng.int(...STYLES[style].every) - 1, strong: false };
}

function enemyChoice(enemy: Fighter, rng: Rng): Move {
  const roll = rng.next();
  if (enemy.style) {
    if (enemy.strong) return 'fort';
    const st = STYLES[enemy.style];
    if (roll < st.attack) return 'attaquer';
    if (roll < st.attack + st.defend) return 'defendre';
    if (roll < st.attack + st.defend + st.dodge) return 'esquiver';
    return availableActions(enemy).includes('talent') ? 'talent' : 'attaquer';
  }
  if (roll < 0.6) return 'attaquer';
  if (roll < 0.8) return 'defendre';
  if (roll < 0.9) return 'esquiver';
  return availableActions(enemy).includes('talent') ? 'talent' : 'attaquer';
}

/** Ce que fait un combattant pendant un tour (le coup fort est réservé aux adversaires ; « intouchable » : contre-bond). */
type Move = FightAction | 'fort' | 'intouchable';

const TALENT_LOG: Record<TalentId, string> = {
  charge: 'charge, tête en avant !',
  eclair: 'frappe deux fois comme l\'éclair !',
  toile: 'lance sa toile !',
  dard: 'pique avec son dard !',
  bond: 'bondit !',
  jet: 'lance un jet brûlant !',
};

/** Les coups de `a` sur `d`, selon l'action de chacun. */
function strike(a: Fighter, d: Fighter, aAction: Move, dAction: Move, rng: Rng, log: string[]): void {
  if (aAction === 'esquiver' || aAction === 'defendre' || aAction === 'intouchable') return;
  const special = aAction === 'technique' ? a.technique : undefined;
  if (dAction === 'intouchable') {
    log.push(`${d.name} bondit hors de portée.`);
    return;
  }
  const isTalent = aAction === 'talent';
  const kind = isTalent ? talentKind(a) : null;
  // le bond ne laisse ni esquiver ni se protéger ; la pince empêche d'esquiver ; le jet traverse la protection
  const canDodge = kind !== 'bond' && a.power !== 'pince';
  const canBlock = kind !== 'bond' && kind !== 'jet';
  let chance = hitChance(a, d);
  if (aAction === 'fort') {
    log.push(`${a.name} lance son coup fort !`);
    // l'esquive annoncée marche toujours, et ouvre une riposte
    if (dAction === 'esquiver') {
      d.opening = true;
      log.push(`${d.name} l'évite de justesse : riposte prête !`);
      return;
    }
  }
  const riposte = a.opening === true;
  if (riposte) {
    a.opening = false;
    chance = 1;
  } else if (dAction === 'esquiver' && canDodge) chance *= d.personality ? dodgeFactor(d.personality) : DODGE_FACTOR;
  if (special) chance = 1;
  const blows = kind === 'eclair' || special === 'lames' ? 2 : 1;
  if (kind) log.push(`${a.name} ${TALENT_LOG[kind]}`);
  for (let k = 0; k < blows && d.hp > 0; k++) {
    if (!rng.chance(chance)) {
      log.push(dAction === 'esquiver' && canDodge ? `${d.name} esquive.` : `${a.name} rate son coup.`);
      continue;
    }
    let dmg = damage(a);
    if (riposte) dmg *= a.openingPower ?? OPENING_FACTOR;
    if (aAction === 'fort' && a.style) dmg *= STYLES[a.style].strong;
    if (kind === 'charge') dmg *= a.power === 'chargeForte' ? CHARGE_STRONG : CHARGE_FACTOR;
    if (kind === 'eclair' && a.power === 'eclairFort') dmg *= 1.25;
    if (kind === 'bond') dmg *= 1.2;
    if (kind === 'jet') dmg *= 1.4;
    if (special === 'lames') dmg *= BLADE_FACTOR;
    if (kind === 'toile' || kind === 'dard') dmg *= 0.7;
    if (dAction === 'defendre' && canBlock) dmg *= DEFEND_FACTOR;
    if (d.power === 'encaisse') dmg *= 0.75;
    dmg = Math.max(1, Math.round(dmg));
    d.hp = Math.max(0, d.hp - dmg);
    log.push(`${a.name} touche ${d.name} : −${dmg} PV.`);
    if (kind === 'toile' || (kind === 'charge' && a.power === 'assomme')) {
      d.stunned = Math.max(d.stunned ?? 0, 1);
      log.push(kind === 'toile' ? `${d.name} est pris dans la toile.` : `${d.name} est assommé.`);
    }
    if (kind === 'dard' || (kind === 'toile' && a.power === 'venin')) {
      d.poison = POISON_TURNS;
      d.poisonDmg = Math.round((a.power === 'veninFort' ? 8 : 4) + a.stats.force / 20);
      log.push(`${d.name} est empoisonné.`);
    }
    if (special === 'venin') {
      d.poison = PEAK_POISON.turns;
      d.poisonDmg = Math.round(PEAK_POISON.dmg + a.stats.force / 20);
      log.push(`${d.name} reçoit le venin des cimes.`);
    }
  }
  if (riposte) delete a.openingPower;
}

export function resolveTurn(
  player: Fighter,
  enemy: Fighter,
  playerAction: FightAction,
  rng: Rng,
): { player: Fighter; enemy: Fighter; log: string[]; winner: 'player' | 'enemy' | null } {
  if (!availableActions(player).includes(playerAction)) throw new Error('Action impossible pour l\'instant');
  const p = { ...player, stats: { ...player.stats } };
  const e = { ...enemy, stats: { ...enemy.stats } };
  const log: string[] = [];
  const stuck = { p: (p.stunned ?? 0) > 0, e: (e.stunned ?? 0) > 0 };
  let pAction: Move | 'rien' = stuck.p ? 'rien' : playerAction;
  let eAction: Move | 'rien' = stuck.e ? 'rien' : enemyChoice(e, rng);
  const technique = pAction === 'technique' ? p.technique : undefined;
  if (technique === 'carapace') {
    p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * SHELL_HEAL));
    log.push(`${p.name} rentre dans sa carapace et reprend des forces.`);
    pAction = 'defendre';
  } else if (technique === 'contre') {
    p.opening = true;
    p.openingPower = LEAP_FACTOR;
    log.push(`${p.name} prend son élan : riposte prête !`);
    pAction = 'intouchable';
  } else if (technique === 'fil') {
    log.push(`${p.name} entoure ${e.name} d'un fil de soie.`);
    // ce tour et le suivant : la fin du tour lui en retire un
    e.stunned = (e.stunned ?? 0) + 2;
    stuck.e = true;
    eAction = 'rien';
  }
  if (e.strong && stuck.e) log.push(`${e.name} perd son élan : pas de coup fort.`);
  if (e.style) {
    // le coup fort est parti (ou perdu) : on compte jusqu'au suivant
    if (e.strong) e.charge = rng.int(...STYLES[e.style].every);
    e.strong = false;
  }
  for (const [f, action] of [[p, pAction], [e, eAction]] as const) {
    if (action === 'rien') {
      log.push(`${f.name} ne peut pas bouger ce tour-ci.`);
    } else if (action === 'defendre') {
      f.hp = Math.min(f.maxHp, f.hp + DEFEND_HEAL);
      log.push(`${f.name} se protège.`);
    } else if (action === 'esquiver') {
      log.push(`${f.name} se prépare à esquiver.`);
    }
  }
  if (pAction !== 'rien' && technique !== 'fil') strike(p, e, pAction, eAction === 'rien' ? 'attaquer' : eAction, rng, log);
  if (e.hp > 0 && eAction !== 'rien') strike(e, p, eAction, pAction === 'rien' ? 'attaquer' : pAction, rng, log);
  if (technique) delete p.technique;
  for (const [f, action, wasStuck] of [[p, pAction, stuck.p], [e, eAction, stuck.e]] as const) {
    if (action === 'talent') f.talentCooldown = TALENT_COOLDOWN;
    else f.talentCooldown = Math.max(0, f.talentCooldown - 1);
    if (wasStuck) f.stunned = Math.max(0, (f.stunned ?? 0) - 1);
    if ((f.poison ?? 0) > 0 && f.hp > 0) {
      f.hp = Math.max(0, f.hp - (f.poisonDmg ?? 0));
      f.poison = (f.poison ?? 0) - 1;
      log.push(`Le poison fait −${f.poisonDmg} PV à ${f.name}.`);
    }
  }
  if (e.style && e.hp > 0 && p.hp > 0) {
    e.charge = (e.charge ?? 0) - 1;
    if (e.charge <= 0) {
      e.strong = true;
      log.push(`${e.name} prépare un coup fort !`);
    }
  }
  const winner = e.hp <= 0 ? 'player' : p.hp <= 0 ? 'enemy' : null;
  if (winner === 'player') log.push(`${e.name} abandonne. Victoire !`);
  if (winner === 'enemy') log.push(`${p.name} abandonne. Défaite…`);
  return { player: p, enemy: e, log, winner };
}

/** Fin de combat : trophée et gains, ou blessure (jamais mortelle). */
export function applyFightResult(s: GameState, insectId: string, won: boolean, reward: number): GameState {
  const out = structuredClone(s);
  const insect = out.insects.find((i) => i.id === insectId);
  if (!insect) throw new Error('Insecte introuvable');
  if (won) {
    insect.trophies += 1;
    out.money += reward;
  } else {
    insect.needs.sante = Math.max(Math.min(insect.needs.sante, DEFEAT_HEALTH_FLOOR), insect.needs.sante - DEFEAT_HEALTH_LOSS);
  }
  return out;
}
