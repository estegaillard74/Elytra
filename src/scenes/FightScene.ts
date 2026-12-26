import Phaser from 'phaser';
import { CHEER_DAMAGE, hasFriendNearby } from '../core/affinity';
import { bookOf, offerCards } from '../core/cards';
import { enclosureOf, heat } from '../core/enclosure';
import { FAMILIES } from '../core/families';
import { speciesOf } from '../core/genetics';
import {
  applyEndless, applyTeamResult, arenaOf, ENDLESS, endlessWave, FINAL, hasBeaten, LEAGUES, leagueWins, markCompeted, recordWin, rivalSpec, WINS_FOR_CHAMPION,
} from '../core/league';
import { LEGENDS } from '../core/legends';
import { inDanger, makeSpec, Melee, MELEE_TALENTS, WINDUP, type FighterSpec, type MeleeEvent, type Unit } from '../core/melee';
import { HEAT_DAMAGE, hasPower, HOT_ENCLOSURE } from '../core/powers';
import { Rng } from '../core/rng';
import { TECHNIQUES } from '../core/techniques';
import type { GameState, Insect } from '../core/types';
import { cardDotKey, ensureCardArt } from '../render/cardArt';
import { ensureWalker, WALKER_SIZE } from '../render/walkers';
import { cardRow, CARD_H, fightChoices } from '../ui/cards';
import { COLORS, FULL, GAME_HEIGHT, GAME_WIDTH, RES } from '../ui/layout';
import { playCue } from '../ui/sound';
import { act, getState, setState } from '../ui/store';
import { board, button, fitText, insectPicture, label, portrait, toast } from '../ui/widgets';
import type { FightMatch } from './ArenaScene';
import { forestFloor, loadArena } from './PrepScene';

// Mise en page : boutons en haut, souche au milieu, une carte par insecte en bas (tient de 700 à 1000 de haut).
const CARD_BOX_H = 88;
const CARDS_Y = GAME_HEIGHT - CARD_BOX_H / 2 - 10;
const TOP = 64;
const ROOM = CARDS_Y - CARD_BOX_H / 2 - 4 - TOP;
const RY = Math.min(215, (211 * ROOM) / 470);
const STUMP = { x: GAME_WIDTH / 2, y: TOP + (ROOM - (470 * RY) / 211) / 2 + (225 * RY) / 211, rx: 176, ry: RY };

const TONES = { blanc: '#FFFFFF', rouge: '#FF9F88', or: '#FFE48A', vert: '#C4F09A' } as const;
const INK = { blanc: 0xffffff, or: 0xffe48a, vert: 0x9ad46b, bois: 0xe0b878 } as const;

/** Un effet qui passe : écrit, éclat, onde, griffure ou trait. */
type Fx = { t: number; d: number } & (
  | { k: 'text'; x: number; y: number; size: number; obj: Phaser.GameObjects.Text }
  | { k: 'dot'; x: number; y: number; vx: number; vy: number; r: number; c: number }
  | { k: 'ring'; x: number; y: number; r: number; c: number }
  | { k: 'claw'; x: number; y: number; a: number }
  | { k: 'line'; x: number; y: number; x2: number; y2: number; c: number }
);

/** Le combat en direct : la scène dessine ce que décide core/melee.ts. */
export class FightScene extends Phaser.Scene {
  private match!: FightMatch;
  private team: string[] = [];
  private melee!: Melee;
  private speed = 1;
  private over = false;
  /** Petit arrêt au moment d'un gros coup. */
  private freeze = 0;
  private wave = 0;
  private low!: Phaser.GameObjects.Graphics;
  private high!: Phaser.GameObjects.Graphics;
  private bars!: Phaser.GameObjects.Graphics;
  private pics = new Map<Unit, { keys: string[]; img: Phaser.GameObjects.Image; bubble: Phaser.GameObjects.Image }>();
  private fx: Fx[] = [];
  private pool: Phaser.GameObjects.Text[] = [];
  private boxes: { u: Unit; c: Phaser.GameObjects.Container; x: number; w: number }[] = [];
  private hud: Phaser.GameObjects.Container | null = null;
  private info!: Phaser.GameObjects.Text;
  private finger: { u: Unit; x: number; y: number } | null = null;
  private help: Phaser.GameObjects.Container | null = null;
  private quitting = false;

  constructor() {
    super('Fight');
  }

  preload(): void {
    loadArena(this);
  }

