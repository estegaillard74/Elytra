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

const NAV_Y = 76;
const NAV_X = { Habitat: 52, Market: 147, Arena: 243, Codex: 338 };

test('naviguer entre les écrans sans erreur', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./?test=1');
  await page.waitForTimeout(1500);
  for (const key of ['Market', 'Arena', 'Codex', 'Habitat'] as const) {
    await page.mouse.click(NAV_X[key], NAV_Y);
    await page.waitForTimeout(700);
    const active = await page.evaluate(() => (window as unknown as { __elytra: { scene: { getScenes: (a: boolean) => { sys: { settings: { key: string } } }[] } } }).__elytra.scene.getScenes(true).map((s) => s.sys.settings.key));
    expect(active).toContain(key);
  }
  expect(errors).toEqual([]);
});

test('une course et un combat se jouent jusqu\'au bout', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./?test=1');
  await page.waitForTimeout(1500);
  await page.mouse.click(NAV_X.Arena, NAV_Y);
  await page.waitForTimeout(800);
  // premier bouton « Courir » (niveau 1)
  await page.mouse.click(326, 118 + 38 + 126 + 28 + 37);
  await page.waitForTimeout(800);
  await page.mouse.click(195, 690 + 66); // couloir du milieu
  await page.waitForTimeout(1500);
  await page.mouse.click(195, 690 + 66); // sprint
  await page.waitForTimeout(8000);
  const money = await page.evaluate(() => (window as unknown as { __elytra: { registry: { get: (k: string) => { money: number } } } }).__elytra.registry.get('state').money);
  expect(money).toBeGreaterThanOrEqual(500);
  await page.mouse.click(195, 490); // retour à l'arène
  await page.waitForTimeout(800);
  // combat contre le niveau 1 avec l'autre insecte
  await page.mouse.click(312, 118 + 38 + 30); // changer d'insecte
  await page.waitForTimeout(500);
  await page.mouse.click(326, 118 + 38 + 126 + 28 + 246 + 28 + 37);
  await page.waitForTimeout(1000);
  for (let k = 0; k < 40; k++) {
    await page.mouse.click(52, 770);
    await page.waitForTimeout(60);
  }
  expect(errors).toEqual([]);
});
