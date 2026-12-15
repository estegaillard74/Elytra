import { defineConfig } from 'vite';

export default defineConfig({
  // chemins relatifs : le site marche quel que soit le nom du dépôt (Pages sert /Elytra/)
  base: './',
  build: { chunkSizeWarningLimit: 2500 },
});
