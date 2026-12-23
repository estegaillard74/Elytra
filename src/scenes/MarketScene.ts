import Phaser from 'phaser';
import { doBuy, doClaimGift, rescueIfStuck } from '../core/actions';
import { SHOP_ITEMS, shopInsects, unlockedFamilies } from '../core/economy';
import { FAMILIES, RARITY_LABELS } from '../core/families';
import { randomGenome, speciesOf } from '../core/genetics';
import { deliver, fitsOrder, openOrders, ORDER_COUNT, orderPay, orderText, skipOrder } from '../core/orders';
import { Rng } from '../core/rng';
import type { Insect, Offer } from '../core/types';
import { COLORS, GAME_WIDTH, TOP_BAR_HEIGHT } from '../ui/layout';
import { act, getState } from '../ui/store';
import { button, fitText, insectPicture, label, panel, personalityLabel, scrollable, statLine, toast, topBar } from '../ui/widgets';

type Tab = 'boutique' | 'vendeur' | 'commandes';
const TABS: [Tab, string][] = [['boutique', 'Boutique'], ['vendeur', 'Vendeur'], ['commandes', 'Commandes']];

export class MarketScene extends Phaser.Scene {
  private tab: Tab = 'boutique';
  private layer: Phaser.GameObjects.Container | null = null;
  private refreshBar: () => void = () => {};
  /** Commande dont on choisit l'insecte à livrer. */
  private chosen: string | null = null;

  constructor() {
    super('Market');
  }

  create(): void {
    this.layer = null;
    this.chosen = null;
    this.refreshBar = topBar(this, 'Market');
    const s = getState(this);
    if (s.vendor?.gift?.length) this.tab = 'vendeur';
    this.draw();
  }

  private draw(): void {
    const keep = this.layer?.y ?? 0;
    this.layer?.destroy();
    const c = this.add.container(0, 0);
    this.layer = c;
    const y0 = TOP_BAR_HEIGHT + 34;
    TABS.forEach(([tab, name], k) => {
      const active = tab === this.tab;
      c.add(button(this, 72 + k * 123, y0, name, () => {
        this.tab = tab;
        this.chosen = null;
        if (this.layer) this.layer.y = 0;
        this.draw();
      }, { w: 116, color: active ? COLORS.accent : COLORS.panelLight, textColor: active ? '#0B1A17' : COLORS.text, fontSize: 15, target: active ? undefined : `market-${tab}` }));
    });
    const bottom = this.tab === 'boutique' ? this.drawShop(c, y0 + 40) : this.tab === 'vendeur' ? this.drawVendor(c, y0 + 40) : this.drawOrders(c, y0 + 40);
    scrollable(this, c, bottom, keep);
  }

  private buy(what: string | Offer, done: string): void {
    if (act(this, (s) => doBuy(s, what), (m) => toast(this, m, 760))) {
      toast(this, done, 760);
      this.refreshBar();
      this.draw();
    }
  }

