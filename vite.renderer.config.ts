import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  base: './',
  build: {
    outDir: resolve(__dirname, 'dist/renderer'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        menu: resolve(__dirname, 'src/renderer/menu.html'),
        room: resolve(__dirname, 'src/renderer/room.html'),
      },
    },
  },
});
