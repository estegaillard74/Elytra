import { defineConfig } from 'vite';

/** Numéro de cette version (voir src/ui/update.ts) : le jeu se recharge tout seul quand il change. */
const BUILD_ID = Date.now().toString(36);

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  plugins: [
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
