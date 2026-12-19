import { FAMILIES, FAMILY_IDS } from './families';
import { lifespanFactor } from './powers';
import { EGG_DAYS, adultAgeDays, clamp, expressed } from './genetics';
import { isAsleep, SLEEP_HUNGER_FACTOR } from './daynight';
import { needRates, personalityOf, trainingBonus } from './personality';
import type { Rng } from './rng';
import { STAT_KEYS, type Family, type FoodId, type Insect, type Needs, type StatKey, type Stats } from './types';

export type Stage = 'oeuf' | 'larve' | 'adulte';
export type { FoodId } from './types';

export const LIFESPAN_DAYS = 120;
export const OFFLINE_MAX_AGE = 118;
export const OFFLINE_FLOOR = 40;
export const TRAINING_CAP = 20;

const FAIM_PER_DAY = 30;
/** Bocal sale ou insecte affamé : le bien-être baisse. */
const BIEN_ETRE_PER_DAY = 10;
const BIEN_ETRE_PER_DROPPING = 2;
/** Bocal propre et insecte nourri : le bien-être remonte tout seul. */
const BIEN_ETRE_GAIN_PER_DAY = 10;
const WELL_FED = 50;
const SANTE_LOSS_PER_DAY = 10;
const SANTE_GAIN_PER_DAY = 5;
const LOW_NEED = 20;

export function stage(insect: Insect, family: Family): Stage {
  if (insect.ageDays < EGG_DAYS) return 'oeuf';
  if (insect.ageDays < adultAgeDays(family, insect.genome)) return 'larve';
  return 'adulte';
}

export function effectiveStats(insect: Insect, family: Family): Stats {
  const out = {} as Stats;
  for (const key of STAT_KEYS) out[key] = insect.inherited[key] + insect.training[key];
  for (const allele of Object.values(expressed(family, insect.genome))) {
    for (const [key, bonus] of Object.entries(allele.statBonus ?? {})) {
      out[key as StatKey] += bonus ?? 0;
    }
  }
  for (const key of STAT_KEYS) out[key] = clamp(out[key], 1, 100);
  return out;
}

/** Ce qui accélère ou ralentit la baisse des jauges (caractère, sommeil, confort de l'enclos). */
export interface NeedMods {
  faim: number;
  bienEtre: number;
}

function stepNeeds(needs: Needs, dt: number, droppings: number, mods: NeedMods = { faim: 1, bienEtre: 1 }): Needs {
  const low = needs.faim < LOW_NEED || needs.bienEtre < LOW_NEED;
  const comfy = droppings === 0 && needs.faim >= WELL_FED;
  // un enclos confortable (mods.bienEtre < 1) fait remonter plus vite et baisser moins vite
  const bienEtreDelta = comfy
    ? BIEN_ETRE_GAIN_PER_DAY / mods.bienEtre
    : -(BIEN_ETRE_PER_DAY + BIEN_ETRE_PER_DROPPING * droppings) * mods.bienEtre;
  return {
    faim: clamp(needs.faim - FAIM_PER_DAY * mods.faim * dt, 0, 100),
    bienEtre: clamp(needs.bienEtre + bienEtreDelta * dt, 0, 100),
    sante: clamp(needs.sante + (low ? -SANTE_LOSS_PER_DAY : SANTE_GAIN_PER_DAY) * dt, 0, 100),
  };
}

export interface AdvanceCtx {
  offline: boolean;
  droppings: number;
  /** Jour de jeu au début de la période (pour savoir s'il dort). Sans lui, on ne tient pas compte du sommeil. */
  day?: number;
  /** Multiplicateur de baisse du bien-être venant de l'enclos (1 = neutre). */
  comfort?: number;
}

