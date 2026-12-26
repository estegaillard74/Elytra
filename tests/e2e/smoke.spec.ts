import { expect, test, type Page } from '@playwright/test';
import { arena, buttons, fightToEnd, navTap, raceToEnd, strongTeam, takeCard, toughen, tap, watchErrors, type Arena } from './helpers';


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

const TOOL_X = { sound: 222, guide: 266, note: 310 };

test('naviguer entre les écrans sans erreur', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./?test=1');
  await page.waitForTimeout(1500);
  for (const key of ['Market', 'Garden', 'Arena', 'Codex', 'Habitat'] as const) {
    await navTap(page, key);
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
  await navTap(page, 'Arena');
  await page.waitForTimeout(800);
  // premier bouton « Courir » (niveau 1)
  await tap(page, 'Courir', 0);
  await page.waitForTimeout(800);
  // préparation : changer une carte, choisir une inscription, puis partir
  await tap(page, 'Gourmand');
  await tap(page, 'Fermer');
  const money = () => page.evaluate(() => (window as unknown as { __elytra: { registry: { get: (k: string) => { money: number } } } }).__elytra.registry.get('state').money);
  const before = await money();
  await tap(page, 'Moyenne');
  await tap(page, 'À vos marques');
  await page.waitForTimeout(1200);
  expect(await money()).toBe(before - 16);
  // on dirige du doigt
  await page.waitForTimeout(3500);
  const aim = () => page.evaluate(() => (window as unknown as { __elytra: Arena }).__elytra.scene.getScene('Race').race.me.aim as number);
  await page.mouse.move(150, 500);
  await page.mouse.down();
  const from = await aim();
  await page.mouse.move(190, 500, { steps: 4 });
  expect(await aim()).toBeGreaterThan(from + 20);
  await page.mouse.up();
  // pas de mode auto dans les courses
  expect((await buttons(page)).some((b) => /Auto|À la main|Vitesse/.test(b.name))).toBe(false);
  await raceToEnd(page);
  await tap(page, 'Retour');
  await page.waitForTimeout(800);
  // combat contre le niveau 1 avec l'autre insecte
  await tap(page, 'Changer'); // changer d'insecte
  await tap(page, 'Combattre', 0);
  await page.waitForTimeout(1000);
  // préparation : ses cartes, puis le vrai combat en direct
  await tap(page, 'Remplir');
  await tap(page, 'Attaque', 0).catch(() => undefined);
  if ((await buttons(page)).some((b) => b.name === 'Fermer')) await tap(page, 'Fermer');
  await tap(page, 'Au combat');
  await page.waitForTimeout(1500);
  await tap(page, 'Vitesse');
  await tap(page, 'Auto');
  await fightToEnd(page);
  expect(errors).toEqual([]);
});

type G = { __elytra: { registry: { get: (k: string) => { day: number; lastSeenMs: number; insects: unknown[] }; set: (k: string, v: unknown) => void }; scene: { getScene: (k: string) => { walkers: Map<string, { sprite: unknown }> } } } };

