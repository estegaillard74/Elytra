import Phaser from 'phaser';
import {
  buryDead, cleanDropping, doBreed, doSell, doTrain, eatNearbyFood, feedInsect, placeFood, rename,
} from '../core/actions';
import { codexProgress } from '../core/codex';
import { insectValue, reveal } from '../core/economy';
import { FAMILIES } from '../core/families';
import { canBreed, expressed, findAllele, previewOdds, speciesName } from '../core/genetics';
import { effectiveStats, stage } from '../core/lifecycle';
import { tickOnline } from '../core/time';
import { STAT_KEYS, STAT_LABELS, type FoodId, type GameState, type Insect, type StatKey } from '../core/types';
import { ensureInsectTexture, insectImage } from '../render/textures';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, RES, TOP_BAR_HEIGHT } from '../ui/layout';
import { act, getState, isTestMode, persist, RESUMED_EVENT, setState } from '../ui/store';
import { button, formatMoney, gauge, label, panel, toast, topBar } from '../ui/widgets';

const BOUNDS = { x1: 46, x2: 344, y1: 168, y2: 652 };
const TANK = { x: 12, y: TOP_BAR_HEIGHT + 10, w: GAME_WIDTH - 24, h: 572 };
const TRAY_Y = TANK.y + TANK.h + 12;
const TICK_MS = 250;
const SAVE_EVERY_MS = 10_000;
const FOOD_KEYS: FoodId[] = ['pomme', 'seve', 'grillon', 'mouche'];
const FOOD_LABELS: Record<FoodId, string> = { pomme: 'Pomme', seve: 'Sève', grillon: 'Grillon', mouche: 'Mouche', vitamine: 'Vitamine' };
const STAGE_LABELS = { oeuf: 'œuf', larve: 'larve', adulte: 'adulte' } as const;

interface Walker {
  sprite: Phaser.GameObjects.Image | null;
  stage: string;
  tx: number;
  ty: number;
  wait: number;
  loading: boolean;
}

export class HabitatScene extends Phaser.Scene {
  private walkers = new Map<string, Walker>();
  private foodSprites = new Map<string, Phaser.GameObjects.Container>();
  private droppingSprites = new Map<string, Phaser.GameObjects.Container>();
  private selectedFood: FoodId | null = null;
  private trayLayer: Phaser.GameObjects.Container | null = null;
  private sheet: Phaser.GameObjects.Container | null = null;
  private sheetId: string | null = null;
  private refreshBar: () => void = () => {};
  private sinceSave = 0;
  private sinceTick = 0;

  constructor() {
    super('Habitat');
  }

