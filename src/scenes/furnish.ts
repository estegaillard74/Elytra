import type Phaser from 'phaser';
import {
  buyEnclosure, buyEquipment, comfort, ENCLOSURE_KINDS, familyLikes, FURNITURE, heat, HEAT_RANGE, humidity, install,
  LAMP_PRICE, MAX_DECOR, MAX_PLANTS, MIST_STEP, MISTER_PRICE, renameEnclosure, setHeat, setMist, uninstall,
  type FurnitureKind,
} from '../core/enclosure';
import type { FamilyId, GameState } from '../core/types';
import { unlockedFamilies } from '../core/economy';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, TOP_BAR_HEIGHT } from '../ui/layout';
import { act, getState } from '../ui/store';
import { button, gauge, label, panel, toast } from '../ui/widgets';

type Tab = FurnitureKind | 'climat' | 'enclos';
const TABS: [Tab, string][] = [
  ['substrat', 'Sol'],
  ['plante', 'Plantes'],
  ['decor', 'Décor'],
  ['climat', 'Climat'],
  ['enclos', 'Enclos'],
];
/** Familles présentes dans l'enclos (ou toutes celles qu'on peut avoir si personne n'y vit). */
function familiesHere(s: GameState, enclosureId: string): FamilyId[] {
  const present = [...new Set(s.insects.filter((i) => i.alive && (i.enclosureId ?? s.enclosures[0].id) === enclosureId).map((i) => i.family))];
  return present.length ? present : unlockedFamilies(s);
}

const NEW_FAMILIES: Record<string, string> = {
  terrarium: 'Nouveau au Marché : araignées et scorpions.',
  serre: 'Nouveau au Marché : grillons, criquets et sauterelles.',
};

const FAMILY_SHORT: Record<FamilyId, string> = { scarabee: 'scarabées', mante: 'mantes', araignee: 'araignées', scorpion: 'scorpions', sauteur: 'sauteurs' };

interface HostScene extends Phaser.Scene {
  showEnclosure(id: string): void;
}

