import Phaser from 'phaser';
import { CHEER_SPEED, hasFriendNearby } from '../core/affinity';
import { applyRaceResult, entryFee, hasBeaten, racePrize, recordWin, startRace } from '../core/league';
import { COUNTDOWN, makeRacer, Race, raceRivals, raceTrack, TIMERS, type RaceEvent, type RaceTone, type Runner } from '../core/race';
import { offerRaceCards, raceBookOf, raceHandOf } from '../core/raceCards';
import { Rng } from '../core/rng';
import type { Item, Track } from '../core/track';
import type { RaceTalentId } from '../core/types';
import { ensureRaceCardArt } from '../render/raceCardArt';
import { ensureBlur, ensureTrackImages, ensureVeil, Ground, OBJECTS_KEY, rockOf, type TrackObject } from '../render/trackArt';
import { ensureWalker } from '../render/walkers';
import { cardRow, CARD_H, raceChoices, raceLook } from '../ui/cards';
import { COLORS, FULL, GAME_HEIGHT, GAME_WIDTH } from '../ui/layout';
import { playCue } from '../ui/sound';
import { act, getState, setState } from '../ui/store';
import { board, button, fitText, insectPicture, label, portrait, toast } from '../ui/widgets';
import type { RaceMatch } from './ArenaScene';
import { championHint } from './FightScene';

const TONES: Record<RaceTone, string> = { blanc: '#FFFFFF', rouge: '#FFB3A1', or: '#FFE48A', bleu: '#BFE9FF', vert: '#C6F07A', terre: '#E0B878', talent: '#FFE48A' };
const INK: Record<RaceTone, number> = { blanc: 0xffffff, rouge: 0xff8f73, or: 0xffdf6b, bleu: 0x8fd6ff, vert: 0x9ad46b, terre: 0x9a6a38, talent: 0xffe48a };
/** Couleur des traînées de chaque talent. */
const GLOW: Record<RaceTalentId, number> = { charge: 0xffb545, eclair: 0xff9ad0, toile: 0xd8f1ff, dard: 0xb6ef4a, bond: 0xa8f06a, jet: 0xff7a3a, collier: 0xfff3c4 };
const PLACES = ['#FFD84A', '#F1F1F1', '#F0A860', '#FFFFFF', '#FFFFFF'];

/** Le joueur est aux trois quarts bas de l'écran : on voit loin devant. */
const EYE = GAME_HEIGHT * 0.7;
const TALENT = { x: GAME_WIDTH - 66, y: GAME_HEIGHT - 72, r: 42 };
const MAP = { x: GAME_WIDTH - 22, y: 96, h: GAME_HEIGHT * 0.42 };
const TOP = 58;

type Fx = { t: number; life: number } & (
  | { k: 'text'; who: Runner; size: number; obj: Phaser.GameObjects.Text }
  | { k: 'dot'; d: number; u: number; vd: number; vu: number; r: number; c: number }
  | { k: 'ring'; d: number; u: number; r: number; c: number }
);

/** Dessin d'un coureur : ses trois pas, son nom, et sa pastille sur la petite carte. */
interface Pic {
  keys: string[];
  img: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.Text | null;
  dot: Phaser.GameObjects.Image;
}

/** La course en direct : la scène dessine ce que décide core/race.ts. */
export class RaceScene extends Phaser.Scene {
  private match!: RaceMatch;
  private race: Race | null = null;
  private track!: Track;
  private ground!: Ground;
  private speed = 1;
  /** Vraie dès que la fenêtre de fin est là. */
  private over = false;
  private after = 0;
  private quitting = false;
  /** Première course : des bulles d'aide. */
  private beginner = false;
  private clock = 0;
  private cam = { d: 0, x: 0 };
  private low!: Phaser.GameObjects.Graphics;
  private high!: Phaser.GameObjects.Graphics;
  private bars!: Phaser.GameObjects.Graphics;
  private items: { o: Item; img: Phaser.GameObjects.Image }[] = [];
  private pics = new Map<Runner, Pic>();
  private grass: Phaser.GameObjects.Image[] = [];
  private finishSign!: Phaser.GameObjects.Text;
  private fx: Fx[] = [];
  private pool: Phaser.GameObjects.Text[] = [];
  private hud: Phaser.GameObjects.Container | null = null;
  private placeText!: Phaser.GameObjects.Text;
  private big!: Phaser.GameObjects.Text;
  private talentText!: Phaser.GameObjects.Text;
  private bubble: { id: string; box: Phaser.GameObjects.Container } | null = null;
  private help: { text: string; box: Phaser.GameObjects.Container } | null = null;
  private finger: { x: number; u: number } | null = null;
  private keysDown: Phaser.Types.Input.Keyboard.CursorKeys | null = null;

  constructor() {
    super('Race');
  }

