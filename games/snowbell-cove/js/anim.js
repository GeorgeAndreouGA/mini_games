// How critters move. A pose is a handful of numbers (feet, hands, lean, squash,
// head) worked out from what the critter is doing; art-critter.js draws it.
// Units are the critter's own: feet at (0, 0), +x the way it faces, -y up.
// Timing for the walk, throw, cheer, flinch and sit-down was read off the CC0
// KayKit moves (Walking_A, Throw, Cheer, Hit_A, Sit_Floor_Down) and exaggerated
// to suit round little animals.

const TAU = Math.PI * 2;
const PI = Math.PI;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const clamp01 = (v) => clamp(v, 0, 1);
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => { const x = clamp01(k); return x * x * (3 - 2 * x); };
const back = (k) => { const x = clamp01(k) - 1; return 1 + x * x * (2.7 * x + 1.7); };
const arc = (k) => (k > 0 && k < 1 ? Math.sin(PI * k) : 0);
// Fade in over `ramp` seconds, out over the last `ramp` of `len`.
const envelope = (e, len, ramp = 0.25) => ease(e / ramp) * ease((len - e) / ramp);

/* Key frames: [[time, value], ...], eased between each pair. */
function kf(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i];
    if (t > t1) continue;
    const [t0, v0] = keys[i - 1];
    return lerp(v0, v1, ease((t - t0) / (t1 - t0)));
  }
  return keys[keys.length - 1][1];
}

const REST = {
  dy: 0, air: 0, rot: 0, sx: 1, sy: 1, hx: 0, hy: 0, hr: 0, look: 0,
  lfx: 0, lfy: 0, lfr: 0, rfx: 0, rfy: 0, rfr: 0,
  lhx: -32, lhy: -30, rhx: 34, rhy: -30,
  tail: 0, ear: 0, sit: 0, spin: 1
};
const KEYS = Object.keys(REST);
// What an arm-and-face emote may change while the legs are busy walking.
const UPPER = ['hr', 'look', 'lhx', 'lhy', 'rhx', 'rhy', 'tail'];

export const THROW_RELEASE = 0.28;   // seconds into a throw when the snowball leaves the paw
export const THROW_SECS = 0.62;

const fresh = () => ({ ...REST, eyes: '', mouth: '', front: '', ball: false, puff: 0, shake: 0, dizzy: false, breath: 0 });
const mix = (from, to, k) => { const out = { ...to }; for (const key of KEYS) out[key] = lerp(from[key], to[key], k); return out; };

/* ── Standing about ──────────────────────────────────────────────────── */
function idle(p, t) {
  const breath = Math.sin(t * 2.1);
  p.sy = 1 + 0.018 * breath;
  p.sx = 1 - 0.01 * breath;
  p.hy = -0.9 * Math.sin(t * 2.1 - 0.5);
  p.rot = Math.sin(t * 0.8) * 0.014;
  p.lhy += breath * 1.2; p.rhy += breath * 1.2;
  p.tail = Math.sin(t * 2.2) * 0.14;
  p.ear = Math.max(0, Math.sin(t * 0.9) - 0.94) * 3;
}

