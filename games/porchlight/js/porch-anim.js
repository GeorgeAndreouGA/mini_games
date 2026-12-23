// How everyone moves: one short loop per activity, posed on a little skeleton
// with knees and elbows. Pure maths, no DOM, so scripts/check-story.mjs can
// check that every action has a move. porch-art.js does the drawing.
//
// Coordinates are sprite pixels as [right, up, forward] of the character.
// Hands are given relative to the hips and lean with the body; feet stand on
// the floor. Timing and shape of the walk, sit, pick-up, cheer, throw and chop
// loops follow Kay Lousberg's CC0 KayKit character animations.

export const BONE = { upper: 6.4, fore: 6.4, thigh: 6.15, shin: 6.15 };
export const SHOULDER = [7.6, 13, 0];
export const HIP_W = 4;
export const HEAD_UP = 26;

/* ── helpers ─────────────────────────────────────────────────────────── */
const TAU = Math.PI * 2;
const sin = Math.sin, cos = Math.cos;
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const ease = v => { v = clamp01(v); return v * v * (3 - 2 * v); };
const cyc = (t, secs) => ((t / secs) % 1 + 1) % 1;
const mix = (a, b, k) => Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * k) : a + (b - a) * k;

/* Keyframes: [[when 0..1, value], ...], eased between neighbours. */
function track(u, keys) {
  if (u <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [at, v] = keys[i];
    if (u <= at) {
      const [a0, v0] = keys[i - 1];
      return mix(v0, v, ease((u - a0) / (at - a0 || 1)));
    }
  }
  return keys[keys.length - 1][1];
}

const rest = () => ({
  hip: 13, hipF: 0, hipR: 0, lean: 0, roll: 0, twist: 0, lift: 0,
  handL: [-11, 2.2, 0.5], handR: [11, 2.2, 0.5],
  footL: [-4.5, 0, 0], footR: [4.5, 0, 0],
  nod: 0, look: 0, tilt: 0,
  face: null, props: [], sit: false, water: false, turn: false, lying: false
});

const breathe = (s, t) => {
  const b = sin(t * 2.2);
  s.hip += b * 0.3;
  s.handL[1] += b * 0.3;
  s.handR[1] += b * 0.3;
};

/* Perched on a seat: thighs out, shins down, hands in the lap. */
function seatPose(s) {
  s.sit = true;
  s.hip = 12;
  s.hipF = -2;
  s.footL = [-4.5, 4.5, 4.5];
  s.footR = [4.5, 4.5, 4.5];
  s.handL = [-5, 3, 6];
  s.handR = [5, 3, 6];
}

/* Down on the haunches, for anything on the ground. */
function crouch(s, deep = 1) {
  s.hip = 13 - 6 * deep;
  s.hipF = -3 * deep;
  s.lean = 0.52 * deep;
  s.footL = [-5, 0, 2.5];
  s.footR = [5, 0, -2];
}

