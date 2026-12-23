// How the fighters move. Key poses are written by hand so that every strike
// still matches its hit box; the motion between and around them is layered on
// from free 3D character clips (motion.js). Anything a pose leaves out comes
// from the fighter's own stance.
//
// Everything here only reads a fighter's state, never changes it, so two
// browsers in an online match can draw however they like and stay in step.
import { moveOf, BODY } from '../sim/moves.js';
import { LOOKS } from './looks.js';
import { CLIPS } from './motion.js';

const clamp = (t, lo = 0, hi = 1) => (t < lo ? lo : t > hi ? hi : t);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const easeOut = (t) => 1 - (1 - clamp(t)) ** 2.4;
// Goes a little past the target, then settles on it.
const easeBack = (t) => { const k = clamp(t) - 1; return 1 + k * k * (2.6 * k + 1.6); };
const wave = (phase) => Math.sin(phase * Math.PI * 2);
const q = (t, n) => Math.round(clamp(t) * n) / n;

// Like blend, but t may run past either end to overshoot a pose.
function mix(from, to, t) {
  const out = {};
  for (const k in { ...from, ...to }) {
    const a = from[k], b = to[k];
    if (Array.isArray(a) || Array.isArray(b)) out[k] = [lerp((a || b)[0], (b || a)[0], t), lerp((a || b)[1], (b || a)[1], t)];
    else if (k === 'air') out[k] = t > 0.5 ? !!b : !!a;
    else out[k] = lerp(a === undefined ? (k === 'y' ? b : 0) : a, b === undefined ? (k === 'y' ? a : 0) : b, t);
  }
  return out;
}

function blend(from, to, t) {
  if (t <= 0) return from;
  if (t >= 1) return to;
  return mix(from, to, t);
}

// A pose part way along a row of [time, pose] keys, easing between them.
function along(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [at, pose] = keys[i];
    if (t <= at) {
      const [from, prev] = keys[i - 1];
      return blend(prev, pose, smooth((t - from) / (at - from)));
    }
  }
  return keys[keys.length - 1][1];
}

/* ── the 3D clips ──────────────────────────────────────────────────────── */
// Channels in motion.js: lean, head, near arm x2, far arm x2, near leg x2, far leg x2.
function clipAt(name, u) {
  const { frames, loop } = CLIPS[name];
  const n = frames.length;
  const x = loop ? (u - Math.floor(u)) * n : clamp(u) * (n - 1);
  const i = Math.floor(x) % n, k = x - Math.floor(x);
  const a = frames[i], b = frames[loop ? (i + 1) % n : Math.min(n - 1, i + 1)];
  return a.map((v, c) => v + (b[c] - v) * k);
}
const meanOf = (name, c) => CLIPS[name].frames.reduce((s, f) => s + f[c], 0) / CLIPS[name].frames.length;

const PARTS = [['l', 0], ['h', 1], ['a', 2], ['b', 4], ['c', 6], ['d', 8]];
// Adds how far a clip has moved since `from` on top of a pose, part by part.
function layer(pose, name, u, gain, from = 0) {
  const now = clipAt(name, u), ref = clipAt(name, from);
  const out = { ...pose };
  for (const [key, c] of PARTS) {
    const g = gain[key];
    if (!g) continue;
    if (key === 'l' || key === 'h') out[key] = (pose[key] || 0) + (now[c] - ref[c]) * g;
    else out[key] = [pose[key][0] + (now[c] - ref[c]) * g, Math.max(Math.min(pose[key][1], 0), pose[key][1] + (now[c + 1] - ref[c + 1]) * g)];
  }
  return out;
}

// Bends both knees under the hips, so the feet stay where they are.
const sink = (pose, deg) => ({ ...pose, c: [pose.c[0] + deg / 2, Math.max(0, pose.c[1] + deg)], d: [pose.d[0] + deg / 2, Math.max(0, pose.d[1] + deg)] });