test('au retour dans l\'onglet, le temps passé dehors compte', async ({ page }) => {
  await page.goto('./?test=1');
  await page.waitForTimeout(1500);
  const setVisibility = (state: string) =>
    page.evaluate((st) => {
      Object.defineProperty(document, 'visibilityState', { value: st, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
  await setVisibility('hidden');
  const before = await page.evaluate(() => {
    const g = (window as unknown as G).__elytra;
    const s = g.registry.get('state');
    s.lastSeenMs -= 2 * 3600_000; // deux heures dehors
    return s.day;
  });
  await setVisibility('visible');
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => (window as unknown as G).__elytra.registry.get('state').day);
  expect(after - before).toBeGreaterThanOrEqual(3.9);
});

test('changer d\'écran pendant un chargement ne fait pas disparaître les insectes', async ({ page }) => {
  await page.goto('./?test=1');
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const g = (window as unknown as { __elytra: any }).__elytra;
    const sc = g.scene.getScene('Habitat');
    const s = g.registry.get('state');
    // un nouvel insecte au dessin jamais chargé, puis on quitte l'écran aussitôt
    s.insects.push({ ...s.insects[0], id: 'i999', genome: { ...s.insects[0].genome, couleur: ['or', 'or'], motif: ['rayures', 'rayures'] } });
    sc.syncWorld();
    sc.scene.start('Market');
  });
  await page.waitForTimeout(500);
  await navTap(page, 'Habitat');
  await page.waitForTimeout(2500);
  const missing = await page.evaluate(() => {
    const sc = (window as unknown as G).__elytra.scene.getScene('Habitat');
    return [...sc.walkers.values()].filter((w) => !w.sprite).length;
  });
  expect(missing).toBe(0);
});

test('toucher deux fois « Acheter » n\'achète qu\'une fois', async ({ page }) => {
  await page.goto('./?test=1');
  await page.waitForTimeout(1500);
  await navTap(page, 'Market');
  await page.waitForTimeout(800);
  const count = () => page.evaluate(() => (window as unknown as G).__elytra.registry.get('state').insects.length);
  const n = await count();
  const buy = (await buttons(page)).find((b) => b.name.startsWith('Acheter'))!;
  await page.mouse.click(buy.x, buy.y);
  await page.waitForTimeout(90);
  await page.mouse.click(buy.x, buy.y);
  await page.waitForTimeout(600);
  expect(await count()).toBe(n + 1);
});

type H = { __elytra: { registry: { get: (k: string) => { insects: unknown[]; foods: { x: number; y: number }[]; inventory: Record<string, number> } }; scene: { getScene: (k: string) => { scene: { restart: () => void } } } } };

test.describe('écran Retina (iPhone, 3 pixels par point)', () => {
  test.use({ deviceScaleFactor: 3 });
  test('la nourriture se pose là où on touche, pas coincée en bas à droite', async ({ page }) => {
    await page.goto('./?test=1');
    await page.waitForTimeout(1500);
    const foods = () => page.evaluate(() => (window as unknown as H).__elytra.registry.get('state').foods);
    await page.evaluate(() => {
      const game = (window as unknown as H).__elytra;
      const state = game.registry.get('state');
      state.inventory.pomme = 3;
      state.insects = []; // un insecte qui passe sous le doigt ouvrirait sa fiche
      game.scene.getScene('Habitat').scene.restart();
    });
    await page.waitForTimeout(500);
    const n = (await foods()).length;
    const pomme = (await buttons(page)).find((b) => b.name.startsWith('Pomme'))!;
    await page.mouse.click(pomme.x, pomme.y); // bouton « Pomme »
    await page.waitForTimeout(300);
    await page.mouse.click(150, 400);
    await page.waitForTimeout(300);
    const after = await foods();
    expect(after.length).toBe(n + 1);
    expect(after.some((f) => Math.abs(f.x - 150) < 5 && Math.abs(f.y - 400) < 5)).toBe(true);
  });

  test('toucher un aliment posé le remet dans la réserve (idée de Lucile)', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('./?test=1');
    await page.waitForTimeout(1500);
    type S = { foods: { id: string; food: string; x: number; y: number }[]; inventory: Record<string, number>; insects: unknown[] };
    const state = () => page.evaluate(() => (window as unknown as { __elytra: { registry: { get: (k: string) => S } } }).__elytra.registry.get('state'));
    const target = await page.evaluate(() => {
      const game = (window as unknown as { __elytra: { registry: { get: (k: string) => S }; scene: { getScene: (k: string) => unknown } } }).__elytra;
      const st = game.registry.get('state');
      st.insects = []; // un insecte qui passe sous le doigt ouvrirait sa fiche, ou mangerait l'aliment
      const scene = game.scene.getScene('Habitat') as unknown as { syncWorld: () => void; here: string };
      const f = { id: 'f-test', food: 'pomme', x: 300, y: 600, enclosureId: scene.here };
      st.foods.push(f);
      scene.syncWorld();
      return { id: f.id, food: f.food, stock: st.inventory[f.food] ?? 0 };
    });
    await page.waitForTimeout(500);
    await page.mouse.click(300, 600);
    await page.waitForTimeout(400);
    const after = await state();
    expect(after.foods.some((f) => f.id === target.id)).toBe(false);
    expect(after.inventory[target.food]).toBe(target.stock + 1);
    expect(errors).toEqual([]);
  });
});

