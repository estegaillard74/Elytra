import Phaser from 'phaser';
import {
  buryDead, cleanDropping, doBreed, doSell, doTrain, eatNearbyFood, feedInsect, placeFood, rename,
} from '../core/actions';
import { codexProgress } from '../core/codex';
import { insectValue, reveal } from '../core/economy';
import { FAMILIES, geneLoci, RARITY_LABELS } from '../core/families';
import { canBreed, expressed, findAllele, previewOdds, speciesName, speciesOf } from '../core/genetics';
import { effectiveStats, stage, TRAINING_CAP } from '../core/lifecycle';
import { knownTechniques, teach, techniqueOf } from '../core/techniques';
import { tickOnline } from '../core/time';
import { comfort, enclosureOf, inEnclosure, moveInsect } from '../core/enclosure';
import { PERSONALITIES, personalityOf } from '../core/personality';
import { friendsOf, INSEPARABLE } from '../core/affinity';
import { backdropKey, backdropSvg, fallbackTones, HORIZON, liteSvg } from '../render/habitatBackdrop';
import { openFurnish } from './furnish';
import { STAT_KEYS, STAT_LABELS, type Enclosure, type FoodId, type GameState, type Insect, type StatKey, type TechniqueId } from '../core/types';
import type { TrainRequest } from './TrainScene';
import { ensureInsectTexture, insectImage, svgDataUrl } from '../render/textures';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, RES, TOP_BAR_HEIGHT } from '../ui/layout';
import { act, getState, isTestMode, persist, RESUMED_EVENT, setState } from '../ui/store';
import { playCue } from '../ui/sound';
import { setTarget } from '../ui/targets';
import { button, formatMoney, gauge, label, panel, toast, topBar } from '../ui/widgets';