/* ── key poses ─────────────────────────────────────────────────────────── */
const CROUCH = { l: 20, h: -12, a: [46, 108], b: [52, 104], c: [88, 128], d: [14, 118] };
const DOWN = { l: 0, h: -6, a: [66, 34], b: [112, 24], c: [18, 34], d: [-12, 44], rot: 90 };
const BLOCK = { l: -6, h: 8, a: [74, 112], b: [60, 124], c: [28, 32], d: [-26, 24] };
const CBLOCK = { ...CROUCH, l: 8, h: 6, a: [84, 112], b: [70, 122] };
const SQUAT = { l: 18, h: -8, c: [50, 80], d: [-4, 66], a: [14, 72], b: [-22, 78] };
const DEEP = { l: 26, h: -12, c: [62, 96], d: [-2, 84], a: [52, 60], b: [20, 82] };
const TUCK = { air: true, y: 62, l: 20, h: -14, a: [70, 100], b: [50, 110], c: [96, 134], d: [70, 130] };
// Jumping, from the push off the floor (top) to reaching for it again (bottom).
const LEAP_KEYS = [
  [1, { air: true, y: 56, l: 4, h: 6, a: [138, 36], b: [62, 58], c: [18, 26], d: [-18, 30] }],
  [0.6, { air: true, y: 58, l: 6, h: 0, a: [116, 54], b: [42, 90], c: [56, 96], d: [2, 48] }],
  [0, { air: true, y: 62, l: 10, h: -6, a: [72, 92], b: [32, 100], c: [82, 124], d: [30, 112] }],
  [-0.5, { air: true, y: 59, l: 4, h: -4, a: [102, 44], b: [62, 70], c: [48, 62], d: [-6, 70] }],
  [-1, { air: true, y: 55, l: -2, h: -6, a: [128, 26], b: [88, 40], c: [24, 14], d: [-10, 36] }]
];
// Knocked off the feet: arched back, then turning over until flat in the air.
const FLIGHT_KEYS = [
  [0, { air: true, y: 46, rot: 12, l: -24, h: -34, a: [104, 16], b: [132, 26], c: [40, 28], d: [-10, 52] }],
  [9, { air: true, y: 38, rot: 46, l: -14, h: -26, a: [152, 28], b: [178, 40], c: [62, 42], d: [18, 70] }],
  [18, { air: true, y: 32, rot: 74, l: -8, h: -16, a: [196, 22], b: [168, 36], c: [74, 62], d: [40, 56] }],
  [28, { air: true, y: 30, rot: 88, l: -4, h: -6, a: [172, 34], b: [150, 40], c: [50, 54], d: [22, 40] }]
];
// Slam, bounce and settle.
const FALL_KEYS = [
  [0, { ...DOWN, a: [150, 18], b: [172, 28], c: [56, 24], d: [28, 44], h: -20 }],
  [4, { ...DOWN, rot: 84, lift: 11, a: [126, 40], b: [150, 40], c: [68, 62], d: [36, 72], h: -14 }],
  [9, { ...DOWN, a: [58, 30], b: [104, 30], c: [30, 30], d: [4, 40], h: 10 }],
  [13, { ...DOWN, lift: 3, a: [74, 36], b: [118, 26], c: [34, 46], d: [-4, 46], h: -2 }],
  [20, DOWN]
];
const DASH_BACK = [
  [0, { l: 12, h: -8, c: [46, 68], d: [-28, 34], a: [40, 90], b: [10, 100] }],
  [5, { l: -16, h: 10, lift: 10, c: [36, 56], d: [-14, 74], a: [76, 66], b: [60, 76] }],
  [11, { l: -18, h: 10, lift: 4, c: [8, 22], d: [-46, 40], a: [68, 72], b: [50, 82] }],
  [14, { l: -6, h: 2, c: [34, 52], d: [-40, 46], a: [54, 92], b: [34, 100] }]
];

// Each fighter carries themself differently while waiting.
const STYLE = {
  kael: { tick: 4, bounce: 0.5, breath: 1.2, arms: 1.4 },
  nyra: { tick: 4, bounce: 0.4, breath: 1, arms: 1 },
  brakka: { tick: 6, bounce: 0.18, breath: 2.4, arms: 0.6, heave: 3 },
  vex: { tick: 3, bounce: 0.62, breath: 0.8, arms: 1.6 },
  oru: { tick: 6, bounce: 0.14, breath: 1.4, arms: 0.4, weapon: 5 },
  maris: { tick: 5, bounce: 0.3, breath: 0.8, arms: 0.4, flow: 13 },
  serrik: { tick: 6, bounce: 0.14, breath: 1.3, arms: 0.3, weapon: 7 },
  morvath: { tick: 7, bounce: 0.08, breath: 1.8, arms: 0.3, heave: 2.5, float: 9 }
};

export function stanceOf(char) { return { w: 0, x: 0, ...LOOKS[char].stance }; }

/* ── standing, walking, moving about ───────────────────────────────────── */
export const IDLE_FRAMES = 16;

function breathe(pose, phase, size = 1) {
  const s = wave(phase) * size, late = wave(phase - 0.18) * size;
  return {
    ...pose,
    l: pose.l + s * 1.4,
    h: (pose.h || 0) - late * 1.6,
    a: [pose.a[0] + late * 2.6, pose.a[1] - late * 3.4],
    b: [pose.b[0] - s * 2.6, pose.b[1] + s * 2.6]
  };
}

