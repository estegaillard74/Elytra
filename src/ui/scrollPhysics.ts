/** Déplacement du doigt (en points) à partir duquel on fait défiler au lieu de toucher. */
const SLOP = 10;
/** Part de la vitesse gardée à chaque milliseconde après le lever du doigt (comme les listes de l'iPhone). */
const DECAY = 0.998;
/** Vitesse (points/ms) sous laquelle l'élan s'arrête. */
const STOP = 0.015;
/** Au-dessus de cette vitesse, un toucher sert à arrêter la liste, pas à appuyer sur un bouton. */
const CATCH = 0.08;
const MAX_SPEED = 5;
/** La vitesse du doigt est mesurée sur ses derniers mouvements (ms). */
const WINDOW = 90;
/** Raideur du retour au bord (par ms). */
const SPRING = 0.012;
/** Étirement au-delà des bouts : de plus en plus dur, jamais plus de STRETCH points. */
const STRETCH = 140;

const stretch = (over: number) => STRETCH * (1 - 1 / ((over * 0.55) / STRETCH + 1));
const unstretch = (seen: number) => (STRETCH / 0.55) * (1 / (1 - Math.min(seen, STRETCH - 1) / STRETCH) - 1);

/**
 * Mouvement d'une liste qu'on fait défiler au doigt, sans dépendre de l'affichage : elle suit le doigt,
 * continue sur son élan, et s'étire un peu aux deux bouts avant de revenir. `offset` va de 0 (haut) à -max (bas).
 */
export class ScrollPhysics {
  offset: number;
  dragging = false;
  moving = false;
  private speed = 0;
  private pressed = false;
  /** Doigt et position (sans la résistance des bords) au départ du glissement. */
  private startY = 0;
  private startRaw = 0;
  private samples: { y: number; t: number }[] = [];
  private readonly max: number;

  constructor(max: number, start = 0) {
    this.max = max;
    this.offset = this.clamp(start);
  }

  /** Doigt posé ; renvoie vrai s'il vient d'arrêter une liste lancée. */
  press(y: number, t: number): boolean {
    const caught = this.moving && Math.abs(this.speed) > CATCH;
    this.stop();
    this.pressed = true;
    this.dragging = false;
    this.startY = y;
    const edge = this.clamp(this.offset);
    const over = this.offset - edge;
    this.startRaw = edge + Math.sign(over) * unstretch(Math.abs(over));
    this.samples = [{ y, t }];
    return caught;
  }

  move(y: number, t: number): void {
    if (!this.pressed) return;
    if (!this.dragging) {
      const dy = y - this.startY;
      if (Math.abs(dy) <= SLOP) return;
      this.dragging = true;
      this.startY += Math.sign(dy) * SLOP; // la liste part de sa place, sans sauter du seuil
    }
    this.samples.push({ y, t });
    while (this.samples.length > 2 && t - this.samples[0].t > WINDOW) this.samples.shift();
    const raw = this.startRaw + y - this.startY;
    const edge = this.clamp(raw);
    this.offset = edge + Math.sign(raw - edge) * stretch(Math.abs(raw - edge));
  }

  /** Doigt levé : la liste garde son élan, ou revient au bord. */
  release(t: number): void {
    if (!this.pressed) return;
    this.pressed = false;
    // les derniers relevés ; au moins deux, même si le téléphone rame et les espace
    const b = this.samples.at(-1)!;
    const a = this.samples.find((s) => b.t - s.t <= WINDOW && s !== b) ?? this.samples.at(-2);
    const v = this.dragging && a && b.t > a.t && t - b.t <= WINDOW ? (b.y - a.y) / (b.t - a.t) : 0;
    this.speed = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, v));
    this.dragging = false;
    this.moving = Math.abs(this.speed) > STOP || this.offset !== this.clamp(this.offset);
  }

  /** Avance l'élan de `dt` millisecondes. */
  step(dt: number): void {
    if (!this.moving) return;
    const edge = this.clamp(this.offset);
    const over = this.offset - edge;
    if (over !== 0) {
      // ressort sans rebond vers le bord
      const k = Math.exp(-SPRING * dt);
      const a = this.speed + SPRING * over;
      this.offset = edge + (over + a * dt) * k;
      this.speed = (this.speed - SPRING * a * dt) * k;
      if (Math.abs(this.offset - edge) < 0.3 && Math.abs(this.speed) < STOP) {
        this.offset = edge;
        this.stop();
      }
      return;
    }
    const k = DECAY ** dt;
    this.offset += (this.speed * (k - 1)) / Math.log(DECAY);
    this.speed *= k;
    if (Math.abs(this.speed) < STOP && this.offset === this.clamp(this.offset)) this.stop();
  }

  /** Déplacement direct (molette de la souris). */
  jump(dy: number): void {
    this.stop();
    this.offset = this.clamp(this.offset + dy);
  }

  private stop(): void {
    this.speed = 0;
    this.moving = false;
  }

  private clamp(y: number): number {
    return Math.max(-this.max, Math.min(0, y));
  }
}
