// Story mode: the chapter map and the talking between fights.
import { text, wrap } from '../art/font.js';
import { portrait } from '../art/sprites.js';
import { LOOKS } from '../art/looks.js';
import { panel, title } from '../ui/ui.js';
import { standee, backdrop } from './common.js';
import { CHAPTERS } from '../story.js';
import { edges } from '../view.js';

export function createStoryMap(app) {
  let t = 0;
  let shown = Math.min(app.save.chapter, CHAPTERS.length - 1);
  return {
    enter() { app.audio.music('story'); },
    update() { t++; },
    draw(g) {
      const W = app.W;
      const ch = CHAPTERS[shown];
      backdrop(app, g, ch.stage, t, 0.62);
      title(g, W, 'THE NINTH BELL', 8, 2);
      const listX = 14, listW = Math.min(230, W * 0.52);
      CHAPTERS.forEach((c, i) => {
        const locked = i > app.save.chapter;
        const done = i < app.save.chapter || app.save.done;
        app.ui.button(g, 'ch' + i, listX, 36 + i * 28, listW, 23, locked ? `${i + 1}  ???` : `${i + 1}  ${c.title}${done ? '  ★' : ''}`, () => {
          app.audio.sfx('ok');
          app.startStory(i, i === app.save.chapter && !app.save.done ? app.save.fight : 0);
        }, { disabled: locked, first: i === shown, onFocus: () => { shown = i; app.audio.sfx('ui'); } });
      });
      const px = listX + listW + (W - listX - listW) / 2;
      standee(g, ch.hero, px - 16, 186, t, { scale: 1.2 });
      text(g, 'YOU PLAY', px, 34, { align: 'center', color: '#c8b8d8' });
      text(g, LOOKS[ch.hero].name, px, 44, { align: 'center', scale: 2, color: LOOKS[ch.hero].color });
      const foes = ch.fights.map((f) => f.vs);
      const fx = px - (foes.length * 36 - 4) / 2;
      text(g, 'AGAINST', px, 196, { align: 'center', color: '#c8b8d8' });
      foes.forEach((id, i) => {
        panel(g, fx + i * 36, 206, 32, 32, '#1c1128', LOOKS[id].color);
        g.drawImage(portrait(id, 30, ch.fights[i].variant || 0), fx + i * 36 + 1, 207);
      });
      app.ui.button(g, 'back', 6, 248, 56, 16, '< BACK', () => this.back());
    },
    back() { app.audio.sfx('back'); app.go('title'); }
  };
}

// lines: [[who, text]], left/right: fighter ids on stage.
export function createScene(app, { lines, stage, left, right, variants = [0, 0], heading = '', onDone }) {
  let i = 0, shown = 0, t = 0, finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    onDone();
  };
  const advance = () => {
    if (shown < lines[i][1].length) { shown = lines[i][1].length; return; }
    if (i + 1 >= lines.length) return done();
    i++;
    shown = 0;
    app.audio.sfx('ui');
  };
  return {
    enter() { app.audio.music('story'); },
    update() {
      t++;
      if (shown < lines[i][1].length) {
        shown = Math.min(lines[i][1].length, shown + 1);
        if (t % 4 === 0) app.audio.sfx('type');
      }
    },
    draw(g) {
      const W = app.W;
      const [who, line] = lines[i];
      backdrop(app, g, stage, t, who ? 0.2 : 0.55);
      const lx = Math.round(W * 0.24), rx = Math.round(W * 0.76);
      // A speaker who is neither of the two walks in on the right.
      const leftWho = left, rightWho = who && who !== left && who !== right ? who : right;
      if (leftWho) standee(g, leftWho, lx, 196, t, { variant: variants[0], alpha: who && who !== leftWho ? 0.55 : 1 });
      if (rightWho) standee(g, rightWho, rx, 196, t + 20, { face: -1, variant: rightWho === right ? variants[1] : 0, alpha: who && who !== rightWho ? 0.55 : 1 });
      // cinema bars
      g.fillStyle = '#07040c';
      g.fillRect(0, edges.top, W, 16);
      if (heading) text(g, heading, W / 2, edges.top + 5, { align: 'center', color: '#ffcf4a' });
      app.ui.zone('next', 0, 16, W, edges.bottom - 16, advance, { first: true });
      const bx = 8, bw = W - 16, by = 198, bh = 66;
      panel(g, bx, by, bw, bh, '#120a1e', who ? LOOKS[who].color : '#e8d8a8');
      let tx = bx + 10, tw = bw - 20;
      if (who) {
        const side = who === rightWho ? 1 : 0;
        const size = 56;
        const px = side ? bx + bw - size - 5 : bx + 5;
        panel(g, px, by + 5, size, size, '#2a1a3a', LOOKS[who].color);
        g.save();
        if (side) { g.translate(px + size - 1, by + 6); g.scale(-1, 1); g.drawImage(portrait(who, size - 2, variants[side]), 0, 0); }
        else g.drawImage(portrait(who, size - 2, variants[side]), px + 1, by + 6);
        g.restore();
        if (!side) tx += size + 2;
        tw -= size + 2;
        text(g, LOOKS[who].name, tx, by + 8, { color: LOOKS[who].color });
      }
      // wrap the whole line first so words do not jump while it types
      let left2 = shown;
      wrap(line, tw).forEach((row, n) => {
        if (left2 <= 0) return;
        const part = row.slice(0, left2);
        left2 -= row.length + 1;
        if (who) text(g, part, tx, by + 21 + n * 11, { color: '#f4eefc' });
        else text(g, part, bx + bw / 2 - (row.length * 6 - 1) / 2, by + 16 + n * 12, { color: '#ffe8b8' });
      });
      if (shown >= line.length && (t >> 4) % 2) text(g, '↓', bx + bw / 2, by + bh - 11, { align: 'center', color: '#ffcf4a' });
      app.ui.button(g, 'skip', W - 92, edges.top + 2, 50, 12, 'SKIP >', done);
    },
    back() { done(); }
  };
}
