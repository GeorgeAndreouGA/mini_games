// The front door, with two computer fighters going at it behind the menu.
import { createFight } from './fight.js';
import { text } from '../art/font.js';
import { STAGE_IDS } from '../art/stages.js';
import { FIGHTER_IDS } from '../sim/moves.js';

import { edges } from '../view.js';
export function createTitle(app) {
  let demo = null, t = 0, n = Math.floor(Math.random() * 56);

  function newDemo() {
    n++;
    const a = FIGHTER_IDS[n % 7], b = FIGHTER_IDS[n % 7 === 6 ? 1 : (n * 3 + 2) % 7];
    demo = createFight(app, {
      chars: [a, b], stage: STAGE_IDS[n % 6], demo: true,
      control: [{ kind: 'ai', level: 'hard' }, { kind: 'ai', level: 'hard' }],
      finisher: false, results: () => []
    });
  }

  const ITEMS = [
    ['story', 'STORY', () => app.go('storymap')],
    ['arcade', 'ARCADE', () => app.go('select', { mode: 'arcade' })],
    ['cpu', 'VS COMPUTER', () => app.go('select', { mode: 'cpu' })],
    ['versus', '2 PLAYERS', () => app.go('select', { mode: 'versus' })],
    ['online', 'ONLINE', () => app.go('online')],
    ['training', 'TRAINING', () => app.go('select', { mode: 'training' })],
    ['moves', 'MOVE LIST', () => app.go('moves')],
    ['options', 'OPTIONS', () => app.go('options')]
  ];

  return {
    enter() { app.audio.music('menu'); newDemo(); app.showBack(true); },
    leave() { app.showBack(false); },
    update() {
      t++;
      demo.update();
      if (demo.match.phase === 'matchover' && demo.match.pt > 120) newDemo();
    },
    draw(g) {
      const W = app.W;
      demo.draw(g);
      g.fillStyle = 'rgba(10,5,20,0.42)';
      g.fillRect(0, edges.top, W, edges.bottom - edges.top);
      const bob = Math.round(Math.sin(t / 40) * 2);
      bellIcon(g, W / 2, 18 + bob, t);
      text(g, 'NINTH BELL', W / 2, 40 + bob, { align: 'center', scale: 6, color: ['#fff6c8', '#ffe27a', '#ffb02e', '#ff6a2f', '#c8242a'], outline: '#1c0612', shadow: '#000000' });
      text(g, 'NINE HELD HIM. ONLY EIGHT STILL RING.', W / 2, 88 + bob, { align: 'center', color: '#e8dcf0' });
      // Buttons down both sides, so the fight behind stays in view.
      const bw = 108, edge = Math.max(12, Math.round(W / 2 - 236));
      ITEMS.forEach(([id, label, run], i) => {
        const col = Math.floor(i / 4), row = i % 4;
        app.ui.button(g, id, col ? W - edge - bw : edge, 134 + row * 26, bw, 21, label, () => { app.audio.sfx('ok'); run(); }, { first: i === 0 });
      });
      if (app.save.wins > 0) text(g, `WINS ${app.save.wins}`, W / 2, edges.bottom - 14, { align: 'center', color: '#c8b8d8' });
    },
    back() {}
  };
}

export function bellIcon(g, x, y, t, color = '#ffcf4a') {
  const swing = Math.sin(t / 18) * 3;
  for (let i = 0; i < 14; i++) {
    const w = Math.round(4 + (i / 13) * (i / 13) * 7);
    const sx = x + swing * (i / 14);
    g.fillStyle = color; g.fillRect(Math.round(sx - w), y + i, w * 2, 1);
    g.fillStyle = '#fff0b0'; g.fillRect(Math.round(sx - w + 2), y + i, 2, 1);
    g.fillStyle = '#a8701c'; g.fillRect(Math.round(sx + w - 3), y + i, 3, 1);
  }
  g.fillStyle = color; g.fillRect(Math.round(x + swing - 13), y + 14, 26, 2);
  g.fillStyle = '#e8dcf0'; g.fillRect(Math.round(x + swing * 1.8 - 1), y + 16, 3, 3);
  g.fillStyle = '#6a4a2a'; g.fillRect(x - 1, y - 4, 2, 4);
}