/* Little things a critter does when it has stood still for a while. */
const FIDGETS = {
  look(p, e, len) {
    const k = envelope(e, len);
    const dir = kf(e, [[0, 0], [0.35, -1], [0.9, -1], [1.3, 1], [len - 0.3, 1], [len, 0]]);
    p.look = dir * 7 * k;
    p.hr += dir * 0.09 * k;
    p.rot += dir * 0.025 * k;
  },
  hop(p, e) {
    p.sy *= kf(e, [[0, 1], [0.14, 0.86], [0.26, 1.08], [0.52, 1], [0.62, 0.9], [0.8, 1]]);
    p.sx *= kf(e, [[0, 1], [0.14, 1.1], [0.26, 0.95], [0.52, 1], [0.62, 1.08], [0.8, 1]]);
    p.air = -arc((e - 0.16) / 0.42) * 17;
    p.lhy -= arc((e - 0.16) / 0.5) * 24; p.rhy -= arc((e - 0.16) / 0.5) * 24;
    p.ear += kf(e, [[0, 0], [0.3, -0.2], [0.65, 0.3], [1, 0]]);
    p.puff = clamp01((e - 0.56) / 0.4);
    if (e > 0.16 && e < 0.6) p.eyes = 'happy';
  },
  stretch(p, e, len) {
    const k = envelope(e, len, 0.45);
    p.lhx = lerp(p.lhx, -40, k); p.lhy = lerp(p.lhy, -108, k);
    p.rhx = lerp(p.rhx, 42, k); p.rhy = lerp(p.rhy, -108, k);
    p.sy *= 1 + 0.08 * k;
    p.sx *= 1 - 0.04 * k;
    p.hr -= 0.08 * k;
    if (k > 0.6) { p.eyes = 'shut'; p.mouth = 'o'; }
  },
  scratch(p, e, len) {
    const k = envelope(e, len, 0.3);
    p.rhx = lerp(p.rhx, 40 + Math.sin(e * 28) * 3.5, k);
    p.rhy = lerp(p.rhy, -100 + Math.cos(e * 28) * 3.5, k);
    p.front = k > 0.3 ? 'r' : '';
    p.hr += 0.12 * k;
    p.rot -= 0.03 * k;
    p.ear += Math.sin(e * 28) * 0.08 * k;
    if (k > 0.6) p.eyes = 'shut';
  },
  kick(p, e) {
    p.rfx = kf(e, [[0, 0], [0.3, -9], [0.48, 16], [0.8, 6], [1.1, 0]]);
    p.rfy = kf(e, [[0, 0], [0.3, -5], [0.48, -12], [0.8, -2], [1.1, 0]]);
    p.rfr = kf(e, [[0, 0], [0.3, 0.4], [0.48, -0.5], [1.1, 0]]);
    p.rot += kf(e, [[0, 0], [0.3, 0.07], [0.48, -0.09], [1.1, 0]]);
    p.lhx -= arc(e / 1.1) * 9; p.lhy -= arc(e / 1.1) * 10;
    p.look += arc(e / 1.4) * 4;
    p.hr += arc(e / 1.4) * 0.07;
    p.puff = clamp01((e - 0.44) / 0.4);
  },
  shiver(p, e, len) {
    const k = envelope(e, len, 0.3);
    const jitter = Math.sin(e * 52) * k;
    p.front = k > 0.5 ? 'lr' : '';
    p.lhx = lerp(p.lhx, -2 + jitter * 2, k); p.lhy = lerp(p.lhy, -44, k);
    p.rhx = lerp(p.rhx, 10 - jitter * 2, k); p.rhy = lerp(p.rhy, -40, k);
    p.rot += jitter * 0.028;
    p.sy *= 1 - 0.05 * k;
    p.hy += 4 * k;
    p.ear += jitter * 0.06;
    if (k > 0.5) { p.eyes = 'squeeze'; p.mouth = 'o'; }
  }
};
const FIDGET_LEN = { look: 2.2, hop: 1, stretch: 1.9, scratch: 1.5, kick: 1.4, shiver: 1.4 };
const FIDGET_EVERY = 5.5;

// Chosen from the clock and the critter's own seed, so no two keep time.
export function fidgetAt(t, seed, cold) {
  const clock = t + seed * 1.9;
  const slot = Math.floor(clock / FIDGET_EVERY);
  const roll = Math.abs(Math.sin(slot * 12.9898 + seed * 78.233) * 43758.5453) % 1;
  const names = cold ? ['look', 'hop', 'stretch', 'scratch', 'kick', 'shiver'] : ['look', 'hop', 'stretch', 'scratch', 'look', 'kick'];
  const name = names[Math.floor(roll * names.length)];
  const e = clock - slot * FIDGET_EVERY - 2;
  return e >= 0 && e < FIDGET_LEN[name] ? { name, e, len: FIDGET_LEN[name] } : null;
}

