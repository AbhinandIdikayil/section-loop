import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { resolve } from 'node:path';
import { cpSync } from 'node:fs';

const rootDir = import.meta.dirname;

export default defineConfig({
  plugins: [
    preact(),
    {
      name: 'copy-manifest',
      closeBundle() {
        // Copy manifest.json and icons/ into dist/
        cpSync(resolve(rootDir, 'public'), resolve(rootDir, 'dist'), { recursive: true });
      },
    },
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: { content: resolve(rootDir, 'src/content.tsx') },
      output: {
        format: 'iife',
        entryFileNames: 'content.js',
        inlineDynamicImports: true,
      },
    },
  },
});
