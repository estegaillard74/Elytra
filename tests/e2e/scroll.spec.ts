import { expect, test } from '@playwright/test';
import { navTap, watchErrors, type Arena } from './helpers';

test.use({ hasTouch: true });

test('les listes gardent leur élan et un toucher les arrête sans rien ouvrir', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?test=1');
  await page.waitForTimeout(3000);
  await navTap(page, 'Codex');
  await page.waitForTimeout(1500);
  const y = () => page.evaluate(() => {
    const s = (window as unknown as { __elytra: Arena }).__elytra.scene.getScene('Codex');
    return Math.min(...s.children.list.filter((o: { type: string; depth: number }) => o.type === 'Container' && o.depth === 0).map((o: { y: number }) => o.y)) as number;
  });
  // gestes envoyés depuis la page, un relevé toutes les 12 ms à l'heure du geste (sans carte graphique, le jeu rame trop pour un vrai coup de doigt)
  const touch = (type: 'touchstart' | 'touchend', at: number, to = at) =>
    page.evaluate(async ([type, at, to]) => {
      const canvas = document.querySelector('canvas')!;
      const t0 = performance.now();
      const send = (kind: string, y: number, after = 0) => {
        const t = new Touch({ identifier: 1, target: canvas, clientX: 195, clientY: y, pageX: 195, pageY: y });
        const on = kind === 'touchend' ? [] : [t];
        const e = new TouchEvent(kind, { touches: on, targetTouches: on, changedTouches: [t], bubbles: true, cancelable: true });
        Object.defineProperty(e, 'timeStamp', { value: t0 + after });
        canvas.dispatchEvent(e);
      };
      if (type === 'touchend') return send(type, at);
      send(type, at);
      for (let k = 1; to !== at && k <= 10; k++) {
        await new Promise((r) => setTimeout(r, 12));
        send('touchmove', at + ((to - at) * k) / 10, k * 12);
      }
      if (to !== at) send('touchend', to, 125);
    }, [type, at, to] as const);
  await touch('touchstart', 650, 350);
  const atRelease = await y();
  expect(atRelease).toBeLessThan(-200);
  await page.waitForTimeout(250);
  expect(await y()).toBeLessThan(atRelease - 40); // elle continue
  await touch('touchstart', 400);
  await page.waitForTimeout(50);
  const caught = await y();
  await touch('touchend', 400);
  await page.waitForTimeout(300);
  expect(await y()).toBe(caught); // arrêtée net
  // tirée au-delà du haut, elle revient au bord
  for (let k = 0; k < 3; k++) await touch('touchstart', 200, 700);
  await expect.poll(y, { timeout: 5000 }).toBe(0);
  expect(errors).toEqual([]);
});
