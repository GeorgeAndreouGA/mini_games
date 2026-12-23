// Pick your fighter, your rival, the arena and how hard it fights back.
import { text } from '../art/font.js';
import { portrait } from '../art/sprites.js';
import { LOOKS } from '../art/looks.js';
import { FIGHTER_IDS } from '../sim/moves.js';
import { STAGE_IDS, stageName } from '../art/stages.js';
import { panel, title, paragraph } from '../ui/ui.js';
import { standee, backdrop } from './common.js';

export const LEVEL_IDS = ['easy', 'normal', 'hard', 'master'];
export const roster = (save) => FIGHTER_IDS.filter((id) => id !== 'morvath' || save.morvath);

// The grid of faces, shared with the online lobby.
export function fighterGrid(app, g, x0, y0, chosen, pick, onHover, { size = 40, marks = {} } = {}) {
  FIGHTER_IDS.forEach((id, i) => {
    const x = x0 + (i % 4) * (size + 4), y = y0 + Math.floor(i / 4) * (size + 4);
    const locked = id === 'morvath' && !app.save.morvath;
    const state = app.ui.zone('f-' + id, x, y, size, size, () => { if (!locked) pick(id); }, { first: id === chosen, onFocus: () => !locked && onHover(id) });
    const on = state.focused;
    panel(g, x, y, size, size, on ? '#4a2438' : '#1c1128', on ? '#ffffff' : LOOKS[id].color);
    if (locked) {
      g.save();
      g.filter = 'brightness(0)';
      g.drawImage(portrait(id, size - 2), x + 1, y + 1);
      g.restore();
      text(g, '?', x + size / 2, y + size / 2 - 7, { align: 'center', scale: 2, color: '#8a7a98' });
    } else g.drawImage(portrait(id, size - 2), x + 1, y + 1);
    if (marks[id]) {
      g.fillStyle = '#120a1c'; g.fillRect(x + 1, y + size - 10, marks[id].length * 6 + 2, 9);
      text(g, marks[id], x + 2, y + size - 9, { color: '#ffcf4a', outline: null });
    }
    if (on) {
      g.strokeStyle = '#ffcf4a';
      g.lineWidth = 1;
      g.strokeRect(x - 1.5, y - 1.5, size + 3, size + 3);
    }
  });
}

export function createSelect(app, { mode }) {
  const two = mode === 'versus';
  const solo = mode === 'arcade';
  let picks = [null, null], hover = [app.save.fighter || 'kael', 'nyra'], t = 0;
  let stage = Math.floor(Math.random() * 6);

  const step = () => (picks[0] === null ? 0 : picks[1] === null && !solo ? 1 : 2);

  function pick(id) {
    const s = step();
    app.audio.sfx('ok');
    if (s === 0) {
      picks[0] = id;
      app.save.fighter = id;
      app.store();
      app.ui.reset();
    } else {
      picks[1] = id;
      app.ui.reset();
    }
    hover[s === 0 ? 0 : 1] = id;
  }

  function start() {
    app.audio.sfx('ok');
    if (mode === 'arcade') return app.startArcade(picks[0]);
    const arena = STAGE_IDS[stage];
    app.startMatch({ mode, chars: picks.slice(), stage: arena });
  }

  return {
    enter() { app.audio.music('menu'); },
    update() { t++; },
    draw(g) {
      const W = app.W;
      backdrop(app, g, STAGE_IDS[stage], t, 0.62);
      const s = step();
      title(g, W, s === 0 ? (two ? 'PLAYER 1, CHOOSE' : 'CHOOSE YOUR FIGHTER') : s === 1 ? (two ? 'PLAYER 2, CHOOSE' : 'CHOOSE YOUR RIVAL') : 'READY?', 8, 2);
      const side = Math.max(52, (W - 180) / 4);
      const show = [picks[0] || hover[0], picks[1] || hover[1]];
      standee(g, show[0], side, 196, t, { scale: 1.15, pose: picks[0] ? 'win' : 'stance' });
      if (!solo && s > 0) standee(g, show[1], W - side, 196, t, { face: -1, scale: 1.15, variant: show[0] === show[1] ? 1 : 0, pose: picks[1] ? 'win' : 'stance', alpha: s === 1 && !picks[1] ? 0.85 : 1 });
      const gx = Math.round(W / 2 - 86);
      const marks = {};
      if (picks[0]) marks[picks[0]] = two ? 'P1' : 'YOU';
      if (picks[1]) marks[picks[1]] = picks[1] === picks[0] ? '1+2' : two ? 'P2' : 'CPU';
      fighterGrid(app, g, gx, 30, hover[s === 0 ? 0 : 1], pick, (id) => { hover[step() === 0 ? 0 : 1] = id; app.audio.sfx('ui'); }, { marks });

      // who the cursor is on
      const who = LOOKS[show[s === 1 ? 1 : 0]];
      text(g, who.name, W / 2, 122, { align: 'center', scale: 2, color: ['#ffffff', who.glow, who.color] });
      text(g, who.title, W / 2, 139, { align: 'center', color: who.color });
      paragraph(g, who.bio, W / 2 - 92, 151, 184, { align: 'center', color: '#d8cce4' });

      for (let i = 0; i < 2; i++) {
        if (i === 1 && (solo || s === 0)) continue;
        const look = LOOKS[show[i]];
        text(g, look.name, i === 0 ? side : W - side, 202, { align: 'center', scale: 2, color: look.color });
      }

      const y = 222;
      const cx = W / 2;
      if (!solo) app.ui.button(g, 'stage', cx - 152, y, 148, 17, stageName(STAGE_IDS[stage]) + ' >', () => { stage = (stage + 1) % STAGE_IDS.length; app.audio.sfx('ui'); });
      if (!two) {
        app.ui.button(g, 'level', solo ? cx - 74 : cx + 4, y, 148, 17, 'CPU: ' + app.prefs.level.toUpperCase() + ' >', () => {
          app.prefs.level = LEVEL_IDS[(LEVEL_IDS.indexOf(app.prefs.level) + 1) % LEVEL_IDS.length];
          app.storePrefs();
          app.audio.sfx('ui');
        });
      }
      if (s === 2) app.ui.button(g, 'go', cx - 60, y + 22, 120, 20, 'FIGHT!', start, { first: true });
      else if (s === 1) {
        app.ui.button(g, 'random', cx - 60, y + 22, 120, 18, 'RANDOM', () => {
          const list = roster(app.save);
          pick(list[Math.floor(Math.random() * list.length)]);
        });
      }
      app.ui.button(g, 'back', 6, 248, 56, 16, '< BACK', () => this.back());
    },
    back() {
      app.audio.sfx('back');
      app.ui.reset();
      if (picks[1]) picks[1] = null;
      else if (picks[0]) picks[0] = null;
      else app.go('title');
    }
  };
}
