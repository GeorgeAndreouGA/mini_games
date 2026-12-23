// Key poses. Anything a pose leaves out comes from the fighter's own stance.
import { moveOf } from '../sim/moves.js';
import { LOOKS } from './looks.js';

const CROUCH = { l: 20, h: -12, a: [46, 108], b: [52, 104], c: [88, 128], d: [14, 118] };
const DOWN = { l: 0, h: -6, a: [66, 34], b: [112, 24], c: [18, 34], d: [-12, 44], rot: 90 };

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

const lerp = (a, b, t) => a + (b - a) * t;
export function blend(from, to, t) {
  if (t <= 0) return from;
  if (t >= 1) return to;
  const out = {};
  for (const k in { ...from, ...to }) {
    const a = from[k], b = to[k];
    if (Array.isArray(a)) out[k] = [lerp(a[0], (b || a)[0], t), lerp(a[1], (b || a)[1], t)];
    else if (k === 'air') out[k] = t > 0.5 ? !!b : !!a;
    else out[k] = lerp(a === undefined ? (k === 'y' ? b : 0) : a, b === undefined ? (k === 'y' ? a : 0) : b, t);
  }
  return out;
}
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const q = (t, n) => Math.round(Math.max(0, Math.min(1, t)) * n) / n;

export function stanceOf(char) { return { w: 0, x: 0, ...LOOKS[char].stance }; }

// The picture for a fighter right now: a cache key and how to build its pose.
export function frameFor(f) {
  const char = f.char;
  const stance = stanceOf(char);
  const P = (o) => ({ ...stance, ...o });
  const t = f.t;
  switch (f.st) {
    case 'idle': {
      const i = Math.floor(t / 9) % 6;
      return [`idle${i}`, () => breathe(stance, i / 6), i];
    }
    case 'walkf': case 'walkb': {
      let i = Math.floor(t / 5) % 8;
      if (f.st === 'walkb') i = 7 - i;
      return [`walk${i}`, () => walk(stance, i / 8), i];
    }
    case 'crouch': {
      const k = q(t / 5, 3);
      return [`crouch${k}`, () => blend(stance, P(CROUCH), k), 0];
    }
    case 'jumpstart': case 'land': {
      return ['squat', () => P({ l: 16, h: -8, c: [48, 74], d: [-6, 62], a: [30, 96] }), 0];
    }
    case 'jump': {
      const v = f.vy > 260 ? 'up' : f.vy < -260 ? 'fall' : 'top';
      const poses = {
        up: { air: true, y: 58, l: 6, c: [56, 96], d: [2, 46], a: [110, 56], b: [40, 90] },
        top: { air: true, y: 62, l: 8, c: [78, 122], d: [28, 110], a: [70, 90], b: [30, 100] },
        fall: { air: true, y: 56, l: 2, c: [32, 42], d: [-14, 44], a: [120, 30], b: [80, 50] }
      };
      return [`jump-${v}`, () => P(poses[v]), 1];
    }
    case 'dashf': return ['dashf', () => P({ l: 32, h: -20, c: [58, 46], d: [-34, 22], a: [20, 100], b: [-50, 60] }), 2];
    case 'dashb': return ['dashb', () => P({ l: -12, h: 6, c: [6, 26], d: [-44, 56], a: [62, 80], b: [54, 70] }), 3];
    case 'block': return ['block', () => P({ l: -6, h: 8, a: [74, 112], b: [60, 124], c: [28, 32], d: [-26, 24] }), 0];
    case 'cblock': return ['cblock', () => P({ ...CROUCH, l: 8, h: 6, a: [84, 112], b: [70, 122] }), 0];
    case 'blockstun': {
      const k = q(t / 8, 3);
      const low = f.jx === 1;
      return [`bstun${low ? 'c' : ''}${k}`, () => P(low ? { ...CROUCH, l: 8 - 14 * (1 - k), a: [84, 112], b: [70, 122] } : { l: -6 - 14 * (1 - k), h: 8, a: [74, 112], b: [60, 124], c: [28, 32], d: [-26, 24] }), 0];
    }
    case 'hitstun': {
      const k = q(Math.min(1, f.stun / 12), 4);
      const low = f.jx === 1;
      const hurt = low
        ? P({ ...CROUCH, l: -8, h: -22, a: [-10, 50], b: [34, 50] })
        : P(f.stun % 2 === 0 && t < 4 ? { l: -30, h: -30, a: [-24, 46], b: [30, 56], c: [8, 22], d: [-34, 34] } : { l: -22, h: -22, a: [-14, 46], b: [34, 56], c: [12, 22], d: [-32, 32] });
      const jolt = !low && f.stun % 2 === 0 && t < 4 ? 'j' : '';
      return [`hit${low ? 'c' : ''}${jolt}${k}`, () => blend(low ? P(CROUCH) : stance, hurt, Math.max(0.25, k)), 0];
    }
    case 'airhit': case 'thrown': {
      const i = Math.min(8, Math.floor(t / 3));
      return [`airhit${i}`, () => P({ air: true, y: 46 - i * 2, rot: 16 + i * 9, l: -8, h: -20, a: [118, 30], b: [64, 46], c: [52, 46], d: [8, 30] }), 0];
    }
    case 'down': case 'collapsed': {
      const k = q(t / 6, 2);
      return [`down${k}`, () => blend(P({ ...DOWN, rot: 78, c: [44, 50] }), P(DOWN), k), 0];
    }
    case 'getup': {
      const i = Math.min(7, Math.floor(t / 3));
      return [`getup${i}`, () => {
        if (i < 3) return blend(P(DOWN), P({ ...CROUCH, rot: 24 }), i / 3);
        return blend(P({ ...CROUCH, rot: 0 }), stance, (i - 3) / 4);
      }, 0];
    }
    case 'dizzy': {
      const i = Math.floor(t / 9) % 8;
      const s = Math.sin((i / 8) * Math.PI * 2);
      return [`dizzy${i}`, () => P({ l: 10 + s * 11, h: 24 + s * 8, a: [8 + s * 10, 14], b: [-8 + s * 6, 18], c: [18, 26], d: [-20, 24], w: 0 }), i];
    }
    case 'thrower': {
      const k = q((t - 14) / 12, 4);
      return [`thrower${k}`, () => blend(P({ l: -12, a: [146, 30], b: [134, 40], c: [28, 26], d: [-28, 20] }), P({ l: 42, a: [50, 16], b: [62, 18], c: [58, 62], d: [-30, 44] }), k), 0];
    }
    case 'win': {
      const k = q(t / 24, 8);
      const i = k >= 1 ? Math.floor(t / 11) % 6 : 0;
      return [`win${k}-${i}`, () => breathe(blend(stance, P(LOOKS[char].win), smooth(k)), i / 6), i];
    }
    case 'rite': {
      const k = q(t / 30, 8);
      const i = k >= 1 ? Math.floor(t / 7) % 4 : 0;
      return [`rite${k}-${i}`, () => breathe(blend(stance, P(ATTACKS.summon.strike), smooth(k)), i / 4), i];
    }
    case 'attack': return attackFrameFor(f, stance);
    default: return ['idle0', () => stance, 0];
  }
}