/** Fait passer `days` jours ; renvoie une copie. Hors ligne, personne ne meurt. */
export function advanceInsect(insect: Insect, days: number, ctx: AdvanceCtx): Insect {
  const out: Insect = { ...insect, needs: { ...insect.needs } };
  if (!out.alive || days <= 0) return out;
  const family = FAMILIES[out.family];
  const rates = needRates(personalityOf(out));
  let left = days;
  let elapsed = 0;
  while (left > 1e-9 && out.alive) {
    const dt = Math.min(1, left);
    left -= dt;
    // le sommeil ne compte que pour les petits pas (en jeu) : un pas d'un jour entier mélange jour et nuit
    const asleep = ctx.day !== undefined && dt <= 0.25 && isAsleep(out, ctx.day + elapsed + dt / 2);
    elapsed += dt;
    const mods = { faim: rates.faim * (asleep ? SLEEP_HUNGER_FACTOR : 1), bienEtre: rates.bienEtre * (ctx.comfort ?? 1) };
    if (stage(out, family) !== 'oeuf') out.needs = stepNeeds(out.needs, dt, ctx.droppings, mods);
    out.ageDays += dt;
    if (ctx.offline) {
      out.ageDays = Math.min(out.ageDays, Math.max(OFFLINE_MAX_AGE * lifespanFactor(out), insect.ageDays));
      out.needs = {
        faim: Math.max(out.needs.faim, OFFLINE_FLOOR),
        bienEtre: Math.max(out.needs.bienEtre, OFFLINE_FLOOR),
        sante: Math.max(out.needs.sante, OFFLINE_FLOOR),
      };
    } else if (out.needs.sante <= 0 || out.ageDays >= LIFESPAN_DAYS * lifespanFactor(out)) {
      out.alive = false;
    }
  }
  return out;
}

const FOODS: Record<FoodId, { families: Family['id'][]; faim?: number; bienEtre?: number; sante?: number }> = {
  pomme: { families: ['scarabee', 'sauteur'], faim: 25 },
  seve: { families: ['scarabee'], faim: 20, bienEtre: 20 },
  ver: { families: ['mante', 'araignee', 'scorpion'], faim: 30 },
  mouche: { families: ['mante', 'araignee', 'scorpion'], faim: 15, bienEtre: 20 },
  vitamine: { families: FAMILY_IDS, sante: 10 },
  miel: { families: ['scarabee'], faim: 20, bienEtre: 15 },
  proie: { families: ['mante', 'araignee', 'scorpion'], faim: 30, sante: 5 },
  salade: { families: ['sauteur'], faim: 25, bienEtre: 10 },
};

export function feed(insect: Insect, food: FoodId): Insect {
  const f = FOODS[food];
  if (!f.families.includes(insect.family)) throw new Error('Il ne mange pas ça');
  const out: Insect = { ...insect, needs: { ...insect.needs } };
  out.needs.faim = clamp(out.needs.faim + (f.faim ?? 0), 0, 100);
  out.needs.bienEtre = clamp(out.needs.bienEtre + (f.bienEtre ?? 0), 0, 100);
  out.needs.sante = clamp(out.needs.sante + (f.sante ?? 0), 0, 100);
  if (personalityOf(insect) === 'glouton' && (f.faim ?? 0) > 0) out.needs.bienEtre = clamp(out.needs.bienEtre + 5, 0, 100);
  if (food === 'vitamine') {
    const family = FAMILIES[insect.family];
    if (stage(insect, family) !== 'adulte') {
      out.ageDays = Math.min(insect.ageDays + 0.5, adultAgeDays(family, insect.genome));
    }
  }
  return out;
}

export function train(insect: Insect, stat: StatKey, today: number, rng: Rng): Insect {
  if (stage(insect, FAMILIES[insect.family]) !== 'adulte') throw new Error('Seuls les adultes s\'entraînent');
  if (insect.lastTrainingDay === today) throw new Error('Déjà entraîné aujourd\'hui');
  if (insect.training[stat] >= TRAINING_CAP) throw new Error('Entraînement au maximum');
  const gain = Math.max(1, rng.int(1, 3) + trainingBonus(personalityOf(insect)));
  return {
    ...insect,
    training: { ...insect.training, [stat]: Math.min(TRAINING_CAP, insect.training[stat] + gain) },
    lastTrainingDay: today,
  };
}
