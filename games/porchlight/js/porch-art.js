// All the art: an isometric "diorama" drawn with plain Canvas 2D.
import { poseAt, skeleton } from './porch-anim.js';

export const TW = 32;   // half tile width
export const TH = 16;   // half tile height
const INK = 'rgba(52,32,28,0.78)';

export const iso = (x, y, z = 0) => [(x - y) * TW, (x + y) * TH - z];
export const unIso = (sx, sy) => ({ x: (sx / TW + sy / TH) / 2, y: (sy / TH - sx / TW) / 2 });

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = v => Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
  return '#' + ((1 << 24) | (f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).slice(1);
}

const hash = (x, y) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/* ── primitives ──────────────────────────────────────────────────────── */
function poly(c, pts, fill, stroke = INK, lw = 1.1) {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.lineJoin = 'round'; c.stroke(); }
}

function box(c, x, y, z, w, d, h, color, o = {}) {
  const top = o.top || shade(color, 0.14);
  const stroke = o.stroke === undefined ? INK : o.stroke;
  poly(c, [iso(x, y + d, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x, y + d, z + h)], o.left || shade(color, -0.08), stroke);
  poly(c, [iso(x + w, y, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x + w, y, z + h)], o.right || shade(color, -0.24), stroke);
  poly(c, [iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x, y + d, z + h)], top, stroke);
}

const flat = (c, x, y, w, d, z, fill, stroke = null) =>
  poly(c, [iso(x, y, z), iso(x + w, y, z), iso(x + w, y + d, z), iso(x, y + d, z)], fill, stroke);

/* A rectangle standing on the +y ("front-left") face. u runs along x. */
const faceY = (c, x0, x1, y, z0, z1, fill, stroke = INK) =>
  poly(c, [iso(x0, y, z0), iso(x1, y, z0), iso(x1, y, z1), iso(x0, y, z1)], fill, stroke, 1);
const faceX = (c, y0, y1, x, z0, z1, fill, stroke = INK) =>
  poly(c, [iso(x, y0, z0), iso(x, y1, z0), iso(x, y1, z1), iso(x, y0, z1)], fill, stroke, 1);

function circle(c, sx, sy, r, fill, stroke = INK, lw = 1.2) {
  c.beginPath();
  c.arc(sx, sy, r, 0, Math.PI * 2);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}

function ellipse(c, sx, sy, rx, ry, fill, stroke = null) {
  c.beginPath();
  c.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1.1; c.stroke(); }
}

function line(c, a, b, color = INK, lw = 2) {
  c.beginPath();
  c.moveTo(a[0], a[1]);
  c.lineTo(b[0], b[1]);
  c.strokeStyle = color;
  c.lineWidth = lw;
  c.lineCap = 'round';
  c.stroke();
}

const shadow = (c, x, y, rx) => {
  const [sx, sy] = iso(x, y);
  ellipse(c, sx, sy, rx, rx * 0.5, 'rgba(40,30,20,0.18)');
};

function flame(c, sx, sy, s, t, seed) {
  for (let i = 0; i < 3; i++) {
    const w = (7 - i * 2) * s, h = (18 - i * 4) * s * (0.85 + 0.2 * Math.sin(t * 11 + i * 2 + seed));
    c.beginPath();
    c.moveTo(sx - w, sy);
    c.quadraticCurveTo(sx - w, sy - h * 0.5, sx + Math.sin(t * 7 + i + seed) * 2 * s, sy - h);
    c.quadraticCurveTo(sx + w, sy - h * 0.5, sx + w, sy);
    c.closePath();
    c.fillStyle = ['#ff6b2c', '#ffa62b', '#ffe45c'][i];
    c.fill();
  }
}

/* ── ground ──────────────────────────────────────────────────────────── */
export function drawFloor(c, map, floor, visible) {
  const { w, h, palette } = map;
  // Diorama edge below the two near sides of the map.
  const depth = 20;
  for (let i = 0; i < w; i++) {
    const water = floor[h - 1][i] === 'water' || floor[h - 1][i] === 'dock';
    poly(c, [iso(i, h), iso(i + 1, h), iso(i + 1, h, -depth), iso(i, h, -depth)], water ? '#2f7fb2' : '#a9764a', null);
  }
  for (let j = 0; j < h; j++) {
    const water = floor[j][w - 1] === 'water';
    poly(c, [iso(w, j), iso(w, j + 1), iso(w, j + 1, -depth), iso(w, j, -depth)], water ? '#27709f' : '#8c5f3a', null);
  }
  line(c, iso(0, h, -depth), iso(w, h, -depth), INK, 1.5);
  line(c, iso(w, h, -depth), iso(w, 0, -depth), INK, 1.5);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (visible && !visible(x, y)) continue;
      const k = floor[y][x];
      const r = hash(x, y);
      const tile = col => flat(c, x, y, 1, 1, 0, col, col);
      if (k === 'ground' || k === 'grass' || k === 'lawn') {
        const base = k === 'grass' ? '#93cf6a' : k === 'lawn' ? '#a3db73' : palette.ground;
        tile((x + y) % 2 ? base : shade(base, -0.035));
        const sand = palette.ground.startsWith('#f') && k === 'ground';
        if (r > 0.55) {
          const [sx, sy] = iso(x + 0.25 + hash(y, x) * 0.5, y + 0.25 + hash(x + 3, y) * 0.5);
          if (sand) { circle(c, sx, sy, 1.3, 'rgba(150,110,50,0.35)', null); circle(c, sx + 7, sy + 2, 1, 'rgba(150,110,50,0.3)', null); }
          else {
            line(c, [sx - 3, sy - 3], [sx - 1, sy + 1], 'rgba(40,90,30,0.35)', 1.2);
            line(c, [sx + 2, sy - 4], [sx + 1, sy + 1], 'rgba(40,90,30,0.35)', 1.2);
          }
        }
      } else if (k === 'water') {
        tile((x + y) % 2 ? '#57b6e4' : '#52ade0');
      } else if (k === 'path') {
        tile('#e7d3ac');
        const [sx, sy] = iso(x + 0.35, y + 0.45);
        ellipse(c, sx, sy, 7, 3.5, '#d6bd8e');
        const [tx, ty] = iso(x + 0.7, y + 0.7);
        ellipse(c, tx, ty, 5, 2.5, '#d6bd8e');
      } else if (k === 'pave') {
        flat(c, x, y, 1, 1, 0, '#d9d6cf', 'rgba(0,0,0,0.12)');
      } else if (k === 'road') {
        tile('#6d6f7a');
        if (y % 2 === 0 && x % 2 === 0) flat(c, x + 0.1, y + 0.95, 0.8, 0.1, 0, '#ffe58a');
      } else if (k === 'wood' || k === 'plank') {
        const base = k === 'wood' ? '#d29a63' : '#e0b07a';
        const col = map.id === 'pine' ? '#b07a4c' : base;
        tile(col);
        for (let i = 1; i < 3; i++) line(c, iso(x, y + i / 3), iso(x + 1, y + i / 3), shade(col, -0.16), 1);
        const off = (y % 2) * 0.5 + 0.25;
        line(c, iso(x + off, y), iso(x + off, y + 1 / 3), shade(col, -0.16), 1);
      } else if (k === 'dock') {
        flat(c, x, y, 1, 1, 0, '#bd8a5a', INK);
        for (let i = 1; i < 4; i++) line(c, iso(x, y + i / 4), iso(x + 1, y + i / 4), 'rgba(70,40,20,0.45)', 1.2);
      } else if (k === 'tile') {
        flat(c, x, y, 1, 1, 0, '#d8f0f2', '#a9d5da');
        line(c, iso(x + 0.5, y), iso(x + 0.5, y + 1), '#a9d5da', 1);
        line(c, iso(x, y + 0.5), iso(x + 1, y + 0.5), '#a9d5da', 1);
      } else if (k === 'check') {
        for (let i = 0; i < 2; i++) {
          for (let j = 0; j < 2; j++) flat(c, x + i / 2, y + j / 2, 0.5, 0.5, 0, (i + j) % 2 ? '#fff6e6' : '#f2b7a0');
        }
      } else if (k === 'dirt') {
        tile((x + y) % 2 ? '#c29a6b' : '#bd9466');
        if (r > 0.4) { const [sx, sy] = iso(x + r * 0.7, y + 0.3 + hash(y, x) * 0.4); ellipse(c, sx, sy, 2.5, 1.5, '#a47c50'); }
      } else if (k === 'soil') {
        tile('#9a7048');
      }
    }
  }
}

export function drawWater(c, map, floor, t, visible) {
  c.lineCap = 'round';
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      if (floor[y][x] !== 'water' || (visible && !visible(x, y))) continue;
      const r = hash(x, y);
      if (r < 0.62) continue;
      const a = 0.25 + 0.25 * Math.sin(t * 1.7 + r * 30);
      const [sx, sy] = iso(x + 0.5, y + 0.5);
      line(c, [sx - 8 + Math.sin(t + r * 9) * 3, sy], [sx + 6 + Math.sin(t + r * 9) * 3, sy], 'rgba(255,255,255,' + a.toFixed(3) + ')', 1.8);
    }
  }
}

/* ── walls ───────────────────────────────────────────────────────────── */
const WALL_H = { back: 62, mid: 24, front: 9 };
export function drawWall(c, seg, map, night) {
  const p = map.palette;
  const h = WALL_H[seg.kind];
  if (seg.dir === 'h') {
    box(c, seg.x, seg.y - 0.07, 0, 1, 0.14, h, p.wall, { top: shade(p.wall, -0.3), left: seg.kind === 'front' ? shade(p.wall, -0.1) : p.wall, stroke: null });
    line(c, iso(seg.x, seg.y + 0.07, h), iso(seg.x + 1, seg.y + 0.07, h), INK, 1.1);
    line(c, iso(seg.x, seg.y - 0.07, h), iso(seg.x + 1, seg.y - 0.07, h), INK, 1.1);
    line(c, iso(seg.x, seg.y + 0.07, 0), iso(seg.x + 1, seg.y + 0.07, 0), INK, 1.1);
    if (seg.kind === 'back') {
      faceY(c, seg.x, seg.x + 1, seg.y + 0.07, 0, 7, shade(p.wall, -0.25), null);
      if (seg.win) window_(c, 'y', seg.x + 0.18, seg.x + 0.82, seg.y + 0.072, night);
    }
  } else {
    box(c, seg.x - 0.07, seg.y, 0, 0.14, 1, h, p.wall, { top: shade(p.wall, -0.3), right: seg.kind === 'front' ? shade(p.wall, -0.18) : p.wallSide, stroke: null });
    line(c, iso(seg.x + 0.07, seg.y, h), iso(seg.x + 0.07, seg.y + 1, h), INK, 1.1);
    line(c, iso(seg.x - 0.07, seg.y, h), iso(seg.x - 0.07, seg.y + 1, h), INK, 1.1);
    line(c, iso(seg.x + 0.07, seg.y, 0), iso(seg.x + 0.07, seg.y + 1, 0), INK, 1.1);
    if (seg.kind === 'back') {
      faceX(c, seg.y, seg.y + 1, seg.x + 0.07, 0, 7, shade(p.wallSide, -0.2), null);
      if (seg.win) window_(c, 'x', seg.y + 0.18, seg.y + 0.82, seg.x + 0.072, night);
    }
  }
}

function window_(c, axis, a, b, at, night) {
  const glass = night > 0.35 ? '#ffd96b' : '#aee3ff';
  const f = axis === 'y' ? (u0, u1, z0, z1, col, s) => faceY(c, u0, u1, at, z0, z1, col, s)
    : (u0, u1, z0, z1, col, s) => faceX(c, u0, u1, at, z0, z1, col, s);
  f(a, b, 24, 48, '#fff', INK);
  f(a + 0.05, b - 0.05, 27, 45, glass, null);
  const m = (a + b) / 2;
  f(m - 0.02, m + 0.02, 27, 45, '#fff', null);
  f(a + 0.05, b - 0.05, 35, 37, '#fff', null);
}

