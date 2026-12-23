// Sparks, dust, blood, the shots in flight and the last-rite spectacles.
// Positions are stage x and height above the floor, both in pixels.
import { FLOOR_Y } from './stages.js';
import { LOOKS } from './looks.js';

const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };

function disc(g, c, cx, cy, r) {
  g.fillStyle = c;
  const R = Math.max(0, Math.round(r));
  for (let y = -R; y <= R; y++) {
    const w = Math.floor(Math.sqrt(R * R - y * y));
    g.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1);
  }
}

function line(g, c, x0, y0, x1, y1, w = 1) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= n; i++) rect(g, c, x0 + ((x1 - x0) * i) / n - w / 2, y0 + ((y1 - y0) * i) / n - w / 2, w, w);
}

function glow(g, x, y, r, color, a = 0.3) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = color;
  for (let i = 3; i >= 1; i--) {
    g.globalAlpha = a / i;
    g.beginPath();
    g.arc(x, y, (r * i) / 3, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

const COLORS = {
  fire: ['#fff6b0', '#ffb22e', '#e8521f'],
  ice: ['#ffffff', '#a6ecff', '#3aa0d8'],
  water: ['#eafffb', '#5ff2d4', '#1b8fa8'],
  spark: ['#ffffff', '#ffe27a', '#ff8a2a'],
  block: ['#ffffff', '#9fd4ff', '#4a7ad8'],
  blood: ['#ff4a4a', '#c01428', '#7a0a1c'],
  ash: ['#ffd0a0', '#ff6a1f', '#4a2030']
};

export function createFx(prefs) {
  let parts = [], rings = [], flashes = [], stains = [];
  const rnd = (a, b) => a + Math.random() * (b - a);

  function add(p) {
    if (parts.length > 500) parts.shift();
    parts.push({ g: 0.18, size: 2, drag: 1, ...p });
  }
  function burst(x, y, n, set, { speed = 3, up = 0, g = 0.14, life = 24, size = 2, dir = 0, streak = false } = {}) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), v = rnd(speed * 0.3, speed);
      add({ x, y, vx: Math.cos(a) * v + dir * speed * 0.5, vy: Math.sin(a) * v + up, g, life: rnd(life * 0.5, life), max: life, colors: COLORS[set], size: rnd(1, size + 0.5), streak });
    }
  }

  return {
    reset() { parts = []; rings = []; flashes = []; stains = []; },
    burst,
    hit(x, y, heavy, kind, dir) {
      const set = kind === 'fire' ? 'fire' : kind === 'ice' || kind === 'blizzard' ? 'ice' : kind === 'water' || kind === 'geyser' || kind === 'vortex' ? 'water' : 'spark';
      flashes.push({ x, y, life: heavy ? 11 : 8, max: heavy ? 11 : 8, r: heavy ? 22 : 14, set });
      burst(x, y, heavy ? 22 : 11, set, { speed: heavy ? 5 : 3.4, life: 18, dir: dir * 0.5, streak: true, g: 0.05 });
      if (heavy) rings.push({ x, y, r: 6, grow: 3.4, life: 12, color: COLORS[set][1] });
      if (prefs.blood) burst(x, y, heavy ? 18 : 6, 'blood', { speed: heavy ? 4 : 2.6, up: 1.2, g: 0.26, life: 44, dir, size: heavy ? 2.6 : 2 });
    },
    block(x, y, dir) {
      flashes.push({ x, y, life: 7, max: 7, r: 12, set: 'block' });
      burst(x, y, 9, 'block', { speed: 3, life: 14, dir, streak: true, g: 0.02 });
      rings.push({ x, y, r: 8, grow: 1.6, life: 9, color: '#9fd4ff' });
    },
    dust(x, n = 6, spread = 1) {
      for (let i = 0; i < n; i++) add({ x: x + rnd(-10, 10) * spread, y: rnd(0, 3), vx: rnd(-1.2, 1.2) * spread, vy: rnd(0.1, 0.7), g: 0.02, life: rnd(12, 24), max: 24, colors: ['#e8dcc8', '#b0a090', '#70646a'], size: rnd(2, 4) });
    },
    ring(x, y, color, grow = 4, life = 20) { rings.push({ x, y, r: 4, grow, life, color }); },

    update() {
      for (const p of parts) {
        p.life--;
        p.vy -= p.g;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= p.drag;
        if (p.y < 0 && p.g > 0.1) {
          if (p.colors === COLORS.blood && stains.length < 90 && Math.random() < 0.4) stains.push({ x: p.x, w: rnd(2, 6), d: rnd(-4, 9), life: 600 });
          p.y = 0; p.vy *= -0.25; p.vx *= 0.6;
          if (p.colors === COLORS.blood) p.life = 0;
        }
      }
      parts = parts.filter((p) => p.life > 0);
      for (const r of rings) { r.life--; r.r += r.grow; }
      rings = rings.filter((r) => r.life > 0);
      for (const f of flashes) f.life--;
      flashes = flashes.filter((f) => f.life > 0);
      for (const s of stains) s.life--;
      stains = stains.filter((s) => s.life > 0);
    },
    drawFloor(g, camX) {
      for (const s of stains) {
        g.globalAlpha = Math.min(0.75, s.life / 200);
        rect(g, '#6a0c18', s.x - camX - s.w / 2, FLOOR_Y + s.d, s.w, 2);
        rect(g, '#9a1424', s.x - camX - s.w / 4, FLOOR_Y + s.d, s.w / 2, 1);
        g.globalAlpha = 1;
      }
    },
    draw(g, camX) {
      for (const r of rings) {
        const x = r.x - camX, y = FLOOR_Y - r.y;
        const n = Math.round(r.r * 2.2);
        g.globalAlpha = Math.min(1, r.life / 8);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          rect(g, r.color, x + Math.cos(a) * r.r, y + Math.sin(a) * r.r * 0.9, 2, 2);
        }
        g.globalAlpha = 1;
      }
      for (const p of parts) {
        const k = p.life / p.max;
        const c = p.colors[k > 0.66 ? 0 : k > 0.33 ? 1 : 2];
        const x = p.x - camX, y = FLOOR_Y - p.y;
        if (p.streak) line(g, c, x, y, x - p.vx * 2, y + p.vy * 2, k > 0.5 ? 2 : 1);
        else rect(g, c, x - p.size / 2, y - p.size / 2, p.size, p.size);
      }
      for (const f of flashes) {
        const x = f.x - camX, y = FLOOR_Y - f.y, k = f.life / f.max;
        const [c0, c1] = COLORS[f.set];
        const r = f.r * (1.15 - k * 0.5);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + 0.3;
          const len = r * (i % 2 ? 0.65 : 1.15);
          line(g, c1, x + Math.cos(a) * r * 0.25, y + Math.sin(a) * r * 0.25, x + Math.cos(a) * len, y + Math.sin(a) * len, k > 0.6 ? 3 : 1);
        }
        disc(g, c0, x, y, r * 0.36 * k + 1);
        glow(g, x, y, r * 1.5, c1, 0.25 * k);
      }
    }
  };
}