test('construire la fourmilière, y entrer et creuser', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./?test=1');
  await page.waitForTimeout(1500);
  type G = { registry: { get: (k: string) => { money: number; anthills?: { tasks: unknown[]; grid: { k: string }[] }[] }; set: (k: string, v: unknown) => void }; scene: { getScenes: (a: boolean) => { sys: { settings: { key: string } } }[] } };
  await page.evaluate(() => {
    const g = (window as unknown as { __elytra: G }).__elytra;
    g.registry.set('state', { ...g.registry.get('state'), money: 5000 });
  });
  await navTap(page, 'Garden');
  await page.waitForTimeout(700);
  await tap(page, 'Construire', 0);
  await tap(page, 'Entrer');
  await page.waitForTimeout(800);
  const active = await page.evaluate(() => (window as unknown as { __elytra: G }).__elytra.scene.getScenes(true).map((s) => s.sys.settings.key));
  expect(active).toContain('Anthill');
  // une case de terre à côté de la salle de la reine (rangée 2), puis « Couloir »
  const target = await page.evaluate(() => {
    const a = (window as unknown as { __elytra: G }).__elytra.registry.get('state').anthills![0];
    return [7, 9, 14].find((i) => a.grid[i].k === 'terre') ?? -1;
  });
  expect(target).toBeGreaterThan(0);
  await page.mouse.click(27 + (target % 6) * 56 + 28, 200 + Math.floor(target / 6) * 48 + 24);
  await page.waitForTimeout(400);
  await page.mouse.click(104, 520 + 118); // Couloir
  await page.waitForTimeout(400);
  const tasks = await page.evaluate(() => (window as unknown as { __elytra: G }).__elytra.registry.get('state').anthills![0].tasks.length);
  expect(tasks).toBe(1);
  expect(errors).toEqual([]);
});

test('le bouton « Note » envoie la remarque au formulaire Google, sans quitter le jeu', async ({ page }) => {
  const errors = watchErrors(page);
  const sent: string[] = [];
  await page.route('https://docs.google.com/forms/**', async (route) => {
    sent.push(route.request().postData() ?? '');
    await route.fulfill({ status: 200, body: '' });
  });
  await page.goto('./?test=1');
  await page.waitForTimeout(1500);
  await page.mouse.click(TOOL_X.note, 30);
  await expect(page.locator('.note-boite')).toBeVisible();
  await expect(page.locator('.note-envoyer')).toBeDisabled();
  await page.locator('.note-types button', { hasText: 'Bug' }).click();
  await page.locator('.note-prenom').fill('Lucile');
  await page.locator('.note-boite textarea').fill('Test de remarque');
  await page.locator('.note-envoyer').click();
  await expect(page.locator('.note-boite h2')).toHaveText("Merci, c'est envoyé !");
  expect(page.context().pages()).toHaveLength(1);
  expect(sent).toHaveLength(1);
  const body = new URLSearchParams(sent[0]);
  const text = [...body.values()][0];
  expect(text).toContain('[Bug de Lucile] Test de remarque');
  expect(text).toContain('Écran : Habitat');
  await expect(page.locator('.note-boite')).toHaveCount(0, { timeout: 5000 });
  expect(errors).toEqual([]);
});

test('« Ma partie » : copier le code de sa partie puis la recharger ailleurs', async ({ page, context, browser }) => {
  const errors = watchErrors(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./?test=1');
  await page.waitForTimeout(1500);
  // une partie reconnaissable
  await page.evaluate(() => {
    const g = (window as unknown as { __elytra: { registry: { get: (k: string) => { money: number }; set: (k: string, v: unknown) => void } } }).__elytra;
    g.registry.set('state', { ...g.registry.get('state'), money: 4321 });
  });
  await page.mouse.click(TOOL_X.note, 30);
  await page.locator('.note-partie').click();
  await expect(page.locator('.note-boite h2')).toHaveText('Ma partie');
  await expect(page.locator('.partie-principal')).toBeEnabled();
  const code = await page.locator('.partie-code').inputValue();
  expect(code.startsWith('ELYTRA1.')).toBe(true);
  await page.locator('.partie-principal').click();
  await expect(page.locator('.partie-info')).toContainText('Code copié');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code);

  // autre « icône » : stockage vide, nouvelle partie
  const other = await browser.newContext({ baseURL: page.url().split('?')[0] });
  const p2 = await other.newPage();
  const errors2 = watchErrors(p2);
  await p2.goto('./?test=1');
  await p2.waitForTimeout(1500);
  await p2.mouse.click(TOOL_X.note, 30);
  await p2.locator('.note-partie').click();
  await p2.locator('.partie-onglets button', { hasText: 'Charger' }).click();
  await p2.locator('.partie-code').fill('pas un code');
  await expect(p2.locator('.partie-info')).toContainText('ne marche pas');
  await p2.locator('.partie-code').fill(code);
  await expect(p2.locator('.partie-info')).toContainText('4321 pièces');
  await p2.locator('.partie-principal').click();
  await expect(p2.locator('.partie-principal')).toHaveText('Oui, remplacer');
  await p2.locator('.partie-principal').click();
  await p2.waitForLoadState('load');
  await p2.waitForTimeout(2000);
  const money = await p2.evaluate(() => (window as unknown as { __elytra: { registry: { get: (k: string) => { money: number }; set: (k: string, v: unknown) => void } } }).__elytra.registry.get('state').money);
  expect(money).toBeGreaterThanOrEqual(4321);
  const saved = await p2.evaluate(() => JSON.parse(localStorage.getItem('elytra.save.v1') as string).money);
  expect(saved).toBeGreaterThanOrEqual(4321);
  expect(await p2.evaluate(() => localStorage.getItem('elytra.save.avant-chargement'))).not.toBeNull();
  expect(errors).toEqual([]);
  expect(errors2).toEqual([]);
  await other.close();
});

