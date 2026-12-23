// The painted places. Each has `back` (painted once), `live` (moving, behind the
// critters) and `props` (things with a base line, so critters pass behind them).
import { W, H, WALLS, FLOORS } from './data.js';
import { rng, hashStr } from './sim.js';
import { INK, shade } from './art-critter.js';

const TAU = Math.PI * 2;
const FONT = '"Bangers", "Inter", sans-serif';

/* ── Brushes ─────────────────────────────────────────────────────────── */
export function path(g, fill, draw, line = 4) {
  g.beginPath();
  draw();
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (line) { g.lineWidth = line; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke(); }
}
export const box = (g, x, y, w, h, fill, r = 6, line = 4) => path(g, fill, () => g.roundRect(x, y, w, h, r), line);
export const oval = (g, x, y, rx, ry, fill, line = 4) => path(g, fill, () => g.ellipse(x, y, rx, ry, 0, 0, TAU), line);
function grad(g, y0, y1, stops) {
  const fill = g.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([k, c]) => fill.addColorStop(k, c));
  return fill;
}
export function label(g, text, x, y, size, fill = '#fff', edge = INK) {
  g.font = size + 'px ' + FONT;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  if (edge) { g.lineWidth = size / 5; g.strokeStyle = edge; g.strokeText(text, x, y); }
  g.fillStyle = fill;
  g.fillText(text, x, y);
}

function sparkle(g, seed, n, x0, y0, w, h) {
  const r = rng(seed);
  g.fillStyle = 'rgba(255,255,255,0.95)';
  for (let i = 0; i < n; i++) {
    const s = 1 + r() * 2.2;
    g.fillRect(x0 + r() * w, y0 + r() * h, s, s);
  }
}

export function pine(g, x, y, s, tone = 0, seed = 1) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = 'rgba(50,70,140,0.16)';
  g.beginPath(); g.ellipse(0, 2, 56, 14, 0, 0, TAU); g.fill();
  box(g, -10, -34, 20, 36, '#7a5236', 4, 3.5);
  const greens = [['#2e7d5b', '#256a4d'], ['#3a8f6a', '#2f7a59'], ['#54859a', '#476f86']][tone];
  for (let i = 0; i < 3; i++) {
    const top = -92 - i * 46;
    const half = 66 - i * 14;
    const base = -28 - i * 44;
    path(g, greens[i % 2], () => { g.moveTo(0, top); g.quadraticCurveTo(half * 0.4, base - 30, half, base); g.quadraticCurveTo(0, base + 14, -half, base); g.quadraticCurveTo(-half * 0.4, base - 30, 0, top); }, 3.5);
    path(g, '#f7fbff', () => {
      g.moveTo(0, top);
      g.quadraticCurveTo(half * 0.34, top + 34, half * 0.52, top + 44);
      g.quadraticCurveTo(half * 0.24, top + 38, half * 0.14, top + 48);
      g.quadraticCurveTo(-half * 0.12, top + 34, -half * 0.5, top + 46);
      g.quadraticCurveTo(-half * 0.3, top + 30, 0, top);
    }, 0);
  }
  g.restore();
  void seed;
}

function mountains(g, base, seed, colour, cap, height) {
  const r = rng(seed);
  let x = -200;
  while (x < W + 100) {
    const w = 320 + r() * 300;
    const h = height * (0.6 + r() * 0.55);
    const px = x + w / 2 + (r() - 0.5) * 80;
    path(g, colour, () => { g.moveTo(x, base); g.lineTo(px, base - h); g.lineTo(x + w, base); }, 0);
    const k = 0.34;
    const lx = px + (x - px) * k, rx = px + (x + w - px) * k, cy = base - h * (1 - k);
    path(g, cap, () => { g.moveTo(px, base - h); g.lineTo(rx, cy); g.lineTo(px + (rx - px) * 0.45, cy - 14); g.lineTo(px, cy + 10); g.lineTo(px + (lx - px) * 0.5, cy - 12); g.lineTo(lx, cy); }, 0);
    x += w * 0.62;
  }
}

function snowfield(g, top, seed) {
  path(g, grad(g, top, H, [[0, '#dfeeff'], [0.35, '#f4f9ff'], [1, '#d5e6fb']]), () => {
    g.moveTo(-10, top + 20);
    g.bezierCurveTo(W * 0.2, top - 30, W * 0.35, top + 34, W * 0.55, top + 6);
    g.bezierCurveTo(W * 0.75, top - 24, W * 0.9, top + 30, W + 10, top);
    g.lineTo(W + 10, H + 10);
    g.lineTo(-10, H + 10);
  }, 4);
  const r = rng(seed);
  for (let i = 0; i < 26; i++) {
    const x = r() * W, y = top + 50 + r() * (H - top - 60);
    g.strokeStyle = 'rgba(130,165,215,0.38)';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.ellipse(x, y, 26 + r() * 70, 7 + r() * 9, 0, Math.PI * 1.1, Math.PI * 1.9);
    g.stroke();
  }
  sparkle(g, seed + 9, 260, 0, top + 20, W, H - top - 20);
}

// A trodden path leading off the edge of a place.
function trail(g, pts, width) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [w, c] of [[width + 10, 'rgba(120,150,205,0.3)'], [width, '#cfe0f7']]) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.stroke();
  }
}

export function signpost(g, x, y, text, dir) {
  box(g, x - 6, y - 74, 12, 76, '#8a5a3b', 3, 3);
  const w = 26 + text.length * 12;
  path(g, '#ffdf7e', () => {
    const l = x - w / 2, rt = x + w / 2, t = y - 104, b = y - 66, m = (t + b) / 2;
    if (dir < 0) { g.moveTo(l - 16, m); g.lineTo(l, t); g.lineTo(rt, t); g.lineTo(rt, b); g.lineTo(l, b); }
    else if (dir > 0) { g.moveTo(rt + 16, m); g.lineTo(rt, b); g.lineTo(l, b); g.lineTo(l, t); g.lineTo(rt, t); }
    else { g.moveTo(l, t); g.lineTo(rt, t); g.lineTo(rt, b); g.lineTo(x, b + 16); g.lineTo(l, b); }
  }, 3.5);
  label(g, text, x, y - 84, 23, INK, null);
}

