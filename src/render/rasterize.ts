import { svgDataUrl } from './textures';

/** Peint un SVG sur un canvas et rejette la promesse si le résultat est vide. */
export async function rasterize(svg: string, width: number, height: number): Promise<HTMLCanvasElement> {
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
