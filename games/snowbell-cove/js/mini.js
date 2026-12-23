// The three games with their own screen: Snow Toss, Loop Skate and Icicle
// Chimes. Each takes a seed, so two players in a challenge get the same round.
// All of them share one shape: resize(w, h), update(dt), draw(g, t), down/move/up,
// key(code, held), and `score`, `status`, `done`.
import { rng, findLoop, inPoly, loopScore, clamp } from './sim.js';
import { INK, drawCritter } from './art-critter.js';
import { createAnim, advance, THROW_RELEASE, THROW_SECS } from './anim.js';
import { path, box, oval, pine, label } from './art-scenes.js';

const TAU = Math.PI * 2;

function backdrop(g, w, h, top, bottom) {
  const fill = g.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, top);
  fill.addColorStop(1, bottom);
  g.fillStyle = fill;
  g.fillRect(0, 0, w, h);
}

function popups() {
  let list = [];
  return {
    add(x, y, text, colour = '#fff') { list.push({ x, y, text, colour, age: 0 }); },
    update(dt) { for (const p of list) p.age += dt; list = list.filter((p) => p.age < 1.1); },
    draw(g) {
      for (const p of list) {
        g.globalAlpha = 1 - p.age / 1.1;
        label(g, p.text, p.x, p.y - p.age * 60, 40, p.colour);
      }
      g.globalAlpha = 1;
    }
  };
}