function lampPost(g, x, y) {
  g.fillStyle = 'rgba(50,70,140,0.18)';
  g.beginPath(); g.ellipse(x, y + 2, 28, 8, 0, 0, TAU); g.fill();
  box(g, x - 6, y - 140, 12, 142, '#3b4670', 3, 3.5);
  box(g, x - 16, y - 8, 32, 14, '#3b4670', 4, 3.5);
  path(g, '#ffe9a0', () => { g.moveTo(x - 17, y - 176); g.lineTo(x + 17, y - 176); g.lineTo(x + 12, y - 140); g.lineTo(x - 12, y - 140); }, 3.5);
  path(g, '#3b4670', () => { g.moveTo(x - 24, y - 174); g.lineTo(x, y - 196); g.lineTo(x + 24, y - 174); }, 3.5);
  oval(g, x, y - 197, 14, 6, '#fff', 3);
}

// A snow-roofed building. (x, y) is the bottom-left corner.
function house(g, x, y, w, h, wall, roof, sign) {
  g.fillStyle = 'rgba(50,70,140,0.18)';
  g.beginPath(); g.ellipse(x + w / 2, y + 2, w * 0.62, 16, 0, 0, TAU); g.fill();
  box(g, x, y - h, w, h, wall, 8);
  g.strokeStyle = shade(wall, -0.18);
  g.lineWidth = 3;
  for (let py = y - h + 22; py < y - 8; py += 22) { g.beginPath(); g.moveTo(x + 6, py); g.lineTo(x + w - 6, py); g.stroke(); }
  path(g, roof, () => { g.moveTo(x - 30, y - h + 8); g.lineTo(x + w / 2, y - h - w * 0.42); g.lineTo(x + w + 30, y - h + 8); }, 4);
  path(g, '#fbfdff', () => {
    const top = y - h - w * 0.42;
    g.moveTo(x - 36, y - h + 10);
    g.lineTo(x + w / 2, top - 8);
    g.lineTo(x + w + 36, y - h + 10);
    g.quadraticCurveTo(x + w + 6, y - h + 14, x + w - 6, y - h - 6);
    g.lineTo(x + w / 2, top + 26);
    g.lineTo(x + 6, y - h - 6);
    g.quadraticCurveTo(x - 6, y - h + 14, x - 36, y - h + 10);
  }, 4);
  // door
  const dw = Math.min(62, w * 0.36);
  path(g, '#6d4430', () => g.roundRect(x + w / 2 - dw / 2, y - 92, dw, 92, [dw / 2, dw / 2, 4, 4]));
  oval(g, x + w / 2 + dw / 4, y - 42, 5, 5, '#ffd34d', 2);
  // windows
  if (w > 140) {
    for (const wx of [x + 14, x + w - 52]) {
      box(g, wx, y - 96, 38, 42, '#ffe08a', 6, 3.5);
      g.strokeStyle = INK; g.lineWidth = 3;
      g.beginPath(); g.moveTo(wx + 19, y - 96); g.lineTo(wx + 19, y - 54); g.moveTo(wx, y - 75); g.lineTo(wx + 38, y - 75); g.stroke();
      oval(g, wx + 19, y - 52, 24, 6, '#fff', 3);
    }
  }
  if (sign) {
    box(g, x + w / 2 - w * 0.46, y - h + 6, w * 0.92, 40, '#fff3d6', 10, 3.5);
    label(g, sign, x + w / 2, y - h + 27, Math.min(26, (w * 1.5) / sign.length + 6), INK, null);
  }
}

function smoke(g, x, y, t, seed = 0) {
  for (let i = 0; i < 5; i++) {
    const k = (t * 0.16 + i / 5 + seed) % 1;
    g.fillStyle = 'rgba(255,255,255,' + (0.75 * (1 - k)).toFixed(3) + ')';
    g.beginPath();
    g.arc(x + Math.sin(k * 5 + i) * 14 + k * 30, y - k * 110, 9 + k * 18, 0, TAU);
    g.fill();
  }
}

function icicle(g, x, y, len, fill) {
  path(g, fill, () => { g.moveTo(x - 9, y); g.quadraticCurveTo(x - 3, y + len * 0.6, x, y + len); g.quadraticCurveTo(x + 3, y + len * 0.6, x + 9, y); }, 2.5);
}

