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

export const arena = (page: Page) => page.evaluate(() => (window as unknown as { __elytra: Arena }).__elytra.registry.get('state').arena);

/** Joue le combat en cours comme quelqu'un qui lit l'écran : esquive les coups forts, sinon talent ou attaque. */
export async function fightToEnd(page: Page, onStrong?: () => Promise<unknown>): Promise<void> {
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

export const NAV_X = { Habitat: 42, Market: 118, Garden: 195, Arena: 272, Codex: 348 };

/** Touche un bouton de la barre de navigation du bas (centre à 40 du bas de l'écran). */
export async function navTap(page: Page, key: keyof typeof NAV_X): Promise<void> {
  const height = page.viewportSize()?.height ?? 844;
  await page.mouse.click(NAV_X[key], height - 40);
}