  create(): void {
    this.match = this.registry.get('match') as FightMatch;
    this.team = this.match.team ?? [];
    const s = getState(this);
    const mine = this.team.map((id) => s.insects.find((i) => i.id === id)).filter((i): i is Insect => !!i);
    if (!mine.length || mine.length < this.team.length) return void this.scene.start('Arena');
    // un insecte ne se bat qu'une fois par jour, même si on quitte en route
    act(this, (x) => this.team.reduce(markCompeted, x), () => undefined);
    const book = bookOf(s);
    this.speed = book.speed ?? 1;
    this.over = this.quitting = false;
    this.freeze = this.wave = 0;
    this.pics = new Map();
    this.fx = [];
    this.pool = [];
    this.boxes = [];
    this.hud = this.help = this.finger = null;

    const { kind, waves, seed } = this.match;
    this.melee = new Melee({
      mine: mine.map((i) => this.mySpec(s, i)),
      waves: waves.map((w) => w.map(rivalSpec)),
      next: kind === 'endless' ? (n) => endlessWave(n, seed!).map(rivalSpec) : undefined,
      heal: kind === 'endless' ? ENDLESS.heal : FINAL.heal,
      rng: new Rng((Date.now() ^ 0x27d4eb2d) >>> 0),
      arena: STUMP,
      auto: book.auto ?? true,
    });

    forestFloor(this);
    if (this.textures.exists('souche')) {
      this.add.image(STUMP.x, STUMP.y - (225 * RY) / 211, 'souche').setOrigin(0.5, 0).setDisplaySize((390 * STUMP.rx) / 181, (470 * RY) / 211);
    }
    this.low = this.add.graphics().setDepth(1);
    this.high = this.add.graphics().setDepth(5);
    this.info = label(this, GAME_WIDTH - 14, 32, '', { size: 15, bold: true, color: '#FFF1C9' }).setOrigin(1, 0.5).setDepth(11).setShadow(0, 2, '#1F1408', 0);
    this.drawHud();
    this.drawBoxes(mine);
    this.bars = this.add.graphics().setDepth(12);
    this.fingers();
    ensureCardArt(this).catch(() => undefined);
    waves.forEach((w) => w.forEach((o) => void ensureWalker(this, o.insect).catch(() => undefined)));
    if (kind === 'final' || kind === 'endless') this.banner('Vague 1');

    const fights = book.fights ?? 0;
    if (fights < 4) this.showHelp(['Tes insectes se battent tout seuls, avec leurs cartes.', 'Touche un ennemi : toute ton équipe l\'attaque.', 'Glisse ton doigt depuis un insecte pour le faire bouger.', 'Jauge jaune pleine ? Touche sa carte en bas : talent !'][fights]);
    this.keep({ fights: fights + 1 });
  }

  /** L'insecte du joueur, ses cartes, et ses encouragements. */
  private mySpec(s: GameState, me: Insect): FighterSpec {
    const cheered = hasFriendNearby(s, me) ? CHEER_DAMAGE : 1;
    // le scorpion des sables aime la chaleur
    const hot = hasPower(me, 'chaleur') && heat(enclosureOf(s, me)) >= HOT_ENCLOSURE ? HEAT_DAMAGE : 1;
    return makeSpec(me, bookOf(s).levels, { dmg: cheered * hot });
  }

  /** Garde les réglages du combat (auto, vitesse) d'une fois sur l'autre. */
  private keep(change: { auto?: boolean; speed?: number; fights?: number }): void {
    const s = getState(this);
    setState(this, { ...s, cards: { ...bookOf(s), ...change } });
  }

  // ---------- Boutons, cartes du bas et doigt ----------

  private drawHud(): void {
    this.hud?.destroy();
    const c = (this.hud = this.add.container(0, 0).setDepth(11));
    const auto = this.melee.auto;
    c.add(button(this, 56, 32, this.quitting ? 'Sûr ?' : 'Quitter', () => {
      if (this.over) return;
      if (this.quitting) return this.end(false);
      this.quitting = true;
      this.drawHud();
      this.time.delayedCall(2500, () => {
        this.quitting = false;
        if (!this.over) this.drawHud();
      });
    }, { w: 92, color: this.quitting ? COLORS.danger : COLORS.panel, textColor: this.quitting ? '#FFFFFF' : COLORS.text }));
    c.add(button(this, 166, 32, auto ? 'Auto' : 'À la main', () => {
      this.melee.setAuto(!auto);
      this.keep({ auto: !auto });
      if (auto) this.showHelp('À toi de jouer ! Glisse ton doigt depuis un insecte, et touche sa carte pour son talent.');
      this.drawHud();
    }, { w: 112, color: auto ? COLORS.warm : COLORS.panel, textColor: COLORS.text }).setName('bouton Auto'));
    c.add(button(this, 256, 32, `x${this.speed}`, () => {
      this.speed = (this.speed % 3) + 1;
      this.keep({ speed: this.speed });
      this.drawHud();
    }, { w: 52, color: COLORS.panel, textColor: COLORS.text }).setName('bouton Vitesse'));
  }

