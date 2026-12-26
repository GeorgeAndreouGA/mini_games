// The arenas, painted in code: a few parallax layers each, drawn once, with the
// moving things (flames, snow, rain, banners, onlookers) drawn over them.
import { STAGE_W } from '../sim/consts.js';
import { edges } from '../view.js';

export const VIEW_H = 270, FLOOR_Y = 236;
const LW = STAGE_W + 20;
// Painted beyond the field, for windows that show more above and below it.
const EXTRA = 260;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function layer(w = LW, h = VIEW_H) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return [c, g];
}

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// A banded sky with ordered dithering between the bands.
function sky(g, stops, top = 0, h = VIEW_H) {
  const w = g.canvas.width;
  const img = g.createImageData(w, h);
  const cols = stops.map(hex);
  for (let y = 0; y < h; y++) {
    const t = (y / (h - 1)) * (cols.length - 1);
    const i = Math.min(cols.length - 2, Math.floor(t));
    const f = t - i;
    const level = Math.floor(f * 4) / 4, rest = f * 4 - Math.floor(f * 4);
    for (let x = 0; x < w; x++) {
      const up = rest > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 ? 0.25 : 0;
      const k = level + up;
      const p = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) img.data[p + c] = cols[i][c] + (cols[i + 1][c] - cols[i][c]) * k;
      img.data[p + 3] = 255;
    }
  }
  g.putImageData(img, 0, top);
}

// The backmost layer: the sky's top colour carries on above the field.
function skyLayer(stops) {
  const [c, g] = layer(LW, VIEW_H + EXTRA);
  g.fillStyle = stops[0];
  g.fillRect(0, 0, LW, EXTRA);
  sky(g, stops, EXTRA);
  g.translate(0, EXTRA);
  return [c, g];
}

const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

function disc(g, c, cx, cy, r) {
  g.fillStyle = c;
  for (let y = -r; y <= r; y++) {
    const w = Math.floor(Math.sqrt(r * r - y * y));
    g.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1);
  }
}

// A jagged ridge filled down to the bottom, with a lighter lip along the top.
function ridge(g, rand, color, base, rough, step, lip, snow) {
  const w = g.canvas.width;
  let h = base;
  const pts = [];
  for (let x = 0; x <= w + step; x += step) {
    h += (rand() - 0.5) * rough;
    h += (base - h) * 0.25;
    pts.push(h);
  }
  for (let x = 0; x < w; x++) {
    const i = Math.floor(x / step), f = (x % step) / step;
    const y = Math.round(pts[i] * (1 - f) + pts[i + 1] * f);
    rect(g, color, x, y, 1, g.canvas.height - y);
    if (lip) rect(g, lip, x, y, 1, 2);
    if (snow && y < base - 4) rect(g, snow, x, y, 1, Math.min(9, (base - y) * 0.6) + ((x * 7) % 3));
  }
}

function clouds(g, rand, color, shade, y, spread, n, size = 30) {
  for (let i = 0; i < n; i++) {
    const cx = rand() * g.canvas.width, cy = y + (rand() - 0.5) * spread, w = size * (0.6 + rand());
    for (let k = 0; k < 5; k++) {
      const x = cx + (k - 2) * w * 0.32, r = Math.round(w * (0.16 + (2 - Math.abs(k - 2)) * 0.07));
      disc(g, shade, x, cy + 2, r);
      disc(g, color, x, cy, r - 1);
    }
    rect(g, shade, cx - w * 0.8, cy + Math.round(w * 0.14), w * 1.6, 2);
  }
}

// A tiled roof with upturned eaves.
function roof(g, x, y, w, h, color, lip, shade) {
  for (let i = 0; i < h; i++) {
    const inset = Math.round((h - i) * 1.3);
    rect(g, i % 3 === 0 ? shade : color, x + inset, y + i, w - inset * 2, 1);
  }
  rect(g, lip, x - 3, y + h, w + 6, 2);
  rect(g, lip, x - 6, y + h - 2, 5, 2);
  rect(g, lip, x + w + 1, y + h - 2, 5, 2);
  rect(g, lip, x - 8, y + h - 4, 3, 2);
  rect(g, lip, x + w + 5, y + h - 4, 3, 2);
  rect(g, lip, x + Math.round(h * 1.3), y - 2, w - Math.round(h * 2.6), 2);
}

function pillar(g, x, y, w, h, base, light, dark) {
  rect(g, base, x, y, w, h);
  rect(g, light, x + 1, y, Math.max(1, w * 0.28), h);
  rect(g, dark, x + w - Math.max(2, w * 0.3), y, Math.max(2, w * 0.3), h);
  rect(g, dark, x - 2, y, w + 4, 4);
  rect(g, dark, x - 2, y + h - 5, w + 4, 5);
  rect(g, light, x - 2, y, w + 4, 1);
}

