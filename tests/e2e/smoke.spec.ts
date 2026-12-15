import { expect, test, type Page } from '@playwright/test';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

test('le jeu démarre, sans erreur, et sauvegarde', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./?test=1');
  await expect(page.locator('canvas')).toHaveCount(1);
  await page.waitForTimeout(3000);
  expect(errors).toEqual([]);
  await page.reload();
  await page.waitForTimeout(1000);
  const save = await page.evaluate(() => localStorage.getItem('elytra.save.v1'));
  expect(save).not.toBeNull();
  expect(JSON.parse(save as string).version).toBe(1);
});

test('la sauvegarde se fait quand on quitte l\'onglet', async ({ page }) => {
  await page.goto('./');
  await page.waitForTimeout(1500);
  await page.evaluate(() => localStorage.removeItem('elytra.save.v1'));
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const save = await page.evaluate(() => localStorage.getItem('elytra.save.v1'));
  expect(save).not.toBeNull();
});
