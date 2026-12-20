import { defineConfig } from 'vite';
import { THEME_PAR_DEFAUT, THEMES } from './src/ui/theme';

/** Numéro de cette version (voir src/ui/update.ts) : le jeu se recharge tout seul quand il change. */
const BUILD_ID = Date.now().toString(36);

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  plugins: [
    {
      // couleur de fond de la page et de la barre du navigateur : celle du thème choisi (src/ui/theme.ts)
      name: 'elytra-theme',
      transformIndexHtml: (html) => html.replaceAll('%THEME_PAGE_BG%', THEMES[THEME_PAR_DEFAUT].pageBg),
    },
    {
      name: 'elytra-version',
      apply: 'build',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: BUILD_ID }) });
      },
    },
  ],
  // chemins relatifs : le site marche quel que soit le nom du dépôt (Pages sert /Elytra/)
  base: './',
  build: { chunkSizeWarningLimit: 2500 },
});
