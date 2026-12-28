import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so that the build works in a sub-folder of GitHub Pages.
  base: './',
  build: { target: 'es2022' },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
