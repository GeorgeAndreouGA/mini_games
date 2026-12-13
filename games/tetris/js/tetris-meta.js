// Tetris's Locker: missions, perks, block styles and board themes.
// The shared machinery is in arcade-meta.js.
import { createMeta } from './arcade-meta.js';

export const hooks = { sfx: null, onOpen: null, onClose: null, onChange: null };

// ----- block styles -----
// A block is painted through a small "painter" so the same look works on the Phaser board
// and on the plain canvases (next queue, hold box and the shop previews).
//   painter.rect(x, y, w, h, color, alpha)
//   painter.tri(x1, y1, x2, y2, x3, y3, color, alpha)
//   painter.frame(x, y, w, h, lineWidth, color, alpha)
export const BLOCK_STYLES = ['classic', 'glossy', 'pixel', 'neon', 'gem'];

export function paintBlock(p, x, y, s, color, style, alpha) {
  const a = alpha === undefined ? 1 : alpha;
  const W = '#ffffff';
  const K = '#000000';
  switch (style) {
    case 'glossy':
      p.rect(x + 1, y + 1, s - 2, s - 2, color, a);
      p.rect(x + 3, y + 3, s - 6, (s - 6) * 0.42, W, 0.42 * a);
      p.rect(x + 1, y + s - 6, s - 2, 5, K, 0.22 * a);
      p.frame(x + 1, y + 1, s - 2, s - 2, 1.5, K, 0.6 * a);
      break;
    case 'pixel':
      p.rect(x + 1, y + 1, s - 2, s - 2, color, a);
      p.rect(x + 1, y + 1, s - 2, 3, W, 0.4 * a);
      p.rect(x + 1, y + 1, 3, s - 2, W, 0.4 * a);
      p.rect(x + 1, y + s - 4, s - 2, 3, K, 0.32 * a);
      p.rect(x + s - 4, y + 1, 3, s - 2, K, 0.32 * a);
      p.rect(x + 7, y + 7, s - 14, s - 14, K, 0.12 * a);
      break;
    case 'neon':
      p.rect(x + 1, y + 1, s - 2, s - 2, '#0b0b18', a);
      p.frame(x + 2, y + 2, s - 4, s - 4, 2.5, color, a);
      p.rect(x + 8, y + 8, s - 16, s - 16, color, 0.8 * a);
      break;
    case 'gem': {
      const cx = x + s / 2;
      const cy = y + s / 2;
      p.rect(x + 1, y + 1, s - 2, s - 2, color, a);
      p.tri(x + 1, y + 1, x + s - 1, y + 1, cx, cy, W, 0.38 * a);
      p.tri(x + 1, y + 1, x + 1, y + s - 1, cx, cy, W, 0.14 * a);
      p.tri(x + s - 1, y + 1, x + s - 1, y + s - 1, cx, cy, K, 0.14 * a);
      p.tri(x + 1, y + s - 1, x + s - 1, y + s - 1, cx, cy, K, 0.3 * a);
      p.frame(x + 1, y + 1, s - 2, s - 2, 1, K, 0.45 * a);
      break;
    }
    default:
      p.rect(x + 1, y + 1, s - 2, s - 2, color, a);
      p.rect(x + 1, y + 1, s - 2, 3, W, 0.18 * a);
      p.rect(x + 1, y + 1, 3, s - 2, W, 0.18 * a);
  }
}

// A painter for an ordinary 2D canvas.
export function canvasPainter(ctx) {
  return {
    rect(x, y, w, h, color, alpha) {
      ctx.globalAlpha = alpha === undefined ? 1 : alpha;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = 1;
    },
    tri(x1, y1, x2, y2, x3, y3, color, alpha) {
      ctx.globalAlpha = alpha === undefined ? 1 : alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    },
    frame(x, y, w, h, lw, color, alpha) {
      ctx.globalAlpha = alpha === undefined ? 1 : alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.strokeRect(x + lw / 2, y + lw / 2, w - lw, h - lw);
      ctx.globalAlpha = 1;
    }
  };
}

