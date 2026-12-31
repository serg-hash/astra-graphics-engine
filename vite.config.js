import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const isSingle = process.env.SINGLE_FILE === '1';

export default defineConfig({
  base: './',
  plugins: isSingle ? [viteSingleFile()] : [],
  build: {
    target: 'esnext',
    outDir: isSingle ? 'dist-single' : 'dist'
  },
  server: {
    port: 5173,
    strictPort: true
  }
});
