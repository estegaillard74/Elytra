/**
 * Plantes et décor des enclos, en SVG réaliste (dégradés, ombres douces, reflets).
 * Ils sont dessinés dans le décor de l'enclos (habitatBackdrop.ts) : les plantes au fond, le décor posé sur le sol.
 * Les dégradés partagés (#pl-*, #dc-*) sont déclarés par furnitureDefs().
 */

const f1 = (v: number) => v.toFixed(1);

export function furnitureDefs(): string {
  return (
    `<linearGradient id="pl-leaf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9CCB5A"/><stop offset="0.5" stop-color="#4E8A34"/><stop offset="1" stop-color="#25501C"/></linearGradient>` +
    `<linearGradient id="pl-dark" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6FA048"/><stop offset="1" stop-color="#1E4418"/></linearGradient>` +
    `<linearGradient id="pl-cactus" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2E5A30"/><stop offset="0.4" stop-color="#6FA868"/><stop offset="1" stop-color="#2A4E2A"/></linearGradient>` +
    `<linearGradient id="pl-bamboo" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6E8A30"/><stop offset="0.45" stop-color="#C8DC7A"/><stop offset="1" stop-color="#5A7426"/></linearGradient>` +
    `<radialGradient id="pl-cap" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#F28A6A"/><stop offset="0.5" stop-color="#C0392B"/><stop offset="1" stop-color="#6A1A10"/></radialGradient>` +
    `<linearGradient id="dc-bark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A27A50"/><stop offset="0.45" stop-color="#6B4628"/><stop offset="1" stop-color="#33200F"/></linearGradient>` +
    `<radialGradient id="dc-stone" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="#D2D4CC"/><stop offset="0.5" stop-color="#8E928A"/><stop offset="1" stop-color="#4A4E48"/></radialGradient>` +
    `<radialGradient id="dc-shell" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="#F6E2B8"/><stop offset="0.55" stop-color="#C99A5E"/><stop offset="1" stop-color="#6E4A22"/></radialGradient>` +
    `<linearGradient id="dc-cork" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C08A58"/><stop offset="1" stop-color="#6A4226"/></linearGradient>` +
    `<radialGradient id="dc-water" cx="45%" cy="40%" r="70%"><stop offset="0" stop-color="#BFE6F2"/><stop offset="0.5" stop-color="#5A9AB8"/><stop offset="1" stop-color="#2A5A70"/></radialGradient>` +
    `<radialGradient id="dc-glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFF2A0" stop-opacity="0.75"/><stop offset="1" stop-color="#FFF2A0" stop-opacity="0"/></radialGradient>` +
    `<filter id="dc-shadow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="5"/></filter>`
  );
}

const shadow = (x: number, y: number, rx: number, ry: number) =>
  `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="#000" opacity="0.35" filter="url(#dc-shadow)"/>`;

function frond(len: number, rot: number, fill: string): string {
  const parts = [`<path d="M0 0 Q4 ${f1(-len * 0.5)} ${f1(len * 0.18)} ${f1(-len)}" stroke="#2E5A22" stroke-width="2" fill="none"/>`];
  for (let i = 1; i < 10; i++) {
    const t = i / 10;
    const px = len * 0.18 * t * t;
    const py = -len * t;
    const L = (1 - t) * len * 0.26 + 4;
    parts.push(`<path d="M${f1(px)} ${f1(py)} q${f1(-L * 0.6)} ${f1(-L * 0.25)} ${f1(-L)} ${f1(L * 0.12)} q${f1(L * 0.5)} ${f1(-L * 0.38)} ${f1(L)} ${f1(-L * 0.12)} Z M${f1(px)} ${f1(py)} q${f1(L * 0.6)} ${f1(-L * 0.4)} ${f1(L)} ${f1(-L * 0.08)} q${f1(-L * 0.5)} ${f1(-L * 0.3)} ${f1(-L)} ${f1(L * 0.08)} Z" fill="${fill}"/>`);
  }
  return `<g transform="rotate(${rot})">${parts.join('')}</g>`;
}