// Floor: a front-on stage with tiles running away toward the middle.
function floor(g, rand, { top, face, line, lip, tile = 44, wear }) {
  const w = g.canvas.width;
  const y0 = FLOOR_Y - 16;
  const bottom = g.canvas.height;
  rect(g, top, 0, y0, w, bottom - y0);
  rect(g, lip, 0, y0, w, 2);
  const vx = w / 2;
  g.fillStyle = line;
  for (let x = -tile * 6; x < w + tile * 6; x += tile) {
    for (let y = y0 + 2; y < bottom; y++) {
      const k = (y - y0 + 26) / 42;
      g.fillRect(Math.round(vx + (x - vx) * k), y, 1, 1);
    }
  }
  for (const d of [7, 16, 29, 46, 68, 94, 124, 160, 202, 250]) rect(g, line, 0, y0 + d, w, 1);
  const more = rng(97);
  for (let i = 0; i < 1400; i++) rect(g, more() < 0.5 ? wear : face, more() * w, VIEW_H + more() * (bottom - VIEW_H), 1 + more() * 4, 1);
  for (let i = 0; i < 520; i++) {
    const x = rand() * w, y = y0 + 3 + rand() * (VIEW_H - y0 - 4);
    rect(g, rand() < 0.5 ? wear : face, x, y, 1 + rand() * 3, 1);
  }
}

/* ── animated bits ─────────────────────────────────────────────────────── */
function flame(g, x, y, t, seed, size = 1) {
  for (let i = 0; i < 14; i++) {
    const p = ((t * (0.9 + (i % 3) * 0.3) + i * 7 + seed * 13) % 30) / 30;
    const sx = x + Math.sin(i * 2.4 + t * 0.09 + seed) * (7 - p * 6) * size;
    const sy = y - p * 22 * size;
    const s = Math.max(1, Math.round((1 - p) * 4 * size));
    rect(g, p < 0.25 ? '#fff2a8' : p < 0.55 ? '#ffb22e' : p < 0.8 ? '#e8521f' : '#8a2a1c', sx - s / 2, sy - s / 2, s, s);
  }
}