/* ── Snow Toss ───────────────────────────────────────────────────────── */
export function createToss({ seed, look, sound }) {
  const r = rng(seed);
  const pop = popups();
  let w = 1000, h = 620;
  let balls = 12;
  let score = 0;
  let streak = 0;
  let flying = [];
  let bursts = [];
  let drag = null;
  let aim = { angle: -0.9, power: 0.66 };
  let showAim = false;
  let wind = 0;
  let time = 0;
  let throwFor = 0;
  let shots = 0;
  let shotAt = -9;
  const anim = createAnim();
  let ending = 0;
  let done = false;

  // Targets live in fractions of the play area so any screen shape works.
  const kinds = [
    { kind: 'can', pts: 10, r: 24 }, { kind: 'lantern', pts: 15, r: 26 }, { kind: 'bell', pts: 25, r: 24 }, { kind: 'star', pts: 50, r: 20 }
  ];
  const make = (slot) => {
    const roll = r();
    const k = slot === 3 ? (roll < 0.3 ? kinds[3] : kinds[2]) : kinds[slot % 2];
    return { slot, ...k, u: 0.12 + (slot % 3) * 0.34 + r() * 0.1, v: [0.66, 0.4, 0.62, 0.1][slot], phase: r() * TAU, speed: 0.7 + r() * 0.9, hidden: 0 };
  };
  const targets = [0, 1, 2, 3].map(make);

  const tall = () => h > w * 1.05;
  const origin = () => (tall() ? { x: w * 0.5, y: h - 120 } : { x: w * 0.14, y: h - 110 });
  const gravity = () => h * 1.5;
  const topSpeed = () => Math.hypot(w * (tall() ? 0.7 : 0.9), h) * 1.45;
  const place = (t) => {
    const area = tall() ? { x: w * 0.06, y: h * 0.14, w: w * 0.88, h: h * 0.4 } : { x: w * 0.34, y: h * 0.14, w: w * 0.62, h: h * 0.56 };
    let x = area.x + t.u * area.w;
    let y = area.y + t.v * area.h;
    if (t.kind === 'lantern') x += Math.sin(time * t.speed + t.phase) * area.w * 0.09;
    if (t.kind === 'bell') y += Math.sin(time * t.speed * 1.4 + t.phase) * area.h * 0.14;
    if (t.slot === 3) x = area.x + area.w * (0.5 + 0.48 * Math.sin(time * t.speed * (t.kind === 'star' ? 0.9 : 0.55) + t.phase));
    return { x, y };
  };
  const velocity = () => ({ x: Math.cos(aim.angle) * aim.power * topSpeed(), y: Math.sin(aim.angle) * aim.power * topSpeed() });

  function fire() {
    if (!balls || done || throwFor > 0.05) return;
    balls -= 1;
    const o = origin();
    flying.push({ x: o.x + 24, y: o.y - 70, ...{ vx: velocity().x, vy: velocity().y }, hit: false, wind });
    throwFor = 0.3;
    shots += 1;
    shotAt = time;
    sound('throw');
    wind = Math.round((r() - 0.5) * 8) / 4;
  }

  function aimFrom(x, y) {
    const dx = drag.x - x;
    const dy = drag.y - y;
    const len = Math.hypot(dx, dy);
    if (len < 6) return;
    aim = { angle: Math.atan2(dy, dx), power: clamp(len / Math.min(240, h * 0.32), 0.15, 1) };
  }

  return {
    title: 'Snow Toss',
    help: 'Drag back and let go, like a sling. Keys: arrows to aim, Space to throw.',
    get score() { return score; },
    get done() { return done; },
    get status() { return 'Snowballs ' + balls + '  ·  Wind ' + (wind > 0 ? '→'.repeat(Math.ceil(wind)) : wind < 0 ? '←'.repeat(Math.ceil(-wind)) : 'calm'); },
    get stats() { return {}; },
    targets: () => targets.filter((t) => !t.hidden).map((t) => ({ ...place(t), r: t.r })),
    resize(nw, nh) { w = nw; h = nh; },
    update(dt) {
      time += dt;
      throwFor = Math.max(0, throwFor - dt);
      pop.update(dt);
      for (const t of targets) if (t.hidden && (t.hidden -= dt) <= 0) Object.assign(t, make(t.slot), { hidden: 0 });
      for (const b of flying) {
        b.vx += b.wind * w * 0.16 * dt;
        b.vy += gravity() * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        for (const t of targets) {
          if (t.hidden || b.dead) continue;
          const p = place(t);
          if (Math.hypot(p.x - b.x, p.y - b.y) > t.r + 15) continue;
          b.dead = b.hit = true;
          t.hidden = 1.2;
          streak += 1;
          const gain = t.pts + (streak - 1) * 5;
          score += gain;
          pop.add(p.x, p.y, '+' + gain + (streak > 1 ? '  x' + streak : ''), t.kind === 'star' ? '#ffe066' : '#fff');
          bursts.push({ x: p.x, y: p.y, age: 0 });
          sound(t.kind === 'bell' ? 'bell' : 'hit');
        }
        if (b.y > h - 60 || b.x < -60 || b.x > w + 60) {
          if (!b.dead) { bursts.push({ x: b.x, y: Math.min(b.y, h - 60), age: 0 }); sound('puff'); }
          b.dead = true;
        }
        if (b.dead && !b.hit) streak = 0;
      }
      flying = flying.filter((b) => !b.dead);
      for (const s of bursts) s.age += dt;
      bursts = bursts.filter((s) => s.age < 0.45);
      if (!balls && !flying.length && (ending += dt) > 0.9) done = true;
    },
    draw(g, t) {
      backdrop(g, w, h, '#8fc9ff', '#e9f5ff');
      for (let x = 20; x < w; x += 90) pine(g, x + (x % 41), h - 74, 0.9 + (x % 3) * 0.12, 2);
      path(g, '#f7fbff', () => { g.moveTo(-10, h - 70); g.quadraticCurveTo(w * 0.5, h - 108, w + 10, h - 66); g.lineTo(w + 10, h + 10); g.lineTo(-10, h + 10); }, 4);
      for (const target of targets) {
        if (target.hidden) continue;
        const p = place(target);
        g.strokeStyle = INK; g.lineWidth = 3;
        if (target.kind === 'can') {
          box(g, p.x - 6, p.y + 20, 12, Math.max(10, h - 90 - p.y), '#8a5a3b', 3, 3);
          box(g, p.x - 22, p.y - 24, 44, 48, '#b9c6d8', 8);
          box(g, p.x - 22, p.y - 8, 44, 16, '#e0455a', 2, 2.5);
        } else {
          g.beginPath(); g.moveTo(p.x, 0); g.lineTo(p.x, p.y - target.r); g.stroke();
          if (target.kind === 'lantern') {
            box(g, p.x - 24, p.y - 26, 48, 52, '#ff7a63', 18);
            box(g, p.x - 14, p.y - 33, 28, 10, '#3b4670', 3, 3);
            oval(g, p.x, p.y, 10, 14, '#ffe58a', 0);
          } else if (target.kind === 'bell') {
            path(g, '#ffd14a', () => { g.moveTo(p.x - 12, p.y - 22); g.quadraticCurveTo(p.x - 26, p.y + 16, p.x - 32, p.y + 20); g.lineTo(p.x + 32, p.y + 20); g.quadraticCurveTo(p.x + 26, p.y + 16, p.x + 12, p.y - 22); g.quadraticCurveTo(p.x, p.y - 32, p.x - 12, p.y - 22); });
            oval(g, p.x, p.y + 25, 7, 7, '#c78a1f', 3);
          } else {
            path(g, '#ffe066', () => { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5 + Math.sin(t * 3) * 0.2; const k = i % 2 ? 12 : 27; g[i ? 'lineTo' : 'moveTo'](p.x + Math.cos(a) * k, p.y + Math.sin(a) * k); } });
          }
        }
      }
      const o = origin();
      // The snowball has already left the sling, so the throw starts at the release.
      const throwing = time - shotAt < THROW_SECS - THROW_RELEASE;
      advance(anim, { x: o.x, y: o.y + 40, facing: 1, emote: throwing ? 'throw' : '', seq: shots, from: THROW_RELEASE, aim: drag && balls && !done ? aim.power : 0 }, t);
      drawCritter(g, { x: o.x, y: o.y + 40, s: 1.05, ...look, facing: 1, t, anim, cold: true });
      if (balls && (drag || showAim) && !done) {
        const v = velocity();
        let x = o.x + 24, y = o.y - 70, vx = v.x, vy = v.y;
        g.fillStyle = '#fff';
        g.strokeStyle = 'rgba(43,33,64,0.5)';
        g.lineWidth = 2;
        for (let i = 0; i < 9; i++) {
          for (let k = 0; k < 3; k++) { vx += wind * w * 0.16 * 0.016; vy += gravity() * 0.016; x += vx * 0.016; y += vy * 0.016; }
          g.beginPath(); g.arc(x, y, 7 - i * 0.5, 0, TAU); g.fill(); g.stroke();
        }
      }
      if (balls && throwFor <= 0) oval(g, o.x + 30, o.y - 66, 15, 15, '#fff', 3.5);
      for (const b of flying) oval(g, b.x, b.y, 16, 16, '#fff', 3.5);
      g.fillStyle = '#fff';
      for (const s of bursts) {
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * TAU;
          g.beginPath(); g.arc(s.x + Math.cos(a) * s.age * 130, s.y + Math.sin(a) * s.age * 130 + s.age * s.age * 120, 8 * (1 - s.age / 0.45), 0, TAU); g.fill();
        }
      }
      for (let i = 0; i < balls; i++) oval(g, 30 + i * 26, h - 24, 10, 10, '#fff', 2.5);
      pop.draw(g);
    },
    down(x, y) { drag = { x, y }; aim.power = 0.15; },
    move(x, y) { if (drag) aimFrom(x, y); },
    up(x, y) {
      if (!drag) return;
      const far = Math.hypot(drag.x - x, drag.y - y) > 14;
      if (far) aimFrom(x, y);
      drag = null;
      if (far) fire();
    },
    key(code, held) {
      if (!held) return;
      if (code === 'Space' || code === 'Enter') { showAim = true; fire(); return; }
      if (code === 'ArrowUp') aim.angle -= 0.05;
      else if (code === 'ArrowDown') aim.angle += 0.05;
      else if (code === 'ArrowRight') aim.power = Math.min(1, aim.power + 0.03);
      else if (code === 'ArrowLeft') aim.power = Math.max(0.15, aim.power - 0.03);
      else return;
      showAim = true;
    }
  };
}