/* ── furniture and scenery ───────────────────────────────────────────── */
const DRAW = {
  bed(c, o, v) {
    const { x, y } = o;
    box(c, x + 0.06, y + 0.04, 0, 1.88, 0.16, 34, '#a9653c');
    box(c, x + 0.06, y + 0.18, 0, 1.88, 1.74, 9, '#b9774a');
    box(c, x + 0.12, y + 0.22, 9, 1.76, 1.64, 7, '#fdf7ee');
    box(c, x + 0.24, y + 0.3, 16, 0.66, 0.42, 5, '#ffffff');
    box(c, x + 1.1, y + 0.3, 16, 0.66, 0.42, 5, '#ffffff');
    if (v.part === 'base') return;
    this.bedCover(c, o, v);
  },
  bedCover(c, o, v) {
    const col = ({ maple: '#5fa8d3', harbor: '#f08a7e', pine: '#6f9e6b' })[v.map.id];
    const lift = v.inUse ? 7 : 3;
    box(c, o.x + 0.1, o.y + 0.82, 16, 1.8, 1.08, lift, col);
    box(c, o.x + 0.1, o.y + 0.82, 16 + lift, 1.8, 0.2, 1.5, '#ffffff', { stroke: null });
  },
  sofa(c, o, v) {
    const { x, y } = o;
    if (v.part !== 'front') {
      box(c, x + 0.04, y + 0.08, 0, 1.92, 0.86, 10, '#4f8a8b');
      box(c, x + 0.24, y + 0.1, 10, 0.75, 0.64, 4, '#62a6a5');
      box(c, x + 1.01, y + 0.1, 10, 0.75, 0.64, 4, '#62a6a5');
      box(c, x + 0.02, y + 0.08, 0, 0.22, 0.86, 21, '#457c7d');
    }
    if (v.part !== 'base') {
      box(c, x + 0.24, y + 0.72, 6, 1.54, 0.22, 20, '#4f8a8b');
      box(c, x + 1.76, y + 0.08, 0, 0.22, 0.86, 21, '#457c7d');
    }
  },
  tv(c, o, v) {
    const { x, y } = o;
    box(c, x + 0.1, y + 0.2, 0, 1.8, 0.6, 14, '#8a5a3b');
    faceY(c, x + 0.25, x + 0.9, y + 0.8, 3, 11, '#6d452c');
    faceY(c, x + 1.1, x + 1.75, y + 0.8, 3, 11, '#6d452c');
    box(c, x + 0.2, y + 0.3, 14, 1.6, 0.16, 32, '#2b2b33');
    const on = v.inUse;
    const cols = ['#ff8fa3', '#8ad7ff', '#ffe066', '#9be08a'];
    faceY(c, x + 0.3, x + 1.7, y + 0.462, 18, 42, on ? cols[Math.floor(v.t * 2.4) % 4] : '#4a5568', null);
    if (on) faceY(c, x + 0.5 + (v.t % 1) * 0.6, x + 0.8 + (v.t % 1) * 0.6, y + 0.464, 24, 36, '#fff', null);
    else line(c, iso(x + 0.45, y + 0.47, 38), iso(x + 0.8, y + 0.47, 38), 'rgba(255,255,255,0.35)', 2);
  },
  wardrobe(c, o) {
    const { x, y } = o;
    box(c, x + 0.1, y + 0.08, 0, 0.8, 0.45, 52, '#a9653c');
    faceY(c, x + 0.22, x + 0.78, y + 0.531, 8, 46, '#bfe6f5');
    line(c, iso(x + 0.3, y + 0.54, 26), iso(x + 0.52, y + 0.54, 42), '#fff', 2.4);
  },
  lamp(c, o, v) {
    const { x, y } = o;
    const [bx, by] = iso(x + 0.5, y + 0.5);
    ellipse(c, bx, by, 9, 4.5, '#5b4636', INK);
    line(c, [bx, by], [bx, by - 34], '#5b4636', 3);
    poly(c, [[bx - 12, by - 30], [bx + 12, by - 30], [bx + 7, by - 46], [bx - 7, by - 46]], v.night > 0.3 ? '#ffe58a' : '#ffd1a1');
  },
  shower(c, o, v) {
    const { x, y } = o;
    if (v.part !== 'front') {
      box(c, x + 0.08, y + 0.08, 0, 0.84, 0.84, 4, '#cfe9ee');
      faceY(c, x + 0.08, x + 0.92, y + 0.08, 4, 56, 'rgba(160,215,235,0.5)');
      faceX(c, y + 0.08, y + 0.92, x + 0.08, 4, 56, 'rgba(140,200,225,0.5)');
      line(c, iso(x + 0.15, y + 0.5, 4), iso(x + 0.15, y + 0.5, 50), '#8a99a6', 2.5);
      const [hx, hy] = iso(x + 0.32, y + 0.5, 50);
      line(c, iso(x + 0.15, y + 0.5, 50), [hx, hy], '#8a99a6', 2.5);
      ellipse(c, hx, hy, 5, 2.5, '#8a99a6', INK);
      if (v.inUse) {
        for (let i = 0; i < 7; i++) {
          const p = (v.t * 1.6 + i / 7) % 1;
          line(c, [hx - 6 + (i % 4) * 4, hy + p * 36], [hx - 6 + (i % 4) * 4, hy + p * 36 + 5], '#4fb8e8', 1.6);
        }
      }
    }
    if (v.part !== 'base') {
      faceY(c, x + 0.08, x + 0.92, y + 0.92, 4, 26, 'rgba(190,232,245,0.45)');
      line(c, iso(x + 0.92, y + 0.08, 56), iso(x + 0.92, y + 0.08, 4), '#8a99a6', 2);
      line(c, iso(x + 0.08, y + 0.92, 56), iso(x + 0.08, y + 0.92, 4), '#8a99a6', 2);
    }
  },
  bathtub(c, o, v) {
    const { x, y } = o;
    if (v.part !== 'front') {
      box(c, x + 0.1, y + 0.12, 0, 1.8, 0.14, 20, '#ffffff');
      box(c, x + 0.1, y + 0.26, 0, 0.14, 0.6, 20, '#ffffff');
      flat(c, x + 0.24, y + 0.26, 1.52, 0.6, 13, '#8fd3f0');
    }
    if (v.part !== 'base') {
      box(c, x + 1.76, y + 0.26, 0, 0.14, 0.6, 20, '#ffffff');
      box(c, x + 0.1, y + 0.74, 0, 1.8, 0.14, 20, '#ffffff');
      if (v.inUse) {
        for (let i = 0; i < 8; i++) {
          const [bx, by] = iso(x + 0.35 + (i % 4) * 0.36, y + 0.55 + (i > 3 ? 0.18 : 0), 19 + Math.sin(v.t * 3 + i) * 1.5);
          circle(c, bx, by, 4 + (i % 3), '#fff', 'rgba(60,120,160,0.5)', 1);
        }
      }
    }
  },
  sink(c, o) {
    const { x, y } = o;
    box(c, x + 0.16, y + 0.1, 0, 0.68, 0.5, 24, '#9ed0d6');
    box(c, x + 0.2, y + 0.14, 24, 0.6, 0.42, 4, '#ffffff');
    line(c, iso(x + 0.5, y + 0.18, 28), iso(x + 0.5, y + 0.18, 36), '#8a99a6', 2.5);
    line(c, iso(x + 0.5, y + 0.18, 36), iso(x + 0.5, y + 0.34, 35), '#8a99a6', 2.5);
    faceY(c, x + 0.3, x + 0.7, y + 0.62, 40, 58, '#d9f2fb');
  },
  toilet(c, o) {
    const { x, y } = o;
    box(c, x + 0.25, y + 0.1, 0, 0.5, 0.22, 26, '#ffffff');
    box(c, x + 0.25, y + 0.32, 0, 0.5, 0.45, 12, '#f4f7f8');
  },
  fridge(c, o) {
    const { x, y } = o;
    box(c, x + 0.08, y + 0.08, 0, 0.84, 0.7, 54, '#eef3f6');
    line(c, iso(x + 0.08, y + 0.79, 34), iso(x + 0.92, y + 0.79, 34), INK, 1.2);
    line(c, iso(x + 0.8, y + 0.8, 40), iso(x + 0.8, y + 0.8, 50), '#7b8794', 2.5);
    line(c, iso(x + 0.8, y + 0.8, 18), iso(x + 0.8, y + 0.8, 30), '#7b8794', 2.5);
    faceY(c, x + 0.22, x + 0.42, y + 0.782, 40, 48, '#ffd23f', null);
    faceY(c, x + 0.5, x + 0.62, y + 0.782, 22, 27, '#ff6b6b', null);
  },
  stove(c, o, v) {
    const { x, y } = o;
    box(c, x + 0.06, y + 0.08, 0, 0.88, 0.74, 28, '#dfe3e8', { top: '#40424c' });
    faceY(c, x + 0.18, x + 0.82, y + 0.821, 5, 18, v.inUse ? '#ffb347' : '#565a66');
    for (const [dx, dy] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.62], [0.7, 0.62]]) {
      const [sx, sy] = iso(x + dx, y + dy, 28);
      ellipse(c, sx, sy, 7, 3.5, v.inUse && dx < 0.5 ? '#ff7b39' : '#22232a');
    }
    if (v.inUse) {
      const [px, py] = iso(x + 0.7, y + 0.46, 28);
      box(c, x + 0.54, y + 0.3, 28, 0.34, 0.34, 9, '#c0392b');
      for (let i = 0; i < 3; i++) {
        const p = (v.t * 0.8 + i / 3) % 1;
        circle(c, px + Math.sin(p * 6 + i) * 4, py - 12 - p * 24, 3 + p * 4, 'rgba(255,255,255,' + (0.6 * (1 - p)).toFixed(2) + ')', null);
      }
    }
  },
  counter(c, o) {
    const { x, y } = o;
    box(c, x + 0.02, y + 0.08, 0, 0.96, 0.7, 26, '#f4d6a0');
    box(c, x, y + 0.06, 26, 1, 0.76, 3, '#8a5a3b');
    faceY(c, x + 0.2, x + 0.8, y + 0.782, 5, 20, '#e8c488');
    const [sx, sy] = iso(x + 0.5, y + 0.42, 29);
    if ((o.x % 2) === 0) { ellipse(c, sx, sy - 2, 10, 5, '#eee', INK); circle(c, sx - 4, sy - 6, 3.5, '#ff6b6b'); circle(c, sx + 3, sy - 6, 3.5, '#ffd23f'); }
    else { box(c, x + 0.3, y + 0.2, 29, 0.24, 0.24, 12, '#5fa8d3'); }
  },
  table(c, o, v) {
    const { x, y } = o;
    const wood = '#c5824e';
    for (const [dx, dy] of [[0.15, 0.15], [1.75, 0.15], [0.15, 0.75], [1.75, 0.75]]) box(c, x + dx, y + dy, 0, 0.1, 0.1, 20, shade(wood, -0.2), { stroke: null });
    box(c, x + 0.06, y + 0.06, 20, 1.88, 0.88, 5, wood);
    if (v.party) cake(c, x + 1, y + 0.5, 25, v.t);
    else {
      const [sx, sy] = iso(x + 0.55, y + 0.5, 25);
      ellipse(c, sx, sy, 8, 4, '#fff', INK);
      const [tx, ty] = iso(x + 1.45, y + 0.5, 25);
      ellipse(c, tx, ty, 8, 4, '#fff', INK);
    }
  },
  chair(c, o) {
    const { x, y } = o;
    box(c, x + 0.3, y + 0.3, 0, 0.4, 0.4, 12, '#a9653c');
    box(c, x + 0.3, y + 0.3, 12, 0.08, 0.4, 14, '#b9774a');
  },
  bookshelf(c, o) {
    const { x, y } = o;
    box(c, x + 0.08, y + 0.08, 0, 0.44, 1.84, 52, '#8a5a3b');
    const cols = ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#b197fc', '#ffa94d'];
    for (let shelf = 0; shelf < 3; shelf++) {
      const z = 6 + shelf * 15;
      faceX(c, y + 0.18, y + 1.82, x + 0.521, z, z + 12, '#5e3b26', null);
      for (let i = 0; i < 9; i++) {
        faceX(c, y + 0.22 + i * 0.17, y + 0.34 + i * 0.17, x + 0.523, z, z + 7 + hash(i, shelf) * 5, cols[(i + shelf * 2) % 6], null);
      }
    }
  },
  desk(c, o, v) {
    const { x, y } = o;
    box(c, x + 0.1, y + 0.15, 0, 0.14, 0.6, 22, '#8a5a3b');
    box(c, x + 1.76, y + 0.15, 0, 0.14, 0.6, 22, '#8a5a3b');
    box(c, x + 0.04, y + 0.1, 22, 1.92, 0.72, 4, '#c5824e');
    box(c, x + 0.55, y + 0.2, 26, 0.9, 0.1, 22, '#2b2b33');
    faceY(c, x + 0.6, x + 1.4, y + 0.301, 29, 45, v.inUse ? (Math.floor(v.t * 3) % 2 ? '#8ad7ff' : '#a5e2ff') : '#4a5568', null);
    box(c, x + 0.7, y + 0.5, 26, 0.6, 0.2, 1.5, '#e5e7eb');
    box(c, x + 1.6, y + 0.3, 26, 0.16, 0.16, 9, '#ff6b6b');
  },
  record(c, o, v) {
    const { x, y } = o;
    box(c, x + 0.15, y + 0.15, 0, 0.7, 0.7, 20, '#8a5a3b');
    box(c, x + 0.15, y + 0.15, 20, 0.7, 0.7, 6, '#f2c94c');
    const [sx, sy] = iso(x + 0.48, y + 0.5, 26);
    ellipse(c, sx, sy, 15, 7.5, '#222', INK);
    ellipse(c, sx, sy, 5, 2.5, '#ff6b6b');
    const a = v.inUse ? v.t * 5 : 0.8;
    line(c, [sx, sy], [sx + Math.cos(a) * 12, sy + Math.sin(a) * 6], '#777', 1.5);
  },
  radio(c, o, v) {
    const { x, y } = o;
    box(c, x + 0.2, y + 0.2, 0, 0.6, 0.6, 16, '#a9653c');
    box(c, x + 0.22, y + 0.3, 16, 0.56, 0.3, 17, '#e2604f');
    faceY(c, x + 0.3, x + 0.52, y + 0.601, 20, 29, '#f5e9d0');
    const [kx, ky] = iso(x + 0.66, y + 0.6, 24);
    circle(c, kx, ky, 3, '#f5e9d0');
    line(c, iso(x + 0.7, y + 0.4, 33), iso(x + 0.95, y + 0.3, 52), '#666', 1.6);
    if (v.inUse) notes(c, iso(x + 0.5, y + 0.5, 40), v.t);
  },
  box(c, o) {
    const { x, y } = o;
    box(c, x + 0.14, y + 0.14, 0, 0.72, 0.72, 22, '#d4a15f');
    flat(c, x + 0.44, y + 0.14, 0.12, 0.72, 22.3, '#f0ddb0');
    faceY(c, x + 0.44, x + 0.56, y + 0.861, 12, 22, '#f0ddb0', null);
    poly(c, [iso(x + 0.14, y + 0.14, 22), iso(x + 0.14, y + 0.86, 22), iso(x - 0.08, y + 0.86, 31), iso(x - 0.08, y + 0.14, 31)], '#c18f50');
  },
  plant(c, o) {
    const { x, y } = o;
    box(c, x + 0.3, y + 0.3, 0, 0.4, 0.4, 13, '#d9704c');
    const [sx, sy] = iso(x + 0.5, y + 0.5, 13);
    for (const [dx, dy, r] of [[-8, -6, 8], [8, -7, 8], [0, -15, 10], [-4, -2, 7], [5, -1, 7]]) circle(c, sx + dx, sy + dy, r, '#4caf6a');
  },
  rug(c, o) {
    flat(c, o.x + 0.05, o.y + 0.05, o.w - 0.1, o.d - 0.1, 0.5, o.color || '#f08a7e', INK);
    flat(c, o.x + 0.28, o.y + 0.28, o.w - 0.56, o.d - 0.56, 0.6, shade(o.color || '#f08a7e', 0.35));
    flat(c, o.x + 0.55, o.y + 0.55, o.w - 1.1, o.d - 1.1, 0.7, o.color || '#f08a7e');
  },
  mailbox(c, o, v) {
    const { x, y } = o;
    line(c, iso(x + 0.5, y + 0.5), iso(x + 0.5, y + 0.5, 22), '#7a5236', 4);
    box(c, x + 0.3, y + 0.32, 22, 0.4, 0.36, 13, '#3f7fd8');
    const up = v.used ? 0 : 1;
    line(c, iso(x + 0.72, y + 0.5, 28), iso(x + 0.72, y + 0.5, 28 + up * 13), '#e8413c', 2.5);
    if (up) faceX(c, y + 0.3, y + 0.5, x + 0.72, 36, 42, '#e8413c');
  },
  busstop(c, o) {
    const { x, y } = o;
    line(c, iso(x + 0.15, y + 0.2), iso(x + 0.15, y + 0.2, 50), '#55606e', 3);
    line(c, iso(x + 1.85, y + 0.2), iso(x + 1.85, y + 0.2, 50), '#55606e', 3);
    faceY(c, x + 0.15, x + 1.85, y + 0.2, 16, 46, 'rgba(170,220,240,0.6)');
    box(c, x + 0.02, y + 0.06, 50, 1.96, 0.7, 6, '#ff8a4c');
    line(c, iso(x + 1.9, y + 0.85), iso(x + 1.9, y + 0.85, 40), '#55606e', 3);
    const [sx, sy] = iso(x + 1.9, y + 0.85, 46);
    circle(c, sx, sy, 10, '#ffe14d');
    label(c, 'BUS', sx, sy + 3.5, 9);
  },
  bench(c, o) {
    const { x, y } = o;
    box(c, x + 0.16, y + 0.3, 0, 0.14, 0.45, 9, '#55606e');
    box(c, x + 1.7, y + 0.3, 0, 0.14, 0.45, 9, '#55606e');
    box(c, x + 0.08, y + 0.18, 14, 1.84, 0.1, 12, '#c5824e');
    box(c, x + 0.08, y + 0.28, 8, 1.84, 0.52, 4, '#d9955c');
  },
  picnic(c, o, v) {
    const { x, y } = o;
    box(c, x + 0.1, y - 0.02, 8, 1.8, 0.2, 4, '#b9774a');
    box(c, x + 0.3, y + 0.3, 0, 0.12, 0.4, 20, '#8a5a3b');
    box(c, x + 1.58, y + 0.3, 0, 0.12, 0.4, 20, '#8a5a3b');
    box(c, x + 0.08, y + 0.22, 20, 1.84, 0.56, 4, '#d9955c');
    flat(c, x + 0.55, y + 0.22, 0.9, 0.56, 24.5, '#e8605a');
    box(c, x + 0.1, y + 0.82, 8, 1.8, 0.2, 4, '#b9774a');
    if (v.party) cake(c, x + 1, y + 0.5, 25, v.t);
  },
  tree(c, o, v) {
    const { x, y } = o;
    const r = hash(o.x, o.y);
    shadow(c, x + 0.5, y + 0.5, 22);
    const [bx, by] = iso(x + 0.5, y + 0.5);
    line(c, [bx, by], [bx, by - 30], '#7a5236', 7);
    const sway = Math.sin(v.t * 0.9 + r * 7) * 1.4;
    const col = r > 0.66 ? '#69b85a' : r > 0.33 ? '#56a85c' : '#7cc265';
    for (const [dx, dy, rad] of [[-13, -36, 14], [13, -38, 15], [0, -55, 18], [0, -36, 16]]) circle(c, bx + dx + sway, by + dy, rad, col);
    circle(c, bx - 6 + sway, by - 60, 6, shade(col, 0.22), null);
    if (r > 0.66) for (const [dx, dy] of [[-10, -40], [9, -48], [12, -32]]) circle(c, bx + dx + sway, by + dy, 3, '#ff6b6b', INK, 0.8);
  },
  pine(c, o, v) {
    const { x, y } = o;
    const r = hash(o.x, o.y);
    shadow(c, x + 0.5, y + 0.5, 20);
    const [bx, by] = iso(x + 0.5, y + 0.5);
    line(c, [bx, by], [bx, by - 14], '#6b4730', 7);
    const sway = Math.sin(v.t * 0.8 + r * 9) * 1.2;
    const col = r > 0.5 ? '#2f7d5b' : '#3a8a5a';
    for (let i = 0; i < 3; i++) {
      const top = by - 40 - i * 18 - r * 6, base = by - 10 - i * 18, w = 22 - i * 5;
      poly(c, [[bx - w, base], [bx + sway * (i + 1) * 0.5, top], [bx + w, base]], shade(col, i * 0.07));
    }
  },
  palm(c, o, v) {
    const { x, y } = o;
    shadow(c, x + 0.5, y + 0.5, 18);
    const [bx, by] = iso(x + 0.5, y + 0.5);
    const tx = bx + 10 + Math.sin(v.t + o.x) * 2, ty = by - 60;
    c.beginPath();
    c.moveTo(bx, by);
    c.quadraticCurveTo(bx - 4, by - 36, tx, ty);
    c.strokeStyle = INK; c.lineWidth = 9; c.stroke();
    c.strokeStyle = '#b98656'; c.lineWidth = 6.5; c.stroke();
    for (const [dx, dy] of [[-30, 2], [-22, -16], [2, -22], [26, -12], [30, 8]]) {
      c.beginPath();
      c.moveTo(tx, ty);
      c.quadraticCurveTo(tx + dx * 0.6, ty + dy - 12, tx + dx, ty + dy + 8);
      c.quadraticCurveTo(tx + dx * 0.5, ty + dy + 2, tx, ty);
      c.fillStyle = '#4caf6a'; c.fill();
      c.strokeStyle = INK; c.lineWidth = 1.1; c.stroke();
    }
    circle(c, tx - 4, ty + 4, 4, '#8a5a3b');
    circle(c, tx + 4, ty + 4, 4, '#8a5a3b');
  },
  flowers(c, o) {
    const cols = ['#ff7aa8', '#ffd23f', '#b197fc', '#ffffff', '#ff8a4c'];
    for (let i = 0; i < 5; i++) {
      const [sx, sy] = iso(o.x + 0.15 + hash(o.x + i, o.y) * 0.7, o.y + 0.15 + hash(o.y, o.x + i) * 0.7);
      line(c, [sx, sy], [sx, sy - 7], '#3f8f4a', 1.6);
      circle(c, sx, sy - 9, 3.4, cols[(i + o.x) % 5], INK, 0.9);
      circle(c, sx, sy - 9, 1.1, '#f59f00', null);
    }
  },
  rock(c, o) {
    const [sx, sy] = iso(o.x + 0.5, o.y + 0.5);
    poly(c, [[sx - 18, sy + 1], [sx - 13, sy - 11], [sx - 1, sy - 17], [sx + 12, sy - 12], [sx + 19, sy - 1], [sx + 6, sy + 8], [sx - 9, sy + 7]], '#a7aab2');
    poly(c, [[sx - 13, sy - 11], [sx - 1, sy - 17], [sx + 12, sy - 12], [sx, sy - 7]], '#c3c6cd', null);
  },
  house(c, o, v) {
    const { x, y } = o;
    const wall = o.color || '#8fb7ff', roof = o.roof || '#4a63b8';
    box(c, x + 0.1, y + 0.2, 0, 2.8, 1.6, 46, wall);
    // gable roof running along x
    const z = 46, zt = 76, ym = y + 1;
    poly(c, [iso(x + 2.9, y + 0.2, z), iso(x + 2.9, ym, zt), iso(x + 2.9, y + 1.8, z)], shade(wall, -0.2));
    poly(c, [iso(x, y + 0.05, z), iso(x + 3, y + 0.05, z), iso(x + 3, ym, zt), iso(x, ym, zt)], shade(roof, 0.1));
    poly(c, [iso(x, y + 1.95, z - 2), iso(x + 3, y + 1.95, z - 2), iso(x + 3, ym, zt), iso(x, ym, zt)], roof);
    faceY(c, x + 1.3, x + 1.8, y + 1.801, 0, 28, '#8a5a3b');
    const glass = v.night > 0.35 ? '#ffd96b' : '#cfeeff';
    faceY(c, x + 0.4, x + 0.95, y + 1.801, 14, 30, glass);
    faceY(c, x + 2.15, x + 2.7, y + 1.801, 14, 30, glass);
  },
  fence(c, o) {
    const { x, y } = o;
    line(c, iso(x, y + 0.5, 7), iso(x + 2, y + 0.5, 7), '#f4f0e6', 3);
    line(c, iso(x, y + 0.5, 13), iso(x + 2, y + 0.5, 13), '#f4f0e6', 3);
    for (let i = 0; i <= 4; i++) box(c, x + i * 0.48, y + 0.45, 0, 0.08, 0.1, 18, '#fbf8f0');
  },
  lamppost(c, o, v) {
    const [bx, by] = iso(o.x + 0.5, o.y + 0.5);
    ellipse(c, bx, by, 7, 3.5, '#3d4550', INK);
    line(c, [bx, by], [bx, by - 58], '#3d4550', 4);
    poly(c, [[bx - 8, by - 58], [bx + 8, by - 58], [bx + 5, by - 70], [bx - 5, by - 70]], v.night > 0.3 ? '#ffe58a' : '#dcecf5');
    poly(c, [[bx - 7, by - 70], [bx + 7, by - 70], [bx, by - 76]], '#3d4550');
  },
  stall(c, o) {
    const { x, y } = o;
    line(c, iso(x + 0.1, y + 0.12), iso(x + 0.1, y + 0.12, 52), '#7a5236', 4);
    line(c, iso(x + 1.9, y + 0.12), iso(x + 1.9, y + 0.12, 52), '#7a5236', 4);
    box(c, x + 0.08, y + 0.2, 0, 1.84, 0.68, 24, '#c5824e');
    for (let i = 0; i < 4; i++) {
      const [sx, sy] = iso(x + 0.35 + i * 0.42, y + 0.55, 26);
      fishIcon(c, sx, sy, i % 2 ? '#8ecae6' : '#ffb703');
    }
    line(c, iso(x + 0.1, y + 0.86, 24), iso(x + 0.1, y + 0.86, 48), '#7a5236', 4);
    line(c, iso(x + 1.9, y + 0.86, 24), iso(x + 1.9, y + 0.86, 48), '#7a5236', 4);
    for (let i = 0; i < 6; i++) {
      const u0 = x + i / 3, u1 = x + (i + 1) / 3;
      poly(c, [iso(u0, y + 0.05, 58), iso(u1, y + 0.05, 58), iso(u1, y + 1, 46), iso(u0, y + 1, 46)], i % 2 ? '#fff' : '#3b7ea1');
    }
  },
  fishspot(c, o, v) {
    if (o.x % 2 === 0) return;
    const [sx, sy] = iso(o.x + 0.3, o.y + 0.7);
    poly(c, [[sx - 7, sy - 10], [sx + 7, sy - 10], [sx + 5, sy + 2], [sx - 5, sy + 2]], '#aab4be');
    ellipse(c, sx, sy - 10, 7, 3, '#57b6e4', INK);
    const [bx, by] = iso(o.x + 0.5, o.y + 1.6, Math.sin(v.t * 2.2) * 2);
    circle(c, bx, by, 4, '#fff');
    c.beginPath(); c.arc(bx, by, 4, Math.PI, 0); c.fillStyle = '#e8413c'; c.fill();
  },
  swimspot(c, o, v) {
    for (let i = 0; i < 2; i++) {
      const [sx, sy] = iso(o.x + 0.5 + i, o.y + 1.35);
      const s = 1 + Math.sin(v.t * 2 + i * 2) * 0.15;
      ellipse(c, sx, sy, 14 * s, 6 * s, null, 'rgba(255,255,255,0.8)');
    }
    const [tx, ty] = iso(o.x + 1.5, o.y + 0.5);
    ellipse(c, tx, ty - 3, 12, 6, '#ff7aa8', INK);
    ellipse(c, tx, ty - 3, 5, 2.5, '#f6dc9a', INK);
  },
  shellspot(c, o) {
    for (let i = 0; i < 6; i++) {
      const [sx, sy] = iso(o.x + 0.2 + hash(i, o.x) * 1.6, o.y + 0.15 + hash(o.y, i) * 0.7);
      c.beginPath();
      c.moveTo(sx, sy + 3);
      c.arc(sx, sy, 5, Math.PI * 0.95, Math.PI * 2.05);
      c.closePath();
      c.fillStyle = ['#ffd6e0', '#fff1c1', '#ffc6a0'][i % 3];
      c.fill();
      c.strokeStyle = INK; c.lineWidth = 0.9; c.stroke();
    }
  },
  net(c, o) {
    const { x, y } = o;
    const a = x + 0.1, b = x + 2.9, m = y + 0.5;
    line(c, iso(a, m), iso(a, m, 40), '#55606e', 4);
    faceY(c, a, b, m, 18, 36, 'rgba(255,255,255,0.35)');
    for (let i = 1; i < 12; i++) line(c, iso(a + i * (b - a) / 12, m, 18), iso(a + i * (b - a) / 12, m, 36), 'rgba(80,80,90,0.6)', 0.8);
    line(c, iso(a, m, 27), iso(b, m, 27), 'rgba(80,80,90,0.6)', 0.8);
    line(c, iso(a, m, 36), iso(b, m, 36), '#fff', 2.5);
    line(c, iso(b, m), iso(b, m, 40), '#55606e', 4);
    const [sx, sy] = iso(x + 2.3, y + 0.9, 5);
    circle(c, sx, sy, 6, '#ffe14d');
  },
  grill(c, o, v) {
    const { x, y } = o;
    line(c, iso(x + 0.3, y + 0.3), iso(x + 0.4, y + 0.4, 18), '#333', 3);
    line(c, iso(x + 0.7, y + 0.7), iso(x + 0.6, y + 0.6, 18), '#333', 3);
    box(c, x + 0.2, y + 0.24, 16, 0.6, 0.52, 11, '#3a3d46', { top: '#222' });
    for (let i = 1; i < 4; i++) line(c, iso(x + 0.2 + i * 0.15, y + 0.26, 27), iso(x + 0.2 + i * 0.15, y + 0.74, 27), '#888', 1);
    if (v.inUse) {
      const [sx, sy] = iso(x + 0.5, y + 0.5, 30);
      fishIcon(c, sx, sy, '#ffb703');
      for (let i = 0; i < 3; i++) {
        const p = (v.t * 0.7 + i / 3) % 1;
        circle(c, sx + Math.sin(p * 5 + i) * 6, sy - 8 - p * 28, 3 + p * 5, 'rgba(230,230,230,' + (0.65 * (1 - p)).toFixed(2) + ')', null);
      }
    }
  },
  shack(c, o, v) {
    const { x, y } = o;
    const fixed = v.flags.shack;
    const wall = fixed ? '#6ec6c2' : '#a88a6d';
    box(c, x + 0.1, y + 0.1, 0, 1.8, 1.7, 40, wall);
    for (let i = 1; i < 6; i++) line(c, iso(x + 0.1 + i * 0.3, y + 1.8), iso(x + 0.1 + i * 0.3, y + 1.8, 40), 'rgba(60,35,20,0.35)', 1);
    faceY(c, x + 0.35, x + 1.65, y + 1.801, 14, 32, fixed ? '#3f2d25' : '#2e241f');
    if (fixed) {
      faceY(c, x + 0.3, x + 1.7, y + 1.81, 11, 15, '#c5824e');
      for (let i = 0; i < 5; i++) {
        const u0 = x + 0.1 + i * 0.36, u1 = u0 + 0.36;
        poly(c, [iso(u0, y + 1.8, 44), iso(u1, y + 1.8, 44), iso(u1, y + 2.3, 32), iso(u0, y + 2.3, 32)], i % 2 ? '#fff' : '#f4645f');
      }
      box(c, x, y, 40, 2, 1.9, 6, '#f4645f');
      box(c, x + 0.45, y + 1.3, 46, 1.1, 0.2, 18, '#fff3d6');
      const [sx, sy] = iso(x + 1, y + 1.5, 52);
      label(c, 'FISH!', sx, sy, 11);
      for (let i = 0; i <= 8; i++) {
        const [lx, ly] = iso(x + i * 0.25, y + 1.92, 45 - Math.sin((i % 4) / 4 * Math.PI) * 5);
        circle(c, lx, ly, 2.6, ['#ffe14d', '#ff7aa8', '#8ad7ff'][i % 3], INK, 0.7);
      }
    } else {
      line(c, iso(x + 0.3, y + 1.82, 34), iso(x + 1.7, y + 1.82, 14), '#7a5c45', 5);
      line(c, iso(x + 1.9, y + 0.5, 32), iso(x + 1.9, y + 1.3, 6), '#7a5c45', 5);
      poly(c, [iso(x, y, 46), iso(x + 2, y + 0.1, 40), iso(x + 2, y + 1.95, 42), iso(x, y + 1.9, 48)], '#8b6a52');
      flat(c, x + 0.7, y + 0.5, 0.5, 0.45, 45, '#3a2b22');
    }
  },
  umbrella(c, o) {
    const [bx, by] = iso(o.x + 0.5, o.y + 0.5);
    shadow(c, o.x + 0.5, o.y + 0.5, 24);
    line(c, [bx, by], [bx, by - 40], '#eee', 3.5);
    const cols = ['#f4645f', '#fff', '#f4645f', '#fff'];
    const pts = [[-30, -34], [-16, -28], [0, -26], [16, -28], [30, -34]];
    for (let i = 0; i < 4; i++) poly(c, [[bx, by - 52], [bx + pts[i][0], by + pts[i][1]], [bx + pts[i + 1][0], by + pts[i + 1][1]]], cols[i]);
    flat(c, o.x - 0.1, o.y + 0.75, 0.9, 0.5, 1, '#5fa8d3', INK);
  },
  boat(c, o, v) {
    const bob = Math.sin(v.t * 1.5 + o.x) * 1.8;
    const { x, y } = o;
    const col = o.color || '#3b7ea1';
    const top = [iso(x, y + 0.5, 14 + bob), iso(x + 0.5, y + 0.1, 14 + bob), iso(x + 1.6, y + 0.1, 14 + bob), iso(x + 2.05, y + 0.5, 14 + bob), iso(x + 1.6, y + 0.9, 14 + bob), iso(x + 0.5, y + 0.9, 14 + bob)];
    poly(c, [top[0], top[5], top[4], top[3], iso(x + 1.7, y + 0.6, bob), iso(x + 0.4, y + 0.6, bob)], col);
    poly(c, top, '#e7c08e');
    line(c, iso(x + 1, y + 0.5, 14 + bob), iso(x + 1, y + 0.5, 46 + bob), '#7a5236', 3);
    poly(c, [iso(x + 1, y + 0.5, 46 + bob), iso(x + 1.6, y + 0.5, 22 + bob), iso(x + 1, y + 0.5, 20 + bob)], '#fff');
  },
  chopblock(c, o, v) {
    const [sx, sy] = iso(o.x + 0.5, o.y + 0.5);
    poly(c, [[sx - 14, sy], [sx - 14, sy - 14], [sx + 14, sy - 14], [sx + 14, sy]], '#8a5a3b', null);
    ellipse(c, sx, sy, 14, 7, '#8a5a3b');
    ellipse(c, sx, sy - 14, 14, 7, '#e3b87e', INK);
    ellipse(c, sx, sy - 14, 7, 3.5, null, 'rgba(120,70,30,0.6)');
    const swing = v.inUse ? Math.abs(Math.sin(v.t * 5)) * 14 : 0;
    line(c, [sx + 2, sy - 16 - swing], [sx + 17, sy - 34 - swing], '#c5824e', 4);
    poly(c, [[sx - 6, sy - 20 - swing], [sx + 4, sy - 24 - swing], [sx + 7, sy - 14 - swing]], '#b8c0c8');
  },
  woodpile(c, o) {
    const rows = [[0, 5], [1, 4], [2, 3]];
    for (const [r, n] of rows) {
      for (let i = 0; i < n; i++) {
        const u = o.x + 0.2 + r * 0.17 + i * 0.34;
        const z = 6 + r * 9;
        line(c, iso(u, o.y + 0.25, z), iso(u, o.y + 0.75, z), '#8a5a3b', 10);
        const [sx, sy] = iso(u, o.y + 0.75, z);
        circle(c, sx, sy, 5.5, '#e3b87e');
        circle(c, sx, sy, 2, null, 'rgba(120,70,30,0.7)', 1);
      }
    }
  },
  fireplace(c, o, v) {
    const { x, y } = o;
    box(c, x + 0.1, y + 0.05, 0, 1.8, 0.55, 40, '#9a9aa6');
    for (let r = 0; r < 4; r++) line(c, iso(x + 0.1, y + 0.6, 8 + r * 9), iso(x + 1.9, y + 0.6, 8 + r * 9), 'rgba(50,50,60,0.3)', 1);
    faceY(c, x + 0.5, x + 1.5, y + 0.601, 0, 26, '#2a2028');
    box(c, x + 0.02, y, 40, 1.96, 0.68, 5, '#8a5a3b');
    box(c, x + 0.55, y + 0.1, 45, 0.9, 0.4, 20, '#8b8b98');
    const lit = v.lit;
    line(c, iso(x + 0.7, y + 0.66, 3), iso(x + 1.3, y + 0.66, 5), '#6b4730', 5);
    if (lit) {
      const [sx, sy] = iso(x + 1, y + 0.66, 5);
      flame(c, sx, sy, 0.95, v.t, 1);
    }
  },
  plot(c, o, v) {
    const { x, y } = o;
    const stage = v.stage;
    box(c, x + 0.08, y + 0.08, 0, 0.84, 0.84, 5, v.watered ? '#6f4a2e' : '#9a6b42');
    for (let i = 0; i < 3; i++) line(c, iso(x + 0.16, y + 0.28 + i * 0.22, 5.5), iso(x + 0.84, y + 0.28 + i * 0.22, 5.5), 'rgba(50,25,10,0.45)', 2);
    if (stage === 'empty') return;
    for (let i = 0; i < 4; i++) {
      const [sx, sy] = iso(x + 0.3 + (i % 2) * 0.4, y + 0.3 + (i > 1 ? 0.4 : 0), 5);
      const g = stage === 'ready' ? 1 : 0.25 + 0.6 * v.grown;
      const sway = Math.sin(v.t * 2 + i + x) * g * 1.5;
      line(c, [sx, sy], [sx - 5 * g + sway, sy - 12 * g], '#3f9e4d', 2.6);
      line(c, [sx, sy], [sx + 5 * g + sway, sy - 11 * g], '#57bb5b', 2.6);
      line(c, [sx, sy], [sx + sway, sy - 15 * g], '#48ac52', 2.6);
      if (stage === 'ready') poly(c, [[sx - 4, sy - 2], [sx + 4, sy - 2], [sx, sy + 7]], '#ff8a1f', INK, 0.9);
    }
    if (stage === 'ready') {
      const [sx, sy] = iso(x + 0.5, y + 0.5, 30 + Math.sin(v.t * 4) * 2);
      circle(c, sx, sy, 3.5, '#ffe14d');
    }
  },
  workbench(c, o, v) {
    const { x, y } = o;
    box(c, x + 0.1, y + 0.2, 0, 0.14, 0.6, 24, '#6b4730');
    box(c, x + 1.76, y + 0.2, 0, 0.14, 0.6, 24, '#6b4730');
    box(c, x + 0.04, y + 0.12, 24, 1.92, 0.76, 5, '#c5824e');
    box(c, x + 0.3, y + 0.3, 29, 0.34, 0.34, 12, '#ff9f43');
    line(c, iso(x + 1, y + 0.4, 30), iso(x + 1.5, y + 0.6, 30), '#8a5a3b', 4);
    const [hx, hy] = iso(x + 1.5, y + 0.6, 30 + (v.inUse ? Math.abs(Math.sin(v.t * 8)) * 8 : 0));
    circle(c, hx, hy, 4.5, '#8a99a6');
  },
  post(c, o, v) {
    const [bx, by] = iso(o.x + 0.5, o.y + 0.5);
    ellipse(c, bx, by, 7, 3.5, '#6b4730', INK);
    line(c, [bx, by], [bx, by - 50], '#6b4730', 5);
    line(c, [bx, by - 48], [bx + 15, by - 48], '#6b4730', 4);
    if (v.lit) {
      const sw = Math.sin(v.t * 1.6 + o.x) * 2;
      line(c, [bx + 14, by - 47], [bx + 14 + sw, by - 40], INK, 1);
      ellipse(c, bx + 14 + sw, by - 30, 9, 11, '#ff7b39', INK);
      ellipse(c, bx + 14 + sw, by - 30, 5, 8, '#ffd166');
      line(c, [bx + 9 + sw, by - 40], [bx + 19 + sw, by - 40], '#7a3b1d', 3);
      line(c, [bx + 9 + sw, by - 20], [bx + 19 + sw, by - 20], '#7a3b1d', 3);
    }
  },
  telescope(c, o) {
    const [bx, by] = iso(o.x + 0.5, o.y + 0.5);
    line(c, [bx - 11, by + 2], [bx, by - 22], '#555', 2.5);
    line(c, [bx + 11, by + 2], [bx, by - 22], '#555', 2.5);
    line(c, [bx, by + 6], [bx, by - 22], '#555', 2.5);
    line(c, [bx - 12, by - 18], [bx + 14, by - 40], INK, 11);
    line(c, [bx - 12, by - 18], [bx + 14, by - 40], '#d9a441', 8);
    circle(c, bx + 14, by - 40, 5.5, '#8ad7ff');
  },
  campfire(c, o, v) {
    const [bx, by] = iso(o.x + 0.5, o.y + 0.5);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ellipse(c, bx + Math.cos(a) * 17, by + Math.sin(a) * 8.5, 5.5, 3.8, '#9a9aa6', INK);
    }
    line(c, [bx - 11, by + 3], [bx + 11, by - 4], '#6b4730', 6);
    line(c, [bx - 11, by - 4], [bx + 11, by + 3], '#8a5a3b', 6);
    flame(c, bx, by - 1, v.party ? 1.9 : v.inUse ? 1.3 : 0.8, v.t, 3);
  },
  cart(c, o) {
    const { x, y } = o;
    box(c, x + 0.15, y + 0.2, 10, 1.7, 0.66, 16, '#c5824e');
    for (const u of [0.45, 1.55]) {
      const [sx, sy] = iso(x + u, y + 0.9, 8);
      circle(c, sx, sy, 9, '#6b4730');
      circle(c, sx, sy, 3, '#e3b87e');
    }
    line(c, iso(x + 0.2, y + 0.24, 26), iso(x + 0.2, y + 0.24, 48), '#7a5236', 3);
    line(c, iso(x + 1.8, y + 0.24, 26), iso(x + 1.8, y + 0.24, 48), '#7a5236', 3);
    for (const [u, col] of [[0.55, '#ff8a1f'], [0.95, '#69b85a'], [1.35, '#e3b87e']]) {
      const [sx, sy] = iso(x + u, y + 0.55, 28);
      circle(c, sx, sy, 6, col);
    }
    for (let i = 0; i < 6; i++) {
      poly(c, [iso(x + i / 3, y + 0.05, 54), iso(x + (i + 1) / 3, y + 0.05, 54), iso(x + (i + 1) / 3, y + 0.9, 44), iso(x + i / 3, y + 0.9, 44)], i % 2 ? '#fff' : '#69a86b');
    }
  },
  shopcounter(c, o) {
    const { x, y } = o;
    box(c, x + 0.05, y + 0.12, 0, 1.9, 0.76, 22, '#c5824e');
    box(c, x, y + 0.06, 22, 2, 0.88, 4, '#8a5a3b');
    for (let i = 0; i < 5; i++) faceY(c, x + 0.15 + i * 0.36, x + 0.43 + i * 0.36, y + 0.881, 4, 18, i % 2 ? '#fff3d6' : '#f4645f');
    box(c, x + 0.25, y + 0.3, 26, 0.4, 0.35, 10, '#3d4550');
    const [sx, sy] = iso(x + 1.45, y + 0.5, 30);
    circle(c, sx, sy, 6, '#ffd23f');
    label(c, '$', sx, sy + 4, 11);
  },
  shelf(c, o) {
    const { x, y } = o;
    box(c, x + 0.12, y + 0.12, 0, 0.76, 0.76, 48, '#a9764a');
    const cols = ['#e2604f', '#4f8ef7', '#57b36a', '#f4b740', '#9b6ad6'];
    for (let r = 0; r < 3; r++) {
      const z = 6 + r * 14;
      faceY(c, x + 0.16, x + 0.84, y + 0.881, z, z + 10, '#5d3d2a', null);
      for (let i = 0; i < 3; i++) faceY(c, x + 0.2 + i * 0.22, x + 0.36 + i * 0.22, y + 0.882, z, z + 7 + (i + r) % 3, cols[(i + r + (o.x * 3 + o.y)) % 5]);
    }
  },
  board(c, o) {
    const { x, y } = o;
    box(c, x + 0.14, y + 0.46, 0, 0.08, 0.08, 44, '#7a5236');
    box(c, x + 0.78, y + 0.46, 0, 0.08, 0.08, 44, '#7a5236');
    faceY(c, x + 0.08, x + 0.92, y + 0.55, 18, 48, '#d9a86c');
    for (const [u, z, col] of [[0.18, 34, '#fff'], [0.48, 30, '#ffe58a'], [0.68, 36, '#ffd1df'], [0.3, 22, '#cfeeff']]) faceY(c, x + u, x + u + 0.2, y + 0.56, z, z + 10, col);
  },
  oven(c, o, v) {
    const { x, y } = o;
    box(c, x + 0.06, y + 0.1, 0, 1.88, 0.8, 34, '#c8695a');
    box(c, x + 0.5, y + 0.2, 34, 1, 0.6, 10, '#b35a4c');
    box(c, x + 1.1, y + 0.3, 44, 0.3, 0.3, 14, '#8b8f9a');
    faceY(c, x + 0.3, x + 1.7, y + 0.901, 6, 24, '#2e241f');
    const [sx, sy] = iso(x + 1, y + 0.9, 8);
    flame(c, sx, sy, 0.7, v.t, o.x);
    for (let i = 0; i < 4; i++) line(c, iso(x + 0.3, y + 0.91, 28 + i * 2), iso(x + 1.7, y + 0.91, 28 + i * 2), 'rgba(90,30,20,0.25)', 1);
  },
  workdesk(c, o) {
    const { x, y } = o;
    box(c, x + 0.1, y + 0.16, 0, 0.14, 0.68, 20, '#6b4730');
    box(c, x + 1.76, y + 0.16, 0, 0.14, 0.68, 20, '#6b4730');
    box(c, x + 0.05, y + 0.1, 20, 1.9, 0.8, 4, '#a9764a');
    box(c, x + 0.3, y + 0.3, 24, 0.5, 0.35, 3, '#e2604f');
    box(c, x + 0.34, y + 0.32, 27, 0.45, 0.3, 3, '#4f8ef7');
    box(c, x + 1.3, y + 0.35, 24, 0.28, 0.28, 8, '#f0f0ea');
    const [sx, sy] = iso(x + 1.05, y + 0.45, 36);
    circle(c, sx, sy, 5, '#ffe58a');
    line(c, iso(x + 1.05, y + 0.45, 24), [sx, sy + 4], '#3d4550', 2);
  },
  shed(c, o) {
    const { x, y } = o;
    box(c, x + 0.1, y + 0.1, 0, 1.8, 1.7, 40, '#7fa66a');
    const zt = 62, xm = x + 1;
    poly(c, [iso(x + 0.1, y + 1.8, 40), iso(xm, y + 1.8, zt), iso(x + 1.9, y + 1.8, 40)], '#8dba76');
    poly(c, [iso(x, y, 38), iso(xm, y, zt), iso(xm, y + 1.95, zt), iso(x, y + 1.95, 38)], '#b5563f');
    poly(c, [iso(x + 2, y, 38), iso(xm, y, zt), iso(xm, y + 1.95, zt), iso(x + 2, y + 1.95, 38)], '#96432f');
    faceY(c, x + 0.6, x + 1.4, y + 1.801, 0, 30, '#6b4730');
    line(c, iso(x + 0.6, y + 1.81, 0), iso(x + 1.4, y + 1.81, 30), '#d9a86c', 2);
    faceX(c, y + 0.6, y + 1.2, x + 1.901, 14, 28, '#cfeeff');
  },
  netrack(c, o) {
    const { x, y } = o;
    box(c, x + 0.1, y + 0.45, 0, 0.1, 0.1, 40, '#8a5a3b');
    box(c, x + 1.8, y + 0.45, 0, 0.1, 0.1, 40, '#8a5a3b');
    line(c, iso(x + 0.15, y + 0.5, 40), iso(x + 1.85, y + 0.5, 40), '#8a5a3b', 4);
    for (let i = 0; i <= 8; i++) line(c, iso(x + 0.15 + i * 0.21, y + 0.5, 40), iso(x + 0.15 + i * 0.21, y + 0.5, 12 + (i % 2) * 4), 'rgba(40,80,90,0.7)', 1);
    for (const z of [32, 23]) line(c, iso(x + 0.15, y + 0.5, z), iso(x + 1.85, y + 0.5, z - 2), 'rgba(40,80,90,0.7)', 1);
    for (const u of [0.5, 1.1, 1.55]) { const [sx, sy] = iso(x + u, y + 0.52, 20); circle(c, sx, sy, 4, '#f4645f'); }
  },
  hull(c, o) {
    const { x, y } = o;
    for (const u of [0.4, 2.4]) box(c, x + u, y + 0.2, 0, 0.2, 0.6, 9, '#7a5236');
    poly(c, [iso(x + 0.1, y + 0.2, 28), iso(x + 2.5, y + 0.2, 28), iso(x + 3, y + 0.5, 32), iso(x + 2.5, y + 0.8, 28), iso(x + 0.1, y + 0.8, 28)], '#e0b07a');
    poly(c, [iso(x + 0.1, y + 0.8, 28), iso(x + 2.5, y + 0.8, 28), iso(x + 2.3, y + 0.72, 9), iso(x + 0.4, y + 0.72, 9)], '#c5824e');
    poly(c, [iso(x + 2.5, y + 0.8, 28), iso(x + 3, y + 0.5, 32), iso(x + 2.3, y + 0.72, 9)], '#a9653c');
    for (const z of [15, 21]) line(c, iso(x + 0.3, y + 0.77, z), iso(x + 2.45, y + 0.77, z + 1), 'rgba(80,40,20,0.45)', 1.2);
    for (let i = 0; i < 4; i++) line(c, iso(x + 0.5 + i * 0.6, y + 0.2, 28), iso(x + 0.5 + i * 0.6, y + 0.8, 28), '#8a5a3b', 2);
  },
  sawmill(c, o, v) {
    const { x, y } = o;
    for (const [u, w] of [[0.1, 0.1], [2.75, 0.1], [0.1, 1.75], [2.75, 1.75]]) box(c, x + u, y + w, 0, 0.14, 0.14, 40, '#8a5a3b');
    box(c, x + 0.5, y + 0.8, 0, 2, 0.5, 14, '#a9764a');
    box(c, x + 0.7, y + 0.9, 14, 1.3, 0.3, 8, '#d9a86c');
    const [sx, sy] = iso(x + 2.2, y + 1.05, 24);
    circle(c, sx, sy, 11, '#cfd3da');
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + (v.inUse ? v.t * 9 : 0);
      line(c, [sx + Math.cos(a) * 9, sy + Math.sin(a) * 9], [sx + Math.cos(a + 0.3) * 13, sy + Math.sin(a + 0.3) * 13], '#6d7480', 2);
    }
    circle(c, sx, sy, 3, '#6d7480');
    poly(c, [iso(x, y, 46), iso(x + 3, y, 46), iso(x + 3, y + 0.9, 54), iso(x, y + 0.9, 54)], '#96633f');
  },
  fountain(c, o, v) {
    const { x, y } = o;
    const [sx, sy] = iso(x + 1, y + 1);
    ellipse(c, sx, sy - 4, 54, 27, '#c9ccd4', INK);
    ellipse(c, sx, sy - 10, 54, 27, '#e1e3e8', INK);
    ellipse(c, sx, sy - 10, 44, 21, '#57b6e4', INK);
    line(c, [sx, sy - 10], [sx, sy - 34], '#c9ccd4', 9);
    ellipse(c, sx, sy - 34, 16, 7, '#e1e3e8', INK);
    for (let i = 0; i < 6; i++) {
      const p = (v.t * 0.9 + i / 6) % 1, side = i % 2 ? 1 : -1;
      circle(c, sx + side * p * (14 + (i % 3) * 7), sy - 40 - Math.sin(p * Math.PI) * 12 + p * 26, 2, '#cfefff', null);
    }
  },
  swing(c, o, v) {
    const { x, y } = o;
    if (v.part === 'front') return;
    for (const u of [0.08, 1.92]) {
      line(c, iso(x + u, y + 0.1), iso(x + u, y + 0.5, 50), '#c4442e', 4);
      line(c, iso(x + u, y + 0.9), iso(x + u, y + 0.5, 50), '#c4442e', 4);
    }
    line(c, iso(x + 0.08, y + 0.5, 50), iso(x + 1.92, y + 0.5, 50), '#c4442e', 5);
    for (const u of [0.55, 1.35]) {
      const sw = v.inUse && u < 1 ? Math.sin(v.t * 5) * 0.28 : 0;
      line(c, iso(x + u, y + 0.5, 50), iso(x + u, y + 0.5 + sw, 14), '#555', 1.5);
      line(c, iso(x + u + 0.25, y + 0.5, 50), iso(x + u + 0.25, y + 0.5 + sw, 14), '#555', 1.5);
      box(c, x + u - 0.02, y + 0.4 + sw, 12, 0.3, 0.2, 3, '#f4b740');
    }
  },
  bush(c, o, v) {
    const [sx, sy] = iso(o.x + 0.5, o.y + 0.5);
    shadow(c, o.x + 0.5, o.y + 0.5, 20);
    for (const [dx, dy, r] of [[-10, -8, 11], [10, -8, 11], [0, -16, 13], [0, -6, 12]]) circle(c, sx + dx, sy + dy, r, '#3f8f4a', INK, 1);
    if (!v.picked) for (const [dx, dy] of [[-12, -10], [-3, -20], [8, -14], [2, -6], [13, -5], [-6, -4]]) circle(c, sx + dx, sy + dy, 3, '#5b4bd1', INK, 0.8);
  },
  wildflower(c, o, v) {
    const cols = ['#ff7aa8', '#ffe14d', '#b197fc', '#ffffff', '#ff8a5c'];
    for (let i = 0; i < 9; i++) {
      const [sx, sy] = iso(o.x + 0.12 + hash(o.x + i, o.y) * 0.76, o.y + 0.12 + hash(o.y, o.x + i) * 0.76);
      line(c, [sx, sy], [sx, sy - 7], '#3f8f4a', 1.4);
      if (!v.picked || i < 2) { circle(c, sx, sy - 8, 3.4, cols[i % 5], INK, 0.7); circle(c, sx, sy - 8, 1.1, '#f4b740', null); }
    }
  },
  shroom(c, o, v) {
    for (let i = 0; i < 5; i++) {
      if (v.picked && i > 0) break;
      const [sx, sy] = iso(o.x + 0.18 + hash(o.x, i + o.y) * 0.64, o.y + 0.18 + hash(i + 2, o.x) * 0.64);
      const r = 4 + (i % 3) * 1.5;
      line(c, [sx, sy], [sx, sy - r], '#f4ead2', r * 0.7);
      c.beginPath();
      c.arc(sx, sy - r, r * 1.3, Math.PI, 0);
      c.closePath();
      c.fillStyle = i % 2 ? '#d9534f' : '#b5793f';
      c.fill(); c.strokeStyle = INK; c.lineWidth = 0.9; c.stroke();
    }
  },
  lighthouse(c, o, v) {
    const [sx, sy] = iso(o.x + 1, o.y + 1);
    ellipse(c, sx, sy - 4, 46, 23, '#a7aab2', INK);
    let w = 30, y = sy - 8;
    for (let i = 0; i < 6; i++) {
      poly(c, [[sx - w, y], [sx + w, y], [sx + w - 3, y - 22], [sx - w + 3, y - 22]], i % 2 ? '#fdfbf6' : '#e2493f');
      w -= 3; y -= 22;
    }
    ellipse(c, sx, y, 17, 7, '#3d4550', INK);
    poly(c, [[sx - 11, y], [sx + 11, y], [sx + 11, y - 18], [sx - 11, y - 18]], v.night > 0.3 ? '#ffe58a' : '#cfeeff');
    poly(c, [[sx - 14, y - 18], [sx + 14, y - 18], [sx, y - 32]], '#c4442e');
    faceY(c, o.x + 0.8, o.x + 1.2, o.y + 1.75, 2, 24, '#6b4730');
  },
  hotspring(c, o, v) {
    if (v.part === 'front') return;
    const [sx, sy] = iso(o.x + 1.5, o.y + 1);
    c.save();
    c.translate(sx, sy - 4);
    c.rotate(Math.atan(0.5) * 0.45);
    ellipse(c, 0, 0, 74, 37, '#a7aab2', INK);
    ellipse(c, 0, -2, 60, 29, '#7fd4d0', INK);
    for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2; circle(c, Math.cos(a) * 67, Math.sin(a) * 33, 7 + (i % 3) * 2, i % 2 ? '#8b8f9a' : '#b9bcc4', INK, 1); }
    c.restore();
    for (let i = 0; i < 6; i++) {
      const p = (v.t * 0.35 + i / 6) % 1;
      circle(c, sx - 40 + i * 16 + Math.sin(p * 5 + i) * 6, sy - 6 - p * 34, 4 + p * 6, 'rgba(240,248,255,' + (0.6 * (1 - p)).toFixed(2) + ')', null);
    }
  },
  statue(c, o) {
    const { x, y } = o;
    box(c, x + 0.2, y + 0.2, 0, 0.6, 0.6, 18, '#b9bcc4');
    const [sx, sy] = iso(x + 0.5, y + 0.5, 18);
    poly(c, [[sx - 9, sy], [sx + 9, sy], [sx + 5, sy - 22], [sx - 5, sy - 22]], '#8fa9a3');
    circle(c, sx, sy - 29, 8, '#8fa9a3');
    line(c, [sx + 4, sy - 18], [sx + 15, sy - 32], '#8fa9a3', 4);
    circle(c, sx + 16, sy - 35, 4, '#ffd23f');
  },
  easel(c, o, v) {
    const { x, y } = o;
    line(c, iso(x + 0.2, y + 0.8), iso(x + 0.5, y + 0.45, 44), '#8a5a3b', 3);
    line(c, iso(x + 0.8, y + 0.8), iso(x + 0.5, y + 0.45, 44), '#8a5a3b', 3);
    line(c, iso(x + 0.6, y + 0.15), iso(x + 0.5, y + 0.45, 44), '#8a5a3b', 3);
    faceY(c, x + 0.16, x + 0.84, y + 0.66, 16, 40, '#fdfbf6');
    faceY(c, x + 0.24, x + 0.76, y + 0.665, 20, 28, '#57b36a', null);
    faceY(c, x + 0.24, x + 0.76, y + 0.665, 28, 36, '#8fd0f5', null);
    const [sx, sy] = iso(x + 0.62, y + 0.67, 33);
    circle(c, sx, sy, 3, '#ffd23f', null);
    if (v.inUse) circle(c, sx - 10 + Math.sin(v.t * 8) * 4, sy + 6, 2.5, '#e2604f', null);
  },
  guitar(c, o) {
    const [sx, sy] = iso(o.x + 0.5, o.y + 0.5);
    shadow(c, o.x + 0.5, o.y + 0.5, 12);
    line(c, [sx + 2, sy - 16], [sx + 10, sy - 36], '#6b4730', 4);
    circle(c, sx - 3, sy - 8, 9, '#e08a3c', INK);
    circle(c, sx + 2, sy - 17, 6.5, '#e08a3c', INK);
    circle(c, sx - 2, sy - 10, 3, '#3a2b22', null);
    line(c, [sx - 4, sy - 7], [sx + 10, sy - 36], '#fff', 0.8);
    line(c, [sx - 6, sy], [sx + 6, sy - 6], '#3d4550', 2);
  },
  arcade(c, o, v) {
    const { x, y } = o;
    box(c, x + 0.16, y + 0.2, 0, 0.68, 0.6, 44, '#6b4fd8');
    box(c, x + 0.12, y + 0.18, 44, 0.76, 0.64, 8, '#f4b740');
    const glow = v.inUse ? ['#8af7c4', '#ffd96b', '#ff9fd0'][Math.floor(v.t * 5) % 3] : '#8ad7ff';
    faceY(c, x + 0.24, x + 0.76, y + 0.801, 24, 41, glow);
    box(c, x + 0.2, y + 0.7, 18, 0.6, 0.25, 4, '#3d4550');
    for (const [u, col] of [[0.35, '#e2413c'], [0.55, '#ffd23f']]) { const [sx, sy] = iso(x + u, y + 0.85, 24); circle(c, sx, sy, 2.4, col); }
  },
  aquarium(c, o, v) {
    const { x, y } = o;
    box(c, x + 0.1, y + 0.2, 0, 1.8, 0.6, 16, '#6b4730');
    box(c, x + 0.14, y + 0.24, 16, 1.72, 0.52, 20, '#7fd0ee', { top: '#cfefff' });
    for (let i = 0; i < 3; i++) {
      const u = 0.35 + ((v.t * (0.12 + i * 0.05) + i * 0.4) % 1) * 1.2;
      const [sx, sy] = iso(x + u, y + 0.77, 22 + i * 4);
      fishIcon(c, sx, sy, ['#ff8a3c', '#ffd23f', '#f78fb3'][i]);
    }
    line(c, iso(x + 0.14, y + 0.76, 36), iso(x + 1.86, y + 0.76, 36), '#3d4550', 2);
  },
  coffee(c, o, v) {
    const { x, y } = o;
    box(c, x + 0.18, y + 0.18, 0, 0.64, 0.64, 18, '#a9764a');
    box(c, x + 0.26, y + 0.24, 18, 0.48, 0.44, 18, '#3d4550');
    faceY(c, x + 0.34, x + 0.66, y + 0.681, 20, 27, '#22262c');
    faceY(c, x + 0.42, x + 0.58, y + 0.69, 19, 24, '#fff', null);
    const [sx, sy] = iso(x + 0.62, y + 0.69, 31);
    circle(c, sx, sy, 2, v.inUse ? '#7cff6b' : '#e2413c', null);
    if (v.inUse) for (let i = 0; i < 2; i++) { const p = (v.t * 0.8 + i / 2) % 1; circle(c, sx - 6 + Math.sin(p * 6) * 3, sy - 8 - p * 18, 2 + p * 3, 'rgba(240,240,240,' + (0.7 * (1 - p)).toFixed(2) + ')', null); }
  },
  fern(c, o) {
    const { x, y } = o;
    box(c, x + 0.32, y + 0.32, 0, 0.36, 0.36, 11, '#c5684a');
    const [sx, sy] = iso(x + 0.5, y + 0.5, 11);
    for (const [dx, dy] of [[-14, -6], [-10, -18], [0, -23], [10, -18], [14, -6], [-6, -12], [7, -11]]) {
      c.beginPath();
      c.moveTo(sx, sy);
      c.quadraticCurveTo(sx + dx * 0.3, sy + dy - 6, sx + dx, sy + dy + 2);
      c.strokeStyle = '#3f8f4a'; c.lineWidth = 3.2; c.lineCap = 'round'; c.stroke();
    }
  },
  floorlamp(c, o, v) {
    const [bx, by] = iso(o.x + 0.5, o.y + 0.5);
    ellipse(c, bx, by, 8, 4, '#3d4550', INK);
    line(c, [bx, by], [bx, by - 38], '#3d4550', 2.5);
    poly(c, [[bx - 12, by - 36], [bx + 12, by - 36], [bx + 7, by - 52], [bx - 7, by - 52]], v.night > 0.3 ? '#ffe58a' : '#ffd9a8');
  },
  softrug(c, o) {
    const { x, y } = o;
    flat(c, x + 0.08, y + 0.08, 1.84, 1.84, 0, '#9b6ad6', INK);
    flat(c, x + 0.3, y + 0.3, 1.4, 1.4, 0, '#c8a6f0');
    flat(c, x + 0.6, y + 0.6, 0.8, 0.8, 0, '#ffe3b8');
  },
  lakeshore(c, o) {
    for (let i = 0; i < 6; i++) {
      const [sx, sy] = iso(o.x + 0.15 + hash(i, o.x) * 0.7, o.y + 0.1 + hash(o.y, i) * 0.7);
      ellipse(c, sx, sy, 4.5, 2.8, i % 2 ? '#b9bcc4' : '#d3d6dd', INK);
    }
  }
};