function glow(g, x, y, r, color, a = 0.22) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = color;
  for (let i = 3; i >= 1; i--) {
    g.globalAlpha = a / i / 1.4;
    g.beginPath();
    g.arc(x, y, (r * i) / 3, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

function drift(g, t, W, camX, n, seed, { color, vx, vy, size = 1, sway = 0, len = 0, par = 1 }) {
  const rand = rng(seed);
  g.fillStyle = color;
  const span = W + 40;
  const tall = edges.bottom - edges.top + 20;
  const many = Math.round((n * tall) / 290);
  for (let i = 0; i < many; i++) {
    const sx = rand() * span, sy = rand() * tall, sp = 0.6 + rand() * 0.8;
    let x = (sx + t * vx * sp + Math.sin((t + i * 30) / 40) * sway - camX * par) % span;
    let y = (sy + t * vy * sp) % tall;
    if (x < 0) x += span;
    if (y < 0) y += tall;
    y += edges.top;
    const s = size > 1 && i % 4 === 0 ? size : 1;
    if (len) for (let k = 0; k < len; k++) g.fillRect(Math.round(x - 20 + k * vx * 0.3), Math.round(y - 10 + k * vy * 0.3), 1, 1);
    else g.fillRect(Math.round(x - 20), Math.round(y - 10), s, s);
  }
}

// Onlookers: dim heads and shoulders that bob, and jump when something big lands.
function crowd(g, t, camX, W, par, y, color, rim, excite, seed) {
  const rand = rng(seed);
  for (let x = 8; x < LW; x += 15 + rand() * 12) {
    const sx = Math.round(x - camX * par);
    const ph = rand() * 6, r = 4 + Math.round(rand() * 2), lift = rand();
    if (sx < -12 || sx > W + 12) continue;
    const bob = Math.round(Math.sin(t / 16 + ph) * 1 + (excite > 0 ? Math.abs(Math.sin(t / 4 + ph)) * 4 : 0));
    const top = y - Math.round(lift * 7) - bob;
    disc(g, rim, sx, top - 1, r);
    disc(g, color, sx, top, r);
    rect(g, rim, sx - r - 2, top + r - 1, r * 2 + 5, 1);
    rect(g, color, sx - r - 2, top + r, r * 2 + 5, 24);
    if (excite > 0 && lift > 0.6) rect(g, color, sx + r, top - 6, 2, 10);
  }
}

function flag(g, x, y, w, h, t, seed, a, b) {
  for (let i = 0; i < w; i++) {
    const wave = Math.round(Math.sin(t / 9 + i / 4 + seed) * (i / w) * 3);
    rect(g, Math.sin(t / 9 + i / 4 + seed + 1.3) > 0 ? a : b, x + i, y + wave, 1, h);
  }
}

/* ── the stages ────────────────────────────────────────────────────────── */
const STAGES = {
  keep: {
    name: 'Warden’s Gate', rim: '#ffb070',
    build() {
      const rand = rng(11);
      const [s, sg] = skyLayer(['#2a1b4a', '#5b2a68', '#b0486a', '#f08a5a', '#ffd08a']);
      disc(sg, '#ffd98a', 470, 128, 34); disc(sg, '#fff0c0', 470, 128, 27);
      for (let y = 132; y < 164; y += 6) rect(sg, '#f08a5a', 430, y, 80, 1 + (y - 132) / 12);
      clouds(sg, rand, '#c4587a', '#8c3a72', 62, 50, 9, 34);
      const [far, fg] = layer();
      ridge(fg, rand, '#6a2f64', 158, 40, 26, '#a94a6c');
      ridge(fg, rand, '#47214f', 186, 24, 18, '#77305e');
      const [mid, mg] = layer();
      // the great gate
      for (const x of [300, 336, 424, 460]) pillar(mg, x, 108, 14, 114, '#7a2430', '#b04236', '#4a1426');
      rect(mg, '#5a1a28', 288, 118, 198, 9);
      rect(mg, '#f0a04a', 288, 118, 198, 2);
      roof(mg, 280, 86, 214, 26, '#2c2440', '#5a4668', '#1c1630');
      roof(mg, 322, 54, 130, 20, '#2c2440', '#5a4668', '#1c1630');
      rect(mg, '#7a2430', 350, 74, 74, 14);
      rect(mg, '#e8b04a', 362, 128, 50, 16);
      rect(mg, '#4a1426', 364, 130, 46, 12);
      for (let i = 0; i < 5; i++) rect(mg, '#e8b04a', 369 + i * 8, 133, 4, 6);
      for (const x of [34, 126, 640, 732]) {
        pillar(mg, x, 138, 12, 84, '#4a3050', '#6d4664', '#2c1a38');
        roof(mg, x - 16, 118, 44, 16, '#2c2440', '#5a4668', '#1c1630');
      }
      rect(mg, '#3a2244', 0, 184, 250, 38); rect(mg, '#3a2244', 520, 184, 260, 38);
      for (let x = 6; x < 250; x += 22) rect(mg, '#24142e', x, 192, 12, 18);
      for (let x = 526; x < 780; x += 22) rect(mg, '#24142e', x, 192, 12, 18);
      rect(mg, '#8a4a5a', 0, 184, 250, 3); rect(mg, '#8a4a5a', 520, 184, 260, 3);
      const [fl, f] = layer(LW, VIEW_H + EXTRA);
      floor(f, rand, { top: '#6a4a58', face: '#56384a', line: '#3e2638', lip: '#e79a62', wear: '#83606a' });
      return { layers: [[s, 0.1], [far, 0.3], [mid, 0.62]], floor: fl };
    },
    back(g, t, camX, W, excite) {
      for (const [x, seed] of [[258, 1], [516, 2]]) {
        const sx = x - camX * 0.62;
        flag(g, sx - 12, 96, 30, 6, t, seed, '#c8323a', '#8a1c30');
        flag(g, sx - 12, 102, 30, 6, t, seed + 0.3, '#e8a23a', '#b0701f');
        rect(g, '#2c1a22', sx - 14, 90, 2, 130);
      }
      crowd(g, t, camX, W, 0.75, 214, '#241532', '#8a4a60', excite, 5);
    },
    front(g, t, camX, W) {
      for (const x of [196, 572]) {
        const sx = Math.round(x - camX * 0.9);
        rect(g, '#20141f', sx - 2, 200, 4, 22);
        rect(g, '#3a2430', sx - 10, 196, 20, 6);
        rect(g, '#c58a3a', sx - 10, 196, 20, 1);
        flame(g, sx, 195, t, x);
        glow(g, sx, 186, 34, '#ff8a2a');
      }
      drift(g, t, W, camX, 26, 3, { color: '#ffd9a0', vx: 0.25, vy: 0.2, sway: 14, size: 2 });
    }
  },

  pass: {
    name: 'Rime Pass', rim: '#9fe8ff',
    build() {
      const rand = rng(23);
      const [s, sg] = skyLayer(['#060a24', '#0d1a45', '#17386a', '#3a78a0', '#9fd0e0']);
      for (let i = 0; i < 160; i++) rect(sg, rand() < 0.2 ? '#ffffff' : '#8fb0e0', rand() * LW, rand() * 130, 1, 1);
      disc(sg, '#e8f6ff', 160, 52, 17); disc(sg, '#c4dcf2', 166, 48, 4); disc(sg, '#c4dcf2', 154, 58, 3);
      const [far, fg] = layer();
      ridge(fg, rand, '#2e4a78', 138, 70, 24, '#5c7fb0', '#cfe6ff');
      ridge(fg, rand, '#1f3560', 176, 46, 20, '#3f5c8c', '#a8c8ee');
      const [mid, mg] = layer();
      const pine = (x, y, h, c, snow) => {
        for (let i = 0; i < h; i++) {
          const w = Math.round((i / h) * h * 0.42 + (i % 9) * 0.9);
          rect(mg, c, x - w, y - h + i, w * 2 + 1, 1);
          if (i % 9 === 7) rect(mg, snow, x - w, y - h + i, w * 1.3, 2);
        }
        rect(mg, '#1a1420', x - 2, y, 5, 8);
      };
      for (let x = 10; x < LW; x += 30 + rand() * 46) {
        if (x > 300 && x < 480) continue;
        pine(x, 214, 46 + rand() * 62, '#12253e', '#9fc4e8');
      }
      // an old cairn shrine
      for (const [x, y, w] of [[366, 196, 58], [374, 180, 42], [381, 166, 28], [388, 154, 14]]) {
        rect(mg, '#4a5878', x, y, w, 18); rect(mg, '#dff0ff', x, y, w, 3); rect(mg, '#343e5c', x + w - 8, y + 3, 8, 15);
      }
      const [fl, f] = layer(LW, VIEW_H + EXTRA);
      floor(f, rand, { top: '#b8d4ea', face: '#9ab8da', line: '#8aa8cc', lip: '#ffffff', wear: '#e6f4ff', tile: 90 });
      return { layers: [[s, 0.1], [far, 0.3], [mid, 0.66]], floor: fl };
    },
    back(g, t, camX, W) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (let x = 0; x < W; x += 3) {
        const u = x + camX * 0.1;
        const y = 44 + Math.sin(u / 57 + t / 110) * 16 + Math.sin(u / 23 - t / 70) * 7;
        const h = 24 + Math.sin(u / 31 + t / 45) * 12;
        g.globalAlpha = 0.11 + Math.max(0, Math.sin(u / 41 - t / 60)) * 0.11;
        rect(g, '#3cf0b0', x, y, 3, h);
        rect(g, '#7a6cf0', x, y - 9, 3, 9);
      }
      g.restore();
    },
    front(g, t, camX, W) {
      drift(g, t, W, camX, 90, 7, { color: '#ffffff', vx: -0.5, vy: 0.55, sway: 6, size: 2 });
      drift(g, t, W, camX, 24, 8, { color: '#cfe8ff', vx: -1.1, vy: 0.9, size: 2, par: 1.3 });
    }
  },

  forge: {
    name: 'Emberforge', rim: '#ff7a3a',
    build() {
      const rand = rng(31);
      const [s, sg] = skyLayer(['#12060c', '#2a0c12', '#54150f', '#a0340f', '#e8741c']);
      const [far, fg] = layer();
      ridge(fg, rand, '#2a0f16', 96, 90, 18, '#5c1c14');
      for (let x = 20; x < LW; x += 90 + rand() * 60) {
        for (let y = 60; y < 222; y += 2) rect(fg, y % 6 ? '#ff7a1c' : '#ffc23a', x + Math.sin(y / 13) * 3, y, 3 + Math.sin(y / 7) * 1, 2);
      }
      const [mid, mg] = layer();
      for (const x of [96, 236, 524, 664]) pillar(mg, x, 40, 26, 182, '#2c2030', '#4a3244', '#160e1a');
      // the cold furnace
      rect(mg, '#241824', 322, 92, 136, 130);
      rect(mg, '#46303a', 322, 92, 136, 6);
      for (let y = 104; y < 214; y += 13) for (let x = 326 + ((y / 13) % 2) * 9; x < 446; x += 19) rect(mg, '#352434', x, y, 16, 10);
      disc(mg, '#160a0e', 390, 186, 36); rect(mg, '#160a0e', 354, 186, 73, 36);
      disc(mg, '#7a1c0c', 390, 190, 27); rect(mg, '#7a1c0c', 363, 190, 55, 32);
      disc(mg, '#e8541a', 390, 200, 19); rect(mg, '#e8541a', 371, 200, 39, 22);
      roof(mg, 306, 64, 168, 24, '#1c121c', '#59303a', '#10080e');
      rect(mg, '#1a1018', 372, 20, 36, 46);
      for (let x = 0; x < LW; x += 9) { rect(mg, '#1a1220', x, 210, 6, 12); }
      rect(mg, '#3a2430', 0, 208, LW, 3);
      const [fl, f] = layer(LW, VIEW_H + EXTRA);
      floor(f, rand, { top: '#3c2a34', face: '#2e2029', line: '#190e16', lip: '#ff8a3a', wear: '#543844', tile: 36 });
      return { layers: [[s, 0.08], [far, 0.3], [mid, 0.65]], floor: fl };
    },
    back(g, t, camX, W) {
      const x = 390 - camX * 0.65;
      flame(g, x - 10, 220, t, 3, 1.6); flame(g, x + 11, 220, t * 1.1, 9, 1.4); flame(g, x, 218, t * 0.9, 5, 1.9);
      glow(g, x, 200, 90, '#ff5a1a', 0.3 + Math.sin(t / 7) * 0.04);
      for (const cx of [170, 604]) {
        const sx = cx - camX * 0.65, sway = Math.sin(t / 50 + cx) * 4;
        for (let i = Math.floor(edges.top / 7); i < 17; i++) {
          const k = i / 17;
          rect(g, i % 2 ? '#6a5a66' : '#3c3040', sx + sway * k * k - (i % 2 ? 1 : 3), i * 7, i % 2 ? 3 : 7, 8);
        }
      }
    },
    front(g, t, camX, W) {
      drift(g, t, W, camX, 40, 13, { color: '#ffb23a', vx: 0.15, vy: -0.6, sway: 10, size: 2 });
      drift(g, t, W, camX, 20, 14, { color: '#ff5a1f', vx: -0.2, vy: -0.9, sway: 16 });
    }
  },

  market: {
    name: 'Lantern Market', rim: '#ff9ad0',
    build() {
      const rand = rng(47);
      const [s, sg] = skyLayer(['#070818', '#10102e', '#23184a', '#4a2660', '#7a3a6a']);
      for (let i = 0; i < 70; i++) rect(sg, '#8890c8', rand() * LW, rand() * 90, 1, 1);
      const [far, fg] = layer();
      for (let x = 0; x < LW; x += 46 + rand() * 30) {
        const h = 60 + rand() * 80, w = 40 + rand() * 30;
        rect(fg, '#1a1538', x, 214 - h, w, h);
        roof(fg, x - 3, 214 - h - 12, w + 6, 12, '#120e28', '#3a2c60', '#0c0920');
        for (let y = 222 - h; y < 196; y += 14) for (let wx = x + 5; wx < x + w - 8; wx += 12) if (rand() < 0.4) rect(fg, rand() < 0.5 ? '#ffc45a' : '#e07a4a', wx, y, 5, 6);
      }
      const [mid, mg] = layer();
      for (let x = 0; x < LW; x += 130) {
        const awn = ['#b8324a', '#1f7a80', '#c8862a', '#5a3a90'][Math.floor(rand() * 4)];
        rect(mg, '#241830', x + 6, 130, 112, 92);
        rect(mg, '#3a2844', x + 6, 130, 112, 4);
        rect(mg, '#ffb45a', x + 22, 160, 76, 40);
        rect(mg, '#e8803a', x + 22, 184, 76, 16);
        for (let i = 0; i < 6; i++) rect(mg, '#4a2a2a', x + 26 + i * 12, 176 - (i % 3) * 5, 7, 24);
        for (let i = 0; i < 112; i += 8) { rect(mg, i % 16 ? awn : '#e8d8c0', x + 6 + i, 140, 8, 16); rect(mg, i % 16 ? awn : '#e8d8c0', x + 7 + i, 156, 6, 3); }
        rect(mg, '#160e20', x + 18, 200, 84, 8);
      }
      const [fl, f] = layer(LW, VIEW_H + EXTRA);
      floor(f, rand, { top: '#342c48', face: '#272138', line: '#1c172a', lip: '#c870a0', wear: '#4a4064', tile: 28 });
      return { layers: [[s, 0.08], [far, 0.3], [mid, 0.68]], floor: fl };
    },
    back(g, t, camX, W, excite) {
      for (let row = 0; row < 2; row++) {
        const y0 = 44 + row * 40, par = 0.45 + row * 0.2;
        for (let x = 20 + row * 31; x < LW; x += 62) {
          const sx = x - camX * par;
          if (sx < -30 || sx > W + 30) continue;
          const sag = Math.sin((x % 186) / 186 * Math.PI) * 14;
          const sway = Math.sin(t / 34 + x) * 2;
          rect(g, '#160e22', sx - 31, y0 + sag, 62, 1);
          const lx = sx + sway, ly = y0 + sag + 3;
          disc(g, '#c8323a', lx, ly + 6, 6); disc(g, '#ff7a4a', lx, ly + 6, 4); rect(g, '#ffd87a', lx - 1, ly + 3, 2, 7);
          rect(g, '#3a1420', lx - 4, ly - 1, 9, 2); rect(g, '#3a1420', lx - 4, ly + 12, 9, 2); rect(g, '#f0c14b', lx, ly + 14, 1, 4);
          glow(g, lx, ly + 6, 20, '#ff6a4a', 0.2);
        }
      }
      crowd(g, t, camX, W, 0.76, 216, '#171026', '#6a3a68', excite, 9);
    },
    front(g, t, camX, W) {
      drift(g, t, W, camX, 130, 17, { color: 'rgba(160,190,255,0.55)', vx: -1.2, vy: 6, len: 5 });
      for (let i = 0; i < 14; i++) {
        const p = (t + i * 11) % 36;
        const x = ((i * 97 + 31) % (W + 20)), y = FLOOR_Y - 8 + ((i * 13) % 34);
        if (p < 12) { rect(g, 'rgba(200,220,255,0.5)', x - p / 2, y, 1, 1); rect(g, 'rgba(200,220,255,0.5)', x + p / 2, y, 1, 1); }
      }
      for (let i = 0; i < 9; i++) {
        const sx = i * 90 + 40 - camX;
        rect(g, 'rgba(255,120,90,0.13)', sx + Math.sin(t / 13 + i) * 2, FLOOR_Y - 6, 7, 40);
      }
    }
  },

  bells: {
    name: 'Belfry of Nine', rim: '#ffe6a0',
    build() {
      const rand = rng(59);
      const [s, sg] = skyLayer(['#2f4f9a', '#5a86c8', '#9cc0e0', '#ffdcae', '#ffc08a']);
      disc(sg, '#fff2c8', 620, 150, 26);
      const [far, fg] = layer();
      ridge(fg, rand, '#8a86b8', 176, 60, 30, '#b8b0d8', '#f4ecff');
      clouds(fg, rand, '#ffe8da', '#e0b4c4', 198, 20, 22, 46);
      clouds(fg, rand, '#fff4ea', '#e8c4cc', 222, 12, 26, 40);
      const [mid, mg] = layer();
      // the belfry: nine bells, one frame short of a clapper
      for (const x of [110, 250, 516, 656]) pillar(mg, x, 58, 14, 164, '#7a3a2a', '#b05a36', '#4a2018');
      rect(mg, '#6a2e22', 96, 66, 588, 11); rect(mg, '#d8904a', 96, 66, 588, 2);
      roof(mg, 90, 30, 600, 30, '#2f5a5a', '#63a090', '#1f3f44');
      const bell = (x, y, r, cracked) => {
        rect(mg, '#3a2418', x - 1, 77, 2, y - 77);
        for (let i = 0; i < r * 2; i++) {
          const w = Math.round(r * 0.55 + Math.pow(i / (r * 2), 2) * r * 0.65);
          rect(mg, '#b07a2a', x - w, y + i, w * 2, 1);
          rect(mg, '#e8b84a', x - w + 2, y + i, Math.max(2, w * 0.45), 1);
          rect(mg, '#7a4e1c', x + w - 4, y + i, 4, 1);
        }
        rect(mg, '#7a4e1c', x - r * 1.25, y + r * 2, r * 2.5, 3);
        if (cracked) for (let i = 0; i < r * 2; i += 2) rect(mg, '#2a1408', x + ((i / 2) % 2 ? 2 : 0), y + i, 1, 2);
      };
      [[150, 92, 9], [184, 96, 11], [220, 92, 9], [300, 90, 13], [390, 92, 21, true], [480, 90, 13], [556, 92, 9], [592, 96, 11], [628, 92, 9]].forEach(([x, y, r, c]) => bell(x, y, r, c));
      rect(mg, '#5a2a20', 0, 196, LW, 5);
      for (let x = 4; x < LW; x += 18) rect(mg, '#6a3224', x, 200, 6, 22);
      const [fl, f] = layer(LW, VIEW_H + EXTRA);
      floor(f, rand, { top: '#a8683e', face: '#8a5232', line: '#6a3a26', lip: '#ffd28a', wear: '#c08450', tile: 30 });
      return { layers: [[s, 0.06], [far, 0.24], [mid, 0.66]], floor: fl };
    },
    back(g, t, camX, W) {
      const cols = ['#d8423a', '#f0c14b', '#3a9a68', '#3a6ac8', '#f4f0e8'];
      for (let x = 100; x < 690; x += 17) {
        const sx = x - camX * 0.66;
        if (sx < -20 || sx > W + 20) continue;
        const sag = Math.sin(((x - 96) % 147) / 147 * Math.PI) * 16;
        rect(g, '#3a2418', sx, 78 + sag, 17, 1);
        flag(g, sx + 3, 79 + sag, 11, 12, t, x, cols[(x / 17 | 0) % 5], cols[(x / 17 | 0) % 5]);
      }
      for (let i = 0; i < 5; i++) {
        const x = ((t * 0.3 + i * 190) % (W + 60)) - 30, y = 30 + (i % 3) * 14 + Math.sin(t / 30 + i) * 4, w = Math.sin(t / 8 + i) > 0 ? -1 : 1;
        rect(g, '#2a2444', x - 3, y + w, 3, 1); rect(g, '#2a2444', x, y, 1, 1); rect(g, '#2a2444', x + 1, y + w, 3, 1);
      }
    },
    front(g, t, camX, W) {
      drift(g, t, W, camX, 30, 19, { color: '#ffc4d4', vx: -0.6, vy: 0.35, sway: 18, size: 2 });
    }
  },

  shrine: {
    name: 'Drowned Shrine', rim: '#7affe0',
    build() {
      const rand = rng(71);
      const [s, sg] = skyLayer(['#040c1c', '#0a2038', '#10405a', '#1f6a78', '#56a8a0']);
      for (let i = 0; i < 110; i++) rect(sg, '#a0e0d8', rand() * LW, rand() * 100, 1, 1);
      disc(sg, '#d8fff0', 392, 84, 40); disc(sg, '#b0ead8', 380, 74, 9); disc(sg, '#b0ead8', 406, 96, 6); disc(sg, '#b0ead8', 408, 68, 4);
      const [far, fg] = layer();
      ridge(fg, rand, '#0c2c3c', 164, 40, 22, '#1c4a58');
      rect(fg, '#16506a', 0, 170, LW, 60);
      for (let y = 172; y < 222; y += 3) for (let i = 0; i < 30; i++) rect(fg, '#2a7a8c', rand() * LW, y, 4 + rand() * 18, 1);
      for (let y = 172; y < 218; y += 3) rect(fg, '#bff4e4', 392 - 26 + rand() * 20, y, 12 + rand() * 30, 1);
      const [mid, mg] = layer();
      const column = (x, top, broken) => {
        pillar(mg, x, top, 20, 222 - top, '#3c6470', '#5e8c90', '#20404c');
        if (broken) for (let i = 0; i < 20; i += 4) rect(mg, '#3c6470', x + i, top - (i * 7 % 11), 4, 12);
        for (let y = top + 10; y < 210; y += 17) rect(mg, '#20404c', x, y, 20, 1);
        rect(mg, '#2f8a68', x - 2, 196, 24, 6);
      };
      column(70, 96, true); column(176, 58, false); column(588, 58, false); column(694, 124, true);
      rect(mg, '#20404c', 160, 48, 60, 13); rect(mg, '#20404c', 570, 48, 60, 13);
      rect(mg, '#5e8c90', 160, 48, 60, 2); rect(mg, '#5e8c90', 570, 48, 60, 2);
      // a toppled idol's head
      disc(mg, '#31545e', 300, 222, 28); disc(mg, '#44707a', 296, 216, 22); rect(mg, '#20404c', 284, 208, 9, 3); rect(mg, '#20404c', 302, 208, 9, 3); rect(mg, '#20404c', 290, 226, 14, 2);
      const [fl, f] = layer(LW, VIEW_H + EXTRA);
      floor(f, rand, { top: '#2e5660', face: '#24464f', line: '#17333c', lip: '#8af4d0', wear: '#3f7078', tile: 56 });
      return { layers: [[s, 0.06], [far, 0.22], [mid, 0.66]], floor: fl };
    },
    back(g, t, camX, W) {
      for (let i = 0; i < 40; i++) {
        const x = ((i * 127) % LW) - camX * 0.22, y = 174 + ((i * 37) % 44);
        if (Math.sin(t / 24 + i) > 0.4) rect(g, '#9ff0dc', x, y, 6 + (i % 5), 1);
      }
      for (const x of [186, 598]) {
        const sx = x - camX * 0.66;
        flame(g, sx, 57 - 12, t, x, 0.8);
        glow(g, sx, 40, 30, '#4affc8', 0.25);
      }
    },
    front(g, t, camX, W) {
      g.save();
      g.globalAlpha = 0.14;
      for (let i = 0; i < 9; i++) {
        const x = ((i * 137 + t * 0.35) % (W + 160)) - 80;
        rect(g, '#bfffee', x - camX * 0.1, FLOOR_Y - 6 + (i % 3) * 11, 90, 5);
      }
      g.restore();
      drift(g, t, W, camX, 22, 29, { color: '#baffe8', vx: 0.12, vy: -0.22, sway: 12, size: 2 });
    }
  },

  throne: {
    name: 'Throne of Ash', rim: '#ff5a2a',
    build() {
      const rand = rng(83);
      const [s, sg] = skyLayer(['#05020a', '#1a0814', '#45101c', '#8a1f1c', '#2a0a12']);
      disc(sg, '#e8481c', 390, 92, 62); disc(sg, '#1a0610', 390, 92, 55); disc(sg, '#2a0a14', 390, 92, 47);
      for (let a = 0; a < 90; a++) {
        const r = 62 + rand() * 30, th = rand() * Math.PI * 2;
        rect(sg, '#ff8a3a', 390 + Math.cos(th) * r, 92 + Math.sin(th) * r, 1, 1);
      }
      clouds(sg, rand, '#2a0c18', '#4a1420', 46, 50, 12, 40);
      const [far, fg] = layer();
      ridge(fg, rand, '#1a0a14', 150, 84, 14, '#4a1620');
      const [mid, mg] = layer();
      // the throne
      for (let i = 0; i < 9; i++) {
        const x = 330 + i * 15, h = 60 + (4 - Math.abs(4 - i)) * 22 + (i % 2) * 10;
        for (let y = 0; y < h; y++) rect(mg, '#17101c', x + (y < 22 ? (22 - y) / 4 : 0), 200 - h + y, 12 - (y < 22 ? (22 - y) / 2 : 0), 1);
        rect(mg, '#3c2438', x + 2, 205 - h, 2, h);
      }
      rect(mg, '#24161f', 342, 150, 96, 62); rect(mg, '#7a1826', 356, 126, 68, 60); rect(mg, '#c8952e', 356, 126, 68, 3); rect(mg, '#3a1018', 364, 166, 52, 24);
      for (const [x, w] of [[322, 136], [306, 168], [290, 200]].map((v) => v)) { const y = 200 + (w - 136) / 5.5; rect(mg, '#2c1c28', x, y, w, 8); rect(mg, '#54303c', x, y, w, 2); }
      for (const x of [70, 190, 566, 690]) {
        pillar(mg, x, 74, 18, 148, '#201520', '#3a2434', '#100a12');
        for (let y = 92; y < 200; y += 22) rect(mg, '#e8561c', x + 7, y, 3, 7);
      }
      const [fl, f] = layer(LW, VIEW_H + EXTRA);
      floor(f, rand, { top: '#2a1c26', face: '#20141e', line: '#120a12', lip: '#ff6a2a', wear: '#3a2632', tile: 52 });
      for (let i = 0; i < 16; i++) {
        let x = rand() * LW, y = FLOOR_Y - 8 + rand() * 30;
        for (let k = 0; k < 14; k++) { rect(f, '#ff6a1c', x, y, 3, 1); x += rand() * 5 - 1; y += rand() * 3 - 1.5; }
      }
      return { layers: [[s, 0.05], [far, 0.25], [mid, 0.66]], floor: fl };
    },
    back(g, t, camX, W) {
      for (let i = 0; i < 7; i++) {
        const x = i * 122 + 40 - camX * 0.4, y = 60 + (i % 3) * 30 + Math.sin(t / 48 + i * 2) * 6, s = 6 + (i % 4) * 4;
        rect(g, '#140810', x - s, y, s * 2, s * 0.6); rect(g, '#140810', x - s * 0.6, y + s * 0.6, s * 1.2, s * 0.4); rect(g, '#7a2418', x - s, y, s * 2, 1);
      }
      glow(g, 390 - camX * 0.66, 92, 100, '#ff4a1a', 0.18 + Math.sin(t / 23) * 0.05);
    },
    front(g, t, camX, W) {
      drift(g, t, W, camX, 70, 37, { color: '#8a7a84', vx: -0.35, vy: 0.45, sway: 9, size: 2 });
      drift(g, t, W, camX, 26, 41, { color: '#ff7a2a', vx: 0.3, vy: -0.7, sway: 14, size: 2 });
    }
  }
};

export const STAGE_IDS = Object.keys(STAGES);
export const stageName = (id) => STAGES[id].name;
export const stageRim = (id) => STAGES[id].rim;

const built = new Map();
export function drawStage(g, id, camX, W, t, excite = 0) {
  const stage = STAGES[id] || STAGES.keep;
  let art = built.get(id);
  if (!art) built.set(id, (art = stage.build()));
  // Wide screens can show past the painted width; centre what there is.
  const over = Math.max(0, W - LW);
  const cam = Math.round(camX);
  // The sky is the taller layer: its extra part hangs above the field.
  for (const [canvas, par] of art.layers) g.drawImage(canvas, Math.round(-cam * par + over / 2), VIEW_H - canvas.height);
  stage.back(g, t, cam, W, excite);
  g.drawImage(art.floor, -cam, 0);
  return () => stage.front(g, t, cam, W, excite);
}

// A small picture of a stage for the menus.
const thumbs = new Map();
export function stageThumb(id, w = 96, h = 54) {
  let c = thumbs.get(id);
  if (c) return c;
  const [full, g] = layer(480, VIEW_H);
  drawStage(g, id, 150, 480, 40)();
  [c] = layer(w, h);
  const cg = c.getContext('2d');
  cg.imageSmoothingEnabled = true;
  cg.drawImage(full, 0, 0, w, h);
  thumbs.set(id, c);
  return c;
}