/* ── the moves ───────────────────────────────────────────────────────── */
const MOVES = {
  idle(s, t, p, o) {
    breathe(s, t);
    if (!o.fidget) return;
    // Every so often a neighbour does something small with themselves.
    const beat = t / 7;
    const u = cyc(t, 7) * 3.5;
    if (u > 1) return;
    const k = sin(u * Math.PI);
    const which = Math.floor(beat) % 3;
    if (which === 0) s.look = sin(u * TAU) * 3;
    else if (which === 1) {
      s.handL = mix(s.handL, [-14, 25, 0], k);
      s.handR = mix(s.handR, [14, 25, 0], k);
      s.lean = -0.14 * k;
      if (k > 0.6) s.face = 'closed';
    } else {
      s.hipR = k * 1.8;
      s.handL = mix(s.handL, [-8, 4, -1], k);
      s.tilt = 0.1 * k;
    }
  },

  walk(s, t, p, o) {
    const pace = o.pace === undefined ? 1 : o.pace;
    const u = cyc(t, pace > 0.8 ? 0.5 : 0.72);
    const stride = 3.6 + 1.8 * pace;
    const foot = (side, k) => {
      // Half the loop planted and sliding back, half lifted and swinging on.
      if (k < 0.5) return [side * 4.2, 0, stride * (1 - k * 4)];
      const w = (k - 0.5) * 2;
      return [side * 4.2, sin(w * Math.PI) * (2.4 + 2.2 * pace), -stride * cos(w * Math.PI)];
    };
    s.footL = foot(-1, u);
    s.footR = foot(1, (u + 0.5) % 1);
    s.hip = 12.3 + Math.abs(sin(u * TAU)) * 1.3;
    s.lean = 0.05 + 0.08 * pace;
    const arm = cos(u * TAU) * (3 + 3 * pace);
    s.handL = [-10, 3 + Math.max(0, -arm) * 0.35, -arm];
    s.handR = [10, 3 + Math.max(0, arm) * 0.35, arm];
    s.twist = cos(u * TAU) * 0.1;
  },

  talk(s, t) {
    breathe(s, t);
    const u = cyc(t, 3.2);
    if (u < 0.58) {
      const k = cyc(t, 0.9);
      s.handR = track(k, [[0, [9, 8, 6]], [0.4, [11, 13, 7]], [0.7, [7, 11, 9]], [1, [9, 8, 6]]]);
      s.handL = u > 0.3 ? [-9, 9, 7] : [-10, 3, 2];
      s.nod = sin(t * 7) * 0.8;
      s.face = sin(t * 13) > 0 ? 'talk' : null;
    } else {
      s.handR = [10, 4, 3];
      s.nod = Math.max(0, sin(t * 6)) * 1.2;
    }
  },

  listen(s, t) {
    breathe(s, t);
    const u = cyc(t, 3.2);
    if (u < 0.58) {
      s.handL = [-3, 5, 7];
      s.handR = [3, 5, 7];
      s.nod = Math.max(0, sin(t * 4.5)) * 2;
      s.tilt = 0.08;
    } else {
      s.handR = [10, 12 + sin(t * 8), 7];
      s.handL = [-9, 7, 5];
      s.face = sin(t * 13) > 0 ? 'talk' : null;
    }
  },

  joke(s, t) {
    const u = cyc(t, 2.4);
    if (u < 0.55) {
      const k = ease(u / 0.2);
      s.handL = mix(s.handL, [-18, 14 + sin(t * 9) * 3, 3], k);
      s.handR = mix(s.handR, [18, 14 + cos(t * 9) * 3, 3], k);
      s.face = sin(t * 13) > 0 ? 'talk' : null;
      s.tilt = sin(t * 3) * 0.12;
    } else {
      MOVES.laugh(s, t);
    }
  },

  hearJoke(s, t) {
    if (cyc(t, 2.4) < 0.55) MOVES.listen(s, t * 0.01);
    else MOVES.laugh(s, t);
  },

  laugh(s, t) {
    const shake = Math.abs(sin(t * 11));
    s.lean = -0.16 + shake * 0.05;
    s.hip = 12.2 + shake * 0.9;
    s.handR = [3, 4 + shake, 8];
    s.handL = [-13, 6 + shake, 3];
    s.tilt = sin(t * 3) * 0.12;
    s.face = 'laugh';
    s.turn = true;
  },

  offer(s, t) {
    s.turn = false;
    const k = ease(cyc(t, 2) * 3);
    s.lean = 0.14 * k;
    s.handL = mix(s.handL, [-3.5, 8, 11], k);
    s.handR = mix(s.handR, [3.5, 8, 11], k);
    s.nod = sin(t * 5) * 0.8;
    s.props.push({ k: 'gift', at: 'both', layer: 'R' });
  },

  receive(s, t) {
    breathe(s, t);
    const u = cyc(t, 2);
    if (u < 0.55) {
      s.handL = [-3.5, 7, 10];
      s.handR = [3.5, 7, 10];
      s.nod = 1;
    } else {
      s.handL = [-3, 15, 8];
      s.handR = [3, 15, 8];
      s.lift = sin((u - 0.55) / 0.45 * Math.PI) * 3;
      s.face = 'laugh';
    }
  },

  handshake(s, t) {
    s.lean = 0.12;
    s.handR = [3, 7 + sin(t * 9) * 1.8, 12];
    s.nod = 1 + sin(t * 4);
    s.props.push({ k: 'letter', at: 'L' });
    s.handL = [-7, 7, 7];
  },

  dance(s, t, p, o) {
    const style = (Math.floor(t / 2.4) + (o.seed || 0)) % 3;
    const b = sin(t * TAU * 1.1), c = cos(t * TAU * 1.1);
    s.turn = true;
    s.face = style === 2 ? 'laugh' : null;
    if (style === 0) {
      // Arms overhead, swaying, stepping side to side.
      s.hipR = b * 3;
      s.roll = -b * 0.14;
      s.hip = 12 + Math.abs(c) * 1.6;
      s.handL = [-14 + b * 6, 26, 0];
      s.handR = [14 + b * 6, 26, 0];
      s.footL = [-6, Math.max(0, b) * 3, 0];
      s.footR = [6, Math.max(0, -b) * 3, 0];
    } else if (style === 1) {
      // Point to the sky, then across to the floor.
      const up = b > 0;
      s.hipR = up ? 2 : -2;
      s.twist = up ? 0.35 : -0.2;
      s.handR = up ? [18, 25, 0] : [-4, 3, 9];
      s.handL = [-11, 6, -1];
      s.hip = 11.6 + Math.abs(c) * 1.8;
      s.footL = [-7, 0, 1];
      s.footR = [7, 0, -1];
      s.tilt = up ? 0.12 : -0.12;
    } else {
      // A bouncing shimmy.
      s.lift = Math.abs(b) * 5;
      s.hip = 11 + Math.abs(b) * 2;
      s.handL = [-17, 12 + c * 6, 3 + c * 3];
      s.handR = [17, 12 - c * 6, 3 - c * 3];
      s.footL = [-5, Math.abs(b) * 4, -1.5];
      s.footR = [5, Math.abs(b) * 4, 1.5];
      s.twist = c * 0.25;
    }
  },

  wave(s, t) {
    breathe(s, t);
    s.turn = true;
    s.handR = [17 + sin(t * 11) * 4, 25, 0];
    s.roll = -0.06;
    s.tilt = 0.1;
    s.face = 'laugh';
  },

  cheer(s, t) {
    const u = cyc(t, 0.8);
    const hop = track(u, [[0, 0], [0.2, -2], [0.55, 6], [0.85, 0], [1, 0]]);
    s.turn = true;
    s.lift = Math.max(0, hop);
    s.hip = 13 + Math.min(0, hop);
    s.lean = -0.1;
    s.handL = [-16, 25 + sin(t * 9) * 2, 0];
    s.handR = [16, 25 - sin(t * 9) * 2, 0];
    s.face = 'laugh';
  },

  love(s, t) {
    breathe(s, t);
    s.turn = true;
    const u = cyc(t, 2);
    s.handR = track(u, [[0, [11, 3, 1]], [0.25, [2, 17, 9]], [0.4, [2, 17, 9]], [0.65, [9, 17, 13]], [1, [11, 3, 1]]]);
    s.handL = [-4, 7, 7];
    s.tilt = 0.12;
    s.face = u < 0.45 ? 'closed' : 'laugh';
    if (u > 0.45) s.props.push({ k: 'heart', at: 'R', rise: (u - 0.45) / 0.55 });
  },

  stretch(s, t) {
    breathe(s, t);
    const k = ease(Math.abs(sin(t * 1.1)));
    s.turn = true;
    s.handL = mix(s.handL, [-13, 27, -1], k);
    s.handR = mix(s.handR, [13, 27, -1], k);
    s.lean = -0.18 * k;
    if (k > 0.6) s.face = 'closed';
  },

  /* ── kitchen ── */
  stir(s, t) {
    s.lean = 0.12;
    const a = t * TAU * 1.1;
    s.handL = [-6, 9, 10];
    s.handR = [3 + cos(a) * 2.8, 11 + sin(a) * 0.8, 10 + sin(a) * 2.4];
    s.hipR = sin(a) * 0.6;
    s.nod = 1.5;
    s.props.push({ k: 'pan', at: 'L' }, { k: 'spoon', at: 'R' });
  },

  bite(s, t) {
    breathe(s, t);
    s.turn = true;
    const u = cyc(t, 1.3);
    s.handR = track(u, [[0, [6, 7, 9]], [0.35, [2, 17.5, 8]], [0.55, [2, 17.5, 8]], [1, [6, 7, 9]]]);
    s.handL = [-8, 4, 3];
    s.nod = u > 0.3 && u < 0.6 ? 1.5 : 0;
    s.face = u > 0.45 ? (sin(t * 16) > 0 ? 'chew' : null) : u > 0.25 ? 'talk' : null;
    s.props.push({ k: 'cookie', at: 'R' });
  },

  spoon(s, t) {
    breathe(s, t);
    s.turn = true;
    s.lean = 0.1;
    const u = cyc(t, 1.4);
    s.handL = [-5, 8, 9];
    s.handR = track(u, [[0, [-2, 9, 10]], [0.15, [-1, 8, 10]], [0.45, [1.5, 17, 8]], [0.6, [1.5, 17, 8]], [1, [-2, 9, 10]]]);
    s.nod = u > 0.4 && u < 0.65 ? 2 : 0.5;
    s.face = u > 0.6 ? (sin(t * 16) > 0 ? 'chew' : 'closed') : u > 0.4 ? 'talk' : null;
    s.props.push({ k: 'bowl', at: 'L' }, { k: 'spoon', at: 'R' });
  },

  sip(s, t) {
    breathe(s, t);
    s.turn = true;
    const u = cyc(t, 1.8);
    s.handR = track(u, [[0, [6, 7, 9]], [0.3, [2.5, 16.5, 8]], [0.55, [2.5, 18, 7.5]], [0.75, [6, 7, 9]], [1, [6, 7, 9]]]);
    s.handL = u > 0.75 ? [-4, 8, 8] : [-9, 3, 1];
    const drinking = u > 0.3 && u < 0.6;
    s.lean = drinking ? -0.1 : 0;
    s.face = drinking || u > 0.78 ? 'closed' : null;
    s.props.push({ k: 'mug', at: 'R' });
  },

  grill(s, t) {
    const u = cyc(t, 1.6);
    s.lean = 0.14;
    s.handR = track(u, [[0, [4, 9, 11]], [0.3, [4, 9, 11]], [0.45, [5, 16, 9]], [0.62, [3, 9, 11]], [1, [4, 9, 11]]]);
    s.handL = [-9, 3, -2];
    s.nod = 1;
    s.props.push({ k: 'tongs', at: 'R', toss: u > 0.32 && u < 0.62 ? sin((u - 0.32) / 0.3 * Math.PI) : 0 });
  },

  /* ── washing ── */
  wash(s, t) {
    s.lean = 0.42;
    s.hip = 12;
    const u = cyc(t, 1.5);
    const low = [-3.5, 7, 11], face = [-3.5, 18, 6];
    const k = track(u, [[0, 0], [0.3, 1], [0.75, 1], [1, 0]]);
    const rub = u > 0.3 && u < 0.75 ? sin(t * 18) * 1.3 : 0;
    s.handL = mix(low, face, k);
    s.handL[1] += rub;
    s.handR = [-s.handL[0], s.handL[1], s.handL[2]];
    if (k > 0.8) s.face = 'closed';
    s.props.push({ k: 'drops', at: 'body', n: k > 0.7 ? 5 : 2 });
  },

  scrub(s, t) {
    s.turn = true;
    const a = sin(t * 11);
    s.handL = [-12 + a * 2.5, 25 + cos(t * 11) * 2, 2];
    s.handR = [12 + a * 2.5, 25 - cos(t * 11) * 2, 2];
    s.hipR = sin(t * 3) * 1.5;
    s.roll = sin(t * 3) * 0.08;
    s.face = 'closed';
    s.props.push({ k: 'foam', at: 'head' });
  },

  bathe(s, t) {
    seatPose(s);
    s.hip = 14;
    const u = cyc(t, 4);
    if (u < 0.6) {
      // Soap along one arm.
      const k = (sin(t * 6) + 1) / 2;
      s.handL = [-11, 8, 9];
      s.handR = mix([-9, 9, 9], [-3, 12, 6], k);
      s.props.push({ k: 'sponge', at: 'R' });
    } else {
      const k = sin(t * 10);
      s.handL = [-11, 10 + k * 4, 8];
      s.handR = [11, 10 - k * 4, 8];
      s.face = 'laugh';
      s.props.push({ k: 'drops', at: 'body', n: 5 });
    }
    s.tilt = sin(t * 1.5) * 0.1;
  },

  soak(s, t) {
    seatPose(s);
    s.hip = 11 + sin(t * 1.4) * 0.6;
    s.lean = -0.2;
    s.handL = [-14, 12, -1];
    s.handR = [14, 12, -1];
    s.face = 'closed';
    s.tilt = 0.14 + sin(t * 0.7) * 0.05;
  },

  /* ── sitting down ── */
  sit(s, t) {
    seatPose(s);
    breathe(s, t);
  },

  relax(s, t) {
    seatPose(s);
    s.lean = -0.22;
    s.handL = [-12, 23, -3];
    s.handR = [12, 23, -3];
    s.footR = [4.5, 7 + sin(t * 2.5) * 0.7, 8];
    s.face = cyc(t, 5) > 0.45 ? 'closed' : null;
    s.tilt = 0.1;
    breathe(s, t);
  },

  tv(s, t) {
    seatPose(s);
    breathe(s, t);
    const u = cyc(t, 4.5);
    s.handR = [6, 6, 9];
    s.handL = [-5, 4, 6];
    s.props.push({ k: 'remote', at: 'R' });
    if (u > 0.68) {
      s.face = 'laugh';
      s.lean = -0.12;
      s.hip += Math.abs(sin(t * 11)) * 0.8;
    } else {
      s.lean = 0.08;
      s.look = sin(t * 1.3);
    }
  },

  game(s, t) {
    seatPose(s);
    s.lean = 0.2;
    s.roll = sin(t * 2.3) * 0.16;
    s.handL = [-2.8 + sin(t * 17) * 0.5, 8 + cos(t * 13) * 0.5, 9.5];
    s.handR = [2.8, 8 + Math.abs(sin(t * 15)) * 0.9, 9.5];
    s.tilt = s.roll * 0.8;
    const u = cyc(t, 3.7);
    if (u > 0.82) {
      s.handL = [-15, 24, 1];
      s.handR = [15, 24, 1];
      s.face = 'laugh';
    } else {
      s.face = u > 0.55 ? 'talk' : null;
      s.props.push({ k: 'pad', at: 'both', layer: 'R' });
    }
  },

  marshmallow(s, t) {
    crouch(s, 0.9);
    s.lean = 0.25;
    const u = cyc(t, 3.4);
    s.handL = [-7, 4, 6];
    if (u < 0.68) {
      s.handR = [4, 8 + sin(t * 2) * 0.6, 11];
      s.props.push({ k: 'stick', at: 'R', toast: u / 0.68 });
    } else {
      s.handR = track(u, [[0.68, [4, 8, 11]], [0.8, [2, 19, 7]], [0.92, [2, 19, 7]], [1, [4, 8, 11]]]);
      s.face = u > 0.84 ? (sin(t * 16) > 0 ? 'chew' : 'closed') : 'talk';
      s.props.push({ k: 'cookie', at: 'R', white: true });
    }
  },

  swingSit(s, t) {
    seatPose(s);
    // In time with the seat, which swings toward the lower left.
    const v = sin(t * 5);
    s.faceAs = 'sw';
    s.lean = -v * 0.3;
    s.handL = [-8.5, 15, 1];
    s.handR = [8.5, 15, 1];
    const out = (v + 1) / 2;
    s.footL = mix([-4.5, 2, -1], [-4.5, 9, 10], out);
    s.footR = mix([4.5, 2, -1], [4.5, 9, 10], out);
    s.face = out > 0.7 ? 'laugh' : null;
  },

  /* ── indoors ── */
  read(s, t) {
    breathe(s, t);
    s.turn = true;
    const u = cyc(t, 2.6);
    s.handL = [-4.5, 9, 10];
    s.handR = u > 0.8 ? track(u, [[0.8, [4.5, 9, 10]], [0.9, [0, 13, 11]], [1, [4.5, 9, 10]]]) : [4.5, 9, 10];
    s.nod = 2.4;
    s.look = u < 0.8 ? -1.5 + u * 3.6 : 1.4;
    s.props.push({ k: 'book', at: 'both', layer: 'R', flip: u > 0.8 ? (u - 0.8) / 0.2 : 0 });
  },

  mirror(s, t) {
    breathe(s, t);
    const u = cyc(t, 4);
    if (u < 0.5) {
      MOVES.talk(s, cyc(t, 1.7) * 1.7);
      s.tilt = sin(t * 2) * 0.1;
    } else {
      // Fixing the hair, then a winning smile.
      s.handR = u < 0.8 ? [12 + sin(t * 9) * 2, 26, 1] : [11, 14, 8];
      s.handL = [-9, 4, -1];
      s.hipR = 1.5;
      s.tilt = -0.14;
      s.face = u > 0.8 ? 'laugh' : null;
    }
  },

  type(s, t) {
    s.lean = 0.16;
    s.nod = 1.6;
    const u = cyc(t, 3.5);
    s.handL = [-4.5, 9 + Math.max(0, sin(t * 19)) * 1.6, 10.5];
    s.handR = [4.5, 9 + Math.max(0, cos(t * 23)) * 1.6, 10.5];
    if (u > 0.78) {
      // Sits back to think about it.
      s.lean = -0.06;
      s.handR = [2.5, 17, 7];
      s.nod = -1;
    }
  },

  videocall(s, t) {
    breathe(s, t);
    const u = cyc(t, 3);
    if (u < 0.3) {
      s.handR = [17 + sin(t * 12) * 4, 22, 1];
      s.face = 'laugh';
    } else {
      s.handR = [8, 9 + sin(t * 6) * 2, 9];
      s.face = u < 0.65 ? (sin(t * 13) > 0 ? 'talk' : null) : null;
      s.nod = u > 0.65 ? Math.max(0, sin(t * 6)) * 1.6 : 0;
    }
    s.handL = [-9, 4, 2];
  },

  radio(s, t) {
    breathe(s, t);
    s.turn = true;
    const talking = cyc(t, 2.6) < 0.62;
    s.handR = [3, 16, 9];
    s.handL = talking ? [-11, 9 + sin(t * 7) * 2, 6] : [-6, 17, 1];
    s.face = talking ? (sin(t * 13) > 0 ? 'talk' : null) : null;
    s.tilt = talking ? 0.06 : -0.14;
    s.props.push({ k: 'mic', at: 'R' });
  },

  browse(s, t) {
    breathe(s, t);
    const u = cyc(t, 3);
    s.handL = [-8, 3, -1];
    if (u < 0.55) {
      s.handR = [2.5, 17, 8];
      s.tilt = 0.14;
      s.look = sin(t * 2.2) * 2;
    } else {
      s.handR = [8, 14 + sin(t * 8) * 0.8, 13];
      s.lean = 0.1;
      s.face = 'talk';
    }
  },

  trade(s, t) {
    const u = cyc(t, 1.5);
    s.handL = [-6, 6, 8];
    s.handR = track(u, [[0, [-4, 8, 8]], [0.4, [4, 10, 13]], [0.65, [4, 10, 13]], [1, [-4, 8, 8]]]);
    s.lean = u > 0.3 && u < 0.7 ? 0.14 : 0.03;
    s.nod = u > 0.45 && u < 0.7 ? 1.6 : 0;
    s.props.push({ k: 'bag', at: 'L' }, { k: 'coin', at: 'R', spin: t * 8 });
  },

  unpack(s, t) {
    const u = cyc(t, 1.6);
    const k = track(u, [[0, 1], [0.3, 1], [0.55, 0], [0.85, 0], [1, 1]]);
    crouch(s, 0.3 + 0.6 * k);
    s.handL = mix([-4.5, 14, 9], [-4, 2, 11], k);
    s.handR = [-s.handL[0], s.handL[1], s.handL[2]];
    if (u > 0.3) s.props.push({ k: 'thing', at: 'both', layer: 'R', which: Math.floor(t / 1.6) % 3 });
    if (k < 0.2) s.face = 'laugh';
  },

  mail(s, t) {
    breathe(s, t);
    s.turn = true;
    const u = cyc(t, 2);
    if (u < 0.3) {
      s.handL = [-4, 8, 10];
      s.handR = [2 + u * 16, 9, 10];
    } else {
      s.handL = [-3.5, 11, 10];
      s.handR = [3.5, 11, 10];
      s.nod = 2;
      if (u > 0.72) { s.face = 'laugh'; s.nod = 0; }
    }
    s.props.push({ k: 'letter', at: 'both', layer: 'R' });
  },

  watch(s, t) {
    breathe(s, t);
    const u = cyc(t, 5);
    s.lean = 0.3;
    s.handL = [-3, 2, -7];
    s.handR = [3, 2, -7];
    s.tilt = sin(t * 1.2) * 0.16;
    s.look = sin(t * 0.9) * 2.5;
    if (u > 0.75) s.handR = [5, 13 + Math.abs(sin(t * 12)) * 0.6, 12];
  },

  paint(s, t) {
    breathe(s, t);
    const u = cyc(t, 4);
    s.handL = [-8, 8, 7];
    s.props.push({ k: 'palette', at: 'L' });
    if (u < 0.75) {
      s.handR = [6 + sin(t * 5.5) * 4, 13 + cos(t * 3.7) * 4, 11];
      s.lean = 0.08;
      s.nod = 0.5;
      s.props.push({ k: 'brush', at: 'R' });
    } else {
      // Step back and squint at it.
      s.handR = [9, 13, 7];
      s.lean = -0.14;
      s.hipF = -2;
      s.tilt = 0.18;
      s.props.push({ k: 'brush', at: 'R' });
    }
  },

  strum(s, t) {
    s.turn = true;
    const beat = sin(t * TAU * 2);
    s.handL = [-11, 12 + sin(t * 1.7), 7];
    s.handR = [3, 6.5 + beat * 2.4, 10];
    s.hipR = sin(t * TAU * 0.5) * 1.4;
    s.footR = [5, Math.max(0, sin(t * TAU)) * 2, 2];
    s.nod = Math.abs(sin(t * TAU)) * 1.5;
    s.tilt = sin(t * TAU * 0.5) * 0.12;
    s.face = cyc(t, 3) > 0.5 ? (sin(t * 8) > 0 ? 'talk' : 'closed') : null;
    s.props.push({ k: 'guitar', at: 'body' });
  },

  arcade(s, t) {
    s.lean = 0.18;
    s.handL = [-4.5 + sin(t * 9) * 1.6, 9, 10 + cos(t * 7) * 1.4];
    s.handR = [4.5, 9 - Math.max(0, sin(t * 17)) * 1.8, 10];
    s.hipR = sin(t * 4) * 1.2;
    s.hip = 12.4 + Math.abs(sin(t * 4)) * 0.8;
    s.face = cyc(t, 3) > 0.6 ? 'talk' : null;
    if (cyc(t, 4) > 0.85) {
      s.handL = [-15, 25, 1];
      s.handR = [15, 25, 1];
      s.lift = Math.abs(sin(t * 9)) * 4;
      s.face = 'laugh';
    }
  },

  /* ── outdoors ── */
  fish(s, t, p) {
    const q = p === undefined ? cyc(t, 5) : p;
    s.lean = 0.04;
    let angle, catchUp = 0;
    if (q < 0.18) {
      // Wind back over the shoulder, then cast.
      const k = q / 0.18;
      s.handR = track(k, [[0, [6, 8, 9]], [0.55, [8, 22, -4]], [1, [5, 12, 12]]]);
      angle = track(k, [[0, 0.9], [0.55, 2.4], [1, 0.55]]);
      s.lean = track(k, [[0, 0], [0.55, -0.2], [1, 0.2]]);
    } else if (q < 0.82) {
      s.handR = [5, 8 + sin(t * 2) * 0.6, 10];
      angle = 0.7 + sin(t * 2) * 0.05;
      breathe(s, t);
    } else {
      const k = (q - 0.82) / 0.18;
      s.handR = track(k, [[0, [5, 8, 10]], [0.5, [13, 15, 5]], [1, [13, 15, 5]]]);
      angle = track(k, [[0, 0.7], [0.5, 1.2], [1, 1.1]]);
      s.lean = -0.18;
      s.face = 'laugh';
      catchUp = ease(k * 1.6);
    }
    s.handL = [s.handR[0] - 7, s.handR[1] - 3, s.handR[2] - 2];
    s.props.push({ k: 'rod', at: 'R', angle, line: q > 0.1, catch: catchUp });
  },

  swim(s, t) {
    s.water = true;
    s.hip = 1 + sin(t * 3) * 0.8;
    s.lean = 0.3;
    const a = t * TAU * 0.8;
    s.handR = [9.5, 11 + sin(a) * 9, 3 + cos(a) * 9];
    s.handL = [-9.5, 11 - sin(a) * 9, 3 - cos(a) * 9];
    s.roll = cos(a) * 0.14;
    s.face = sin(a) > 0.6 ? 'talk' : null;
  },

  volley(s, t) {
    const u = cyc(t, 1.3);
    const up = track(u, [[0, 0], [0.22, -3.5], [0.5, 11], [0.74, 0], [0.84, -2], [1, 0]]);
    s.lift = Math.max(0, up);
    s.hip = 13 + Math.min(0, up);
    s.lean = track(u, [[0, 0.1], [0.22, 0.3], [0.45, -0.22], [0.6, 0.18], [1, 0.1]]);
    s.handR = track(u, [[0, [9, 6, 5]], [0.22, [10, 2, -7]], [0.45, [7, 26, -2]], [0.56, [5, 20, 11]], [0.8, [9, 6, 6]], [1, [9, 6, 5]]]);
    s.handL = track(u, [[0, [-9, 6, 5]], [0.22, [-10, 2, -7]], [0.45, [-7, 24, 8]], [0.6, [-10, 10, 6]], [1, [-9, 6, 5]]]);
    if (s.lift > 1) { s.footL = [-4.5, 3, -3]; s.footR = [4.5, 1, 1]; }
    s.props.push({ k: 'ball', at: 'body', u });
  },

  gather(s, t) {
    crouch(s);
    const u = cyc(t, 1.2);
    s.handL = [-9, 5, 7];
    s.handR = track(u, [[0, [-5, 6, 8]], [0.4, [5, 0, 12]], [0.55, [5, 0, 12]], [1, [-5, 6, 8]]]);
    s.props.push({ k: 'basket', at: 'L' });
    if (u > 0.5) s.props.push({ k: 'pick', at: 'R' });
  },

  plant(s, t) {
    crouch(s);
    const u = cyc(t, 0.9);
    s.handL = [-7, 4, 8];
    s.handR = track(u, [[0, [3, 6, 11]], [0.4, [3, -1, 12]], [0.6, [3, -1, 12]], [1, [3, 6, 11]]]);
    s.props.push({ k: 'seeds', at: 'R', drop: u });
  },

  pour(s, t) {
    s.lean = 0.3;
    s.hip = 11.6;
    s.handR = [4, 7 + sin(t * 2) * 0.8, 11];
    s.handL = [-8, 4, 2];
    s.hipR = sin(t * 2) * 1.2;
    s.nod = 1.6;
    s.props.push({ k: 'can', at: 'R' });
  },

  harvest(s, t, p) {
    const q = p === undefined ? cyc(t, 2) : p;
    if (q < 0.62) {
      // Two good tugs.
      const tug = Math.abs(sin(t * 7));
      crouch(s, 1 - tug * 0.2);
      s.handL = [-2.5, 0 + tug * 4, 12];
      s.handR = [2.5, 0 + tug * 4, 12];
      s.face = tug > 0.7 ? 'closed' : null;
      s.props.push({ k: 'leaves', at: 'both', layer: 'R' });
    } else {
      s.lift = Math.max(0, sin((q - 0.62) / 0.2 * Math.PI)) * 4;
      s.handR = [15, 26, 1];
      s.handL = [-11, 5, 1];
      s.face = 'laugh';
      s.turn = true;
      s.props.push({ k: 'carrot', at: 'R' });
    }
  },

  hammer(s, t) {
    const u = cyc(t, 0.75);
    crouch(s, 0.45);
    s.handL = [-3, 6, 11];
    s.handR = track(u, [[0, [6, 7, 11]], [0.55, [10, 19, 2]], [0.72, [4, 6, 11]], [1, [6, 7, 11]]]);
    const angle = track(u, [[0, 0.3], [0.55, 2], [0.72, 0], [1, 0.3]]);
    s.props.push({ k: 'hammer', at: 'R', angle }, { k: 'plank', at: 'L', hit: u > 0.72 && u < 0.86 });
  },

  chop(s, t) {
    const u = cyc(t, 1.25);
    const hands = track(u, [[0, [2, 6, 10]], [0.45, [3, 27, -1]], [0.55, [3, 27, -2]], [0.66, [1, 3, 12]], [0.8, [1, 3, 12]], [1, [2, 6, 10]]]);
    s.handR = hands;
    s.handL = [hands[0] - 4, hands[1] - 1.5, hands[2]];
    s.lean = track(u, [[0, 0.15], [0.45, -0.18], [0.55, -0.2], [0.66, 0.48], [0.8, 0.45], [1, 0.15]]);
    s.hip = track(u, [[0, 12.6], [0.45, 13], [0.66, 10], [0.8, 10], [1, 12.6]]);
    s.footL = [-5.5, 0, 3];
    s.footR = [5.5, 0, -2];
    const angle = track(u, [[0, 0.8], [0.45, 2.2], [0.55, 2.6], [0.66, -0.35], [0.8, -0.35], [1, 0.8]]);
    s.face = u > 0.55 && u < 0.8 ? 'talk' : null;
    s.props.push({ k: 'axe', at: 'R', angle, hit: u > 0.66 && u < 0.8 });
  },

  tend(s, t) {
    crouch(s, 0.85);
    s.lean = 0.45;
    const u = cyc(t, 3.2);
    if (u < 0.55) {
      s.handR = [3, 4 + sin(t * 8), 11 + cos(t * 8) * 1.5];
      s.handL = [-8, 3, 6];
      s.props.push({ k: 'poker', at: 'R' });
    } else {
      // Warm both hands.
      const rub = sin(t * 8) * 1.5;
      s.handL = [-3 + rub, 10, 12];
      s.handR = [3 - rub, 10, 12];
      s.face = u > 0.75 ? 'closed' : null;
    }
  },

  carve(s, t) {
    s.lean = 0.2;
    s.nod = 2;
    const k = (sin(t * 8) + 1) / 2;
    s.handL = [-3.5, 8, 10];
    s.handR = mix([2, 10, 9], [5, 7, 12], k);
    s.props.push({ k: 'wood', at: 'L' }, { k: 'knife', at: 'R', shave: k });
  },

  reach(s, t) {
    // Up on tiptoes, out to the side so the lantern clears the face.
    const k = ease(cyc(t, 1.7) * 2.2);
    s.lift = k * 1.8;
    s.roll = -0.08 * k;
    s.handR = mix([8, 7, 9], [17, 27 + sin(t * 9) * 0.6, 1], k);
    s.handL = mix([-9, 4, 3], [-13, 9, 2], k);
    s.nod = -1.5 * k;
    s.tilt = 0.1 * k;
    s.props.push({ k: 'lantern', at: 'R' });
  },

  stargaze(s, t) {
    const u = cyc(t, 4.5);
    if (u < 0.66) {
      s.lean = 0.4;
      s.hip = 11.5;
      s.handR = [6, 13, 11];
      s.handL = [-6, 2, 4];
      s.footL = [-5, 0, 3];
      s.footR = [5, 0, -3];
      s.face = 'closed';
    } else {
      s.turn = true;
      s.lean = -0.16;
      s.handR = [18, 25, 2];
      s.handL = [-6, 11, 8];
      s.nod = -2;
      s.face = 'laugh';
    }
  },

  skip(s, t) {
    const u = cyc(t, 1.5);
    s.handR = track(u, [[0, [10, 5, 3]], [0.38, [14, 11, -8]], [0.55, [13, 9, 9]], [0.7, [-1, 9, 11]], [1, [10, 5, 3]]]);
    s.handL = track(u, [[0, [-10, 4, 2]], [0.38, [-8, 11, 9]], [0.7, [-11, 5, -3]], [1, [-10, 4, 2]]]);
    s.twist = track(u, [[0, 0], [0.38, 0.55], [0.6, -0.4], [1, 0]]);
    s.lean = track(u, [[0, 0.05], [0.38, -0.05], [0.6, 0.35], [1, 0.05]]);
    s.hip = track(u, [[0, 13], [0.38, 12], [0.6, 10.5], [1, 13]]);
    s.footL = [-6, 0, 4];
    s.footR = [6, 0, -4];
    s.props.push({ k: 'stone', at: 'R', u });
  },

  wish(s, t, p) {
    const q = p === undefined ? cyc(t, 2) : p;
    s.turn = false;
    if (q < 0.6) {
      s.handL = [-1.5, 11, 9];
      s.handR = [1.5, 11, 9];
      s.nod = 2;
      s.face = 'closed';
    } else {
      const k = (q - 0.6) / 0.4;
      s.handR = track(k, [[0, [2, 9, 9]], [0.3, [6, 21, 10]], [1, [6, 17, 10]]]);
      s.handL = [-9, 4, 2];
      s.face = 'laugh';
      s.props.push({ k: 'toss', at: 'R', u: k });
    }
  },

  /* ── work shifts ── */
  knead(s, t) {
    const a = t * TAU * 1.2;
    s.lean = 0.3 + sin(a * 2) * 0.05;
    s.nod = 1.5;
    s.handL = [-4, 7 + Math.max(0, sin(a)) * 3, 11 + cos(a) * 1.5];
    s.handR = [4, 7 + Math.max(0, -sin(a)) * 3, 11 - cos(a) * 1.5];
    s.props.push({ k: 'dough', at: 'both', layer: 'R' });
  },

  shelve(s, t) {
    const u = cyc(t, 1.8);
    s.handR = track(u, [[0, [6, 7, 9]], [0.4, [7, 26, 8]], [0.55, [7, 26, 8]], [1, [6, 7, 9]]]);
    s.handL = [-6, 8, 9];
    s.lift = u > 0.35 && u < 0.6 ? 1.5 : 0;
    s.nod = u > 0.3 && u < 0.6 ? -1.5 : 0.5;
    s.props.push({ k: 'stack', at: 'L' });
    if (u < 0.5) s.props.push({ k: 'tome', at: 'R' });
  },

  rake(s, t) {
    const a = sin(t * 4.5);
    s.lean = 0.22 + a * 0.08;
    s.handR = [3, 9, 9 + a * 3];
    s.handL = [-3, 12, 6 + a * 3];
    s.hipF = a * 1.2;
    s.footL = [-5, 0, 3];
    s.footR = [5, 0, -3];
    s.props.push({ k: 'rake', at: 'R', reach: a });
  },

  serve(s, t) {
    const u = cyc(t, 3);
    MOVES.walk(s, u < 0.5 ? t : 0, undefined, { pace: 0.3 });
    s.handL = [-10, 13 + sin(t * 3), 7];
    s.props.push({ k: 'tray', at: 'L' });
    if (u >= 0.5) {
      s.handR = [16 + sin(t * 10) * 3, 20, 2];
      s.face = 'laugh';
      s.turn = true;
    }
  },

  mend(s, t) {
    crouch(s, 0.5);
    s.lean = 0.25;
    s.nod = 2;
    const k = track(cyc(t, 1.3), [[0, 0], [0.45, 1], [0.6, 1], [1, 0]]);
    s.handL = [-3, 7, 11];
    s.handR = mix([0, 8, 11], [10, 15, 7], k);
    s.props.push({ k: 'twine', at: 'both', layer: 'R' });
  },

  sand(s, t) {
    const a = sin(t * 8);
    s.lean = 0.34 + a * 0.06;
    s.nod = 1.5;
    s.handL = [-3, 8, 10.5 + a * 2.6];
    s.handR = [3, 8, 10.5 + a * 2.6];
    s.footL = [-5, 0, 3];
    s.footR = [5, 0, -3];
    s.props.push({ k: 'block', at: 'both', layer: 'R' });
  },

  saw(s, t) {
    const a = sin(t * 9);
    crouch(s, 0.4);
    s.handL = [-7, 5, 10];
    s.handR = [4, 8, 8 + a * 5];
    s.twist = a * 0.15;
    s.props.push({ k: 'saw', at: 'R' });
  },

  write(s, t) {
    breathe(s, t);
    const u = cyc(t, 3);
    s.handL = [-5, 9, 9];
    if (u < 0.7) {
      s.handR = [0 + sin(t * 17) * 1.2, 10 + cos(t * 11) * 0.6, 10];
      s.nod = 2.2;
      s.props.push({ k: 'pencil', at: 'R' });
    } else {
      // Looks up and points something out.
      s.handR = [12, 17, 9];
      s.face = 'talk';
    }
    s.props.push({ k: 'clipboard', at: 'L' });
  },

  pickfruit(s, t) {
    const u = cyc(t, 1.6);
    s.handL = [-8, 6, 7];
    s.handR = track(u, [[0, [-5, 8, 9]], [0.4, [9, 26, 6]], [0.55, [9, 26, 6]], [1, [-5, 8, 9]]]);
    s.lift = u > 0.35 && u < 0.6 ? 2.5 : 0;
    s.nod = u > 0.3 && u < 0.6 ? -2 : 0;
    s.props.push({ k: 'basket', at: 'L' });
    if (u > 0.5) s.props.push({ k: 'pick', at: 'R' });
  },

  /* ── lying down ── */
  lie(s) {
    s.lying = true;
    s.face = 'closed';
  },

  collapse(s) {
    s.lying = 'floor';
    s.face = 'closed';
  }
};