export function idlePose(char, i, base = stanceOf(char)) {
  const st = STYLE[char], phase = i / IDLE_FRAMES;
  const dip = clipAt('idle', phase), rest = clipAt('idle', 0);
  let p = layer(base, 'idle', phase, { a: st.arms, b: st.arms });
  p = breathe(p, phase, st.breath);
  p = sink(p, ((dip[7] - rest[7]) + (dip[9] - rest[9])) / 2 * st.bounce);
  if (st.heave) { p.l += wave(phase - 0.1) * st.heave; p.h -= wave(phase - 0.25) * st.heave; }
  if (st.weapon) p.w = (p.w || 0) + wave(phase - 0.3) * st.weapon;
  if (st.flow) {
    p.a = [p.a[0] + wave(phase) * st.flow, p.a[1] + wave(phase + 0.25) * st.flow];
    p.b = [p.b[0] + wave(phase + 0.5) * st.flow, p.b[1] + wave(phase + 0.75) * st.flow];
  }
  if (st.float) {
    p.a = [p.a[0] + wave(phase - 0.2) * st.float, p.a[1]];
    p.b = [p.b[0] - wave(phase - 0.2) * st.float, p.b[1]];
  }
  return p;
}

const WALK_FRAMES = 16;
// Ground covered by one full stride, so feet do not skate.
const stride = (char) => 100 * BODY[char].scale;

function gait(stance, clip, phase, { swing, knee, arms }) {
  const now = clipAt(clip, phase);
  const centre = (stance.c[0] + stance.d[0]) / 2 + 3;
  const bend = (stance.c[1] + stance.d[1]) / 2 * 0.55;
  const leg = (i) => [centre + (now[i] - meanOf(clip, i)) * swing, bend + Math.max(0, now[i + 1]) * knee];
  const arm = (pose, i) => [pose[0] + (now[i] - meanOf(clip, i)) * arms, pose[1] + (now[i + 1] - meanOf(clip, i + 1)) * arms * 0.6];
  return { ...stance, c: leg(6), d: leg(8), a: arm(stance.a, 2), b: arm(stance.b, 4) };
}

function walkPose(char, i, backwards) {
  const stance = stanceOf(char), phase = i / WALK_FRAMES;
  const heavy = BODY[char].walk < 200;
  const p = gait(stance, backwards ? 'walkBack' : 'walk', phase, {
    swing: backwards ? 0.52 : 0.6, knee: 0.46, arms: char === 'oru' || char === 'serrik' || char === 'morvath' ? 0.08 : 0.2
  });
  p.l = stance.l + (backwards ? -3 : 3) + wave(phase * 2) * (heavy ? 2.6 : 1.6);
  p.h = stance.h - wave(phase * 2 - 0.1) * 1.8;
  return p;
}

function dashPose(char, i) {
  const stance = stanceOf(char);
  const p = gait(stance, 'run', 0.12 + i * 0.11, { swing: 0.66, knee: 0.55, arms: 0.3 });
  Object.assign(p, { l: 34, h: -22, a: [p.a[0] - 24, p.a[1]], b: [p.b[0] - 62, p.b[1] - 34] });
  if (i === 0) return blend(stance, p, 0.6);
  if (i >= 6) return blend(p, { ...stance, l: stance.l - 6, c: [44, 46], d: [-30, 40] }, i === 6 ? 0.55 : 0.85);
  return p;
}

/* ── being hit ─────────────────────────────────────────────────────────── */
// Three ways of taking a blow, so a combo does not look like one long flinch.
function hurtPose(stance, kind) {
  if (kind === 1) return { ...stance, l: 38, h: 20, a: [34, 44], b: [52, 40], c: [34, 52], d: [-24, 26] };    // folded over
  if (kind === 2) return { ...stance, l: -16, h: -36, a: [96, 44], b: [-44, 30], c: [30, 40], d: [-32, 14] };  // spun half round
  return { ...stance, l: -32, h: -32, a: [-28, 52], b: [46, 44], c: [12, 28], d: [-30, 16] };                  // snapped back
}
const HURT_LOW = { ...CROUCH, l: -10, h: -26, a: [-12, 50], b: [34, 50] };