  create(): void {
    this.match = this.registry.get('match') as RaceMatch;
    const { league, n } = this.match;
    this.track = raceTrack(league, n);
    this.race = null;
    this.over = this.quitting = false;
    this.after = this.clock = 0;
    this.items = [];
    this.pics = new Map();
    this.fx = [];
    this.pool = [];
    this.hud = this.bubble = this.help = this.finger = null;
    this.add.rectangle(GAME_WIDTH / 2, FULL.cy, GAME_WIDTH, FULL.h, 0x2a2412).setDepth(-30);
    // un insecte ne concourt qu'une fois par jour : on ne le compte qu'une fois la piste prête
    ensureTrackImages(this, this.track.theme.id).then(() => {
      if (this.sys.isActive()) this.begin();
    }).catch(() => {
      if (this.sys.isActive()) this.scene.start('Arena');
    });
  }

  private begin(): void {
    const s = getState(this);
    const { league, n, insectId, reward, entry } = this.match;
    const me = s.insects.find((i) => i.id === insectId);
    if (!me || !act(this, (x) => startRace(x, insectId, entryFee(entry, reward)), () => undefined)) return void this.scene.start('Arena');
    const book = raceBookOf(s);
    this.speed = book.speed ?? 1;
    this.beginner = !book.races;
    this.keep({ races: (book.races ?? 0) + 1 });
    const mine = makeRacer(me, raceHandOf(s, me.id), book.levels, { pace: hasFriendNearby(s, me) ? CHEER_SPEED : 1 });
    const race = new Race(this.track, [mine, ...raceRivals(s, league, n)], new Rng((Date.now() ^ 0x5bd1e995) >>> 0), book.auto ?? false);
    this.cam = { d: 0, x: this.track.middle(0) };

    const { id } = this.track.theme;
    this.ground = new Ground(this, this.track);
    this.items = this.track.items.map((o) => ({ o, img: this.add.image(0, 0, OBJECTS_KEY, this.lookOf(o)).setDepth(o.k === 'grenouille' ? 4.5 : 0).setVisible(false) }));
    this.low = this.add.graphics().setDepth(1);
    this.high = this.add.graphics().setDepth(4);
    this.finishSign = this.shout(23, '#FFF6DC').setText('ARRIVÉE').setDepth(4.7);
    const blur = ensureBlur(this, id);
    this.grass = [0, 1, 2, 3].map((k) => this.add.image(k % 2 ? GAME_WIDTH + 28 : -28, 0, blur).setDisplaySize(180, 180).setAlpha(0.5).setDepth(5));
    this.add.image(GAME_WIDTH / 2, FULL.cy, ensureVeil(this, id, FULL.h)).setDisplaySize(GAME_WIDTH, FULL.h).setDepth(6);
    this.bars = this.add.graphics().setDepth(9);
    this.placeText = this.shout(50, '#FFFFFF').setOrigin(0, 0.5).setPosition(16, 96).setDepth(10);
    this.big = this.shout(110, '#FFF6DC').setPosition(GAME_WIDTH / 2, GAME_HEIGHT * 0.36).setDepth(11);
    for (const r of race.runners) this.addRunner(r);
    const face = this.add.container(0, 0).setDepth(10);
    insectPicture(this, face, me, TALENT.x, TALENT.y - 4, 62);
    this.talentText = fitText(this.shout(19, '#FFFFFF').setText(race.me.talent.name), 112).setPosition(TALENT.x, TALENT.y + TALENT.r - 3).setDepth(11);
    // une vraie zone sur le bouton, pour les essais automatiques et les lecteurs d'écran du jeu
    this.add.zone(TALENT.x, TALENT.y, TALENT.r * 2, TALENT.r * 2).setName('bouton Talent');
    this.race = race;
    this.drawHud();
    this.controls();
    void ensureRaceCardArt(this).catch(() => undefined);
  }

  private lookOf(o: Item): TrackObject {
    return o.k === 'roc' ? rockOf(this.track.theme.id) : o.k === 'fourmilion' ? 'machoires' : o.k;
  }

  private shout(size: number, color: string): Phaser.GameObjects.Text {
    return label(this, 0, 0, '', { serif: true, size, color }).setOrigin(0.5).setStroke('#2A1708', Math.max(4, size / 5));
  }

  private addRunner(r: Runner): void {
    const mine = r.index === 0;
    const pic: Pic = {
      keys: [],
      img: this.add.image(0, 0, '__DEFAULT').setVisible(false).setDepth(2),
      name: mine ? null : label(this, 0, 0, r.spec.name, { size: 13, bold: true, color: '#FFFFFF' }).setOrigin(0.5).setStroke('#1B1207', 3.5).setDepth(4.6),
      dot: this.add.image(MAP.x, 0, '__DEFAULT').setVisible(false).setDepth(mine ? 10.5 : 10),
    };
    this.pics.set(r, pic);
    ensureWalker(this, r.spec.insect).then((keys) => {
      if (!this.sys.isActive() || !pic.img.active) return;
      pic.keys = keys;
      pic.dot.setTexture(keys[1]).setDisplaySize(mine ? 37 : 25, mine ? 37 : 25).setVisible(true);
    }).catch(() => undefined);
  }