/* ── Sky (drawn every frame, so it can turn to night) ────────────────── */
export function sky(g, t, night, placeId) {
  const mix = (a, b) => {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const f = (s) => Math.round(((pa >> s) & 255) + (((pb >> s) & 255) - ((pa >> s) & 255)) * night);
    return 'rgb(' + f(16) + ',' + f(8) + ',' + f(0) + ')';
  };
  g.fillStyle = grad(g, -200, 560, [[0, mix('#6fb8f5', '#0d1140')], [0.65, mix('#b9e2ff', '#28306e')], [1, mix('#ffe7d1', '#5a4a8c')]]);
  g.fillRect(-20, -600, W + 40, 1500);
  if (night > 0.3) {
    const r = rng(77);
    g.fillStyle = '#fff';
    for (let i = 0; i < 140; i++) {
      const x = r() * W, y = r() * 430 - 80;
      g.globalAlpha = night * (0.5 + 0.5 * Math.sin(t * (0.5 + r() * 2) + i));
      g.fillRect(x, y, 2.6, 2.6);
    }
    g.globalAlpha = 1;
    oval(g, 1330, 96, 40, 40, '#fdf6d8', 0);
    oval(g, 1346, 84, 34, 34, mix('#6fb8f5', '#171c52'), 0);
    // aurora, brightest up on the ridge
    const strength = (placeId === 'ridge' ? 0.55 : 0.22) * night;
    g.save();
    g.globalCompositeOperation = 'lighter';
    ['#2cff9a', '#39d5ff', '#a066ff'].forEach((c, band) => {
      for (let x = 0; x <= W; x += 26) {
        const y = 70 + band * 52 + Math.sin(x * 0.0048 + t * 0.35 + band * 2) * 46 + Math.sin(x * 0.013 - t * 0.6) * 14;
        const hgt = 90 + Math.sin(x * 0.02 + t + band) * 40;
        g.globalAlpha = strength * (0.45 + 0.35 * Math.sin(x * 0.009 + t * 0.7 + band * 4));
        const fill = g.createLinearGradient(0, y - hgt, 0, y + 24);
        fill.addColorStop(0, 'rgba(0,0,0,0)');
        fill.addColorStop(0.8, c);
        fill.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = fill;
        g.fillRect(x, y - hgt, 27, hgt + 24);
      }
    });
    g.restore();
  } else {
    oval(g, 1340, 100, 46, 46, '#fff4a8', 0);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 4; i++) {
      const x = ((i * 480 + t * (7 + i)) % (W + 400)) - 200;
      const y = 70 + (i % 3) * 55;
      g.beginPath();
      g.ellipse(x, y, 74, 24, 0, 0, TAU);
      g.ellipse(x + 40, y - 18, 40, 26, 0, 0, TAU);
      g.ellipse(x - 36, y - 10, 34, 20, 0, 0, TAU);
      g.fill();
    }
  }
}

/* ── Outdoor places ──────────────────────────────────────────────────── */
const square = {
  back(g) {
    mountains(g, 470, 4, '#9fb8e6', '#eef5ff', 300);
    mountains(g, 500, 11, '#bdd2f3', '#fbfdff', 190);
    for (let x = 20; x < W; x += 74) pine(g, x + (x % 37), 474 + (x % 23), 0.62, 2);
    snowfield(g, 456, 3);
    trail(g, [[800, 590], [800, 920]], 150);
    trail(g, [[-40, 705], [500, 660], [800, 650], [1100, 660], [1640, 705]], 96);
    trail(g, [[300, 520], [520, 640]], 60);
    trail(g, [[575, 515], [650, 630]], 56);
    trail(g, [[1050, 515], [950, 640]], 56);
    trail(g, [[1310, 520], [1080, 640]], 60);
    // path up to the ridge
    path(g, '#d9e8fb', () => { g.moveTo(1010, 505); g.bezierCurveTo(1100, 430, 990, 400, 1080, 330); g.lineTo(1102, 340); g.bezierCurveTo(1040, 410, 1150, 440, 1096, 505); }, 3);
    signpost(g, 1090, 478, 'RIDGE', 0);
    house(g, 205, 505, 190, 160, '#8ecbe8', '#3f6fb0', 'THE THIMBLE');
    house(g, 1215, 505, 190, 160, '#f2a98a', '#b4503e', 'WARM KETTLE');
    house(g, 515, 505, 120, 112, '#c99b6d', '#7b4b36', '');
    signpost(g, 575, 394, 'HOME', 0);
    // the bell tower
    const bx = 800;
    for (const x of [bx - 120, bx + 96]) box(g, x, 230, 26, 340, '#9a6440', 4);
    box(g, bx - 160, 540, 320, 40, '#8b96b8', 10);
    oval(g, bx, 540, 170, 14, '#fbfdff', 3.5);
    box(g, bx - 132, 232, 264, 28, '#7b4b36', 6);
    path(g, '#b4503e', () => { g.moveTo(bx - 178, 240); g.lineTo(bx, 108); g.lineTo(bx + 178, 240); });
    path(g, '#fbfdff', () => { g.moveTo(bx - 190, 244); g.lineTo(bx, 98); g.lineTo(bx + 190, 244); g.quadraticCurveTo(bx + 120, 232, bx + 96, 208); g.quadraticCurveTo(bx + 40, 216, bx, 140); g.quadraticCurveTo(bx - 50, 214, bx - 98, 206); g.quadraticCurveTo(bx - 130, 236, bx - 190, 244); });
    for (let x = bx - 120; x <= bx + 120; x += 30) icicle(g, x, 258, 18 + (Math.abs(x) % 3) * 8, '#d9f1ff');
    label(g, 'SNOWBELL COVE', bx, 556, 30, '#fff');
    pine(g, 70, 540, 1.25, 0);
    pine(g, 1540, 545, 1.3, 1);
    pine(g, 140, 500, 0.9, 1);
    pine(g, 1470, 500, 0.95, 0);
    signpost(g, 112, 640, 'POND', -1);
    signpost(g, 1486, 640, 'WOODS', 1);
    signpost(g, 930, 872, 'HARBOR', 0);
  },
  live(g, t) {
    smoke(g, 1370, 372, t);
    smoke(g, 245, 372, t, 0.5);
    // the great snowbell
    g.save();
    g.translate(800, 262);
    g.rotate(Math.sin(t * 0.9) * 0.06);
    box(g, -5, 0, 10, 40, '#5a3a2a', 2, 3);
    path(g, '#ffd14a', () => { g.moveTo(-28, 40); g.bezierCurveTo(-70, 60, -52, 150, -92, 176); g.lineTo(92, 176); g.bezierCurveTo(52, 150, 70, 60, 28, 40); g.quadraticCurveTo(0, 26, -28, 40); });
    box(g, -100, 170, 200, 26, '#f0b32e', 12);
    oval(g, Math.sin(t * 0.9 + 1) * 10, 206, 16, 16, '#c78a1f');
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath(); g.ellipse(-32, 100, 9, 44, 0.2, 0, TAU); g.fill();
    label(g, '❄', 0, 118, 54, '#fff', '#c78a1f');
    g.restore();
  },
  props: [
    { y: 521, draw: (g) => lampPost(g, 470, 520) },
    { y: 521, draw: (g) => lampPost(g, 1130, 520) },
    { y: 736, draw: (g) => lampPost(g, 350, 735) },
    { y: 746, draw: (g) => lampPost(g, 1260, 745) },
    {
      y: 628,
      draw(g) {
        for (const x of [1016, 1110]) box(g, x, 540, 12, 90, '#8a5a3b', 3, 3.5);
        box(g, 1006, 512, 124, 88, '#c48a5a', 8);
        oval(g, 1068, 512, 72, 9, '#fbfdff', 3);
        for (const [x, y, c] of [[1018, 526, '#fff'], [1056, 532, '#ffe58a'], [1092, 524, '#bfe3ff'], [1040, 566, '#ffc2cf']]) {
          box(g, x, y, 28, 30, c, 2, 2);
          oval(g, x + 14, y + 3, 3, 3, '#e0455a', 0);
        }
      }
    }
  ]
};

