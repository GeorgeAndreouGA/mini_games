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
  'js/landscape-guard.js',
  'js/shamble-ambient.js',
  'js/shamble-cursor.js',
  'js/shamble-settings.js',
  'js/shamble-sound.js'
];

for (const file of staticFiles) {
  const dest = resolve(dist, file);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(resolve(root, file), dest);
}

// Pre-rendered 3D model atlases (made by tools/model-bake). The .json metadata is
// bundled into game.js, so only the images ship as files.
const modelDir = resolve(root, 'assets/models');
mkdirSync(resolve(dist, 'assets/models'), { recursive: true });
for (const file of readdirSync(modelDir).filter((f) => f.endsWith('.webp'))) {
  copyFileSync(resolve(modelDir, file), resolve(dist, 'assets/models', file));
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