const TANK_H = GAME_HEIGHT - TOP_BAR_HEIGHT - 10 - 158; // 572 sur un écran de 844, la nourriture dessous
const BOUNDS = { x1: 46, x2: 344, y1: 236, y2: TOP_BAR_HEIGHT + 10 + TANK_H - 34 };
const TANK = { x: 12, y: TOP_BAR_HEIGHT + 10, w: GAME_WIDTH - 24, h: TANK_H };
/** Le décor réaliste occupe tout l'écran sous la barre du haut (la nourriture est posée par-dessus). */
const SCENE = { x: 0, y: TOP_BAR_HEIGHT, w: GAME_WIDTH, h: GAME_HEIGHT - TOP_BAR_HEIGHT };
const TRAY_Y = TANK.y + TANK.h + 12;
const TICK_MS = 250;
const SAVE_EVERY_MS = 10_000;
const FOOD_KEYS: FoodId[] = ['pomme', 'seve', 'miel', 'salade', 'ver', 'mouche', 'proie'];
const FOOD_LABELS: Record<FoodId, string> = { pomme: 'Pomme', seve: 'Sève', ver: 'Vers', mouche: 'Mouche', vitamine: 'Vitamine', miel: 'Miel', proie: 'Proie', salade: 'Salade' };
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
  private tank!: Phaser.GameObjects.Zone;
  private sheet: Phaser.GameObjects.Container | null = null;
  private sheetId: string | null = null;
  private refreshBar: () => void = () => {};
  private sinceSave = 0;
  private sinceTick = 0;
  private announced = new Set<string>();
  /** Enclos affiché. */
  private here = '';

  constructor() {
    super('Habitat');
  }

  create(): void {
    this.walkers = new Map();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.backdropGen++);
    this.foodSprites = new Map();
    this.droppingSprites = new Map();
    this.selectedFood = null;
    this.sheet = null;
    this.sheetId = null;
    this.sinceSave = 0;
    this.sinceTick = 0;
    const st = getState(this);
    const wanted = this.registry.get('enclosure') as string | undefined;
    this.here = st.enclosures.some((e) => e.id === wanted) ? wanted! : st.enclosures[0].id;
    this.drawTank();
    this.drawEnclosureBar();
    this.refreshBar = topBar(this, 'Habitat');
    const tank = this.add.zone(TANK.x + TANK.w / 2, TANK.y + TANK.h / 2, TANK.w, TANK.h).setInteractive();
    // worldX/worldY : coordonnées du jeu (p.x/p.y sont en pixels d'écran, multipliés par le zoom Retina)
    tank.on('pointerup', (p: Phaser.Input.Pointer) => this.tapTank(p.worldX, p.worldY));
    tank.setDepth(1);
    this.tank = tank;
    this.drawTray();
    this.syncWorld();
    this.showAbsence();
    // retour du dressage : on retrouve la fiche de l'insecte
    const back = this.registry.get('sheet') as string | undefined;
    this.registry.remove('sheet');
    if (back) this.openSheet(back);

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

  /** Change d'enclos affiché (redessine tout l'écran). */
  /** Numéro du dernier décor demandé (un décor qui arrive trop tard est ignoré). */
  private backdropGen = 0;

  showEnclosure(id: string): void {
    persist(getState(this));
    this.registry.set('enclosure', id);
    this.scene.restart();
  }

  private drawEnclosureBar(): void {
    const s = getState(this);
    const index = s.enclosures.findIndex((e) => e.id === this.here);
    const e = s.enclosures[index];
    const y = TANK.y + 26;
    const layer = this.add.container(0, 0).setDepth(350);
    const many = s.enclosures.length > 1;
    if (many) {
      layer.add(button(this, TANK.x + 34, y, '←', () => this.showEnclosure(s.enclosures[(index - 1 + s.enclosures.length) % s.enclosures.length].id), { w: 44, color: COLORS.panelLight, textColor: COLORS.text, fontSize: 20 }));
      layer.add(button(this, TANK.x + 84, y, '→', () => this.showEnclosure(s.enclosures[(index + 1) % s.enclosures.length].id), { w: 44, color: COLORS.panelLight, textColor: COLORS.text, fontSize: 20 }));
    }
    const fams = [...new Set(s.insects.filter((i) => i.alive && inEnclosure(s, i, e.id)).map((i) => i.family))];
    const comfortText = fams.length ? ` · confort ${Math.round(fams.reduce((n, f) => n + comfort(e, f), 0) / fams.length)}` : '';
    const name = label(this, TANK.x + (many ? 120 : 22), y - 9, `${e.name}${comfortText}`, { size: 14, bold: true, color: COLORS.text });
    // étiquette claire en pilule, lisible sur le décor
    const tag = this.add.graphics();
    tag.fillStyle(0xfafbf3, 0.92).fillRoundedRect(name.x - 12, y - 16, name.width + 24, 32, 16);
    layer.add([tag, name]);
    layer.add(button(this, TANK.x + TANK.w - 58, y, 'Aménager', () => {
      if (!this.sheet) openFurnish(this, this.here);
    }, { w: 100, color: COLORS.warm, textColor: COLORS.text, fontSize: 14, noOutline: true }));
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
    if (s.foods.length < before.foods.length) playCue('manger');
    if (hatched.length) playCue('eclosion');
    if (died.length) playCue('adieu');
    for (const baby of hatched) {
      toast(this, `Un œuf a éclos : ${speciesName(FAMILIES[baby.family], baby.genome)} !`, 600);
      const w = this.walkers.get(baby.id);
      if (w?.sprite) this.tweens.add({ targets: w.sprite, scale: { from: 0.3 / RES, to: 1 / RES }, duration: 600, ease: 'Back.Out' });
    }
    if (codexProgress(s.codex).found > found) this.time.delayedCall(1200, () => {
      toast(this, 'Nouveau dans le carnet !', 560);
      playCue('decouverte');
    });
    if (!before.mantisGiftDone && s.mantisGiftDone) {
      this.time.delayedCall(2600, () => toast(this, 'Un vendeur de passage t\'offre un couple de mantes ! Va au Marché.', 600));
    }
    for (const d of died) toast(this, `${d.name} s'est éteint… Il est conservé dans la salle des trophées (Jardin).`, 520);
    const now = Date.now();
    const back = (s.expeditions ?? []).filter((e) => e.endMs <= now && !this.announced.has(e.insectId));
    for (const e of back) {
      this.announced.add(e.insectId);
      const who = s.insects.find((i) => i.id === e.insectId);
      if (who) this.time.delayedCall(400, () => toast(this, `${who.name} est rentré d'expédition ! Son butin t'attend au Jardin.`, 600));
    }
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
    const s = getState(this);
    const e = s.enclosures.find((x) => x.id === this.here) ?? s.enclosures[0];
    // décor simple (fond + sol en dégradé) pendant que le décor réaliste se dessine, et en secours
    const t = fallbackTones(e);
    const g = this.add.graphics().setDepth(-2);
    g.fillStyle(t.wall, 1).fillRect(SCENE.x, SCENE.y, SCENE.w, HORIZON + 10);
    const mid = SCENE.y + HORIZON + (SCENE.h - HORIZON) * 0.45;
    g.fillGradientStyle(t.floor[0], t.floor[0], t.floor[1], t.floor[1], 1).fillRect(SCENE.x, SCENE.y + HORIZON, SCENE.w, mid - SCENE.y - HORIZON);
    g.fillGradientStyle(t.floor[1], t.floor[1], t.floor[2], t.floor[2], 1).fillRect(SCENE.x, mid, SCENE.w, SCENE.y + SCENE.h - mid);
    this.loadBackdrop(e);
  }

  /** Décor réaliste de l'enclos, meubles compris (dessiné une fois puis gardé en mémoire). */
  private loadBackdrop(e: Enclosure): void {
    const key = backdropKey(e);
    const gen = ++this.backdropGen;
    const scale = Math.min(RES, 2);
    const show = () => {
      // pas de sys.isActive() ici : pendant create() la scène n'est pas encore « active »,
      // et un décor déjà en mémoire (retour sur un enclos) ne s'affichait plus.
      if (gen === this.backdropGen && this.textures.exists(key)) {
        this.add.image(SCENE.x, SCENE.y, key).setOrigin(0).setScale(1 / scale).setDepth(-1);
      }
    };
    if (this.textures.exists(key)) return show();
    const px = Math.round(SCENE.w * scale);
    const svg = backdropSvg(e, SCENE.w, SCENE.h, px);
    // Safari iPhone : une grande image SVG envoyée telle quelle peut rester vide.
    // On la peint d'abord sur un canvas, on vérifie qu'elle n'est pas vide, sinon on réessaie
    // puis on passe à une version sans filtres.
    rasterize(svg, px, Math.round((px * SCENE.h) / SCENE.w))
      .catch(() => rasterize(liteSvg(svg), px, Math.round((px * SCENE.h) / SCENE.w)))
      .then((canvas) => {
        try {
          if (!this.textures.exists(key)) this.textures.addCanvas(key, canvas);
          show();
        } catch {
          // canvas refusé par le navigateur : on garde le décor simple
        }
      })
      .catch(() => undefined);
  }

  private drawTray(): void {
    this.trayLayer?.destroy();
    const s = getState(this);
    const items: Phaser.GameObjects.GameObject[] = [];
    setTarget(this, 'enclos', this.selectedFood === 'pomme' ? this.tank : null);
    items.push(
      label(this, 16, TRAY_Y, this.selectedFood ? `Touche l'enclos pour poser : ${FOOD_LABELS[this.selectedFood]}` : 'Nourriture : touche-la, puis touche l\'enclos', {
        size: 12,
        color: '#FFFFFF',
      }).setShadow(1, 1, '#000', 3),
    );
    FOOD_KEYS.forEach((food, k) => {
      const count = s.inventory[food] ?? 0;
      const selected = this.selectedFood === food;
      items.push(
        button(this, 51 + (k % 4) * 96, TRAY_Y + 46 + Math.floor(k / 4) * 48, `${FOOD_LABELS[food]} ×${count}`, () => {
          this.selectedFood = selected ? null : food;
          this.drawTray();
        }, {
          w: 90,
          h: 44,
          fontSize: 13,
          disabled: count === 0,
          target: `tray-${food}`,
          color: selected ? COLORS.warm : COLORS.panelLight,
          textColor: selected ? '#1C1208' : COLORS.text,
        }),
      );
    });

    this.trayLayer = this.add.container(0, 0, items).setDepth(400);
  }

  private tapTank(x: number, y: number): void {
    if (this.sheet || !this.selectedFood) return;
    const food = this.selectedFood;
    const fx = Phaser.Math.Clamp(x, BOUNDS.x1, BOUNDS.x2);
    const fy = Phaser.Math.Clamp(y, BOUNDS.y1, BOUNDS.y2);
    if (act(this, (s) => placeFood(s, food, fx, fy, this.here), (m) => toast(this, m))) {
      if ((getState(this).inventory[food] ?? 0) === 0) this.selectedFood = null;
      this.drawTray();
      this.syncWorld();
    }
  }

  // ---------- Monde ----------

  syncWorld(): void {
    const all = getState(this);
    // seulement ce qui est dans l'enclos affiché
    const s: GameState = {
      ...all,
      insects: all.insects.filter((i) => inEnclosure(all, i, this.here) && !i.awayUntilMs),
      foods: all.foods.filter((f) => inEnclosure(all, f, this.here)),
      droppings: all.droppings.filter((d) => inEnclosure(all, d, this.here)),
    };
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
    const size = st === 'adulte' ? 86 : st === 'larve' ? 58 : 38;
    ensureInsectTexture(this, FAMILIES[insect.family], insect.genome, st, size).then((key) => {
      w.loading = false;
      if (!this.walkers.has(insect.id) || !this.sys.isActive()) return;
      const old = w.sprite;
      const x = old?.x ?? Phaser.Math.Between(BOUNDS.x1, BOUNDS.x2);
      const y = old?.y ?? Phaser.Math.Between(BOUNDS.y1 + 60, BOUNDS.y2);
      old?.destroy();
      const sprite = insectImage(this, x, y, key).setInteractive({ useHandCursor: true });
      sprite.on('pointerup', (p: Phaser.Input.Pointer) => {
        // partie guidée : « touche l'enclos pour poser la pomme » marche aussi sur un insecte
        if (this.selectedFood && getState(this).tutorial?.step === 'nourrir') return this.tapTank(p.worldX, p.worldY);
        if (!this.sheet) this.openSheet(insect.id);
      });
      w.sprite = sprite;
      if (insect.alive && st !== 'larve') setTarget(this, st === 'oeuf' ? 'oeuf' : 'insecte', sprite);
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
          const target = insect.needs.faim < 70 ? s.foods.find((f) => foods.includes(f.food) && inEnclosure(s, f, this.here)) : undefined;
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
      } else if (f.food === 'ver') {
        g.lineStyle(5, 0xc9a25f, 1).beginPath().arc(0, 0, 8, 0.2, Math.PI * 1.4).strokePath();
        g.lineStyle(1, 0x7a5a2a, 1).beginPath().arc(0, 0, 8, 0.2, Math.PI * 1.4).strokePath();
      } else if (f.food === 'salade') {
        g.fillStyle(0x6fbf3a, 1).fillEllipse(-4, 0, 14, 18).fillEllipse(5, 2, 13, 16);
        g.fillStyle(0xb8e986, 0.8).fillEllipse(0, 0, 6, 12);
      } else if (f.food === 'miel') {
        // petite flaque de miel doré avec un reflet
        g.fillStyle(0xb8740e, 1).fillEllipse(0, 2, 24, 13);
        g.fillStyle(0xf0a92a, 1).fillEllipse(0, 0, 21, 11);
        g.fillStyle(0xfbd77a, 0.9).fillEllipse(-4, -2, 8, 3);
      } else if (f.food === 'proie') {
        // insecte mort couché sur le dos, pattes en l'air
        g.lineStyle(1.5, 0x3a2614, 1);
        for (const sx of [-1, 1]) for (const dy of [-4, 0, 4]) g.lineBetween(sx * 5, dy, sx * 10, dy - 4);
        g.fillStyle(0x6b4a2c, 1).fillEllipse(0, 0, 12, 16);
        g.fillStyle(0x8a6440, 1).fillEllipse(0, 2, 8, 9);
        g.fillStyle(0x3a2614, 1).fillCircle(0, -9, 3.5);
      } else if (f.food === 'vitamine') {
        g.fillStyle(0xffffff, 1).fillRoundedRect(-9, -4, 18, 8, 4);
        g.fillStyle(0xe2553f, 1).fillRoundedRect(-9, -4, 9, 8, { tl: 4, bl: 4, tr: 0, br: 0 });
      } else {
        // mouche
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
    const absence = this.registry.get('absence') as { days: number; hatched: number; gift: boolean; ants?: number } | undefined;
    if (!absence || absence.days < 0.05) return;
    this.registry.remove('absence');
    const lines = [`Pendant ton absence, ${absence.days.toFixed(1).replace('.', ',')} jours ont passé dans le bocal.`];
    lines.push(absence.hatched > 0 ? `${absence.hatched} œuf(s) ont éclos.` : 'Tes insectes ont grandi.');
    if (absence.gift) lines.push('Un vendeur t\'attend au Marché avec un cadeau.');
    if ((absence.ants ?? 0) > 0) lines.push(`La fourmilière a grandi : ${absence.ants} fourmi(s) de plus.`);
    lines.push('Personne n\'est mort, mais ils ont faim : pense à les nourrir.');
    const c = this.add.container(0, 0).setDepth(900);
    const dim = this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.55).setInteractive();
    c.add([dim, panel(this, 30, 280, GAME_WIDTH - 60, 300)]);
    c.add(label(this, 50, 300, 'Bon retour !', { serif: true, size: 24 }));
    c.add(label(this, 50, 342, lines.join('\n'), { size: 15, width: GAME_WIDTH - 100 }));
    c.add(button(this, GAME_WIDTH / 2, 540, 'D\'accord', () => c.destroy(), { w: 160 }));
  }

  // ---------- Fiche ----------

  private closeSheet(): void {
    this.sheet?.destroy();
    this.sheet = null;
    this.sheetId = null;
  }

  private openSheet(id: string, mode: 'main' | 'train' | 'breed' | 'sell' | 'move' = 'main', partnerId?: string): void {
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
    c.add(button(this, GAME_WIDTH - 62, top + 32, 'Fermer', () => this.closeSheet(), { w: 92, color: COLORS.panelLight, textColor: COLORS.text, target: 'fermer' }));

    ensureInsectTexture(this, family, insect.genome, st, 120).then((key) => {
      if (this.sheet === c && this.sys.isActive()) c.add(insectImage(this, 84, top + 84, key));
    });
    const sex = insect.sex === 'M' ? '♂ mâle' : '♀ femelle';
    c.add(label(this, 150, top + 62, insect.name, { serif: true, size: 21, width: 220 }));
    const sp = speciesOf(family, insect.genome);
    c.add(label(this, 150, top + 92, `${sp.label} · ${RARITY_LABELS[sp.rarity ?? 'commune'].toLowerCase()}`, { size: 14, color: COLORS.accentText, width: 220 }));
    c.add(label(this, 150, top + 114, `${sex} · ${STAGE_LABELS[st]} · ${Math.floor(insect.ageDays)} j`, { size: 14, color: COLORS.muted }));
    const friend = friendsOf(s, insect)[0];
    const friendText = friend ? ` · ${friend.value >= INSEPARABLE ? '♥♥' : '♥'} ${friend.insect.name}` : '';
    c.add(label(this, 150, top + 136, `${insect.trophies ? `${insect.trophies} trophée(s)` : family.label.slice(0, -1)}${friendText}`, { size: 14, color: COLORS.warmText, width: 220 }));

    const perso = PERSONALITIES[personalityOf(insect)];
    c.add(label(this, 28, top + 158, `Caractère : ${perso.label}. ${perso.effect}`, { size: 13, color: COLORS.accentText, width: 334 }));

    if (mode === 'train') return this.trainPanel(c, insect, top + 22);
    if (mode === 'breed') return this.breedPanel(c, insect, top + 22, partnerId);
    if (mode === 'sell') return this.sellPanel(c, insect, top + 22);
    if (mode === 'move') return this.movePanel(c, insect, top + 22);

    // écran court (appli iPhone ≈ 700 de haut) : fiche plus serrée pour que les boutons ne couvrent rien
    const compact = GAME_HEIGHT < 780;
    const row = compact ? 18 : 22;
    let y = top + (compact ? 198 : 206);
    const needs: [string, number, number][] = [
      ['Faim', insect.needs.faim, COLORS.faim],
      ['Bien-être', insect.needs.bienEtre, COLORS.bienEtre],
      ['Santé', insect.needs.sante, COLORS.sante],
    ];
    for (const [name, value, color] of needs) {
      c.add(label(this, 28, y - 4, name, { size: 14 }));
      c.add(gauge(this, 120, y, 240, value, color));
      y += row;
    }
    y += compact ? 4 : 8;
    const stats = effectiveStats(insect, family);
    for (const key of STAT_KEYS) {
      c.add(label(this, 28, y, STAT_LABELS[key], { size: 14 }));
      if (insect.statsHidden) {
        c.add(label(this, 120, y, '???', { size: 14, color: COLORS.muted, bold: true }));
      } else {
        c.add(gauge(this, 120, y + 4, 180, stats[key], COLORS.accent));
        c.add(label(this, 310, y, `${stats[key]}${insect.training[key] ? ` (+${insect.training[key]})` : ''}`, { size: 14, bold: true }));
      }
      y += row;
    }
    if (insect.statsHidden) {
      c.add(label(this, 28, y, s.loupe ? 'Statistiques inconnues.' : `Statistiques inconnues : observe-le ${Math.max(0, Math.ceil(3 - insect.observedDays))} jour(s) ou achète la loupe.`, { size: 13, color: COLORS.muted, width: 330 }));
      y += 34;
    }
    y += compact ? 4 : 6;
    const shown = expressed(family, insect.genome);
    // sans microscope sur écran court : gènes sur deux colonnes
    const twoCols = compact && !s.microscope;
    const geneRow = compact ? 17 : 20;
    const geneSize = compact ? 13 : 14;
    geneLoci(family).forEach((locus, k) => {
      const a = shown[locus.id];
      const gx = twoCols && k % 2 === 1 ? 200 : 28;
      c.add(label(this, gx, y, `${locus.label} : ${a.label}${a.mutant ? ' ★' : ''}`, { size: geneSize, color: a.mutant ? COLORS.warmText : COLORS.text, width: twoCols ? 166 : 200 }));
      if (s.microscope) {
        const [x1, x2] = insect.genome[locus.id];
        const hidden = x1 === a.id ? x2 : x1;
        const text = hidden === a.id ? 'caché : même' : `caché : ${findAllele(locus, hidden).label}`;
        c.add(label(this, 230, y, text, { size: compact ? 12 : 13, color: hidden === a.id ? COLORS.muted : COLORS.accentText }).setFontStyle('italic'));
      }
      if (!twoCols || k % 2 === 1) y += geneRow;
    });
    if (twoCols && geneLoci(family).length % 2 === 1) y += geneRow;
    const power = label(this, 28, y + 2, `Pouvoir : ${sp.powerText}`, { size: compact ? 12 : 13, color: COLORS.warmText, width: 334 });
    c.add(power);
    y += power.height + 10;
    // boutons en bas de la fiche, jamais par-dessus le texte
    const by = GAME_HEIGHT - (compact ? 122 : 132);
    const hint = s.microscope
      ? 'Microscope : à droite, la version cachée de chaque gène. Elle peut passer au bébé !'
      : 'Microscope (Marché, après 3 naissances) : montrera ici les versions cachées.';
    const hintLabel = label(this, 28, y, hint, { size: 12, color: COLORS.muted, width: 334 });
    if (y + hintLabel.height <= by - 30) c.add(hintLabel);
    else hintLabel.destroy();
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
    row2.push(['Déménager', () => this.openSheet(id, 'move'), alive && s.enclosures.length > 1]);
    row1.forEach(([text, f, ok], k) => c.add(button(this, 70 + k * 125, by, text, f, { w: 114, disabled: !ok, fontSize: 14 })));
    row2.forEach(([text, f, ok], k) => c.add(button(this, 70 + k * 125, by + 56, text, f, { w: 114, disabled: !ok, fontSize: 14, target: text === 'Croiser' ? 'croiser' : undefined })));
  }

  private movePanel(c: Phaser.GameObjects.Container, insect: Insect, top: number): void {
    const s = getState(this);
    const home = enclosureOf(s, insect).id;
    c.add(label(this, 28, top + 180, 'Vers quel enclos ? (le confort dépend de sa famille)', { size: 15, width: 330 }));
    s.enclosures.forEach((e, k) => {
      const here = e.id === home;
      c.add(button(this, GAME_WIDTH / 2, top + 240 + k * 58, `${e.name} · confort ${comfort(e, insect.family)}${here ? ' (ici)' : ''}`, () => {
        if (act(this, (x) => moveInsect(x, insect.id, e.id), (m) => toast(this, m, 700))) {
          this.closeSheet();
          toast(this, `${insect.name} déménage : ${e.name}.`, 600);
          this.syncWorld();
        }
      }, { w: 300, disabled: here, fontSize: 14 }));
    });
    c.add(button(this, GAME_WIDTH / 2, top + 240 + s.enclosures.length * 58 + 10, 'Retour', () => this.openSheet(insect.id), { w: 160, color: COLORS.panelLight, textColor: COLORS.text }));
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
    const s = getState(this);
    const tired = insect.lastTrainingDay === Math.floor(s.day);
    let y = top + 180;
    const intro = label(this, 28, y, tired ? 'Il a déjà eu sa séance aujourd\'hui. Reviens demain !' : 'Une séance par jour. En jouant : 1 à 3 points. « Rapide » : 1 ou 2 points, sans jouer.', { size: 14, width: 330 });
    c.add(intro);
    y += 68;
    STAT_KEYS.forEach((key: StatKey) => {
      const off = tired || insect.training[key] >= TRAINING_CAP;
      c.add(button(this, 138, y, `${STAT_LABELS[key]} (+${insect.training[key]}/${TRAINING_CAP})`, () => this.scene.start('Train', { insectId: insect.id, stat: key } satisfies TrainRequest), { w: 220, disabled: off }));
      c.add(button(this, 308, y, 'Rapide', () => this.run((x) => doTrain(x, insect.id, key), insect.id), { w: 100, disabled: off, color: COLORS.panelLight, textColor: COLORS.text }));
      y += 51;
    });
    const known = knownTechniques(s);
    const learned = insect.technique ? techniqueOf(insect.technique) : null;
    if (known.length) c.add(button(this, GAME_WIDTH / 2, y + 6, `Technique : ${learned ? learned.label : 'aucune'}`, () => this.openTechniques(insect.id), { w: 330, color: COLORS.warm }));
    else c.add(label(this, 28, y - 16, 'Techniques : chaque champion battu t\'en apprend une.', { size: 14, bold: true, color: COLORS.warmText, width: 330 }));
    c.add(button(this, GAME_WIDTH / 2, GAME_HEIGHT - 48, 'Retour', () => this.openSheet(insect.id), { w: 160, color: COLORS.panelLight, textColor: COLORS.text }));
  }

  /** Les techniques des champions battus : ce que fait chacune. */
  private openTechniques(id: string): void {
    const s = getState(this);
    const insect = s.insects.find((i) => i.id === id);
    const c = this.sheet;
    if (!insect || !c) return;
    const known = knownTechniques(s);
    const h = 124 + known.length * 80;
    const y0 = (GAME_HEIGHT - h) / 2;
    const box = this.add.container(0, 0);
    c.add(box);
    box.add([this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.5).setInteractive(), panel(this, 16, y0, GAME_WIDTH - 32, h)]);
    box.add(label(this, 32, y0 + 14, 'Techniques de champion', { serif: true, size: 22 }));
    known.forEach((t, k) => {
      const y = y0 + 54 + k * 80;
      box.add(label(this, 32, y, t.label, { size: 15, bold: true }));
      box.add(label(this, 32, y + 22, t.text, { size: 13, color: COLORS.muted, width: 216 }));
      const mine = insect.technique === t.id;
      box.add(button(this, 308, y + 30, mine ? 'Apprise' : 'Choisir', () => {
        box.destroy();
        this.openTechnique(id, t.id);
      }, { w: 100, disabled: mine, color: COLORS.warm }));
    });
    box.add(button(this, GAME_WIDTH / 2, y0 + h - 36, 'Fermer la liste', () => box.destroy(), { w: 170, color: COLORS.panelLight, textColor: COLORS.text }));
  }

  /** Avant d'apprendre une technique : ce qu'elle fait, et ce qu'elle remplace. */
  private openTechnique(id: string, techniqueId: TechniqueId): void {
    const insect = getState(this).insects.find((i) => i.id === id);
    const c = this.sheet;
    if (!insect || !c) return;
    const t = techniqueOf(techniqueId);
    const box = this.add.container(0, 0);
    c.add(box);
    const y0 = GAME_HEIGHT / 2 - 130;
    box.add([this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.5).setInteractive(), panel(this, 30, y0, GAME_WIDTH - 60, 260)]);
    box.add(label(this, 50, y0 + 18, t.label, { serif: true, size: 24 }));
    const forget = insect.technique ? `\nIl oubliera : ${techniqueOf(insect.technique).label}.` : '';
    box.add(label(this, 50, y0 + 58, `${t.text}\nUne fois par combat. L'apprendre prend sa séance du jour.${forget}`, { size: 15, width: 290 }));
    box.add(button(this, 122, y0 + 214, 'Annuler', () => box.destroy(), { w: 130, color: COLORS.panelLight, textColor: COLORS.text }));
    box.add(button(this, 268, y0 + 214, 'Apprendre', () => this.run((s) => teach(s, id, techniqueId), id), { w: 130, color: COLORS.warm }));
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
        const apart = enclosureOf(s, p).id !== enclosureOf(s, insect).id;
        const check = apart ? { ok: false as const, reason: 'autre enclos' } : canBreed(insect, p, s.day);
        c.add(
          button(this, GAME_WIDTH / 2, top + 236 + k * 54, check.ok ? `${p.name}` : `${p.name} — ${check.reason}`, () => this.openSheet(insect.id, 'breed', p.id), {
            w: 330,
            disabled: !check.ok,
            target: 'partenaire',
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
    for (const locus of geneLoci(family)) {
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
    }, { w: 220, target: 'pondre' }));
    c.add(button(this, GAME_WIDTH / 2, GAME_HEIGHT - 60, 'Retour', () => this.openSheet(insect.id, 'breed'), { w: 160, color: COLORS.panelLight, textColor: COLORS.text }));
  }
}

/** Peint un SVG sur un canvas et rejette la promesse si le résultat est vide. */
async function rasterize(svg: string, width: number, height: number): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.width = width;
  img.height = height;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('svg'));
    img.src = svgDataUrl(svg);
  });
  try {
    await img.decode();
  } catch {
    // decode() peut échouer sur certains navigateurs alors que l'image est utilisable
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas');
  for (let attempt = 0; attempt < 4; attempt++) {
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    if (!isBlank(ctx, width, height)) return canvas;
    await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
  }
  throw new Error('vide');
}

function isBlank(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  // Le fond du décor est opaque partout : quelques points transparents = image pas dessinée.
  const points = [[0.5, 0.05], [0.5, 0.5], [0.1, 0.9], [0.9, 0.7]];
  try {
    return points.some(([fx, fy]) => ctx.getImageData(Math.floor(fx * (width - 1)), Math.floor(fy * (height - 1)), 1, 1).data[3] === 0);
  } catch {
    return false; // lecture interdite par le navigateur : on fait confiance au dessin
  }
}