test('le bouton « Guide » ouvre le guide du jeu dans un nouvel onglet', async ({ page, context }) => {
  const errors = watchErrors(page);
  await page.goto('./?test=1');
  await page.waitForTimeout(1500);
  const [guide] = await Promise.all([context.waitForEvent('page'), page.mouse.click(TOOL_X.guide, 30)]);
  await guide.waitForLoadState('domcontentloaded');
  expect(new URL(guide.url()).pathname).toBe('/guide/');
  await expect(guide.locator('h1')).toContainText('Élytra');
  expect(errors).toEqual([]);
});

const step = (page: Page) =>
  page.evaluate(() => (window as unknown as { __elytra: { registry: { get: (k: string) => { tutorial?: { step: string } } } } }).__elytra.registry.get('state').tutorial?.step);

for (const height of [700, 844]) {
  test(`« Aménager » : aucun bouton ne dépasse du panneau (${height} de haut)`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height });
    await page.goto('./?test=1');
    await page.waitForTimeout(1500);
    await tap(page, 'Aménager');
    for (const tab of ['Sol', 'Plantes', 'Décor', 'Climat', 'Enclos']) {
      await tap(page, tab);
      const all = await buttons(page);
      const inPanel = all.slice(all.findIndex((b) => b.name === 'Fermer'));
      expect(inPanel.length).toBeGreaterThan(5);
      for (const b of inPanel) {
        expect(b.x - b.w / 2, `${tab} : ${b.name}, à gauche`).toBeGreaterThanOrEqual(16);
        expect(b.x + b.w / 2, `${tab} : ${b.name}, à droite`).toBeLessThanOrEqual(374);
        expect(b.y + b.h / 2, `${tab} : ${b.name}, en bas`).toBeLessThanOrEqual(height - 14);
      }
    }
  });

  test(`la première partie guidée se joue jusqu'au bout (${height} de haut)`, async ({ page }, info) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 390, height });
    await page.goto('./?test=1&tuto=1');
    await page.waitForTimeout(1800);
    const shot = (n: string) => page.screenshot({ path: info.outputPath(`${n}.png`) });
    await shot('1-accueil');
    await tap(page, 'Commencer');
    expect(await step(page)).toBe('acheter');
    await shot('2-marche');
    await tap(page, 'Marché');
    await shot('3-pomme');
    await tap(page, 'Pomme');
    expect(await step(page)).toBe('nourrir');
    await tap(page, 'Enclos');
    await shot('4-choisir');
    await tap(page, 'Pomme');
    await shot('5-poser');
    await page.mouse.click(200, 420);
    await page.waitForTimeout(400);
    expect(await step(page)).toBe('pondre');
    await shot('6-insecte');
    const bug = await page.evaluate(() => {
      const w = [...(window as unknown as { __elytra: { scene: { getScene: (k: string) => { walkers: Map<string, { sprite: { x: number; y: number } }> } } } }).__elytra.scene.getScene('Habitat').walkers.values()][0];
      return { x: w.sprite.x, y: w.sprite.y };
    });
    await page.mouse.click(bug.x, bug.y);
    await page.waitForTimeout(500);
    await shot('7-fiche');
    await tap(page, 'Croiser');
    await shot('8-partenaire');
    await tap(page, 'Scarabée');
    await shot('9-pondre');
    await tap(page, 'Pondre');
    expect(['course', 'eclosion']).toContain(await step(page));
    await shot('10-arene');
    await tap(page, 'Arène');
    await shot('11-courir');
    await tap(page, 'Courir', 0);
    await page.waitForTimeout(1200);
    await shot('12-preparation');
    await tap(page, 'À vos marques');
    await page.waitForTimeout(1500);
    await shot('13-course');
    await raceToEnd(page);
    await shot('14-fin-course');
    await tap(page, 'Retour');
    await tap(page, 'Enclos');
    await page.waitForTimeout(2000);
    expect(await step(page)).toBe('fin');
    await shot('15-eclosion');
    await page.waitForTimeout(5000);
    await shot('16-bravo');
    await tap(page, 'C\'est parti');
    expect(await step(page)).toBeUndefined();
    await page.reload();
    await page.waitForTimeout(1500);
    expect(await step(page)).toBeUndefined();
    expect(errors).toEqual([]);
  });
}

