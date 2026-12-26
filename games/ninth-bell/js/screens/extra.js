// The versus card, the move list, the options and the arcade ending.
import { text } from '../art/font.js';
import { portrait, spriteFor } from '../art/sprites.js';
import { LOOKS } from '../art/looks.js';
import { RITES } from '../art/fx.js';
import { FIGHTER_IDS, SPECIALS } from '../sim/moves.js';
import { stageName } from '../art/stages.js';
import { panel, title, banner, paragraph } from '../ui/ui.js';
import { standee, backdrop } from './common.js';
import { LEVEL_IDS } from './select.js';
import { edges } from '../view.js';

export function createVersus(app, { chars, names, stage, heading, ms = 2600, variants = [0, 0], onDone }) {
  let t = 0, finished = false;
  const until = performance.now() + ms;
  const done = () => { if (!finished) { finished = true; onDone(); } };
  return {
    enter() {
      app.audio.music(stage);
      app.audio.sfx('super');
      // Draw the common poses ahead of the bell so the first blow does not stutter.
      chars.forEach((char, i) => {
        const at = { char, face: 1, stun: 0, jx: 0, vy: 0 };
        for (let k = 0; k < 112; k += 4) spriteFor({ ...at, st: 'idle', t: k, x: 0 }, variants[i]);
        for (const st of ['walkf', 'walkb']) for (let x = 0; x < 120; x += 6) spriteFor({ ...at, st, t: 0, x: x * 100 }, variants[i]);
      });
    },
    update() { t++; if (performance.now() > until) done(); },
    draw(g) {
      const W = app.W;
      backdrop(app, g, stage, t, 0.66);
      const k = 1 - Math.pow(1 - Math.min(1, t / 22), 3);
      for (let i = 0; i < 2; i++) {
        const look = LOOKS[chars[i]];
        const x = i ? W - (W * 0.25) * k + (1 - k) * 120 : (W * 0.25) * k - (1 - k) * 120;
        g.fillStyle = look.color;
        g.globalAlpha = 0.18;
        g.beginPath();
        g.moveTo(i ? W : 0, 40); g.lineTo(W / 2 + (i ? 30 : -30), 40); g.lineTo(W / 2 + (i ? -10 : 10), 216); g.lineTo(i ? W : 0, 216);
        g.fill();
        g.globalAlpha = 1;
        standee(g, chars[i], x, 206, t, { face: i ? -1 : 1, scale: 1.5, variant: variants[i] });
        text(g, names[i], x, 216, { align: 'center', scale: 3, color: ['#ffffff', look.glow, look.color] });
        text(g, look.title, x, 242, { align: 'center', color: '#d8cce4' });
      }
      if (t > 14) banner(g, W, 'VS', 98 - (t < 20 ? 6 : 0), t < 20 ? 9 : 7);
      text(g, heading || stageName(stage), W / 2, 14, { align: 'center', scale: 2, color: '#ffe8b8' });
      app.ui.zone('skip', 0, edges.top, W, edges.bottom - edges.top, () => { if (t > 30 && ms < 3000) done(); }, { first: true });
    },
    back() {}
  };
}

const INPUTS = {
  keys: { s1: 'O', s2: '↓ + O', s3: 'BACK + O', su: 'SPACE  (FULL METER)' },
  touch: { s1: 'SP', s2: '↓ + SP', s3: 'BACK + SP', su: 'SUPER  (FULL METER)' }
};