function attackFrameFor(f, stance) {
  const mv = moveOf(f.char, f.mv);
  const A = ATTACKS[mv.anim] || ATTACKS.jab;
  const base = { ...stance, ...(A.base || {}) };
  const wind = { ...base, ...A.wind }, strike = { ...base, ...A.strike };
  const rest = mv.air ? { ...stance, air: true, y: 58, c: [44, 70], d: [0, 50] } : A.base && A.base.air ? base : A.base ? base : stance;
  const t = f.t;
  const id = f.mv;
  if (t < mv.s) {
    const k = q(t / mv.s, Math.min(8, Math.ceil(mv.s / 2)));
    return [`${id}:s${k}`, () => (k < 0.7 ? blend(rest, wind, smooth(k / 0.7)) : blend(wind, strike, (k - 0.7) / 0.3)), k * 6];
  }
  if (t < mv.s + mv.a) {
    if (A.cycle) {
      const i = Math.floor((t - mv.s) / (mv.anim === 'spin' ? 3 : 5)) % A.cycle.length;
      return [`${id}:c${i}`, () => ({ ...base, ...A.cycle[i] }), i];
    }
    const wob = Math.floor((t - mv.s) / 6) % 2;
    return [`${id}:a${wob}`, () => strike, wob];
  }
  const k = q((t - mv.s - mv.a) / Math.max(1, mv.r), 6);
  return [`${id}:r${k}`, () => (k < 0.4 ? strike : blend(strike, rest, smooth((k - 0.4) / 0.6))), 0];
}

export function breathe(pose, phase) {
  const s = Math.sin(phase * Math.PI * 2);
  return {
    ...pose,
    l: pose.l + s * 1.6,
    a: [pose.a[0] + s * 3, pose.a[1] - s * 4],
    b: [pose.b[0] - s * 3, pose.b[1] + s * 3],
    c: [pose.c[0] + s * 1.2, pose.c[1] + s * 3],
    d: [pose.d[0] - s * 1.2, pose.d[1] + s * 3]
  };
}

function walk(stance, phase) {
  const a = phase * Math.PI * 2;
  const step = (p) => [Math.sin(p) * 27 + 3, 14 + Math.max(0, Math.cos(p)) * 46];
  return {
    ...stance,
    c: step(a), d: step(a + Math.PI),
    l: stance.l + Math.sin(a * 2) * 1.5,
    a: [stance.a[0] - Math.sin(a) * 7, stance.a[1]],
    b: [stance.b[0] + Math.sin(a) * 7, stance.b[1]]
  };
}
