// Bakes the static lighting of each map into
// games/bazaar-breach/assets/map/<map>/:
//   lightmap.webp  R = direct sun visibility, G = sky + bounce, B = lamps
//   probes.bin     the same three values on a 1 m grid, for moving things
//   sun.json       the direction the shadows were baked for
//
//   node bake.mjs [map ...]
//
// Run it after changing a map (js/map/maps/*.js) or js/map/build.js.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { GAME } from './lib.mjs';

const { buildMap } = await import(resolve(GAME, 'js/map/build.js'));
const { HALF } = await import(resolve(GAME, 'js/map/layout.js'));
const { MAP_IDS } = await import(resolve(GAME, 'js/map/maps/index.js'));
const { createRayGrid } = await import(resolve(GAME, 'js/sim/rays.js'));

// Shadows are baked for the clear sky's sun; other weathers turn their sky to match.
const clear = JSON.parse(readFileSync(resolve(GAME, 'assets/tex/skies.json'), 'utf8')).clear;
const elevation = Math.asin(clear[1]);

async function bake(id) {
const map = buildMap(id);
const azimuth = map.def.sunAzimuth;
const SUN = [Math.cos(elevation) * Math.cos(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.sin(azimuth)];
const boxes = map.boxes.filter((b) => !b.ground);

/* ---------------- ray casting ---------------- */
const grid = createRayGrid(boxes, HALF);
const cast = (ox, oy, oz, dx, dy, dz, max, any) => grid.cast(ox, oy, oz, dx, dy, dz, max, any);
const inside = (x, y, z) => grid.inside(x, y, z);

/* ---------------- lighting ---------------- */
const halton = (i, base) => {
  let f = 1;
  let r = 0;
  while (i > 0) {
    f /= base;
    r += f * (i % base);
    i = Math.floor(i / base);
  }
  return r;
};

function basis(n) {
  const a = Math.abs(n[0]) > 0.8 ? [0, 1, 0] : [1, 0, 0];
  const t = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]];
  const len = Math.hypot(...t);
  t[0] /= len; t[1] /= len; t[2] /= len;
  const b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
  return [t, b];
}
const [sunT, sunB] = basis(SUN);

function sunAt(x, y, z, samples) {
  let lit = 0;
  for (let i = 1; i <= samples; i++) {
    const r = 0.022 * Math.sqrt(halton(i, 2));
    const a = halton(i, 3) * Math.PI * 2;
    const dx = SUN[0] + (sunT[0] * Math.cos(a) + sunB[0] * Math.sin(a)) * r;
    const dy = SUN[1] + (sunT[1] * Math.cos(a) + sunB[1] * Math.sin(a)) * r;
    const dz = SUN[2] + (sunT[2] * Math.cos(a) + sunB[2] * Math.sin(a)) * r;
    if (cast(x, y, z, dx, dy, dz, 120, true) >= 120) lit++;
  }
  return lit / samples;
}

/** Sky visibility plus one rough bounce of sunlight off what the rays hit. */
function ambientAt(x, y, z, n, samples, seed) {
  const [t, b] = basis(n);
  let sum = 0;
  for (let i = 1; i <= samples; i++) {
    const u = (halton(i, 2) + seed) % 1;
    const v = (halton(i, 3) + seed * 7.31) % 1;
    const r = Math.sqrt(u);
    const a = v * Math.PI * 2;
    const h = Math.sqrt(1 - u);
    const dx = t[0] * r * Math.cos(a) + b[0] * r * Math.sin(a) + n[0] * h;
    const dy = t[1] * r * Math.cos(a) + b[1] * r * Math.sin(a) + n[1] * h;
    const dz = t[2] * r * Math.cos(a) + b[2] * r * Math.sin(a) + n[2] * h;
    const dist = cast(x, y, z, dx, dy, dz, 14, false);
    if (dist >= 14) {
      sum += dy > -0.05 ? 1 : 0.35;
    } else {
      const hx = x + dx * (dist - 0.02);
      const hy = y + dy * (dist - 0.02);
      const hz = z + dz * (dist - 0.02);
      const lit = hy > -0.05 && cast(hx, Math.max(0.01, hy), hz, SUN[0], SUN[1], SUN[2], 120, true) >= 120;
      sum += (lit ? 0.55 : 0.09) + Math.max(0, dist - 5) * 0.035;
    }
  }
  return sum / samples;
}

function lampsAt(x, y, z, n) {
  let sum = 0;
  for (const lamp of map.lamps) {
    const dx = lamp.x - x;
    const dy = lamp.y - y;
    const dz = lamp.z - z;
    const d = Math.hypot(dx, dy, dz);
    if (d > lamp.range || d < 1e-3) continue;
    const cos = n ? (dx * n[0] + dy * n[1] + dz * n[2]) / d : 0.6;
    if (cos <= 0) continue;
    if (cast(x, y, z, dx / d, dy / d, dz / d, d - 0.25, true) < d - 0.25) continue;
    const window = 1 - (d / lamp.range) ** 2;
    sum += (lamp.intensity * (0.25 + 0.75 * cos) * window * window) / (1 + d * d * 0.35);
  }
  return sum;
}

