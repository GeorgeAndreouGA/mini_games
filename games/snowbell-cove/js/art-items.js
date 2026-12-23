// Cabin furniture. Each is drawn upward from the middle of its base.
import { INK } from './art-critter.js';
import { path, box, oval, pine, label } from './art-scenes.js';

const TAU = Math.PI * 2;

function glow(g, x, y, r, colour) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  const fill = g.createRadialGradient(x, y, 2, x, y, r);
  fill.addColorStop(0, colour);
  fill.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fill;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}

const DRAW = {
  bed(g) {
    box(g, -95, -108, 26, 108, '#8a5a3b', 10);
    box(g, 73, -66, 22, 66, '#8a5a3b', 8);
    box(g, -80, -56, 160, 40, '#fff3e2', 10);
    box(g, -36, -62, 120, 48, '#e0455a', 14);
    for (let i = 0; i < 3; i++) box(g, -24 + i * 36, -56 + (i % 2) * 14, 24, 20, ['#ffcf3d', '#3f7ad9', '#63b37a'][i], 3, 2);
    oval(g, -54, -64, 24, 16, '#fff');
    box(g, -82, -20, 162, 14, '#8a5a3b', 4);
  },
  rug_round(g) {
    oval(g, 0, -34, 108, 38, '#3f7ad9', 4);
    oval(g, 0, -34, 80, 27, '#fff3d6', 3);
    oval(g, 0, -34, 46, 15, '#e0455a', 3);
  },
  rug_stripe(g) {
    box(g, -114, -70, 228, 68, '#63b37a', 16);
    for (let i = 0; i < 4; i++) box(g, -94 + i * 54, -68, 24, 64, i % 2 ? '#ffcf3d' : '#fff3d6', 2, 0);
    box(g, -114, -70, 228, 68, 'rgba(0,0,0,0)', 16);
  },
  armchair(g) {
    box(g, -46, -112, 92, 90, '#8e6bd6', 28);
    box(g, -40, -54, 80, 36, '#a688e6', 12);
    for (const x of [-58, 34]) box(g, x, -70, 24, 62, '#8e6bd6', 12);
    for (const x of [-48, 36]) box(g, x, -10, 12, 12, '#5a3a2a', 3, 3);
  },
  sofa(g) {
    box(g, -92, -104, 184, 80, '#e0705a', 30);
    box(g, -84, -52, 84, 34, '#f08a74', 12);
    box(g, 0, -52, 84, 34, '#f08a74', 12);
    for (const x of [-104, 78]) box(g, x, -70, 26, 62, '#e0705a', 13);
    for (const x of [-90, 76]) box(g, x, -10, 14, 12, '#5a3a2a', 3, 3);
    oval(g, -52, -66, 20, 16, '#ffcf3d');
  },
  table(g) {
    box(g, -9, -62, 18, 60, '#7b4b36', 4);
    oval(g, 0, -4, 36, 8, '#7b4b36');
    oval(g, 0, -66, 62, 20, '#e8b980');
    box(g, -10, -92, 20, 22, '#fff', 5, 3);
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-3, -98); g.quadraticCurveTo(4, -108, -2, -116); g.stroke();
  },
  stool(g) {
    for (const x of [-22, 14]) box(g, x, -36, 9, 36, '#7b4b36', 3, 3);
    oval(g, 0, -40, 30, 12, '#e8b980');
  },
  cushion(g) {
    oval(g, 0, -16, 36, 18, '#f56fa1');
    oval(g, 0, -20, 6, 4, '#fff', 2);
  },
  fireplace(g, t) {
    box(g, -86, -150, 172, 150, '#b56a55', 10);
    box(g, -98, -160, 196, 22, '#7b4b36', 6);
    path(g, '#2b1c24', () => g.roundRect(-50, -100, 100, 96, [50, 50, 4, 4]));
    for (let i = 0; i < 5; i++) {
      const x = -30 + i * 15;
      const h = 34 + Math.sin(t * 9 + i * 2) * 10 + (i === 2 ? 20 : 0);
      path(g, i % 2 ? '#ffb020' : '#ff6b2c', () => { g.moveTo(x - 12, -12); g.quadraticCurveTo(x - 8, -12 - h * 0.5, x + Math.sin(t * 7 + i) * 4, -12 - h); g.quadraticCurveTo(x + 8, -12 - h * 0.5, x + 12, -12); }, 0);
    }
    box(g, -38, -16, 76, 12, '#6d4430', 6, 3);
    glow(g, 0, -46, 110, 'rgba(255,160,60,0.28)');
  },
  lamp(g) {
    box(g, -20, -30, 40, 30, '#3f7ad9', 12);
    box(g, -3, -50, 6, 22, '#3b4670', 2, 2);
    path(g, '#ffe58a', () => { g.moveTo(-26, -50); g.lineTo(-15, -82); g.lineTo(15, -82); g.lineTo(26, -50); });
    glow(g, 0, -60, 80, 'rgba(255,220,120,0.35)');
  },
  floorlamp(g) {
    oval(g, 0, -4, 26, 8, '#3b4670');
    box(g, -4, -146, 8, 140, '#3b4670', 2, 3);
    path(g, '#ffd9a0', () => { g.moveTo(-34, -140); g.lineTo(-18, -184); g.lineTo(18, -184); g.lineTo(34, -140); });
    glow(g, 0, -150, 130, 'rgba(255,200,120,0.34)');
  },
  plant(g, t) {
    path(g, '#d9702e', () => { g.moveTo(-24, -40); g.lineTo(24, -40); g.lineTo(17, 0); g.lineTo(-17, 0); });
    for (const [x, y, a] of [[-20, -62, -0.7], [20, -64, 0.7], [-8, -82, -0.2], [10, -88, 0.3], [0, -58, 0]]) {
      g.save();
      g.translate(x, y);
      g.rotate(a + Math.sin(t * 1.3 + x) * 0.04);
      oval(g, 0, 0, 11, 24, '#3a8f6a', 3);
      g.restore();
    }
  },
  fir(g, t) {
    pine(g, 0, 0, 0.82, 0);
    const colours = ['#ff5d7a', '#ffd34d', '#5ad1ff'];
    [[-22, -46], [18, -58], [-10, -88], [12, -112], [0, -132]].forEach(([x, y], i) => {
      oval(g, x, y, 6, 6, colours[i % 3], 2);
      glow(g, x, y, 18, 'rgba(255,240,180,' + (0.2 + 0.2 * Math.sin(t * 3 + i * 2)).toFixed(2) + ')');
    });
  },
  shelf(g) {
    box(g, -64, -168, 128, 168, '#a86f45', 8);
    const colours = ['#e0455a', '#3f7ad9', '#ffcf3d', '#63b37a', '#8e6bd6'];
    for (let row = 0; row < 3; row++) {
      const y = -118 + row * 52;
      box(g, -58, y, 116, 8, '#7b4b36', 2, 2);
      for (let i = 0; i < 6; i++) box(g, -52 + i * 18, y - 34 + ((i + row) % 3) * 4, 13, 34 - ((i + row) % 3) * 4, colours[(i + row * 2) % 5], 2, 2.5);
    }
  },
  phono(g, t) {
    box(g, -42, -54, 84, 54, '#8a5a3b', 8);
    oval(g, 0, -58, 34, 10, '#2b2140', 3);
    oval(g, 0, -58, 9, 3, '#e0455a', 0);
    path(g, '#ffcf3d', () => { g.moveTo(14, -64); g.quadraticCurveTo(10, -108, 54, -114); g.quadraticCurveTo(38, -90, 24, -62); });
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.45 + i / 3) % 1;
      g.globalAlpha = 1 - k;
      label(g, i % 2 ? '♪' : '♫', 40 + Math.sin(k * 8) * 16, -112 - k * 60, 26, '#fff');
      g.globalAlpha = 1;
    }
  },
  fishtank(g, t) {
    box(g, -68, -44, 136, 44, '#7b4b36', 6);
    box(g, -64, -126, 128, 82, '#8fd3f4', 12);
    box(g, -64, -130, 128, 12, '#3b4670', 5);
    for (const [c, speed, y, off] of [['#ff8f3a', 0.7, -96, 0], ['#ffd34d', 0.5, -74, 2], ['#f56fa1', 0.9, -106, 4]]) {
      const x = Math.sin(t * speed + off) * 40;
      const dir = Math.cos(t * speed + off) > 0 ? 1 : -1;
      oval(g, x, y, 11, 7, c, 2);
      path(g, c, () => { g.moveTo(x - dir * 9, y); g.lineTo(x - dir * 21, y - 7); g.lineTo(x - dir * 21, y + 7); }, 2);
      oval(g, x + dir * 5, y - 2, 1.6, 1.6, INK, 0);
    }
    for (let i = 0; i < 4; i++) { g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(42 + Math.sin(t + i) * 3, -52 - ((t * 20 + i * 18) % 66), 3, 0, TAU); g.stroke(); }
  },
  globe(g, t) {
    box(g, -26, -22, 52, 22, '#8a5a3b', 6);
    oval(g, 0, -52, 34, 34, 'rgba(190,232,255,0.85)', 4);
    pine(g, 0, -28, 0.24, 0);
    g.fillStyle = '#fff';
    for (let i = 0; i < 14; i++) g.fillRect(-24 + ((i * 17) % 48), -78 + ((t * 9 + i * 7) % 50), 3, 3);
  },
  scope(g) {
    g.strokeStyle = INK; g.lineCap = 'round';
    for (const dx of [-28, 0, 28]) { g.lineWidth = 9; g.beginPath(); g.moveTo(0, -62); g.lineTo(dx, -2); g.stroke(); }
    g.save();
    g.translate(0, -68);
    g.rotate(-0.55);
    box(g, -42, -14, 84, 28, '#c9a24a', 7);
    box(g, 30, -18, 22, 36, '#3b4670', 5);
    g.restore();
  },
  window(g, t) {
    box(g, -72, -128, 144, 122, '#28306e', 14, 6);
    g.fillStyle = '#b9e2ff';
    g.fillRect(-66, -122, 132, 110);
    g.fillStyle = '#fbfdff';
    g.beginPath(); g.moveTo(-66, -12); g.quadraticCurveTo(-24, -58, 12, -30); g.quadraticCurveTo(42, -50, 66, -28); g.lineTo(66, -12); g.fill();
    for (let i = 0; i < 12; i++) g.fillRect(-60 + ((i * 29) % 120), -118 + ((t * 14 + i * 23) % 96), 4, 4);
    g.strokeStyle = INK; g.lineWidth = 6;
    g.beginPath(); g.moveTo(0, -122); g.lineTo(0, -12); g.moveTo(-66, -67); g.lineTo(66, -67); g.stroke();
    box(g, -84, -12, 168, 14, '#7b4b36', 5);
    for (const s of [-1, 1]) path(g, '#e0455a', () => { g.moveTo(s * 80, -134); g.lineTo(s * 40, -134); g.quadraticCurveTo(s * 62, -80, s * 82, -20); }, 3.5);
  },
  painting(g) {
    box(g, -60, -100, 120, 98, '#c9a24a', 6, 5);
    box(g, -48, -88, 96, 74, '#b9e2ff', 2, 3);
    path(g, '#8ea6da', () => { g.moveTo(-46, -18); g.lineTo(-12, -68); g.lineTo(20, -18); }, 2);
    path(g, '#6f8cc8', () => { g.moveTo(-4, -18); g.lineTo(22, -54); g.lineTo(46, -18); }, 2);
    oval(g, 26, -70, 9, 9, '#fff4a8', 0);
  },
  clock(g) {
    oval(g, 0, -40, 38, 38, '#8a5a3b', 5);
    oval(g, 0, -40, 29, 29, '#fff8ea', 3);
    const now = new Date();
    const hand = (a, len, w) => { g.strokeStyle = INK; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -40); g.lineTo(Math.sin(a) * len, -40 - Math.cos(a) * len); g.stroke(); };
    hand(((now.getHours() % 12) + now.getMinutes() / 60) * (TAU / 12), 15, 5);
    hand(now.getMinutes() * (TAU / 60), 23, 3.5);
  },
  garland(g, t) {
    g.strokeStyle = '#2e7d5b'; g.lineWidth = 16; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-126, -62); g.quadraticCurveTo(-64, -6, 0, -56); g.quadraticCurveTo(64, -6, 126, -62); g.stroke();
    const colours = ['#ff5d7a', '#ffd34d', '#5ad1ff', '#b98cff'];
    for (let i = 0; i <= 10; i++) {
      const x = -120 + i * 24;
      const u = i <= 5 ? i / 5 : (i - 5) / 5;
      const y = -62 + Math.sin(u * Math.PI) * 30;
      oval(g, x, y + 6, 6, 8, colours[i % 4], 2);
      glow(g, x, y + 6, 20, 'rgba(255,240,180,' + (0.18 + 0.18 * Math.sin(t * 3 + i)).toFixed(2) + ')');
    }
  },
  trophy(g) {
    box(g, -76, -18, 152, 16, '#7b4b36', 4);
    for (const [x, s, c] of [[-46, 0.9, '#d9d9e3'], [0, 1.2, '#ffcf3d'], [46, 0.8, '#d99a5b']]) {
      g.save();
      g.translate(x, -18);
      g.scale(s, s);
      box(g, -12, -10, 24, 10, c, 2, 2.5);
      path(g, c, () => { g.moveTo(-18, -46); g.lineTo(18, -46); g.quadraticCurveTo(16, -14, 0, -12); g.quadraticCurveTo(-16, -14, -18, -46); }, 2.5);
      g.restore();
    }
  }
};

export function drawFurniture(g, id, x, y, t = 0) {
  if (!DRAW[id]) return;
  g.save();
  g.translate(x, y);
  g.lineJoin = 'round';
  DRAW[id](g, t);
  g.restore();
}

// A button-sized picture of a piece of furniture.
export function furnitureIcon(canvas, item) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  const tall = { bed: 115, sofa: 110, armchair: 116, fireplace: 165, floorlamp: 190, shelf: 172, fir: 165, fishtank: 134, phono: 130, scope: 100, table: 110, lamp: 88, plant: 100, globe: 90, stool: 54, cushion: 38, window: 140, painting: 104, clock: 82, garland: 76, trophy: 76, rug_round: 76, rug_stripe: 74 };
  const wide = item.w + 40;
  const height = tall[item.id] || item.h;
  const k = Math.min(canvas.width / wide, canvas.height / (height + 16));
  g.save();
  g.translate(canvas.width / 2, canvas.height / 2 + (height * k) / 2);
  g.scale(k, k);
  drawFurniture(g, item.id, 0, 0, 0);
  g.restore();
}
