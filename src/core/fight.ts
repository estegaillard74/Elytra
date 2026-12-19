import { FAMILIES } from './families';
import { clamp, expressed } from './genetics';
import { effectiveStats } from './lifecycle';
import { damageFactor, dodgeFactor, personalityOf, type PersonalityId } from './personality';
import type { Rng } from './rng';
import { powerOf, talentOf } from './powers';
import type { Family, FamilyId, GameState, Insect, PowerId, Stats, TalentId } from './types';

export type FightAction = 'attaquer' | 'esquiver' | 'defendre' | 'talent';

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
  /** Tours où il ne peut rien faire (toile, peur, assommé). */
  stunned?: number;
  /** Tours de poison restants, et dégâts par tour. */
  poison?: number;
  poisonDmg?: number;
}

export const TALENT_COOLDOWN = 3;
const CHARGE_FACTOR = 1.8;
const CHARGE_STRONG = 2.2;
const POISON_TURNS = 3;
const DODGE_FACTOR = 0.4;
const DEFEND_FACTOR = 0.5;
const DEFEND_HEAL = 5;
const DEFEAT_HEALTH_LOSS = 20;
const DEFEAT_HEALTH_FLOOR = 10;

export const ACTION_LABELS: Record<FightAction, string> = {
  attaquer: 'Attaquer',
  esquiver: 'Esquiver',
  defendre: 'Se protéger',
  talent: 'Talent',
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

function enemyChoice(enemy: Fighter, rng: Rng): FightAction {
  const roll = rng.next();
  if (roll < 0.6) return 'attaquer';
  if (roll < 0.8) return 'defendre';
  if (roll < 0.9) return 'esquiver';
  return availableActions(enemy).includes('talent') ? 'talent' : 'attaquer';
}

const TALENT_LOG: Record<TalentId, string> = {
  charge: 'charge, tête en avant !',
  eclair: 'frappe deux fois comme l\'éclair !',
  toile: 'lance sa toile !',
  dard: 'pique avec son dard !',
  bond: 'bondit !',
  jet: 'lance un jet brûlant !',
};

/** Les coups de `a` sur `d`, selon l'action de chacun. */
function strike(a: Fighter, d: Fighter, aAction: FightAction, dAction: FightAction, rng: Rng, log: string[]): void {
  if (aAction === 'esquiver' || aAction === 'defendre') return;
  const isTalent = aAction === 'talent';
  const kind = isTalent ? talentKind(a) : null;
  // le bond ne laisse ni esquiver ni se protéger ; la pince empêche d'esquiver ; le jet traverse la protection
  const canDodge = kind !== 'bond' && a.power !== 'pince';
  const canBlock = kind !== 'bond' && kind !== 'jet';
  let chance = hitChance(a, d);
  if (dAction === 'esquiver' && canDodge) chance *= d.personality ? dodgeFactor(d.personality) : DODGE_FACTOR;
  const blows = kind === 'eclair' ? 2 : 1;
  if (kind) log.push(`${a.name} ${TALENT_LOG[kind]}`);
  for (let k = 0; k < blows && d.hp > 0; k++) {
    if (!rng.chance(chance)) {
      log.push(dAction === 'esquiver' && canDodge ? `${d.name} esquive.` : `${a.name} rate son coup.`);
      continue;
    }
    let dmg = damage(a);
    if (kind === 'charge') dmg *= a.power === 'chargeForte' ? CHARGE_STRONG : CHARGE_FACTOR;
    if (kind === 'eclair' && a.power === 'eclairFort') dmg *= 1.25;
    if (kind === 'bond') dmg *= 1.2;
    if (kind === 'jet') dmg *= 1.4;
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
  }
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
  const pAction: FightAction | 'rien' = stuck.p ? 'rien' : playerAction;
  const eAction: FightAction | 'rien' = stuck.e ? 'rien' : enemyChoice(e, rng);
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
  if (pAction !== 'rien') strike(p, e, pAction, eAction === 'rien' ? 'attaquer' : eAction, rng, log);
  if (e.hp > 0 && eAction !== 'rien') strike(e, p, eAction, pAction === 'rien' ? 'attaquer' : pAction, rng, log);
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
  const winner = e.hp <= 0 ? 'player' : p.hp <= 0 ? 'enemy' : null;
  if (winner === 'player') log.push(`${e.name} abandonne. Victoire !`);
  if (winner === 'enemy') log.push(`${p.name} abandonne. Défaite…`);
  return { player: p, enemy: e, log, winner };
}

/** Fin de combat : trophée et gains, ou blessure (jamais mortelle) et mise perdue. */
export function applyFightResult(s: GameState, insectId: string, won: boolean, reward: number, bet: number): GameState {
  if (bet < 0 || bet > s.money) throw new Error('Pas assez d\'argent');
  const out = structuredClone(s);
  const insect = out.insects.find((i) => i.id === insectId);
  if (!insect) throw new Error('Insecte introuvable');
  if (won) {
    insect.trophies += 1;
    out.money += reward + bet;
  } else {
    insect.needs.sante = Math.max(Math.min(insect.needs.sante, DEFEAT_HEALTH_FLOOR), insect.needs.sante - DEFEAT_HEALTH_LOSS);
    out.money -= bet;
  }
  return out;
}
