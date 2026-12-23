import { FAMILIES } from './families';
import { effectiveStats, stage } from './lifecycle';
import { personalityOf } from './personality';
import { clueKnown, LEGEND_MINUTES, legendaryEgg, legendOf, LEGENDS, matchesLegend } from './legends';
import { hasPower } from './powers';
import { pickSpecies } from './economy';
import type { Rng } from './rng';
import { makeRandomInsect } from './state';
import type { Expedition, ExpeditionPlace, GameState, Insect, Rarity } from './types';

/** Les lieux d'expédition : durée en vrai temps (même jeu fermé) et ce qu'on peut y trouver. */
export interface Place {
  id: ExpeditionPlace;
  label: string;
  minutes: number;
  coins: [number, number];
  foods: string[];
  /** Chance de rapporter un œuf sauvage. */
  egg: number;
  /** Qualité utile là-bas. */
  stat: 'vitesse' | 'endurance' | 'agilite' | 'force';
  text: string;
}

export const PLACES: Record<ExpeditionPlace, Place> = {
  prairie: { id: 'prairie', label: 'Prairie', minutes: 30, coins: [15, 35], foods: ['pomme', 'ver', 'salade'], egg: 0.01, stat: 'vitesse', text: 'Tout près. Pommes, salade, vers de farine et quelques pièces.' },
  foret: { id: 'foret', label: 'Forêt', minutes: 60, coins: [30, 70], foods: ['seve', 'miel', 'mouche'], egg: 0.02, stat: 'agilite', text: 'Sève et miel sauvage. Parfois un œuf caché sous l\'écorce.' },
  mare: { id: 'mare', label: 'Mare', minutes: 120, coins: [60, 120], foods: ['mouche', 'proie', 'vitamine'], egg: 0.04, stat: 'endurance', text: 'Loin et humide : de quoi nourrir les mantes, et des vitamines.' },
  montagne: { id: 'montagne', label: 'Montagne', minutes: 240, coins: [120, 260], foods: ['vitamine', 'miel', 'proie'], egg: 0.06, stat: 'force', text: 'La grande aventure : beaucoup de pièces, et parfois un œuf rare.' },
};

export const PLACE_IDS = Object.keys(PLACES) as ExpeditionPlace[];

export function canExplore(_s: GameState, insect: Insect, nowMs: number): { ok: true } | { ok: false; reason: string } {
  if (!insect.alive) return { ok: false, reason: 'Introuvable' };
  if (stage(insect, FAMILIES[insect.family]) !== 'adulte') return { ok: false, reason: 'Pas encore adulte' };
  if (insect.awayUntilMs) return { ok: false, reason: nowMs >= insect.awayUntilMs ? 'Déjà rentré : récupère son butin' : 'Déjà en expédition' };
  if (insect.needs.sante < 30) return { ok: false, reason: 'Santé trop basse (30 minimum)' };
  if (insect.statsHidden) return { ok: false, reason: 'Révèle d\'abord ses statistiques' };
  return { ok: true };
}

export function startExpedition(s: GameState, insectId: string, place: ExpeditionPlace, nowMs: number): GameState {
  const out = structuredClone(s);
  const insect = out.insects.find((i) => i.id === insectId);
  if (!insect) throw new Error('Insecte introuvable');
  const check = canExplore(out, insect, nowMs);
  if (!check.ok) throw new Error(check.reason);
  const until = nowMs + expeditionMinutes(insect, place) * 60_000;
  insect.awayUntilMs = until;
  out.expeditions ??= [];
  out.expeditions.push({ insectId, place, startMs: nowMs, endMs: until });
  return out;
}

/** Durée d'une expédition : un quart plus courte pour le criquet voyageur. */
export function expeditionMinutes(insect: Insect, place: ExpeditionPlace): number {
  return Math.round(PLACES[place].minutes * (hasPower(insect, 'voyageur') ? 0.75 : 1));
}

/** L'expédition légendaire : quatre heures, dans un lieu qui dépend de la famille. */
export function startLegend(s: GameState, insectId: string, nowMs: number): GameState {
  const insect = s.insects.find((i) => i.id === insectId);
  if (!insect) throw new Error('Insecte introuvable');
  const l = legendOf(insect.family);
  if (!clueKnown(s, LEGENDS.indexOf(l))) throw new Error('Il te faut d\'abord l\'indice du champion');
  if (!matchesLegend(l, insect)) throw new Error('Il ne montre pas les deux caractères demandés');
  const out = startExpedition(s, insectId, 'montagne', nowMs);
  const exp = out.expeditions!.at(-1)!;
  exp.legend = true;
  exp.endMs = nowMs + LEGEND_MINUTES * 60_000;
  out.insects.find((i) => i.id === insectId)!.awayUntilMs = exp.endMs;
  return out;
}

