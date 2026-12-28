import { defineConfig } from 'vitest/config';
import { RULES_VERSION } from './src/core/rules';

export default defineConfig({
  // Relative paths, so that the build works in a sub-folder of GitHub Pages.
  base: './',
  build: { target: 'es2022' },
  plugins: [
    {
      // A site that serves the build can check it against its server.
      name: 'rules-version',
      transformIndexHtml: () => [
        {
          tag: 'meta',
          attrs: { name: 'circles-rules', content: String(RULES_VERSION) },
        },
      ],
    },
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