  private drawShop(c: Phaser.GameObjects.Container, y: number): number {
    const s = getState(this);
    c.add(label(this, 16, y, 'Objets et nourriture', { size: 15, bold: true }));
    const keys = Object.keys(SHOP_ITEMS);
    keys.forEach((key, k) => {
      const item = SHOP_ITEMS[key];
      const owned = (key === 'loupe' && s.loupe) || (key === 'microscope' && s.microscope);
      const stock = s.inventory[key] ?? 0;
      const text = owned ? `${item.label} ✓` : `${item.label} · ${item.price}${stock && key !== 'loupe' && key !== 'microscope' ? `\n(${stock})` : ''}`;
      c.add(button(this, 70 + (k % 3) * 125, y + 50 + Math.floor(k / 3) * 56, text, () => this.buy(key, key === 'microscope'
        ? 'Microscope acheté ! Ouvre la fiche d\'un insecte (touche-le dans le bocal) : ses gènes cachés s\'affichent.'
        : key === 'loupe'
          ? 'Loupe achetée ! Dans la fiche d\'un insecte mystère, touche « Loupe (15) ».'
          : `${item.label} acheté(e) !`), {
        w: 116,
        h: 48,
        fontSize: 13,
        disabled: owned,
        color: COLORS.panelLight,
        textColor: COLORS.text,
        target: `market-${key}`,
      }));
    });
    let cy = y + 50 + 3 * 56 + 10;
    c.add(label(this, 16, cy - 20, s.births < 3 ? `Microscope : se débloque après 3 naissances (${s.births}/3).` : 'Le microscope est débloqué.', { size: 12, color: COLORS.mutedOnBg }));
    c.add(label(this, 16, cy + 6, 'Insectes de la boutique (statistiques visibles)', { size: 15, bold: true }));
    cy += 36;
    for (const offer of shopInsects(s)) {
      this.offerCard(c, offer.insect, cy, `${offer.price}`, () => this.buy(offer, `${offer.insect.sex === 'M' ? 'Un mâle' : 'Une femelle'} rejoint ton bocal !`), false);
      cy += 96;
    }
    const next = unlockedFamilies(s).length < 5;
    if (next) {
      c.add(label(this, 16, cy, 'Plus de familles : le terrarium amène araignées et scorpions, la serre les grillons, criquets et sauterelles (Habitat › Aménager › Enclos).', { size: 12, color: COLORS.mutedOnBg, width: 358 }));
      cy += 40;
    }
    return cy;
  }

  private drawVendor(c: Phaser.GameObjects.Container, y: number): number {
    const s = getState(this);
    const v = s.vendor;
    if (!v) {
      c.add(label(this, 16, y, 'Personne aujourd\'hui. Repasse plus tard.', { size: 15 }));
      return y + 30;
    }
    c.add(label(this, 16, y, `Il repart à la fin du jour ${v.leavesDay}. Les « mystère » sont moins chers… et parfois exceptionnels.`, { size: 13, color: COLORS.mutedOnBg, width: 358 }));
    let cy = y + 46;
    if (v.gift?.length) {
      c.add(panel(this, 12, cy, GAME_WIDTH - 24, 96, COLORS.panelLight));
      v.gift.forEach((g, k) => insectPicture(this, c, g, 54 + k * 70, cy + 48, 64));
      c.add(label(this, 160, cy + 12, 'Offert ! Un couple de mantes', { size: 15, bold: true, color: COLORS.warmText, width: 210 }));
      c.add(button(this, 268, cy + 66, 'Récupérer', () => {
        if (act(this, doClaimGift, (m) => toast(this, m, 760))) {
          toast(this, 'Les mantes rejoignent ton bocal ! Elles mangent vers de farine et mouches.', 760);
          this.draw();
        }
      }, { w: 150 }));
      cy += 106;
    }
    if (!v.offers.length) c.add(label(this, 16, cy, 'Tout est vendu pour aujourd\'hui.', { size: 15 }));
    for (const offer of v.offers) {
      this.offerCard(c, offer.insect, cy, `${offer.price}`, () => this.buy(offer, offer.mystery ? 'Un insecte mystère rejoint ton bocal…' : 'Un nouvel insecte rejoint ton bocal !'), offer.mystery);
      cy += 96;
    }
    return cy;
  }

