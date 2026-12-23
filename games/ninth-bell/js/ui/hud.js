// Health, rounds, the clock and the meters.
import { text } from '../art/font.js';
import { portrait } from '../art/sprites.js';
import { LOOKS } from '../art/looks.js';
import { panel } from './ui.js';

const bar = (g, x, y, w, h, color) => { if (w > 0) { g.fillStyle = color; g.fillRect(x, y, w, h); } };

export function createHud() {
  let ghost = [1, 1], wait = [0, 0], combo = [null, null];
  return {
    reset() { ghost = [1, 1]; wait = [0, 0]; combo = [null, null]; },
    hit(side, hits, dmg) {
      if (hits >= 2) combo[side] = { hits, dmg, t: 0 };
      wait[1 - side] = 30;
    },
    update(m) {
      for (let i = 0; i < 2; i++) {
        const k = m.p[i].hp / m.p[i].maxHp;
        if (ghost[i] < k) ghost[i] = k;
        if (wait[i] > 0) wait[i]--;
        else if (ghost[i] > k) ghost[i] = Math.max(k, ghost[i] - 0.008);
        if (combo[i] && ++combo[i].t > 80) combo[i] = null;
      }
    },
    draw(g, W, m, names, variants, tick, meterY = 258) {
      const mid = Math.round(W / 2);
      const barW = mid - 62;
      for (let i = 0; i < 2; i++) {
        const f = m.p[i], look = LOOKS[f.char];
        const k = f.hp / f.maxHp;
        const left = i === 0;
        const px = left ? 4 : W - 36;
        panel(g, px, 4, 32, 32, '#24142c', look.color);
        const face = portrait(f.char, 30, variants[i]);
        if (left) g.drawImage(face, px + 1, 5);
        else { g.save(); g.translate(px + 31, 5); g.scale(-1, 1); g.drawImage(face, 0, 0); g.restore(); }
        const x = left ? 39 : W - 39 - barW;
        panel(g, x, 7, barW, 12, '#2a0c14', '#e8d8a8');
        const inner = barW - 4;
        const gw = Math.round(inner * ghost[i]), hw = Math.round(inner * k);
        bar(g, left ? x + 2 + inner - gw : x + 2, 9, gw, 8, '#fff2c8');
        const hx = left ? x + 2 + inner - hw : x + 2;
        const low = k < 0.25 && (tick >> 3) % 2;
        bar(g, hx, 9, hw, 8, k > 0.5 ? '#f0b824' : k > 0.25 ? '#f07a1c' : low ? '#ff6a5a' : '#d8242c');
        bar(g, hx, 9, hw, 2, 'rgba(255,255,255,0.45)');
        bar(g, hx, 15, hw, 2, 'rgba(0,0,0,0.25)');
        const nx = left ? x + 1 : x + barW - 1;
        text(g, names[i], nx, 23, { align: left ? 'left' : 'right', color: '#fff' });
        for (let n = 0; n < m.need; n++) {
          const bx = left ? x + barW - 8 - n * 9 : x + 2 + n * 9;
          const won = m.wins[i] > n;
          // little bells mark rounds won
          g.fillStyle = '#120a1c'; g.fillRect(bx - 1, 22, 9, 10);
          g.fillStyle = won ? '#ffcf4a' : '#4a3a58';
          g.fillRect(bx + 2, 23, 3, 1); g.fillRect(bx + 1, 24, 5, 3); g.fillRect(bx, 27, 7, 2); g.fillRect(bx + 3, 30, 1, 1);
        }
        // meter
        const mw = Math.min(132, mid - 40);
        const mx = left ? 8 : W - 8 - mw;
        const full = f.meter >= 100;
        panel(g, mx, meterY, mw, 8, '#140c20', full ? ((tick >> 3) % 2 ? '#fff' : look.glow) : '#8a7a98');
        const fill = Math.round((mw - 4) * f.meter / 100);
        bar(g, left ? mx + 2 : mx + mw - 2 - fill, meterY + 2, fill, 4, full ? look.glow : look.color);
        if (full && meterY > 100) text(g, 'SUPER READY', left ? mx : mx + mw, meterY - 10, { align: left ? 'left' : 'right', color: look.glow });
        // combo counter
        const c = combo[i];
        if (c) {
          const slide = Math.min(1, c.t / 6);
          const cx = left ? 10 - (1 - slide) * 60 : W - 10 + (1 - slide) * 60;
          text(g, `${c.hits} HITS`, cx, 46, { align: left ? 'left' : 'right', scale: 2, color: ['#fff6c8', '#ffcf4a', '#ff7a2f'] });
          text(g, `${c.dmg} DAMAGE`, cx, 63, { align: left ? 'left' : 'right', color: '#e8dcf0' });
        }
      }
      panel(g, mid - 19, 4, 38, 24, '#1a1026', '#e8d8a8');
      const secs = Math.ceil(m.timer / 60);
      text(g, m.endless ? '--' : String(secs).padStart(2, '0'), mid + 1, 9, { align: 'center', scale: 2, color: secs <= 10 ? '#ff6a5a' : '#fff2c8' });
      text(g, `ROUND ${m.round}`, mid, 31, { align: 'center', color: '#c8b8d8' });
    }
  };
}
