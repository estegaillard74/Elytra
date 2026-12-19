import { FAMILIES } from './families';
import { clamp, expressed } from './genetics';
import { effectiveStats } from './lifecycle';
import { damageFactor, dodgeFactor, personalityOf, type PersonalityId } from './personality';
import type { Rng } from './rng';
import type { Family, FamilyId, GameState, Insect, Stats } from './types';

export type FightAction = 'attaquer' | 'esquiver' | 'defendre' | 'talent';

export interface Fighter {
  id: string;
  name: string;
  family: FamilyId;
  stats: Stats;
  hasHorns: boolean;
  personality: PersonalityId;
  /** Multiplicateur de dégâts (encouragé par un ami…). */
  bonus?: number;
  hp: number;
  maxHp: number;
  talentCooldown: number;
}

export const TALENT_COOLDOWN = 3;
const CHARGE_FACTOR = 1.8;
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
  return {
    id: insect.id,
    name: insect.name,
    family: family.id,
    stats,
    hasHorns: family.id === 'scarabee' && expressed(family, insect.genome).cornes?.id !== 'aucune',
    personality: personalityOf(insect),
    hp: maxHp,
    maxHp,
    talentCooldown: 0,
  };
}

function hasTalent(f: Fighter): boolean {
  return FAMILIES[f.family].talent === 'eclair' || f.hasHorns;
}

export function availableActions(f: Fighter): FightAction[] {
  const out: FightAction[] = ['attaquer', 'esquiver', 'defendre'];
  if (f.talentCooldown === 0 && hasTalent(f)) out.push('talent');
  return out;
}

export function hitChance(attacker: Fighter, defender: Fighter): number {
  return clamp(0.75 + (attacker.stats.agilite - defender.stats.agilite) / 200, 0.3, 0.95);
}

export function damage(attacker: Fighter): number {
  return Math.round((5 + attacker.stats.force / 5) * damageFactor(attacker.personality ?? 'calme') * (attacker.bonus ?? 1));
}

function enemyChoice(enemy: Fighter, rng: Rng): FightAction {
  const roll = rng.next();
  if (roll < 0.6) return 'attaquer';
  if (roll < 0.8) return 'defendre';
  if (roll < 0.9) return 'esquiver';
  return availableActions(enemy).includes('talent') ? 'talent' : 'attaquer';
}

/** Les coups de `a` sur `d`, selon l'action de chacun. */
function strike(a: Fighter, d: Fighter, aAction: FightAction, dAction: FightAction, rng: Rng, log: string[]): void {
  if (aAction === 'esquiver' || aAction === 'defendre') return;
  let chance = hitChance(a, d);
  if (dAction === 'esquiver') chance *= d.personality ? dodgeFactor(d.personality) : DODGE_FACTOR;
  const isTalent = aAction === 'talent';
  const charge = isTalent && FAMILIES[a.family].talent === 'charge';
  const blows = isTalent && FAMILIES[a.family].talent === 'eclair' ? 2 : 1;
  if (isTalent) log.push(charge ? `${a.name} charge, cornes en avant !` : `${a.name} frappe deux fois comme l'éclair !`);
  for (let k = 0; k < blows && d.hp > 0; k++) {
    if (!rng.chance(chance)) {
      log.push(dAction === 'esquiver' ? `${d.name} esquive.` : `${a.name} rate son coup.`);
      continue;
    }
    let dmg = damage(a) * (charge ? CHARGE_FACTOR : 1);
    if (dAction === 'defendre') dmg *= DEFEND_FACTOR;
    dmg = Math.max(1, Math.round(dmg));
    d.hp = Math.max(0, d.hp - dmg);
    log.push(`${a.name} touche ${d.name} : −${dmg} PV.`);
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
  const enemyAction = enemyChoice(e, rng);
  for (const [f, action] of [[p, playerAction], [e, enemyAction]] as const) {
    if (action === 'defendre') {
      f.hp = Math.min(f.maxHp, f.hp + DEFEND_HEAL);
      log.push(`${f.name} se protège.`);
    } else if (action === 'esquiver') {
      log.push(`${f.name} se prépare à esquiver.`);
    }
  }
  strike(p, e, playerAction, enemyAction, rng, log);
  if (e.hp > 0) strike(e, p, enemyAction, playerAction, rng, log);
  for (const [f, action] of [[p, playerAction], [e, enemyAction]] as const) {
    if (action === 'talent') f.talentCooldown = TALENT_COOLDOWN;
    else f.talentCooldown = Math.max(0, f.talentCooldown - 1);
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