const pond = {
  back(g) {
    mountains(g, 450, 21, '#9fb8e6', '#eef5ff', 260);
    for (let x = 0; x < W; x += 66) pine(g, x + (x % 29), 436 + (x % 19), 0.72, x % 3 ? 0 : 2);
    snowfield(g, 440, 8);
    // the ice
    oval(g, 800, 690, 590, 168, '#dcefff', 0);
    oval(g, 800, 690, 560, 152, grad(g, 540, 845, [[0, '#8fd3f4'], [0.5, '#b9e8fb'], [1, '#7cc4ee']]), 6);
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.lineCap = 'round';
    const r = rng(5);
    for (let i = 0; i < 40; i++) {
      const x = 340 + r() * 920, y = 590 + r() * 210;
      g.lineWidth = 2 + r() * 3;
      g.beginPath(); g.ellipse(x, y, 20 + r() * 80, 8 + r() * 22, r(), r() * 6, r() * 6 + 1.6); g.stroke();
    }
    trail(g, [[1650, 700], [1360, 700]], 90);
    signpost(g, 1482, 636, 'TOWN', 1);
    // skate hut
    house(g, 430, 505, 170, 112, '#d8677a', '#6d3f57', 'LOOP SKATE');
    for (const [x, c] of [[620, '#ffd34d'], [662, '#7ad0a0']]) {
      path(g, c, () => g.roundRect(x, 468, 26, 30, [10, 10, 3, 3]), 3);
      box(g, x - 4, 496, 38, 6, '#c9d4e8', 3, 2.5);
    }
  },
  live(g, t) {
    g.fillStyle = '#fff';
    const r = rng(31);
    for (let i = 0; i < 24; i++) {
      const x = 330 + r() * 940, y = 570 + r() * 240;
      g.globalAlpha = Math.max(0, Math.sin(t * 1.4 + i * 2.1)) * 0.9;
      g.fillRect(x - 6, y, 12, 2.4);
      g.fillRect(x - 1, y - 5, 2.4, 12);
    }
    g.globalAlpha = 1;
    smoke(g, 562, 372, t, 0.3);
  },
  props: [
    { y: 521, draw: (g) => pine(g, 235, 520, 1.2, 1) },
    { y: 506, draw: (g) => lampPost(g, 1340, 505) },
    { y: 781, draw: (g) => pine(g, 1240, 888, 0.62, 0) },
    { y: 791, draw: (g) => lampPost(g, 190, 790) }
  ]
};

const woods = {
  back(g) {
    mountains(g, 470, 33, '#a9bfe8', '#eef5ff', 230);
    for (let x = -10; x < W; x += 58) pine(g, x + (x % 31), 430 + (x % 41), 1.0, 2);
    for (let x = 30; x < W; x += 96) pine(g, x + (x % 43), 486 + (x % 17), 1.15, x % 2);
    snowfield(g, 490, 14);
    trail(g, [[-40, 705], [500, 690], [1085, 640]], 90);
    trail(g, [[1650, 705], [1360, 700], [1085, 640]], 90);
    signpost(g, 114, 636, 'TOWN', -1);
    signpost(g, 1484, 636, 'RIDGE', 1);
    g.strokeStyle = 'rgba(100,130,190,0.45)';
    g.lineWidth = 7;
    for (let i = 0; i < 12; i++) { g.beginPath(); g.ellipse(640 + i * 30, 760 + (i % 2) * 16, 6, 9, 0.5, 0, TAU); g.stroke(); }
  },
  live(g, t) {
    // lanterns and bells swinging on the range
    for (let i = 0; i < 4; i++) {
      const x = 950 + i * 90;
      g.save();
      g.translate(x, 352);
      g.rotate(Math.sin(t * 1.6 + i * 1.7) * 0.18);
      g.strokeStyle = INK; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 46); g.stroke();
      if (i % 2) path(g, '#ffd14a', () => { g.moveTo(-10, 46); g.quadraticCurveTo(-22, 80, -28, 84); g.lineTo(28, 84); g.quadraticCurveTo(22, 80, 10, 46); }, 3.5);
      else box(g, -18, 46, 36, 42, '#ff7a63', 12, 3.5);
      g.restore();
    }
  },
  props: [
    {
      y: 562,
      draw(g) {
        g.fillStyle = 'rgba(50,70,140,0.18)';
        g.beginPath(); g.ellipse(1085, 560, 220, 16, 0, 0, TAU); g.fill();
        for (const x of [906, 1246]) box(g, x, 320, 20, 240, '#9a6440', 4);
        box(g, 890, 328, 392, 26, '#7b4b36', 6);
        oval(g, 1085, 326, 200, 12, '#fbfdff', 3.5);
        box(g, 910, 484, 352, 76, '#c48a5a', 8);
        for (let x = 934; x < 1250; x += 44) box(g, x, 490, 22, 64, '#a86f45', 4, 2.5);
        for (const x of [970, 1008, 1046]) oval(g, x, 478, 18, 16, '#fff', 3.5);
        box(g, 1002, 272, 168, 46, '#fff3d6', 10, 3.5);
        label(g, 'SNOW TOSS', 1086, 296, 30, '#2563a8', null);
      }
    },
    { y: 561, draw: (g) => pine(g, 330, 560, 1.35, 0) },
    { y: 641, draw: (g) => pine(g, 1410, 640, 1.45, 1) },
    { y: 801, draw: (g) => pine(g, 520, 800, 1.0, 0) }
  ]
};

