import { Rng } from './rng';

/**
 * Les pistes de course : un sentier qui serpente, avec ses obstacles et son danger.
 * `d` est la distance depuis le départ, `u` l'écart par rapport au milieu du sentier (à droite si positif).
 */
export type ThemeId = 'bois' | 'mare' | 'dune';

export interface TrackTheme {
  id: ThemeId;
  name: string;
  /** Le danger propre à cette piste. */
  hazard: 'pomme' | 'grenouille' | 'fourmilion';
  warning: string;
}

export const TRACKS: TrackTheme[] = [
  { id: 'bois', name: 'Sous-bois', hazard: 'pomme', warning: 'Attention aux pommes de pin !' },
  { id: 'mare', name: 'Bord de mare', hazard: 'grenouille', warning: 'Attention aux grenouilles !' },
  { id: 'dune', name: 'Grande dune', hazard: 'fourmilion', warning: 'Attention aux fourmilions !' },
];

export type ItemKind = 'roc' | 'brindille' | 'goutte' | 'elan' | 'champi' | 'pomme' | 'grenouille' | 'fourmilion';

/** Une chose posée sur la piste. */
export interface Item {
  k: ItemKind;
  d: number;
  u: number;
  r: number;
  /** Orientation du dessin. */
  a: number;
  gone: boolean;
  /** Danger en cours : annoncé (`vise`), en train de frapper (`tire`) ou pomme de pin tombée (`pose`). */
  state: 'calme' | 'vise' | 'tire' | 'pose';
  /** Temps restant dans cet état, ou avant de recommencer. */
  t: number;
  /** Côté de la grenouille : −1 à gauche, 1 à droite. */
  side: -1 | 1;
}

/** Boue, eau ou sable mou : on y court lentement. */
export interface Patch { d: number; u: number; rx: number; ry: number; phase: number }

export class Track {
  readonly items: Item[] = [];
  readonly patches: Patch[] = [];
  private readonly waves: { a: number; l: number; f: number }[];

  readonly theme: TrackTheme;
  readonly seed: number;
  readonly length: number;

  constructor(theme: TrackTheme, seed: number, length: number) {
    this.theme = theme;
    this.seed = seed;
    this.length = length;
    const rng = new Rng((seed * 7919 + 13) >>> 0);
    const between = (a: number, b: number) => a + rng.next() * (b - a);
    this.waves = [{ a: 78, l: between(250, 300), f: between(0, 6) }, { a: 34, l: between(140, 170), f: between(0, 6) }];
    this.build(rng, between);
    this.items.sort((a, b) => a.d - b.d);
  }

  /** Milieu du sentier à cette distance. */
  middle(d: number): number {
    return this.waves.reduce((x, w) => x + w.a * (Math.sin(d / w.l + w.f) - Math.sin(w.f) * Math.max(0, 1 - d / 400)), 0);
  }

  /** Demi-largeur du sentier. */
  half(d: number): number {
    return 122 + 14 * Math.sin(d / 310 + 1);
  }

  slope(d: number): number {
    return (this.middle(d + 8) - this.middle(d - 8)) / 16;
  }

  curve(d: number): number {
    return (this.middle(d + 40) - 2 * this.middle(d) + this.middle(d - 40)) / 1600;
  }

  /** Vrai si on patauge ici. */
  muddy(d: number, u: number): boolean {
    return this.patches.some((p) => Math.abs(d - p.d) < p.ry && Math.hypot((u - p.u) / p.rx, (d - p.d) / p.ry) < 0.95);
  }

