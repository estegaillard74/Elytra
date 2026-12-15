import { defineConfig } from 'vite';

export default defineConfig({
  base: '/elytra/',
  build: { chunkSizeWarningLimit: 2500 },
});