  /** Une carte par insecte : sa vie, et son talent à lancer d'un toucher quand la jauge est pleine. */
  private drawBoxes(mine: Insect[]): void {
    const units = this.melee.units.filter((u) => u.side === 0);
    const w = Math.min(170, (GAME_WIDTH - 16) / units.length - 6);
    units.forEach((u, k) => {
      const x = GAME_WIDTH / 2 + (k - (units.length - 1) / 2) * (w + 6);
      const g = this.add.graphics();
      g.fillStyle(0x4a2c10, 1).fillRoundedRect(-w / 2, -CARD_BOX_H / 2 + 4, w, CARD_BOX_H, 15);
      g.fillStyle(COLORS.panel, 1).fillRoundedRect(-w / 2, -CARD_BOX_H / 2, w, CARD_BOX_H, 15);
      g.lineStyle(3, COLORS.line, 1).strokeRoundedRect(-w / 2 + 1.5, -CARD_BOX_H / 2 + 1.5, w - 3, CARD_BOX_H - 3, 13.5);
      const c = this.add.container(x, CARDS_Y, [g]).setDepth(11);
      insectPicture(this, c, mine[k], -w / 2 + 27, -15, 44);
      c.add(fitText(label(this, -w / 2 + 51, -27, MELEE_TALENTS[u.spec.talent].name, { size: 15, bold: true }).setOrigin(0, 0.5), w - 58));
      c.add(fitText(label(this, -w / 2 + 51, -8, u.spec.name, { size: 13, color: COLORS.muted }).setOrigin(0, 0.5), w - 58));
      const zone = this.add.zone(0, 0, w, CARD_BOX_H).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        if (this.over) return;
        if (this.melee.cast(u)) this.tweens.add({ targets: c, scale: { from: 0.93, to: 1 }, duration: 160 });
        else if (u.alive) playCue('refus');
      });
      c.add(zone);
      c.setSize(w, CARD_BOX_H).setName(`bouton talent ${k + 1}`);
      this.boxes.push({ u, c, x, w });
    });
  }

  /** Toucher un ennemi le montre à toute l'équipe ; glisser depuis un de ses insectes lui donne un ordre. */
  private fingers(): void {
    const far = (u: Unit, p: Phaser.Input.Pointer) => Math.hypot(u.x - p.worldX, u.y - p.worldY);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.over || p.worldY < TOP || p.worldY > CARDS_Y - CARD_BOX_H / 2) return;
      const near = (side: 0 | 1) => this.melee.units.filter((u) => u.side === side && u.inPlay && !u.decoy).sort((a, b) => far(a, p) - far(b, p))[0] as Unit | undefined;
      const mine = near(0);
      const foe = near(1);
      const dm = mine ? far(mine, p) : 999;
      const df = foe ? far(foe, p) : 999;
      if (foe && df < 42 && df < dm && this.melee.auto) {
        this.melee.aimAll(this.melee.focus === foe ? null : foe);
        playCue('tap');
      } else if (mine && dm < 62) this.finger = { u: mine, x: p.worldX, y: p.worldY };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.finger) Object.assign(this.finger, { x: p.worldX, y: p.worldY });
    });
    this.input.on('pointerup', () => {
      const f = this.finger;
      this.finger = null;
      if (!f || this.over || Math.hypot(f.x - f.u.x, f.y - f.u.y) < 24) return;
      this.melee.command(f.u, f.x, f.y);
    });
  }

  private showHelp(text: string): void {
    this.help?.destroy();
    const t = label(this, 0, 0, text, { size: 15, bold: true, color: '#FFFFFF', width: 300, align: 'center' }).setOrigin(0.5);
    const w = t.width + 32;
    const h = t.height + 20;
    const g = this.add.graphics().fillStyle(0x1f3b14, 0.92).fillRoundedRect(-w / 2, -h / 2, w, h, 16);
    const c = (this.help = this.add.container(GAME_WIDTH / 2, CARDS_Y - CARD_BOX_H / 2 - 12 - h / 2, [g, t]).setDepth(13));
    this.tweens.add({ targets: c, alpha: 0, delay: 4500, duration: 400, onComplete: () => c.destroy() });
  }

  private banner(text: string): void {
    const t = label(this, GAME_WIDTH / 2, STUMP.y, text, { serif: true, size: 44, color: '#FFFFFF' }).setOrigin(0.5).setDepth(13).setStroke('#3B2108', 8).setScale(0.5);
    this.tweens.add({ targets: t, scale: 1, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, delay: 1000, duration: 300, onComplete: () => t.destroy() });
  }

  // ---------- À chaque image ----------

  update(_time: number, delta: number): void {
    if (!this.low?.active || !this.melee) return;
    const dt = Math.min(0.05, delta / 1000);
    if (this.freeze > 0) this.freeze -= dt;
    else {
      // le temps ralentit pendant qu'on vise du doigt
      const dragging = this.finger && Math.hypot(this.finger.x - this.finger.u.x, this.finger.y - this.finger.u.y) > 24;
      let left = dt * (dragging ? 0.3 : this.speed);
      while (left > 0) {
        const part = Math.min(left, 1 / 40);
        this.melee.step(part);
        left -= part;
      }
    }
    const events = this.melee.events;
    this.melee.events = [];
    for (const e of events) this.effect(e);
    if (this.melee.wave !== this.wave) {
      this.wave = this.melee.wave;
      this.banner(`Vague ${this.wave + 1}`);
    }
    if (this.finger && !this.finger.u.inPlay) this.finger = null;
    const { kind, waves } = this.match;
    const info = kind === 'endless' ? `Battus : ${this.melee.beaten}` : waves.length > 1 ? `Vague ${this.wave + 1}/${waves.length}` : '';
    if (this.info.text !== info) this.info.setText(info);
    this.paint(dt);
    if (this.melee.over && !this.over) this.finish();
  }

  /** Laisse voir le dernier K.-O. avant le résultat. */
  private finish(): void {
    this.over = true;
    this.finger = null;
    this.time.delayedCall(900, () => this.end(this.melee.over === 'gagne'));
  }

  private effect(e: MeleeEvent): void {
    const r = Math.random;
    switch (e.k) {
      case 'text': {
        if (this.fx.filter((f) => f.k === 'text').length > 26) return;
        const obj = this.pool.pop() ?? label(this, 0, 0, '', { size: 22, bold: true }).setOrigin(0.5).setDepth(7).setStroke('#2A1708', 5);
        obj.setText(e.text).setColor(TONES[e.tone]).setVisible(true);
        this.fx.push({ k: 'text', x: e.x, y: e.y, size: e.size, obj, t: 0, d: e.size > 19 ? 1 : 0.75 });
        return;
      }
      case 'sparks':
        for (let n = 0; n < e.n && this.fx.length < 160; n++) {
          const a = r() * 7;
          const v = 40 + r() * 110;
          this.fx.push({ k: 'dot', x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 1.5 + r() * 2.5, c: INK[e.tone], t: 0, d: 0.35 + r() * 0.3 });
        }
        return;
      case 'ring':
        this.fx.push({ k: 'ring', x: e.x, y: e.y, r: e.r, c: INK[e.tone], t: 0, d: 0.45 });
        return;
      case 'claw':
        this.fx.push({ k: 'claw', x: e.x, y: e.y, a: e.a, t: 0, d: 0.18 });
        return;
      case 'line':
        this.fx.push({ k: 'line', x: e.x, y: e.y, x2: e.x2, y2: e.y2, c: INK[e.tone], t: 0, d: 0.35 });
        return;
      case 'shake':
        this.cameras.main.shake(130, e.v * 0.0005);
        return;
      case 'stop':
        this.freeze = Math.max(this.freeze, e.v / this.speed);
        return;
      case 'sound':
        playCue(e.cue);
    }
  }

  private paint(dt: number): void {
    const { low, high, melee: m } = this;
    low.clear();
    high.clear();
    for (const z of m.zones) this.web(z.x, z.y, z.r, Math.min(1, z.t * 5, (z.d - z.t) * 2));
    // coups forts annoncés : la zone rouge se remplit
    for (const u of m.units) {
      if (!u.inPlay || u.mode !== 'elan' || !u.danger) continue;
      const z = u.danger;
      const hot = m.units.some((v) => v.side !== u.side && v.inPlay && inDanger(z, v));
      const trace = (r: number) => (z.shape === 'rond' ? low.beginPath().arc(z.x, z.y, r, 0, Math.PI * 2).closePath() : low.slice(z.x, z.y, r, z.a - z.o, z.a + z.o));
      low.fillStyle(0xc23a24, 0.25);
      trace(z.r).fillPath();
      low.fillStyle(0xc23a24, 0.5);
      trace(z.r * Math.min(1, Math.max(0.05, 1 - u.t / WINDUP))).fillPath();
      low.lineStyle(3, hot ? 0xff6a4a : 0xc23a24, 1);
      trace(z.r).strokePath();
    }
    for (const [u, p] of this.pics) {
      if (m.units.includes(u)) continue;
      p.img.destroy();
      p.bubble.destroy();
      this.pics.delete(u);
    }
    for (const u of m.units) this.bug(u);
    this.marks();
    this.effects(dt);
    this.gauges();
  }

  /** Un insecte : son ombre, son rond de couleur, son dessin qui marche, et ce qui lui arrive. */
  private bug(u: Unit): void {
    const { low, high } = this;
    let pic = this.pics.get(u);
    if (!pic) {
      const img = this.add.image(u.x, u.y, '__DEFAULT').setVisible(false).setDepth(2);
      const bubble = this.add.image(0, 0, '__DEFAULT').setVisible(false).setDepth(6);
      const made = (pic = { keys: [] as string[], img, bubble });
      this.pics.set(u, made);
      ensureWalker(this, u.spec.insect).then((keys) => {
        if (this.sys.isActive() && img.active) made.keys = keys;
      }).catch(() => undefined);
    }
    const { img, bubble, keys } = pic;
    const gone = u.mode === 'dehors' && u.fall <= 0;
    let size = 1;
    let alpha = u.decoy ? 0.6 : 1;
    let turn = u.a + Math.PI / 2;
    let { x, y } = u;
    if (!u.alive) {
      alpha *= Math.max(0, 1 - Math.max(0, u.dead - 0.5) / 0.8);
      turn += u.dead * 1.5;
      size *= 1 - Math.min(0.25, u.dead * 0.3);
    }
    if (u.fall > 0) {
      size *= 0.4 + u.fall * 1.3;
      alpha = u.fall / 0.45;
      turn += (0.45 - u.fall) * 6;
    }
    if (u.hidden > 0 && u.alive) alpha *= u.side ? 0.25 : 0.5;
    if (u.lunge > 0) {
      const k = Math.sin(Math.min(1, u.lunge / 0.18) * Math.PI) * 13;
      x += Math.cos(u.a) * k;
      y += Math.sin(u.a) * k;
    }
    if (u.mode === 'elan') {
      const k = Math.min(1, Math.max(0, 1 - u.t / WINDUP));
      x -= Math.cos(u.a) * 9 * k - Math.sin(this.melee.time * 70) * 1.5 * k;
      y -= Math.sin(u.a) * 9 * k;
    }
    const seen = !gone && alpha > 0.01;
    if (keys.length && seen) {
      const step = Math.floor(u.steps) % 4;
      const key = keys[step === 1 ? 0 : step === 3 ? 2 : 1];
      if (img.texture.key !== key) img.setTexture(key);
      img.setVisible(true).setPosition(x, y - u.z * 0.6).setRotation(turn).setAlpha(alpha).setScale((size * (1 + u.z / 170)) / RES).setDepth(!u.alive ? 1.5 : u.z > 0 ? 3 : 2);
      if (u.hurt > 0) img.setTint(0x8a4a3a).setTintMode(Phaser.TintModes.ADD);
      else img.clearTint();
    } else img.setVisible(false);
    if (seen) {
      low.fillStyle(0x1c0f05, 0.32 * alpha).fillEllipse(u.x + 5 + u.z * 0.3, u.y + 8 + u.z * 0.5, WALKER_SIZE * 0.46, WALKER_SIZE * 0.42);
      if (u.alive && u.fall <= 0) {
        const c = u.side ? 0xa8442f : 0x3f7f3a;
        low.fillStyle(c, 0.23).fillCircle(u.x, u.y, 29);
        low.lineStyle(2.5, c, 1).strokeCircle(u.x, u.y, 29);
      }
    }
    // bulle : la carte qu'il est en train d'utiliser
    const talk = u.side === 0 && u.inPlay && u.bubble && u.bubbleT > 0 && this.textures.exists(cardDotKey(u.bubble));
    bubble.setVisible(!!talk);
    if (talk) {
      const k = Math.min(1, (1.3 - u.bubbleT) * 9 + 0.1, u.bubbleT * 5);
      const by = u.y - 50 - u.z * 0.6;
      high.fillStyle(0xfff6dc, 1).fillCircle(u.x, by, 24 * k);
      high.lineStyle(2.5, 0x6b4218, 1).strokeCircle(u.x, by, 24 * k);
      if (bubble.texture.key !== cardDotKey(u.bubble!)) bubble.setTexture(cardDotKey(u.bubble!));
      bubble.setPosition(u.x, by).setDisplaySize(42 * k, 42 * k);
    }
    if (!u.inPlay) return;
    if (u.shield > 0) {
      high.fillStyle(0xbfe6ff, 0.16).fillCircle(u.x, u.y - u.z * 0.6, 36);
      high.lineStyle(3, 0xdff3ff, 0.85).strokeCircle(u.x, u.y - u.z * 0.6, 36);
    }
    if (u.slow > 0) {
      high.lineStyle(1.5, 0xffffff, 0.7);
      for (let i = 0; i < 4; i++) high.lineBetween(u.x + Math.cos(i * 0.8) * 26, u.y + Math.sin(i * 0.8) * 26, u.x - Math.cos(i * 0.8) * 26, u.y - Math.sin(i * 0.8) * 26);
      high.strokeCircle(u.x, u.y, 12).strokeCircle(u.x, u.y, 21);
    }
    if (u.poison > 0) {
      high.fillStyle(0x8fbf45, 1).fillCircle(u.x + 21, u.y - 20, 6);
      high.lineStyle(1.5, 0x2f451c, 1).strokeCircle(u.x + 21, u.y - 20, 6);
    }
    if (u.stun > 0.3) for (let i = 0; i < 3; i++) this.star(u.x + Math.cos(this.melee.time * 5 + i * 2.1) * 20, u.y - 24 + Math.sin(this.melee.time * 5 + i * 2.1) * 6, 7);
    if (u.decoy) return;
    // sa vie, sous lui
    high.fillStyle(0x1c0f05, 0.75).fillRoundedRect(u.x - 25, u.y + 32, 50, 10, 5);
    if (u.shown > 0.02) high.fillStyle(u.side ? 0xd8664c : 0x6cbf5e, 1).fillRoundedRect(u.x - 23, u.y + 34, Math.max(6, 46 * u.shown), 6, 3);
  }

  private star(x: number, y: number, r: number): void {
    const pts = Array.from({ length: 10 }, (_, i) => {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const k = i % 2 ? r * 0.45 : r;
      return new Phaser.Math.Vector2(x + Math.cos(a) * k, y + Math.sin(a) * k);
    });
    this.high.fillStyle(0xffdf6b, 1).fillPoints(pts, true);
    this.high.lineStyle(1.2, 0x6b4218, 1).strokePoints(pts, true, true);
  }

  private web(x: number, y: number, r: number, alpha: number): void {
    const g = this.low;
    g.fillStyle(0xffffff, 0.14 * alpha).fillCircle(x, y, r);
    g.lineStyle(1.4, 0xffffff, 0.78 * alpha).strokeCircle(x, y, r);
    const at = (i: number, d: number) => [x + Math.cos((i * Math.PI) / 5) * d, y + Math.sin((i * Math.PI) / 5) * d] as const;
    for (let i = 0; i < 10; i++) {
      g.lineBetween(x, y, ...at(i, r));
      for (let d = 13; d < r; d += 13) {
        const mid = at(i + 0.5, d * 0.88);
        g.lineBetween(...at(i, d), ...mid);
        g.lineBetween(...mid, ...at(i + 1, d));
      }
    }
  }

  /** Cible de toute l'équipe, et flèche de l'ordre qu'on est en train de donner. */
  private marks(): void {
    const { high: g, melee: m } = this;
    const f = m.focus;
    if (f?.inPlay) {
      const r = 38 + Math.sin(m.time * 6) * 2;
      g.lineStyle(5, 0xffe48a, 1);
      for (let i = 0; i < 4; i++) g.beginPath().arc(f.x, f.y, r, (i * Math.PI) / 2 + 0.3, (i * Math.PI) / 2 + 1.27).strokePath();
    }
    if (!m.auto) for (const u of m.team(0)) if (u.inPlay && u.order?.u?.inPlay) this.arrow(u.x, u.y, u.order.u.x, u.order.u.y, 0xffe48a, 0.35);
    const d = this.finger;
    if (!d || Math.hypot(d.x - d.u.x, d.y - d.u.y) <= 24) return;
    const v = m.foes(d.u).find((q) => Math.hypot(q.x - d.x, q.y - d.y) < 36);
    this.arrow(d.u.x, d.u.y, v?.x ?? d.x, v?.y ?? d.y, v ? 0xffe48a : 0xffffff, 1);
    if (v) g.lineStyle(4, 0xffe48a, 1).strokeCircle(v.x, v.y, 36);
    else g.lineStyle(3, 0xffffff, 1).strokeCircle(d.x, d.y, 22);
  }

  private arrow(x: number, y: number, x2: number, y2: number, color: number, alpha: number): void {
    const g = this.high;
    const a = Math.atan2(y2 - y, x2 - x);
    const len = Math.hypot(x2 - x, y2 - y);
    g.fillStyle(color, alpha);
    for (let d = 8; d < len - 12; d += 11) g.fillCircle(x + Math.cos(a) * d, y + Math.sin(a) * d, 2.8);
    const tip = (t: number) => [x2 + Math.cos(a + t) * 12, y2 + Math.sin(a + t) * 12] as const;
    g.fillTriangle(...tip(0), ...tip(2.4), ...tip(-2.4));
  }

  private effects(dt: number): void {
    const g = this.high;
    for (const f of this.fx) {
      f.t += dt;
      const p = Math.min(1, f.t / f.d);
      const fade = 1 - p;
      if (f.k === 'text') {
        const s = (f.size / 22) * (p < 0.12 ? 0.6 + p * 4 : 1.08);
        const half = (f.obj.width * s) / 2 + 4;
        f.obj.setScale(s).setAlpha(p > 0.65 ? fade / 0.35 : 1).setPosition(Phaser.Math.Clamp(f.x, half, GAME_WIDTH - half), f.y - 26 * (1 - fade ** 2));
      } else if (f.k === 'dot') {
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        g.fillStyle(f.c, fade).fillCircle(f.x, f.y, f.r);
      } else if (f.k === 'ring') g.lineStyle(5 * fade + 1, f.c, fade).strokeCircle(f.x, f.y, f.r * (0.3 + 0.8 * p));
      else if (f.k === 'line') g.lineStyle(6 * fade + 0.5, f.c, fade * 0.8).lineBetween(f.x, f.y, f.x2, f.y2);
      else {
        g.lineStyle(3.4 * fade + 0.3, 0xffffff, fade);
        for (const d of [-8, 0, 8]) g.beginPath().arc(f.x - Math.cos(f.a) * (26 - d), f.y - Math.sin(f.a) * (26 - d), 26, f.a - 0.7 + p * 0.5, f.a + 0.2 + p * 0.6).strokePath();
      }
    }
    this.fx = this.fx.filter((f) => {
      if (f.t < f.d) return true;
      if (f.k === 'text') this.pool.push(f.obj.setVisible(false));
      return false;
    });
  }

  /** Vie et talent sur les cartes du bas ; bord doré quand le talent est prêt. */
  private gauges(): void {
    const g = this.bars.clear();
    for (const { u, c, x, w } of this.boxes) {
      c.setAlpha(u.alive ? 1 : 0.55);
      const left = x - w / 2 + 9;
      const len = w - 18;
      const bar = (y: number, v: number, color: number) => {
        g.fillStyle(0xe0cb9a, 1).fillRoundedRect(left, y, len, 9, 4.5);
        if (v > 0.01) g.fillStyle(color, 1).fillRoundedRect(left, y, Math.max(9, len * Math.min(1, v)), 9, 4.5);
      };
      bar(CARDS_Y + 9, u.shown, 0x45a34c);
      bar(CARDS_Y + 23, u.alive ? u.gauge : 0, 0xe0a126);
      if (u.alive && u.gauge >= 1 && !this.over) {
        const p = 0.65 + 0.35 * Math.sin(this.melee.time * 8);
        g.lineStyle(4, 0xffd34d, p).strokeRoundedRect(x - w / 2 - 1, CARDS_Y - CARD_BOX_H / 2 - 1, w + 2, CARD_BOX_H + 2, 15);
      }
    }
  }

  // ---------- Fin ----------

  private end(won: boolean): void {
    this.over = true;
    this.help?.destroy();
    const { kind, league, boss, reward } = this.match;
    const { beaten } = this.melee;
    const before = getState(this);
    const first = kind === 'final' ? !arenaOf(before).finals : kind === 'champion' ? league === arenaOf(before).champions : kind === 'fight' && !hasBeaten(before, league, boss.insect.name);
    const record = kind === 'endless' && beaten > (arenaOf(before).best ?? 0);
    const mine = this.melee.units.filter((u) => u.side === 0 && !u.decoy);
    // quitter, c'est perdre : tout le monde rentre blessé
    const fallen = mine.filter((u) => !won || !u.alive).map((u) => u.spec.id);
    act(this, (s) => {
      if (kind === 'endless') {
        const after = applyEndless(s, this.team, beaten);
        return beaten >= ENDLESS.size ? offerCards(after, LEAGUES.length, false) : after;
      }
      const after = applyTeamResult(s, this.team, fallen, won, reward);
      return won ? offerCards(recordWin(after, kind, league, boss.insect.name), league, first) : after;
    }, (m) => toast(this, m));
    if (!won && !record) playCue('defaite');

    const offered = !!bookOf(getState(this)).pending?.length && (won || kind === 'endless');
    const good = won || record;
    const title = kind === 'endless' ? (record ? 'Nouveau record !' : 'Fin du tournoi') : !won ? 'Défaite…' : kind === 'final' ? 'Tu es le champion !' : kind === 'champion' ? 'Champion battu !' : 'Victoire !';
    const lines = kind === 'endless' ? this.endlessLines(record) : won ? this.winLines(first) : this.lossLines();
    const c = this.add.container(0, 0).setDepth(100);
    c.add(this.add.rectangle(GAME_WIDTH / 2, FULL.cy, GAME_WIDTH, FULL.h, 0x0a0f05, 0.55).setInteractive());
    const best = mine.reduce((a, b) => (b.stats.dealt > a.stats.dealt ? b : a));
    const text = label(this, 28, 0, lines.join('\n'), { size: 15, width: GAME_WIDTH - 56 });
    const cardsH = offered ? CARD_H + 38 : 0;
    const h = 62 + 62 + text.height + 14 + cardsH + 62;
    const y0 = Math.max(4, GAME_HEIGHT / 2 - h / 2);
    c.add(board(this, 8, y0, GAME_WIDTH - 16, h));
    c.add(fitText(label(this, GAME_WIDTH / 2, y0 + 36, title, { serif: true, size: 30, color: good ? COLORS.warmText : kind === 'endless' ? COLORS.text : COLORS.dangerText }).setOrigin(0.5), 340));
    // le meilleur de l'équipe
    portrait(this, c, best.spec.insect, 56, y0 + 88, 52);
    c.add(label(this, 92, y0 + 78, mine.length > 1 ? 'Meilleur combattant' : 'Ton combattant', { size: 13, color: COLORS.muted }).setOrigin(0, 0.5));
    c.add(fitText(label(this, 92, y0 + 97, best.spec.name, { size: 17, bold: true }).setOrigin(0, 0.5), 250));
    let y = y0 + 124;
    c.add(text.setY(y));
    y += text.height + 14;
    const next = () => c.add(button(this, GAME_WIDTH / 2, y0 + h - 38, 'Retour à l\'arène', () => this.scene.start('Arena'), { w: 220, color: COLORS.warm }));
    if (!offered) return void next();
    const hint = label(this, GAME_WIDTH / 2, y0 + h - 40, 'Touche celle que tu veux garder', { size: 14, color: COLORS.muted }).setOrigin(0.5);
    c.add(hint);
    c.add(label(this, GAME_WIDTH / 2, y + 10, 'Prends une carte !', { serif: true, size: 21, color: COLORS.warmText }).setOrigin(0.5));
    ensureCardArt(this).catch(() => undefined).then(() => {
      if (this.sys.isActive() && c.active) {
        cardRow(this, c, y + 28 + CARD_H / 2, fightChoices(getState(this)), () => {
          hint.destroy();
          next();
        });
      }
    });
  }

  private winLines(first: boolean): string[] {
    const { kind, league, reward } = this.match;
    const lines = [`+${reward} pièces, et un trophée${this.team.length > 1 ? ' pour chacun' : ''} !`];
    if (kind === 'final' && first) lines.push('Tu as battu les cinq champions. Tu as fini la route des champions !', 'Le tournoi sans fin est ouvert.');
    if (kind === 'champion' && first) {
      const { family, species } = LEAGUES[league].gift;
      lines.push(`Il t'offre deux œufs : ${speciesOf(FAMILIES[family], { espece: [species, species] }).label}.`);
      lines.push(`Son indice : ${LEGENDS[league].clue} (Jardin, Expéditions)`);
      lines.push(`Nouvelle technique à apprendre : ${TECHNIQUES[league].label}.`);
      lines.push(league + 1 < LEAGUES.length ? `La ligue ${league + 2} · ${LEAGUES[league + 1].label} est ouverte !` : 'Le tournoi final est ouvert !');
    }
    if (kind === 'fight') lines.push(...championHint(getState(this), league));
    return lines;
  }

  private endlessLines(record: boolean): string[] {
    const n = this.melee.beaten;
    return [
      `${n} adversaire${n > 1 ? 's' : ''} battu${n > 1 ? 's' : ''} : +${n * ENDLESS.reward} pièces`,
      record ? 'Un trophée pour chacun de ton équipe !' : `Ton record : ${arenaOf(getState(this)).best ?? 0}.`,
    ];
  }

  private lossLines(): string[] {
    return this.team.length > 1
      ? ['Ton équipe est blessée (santé −20) mais se remettra.', 'Soigne-la, entraîne-la, ou essaie d\'autres cartes !']
      : ['Il est blessé (santé −20) mais se remettra.', 'Soigne-le, entraîne-le, ou essaie d\'autres cartes !'];
  }
}

/** Après une épreuve gagnée : ce qu'il reste à faire avant le champion de la ligue. */
export function championHint(s: GameState, league: number): string[] {
  if (league < (s.arena?.champions ?? 0)) return [];
  const left = WINS_FOR_CHAMPION - leagueWins(s, league);
  if (left > 0) return [`Encore ${left} victoire${left > 1 ? 's' : ''} contre d'autres adversaires pour défier le champion.`];
  return ['Tu peux défier le champion de la ligue !'];
}
