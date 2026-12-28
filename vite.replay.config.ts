import { defineConfig } from 'vite';

/** One file without DOM, for a server: see `src/replay/index.ts`. */
export default defineConfig({
  publicDir: false,
  build: {
    target: 'node24',
    outDir: 'dist-replay',
    lib: {
      entry: 'src/replay/index.ts',
      formats: ['es', 'cjs'],
      fileName: 'circles-replay',
    },
  },
});