/* ── Getting about ───────────────────────────────────────────────────── */
// phase runs 0..1 over two steps; run is 0 for a stroll and 1 for a trot.
function walk(p, phase, run) {
  const c = Math.cos(phase * TAU);
  const s = Math.sin(phase * TAU);
  const reach = 9 + 5 * run;
  const high = 9 + 6 * run;
  p.lfx = c * reach; p.rfx = -c * reach;
  p.lfy = -Math.max(0, -s) * high; p.rfy = -Math.max(0, s) * high;
  p.lfr = Math.max(0, -s) * 0.35; p.rfr = Math.max(0, s) * 0.35;
  p.dy = 1 - Math.abs(s) * (4.5 + 5 * run);
  const contact = Math.pow(1 - Math.abs(s), 3);
  p.sy = 1 - 0.05 * contact; p.sx = 1 + 0.035 * contact;
  p.rot = s * 0.06 * (1 - 0.5 * run) + 0.035 + 0.09 * run;
  p.lhx = -32 - c * (8 + 10 * run); p.rhx = 34 + c * (8 + 10 * run);
  p.lhy = -30 - Math.max(0, -c) * (7 + 13 * run); p.rhy = -30 - Math.max(0, c) * (7 + 13 * run);
  p.hy = Math.sin(phase * TAU * 2 - 1.1) * (1.4 + run);
  p.hr = -s * 0.03;
  p.look = 2.5;
  p.ear = Math.sin(phase * TAU * 2 - 1.7) * (0.07 + 0.13 * run);
  p.tail = Math.sin(phase * TAU - 1) * 0.22 + 0.1 * run;
}

function skate(p, phase, run) {
  const s = Math.sin(phase * TAU);
  const push = Math.max(0, s), other = Math.max(0, -s);
  p.rot = 0.1 + 0.16 * run;
  p.lfx = -push * 14; p.lfy = -push * 7; p.lfr = push * 0.5;
  p.rfx = -other * 22; p.rfy = -other * 7; p.rfr = other * 0.5;
  p.dy = -Math.abs(s) * 3 + 2;
  p.lhx = -46 - s * 6; p.lhy = -46 - other * 18;
  p.rhx = 48 - s * 6; p.rhy = -46 - push * 18;
  p.hr = -0.06 * run;
  p.look = 3;
  p.ear = -0.18 * run + Math.sin(phase * TAU * 2) * 0.04;
  p.tail = 0.25 * run + s * 0.12;
  p.mouth = run > 0.6 ? 'grin' : '';
}