/* ── shots and summoned things ─────────────────────────────────────────── */
export function drawShot(g, p, camX, t) {
  const x = p.x / 100 - camX, base = FLOOR_Y - p.y / 100, cy = base - p.h / 2;
  const dir = p.vx < 0 ? -1 : p.vx > 0 ? 1 : p.face;
  if (p.delay > 0) {
    // A warning on the floor where it is about to arrive.
    const c = p.k === 'geyser' ? '#5ff2d4' : p.k === 'hands' ? '#ff6a1f' : p.k === 'meteor' ? '#ff8a2a' : '#ffe27a';
    const r = p.w / 2;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + t / 6;
      rect(g, c, x + Math.cos(a) * r, FLOOR_Y + Math.sin(a) * r * 0.22, 2, 2);
    }
    return;
  }
  const flick = (t >> 1) % 2;
  switch (p.k) {
    case 'fire': {
      for (let i = 6; i >= 1; i--) disc(g, i > 3 ? '#8a2a1c' : '#e8521f', x - dir * i * 5 + Math.sin(t + i) * 1.5, cy + Math.cos(t * 0.8 + i) * 2, 8 - i);
      disc(g, '#e8521f', x, cy, 10 + flick); disc(g, '#ffb22e', x + dir, cy, 7); disc(g, '#fff6b0', x + dir * 3, cy, 4);
      glow(g, x, cy, 30, '#ff7a1f');
      break;
    }
    case 'ice': {
      for (let i = 1; i < 7; i++) rect(g, i % 2 ? '#a6ecff' : '#ffffff', x - dir * (8 + i * 5), cy + Math.sin(t / 2 + i * 2) * 5, 2, 2);
      for (let i = -11; i <= 11; i++) {
        const h = Math.round((1 - Math.abs(i) / 12) * 7);
        rect(g, '#3aa0d8', x + i * dir, cy - h, 1, h * 2 + 1);
        rect(g, '#a6ecff', x + i * dir, cy - h + 1, 1, Math.max(1, h));
      }
      rect(g, '#ffffff', x - 4, cy - 2, 12, 1);
      glow(g, x, cy, 24, '#6ad8ff');
      break;
    }
    case 'knife': {
      line(g, '#e8eefc', x - dir * 8, cy + (p.vy / 100) * 8, x + dir * 6, cy - (p.vy / 100) * 6, 2);
      line(g, '#7dffb0', x - dir * 18, cy + (p.vy / 100) * 18, x - dir * 8, cy + (p.vy / 100) * 8, 1);
      break;
    }
    case 'ring': {
      for (let w = 0; w < 3; w++) {
        const r = p.h / 2 - w * 8, c = ['#fff3b0', '#ffcf4a', '#c88a1c'][w];
        for (let i = -16; i <= 16; i++) {
          const a = (i / 16) * 1.25;
          rect(g, c, x + dir * (Math.cos(a) * r * 0.55) - w * dir * 3 - dir * r * 0.3, cy + Math.sin(a) * r, 3 - (w > 0 ? 1 : 0), 3);
        }
      }
      glow(g, x, cy, 34, '#ffcf4a', 0.22);
      break;
    }
    case 'crescent': {
      for (let i = -p.h / 2; i <= p.h / 2; i++) {
        const k = 1 - Math.pow(i / (p.h / 2), 2);
        const off = dir * (k * 14 - 6);
        rect(g, '#ffd9de', x + off, cy + i, 2, 1);
        rect(g, '#ff4d5e', x + off - dir * (1 + k * 9) - (dir > 0 ? 0 : 0), cy + i, 1 + k * 7, 1);
      }
      glow(g, x, cy, 30, '#ff4d5e', 0.2);
      break;
    }
    case 'orb': {
      disc(g, '#2a0a18', x, cy, 13); disc(g, '#8a1a24', x + Math.cos(t / 3) * 2, cy + Math.sin(t / 3) * 2, 9); disc(g, '#ff7a1f', x, cy, 5); disc(g, '#ffd23e', x + 1, cy - 1, 2);
      for (let i = 0; i < 8; i++) {
        const a = t / 5 + (i / 8) * Math.PI * 2;
        rect(g, '#ff6a1f', x + Math.cos(a) * 15, cy + Math.sin(a) * 15, 2, 2);
      }
      glow(g, x, cy, 34, '#ff4a1a');
      break;
    }
    case 'quake': {
      for (let i = 0; i < 6; i++) {
        const sx = x - dir * i * 7, h = (p.h - i * 3) * (0.75 + ((t + i) % 3) * 0.14);
        for (let y = 0; y < h; y++) rect(g, y > h * 0.6 ? '#ffd23e' : i % 2 ? '#8a4a2a' : '#c8702a', sx - (h - y) * 0.22, FLOOR_Y - y, (h - y) * 0.44 + 1, 1);
      }
      glow(g, x, FLOOR_Y - 6, 28, '#ff8a2a');
      break;
    }
    case 'geyser': {
      const h = p.h * Math.min(1, (p.age - 16) / 6 + 0.35);
      for (let y = 0; y < h; y += 2) {
        const w = p.w * (0.62 + Math.sin(y / 9 + t / 2) * 0.16) * (y > h - 16 ? 1.35 : 1);
        rect(g, '#1b8fa8', x - w / 2, FLOOR_Y - y, w, 2);
        rect(g, '#5ff2d4', x - w / 3 + Math.sin(y / 7 - t / 3) * 3, FLOOR_Y - y, w / 2, 2);
        if ((y + t * 4) % 14 < 4) rect(g, '#eafffb', x - 3, FLOOR_Y - y, 6, 2);
      }
      glow(g, x, FLOOR_Y - h / 2, 40, '#2fe0c0', 0.2);
      break;
    }
    case 'hands': {
      for (const [dx, s] of [[-16, 0.8], [0, 1.15], [15, 0.9]]) {
        const h = p.h * s * Math.min(1, (p.age - 22) / 5 + 0.4);
        rect(g, '#2a0a14', x + dx - 3, FLOOR_Y - h, 7, h);
        for (let k = -2; k <= 2; k += 2) rect(g, '#2a0a14', x + dx + k * 2 - 1, FLOOR_Y - h - 7 - (k === 0 ? 3 : 0), 2, 10);
        rect(g, '#ff6a1f', x + dx, FLOOR_Y - h, 1, h * 0.8);
      }
      glow(g, x, FLOOR_Y - 14, 34, '#ff4a1a');
      break;
    }
    case 'bell': {
      const h = p.h;
      for (let i = 0; i < h; i += 1) {
        const w = p.w * 0.38 + Math.pow(i / h, 2) * p.w * 0.52;
        rect(g, '#b07a2a', x - w / 2, base - h + i, w, 1);
        rect(g, '#ffe08a', x - w / 2 + 3, base - h + i, w * 0.2, 1);
        rect(g, '#7a4e1c', x + w / 2 - 7, base - h + i, 7, 1);
      }
      rect(g, '#ffe08a', x - p.w / 2 - 3, base - 5, p.w + 6, 5);
      rect(g, '#7a4e1c', x - 6, base - h - 6, 12, 7);
      glow(g, x, cy, 60, '#ffcf4a', 0.25);
      break;
    }
    case 'blizzard': {
      for (let i = 0; i < 80; i++) {
        const px = x - p.w / 2 + ((i * 37 + t * 9) % p.w), py = base - p.h + ((i * 53 + t * 11) % p.h);
        line(g, i % 3 ? '#a6ecff' : '#ffffff', px, py, px - 5, py - 7, i % 7 === 0 ? 3 : 1);
      }
      glow(g, x, cy, 70, '#6ad8ff', 0.22);
      break;
    }
    case 'vortex': {
      for (let y = 0; y < p.h; y += 4) {
        const r = (p.w / 2) * (0.35 + (y / p.h) * 0.65);
        for (let i = 0; i < 10; i++) {
          const a = t / 4 + i * 0.63 + y * 0.09;
          rect(g, Math.sin(a) > 0 ? '#5ff2d4' : '#1b8fa8', x + Math.cos(a) * r, FLOOR_Y - y + Math.sin(a) * 4, 5, 2);
        }
      }
      glow(g, x, cy, 66, '#2fe0c0', 0.2);
      break;
    }
    case 'meteor': {
      for (let i = 6; i >= 1; i--) disc(g, i > 3 ? '#6a1a14' : '#e8521f', x - (p.vx / 100) * i * 4, cy + (p.vy / 100) * i * 2.4, p.w / 2 - i * 3);
      disc(g, '#3a1a20', x, cy, p.w / 2); disc(g, '#6a2a28', x - 4, cy - 4, p.w / 3);
      for (let i = 0; i < 5; i++) line(g, '#ffb22e', x, cy, x + Math.cos(i * 1.4 + 1) * p.w * 0.42, cy + Math.sin(i * 1.4 + 1) * p.w * 0.42, 1);
      glow(g, x, cy, p.w, '#ff5a1a');
      break;
    }
    default:
      disc(g, '#ffffff', x, cy, 6);
  }
}

