import { build } from 'esbuild';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const root = process.cwd();
const dist = resolve(root, 'dist');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const staticFiles = [
  'index.html',
  'css/style.css',
  'js/g2048-ambient.js',
  'js/g2048-cursor.js',
  'js/g2048-settings.js',
  'js/g2048-sound.js'
];

for (const file of staticFiles) {
  const dest = resolve(dist, file);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(resolve(root, file), dest);
}

await build({
  entryPoints: [resolve(root, 'js/game.js')],
  bundle: true,
  format: 'iife',
  minify: true,
  sourcemap: false,
  target: ['es2019'],
  outfile: resolve(dist, 'js/game.js')
});
