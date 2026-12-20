import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/core/**/*.test.ts', 'tests/render/**/*.test.ts', 'tests/ui/**/*.test.ts'],
  },
});