function cake(c, x, y, z, t) {
  const [sx, sy] = iso(x, y, z);
  ellipse(c, sx, sy, 15, 7, '#fff', INK);
  c.fillStyle = '#ff8fb1';
  c.fillRect(sx - 11, sy - 11, 22, 10);
  c.strokeStyle = INK; c.lineWidth = 1; c.strokeRect(sx - 11, sy - 11, 22, 10);
  ellipse(c, sx, sy - 11, 11, 5, '#ffd1df', INK);
  for (const dx of [-5, 0, 5]) {
    line(c, [sx + dx, sy - 12], [sx + dx, sy - 19], '#4dabf7', 2);
    circle(c, sx + dx, sy - 22 + Math.sin(t * 9 + dx) * 0.6, 2.4, '#ffd23f', null);
  }
}

function fishIcon(c, sx, sy, col) {
  ellipse(c, sx, sy, 8, 4, col, INK);
  poly(c, [[sx + 7, sy], [sx + 13, sy - 4], [sx + 13, sy + 4]], col, INK, 0.9);
  circle(c, sx - 4, sy - 1, 1, '#222', null);
}

function label(c, text, x, y, size) {
  c.font = '700 ' + size + 'px Bangers, Inter, sans-serif';
  c.textAlign = 'center';
  c.fillStyle = '#2b1c18';
  c.fillText(text, x, y);
}

