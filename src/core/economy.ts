import { FAMILIES, speciesLocus } from './families';
import { rarityOf, RARITY_VALUE } from './powers';
import { expressed } from './genetics';
import { effectiveStats, stage } from './lifecycle';
import { Rng } from './rng';
import { makeRandomInsect, nextId } from './state';
import { STAT_KEYS, type Family, type FamilyId, type GameState, type Insect, type Offer, type Rarity, type VendorVisit } from './types';

export const SHOP_ITEMS: Record<string, { label: string; price: number }> = {
  pomme: { label: 'Pomme', price: 5 },
  seve: { label: 'Sève', price: 8 },
  ver: { label: 'Vers de farine', price: 10 },
  mouche: { label: 'Mouche', price: 8 },
  salade: { label: 'Salade', price: 6 },
  vitamine: { label: 'Vitamine', price: 20 },
  loupe: { label: 'Loupe', price: 80 },
  microscope: { label: 'Microscope', price: 300 },
};

export const SHOP_PRICE: Record<FamilyId, number> = { scarabee: 120, mante: 150, araignee: 160, scorpion: 170, sauteur: 110 };

/** Chances qu'un insecte du vendeur soit de chaque rareté (jamais de légendaire). */
export const VENDOR_RARITY: [Rarity, number][] = [['commune', 0.62], ['peu-commune', 0.32], ['rare', 0.06]];
/** Chaque champion battu fait la réputation de l'éleveur : le vendeur apporte plus d'espèces rares. */
const RARE_PER_CHAMPION = 0.04;

export function vendorRarity(s: GameState): [Rarity, number][] {
  const extra = RARE_PER_CHAMPION * (s.arena?.champions ?? 0);
  return VENDOR_RARITY.map(([r, w]) => [r, r === 'rare' ? w + extra : r === 'commune' ? w - extra : w]);
}
export const REVEAL_COST = 15;
export const OBSERVE_DAYS = 3;
export const MICROSCOPE_BIRTHS = 3;
const VENDOR_OFFERS = 3;
const MYSTERY_CHANCE = 0.5;
const MYSTERY_DISCOUNT = 0.6;
const EXCEPTIONAL_CHANCE = 0.08;
const EXCEPTIONAL_BONUS = 30;

function clone(s: GameState): GameState {
  return structuredClone(s);
}

/** Les familles qu'on peut acheter : les mantes après le cadeau, araignées et scorpions avec le terrarium, sauteurs avec la serre. */
export function unlockedFamilies(s: GameState): FamilyId[] {
  const out: FamilyId[] = ['scarabee'];
  if (s.mantisGiftDone) out.push('mante');
  const kinds = new Set(s.enclosures.map((e) => e.kind));
  if (kinds.has('terrarium')) out.push('araignee', 'scorpion');
  if (kinds.has('serre')) out.push('sauteur');
  return out;
}

/** Une espèce de la famille, tirée selon les chances données par rareté. */
export function pickSpecies(family: FamilyId, rng: Rng, weights: [Rarity, number][]): string {
  const all = speciesLocus(FAMILIES[family]).alleles;
  const roll = rng.next() * weights.reduce((n, [, w]) => n + w, 0);
  let acc = 0;
  let rarity: Rarity = weights[0][0];
  for (const [r, w] of weights) {
    acc += w;
    if (roll < acc) {
      rarity = r;
      break;
    }
  }
  const pool = all.filter((x) => x.rarity === rarity);
  return rng.pick(pool.length ? pool : all.filter((x) => x.rarity === 'commune')).id;
}

/** Valeur d'un insecte, calculée sur les vraies statistiques, même cachées. */
export function insectValue(insect: Insect, family: Family): number {
  const st = effectiveStats(insect, family);
  const sum = STAT_KEYS.reduce((acc, k) => acc + st[k], 0);
  const mutants = Object.values(expressed(family, insect.genome)).filter((a) => a.mutant).length;
  return Math.floor(40 + sum / 2 + 50 * mutants + 20 * insect.trophies + RARITY_VALUE[rarityOf(insect)]);
}

/** Part de sa valeur qu'on touche en vendant un insecte. */
export const RESALE = 0.4;

/** Ce que rapporte une vente. Acheter coûte toujours plus cher : le vendeur, lui, demande la valeur entière. */
export function salePrice(insect: Insect): number {
  return Math.floor(insectValue(insect, FAMILIES[insect.family]) * RESALE);
}

/** Les insectes de la boutique : toujours visibles, stables pendant une journée. */
export function shopInsects(s: GameState): Offer[] {
  const rng = new Rng((s.seed * 31 + Math.floor(s.day) * 7919 + 17) >>> 0);
  const scratch = { ...s, nextId: 0 };
  const offers: Offer[] = [];
  for (const family of unlockedFamilies(s)) {
    // la boutique vend une espèce commune par famille et par jour, en couple
    const species = pickSpecies(family, rng, [['commune', 1]]);
    for (const sex of ['M', 'F'] as const) {
      const insect = makeRandomInsect(scratch, rng, family, { sex, species });
      const id = `shop-${family}-${sex}`;
      offers.push({ id, insect: { ...insect, id }, price: SHOP_PRICE[family], mystery: false });
    }
  }
  return offers;
}

