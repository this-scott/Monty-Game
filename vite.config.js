import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

const SPRITES_DIR = path.resolve('sprites');
const INCLUDED_FOLDERS = ['head', 'body', 'tail', 'ui', 'walk', 'items', 'jump'];

function copySpritesPlugin() {
  return {
    name: 'copy-digital-monty-sprites',
    configureServer(server) {
      server.middlewares.use('/sprites', (req, res, next) => {
        const cleanUrl = (req.url || '').split('?')[0].replace(/^\/+/, '');
        if (!cleanUrl || cleanUrl.includes('..')) return next();
        const filePath = path.join(SPRITES_DIR, cleanUrl);
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          res.setHeader('Content-Type', 'image/png');
          fs.createReadStream(filePath).pipe(res);
          return;
        }
        next();
      });
    },
    closeBundle() {
      const outSprites = path.resolve('dist/sprites');
      for (const folder of INCLUDED_FOLDERS) {
        const src = path.join(SPRITES_DIR, folder);
        const dest = path.join(outSprites, folder);
        if (fs.existsSync(src)) {
          fs.mkdirSync(dest, { recursive: true });
          for (const entry of fs.readdirSync(src)) {
            if (entry.endsWith('.png')) {
              fs.copyFileSync(path.join(src, entry), path.join(dest, entry));
            }
          }
        }
      }
    },
  };
}

export default defineConfig({
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
  plugins: [copySpritesPlugin()],
  build: {
    target: ['es2021', 'chrome100', 'safari15'],
    minify: !process.env.TAURI_DEBUG ? 'esbuild' : false,
    sourcemap: !!process.env.TAURI_DEBUG,
    outDir: 'dist',
    emptyOutDir: true,
  },
});