const HORIZON = 300;
const SHORE = [[-10, 420], [1010, 425], [1060, 520], [1040, 600], [960, 705], [600, 735], [300, 720], [-10, 760]];
const harbor = {
  back(g) {
    mountains(g, HORIZON + 4, 41, '#9fb8e6', '#eef5ff', 170);
    path(g, grad(g, HORIZON, H, [[0, '#5fa8d8'], [1, '#1f5f9e']]), () => g.rect(-10, HORIZON, W + 20, H - HORIZON + 10), 0);
    // lighthouse on its rock
    oval(g, 1320, 420, 190, 46, '#7c87a8');
    oval(g, 1320, 396, 170, 30, '#fbfdff');
    path(g, '#fff', () => { g.moveTo(1240, 396); g.lineTo(1262, 190); g.lineTo(1318, 190); g.lineTo(1340, 396); });
    for (let i = 0; i < 3; i++) path(g, '#e0455a', () => { const y = 224 + i * 62; g.moveTo(1259 - i * 6.5, y); g.lineTo(1321 + i * 6.5, y); g.lineTo(1324 + i * 6.5, y + 30); g.lineTo(1256 - i * 6.5, y + 30); }, 3);
    box(g, 1256, 156, 68, 38, '#ffe58a', 4);
    path(g, '#3b4670', () => { g.moveTo(1246, 160); g.lineTo(1290, 118); g.lineTo(1334, 160); });
    // shore
    path(g, '#f4f9ff', () => SHORE.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)), 6);
    sparkle(g, 19, 160, 20, 440, 940, 250);
    // pier
    for (let x = 1060; x <= 1300; x += 60) box(g, x, 620, 18, 76, '#6d4430', 4, 3.5);
    box(g, 1010, 556, 310, 86, '#c48a5a', 6);
    g.strokeStyle = shade('#c48a5a', -0.25); g.lineWidth = 3;
    for (let x = 1046; x < 1310; x += 34) { g.beginPath(); g.moveTo(x, 560); g.lineTo(x, 638); g.stroke(); }
    trail(g, [[800, 420], [800, 520], [500, 610]], 74);
    signpost(g, 960, 470, 'TOWN', 0);
    house(g, 135, 505, 210, 150, '#86b89a', '#3f6b6a', 'POST OFFICE');
    box(g, 392, 446, 42, 52, '#e0455a', 12);
    box(g, 402, 462, 22, 6, INK, 2, 0);
    box(g, 408, 498, 10, 26, '#3b4670', 2, 3);
  },
  live(g, t) {
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.lineWidth = 4;
    g.lineCap = 'round';
    const r = rng(12);
    for (let i = 0; i < 46; i++) {
      const y = 330 + r() * 560, x = r() * W + Math.sin(t * 0.7 + i) * 26;
      const onShore = x < 1080 && y > 400 && y < 750;
      const onPier = x > 1000 && x < 1330 && y > 550 && y < 700;
      if (onShore || onPier) continue;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 18, y - 7, x + 36, y); g.stroke();
    }
    // floes and a little boat
    for (const [x, y, rx] of [[1420, 700, 60], [1180, 800, 84], [520, 830, 66], [1490, 520, 44]]) {
      const bob = Math.sin(t * 0.9 + x) * 5;
      oval(g, x + bob, y + bob * 0.6, rx, rx * 0.3, '#eaf7ff', 3.5);
    }
    const bob = Math.sin(t * 1.1) * 6;
    g.save();
    g.translate(1440, 640 + bob);
    g.rotate(Math.sin(t * 0.8) * 0.04);
    path(g, '#e0705a', () => { g.moveTo(-80, -10); g.lineTo(80, -10); g.lineTo(52, 30); g.lineTo(-52, 30); });
    box(g, -5, -110, 9, 102, '#8a5a3b', 2, 3);
    path(g, '#fff3d6', () => { g.moveTo(6, -106); g.quadraticCurveTo(76, -70, 68, -26); g.lineTo(6, -26); });
    g.restore();
    // lighthouse beam
    g.save();
    g.globalCompositeOperation = 'lighter';
    const a = t * 0.8;
    const beam = g.createRadialGradient(1290, 175, 10, 1290, 175, 420);
    beam.addColorStop(0, 'rgba(255,238,150,0.28)');
    beam.addColorStop(1, 'rgba(255,238,150,0)');
    g.fillStyle = beam;
    g.beginPath(); g.moveTo(1290, 175); g.arc(1290, 175, 420, a, a + 0.32); g.closePath(); g.fill();
    g.restore();
    smoke(g, 310, 352, t, 0.7);
  },
  props: [
    { y: 536, draw: (g) => lampPost(g, 590, 535) },
    { y: 681, draw: (g) => lampPost(g, 255, 680) }
  ]
};