/* ── the whip and other marks that belong to a move ────────────────────── */
export function drawMoveFx(g, f, mv, camX, t) {
  const x = f.x / 100 - camX, y = FLOOR_Y - f.y / 100, d = f.face;
  if (mv.anim === 'whip' && f.t >= mv.s - 2 && f.t < mv.s + mv.a + 6) {
    const k = Math.min(1, (f.t - mv.s + 3) / 4);
    let px = x + d * 30, py = y - 66;
    for (let i = 1; i <= 22; i++) {
      const u = (i / 22) * k;
      const nx = x + d * (30 + u * 106), ny = y - 66 + Math.sin(u * 9 - f.t * 0.8) * 8 * (1 - u * 0.5);
      line(g, '#1b8fa8', px, py, nx, ny, 4);
      line(g, '#eafffb', px, py, nx, ny, 1);
      px = nx; py = ny;
    }
    glow(g, px, py, 18, '#5ff2d4', 0.35);
  }
  const active = f.t >= mv.s && f.t < mv.s + mv.a;
  if (!active) return;
  if (mv.anim === 'flurry') {
    const col = LOOKS[f.char].color;
    for (let i = 0; i < 4; i++) {
      const yy = y - 30 - ((i * 37 + f.t * 23) % 70), x0 = x + d * (16 + ((i * 29 + f.t * 11) % 26));
      line(g, '#ffffff', x0, yy, x0 + d * 26, yy - 6, 2);
      line(g, col, x0 - d * 6, yy + 3, x0 + d * 18, yy - 3, 1);
    }
  }
  if (mv.anim === 'spin') {
    for (let i = 0; i < 26; i++) {
      const a = f.t * 0.5 + i * 0.13;
      rect(g, i % 2 ? '#fff3b0' : '#ffcf4a', x + d * 18 + Math.cos(a) * 40, y - 62 + Math.sin(a) * 40, 3, 3);
      rect(g, '#c88a1c', x + d * 18 - Math.cos(a) * 40, y - 62 - Math.sin(a) * 40, 2, 2);
    }
  }
  if (mv.anim === 'hammer') {
    glow(g, x + d * 44, y - 30, 52, '#ff7a1f', 0.4);
    for (let i = 0; i < 9; i++) rect(g, i % 2 ? '#ffd23e' : '#ff7a1f', x + d * (20 + i * 8), y - 4 - ((f.t * 3 + i * 5) % 22), 4, 4);
  }
  if (mv.fx === 'fire' && (mv.anim === 'rush' || mv.anim === 'rise' || mv.anim === 'flurry')) {
    for (let i = 0; i < 10; i++) disc(g, ['#fff6b0', '#ffb22e', '#e8521f'][i % 3], x - d * ((i * 7 + t * 3) % 40) + Math.sin(t + i) * 4, y - 18 - ((i * 23 + t * 5) % 70), 4 - (i % 3));
    glow(g, x, y - 50, 50, '#ff7a1f', 0.22);
  }
  if (mv.anim === 'slide' && mv.fx) {
    const c = mv.fx === 'ice' ? ['#ffffff', '#a6ecff'] : ['#eafffb', '#2fe0c0'];
    for (let i = 0; i < 12; i++) rect(g, c[i % 2], x - d * (i * 6), y - ((i * 7 + t * 4) % 14), 6 - i / 3, 3);
  }
}

