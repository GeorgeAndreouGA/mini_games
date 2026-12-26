// Small immediate-mode widgets: a screen draws its buttons every frame, and the
// pointer, keyboard and gamepad all act on whatever was drawn last.
import { text, textWidth, wrap } from '../art/font.js';
import { edges } from '../view.js';

export function createUI() {
  let next = [], live = [], focus = null, mouse = { x: -1, y: -1 }, keyboard = false;

  const api = {
    begin() { next = []; },
    end() {
      live = next;
      if (focus && !live.some((b) => b.id === focus && !b.disabled)) focus = null;
      if (!focus) {
        const first = live.find((b) => b.first && !b.disabled) || live.find((b) => !b.disabled);
        focus = first ? first.id : null;
      }
    },
    reset() { focus = null; live = []; next = []; },
    focusOn(id) { focus = id; },
    get focus() { return focus; },
    // A clickable area with no look of its own.
    zone(id, x, y, w, h, action, opts = {}) {
      next.push({ id, x, y, w, h, action, disabled: !!opts.disabled, first: !!opts.first, onFocus: opts.onFocus });
      return { focused: focus === id, hover: inside(mouse, x, y, w, h) };
    },
    button(g, id, x, y, w, h, label, action, opts = {}) {
      const s = api.zone(id, x, y, w, h, action, opts);
      const on = s.focused && !opts.disabled;
      panel(g, x, y, w, h, on ? '#4a1a2a' : '#1a1026', on ? '#ffcf4a' : '#6a4a78');
      text(g, label, x + w / 2, y + Math.round((h - 7 * (opts.scale || 1)) / 2), {
        align: 'center', scale: opts.scale || 1,
        color: opts.disabled ? '#6a5a78' : on ? '#fff2b0' : '#e8dcf0'
      });
      // The arrows only where they do not run into the words.
      if (on && textWidth(label, opts.scale || 1) + 22 <= w) {
        text(g, '>', x + 4, y + Math.round((h - 7) / 2), { color: '#ffcf4a' });
        text(g, '<', x + w - 9, y + Math.round((h - 7) / 2), { color: '#ffcf4a' });
      }
      return s;
    },
    pointerMove(x, y) {
      mouse = { x, y };
      const hit = live.find((b) => !b.disabled && inside(mouse, b.x, b.y, b.w, b.h));
      if (hit && focus !== hit.id) { focus = hit.id; if (hit.onFocus) hit.onFocus(); }
    },
    press(x, y) {
      for (let i = live.length - 1; i >= 0; i--) {
        const b = live[i];
        if (!b.disabled && inside({ x, y }, b.x, b.y, b.w, b.h)) {
          focus = b.id;
          if (b.action) b.action();
          return true;
        }
      }
      return false;
    },
    // Arrow keys move to the nearest widget in that direction.
    key(k) {
      const cur = live.find((b) => b.id === focus);
      if (k === 'ok') { if (cur && !cur.disabled && cur.action) cur.action(); return !!cur; }
      const vec = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[k];
      if (!vec || !cur) return false;
      keyboard = true;
      let best = null, score = 1e9;
      for (const b of live) {
        if (b === cur || b.disabled) continue;
        const dx = b.x + b.w / 2 - (cur.x + cur.w / 2), dy = b.y + b.h / 2 - (cur.y + cur.h / 2);
        const along = dx * vec[0] + dy * vec[1];
        if (along <= 1) continue;
        const across = Math.abs(dx * vec[1]) + Math.abs(dy * vec[0]);
        const s = along + across * 2.2;
        if (s < score) { score = s; best = b; }
      }
      if (!best && (k === 'up' || k === 'down')) {
        // wrap around
        const list = live.filter((b) => !b.disabled);
        best = k === 'up' ? list[list.length - 1] : list[0];
      }
      if (best && best !== cur) { focus = best.id; if (best.onFocus) best.onFocus(); return true; }
      return false;
    }
  };
  return api;
}

const inside = (p, x, y, w, h) => p.x >= x && p.x < x + w && p.y >= y && p.y < y + h;

export function panel(g, x, y, w, h, fill = '#140c20', edge = '#6a4a78') {
  g.fillStyle = '#07040c';
  g.fillRect(x + 1, y + 1, w, h);
  g.fillStyle = edge;
  g.fillRect(x, y + 1, w, h - 2);
  g.fillRect(x + 1, y, w - 2, h);
  g.fillStyle = fill;
  g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = 'rgba(255,255,255,0.07)';
  g.fillRect(x + 1, y + 1, w - 2, 1);
}

export function shade(g, W, a = 0.6) {
  g.fillStyle = `rgba(8,4,16,${a})`;
  g.fillRect(-8, edges.top - 8, W + 16, edges.bottom - edges.top + 16);
}

export function title(g, W, str, y = 12, scale = 3) {
  text(g, str, W / 2, y, { align: 'center', scale, color: ['#fff2b0', '#ffcf4a', '#ff8a3a'], outline: '#2a0c14', shadow: '#000000' });
}

export function banner(g, W, str, y, scale = 3, colors = ['#fff6c8', '#ffcf4a', '#ff7a2f', '#c8242a']) {
  const fit = Math.max(1, Math.min(scale, Math.floor((W - 16) / Math.max(1, textWidth(str)))));
  text(g, str, W / 2, y, { align: 'center', scale: fit, color: colors, outline: '#200812', shadow: '#000000' });
}

export function paragraph(g, str, x, y, width, { color = '#d8cce4', line = 10, align = 'left' } = {}) {
  const lines = wrap(str, width);
  lines.forEach((l, i) => text(g, l, align === 'center' ? x + width / 2 : x, y + i * line, { color, align }));
  return lines.length * line;
}
