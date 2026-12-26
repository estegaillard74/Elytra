import { expect, type Page } from '@playwright/test';

export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

type Obj = { name: string; active: boolean; x: number; y: number; width: number; height: number; list?: Obj[]; getWorldTransformMatrix: () => { tx: number; ty: number } };
/** Boutons affichés dans l'écran en cours : nom et rectangle, en coordonnées du jeu. */
export const buttons = (page: Page) =>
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
export async function tap(page: Page, name: string, index = -1): Promise<void> {
  await page.waitForTimeout(400); // deux touchers trop rapprochés n'en font qu'un
  const found = (await buttons(page)).filter((b) => b.name.startsWith(name));
  expect(found.length, `bouton « ${name} »`).toBeGreaterThan(0);
  const b = found.at(index)!;
  await page.mouse.click(b.x, b.y);
  await page.waitForTimeout(300);
}

export type Arena = { registry: { get: (k: string) => any; set: (k: string, v: unknown) => void }; scene: { getScene: (k: string) => any; start: (k: string) => void; getScenes: (a: boolean) => { sys: { settings: { key: string } } }[] } };

/** Prépare une partie avancée : quatre insectes très forts de trois familles, et ce qui est déjà gagné. */
export const strongTeam = (page: Page, champions: number, wins: string[]) =>
  page.evaluate(([champs, won]) => {
    const g = (window as unknown as { __elytra: Arena }).__elytra;
    const s = structuredClone(g.registry.get('state'));
    const gift = s.vendor?.gift ?? [];
    const base = s.insects[0];
    const genomes: Record<string, unknown> = {
      scarabee: { ...base.genome, espece: ['rhino', 'rhino'] },
      mante: { espece: ['pres', 'pres'], couleur: ['vert', 'vert'], pattes: ['normales', 'normales'], taille: ['moyenne', 'moyenne'], ailes: ['courtes', 'courtes'] },
      scorpion: { espece: ['pierres', 'pierres'], couleur: ['noir', 'noir'], pinces: ['larges', 'larges'], queue: ['normale', 'normale'], taille: ['moyenne', 'moyenne'] },
    };
    const strong = (id: string, name: string, family: string) => ({
      ...structuredClone(base), id, name, family, genome: genomes[family] ?? base.genome, personality: 'calme', inherited: { force: 100, vitesse: 100, endurance: 100, agilite: 100 }, lastMatchDay: undefined, cards: undefined,
    });
    s.insects = [strong('x1', 'Gros Bill', 'scarabee'), strong('x2', 'Sabrina', 'mante'), strong('x3', 'Piquant', 'scorpion'), strong('x4', 'Remplaçant', 'scarabee'), ...gift];
    s.arena = { champions: champs, finals: 0, wins: won };
    g.registry.set('state', s);
  }, [champions, wins] as const);

export const arena = (page: Page) => page.evaluate(() => (window as unknown as { __elytra: Arena }).__elytra.registry.get('state').arena);

/** Prend une carte si on en propose, pour pouvoir revenir à l'arène. */
export async function takeCard(page: Page): Promise<void> {
  const pending = await page.evaluate(() => (window as unknown as { __elytra: Arena }).__elytra.registry.get('state').cards.pending?.length ?? 0);
  if (!pending) return;
  await page.waitForTimeout(700); // les cartes arrivent une par une
  const name = await page.evaluate(() => {
    const g = (window as unknown as { __elytra: Arena }).__elytra;
    return g.registry.get('state').cards.pending[0] as string;
  });
  expect(name).toBeTruthy();
  await page.mouse.click(195 - 118, (await buttons(page)).filter((b) => b.h === 172).at(-1)!.y);
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => (window as unknown as { __elytra: Arena }).__elytra.registry.get('state').cards.pending)).toBeUndefined();
}

/** Fait passer vite le combat en cours, en mode auto, jusqu'à la fenêtre de fin. */
export async function fightToEnd(page: Page): Promise<void> {
  await page.evaluate(() => {
    const f = (window as unknown as { __elytra: Arena }).__elytra.scene.getScene('Fight');
    f.melee.setAuto(true);
    for (let k = 0; k < 60000 && !f.melee.over; k++) {
      f.melee.step(1 / 40);
      f.melee.events = [];
    }
  });
  await expect.poll(async () => (await buttons(page)).some((b) => b.h === 172 || b.name.startsWith('Retour')), { timeout: 15_000 }).toBe(true);
}

export const NAV_X = { Habitat: 42, Market: 118, Garden: 195, Arena: 272, Codex: 348 };

/** Touche un bouton de la barre de navigation du bas (centre à 40 du bas de l'écran). */
export async function navTap(page: Page, key: keyof typeof NAV_X): Promise<void> {
  const height = page.viewportSize()?.height ?? 844;
  await page.mouse.click(NAV_X[key], height - 40);
}

/** Rend l'équipe du joueur presque invincible : l'essai porte sur les écrans, pas sur la chance au combat. */
export const toughen = (page: Page) =>
  page.evaluate(() => {
    const f = (window as unknown as { __elytra: Arena }).__elytra.scene.getScene('Fight');
    for (const u of f.melee.team(0)) u.hp = u.max = 50_000;
  });

/** Fait passer vite la course en cours, en mode auto, et prend une carte s'il y en a, jusqu'au bouton « Retour ». */
export async function raceToEnd(page: Page): Promise<void> {
  await page.evaluate(() => {
    const { race } = (window as unknown as { __elytra: Arena }).__elytra.scene.getScene('Race');
    race.setAuto(true);
    for (let k = 0; k < 20000 && !race.over; k++) {
      race.step(1 / 60);
      race.events = [];
    }
  });
  await expect.poll(async () => (await buttons(page)).some((b) => b.h === 172 || b.name.startsWith('Retour')), { timeout: 15_000 }).toBe(true);
  const pending = () => page.evaluate(() => (window as unknown as { __elytra: Arena }).__elytra.registry.get('state').raceCards.pending?.length ?? 0);
  if (!(await pending())) return;
  await page.waitForTimeout(700); // les cartes arrivent une par une
  await page.mouse.click(195 - 118, (await buttons(page)).filter((b) => b.h === 172).at(-1)!.y);
  await page.waitForTimeout(1000);
  expect(await pending()).toBe(0);
}