/* ── motion trails ─────────────────────────────────────────────────────── */
// A crescent swept by a fist, foot or blade between two drawings, curving
// round the joint it swings from. Points are [x, y] on screen.
export function drawTrail(g, pivot, from, to, color, width, fade) {
  const a0 = Math.atan2(from[1] - pivot[1], from[0] - pivot[0]);
  let turn = Math.atan2(to[1] - pivot[1], to[0] - pivot[0]) - a0;
  if (turn > Math.PI) turn -= Math.PI * 2;
  if (turn < -Math.PI) turn += Math.PI * 2;
  const r0 = Math.hypot(from[0] - pivot[0], from[1] - pivot[1]);
  const r1 = Math.hypot(to[0] - pivot[0], to[1] - pivot[1]);
  const steps = Math.ceil(Math.max(Math.abs(turn) * Math.max(r0, r1), Math.hypot(to[0] - from[0], to[1] - from[1]))) + 1;
  g.globalAlpha = fade;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = a0 + turn * u, r = r0 + (r1 - r0) * u;
    const w = Math.max(1, Math.round(width * u));
    const x = pivot[0] + Math.cos(a) * r, y = pivot[1] + Math.sin(a) * r;
    rect(g, u > 0.72 ? '#ffffff' : color, x - w / 2, y - w / 2, w, w);
  }
  g.globalAlpha = 1;
}

