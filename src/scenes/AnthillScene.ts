import Phaser from 'phaser';
import {
  ANT_SPECIES, anthillOf, BUILDABLE_ROOMS, broodCap, canDig, cancelTask, COLS, DIG_WORK, digPerDay, eatPerDay, ENTRANCE,
  gatherPerDay, granaryCap, harvestAnthill, harvestable, hasRoom, housing, isDug, isRoom, MAX_ROOM_LEVEL, nudgeRole, orderDig,
  orderUpgrade, queenLevel, reserve, ROLE_IDS, ROLE_LABELS, roleCounts, ROOM_EXTRA_WORK, ROOM_LABELS, ROOM_TEXT, ROWS,
  soldierCap, upgradeWork, type Anthill, type RoomKind,
} from '../core/anthill';
import { buryDead, eatNearbyFood } from '../core/actions';
import { DAY_MS, TEST_SPEED, tickOnline } from '../core/time';
import type { GameState } from '../core/types';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, TOP_BAR_HEIGHT } from '../ui/layout';
import { act, getState, isTestMode, persist, setState } from '../ui/store';
import { button, label, panel, toast, topBar } from '../ui/widgets';

/** Vue en coupe : les cases de la fourmilière. */
/** Écran court (appli iPhone ≈ 700) : panneau du bas resserré et cases un peu moins hautes. */
const COMPACT = GAME_HEIGHT < 844;
const INFO_H = COMPACT ? 176 : 250;
export const GRID = {
  x: 27,
  y: COMPACT ? 196 : 200,
  cw: 56,
  ch: COMPACT ? Math.min(48, Math.floor((GAME_HEIGHT - 196 - 10 - INFO_H - 8) / 8)) : 48,
};
const TICK_MS = 500;
const SAVE_EVERY_MS = 10_000;

const ROOM_COLORS: Record<RoomKind, number> = { reine: 0x5a2f4a, nurserie: 0x3d4a2a, grenier: 0x5a4320, caserne: 0x4a2a2a };
const ROOM_SHORT: Record<RoomKind, string> = { reine: 'Reine', nurserie: 'Nurserie', grenier: 'Grenier', caserne: 'Caserne' };

function fmt(n: number): string {
  return (Math.round(n * 10) / 10).toString().replace('.', ',');
}

export function cellCenter(i: number): { x: number; y: number } {
  return { x: GRID.x + (i % COLS) * GRID.cw + GRID.cw / 2, y: GRID.y + Math.floor(i / COLS) * GRID.ch + GRID.ch / 2 };
}

interface Walker {
  dot: Phaser.GameObjects.Arc;
  cell: number;
}

/** L'intérieur d'une fourmilière : on creuse, on agrandit les salles, on règle les rôles, on récolte. */
export class AnthillScene extends Phaser.Scene {
  private anthillId = '';
  private refreshBar: () => void = () => {};
  private gridLayer: Phaser.GameObjects.Container | null = null;
  private infoLayer: Phaser.GameObjects.Container | null = null;
  private sheet: Phaser.GameObjects.Container | null = null;
  private sheetCell = -1;
  private walkers: Walker[] = [];
  private gridSig = '';
  private sinceTick = 0;
  private sinceSave = 0;

  constructor() {
    super('Anthill');
  }

  init(data: { id?: string }): void {
    this.anthillId = data.id ?? getState(this).anthills?.[0]?.id ?? '';
  }

  create(): void {
    this.gridLayer = null;
    this.infoLayer = null;
    this.sheet = null;
    this.walkers = [];
    this.gridSig = '';
    if (!this.anthill()) {
      this.scene.start('Garden');
      return;
    }
    this.refreshBar = topBar(this, 'Garden');
    this.drawStatic();
    this.redraw();
  }

  private anthill(): Anthill | undefined {
    return anthillOf(getState(this), this.anthillId);
  }

  update(_t: number, delta: number): void {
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
  }

  /** Le temps continue pendant qu'on regarde les fourmis (comme dans l'Habitat). */
  private tick(ms: number): void {
    const before = getState(this);
    const alive = before.insects.filter((i) => i.alive).length;
    let s = eatNearbyFood(tickOnline(before, ms, isTestMode()));
    const died = alive - s.insects.filter((i) => i.alive).length;
    if (died > 0) s = buryDead(s);
    setState(this, s, died > 0);
    if (died > 0) toast(this, 'Un de tes insectes s\'est éteint… Il est conservé dans la salle des trophées.', 160);
    this.refreshBar();
    this.redraw();
  }