test('la première partie guidée peut être passée', async ({ page }) => {
  await page.goto('./?test=1&tuto=1');
  await page.waitForTimeout(1500);
  await tap(page, 'Commencer');
  await tap(page, 'Passer le guide'); // un premier toucher demande confirmation
  expect(await step(page)).toBe('acheter');
  await tap(page, 'Passer le guide');
  expect(await step(page)).toBeUndefined();
});

test('le réglage du son se garde d\'une fois sur l\'autre', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./?test=1');
  await page.waitForTimeout(1500);
  await page.mouse.click(TOOL_X.sound, 30);
  await expect(page.locator('.note-boite h2')).toHaveText('Son');
  await page.locator('input[name=effets]').fill('40');
  await page.reload();
  await page.waitForTimeout(1500);
  await page.mouse.click(TOOL_X.sound, 30);
  await expect(page.locator('input[name=effets]')).toHaveValue('40');
  await page.locator('.note-boite button', { hasText: 'Tout couper' }).click();
  expect(await page.evaluate(() => localStorage.getItem('elytra.sons'))).toBe('{"effets":0,"ambiance":0}');
  await page.locator('.note-boite button', { hasText: 'OK' }).click();
  await expect(page.locator('.note-boite')).toHaveCount(0);
  expect(errors).toEqual([]);
});



for (const height of [700, 844]) {
  test(`ligues : champion en équipe, ligue suivante ouverte, tournoi final (${height} de haut)`, async ({ page }, info) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 390, height });
    await page.goto('./?test=1');
    await page.waitForTimeout(1500);
    const shot = async (n: string) => {
      await page.waitForTimeout(500);
      await page.screenshot({ path: info.outputPath(`${n}.png`) });
    };
    const bottom = async () => {
      await page.mouse.move(195, 500);
      await page.mouse.wheel(0, 3000);
      await page.waitForTimeout(200);
    };
    await navTap(page, 'Arena');
    await page.waitForTimeout(500);
    await shot('1-ligue1');
    await bottom();
    await shot('2-champion-ferme');
    await page.mouse.move(195, 500);
    await page.mouse.wheel(0, -3000);
    await tap(page, '>');
    await shot('3-ligue-fermee');

    await navTap(page, 'Habitat');
    await page.waitForTimeout(500);
    await strongTeam(page, 2, ['serre:Trèfle', 'serre:Cavaleur', 'serre:Fumerolle', 'serre:Ronce']);
    await page.evaluate(() => { (window as unknown as { __elytra: Arena }).__elytra.scene.getScene('Arena').page = null; });
    await navTap(page, 'Arena');
    await page.waitForTimeout(500);
    await shot('4-ligue3');
    await bottom();
    await shot('5-champion');
    await tap(page, 'Défier');
    await shot('6-equipe');
    // retirer un insecte, en remettre un autre, puis donner une carte
    await tap(page, 'insecte 1');
    await tap(page, 'Laisser');
    expect((await buttons(page)).filter((b) => b.name === 'Choisir')).toHaveLength(1);
    await tap(page, 'Choisir');
    await tap(page, 'choix Gros Bill');
    await tap(page, 'Défense', 0);
    await shot('6b-cartes');
    await tap(page, 'Carapace');
    expect((await buttons(page)).some((b) => b.name === 'Carapace')).toBe(true);
    await tap(page, 'Remplir');
    await tap(page, 'Au combat');
    await page.waitForTimeout(2500);
    await shot('7-combat');
    await toughen(page);
    await fightToEnd(page);
    await shot('9-gagne');
    expect((await arena(page)).champions).toBe(3);
    await takeCard(page);
    await tap(page, 'Retour');
    await shot('10-ligue4');

    // tournoi final
    await navTap(page, 'Habitat');
    await page.waitForTimeout(500);
    await strongTeam(page, 5, []);
    await navTap(page, 'Arena');
    await page.waitForTimeout(500);
    await shot('11-final');
    await tap(page, 'Défier');
    await tap(page, 'Au combat');
    await toughen(page);
    await fightToEnd(page);
    await shot('12-fin');
    await takeCard(page);
    expect((await arena(page)).finals).toBe(1);
    expect(errors).toEqual([]);
  });
}
