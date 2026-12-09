import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  publicDir: false,
  plugins: [svelte()],
  resolve: {
    alias: {
      $contracts: resolve('src/contracts'),
      $playground: resolve('src/ui/islands/playground'),
    },
    conditions: ['browser'],
  },
  // Library mode doesn't replace this, and browsers have no `process`.
  // tailwind-variants reads it unguarded.
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    emptyOutDir: true,
    lib: {
      entry: resolve('src/ui/app/entry.ts'),
      formats: ['es'],
      fileName: () => 'app.js',
    },
    outDir: 'public/assets',
    sourcemap: true,
  },
  test: {
    environment: 'node',
    globals: true,
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/test/setup-dom.ts'],
  },
});