  private drawOrders(c: Phaser.GameObjects.Container, y: number): number {
    if (!getState(this).orders) act(this, openOrders, () => undefined);
    const s = getState(this);
    const orders = s.orders ?? [];
    c.add(label(this, 16, y, 'Des clients cherchent un insecte précis. Ils paient plus que la vente normale. Prends ton temps : ils attendent.', { size: 13, color: COLORS.mutedOnBg, width: 358 }));
    let cy = y + 46;
    for (const o of orders) {
      const mine = s.insects.filter((i) => fitsOrder(o, i)).sort((a, b) => orderPay(o, a) - orderPay(o, b));
      const open = this.chosen === o.id && mine.length > 0;
      const h = 118 + (open ? mine.length * 62 : 0);
      c.add(panel(this, 12, cy, GAME_WIDTH - 24, h));
      const genome = { ...randomGenome(FAMILIES[o.family], new Rng(5)), ...Object.fromEntries(o.needs.map(([l, a]) => [l, [a, a] as [string, string]])) };
      insectPicture(this, c, { family: o.family, genome, ageDays: 99 } as Insect, 56, cy + 58, 74);
      c.add(fitText(label(this, 104, cy + 10, `${o.client} cherche`, { size: 15, bold: true }), 256));
      c.add(label(this, 104, cy + 32, `${FAMILIES[o.family].label.slice(0, -1)}\n${orderText(o)}`, { size: 13, color: COLORS.accentText, width: 160 }));
      c.add(label(this, 104, cy + 92, `Prix de vente × 1,5, plus ${o.bonus} pièces`, { size: 12, color: COLORS.muted, width: 260 }));
      c.add(button(this, 322, cy + 58, open ? 'Fermer' : mine.length ? `Livrer (${mine.length})` : 'Passer', () => {
        if (mine.length) {
          this.chosen = open ? null : o.id;
          this.draw();
        } else if (act(this, (x) => skipOrder(x, o.id), (m) => toast(this, m, 760))) {
          toast(this, 'Un autre client viendra demain.', 760);
          this.draw();
        }
      }, { w: 92, fontSize: 14, color: mine.length && !open ? COLORS.warm : COLORS.panelLight, textColor: COLORS.text }));
      if (open) {
        mine.forEach((i, k) => {
          const iy = cy + 118 + k * 62;
          insectPicture(this, c, i, 50, iy + 26, 46);
          c.add(fitText(label(this, 84, iy + 8, `${i.name} ${i.sex === 'M' ? '♂' : '♀'}`, { size: 14, bold: true }), 170));
          c.add(label(this, 84, iy + 28, speciesOf(FAMILIES[i.family], i.genome).label, { size: 12, color: COLORS.muted }));
          c.add(button(this, 316, iy + 26, `+${orderPay(o, i)}`, () => {
            if (act(this, (x) => rescueIfStuck(deliver(x, o.id, i.id)), (m) => toast(this, m, 760))) {
              this.chosen = null;
              toast(this, `${i.name} part chez son client. Merci !`, 760);
              this.refreshBar();
              this.draw();
            }
          }, { w: 104, color: COLORS.warm }));
        });
      }
      cy += h + 8;
    }
    if (orders.length < ORDER_COUNT) {
      c.add(label(this, 16, cy, 'De nouveaux clients arrivent demain.', { size: 14, color: COLORS.mutedOnBg, width: 358 }));
      cy += 30;
    }
    return cy;
  }

  private offerCard(c: Phaser.GameObjects.Container, insect: Insect, y: number, price: string, onBuy: () => void, mystery: boolean): void {
    const family = FAMILIES[insect.family];
    c.add(panel(this, 12, y, GAME_WIDTH - 24, 88));
    insectPicture(this, c, insect, 54, y + 44, 70, mystery);
    const sp = speciesOf(family, insect.genome);
    const rarity = sp.rarity && sp.rarity !== 'commune' ? ` · ${RARITY_LABELS[sp.rarity].toLowerCase()}` : '';
    const title = mystery ? `Mystère · ${family.label.slice(0, -1)}` : `${sp.label}${rarity}`;
    c.add(fitText(label(this, 98, y + 10, `${title} ${insect.sex === 'M' ? '♂' : '♀'}`, { size: 15, bold: true, color: mystery ? COLORS.warmText : COLORS.text }), 170));
    c.add(label(this, 98, y + 32, personalityLabel(insect), { size: 12, color: COLORS.accentText }));
    c.add(label(this, 98, y + 52, statLine(insect), { size: 12, color: COLORS.muted, width: 170 }));
    c.add(button(this, 322, y + 44, `Acheter\n${price}`, onBuy, { w: 92, h: 60, fontSize: 14 }));
  }
}