  create(): void {
    this.walkers = new Map();
    this.foodSprites = new Map();
    this.droppingSprites = new Map();
    this.selectedFood = null;
    this.sheet = null;
    this.sheetId = null;
    this.sinceSave = 0;
    this.sinceTick = 0;
    this.drawTank();
    this.refreshBar = topBar(this, 'Habitat');
    this.drawTray();
    this.syncWorld();
    this.showAbsence();

    const tank = this.add.zone(TANK.x + TANK.w / 2, TANK.y + TANK.h / 2, TANK.w, TANK.h).setInteractive();
    // worldX/worldY : coordonnées du jeu (p.x/p.y sont en pixels d'écran, multipliés par le zoom Retina)
    tank.on('pointerup', (p: Phaser.Input.Pointer) => this.tapTank(p.worldX, p.worldY));
    tank.setDepth(1);

    const onResume = () => {
      this.refreshBar();
      this.syncWorld();
      this.showAbsence();
    };
    this.game.events.on(RESUMED_EVENT, onResume);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(RESUMED_EVENT, onResume);
      persist(getState(this));
    });
  }

  update(_time: number, delta: number): void {
    this.sinceTick += delta;
    this.sinceSave += delta;
    if (this.sinceTick >= TICK_MS) {
      this.tick(this.sinceTick);
      this.sinceTick = 0;
    }
    if (this.sinceSave >= SAVE_EVERY_MS) {
      persist(getState(this));
      this.sinceSave = 0;
    }
    this.moveWalkers(delta);
  }

  // ---------- Temps ----------

  private tick(ms: number): void {
    const before = getState(this);
    const eggs = new Set(before.insects.filter((i) => i.alive && stage(i, FAMILIES[i.family]) === 'oeuf').map((i) => i.id));
    const alive = new Set(before.insects.filter((i) => i.alive).map((i) => i.id));
    const found = codexProgress(before.codex).found;
    let s = tickOnline(before, ms, isTestMode());
    s = eatNearbyFood(s);
    const hatched = s.insects.filter((i) => eggs.has(i.id) && stage(i, FAMILIES[i.family]) !== 'oeuf');
    const died = s.insects.filter((i) => alive.has(i.id) && !i.alive);
    if (died.length) s = buryDead(s);
    setState(this, s, hatched.length > 0 || died.length > 0);
    for (const baby of hatched) {
      toast(this, `Un œuf a éclos : ${speciesName(FAMILIES[baby.family], baby.genome)} !`, 600);
      const w = this.walkers.get(baby.id);
      if (w?.sprite) this.tweens.add({ targets: w.sprite, scale: { from: 0.3 / RES, to: 1 / RES }, duration: 600, ease: 'Back.Out' });
    }
    if (codexProgress(s.codex).found > found) this.time.delayedCall(1200, () => toast(this, 'Nouveau dans le carnet !', 560));
    if (!before.mantisGiftDone && s.mantisGiftDone) {
      this.time.delayedCall(2600, () => toast(this, 'Un vendeur de passage t\'offre un couple de mantes ! Va au Marché.', 600));
    }
    for (const d of died) toast(this, `${d.name} s'est éteint… Il rejoint le carnet des ancêtres.`, 520);
    this.refreshBar();
    this.syncWorld();
    if (this.sheetId) {
      const still = s.insects.find((i) => i.id === this.sheetId);
      if (!still) this.closeSheet();
      else if (hatched.length || died.length) this.openSheet(this.sheetId);
    }
  }

  // ---------- Décor ----------

  private drawTank(): void {
    const g = this.add.graphics();
    const bands = [0x1f2a1d, 0x223020, 0x253421, 0x283622, 0x2c3722, 0x343621, 0x3d3622, 0x463723, 0x4d3a24];
    const bandH = TANK.h / bands.length;
    bands.forEach((c, k) => {
      g.fillStyle(c, 1);
      g.fillRect(TANK.x, TANK.y + k * bandH, TANK.w, bandH + 1);
    });
    // terre et cailloux
    const rng = new Phaser.Math.RandomDataGenerator(['elytra-decor']);
    for (let k = 0; k < 70; k++) {
      g.fillStyle(rng.pick([0x5a4228, 0x3b2c1b, 0x6b5235, 0x2f2416]), 0.7);
      g.fillCircle(TANK.x + rng.between(6, TANK.w - 6), TANK.y + TANK.h - rng.between(4, 150), rng.between(2, 6));
    }
    // brins d'herbe et mousse
    for (let k = 0; k < 26; k++) {
      const x = TANK.x + rng.between(10, TANK.w - 10);
      const y = TANK.y + TANK.h - rng.between(0, 20);
      g.lineStyle(2, rng.pick([0x4f7a32, 0x3d6427, 0x66903f]), 0.85);
      g.lineBetween(x, y, x + rng.between(-10, 10), y - rng.between(18, 46));
    }
    const s = getState(this);
    if ((s.inventory.branche ?? 0) > 0) {
      g.lineStyle(12, 0x5a3b1f, 1);
      g.lineBetween(TANK.x + 30, TANK.y + 430, TANK.x + 250, TANK.y + 360);
      g.lineStyle(6, 0x5a3b1f, 1);
      g.lineBetween(TANK.x + 170, TANK.y + 386, TANK.x + 220, TANK.y + 320);
    }
    if ((s.inventory.ecorce ?? 0) > 0) {
      g.fillStyle(0x6e4a2a, 1);
      g.fillRoundedRect(TANK.x + 220, TANK.y + 470, 120, 34, 14);
      g.lineStyle(2, 0x3b2614, 1);
      g.strokeRoundedRect(TANK.x + 220, TANK.y + 470, 120, 34, 14);
    }
    // verre du bocal
    g.lineStyle(3, 0xbfe9e0, 0.35);
    g.strokeRoundedRect(TANK.x, TANK.y, TANK.w, TANK.h, 22);
    g.fillStyle(0xffffff, 0.05);
    g.fillRoundedRect(TANK.x + 10, TANK.y + 14, 18, TANK.h - 40, 9);
  }

  private drawTray(): void {
    this.trayLayer?.destroy();
    const s = getState(this);
    const items: Phaser.GameObjects.GameObject[] = [];
    items.push(
      label(this, 16, TRAY_Y, this.selectedFood ? `Touche le bocal pour poser : ${FOOD_LABELS[this.selectedFood]}` : 'Nourriture (touche puis pose dans le bocal)', {
        size: 13,
        color: COLORS.muted,
      }),
    );
    FOOD_KEYS.forEach((food, k) => {
      const count = s.inventory[food] ?? 0;
      const selected = this.selectedFood === food;
      items.push(
        button(this, 52 + k * 95, TRAY_Y + 50, `${FOOD_LABELS[food]} ×${count}`, () => {
          this.selectedFood = selected ? null : food;
          this.drawTray();
        }, {
          w: 88,
          h: 48,
          fontSize: 13,
          disabled: count === 0,
          color: selected ? COLORS.warm : COLORS.panelLight,
          textColor: selected ? '#1C1208' : COLORS.text,
        }),
      );
    });
    items.push(label(this, 16, TRAY_Y + 84, 'Touche un insecte pour sa fiche, un déchet pour nettoyer.', { size: 12, color: COLORS.muted }));
    this.trayLayer = this.add.container(0, 0, items).setDepth(400);
  }

  private tapTank(x: number, y: number): void {
    if (this.sheet || !this.selectedFood) return;
    const food = this.selectedFood;
    const fx = Phaser.Math.Clamp(x, BOUNDS.x1, BOUNDS.x2);
    const fy = Phaser.Math.Clamp(y, BOUNDS.y1, BOUNDS.y2);
    if (act(this, (s) => placeFood(s, food, fx, fy), (m) => toast(this, m))) {
      if ((getState(this).inventory[food] ?? 0) === 0) this.selectedFood = null;
      this.drawTray();
      this.syncWorld();
    }
  }

  // ---------- Monde ----------

  private syncWorld(): void {
    const s = getState(this);
    this.syncInsects(s);
    this.syncFoods(s);
    this.syncDroppings(s);
  }

  private syncInsects(s: GameState): void {
    const ids = new Set(s.insects.map((i) => i.id));
    for (const [id, w] of this.walkers) {
      if (!ids.has(id)) {
        w.sprite?.destroy();
        this.walkers.delete(id);
      }
    }
    for (const insect of s.insects) {
      const st = stage(insect, FAMILIES[insect.family]);
      let w = this.walkers.get(insect.id);
      if (!w) {
        w = { sprite: null, stage: '', tx: 0, ty: 0, wait: 0, loading: false };
        this.walkers.set(insect.id, w);
      }
      if (w.stage !== st && !w.loading) this.loadSprite(insect, st, w);
      if (w.sprite) w.sprite.setAlpha(insect.alive ? 1 : 0.4);
    }
  }

  private loadSprite(insect: Insect, st: 'oeuf' | 'larve' | 'adulte', w: Walker): void {
    w.loading = true;
    const size = st === 'adulte' ? 78 : st === 'larve' ? 54 : 36;
    ensureInsectTexture(this, FAMILIES[insect.family], insect.genome, st, size).then((key) => {
      w.loading = false;
      if (!this.walkers.has(insect.id) || !this.sys.isActive()) return;
      const old = w.sprite;
      const x = old?.x ?? Phaser.Math.Between(BOUNDS.x1, BOUNDS.x2);
      const y = old?.y ?? Phaser.Math.Between(BOUNDS.y1 + 60, BOUNDS.y2);
      old?.destroy();
      const sprite = insectImage(this, x, y, key).setInteractive({ useHandCursor: true });
      sprite.on('pointerup', () => {
        if (!this.sheet) this.openSheet(insect.id);
      });
      w.sprite = sprite;
      w.stage = st;
      w.tx = x;
      w.ty = y;
      w.wait = Phaser.Math.Between(300, 2000);
    });
  }

  private moveWalkers(delta: number): void {
    const s = getState(this);
    const speed = 18 * s.speed * (isTestMode() ? 2 : 1);
    for (const [id, w] of this.walkers) {
      const sprite = w.sprite;
      if (!sprite) continue;
      const insect = s.insects.find((i) => i.id === id);
      if (!insect || !insect.alive || w.stage === 'oeuf') {
        sprite.setDepth(10 + sprite.y / 10);
        continue;
      }
      const dx = w.tx - sprite.x;
      const dy = w.ty - sprite.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 2) {
        w.wait -= delta;
        if (w.wait <= 0) {
          // un insecte affamé va vers la nourriture de sa famille
          const foods = FAMILIES[insect.family].foods;
          const target = insect.needs.faim < 70 ? s.foods.find((f) => foods.includes(f.food)) : undefined;
          w.tx = target ? target.x : Phaser.Math.Between(BOUNDS.x1, BOUNDS.x2);
          w.ty = target ? target.y : Phaser.Math.Between(BOUNDS.y1, BOUNDS.y2);
          w.wait = Phaser.Math.Between(600, 3000);
        }
      } else {
        const step = Math.min(dist, (speed * (w.stage === 'larve' ? 0.5 : 1) * delta) / 1000);
        sprite.x += (dx / dist) * step;
        sprite.y += (dy / dist) * step;
        const angle = Math.atan2(dy, dx) + Math.PI / 2;
        sprite.rotation = Phaser.Math.Angle.RotateTo(sprite.rotation, angle, 0.08);
      }
      sprite.setDepth(10 + sprite.y / 10);
    }
  }

  private syncFoods(s: GameState): void {
    const ids = new Set(s.foods.map((f) => f.id));
    for (const [id, c] of this.foodSprites) {
      if (!ids.has(id)) {
        c.destroy();
        this.foodSprites.delete(id);
      }
    }
    for (const f of s.foods) {
      if (this.foodSprites.has(f.id)) continue;
      const g = this.add.graphics();
      if (f.food === 'pomme') {
        g.fillStyle(0xb5301f, 1).fillCircle(0, 0, 11);
        g.fillStyle(0xffffff, 0.3).fillCircle(-4, -4, 3);
        g.fillStyle(0x4f7a32, 1).fillEllipse(5, -12, 9, 5);
      } else if (f.food === 'seve') {
        g.fillStyle(0xd98a1f, 0.9).fillCircle(0, 2, 9);
        g.fillTriangle(-7, 0, 7, 0, 0, -12);
        g.fillStyle(0xffffff, 0.35).fillCircle(-3, 0, 2.5);
      } else if (f.food === 'grillon') {
        g.fillStyle(0x5b3b1d, 1).fillEllipse(0, 0, 10, 22);
        g.lineStyle(2, 0x2b1b0c, 1).lineBetween(-4, 4, -12, 12).lineBetween(4, 4, 12, 12);
      } else {
        g.fillStyle(0x23262a, 1).fillEllipse(0, 0, 9, 13);
        g.fillStyle(0xbfd8e6, 0.6).fillEllipse(-6, -2, 8, 5).fillEllipse(6, -2, 8, 5);
      }
      this.foodSprites.set(f.id, this.add.container(f.x, f.y, [g]).setDepth(5));
    }
  }

  private syncDroppings(s: GameState): void {
    const ids = new Set(s.droppings.map((d) => d.id));
    for (const [id, c] of this.droppingSprites) {
      if (!ids.has(id)) {
        c.destroy();
        this.droppingSprites.delete(id);
      }
    }
    for (const d of s.droppings) {
      if (this.droppingSprites.has(d.id)) continue;
      const g = this.add.graphics();
      g.fillStyle(0x2a1a0c, 1).fillCircle(-4, 2, 5).fillCircle(4, 3, 4).fillCircle(0, -3, 4);
      const zone = this.add.zone(0, 0, 44, 44).setInteractive({ useHandCursor: true });
      const c = this.add.container(d.x, d.y, [g, zone]).setDepth(6);
      zone.on('pointerup', () => {
        if (this.sheet) return;
        act(this, (st) => cleanDropping(st, d.id), (m) => toast(this, m));
        this.syncWorld();
      });
      this.droppingSprites.set(d.id, c);
    }
  }

  // ---------- Absence ----------

  private showAbsence(): void {
    const absence = this.registry.get('absence') as { days: number; hatched: number; gift: boolean } | undefined;
    if (!absence || absence.days < 0.05) return;
    this.registry.remove('absence');
    const lines = [`Pendant ton absence, ${absence.days.toFixed(1).replace('.', ',')} jours ont passé dans le bocal.`];
    lines.push(absence.hatched > 0 ? `${absence.hatched} œuf(s) ont éclos.` : 'Tes insectes ont grandi.');
    if (absence.gift) lines.push('Un vendeur t\'attend au Marché avec un cadeau.');
    lines.push('Personne n\'est mort, mais ils ont faim : pense à les nourrir.');
    const c = this.add.container(0, 0).setDepth(900);
    const dim = this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.55).setInteractive();
    c.add([dim, panel(this, 30, 280, GAME_WIDTH - 60, 270)]);
    c.add(label(this, 50, 300, 'Bon retour !', { serif: true, size: 24 }));
    c.add(label(this, 50, 342, lines.join('\n'), { size: 15, width: GAME_WIDTH - 100 }));
    c.add(button(this, GAME_WIDTH / 2, 510, 'D\'accord', () => c.destroy(), { w: 160 }));
  }

  // ---------- Fiche ----------

  private closeSheet(): void {
    this.sheet?.destroy();
    this.sheet = null;
    this.sheetId = null;
  }

  private openSheet(id: string, mode: 'main' | 'train' | 'breed' | 'sell' = 'main', partnerId?: string): void {
    this.sheet?.destroy();
    const s = getState(this);
    const insect = s.insects.find((i) => i.id === id);
    if (!insect) {
      this.closeSheet();
      return;
    }
    this.sheetId = id;
    const family = FAMILIES[insect.family];
    const st = stage(insect, family);
    const c = this.add.container(0, 0).setDepth(800);
    this.sheet = c;
    const top = TOP_BAR_HEIGHT + 8;
    const dim = this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.6).setInteractive();
    c.add([dim, panel(this, 10, top, GAME_WIDTH - 20, GAME_HEIGHT - top - 10)]);
    c.add(button(this, GAME_WIDTH - 62, top + 32, 'Fermer', () => this.closeSheet(), { w: 92, color: COLORS.panelLight, textColor: COLORS.text }));

    ensureInsectTexture(this, family, insect.genome, st, 120).then((key) => {
      if (this.sheet === c && this.sys.isActive()) c.add(insectImage(this, 84, top + 84, key));
    });
    const sex = insect.sex === 'M' ? '♂ mâle' : '♀ femelle';
    c.add(label(this, 150, top + 62, insect.name, { serif: true, size: 21, width: 220 }));
    c.add(label(this, 150, top + 92, speciesName(family, insect.genome), { size: 14, color: COLORS.accentText, width: 220 }));
    c.add(label(this, 150, top + 114, `${sex} · ${STAGE_LABELS[st]} · ${Math.floor(insect.ageDays)} j`, { size: 14, color: COLORS.muted }));
    c.add(label(this, 150, top + 136, insect.trophies ? `${insect.trophies} trophée(s)` : family.label.slice(0, -1), { size: 14, color: COLORS.warmText }));

    if (mode === 'train') return this.trainPanel(c, insect, top);
    if (mode === 'breed') return this.breedPanel(c, insect, top, partnerId);
    if (mode === 'sell') return this.sellPanel(c, insect, top);

    let y = top + 170;
    const needs: [string, number, number][] = [
      ['Faim', insect.needs.faim, COLORS.faim],
      ['Bien-être', insect.needs.bienEtre, COLORS.bienEtre],
      ['Santé', insect.needs.sante, COLORS.sante],
    ];
    for (const [name, value, color] of needs) {
      c.add(label(this, 28, y - 4, name, { size: 14 }));
      c.add(gauge(this, 120, y, 240, value, color));
      y += 24;
    }
    y += 8;
    const stats = effectiveStats(insect, family);
    for (const key of STAT_KEYS) {
      c.add(label(this, 28, y, STAT_LABELS[key], { size: 14 }));
      if (insect.statsHidden) {
        c.add(label(this, 120, y, '???', { size: 14, color: COLORS.muted, bold: true }));
      } else {
        c.add(gauge(this, 120, y + 4, 180, stats[key], COLORS.accent));
        c.add(label(this, 310, y, `${stats[key]}${insect.training[key] ? ` (+${insect.training[key]})` : ''}`, { size: 14, bold: true }));
      }
      y += 24;
    }
    if (insect.statsHidden) {
      c.add(label(this, 28, y, s.loupe ? 'Statistiques inconnues.' : `Statistiques inconnues : observe-le ${Math.max(0, Math.ceil(3 - insect.observedDays))} jour(s) ou achète la loupe.`, { size: 13, color: COLORS.muted, width: 330 }));
      y += 34;
    }
    y += 6;
    const shown = expressed(family, insect.genome);
    for (const locus of family.loci) {
      const a = shown[locus.id];
      c.add(label(this, 28, y, `${locus.label} : ${a.label}${a.mutant ? ' ★' : ''}`, { size: 14, color: a.mutant ? COLORS.warmText : COLORS.text }));
      if (s.microscope) {
        const [x1, x2] = insect.genome[locus.id];
        const hidden = x1 === a.id ? x2 : x1;
        const text = hidden === a.id ? 'caché : même' : `caché : ${findAllele(locus, hidden).label}`;
        c.add(label(this, 230, y, text, { size: 13, color: hidden === a.id ? COLORS.muted : COLORS.accentText }).setFontStyle('italic'));
      }
      y += 21;
    }
    c.add(
      label(this, 28, y + 2, s.microscope
        ? 'Microscope : à droite, la version cachée de chaque gène. Elle peut passer au bébé !'
        : 'Microscope (Marché, après 3 naissances) : montrera ici les versions cachées.', { size: 12, color: COLORS.muted, width: 334 }),
    );

    const by = GAME_HEIGHT - 132;
    const alive = insect.alive;
    const vit = s.inventory.vitamine ?? 0;
    const row1: [string, () => void, boolean][] = [
      [`Vitamine ×${vit}`, () => this.run((x) => feedInsect(x, id, 'vitamine'), id), alive && vit > 0],
      ['Entraîner', () => this.openSheet(id, 'train'), alive && st === 'adulte'],
      ['Renommer', () => this.askName(insect), alive],
    ];
    const row2: [string, () => void, boolean][] = [
      ['Croiser', () => this.openSheet(id, 'breed'), alive && st === 'adulte'],
      [insect.statsHidden && s.loupe ? 'Loupe (15)' : 'Vendre', insect.statsHidden && s.loupe ? () => this.run((x) => reveal(x, id), id) : () => this.openSheet(id, 'sell'), alive && (insect.statsHidden ? s.loupe : st === 'adulte')],
    ];
    row1.forEach(([text, f, ok], k) => c.add(button(this, 70 + k * 125, by, text, f, { w: 114, disabled: !ok, fontSize: 14 })));
    row2.forEach(([text, f, ok], k) => c.add(button(this, 70 + k * 125, by + 56, text, f, { w: 114, disabled: !ok, fontSize: 14 })));
    if (insect.statsHidden && s.loupe) c.add(button(this, 320, by + 56, 'Vendre', () => this.openSheet(id, 'sell'), { w: 114, fontSize: 14, disabled: true }));
  }

  private run(f: (s: GameState) => GameState, reopen: string | null): void {
    if (act(this, f, (m) => toast(this, m, 700))) {
      this.refreshBar();
      this.drawTray();
      this.syncWorld();
      if (reopen && getState(this).insects.some((i) => i.id === reopen)) this.openSheet(reopen);
      else this.closeSheet();
    }
  }

  private askName(insect: Insect): void {
    const name = window.prompt('Nouveau nom (1 à 16 caractères)', insect.name);
    if (name === null) return;
    this.run((s) => rename(s, insect.id, name), insect.id);
  }

  private trainPanel(c: Phaser.GameObjects.Container, insect: Insect, top: number): void {
    c.add(label(this, 28, top + 180, 'Entraîner quelle qualité ? (une fois par jour, +1 à +3, jusqu\'à +20)', { size: 15, width: 330 }));
    STAT_KEYS.forEach((key: StatKey, k) => {
      c.add(
        button(this, GAME_WIDTH / 2, top + 260 + k * 58, `${STAT_LABELS[key]} (+${insect.training[key]}/20)`, () => {
          this.run((s) => doTrain(s, insect.id, key), insect.id);
        }, { w: 260 }),
      );
    });
    c.add(button(this, GAME_WIDTH / 2, top + 260 + 4 * 58 + 10, 'Retour', () => this.openSheet(insect.id), { w: 160, color: COLORS.panelLight, textColor: COLORS.text }));
  }

  private sellPanel(c: Phaser.GameObjects.Container, insect: Insect, top: number): void {
    const price = insectValue(insect, FAMILIES[insect.family]);
    c.add(label(this, 28, top + 190, `Vendre ${insect.name} pour ${formatMoney(price)} ?\nIl quittera ton élevage pour toujours.`, { size: 16, width: 330 }));
    c.add(button(this, GAME_WIDTH / 2, top + 290, `Vendre (${price})`, () => this.run((s) => doSell(s, insect.id), null), { w: 220, color: COLORS.danger, textColor: '#FFFFFF' }));
    c.add(button(this, GAME_WIDTH / 2, top + 350, 'Garder', () => this.openSheet(insect.id), { w: 220, color: COLORS.panelLight, textColor: COLORS.text }));
  }

  private breedPanel(c: Phaser.GameObjects.Container, insect: Insect, top: number, partnerId?: string): void {
    const s = getState(this);
    const family = FAMILIES[insect.family];
    if (!partnerId) {
      const partners = s.insects.filter((i) => i.alive && i.family === insect.family && i.sex !== insect.sex);
      c.add(label(this, 28, top + 180, partners.length ? 'Avec qui ?' : 'Aucun partenaire de sa famille et de l\'autre sexe.', { size: 16, width: 330 }));
      partners.slice(0, 7).forEach((p, k) => {
        const check = canBreed(insect, p, s.day);
        c.add(
          button(this, GAME_WIDTH / 2, top + 236 + k * 54, check.ok ? `${p.name}` : `${p.name} — ${check.reason}`, () => this.openSheet(insect.id, 'breed', p.id), {
            w: 330,
            disabled: !check.ok,
            fontSize: 14,
          }),
        );
      });
      c.add(button(this, GAME_WIDTH / 2, GAME_HEIGHT - 60, 'Retour', () => this.openSheet(insect.id), { w: 160, color: COLORS.panelLight, textColor: COLORS.text }));
      return;
    }
    const partner = s.insects.find((i) => i.id === partnerId);
    if (!partner) return this.openSheet(insect.id);
    const odds = previewOdds(family, insect.genome, partner.genome);
    c.add(label(this, 28, top + 176, `Avec ${partner.name} : chances pour le bébé`, { size: 16, width: 330, bold: true }));
    let y = top + 210;
    for (const locus of family.loci) {
      const text = odds[locus.id].map((o) => `${o.allele.label} ${Math.round(o.p * 100)} %`).join(' · ');
      c.add(label(this, 28, y, `${locus.label} : ${text}`, { size: 14, width: 334 }));
      y += 40;
    }
    c.add(label(this, 28, y, `Chance de mutation : ${Math.round(s.mutationChance[family.id] * 100)} %. Un seul œuf, il éclot en 1 jour.`, { size: 13, color: COLORS.muted, width: 334 }));
    c.add(button(this, GAME_WIDTH / 2, GAME_HEIGHT - 116, 'Pondre', () => {
      const mother = insect.sex === 'F' ? insect.id : partner.id;
      const father = insect.sex === 'F' ? partner.id : insect.id;
      if (act(this, (x) => doBreed(x, mother, father), (m) => toast(this, m, 700))) {
        this.closeSheet();
        this.syncWorld();
        toast(this, 'Un œuf a été pondu !', 600);
      }
    }, { w: 220 }));
    c.add(button(this, GAME_WIDTH / 2, GAME_HEIGHT - 60, 'Retour', () => this.openSheet(insect.id, 'breed'), { w: 160, color: COLORS.panelLight, textColor: COLORS.text }));
  }
}
