import { expect, test, type Page } from '@playwright/test';
import { arena, buttons, fightToEnd, NAV_X, navTap, strongTeam, tap, watchErrors, type Arena } from './helpers';

const state = (page: Page) => page.evaluate(() => (window as unknown as { __elytra: Arena }).__elytra.registry.get('state'));
const patch = (page: Page, f: string) =>
  page.evaluate((code) => {
    const g = (window as unknown as { __elytra: Arena }).__elytra;
    const s = structuredClone(g.registry.get('state'));
    new Function('s', code)(s);
    g.registry.set('state', s);
  }, f);
const go = async (page: Page, key: keyof typeof NAV_X) => {
  await navTap(page, key);
  await page.waitForTimeout(600);
};

for (const height of [700, 844]) {
  test.describe(`${height} de haut`, () => {
    test.use({ viewport: { width: 390, height } });
    test.beforeEach(async ({ page }) => {
      await page.goto('./?test=1');
      await page.waitForTimeout(1500);
    });

    test('les légendaires : indices, départ, œuf rapporté', async ({ page }, info) => {
      const errors = watchErrors(page);
      const shot = (n: string) => page.screenshot({ path: info.outputPath(`${n}.png`) });
      await go(page, 'Garden');
      await tap(page, 'Expéditions');
      await shot('1-expeditions');
      // sur petit écran, l'entrée des légendaires est en bas de la liste : on la fait défiler
      await page.mouse.move(195, 400);
      await page.mouse.wheel(0, 3000);
      await page.waitForTimeout(300);
      await tap(page, 'Voir');
      await page.waitForTimeout(600);
      await shot('2-verrouilles');
      expect((await buttons(page)).some((b) => b.name === 'Envoyer')).toBe(false);
      await patch(page, `s.arena = { champions: 2, finals: 0, wins: [] };
        Object.assign(s.insects[0], { name: 'Doré', ageDays: 9 });
        s.insects[0].genome.couleur = ['or', 'or']; s.insects[0].genome.taille = ['geante', 'geante'];`);
      await tap(page, 'Retour');
      await page.mouse.move(195, 400);
      await page.mouse.wheel(0, 3000);
      await page.waitForTimeout(300);
      await tap(page, 'Voir');
      await page.waitForTimeout(600);
      await shot('3-indices');
      await tap(page, 'Envoyer', 0);
      expect((await state(page)).expeditions[0].legend).toBe(true);
      await page.waitForTimeout(300);
      await shot('4-parti');
      await patch(page, 's.expeditions[0].endMs = 1; s.insects[0].awayUntilMs = 1;');
      await tap(page, 'Retour');
      await tap(page, 'Butin');
      await page.waitForTimeout(400);
      await shot('5-butin');
      expect((await state(page)).insects.at(-1).genome.espece).toEqual(['titan', 'titan']);
      expect(errors).toEqual([]);
    });

    test('le dressage : quatre mini-jeux, entraînement rapide, technique', async ({ page }, info) => {
      test.setTimeout(120_000);
      const errors = watchErrors(page);
      await strongTeam(page, 5, []);
      await patch(page, 's.insects.length = 4; s.insects.forEach((i) => { i.inherited = { force: 50, vitesse: 50, endurance: 50, agilite: 50 }; i.lastTrainingDay = -1; i.personality = "calme"; });');
      const openTraining = async (id: string) => {
        await page.evaluate((x) => (window as unknown as { __elytra: Arena }).__elytra.scene.getScene('Habitat').openSheet(x, 'train'), id);
        await page.waitForTimeout(500);
      };
      const training = () => page.evaluate(() => {
        const sc = (window as unknown as { __elytra: Arena }).__elytra.scene.getScene('Train');
        return { phase: sc.phase as string, spot: sc.game_.spot() as { x: number; y: number }, status: sc.game_.status() as string };
      });
      const games: [string, string, (page: Page) => Promise<void>][] = [
        ['x1', 'Force', async () => { await page.mouse.down(); await page.waitForTimeout(900); await page.mouse.up(); await page.waitForTimeout(900); }],
        ['x2', 'Vitesse', async () => { await page.mouse.down(); await page.waitForTimeout(40); await page.mouse.up(); await page.waitForTimeout(700); }],
        ['x3', 'Endurance', async () => { const t = await training(); if (t.spot.y > height / 2) await page.mouse.down(); else await page.mouse.up(); await page.waitForTimeout(60); }],
        ['x4', 'Agilité', async () => { await page.mouse.move(60, 400); await page.mouse.down(); await page.mouse.move(330, 400, { steps: 12 }); await page.mouse.move(60, 400, { steps: 12 }); await page.mouse.up(); }],
      ];
      for (const [id, name, play] of games) {
        await openTraining(id);
        if (id === 'x1') await page.screenshot({ path: info.outputPath('0-choix.png') });
        await tap(page, name);
        await tap(page, 'Commencer');
        await page.mouse.move(195, 400);
        let shown = false;
        for (let k = 0; k < 400 && (await training()).phase === 'jeu'; k++) {
          await play(page);
          if (!shown && k > 1) {
            shown = true;
            await page.screenshot({ path: info.outputPath(`jeu-${name}.png`) });
          }
        }
        await page.mouse.up();
        expect((await training()).phase).toBe('fini');
        await page.waitForTimeout(300);
        await page.screenshot({ path: info.outputPath(`fin-${name}.png`) });
        const points = Object.values((await state(page)).insects.find((i: { id: string }) => i.id === id).training) as number[];
        expect(points.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(1);
        await tap(page, 'Continuer');
        await page.waitForTimeout(500);
        // de retour sur sa fiche
        expect((await buttons(page)).some((b) => b.name === 'Entraîner')).toBe(true);
        await tap(page, 'Fermer');
      }
      // le lendemain : une technique
      await patch(page, 's.insects.forEach((i) => { i.lastTrainingDay = -1; });');
      await openTraining('x1');
      await tap(page, 'Technique');
      await page.waitForTimeout(300);
      await page.screenshot({ path: info.outputPath('techniques.png') });
      await tap(page, 'Choisir', 1);
      await page.screenshot({ path: info.outputPath('technique.png') });
      await tap(page, 'Apprendre');
      expect((await state(page)).insects.find((i: { id: string }) => i.id === 'x1').technique).toBe('fil');
      await openTraining('x2');
      await tap(page, 'Rapide', 0);
      expect(errors).toEqual([]);
    });

    test('les commandes : passer, livrer', async ({ page }, info) => {
      const errors = watchErrors(page);
      await go(page, 'Market');
      await tap(page, 'Commandes');
      await page.waitForTimeout(500);
      await page.screenshot({ path: info.outputPath('1-commandes.png') });
      await patch(page, 's.orders[1].needs = Object.entries(s.insects[0].genome).slice(1, 2).map(([l, a]) => [l, a[0]]); s.orders[1].family = "scarabee"; s.insects[0].genome[s.orders[1].needs[0][0]][1] = s.orders[1].needs[0][1]; s.orders[0].needs = [["couleur", "or"]];');
      await tap(page, 'Vendeur');
      await tap(page, 'Commandes');
      await tap(page, 'Livrer', 0);
      await page.waitForTimeout(500);
      await page.screenshot({ path: info.outputPath('2-livrer.png') });
      const before = await state(page);
      await tap(page, '+', 0);
      const after = await state(page);
      expect(after.ordersDone).toBe(1);
      expect(after.money).toBeGreaterThan(before.money);
      await tap(page, 'Passer', 0);
      await page.waitForTimeout(300);
      await page.screenshot({ path: info.outputPath('3-apres.png') });
      expect((await state(page)).orders).toHaveLength(1);
      expect(errors).toEqual([]);
    });

    test('le tournoi sans fin garde le record, technique en combat', async ({ page }, info) => {
      test.setTimeout(120_000);
      const errors = watchErrors(page);
      await strongTeam(page, 5, []);
      await patch(page, 's.arena.finals = 1; s.insects.forEach((i) => { i.technique = "venin"; });');
      await go(page, 'Arena');
      await page.screenshot({ path: info.outputPath('1-page.png') });
      await tap(page, 'Commencer');
      await tap(page, 'Au combat');
      await page.waitForTimeout(500);
      await page.screenshot({ path: info.outputPath('2-combat.png') });
      await tap(page, 'Venin');
      await page.waitForTimeout(300);
      await page.screenshot({ path: info.outputPath('3-technique.png') });
      await fightToEnd(page);
      await page.waitForTimeout(500);
      await page.screenshot({ path: info.outputPath('4-fin.png') });
      expect((await arena(page)).best).toBeGreaterThan(2);
      await tap(page, 'Retour');
      await page.waitForTimeout(400);
      await page.screenshot({ path: info.outputPath('5-record.png') });
      expect(errors).toEqual([]);
    });
  });
}