function hitFrame(f, stance) {
  const total = Math.max(1, f.t + f.stun);
  const heavy = total >= 20;
  const low = f.jx === 1;
  const kind = low ? 0 : (f.combo + (f.hp >> 2)) % 3;
  // Every frame of the impact, then every third while recovering.
  const step = f.t < 6 ? f.t : 6 + Math.floor((f.t - 6) / 3) * 3;
  const p = q(step / total, 12);
  const name = `hit${low ? 'c' : ''}${kind}${heavy ? 'h' : ''}-${step < 2 ? 'x' : ''}${p}`;
  return [name, () => {
    const base = low ? { ...stance, ...CROUCH } : stance;
    const hurt = low ? { ...stance, ...HURT_LOW } : hurtPose(stance, kind);
    const env = step < 2 ? (heavy ? 1.14 : 0.96) : p < 0.3 ? (heavy ? 1 : 0.82) : (1 - smooth((p - 0.3) / 0.7)) * (heavy ? 1 : 0.82) + 0.08;
    return layer(mix(base, hurt, env), heavy ? 'hitHeavy' : 'hitLight', p, { l: 0.3, h: 0.3, a: 0.45, b: 0.45 });
  }, 0];
}

/* ── the picture for a fighter right now ───────────────────────────────── */
// Returns a cache key and how to build its pose.
export function frameFor(f) {
  const char = f.char;
  const stance = stanceOf(char);
  const P = (o) => ({ ...stance, ...o });
  const t = f.t;
  switch (f.st) {
    case 'idle': {
      const i = Math.floor(t / STYLE[char].tick) % IDLE_FRAMES;
      return [`idle${i}`, () => idlePose(char, i), i];
    }
    case 'walkf': case 'walkb': {
      // The stride follows the ground covered, forwards or back.
      const covered = (f.x / 100) * f.face * (f.st === 'walkb' ? -1 : 1) / stride(char);
      const i = Math.floor((covered - Math.floor(covered)) * WALK_FRAMES) % WALK_FRAMES;
      return [`${f.st}${i}`, () => walkPose(char, i, f.st === 'walkb'), i >> 1];
    }
    case 'crouch': {
      if (t < 6) {
        const i = Math.floor(t / 2);
        return [`crouch-in${i}`, () => mix(stance, P(CROUCH), [0.45, 1.1, 1.03][i]), 0];
      }
      const i = Math.floor(t / 8) % 8;
      return [`crouch${i}`, () => breathe(P(CROUCH), i / 8, STYLE[char].breath * 0.8), i];
    }
    case 'jumpstart': {
      const i = t < 2 ? 0 : 1;
      return [`jumpstart${i}`, () => mix(stance, P(SQUAT), i ? 1.05 : 0.7), 0];
    }
    case 'land': {
      const i = Math.min(4, Math.floor((t / Math.max(1, f.landT)) * 5));
      return [`land${i}`, () => blend(P(DEEP), stance, smooth(i / 5)), 0];
    }
    case 'jump': {
      const i = Math.round((1 - clamp(f.vy / BODY[char].jump, -1, 1)) * 7);
      // The nimble two somersault when they leap forwards or back.
      const flip = (char === 'vex' || char === 'maris') && !f.airUsed ? f.jx || 0 : 0;
      return [`jump${i}${flip ? `f${flip}` : ''}`, () => {
        const v = 1 - i / 7;
        const keys = [...LEAP_KEYS].reverse().map(([at, pose]) => [at, P(pose)]);
        let p = along(keys, v);
        if (!flip) return p;
        const k = i / 14;
        p = blend(p, P(TUCK), Math.min(1, Math.sin(k * Math.PI) * 1.4));
        return { ...p, rot: -flip * 360 * smooth(k * 1.08) };
      }, i >> 1];
    }
    case 'dashf': {
      const i = Math.min(7, Math.floor(t / 2));
      return [`dashf${i}`, () => dashPose(char, i), i];
    }
    case 'dashb': {
      const i = Math.min(8, Math.floor(t / 2));
      return [`dashb${i}`, () => along([...DASH_BACK.map(([at, pose]) => [at, P(pose)]), [18, stance]], i * 2 + 1), 2];
    }
    case 'block': case 'cblock': {
      const low = f.st === 'cblock';
      const guard = () => P(low ? CBLOCK : BLOCK);
      if (t < 3) return [`${f.st}-in${t}`, () => mix(low ? P(CROUCH) : stance, guard(), [0.6, 1.1, 1.02][t]), 0];
      const i = Math.floor(t / 7) % 8;
      return [`${f.st}${i}`, () => breathe(guard(), i / 8, 0.7), i];
    }
    case 'blockstun': {
      const total = Math.max(1, t + f.stun);
      const i = Math.min(7, Math.floor((t / total) * 8));
      const low = f.jx === 1;
      return [`bstun${low ? 'c' : ''}${i}`, () => {
        const jolt = i === 0 ? 1 : (1 - i / 8) * 0.8;
        const base = P(low ? CBLOCK : BLOCK);
        let p = layer(base, 'blockHit', i / 10, { l: 0.6, a: 0.6, b: 0.6 });
        p = sink(p, 20 * jolt);
        return { ...p, l: p.l - 15 * jolt, h: p.h + 7 * jolt, x: -3 * jolt };
      }, 0];
    }
    case 'hitstun': return hitFrame(f, stance);
    case 'airhit': case 'thrown': {
      const i = Math.min(14, Math.floor(t / 2));
      // Limbs keep flailing on a long flight.
      const flail = i === 14 ? Math.floor(t / 4) % 4 : 0;
      return [`airhit${i}-${flail}`, () => {
        const p = along(FLIGHT_KEYS.map(([at, pose]) => [at, P(pose)]), i * 2);
        const s = wave(flail / 4) * 12;
        return flail ? { ...p, a: [p.a[0] + s, p.a[1]], b: [p.b[0] - s, p.b[1]], c: [p.c[0] - s * 0.5, p.c[1] + s], d: [p.d[0] + s * 0.5, p.d[1] - s] } : p;
      }, 0];
    }
    case 'down': case 'collapsed': {
      const i = Math.min(10, Math.floor(t / 2));
      return [`down${i}`, () => along(FALL_KEYS.map(([at, pose]) => [at, P(pose)]), i * 2), 0];
    }
    case 'getup': {
      const i = Math.min(10, Math.floor(t / 2));
      return [`getup${i}`, () => along([
        [0, P(DOWN)],
        [5, P({ rot: 52, l: 24, h: -18, a: [-30, 30], b: [34, 40], c: [50, 74], d: [8, 52] })],
        [10, P({ l: 34, h: -18, a: [34, 50], b: [-10, 40], c: [94, 112], d: [-20, 116] })],
        [15, P({ ...CROUCH, l: 30 })],
        [22, stance]
      ], i * 2 + 1), 0];
    }
    case 'dizzy': {
      const i = Math.floor(t / 5) % 16;
      return [`dizzy${i}`, () => {
        const s = wave(i / 16), c = wave(i / 16 + 0.25), late = wave(i / 16 - 0.16);
        return P({
          l: 9 + s * 13, h: 22 + late * 17, x: s * 3, w: 0,
          a: [8 + late * 17, 16 + c * 10], b: [-6 + late * 12, 20 - c * 8],
          c: [16 + Math.max(0, s) * 14, 22 + Math.max(0, s) * 34], d: [-20 + Math.max(0, -s) * 10, 22 + Math.max(0, -s) * 34]
        });
      }, i >> 1];
    }
    case 'thrower': {
      const i = Math.min(23, Math.floor(t / 2));
      return [`thrower${i}`, () => along([
        [0, P({ l: 22, a: [86, 20], b: [92, 16], c: [38, 36], d: [-30, 16] })],
        [7, P({ l: 28, h: -14, a: [66, 40], b: [74, 36], c: [58, 78], d: [-26, 54] })],
        [15, P({ l: -14, h: 8, a: [140, 34], b: [130, 40], c: [26, 22], d: [-28, 18] })],
        [20, P({ l: -26, h: 16, a: [178, 18], b: [166, 24], c: [34, 24], d: [-28, 30] })],
        [27, P({ l: 46, h: -22, a: [44, 12], b: [56, 16], c: [64, 72], d: [-32, 50] })],
        [34, P({ l: 40, h: -18, a: [38, 20], b: [48, 24], c: [58, 62], d: [-30, 44] })],
        [46, stance]
      ], i * 2), 0];
    }
    case 'win': {
      const cheer = () => P(LOOKS[char].win);
      if (t < 34) {
        const i = Math.floor(t / 2);
        return [`win-in${i}`, () => {
          const dip = sink({ ...stance, l: stance.l + 12 }, 34);
          if (i < 5) return blend(stance, dip, easeOut((i + 1) / 5));
          return mix(dip, cheer(), easeBack((i - 4) / 12));
        }, 0];
      }
      const i = Math.floor((t - 34) / 4) % IDLE_FRAMES;
      return [`win${i}`, () => winPose(char, i), i];
    }
    case 'rite': {
      const k = Math.floor(t / 2);
      if (k < 16) return [`rite-in${k}`, () => along([[0, stance], [6, P(ATTACKS.summon.wind)], [15, P(ATTACKS.summon.strike)]], k), 0];
      const i = Math.floor(t / 5) % 8;
      return [`rite${i}`, () => {
        const p = layer(P(ATTACKS.summon.strike), 'raise', 0.4 + wave(i / 8) * 0.12, { a: 0.7, b: 0.7, h: 0.6 }, 0.4);
        return breathe(p, i / 8, 2.2);
      }, i];
    }
    case 'attack': return attackFrameFor(f, stance);
    default: return ['idle0', () => idlePose(char, 0), 0];
  }
}

