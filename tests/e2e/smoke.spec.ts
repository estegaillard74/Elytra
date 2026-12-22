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
const TOOL_X = { sound: 200, guide: 253, note: 310 };
const NAV_X = { Habitat: 42, Market: 118, Garden: 195, Arena: 272, Codex: 348 };

test('naviguer entre les écrans sans erreur', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./?test=1');
  await page.waitForTimeout(1500);
  for (const key of ['Market', 'Garden', 'Arena', 'Codex', 'Habitat'] as const) {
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
  await page.mouse.click(195, 500); // retour à l'arène
  await page.waitForTimeout(800);
  // combat contre le niveau 1 avec l'autre insecte
  await page.mouse.click(312, 118 + 38 + 56); // changer d'insecte
  await page.waitForTimeout(500);
  await page.mouse.click(326, 118 + 38 + 126 + 28 + 246 + 28 + 37);
  await page.waitForTimeout(1000);
  for (let k = 0; k < 40; k++) {
    await page.mouse.click(52, 770);
    await page.waitForTimeout(60);
  }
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
  await page.mouse.click(NAV_X.Habitat, NAV_Y);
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
  await page.mouse.click(NAV_X.Market, NAV_Y);
  await page.waitForTimeout(800);
  const count = () => page.evaluate(() => (window as unknown as G).__elytra.registry.get('state').insects.length);
  const n = await count();
  await page.mouse.click(322, 486);
  await page.waitForTimeout(90);
  await page.mouse.click(322, 486);
  await page.waitForTimeout(600);
  expect(await count()).toBe(n + 1);
});

type H = { __elytra: { registry: { get: (k: string) => { foods: { x: number; y: number }[]; inventory: Record<string, number> } }; scene: { getScene: (k: string) => { drawTray: () => void } } } };

test.describe('écran Retina (iPhone, 3 pixels par point)', () => {
  test.use({ deviceScaleFactor: 3 });
  test('la nourriture se pose là où on touche, pas coincée en bas à droite', async ({ page }) => {
    await page.goto('./?test=1');
    await page.waitForTimeout(1500);
    const foods = () => page.evaluate(() => (window as unknown as H).__elytra.registry.get('state').foods);
    await page.evaluate(() => {
      const game = (window as unknown as H).__elytra;
      game.registry.get('state').inventory.pomme = 3;
      game.scene.getScene('Habitat').drawTray();
    });
    const n = (await foods()).length;
    const trayY = 104 + 10 + 572 + 12;
    await page.mouse.click(52, trayY + 50); // bouton « Pomme »
    await page.waitForTimeout(300);
    await page.mouse.click(150, 400);
    await page.waitForTimeout(300);
    const after = await foods();
    expect(after.length).toBe(n + 1);
    expect(after.some((f) => Math.abs(f.x - 150) < 5 && Math.abs(f.y - 400) < 5)).toBe(true);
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
  await page.mouse.click(NAV_X.Garden, NAV_Y);
  await page.waitForTimeout(700);
  await page.mouse.click(195, 380); // Construire
  await page.waitForTimeout(400);
  await page.mouse.click(286, 380); // Entrer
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
  await page.mouse.click(TOOL_X.note, 26);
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
  await page.mouse.click(TOOL_X.note, 26);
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
  await p2.mouse.click(TOOL_X.note, 26);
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
  const [guide] = await Promise.all([context.waitForEvent('page'), page.mouse.click(TOOL_X.guide, 26)]);
  await guide.waitForLoadState('domcontentloaded');
  expect(new URL(guide.url()).pathname).toBe('/guide/');
  await expect(guide.locator('h1')).toContainText('Élytra');
  expect(errors).toEqual([]);
});

type Obj = { name: string; active: boolean; x: number; y: number; width: number; height: number; list?: Obj[]; getWorldTransformMatrix: () => { tx: number; ty: number } };
/** Boutons affichés dans l'écran en cours : nom et rectangle, en coordonnées du jeu. */
const buttons = (page: Page) =>
  page.evaluate(() => {
    const out: { name: string; x: number; y: number; w: number; h: number }[] = [];
    const visit = (o: Obj) => {
      if (o.name.startsWith('bouton ')) {
        const m = o.getWorldTransformMatrix();
        out.push({ name: o.name.slice(7), x: m.tx, y: m.ty, w: o.width, h: o.height });
      }
      o.list?.forEach(visit);
    };
    const g = (window as unknown as { __elytra: { scene: { getScenes: (a: boolean) => { children: { list: Obj[] } }[] } } }).__elytra;
    g.scene.getScenes(true)[0].children.list.forEach(visit);
    return out;
  });
/** Touche le bouton affiché dont le nom commence par `name` (le dernier, sauf si `index` dit autre chose). */
async function tap(page: Page, name: string, index = -1): Promise<void> {
  await page.waitForTimeout(400); // deux touchers trop rapprochés n'en font qu'un
  const found = (await buttons(page)).filter((b) => b.name.startsWith(name));
  expect(found.length, `bouton « ${name} »`).toBeGreaterThan(0);
  const b = found.at(index)!;
  await page.mouse.click(b.x, b.y);
  await page.waitForTimeout(300);
}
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
    await tap(page, 'Habitat');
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
    await shot('12-couloir');
    await tap(page, 'Ici');
    await shot('13-sprint');
    await page.waitForTimeout(800);
    await tap(page, 'SPRINT');
    await page.waitForTimeout(6000);
    await shot('14-fin-course');
    await tap(page, 'Retour');
    await tap(page, 'Habitat');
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
  await page.mouse.click(300, 190); // « Passer le guide » : demande confirmation
  await page.waitForTimeout(300);
  expect(await step(page)).toBe('acheter');
  await page.mouse.click(300, 190);
  await page.waitForTimeout(300);
  expect(await step(page)).toBeUndefined();
});

