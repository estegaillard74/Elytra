import Phaser from 'phaser';
import { Culler, type Row } from './cull';
import { BOARD, COLORS, CONTENT_BOTTOM, GAME_WIDTH, NAV, RES, SAFE_TOP, TOP_BAR_HEIGHT } from './layout';

/** Temps sans nouvel élément avant de photographier la liste (les dessins d'insectes arrivent un peu après le reste). */
const SETTLE_MS = 120;
/** Temps sans mouvement au bout duquel la liste est considérée comme arrêtée. */
const REST_MS = 120;
/** À partir de cette profondeur, un objet du jeu passe devant les listes (message, fenêtre, bulle du guide). */
const FRONT_DEPTH = 600;

export interface ListView {
  top: number;
  bottom: number;
}

interface Tile {
  el: HTMLCanvasElement;
  y: number;
  fresh: boolean;
}

/**
 * Liste qui défile avec le défilement du téléphone lui-même : au doigt, l'élan, le rebond et les 120 images
 * par seconde des iPhone Pro sont ceux de n'importe quelle appli, même quand le jeu est limité à 60.
 *
 * Le jeu dessine la liste une fois ; ses images (« tuiles ») sont posées dans un cadre déroulant de la page, par-dessus
 * le jeu. Un toucher sur le cadre est renvoyé au jeu, qui garde ses vrais boutons dessous, à la même place.
 * Tant que les tuiles ne sont pas prêtes, ou si un message passe devant, on voit la liste du jeu, qui suit le cadre.
 */
export class NativeList {
  private readonly frame = document.createElement('div');
  private readonly scroller = document.createElement('div');
  private readonly content = document.createElement('div');
  /** Ombre de la barre du bas, que le jeu dessine par-dessus ses listes. */
  private readonly shade = document.createElement('div');
  private readonly tiles: Tile[] = [];
  private readonly cull: Culler;
  private readonly area: ListView & { left: number; right: number };
  private readonly menu: boolean;
  private lastTop = 0;
  private movedAt = -Infinity;
  private changedAt = 0;
  private count = -1;
  private drawnY = NaN;
  private shown = false;
  private broken = false;
  private drag: number | null = null;
  private readonly scene: Phaser.Scene;
  private readonly list: Phaser.GameObjects.Container;
  private readonly max: number;

  constructor(scene: Phaser.Scene, list: Phaser.GameObjects.Container, max: number, start: number, view: ListView) {
    this.scene = scene;
    this.list = list;
    this.max = max;
    this.cull = new Culler(view.top, view.bottom);
    this.menu = view.top === TOP_BAR_HEIGHT && view.bottom === CONTENT_BOTTOM;
    // écrans à menus : l'intérieur du panneau crème ; pages entières : sous le trait de l'en-tête
    this.area = this.menu
      ? { left: BOARD.x + 3, right: GAME_WIDTH - BOARD.x - 3, top: view.top + 14, bottom: view.bottom }
      : { left: 0, right: GAME_WIDTH, top: view.top + 3, bottom: view.bottom };
    const panel = Phaser.Display.Color.IntegerToColor(COLORS.panel).rgba;
    this.frame.className = 'liste';
    this.frame.style.cssText = 'position:absolute;overflow:hidden;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none';
    this.scroller.style.cssText = 'position:absolute;inset:0;overflow-x:hidden;overflow-y:scroll;touch-action:pan-y;overscroll-behavior:contain;scrollbar-width:none';
    this.content.style.cssText = `position:relative;overflow:hidden;visibility:hidden;background:${panel}`;
    this.scroller.append(this.content);
    this.shade.style.cssText = 'position:absolute;left:0;right:0;bottom:0;pointer-events:none;visibility:hidden;background:rgba(0,0,0,.18)';
    this.frame.append(this.scroller);
    if (this.menu) this.frame.append(this.shade);
    this.buildTiles();
    scene.game.canvas.parentElement!.append(this.frame);
    this.layout();
    this.scroller.scrollTop = -start * this.scale;
    this.lastTop = this.scroller.scrollTop;
    this.listen();
    this.sync();
    scene.game.events.on(Phaser.Core.Events.POST_STEP, this.step, this);
    window.addEventListener('resize', this.layout);
    list.once('destroy', () => this.destroy());
  }

  /** Vrai si un doigt fait bouger la liste, ou si elle file encore sur son élan. */
  get moving(): boolean {
    return performance.now() - this.movedAt < REST_MS;
  }

  /** Points de l'écran par point du jeu. */
  private get scale(): number {
    return this.scene.game.canvas.getBoundingClientRect().width / GAME_WIDTH;
  }