  /** Garde les réglages de la course d'une fois sur l'autre. */
  private keep(change: { auto?: boolean; speed?: number; races?: number }): void {
    const s = getState(this);
    setState(this, { ...s, raceCards: { ...raceBookOf(s), ...change } });
  }

  // ---------- Boutons, doigt et clavier ----------

  private drawHud(): void {
    this.hud?.destroy();
    const race = this.race!;
    const c = (this.hud = this.add.container(0, 0).setDepth(12));
    c.add(button(this, 56, 32, this.quitting ? 'Sûr ?' : 'Quitter', () => {
      if (this.over) return;
      if (this.quitting) return void this.scene.start('Arena');
      this.quitting = true;
      this.drawHud();
      this.time.delayedCall(2500, () => {
        this.quitting = false;
        if (!this.over) this.drawHud();
      });
    }, { w: 92, color: this.quitting ? COLORS.danger : COLORS.panel, textColor: this.quitting ? '#FFFFFF' : COLORS.text }));
    c.add(button(this, 166, 32, race.auto ? 'Auto' : 'À la main', () => {
      race.setAuto(!race.auto);
      this.finger = null;
      this.keep({ auto: race.auto });
      this.drawHud();
    }, { w: 112, color: race.auto ? COLORS.warm : COLORS.panel, textColor: COLORS.text }).setName('bouton Auto'));
    if (!race.auto) return;
    c.add(button(this, 256, 32, `x${this.speed}`, () => {
      this.speed = (this.speed % 3) + 1;
      this.keep({ speed: this.speed });
      this.drawHud();
    }, { w: 52, color: COLORS.panel, textColor: COLORS.text }).setName('bouton Vitesse'));
  }

  private talent(): void {
    const race = this.race;
    if (race && !this.over && !race.cast(race.me) && race.started && race.me.gauge < 1) playCue('refus');
  }