// The winner's pose, alive: arms pumping and the chest still heaving.
export function winPose(char, i) {
  const stance = stanceOf(char), phase = i / IDLE_FRAMES;
  const size = char === 'serrik' || char === 'morvath' || char === 'oru' ? 0.25 : 0.6;
  const held = { ...stance, ...LOOKS[char].win };
  return breathe(layer(held, 'cheer', 0.45 + wave(phase) * 0.16, { a: size, b: size, h: size }, 0.45), phase, 1.5);
}

/* ── attacks ───────────────────────────────────────────────────────────── */
const ATTACKS = {
  jab: { wind: { a: [16, 132], l: 7 }, strike: { a: [90, 2], l: 15, h: -10, b: [18, 118], c: [30, 26] } },
  hook: { wind: { b: [-48, 112], l: -6, a: [62, 96], c: [18, 26] }, strike: { b: [98, 4], a: [2, 122], l: 27, h: -20, c: [40, 40], d: [-34, 8], x: 4 } },
  kick: { wind: { c: [62, 108], l: -2, a: [42, 100] }, strike: { c: [80, 4], l: -18, h: 8, a: [22, 72], b: [56, 90], d: [-8, 14] } },
  roundhouse: { wind: { c: [74, 128], l: -10, a: [34, 86], b: [10, 90] }, strike: { c: [116, 4], l: -36, h: 22, a: [-36, 36], b: [66, 82], d: [-4, 8] } },
  crouchjab: { base: CROUCH, wind: { a: [20, 128] }, strike: { a: [90, 2], l: 24 } },
  uppercut: { wind: { ...CROUCH, l: 32, b: [-28, 76], a: [56, 106] }, strike: { b: [160, 14], a: [14, 124], l: -12, h: 16, c: [26, 22], d: [-20, 10] } },
  crouchkick: { base: CROUCH, wind: { c: [72, 132] }, strike: { c: [76, 6], l: -4, h: 0, d: [22, 128] } },
  sweep: { wind: { ...CROUCH, l: 34 }, strike: { l: -36, h: 26, c: [88, 2], d: [44, 142], a: [-44, 14], b: [-22, 62] } },
  airpunch: { base: { air: true, y: 60, c: [54, 94], d: [8, 70] }, wind: { a: [20, 126], l: 4 }, strike: { a: [52, 2], l: 22, b: [-10, 104] } },
  airkick: { base: { air: true, y: 62, c: [54, 100], d: [30, 110] }, wind: { c: [80, 118], l: -4 }, strike: { c: [66, 0], l: -18, h: 12, a: [-14, 80], b: [62, 70] } },
  grab: { wind: { a: [56, 66], b: [72, 50], l: 8 }, strike: { a: [90, 18], b: [94, 12], l: 24, c: [36, 34], d: [-30, 14] } },
  cast: { wind: { a: [-30, 104], b: [-8, 92], l: -10, c: [30, 32], d: [-28, 22] }, strike: { a: [88, 6], b: [78, 22], l: 18, h: -12, c: [42, 40], d: [-36, 8] } },
  rise: { wind: { l: 26, c: [72, 102], d: [-4, 92], a: [28, 132] }, strike: { a: [174, 2], b: [-34, 52], l: -10, h: 18, c: [66, 100], d: [-8, 12], air: true, y: 58 } },
  rush: { wind: { l: -8, a: [26, 116], c: [22, 34] }, strike: { l: 46, h: -34, a: [68, 98], b: [-52, 40], c: [56, 52], d: [-46, 16] } },
  slide: { wind: { l: 20, c: [64, 86] }, strike: { l: -56, h: 40, c: [84, 4], d: [58, 132], a: [-52, 30], b: [40, 72] } },
  guardcast: { wind: { a: [84, 62], b: [62, 92], l: -4 }, strike: { a: [74, 72], b: [88, 50], l: -7, c: [28, 28], d: [-26, 24] } },
  stomp: { wind: { l: -8, c: [96, 98], a: [152, 30], b: [142, 40] }, strike: { l: 36, h: -18, c: [48, 56], d: [-38, 36], a: [42, 18], b: [28, 30] } },
  hammer: { wind: { l: -20, h: 12, a: [176, 18], b: [170, 26], c: [36, 40] }, strike: { l: 52, h: -26, a: [52, 6], b: [58, 6], c: [62, 66], d: [-32, 54] } },
  flurry: {
    wind: { a: [20, 124], b: [-24, 102], l: 6 },
    strike: { a: [92, 0], b: [8, 124], l: 18, c: [34, 30] },
    cycle: [{ a: [92, 0], b: [8, 124], l: 18, c: [34, 30] }, { b: [98, 0], a: [18, 124], l: 24, c: [38, 36] }, { c: [98, 6], l: -22, h: 14, a: [40, 90], b: [62, 80] }, { a: [112, 8], b: [82, 18], l: 12, c: [30, 24] }]
  },
  spin: {
    wind: { a: [100, 30], b: [92, 30], l: 4 }, strike: { a: [90, 20], b: [82, 40], w: 90 },
    cycle: [{ a: [92, 20], b: [82, 40], w: 0, l: 8 }, { a: [100, 16], b: [70, 50], w: 60, l: 10 }, { a: [106, 20], b: [80, 40], w: 120, l: 8 }, { a: [92, 20], b: [82, 40], w: 180, l: 6 }, { a: [80, 26], b: [94, 30], w: 240, l: 8 }, { a: [86, 22], b: [90, 36], w: 300, l: 10 }]
  },
  vault: { wind: { l: 26, c: [62, 84], a: [52, 38], w: 30 }, strike: { air: true, y: 54, l: -46, h: 30, c: [96, 8], d: [62, 84], a: [14, 20], b: [34, 42], w: 150 } },
  whip: { wind: { b: [-96, 36], l: -12, a: [62, 92] }, strike: { b: [94, 0], a: [16, 104], l: 22, c: [36, 32], d: [-30, 10] } },
  slash: { wind: { a: [166, -12], b: [42, 90], l: -12, w: 214 }, strike: { a: [58, 2], l: 28, h: -16, w: 66, c: [40, 40], d: [-32, 12] } },
  leap: { base: { air: true, y: 62, c: [52, 84], d: [12, 82] }, wind: { a: [178, 12], b: [152, 30], l: -16, w: 224 }, strike: { a: [44, 8], b: [62, 30], l: 34, c: [72, 42], d: [-12, 62], w: 46 } },
  vanish: { wind: { l: 22, c: [62, 94], d: [-10, 82], a: [62, 132], b: [72, 122] }, strike: { l: 30, h: 20, c: [86, 122], d: [8, 112], a: [70, 136], b: [80, 126] } },
  dive: { base: { air: true, y: 56, c: [48, 98], d: [40, 112] }, wind: { l: 0, a: [60, 100] }, strike: { c: [46, 2], d: [72, 134], l: 30, h: -10, a: [-44, 22], b: [62, 62] } },
  summon: { wind: { a: [58, 64], b: [50, 72], l: 12, c: [30, 34] }, strike: { a: [160, 18], b: [148, 30], l: -10, h: 18, c: [30, 28], d: [-28, 22] } }
};