  /** Rang de la première chose encore utile à cette distance (elles sont triées). */
  from(d: number): number {
    let a = 0;
    let b = this.items.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (this.items[m].d < d - 80) a = m + 1;
      else b = m;
    }
    return a;
  }

  private put(k: ItemKind, d: number, u: number, more: Partial<Item> = {}): void {
    this.items.push({ k, d, u, r: 20, a: 0, gone: false, state: 'calme', t: 0, side: 1, ...more });
  }

  /** Enchaîne des petits passages tirés au sort, et le danger de la piste une fois sur quatre. */
  private build(rng: Rng, between: (a: number, b: number) => number): void {
    const side = (): -1 | 1 => (rng.chance(0.5) ? -1 : 1);
    const drops = (d: number, u: number, n: number, wave = 0) => {
      for (let i = 0; i < n; i++) this.put('goutte', d + i * 36, Math.max(-100, Math.min(100, u + wave * Math.sin(i * 0.8))), { r: 15 });
    };
    const rock = (d: number, u: number, r = between(20, 27)) => this.put('roc', d, u, { r, a: between(0, 6) });
    const patch = (d: number, u: number, rx: number, ry: number) => this.patches.push({ d, u, rx, ry, phase: between(0, 6) });
    const leaf = (d: number, u: number) => this.put('elan', d, u, { r: 26 });
    const twig = (d: number, u: number) => this.put('brindille', d, u, { r: 62, a: between(-0.12, 0.12) });

    // chaque passage pose ses obstacles à partir de d et renvoie sa longueur
    const passages: ((d: number) => number)[] = [
      (d) => {
        drops(d, side() * 50, 8, 42);
        return 380;
      },
      (d) => {
        const s = side();
        rock(d, s * 78);
        rock(d + 30, s * 24);
        drops(d - 10, -s * 62, 4);
        rock(d + 220, -s * 76);
        rock(d + 245, -s * 18);
        drops(d + 200, s * 62, 4);
        return 400;
      },
      (d) => {
        const s = side();
        for (let i = 0; i < 3; i++) rock(d + i * 48, between(-7, 7), 30);
        patch(d + 60, s * 74, 46, 105);
        drops(d - 10, s * 74, 5);
        leaf(d + 70, -s * 74);
        return 380;
      },
      (d) => {
        const s = side();
        twig(d, s * 56);
        twig(d + 170, -s * 56);
        drops(d + 30, -s * 70, 3);
        drops(d + 200, s * 70, 3);
        return 360;
      },
      (d) => {
        const u = between(-50, 50);
        this.put('champi', d, u, { r: 25 });
        this.put('champi', d + 6, u > 0 ? u - 72 : u + 72, { r: 25 });
        for (const x of [-88, -30, 30, 88]) rock(d + 150, x, 24);
        drops(d + 215, u, 4, 20);
        return 400;
      },
      (d) => {
        const s = side();
        patch(d + 60, -s * 34, 88, 92);
        leaf(d + 150, s * 90);
        drops(d + 20, -s * 30, 4, 18);
        return 330;
      },
      (d) => {
        const s = side();
        leaf(d, s * 60);
        leaf(d + 210, -s * 40);
        rock(d + 110, -s * 80);
        return 340;
      },
    ];
    const hazards: Record<TrackTheme['hazard'], (d: number) => number> = {
      pomme: (d) => {
        for (let i = 0; i < 4; i++) this.put('pomme', d + i * 105, between(-82, 82), { r: 46, a: between(0, 6) });
        drops(d + 40, between(-60, 60), 8, 50);
        return 520;
      },
      grenouille: (d) => {
        const s = side();
        const other = -s as -1 | 1;
        this.put('grenouille', d + 40, s * 150, { side: s, r: 24 });
        drops(d - 20, s * 78, 5);
        this.put('grenouille', d + 300, other * 150, { side: other, r: 24 });
        drops(d + 250, other * 78, 5);
        return 480;
      },
      fourmilion: (d) => {
        const u = between(-52, 52);
        this.put('fourmilion', d + 40, u, { r: 66 });
        drops(d - 50, u > 0 ? u - 88 : u + 88, 5);
        this.put('fourmilion', d + 300, -u, { r: 66 });
        leaf(d + 300, u > 0 ? 88 : -88);
        return 500;
      },
    };

    let d = 460;
    let last = -1;
    for (let i = 0; d < this.length - 520; i++) {
      if (i % 4 === 2) d += hazards[this.theme.hazard](d);
      else {
        let n = 0;
        if (i > 0) do n = rng.int(0, passages.length - 1); while (n === last);
        last = n;
        d += passages[n](d);
      }
      d += between(30, 80);
    }
  }
}
