import { enclosureOf } from './enclosure';
import { FAMILIES } from './families';
import { stage } from './lifecycle';
import { personalityOf } from './personality';
import { hasPower } from './powers';
import type { GameState, Insect } from './types';

/** Points d'amitié gagnés par jour passé dans le même enclos (×2 si l'un des deux est sociable). */
export const AFFINITY_PER_DAY = 8;
export const FRIENDS = 50;
export const INSEPARABLE = 90;

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function affinity(s: GameState, a: string, b: string): number {
  return s.affinities?.[pairKey(a, b)] ?? 0;
}

export function affinityLabel(v: number): string {
  if (v >= INSEPARABLE) return 'inséparables';
  if (v >= FRIENDS) return 'amis';
  if (v >= 20) return 'se connaissent';
  return 'inconnus';
}

function together(s: GameState, a: Insect, b: Insect): boolean {
  return enclosureOf(s, a).id === enclosureOf(s, b).id && !a.awayUntilMs && !b.awayUntilMs;
}

function grown(i: Insect): boolean {
  return i.alive && stage(i, FAMILIES[i.family]) !== 'oeuf';
}

/** Les insectes qui vivent ensemble s'attachent ; les amitiés des disparus sont oubliées. */
export function affinityTick(s: GameState, days: number): void {
  s.affinities ??= {};
  const alive = s.insects.filter(grown);
  const ids = new Set(alive.map((i) => i.id));
  for (const key of Object.keys(s.affinities)) {
    const [a, b] = key.split('|');
    if (!ids.has(a) || !ids.has(b)) delete s.affinities[key];
  }
  for (let x = 0; x < alive.length; x++) {
    for (let y = x + 1; y < alive.length; y++) {
      const a = alive[x];
      const b = alive[y];
      if (!together(s, a, b)) continue;
      // un sociable ou un scorpion empereur (calme) se fait des amis deux fois plus vite
      const friendly = (i: Insect) => personalityOf(i) === 'sociable' || hasPower(i, 'calme');
      const social = friendly(a) || friendly(b) ? 2 : 1;
      const key = pairKey(a.id, b.id);
      s.affinities[key] = Math.min(100, (s.affinities[key] ?? 0) + AFFINITY_PER_DAY * social * days);
    }
  }
}

/** Ses amis (≥ 50) vivants, du plus proche au moins proche. */
export function friendsOf(s: GameState, insect: Insect): { insect: Insect; value: number }[] {
  return s.insects
    .filter((i) => i.id !== insect.id && i.alive)
    .map((i) => ({ insect: i, value: affinity(s, insect.id, i.id) }))
    .filter((f) => f.value >= FRIENDS)
    .sort((p, q) => q.value - p.value);
}

/** Un ami dans le même enclos : le bien-être baisse 20 % moins vite. */
export function hasFriendNearby(s: GameState, insect: Insect): boolean {
  return friendsOf(s, insect).some((f) => together(s, f.insect, insect));
}

export const FRIEND_COMFORT = 0.8;
/** Encouragé par un ami : +5 % de vitesse en course, +10 % de dégâts en combat. */
export const CHEER_SPEED = 1.05;
export const CHEER_DAMAGE = 1.1;
/** Bébé de parents inséparables : +3 à chaque qualité héritée. */
export const INSEPARABLE_BABY_BONUS = 3;