// ----- board themes -----
// top/bottom: background colours (the board is painted in bands between them).
// grid: grid line colour. ghost: colour of the landing shadow.
export const THEMES = {
  midnight: { top: '#111111', bottom: '#111111', grid: '#ffffff', gridA: 0.04, ghost: '#ffffff', ghostA: 0.12 },
  sunset:   { top: '#3b0a45', bottom: '#c2410c', grid: '#ffffff', gridA: 0.07, ghost: '#ffffff', ghostA: 0.16 },
  ocean:    { top: '#03253f', bottom: '#0e7490', grid: '#ffffff', gridA: 0.07, ghost: '#ffffff', ghostA: 0.16 },
  forest:   { top: '#052e16', bottom: '#166534', grid: '#ffffff', gridA: 0.07, ghost: '#ffffff', ghostA: 0.16 },
  paper:    { top: '#f5f0e8', bottom: '#e7dfce', grid: '#000000', gridA: 0.08, ghost: '#000000', ghostA: 0.14 }
};

const PIECE_COLORS = ['#00f0f0', '#f0f000', '#a000f0', '#00f000', '#f00000', '#f0a000', '#0000f0'];

function previewBlocks(ctx, w, h, style) {
  const p = canvasPainter(ctx);
  const s = 14;
  // an L and an S side by side
  const cells = [[0, 1, 5], [1, 1, 5], [2, 1, 5], [2, 0, 5], [4, 1, 3], [5, 1, 3], [5, 0, 3], [6, 0, 3]];
  const ox = (w - 7 * s) / 2;
  const oy = (h - 2 * s) / 2;
  const cols = ['#00f0f0', '#f0f000', '#a000f0', '#00f000', '#f00000', '#f0a000', '#0000f0'];
  for (const c of cells) paintBlock(p, ox + c[0] * s, oy + c[1] * s, s, cols[c[2]], style);
}

function previewTheme(ctx, w, h, t) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, t.top);
  g.addColorStop(1, t.bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = t.gridA * 2.2;
  ctx.strokeStyle = t.grid;
  ctx.lineWidth = 1;
  for (let x = 12; x < w; x += 12) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); ctx.stroke(); }
  for (let y = 12; y < h; y += 12) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); ctx.stroke(); }
  ctx.globalAlpha = 1;
  const p = canvasPainter(ctx);
  paintBlock(p, 24, 12, 12, PIECE_COLORS[2], 'classic');
  paintBlock(p, 36, 12, 12, PIECE_COLORS[2], 'classic');
  paintBlock(p, 48, 12, 12, PIECE_COLORS[2], 'classic');
  paintBlock(p, 36, 0, 12, PIECE_COLORS[2], 'classic');
  paintBlock(p, 12, 24, 12, PIECE_COLORS[0], 'classic');
  paintBlock(p, 24, 24, 12, PIECE_COLORS[0], 'classic');
  paintBlock(p, 36, 24, 12, PIECE_COLORS[0], 'classic');
  paintBlock(p, 48, 24, 12, PIECE_COLORS[0], 'classic');
}