/* ── Loop Skate ──────────────────────────────────────────────────────── */
export function createSkate({ seed, look, sound }) {
  const r = rng(seed);
  const pop = popups();
  let w = 1000, h = 620;
  let left = 60;
  let score = 0;
  let best = 0;
  let trail = [];
  let flashes = [];
  let pos = { x: 500, y: 400 };
  let vel = { x: 0, y: 0 };
  let target = null;
  let stun = 0;
  let time = 0;
  let done = false;
  let facing = 1;
  const anim = createAnim();
  const held = new Set();
  const item = () => ({ u: 0.06 + r() * 0.88, v: 0.08 + r() * 0.84, du: (r() - 0.5) * 0.03, dv: (r() - 0.5) * 0.03, wait: 0, phase: r() * TAU });
  const flakes = Array.from({ length: 11 }, item);
  const coals = Array.from({ length: 3 }, () => { const c = item(); c.du *= 2.4; c.dv *= 2.4; if (Math.hypot(c.u - 0.5, c.v - 0.6) < 0.25) c.u = 0.1; return c; });

  const rink = () => ({ x: 24, y: 70, w: w - 48, h: h - 94 });
  const at = (o) => ({ x: rink().x + o.u * rink().w, y: rink().y + o.v * rink().h });
  const drift = (o, dt) => {
    o.u += o.du * dt; o.v += o.dv * dt;
    if (o.u < 0.05 || o.u > 0.95) { o.du *= -1; o.u = clamp(o.u, 0.05, 0.95); }
    if (o.v < 0.07 || o.v > 0.93) { o.dv *= -1; o.v = clamp(o.v, 0.07, 0.93); }
  };

  function close(loop) {
    const inside = (o) => !o.wait && inPoly(at(o).x, at(o).y, loop);
    const caught = flakes.filter(inside);
    const soot = coals.some(inside);
    if (!caught.length && !soot) return false;
    const cx = loop.reduce((a, p) => a + p[0], 0) / loop.length;
    const cy = loop.reduce((a, p) => a + p[1], 0) / loop.length;
    if (soot) {
      pop.add(cx, cy, 'Sooty loop!', '#c9c4d6');
      sound('no');
    } else {
      const gain = loopScore(caught.length);
      score += gain;
      best = Math.max(best, caught.length);
      for (const f of caught) f.wait = 1.4;
      pop.add(cx, cy, '+' + gain + (caught.length > 1 ? '  ×' + caught.length : ''), '#ffe066');
      sound(caught.length > 2 ? 'bell' : 'hit');
    }
    flashes.push({ loop, age: 0, soot });
    return true;
  }

  return {
    title: 'Loop Skate',
    help: 'Skate loops around snowflakes to scoop them up. More in one loop scores far more. Keep the coals out. Drag, or use arrows / WASD.',
    get score() { return score; },
    get done() { return done; },
    get status() { return 'Time ' + Math.ceil(left) + '  ·  Best loop ' + best; },
    get stats() { return { loop: best }; },
    skater: () => pos,
    flakes: () => flakes.filter((f) => !f.wait).map(at),
    resize(nw, nh) {
      pos = { x: (pos.x / w) * nw, y: (pos.y / h) * nh };
      w = nw; h = nh;
      trail = [];
    },
    update(dt) {
      if (done) return;
      time += dt;
      left -= dt;
      if (left <= 0) { left = 0; done = true; }
      stun = Math.max(0, stun - dt);
      pop.update(dt);
      let ax = 0, ay = 0;
      if (held.has('ArrowLeft') || held.has('KeyA')) ax -= 1;
      if (held.has('ArrowRight') || held.has('KeyD')) ax += 1;
      if (held.has('ArrowUp') || held.has('KeyW')) ay -= 1;
      if (held.has('ArrowDown') || held.has('KeyS')) ay += 1;
      if (!ax && !ay && target) {
        const d = Math.hypot(target.x - pos.x, target.y - pos.y);
        if (d > 8) { ax = ((target.x - pos.x) / d) * Math.min(1, d / 60); ay = ((target.y - pos.y) / d) * Math.min(1, d / 60); }
      }
      if (!stun) { vel.x += ax * 1500 * dt; vel.y += ay * 1500 * dt; }
      const drag = Math.pow(ax || ay ? 0.06 : 0.35, dt);
      vel.x *= drag; vel.y *= drag;
      const speed = Math.hypot(vel.x, vel.y);
      const limit = 430;
      if (speed > limit) { vel.x *= limit / speed; vel.y *= limit / speed; }
      const box_ = rink();
      pos.x += vel.x * dt; pos.y += vel.y * dt;
      if (pos.x < box_.x + 16 || pos.x > box_.x + box_.w - 16) { pos.x = clamp(pos.x, box_.x + 16, box_.x + box_.w - 16); vel.x *= -0.5; }
      if (pos.y < box_.y + 16 || pos.y > box_.y + box_.h - 16) { pos.y = clamp(pos.y, box_.y + 16, box_.y + box_.h - 16); vel.y *= -0.5; }

      const last = trail[trail.length - 1];
      if (!last || Math.hypot(pos.x - last.x, pos.y - last.y) > 12) {
        trail.push({ x: pos.x, y: pos.y, t: time });
        const loop = findLoop(trail);
        if (loop && close(loop)) trail = [{ x: pos.x, y: pos.y, t: time }];
      }
      while (trail.length && time - trail[0].t > 2.6) trail.shift();

      for (const f of flakes) {
        if (f.wait) { if ((f.wait -= dt) <= 0) Object.assign(f, item()); } else drift(f, dt);
      }
      for (const c of coals) {
        drift(c, dt);
        const p = at(c);
        if (!stun && Math.hypot(p.x - pos.x, p.y - pos.y) < 34) {
          stun = 1;
          vel = { x: (pos.x - p.x) * 8, y: (pos.y - p.y) * 8 };
          trail = [];
          pop.add(pos.x, pos.y - 40, 'Bonk!', '#c9c4d6');
          sound('no');
        }
      }
      for (const f of flashes) f.age += dt;
      flashes = flashes.filter((f) => f.age < 0.5);
    },
    draw(g, t) {
      backdrop(g, w, h, '#bfe0fb', '#e9f5ff');
      const a = rink();
      box(g, a.x - 14, a.y - 14, a.w + 28, a.h + 28, '#fbfdff', 60, 5);
      const ice = g.createLinearGradient(0, a.y, 0, a.y + a.h);
      ice.addColorStop(0, '#9bd8f5');
      ice.addColorStop(1, '#c6edfc');
      box(g, a.x, a.y, a.w, a.h, ice, 48, 4);
      g.strokeStyle = 'rgba(255,255,255,0.55)';
      g.lineWidth = 3;
      for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(a.x + ((i * 191) % a.w), a.y + ((i * 107) % a.h), 46, 14, i, 0, 2.2); g.stroke(); }
      for (const f of flashes) {
        g.globalAlpha = 1 - f.age / 0.5;
        g.fillStyle = f.soot ? '#6d6486' : '#fff6bf';
        g.beginPath(); f.loop.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill();
        g.globalAlpha = 1;
      }
      g.lineCap = 'round';
      for (let i = 1; i < trail.length; i++) {
        const fresh = 1 - (time - trail[i].t) / 2.6;
        g.strokeStyle = 'rgba(255,255,255,' + clamp(fresh * 1.4, 0, 1).toFixed(2) + ')';
        g.lineWidth = 4 + fresh * 6;
        g.beginPath(); g.moveTo(trail[i - 1].x, trail[i - 1].y); g.lineTo(trail[i].x, trail[i].y); g.stroke();
      }
      for (const f of flakes) {
        if (f.wait) continue;
        const p = at(f);
        g.save();
        g.translate(p.x, p.y);
        g.rotate(t * 0.8 + f.phase);
        for (const [width, colour] of [[9, '#2563a8'], [4, '#fff']]) {
          g.strokeStyle = colour; g.lineWidth = width;
          for (let i = 0; i < 3; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(-15, 0); g.lineTo(15, 0); g.stroke(); }
        }
        g.restore();
      }
      for (const c of coals) {
        const p = at(c);
        oval(g, p.x, p.y, 21, 19, '#3a3450', 4);
        for (const dx of [-7, 7]) { oval(g, p.x + dx, p.y - 3, 4.5, 4.5, '#ff8f3a', 0); }
      }
      if (Math.abs(vel.x) > 30) facing = vel.x < 0 ? -1 : 1;
      const speed = Math.hypot(vel.x, vel.y);
      advance(anim, { x: pos.x, y: pos.y + 14, s: 0.62, facing, gait: 'skate', moving: speed > 40 && !stun, snowed: stun, dizzy: stun > 0 }, t);
      drawCritter(g, { x: pos.x, y: pos.y + 14, s: 0.62, ...look, facing, t, anim });
      pop.draw(g);
    },
    down(x, y) { target = { x, y }; },
    move(x, y, pressed, kind) { if (pressed || kind === 'mouse') target = { x, y }; },
    up(x, y, kind) { if (kind !== 'mouse') target = null; },
    key(code, down) { if (down) { held.add(code); target = null; } else held.delete(code); }
  };
}