/** Écran « Aménager » par-dessus l'habitat : sol, plantes, décor, chaleur, humidité, nouveaux enclos. */
export function openFurnish(scene: Phaser.Scene, enclosureId: string, tab: Tab = 'substrat'): void {
  const host = scene as HostScene;
  const c = scene.add.container(0, 0).setDepth(850);
  let current = tab;
  let changed = false;

  const close = () => {
    c.destroy();
    if (changed) host.showEnclosure(enclosureId);
  };
  const doAct = (f: (s: GameState) => GameState, ok?: string) => {
    if (act(scene, f, (m) => toast(scene, m, 700))) {
      changed = true;
      if (ok) toast(scene, ok, 700);
      draw();
    }
  };

  const draw = () => {
    c.removeAll(true);
    const s = getState(scene);
    const e = s.enclosures.find((x) => x.id === enclosureId)!;
    const top = TOP_BAR_HEIGHT + 8;
    c.add(scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.6).setInteractive());
    c.add(panel(scene, 10, top, GAME_WIDTH - 20, GAME_HEIGHT - top - 10));
    c.add(label(scene, 26, top + 14, `Aménager · ${e.name}`, { serif: true, size: 20, width: 240 }));
    c.add(button(scene, GAME_WIDTH - 62, top + 28, 'Fermer', close, { w: 92, color: COLORS.panelLight, textColor: COLORS.text, target: 'fermer' }));

    // confort pour chaque famille présente (ou pour toutes)
    const fams = familiesHere(s, e.id);
    let y = top + 64;
    for (const f of fams) {
      const v = comfort(e, f);
      c.add(label(scene, 26, y - 4, `Confort ${FAMILY_SHORT[f]}`, { size: 13 }));
      c.add(gauge(scene, 160, y, 150, v, v >= 75 ? COLORS.sante : v >= 45 ? COLORS.faim : COLORS.danger));
      c.add(label(scene, 318, y - 4, `${v}`, { size: 13, bold: true }));
      y += 20;
    }
    c.add(label(scene, 26, y, `${heat(e)} °C · humidité ${humidity(e)} % · ${s.money} pièces`, { size: 12, color: COLORS.muted }));
    y += 24;

    TABS.forEach(([t, name], k) => {
      const active = t === current;
      c.add(button(scene, 55 + k * 70, y + 22, name, () => {
        current = t;
        draw();
      }, { w: 66, color: active ? COLORS.accent : COLORS.panelLight, textColor: active ? '#0B1A17' : COLORS.text, fontSize: 13 }));
    });
    y += 56;

    if (current === 'climat') return drawClimate(y);
    if (current === 'enclos') return drawEnclosures(y);

    const items = Object.values(FURNITURE).filter((x) => x.kind === current);
    const installed = current === 'substrat' ? [e.substrat] : current === 'plante' ? e.plants : e.decor;
    const hint = current === 'substrat'
      ? 'Un seul sol : le nouveau remplace l\'ancien (sans remboursement).'
      : `Jusqu'à ${current === 'plante' ? MAX_PLANTS : MAX_DECOR}. Touche un objet installé (vert) pour le retirer.`;
    c.add(label(scene, 26, y, `${hint} ♥ = adoré par cette famille.`, { size: 12, color: COLORS.muted, width: 340 }));
    y += 38;
    items.forEach((it, k) => {
      const on = installed.includes(it.id);
      const likes = it.likedBy.map((f) => `♥ ${FAMILY_SHORT[f]}`).join(' ');
      const text = `${it.label}\n${on ? 'installé' : it.price ? `${it.price} pièces` : 'gratuit'}${likes ? ` · ${likes}` : ''}`;
      c.add(button(scene, 107 + (k % 2) * 176, y + 30 + Math.floor(k / 2) * 62, text, () => {
        if (on && current !== 'substrat') doAct((x) => uninstall(x, e.id, it.id), `${it.label} retiré(e).`);
        else if (!on) doAct((x) => install(x, e.id, it.id), `${it.label} installé(e) !`);
      }, { w: 170, h: 56, fontSize: 12, color: on ? COLORS.accent : COLORS.panelLight, textColor: on ? '#0B1A17' : COLORS.text }));
    });
  };

  const drawClimate = (y: number) => {
    const s = getState(scene);
    const e = s.enclosures.find((x) => x.id === enclosureId)!;
    c.add(label(scene, 26, y, `Lampe chauffante : ${e.lamp ? `${e.heat} °C` : 'aucune (22 °C)'}`, { size: 15, bold: true }));
    if (!e.lamp) c.add(button(scene, GAME_WIDTH / 2, y + 44, `Acheter (${LAMP_PRICE})`, () => doAct((x) => buyEquipment(x, e.id, 'lamp'), 'Lampe installée !'), { w: 200 }));
    else {
      c.add(button(scene, 110, y + 44, '− 1 °C', () => doAct((x) => setHeat(x, e.id, e.heat - 1)), { w: 120, disabled: e.heat <= HEAT_RANGE.min }));
      c.add(button(scene, 280, y + 44, '+ 1 °C', () => doAct((x) => setHeat(x, e.id, e.heat + 1)), { w: 120, disabled: e.heat >= HEAT_RANGE.max }));
    }
    y += 90;
    c.add(label(scene, 26, y, `Brumisateur : ${e.mister ? `+${e.mist} % d'humidité` : 'aucun'}`, { size: 15, bold: true }));
    if (!e.mister) c.add(button(scene, GAME_WIDTH / 2, y + 44, `Acheter (${MISTER_PRICE})`, () => doAct((x) => buyEquipment(x, e.id, 'mister'), 'Brumisateur installé !'), { w: 200 }));
    else {
      c.add(button(scene, 110, y + 44, 'Moins', () => doAct((x) => setMist(x, e.id, e.mist - MIST_STEP)), { w: 120, disabled: e.mist <= 0 }));
      c.add(button(scene, 280, y + 44, 'Plus', () => doAct((x) => setMist(x, e.id, e.mist + MIST_STEP)), { w: 120, disabled: e.mist >= 40 }));
    }
    y += 92;
    c.add(label(scene, 26, y, 'Le sol, les plantes et l\'eau changent aussi l\'humidité.', { size: 13, color: COLORS.muted, width: 340 }));
    y += 30;
    for (const f of familiesHere(s, e.id).slice(0, 3)) {
      c.add(label(scene, 26, y, familyLikes(f), { size: 12, width: 340 }));
      y += 66;
    }
    c.add(label(scene, 26, y, 'Confort élevé : le bien-être baisse moins vite. À 75 et plus, des jumeaux peuvent naître.', { size: 12, color: COLORS.accentText, width: 340 }));
  };

  const drawEnclosures = (y: number) => {
    const s = getState(scene);
    s.enclosures.forEach((e, k) => {
      const n = s.insects.filter((i) => i.alive && (i.enclosureId ?? s.enclosures[0].id) === e.id).length;
      c.add(button(scene, 140, y + 24 + k * 56, `${e.name} · ${n} insecte(s)${e.id === enclosureId ? ' ✓' : ''}`, () => {
        c.destroy();
        host.showEnclosure(e.id);
      }, { w: 240, fontSize: 13, color: e.id === enclosureId ? COLORS.accent : COLORS.panelLight, textColor: e.id === enclosureId ? '#0B1A17' : COLORS.text }));
      c.add(button(scene, 320, y + 24 + k * 56, 'Nommer', () => {
        const name = window.prompt('Nom de l\'enclos (1 à 20 caractères)', e.name);
        if (name !== null) doAct((x) => renameEnclosure(x, e.id, name));
      }, { w: 90, fontSize: 13, color: COLORS.panelLight, textColor: COLORS.text }));
    });
    y += 24 + s.enclosures.length * 56 + 10;
    const next = ENCLOSURE_KINDS[s.enclosures.length];
    if (next) {
      c.add(label(scene, 26, y, `Un enclos de plus pour séparer les familles ou les couples. Chacun s'aménage à sa façon.`, { size: 13, color: COLORS.muted, width: 340 }));
      c.add(button(scene, GAME_WIDTH / 2, y + 64, `Acheter : ${next.label} (${next.price})`, () => doAct(buyEnclosure, `${next.label} acheté ! ${NEW_FAMILIES[next.id] ?? 'Déménage des insectes depuis leur fiche.'}`), { w: 280 }));
    } else {
      c.add(label(scene, 26, y, 'Tu as tous les enclos pour l\'instant.', { size: 13, color: COLORS.muted }));
    }
  };

  draw();
}