export const meta = createMeta({
  key: 'tetris:meta',
  title: 'Tetris Locker',
  coinName: 'coins',
  tiers: 5,
  ranks: [[0, 'NOVICE'], [3, 'STACKER'], [8, 'ARCHITECT'], [15, 'MASTER'], [25, 'GRANDMASTER'], [40, 'LEGEND']],
  reward: (tier, target) => 40 + 30 * tier + (target > 100 ? 15 : 0),
  missions: [
    { id: 'lines', stat: 'lines', scope: 'run', text: (n) => 'CLEAR ' + n + ' LINES IN ONE RUN', targets: [10, 20, 35, 50, 75] },
    { id: 'score', stat: 'score', scope: 'run', set: true, text: (n) => 'SCORE ' + n + ' IN ONE RUN', targets: [2000, 5000, 10000, 18000, 30000] },
    { id: 'level', stat: 'level', scope: 'run', set: true, text: (n) => 'REACH LEVEL ' + n, targets: [2, 3, 5, 7, 10] },
    { id: 'combo', stat: 'combo', scope: 'run', set: true, text: (n) => 'CLEAR LINES ON ' + n + ' PIECES IN A ROW', targets: [2, 3, 4, 5, 7] },
    { id: 'alllines', stat: 'lines', scope: 'total', text: (n) => 'CLEAR ' + n + ' LINES', targets: [30, 80, 150, 300, 500] },
    { id: 'tetris', stat: 'fours', scope: 'total', text: (n) => 'CLEAR FOUR LINES AT ONCE ' + n + (n === 1 ? ' TIME' : ' TIMES'), targets: [1, 2, 4, 7, 10] },
    { id: 'multi', stat: 'multis', scope: 'total', text: (n) => 'CLEAR 2+ LINES AT ONCE ' + n + ' TIMES', targets: [3, 8, 15, 25, 40] },
    { id: 'tspin', stat: 'tspins', scope: 'total', text: (n) => 'LAND ' + n + ' T-SPINS', targets: [1, 2, 3, 5, 8] },
    { id: 'hold', stat: 'holds', scope: 'total', text: (n) => 'USE HOLD ' + n + ' TIMES', targets: [5, 15, 30, 60, 100] },
    { id: 'hard', stat: 'hardDrops', scope: 'total', text: (n) => 'HARD DROP ' + n + ' PIECES', targets: [20, 60, 120, 250, 400] }
  ],
  perks: [
    { id: 'slow', name: 'SOFT START', desc: 'Pieces fall 20% slower', price: 350 },
    { id: 'grace', name: 'LOCK GRACE', desc: 'Pieces wait a little longer before they lock', price: 300 },
    { id: 'rescue', name: 'SECOND CHANCE', desc: 'Once per run, topping out clears the top of your stack', price: 450 },
    { id: 'boost', name: 'SCORE BOOST', desc: 'Every score you earn is 15% bigger', price: 300 },
    { id: 'sack', name: 'COIN SACK', desc: 'Earn 50% more coins every run', price: 450 }
  ],
  cosmetics: [
    {
      kind: 'blocks', label: 'Block styles',
      items: [
        { id: 'classic', name: 'CLASSIC', desc: 'Flat and bright', price: 0 },
        { id: 'glossy', name: 'GLOSSY', desc: 'Shiny candy blocks', price: 150 },
        { id: 'pixel', name: 'PIXEL', desc: 'Chunky 8-bit bevels', price: 200 },
        { id: 'neon', name: 'NEON', desc: 'Glowing outlines', price: 300 },
        { id: 'gem', name: 'GEMS', desc: 'Faceted jewels', price: 350 }
      ]
    },
    {
      kind: 'theme', label: 'Board themes',
      items: [
        { id: 'midnight', name: 'MIDNIGHT', desc: 'The classic dark well', price: 0 },
        { id: 'sunset', name: 'SUNSET', desc: 'Purple to orange', price: 150 },
        { id: 'ocean', name: 'OCEAN', desc: 'Deep sea blues', price: 150 },
        { id: 'forest', name: 'FOREST', desc: 'Mossy greens', price: 200 },
        { id: 'paper', name: 'PAPER', desc: 'Light and clean', price: 250 }
      ]
    }
  ],
  preview: (ctx, w, h, item, kind) => {
    ctx.clearRect(0, 0, w, h);
    if (kind === 'blocks') {
      ctx.fillStyle = '#111111';
      ctx.fillRect(0, 0, w, h);
      previewBlocks(ctx, w, h, item.id);
    } else {
      previewTheme(ctx, w, h, THEMES[item.id] || THEMES.midnight);
    }
  },
  sfx: (name) => { if (hooks.sfx) hooks.sfx(name); },
  onOpen: () => { if (hooks.onOpen) hooks.onOpen(); },
  onClose: () => { if (hooks.onClose) hooks.onClose(); },
  onChange: () => { if (hooks.onChange) hooks.onChange(); }
});
