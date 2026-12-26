/** Ce qu'il faut savoir d'un élément d'une liste pour décider de le dessiner (objets de Phaser, ou faux objets des tests). */
export interface Row {
  type: string;
  visible: boolean;
  y: number;
  displayHeight?: number;
  originY?: number;
  setVisible(v: boolean): unknown;
}

/** Marge gardée au-dessus et au-dessous de l'écran : ombres, pastilles et badges qui dépassent. */
const MARGIN = 40;
const spans = new WeakMap<object, readonly [number, number]>();

/** Donne la hauteur occupée par un tracé (Phaser ne la connaît pas), depuis sa propre position : sans elle, il reste toujours dessiné. */
export function setSpan<T extends object>(o: T, top: number, bottom: number): T {
  spans.set(o, [top, bottom]);
  return o;
}

/** Haut et bas d'un élément dans sa liste ; null si on ne les connaît pas. */
function extent(o: Row): readonly [number, number] | null {
  const span = spans.get(o);
  if (span) return [o.y + span[0], o.y + span[1]];
  const h = o.displayHeight ?? 0;
  if (o.type === 'Graphics' || !h) return null;
  const top = o.y - h * (o.type === 'Container' ? 0.5 : (o.originY ?? 0.5));
  return [top, top + h];
}

/**
 * Cache les éléments d'une liste qui sont hors de l'écran : l'iPhone redessine tout à chaque image,
 * même ce qu'on ne voit pas, et une longue liste défilait alors moins bien.
 */
export class Culler {
  private readonly hidden = new Set<Row>();
  private readonly top: number;
  private readonly bottom: number;

  constructor(top: number, bottom: number) {
    this.top = top - MARGIN;
    this.bottom = bottom + MARGIN;
  }

  /** À appeler quand la liste a bougé (`offset`) ou reçu un nouvel élément. */
  apply(rows: readonly Row[], offset: number): void {
    for (const o of rows) {
      const e = extent(o);
      const out = e !== null && (e[1] + offset < this.top || e[0] + offset > this.bottom);
      if (out && o.visible) {
        o.setVisible(false);
        this.hidden.add(o);
      } else if (!out && this.hidden.delete(o)) o.setVisible(true); // jamais ceux que l'écran a cachés lui-même
    }
  }
}