test('le réglage du son se garde d\'une fois sur l\'autre', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./?test=1');
  await page.waitForTimeout(1500);
  await page.mouse.click(TOOL_X.sound, 26);
  await expect(page.locator('.note-boite h2')).toHaveText('Son');
  await page.locator('input[name=effets]').fill('40');
  await page.reload();
  await page.waitForTimeout(1500);
  await page.mouse.click(TOOL_X.sound, 26);
  await expect(page.locator('input[name=effets]')).toHaveValue('40');
  await page.locator('.note-boite button', { hasText: 'Tout couper' }).click();
  expect(await page.evaluate(() => localStorage.getItem('elytra.sons'))).toBe('{"effets":0,"ambiance":0}');
  await page.locator('.note-boite button', { hasText: 'OK' }).click();
  await expect(page.locator('.note-boite')).toHaveCount(0);
  expect(errors).toEqual([]);
});

type Arena = { registry: { get: (k: string) => any; set: (k: string, v: unknown) => void }; scene: { getScene: (k: string) => any; start: (k: string) => void; getScenes: (a: boolean) => { sys: { settings: { key: string } } }[] } };
/** Prépare une partie avancée : quatre insectes très forts de trois familles, et ce qui est déjà gagné. */
const strongTeam = (page: Page, champions: number, wins: string[]) =>
  page.evaluate(([champs, won]) => {
    const g = (window as unknown as { __elytra: Arena }).__elytra;
    const s = structuredClone(g.registry.get('state'));
    const gift = s.vendor?.gift ?? [];
    const base = s.insects[0];
    const genomes: Record<string, unknown> = {
      mante: { espece: ['pres', 'pres'], couleur: ['vert', 'vert'], pattes: ['normales', 'normales'], taille: ['moyenne', 'moyenne'], ailes: ['courtes', 'courtes'] },
      scorpion: { espece: ['pierres', 'pierres'], couleur: ['noir', 'noir'], pinces: ['larges', 'larges'], queue: ['normale', 'normale'], taille: ['moyenne', 'moyenne'] },
    };
    const strong = (id: string, name: string, family: string) => ({
      ...structuredClone(base), id, name, family, genome: genomes[family] ?? base.genome, inherited: { force: 100, vitesse: 100, endurance: 100, agilite: 100 }, lastMatchDay: undefined,
    });
    s.insects = [strong('x1', 'Gros Bill', 'scarabee'), strong('x2', 'Sabrina', 'mante'), strong('x3', 'Piquant', 'scorpion'), strong('x4', 'Remplaçant', 'scarabee'), ...gift];
    s.arena = { champions: champs, finals: 0, wins: won };
    g.registry.set('state', s);
  }, [champions, wins] as const);