const ridge = {
  back(g) {
    mountains(g, 560, 51, '#8ea6da', '#e6f0ff', 330);
    mountains(g, 610, 58, '#b4c9ef', '#fbfdff', 200);
    for (let x = 0; x < W; x += 52) pine(g, x + (x % 23), 590 + (x % 31), 0.45, 2);
    snowfield(g, 525, 27);
    trail(g, [[800, 930], [800, 720], [1170, 630]], 110);
    trail(g, [[1650, 720], [1300, 700], [1000, 710]], 90);
    signpost(g, 1482, 650, 'WOODS', 1);
    signpost(g, 932, 866, 'TOWN', 0);
    // rope fence along the edge
    for (let x = 500; x <= 1000; x += 100) box(g, x, 500, 12, 44, '#8a5a3b', 3, 3);
    g.strokeStyle = INK; g.lineWidth = 3;
    for (let x = 506; x < 1000; x += 100) { g.beginPath(); g.moveTo(x, 510); g.quadraticCurveTo(x + 50, 532, x + 100, 510); g.stroke(); }
    // ice arch for the chimes
    path(g, '#a9def7', () => { g.moveTo(1040, 560); g.bezierCurveTo(1030, 260, 1320, 260, 1310, 560); g.lineTo(1262, 560); g.bezierCurveTo(1270, 340, 1080, 340, 1088, 560); }, 5);
    path(g, '#f7fbff', () => { g.moveTo(1052, 400); g.bezierCurveTo(1090, 300, 1262, 300, 1298, 400); g.bezierCurveTo(1240, 330, 1110, 330, 1052, 400); }, 3);
    box(g, 1096, 262, 160, 44, '#fff3d6', 10, 3.5);
    label(g, 'ICICLE CHIMES', 1176, 285, 25, '#2563a8', null);
  },
  live(g, t) {
    for (let i = 0; i < 6; i++) {
      const x = 1107 + i * 28;
      const len = 46 + i * 9;
      const y = 372 - Math.sin((i / 5) * Math.PI) * 26;
      icicle(g, x, y, len, 'hsl(' + (188 + i * 16) + ', 85%, ' + (76 + Math.sin(t * 2 + i) * 6) + '%)');
    }
  },
  props: [
    {
      y: 606,
      draw(g) {
        g.fillStyle = 'rgba(50,70,140,0.2)';
        g.beginPath(); g.ellipse(400, 604, 56, 12, 0, 0, TAU); g.fill();
        g.lineCap = 'round';
        for (const dx of [-34, 0, 34]) {
          g.strokeStyle = INK; g.lineWidth = 12; g.beginPath(); g.moveTo(400, 540); g.lineTo(400 + dx, 602); g.stroke();
          g.strokeStyle = '#8a5a3b'; g.lineWidth = 6; g.stroke();
        }
        g.save();
        g.translate(400, 532);
        g.rotate(-0.5);
        box(g, -46, -17, 92, 34, '#c9a24a', 8);
        box(g, 36, -21, 26, 42, '#3b4670', 6);
        box(g, -62, -10, 18, 20, '#3b4670', 4);
        g.restore();
      }
    },
    { y: 761, draw: (g) => pine(g, 1220, 866, 0.6, 1) },
    { y: 581, draw: (g) => pine(g, 110, 580, 1.3, 0) },
    { y: 571, draw: (g) => pine(g, 1490, 570, 1.2, 1) }
  ]
};

/* ── Indoor places ───────────────────────────────────────────────────── */
const WALL_Y = 520;

export function room(g, wallId, floorId) {
  const wall = WALLS.find((w) => w.id === wallId) || WALLS[0];
  const floor = FLOORS.find((f) => f.id === floorId) || FLOORS[0];
  g.fillStyle = wall.a;
  g.fillRect(-10, -600, W + 20, WALL_Y + 600);
  if (wall.id === 'wall_pine') {
    g.strokeStyle = wall.b; g.lineWidth = 6;
    for (let x = 40; x < W; x += 80) { g.beginPath(); g.moveTo(x, -600); g.lineTo(x, WALL_Y); g.stroke(); }
  } else {
    g.fillStyle = wall.b;
    for (let x = 30; x < W; x += 110) g.fillRect(x, -600, 44, WALL_Y + 600);
    const r = rng(hashStr(wall.id));
    g.fillStyle = wall.id === 'wall_aurora' ? 'rgba(140,255,210,0.7)' : 'rgba(255,255,255,0.6)';
    for (let i = 0; i < 90; i++) { g.beginPath(); g.arc(r() * W, r() * (WALL_Y - 40), 3 + r() * 4, 0, TAU); g.fill(); }
  }
  g.fillStyle = floor.a;
  g.fillRect(-10, WALL_Y, W + 20, H - WALL_Y + 600);
  g.strokeStyle = floor.b;
  if (floor.id === 'floor_plank') {
    g.lineWidth = 4;
    for (let y = WALL_Y + 40, row = 0; y < H + 200; y += 46, row++) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
      for (let x = (row % 3) * 110; x < W; x += 330) { g.beginPath(); g.moveTo(x, y - 46); g.lineTo(x, y); g.stroke(); }
    }
  } else if (floor.id === 'floor_check') {
    g.fillStyle = floor.b;
    for (let y = WALL_Y, row = 0; y < H + 200; y += 64, row++) for (let x = (row % 2) * 80; x < W; x += 160) g.fillRect(x, y, 80, 64);
  } else {
    g.fillStyle = floor.b;
    const r = rng(hashStr(floor.id));
    for (let i = 0; i < 700; i++) g.fillRect(r() * W, WALL_Y + r() * (H - WALL_Y), 7, 4);
    g.strokeStyle = 'rgba(255,230,160,0.8)';
    g.lineWidth = 6;
    g.strokeRect(46, WALL_Y + 34, W - 92, H - WALL_Y - 62);
  }
  box(g, -20, WALL_Y - 12, W + 40, 20, '#7b4b36', 4);
}