/* ── Emotes and reactions, e seconds after they began ────────────────── */
const EMOTES = {
  wave(p, e) {
    const k = back(e / 0.24);
    p.rhx = lerp(p.rhx, 49 + Math.sin(e * 12) * 12, k);
    p.rhy = lerp(p.rhy, -88 + Math.abs(Math.cos(e * 12)) * 7, k);
    p.lhx -= 4 * k; p.lhy += 2 * k;
    p.rot += (-0.06 + Math.sin(e * 6) * 0.025) * k;
    p.hr += 0.1 * k;
    p.sy *= kf(e, [[0, 1], [0.08, 0.92], [0.2, 1.06], [0.4, 1]]);
    p.air = -arc((e - 0.1) / 0.3) * 9;
    p.tail = Math.sin(e * 12) * 0.18;
    if (e > 0.15) { p.eyes = 'happy'; p.mouth = 'grin'; }
  },
  cheer(p, e) {
    const c = (e % 0.8) / 0.8;
    p.sy = kf(c, [[0, 1], [0.18, 0.84], [0.3, 1.13], [0.55, 1], [0.76, 1.04], [0.86, 0.87], [1, 1]]);
    p.sx = kf(c, [[0, 1], [0.18, 1.12], [0.3, 0.92], [0.55, 1], [0.76, 0.98], [0.86, 1.11], [1, 1]]);
    p.air = -arc((c - 0.2) / 0.58) * 28;
    p.lfy = -arc((c - 0.26) / 0.46) * 9; p.rfy = p.lfy;
    p.lfr = arc((c - 0.26) / 0.46) * 0.5; p.rfr = -p.lfr;
    const wiggle = Math.sin(e * 22) * 4;
    p.lhx = kf(c, [[0, -44], [0.18, -40], [0.36, -44], [0.7, -48], [1, -44]]) + wiggle;
    p.rhx = kf(c, [[0, 46], [0.18, 42], [0.36, 46], [0.7, 50], [1, 46]]) + wiggle;
    p.lhy = kf(c, [[0, -64], [0.18, -24], [0.38, -112], [0.7, -102], [1, -64]]);
    p.rhy = p.lhy;
    p.hr = -0.07 * arc((c - 0.2) / 0.6);
    p.ear = kf(c, [[0, 0], [0.3, -0.22], [0.6, 0.08], [0.88, 0.3], [1, 0]]);
    p.puff = clamp01((c - 0.8) / 0.2);
    p.eyes = 'happy'; p.mouth = 'laugh';
  },
  dance(p, e) {
    const beat = 0.42;
    const i = Math.floor(e / beat) % 4;
    const b = (e % beat) / beat;
    const hop = arc(b);
    p.air = -hop * 7;
    p.sy = 1 - 0.09 * (1 - hop) * (1 - hop);
    p.sx = 1 + 0.07 * (1 - hop) * (1 - hop);
    p.tail = Math.sin(e * 15) * 0.3;
    p.eyes = 'happy'; p.mouth = 'grin';
    if (i < 2) {
      // Step out to one side, point to the sky; then the other.
      const side = i ? -1 : 1;
      p.rot = side * 0.17 * hop;
      p.hr = -side * 0.12 * hop;
      if (side > 0) { p.rfx = 14 * hop; p.rfy = -9 * hop; p.rfr = -0.4 * hop; }
      else { p.lfx = -14 * hop; p.lfy = -9 * hop; p.lfr = 0.4 * hop; }
      p.rhx = lerp(36, side > 0 ? 54 : 24, hop); p.rhy = lerp(-52, side > 0 ? -112 : -28, hop);
      p.lhx = lerp(-34, side > 0 ? -22 : -52, hop); p.lhy = lerp(-52, side > 0 ? -28 : -112, hop);
    } else if (i === 2) {
      // Both paws up, hips going.
      p.rot = Math.sin(b * TAU * 2) * 0.1;
      p.hr = -p.rot * 0.8;
      p.air = -Math.abs(Math.sin(b * TAU)) * 9;
      p.lhx = -44 + Math.sin(b * TAU * 2) * 8; p.rhx = 46 + Math.sin(b * TAU * 2) * 8;
      p.lhy = -52 - 52 * arc(b); p.rhy = p.lhy;
    } else {
      // A twirl.
      const turn = Math.cos(ease(b) * TAU);
      p.spin = Math.abs(turn) < 0.46 ? (turn < 0 ? -0.46 : 0.46) : turn;
      p.air = -hop * 24;
      p.lhx = -34 - 20 * hop; p.rhx = 36 + 20 * hop;
      p.lhy = -52 - 16 * hop; p.rhy = p.lhy;
      p.lfy = -hop * 8;
      p.puff = clamp01((b - 0.85) / 0.15);
    }
  },
  sit(p, e) {
    const down = ease((e - 0.08) / 0.26);
    p.sit = down;
    p.air = -arc((e - 0.08) / 0.2) * 7;
    p.rot = kf(e, [[0, 0], [0.09, 0.14], [0.34, -0.09], [0.7, 0]]);
    p.sy *= kf(e, [[0, 1], [0.09, 0.93], [0.24, 1.05], [0.38, 0.87], [0.54, 1.04], [0.7, 1]]);
    p.sx *= kf(e, [[0, 1], [0.24, 0.97], [0.38, 1.12], [0.54, 0.98], [0.7, 1]]);
    p.lhx = kf(e, [[0, -32], [0.2, -52], [0.34, -42], [0.7, -38]]);
    p.lhy = kf(e, [[0, -30], [0.2, -66], [0.34, -20], [0.7, -26]]);
    p.rhx = kf(e, [[0, 34], [0.2, 54], [0.34, 44], [0.7, 40]]);
    p.rhy = p.lhy;
    p.puff = clamp01((e - 0.33) / 0.4);
    if (e > 1) {
      // Settled: swinging the feet and gazing about.
      p.lfy = -Math.max(0, Math.sin(e * 2.6)) * 7 * down;
      p.rfy = -Math.max(0, -Math.sin(e * 2.6)) * 7 * down;
      p.look = Math.sin(e * 0.7) * 5;
      p.hr += Math.sin(e * 0.7) * 0.05;
    }
  },
  laugh(p, e) {
    const k = ease(e / 0.2);
    const shake = Math.abs(Math.sin(e * 17));
    const fold = arc(((e % 1.3) - 0.75) / 0.5);
    p.dy = -shake * 4 * k;
    p.sy *= 1 + 0.035 * shake;
    p.rot = lerp(0, -0.1, k) + fold * 0.3;
    p.hr = lerp(0, -0.16, k) + Math.sin(e * 17) * 0.035;
    p.lhx = lerp(p.lhx, -14, k); p.lhy = lerp(p.lhy, -30 - shake * 3, k);
    p.rhx = lerp(p.rhx, lerp(20, 36, fold), k); p.rhy = lerp(p.rhy, lerp(-30, -12, fold) - shake * 3, k);
    p.rfy = -arc(((e % 1.3) - 0.1) / 0.3) * 7;
    p.tail = Math.sin(e * 17) * 0.14;
    p.ear = Math.sin(e * 17 - 1) * 0.1;
    p.eyes = 'happy'; p.mouth = 'laugh';
  },
  love(p, e) {
    const k = back(e / 0.3);
    const sway = Math.sin(e * 3.1);
    p.front = e > 0.1 ? 'lr' : '';
    p.lhx = lerp(p.lhx, -3, k); p.lhy = lerp(p.lhy, -44, k);
    p.rhx = lerp(p.rhx, 13, k); p.rhy = lerp(p.rhy, -44, k);
    p.rot = sway * 0.1 * k;
    p.hr = Math.sin(e * 3.1 + 0.7) * 0.13 * k;
    p.air = -Math.abs(Math.cos(e * 3.1)) * 4 * k;
    p.rfx = -5 * k; p.rfr = (0.45 + sway * 0.3) * k; p.rfy = -3 * k;
    p.tail = Math.sin(e * 11) * 0.24;
    p.eyes = 'happy'; p.mouth = 'grin';
  },
  throw(p, e) {
    // Cock the paw beside the head, whip it forward and down, follow through.
    p.rhx = kf(e, [[0, 34], [0.16, 50], [0.22, 46], [0.3, 60], [0.38, 62], [0.48, 40], [THROW_SECS, 34]]);
    p.rhy = kf(e, [[0, -30], [0.16, -106], [0.22, -118], [0.3, -100], [0.38, -54], [0.48, -26], [THROW_SECS, -30]]);
    p.lhx = kf(e, [[0, -32], [0.16, -52], [0.34, -26], [THROW_SECS, -32]]);
    p.lhy = kf(e, [[0, -30], [0.16, -62], [0.34, -34], [THROW_SECS, -30]]);
    p.front = e > 0.1 && e < 0.42 ? 'r' : '';
    p.rot = kf(e, [[0, 0], [0.17, -0.22], [0.25, 0.1], [0.33, 0.27], [0.45, 0.16], [THROW_SECS, 0]]);
    p.sy *= kf(e, [[0, 1], [0.14, 0.93], [0.24, 1.08], [0.34, 0.9], [0.5, 1.02], [THROW_SECS, 1]]);
    p.sx *= kf(e, [[0, 1], [0.14, 1.06], [0.24, 0.94], [0.34, 1.09], [0.5, 1]]);
    p.rfx = kf(e, [[0, 0], [0.16, 3], [0.3, 13], [0.46, 12], [THROW_SECS, 0]]);
    p.rfy = kf(e, [[0, 0], [0.16, -11], [0.28, 0]]);
    p.lfy = -arc((e - 0.28) / 0.28) * 9;
    p.tail = kf(e, [[0, 0], [0.16, -0.25], [0.33, 0.35], [THROW_SECS, 0]]);
    p.ear = kf(e, [[0, 0], [0.16, -0.1], [0.34, 0.3], [THROW_SECS, 0]]);
    p.ball = e < THROW_RELEASE;
    p.mouth = e > 0.18 && e < 0.45 ? 'o' : '';
    p.look = 4;
  },
  // Pointing at an icicle: dir is -1 for the far left, 1 for the far right.
  ring(p, e, dir) {
    const k = back(e / 0.14) * ease((0.5 - e) / 0.2);
    const reach = 0.5 + Math.abs(dir) * 0.5;
    if (dir < 0) { p.lhx = lerp(p.lhx, -30 - 34 * reach, k); p.lhy = lerp(p.lhy, -112 + 30 * reach, k); }
    else { p.rhx = lerp(p.rhx, 32 + 34 * reach, k); p.rhy = lerp(p.rhy, -112 + 30 * reach, k); }
    p.rot += dir * 0.13 * k;
    p.hr -= dir * 0.08 * k;
    p.look += dir * 6 * k;
    p.air = -arc(e / 0.25) * 9;
    p.sy *= kf(e, [[0, 0.92], [0.12, 1.07], [0.3, 1]]);
    p.eyes = 'happy'; p.mouth = 'o';
  }
};

