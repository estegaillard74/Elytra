import { insectValue, unlockedFamilies } from './economy';
import { FAMILIES, geneLoci } from './families';
import { expressed, findAllele } from './genetics';
import { stage } from './lifecycle';
import { Rng } from './rng';
import { nextId } from './state';
import type { FamilyId, GameState, Insect, Locus, Order } from './types';

/** Trois commandes de clients affichées ; aucune ne presse, aucune ne punit. */
export const ORDER_COUNT = 3;
/** Un client paie toujours plus que la vente normale. */
export const ORDER_FACTOR = 1.5;
const RARE_NEED_CHANCE = 0.25;

const CLIENTS = [
  'Mme Pistil', 'Oncle Basile', 'Le musée du village', 'Petite Lou', 'Docteur Antenne', 'La fleuriste', 'Capitaine Moustache',
  'L\'école des Tilleuls', 'Mamie Rosée', 'Le photographe', 'Professeur Élytre', 'Le jardinier du parc',
];

function locusOf(family: FamilyId, id: string): Locus {
  return geneLoci(FAMILIES[family]).find((l) => l.id === id)!;
}

/** Prime d'un caractère : plus il est dur à montrer, plus elle est grosse. */
function bonusOf(family: FamilyId, [locusId, alleleId]: [string, string]): number {
  const a = findAllele(locusOf(family, locusId), alleleId);
  return a.mutant ? 180 : a.dominance > 1 ? 20 : 50;
}

/** Une nouvelle commande : deux caractères d'une famille que le joueur peut élever. */
export function rollOrder(s: GameState, rng: Rng): Order {
  const family = rng.pick(unlockedFamilies(s));
  const taken = new Set((s.orders ?? []).map((o) => o.client));
  const loci = [...geneLoci(FAMILIES[family])];
  const rare = rng.chance(RARE_NEED_CHANCE);
  const needs: [string, string][] = [];
  for (let k = 0; k < 2; k++) {
    // certains gènes n'ont que des versions mutantes, d'autres aucune
    const wanted = (l: Locus) => l.alleles.filter((a) => a.mutant === (rare && k === 0));
    const locus = rng.pick(loci.filter((l) => wanted(l).length > 0));
    loci.splice(loci.indexOf(locus), 1);
    needs.push([locus.id, rng.pick(wanted(locus)).id]);
  }
  return {
    id: nextId(s, 'c'),
    client: rng.pick(CLIENTS.filter((c) => !taken.has(c))),
    family,
    needs,
    bonus: needs.reduce((n, need) => n + bonusOf(family, need), 0),
  };
}

/** Complète la liste jusqu'à trois commandes. */
export function fillOrders(s: GameState, rng: Rng): void {
  s.orders ??= [];
  while (s.orders.length < ORDER_COUNT) s.orders.push(rollOrder(s, rng));
}

/** « Couleur rose · Ailes longues » */
export function orderText(o: Order): string {
  return o.needs.map(([l, a]) => `${locusOf(o.family, l).label} : ${findAllele(locusOf(o.family, l), a).label.toLowerCase()}`).join('\n');
}

export function fitsOrder(o: Order, insect: Insect): boolean {
  if (insect.family !== o.family || !insect.alive || insect.awayUntilMs || insect.statsHidden) return false;
  if (stage(insect, FAMILIES[insect.family]) !== 'adulte') return false;
  const shown = expressed(FAMILIES[o.family], insect.genome);
  return o.needs.every(([l, a]) => shown[l].id === a);
}

export function orderPay(o: Order, insect: Insect): number {
  return Math.round(insectValue(insect, FAMILIES[insect.family]) * ORDER_FACTOR) + o.bonus;
}

function remove(s: GameState, orderId: string): { out: GameState; order: Order } {
  const out = structuredClone(s);
  const order = out.orders?.find((o) => o.id === orderId);
  if (!order) throw new Error('Commande introuvable');
  out.orders = out.orders!.filter((o) => o !== order);
  return { out, order };
}

/** Livre un insecte : il part chez le client. Une autre commande arrive le lendemain. */
export function deliver(s: GameState, orderId: string, insectId: string): GameState {
  const { out, order } = remove(s, orderId);
  const insect = out.insects.find((i) => i.id === insectId);
  if (!insect || !fitsOrder(order, insect)) throw new Error('Il ne correspond pas à la commande');
  out.money += orderPay(order, insect);
  out.insects = out.insects.filter((i) => i !== insect);
  out.ordersDone = (out.ordersDone ?? 0) + 1;
  return out;
}

/** Laisse passer une commande : une autre arrive le lendemain. */
export function skipOrder(s: GameState, orderId: string): GameState {
  return remove(s, orderId).out;
}

/** Un nouveau jour : de nouveaux clients prennent les places libres. */
export function ordersTick(s: GameState, newDays: number, rng: Rng): void {
  if (!s.orders || newDays > 0) fillOrders(s, rng);
}

/** La toute première visite au marché : les premiers clients sont déjà là. */
export function openOrders(s: GameState): GameState {
  const out = structuredClone(s);
  const rng = Rng.fromState(out.rngState);
  ordersTick(out, 0, rng);
  out.rngState = rng.state;
  return out;
}