  /** Glisser le doigt, n'importe où, dirige l'insecte ; le bouton rond lance son talent. */
  private controls(): void {
    this.input.addPointer(1); // un doigt dirige, l'autre lance le talent
    let steering = -1;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const { race } = this;
      if (!race || this.over || p.worldY < TOP) return;
      race.tapStart();
      if (Math.hypot(p.worldX - TALENT.x, p.worldY - TALENT.y) < TALENT.r + 14) return this.talent();
      if (race.auto) return;
      steering = p.id;
      this.finger = { x: p.worldX, u: race.me.u };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const { race, finger } = this;
      if (!race || !finger || p.id !== steering || race.auto) return;
      const wanted = finger.u + (p.worldX - finger.x) * 1.45;
      const got = race.steer(wanted);
      // au bord, le doigt repart de là : on ne traîne pas dans le vide
      if (got !== wanted) this.finger = { x: p.worldX, u: got };
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.id === steering) this.finger = null;
    });
    this.keysDown = this.input.keyboard?.createCursorKeys() ?? null;
    this.keysDown?.space.on('down', () => {
      this.race?.tapStart();
      this.talent();
    });
  }

  // ---------- À chaque image ----------

  update(_time: number, delta: number): void {
    const { race } = this;
    if (!race) return;
    const dt = Math.min(0.05, delta / 1000);
    this.clock += dt;
    if (this.over) return;
    const { me } = race;
    const k = this.keysDown;
    if (k && !race.auto && k.left.isDown !== k.right.isDown) race.steer(me.aim + (k.right.isDown ? 330 : -330) * dt);
    // arrivée serrée : tout ralentit un instant
    const tight = !me.finish && me.d > this.track.length - 130 && race.runners.some((r) => r !== me && !r.finish && Math.abs(r.d - me.d) < 70);
    let left = dt * (race.auto ? this.speed : 1) * (tight ? 0.45 : 1);
    while (left > 0) {
      race.step(Math.min(left, 1 / 60));
      left -= 1 / 60;
    }
    const { events } = race;
    race.events = [];
    for (const e of events) this.effect(e);
    this.cam.d += (Math.min(me.d, this.track.length + 60) + me.v * 0.1 - this.cam.d) * Math.min(1, dt * 9);
    this.cam.x += (this.track.middle(this.cam.d + 60) * 0.85 + me.u * 0.3 - this.cam.x) * Math.min(1, dt * 6);
    this.paint(dt);
    if (me.finish) {
      this.after += dt;
      if (this.after > 1.7) this.end();
    }
  }

  private x(d: number, u: number): number {
    return GAME_WIDTH / 2 + this.track.middle(d) + u - this.cam.x;
  }

  private y(d: number): number {
    return EYE - (d - this.cam.d);
  }

  private effect(e: RaceEvent): void {
    const near = (d: number) => Math.abs(d - this.race!.me.d) < 420;
    const r = Math.random;
    if (e.k === 'sound') playCue(e.cue);
    else if (e.k === 'shake') this.cameras.main.shake(140, e.v * 0.0007);
    else if (e.k === 'ring') this.fx.push({ k: 'ring', d: e.d, u: e.u, r: e.r, c: INK[e.tone], t: 0, life: 0.45 });
    else if (e.k === 'text') {
      if (!near(e.who.d)) return;
      const obj = this.pool.pop() ?? this.shout(20, '#FFFFFF').setDepth(7);
      obj.setText(e.text).setColor(TONES[e.tone]).setFontSize(e.size).setVisible(true);
      this.fx.push({ k: 'text', who: e.who, size: e.size, obj, t: 0, life: 1 });
    } else if (near(e.d)) {
      for (let n = 0; n < e.n && this.fx.length < 200; n++) {
        const a = r() * 7;
        const v = e.v * (0.3 + r() * 0.7);
        this.fx.push({ k: 'dot', d: e.d, u: e.u, vd: Math.cos(a) * v, vu: Math.sin(a) * v, r: 2 + r() * 3, c: INK[e.tone], t: 0, life: 0.3 + r() * 0.35 });
      }
    }
  }

  private paint(dt: number): void {
    const race = this.race!;
    const { low, high, cam } = this;
    low.clear();
    high.clear();
    const from = cam.d - (GAME_HEIGHT - EYE) - 20;
    const to = cam.d + EYE - FULL.y + 20;
    this.ground.show(from, to, this.x(0, 0) - this.track.middle(0), (d) => this.y(d));
    for (const { o, img } of this.items) {
      const seen = !o.gone && o.d > from - 90 && o.d < to + 90;
      img.setVisible(seen);
      if (seen) this.thing(o, img);
    }
    this.threads();
    for (const r of race.runners) this.bug(r);
    this.finishRibbon(from, to);
    this.effects(dt);
    this.grass.forEach((img, k) => img.setY(((cam.d * 1.45 + k * 337) % 1200) - 120 + FULL.y));
    this.gauges();
    this.words();
  }

  /** Une chose de la piste, et ce qu'elle prépare. */
  private thing(o: Item, img: Phaser.GameObjects.Image): void {
    const { clock: t, low, high } = this;
    const x = this.x(o.d, o.u);
    const y = this.y(o.d);
    const put = (size: number, a = 0, dx = 0, dy = 0) => img.setPosition(x + dx, y + dy).setDisplaySize(size, size).setRotation(a);
    switch (o.k) {
      case 'roc': return void put(o.r * 3.15, o.a);
      case 'elan': return void put(88 + Math.sin(t * 6) * 4, Math.atan(this.track.slope(o.d)));
      case 'champi': return void put(84 * (1 + Math.sin(o.t * 30) * o.t * 0.8));
      case 'brindille': return void put(o.r * 2.15, o.a);
      case 'goutte': return void put(45, 0, 0, Math.sin(t * 4 + o.d) * 2);
      case 'fourmilion': return void put(o.t > 0 ? 70 + Math.sin(t * 30) * 6 : 54, Math.sin(t * 2) * 0.25, Math.sin(t * 5) * 2, 6);
      case 'pomme':
        put(68, o.a);
        img.setVisible(o.state === 'pose');
        if (o.state !== 'vise') return;
        low.fillStyle(0xc82814, 0.18 + 0.1 * Math.sin(t * 18)).fillCircle(x, y, 46);
        low.lineStyle(3, 0xff6a4a, 1);
        for (let k = 0; k < 9; k++) low.beginPath().arc(x, y, 46, t + (k * Math.PI) / 4.5, t + (k * Math.PI) / 4.5 + 0.4).strokePath();
        {
          // son ombre grandit
          const near = 1 - o.t / TIMERS.cone;
          low.fillStyle(0x000000, 0.45).fillEllipse(x, y, 16 + 48 * near, 12 + 40 * near);
        }
        return;
      case 'grenouille': {
        const aims = o.state === 'vise';
        put(aims ? 128 : 116, (-o.side * Math.PI) / 2, aims ? Math.sin(t * 45) * 2 : 0);
        if (aims) {
          const [a, b] = [this.x(o.d, o.side * 120), this.x(o.d, -o.side * 45)];
          low.fillStyle(0xe63c28, 0.2 + 0.1 * Math.sin(t * 22)).fillRoundedRect(Math.min(a, b), y - 23, Math.abs(b - a), 46, 22);
          low.lineStyle(3, 0xff6a4a, 1).strokeRoundedRect(Math.min(a, b), y - 23, Math.abs(b - a), 46, 22);
        } else if (o.state === 'tire') {
          const prey = this.race!.caught.get(o);
          const x1 = prey ? this.x(prey.d, prey.u) : x - o.side * 205 * Math.sin(Math.PI * (1 - Math.max(0, o.t) / TIMERS.shot));
          const y1 = prey ? this.y(prey.d) : y;
          high.lineStyle(13, 0x8f2540, 1).lineBetween(x - o.side * 30, y, x1, y1);
          high.lineStyle(9, 0xf0708c, 1).lineBetween(x - o.side * 30, y, x1, y1);
          high.fillStyle(0xf58aa3, 1).fillCircle(x1, y1, 13);
        }
      }
    }
  }

  /** Les fils d'araignée tendus entre deux coureurs. */
  private threads(): void {
    for (const r of this.race!.runners) {
      const v = r.thread;
      if (r.cast <= 0 || !v) continue;
      const curve = new Phaser.Curves.QuadraticBezier(
        new Phaser.Math.Vector2(this.x(r.d, r.u), this.y(r.d) - 20),
        new Phaser.Math.Vector2((this.x(r.d, r.u) + this.x(v.d, v.u)) / 2 + Math.sin(this.clock * 25) * 5, (this.y(r.d) + this.y(v.d)) / 2),
        new Phaser.Math.Vector2(this.x(v.d, v.u), this.y(v.d) + 14),
      );
      const points = curve.getPoints(10);
      this.low.lineStyle(5, 0x6b8b9c, 0.5).strokePoints(points);
      this.low.lineStyle(2.2, 0xf4fbff, 1).strokePoints(points);
    }
  }

  private bug(r: Runner): void {
    const { low, high, clock: t } = this;
    const { img, name, keys } = this.pics.get(r)!;
    const x = this.x(r.d, r.u);
    const y = this.y(r.d);
    const seen = y > FULL.y - 80 && y < GAME_HEIGHT + 80;
    img.setVisible(seen && keys.length > 0);
    name?.setVisible(seen);
    if (!seen) return;
    name?.setPosition(Phaser.Math.Clamp(x, name.width / 2 + 4, GAME_WIDTH - name.width / 2 - 4), y + 44);
    const a = Math.atan2(this.track.slope(r.d) * r.v + r.vu, Math.max(70, r.v)) + (r.stun > 0 ? Math.sin(t * 34) * 0.35 : 0);
    low.fillStyle(0x000000, 0.36).fillEllipse(x + 5 + r.z * 22, y + 7 + r.z * 34, 38 * (1 - r.z * 0.2), 46 * (1 - r.z * 0.2));
    if (r.index === 0) low.lineStyle(3, 0xf6ffdc, 0.75).strokeCircle(x, y + 2, 34);
    const back = (off: number, l: number): [number, number] => [x + Math.cos(a) * off - Math.sin(a) * l, y - r.z * 26 + Math.sin(a) * off + Math.cos(a) * l];
    if (r.cast > 0 || r.boost > 0) {
      const color = r.cast > 0 ? GLOW[r.spec.talent] : 0xfff3c4;
      for (let k = -1; k <= 1; k++) {
        const l = 60 + 26 * Math.sin(t * 30 + k * 2);
        for (const [w, len] of [[5, 1], [3, 0.6]]) low.fillStyle(color, 0.5).fillTriangle(...back(k * 11 - w, 12), ...back(k * 11 + w, 12), ...back(k * 11, 12 + l * len));
      }
    }
    if (r.draft > 0.3) {
      for (const side of [-1, 1]) {
        for (let k = 0; k < 2; k++) {
          const p = (t * 3 + k * 0.5) % 1;
          low.lineStyle(2.5, 0xffffff, (1 - p) * r.draft * 0.6).lineBetween(x + side * (24 + k * 5), y - 34 + p * 70, x + side * (24 + k * 5), y - 14 + p * 70);
        }
      }
    }
    const faded = r.stuck > 0 || (r.safe > 0 && r.stun <= 0 && Math.sin(t * 40) > 0);
    if (keys.length) {
      const step = r.air > 0 ? 2 : r.v < 8 ? 1 : [0, 1, 2, 1][Math.floor(r.steps / 13) % 4];
      if (img.texture.key !== keys[step]) img.setTexture(keys[step]);
      const size = 100 * (1 + r.z * 0.5) * (r.stuck > 0 ? 0.8 : 1);
      img.setPosition(x, y - r.z * 26).setDisplaySize(size, size).setRotation(a).setAlpha(faded ? 0.6 : 1).setDepth(r.air > 0 ? 3 : r.index === 0 ? 2.5 : 2);
    }
    if (r.slowed > 0) {
      for (let k = 0; k < 4; k++) {
        const p = (t * 1.4 + k / 4) % 1;
        high.fillStyle(0xa9e63f, 1 - p).fillCircle(x + Math.sin(k * 9 + t * 3) * 18, y - p * 40, 4 * (1 - p) + 1.5);
      }
    }
    if (r.stun > 0.05) for (let k = 0; k < 3; k++) this.star(x + Math.cos(t * 6 + k * 2.1) * 24, y - 26 + Math.sin(t * 6 + k * 2.1) * 8, 8);
  }

  private star(x: number, y: number, r: number): void {
    const points = Array.from({ length: 10 }, (_, i) => {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const k = i % 2 ? r * 0.45 : r;
      return new Phaser.Math.Vector2(x + Math.cos(a) * k, y + Math.sin(a) * k);
    });
    this.high.fillStyle(0xffe14a, 1).fillPoints(points, true);
    this.high.lineStyle(1.2, 0x6b4218, 1).strokePoints(points, true, true);
  }

  private finishRibbon(from: number, to: number): void {
    const d = this.track.length;
    const seen = d > from - 60 && d < to + 60;
    this.finishSign.setVisible(seen);
    if (!seen) return;
    const g = this.high;
    const x = this.x(d, 0);
    const y = this.y(d) - 40;
    const h = this.track.half(d) + 10;
    g.fillStyle(0x000000, 0.25).fillRect(x - h, y + 30, h * 2, 8);
    g.fillStyle(0x5b3818, 1).fillRoundedRect(x - h - 5, y - 27, 10, 64, 5).fillRoundedRect(x + h - 5, y - 27, 10, 64, 5);
    g.fillStyle(0xc4327a, 1).fillRoundedRect(x - h, y - 20, h * 2, 34, 6);
    g.lineStyle(3, 0x5b1238, 1).strokeRoundedRect(x - h, y - 20, h * 2, 34, 6);
    this.finishSign.setPosition(x, y - 3);
  }

  private effects(dt: number): void {
    const stacked = new Map<Runner, number>();
    for (const f of this.fx) {
      f.t += dt;
      const p = Math.min(1, f.t / f.life);
      if (f.k === 'text') {
        const up = stacked.get(f.who) ?? 0;
        stacked.set(f.who, up + f.size + 4);
        const half = Math.min(170, f.obj.width / 2 + 6);
        f.obj.setScale(Math.min(1, 0.5 + f.t * 6)).setAlpha(Math.min(1, (f.life - f.t) * 4))
          .setPosition(Phaser.Math.Clamp(this.x(f.who.d, f.who.u), half, GAME_WIDTH - half), this.y(f.who.d) - 56 - f.t * 34 - up);
      } else if (f.k === 'dot') {
        f.d += f.vd * dt;
        f.u += f.vu * dt;
        this.high.fillStyle(f.c, 1 - p).fillCircle(this.x(f.d, f.u), this.y(f.d), f.r);
      } else this.high.lineStyle(5, f.c, 1 - p).strokeCircle(this.x(f.d, f.u), this.y(f.d), f.r * (0.3 + 0.7 * p));
    }
    this.fx = this.fx.filter((f) => {
      if (f.t < f.life) return true;
      if (f.k === 'text') this.pool.push(f.obj.setVisible(false));
      return false;
    });
  }

  /** Petite carte de la piste et bouton du talent, qui se remplit de rosée. */
  private gauges(): void {
    const race = this.race!;
    const g = this.bars.clear();
    const { x, y, h } = MAP;
    g.fillStyle(0x2a1708, 0.7).fillRoundedRect(x - 6.5, y - 6.5, 13, h + 13, 6);
    g.fillStyle(0xf4e7c3, 1).fillRoundedRect(x - 3.5, y - 3.5, 7, h + 7, 3.5);
    g.fillStyle(0xd8452e, 1);
    for (const o of this.track.items) if (o.k === 'pomme' || o.k === 'grenouille' || o.k === 'fourmilion') g.fillCircle(x, y + h * (1 - o.d / this.track.length), 3);
    for (const r of [...race.runners].reverse()) {
      const at = y + h * (1 - Phaser.Math.Clamp(r.d / this.track.length, 0, 1));
      const size = r.index ? 10 : 15;
      g.fillStyle(r.index ? 0x7d2c1c : 0x2c7a35, 1).fillCircle(x, at, size + 1.5);
      g.fillStyle(r.index ? 0xe2a08a : 0xc9ecaa, 1).fillCircle(x, at, size - 1);
      this.pics.get(r)!.dot.setY(at);
    }
    const { me } = race;
    const full = me.gauge >= 1;
    const k = full ? 1 + Math.sin(this.clock * 9) * 0.05 : 1;
    const { x: tx, y: ty, r } = TALENT;
    g.fillStyle(0x2a1708, 1).fillCircle(tx, ty + 4, (r + 5) * k);
    g.fillStyle(full ? 0xffe27a : 0xf4e7c3, 1).fillCircle(tx, ty, r * k);
    if (full) g.lineStyle(6, GLOW[me.spec.talent], 0.5 + 0.5 * Math.sin(this.clock * 9)).strokeCircle(tx, ty, r + 9);
    else if (me.gauge > 0.02) {
      // surface ondulée, puis le fond du rond
      const level = r - 2 * r * me.gauge;
      const half = Math.sqrt(Math.max(0, r * r - level * level));
      const points: Phaser.Math.Vector2[] = [];
      for (let i = 0; i <= 12; i++) {
        const px = -half + (i / 12) * 2 * half;
        points.push(new Phaser.Math.Vector2(tx + px, ty + level + (i % 12 ? Math.sin(px / 9 + this.clock * 4) * 2 : 0)));
      }
      const start = Math.atan2(level, half);
      const end = Math.PI - start;
      for (let i = 1; i < 24; i++) {
        const a = start + ((end - start) * i) / 24;
        points.push(new Phaser.Math.Vector2(tx + Math.cos(a) * r, ty + Math.sin(a) * r));
      }
      g.fillStyle(0x5cb9ea, 1).fillPoints(points, true);
    }
    this.talentText.setColor(full ? '#FFE27A' : '#FFFFFF');
  }

  /** Place, compte à rebours, aide et carte qui sert. */
  private words(): void {
    const race = this.race!;
    const { me } = race;
    if (race.started) {
      const text = me.place === 1 ? '1er' : `${me.place}e`;
      if (this.placeText.text !== text) {
        this.placeText.setText(text).setColor(PLACES[me.place - 1]);
        this.tweens.add({ targets: this.placeText, scale: { from: 1.4, to: 1 }, duration: 250 });
      }
    }
    const count = Math.ceil(race.countdown);
    const big = !race.started ? (count <= 3 ? `${count}` : '') : race.time < 0.8 ? 'Partez !' : '';
    if (this.big.text !== big) this.big.setText(big).setFontSize(race.started ? 62 : 110).setColor(race.started ? '#8BE06A' : '#FFF6DC');
    if (!race.started) this.big.setScale(1.25 - (count - race.countdown) * 0.35);
    else this.big.setScale(1);

    let help = '';
    if (!race.started) {
      if (!race.auto) help = this.beginner ? 'Glisse ton doigt à gauche et à droite pour te diriger' : race.countdown < COUNTDOWN ? 'Touche l\'écran juste avant « Partez ! »' : '';
    } else if (race.auto) help = this.beginner && race.time < 4 ? `${me.spec.name} court tout seul, avec ses cartes` : '';
    else if (this.beginner && !me.finish) help = me.gauge >= 1 ? 'Touche le bouton de ton talent !' : race.time > 2 && race.time < 6 ? 'Bois la rosée : elle remplit ton talent' : '';
    if ((this.help?.text ?? '') !== help) {
      this.help?.box.destroy();
      this.help = help ? { text: help, box: this.helpBox(help) } : null;
    }

    const used = me.usedT > 0 ? me.used : null;
    if (used && this.bubble?.id !== used) {
      this.bubble?.box.destroy();
      this.bubble = { id: used, box: this.usedCard(raceLook(used)) };
    }
    if (this.bubble) {
      this.bubble.box.setAlpha(Math.min(1, me.usedT * 4));
      if (!used) {
        this.bubble.box.destroy();
        this.bubble = null;
      }
    }
  }

  private helpBox(text: string): Phaser.GameObjects.Container {
    const t = label(this, 0, 0, text, { size: 17, bold: true, color: '#FFFFFF', width: 280, align: 'center' }).setOrigin(0.5);
    const [w, h] = [t.width + 32, t.height + 18];
    const g = this.add.graphics().fillStyle(0x1f3b14, 0.9).fillRoundedRect(-w / 2, -h / 2, w, h, 16);
    return this.add.container(GAME_WIDTH / 2, GAME_HEIGHT * 0.52, [g, t]).setDepth(11);
  }

  private usedCard(look: ReturnType<typeof raceLook>): Phaser.GameObjects.Container {
    const g = this.add.graphics();
    g.fillStyle(0xfff6dc, 1).fillRoundedRect(0, 0, 156, 56, 13);
    g.lineStyle(4, look.tone, 1).strokeRoundedRect(2, 2, 152, 52, 11);
    const box = this.add.container(14, GAME_HEIGHT - 78, [g]).setDepth(10);
    if (this.textures.exists(look.art)) box.add(this.add.image(34, 28, look.art).setDisplaySize(50, 42));
    return box.add(fitText(label(this, 64, 28, look.name, { size: 15, bold: true }).setOrigin(0, 0.5), 84));
  }

  // ---------- Fin ----------

  private end(): void {
    const race = this.race!;
    this.over = true;
    this.finger = null;
    this.help?.box.destroy();
    this.hud?.destroy();
    this.big.setText('');
    const { me } = race;
    const { league, insectId, reward, entry } = this.match;
    const boss = race.runners[1].spec.name;
    const won = me.place === 1;
    const fee = entryFee(entry, reward);
    const prize = racePrize(me.place, reward, fee);
    const first = !hasBeaten(getState(this), league, boss);
    act(this, (s) => {
      const after = applyRaceResult(s, insectId, won, prize);
      return won ? offerRaceCards(recordWin(after, 'race', league, boss), league, first) : after;
    }, (m) => toast(this, m));
    if (!won) playCue('defaite');

    const order = [...race.runners].sort((a, b) => a.place - b.place);
    const offered = won && !!raceBookOf(getState(this)).pending?.length;
    const lines = won
      ? [`+${prize} pièces, et un trophée !`, ...championHint(getState(this), league)]
      : [`${order[0].spec.name} gagne avec ${Math.max(0.1, me.finish - order[0].finish).toFixed(1).replace('.', ',')} s d'avance.`, prize ? `Ton inscription te rapporte ${prize} pièces.` : fee ? `Ton inscription de ${fee} pièces est perdue.` : 'Entraîne-le, ou essaie d\'autres cartes !'];
    const c = this.add.container(0, 0).setDepth(100);
    c.add(this.add.rectangle(GAME_WIDTH / 2, FULL.cy, GAME_WIDTH, FULL.h, 0x0a0f05, 0.55).setInteractive());
    const text = label(this, GAME_WIDTH / 2, 0, lines.join('\n'), { size: 15, width: GAME_WIDTH - 56, align: 'center' }).setOrigin(0.5, 0);
    const h = 62 + 136 + text.height + 14 + (offered ? CARD_H + 38 : 0) + 62;
    const y0 = Math.max(4, GAME_HEIGHT / 2 - h / 2);
    c.add(board(this, 8, y0, GAME_WIDTH - 16, h));
    c.add(label(this, GAME_WIDTH / 2, y0 + 36, won ? 'Victoire !' : `${me.place}e place`, { serif: true, size: 30, color: won ? COLORS.warmText : COLORS.text }).setOrigin(0.5));
    this.podium(c, order, y0 + 62 + 126);
    let y = y0 + 62 + 136;
    c.add(text.setY(y));
    y += text.height + 14;
    const next = () => c.add(button(this, GAME_WIDTH / 2, y0 + h - 38, 'Retour à l\'arène', () => this.scene.start('Arena'), { w: 220, color: COLORS.warm, target: 'race-retour' }));
    if (!offered) return void next();
    const hint = label(this, GAME_WIDTH / 2, y0 + h - 40, 'Touche celle que tu veux garder', { size: 14, color: COLORS.muted }).setOrigin(0.5);
    c.add(hint);
    c.add(label(this, GAME_WIDTH / 2, y + 10, 'Prends une carte !', { serif: true, size: 21, color: COLORS.warmText }).setOrigin(0.5));
    ensureRaceCardArt(this).catch(() => undefined).then(() => {
      if (!this.sys.isActive() || !c.active) return;
      cardRow(this, c, y + 28 + CARD_H / 2, raceChoices(getState(this)), () => {
        hint.destroy();
        next();
      });
    });
  }

  /** Les cinq coureurs, le premier au milieu et plus haut. */
  private podium(c: Phaser.GameObjects.Container, order: Runner[], floor: number): void {
    const heights = [50, 36, 26, 16, 16];
    const tones = [0xf2c84a, 0xc9ced3, 0xd79a63, 0xe2d3aa, 0xe2d3aa];
    [3, 1, 0, 2, 4].forEach((rank, k) => {
      const r = order[rank];
      const x = GAME_WIDTH / 2 + (k - 2) * 70;
      const top = floor - heights[rank];
      const g = this.add.graphics();
      g.fillStyle(tones[rank], 1).fillRoundedRect(x - 33, top, 66, heights[rank], { tl: 8, tr: 8, bl: 0, br: 0 });
      c.add(g);
      portrait(this, c, r.spec.insect, x, top - 28, 50);
      if (r.index === 0) c.add(this.add.graphics().lineStyle(4, 0x45b34c, 1).strokeCircle(x, top - 28, 27));
      if (heights[rank] > 24) c.add(label(this, x, top + heights[rank] / 2, `${rank + 1}`, { serif: true, size: 20, color: '#5B3818' }).setOrigin(0.5));
      else c.add(label(this, x, top + 8, `${rank + 1}`, { size: 13, bold: true, color: '#5B3818' }).setOrigin(0.5));
    });
  }
}