export function notes(c, [sx, sy], t) {
  c.font = '700 14px sans-serif';
  c.textAlign = 'center';
  for (let i = 0; i < 3; i++) {
    const p = (t * 0.55 + i / 3) % 1;
    c.globalAlpha = 1 - p;
    c.fillStyle = ['#e8103a', '#7c3aed', '#0e7490'][i];
    c.fillText(i % 2 ? '♫' : '♪', sx + Math.sin(p * 6 + i * 2) * 12, sy - p * 30);
  }
  c.globalAlpha = 1;
}

/* v: { t, night, map, flags, part, inUse, party, stage, watered, grown, lit, used } */
export function drawObject(c, o, v) {
  const fn = DRAW[o.type];
  if (fn) fn.call(DRAW, c, o, v);
}

/* Bed covers go over the sleeper. */
export function drawCover(c, o, v) {
  DRAW.bedCover(c, o, v);
}

/* ── people ──────────────────────────────────────────────────────────── */
export const LOOKS = {
  skin: ['#ffe0c2', '#f1c08f', '#c98d5e', '#8d5a3b', '#5c3a28'],
  hairColor: ['#2b1d18', '#7a4a24', '#d9a441', '#c4442e', '#6b4fd8', '#cfd3da'],
  top: ['#e2604f', '#4f8ef7', '#57b36a', '#f4b740', '#9b6ad6', '#f78fb3', '#2fb3b0', '#f0f0ea'],
  bottom: ['#3d4a6b', '#6b4730', '#4a4a52', '#2f6f6a', '#b8a58a'],
  hair: ['Short', 'Long', 'Curly', 'Bun', 'Spiky', 'Shaved']
};

