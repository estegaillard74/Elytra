import { recordInsect } from './codex';
import { mantisGift } from './economy';
import { FAMILIES } from './families';
import { nextMutationChance } from './genetics';
import { stage } from './lifecycle';
import type { Rng } from './rng';
import type { GameState } from './types';

/** Après que le temps a passé : les œufs (ids donnés) qui ont éclos reçoivent un nom, entrent au carnet,
 * règlent la chance de mutation, et la première éclosion de scarabée amène le cadeau de mantes. */
export function processHatches(s: GameState, eggIds: Set<string>, rng: Rng): GameState {
  let out = s;
  for (const id of eggIds) {
    const insect = out.insects.find((i) => i.id === id);
    if (!insect || !insect.alive) continue;
    const family = FAMILIES[insect.family];
    if (stage(insect, family) === 'oeuf') continue;
    if (insect.name === 'Œuf') insect.name = `${family.label.slice(0, -1)} ${insect.id.slice(1)}`;
    const r = recordInsect(out.codex, insect, family);
    out.codex = r.codex;
    out.mutationChance[family.id] = nextMutationChance(out.mutationChance[family.id], r.novelty);
    if (family.id === 'scarabee' && !out.mantisGiftDone) out = mantisGift(out, rng);
  }
  return out;
}

export function eggIdsOf(s: GameState): Set<string> {
  return new Set(s.insects.filter((i) => i.alive && stage(i, FAMILIES[i.family]) === 'oeuf').map((i) => i.id));
}
