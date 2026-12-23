// Pieces the menus share.
import { drawStage, FLOOR_Y } from '../art/stages.js';
import { figure } from '../art/sprites.js';
import { stanceOf, breathe, blend } from '../art/anims.js';
import { LOOKS } from '../art/looks.js';

// A figure standing and breathing, its feet at (x, y).
export function standee(g, char, x, y, t, { face = 1, scale = 1, variant = 0, pose = 'stance', alpha = 1 } = {}) {
  const i = Math.floor(t / 9) % 6;
  const stance = stanceOf(char);
  const base = pose === 'win' ? blend(stance, { ...stance, ...LOOKS[char].win }, 1) : stance;
  const s = figure(char, breathe(base, i / 6), scale, pose + i, variant);
  g.save();
  g.globalAlpha = alpha;
  g.translate(Math.round(x), Math.round(y));
  g.scale(face, 1);
  g.drawImage(s.canvas, -s.ox, -s.oy);
  g.restore();
}

export function backdrop(app, g, stage, t, dim = 0.5) {
  const cam = 140 + Math.sin(t / 400) * 110;
  const front = drawStage(g, stage, Math.max(0, Math.min(760 - app.W, cam)), app.W, t);
  front();
  if (dim) {
    g.fillStyle = `rgba(10,5,20,${dim})`;
    g.fillRect(0, 0, app.W, app.H);
  }
}

export { FLOOR_Y };