/* Tile directions of "ahead" and "my right" for each way of facing. */
const FACING = {
  se: [1, 0, 0, 1], sw: [0, 1, -1, 0], nw: [-1, 0, 0, -1], ne: [0, -1, 1, 0]
};

/* A limb with a joint in it: one outline, then the colour on top. */
function limb(c, pts, color, width, edge) {
  for (const [col, lw] of [[INK, width + edge], [color, width]]) {
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    c.lineTo(pts[1][0], pts[1][1]);
    c.lineTo(pts[2][0], pts[2][1]);
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.stroke();
  }
}

export function drawPerson(c, sx, sy, look, o = {}) {
  const t = o.t || 0;
  const move = o.move || o.pose || 'idle';
  const spec = poseAt(move, t, o.p, o);
  // Reduced motion keeps everyone's feet on the ground.
  if (o.calm) spec.lift = 0;
  let face = o.face || 'se';
  // Things done for their own sake are done facing us.
  if (spec.turn) face = face === 'ne' ? 'se' : face === 'nw' ? 'sw' : face;
  if (spec.faceAs) face = spec.faceAs;
  const front = face === 'se' || face === 'sw';
  const dir = face === 'se' || face === 'ne' ? 1 : -1;
  const skin = LOOKS.skin[look.skin % 5];
  const hair = LOOKS.hairColor[look.hairColor % 6];
  const top = LOOKS.top[look.top % 8];
  const pants = LOOKS.bottom[look.bottom % 5];
  const blink = Math.sin(t * 0.9 + (look.top || 0)) > 0.985;
  const head = {
    skin, hair, style: look.hair % 6, front, dir, mood: o.mood === undefined ? 70 : o.mood,
    closed: spec.face === 'closed' || blink, laugh: spec.face === 'laugh',
    talking: spec.face === 'talk', chewing: spec.face === 'chew'
  };

  c.save();
  c.translate(sx, sy);
  c.lineJoin = 'round';
  c.lineCap = 'round';

  if (spec.lying === true) {
    drawHead(c, 0, Math.sin(t * 2) * 0.6, Object.assign(head, { front: true, dir: 1, closed: true, mood: 70 }));
    c.restore();
    return;
  }
  if (spec.lying === 'floor') {
    ellipse(c, 0, 1, 24, 9, 'rgba(40,30,20,0.22)');
    limb(c, [[6, -4], [14, -1], [22, -3]], pants, 5.5, 2.5);
    limb(c, [[6, -6], [16, -9], [23, -8]], pants, 5.5, 2.5);
    c.beginPath(); c.roundRect(-12, -15, 21, 15, 7); c.fillStyle = top; c.fill();
    c.strokeStyle = INK; c.lineWidth = 1.3; c.stroke();
    limb(c, [[-6, -12], [0, -3], [8, -1]], top, 4, 2.5);
    drawHead(c, -19, -9, Object.assign(head, { front: true, dir: 1, closed: true }));
    c.restore();
    return;
  }

  const [fx, fy, rx, ry] = FACING[face];
  const P = ([r, u, f]) => [(fx - fy) * f * 0.9 + (rx - ry) * r, (fx + fy) * f * 0.45 + (rx + ry) * r * 0.2 - u];
  const depth = ([r, , f]) => (fx + fy) * f + (rx + ry) * r;
  const J = skeleton(spec, front ? 0 : 5.5);
  const mid = depth(J.chest);
  const g = { c, P, J, spec, t, front, dir, hand: { L: J.armL.end, R: J.armR.end } };

  if (spec.water) {
    // Only what is above the water shows.
    ellipse(c, 0, -3, 19, 8, 'rgba(255,255,255,0.35)', 'rgba(255,255,255,0.85)');
    c.save();
    c.beginPath();
    c.rect(-70, -110, 140, 106);
    c.ellipse(0, -4, 12, 5, 0, 0, Math.PI);
    c.clip();
  } else if (!spec.sit) {
    const [shx, shy] = P([spec.hipR, 0, spec.hipF]);
    const s = 1 - Math.min(0.4, spec.lift / 30);
    ellipse(c, shx, shy, 13 * s, 6 * s, 'rgba(40,30,20,0.22)');
  }

  if (!spec.water) {
    const legs = [J.legL, J.legR].sort((a, b) => depth(a.root) - depth(b.root));
    for (const l of legs) {
      limb(c, [P(l.root), P(l.joint), P(l.end)], l === legs[0] ? shade(pants, -0.18) : pants, 5.5, 2.5);
      const [ax, ay] = P(l.end), [bx, by] = P([l.end[0], l.end[1], l.end[2] + 2]);
      ellipse(c, (ax + bx) / 2, (ay + by) / 2, 4, 2.6, '#3b2a22');
    }
  }

  const arms = [J.armL, J.armR].map(a => {
    const d = (depth(a.joint) + depth(a.end)) / 2 - mid;
    // Hands lifted toward us pass in front of the face.
    const high = a.end[1] - J.hips[1] > 12 && depth(a.end) - depth(J.head) > 1;
    return { a, d, behind: d < -2 && !high, high };
  }).sort((a, b) => a.d - b.d);
  const drawArm = ({ a, d }) => {
    const pts = [P(a.root), P(a.joint), P(a.end)];
    limb(c, pts, shade(top, d < 0 ? -0.2 : 0.16), 4.2, 2.4);
    circle(c, pts[2][0], pts[2][1], 2.8, skin, INK, 0.9);
  };
  const props = spec.props.map(p => {
    const at = p.at === 'L' ? g.hand.L : p.at === 'R' ? g.hand.R : p.at === 'head' ? J.head : p.at === 'both' ? g.hand.L.map((v, i) => (v + g.hand.R[i]) / 2) : J.chest;
    // Behind us when we face away from whatever is held out in front.
    const behind = p.at === 'body' ? !front && p.k === 'guitar' : p.at !== 'head' && depth(at) - mid < -4 && at[1] - J.hips[1] < 20 && !OVER.has(p.k);
    return { p, at, behind };
  });
  const drawProps = behind => {
    for (const q of props) if (q.behind === behind) PROPS[q.p.k](g, q.p, P(q.at), q.at);
  };

  arms.filter(x => x.behind).forEach(drawArm);
  drawProps(true);

  // torso
  const low = P(J.body([0, -2, 0])), high = P(J.body([0, 17, 0]));
  const vx = high[0] - low[0], vy = high[1] - low[1];
  const long = Math.max(14, Math.min(21, Math.hypot(vx, vy)));
  const tip = Math.atan2(vx, -vy);
  c.save();
  c.translate(low[0], low[1]);
  c.rotate(tip);
  c.beginPath();
  c.roundRect(-9.5, -long, 19, long, 7);
  c.fillStyle = top;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 1.3;
  c.stroke();
  c.restore();

  const later = arms.filter(x => !x.behind);
  later.filter(x => !x.high).forEach(drawArm);

  const [hx, hy] = P(J.head);
  c.save();
  c.translate(hx, hy);
  c.rotate(tip * 0.4 + spec.tilt);
  drawHead(c, dir * 1, 0, head);
  c.restore();

  later.filter(x => x.high).forEach(drawArm);
  drawProps(false);

  if (spec.water) {
    c.restore();
    c.beginPath();
    c.ellipse(0, -4, 15, 6, 0, 0, Math.PI);
    c.strokeStyle = '#fff';
    c.lineWidth = 2;
    c.stroke();
    for (let i = 0; i < 3; i++) {
      const k = (t * 1.3 + i / 3) % 1;
      circle(c, (i - 1) * 13 + Math.sin(i * 5) * 4, -5 - Math.sin(k * Math.PI) * 9, 1.8 * (1 - k) + 0.6, '#fff', null);
    }
  }
  c.restore();
}