/** Une plante, base posée en (x, y). */
export function plantSvg(id: string, x: number, y: number): string {
  let body = '';
  switch (id) {
    case 'fougere':
      body = [-50, -28, -8, 12, 32, 54].map((r, k) => frond(90 + (k % 2) * 20, r, k % 2 ? 'url(#pl-leaf)' : 'url(#pl-dark)')).join('');
      break;
    case 'lierre': {
      const leaves = Array.from({ length: 9 }, (_, k) => {
        const ly = -k * 16;
        const lx = Math.sin(k * 1.3) * 10 + (k % 2 ? 9 : -9);
        return `<path d="M${f1(lx)} ${f1(ly)} c-8 -2 -12 -12 -4 -16 c3 -2 6 0 6 3 c0 -3 3 -5 6 -3 c8 4 4 14 -8 16 Z" fill="${k % 2 ? 'url(#pl-leaf)' : 'url(#pl-dark)'}"/>`;
      }).join('');
      body = `<path d="M0 0 C-10 -40 12 -80 -4 -140" stroke="#3E2A16" stroke-width="2.4" fill="none"/>${leaves}`;
      break;
    }
    case 'orchidee':
      body =
        `<path d="M0 0 C2 -40 10 -70 18 -100" stroke="#4A6B2E" stroke-width="3" fill="none"/>` +
        `<path d="M0 0 C-30 -4 -44 -16 -50 -22 C-36 -20 -16 -14 0 -6 Z" fill="url(#pl-leaf)"/><path d="M0 0 C30 -6 46 -18 52 -24 C36 -22 16 -14 0 -6 Z" fill="url(#pl-dark)"/>` +
        [[-60, 14], [-80, 20], [-98, 24]].map(([fy, fx]) =>
          `<g transform="translate(${fx} ${fy})"><path d="M0 0 C-12 -6 -14 -18 -4 -16 C-2 -22 4 -22 4 -16 C14 -18 12 -6 0 0 Z" fill="#F7CDE4"/><path d="M0 0 C-10 4 -14 12 -6 12 Z M0 0 C10 4 14 12 6 12 Z" fill="#EFB0D2"/><circle r="3.4" fill="#C4307A"/></g>`).join('');
      break;
    case 'bambou':
      body = [-14, 0, 14].map((dx, k) => {
        const h = 130 - k * 16;
        const nodes = Array.from({ length: 4 }, (_, j) => `<rect x="${dx - 5}" y="${f1(-h + 10 + j * (h / 4))}" width="10" height="2.5" fill="#4E6420"/>`).join('');
        return `<rect x="${dx - 4}" y="${-h}" width="8" height="${h}" rx="3" fill="url(#pl-bamboo)"/>${nodes}` +
          `<path d="M${dx} ${-h + 20} c14 -6 28 -4 36 2 c-12 2 -24 2 -36 -2 Z" fill="url(#pl-leaf)"/>`;
      }).join('');
      break;
    case 'trefle':
      body = Array.from({ length: 7 }, (_, k) => {
        const cx = -36 + k * 12;
        const cy = -8 - (k % 3) * 6;
        return `<path d="M${cx} 0 L${cx} ${cy}" stroke="#3E6A26" stroke-width="1.4"/>` +
          [0, 120, 240].map((a) => `<path d="M0 0 c-7 -3 -8 -12 -2 -12 c2 0 3 2 2 4 c-1 -2 0 -4 2 -4 c6 0 5 9 -2 12 Z" fill="url(#pl-leaf)" transform="translate(${cx} ${cy}) rotate(${a})"/>`).join('');
      }).join('');
      break;
    case 'bruyere':
      body = [-30, -15, 0, 15, 30].map((dx, k) => {
        const tx = dx * 1.3;
        const bells = Array.from({ length: 6 }, (_, j) => `<ellipse cx="${f1(dx + (tx - dx) * (j / 6) + (j % 2 ? 3 : -3))}" cy="${f1(-22 - j * 9)}" rx="3.2" ry="4" fill="${['#C890D8', '#A866B8', '#DDB0E8'][(j + k) % 3]}"/>`).join('');
        return `<path d="M0 0 Q${dx} -30 ${tx} -76" stroke="#5A4A2A" stroke-width="1.8" fill="none"/>${bells}`;
      }).join('');
      break;
    case 'cactus':
      body =
        `<path d="M-14 0 L-14 -80 C-14 -96 14 -96 14 -80 L14 0 Z" fill="url(#pl-cactus)"/>` +
        `<path d="M-14 -40 L-28 -40 C-36 -40 -36 -66 -28 -68 C-22 -68 -22 -60 -22 -52 L-14 -52 Z" fill="url(#pl-cactus)"/>` +
        `<path d="M14 -52 L28 -52 C36 -52 36 -80 28 -82 C22 -82 22 -74 22 -64 L14 -64 Z" fill="url(#pl-cactus)"/>` +
        `<g stroke="#1E3A1E" stroke-width="1" opacity="0.6"><path d="M-5 -86 L-5 0 M5 -86 L5 0"/></g>` +
        Array.from({ length: 14 }, (_, k) => `<path d="M${(k % 2 ? 8 : -8)} ${-8 - k * 5.5} l${k % 2 ? 5 : -5} -2" stroke="#F4EED0" stroke-width="0.8"/>`).join('') +
        `<circle cx="0" cy="-94" r="6" fill="#F28AA0"/><circle cx="0" cy="-94" r="2.4" fill="#FFE08A"/>`;
      break;
    case 'herbes':
      body = Array.from({ length: 16 }, (_, k) => {
        const b = (k - 8) * 5;
        const h = 60 + (k % 5) * 14;
        return `<path d="M${(k - 8) * 3} 0 q${f1(b / 2)} ${f1(-h / 2)} ${f1(b)} ${f1(-h)} q${f1(-b / 3)} ${f1(h / 2)} ${f1(-b + 4)} ${f1(h)} Z" fill="${k % 2 ? '#7AA43E' : '#5E8C2E'}"/>`;
      }).join('');
      break;
    case 'champignon':
      body = ([[-16, 1], [12, 0.8], [0, 0.6]] as const).map(([dx, s]) =>
        `<g transform="translate(${dx} 0) scale(${s})"><path d="M-5 0 L-4 -26 L4 -26 L5 0 Z" fill="#F2EADA"/><path d="M-22 -24 C-22 -46 22 -46 22 -24 C12 -20 -12 -20 -22 -24 Z" fill="url(#pl-cap)"/>` +
        `<circle cx="-9" cy="-34" r="2.6" fill="#fff"/><circle cx="6" cy="-38" r="2.2" fill="#fff"/><circle cx="12" cy="-29" r="1.8" fill="#fff"/></g>`).join('');
      break;
    default:
      body = `<ellipse cx="0" cy="-14" rx="20" ry="16" fill="url(#pl-leaf)"/>`;
  }
  return shadow(x + 6, y + 2, 34, 7) + `<g transform="translate(${f1(x)} ${f1(y)})">${body}</g>`;
}

