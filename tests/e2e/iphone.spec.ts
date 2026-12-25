import { expect, test, type Page } from '@playwright/test';
import { navTap, watchErrors } from './helpers';

/** Couleur dessinée par le jeu à un point (coordonnées du jeu). */
const pixel = (page: Page, x: number, y: number) =>
  page.evaluate(([px, py]) => new Promise<number[]>((done) => {
    const g = (window as unknown as { __elytra: { canvas: HTMLCanvasElement; renderer: { snapshotPixel: (x: number, y: number, cb: (c: { red: number; green: number; blue: number }) => void) => void } } }).__elytra;
    const k = g.canvas.width / 390;
    g.renderer.snapshotPixel(Math.round(px * k), Math.round(py * k), (c) => done([c.red, c.green, c.blue]));
  }), [x, y]);

test('appli de l\'écran d\'accueil : la bande unie est affichée sous l\'heure (sinon iOS floute le haut)', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await page.goto('./?test=1');
  const strip = page.locator('#bande-heure');
  await expect(strip).toBeVisible();
  const box = (await strip.boundingBox())!;
  expect(box.y).toBe(0);
  expect(box.height).toBeGreaterThanOrEqual(6);
  expect(box.width).toBe(await page.evaluate(() => innerWidth));
  expect(await strip.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(36, 23, 11)');
});

test('dans le navigateur, pas de bande', async ({ page }) => {
  await page.goto('./?test=1');
  await expect(page.locator('#bande-heure')).toBeHidden();
});

test('le bord du panneau ne coupe pas le haut des onglets ni du bandeau de l\'arène', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./?test=1');
  await page.waitForTimeout(1500);
  // haut des onglets du Jardin : y = 118, contour de 3 (brun 0x6b4218)
  await navTap(page, 'Garden');
  await page.waitForTimeout(900);
  expect(await pixel(page, 57, 118.7)).toEqual([0x6b, 0x42, 0x18]);
  // haut du bandeau vert de l'arène : y = 116, contour de 3 (vert foncé 0x1f3b14)
  await navTap(page, 'Arena');
  await page.waitForTimeout(900);
  expect(await pixel(page, 200, 117.3)).toEqual([0x1f, 0x3b, 0x14]);
  expect(errors).toEqual([]);
});
