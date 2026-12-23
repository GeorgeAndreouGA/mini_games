import { build } from 'esbuild';
import { cpSync, copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const root = process.cwd();
const dist = resolve(root, 'dist');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

for (const file of ['index.html', 'css/style.css', 'js/landscape-guard.js']) {
  const dest = resolve(dist, file);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(resolve(root, file), dest);
}

// Models, textures, animation clips and the baked light (see tools/breach-assets).
cpSync(resolve(root, 'assets'), resolve(dist, 'assets'), { recursive: true });

await build({
  entryPoints: [resolve(root, 'js/main.js')],
  bundle: true,
  format: 'iife',
  minify: true,
  sourcemap: false,
  legalComments: 'eof',
  target: ['es2019'],
  outfile: resolve(dist, 'js/game.js')
});
