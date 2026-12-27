import { expect, test, type Page } from '@playwright/test';
import { buttons, navTap, watchErrors, type Arena } from './helpers';

test.use({ hasTouch: true });

/** Vrai coup de doigt : c'est le navigateur qui fait défiler, comme sur le téléphone. */
async function swipe(page: Page, distance: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: 195, y }] });
  await send('touchStart', 450);
  for (let k = 1; k <= 10; k++) {
    await send('touchMove', 450 + (distance * k) / 10);
    await page.waitForTimeout(12);
  }
  await send('touchEnd');
}
const scrollTop = (page: Page) => page.evaluate(() => document.querySelector('.liste > div')!.scrollTop);
const ready = (page: Page) => expect(page.locator('.liste.prete')).toBeAttached({ timeout: 15_000 });

test('les listes défilent avec le navigateur, et leurs boutons suivent', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 390, height: 700 }); // la boutique ne tient pas en entier : elle défile
  await page.goto('/?test=1');
  await page.waitForTimeout(3000);
  await navTap(page, 'Market');
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const g = (window as unknown as { __elytra: Arena }).__elytra;
    const s = structuredClone(g.registry.get('state'));
    s.money = 5000;
    g.registry.set('state', s);
    g.scene.getScene('Market').tab = 'boutique';
    g.scene.getScene('Market').draw();
  });
  await ready(page);
  const money = () => page.evaluate(() => (window as unknown as { __elytra: Arena }).__elytra.registry.get('state').money as number);
  await swipe(page, -300);
  await page.waitForTimeout(400);
  expect(await scrollTop(page)).toBeGreaterThan(20);
  expect(await money()).toBe(5000); // faire défiler n'achète rien
  // le jeu a remis ses boutons sous les images : un vrai toucher achète, et la liste reste où elle est
  const buy = (await buttons(page)).filter((b) => b.name.startsWith('Acheter') && b.y < 560).at(-1)!;
  const before = await scrollTop(page);
  await page.touchscreen.tap(buy.x, buy.y);
  await expect.poll(money).toBeLessThan(5000);
  expect(Math.abs((await scrollTop(page)) - before)).toBeLessThan(2);
  // un message passe devant la liste : on voit celle du jeu, puis les images reviennent
  await expect(page.locator('.liste.prete')).toHaveCount(0);
  await ready(page);
  await navTap(page, 'Habitat');
  await expect(page.locator('.liste')).toHaveCount(0);
  expect(errors).toEqual([]);
});
