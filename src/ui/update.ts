/**
 * Mises à jour automatiques : chaque version mise en ligne a un numéro (BUILD_ID, écrit aussi dans
 * version.json). Au lancement et quand on revient dans le jeu, on lit version.json sans cache ;
 * s'il a changé, on sauvegarde et on recharge la page sur une adresse neuve (?v=…), pour passer
 * outre le cache de GitHub Pages et de l'appli posée sur l'écran d'accueil de l'iPhone.
 */
declare const __BUILD_ID__: string;
export const BUILD_ID: string = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';

const TRIED_KEY = 'elytra-maj-essayee';

export async function checkForUpdate(beforeReload: () => void): Promise<void> {
  if (BUILD_ID === 'dev') return;
  try {
    const res = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const { id } = (await res.json()) as { id?: string };
    if (!id || id === BUILD_ID) return;
    // une seule tentative par version : évite une boucle si une vieille page revient du cache
    if (sessionStorage.getItem(TRIED_KEY) === id) return;
    sessionStorage.setItem(TRIED_KEY, id);
    beforeReload();
    const url = new URL(location.href);
    url.searchParams.set('v', id);
    location.replace(url.toString());
  } catch {
    // hors ligne ou fichier absent : on réessaiera au prochain retour dans le jeu
  }
}