/* ── Icicle Chimes ───────────────────────────────────────────────────── */
export function createChimes({ seed, look, sound, chime }) {
  const r = rng(seed);
  const pop = popups();
  let w = 1000, h = 620;
  const sequence = [r(), r(), r()].map((v) => Math.floor(v * 6));
  let phase = 'listen';
  let clock = -0.7;
  let step = 0;
  let lives = 3;
  let best = 0;
  let lit = [0, 0, 0, 0, 0, 0];
  let done = false;
  let rest = 0;
  let rings = 0;
  let ringDir = 0;
  const anim = createAnim();

  const bar = (i) => {
    const each = (w - 60) / 6;
    return { x: 30 + i * each + each * 0.14, y: 96, w: each * 0.72, h: clamp(h * 0.52 - i * h * 0.035, 130, 460) };
  };

  function strike(i) {
    lit[i] = 0.45;
    rings += 1;
    ringDir = (i - 2.5) / 2.5;
    chime(i);
  }

  function press(i) {
    if (phase !== 'play' || done) return;
    strike(i);
    if (sequence[step] !== i) {
      lives -= 1;
      sound('no');
      pop.add(w / 2, h * 0.7, lives ? 'Oops, listen again' : 'The icicles rest', '#fff');
      if (!lives) { done = true; return; }
      phase = 'listen'; clock = -1; step = 0;
      return;
    }
    step += 1;
    if (step < sequence.length) return;
    best = sequence.length;
    pop.add(w / 2, h * 0.7, best + ' notes!', '#ffe066');
    sound('done');
    if (best >= 16) { done = true; return; }
    sequence.push(Math.floor(r() * 6));
    phase = 'rest'; rest = 1;
  }

  return {
    title: 'Icicle Chimes',
    help: 'Listen, then ring the same icicles back. Tap them, or press 1 to 6.',
    get score() { return best; },
    get done() { return done; },
    get status() { return (phase === 'play' ? 'Your turn ' + step + ' / ' + sequence.length : 'Listen…') + '  ·  ' + '❤'.repeat(Math.max(0, lives)); },
    get stats() { return {}; },
    peek: () => ({ phase, sequence: sequence.slice(), step, bars: [0, 1, 2, 3, 4, 5].map(bar) }),
    resize(nw, nh) { w = nw; h = nh; },
    update(dt) {
      pop.update(dt);
      lit = lit.map((v) => Math.max(0, v - dt));
      if (done) return;
      if (phase === 'rest' && (rest -= dt) <= 0) { phase = 'listen'; clock = -0.3; step = 0; }
      if (phase === 'listen') {
        const gap = Math.max(0.34, 0.62 - sequence.length * 0.02);
        const before = Math.floor(clock / gap);
        clock += dt;
        const after = Math.floor(clock / gap);
        if (after > before && after >= 0 && after < sequence.length) strike(sequence[after]);
        if (clock > gap * sequence.length + 0.15) { phase = 'play'; step = 0; }
      }
    },
    draw(g, t) {
      backdrop(g, w, h, '#11184a', '#3d3f86');
      g.fillStyle = '#fff';
      for (let i = 0; i < 70; i++) g.fillRect((i * 137) % w, (i * 71) % (h * 0.6), 2.4, 2.4);
      path(g, '#e8f3ff', () => { g.moveTo(-10, h - 76); g.quadraticCurveTo(w * 0.5, h - 116, w + 10, h - 70); g.lineTo(w + 10, h + 10); g.lineTo(-10, h + 10); }, 4);
      box(g, 14, 66, w - 28, 34, '#8a5a3b', 12, 5);
      for (let i = 0; i < 6; i++) {
        const b = bar(i);
        const on = lit[i] > 0;
        const hue = 190 + i * 26;
        const swing = on ? Math.sin(lit[i] * 40) * 7 * lit[i] : 0;
        if (on) {
          const halo = g.createRadialGradient(b.x + b.w / 2, b.y + b.h / 2, 10, b.x + b.w / 2, b.y + b.h / 2, b.h * 0.7);
          halo.addColorStop(0, 'hsla(' + hue + ',100%,75%,0.55)');
          halo.addColorStop(1, 'hsla(' + hue + ',100%,75%,0)');
          g.fillStyle = halo;
          g.fillRect(b.x - b.h * 0.5, b.y - 40, b.w + b.h, b.h + 140);
        }
        path(g, 'hsl(' + hue + ',' + (on ? 100 : 68) + '%,' + (on ? 86 : 68) + '%)', () => {
          g.moveTo(b.x, b.y);
          g.lineTo(b.x + b.w, b.y);
          g.quadraticCurveTo(b.x + b.w * 0.72 + swing, b.y + b.h * 0.6, b.x + b.w / 2 + swing * 2, b.y + b.h);
          g.quadraticCurveTo(b.x + b.w * 0.28 + swing, b.y + b.h * 0.6, b.x, b.y);
        }, 5);
        g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 6; g.lineCap = 'round';
        g.beginPath(); g.moveTo(b.x + b.w * 0.26, b.y + 22); g.lineTo(b.x + b.w * 0.36 + swing, b.y + b.h * 0.42); g.stroke();
        label(g, String(i + 1), b.x + b.w / 2, b.y + 34, 34, '#fff');
      }
      const emote = phase === 'rest' ? 'cheer' : lit.some((v) => v > 0) ? 'ring' : '';
      advance(anim, { x: w / 2, y: h - 34, facing: 1, emote, seq: emote === 'ring' ? rings : 0, dir: ringDir }, t);
      drawCritter(g, { x: w / 2, y: h - 34, s: 1.05, ...look, facing: 1, t, anim });
      pop.draw(g);
    },
    down(x, y) {
      for (let i = 0; i < 6; i++) {
        const b = bar(i);
        if (x >= b.x - 8 && x <= b.x + b.w + 8 && y >= b.y - 10 && y <= b.y + b.h + 20) { press(i); return; }
      }
    },
    move() {},
    up() {},
    key(code, held) {
      const m = /^(?:Digit|Numpad)([1-6])$/.exec(code);
      if (held && m) press(Number(m[1]) - 1);
    }
  };
}

export const MINI = { toss: createToss, skate: createSkate, chime: createChimes };