/* Which move each action uses. Every ACTIONS and SOCIAL id needs one. */
export const ACTION_MOVE = {
  snack: 'bite', cook: 'stir', dish: 'stir', eatmeal: 'spoon',
  sleep: 'lie', nap: 'lie', shower: 'scrub', bath: 'bathe', wash: 'wash',
  relax: 'relax', tv: 'tv', game: 'game', read: 'read', mirror: 'mirror', freelance: 'type',
  videocall: 'videocall', radio: 'radio', dance: 'dance',
  unpack: 'unpack', mail: 'mail',
  fish: 'fish', grill: 'grill', grilleat: 'grill', sellfish: 'trade', volley: 'volley', swim: 'swim', shells: 'gather', repair: 'hammer',
  chop: 'chop', warm: 'tend', plant: 'plant', water: 'pour', harvest: 'harvest', soup: 'stir', eatsoup: 'spoon', carve: 'carve',
  hang: 'reach', stargaze: 'stargaze', skip: 'skip', marshmallow: 'marshmallow', sellveg: 'trade', sellwood: 'trade',
  eatberries: 'bite', fry: 'stir', pickberry: 'gather', pickflower: 'gather', pickshroom: 'gather',
  apply: 'handshake', workshift: 'write', shop: 'browse', sellfinds: 'trade', errands: 'browse',
  wish: 'wish', swing: 'swingSit', trip: 'idle', soak: 'soak', climb: 'idle',
  paint: 'paint', strum: 'strum', arcade: 'arcade', watch: 'watch', coffee: 'sip',
  party: 'dance',
  talk: 'talk', chat: 'talk', joke: 'joke', gift: 'offer', errand: 'offer'
};