/* ── last rites ────────────────────────────────────────────────────────── */
export const RITES = {
  kael: 'PYRE OF THE KEEP', nyra: 'SHATTERFROST', brakka: 'THE HAMMER FALLS', vex: 'THE LONG DARK',
  oru: 'THE FINAL TOLL', maris: 'THE DEEP TAKES', serrik: 'EXECUTION', morvath: 'UNMAKING'
};

// Draws the effect for frame t of a rite. Returns how the loser should look:
// { hide, lift, tint: 'ice'|'dark'|'burn'|null, squash }
export function drawRite(g, char, t, wx, lx, fx, camX) {
  const x = lx - camX, y = FLOOR_Y;
  const out = { hide: false, lift: 0, tint: null, squash: 1, shake: 0 };
  const hitAt = 108;
  if (t < 30) return out;
  switch (char) {
    case 'kael': {
      const k = Math.min(1, (t - 30) / 60);
      const h = 220 * k;
      for (let i = 0; i < 90; i++) {
        const yy = (i * 29 + t * 7) % Math.max(1, h);
        const w = 26 * (1 - yy / 240) + Math.sin(i + t / 3) * 5;
        disc(g, ['#fff6b0', '#ffb22e', '#e8521f', '#8a2a1c'][i % 4], x + Math.sin(i * 2.4 + t / 6) * w, y - yy, 2 + (i % 4));
      }
      glow(g, x, y - 60, 90, '#ff6a1a', 0.4 * k);
      out.tint = t > 70 ? 'dark' : 'burn';
      out.lift = k * 30;
      if (t > hitAt + 20) { out.hide = true; fx.burst(lx, 30, 4, 'ash', { speed: 3, up: 1, life: 50, g: 0.04 }); }
      out.shake = t < hitAt ? 2 : 0;
      break;
    }
    case 'nyra': {
      if (t < hitAt) {
        out.tint = t > 50 ? 'ice' : null;
        for (let i = 0; i < 40; i++) {
          const a = t / 8 + i, r = Math.max(10, 90 - (t - 30)) + (i % 5) * 4;
          rect(g, i % 2 ? '#ffffff' : '#a6ecff', x + Math.cos(a) * r, y - 50 + Math.sin(a) * r * 0.6, 3, 3);
        }
      } else {
        out.hide = true;
        if (t === hitAt) { fx.burst(lx, 55, 90, 'ice', { speed: 7, up: 2, g: 0.25, life: 70, size: 5 }); out.shake = 8; }
      }
      glow(g, x, y - 50, 60, '#6ad8ff', 0.2);
      break;
    }
    case 'brakka': {
      const drop = Math.min(1, Math.max(0, (t - 78) / 30));
      const hy = y - 250 + drop * drop * 220;
      if (t < hitAt + 46) {
        rect(g, '#4a2c22', x - 6, hy - 90, 12, 70);
        rect(g, '#5a606e', x - 44, hy - 30, 88, 44);
        rect(g, '#8b93a6', x - 44, hy - 30, 88, 9);
        rect(g, '#30343f', x - 44, hy + 5, 88, 9);
        rect(g, '#d69a3a', x - 12, hy - 30, 24, 44);
        glow(g, x, hy, 60, '#ff8a2a', 0.25);
      }
      if (t >= hitAt) {
        out.squash = 0.16;
        if (t === hitAt) { fx.burst(lx, 4, 60, 'spark', { speed: 8, up: 2, life: 40 }); fx.dust(lx, 30, 3); out.shake = 14; }
      }
      break;
    }
    case 'vex': {
      const k = Math.min(1, (t - 30) / 70);
      for (let i = 0; i < 46; i++) rect(g, '#0b0614', x - 46 * k + (i * 13) % Math.max(1, 92 * k), y - 4 + (i % 7), 14, 3);
      for (let i = 0; i < 14; i++) {
        const sx = x + Math.sin(i * 1.7 + t / 9) * 26, h = k * (40 + (i % 4) * 22);
        line(g, '#1c0f33', sx, y, sx + Math.sin(t / 7 + i) * 14, y - h, 5);
        rect(g, '#7dffb0', sx + Math.sin(t / 7 + i) * 14, y - h, 2, 2);
      }
      out.tint = 'dark';
      out.lift = -Math.max(0, t - hitAt) * 1.6;
      if (t > hitAt + 55) out.hide = true;
      break;
    }
    case 'oru': {
      const drop = Math.min(1, Math.max(0, (t - 72) / 36));
      const by = y - 330 + drop * drop * 330;
      drawShot(g, { k: 'bell', x: lx * 100, y: (y - by) * 100, w: 92, h: 104, delay: 0, vx: 0, face: 1 }, camX, t);
      if (t >= hitAt) {
        out.hide = true;
        if (t === hitAt) { fx.dust(lx, 30, 3); fx.ring(lx, 40, '#ffe08a', 7, 34); out.shake = 14; }
        if (t === hitAt + 30 || t === hitAt + 60) { fx.ring(lx, 50, '#ffe08a', 7, 34); out.shake = 6; }
      }
      break;
    }
    case 'maris': {
      const k = Math.min(1, (t - 30) / 55);
      const fade = t > hitAt + 40 ? Math.max(0, 1 - (t - hitAt - 40) / 30) : 1;
      g.globalAlpha = 0.6 * fade;
      for (let yy = 0; yy < 130 * k; yy += 3) {
        const w = 56 + Math.sin(yy / 10 + t / 6) * 9;
        rect(g, yy % 9 ? '#1b8fa8' : '#5ff2d4', x - w / 2, y - yy, w, 3);
      }
      g.globalAlpha = 1;
      for (let i = 0; i < 20; i++) rect(g, '#eafffb', x + Math.sin(i * 3 + t / 8) * 24, y - ((i * 17 + t * 2) % Math.max(1, 120 * k)), 2, 2);
      out.lift = k * 40 - Math.max(0, t - hitAt) * 1.4;
      if (t > hitAt + 55) out.hide = true;
      break;
    }
    case 'serrik': {
      if (t >= hitAt - 8 && t < hitAt + 24) {
        const k = Math.min(1, (t - hitAt + 8) / 6);
        line(g, '#ffffff', x - 90, y - 140, x - 90 + 190 * k, y - 140 + 170 * k, 7);
        line(g, '#ff4d5e', x - 90, y - 134, x - 90 + 190 * k, y - 134 + 170 * k, 2);
      }
      if (t >= hitAt) {
        out.tint = 'dark';
        if (t === hitAt) { fx.burst(lx, 60, 50, 'spark', { speed: 7, life: 30, streak: true }); out.shake = 12; }
      }
      break;
    }
    case 'morvath': {
      const k = Math.min(1, (t - 30) / 70);
      const mx = wx - camX;
      for (let i = 0; i < 60; i++) {
        const u = ((i / 60) + t / 40) % 1;
        rect(g, i % 3 ? '#ff6a1f' : '#ffd23e', x + (mx - x) * u + Math.sin(i + t / 5) * 10 * (1 - u), y - 60 + Math.sin(i * 2.2 + t / 7) * 26 * (1 - u), 3, 3);
      }
      glow(g, mx, y - 70, 70, '#ff4a1a', 0.35 * k);
      out.lift = k * 46;
      out.tint = t > 60 ? 'dark' : null;
      if (t > hitAt + 20) {
        out.hide = true;
        if (t === hitAt + 21) { fx.burst(lx, 90, 80, 'ash', { speed: 4, up: 1, g: 0.05, life: 90, size: 4 }); out.shake = 10; }
      }
      break;
    }
  }
  return out;
}
