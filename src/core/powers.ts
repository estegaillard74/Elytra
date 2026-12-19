import { FAMILIES } from './families';
import { expressed, speciesOf } from './genetics';
import type { GameState, Insect, PowerId, Rarity, TalentId } from './types';

/** Le pouvoir de l'espèce d'un insecte. */
export function powerOf(insect: Pick<Insect, 'family' | 'genome'>): PowerId | undefined {
  return speciesOf(FAMILIES[insect.family], insect.genome).power;
}

export function hasPower(insect: Pick<Insect, 'family' | 'genome'>, power: PowerId): boolean {
  return powerOf(insect) === power;
}

export function rarityOf(insect: Pick<Insect, 'family' | 'genome'>): Rarity {
  return speciesOf(FAMILIES[insect.family], insect.genome).rarity ?? 'commune';
}

/** Beauté de l'espèce pour les visiteurs. */
export function speciesBeauty(insect: Pick<Insect, 'family' | 'genome'>): number {
  return speciesOf(FAMILIES[insect.family], insect.genome).beauty ?? 0;
}

/** Valeur en plus selon la rareté de l'espèce. */
export const RARITY_VALUE: Record<Rarity, number> = { commune: 0, 'peu-commune': 60, rare: 200, legendaire: 600 };

/** Le talent de combat : celui de la famille, sauf espèce qui en a un autre. Un scarabée sans corne ni mandibule n'en a pas. */
export function talentOf(insect: Pick<Insect, 'family' | 'genome'>): TalentId | null {
  const family = FAMILIES[insect.family];
  const sp = speciesOf(family, insect.genome);
  if (sp.power === 'jet') return 'jet';
  if (sp.power === 'licorne' || sp.power === 'colosse') return 'charge';
  if (family.talent === 'charge') {
    const horns = expressed(family, insect.genome).cornes?.id !== 'aucune';
    const jaws = (sp.extras ?? []).some((x) => x === 'mandibules' || x === 'grandesMandibules');
    return horns || jaws ? 'charge' : null;
  }
  return family.talent;
}

export const TALENT_LABELS: Record<TalentId, string> = {
  charge: 'Charge : dégâts ×1,8',
  eclair: 'Éclair : deux attaques',
  toile: 'Toile : l\'adversaire perd son prochain tour',
  dard: 'Dard : poison pendant 3 tours',
  bond: 'Bond : ni esquive ni protection possible',
  jet: 'Jet brûlant : traverse la protection',
};

/** Les insectes présents (vivants, sortis de l'œuf, pas en expédition) d'un enclos qui ont ce pouvoir. */
export function withPowerIn(s: GameState, enclosureId: string, power: PowerId): Insect[] {
  const first = s.enclosures[0]?.id;
  return s.insects.filter(
    (i) => i.alive && !i.awayUntilMs && i.ageDays >= 1 && (i.enclosureId ?? first) === enclosureId && hasPower(i, power),
  );
}

/** Bonus de confort d'un enclos : lumière (luciole, scorpion lunaire) et chant (grillon), +10 chacun. */
export function comfortBonus(s: GameState, enclosureId: string): number {
  return (withPowerIn(s, enclosureId, 'lumiere').length ? 10 : 0) + (withPowerIn(s, enclosureId, 'chant').length ? 10 : 0);
}

/** Durée de vie multipliée (mygale rose). */
export function lifespanFactor(insect: Pick<Insect, 'family' | 'genome'>): number {
  return hasPower(insect, 'longevite') ? 1.5 : 1;
}

/** Sprint en course : les sauteurs bondissent (×1,25), les grands sauteurs encore plus (×1,4). */
export function raceSprintBonus(insect: Pick<Insect, 'family' | 'genome'>): number {
  if (hasPower(insect, 'grandBond')) return 1.4;
  return insect.family === 'sauteur' ? 1.25 : 1;
}

/** Combat : le scorpion des sables est plus fort dans un enclos chaud (28 °C et plus). */
export const HOT_ENCLOSURE = 28;
export const HEAT_DAMAGE = 1.2;