const arena = (page: Page) => page.evaluate(() => (window as unknown as { __elytra: Arena }).__elytra.registry.get('state').arena);

/** Joue le combat en cours comme quelqu'un qui lit l'écran : esquive les coups forts, sinon talent ou attaque. */
async function fightToEnd(page: Page, onStrong?: () => Promise<unknown>): Promise<void> {
  let shown = false;
  for (let k = 0; k < 400; k++) {
    const st = await page.evaluate(() => {
      const f = (window as unknown as { __elytra: Arena }).__elytra.scene.getScene('Fight');
      if (f.over) return 'fini';
      if (f.pause) return 'attente';
      const a = f.enemy.strong && !f.enemy.stunned ? 'esquiver' : f.player.talentCooldown === 0 && f.player.talent ? 'talent' : 'attaquer';
      return a;
    });
    if (st === 'fini') return;
    if (st === 'esquiver' && onStrong && !shown) {
      shown = true;
      await onStrong();
    }
    if (st !== 'attente') await page.evaluate((a) => (window as unknown as { __elytra: Arena }).__elytra.scene.getScene('Fight').turn(a), st);
    await page.waitForTimeout(st === 'attente' ? 200 : 15);
  }
  throw new Error('le combat ne finit pas');
}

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
    await page.mouse.click(NAV_X.Arena, NAV_Y);
    await page.waitForTimeout(500);
    await shot('1-ligue1');
    await bottom();
    await shot('2-champion-ferme');
    await page.mouse.move(195, 500);
    await page.mouse.wheel(0, -3000);
    await tap(page, '>');
    await shot('3-ligue-fermee');

    await page.mouse.click(NAV_X.Habitat, NAV_Y);
    await page.waitForTimeout(500);
    await strongTeam(page, 2, ['serre:Trèfle', 'serre:Cavaleur', 'serre:Fumerolle', 'serre:Ronce']);
    await page.evaluate(() => { (window as unknown as { __elytra: Arena }).__elytra.scene.getScene('Arena').page = null; });
    await page.mouse.click(NAV_X.Arena, NAV_Y);
    await page.waitForTimeout(500);
    await shot('4-ligue3');
    await bottom();
    await shot('5-champion');
    await tap(page, 'Défier');
    await shot('6-equipe');
    // retirer un insecte : on ne peut plus partir ; le remettre : c'est bon
    await tap(page, 'N° 1');
    expect((await buttons(page)).some((b) => b.name === 'N° 3')).toBe(false);
    await tap(page, 'Choisir', 0);
    await tap(page, 'Au combat');
    await shot('7-combat');
    await fightToEnd(page, () => shot('8-coup-fort'));
    await shot('9-gagne');
    expect((await arena(page)).champions).toBe(3);
    await tap(page, 'Retour');
    await shot('10-ligue4');

    // tournoi final
    await page.mouse.click(NAV_X.Habitat, NAV_Y);
    await page.waitForTimeout(500);
    await strongTeam(page, 5, []);
    await page.mouse.click(NAV_X.Arena, NAV_Y);
    await page.waitForTimeout(500);
    await shot('11-final');
    await tap(page, 'Défier');
    await tap(page, 'Au combat');
    await page.evaluate(() => {
      const f = (window as unknown as { __elytra: Arena }).__elytra.scene.getScene('Fight');
      f.player.hp = f.player.maxHp = 5000;
      f.draw();
    });
    await fightToEnd(page);
    await shot('12-fin');
    expect((await arena(page)).finals).toBe(1);
    expect(errors).toEqual([]);
  });
}