/* ---------------- lightmap ---------------- */
const { width, height } = map.lightmap;
const pixels = new Uint8Array(width * height * 3);
const valid = new Uint8Array(width * height);
const encode = (sun, amb, lamp, at) => {
  pixels[at] = Math.round(Math.min(1, sun) * 255);
  pixels[at + 1] = Math.round(Math.min(1, amb / 1.25) * 255);
  pixels[at + 2] = Math.round(Math.min(1, lamp / 2.5) * 255);
};

const started = Date.now();
map.quads.forEach((q, qi) => {
  const { x, y, w, h } = q.lm;
  const facing = q.n[0] * SUN[0] + q.n[1] * SUN[1] + q.n[2] * SUN[2];
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const s = Math.min(0.995, Math.max(0.005, (px - 0.5) / (w - 2)));
      const t = Math.min(0.995, Math.max(0.005, (py - 0.5) / (h - 2)));
      const wx = q.o[0] + q.u[0] * s + q.v[0] * t + q.n[0] * 0.012;
      const wy = q.o[1] + q.u[1] * s + q.v[1] * t + q.n[1] * 0.012;
      const wz = q.o[2] + q.u[2] * s + q.v[2] * t + q.n[2] * 0.012;
      const at = (y + py) * width + x + px;
      if (inside(wx, wy, wz) || wy < -0.001) continue;
      valid[at] = 1;
      const seed = ((Math.sin(at * 12.9898) * 43758.5453) % 1 + 1) % 1;
      encode(facing > 0 ? sunAt(wx, wy, wz, 6) : 0, ambientAt(wx, wy, wz, q.n, 40, seed), lampsAt(wx, wy, wz, q.n), at * 3);
    }
  }
  // Fill texels hidden inside geometry from their visible neighbours.
  for (let pass = 0; pass < 4; pass++) {
    const grown = [];
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const at = (y + py) * width + x + px;
        if (valid[at]) continue;
        let n = 0;
        const sum = [0, 0, 0];
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (px + ox < 0 || py + oy < 0 || px + ox >= w || py + oy >= h) continue;
          const other = at + ox + oy * width;
          if (!valid[other]) continue;
          n++;
          for (let k = 0; k < 3; k++) sum[k] += pixels[other * 3 + k];
        }
        if (n) grown.push([at, sum.map((v) => v / n)]);
      }
    }
    for (const [at, c] of grown) {
      valid[at] = 1;
      pixels.set(c, at * 3);
    }
  }
  // Soften the sampling noise of the sky term inside this rectangle only.
  const soft = [];
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      let sum = 0;
      let n = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (px + ox < 0 || py + oy < 0 || px + ox >= w || py + oy >= h) continue;
          const weight = ox || oy ? (ox && oy ? 1 : 2) : 4;
          sum += pixels[((y + py + oy) * width + x + px + ox) * 3 + 1] * weight;
          n += weight;
        }
      }
      soft.push(Math.round(sum / n));
    }
  }
  soft.forEach((v, i) => {
    pixels[((y + Math.floor(i / w)) * width + x + (i % w)) * 3 + 1] = v;
  });
  if (qi % 1000 === 999) console.log('quad', qi + 1, '/', map.quads.length, ((Date.now() - started) / 1000).toFixed(0) + 's');
});

const out = resolve(GAME, 'assets/map', id);
mkdirSync(out, { recursive: true });
await sharp(Buffer.from(pixels), { raw: { width, height, channels: 3 } }).webp({ lossless: true, effort: 5 }).toFile(resolve(out, 'lightmap.webp'));

/* ---------------- probes ---------------- */
const P = HALF * 2;
const probes = new Uint8Array(P * P * 3);
for (let j = 0; j < P; j++) {
  for (let i = 0; i < P; i++) {
    const x = i - HALF + 0.5;
    const z = j - HALF + 0.5;
    let y = 1.3;
    while (y < 3 && inside(x, y, z)) y += 0.5;
    if (inside(x, y, z)) continue;
    const at = (j * P + i) * 3;
    probes[at] = Math.round(sunAt(x, y, z, 4) * 255);
    probes[at + 1] = Math.round(Math.min(1, ambientAt(x, y, z, [0, 1, 0], 32, 0.37) / 1.25) * 255);
    probes[at + 2] = Math.round(Math.min(1, lampsAt(x, y, z, null) / 2.5) * 255);
  }
}
writeFileSync(resolve(out, 'probes.bin'), probes);
writeFileSync(resolve(out, 'sun.json'), JSON.stringify({ sun: SUN.map((v) => +v.toFixed(4)) }) + '\n');
console.log(id, 'lightmap', width, 'x', height, 'in', ((Date.now() - started) / 1000).toFixed(1) + 's');
}

for (const id of process.argv.length > 2 ? process.argv.slice(2) : MAP_IDS) await bake(id);
