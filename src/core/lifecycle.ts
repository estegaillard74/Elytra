import { FAMILIES } from './families';
import { EGG_DAYS, adultAgeDays, clamp, expressed } from './genetics';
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

function stepNeeds(needs: Needs, dt: number, droppings: number): Needs {
  const low = needs.faim < LOW_NEED || needs.bienEtre < LOW_NEED;
  const comfy = droppings === 0 && needs.faim >= WELL_FED;
  const bienEtreDelta = comfy ? BIEN_ETRE_GAIN_PER_DAY : -(BIEN_ETRE_PER_DAY + BIEN_ETRE_PER_DROPPING * droppings);
  return {
    faim: clamp(needs.faim - FAIM_PER_DAY * dt, 0, 100),
    bienEtre: clamp(needs.bienEtre + bienEtreDelta * dt, 0, 100),
    sante: clamp(needs.sante + (low ? -SANTE_LOSS_PER_DAY : SANTE_GAIN_PER_DAY) * dt, 0, 100),
  };
}

/** Fait passer `days` jours ; renvoie une copie. Hors ligne, personne ne meurt. */
export function advanceInsect(insect: Insect, days: number, ctx: { offline: boolean; droppings: number }): Insect {
  const out: Insect = { ...insect, needs: { ...insect.needs } };
  if (!out.alive || days <= 0) return out;
  const family = FAMILIES[out.family];
  let left = days;
  while (left > 1e-9 && out.alive) {
    const dt = Math.min(1, left);
    left -= dt;
    if (stage(out, family) !== 'oeuf') out.needs = stepNeeds(out.needs, dt, ctx.droppings);
    out.ageDays += dt;
    if (ctx.offline) {
      out.ageDays = Math.min(out.ageDays, Math.max(OFFLINE_MAX_AGE, insect.ageDays));
      out.needs = {
        faim: Math.max(out.needs.faim, OFFLINE_FLOOR),
        bienEtre: Math.max(out.needs.bienEtre, OFFLINE_FLOOR),
        sante: Math.max(out.needs.sante, OFFLINE_FLOOR),
      };
    } else if (out.needs.sante <= 0 || out.ageDays >= LIFESPAN_DAYS) {
      out.alive = false;
    }
  }
  return out;
}

const FOODS: Record<FoodId, { families: Family['id'][]; faim?: number; bienEtre?: number; sante?: number }> = {
  pomme: { families: ['scarabee'], faim: 25 },
  seve: { families: ['scarabee'], faim: 20, bienEtre: 20 },
  grillon: { families: ['mante'], faim: 30 },
  mouche: { families: ['mante'], faim: 15, bienEtre: 20 },
  vitamine: { families: ['scarabee', 'mante'], sante: 10 },
};

export function feed(insect: Insect, food: FoodId): Insect {
  const f = FOODS[food];
  if (!f.families.includes(insect.family)) throw new Error('Il ne mange pas ça');
  const out: Insect = { ...insect, needs: { ...insect.needs } };
  out.needs.faim = clamp(out.needs.faim + (f.faim ?? 0), 0, 100);
  out.needs.bienEtre = clamp(out.needs.bienEtre + (f.bienEtre ?? 0), 0, 100);
  out.needs.sante = clamp(out.needs.sante + (f.sante ?? 0), 0, 100);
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
  const gain = rng.int(1, 3);
  return {
    ...insect,
    training: { ...insect.training, [stat]: Math.min(TRAINING_CAP, insect.training[stat] + gain) },
    lastTrainingDay: today,
  };
}