// The clip that lends each attack its body movement: [clip, moment of contact].
const BORROW = {
  jab: ['punch', 0.3], hook: ['punch', 0.3], airpunch: ['punch', 0.3],
  kick: ['kick', 0.4], roundhouse: ['kick', 0.4], airkick: ['kick', 0.4],
  uppercut: ['punchUp', 0.34], rise: ['punchUp', 0.34],
  cast: ['cast', 0.34], guardcast: ['blockHit', 0.2], summon: ['raise', 0.35],
  slash: ['slice', 0.34], hammer: ['chop', 0.6], stomp: ['chop', 0.6], leap: ['chop', 0.6],
  grab: ['throw', 0.55], whip: ['throw', 0.55]
};
const LIMBS = ['a', 'b', 'c', 'd'];

// The limb that travels furthest is the one doing the hitting.
function striker(rest, wind, strike) {
  let best = 'a', most = -1;
  for (const k of LIMBS) {
    const travel = (from) => Math.abs(strike[k][0] - from[k][0]) + Math.abs(strike[k][1] - from[k][1]) * 0.6;
    const d = travel(wind) + travel(rest) * 0.5;
    if (d > most) { most = d; best = k; }
  }
  return best;
}

// Blend where the hitting limb trails the rest of the body, then whips through.
function chain(from, to, t, hitting, lead = 1.3) {
  const body = mix(from, to, clamp(t * lead));
  body[hitting] = mix(from, to, t)[hitting];
  if (to.air !== undefined || from.air !== undefined) body.air = t > 0.5 ? !!to.air : !!from.air;
  return body;
}

