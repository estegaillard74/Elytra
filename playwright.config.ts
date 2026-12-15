import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:4173/elytra/',
    viewport: { width: 390, height: 844 },
    trace: 'off',
    launchOptions: { executablePath: '/opt/pw-browsers/chromium' },
  },
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173/elytra/',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