/* ── things in hand ──────────────────────────────────────────────────── */
/* Drawn over the body even from behind: they are big or fly past it. */
const OVER = new Set(['ball', 'rod', 'axe', 'hammer', 'toss', 'stone', 'can', 'rake', 'tray', 'lantern', 'carrot', 'stick', 'saw', 'heart', 'foam', 'drops']);

const rect = (c, x, y, w, h, fill, r = 1.5) => {
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill();
  c.strokeStyle = INK; c.lineWidth = 1; c.stroke();
};
/* A point ahead of or above a hand, on screen. */
const off = (g, at, r, u, f) => g.P([at[0] + r, at[1] + u, at[2] + f]);
/* The end of a tool held at `angle` (radians up from straight ahead). */
const aim = (g, at, angle, n) => off(g, at, 0, Math.sin(angle) * n, Math.cos(angle) * n);
const stick = (c, a, b, color, w = 2.2) => { line(c, a, b, INK, w + 1.4); line(c, a, b, color, w); };
const leaf = (c, x, y, a) => {
  c.beginPath(); c.ellipse(x + Math.cos(a) * 4, y + Math.sin(a) * 4, 4.5, 2, a, 0, Math.PI * 2);
  c.fillStyle = '#4f9d57'; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.8; c.stroke();
};