function doormat(g) {
  box(g, 700, 858, 200, 60, '#8a5a3b', 12);
  label(g, 'OUTSIDE ▼', 800, 880, 28, '#fff3d6');
}

function indoorWindow(g, x, y, night) {
  box(g, x, y, 150, 120, night > 0.5 ? '#28306e' : '#b9e2ff', 14, 6);
  g.fillStyle = '#fbfdff';
  g.beginPath(); g.moveTo(x + 6, y + 114); g.quadraticCurveTo(x + 50, y + 70, x + 90, y + 100); g.quadraticCurveTo(x + 120, y + 80, x + 144, y + 100); g.lineTo(x + 144, y + 114); g.fill();
  if (night > 0.5) oval(g, x + 110, y + 30, 14, 14, '#fdf6d8', 0);
  g.strokeStyle = INK; g.lineWidth = 6;
  g.beginPath(); g.moveTo(x + 75, y); g.lineTo(x + 75, y + 120); g.moveTo(x, y + 60); g.lineTo(x + 150, y + 60); g.stroke();
  box(g, x - 14, y + 116, 178, 16, '#7b4b36', 5);
}

const shop = {
  back(g) {
    room(g, 'wall_sky', 'floor_plank');
    label(g, 'THE THIMBLE', 800, 150, 66, '#fff');
    // shelves of fabric behind the counter
    for (const y of [268, 366]) {
      box(g, 660, y, 280, 16, '#8a5a3b', 4);
      for (let i = 0; i < 7; i++) box(g, 668 + i * 38, y - 62 + (i % 3) * 8, 30, 62 - (i % 3) * 8, ['#e0455a', '#3f7ad9', '#ffb02e', '#63b37a', '#8e6bd6', '#f56fa1', '#1fa8a0'][i], 10, 3);
    }
    // mirror
    path(g, '#c9a24a', () => g.roundRect(498, 268, 124, 262, [62, 62, 10, 10]), 5);
    path(g, grad(g, 280, 520, [[0, '#eafaff'], [1, '#a9d8f5']]), () => g.roundRect(512, 282, 96, 236, [48, 48, 6, 6]), 3);
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.moveTo(530, 390); g.lineTo(570, 320); g.moveTo(532, 440); g.lineTo(556, 400); g.stroke();
    label(g, 'MIRROR', 560, 244, 26, '#fff');
    // home things shelf
    box(g, 1096, 270, 340, 262, '#b07a4f', 10);
    for (const y of [350, 438]) box(g, 1096, y, 340, 12, '#8a5a3b', 3, 3);
    for (const [x, y, c, w, h] of [[1120, 302, '#ffcf3d', 40, 48], [1196, 314, '#63b37a', 54, 36], [1290, 298, '#e0455a', 36, 52], [1360, 318, '#a9d8f5', 50, 32], [1124, 392, '#8e6bd6', 70, 46], [1240, 400, '#fff3d6', 46, 38], [1330, 388, '#f56fa1', 70, 50], [1130, 476, '#3f7ad9', 90, 54], [1280, 482, '#ffb02e', 110, 48]]) box(g, x, y, w, h, c, 12, 3.5);
    label(g, 'HOME THINGS', 1266, 244, 30, '#fff');
    indoorWindow(g, 120, 130, 0);
    doormat(g);
  },
  props: [
    {
      y: 612,
      draw(g) {
        box(g, 690, 520, 220, 92, '#c48a5a', 12);
        box(g, 678, 508, 244, 24, '#8a5a3b', 8);
        label(g, '✂  STITCH  ✂', 800, 572, 26, '#fff3d6');
      }
    },
    {
      y: 614,
      draw(g) {
        for (const x of [122, 370]) box(g, x, 360, 14, 250, '#3b4670', 4);
        box(g, 112, 356, 282, 14, '#3b4670', 6);
        const cs = ['#e0455a', '#ffb02e', '#3f7ad9', '#63b37a', '#8e6bd6'];
        cs.forEach((c, i) => {
          const x = 146 + i * 46;
          g.strokeStyle = INK; g.lineWidth = 3;
          g.beginPath(); g.moveTo(x + 18, 370); g.lineTo(x + 18, 392); g.stroke();
          path(g, c, () => { g.moveTo(x, 402); g.quadraticCurveTo(x + 18, 384, x + 36, 402); g.lineTo(x + 46, 448); g.lineTo(x + 34, 452); g.lineTo(x + 36, 522); g.lineTo(x, 522); g.lineTo(x + 2, 452); g.lineTo(x - 10, 448); }, 3.5);
        });
        label(g, 'CLOTHES', 253, 322, 34, '#fff');
      }
    },
    {
      y: 742,
      draw(g) {
        oval(g, 1025, 718, 66, 30, '#b07a4f');
        oval(g, 1025, 706, 50, 18, '#8a5a3b', 3);
        oval(g, 1008, 700, 20, 15, '#7a5a45', 3);
        oval(g, 1042, 702, 18, 14, '#eef1f8', 3);
        label(g, 'PALS', 1025, 732, 24, '#fff3d6');
      }
    }
  ]
};