  private buildTiles(): void {
    const { top, bottom, left, right } = this.area;
    const total = bottom - top + this.max;
    // hauteur multiple de 4 : un nombre entier de pixels, donc pas de trait entre deux tuiles
    const h = Math.floor((bottom - top) / 4) * 4;
    for (let y = 0; y < total; y += h) {
      const el = document.createElement('canvas');
      el.width = Math.round((right - left) * RES);
      el.height = Math.round(Math.min(h, Math.ceil(total - y)) * RES);
      this.content.append(el);
      this.tiles.push({ el, y, fresh: false });
    }
  }

  /** Pose le cadre exactement sur la liste du jeu (recalculé si l'écran change de taille). */
  private readonly layout = (): void => {
    const canvas = this.scene.game.canvas;
    const box = canvas.getBoundingClientRect();
    const parent = canvas.parentElement!.getBoundingClientRect();
    const k = box.width / GAME_WIDTH;
    const { top, bottom, left, right } = this.area;
    const px = (o: Record<string, number>, el: HTMLElement) => Object.entries(o).forEach(([key, v]) => el.style.setProperty(key, `${v}px`));
    px({ left: box.left - parent.left + left * k, top: box.top - parent.top + (top + SAFE_TOP) * k, width: (right - left) * k, height: (bottom - top) * k }, this.frame);
    px({ height: (bottom - top + this.max) * k }, this.content);
    px({ height: 6 * k }, this.shade);
    for (const t of this.tiles) {
      t.el.style.position = 'absolute';
      px({ left: 0, top: t.y * k, width: (right - left) * k, height: (t.el.height / RES) * k }, t.el);
    }
    if (this.menu) this.frame.style.clipPath = `path('${this.outline(k)}')`;
  };

  /** Contour de la zone visible des écrans à menus : coins du panneau, et rond de l'écran en cours qui dépasse de la barre du bas. */
  private outline(k: number): string {
    const { left, top, right } = this.area;
    const p = (x: number, y: number) => `${((x - left) * k).toFixed(2)} ${((y - top) * k).toFixed(2)}`;
    const r = 17; // intérieur du cadre en bois, dont l'arrondi fait 20
    const arc = (radius: number, sweep: 0 | 1, x: number, y: number) => `A${radius * k} ${radius * k} 0 0 ${sweep} ${p(x, y)}`;
    const upper = Math.sqrt(r * r - (BOARD.top + 20 - top) ** 2);
    const floor = CONTENT_BOTTOM - 1.5; // moitié du trait de la barre du bas
    const low = BOARD.bottom - 20;
    const lower = Math.sqrt(r * r - (floor - low) ** 2);
    const [cl, cr] = [left + r, right - r];
    let d = `M${p(left, top + 6)}${arc(r, 1, cl - upper, top)}L${p(cr + upper, top)}${arc(r, 1, right, top + 6)}L${p(right, low)}${arc(r, 1, cr + lower, floor)}`;
    const item = NAV.items.find((i) => i.key === this.scene.scene.key);
    if (item) {
      const half = Math.sqrt(33 * 33 - (NAV.y - 18 - floor) ** 2);
      const [a, b] = [Math.min(item.x + half, cr + lower), Math.max(item.x - half, cl - lower)];
      d += `L${p(a, floor)}${arc(33, 0, b, floor)}`;
    }
    return `${d}L${p(cl - lower, floor)}${arc(r, 1, left, low)}Z`;
  }

  private listen(): void {
    const { scroller } = this;
    scroller.addEventListener('scroll', () => (this.movedAt = performance.now()), { passive: true });
    // le navigateur n'envoie « click » que pour un vrai toucher : ni en défilant, ni pour arrêter l'élan
    let dragged = false;
    scroller.addEventListener('click', (e) => {
      if (dragged) return;
      this.sync();
      const canvas = this.scene.game.canvas;
      for (const type of ['mousedown', 'mouseup']) {
        canvas.dispatchEvent(new MouseEvent(type, { clientX: e.clientX, clientY: e.clientY, button: 0, buttons: type === 'mousedown' ? 1 : 0, bubbles: true, cancelable: true, view: window }));
      }
    });
    // sur ordinateur, on peut aussi tirer la liste à la souris
    scroller.addEventListener('pointerdown', (e) => {
      dragged = false;
      this.drag = e.pointerType === 'mouse' && e.button === 0 ? e.clientY : null;
    });
    scroller.addEventListener('pointermove', (e) => {
      if (this.drag === null || (!dragged && Math.abs(e.clientY - this.drag) < 6)) return;
      if (!dragged) scroller.setPointerCapture(e.pointerId);
      dragged = true;
      scroller.scrollTop -= e.clientY - this.drag;
      this.drag = e.clientY;
    });
    for (const ev of ['pointerup', 'pointercancel']) scroller.addEventListener(ev, () => (this.drag = null));
  }