// Caught by a snowball: knocked back, then shaking it all off.
const HIT_SECS = 1;
function flinch(p, e) {
  const k = envelope(e, HIT_SECS, 0.08);
  p.rot += kf(e, [[0, 0], [0.1, -0.3], [0.32, -0.12], [0.5, 0]]);
  p.hr += kf(e, [[0, 0], [0.12, 0.24], [0.3, -0.14], [0.5, 0]]);
  p.air = -arc(e / 0.26) * 10;
  p.sy *= kf(e, [[0, 1], [0.08, 0.88], [0.2, 1.08], [0.36, 0.95], [0.5, 1]]);
  p.lhx = kf(e, [[0, p.lhx], [0.1, -54], [0.4, -44], [HIT_SECS, p.lhx]]);
  p.lhy = kf(e, [[0, p.lhy], [0.1, -70], [0.4, -40], [HIT_SECS, p.lhy]]);
  p.rhx = kf(e, [[0, p.rhx], [0.1, 56], [0.4, 46], [HIT_SECS, p.rhx]]);
  p.rhy = kf(e, [[0, p.rhy], [0.1, -70], [0.4, -40], [HIT_SECS, p.rhy]]);
  const shake = envelope(e - 0.42, HIT_SECS - 0.42, 0.14);
  p.rot += Math.sin(e * 46) * 0.085 * shake;
  p.hr -= Math.sin(e * 46) * 0.14 * shake;
  p.ear += Math.sin(e * 46 - 1) * 0.3 * shake;
  p.tail += Math.sin(e * 46) * 0.3 * shake;
  p.shake = shake > 0 ? clamp01((e - 0.42) / (HIT_SECS - 0.42)) : 0;
  if (k > 0 && e < 0.72) { p.eyes = 'squeeze'; p.mouth = e < 0.4 ? 'o' : ''; }
}