const PROPS = {
  gift(g, p, [x, y]) {
    rect(g.c, x - 5.5, y - 9, 11, 9, '#e2604f');
    line(g.c, [x, y - 9], [x, y], '#ffe14d', 2);
    line(g.c, [x - 5.5, y - 4.5], [x + 5.5, y - 4.5], '#ffe14d', 2);
    circle(g.c, x - 2, y - 10.5, 2, '#ffe14d'); circle(g.c, x + 2, y - 10.5, 2, '#ffe14d');
  },
  letter(g, p, [x, y]) {
    rect(g.c, x - 6, y - 8, 12, 8.5, '#fffaf0', 1);
    line(g.c, [x - 6, y - 8], [x, y - 3.5], INK, 0.8);
    line(g.c, [x + 6, y - 8], [x, y - 3.5], INK, 0.8);
  },
  pan(g, p, hand, at) {
    const [x, y] = off(g, at, 4, -1, 5);
    stick(g.c, hand, [x, y], '#4a4d57', 2);
    ellipse(g.c, x, y, 8, 4.2, '#3a3d46', INK);
    ellipse(g.c, x, y - 0.6, 5.5, 2.6, '#f4b740');
  },
  spoon(g, p, hand, at) {
    const end = off(g, at, -1, -4.5, 3);
    stick(g.c, hand, end, '#c9d1d9', 1.4);
    ellipse(g.c, end[0], end[1], 2.4, 1.6, '#c9d1d9', INK);
  },
  bowl(g, p, [x, y]) {
    g.c.beginPath(); g.c.arc(x, y - 3, 6.5, 0, Math.PI); g.c.closePath();
    g.c.fillStyle = '#5fa8d3'; g.c.fill(); g.c.strokeStyle = INK; g.c.lineWidth = 1.1; g.c.stroke();
    ellipse(g.c, x, y - 3, 6.5, 2.2, '#f2b35e', INK);
  },
  mug(g, p, [x, y]) {
    circle(g.c, x + 4, y - 3, 2.6, null, INK, 1.4);
    rect(g.c, x - 3.5, y - 7, 7, 8, '#e2604f');
  },
  cookie(g, p, [x, y]) {
    circle(g.c, x, y - 2.5, 3.8, p.white ? '#fff1d6' : '#d29a63', INK, 0.9);
    if (!p.white) for (const [dx, dy] of [[-1.5, -3], [1.5, -1.5], [0.5, -4]]) circle(g.c, x + dx, y + dy, 0.8, '#5c3a28', null);
  },
  tongs(g, p, hand, at) {
    const end = off(g, at, 0, -2, 7);
    stick(g.c, [hand[0], hand[1] - 1.5], end, '#8a99a6', 1.2);
    stick(g.c, [hand[0], hand[1] + 1.5], end, '#8a99a6', 1.2);
    const y = end[1] - p.toss * 13;
    g.c.save(); g.c.translate(end[0] + 1, y); g.c.rotate(p.toss * Math.PI);
    ellipse(g.c, 0, 0, 5, 2.4, '#c9794a', INK);
    poly(g.c, [[-4, 0], [-8, -3], [-8, 3]], '#c9794a', INK, 0.8);
    g.c.restore();
  },
  drops(g, p) {
    const [x, y] = g.P(g.J.chest);
    for (let i = 0; i < p.n; i++) {
      const k = (g.t * 1.7 + i / p.n) % 1;
      circle(g.c, x + Math.sin(i * 7.3) * 14, y - 14 + k * 20, 1.7, '#8fd3f0', 'rgba(40,90,130,0.7)', 0.8);
    }
  },
  foam(g) {
    const [x, y] = g.P(g.J.head);
    for (const [i, dx, dy] of [[0, -8, -9], [1, -2, -13], [2, 5, -12], [3, 10, -7], [4, -11, -2]]) {
      circle(g.c, x + dx, y + dy + Math.sin(g.t * 6 + i) * 1.2, 3.6 + (i % 3), '#fff', 'rgba(60,120,160,0.55)', 0.9);
    }
  },
  sponge(g, p, [x, y]) { rect(g.c, x - 4, y - 5, 8, 6, '#ffe066', 2); },
  remote(g, p, hand, at) { stick(g.c, hand, off(g, at, 0, 0.5, 5), '#2b2b33', 3); },
  pad(g, p, [x, y]) {
    rect(g.c, x - 7, y - 4, 14, 7.5, '#4a4d57', 3.5);
    circle(g.c, x - 3.5, y - 0.5, 1.4, '#c9d1d9', null);
    circle(g.c, x + 3.5, y - 1.5, 1.2, '#e8413c', null); circle(g.c, x + 3.5, y + 1.5, 1.2, '#4f8ef7', null);
  },
  stick(g, p, hand, at) {
    const end = off(g, at, 0, 1, 15);
    stick(g.c, hand, end, '#8a5a3b', 1.4);
    circle(g.c, end[0], end[1], 3.6, shade('#fff6e6', -0.45 * p.toast), INK, 0.9);
  },
  book(g, p, [x, y]) {
    poly(g.c, [[x, y - 2], [x - 10, y - 6], [x - 10, y + 3], [x, y + 6]], '#fffaf0', INK, 1);
    poly(g.c, [[x, y - 2], [x + 10, y - 6], [x + 10, y + 3], [x, y + 6]], '#fff1dc', INK, 1);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) line(g.c, [x + s * 2, y - 0.5 + i * 2.2], [x + s * 8, y - 3 + i * 2.2], 'rgba(80,60,50,0.45)', 0.8);
    line(g.c, [x - 10.5, y + 4], [x, y + 7], '#9b6ad6', 2);
    line(g.c, [x + 10.5, y + 4], [x, y + 7], '#9b6ad6', 2);
    if (p.flip) {
      const a = Math.PI * p.flip;
      poly(g.c, [[x, y - 2], [x + Math.cos(a) * 10, y - 6 - Math.sin(a) * 4], [x + Math.cos(a) * 10, y + 3 - Math.sin(a) * 4], [x, y + 6]], '#fff', INK, 0.8);
    }
  },
  guitar(g) {
    const body = g.P(g.J.body([3.5, 4.5, 8])), neck = g.P(g.J.armL.end), head = [neck[0] * 1.35 - body[0] * 0.35, neck[1] * 1.35 - body[1] * 0.35];
    stick(g.c, body, head, '#6d452c', 3);
    circle(g.c, body[0], body[1], 7.5, '#d9903f', INK, 1.2);
    circle(g.c, body[0] * 0.7 + neck[0] * 0.3, body[1] * 0.7 + neck[1] * 0.3, 5, '#d9903f', INK, 1);
    circle(g.c, body[0], body[1], 2.6, '#3b2a22', null);
    line(g.c, body, head, 'rgba(255,255,255,0.7)', 0.7);
    circle(g.c, head[0], head[1], 2.2, '#3b2a22', null);
    const h = g.P(g.J.armR.end);
    circle(g.c, h[0], h[1], 2.8, '#f1c08f', INK, 0.9);
    circle(g.c, neck[0], neck[1], 2.8, '#f1c08f', INK, 0.9);
  },
  mic(g, p, [x, y]) {
    stick(g.c, [x, y + 2], [x, y - 4], '#4a4d57', 2);
    circle(g.c, x, y - 6, 3.2, '#8a99a6', INK, 1);
  },
  bag(g, p, [x, y]) {
    circle(g.c, x, y + 3, 5.5, '#c29a6b', INK, 1);
    line(g.c, [x - 3, y - 2], [x + 3, y - 2], '#8a5a3b', 2);
  },
  coin(g, p, [x, y]) {
    ellipse(g.c, x, y - 4, Math.max(0.8, 3.6 * Math.abs(Math.cos(p.spin))), 3.6, '#ffd23f', INK);
  },
  thing(g, p, [x, y]) {
    if (p.which === 0) {          // a lamp
      stick(g.c, [x, y], [x, y - 8], '#5b4636', 1.6);
      poly(g.c, [[x - 6, y - 7], [x + 6, y - 7], [x + 3, y - 14], [x - 3, y - 14]], '#ffd1a1', INK, 1);
    } else if (p.which === 1) {   // a teddy
      circle(g.c, x, y - 3, 4.5, '#b9774a', INK, 1); circle(g.c, x, y - 9, 3.6, '#b9774a', INK, 1);
      circle(g.c, x - 3, y - 12, 1.6, '#b9774a', INK, 0.8); circle(g.c, x + 3, y - 12, 1.6, '#b9774a', INK, 0.8);
    } else {                      // some books
      rect(g.c, x - 6, y - 4, 12, 4, '#e2604f'); rect(g.c, x - 5, y - 8, 11, 4, '#4f8ef7'); rect(g.c, x - 6, y - 12, 10, 4, '#57b36a');
    }
  },
  palette(g, p, [x, y]) {
    ellipse(g.c, x, y, 7.5, 5, '#e0b07a', INK);
    ['#e8413c', '#4f8ef7', '#ffe14d', '#57b36a'].forEach((col, i) => circle(g.c, x - 4 + i * 2.7, y - 1.5 + (i % 2) * 2.4, 1.4, col, null));
  },
  brush(g, p, hand, at) {
    const end = off(g, at, 0, 3, 6);
    stick(g.c, hand, end, '#8a5a3b', 1.3);
    circle(g.c, end[0], end[1], 2, ['#e8413c', '#4f8ef7', '#ffe14d'][Math.floor(g.t / 2) % 3], INK, 0.7);
  },
  rod(g, p, hand, at) {
    const end = aim(g, at, p.angle, 27);
    stick(g.c, hand, end, '#7a5236', 1.8);
    if (!p.line) return;
    const water = g.P([at[0], Math.sin(g.t * 2.2) * 1.2 - 1, at[2] + 30]);
    const up = [end[0], end[1] + 15];
    const bob = [water[0] + (up[0] - water[0]) * p.catch, water[1] + (up[1] - water[1]) * p.catch];
    line(g.c, end, bob, 'rgba(40,40,40,0.65)', 0.8);
    if (p.catch > 0.05) {
      const w = Math.sin(g.t * 16) * 0.35;
      g.c.save(); g.c.translate(bob[0], bob[1]); g.c.rotate(Math.PI / 2 + w);
      ellipse(g.c, 4, 0, 6, 3, '#7fb8d8', INK);
      poly(g.c, [[9, 0], [13, -3.5], [13, 3.5]], '#7fb8d8', INK, 0.8);
      g.c.restore();
    } else {
      circle(g.c, bob[0], bob[1], 2.2, '#e8413c', INK, 0.7);
    }
  },
  basket(g, p, [x, y]) {
    g.c.beginPath(); g.c.arc(x, y + 1, 5.5, Math.PI, 0); g.c.strokeStyle = '#8a5a3b'; g.c.lineWidth = 1.6; g.c.stroke();
    poly(g.c, [[x - 7, y + 1], [x + 7, y + 1], [x + 5, y + 8], [x - 5, y + 8]], '#c5924f', INK, 1);
  },
  pick(g, p, [x, y]) { circle(g.c, x + 1, y - 3, 2.8, '#7a5bd1', INK, 0.8); circle(g.c, x - 2, y - 2, 2.2, '#e8413c', INK, 0.7); },
  seeds(g, p, [x, y]) {
    for (let i = 0; i < 3; i++) circle(g.c, x - 2 + i * 2.5, y + 3 + ((p.drop + i / 3) % 1) * 6, 1.1, '#6b4730', null);
  },
  can(g, p, hand, at) {
    const [x, y] = hand;
    const nose = off(g, at, 0, -1, 10);
    stick(g.c, [x, y], nose, '#5fa8d3', 2.2);
    rect(g.c, x - 5.5, y - 2, 11, 9, '#5fa8d3', 2);
    g.c.beginPath(); g.c.arc(x, y - 1, 4.5, Math.PI, 0); g.c.strokeStyle = INK; g.c.lineWidth = 1.6; g.c.stroke();
    for (let i = 0; i < 6; i++) {
      const k = (g.t * 1.9 + i / 6) % 1;
      circle(g.c, nose[0] + (i % 3 - 1) * 2.5 * k + 2 * k * g.dir, nose[1] + 1 + k * 17, 1.2, '#4fb8e8', null);
    }
  },
  leaves(g, p, [x, y]) { for (const a of [-2.4, -1.57, -0.7]) leaf(g.c, x, y - 1, a); },
  carrot(g, p, [x, y]) {
    for (const a of [-2.1, -1.57, -1]) leaf(g.c, x, y - 9, a);
    poly(g.c, [[x - 3.8, y - 9], [x + 3.8, y - 9], [x, y + 3]], '#ff8a3d', INK, 1);
  },
  hammer(g, p, hand, at) {
    const end = aim(g, at, p.angle, 9);
    stick(g.c, hand, end, '#8a5a3b', 1.8);
    stick(g.c, aim(g, at, p.angle + 0.45, 9), aim(g, at, p.angle - 0.45, 9), '#8a99a6', 3.4);
  },
  plank(g, p, [x, y]) {
    poly(g.c, [[x - 8, y + 1], [x + 10, y + 5], [x + 8, y + 9], [x - 10, y + 5]], '#d29a63', INK, 1);
    if (p.hit) for (const a of [-2.6, -1.57, -0.5]) line(g.c, [x + 4 + Math.cos(a) * 5, y + Math.sin(a) * 5], [x + 4 + Math.cos(a) * 10, y + Math.sin(a) * 10], '#ffe14d', 1.8);
  },
  axe(g, p, hand, at) {
    const end = aim(g, at, p.angle, 16);
    stick(g.c, aim(g, at, p.angle, -3), end, '#8a5a3b', 2);
    poly(g.c, [aim(g, at, p.angle + 0.05, 17), aim(g, at, p.angle - 0.45, 15), aim(g, at, p.angle - 0.4, 10), aim(g, at, p.angle, 12)], '#b8c0c8', INK, 1);
    if (p.hit) for (let i = 0; i < 4; i++) rect(g.c, end[0] - 8 + i * 5, end[1] - 2 - (i % 2) * 5, 3, 2.2, '#d29a63', 0.5);
  },
  poker(g, p, hand, at) {
    const end = off(g, at, 0, -5, 11);
    stick(g.c, hand, end, '#6d452c', 1.6);
    circle(g.c, end[0], end[1], 1.8, '#ff8a3d', null);
  },
  wood(g, p, [x, y]) { rect(g.c, x - 6, y - 6, 12, 6, '#c5824e', 3); circle(g.c, x + 4, y - 3, 2.2, '#e0b07a', INK, 0.7); },
  knife(g, p, hand, at) {
    stick(g.c, hand, off(g, at, 0, 2, 4), '#c9d1d9', 1.6);
    if (p.shave > 0.55) for (const dx of [-4, 1, 6]) circle(g.c, hand[0] + dx, hand[1] + 6 + (dx & 3), 1.3, '#e0b07a', null);
  },
  lantern(g, p, [x, y]) {
    glow(g.c, x, y - 6, 15, '255,215,110', 0.6);
    line(g.c, [x, y - 12], [x, y - 15], INK, 1.2);
    rect(g.c, x - 5, y - 12, 10, 11, '#ffd23f', 3);
    rect(g.c, x - 4, y - 14, 8, 2.6, '#c4442e', 1);
    rect(g.c, x - 4, y - 2, 8, 2.6, '#c4442e', 1);
  },
  stone(g, p, hand, at) {
    if (p.u < 0.66) { circle(g.c, hand[0], hand[1] - 2, 2.6, '#8a99a6', INK, 0.8); return; }
    const k = (p.u - 0.66) / 0.34;
    const [x, y] = off(g, at, 0, -10 * k + Math.abs(Math.sin(k * Math.PI * 2.5)) * 8, 52 * k);
    circle(g.c, x, y, 2.4, '#8a99a6', INK, 0.8);
  },
  ball(g, p) {
    const u = p.u, from = [3, 70, 34], hit = [5, 42, 11], to = [2, 30, 62];
    const k = u < 0.52 ? u / 0.52 : (u - 0.52) / 0.48;
    const [a, b] = u < 0.52 ? [from, hit] : [hit, to];
    const [x, y] = g.P(a.map((v, i) => v + (b[i] - v) * k));
    const h = u < 0.52 ? 0 : Math.sin(k * Math.PI) * 14;
    circle(g.c, x, y - h, 5.5, '#fff6e6', INK, 1.2);
    line(g.c, [x - 4, y - h - 3], [x + 3, y - h + 4], '#4f8ef7', 1.4);
    line(g.c, [x + 1, y - h - 5], [x + 5, y - h + 1], '#f4b740', 1.4);
  },
  toss(g, p, hand, at) {
    const [x, y] = off(g, at, 0, Math.sin(p.u * Math.PI) * 16 - p.u * 8, p.u * 30);
    ellipse(g.c, x, y, Math.max(0.8, 3.4 * Math.abs(Math.cos(g.t * 14))), 3.4, '#ffd23f', INK);
  },
  heart(g, p, [x, y]) {
    const hx = x + Math.sin(p.rise * 9) * 4, hy = y - 8 - p.rise * 30, s = 0.55 + p.rise * 0.35;
    g.c.save(); g.c.globalAlpha = 1 - p.rise * p.rise; g.c.translate(hx, hy); g.c.scale(s, s);
    g.c.beginPath(); g.c.moveTo(0, 7); g.c.bezierCurveTo(-12, -1, -5, -11, 0, -3); g.c.bezierCurveTo(5, -11, 12, -1, 0, 7);
    g.c.fillStyle = '#e8413c'; g.c.fill();
    g.c.restore();
  },
  dough(g, p, [x, y]) {
    ellipse(g.c, x, y + 4, 11, 5, '#d29a63', INK);
    ellipse(g.c, x, y + 2.5, 6.5, 3.4, '#f8e3bc', INK);
  },
  stack(g, p, [x, y]) { rect(g.c, x - 6, y - 3, 12, 4, '#57b36a'); rect(g.c, x - 5, y - 7, 11, 4, '#f4b740'); rect(g.c, x - 6, y - 11, 11, 4, '#9b6ad6'); },
  tome(g, p, [x, y]) { rect(g.c, x - 3, y - 9, 7, 11, '#e2604f'); line(g.c, [x - 1, y - 8], [x - 1, y + 1], '#ffe14d', 1); },
  rake(g, p, hand, at) {
    const foot = g.P([at[0], 1, at[2] + 13 + p.reach * 4]);
    stick(g.c, off(g, at, -6, 6, -7), foot, '#a9653c', 2);
    stick(g.c, [foot[0] - 7, foot[1]], [foot[0] + 7, foot[1]], '#8a99a6', 2.4);
    for (let i = -6; i <= 6; i += 4) line(g.c, [foot[0] + i, foot[1]], [foot[0] + i, foot[1] + 4], INK, 1.2);
  },
  tray(g, p, [x, y]) {
    ellipse(g.c, x, y - 3, 11, 4.5, '#c9d1d9', INK);
    rect(g.c, x - 6, y - 11, 5, 7, '#fff'); rect(g.c, x + 1.5, y - 10, 5, 6, '#f78fb3');
  },
  twine(g) {
    const a = g.P(g.J.armL.end), b = g.P(g.J.armR.end);
    line(g.c, a, b, '#e7d3ac', 1.4);
    for (const dy of [7, 12]) line(g.c, [a[0] - 3, a[1] + dy], [(a[0] + b[0]) / 2 + 4, a[1] + dy - 2], 'rgba(231,211,172,0.95)', 1);
    for (const dx of [-3, 2, 7]) line(g.c, [a[0] + dx, a[1]], [a[0] + dx - 2, a[1] + 13], 'rgba(231,211,172,0.95)', 1);
  },
  block(g, p, [x, y]) { rect(g.c, x - 8, y - 1, 16, 6, '#c29a6b', 2); },
  saw(g, p, hand, at) {
    const end = off(g, at, -2, -6, 13);
    poly(g.c, [[hand[0], hand[1] - 3], [end[0], end[1] - 1], [end[0], end[1] + 3], [hand[0], hand[1] + 4]], '#c9d1d9', INK, 1);
    for (let i = 0; i < 4; i++) circle(g.c, end[0] - 4 + i * 3, end[1] + 6 + ((g.t * 3 + i / 4) % 1) * 8, 1, '#e0b07a', null);
  },
  clipboard(g, p, [x, y]) {
    rect(g.c, x - 5.5, y - 10, 11, 13, '#c5824e');
    rect(g.c, x - 4, y - 8, 8, 9.5, '#fffaf0', 0.5);
    for (let i = 0; i < 3; i++) line(g.c, [x - 2.5, y - 5.5 + i * 2.6], [x + 2.5, y - 5.5 + i * 2.6], 'rgba(80,60,50,0.5)', 0.8);
  },
  pencil(g, p, hand) { stick(g.c, [hand[0] - 3, hand[1] + 2], [hand[0] + 3, hand[1] - 6], '#ffd23f', 1.4); }
};

