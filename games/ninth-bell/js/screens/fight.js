// The fight as the player sees it: runs the match, then draws it.
import { newMatch, step } from '../sim/match.js';
import { createAI } from '../sim/ai.js';
import { moveOf, BODY } from '../sim/moves.js';
import { B } from '../sim/consts.js';
import { drawStage, FLOOR_Y } from '../art/stages.js';
import { spriteFor, portrait } from '../art/sprites.js';
import { LOOKS } from '../art/looks.js';
import { drawShot, drawMoveFx, drawTrail, drawRite, createFx, RITES } from '../art/fx.js';
import { text } from '../art/font.js';
import { createHud } from '../ui/hud.js';
import { panel, shade, banner } from '../ui/ui.js';
import { STAGE_W } from '../sim/consts.js';
import { edges } from '../view.js';

const QUIET = { sfx() {} };
const SHOT_SOUND = { fire: 'fire', ice: 'ice', knife: 'knife', ring: 'ring', crescent: 'crescent', orb: 'orb', quake: 'quake', geyser: 'water', vortex: 'water', blizzard: 'ice', bell: 'ring', hands: 'orb', meteor: 'fire' };

const tints = new WeakMap();
function tinted(canvas, kind) {
  let set = tints.get(canvas);
  if (!set) tints.set(canvas, (set = {}));
  if (set[kind]) return set[kind];
  const c = document.createElement('canvas');
  c.width = canvas.width;
  c.height = canvas.height;
  const g = c.getContext('2d');
  g.drawImage(canvas, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = { white: 'rgba(255,255,255,0.55)', ice: 'rgba(120,220,255,0.62)', dark: 'rgba(8,4,18,0.78)', burn: 'rgba(255,110,30,0.5)', gold: 'rgba(255,220,120,0.55)' }[kind];
  g.fillRect(0, 0, c.width, c.height);
  return (set[kind] = c);
}

// cfg: chars, stage, names, variants, control: [{kind:'keys', layout}|{kind:'ai', level}|{kind:'net'}],
// hp, meter, rounds, finisher, training, net, onEnd(winner, match), results: [{label, run}], onQuit, onMoves
export function createFight(app, cfg) {
  const fx = createFx(app.prefs);
  const hud = createHud();
  const variants = cfg.variants || [0, cfg.chars[0] === cfg.chars[1] ? 1 : 0];
  const names = cfg.names || cfg.chars.map((c) => LOOKS[c].name);
  const net = cfg.net || null;
  let match = net ? net.rollback.state : newMatch({ chars: cfg.chars, hp: cfg.hp, meter: cfg.meter, rounds: cfg.rounds, finisher: cfg.finisher });
  if (cfg.training) match.endless = true;
  const ais = cfg.control.map((c) => (c.kind === 'ai' ? createAI(c.level) : null));
  let camX = (STAGE_W - app.W) / 2, shake = 0, tick = 0, paused = false, over = 0, result = null, excite = 0, slow = 0;
  let announce = [], flashes = [0, 0], cut = null, stall = 0, lost = '', leaving = false, round = 1;
  let dummy = 0, lastCombo = { hits: 0, dmg: 0 }, rite = { lift: 0, hide: false, tint: null, squash: 1 };
  let ribbons = [makeRibbons(0), makeRibbons(1)];
  const DUMMY = ['STAND', 'CROUCH', 'BLOCK', 'JUMP', 'FIGHT BACK'];

  const demo = !!cfg.demo;
  if (!demo) app.audio.music(cfg.stage);

  function makeRibbons(side) {
    return (LOOKS[cfg.chars[side]].ribbons || []).map((def) => ({ def, pts: null }));
  }

  function say(t, opts = {}) {
    announce = announce.filter((a) => a.keep);
    announce.push({ text: t, t: 0, dur: 70, scale: 5, y: 92, ...opts });
  }

  const screenX = (side) => match.p[side].x / 100 - camX;

  function handle(e) {
    // The fight behind the title screen keeps quiet.
    const s = demo ? QUIET : app.audio;
    const f = e.side !== undefined && match.p[e.side] ? match.p[e.side] : null;
    switch (e.type) {
      case 'round': {
        const last = match.wins[0] === match.need - 1 && match.wins[1] === match.need - 1;
        say(last ? 'FINAL ROUND' : `ROUND ${e.round}`, { dur: 60 });
        s.sfx('round');
        break;
      }
      case 'fight': say('FIGHT!', { dur: 40, scale: 6 }); s.sfx('fight'); break;
      case 'hit': {
        const victim = match.p[1 - e.side];
        const dir = victim.x >= match.p[e.side].x ? 1 : -1;
        fx.hit(e.x, e.y, e.heavy, e.fx, dir);
        flashes[1 - e.side] = 4;
        shake = Math.max(shake, e.heavy ? 6 : 2);
        s.sfx(e.heavy ? 'heavy' : 'hit');
        hud.hit(e.side, e.combo || 1, e.dmg || 0);
        if (e.combo >= 2) lastCombo = { hits: e.combo, dmg: e.dmg };
        if (e.heavy) excite = 40;
        break;
      }
      case 'block': fx.block(e.x, e.y, e.side === 0 ? 1 : -1); s.sfx('block'); break;
      case 'armor': fx.block(e.x, e.y, 0); s.sfx('block'); shake = Math.max(shake, 3); break;
      case 'clash': fx.block(e.x, e.y, 0); s.sfx('block'); break;
      case 'counter': say('COUNTER!', { dur: 36, scale: 3, y: 70 }); fx.ring(e.x, e.y, '#dff8ff'); s.sfx('counter'); break;
      case 'special': {
        const mv = moveOf(f.char, e.id);
        announce.push({ text: mv.name, t: 0, dur: 40, scale: 1, y: 70, side: e.side, keep: true });
        s.sfx(mv.proj ? 'swing' : mv.tele ? 'vanish' : mv.fx === 'fire' ? 'fire' : mv.fx === 'ice' ? 'ice' : mv.fx === 'water' ? 'water' : 'swing');
        break;
      }
      case 'super': cut = { side: e.side, name: moveOf(match.p[e.side].char, 'su').name }; s.sfx('super'); excite = 60; break;
      case 'spawn': s.sfx(SHOT_SOUND[e.k]); break;
      case 'whiff': s.sfx(e.heavy ? 'swing' : 'whiff'); break;
      case 'jump': s.sfx('jump'); fx.dust(f.x / 100, 4); break;
      case 'dash': s.sfx('dash'); fx.dust(f.x / 100, 5); break;
      case 'thud': s.sfx('thud'); fx.dust(f.x / 100, 10, 1.6); shake = Math.max(shake, 3); break;
      case 'quake': s.sfx('quake'); shake = 9; excite = 40; fx.dust(e.x === undefined ? f.x / 100 : e.x, 14, 3); break;
      case 'vanish': case 'appear': s.sfx(e.type === 'vanish' ? 'vanish' : 'whiff'); for (let i = 0; i < 5; i++) fx.dust(e.x / 100, 3); fx.ring(e.x / 100, 50, LOOKS[f.char].color, 2.4, 14); break;
      case 'grab': s.sfx('block'); break;
      case 'ko':
        say(match.perfect && e.side >= 0 ? 'UNTOUCHED!' : 'K.O.', { dur: 110, scale: match.perfect ? 4 : 7, y: 86 });
        s.sfx('ko'); shake = 10; excite = 120;
        if (!net) slow = 50;
        break;
      case 'timeup': say('TIME UP', { dur: 110 }); s.sfx('ko'); break;
      case 'finishprompt': say('END IT!', { dur: 100, scale: 6, pulse: true }); s.sfx('finish'); excite = 200; break;
      case 'rite': say(RITES[match.p[e.side].char], { dur: 200, scale: 3, y: 62 }); s.sfx('rite'); break;
      case 'matchover': break;
    }
  }

  function inputFor(side) {
    const c = cfg.control[side];
    if (c.kind === 'ai') return ais[side].think(match, side);
    if (c.kind === 'keys') return app.input.sample(c.layout);
    return 0;
  }

  function dummyInput() {
    const f = match.p[1];
    if (DUMMY[dummy] === 'CROUCH') return B.D;
    if (DUMMY[dummy] === 'BLOCK') return B.BL | (match.p[0].st === 'attack' && moveOf(match.p[0].char, match.p[0].mv).h === 'low' ? B.D : 0);
    if (DUMMY[dummy] === 'JUMP') return f.st === 'idle' && tick % 50 === 0 ? B.U : 0;
    if (DUMMY[dummy] === 'FIGHT BACK') return (ais[1] || (ais[1] = createAI('normal'))).think(match, 1);
    return 0;
  }

  function advance() {
    if (net) {
      const rb = net.rollback;
      // Both sides aim for the same frame by the server's clock.
      const target = Math.floor((net.now() - net.startAt) * 60 / 1000);
      let steps = Math.max(0, Math.min(3, target - rb.frame));
      if (target < 0) return;
      let waited = false;
      while (steps-- > 0) {
        const events = rb.tick(app.input.sample('solo'));
        if (!events) { waited = true; break; }
        match = rb.state;
        events.forEach(handle);
      }
      for (const e of rb.idle()) handle(e);
      match = rb.state;
      stall = waited ? stall + 1 : 0;
      if (rb.desync && !lost) lost = 'THE TWO GAMES DRIFTED APART';
      if (stall > 60 * 7 && !lost) lost = 'CONNECTION LOST';
      if (net.gone() && !lost && rb.confirmed.phase !== 'matchover') lost = 'YOUR OPPONENT LEFT';
      return;
    }
    const bits = [inputFor(0), cfg.training ? dummyInput() : inputFor(1)];
    step(match, bits).forEach(handle);
    if (cfg.training) {
      match.timer = 99 * 60;
      for (const f of match.p) {
        if (f.st === 'idle' || f.st === 'walkf' || f.st === 'walkb' || f.st === 'crouch') { f.hp = f.maxHp; if (f.side === 0) f.meter = 100; }
        else if (f.hp < 1) f.hp = 1;
      }
    }
  }

  function updateRibbons(side, sprite, x, y, face) {
    for (const r of ribbons[side]) {
      const a = sprite.anchors[r.def.at];
      const ax = x + face * a[0], ay = y + a[1];
      if (!r.pts) r.pts = Array.from({ length: r.def.len }, (_, i) => ({ x: ax - face * i * 2, y: ay + i * 3, px: ax - face * i * 2, py: ay + i * 3 }));
      const pts = r.pts;
      pts[0].x = ax; pts[0].y = ay;
      for (let i = 1; i < pts.length; i++) {
        const p = pts[i];
        const vx = (p.x - p.px) * 0.86, vy = (p.y - p.py) * 0.86;
        p.px = p.x; p.py = p.y;
        p.x += vx - face * (0.18 + Math.sin(tick / 11 + i) * 0.12);
        p.y += vy + 0.32 + Math.sin(tick / 7 + i * 0.8) * 0.1;
      }
      for (let k = 0; k < 2; k++) {
        for (let i = 1; i < pts.length; i++) {
          const a0 = pts[i - 1], b0 = pts[i];
          const dx = b0.x - a0.x, dy = b0.y - a0.y, d = Math.hypot(dx, dy) || 1;
          b0.x = a0.x + (dx / d) * 3.4;
          b0.y = Math.min(FLOOR_Y, a0.y + (dy / d) * 3.4);
        }
      }
    }
  }

  function drawRibbons(g, side, front) {
    for (const r of ribbons[side]) {
      if (!r.pts || (r.def.at === 'handN') !== front) continue;
      const pts = r.pts;
      for (const [color, shrink, dy] of [['#140818', -2, 0], [r.def.color[1], 0, 0], [r.def.color[0], 2, -1]]) {
        g.fillStyle = color;
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i];
          const w = Math.max(1, Math.round(r.def.width * (1 - (i / pts.length) * 0.65) - shrink));
          const n = Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))) || 1;
          for (let k = 0; k <= n; k++) g.fillRect(Math.round(a.x + ((b.x - a.x) * k) / n - w / 2), Math.round(a.y + ((b.y - a.y) * k) / n - w / 2 + dy), w, w);
        }
      }
    }
  }

  // Fast fists, feet and blades leave a short trail behind them.
  const TRAIL_LIFE = 5;
  let trails = [];
  function swing(side, f, before, sprite) {
    if (!before || before.sprite === sprite || before.face !== f.face || f.st !== 'attack') return;
    const mv = moveOf(f.char, f.mv);
    const striking = f.t <= mv.s + 2 || ((mv.hits || mv.anim === 'spin') && f.t < mv.s + mv.a);
    if (!striking) return;
    const a = before.sprite.anchors, b = sprite.anchors;
    const moved = (k) => Math.hypot(b[k][0] - a[k][0], b[k][1] - a[k][1]);
    const add = (k, pivot, width) => trails.push({ side, from: a[k], to: b[k], pivot: b[pivot], width, life: TRAIL_LIFE });
    let best = null;
    for (const [k, pivot, width] of [['handN', 'chest', 5], ['handF', 'chest', 5], ['footN', 'hips', 7], ['footF', 'hips', 7]]) {
      if (moved(k) > (best ? moved(best[0]) : 15)) best = [k, pivot, width];
    }
    if (best) add(...best);
    if (b.tip && a.tip && moved('tip') > 18) add('tip', 'handN', 5);
  }

  function drawTrails(g, side, x, y, face) {
    const f = match.p[side];
    const mv = f.st === 'attack' ? moveOf(f.char, f.mv) : null;
    const color = mv && mv.fx === 'fire' ? '#ffb22e' : mv && mv.fx === 'ice' ? '#a6ecff' : LOOKS[f.char].glow;
    const at = (p) => [x + face * p[0], y + p[1]];
    for (const t of trails) if (t.side === side) drawTrail(g, at(t.pivot), at(t.from), at(t.to), color, t.width, (t.life / TRAIL_LIFE) * 0.8);
  }

  const drawn = [null, null];
  function place(side) {
    const f = match.p[side];
    const sprite = spriteFor(f, variants[side]);
    swing(side, f, drawn[side], sprite);
    let x = Math.round(f.x / 100 - camX);
    let y = Math.round(FLOOR_Y - f.y / 100);
    if (match.hitstop > 0 && (f.st === 'hitstun' || f.st === 'airhit')) x += (tick % 4 < 2 ? 2 : -2);
    if (f.st === 'dizzy') x += Math.round(Math.sin(tick / 8) * 2);
    drawn[side] = { sprite, x, y, face: f.face };
    updateRibbons(side, sprite, x, y, f.face);
  }

  function drawFighter(g, side) {
    const f = match.p[side];
    const { sprite, x, y, face } = drawn[side];
    const loser = match.phase === 'rite' || (match.rite && match.phase !== 'rite') ? 1 - match.roundWinner : -1;
    const isLoser = side === loser;
    if (isLoser && rite.hide) return;
    drawRibbons(g, side, false);
    let canvas = sprite.canvas;
    if (isLoser && rite.tint) canvas = tinted(canvas, rite.tint);
    else if (flashes[side] > 1) canvas = tinted(canvas, 'white');
    else if (f.freeze > 0) canvas = tinted(canvas, 'ice');
    else if (f.st === 'attack' && moveOf(f.char, f.mv).armor && f.t < moveOf(f.char, f.mv).armor[1] && tick % 6 < 3) canvas = tinted(canvas, 'gold');
    const lift = isLoser ? rite.lift : 0;
    const squash = isLoser ? rite.squash : 1;
    const vanished = f.st === 'attack' && moveOf(f.char, f.mv).tele && f.t > 7 && f.t < moveOf(f.char, f.mv).tele + 3;
    g.save();
    g.translate(x, y - lift);
    g.scale(face, squash);
    if (vanished) g.globalAlpha = 0.25;
    g.drawImage(canvas, -sprite.ox, -sprite.oy);
    g.restore();
    if (!vanished) drawTrails(g, side, x, y - lift, face);
    if (f.freeze > 0) {
      const h = 100 * BODY[f.char].scale;
      for (let i = 0; i < 9; i++) {
        const sx = x + ((i * 17) % 36) - 18, sy = y - ((i * 29) % h);
        g.fillStyle = '#ffffff'; g.fillRect(sx, sy, 1, 5); g.fillRect(sx - 2, sy + 2, 5, 1);
      }
      g.fillStyle = 'rgba(166,236,255,0.28)';
      g.fillRect(x - 24, y - h - 4, 48, h + 4);
    }
    drawRibbons(g, side, true);
    if (f.st === 'attack') drawMoveFx(g, f, moveOf(f.char, f.mv), camX, tick);
  }

  function shadow(g, side) {
    const f = match.p[side];
    const w = Math.max(10, 26 * BODY[f.char].scale - f.y / 700);
    const x = f.x / 100 - camX;
    g.fillStyle = 'rgba(0,0,0,0.34)';
    g.fillRect(Math.round(x - w), FLOOR_Y - 1, Math.round(w * 2), 3);
    g.fillRect(Math.round(x - w * 0.7), FLOOR_Y - 2, Math.round(w * 1.4), 5);
  }

  function finishUp() {
    if (result) return;
    const final = net ? net.rollback.confirmed : match;
    result = { winner: final.winner, stats: final.stats, chars: cfg.chars };
    app.audio.sfx(cfg.control[final.winner] && cfg.control[final.winner].kind === 'ai' ? 'lose' : 'win');
    app.ui.reset();
    if (cfg.onEnd) cfg.onEnd(final.winner, final);
  }

  return {
    fight: true,
    get match() { return match; },
    get paused() { return paused; },
    get over() { return !!result || !!lost; },
    update() {
      tick++;
      if (paused && !net) return;
      if (slow > 0) { slow--; if (slow % 3) return; }
      if (!result && !lost) advance();
      if (match.round !== round) {
        round = match.round;
        fx.reset(); hud.reset(); ribbons = [makeRibbons(0), makeRibbons(1)]; cut = null; trails = [];
        rite = { lift: 0, hide: false, tint: null, squash: 1 };
      }
      if (result || lost) for (const f of match.p) f.t++;
      fx.update();
      hud.update(match);
      for (let i = 0; i < 2; i++) if (flashes[i] > 0) flashes[i]--;
      if (excite > 0) excite--;
      shake = shake > 0.4 ? shake * 0.82 : 0;
      for (const a of announce) a.t++;
      announce = announce.filter((a) => a.t < a.dur);
      for (const tr of trails) tr.life--;
      trails = trails.filter((tr) => tr.life > 0);
      const mid = (match.p[0].x + match.p[1].x) / 200;
      const want = Math.max(0, Math.min(STAGE_W - app.W, mid - app.W / 2));
      camX += (want - camX) * 0.16;
      place(0);
      place(1);
      const final = net ? net.rollback.confirmed : match;
      if (final.phase === 'matchover' && !result && !lost) { if (++over > 100 && !demo) finishUp(); }
      if (!demo) app.touch.meter(match.p[net ? net.side : 0].meter >= 100);
    },

    draw(g) {
      const W = app.W;
      if (!drawn[0]) { place(0); place(1); }
      g.save();
      const amp = app.prefs.shake ? shake : 0;
      if (amp) g.translate(Math.round((Math.random() - 0.5) * amp), Math.round((Math.random() - 0.5) * amp * 0.7));
      const front = drawStage(g, cfg.stage, camX, W, tick, excite);
      if (match.flash > 0 || match.phase === 'rite' || match.phase === 'finish') {
        g.fillStyle = `rgba(6,2,14,${match.flash > 0 ? 0.68 : match.phase === 'rite' ? 0.6 : 0.3})`;
        g.fillRect(-8, edges.top - 8, W + 16, edges.bottom - edges.top + 16);
      }
      fx.drawFloor(g, camX);
      shadow(g, 0);
      shadow(g, 1);
      // Whoever is attacking is drawn on top.
      const top = match.p[0].st === 'attack' || match.p[0].st === 'thrower' || match.p[0].st === 'rite' ? 0 : 1;
      drawFighter(g, 1 - top);
      drawFighter(g, top);
      for (const p of match.proj) drawShot(g, p, camX, tick);
      if (match.phase === 'rite') {
        const w = match.roundWinner;
        rite = drawRite(g, match.p[w].char, match.pt, match.p[w].x / 100, match.p[1 - w].x / 100, fx, camX);
        if (rite.shake) shake = Math.max(shake, rite.shake);
      }
      fx.draw(g, camX);
      front();
      g.restore();
      if (demo) return;

      if (match.flash > 0 && cut) {
        const k = Math.min(1, (42 - match.flash) / 6);
        const look = LOOKS[match.p[cut.side].char];
        const left = cut.side === 0;
        g.fillStyle = look.color;
        g.fillRect(0, 98, W * k, 2);
        g.fillRect(W * (1 - k), 168, W * k, 2);
        g.fillStyle = 'rgba(16,6,24,0.86)';
        g.fillRect(left ? 0 : W * (1 - k), 100, W * k, 68);
        const face = portrait(match.p[cut.side].char, 68, variants[cut.side]);
        g.save();
        g.translate(left ? -70 + k * 82 : W + 70 - k * 82, 100);
        if (!left) g.scale(-1, 1);
        g.drawImage(face, 0, 0);
        g.restore();
        text(g, cut.name, left ? 92 : W - 92, 124, { align: left ? 'left' : 'right', scale: 3, color: ['#ffffff', look.glow, look.color] });
      }

      // Health hangs from the top of the screen, the meters stand on its bottom edge.
      g.save();
      g.translate(0, edges.top);
      hud.draw(g, W, match, names, variants, tick, app.touchMode ? 35 : edges.bottom - edges.top - 12);
      g.restore();

      for (const a of announce) {
        if (a.side !== undefined) {
          text(g, a.text, a.side === 0 ? 10 : W - 10, a.y + 12, { align: a.side === 0 ? 'left' : 'right', color: LOOKS[match.p[a.side].char].glow });
          continue;
        }
        const pop = a.t < 6 ? 2 : 0;
        if (a.pulse && (a.t >> 3) % 2) continue;
        banner(g, W, a.text, a.y - pop * 3, a.scale + (pop ? 1 : 0));
      }
      if (match.phase === 'finish' && match.pt > 40) {
        const human = net ? match.roundWinner === net.side : cfg.control[match.roundWinner].kind === 'keys';
        if (human && (tick >> 4) % 2) text(g, app.touchMode ? 'TAP SPECIAL' : 'PRESS SPECIAL', screenX(match.roundWinner), FLOOR_Y - 140, { align: 'center', color: '#ffcf4a' });
      }
      if (cfg.training) {
        panel(g, W / 2 - 78, edges.top + 44, 156, 26);
        text(g, `COMBO ${lastCombo.hits} HITS  ${lastCombo.dmg}`, W / 2, edges.top + 48, { align: 'center', color: '#e8dcf0' });
        app.ui.button(g, 'dummy', W / 2 - 70, edges.top + 58, 140, 11, 'DUMMY: ' + DUMMY[dummy], () => { dummy = (dummy + 1) % DUMMY.length; });
      }
      if (stall > 30 && !lost) { shade(g, W, 0.35); banner(g, W, 'WAITING FOR YOUR OPPONENT', 120, 2); }

      if (result || lost) drawResults(g, W);
      else if (paused) drawPause(g, W);
      else drawPauseButton(g, W, this);
    },

    pause() {
      if (result || lost) return;
      paused = !paused;
      app.ui.reset();
      app.audio.sfx(paused ? 'ok' : 'back');
    },
    back() { this.pause(); },
    isLive() { return !paused && !result && !lost; },
    get net() { return net; },
    leave() { leaving = true; }
  };

  function drawPauseButton(g, W, screen) {
    const y = edges.top + (cfg.training ? 74 : 41);
    const s = app.touchMode
      ? app.ui.zone('pause', W / 2 - 24, edges.top, 48, y + 14 - edges.top, () => screen.pause())
      : app.ui.zone('pause', W / 2 - 9, y, 18, 13, () => screen.pause());
    panel(g, W / 2 - 8, y, 16, 12, '#1a1026', s.hover ? '#ffcf4a' : '#6a4a78');
    g.fillStyle = s.hover ? '#fff2b0' : '#c8b8d8';
    g.fillRect(W / 2 - 4, y + 3, 2, 6);
    g.fillRect(W / 2 + 2, y + 3, 2, 6);
  }

  function drawPause(g, W) {
    const self = app.screen;
    shade(g, W, net ? 0.45 : 0.66);
    panel(g, W / 2 - 80, 56, 160, 158);
    text(g, net ? 'MENU' : 'PAUSED', W / 2, 66, { align: 'center', scale: 2, color: '#ffcf4a' });
    app.ui.button(g, 'resume', W / 2 - 66, 90, 132, 18, 'RESUME', () => self.pause(), { first: true });
    app.ui.button(g, 'moves', W / 2 - 66, 112, 132, 18, 'MOVE LIST', () => cfg.onMoves(), { disabled: !cfg.onMoves || !!net });
    app.ui.button(g, 'restart', W / 2 - 66, 134, 132, 18, 'RESTART', () => cfg.onRestart(), { disabled: !cfg.onRestart });
    app.ui.button(g, 'sound', W / 2 - 66, 156, 132, 18, 'SOUND: ' + (app.prefs.sound ? 'ON' : 'OFF'), () => app.toggle('sound'));
    app.ui.button(g, 'quit', W / 2 - 66, 184, 132, 18, net ? 'LEAVE MATCH' : 'QUIT', () => cfg.onQuit());
  }

  function drawResults(g, W) {
    shade(g, W, 0.45);
    let head, sub;
    if (lost) { head = lost; sub = 'NO WINNER THIS TIME'; }
    else {
      const w = result.winner;
      head = names[w] + ' WINS';
      const s = result.stats[w];
      sub = `${s.hits} ${s.hits === 1 ? 'HIT' : 'HITS'} LANDED  -  BEST COMBO ${s.maxCombo}`;
    }
    banner(g, W, head, 58, lost ? 2 : 4);
    text(g, sub, W / 2, 100, { align: 'center', color: '#e8dcf0' });
    const list = cfg.results(lost ? null : result.winner);
    list.forEach((r, i) => app.ui.button(g, 'res' + i, W / 2 - 74, 122 + i * 23, 148, 19, r.label, r.run, { first: i === 0 }));
  }
}