/** Un élément de décor posé sur le sol en (x, y) ; `w` = largeur du décor. */
export function decorSvg(id: string, x: number, y: number, w: number, top: number): string {
  const g = (inner: string) => `<g transform="translate(${f1(x)} ${f1(y)})">${inner}</g>`;
  switch (id) {
    case 'branche':
      return shadow(w * 0.4, top + 210, 140, 16) +
        `<path d="M20 ${top + 220} C100 ${top + 196} 180 ${top + 170} ${w - 60} ${top + 120} L${w - 54} ${top + 132} C180 ${top + 186} 100 ${top + 212} 26 ${top + 236} Z" fill="url(#dc-bark)"/>` +
        `<path d="M170 ${top + 176} C190 ${top + 150} 210 ${top + 120} 230 ${top + 96} L238 ${top + 104} C220 ${top + 128} 196 ${top + 160} 180 ${top + 184} Z" fill="url(#dc-bark)"/>` +
        `<path d="M40 ${top + 222} C110 ${top + 202} 190 ${top + 176} ${w - 64} ${top + 126}" stroke="#2E1A0C" stroke-width="1.2" opacity="0.6" fill="none"/>`;
    case 'ecorce':
      return shadow(x + 6, y + 10, 70, 14) + g(
        `<path d="M-66 4 C-60 -16 60 -22 68 -4 C70 10 60 18 0 18 C-58 20 -70 14 -66 4 Z" fill="url(#dc-bark)"/>` +
        `<g stroke="#2A1608" stroke-width="1.4" opacity="0.55" fill="none"><path d="M-54 0 C-20 -6 20 -8 56 -4"/><path d="M-50 8 C-10 4 30 4 58 6"/></g>` +
        Array.from({ length: 8 }, (_, k) => `<circle cx="${-40 + k * 11}" cy="${-10 + (k % 3) * 3}" r="${4 + (k % 2) * 2}" fill="${['#7FAE3E', '#9BC24E', '#5E8C2E'][k % 3]}"/>`).join(''));
    case 'souche':
      return shadow(x + 8, y + 12, 52, 14) + g(
        `<path d="M-40 -40 L-44 6 C-30 16 30 16 44 6 L40 -40 Z" fill="url(#dc-bark)"/>` +
        `<g stroke="#2A1608" stroke-width="1.4" opacity="0.5"><path d="M-30 -36 L-32 10 M-10 -34 L-12 14 M12 -34 L12 14 M30 -36 L32 10"/></g>` +
        `<ellipse cx="0" cy="-40" rx="40" ry="13" fill="#D2A878"/><g fill="none" stroke="#8C6038" stroke-width="1.4"><ellipse cx="0" cy="-40" rx="30" ry="9.5"/><ellipse cx="0" cy="-40" rx="19" ry="6"/><ellipse cx="0" cy="-40" rx="8" ry="2.6"/></g>`);
    case 'pierre':
      return shadow(x + 6, y + 8, 54, 14) + g(`<path d="M-50 4 C-48 -14 30 -20 50 -6 C56 6 40 16 0 16 C-40 16 -52 12 -50 4 Z" fill="url(#dc-stone)"/><ellipse cx="-12" cy="-6" rx="22" ry="5" fill="#fff" opacity="0.25"/>`);
    case 'galets':
      return shadow(x + 6, y + 10, 46, 12) + g(([[-24, 4, 16], [0, -4, 19], [24, 6, 13], [8, 12, 11]] as const)
        .map(([dx, dy, r]) => `<ellipse cx="${dx}" cy="${dy}" rx="${r}" ry="${f1(r * 0.62)}" fill="url(#dc-stone)"/><ellipse cx="${dx - r * 0.3}" cy="${f1(dy - r * 0.25)}" rx="${f1(r * 0.4)}" ry="${f1(r * 0.15)}" fill="#fff" opacity="0.35"/>`).join(''));
    case 'coquille':
      return shadow(x + 4, y + 8, 20, 7) + g(`<circle r="17" fill="url(#dc-shell)"/><path d="M2 1 m-12 0 a12 12 0 1 0 12 -12 a9 9 0 1 0 -9 9 a6 6 0 1 0 6 -6 a3 3 0 1 0 -3 3" stroke="#6E4A22" stroke-width="1.6" fill="none"/>`);
    case 'pont':
      return shadow(x, y + 30, 70, 10) + g(Array.from({ length: 8 }, (_, k) => {
        const a = Math.PI * (1.12 + (0.76 * k) / 7);
        return `<rect x="-7" y="-4" width="14" height="22" rx="3" fill="url(#dc-bark)" transform="translate(${f1(Math.cos(a) * 62)} ${f1(30 + Math.sin(a) * 50)}) rotate(${f1((a * 180) / Math.PI + 90)})"/>`;
      }).join(''));
    case 'tunnel':
      return shadow(x + 6, y + 10, 50, 14) + g(`<path d="M-44 10 C-44 -24 44 -24 44 10 Z" fill="url(#dc-cork)"/><g stroke="#4A2A14" stroke-width="1.2" opacity="0.5"><path d="M-30 -8 l6 4 M-4 -18 l4 6 M20 -10 l-5 5"/></g><ellipse cx="-30" cy="6" rx="10" ry="12" fill="#1A0F08"/>`);
    case 'flaque':
      return g(`<ellipse rx="46" ry="14" fill="#2A3A30" opacity="0.5"/><ellipse rx="42" ry="12" fill="url(#dc-water)"/><ellipse cx="-12" cy="-4" rx="16" ry="3" fill="#fff" opacity="0.55"/>`);
    case 'lanterne':
      return g(`<circle cx="0" cy="-30" r="56" fill="url(#dc-glow)"/><rect x="-2" y="-10" width="4" height="14" fill="#2A2A2A"/><rect x="-11" y="-44" width="22" height="34" rx="6" fill="#FFE680" stroke="#5A4A1A" stroke-width="2"/><circle cx="0" cy="-27" r="6" fill="#FFFBE0"/>`);
    default:
      return shadow(x, y + 6, 14, 5) + g(`<circle r="10" fill="url(#dc-stone)"/>`);
  }
}