  /** Remet la liste du jeu (et ses boutons) à la même place que le cadre. */
  private sync(): void {
    this.place(Math.round((-this.scroller.scrollTop / this.scale) * RES) / RES);
  }

  private place(y: number): void {
    this.list.y = y;
    if (y === this.drawnY) return;
    this.drawnY = y;
    this.cull.apply(this.list.list as unknown as Row[], y);
  }

  /** À chaque image du jeu, juste avant qu'il se dessine. */
  private step(): void {
    if (!this.scene.sys.isActive()) return;
    const now = performance.now();
    const top = this.scroller.scrollTop;
    if (top !== this.lastTop) this.movedAt = now;
    this.lastTop = top;
    const n = countAll(this.list);
    if (n !== this.count) {
      this.count = n;
      this.changedAt = now;
      this.drawnY = NaN;
      for (const t of this.tiles) t.fresh = false;
    }
    if (!this.broken && now - this.changedAt > SETTLE_MS) {
      // une tuile par image du jeu, en commençant par celle qu'on regarde
      const at = -this.list.y;
      const next = this.tiles.filter((t) => !t.fresh).sort((a, b) => Math.abs(a.y - at) - Math.abs(b.y - at))[0];
      if (next) this.paint(next);
    }
    const covered = this.scene.children.list.some((o) => (o as Phaser.GameObjects.Container).visible && (o as Phaser.GameObjects.Container).depth >= FRONT_DEPTH);
    this.show(!covered && !this.broken && this.tiles.every((t) => t.fresh));
    if (!this.shown || !this.moving) this.sync();
  }

  private show(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.shade.style.visibility = this.content.style.visibility = on ? 'visible' : 'hidden';
    // au-delà des bouts (rebond) : le crème du panneau
    this.scroller.style.background = on ? this.content.style.background : 'none';
    this.frame.classList.toggle('prete', on);
  }

  /** Le jeu dessine un morceau de la liste, seul sur fond crème ; on le copie avant qu'il redessine l'écran normal. */
  private paint(tile: Tile): void {
    const { scene, list } = this;
    const { renderer, canvas } = scene.game;
    if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) {
      this.broken = true;
      return;
    }
    const camera = scene.cameras.main;
    const { backgroundColor, transparent } = camera;
    const before = list.y;
    const hidden: Phaser.GameObjects.Container[] = [];
    // tout cacher sauf la liste et les conteneurs qui la portent
    for (let o: Phaser.GameObjects.Container | null = list; o; o = o.parentContainer) {
      const siblings = (o.parentContainer ? o.parentContainer.list : scene.children.list) as Phaser.GameObjects.Container[];
      for (const s of siblings) if (s !== o && s.visible) hidden.push(s.setVisible(false));
    }
    camera.setBackgroundColor(COLORS.panel);
    this.place(-tile.y);
    renderer.preRender();
    scene.game.scene.render(renderer);
    renderer.postRender();
    const ctx = tile.el.getContext('2d')!;
    const { left, top } = this.area;
    ctx.drawImage(canvas, Math.round(left * RES), Math.round((top + SAFE_TOP) * RES), tile.el.width, tile.el.height, 0, 0, tile.el.width, tile.el.height);
    camera.backgroundColor = backgroundColor;
    camera.transparent = transparent;
    for (const o of hidden) o.setVisible(true);
    this.place(before);
    tile.fresh = true;
    // copie ratée (image vide) : la liste du jeu reste affichée
    if (tile === this.tiles[0]) {
      const [r, g, b] = ctx.getImageData(2, 2, 1, 1).data;
      const c = Phaser.Display.Color.IntegerToColor(COLORS.panel);
      if (Math.abs(r - c.red) + Math.abs(g - c.green) + Math.abs(b - c.blue) > 24) this.broken = true;
    }
  }

  private destroy(): void {
    this.scene.game.events.off(Phaser.Core.Events.POST_STEP, this.step, this);
    window.removeEventListener('resize', this.layout);
    this.frame.remove();
    // l'iPhone ne rend la mémoire d'un canvas que s'il est réduit
    for (const t of this.tiles) t.el.width = t.el.height = 0;
  }
}

/** Nombre d'éléments d'un conteneur, sous-conteneurs compris. */
function countAll(c: Phaser.GameObjects.Container): number {
  let n = c.list.length;
  for (const o of c.list) if (o instanceof Phaser.GameObjects.Container) n += countAll(o);
  return n;
}