/** Où il est parti. */
export function expeditionLabel(exp: Expedition, insect: Insect): string {
  return exp.legend ? legendOf(insect.family).place : PLACES[exp.place].label;
}

/** Un œuf d'expédition : souvent une espèce peu commune, parfois rare, jamais légendaire. */
export const EGG_RARITY: [Rarity, number][] = [['commune', 0.45], ['peu-commune', 0.4], ['rare', 0.15]];

export interface Loot {
  coins: number;
  foods: Record<string, number>;
  eggId?: string;
  text: string;
}

/** Ce qu'il rapporte : plus sa qualité utile est haute, plus le butin est gros. Un courageux ramène plus, un peureux moins. */
export function rollLoot(insect: Insect, place: Place, rng: Rng): { coins: number; foods: Record<string, number>; egg: boolean } {
  const stat = effectiveStats(insect, FAMILIES[insect.family])[place.stat];
  const p = personalityOf(insect);
  const mult = (0.7 + stat / 100) * (p === 'courageux' ? 1.2 : p === 'peureux' ? 0.85 : 1) * (hasPower(insect, 'voyageur') ? 1.3 : 1);
  const coins = Math.round(rng.int(place.coins[0], place.coins[1]) * mult);
  const foods: Record<string, number> = {};
  const n = Math.max(1, Math.round((1 + place.minutes / 60) * mult));
  for (let k = 0; k < n; k++) {
    const f = rng.pick(place.foods);
    foods[f] = (foods[f] ?? 0) + 1;
  }
  const egg = rng.chance(place.egg * (p === 'courageux' ? 1.3 : 1));
  return { coins, foods, egg };
}

/** Récupère un insecte rentré : il revient fatigué (jamais mort) avec son butin. */
export function finishExpedition(s: GameState, insectId: string, nowMs: number, rng: Rng): { state: GameState; loot: Loot } {
  const out = structuredClone(s);
  const exp = out.expeditions?.find((e) => e.insectId === insectId);
  const insect = out.insects.find((i) => i.id === insectId);
  if (!exp || !insect) throw new Error('Aucune expédition');
  if (nowMs < exp.endMs) throw new Error('Pas encore rentré');
  const place = PLACES[exp.place];
  const r = rollLoot(insect, place, rng);
  out.money += r.coins;
  for (const [f, n] of Object.entries(r.foods)) out.inventory[f] = (out.inventory[f] ?? 0) + n;
  let eggId: string | undefined;
  if (exp.legend || r.egg) {
    const egg = exp.legend ? legendaryEgg(out, insect, rng) : makeRandomInsect(out, rng, insect.family, { allowMutant: true, species: pickSpecies(insect.family, rng, EGG_RARITY) });
    egg.ageDays = 0;
    egg.bornDay = out.day;
    egg.name = 'Œuf';
    egg.enclosureId = insect.enclosureId;
    out.insects.push(egg);
    eggId = egg.id;
  }
  delete insect.awayUntilMs;
  insect.needs.faim = Math.max(15, insect.needs.faim - 30);
  insect.needs.bienEtre = Math.max(15, insect.needs.bienEtre - 15);
  insect.lastMatchDay = Math.floor(out.day);
  out.expeditions = out.expeditions!.filter((e) => e !== exp);
  out.expeditionsDone = (out.expeditionsDone ?? 0) + 1;
  const foodText = Object.entries(r.foods).map(([f, n]) => `${n} ${f}`).join(', ');
  const text = `${insect.name} rentre de son voyage (${expeditionLabel(exp, insect).toLowerCase()}) avec ${r.coins} pièces et ${foodText}${exp.legend ? ', et un œuf LÉGENDAIRE !' : eggId ? ', et un œuf sauvage !' : '.'}`;
  return { state: out, loot: { coins: r.coins, foods: r.foods, eggId, text } };
}

export function expeditionOf(s: GameState, insectId: string): Expedition | undefined {
  return s.expeditions?.find((e) => e.insectId === insectId);
}

export function isAway(insect: Insect): boolean {
  return !!insect.awayUntilMs;
}
