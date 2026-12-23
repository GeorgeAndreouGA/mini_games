// Builds the runtime assets of games/bazaar-breach from CC-licensed sources.
//
//   npm ci && node build.mjs [characters|viewmodels|props|textures ...]
//
// Models come from Sketchfab (CC Attribution only, see models.json), extra
// character moves from Kay Lousberg's KayKit set (CC0), surfaces and the sky
// from Poly Haven (CC0, see textures.json). Downloads are cached in
// .cache/. The Sketchfab token is read from SKETCHFAB_TOKEN; in the project's
// cloud environment the egress proxy injects it, so nothing is needed there.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { Document } from '@gltf-transform/core';
import { dedup, metalRough, prune, quantize, resample, textureCompress } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { CACHE, GAME, download, dropExtensions, fetchJson, io, readManifest, sketchfab, writeGltf } from './lib.mjs';
import { buildCharacter, buildPistol } from './characters.mjs';
import { buildProps } from './props.mjs';

const manifest = readManifest('models.json');
const surfaces = readManifest('textures.json');
const OUT = resolve(GAME, 'assets');

function clean(dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  return dir;
}

/* ---------------- first-person view models ---------------- */

async function buildViewmodel(id, model) {
  const doc = await io.read(sketchfab(id, model));
  await doc.transform(metalRough());
  await dropExtensions(doc);
  const root = doc.getRoot();

  const wanted = new Map(Object.entries(model.clips).map(([to, from]) => [from, to]));
  for (const anim of root.listAnimations()) {
    const to = wanted.get(anim.getName());
    if (!to) {
      anim.listSamplers().forEach((s) => s.dispose());
      anim.listChannels().forEach((c) => c.dispose());
      anim.dispose();
      continue;
    }
    anim.setName(to);
  }
  // Every clip must start at time 0.
  for (const anim of root.listAnimations()) {
    const inputs = [...new Set(anim.listSamplers().map((s) => s.getInput()))];
    const start = Math.min(...inputs.map((a) => a.getElement(0, [])[0]));
    if (start <= 0.001) continue;
    const shifted = new Map();
    for (const input of inputs) {
      const times = Float32Array.from(input.getArray(), (t) => Math.max(0, t - start));
      shifted.set(input, doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(root.listBuffers()[0]));
    }
    anim.listSamplers().forEach((s) => s.setInput(shifted.get(s.getInput())));
  }
  root.listCameras().forEach((c) => c.dispose());

  await doc.transform(
    resample(),
    prune({ keepLeaves: true, keepAttributes: false }),
    dedup(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], slots: /baseColor/, quality: 86 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], slots: /^(?!baseColor).*/, quality: 88 }),
    quantize({ quantizeWeight: 8 })
  );
  await writeGltf(doc, resolve(OUT, 'vm'), id);
  console.log('viewmodel', id, root.listAnimations().map((a) => a.getName()).join(' '));
}

/* ---------------- surfaces and sky ---------------- */

async function buildTextures() {
  const dir = clean(resolve(OUT, 'tex'));
  for (const [name, asset] of Object.entries(surfaces.surfaces)) {
    const files = fetchJson('https://api.polyhaven.com/files/' + asset);
    const color = download(files.Diffuse['1k'].jpg.url, resolve(CACHE, 'tex', asset + '_diff.jpg'));
    const normal = download(files.nor_gl['1k'].jpg.url, resolve(CACHE, 'tex', asset + '_nor.jpg'));
    await sharp(color).resize(1024, 1024).webp({ quality: 78 }).toFile(resolve(dir, name + '.webp'));
    await sharp(normal).resize(512, 512).webp({ quality: 86 }).toFile(resolve(dir, name + '_n.webp'));
    console.log('texture', name, asset);
  }
  const suns = {};
  for (const [name, asset] of Object.entries(surfaces.skies)) suns[name] = await buildSky(name, asset, dir);
  writeFileSync(resolve(dir, 'skies.json'), JSON.stringify(suns) + '\n');
}

/** One sky picture, and the direction of its sun (or moon). */
async function buildSky(name, asset, dir) {
  const sky = fetchJson('https://api.polyhaven.com/files/' + asset);
  const file = download(sky.tonemapped.url.replace(/ /g, '%20'), resolve(CACHE, 'tex', asset + '.jpg'));
  await sharp(file).resize(2048, 1024).webp({ quality: 86 }).toFile(resolve(dir, `sky-${name}.webp`));

  // The sun is the brightest spot of the sky; the lightmap and shaders use it.
  const W = 1024;
  const H = 512;
  const { data } = await sharp(file).resize(W, H).blur(3).raw().toBuffer({ resolveWithObject: true });
  let best = -1;
  let px = 0;
  let py = 0;
  for (let y = 0; y < H / 2; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const lum = data[i] * 0.21 + data[i + 1] * 0.71 + data[i + 2] * 0.08;
      if (lum > best) {
        best = lum;
        px = x;
        py = y;
      }
    }
  }
  const lat = (0.5 - (py + 0.5) / H) * Math.PI;
  const lon = ((px + 0.5) / W - 0.5) * 2 * Math.PI;
  const sun = [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
  console.log('sky', asset, 'sun', sun.map((v) => v.toFixed(2)).join(','));
  return sun.map((v) => +v.toFixed(4));
}

/* ---------------- main ---------------- */

await MeshoptSimplifier.ready;
const only = process.argv.slice(2);
const want = (k) => !only.length || only.includes(k);

if (want('textures')) await buildTextures();
if (want('viewmodels')) {
  clean(resolve(OUT, 'vm'));
  for (const [id, model] of Object.entries(manifest.viewmodels)) await buildViewmodel(id, model);
}
if (want('characters')) {
  clean(resolve(OUT, 'chars'));
  const soldier = await io.read(sketchfab('soldier', manifest.animations.soldier));
  for (const [id, model] of Object.entries(manifest.characters)) {
    // The kit is read fresh for each body because its bones get renamed.
    const { kit } = manifest.animations;
    const moves = await io.read(download(kit.url, resolve(CACHE, 'kaykit.glb')));
    await buildCharacter(id, sketchfab(id, model), soldier, moves, resolve(OUT, 'chars'), model.gain);
  }
  await buildPistol(sketchfab('pistol', manifest.viewmodels.pistol), resolve(OUT, 'chars'));
}
if (want('props')) {
  clean(resolve(OUT, 'props'));
  const sizes = {};
  for (const [id, model] of Object.entries(manifest.props)) await buildProps(id, model, sketchfab(id, model), resolve(OUT, 'props'), sizes);
  // The map (and the lightmap baker) need the footprints for collision.
  writeFileSync(resolve(GAME, 'js/map/prop-sizes.json'), JSON.stringify(sizes) + '\n');
}