function attackFrameFor(f, stance) {
  const mv = moveOf(f.char, f.mv);
  const A = ATTACKS[mv.anim] || ATTACKS.jab;
  const base = { ...stance, ...(A.base || {}) };
  const wind = { ...base, ...A.wind }, strike = { ...base, ...A.strike };
  const rest = mv.air ? { ...stance, air: true, y: 58, c: [44, 70], d: [0, 50] } : A.base ? base : stance;
  const t = f.t;
  const id = f.mv;
  const hitting = striker(rest, wind, strike);
  const heavy = !!mv.heavy;
  const crouched = !!mv.crouch;

  // Secondary movement from the 3D clip, on everything but the striking limb.
  const borrow = (pose, clipTime) => {
    const from = BORROW[mv.anim];
    if (!from) return pose;
    const gain = { l: crouched ? 0.15 : 0.35, h: 0.5 };
    for (const k of LIMBS) if (k !== hitting && !(crouched && (k === 'c' || k === 'd'))) gain[k] = k === 'c' || k === 'd' ? 0.22 : 0.26;
    return layer(pose, from[0], clipTime, gain);
  };
  const contact = BORROW[mv.anim] ? BORROW[mv.anim][1] : 0.4;

  if (t < mv.s) {
    // Every other tick, plus the last tick before contact, which is the smear.
    const last = t >= mv.s - 1;
    const i = last ? 'x' : Math.floor(t / 2);
    const u = last ? mv.s / (mv.s + 1) : clamp((Math.floor(t / 2) * 2 + 1) / (mv.s + 1));
    return [`${id}:s${i}`, () => {
      const windAt = heavy ? 0.66 : 0.56;
      let pose;
      // Draw back, a little too far on the heavy blows, then snap forward.
      if (u < windAt) pose = mix(rest, wind, easeOut(u / windAt) * (heavy ? 1.12 : 1));
      else {
        const k = (u - windAt) / (1 - windAt);
        pose = chain(heavy ? mix(rest, wind, 1.12) : wind, strike, k ** 1.7, hitting);
      }
      return borrow(pose, contact * u);
    }, i === 'x' ? 0 : i];
  }

  if (t < mv.s + mv.a) {
    const into = t - mv.s;
    if (A.cycle) {
      if (mv.anim === 'spin') {
        const at = into / 3, i = Math.floor(at), half = at - i >= 0.5 ? 1 : 0;
        const n = A.cycle.length;
        return [`${id}:c${i % n}.${half}`, () => {
          const from = { ...base, ...A.cycle[i % n] }, to = { ...base, ...A.cycle[(i + 1) % n] };
          if (to.w < from.w) to.w += 360;
          return blend(from, to, half * 0.5);
        }, i % n];
      }
      const i = Math.floor(into / 5), n = A.cycle.length;
      const turning = into % 5 < 2;
      return [`${id}:c${i % n}${turning ? (i ? 't' : 's') : ''}`, () => {
        const now = { ...base, ...A.cycle[i % n] };
        if (!turning) return now;
        return blend(i ? { ...base, ...A.cycle[(i + n - 1) % n] } : wind, now, 0.62);
      }, i % n];
    }
    // A moment past the mark, then settle and hold with a shiver.
    const i = into < 2 ? 'over' : into < 4 ? 'set' : `a${Math.floor(into / 4) % 2}`;
    return [`${id}:${i}`, () => {
      const over = i === 'over' ? (heavy ? 1.1 : 1.06) : i === 'set' ? 1.02 : i === 'a1' ? 0.975 : 1;
      const pose = mix(wind, strike, over);
      for (const k of LIMBS) pose[k] = [pose[k][0], Math.max(Math.min(strike[k][1], 0), pose[k][1])];
      pose.air = strike.air; if (strike.y !== undefined) pose.y = strike.y; pose.w = strike.w; pose.x = strike.x;
      // Taken from the frame's name, not the tick, as the picture is kept by name.
      return borrow(pose, contact + (i === 'over' ? 0 : i === 'set' ? 0.02 : 0.05));
    }, into >> 2];
  }

  // Hold the blow, pull the limb in while the body carries on, then recover.
  const step = Math.floor((t - mv.s - mv.a) / 2);
  const u = clamp((step * 2 + 1) / Math.max(1, mv.r));
  return [`${id}:r${step}`, () => {
    const follow = mix(strike, wind, 0.22);
    follow[hitting] = mix(strike, wind, 0.6)[hitting];
    follow.l = strike.l + (strike.l - rest.l) * 0.12;
    follow.h = strike.h - 4;
    follow.air = strike.air; if (strike.y !== undefined) follow.y = strike.y;
    let pose;
    if (u < 0.22) pose = strike;
    else if (u < 0.52) pose = blend(strike, follow, smooth((u - 0.22) / 0.3));
    else {
      const k = (u - 0.52) / 0.48;
      pose = mix(follow, rest, smooth(k));
      // A small settle as the weight comes back over the feet.
      pose.l -= Math.sin(clamp(k) * Math.PI) * (strike.l - rest.l) * 0.12;
    }
    return borrow(pose, contact + 0.06 + (1 - contact - 0.06) * smooth(u));
  }, 0];
}