/* ── One critter's running state ─────────────────────────────────────── */
export function createAnim() {
  return {
    live: false, t: null, x: 0, y: 0, w: 0, phase: 0, speed: 0, facing: 1, was: 1, turn: 1,
    moving: false, stopAt: -9, emote: '', seq: 0, since: 0, hitAt: -9, snowed: 0,
    from: null, mix: 1, last: null, dir: 0, gait: 'walk', aim: 0, dizzy: false, calm: false
  };
}

// o: x, y, s, moving, facing, emote, seq (bumped to replay the same emote),
// from (seconds already into it), snowed, gait, aim, dir, dizzy, calm (the
// motion setting is off: no fidgeting).
export function advance(a, o, t) {
  const first = a.t === null;
  const dt = first ? 0 : clamp(t - a.t, 0, 0.1);
  a.t = t;
  a.live = true;

  let dist = first ? 0 : Math.hypot(o.x - a.x, o.y - a.y);
  if (dist > 160) { dist = 0; a.speed = 0; }
  a.x = o.x; a.y = o.y;
  if (dt > 0) a.speed += (dist / dt - a.speed) * Math.min(1, dt * 12);

  const moving = !!o.moving;
  if (a.moving && !moving) a.stopAt = t;
  a.moving = moving;
  a.w = clamp01(a.w + (moving ? dt : -dt) / 0.12);
  a.gait = o.gait || 'walk';
  // Feet keep pace with the ground, so they never skate on the spot.
  const stride = a.gait === 'skate' ? 260 : clamp(70 + a.speed * 0.28, 100, 150);
  if (moving) a.phase = (a.phase + dist / (stride * (o.s || 1))) % 1;

  const facing = o.facing < 0 ? -1 : 1;
  if (first) { a.facing = facing; a.was = facing; }
  else if (facing !== a.facing) { a.was = a.facing; a.facing = facing; a.turn = 0; }
  a.turn = Math.min(1, a.turn + dt / 0.16);

  const emote = o.emote || '';
  const seq = o.seq || 0;
  if (emote !== a.emote || seq !== a.seq) {
    if (a.last) { a.from = a.last; a.mix = 0; }
    a.emote = emote;
    a.seq = seq;
    a.since = t - (o.from || 0);
  }
  a.mix = Math.min(1, a.mix + dt / 0.14);

  const snowed = o.snowed || 0;
  if (!first && snowed > a.snowed + 0.05) a.hitAt = t;
  a.snowed = snowed;
  a.aim = o.aim || 0;
  a.dir = o.dir || 0;
  a.dizzy = !!o.dizzy;
  a.calm = !!o.calm;
  return a;
}