/** Une visite du vendeur (fait avancer `s.nextId`). */
export function rollVendor(s: GameState, rng: Rng): VendorVisit {
  const families = unlockedFamilies(s);
  const offers: Offer[] = [];
  for (let k = 0; k < VENDOR_OFFERS; k++) {
    const family = rng.pick(families);
    const mystery = rng.chance(MYSTERY_CHANCE);
    const species = pickSpecies(family, rng, vendorRarity(s));
    const insect = makeRandomInsect(s, rng, family, { allowMutant: true, statsHidden: mystery, species });
    if (mystery && rng.chance(EXCEPTIONAL_CHANCE)) {
      insect.exceptional = true;
      for (const key of STAT_KEYS) insect.inherited[key] = Math.min(100, insect.inherited[key] + EXCEPTIONAL_BONUS);
    }
    const value = insectValue(insect, FAMILIES[family]);
    offers.push({ id: nextId(s, 'o'), insect, price: Math.round(mystery ? value * MYSTERY_DISCOUNT : value), mystery });
  }
  const day = Math.floor(s.day);
  return { arrivesDay: day, leavesDay: day + 1, offers };
}

function pay(s: GameState, price: number): void {
  if (s.money < price) throw new Error('Pas assez d\'argent');
  s.money -= price;
}

export function buy(s: GameState, itemOrOffer: string | Offer): GameState {
  const out = clone(s);
  if (typeof itemOrOffer === 'string') {
    const item = SHOP_ITEMS[itemOrOffer];
    if (!item) throw new Error('Article inconnu');
    if (itemOrOffer === 'microscope') {
      if (out.microscope) throw new Error('Déjà acheté');
      if (out.births < MICROSCOPE_BIRTHS) throw new Error('Le microscope se débloque après 3 naissances');
    }
    if (itemOrOffer === 'loupe' && out.loupe) throw new Error('Déjà acheté');
    pay(out, item.price);
    if (itemOrOffer === 'loupe') out.loupe = true;
    else if (itemOrOffer === 'microscope') out.microscope = true;
    else out.inventory[itemOrOffer] = (out.inventory[itemOrOffer] ?? 0) + 1;
    return out;
  }
  if (itemOrOffer.id.startsWith('shop-')) {
    const offer = shopInsects(out).find((o) => o.id === itemOrOffer.id);
    if (!offer) throw new Error('Déjà vendu');
    pay(out, offer.price);
    const id = nextId(out, 'i');
    out.insects.push({ ...offer.insect, id, name: `${FAMILIES[offer.insect.family].label.slice(0, -1)} ${id.slice(1)}`, bornDay: out.day - offer.insect.ageDays });
    return out;
  }
  const index = out.vendor?.offers.findIndex((o) => o.id === itemOrOffer.id) ?? -1;
  if (!out.vendor || index < 0) throw new Error('Déjà vendu');
  const offer = out.vendor.offers[index];
  pay(out, offer.price);
  out.vendor.offers.splice(index, 1);
  out.insects.push({ ...offer.insect, bornDay: out.day - offer.insect.ageDays, observedDays: 0 });
  return out;
}

export function sell(s: GameState, insectId: string): GameState {
  const out = clone(s);
  const insect = out.insects.find((i) => i.id === insectId);
  if (!insect) throw new Error('Insecte introuvable');
  if (!insect.alive) throw new Error('On ne vend pas un insecte mort');
  if (insect.awayUntilMs) throw new Error('Il est en expédition');
  if (stage(insect, FAMILIES[insect.family]) !== 'adulte') throw new Error('Trop jeune pour être vendu');
  if (insect.statsHidden) throw new Error('Révèle ses statistiques avant de le vendre');
  out.money += salePrice(insect);
  out.insects = out.insects.filter((i) => i.id !== insectId);
  return out;
}

export function reveal(s: GameState, insectId: string): GameState {
  if (!s.loupe) throw new Error('Il faut la loupe');
  const out = clone(s);
  const insect = out.insects.find((i) => i.id === insectId);
  if (!insect) throw new Error('Insecte introuvable');
  if (!insect.statsHidden) throw new Error('Ses statistiques sont déjà visibles');
  pay(out, REVEAL_COST);
  insect.statsHidden = false;
  return out;
}

/** Couple de mantes offert une seule fois par un vendeur de passage. */
export function mantisGift(s: GameState, rng: Rng): GameState {
  if (s.mantisGiftDone) return s;
  const out = clone(s);
  const gift = [
    makeRandomInsect(out, rng, 'mante', { sex: 'M' }),
    makeRandomInsect(out, rng, 'mante', { sex: 'F' }),
  ];
  const day = Math.floor(out.day);
  out.vendor = out.vendor ?? { arrivesDay: day, leavesDay: day + 1, offers: [] };
  out.vendor.gift = gift;
  out.mantisGiftDone = true;
  return out;
}

export function claimGift(s: GameState): GameState {
  if (!s.vendor?.gift?.length) throw new Error('Aucun cadeau');
  const out = clone(s);
  const gift = out.vendor!.gift!;
  out.insects.push(...gift.map((i) => ({ ...i, bornDay: out.day - i.ageDays })));
  delete out.vendor!.gift;
  return out;
}

/** Appelé par le temps qui passe : observation des insectes cachés et passage du vendeur. */
export function economyTick(s: GameState, days: number, rng: Rng): void {
  for (const insect of s.insects) {
    if (!insect.statsHidden || !insect.alive) continue;
    insect.observedDays += days;
    if (insect.observedDays >= OBSERVE_DAYS - 1e-9) insect.statsHidden = false;
  }
  if (!s.vendor || s.day >= s.vendor.leavesDay) {
    const gift = s.vendor?.gift;
    s.vendor = rollVendor(s, rng);
    if (gift) s.vendor.gift = gift;
  }
}
