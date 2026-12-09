import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const root = process.cwd();
const dist = resolve(root, 'dist');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const staticFiles = [
  'index.html',
  'css/style.css',
  'css/landscape.css',
  'js/jet-ambient.js',
  'js/landscape-guard.js',
  'js/jet-cursor.js',
  'js/jet-settings.js',
  'js/jet-sound.js'
];

for (const file of staticFiles) {
  const dest = resolve(dist, file);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(resolve(root, file), dest);
}

// Pixel font (SIL Open Font License, see assets/fonts/OFL.txt).
mkdirSync(resolve(dist, 'assets/fonts'), { recursive: true });
for (const file of readdirSync(resolve(root, 'assets/fonts'))) {
  copyFileSync(resolve(root, 'assets/fonts', file), resolve(dist, 'assets/fonts', file));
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