/* What the neighbour does while you do each of those to them. */
export const REPLY_MOVE = { joke: 'hearJoke', gift: 'receive', errand: 'receive' };

export const JOB_MOVE = {
  baker: 'knead', librarian: 'shelve', gardener: 'rake', cafe: 'serve', deckhand: 'mend',
  boatwright: 'sand', sawyer: 'saw', warden: 'write', grower: 'pickfruit'
};

const NO_SEAT = { relax: 'stretch', tv: 'browse', game: 'arcade' };

export function moveFor(action, { job, seated } = {}) {
  if (action.startsWith('give:')) return 'offer';
  if (action === 'workshift' && JOB_MOVE[job]) return JOB_MOVE[job];
  const move = ACTION_MOVE[action];
  // Some places to put your feet up have nothing to sit on.
  if (!seated && NO_SEAT[move]) return NO_SEAT[move];
  return move || 'idle';
}

export const hasMove = name => Object.prototype.hasOwnProperty.call(MOVES, name);

/* The pose of one move at time t. p is how far through the action it is. */
export function poseAt(move, t, p, opts = {}) {
  const s = rest();
  MOVES[hasMove(move) ? move : 'idle'](s, t, p, opts);
  return s;
}

/* ── skeleton ────────────────────────────────────────────────────────── */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.sqrt(dot(a, a));
const along = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];