  private run(f: (s: GameState) => GameState, ok?: string): boolean {
    const done = act(this, f, (m) => toast(this, m, 160));
    if (done) {
      if (ok) toast(this, ok, 160);
      this.refreshBar();
      this.redraw();
    }
    return done;
  }

  // ---------- Décor fixe ----------

  private drawStatic(): void {
    const a = this.anthill()!;
    const y = TOP_BAR_HEIGHT + 10;
    button(this, 58, y + 22, '‹ Jardin', () => this.scene.start('Garden'), { w: 96, color: COLORS.panelLight, textColor: COLORS.text, fontSize: 14 });
    label(this, 116, y + 2, ANT_SPECIES[a.species].label, { serif: true, size: 20 });
    // ciel et herbe au-dessus de la coupe
    const g = this.add.graphics();
    g.fillStyle(0x3d6b4a, 1).fillRect(GRID.x, GRID.y - 22, COLS * GRID.cw, 22);
    for (let k = 0; k < 40; k++) {
      const x = GRID.x + 4 + k * 8.3;
      g.lineStyle(2, k % 3 ? 0x5f9a5a : 0x7fb86a, 1).lineBetween(x, GRID.y - 2, x + (k % 2 ? 3 : -3), GRID.y - 14 - (k % 4) * 3);
    }
    // l'entrée : un petit dôme de terre
    const e = cellCenter(ENTRANCE);
    g.fillStyle(0x7a5530, 1).fillEllipse(e.x, GRID.y - 6, 54, 22);
    g.fillStyle(0x1a0f06, 1).fillEllipse(e.x, GRID.y - 2, 14, 9);
    g.lineStyle(2, 0x2a1a0c, 1).strokeRect(GRID.x, GRID.y, COLS * GRID.cw, ROWS * GRID.ch);
  }

  // ---------- Coupe ----------

  private redraw(): void {
    const a = this.anthill();
    if (!a) return;
    const sig = JSON.stringify([a.grid, a.tasks.map((t) => [t.cell, t.build, Math.floor((t.done / t.work) * 10)]), Math.floor(a.food), Math.floor(a.brood)]);
    if (sig !== this.gridSig) {
      this.gridSig = sig;
      this.drawGrid(a);
      if (this.sheet && this.sheetCell >= 0) this.openCell(this.sheetCell, true);
    }
    this.syncWalkers(a);
    this.drawInfo(a);
  }

