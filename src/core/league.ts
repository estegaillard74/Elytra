import { FAMILIES } from './families';
import { stage } from './lifecycle';
import { Rng } from './rng';
import { makeRandomInsect } from './state';
import { STAT_KEYS, type FamilyId, type GameState, type Insect } from './types';

export const LEAGUE1 = { nightRaceReward: 90, raceReward: 60, fightReward: 80, minStat: 25, maxStat: 45, minHealth: 30 };

const RACE_NAMES = ['Brindille', 'Comète', 'Fusée des talus'];
const FIGHT_NAMES = ['Caillou', 'Grand Rouge', 'Mâchoire'];

function opponent(s: GameState, rng: Rng, family: FamilyId, name: string, level: number): Insect {
  const insect = makeRandomInsect({ ...s, nextId: 0 }, rng, family, { ageDays: 10 });
  const lo = LEAGUE1.minStat + level * 6;
  for (const k of STAT_KEYS) insect.inherited[k] = rng.int(lo, Math.min(LEAGUE1.maxStat, lo + 8));
  return { ...insect, id: `ligue-${name}`, name };
}

/** Les adversaires de la ligue 1, toujours les mêmes pour une partie, du plus facile au plus dur. */
export function leagueOpponents(s: GameState): { race: Insect[]; fight: Insect[] } {
  const rng = new Rng((s.seed * 97 + 4242) >>> 0);
  return {
    race: RACE_NAMES.map((n, k) => opponent(s, rng, rng.chance(0.5) ? 'scarabee' : k === 2 ? 'sauteur' : 'mante', n, k)),
    fight: FIGHT_NAMES.map((n, k) => opponent(s, rng, k === 1 ? 'mante' : 'scarabee', n, k)),
  };
}

export function canCompete(s: GameState, id: string): { ok: true } | { ok: false; reason: string } {
  const insect = s.insects.find((i) => i.id === id);
  if (!insect || !insect.alive) return { ok: false, reason: 'Insecte introuvable' };
  if (stage(insect, FAMILIES[insect.family]) !== 'adulte') return { ok: false, reason: 'Pas encore adulte' };
  if (insect.awayUntilMs) return { ok: false, reason: 'En expédition' };
  if (insect.needs.sante < LEAGUE1.minHealth) return { ok: false, reason: 'Santé trop basse (30 minimum)' };
  if (insect.lastMatchDay === Math.floor(s.day)) return { ok: false, reason: 'Déjà concouru aujourd\'hui' };
  return { ok: true };
}

export function markCompeted(s: GameState, id: string): GameState {
  const out = structuredClone(s);
  const insect = out.insects.find((i) => i.id === id);
  if (insect) insect.lastMatchDay = Math.floor(out.day);
  return out;
}

/** Fin de course : pas de blessure ; gagner donne un trophée, le gain et la mise doublée. */
export function applyRaceResult(s: GameState, insectId: string, won: boolean, reward: number, bet: number): GameState {
  if (bet < 0 || bet > s.money) throw new Error('Pas assez d\'argent');
  const out = structuredClone(s);
  const insect = out.insects.find((i) => i.id === insectId);
  if (!insect) throw new Error('Insecte introuvable');
  if (won) {
    insect.trophies += 1;
    out.money += reward + bet;
  } else {
    out.money -= bet;
  }
  return out;
}
