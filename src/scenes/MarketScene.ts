import Phaser from 'phaser';
import { doBuy, doClaimGift, rescueIfStuck } from '../core/actions';
import { SHOP_ITEMS, shopInsects, unlockedFamilies } from '../core/economy';
import { FAMILIES } from '../core/families';
import { randomGenome, speciesOf } from '../core/genetics';
import { deliver, fitsOrder, openOrders, ORDER_COUNT, orderPay, orderText, skipOrder } from '../core/orders';
import { Rng } from '../core/rng';
import type { Insect, Offer } from '../core/types';
import { COLORS, GAME_WIDTH, TOP_BAR_HEIGHT } from '../ui/layout';
import { act, getState } from '../ui/store';
import { button, CARD_EDGE, fitText, insectPicture, tapAllowed, label, panel, personalityLabel, portrait, scrollable, statBars, toast, topBar } from '../ui/widgets';
import { icon } from '../render/uiIcons';
import { playCue } from '../ui/sound';
import { setTarget } from '../ui/targets';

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
    const y0 = TOP_BAR_HEIGHT + 42;
    TABS.forEach(([tab, name], k) => {
      const active = tab === this.tab;
      c.add(button(this, 72 + k * 123, y0, name, () => {
        this.tab = tab;
        this.chosen = null;
        if (this.layer) this.layer.y = 0;
        this.draw();
      }, { w: 116, h: 44, color: active ? COLORS.warm : COLORS.panelLight, textColor: active ? '#FFFFFF' : '#6B4218', fontSize: 15, target: active ? undefined : `market-${tab}` }));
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
    c.add(label(this, 18, y, 'Objets et nourriture', { size: 15, bold: true, color: '#6B4218' }));
    const keys = Object.keys(SHOP_ITEMS);
    // tuiles : le dessin, le prix sous une pièce, et le stock dans une pastille
    const tw = 82;
    const th = 82;
    keys.forEach((key, k) => {
      const item = SHOP_ITEMS[key];
      const owned = (key === 'loupe' && s.loupe) || (key === 'microscope' && s.microscope);
      const stock = s.inventory[key] ?? 0;
      const tx = 18 + (k % 4) * (tw + 8);
      const ty = y + 28 + Math.floor(k / 4) * (th + 12);
      c.add(this.tile(key, item.label, item.price, owned ? 'ok' : stock && key !== 'loupe' && key !== 'microscope' ? stock : 0, tx, ty, tw, th, () => this.buy(key, key === 'microscope'
        ? 'Microscope acheté ! Ouvre la fiche d\'un insecte (touche-le dans le bocal) : ses gènes cachés s\'affichent.'
        : key === 'loupe'
          ? 'Loupe achetée ! Dans la fiche d\'un insecte mystère, touche « Loupe (15) ».'
          : `${item.label} acheté(e) !`), !!owned));
    });
    let cy = y + 28 + 2 * (th + 12) + 22;
    c.add(label(this, 18, cy - 20, s.births < 3 ? `Microscope : se débloque après 3 naissances (${s.births}/3).` : 'Le microscope est débloqué.', { size: 12, color: COLORS.mutedOnBg }));
    c.add(label(this, 18, cy + 6, 'Insectes à vendre (forces visibles)', { size: 15, bold: true, color: '#6B4218' }));
    cy += 36;
    for (const offer of shopInsects(s)) {
      this.offerCard(c, offer.insect, cy, `${offer.price}`, () => this.buy(offer, `${offer.insect.sex === 'M' ? 'Un mâle' : 'Une femelle'} rejoint ton bocal !`), false);
      cy += 102;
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
      cy += 102;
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
      c.add(label(this, 104, cy + 92, `Prix de vente × 2, plus ${o.bonus} pièces`, { size: 12, color: COLORS.muted, width: 260 }));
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

  /** Tuile d'un objet de la boutique (touchable, nommée « bouton <objet> » pour les tests). */
  private tile(key: string, name: string, price: number, badge: number | 'ok', x: number, y: number, w: number, h: number, onTap: () => void, off: boolean): Phaser.GameObjects.Container {
    const g = this.add.graphics();
    g.fillStyle(CARD_EDGE, 1).fillRoundedRect(0, 3, w, h, 16);
    g.fillStyle(0xffffff, 1).fillRoundedRect(0, 0, w, h, 16);
    g.lineStyle(2, CARD_EDGE, 1).strokeRoundedRect(1, 1, w - 2, h - 2, 16);
    const parts: Phaser.GameObjects.GameObject[] = [g, icon(this, key, w / 2, 30, 44)];
    if (badge === 'ok') parts.push(label(this, w / 2, h - 16, 'Acheté ✓', { size: 12, bold: true, color: COLORS.accentText }).setOrigin(0.5));
    else {
      const t = label(this, 0, h - 16, `${price}`, { size: 14, bold: true }).setOrigin(0, 0.5);
      const coin = icon(this, 'piece', 0, h - 16, 15);
      coin.x = w / 2 - (t.width + 19) / 2 + 7;
      t.x = coin.x + 11;
      parts.push(coin, t);
    }
    if (typeof badge === 'number' && badge > 0) {
      const n = label(this, w - 6, 2, `${badge}`, { size: 12, bold: true, color: '#FFFFFF' }).setOrigin(0.5);
      const bw = Math.max(22, n.width + 12);
      const b = this.add.graphics();
      b.fillStyle(0xe2412f, 1).fillRoundedRect(n.x - bw / 2, -8, bw, 20, 10);
      b.lineStyle(2, 0xffffff, 1).strokeRoundedRect(n.x - bw / 2, -8, bw, 20, 9.5);
      parts.push(b, n);
    }
    const zone = this.add.zone(w / 2, h / 2, w, h);
    parts.push(zone);
    // conteneur centré sur la tuile (les tests et la partie guidée visent son centre)
    for (const part of parts) (part as unknown as { x: number; y: number }).x -= w / 2;
    for (const part of parts) (part as unknown as { x: number; y: number }).y -= h / 2;
    const c = this.add.container(x + w / 2, y + h / 2, parts).setSize(w, h).setName(`bouton ${name} · ${price}`);
    if (off) g.setAlpha(0.7);
    else {
      setTarget(this, `market-${key}`, c);
      zone.setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => c.setScale(0.96));
      zone.on('pointerout', () => c.setScale(1));
      zone.on('pointerup', () => {
        c.setScale(1);
        if (!tapAllowed()) return;
        playCue('tap');
        onTap();
      });
    }
    return c;
  }

  private offerCard(c: Phaser.GameObjects.Container, insect: Insect, y: number, price: string, onBuy: () => void, mystery: boolean): void {
    const family = FAMILIES[insect.family];
    c.add(panel(this, 14, y, GAME_WIDTH - 28, 92));
    portrait(this, c, insect, 60, y + 46, 76, { mystery, tag: true });
    const sp = speciesOf(family, insect.genome);
    const title = mystery ? `Mystère · ${family.label.slice(0, -1)}` : sp.label;
    c.add(fitText(label(this, 106, y + 10, `${title} ${insect.sex === 'M' ? '♂' : '♀'}`, { size: 15, bold: true, color: mystery ? COLORS.warmText : COLORS.text }), 166));
    c.add(label(this, 106, y + 30, personalityLabel(insect), { size: 12, color: COLORS.accentText }));
    statBars(this, c, insect, 106, y + 50, 162);
    c.add(button(this, 322, y + 46, 'Acheter', onBuy, { w: 90, h: 60, fontSize: 16, price: Number(price) }));
  }
}