  private drawGrid(a: Anthill): void {
    this.gridLayer?.destroy();
    const c = this.add.container(0, 0).setDepth(10);
    this.gridLayer = c;
    const g = this.add.graphics();
    c.add(g);
    a.grid.forEach((cell, i) => {
      const x = GRID.x + (i % COLS) * GRID.cw;
      const y = GRID.y + Math.floor(i / COLS) * GRID.ch;
      const depth = Math.floor(i / COLS) / ROWS;
      const earth = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.ValueToColor(0x7a5530), Phaser.Display.Color.ValueToColor(0x4a3018), 1, depth,
      );
      g.fillStyle(Phaser.Display.Color.GetColor(earth.r, earth.g, earth.b), 1).fillRect(x, y, GRID.cw, GRID.ch);
      // petits grains de terre
      for (let k = 0; k < 5; k++) g.fillStyle(0x2f1d0d, 0.35).fillCircle(x + ((i * 17 + k * 23) % 50) + 3, y + ((i * 11 + k * 19) % 42) + 3, 1.5);
      if (cell.k === 'caillou') {
        g.fillStyle(0x8a8a82, 1).fillEllipse(x + 28, y + 26, 40, 28);
        g.fillStyle(0xa9a99f, 1).fillEllipse(x + 23, y + 21, 18, 10);
      } else if (cell.k === 'racine') {
        g.lineStyle(5, 0xc9a26b, 1);
        g.beginPath().moveTo(x + 6, y).lineTo(x + 24, y + 20).lineTo(x + 18, y + 34).lineTo(x + 30, y + GRID.ch).strokePath();
        g.lineStyle(3, 0xc9a26b, 1).lineBetween(x + 24, y + 20, x + 48, y + 30);
      } else if (cell.k === 'couloir') {
        this.tunnel(g, a, i, x, y);
      } else if (isRoom(cell)) {
        this.tunnel(g, a, i, x, y);
        g.fillStyle(ROOM_COLORS[cell.k], 1).fillRoundedRect(x + 3, y + 3, GRID.cw - 6, GRID.ch - 6, 14);
        g.lineStyle(1, 0x1a0f06, 1).strokeRoundedRect(x + 3, y + 3, GRID.cw - 6, GRID.ch - 6, 14);
        this.roomContents(g, a, cell.k, x, y);
        c.add(label(this, x + GRID.cw / 2, y + 4, ROOM_SHORT[cell.k], { size: 10, bold: true, color: '#F2E6D0' }).setOrigin(0.5, 0).setShadow(1, 1, '#000', 2));
        c.add(label(this, x + GRID.cw / 2, y + GRID.ch - 15, `niv ${cell.lvl ?? 1}`, { size: 9, color: '#E9C98F' }).setOrigin(0.5, 0));
      }
    });
    // chantiers en cours
    for (const t of a.tasks) {
      const x = GRID.x + (t.cell % COLS) * GRID.cw;
      const y = GRID.y + Math.floor(t.cell / COLS) * GRID.ch;
      g.lineStyle(2, 0xe9c98f, 1).strokeRect(x + 2, y + 2, GRID.cw - 4, GRID.ch - 4);
      g.fillStyle(0x000000, 0.6).fillRect(x + 6, y + GRID.ch - 10, GRID.cw - 12, 5);
      g.fillStyle(0xe9c98f, 1).fillRect(x + 6, y + GRID.ch - 10, (GRID.cw - 12) * Math.min(1, t.done / t.work), 5);
      c.add(label(this, x + GRID.cw / 2, y + 12, t.kind === 'agrandir' ? '⬆' : '⛏', { size: 16 }).setOrigin(0.5, 0));
    }
    // une zone sensible par case
    a.grid.forEach((_cell, i) => {
      const p = cellCenter(i);
      const z = this.add.zone(p.x, p.y, GRID.cw, GRID.ch).setInteractive({ useHandCursor: true });
      z.on('pointerup', () => this.openCell(i));
      c.add(z);
    });
  }

  /** Galerie creusée, reliée aux cases voisines creusées. */
  private tunnel(g: Phaser.GameObjects.Graphics, a: Anthill, i: number, x: number, y: number): void {
    const dark = 0x22140a;
    g.fillStyle(dark, 1).fillRoundedRect(x + 12, y + 10, GRID.cw - 24, GRID.ch - 20, 10);
    const cx = x + GRID.cw / 2;
    const cy = y + GRID.ch / 2;
    const r = Math.floor(i / COLS);
    const col = i % COLS;
    const open = (n: number) => n >= 0 && n < a.grid.length && isDug(a.grid[n]);
    if (r === 0 && i === ENTRANCE) g.fillRect(cx - 7, y, 14, GRID.ch / 2);
    if (r > 0 && open(i - COLS)) g.fillRect(cx - 7, y, 14, GRID.ch / 2);
    if (r < ROWS - 1 && open(i + COLS)) g.fillRect(cx - 7, cy, 14, GRID.ch / 2);
    if (col > 0 && open(i - 1)) g.fillRect(x, cy - 6, GRID.cw / 2, 12);
    if (col < COLS - 1 && open(i + 1)) g.fillRect(cx, cy - 6, GRID.cw / 2, 12);
  }

  private roomContents(g: Phaser.GameObjects.Graphics, a: Anthill, k: RoomKind, x: number, y: number): void {
    const cx = x + GRID.cw / 2;
    const cy = y + GRID.ch / 2 + 2;
    if (k === 'reine') {
      g.fillStyle(0x1a0f06, 1).fillEllipse(cx + 6, cy, 16, 9).fillCircle(cx - 4, cy, 4).fillCircle(cx - 10, cy - 1, 3.5);
      g.fillStyle(0xd9c48a, 0.8).fillEllipse(cx + 4, cy - 6, 12, 5);
    } else if (k === 'nurserie') {
      const n = Math.min(8, Math.ceil(a.brood));
      for (let e = 0; e < n; e++) g.fillStyle(0xf2ead8, 1).fillEllipse(x + 12 + (e % 4) * 10, cy - 3 + Math.floor(e / 4) * 8, 6, 8);
    } else if (k === 'grenier') {
      const n = Math.min(10, Math.ceil((a.food / Math.max(1, granaryCap(a))) * 10));
      for (let e = 0; e < n; e++) g.fillStyle(e % 2 ? 0x6f8a3a : 0x8a5a2a, 1).fillCircle(x + 12 + (e % 5) * 8, cy - 2 + Math.floor(e / 5) * 8, 3.5);
    } else {
      for (let e = 0; e < Math.min(4, Math.ceil(roleCounts(a).soldats / 3)); e++) g.fillStyle(0x2a0e0e, 1).fillCircle(x + 14 + e * 9, cy + 2, 4);
    }
  }

  // ---------- Fourmis qui se promènent ----------

  private syncWalkers(a: Anthill): void {
    const dug = a.grid.map((c, i) => (isDug(c) ? i : -1)).filter((i) => i >= 0);
    const want = Math.min(26, 3 + Math.floor(a.ants / 4));
    while (this.walkers.length < want) {
      const cell = dug[Math.floor(Math.random() * dug.length)];
      const p = cellCenter(cell);
      const dot = this.add.circle(p.x, p.y, 2.6, 0x0d0804).setDepth(20);
      const w = { dot, cell };
      this.walkers.push(w);
      this.walk(w);
    }
    while (this.walkers.length > want) this.walkers.pop()!.dot.destroy();
  }

  private walk(w: Walker): void {
    if (!w.dot.active) return;
    const a = this.anthill();
    if (!a) return;
    const r = Math.floor(w.cell / COLS);
    const c = w.cell % COLS;
    const next = [w.cell - COLS, w.cell + COLS, c > 0 ? w.cell - 1 : -1, c < COLS - 1 ? w.cell + 1 : -1]
      .filter((n) => n >= 0 && n < a.grid.length && (n !== w.cell - COLS || r > 0) && isDug(a.grid[n]));
    const to = next.length ? next[Math.floor(Math.random() * next.length)] : w.cell;
    const p = cellCenter(to);
    w.cell = to;
    this.tweens.add({
      targets: w.dot,
      x: p.x + (Math.random() - 0.5) * 16,
      y: p.y + (Math.random() - 0.5) * 10,
      duration: 900 + Math.random() * 900,
      onComplete: () => this.walk(w),
    });
  }

  // ---------- Panneau du bas ----------

  private drawInfo(a: Anthill): void {
    this.infoLayer?.destroy();
    const c = this.add.container(0, 0).setDepth(30);
    this.infoLayer = c;
    const top = TOP_BAR_HEIGHT + 34;
    c.add(label(this, 116, top, `Reine niv. ${queenLevel(a)} · ${Math.floor(a.ants)} fourmis · ${Math.floor(a.brood)} bébés`, { size: 13, color: COLORS.mutedOnBg }));
    const y0 = GRID.y + ROWS * GRID.ch + 10;
    c.add(panel(this, 12, y0, GAME_WIDTH - 24, INFO_H));
    const n = harvestable(a);
    c.add(label(this, 26, y0 + 10, `Grenier : ${Math.floor(a.food)} / ${granaryCap(a)}`, { size: 15, bold: true, color: COLORS.warmText }));
    c.add(label(this, 26, y0 + 32, `+${fmt(gatherPerDay(a))} chassés, −${fmt(eatPerDay(a))} mangés par jour\nLes fourmis gardent ${reserve(a)} pour elles.`, { size: 11, color: COLORS.muted, width: 210 }));
    c.add(button(this, 306, y0 + 34, `Récolter (${n})`, () => this.run((s) => harvestAnthill(s, this.anthillId), `${n} insecte(s) mort(s) ajouté(s) à ta nourriture !`), { w: 124, disabled: n < 1, fontSize: 14 }));
    const counts = roleCounts(a);
    const extraSoldiers = a.ants * a.roles.soldats / 100 - counts.soldats;
    ROLE_IDS.forEach((role, k) => {
      const note = role === 'soldats' && soldierCap(a) === 0 ? ' (caserne ?)' : role === 'soldats' && extraSoldiers > 0.5 ? ` (max ${soldierCap(a)})` : '';
      if (COMPACT) {
        // les trois rôles côte à côte
        const x0 = 18 + k * 120;
        c.add(label(this, x0 + 4, y0 + 68, `${ROLE_LABELS[role]} ${a.roles[role]} %`, { size: 13, bold: true, width: 116 }));
        c.add(label(this, x0 + 4, y0 + 86, `${Math.floor(counts[role])} fourmis${note}`, { size: 10, color: COLORS.muted, width: 116 }));
        c.add(button(this, x0 + 30, y0 + 126, '−', () => this.run((s) => nudgeRole(s, this.anthillId, role, -10)), { w: 52, color: COLORS.panelLight, textColor: COLORS.text, fontSize: 20 }));
        c.add(button(this, x0 + 88, y0 + 126, '+', () => this.run((s) => nudgeRole(s, this.anthillId, role, 10)), { w: 52, color: COLORS.panelLight, textColor: COLORS.text, fontSize: 20 }));
        return;
      }
      const y = y0 + 78 + k * 46;
      c.add(label(this, 26, y + 4, `${ROLE_LABELS[role]} ${a.roles[role]} %`, { size: 14, bold: true }));
      c.add(label(this, 26, y + 22, `${Math.floor(counts[role])} fourmis${note}`, { size: 11, color: COLORS.muted }));
      c.add(button(this, 266, y + 18, '−', () => this.run((s) => nudgeRole(s, this.anthillId, role, -10)), { w: 52, color: COLORS.panelLight, textColor: COLORS.text, fontSize: 20 }));
      c.add(button(this, 326, y + 18, '+', () => this.run((s) => nudgeRole(s, this.anthillId, role, 10)), { w: 52, color: COLORS.panelLight, textColor: COLORS.text, fontSize: 20 }));
    });
    const tasks = a.tasks.length ? `${a.tasks.length} chantier(s) en cours` : 'Touche la terre pour creuser';
    c.add(label(this, 26, y0 + (COMPACT ? 154 : 218), `${tasks} · place ${Math.floor(a.ants)}/${housing(a)}`, { size: 11, color: COLORS.muted, width: 340 }));
  }

  // ---------- Fiche d'une case ----------

  private closeSheet(): void {
    this.sheet?.destroy();
    this.sheet = null;
    this.sheetCell = -1;
  }

  /** Temps réel approximatif pour un travail (à la vitesse actuelle). */
  private eta(a: Anthill, work: number): string {
    const s = getState(this);
    const perDay = digPerDay(a);
    if (perDay <= 0) return 'aucune ouvrière';
    const ms = (work / perDay) * DAY_MS / (s.speed * (isTestMode() ? TEST_SPEED : 1));
    const min = ms / 60_000;
    return min < 1 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.round(min)} min`;
  }

  private openCell(i: number, refresh = false): void {
    const a = this.anthill();
    if (!a) return;
    const cell = a.grid[i];
    const task = a.tasks.find((t) => t.cell === i);
    if (refresh && !task && (cell.k === 'couloir' || cell.k === 'racine')) {
      this.closeSheet();
      return;
    }
    if (!refresh && !task && cell.k === 'racine') {
      toast(this, 'Une racine bloque : impossible de creuser ici.', 160);
      return;
    }
    if (!refresh && !task && cell.k === 'couloir') {
      toast(this, 'Un couloir : les fourmis y circulent et y logent.', 160);
      return;
    }
    this.sheet?.destroy();
    this.sheetCell = i;
    const c = this.add.container(0, 0).setDepth(800);
    this.sheet = c;
    const y0 = GAME_HEIGHT - 324;
    const dim = this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.35).setInteractive();
    dim.on('pointerup', () => this.closeSheet());
    c.add(dim);
    const box = this.add.rectangle(GAME_WIDTH / 2, y0 + 160, GAME_WIDTH, 320, 0x000000, 0).setInteractive();
    c.add([box, panel(this, 8, y0, GAME_WIDTH - 16, 316)]);
    c.add(button(this, GAME_WIDTH - 40, y0 + 28, '✕', () => this.closeSheet(), { w: 48, color: COLORS.panelLight, textColor: COLORS.text }));
    if (task) {
      const what = task.kind === 'agrandir' ? `Agrandir : ${ROOM_LABELS[task.build as RoomKind]}` : task.build === 'couloir' ? 'Creuser un couloir' : `Creuser : ${ROOM_LABELS[task.build]}`;
      c.add(label(this, 26, y0 + 16, 'Chantier en cours', { serif: true, size: 20 }));
      c.add(label(this, 26, y0 + 52, `${what}\nAvancement : ${Math.floor((task.done / task.work) * 100)} % · encore ${this.eta(a, task.work - task.done)} environ`, { size: 14, width: 330 }));
      c.add(label(this, 26, y0 + 110, 'Les chantiers avancent l\'un après l\'autre. Plus tu as d\'ouvrières, plus ça va vite.', { size: 12, color: COLORS.muted, width: 330 }));
      c.add(button(this, GAME_WIDTH / 2, y0 + 250, 'Annuler ce chantier', () => {
        if (this.run((s) => cancelTask(s, this.anthillId, i), 'Chantier annulé')) this.closeSheet();
      }, { w: 230, color: COLORS.danger }));
      return;
    }
    if (isRoom(cell)) {
      const lvl = cell.lvl ?? 1;
      c.add(label(this, 26, y0 + 16, `${ROOM_LABELS[cell.k]} · niveau ${lvl}`, { serif: true, size: 20 }));
      c.add(label(this, 26, y0 + 52, ROOM_TEXT[cell.k], { size: 14, width: 300 }));
      const now: Record<RoomKind, string> = {
        reine: `La reine pond jusqu'à ${2 + 2 * lvl} œufs par jour.`,
        nurserie: `Jusqu'à ${broodCap(a)} bébés à la fois.`,
        grenier: `Le grenier garde jusqu'à ${granaryCap(a)} insectes morts.`,
        caserne: `Loge jusqu'à ${soldierCap(a)} soldats. Ils défendront la colonie pendant les guerres (bientôt).`,
      };
      c.add(label(this, 26, y0 + 100, now[cell.k], { size: 13, color: COLORS.accentText, width: 330 }));
      const max = lvl >= MAX_ROOM_LEVEL;
      c.add(button(this, GAME_WIDTH / 2, y0 + 250, max ? 'Niveau maximum' : `Agrandir (≈ ${this.eta(a, upgradeWork(lvl))})`, () => {
        if (this.run((s) => orderUpgrade(s, this.anthillId, i), 'Les ouvrières agrandissent la salle !')) this.closeSheet();
      }, { w: 260, disabled: max, color: COLORS.warm, textColor: '#1C1208' }));
      return;
    }
    // terre ou caillou
    const check = canDig(a, i);
    const rock = cell.k === 'caillou';
    c.add(label(this, 26, y0 + 16, rock ? 'Un caillou' : 'De la terre', { serif: true, size: 20 }));
    c.add(label(this, 26, y0 + 50, check.ok ? `Que creuser ici ?${rock ? ' Un caillou prend trois fois plus de temps.' : ''}` : check.reason, { size: 13, color: check.ok ? COLORS.text : COLORS.dangerText, width: 300 }));
    const base = DIG_WORK[cell.k] ?? 1;
    const opts: ('couloir' | RoomKind)[] = ['couloir', ...BUILDABLE_ROOMS];
    opts.forEach((b, k) => {
      const x = 104 + (k % 2) * 182;
      const y = y0 + 118 + Math.floor(k / 2) * 62;
      const taken = b !== 'couloir' && hasRoom(a, b);
      const name = b === 'couloir' ? 'Couloir' : ROOM_SHORT[b];
      const work = base + (b === 'couloir' ? 0 : ROOM_EXTRA_WORK);
      c.add(button(this, x, y, taken ? `${name} ✓` : `${name} · ${this.eta(a, work)}`, () => {
        if (this.run((s) => orderDig(s, this.anthillId, i, b), b === 'couloir' ? 'Les ouvrières creusent !' : `Les ouvrières creusent la ${name.toLowerCase()} !`)) this.closeSheet();
      }, { w: 172, h: 52, disabled: !check.ok || taken, fontSize: 14 }));
    });
    c.add(label(this, 26, y0 + 270, 'Une seule salle de chaque sorte : ensuite, on l\'agrandit.', { size: 11, color: COLORS.muted, width: 330 }));
  }
}