function drawHead(c, x, y, h) {
  const { skin, hair, style, front, dir } = h;
  if (style === 1) {
    c.beginPath();
    c.roundRect(x - 13, y - 8, 26, 24, 9);
    c.fillStyle = hair; c.fill();
    c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke();
  }
  if (style === 3) circle(c, x - dir * 4, y - 13, 6, hair);
  circle(c, x, y, 11.5, skin, INK, 1.3);

  if (!front) {
    if (style !== 5) {
      circle(c, x, y - 0.5, 11.5, hair);
      if (style === 2) for (const [dx, dy] of [[-9, -5], [-3, -10], [5, -10], [10, -4], [-9, 4], [9, 4]]) circle(c, x + dx, y + dy, 5, hair);
      if (style === 4) spikes(c, x, y, hair);
    } else {
      c.beginPath(); c.arc(x, y, 11, Math.PI * 1.1, Math.PI * 1.9); c.strokeStyle = hair; c.lineWidth = 2; c.stroke();
    }
    return;
  }

  const fx = x + dir * 2.5;
  if (h.laugh) {
    for (const dx of [-4, 4]) {
      c.beginPath(); c.arc(fx + dx, y + 1, 2.2, Math.PI * 1.1, Math.PI * 1.9);
      c.strokeStyle = '#2b1c18'; c.lineWidth = 1.6; c.stroke();
    }
  } else if (h.closed) {
    line(c, [fx - 5.5, y], [fx - 2.5, y], '#2b1c18', 1.6);
    line(c, [fx + 2.5, y], [fx + 5.5, y], '#2b1c18', 1.6);
  } else {
    circle(c, fx - 4, y, 1.8, '#2b1c18', null);
    circle(c, fx + 4, y, 1.8, '#2b1c18', null);
  }
  circle(c, fx - 6.5, y + 3.5, 2, 'rgba(240,110,110,0.35)', null);
  circle(c, fx + 6.5, y + 3.5, 2, 'rgba(240,110,110,0.35)', null);
  c.beginPath();
  const open = h.talking || h.laugh;
  if (h.laugh) { c.moveTo(fx - 3.6, y + 3.8); c.arc(fx, y + 3.8, 3.6, 0, Math.PI); c.closePath(); }
  else if (h.talking) c.ellipse(fx, y + 5.5, 2.2, 2.4, 0, 0, Math.PI * 2);
  else if (h.chewing) c.ellipse(fx + 1, y + 5.5, 3, 1.3, 0, 0, Math.PI * 2);
  else if (h.mood >= 55) c.arc(fx, y + 3.5, 3.2, Math.PI * 0.15, Math.PI * 0.85);
  else if (h.mood >= 30) { c.moveTo(fx - 2.5, y + 5.5); c.lineTo(fx + 2.5, y + 5.5); }
  else c.arc(fx, y + 8, 3.2, Math.PI * 1.2, Math.PI * 1.8);
  c.strokeStyle = '#2b1c18';
  c.lineWidth = 1.4;
  if (open) { c.fillStyle = '#7a2f2f'; c.fill(); }
  c.stroke();

  c.fillStyle = hair;
  c.strokeStyle = INK;
  c.lineWidth = 1.2;
  if (style === 0 || style === 1 || style === 3) {
    c.beginPath();
    c.arc(x, y - 1, 12, Math.PI * 1.02, Math.PI * 1.98);
    c.quadraticCurveTo(x + dir * 2, y - 3, x - 12, y - 1.8);
    c.fill(); c.stroke();
  } else if (style === 2) {
    for (const [dx, dy] of [[-10, -4], [-6, -9], [0, -11], [6, -9], [10, -4]]) circle(c, x + dx, y + dy, 5, hair);
  } else if (style === 4) {
    spikes(c, x, y, hair);
  } else {
    c.beginPath(); c.arc(x, y - 1, 10.5, Math.PI * 1.15, Math.PI * 1.85); c.strokeStyle = hair; c.lineWidth = 2.5; c.stroke();
  }
}

function spikes(c, x, y, hair) {
  c.beginPath();
  c.moveTo(x - 12, y - 1);
  const pts = [[-13, -9], [-10, -9], [-9, -15], [-5, -12], [-1, -18], [2, -13], [8, -16], [8, -12], [13, -11], [11, -8], [12, -1]];
  for (const [dx, dy] of pts) c.lineTo(x + dx, y + dy);
  c.quadraticCurveTo(x, y - 8, x - 12, y - 1);
  c.fillStyle = hair; c.fill();
  c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke();
}

/* ── bubbles and markers ─────────────────────────────────────────────── */
export function drawBubble(c, sx, sy, icon, t) {
  const y = sy + Math.sin(t * 3) * 1.5;
  circle(c, sx + 5, y + 17, 2.5, '#fff');
  circle(c, sx, y, 13, '#fff', INK, 1.5);
  if (icon === 'food') {
    circle(c, sx - 3, y + 1, 5.5, '#e8413c'); circle(c, sx + 3, y + 1, 5.5, '#e8413c');
    circle(c, sx, y + 2, 5, '#e8413c', null);
    line(c, [sx, y - 3], [sx + 2, y - 8], '#3f8f4a', 2);
  } else if (icon === 'energy') {
    poly(c, [[sx + 2, y - 9], [sx - 6, y + 2], [sx - 1, y + 2], [sx - 3, y + 9], [sx + 6, y - 2], [sx + 1, y - 2]], '#ffc400');
  } else if (icon === 'hygiene') {
    poly(c, [[sx, y - 9], [sx + 6, y + 1], [sx + 4, y + 7], [sx - 4, y + 7], [sx - 6, y + 1]], '#4fb8e8');
  } else if (icon === 'fun') {
    ellipse(c, sx, y - 2, 6, 7, '#ff7aa8', INK);
    line(c, [sx, y + 5], [sx - 2, y + 10], INK, 1.2);
  } else if (icon === 'social') {
    c.beginPath(); c.roundRect(sx - 8, y - 6, 16, 10, 4); c.fillStyle = '#9b6ad6'; c.fill();
    poly(c, [[sx - 3, y + 3], [sx - 6, y + 8], [sx + 1, y + 3]], '#9b6ad6', null);
    for (const dx of [-4, 0, 4]) circle(c, sx + dx, y - 1, 1.3, '#fff', null);
  } else if (icon === 'talk') {
    circle(c, sx, y, 13, '#ffe14d', INK, 1.5);
    line(c, [sx, y - 7], [sx, y + 1], '#2b1c18', 3.5);
    circle(c, sx, y + 6.5, 2.2, '#2b1c18', null);
  } else if (icon === 'heart') {
    c.beginPath();
    c.moveTo(sx, y + 7);
    c.bezierCurveTo(sx - 12, y - 1, sx - 5, y - 11, sx, y - 3);
    c.bezierCurveTo(sx + 5, y - 11, sx + 12, y - 1, sx, y + 7);
    c.fillStyle = '#e8413c'; c.fill();
  }
}

/* Bouncing arrow over whatever "Show me" points at. */
export function drawPointer(c, sx, sy, t) {
  const y = sy - Math.abs(Math.sin(t * 4)) * 10;
  poly(c, [[sx - 8, y - 26], [sx + 8, y - 26], [sx + 8, y - 14], [sx + 15, y - 14], [sx, y + 2], [sx - 15, y - 14], [sx - 8, y - 14]], '#ffe14d', INK, 2);
}

export function glow(c, sx, sy, r, color, alpha) {
  const g = c.createRadialGradient(sx, sy, 0, sx, sy, r);
  g.addColorStop(0, 'rgba(' + color + ',' + alpha + ')');
  g.addColorStop(1, 'rgba(' + color + ',0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(sx, sy, r, 0, Math.PI * 2);
  c.fill();
}
