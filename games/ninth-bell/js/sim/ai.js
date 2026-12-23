// The computer opponent. It only ever produces button presses, the same as a
// player, and it sees the other fighter a few frames late.
import { SUB, B } from './consts.js';
import { moveOf } from './moves.js';
import { isCrouching } from './match.js';

export const LEVELS = {
  easy: { react: 24, block: 0.2, antiair: 0.15, combo: 0.15, aggro: 0.35, special: 0.12, pause: 26 },
  normal: { react: 16, block: 0.45, antiair: 0.4, combo: 0.45, aggro: 0.55, special: 0.22, pause: 14 },
  hard: { react: 10, block: 0.72, antiair: 0.7, combo: 0.75, aggro: 0.68, special: 0.3, pause: 5 },
  master: { react: 7, block: 0.85, antiair: 0.85, combo: 0.9, aggro: 0.78, special: 0.36, pause: 2 }
};

// How each fighter likes to fight: preferred distance and which specials suit it.
const STYLE = {
  kael: { far: ['s1'], mid: ['s3', 's1'], anti: 's2', near: ['s3'] },
  nyra: { far: ['s1'], mid: ['s1', 's2'], anti: 's3', near: ['s2', 's3'] },
  brakka: { far: ['s1'], mid: ['s2', 's1'], anti: 's2', near: ['s3'] },
  vex: { far: ['s1', 's2'], mid: ['s3', 's1'], anti: 's3', near: ['s2'] },
  oru: { far: ['s1'], mid: ['s2', 's1'], anti: 's3', near: ['s3'] },
  maris: { far: ['s2'], mid: ['s1', 's3'], anti: 's2', near: ['s3'] },
  serrik: { far: ['s1'], mid: ['s3', 's2'], anti: 's1', near: ['s2'] },
  morvath: { far: ['s1', 's2'], mid: ['s2', 's1'], anti: 's2', near: ['s3'] }
};

export function createAI(level = 'normal', random = Math.random) {
  const cfg = LEVELS[level] || LEVELS.normal;
  const seen = [];
  let queue = [];     // button states to play, one per frame
  let wait = 20;
  let guard = 0, guardLow = false;
  let lastThreat = '';

  const hold = (bits, n) => { for (let i = 0; i < n; i++) queue.push(bits); };
  const tap = (bits, after = 2) => { queue.push(bits); hold(0, after); };

  return {
    think(m, side) {
      const me = m.p[side], foe = m.p[1 - side];
      seen.push({ st: foe.st, mv: foe.mv, t: foe.t, y: foe.y, x: foe.x, crouch: isCrouching(foe) });
      if (seen.length > cfg.react + 1) seen.shift();
      const old = seen[0];
      const fwd = foe.x >= me.x ? B.R : B.L;
      const back = fwd === B.R ? B.L : B.R;
      const dist = Math.abs(old.x - me.x) / SUB;

      if (m.phase === 'finish') {
        if (m.roundWinner !== side) return 0;
        return m.pt > 50 && m.pt % 20 === 0 ? B.SP : 0;
      }
      if (m.phase !== 'fight') { queue = []; return 0; }

      // Keep a connected hit going: ask for the next link while the first lands.
      if (me.st === 'attack' && me.connected && queue.length === 0 && random() < cfg.combo / 4) {
        const next = me.mv === 'lp' ? B.HP : me.mv === 'lk' ? B.HK : me.mv === 'crlp' ? B.D | B.HP : me.mv === 'crlk' ? B.D | B.HK : 0;
        if (next && random() < 0.6) tap(next, 4);
        else if (me.meter >= 100) tap(B.SU, 2);
        else if (me.mv === 'hp' || me.mv === 'uppercut') tap(B.SP, 2);
        else if (next) tap(next, 4);
      }

      // Defence first.
      const attacking = old.st === 'attack' && dist < 110;
      const incoming = m.proj.find((p) => p.o !== side && p.delay < 12 && Math.abs(p.x - me.x) < 130 * SUB);
      const threat = attacking ? old.mv : incoming ? 'p' + incoming.id : '';
      if (threat && threat !== lastThreat) {
        lastThreat = threat;
        const mv = attacking ? moveOf(foe.char, old.mv) : null;
        if (mv && old.y > 0 && random() < cfg.antiair) {
          queue = [];
          if (random() < 0.5) tap(B.D | B.HP, 10);
          else tap(STYLE[me.char].anti === 's2' ? B.D | B.SP : STYLE[me.char].anti === 's3' ? back | B.SP : B.SP, 8);
        } else if (incoming && !attacking && random() < cfg.block * 0.6) {
          queue = [];
          if (dist > 150 && random() < 0.5) tap(fwd | B.U, 24);
          else { guard = 26; guardLow = incoming.ht === 'low'; }
        } else if (random() < cfg.block) {
          queue = [];
          guard = 22;
          guardLow = mv ? mv.h === 'low' : false;
        }
      }
      if (!threat) lastThreat = '';
      if (guard > 0) { guard--; return B.BL | (guardLow ? B.D : 0); }

      if (queue.length) return queue.shift();
      if (wait > 0) { wait--; return 0; }
      wait = Math.floor(random() * cfg.pause);

      const style = STYLE[me.char];
      const special = (slot) => tap(slot === 's2' ? B.D | B.SP : slot === 's3' ? back | B.SP : B.SP, 4);
      const pick = (list) => list[Math.floor(random() * list.length)];

      if (me.meter >= 100 && dist < 80 && random() < 0.3 + cfg.combo * 0.4) tap(B.SU, 6);
      else if (old.st === 'down' || old.st === 'getup') {
        if (dist > 70) hold(fwd, 10); else if (random() < 0.5) hold(B.BL, 14); else hold(0, 10);
      } else if (dist > 190) {
        if (random() < cfg.special * 1.6) special(pick(style.far));
        else if (random() < cfg.aggro) { tap(fwd, 2); tap(fwd, 12); }
        else hold(fwd, 14);
      } else if (dist > 84) {
        const r = random();
        if (r < cfg.special) special(pick(style.mid));
        else if (r < cfg.special + cfg.aggro * 0.25) { hold(fwd | B.U, 6); hold(0, 18); tap(B.HK, 14); }
        else if (r < cfg.special + cfg.aggro) hold(fwd, 8 + Math.floor(random() * 10));
        else if (r < 0.9) hold(back, 8);
        else hold(0, 10);
      } else {
        const r = random();
        if (old.st === 'block' || old.st === 'cblock') {
          if (r < 0.4) tap(B.BL | B.LP, 8);
          else if (old.crouch) tap(B.HP, 12);
          else tap(B.D | B.HK, 16);
        } else if (r < cfg.aggro * 0.5) tap(B.LP, 6);
        else if (r < cfg.aggro * 0.7) tap(B.D | B.LK, 8);
        else if (r < cfg.aggro * 0.85) tap(B.HP, 10);
        else if (r < cfg.aggro) tap(random() < 0.5 ? B.HK : B.LK, 12);
        else if (r < cfg.aggro + cfg.special) special(pick(style.near));
        else if (r < 0.88) hold(back, 10);
        else hold(B.BL, 14);
      }
      return queue.length ? queue.shift() : 0;
    }
  };
}