export function createMoves(app, { onBack } = {}) {
  let who = app.save.fighter || 'kael', t = 0, page = 0;
  return {
    update() { t++; },
    draw(g) {
      const W = app.W;
      backdrop(app, g, 'bells', t, 0.72);
      title(g, W, 'MOVE LIST', 6, 2);
      const size = 26;
      const x0 = W / 2 - (FIGHTER_IDS.length * (size + 4) - 4) / 2;
      FIGHTER_IDS.forEach((id, i) => {
        const x = x0 + i * (size + 4), y = 26;
        const s = app.ui.zone('m-' + id, x, y, size, size, () => { who = id; app.audio.sfx('ui'); }, { first: id === who, onFocus: () => { who = id; } });
        panel(g, x, y, size, size, who === id ? '#4a2438' : '#1c1128', s.focused ? '#ffffff' : LOOKS[id].color);
        g.drawImage(portrait(id, size - 2), x + 1, y + 1);
      });
      const look = LOOKS[who];
      const keys = app.touchMode ? INPUTS.touch : INPUTS.keys;
      text(g, look.name, W / 2, 58, { align: 'center', scale: 2, color: look.color });
      const left = Math.max(8, W / 2 - 214), width = Math.min(W - 16, 428);
      panel(g, left, 76, width, 152);
      if (page === 0) {
        ['s1', 's2', 's3', 'su'].forEach((slot, i) => {
          const y = 84 + i * 20;
          text(g, slot === 'su' ? 'SUPER' : 'SPECIAL', left + 10, y, { color: '#8a7a98' });
          text(g, SPECIALS[who][slot].name, left + 74, y, { color: slot === 'su' ? look.glow : '#ffffff' });
          text(g, keys[slot], left + width - 10, y, { align: 'right', color: '#ffcf4a' });
        });
        text(g, 'LAST RITE', left + 10, 166, { color: '#8a7a98' });
        text(g, RITES[who], left + 74, 166, { color: '#ff6a5a' });
        paragraph(g, 'When the last round is won and your rival is reeling, press ' + (app.touchMode ? 'SP' : 'O') + ' to perform it.', left + 10, 180, width - 20, { color: '#b8a8c8' });
      } else {
        const rows = app.touchMode
          ? [['PUNCH / KICK', 'P  K'], ['HEAVY', 'HP  HK'], ['UPPERCUT', '↓ + HP'], ['SWEEP', '↓ + HK'], ['BLOCK', 'HOLD BL (↓ FOR LOW)'], ['THROW', 'BL + P  (UP CLOSE)'], ['DASH', 'FLICK ← ← OR → →'], ['COMBO', 'P, P, HP THEN SPECIAL']]
          : [['PUNCH / KICK', 'J  K'], ['HEAVY', 'U  I'], ['UPPERCUT', 'S + U'], ['SWEEP', 'S + I'], ['BLOCK', 'HOLD L (S FOR LOW)'], ['THROW', 'L + J  (UP CLOSE)'], ['DASH', 'TAP A A OR D D'], ['COMBO', 'J, J, U THEN SPECIAL']];
        rows.forEach(([a, b], i) => {
          text(g, a, left + 10, 84 + i * 14, { color: '#8a7a98' });
          text(g, b, left + width - 10, 84 + i * 14, { align: 'right', color: '#ffffff' });
        });
        if (!app.touchMode) paragraph(g, '2 players: P1 uses WASD, F G H (punch kick block), R T Y. P2 uses the arrows, K L ; and I O P.', left + 10, 200, width - 20, { color: '#b8a8c8' });
      }
      app.ui.button(g, 'page', W / 2 - 70, 234, 140, 17, page === 0 ? 'BASIC MOVES >' : 'SPECIAL MOVES >', () => { page = 1 - page; app.audio.sfx('ui'); });
      app.ui.button(g, 'back', 6, 248, 56, 16, '< BACK', () => this.back());
    },
    back() { app.audio.sfx('back'); if (onBack) onBack(); else app.go('title'); }
  };
}

export function createOptions(app) {
  let t = 0, sure = false;
  return {
    update() { t++; },
    draw(g) {
      const W = app.W;
      backdrop(app, g, 'shrine', t, 0.66);
      title(g, W, 'OPTIONS', 14, 3);
      const onoff = (v) => (v ? 'ON' : 'OFF');
      const rows = [
        ['sound', 'SOUND: ' + onoff(app.prefs.sound), () => app.toggle('sound')],
        ['music', 'MUSIC: ' + onoff(app.prefs.music), () => app.toggle('music')],
        ['blood', 'BLOOD: ' + onoff(app.prefs.blood), () => app.toggle('blood')],
        ['shake', 'SCREEN SHAKE: ' + onoff(app.prefs.shake), () => app.toggle('shake')],
        ['level', 'DIFFICULTY: ' + app.prefs.level.toUpperCase(), () => { app.prefs.level = LEVEL_IDS[(LEVEL_IDS.indexOf(app.prefs.level) + 1) % LEVEL_IDS.length]; app.storePrefs(); }],
        ['reset', sure ? 'PRESS AGAIN TO ERASE' : 'RESET STORY', () => { if (!sure) { sure = true; return; } sure = false; app.resetStory(); }]
      ];
      rows.forEach(([id, label, run], i) => app.ui.button(g, id, W / 2 - 100, 52 + i * 26, 200, 20, label, () => { app.audio.sfx('ui'); run(); }, { first: i === 0 }));
      app.ui.button(g, 'back', W / 2 - 40, 224, 80, 18, '< BACK', () => this.back());
    },
    back() { app.audio.sfx('back'); app.go('title'); }
  };
}

export function createEnding(app, { char, heading, body }) {
  let t = 0;
  return {
    enter() { app.audio.music('story'); app.audio.sfx('win'); },
    update() { t++; },
    draw(g) {
      const W = app.W;
      backdrop(app, g, 'bells', t, 0.5);
      banner(g, W, heading, 18, 4);
      standee(g, char, W / 2, 190, t, { scale: 1.2, pose: 'win' });
      panel(g, W / 2 - 180, 196, 360, 48);
      paragraph(g, body, W / 2 - 170, 203, 340, { align: 'center', color: '#ffe8b8', line: 11 });
      if (t > 50) app.ui.button(g, 'done', W / 2 - 60, 248, 120, 19, 'MAIN MENU', () => app.go('title'), { first: true });
    },
    back() { app.go('title'); }
  };
}