/* Where the elbow or knee goes: two bones from `root` toward `aim`, with the
   joint pushed out toward `pole`. Returns the joint and where the end lands. */
export function bend(root, aim, a, b, pole) {
  const to = sub(aim, root);
  const reach = len(to) || 0.001;
  const d = Math.max(Math.abs(a - b) + 0.01, Math.min(a + b - 0.01, reach));
  const dir = [to[0] / reach, to[1] / reach, to[2] / reach];
  const x = (a * a - b * b + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, a * a - x * x));
  let out = along(pole, dir, -dot(pole, dir));
  const n = len(out);
  out = n > 0.001 ? [out[0] / n, out[1] / n, out[2] / n] : [0, 0, 1];
  return { joint: along(along(root, dir, x), out, h), end: along(root, dir, d) };
}

/* Turn a pose into joint positions. `spread` opens the arms out, so that work
   done in front of someone facing away still shows either side of them. */
export function skeleton(s, spread = 0) {
  const ct = cos(s.twist), st = sin(s.twist), cl = cos(s.lean), sl = sin(s.lean), cr = cos(s.roll), sr = sin(s.roll);
  const hips = [s.hipR, s.hip + s.lift, s.hipF];
  // From the leaning, twisting body's own frame into the character's.
  const body = ([r, u, f]) => {
    const r1 = r * ct + f * st, f1 = f * ct - r * st;
    const u2 = u * cl - f1 * sl, f2 = f1 * cl + u * sl;
    const r3 = r1 * cr + u2 * sr, u3 = u2 * cr - r1 * sr;
    return [hips[0] + r3, hips[1] + u3, hips[2] + f2];
  };
  const origin = body([0, 0, 0]);
  const dirOf = v => sub(body(v), origin);
  const arm = (side, hand) => {
    const root = body([side * SHOULDER[0], SHOULDER[1], 0]);
    if (spread && hand[2] > 5) hand = [hand[0] + side * spread, hand[1], hand[2]];
    // Heads are big: an arm thrown up past one stretches, cartoon style.
    const long = 1 + 0.34 * clamp01((hand[1] - SHOULDER[1]) / 11);
    const b = bend(root, body(hand), BONE.upper * long, BONE.fore * long, dirOf([side, -0.25, -0.55]));
    return { root, joint: b.joint, end: b.end };
  };
  const leg = (side, foot) => {
    const root = [hips[0] + side * HIP_W * ct, hips[1], hips[2] - side * HIP_W * st];
    const b = bend(root, [foot[0], foot[1] + 1 + s.lift, foot[2]], BONE.thigh, BONE.shin, [side * 0.15, 0, 1]);
    return { root, joint: b.joint, end: b.end };
  };
  const head = body([0, HEAD_UP, 0]);
  head[0] += s.look * 0.6;
  head[1] -= s.nod * 0.7;
  head[2] += s.nod * 0.6;
  return {
    hips, neck: body([0, 15, 0]), head, chest: body([0, 8, 0]),
    armL: arm(-1, s.handL), armR: arm(1, s.handR),
    legL: leg(-1, s.footL), legR: leg(1, s.footR),
    body
  };
}