const cafe = {
  back(g) {
    room(g, 'wall_berry', 'floor_check');
    indoorWindow(g, 560, 180, 0);
    indoorWindow(g, 760, 180, 0);
    // fireplace
    box(g, 206, 250, 228, 290, '#b56a55', 12);
    g.strokeStyle = shade('#b56a55', -0.25); g.lineWidth = 3;
    for (let y = 290; y < 540; y += 36) { g.beginPath(); g.moveTo(210, y); g.lineTo(430, y); g.stroke(); for (let x = 230 + ((y / 36) % 2) * 30; x < 430; x += 66) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 36); g.stroke(); } }
    box(g, 190, 372, 260, 26, '#7b4b36', 6);
    path(g, '#2b1c24', () => g.roundRect(250, 418, 140, 122, [70, 70, 4, 4]));
    for (const [x, c] of [[232, '#e0455a'], [380, '#3f7ad9']]) path(g, c, () => { g.moveTo(x, 396); g.lineTo(x + 26, 396); g.lineTo(x + 26, 430); g.quadraticCurveTo(x + 48, 436, x + 40, 452); g.quadraticCurveTo(x + 2, 456, x, 430); }, 3);
    // menu board
    box(g, 1060, 150, 300, 190, '#2f4a44', 14, 6);
    label(g, 'THE WARM KETTLE', 1210, 186, 32, '#fff3d6', null);
    ['cocoa ...... 10', 'cinnamon bun 12', 'berry pie .. 18', 'chestnuts ... 8'].forEach((line, i) => label(g, line, 1210, 228 + i * 28, 23, '#fff', null));
    doormat(g);
  },
  live(g, t) {
    for (let i = 0; i < 7; i++) {
      const x = 272 + i * 16;
      const h = 46 + Math.sin(t * 9 + i * 2.3) * 14 + Math.sin(t * 13 + i) * 8 + (i === 3 ? 24 : 0);
      path(g, i % 2 ? '#ffb020' : '#ff6b2c', () => { g.moveTo(x - 14, 534); g.quadraticCurveTo(x - 10, 534 - h * 0.5, x + Math.sin(t * 7 + i) * 5, 534 - h); g.quadraticCurveTo(x + 10, 534 - h * 0.5, x + 14, 534); }, 0);
    }
    box(g, 262, 526, 116, 16, '#6d4430', 8, 3);
  },
  props: [
    {
      y: 624,
      draw(g) {
        box(g, 962, 520, 496, 104, '#c48a5a', 12);
        box(g, 948, 506, 524, 26, '#8a5a3b', 9);
        for (let x = 990; x < 1440; x += 92) box(g, x, 544, 64, 62, '#b07a4f', 8, 3);
        // cake dome and kettle
        path(g, 'rgba(200,235,255,0.55)', () => { g.moveTo(1000, 506); g.bezierCurveTo(1000, 440, 1090, 440, 1090, 506); }, 3);
        oval(g, 1045, 492, 24, 12, '#e0a05a', 3);
        oval(g, 1390, 480, 36, 30, '#e0455a', 4);
        path(g, '#e0455a', () => { g.moveTo(1358, 476); g.lineTo(1326, 456); g.lineTo(1356, 494); }, 3);
        box(g, 1374, 442, 32, 12, '#3b4670', 5, 3);
      }
    },
    ...[[330, 710], [620, 690], [1310, 750]].map(([x, y]) => ({
      y: y + 22,
      draw(g) {
        g.fillStyle = 'rgba(60,30,30,0.18)';
        g.beginPath(); g.ellipse(x, y + 22, 76, 18, 0, 0, TAU); g.fill();
        box(g, x - 8, y - 40, 16, 62, '#7b4b36', 4);
        oval(g, x, y - 44, 72, 24, '#e8b980');
        box(g, x - 34, y - 70, 22, 24, '#fff', 6, 3);
        oval(g, x + 24, y - 48, 16, 9, '#e0a05a', 3);
      }
    }))
  ]
};

const cabin = {
  back(g, look) {
    room(g, look.wall, look.floor);
    doormat(g);
  },
  props: [
    {
      y: 630,
      draw(g) {
        box(g, 1270, 556, 130, 74, '#a86f45', 10);
        path(g, '#c48a5a', () => g.roundRect(1266, 526, 138, 40, [22, 22, 4, 4]));
        box(g, 1325, 552, 22, 28, '#ffd34d', 4, 3);
        label(g, 'DECORATE', 1335, 504, 26, '#fff');
      }
    }
  ]
};

export const SCENES = { square, pond, woods, harbor, ridge, shop, cafe, cabin };

/* ── The snowman the square builds together ──────────────────────────── */
export function snowman(g, x, y, amount, goal) {
  const k = Math.min(1, amount / goal);
  g.fillStyle = 'rgba(50,70,140,0.18)';
  g.beginPath(); g.ellipse(x, y + 2, 70, 16, 0, 0, TAU); g.fill();
  if (k < 0.34) {
    oval(g, x, y - 12, 34 + k * 90, 16 + k * 60, '#fff');
  } else {
    oval(g, x, y - 42, 52, 46, '#fff');
    if (k >= 0.67) oval(g, x, y - 106, 36, 33, '#fff');
  }
  if (k >= 1) {
    oval(g, x, y - 156, 26, 24, '#fff');
    path(g, '#ff8f3a', () => { g.moveTo(x, y - 156); g.lineTo(x + 30, y - 150); g.lineTo(x, y - 146); }, 2.5);
    for (const dx of [-9, 7]) oval(g, x + dx, y - 164, 3.6, 3.6, INK, 0);
    box(g, x - 26, y - 196, 52, 22, '#e0455a', 6);
    box(g, x - 34, y - 178, 68, 9, '#e0455a', 4);
    box(g, x - 30, y - 140, 60, 13, '#3f7ad9', 6, 3);
    for (const dy of [-110, -92]) oval(g, x, y + dy, 4.5, 4.5, INK, 0);
  } else {
    label(g, Math.floor(amount) + ' / ' + goal, x, y - (k < 0.34 ? 66 : k < 0.67 ? 112 : 166), 30, '#fff');
  }
}