// A frozen moment, for portraits and anything drawn without a running state.
export function still(o, t) {
  const a = createAnim();
  const emote = o.emote || '';
  Object.assign(a, { t, emote, since: t - (emote === 'throw' ? 0.2 : 1), moving: !!o.moving, w: o.moving ? 1 : 0, phase: (t * 1.45) % 1, speed: o.moving ? 220 : 0 });
  return a;
}

export function poseOf(a, t, seed = 0, cold = false) {
  const clock = t + seed;
  let p = fresh();
  idle(p, clock);
  if (a.w > 0) {
    const q = { ...p };
    const run = clamp01((a.speed - 130) / 160);
    (a.gait === 'skate' ? skate : walk)(q, a.phase, run);
    p = { ...mix(p, q, a.w), mouth: q.mouth };
  }

  const e = Math.max(0, t - a.since);
  const emote = EMOTES[a.emote];
  if (emote) {
    if (a.w > 0.5) {
      // Legs carry on; the top half joins in.
      const q = { ...p };
      emote(q, e, a.dir);
      for (const key of UPPER) p[key] = q[key];
      p.eyes = q.eyes; p.mouth = q.mouth; p.front = q.front; p.ball = q.ball;
    } else emote(p, e, a.dir);
  } else if (a.live && !a.calm && a.w === 0 && t - a.stopAt > 1.5 && !a.aim) {
    const f = fidgetAt(t, seed, cold);
    if (f) FIDGETS[f.name](p, f.e, f.len);
  }

  if (a.aim > 0 && !emote) {
    // Drawing back to throw, further the harder the pull.
    const q = { ...p };
    EMOTES.throw(q, 0.16);
    p = { ...mix(p, q, ease(a.aim * 1.3)), eyes: '', mouth: '', front: '', ball: false };
    p.rot += Math.sin(clock * 30) * 0.012 * a.aim;
  }

  // A soft bounce on pulling up.
  const stopped = t - a.stopAt;
  if (a.w < 1 && stopped >= 0 && stopped < 0.5 && !a.moving) {
    const wobble = Math.exp(-stopped * 8) * Math.sin(stopped * 22) * 0.1;
    p.sy *= 1 - wobble;
    p.sx *= 1 + wobble * 0.7;
    p.rot += wobble * 0.6;
  }

  const hit = t - a.hitAt;
  if (hit >= 0 && hit < HIT_SECS) flinch(p, hit);

  if (a.from && a.mix < 1) p = mix(a.from, p, ease(a.mix));

  if (a.turn < 1) {
    // Turning round like a paper cut-out.
    const k = Math.cos(a.turn * PI);
    const flip = a.facing === a.was ? 1 : (k > 0 ? -1 : 1) * Math.max(0.46, Math.abs(k));
    p.spin *= flip;
    p.air -= arc(a.turn) * 5;
  }
  if (a.live && !a.calm && cold && a.w === 0 && !emote) {
    const puff = (clock % 3.1) / 0.9;
    p.breath = puff < 1 ? puff : 0;
  }
  p.dizzy = a.dizzy;
  a.last = { ...p, spin: 1 };
  return p;
}

/* ── Pals trail along behind rather than sticking to a heel ──────────── */
export function createPal() {
  return { t: null, x: 0, y: 0, facing: 1, w: 0, phase: 0, happy: false };
}

export function follow(pal, tx, ty, s, facing, t, happy) {
  if (pal.t === null || Math.hypot(tx - pal.x, ty - pal.y) > 260) { pal.x = tx; pal.y = ty; pal.facing = facing; }
  const dt = pal.t === null ? 0 : clamp(t - pal.t, 0, 0.1);
  pal.t = t;
  const k = 1 - Math.exp(-dt * 7);
  const dx = (tx - pal.x) * k, dy = (ty - pal.y) * k;
  pal.x += dx; pal.y += dy;
  const moving = dt > 0 && Math.hypot(dx, dy) / dt > 16;
  pal.w = clamp01(pal.w + (moving ? dt : -dt) / 0.15);
  if (moving) pal.phase = (pal.phase + Math.hypot(dx, dy) / (52 * s)) % 1;
  if (dt > 0 && Math.abs(dx) / dt > 45) pal.facing = dx < 0 ? -1 : 1;
  else if (!moving) pal.facing = facing;
  pal.happy = happy && !moving;
  return pal;
}
