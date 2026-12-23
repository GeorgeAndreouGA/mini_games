// Who each fighter looks like: proportions, colours and everything they wear.
import { makeMaterial } from './pixel.js';
import { PROPS, between } from './rig.js';

const M = makeMaterial;
const RAD = Math.PI / 180;

/* ── building blocks ───────────────────────────────────────────────────── */
function legs(B, leg, m) {
  const P = B.P, { hip, knee, ankle, toe } = leg;
  const mid = between(knee, ankle, m.bootFrom === undefined ? 0.46 : m.bootFrom);
  B.cap(hip, knee, P.thighR, P.kneeR, m.pant);
  B.cap(knee, mid, P.kneeR, P.shinR, m.pant);
  B.cap(mid, ankle, P.bootR, P.ankleR, m.boot);
  B.cap(ankle, toe, P.footR, P.footR * 0.82, m.foot || m.boot);
  if (m.cuff) B.cap(mid, between(mid, ankle, 0.14), P.bootR + 0.8, P.bootR + 0.6, m.cuff);
}

function arms(B, arm, m) {
  const P = B.P, { sh, el, hand } = arm;
  B.cap(sh, el, P.upperR, P.elbowR, m.upper);
  B.cap(el, hand, P.elbowR * 1.04, P.wristR, m.fore);
  if (m.wrap) B.cap(between(el, hand, 0.45), between(el, hand, 0.92), P.elbowR * 1.05, P.wristR + 0.6, m.wrap, 0.4);
  B.ball(hand, P.handR, m.hand);
}

function torso(B, J, m) {
  const P = B.P;
  B.cap(J.pelvis, J.waist, P.hipR, P.waistR, m.low || m.top);
  B.cap(J.waist, J.chest, P.waistR, P.chestR, m.top);
  B.cap([J.armF.sh[0], J.armF.sh[1], -3], [J.armN.sh[0], J.armN.sh[1], 3], P.shoulderR, P.shoulderR, m.shoulders || m.top);
  B.cap(J.collar, J.head, P.neckR, P.neckR, m.skin);
}

function head(B, J, m) {
  B.oval(J.head, B.P.headX, B.P.headY, B.P.headX, J.headAngle, m.skin);
  // jaw and chin
  B.cap(B.on(J, -0.5, -4.6), B.on(J, 4.4, -5.6), 3.4, 2.6, m.skin);
}

function face(B, J, m, { eyes = m.eye, mouth = true, brow = m.hair, fierce = true } = {}) {
  const z = B.P.headX + 4;
  const at = (x, y) => { const p = B.on(J, x, y); p[2] = J.head[2] + z; return p; };
  if (B.s >= 2) {
    for (const [ex, ew] of [[1.6, 1.9], [5.8, 1.3]]) {
      B.oval(at(ex, 0.6), ew, 1.15, 1, J.headAngle, B.white, 2);
      B.oval(at(ex + ew * 0.28, 0.5), ew * 0.52, 0.98, 1, J.headAngle, eyes, 2, 0.5);
      B.line(at(ex - ew, fierce ? 3.3 : 2.9), at(ex + ew, fierce ? 2.3 : 2.9), 0.55, brow, 2, 1);
    }
    B.line(at(6.3, 0.2), at(7.2, -2.4), 0.45, m.skin, 1, 1);
    if (mouth) B.line(at(2.6, -4.4), at(5.8, -4.2), 0.35, m.skin, 0, 1);
  } else {
    if (!eyes.glow) {
      B.line(at(0.8, 0.6), at(1.2, 0.6), 0.6, B.white, 2, 0.8);
      B.line(at(4.6, 0.6), at(4.9, 0.6), 0.55, B.white, 2, 0.8);
    }
    B.line(at(2.0, 0.6), at(2.4, 0.6), 0.75, eyes, eyes.glow ? 2 : 0, 1);
    B.line(at(5.6, 0.6), at(5.9, 0.6), 0.7, eyes, eyes.glow ? 2 : 0, 1);
    B.line(at(0.4, 2.8), at(2.8, 2.2), 0.55, brow, 1, 1);
    B.line(at(4.8, 2.2), at(6.4, 2.6), 0.55, brow, 1, 1);
    if (mouth) B.line(at(3.2, -4.2), at(4.8, -4.2), 0.5, m.skin, 0, 1);
  }
}

// A belt or sash around the hips with two hanging ends.
function sash(B, J, mat, tail, swing = 0) {
  const P = B.P;
  B.cap([J.pelvis[0] - 1, J.pelvis[1] + 2.5, -3], [J.pelvis[0] + 1, J.pelvis[1] + 2.5, 4], P.hipR + 0.7, P.hipR + 0.7, mat);
  if (tail) {
    const top = [J.pelvis[0] + 3, J.pelvis[1] + 1, P.hipR + 6];
    B.cloth([[top[0] - 2.5, top[1]], [top[0] + 2.5, top[1]], [top[0] + 4 + swing, top[1] - tail], [top[0] - 1 + swing, top[1] - tail + 3]], top[2], mat, 1);
    B.cloth([[top[0] - 3.5, top[1]], [top[0] - 0.5, top[1]], [top[0] - 1 + swing, top[1] - tail * 0.75], [top[0] - 4.5 + swing, top[1] - tail * 0.7]], top[2] - 0.5, mat, 2);
  }
}

// A skirt or coat panel hung from the hips, following both legs.
function skirt(B, J, mat, len, flare = 1, z = 9) {
  const P = B.P, p = J.pelvis;
  const follow = (leg) => between(leg.hip, leg.knee, len);
  const n = follow(J.legN), f = follow(J.legF);
  const front = n[0] > f[0] ? n : f, back = n[0] > f[0] ? f : n;
  B.cloth([[p[0] - P.waistR, p[1] + 3], [p[0] + P.waistR, p[1] + 3], [front[0] + 6 * flare, front[1]], [(front[0] + back[0]) / 2 + 1, Math.min(front[1], back[1]) + 3], [back[0] - 7 * flare, back[1]]], z, mat, 2);
  B.cloth([[p[0] - 2, p[1] + 1], [p[0] + 1.5, p[1] + 1], [(front[0] + back[0]) / 2 + 2, Math.min(front[1], back[1]) + 3], [(front[0] + back[0]) / 2 - 2, Math.min(front[1], back[1]) + 3]], z + 0.2, mat, 1);
}

const along = (p, deg, len) => [p[0] + Math.sin(deg * RAD) * len, p[1] - Math.cos(deg * RAD) * len, p[2]];

/* ── the fighters ──────────────────────────────────────────────────────── */
export const LOOKS = {
  kael: {
    name: 'KAEL', title: 'The Exiled Warden', element: 'Ember',
    color: '#ff7a2f', glow: '#ffd36b',
    bio: 'Blamed for the broken oath and cast out of the Bell Keep. His fire has not forgotten the road home.',
    prop: {},
    stance: { l: 10, h: -6, a: [50, 90], b: [24, 108], c: [24, 26], d: [-22, 22] },
    win: { l: -4, h: 8, a: [168, 14], b: [18, 96], c: [14, 10], d: [-14, 10] },
    mats: () => ({
      skin: M('#d9935f'), hair: M('#3a1c14'), top: M('#9c2a22'), trim: M('#e8a23a'), pant: M('#2f2a3a'),
      boot: M('#4a2c22'), leather: M('#5b3526'), hood: M('#6e1a1c'), eye: M('#ffb23e', { glow: true })
    }),
    ribbons: [{ at: 'neck', color: ['#e2452b', '#8d1d1d'], len: 11, width: 5 }],
    draw(B, J, m) {
      legs(B, J.legF, { pant: m.pant, boot: m.boot, cuff: m.trim });
      arms(B, J.armF, { upper: m.skin, fore: m.leather, wrap: m.trim, hand: m.skin });
      torso(B, J, { top: m.top, low: m.pant, skin: m.skin });
      // open vest over a bare chest
      B.cloth([[J.collar[0] + 2, J.collar[1] - 1], [J.collar[0] + 7, J.collar[1] - 3], [J.waist[0] + 4, J.waist[1]], [J.waist[0] + 1, J.waist[1]]], 14, m.skin, 2);
      B.line([J.collar[0] + 2, J.collar[1] - 1, 15], [J.waist[0] + 1.5, J.waist[1], 15], 1, m.trim, 2);
      B.line([J.collar[0] + 7, J.collar[1] - 3, 15], [J.waist[0] + 5, J.waist[1], 15], 1, m.trim, 1);
      head(B, J, m);
      face(B, J, m);
      // hood
      B.oval(B.on(J, -2.2, 1.6, -2), B.P.headX + 2.2, B.P.headY + 1.6, B.P.headX + 1, J.headAngle, m.hood);
      B.cap(B.on(J, -3, 8.5, 9), B.on(J, 5.5, 6.2, 9), 3.2, 2.2, m.hood);
      B.cap(B.on(J, -5.5, 5, 9), B.on(J, -5.5, -6, 9), 3.4, 3.8, m.hood);
      B.cap([J.collar[0] - 4, J.collar[1] - 1, 10], [J.collar[0] + 5, J.collar[1] - 2, 10], 3.4, 3, m.trim);
      sash(B, J, m.trim, 22);
      legs(B, J.legN, { pant: m.pant, boot: m.boot, cuff: m.trim });
      arms(B, J.armN, { upper: m.skin, fore: m.leather, wrap: m.trim, hand: m.skin });
      B.ball(J.armN.sh, B.P.upperR + 1.2, m.top);
    }
  },

  nyra: {
    name: 'NYRA', title: 'The Rime Huntress', element: 'Frost',
    color: '#66d9ff', glow: '#dff8ff',
    bio: 'The ash blight is eating her northern clans. She tracks it south with a mirror of old ice.',
    prop: { chestR: 8.6, waistR: 5.8, hipR: 8, upperR: 4.2, elbowR: 3.3, wristR: 2.8, handR: 3.4, shoulderX: 4.2, thighR: 6.4, headX: 7, headY: 8.2 },
    stance: { l: 14, h: -8, a: [66, 58], b: [6, 96], c: [32, 36], d: [-18, 32] },
    win: { l: -2, h: 4, a: [96, 84], b: [-20, 30], c: [20, 12], d: [-12, 8] },
    mats: () => ({
      skin: M('#f0c4a8'), hair: M('#e6ecf7'), top: M('#2f6f9f'), trim: M('#9fe3ff'), pant: M('#1f2f55'),
      boot: M('#5a3f36'), fur: M('#f3f1ea', { shade: '#41517a' }), eye: M('#4fe6ff', { glow: true })
    }),
    ribbons: [{ at: 'waist', color: ['#7fd4f5', '#2b6f9c'], len: 8, width: 4 }],
    draw(B, J, m, t) {
      legs(B, J.legF, { pant: m.pant, boot: m.boot, cuff: m.fur, bootFrom: 0.3 });
      arms(B, J.armF, { upper: m.skin, fore: m.boot, wrap: m.trim, hand: m.skin });
      // braid
      let p = B.on(J, -6, -1, -8);
      for (let i = 0; i < 9; i++) {
        const q = [p[0] - 2.3 - Math.sin(t * 0.7 + i * 0.6) * 0.9, p[1] - 3.7, -8];
        B.ball(q, 3.5 - i * 0.22, m.hair);
        p = q;
      }
      B.ball(p, 2.2, m.trim);
      torso(B, J, { top: m.top, low: m.pant, skin: m.skin });
      B.line([J.collar[0] + 3, J.collar[1] - 3, 14], [J.waist[0] + 3, J.waist[1] - 1, 14], 0.9, m.trim, 2);
      head(B, J, m);
      face(B, J, m, { fierce: false });
      B.oval(B.on(J, -2.6, 2.4, -1), B.P.headX + 1.2, B.P.headY + 0.4, B.P.headX, J.headAngle, m.hair);
      B.cap(B.on(J, -2, 7.6, 9), B.on(J, 6, 5.4, 9), 2.8, 1.7, m.hair);
      B.cap(B.on(J, -4.4, 5, 9), B.on(J, -3.6, -4, 9), 2.6, 1.8, m.hair);
      // fur mantle
      for (const [dx, dy, r, z] of [[-9, -2, 5.2, -6], [-4, 1, 4.8, 6], [2, -1.5, 4.4, 11], [7, -3, 3.8, 9], [-8, -6, 4.2, 4]]) {
        B.ball([J.collar[0] + dx, J.collar[1] + dy - 2, z], r, m.fur);
      }
      skirt(B, J, m.top, 0.5, 0.6);
      sash(B, J, m.fur, 0);
      legs(B, J.legN, { pant: m.pant, boot: m.boot, cuff: m.fur, bootFrom: 0.3 });
      arms(B, J.armN, { upper: m.skin, fore: m.boot, wrap: m.trim, hand: m.skin });
      B.ball([J.armN.sh[0] - 1, J.armN.sh[1] + 1.5, J.armN.sh[2] + 2], 4.6, m.fur);
    }
  },

  brakka: {
    name: 'BRAKKA', title: 'The Forge Colossus', element: 'Iron',
    color: '#ffb02e', glow: '#ff6a2a',
    bio: 'He forged the chains that held the Ash King. Somebody broke them, and Brakka takes that personally.',
    prop: { chestR: 15, waistR: 11.5, hipR: 10.5, upperR: 7.4, elbowR: 5.6, wristR: 4.6, handR: 5, shoulderX: 9, shoulderZ: 13, hipZ: 7.5, thighR: 9, kneeR: 6.4, shinR: 6.4, bootR: 7, ankleR: 5.2, footR: 4.4, neckR: 6, shoulderR: 9, torso: 29, upper: 18, fore: 17, thigh: 22, shin: 22, headX: 7.6, headY: 8.2, neck: 1 },
    stance: { l: 16, h: -10, a: [36, 72], b: [14, 82], c: [26, 24], d: [-24, 18] },
    win: { l: -10, h: 12, a: [130, 90], b: [150, 80], c: [22, 16], d: [-22, 16] },
    mats: () => ({
      skin: M('#b9774e'), hair: M('#c2481c'), top: M('#b9774e'), apron: M('#5a3a2a'), pant: M('#3b3440'),
      boot: M('#2c2430'), iron: M('#7d8494', { shine: 0.55 }), brass: M('#d69a3a', { shine: 0.5 }), eye: M('#2a1208')
    }),
    ribbons: [],
    draw(B, J, m) {
      legs(B, J.legF, { pant: m.pant, boot: m.boot, cuff: m.brass });
      arms(B, J.armF, { upper: m.skin, fore: m.iron, hand: m.iron });
      B.cap(between(J.armF.el, J.armF.hand, 0.5), J.armF.hand, B.P.elbowR + 0.7, B.P.handR + 0.8, m.iron);
      torso(B, J, { top: m.skin, low: m.pant, skin: m.skin });
      B.oval([J.chest[0] + 3, J.chest[1] - 1, 2], 10.5, 10, 14, J.lean, m.skin);
      // apron
      B.cloth([[J.chest[0] - 2, J.chest[1] + 2], [J.chest[0] + 11, J.chest[1]], [J.pelvis[0] + 13, J.pelvis[1]], [J.pelvis[0] + 11, J.pelvis[1] - 20], [J.pelvis[0] - 3, J.pelvis[1] - 18], [J.pelvis[0] - 1, J.pelvis[1]]], 18, m.apron, 2);
      B.line([J.chest[0] - 2, J.chest[1] + 2, 19], [J.collar[0] - 6, J.collar[1] + 1, 19], 1.6, m.apron, 1);
      B.ball([J.chest[0] + 8, J.chest[1] - 2, 19], 1.6, m.brass);
      sash(B, J, m.iron, 0);
      B.ball([J.pelvis[0] + 9, J.pelvis[1] + 2.5, 19], 3.4, m.brass);
      head(B, J, m);
      face(B, J, m, { mouth: false });
      // bald crown, beard and moustache
      for (const [x, y, r] of [[2, -6, 5.2], [5, -8, 4.6], [0.5, -10, 4.4], [4, -12, 3.6], [-3, -6, 3.8], [2, -14.5, 2.6]]) B.ball(B.on(J, x, y, 10), r, m.hair);
      B.cap(B.on(J, 2, -3.4, 16), B.on(J, 8.6, -4.6, 16), 2, 1.4, m.hair);
      B.cap(B.on(J, -6, 0, 9), B.on(J, -4, -5, 9), 2.4, 3, m.hair);
      legs(B, J.legN, { pant: m.pant, boot: m.boot, cuff: m.brass });
      arms(B, J.armN, { upper: m.skin, fore: m.iron, hand: m.iron });
      B.cap(between(J.armN.el, J.armN.hand, 0.5), J.armN.hand, B.P.elbowR + 0.7, B.P.handR + 0.8, m.iron);
      B.cap(between(J.armN.el, J.armN.hand, 0.42), between(J.armN.el, J.armN.hand, 0.56), B.P.elbowR + 1.2, B.P.elbowR + 1.2, m.brass, 0.5);
      B.oval([J.armN.sh[0] - 2, J.armN.sh[1], J.armN.sh[2] + 3], 7.4, 5.8, 6, J.lean, m.iron);
    }
  },

  vex: {
    name: 'VEX', title: 'The Alley Wraith', element: 'Shadow',
    color: '#b57bff', glow: '#7dffb0',
    bio: 'Stole a lump of old bronze for a rich stranger. It was the tongue of the ninth bell.',
    prop: { chestR: 8, waistR: 5.4, hipR: 7, upperR: 3.9, elbowR: 3.1, wristR: 2.7, handR: 3.2, shoulderX: 4, thighR: 5.6, kneeR: 3.9, shinR: 4, bootR: 4.3, headX: 6.9, headY: 8 },
    stance: { l: 26, h: -20, a: [22, 82], b: [-32, 100], c: [44, 58], d: [-24, 46] },
    win: { l: 0, h: -4, a: [60, 130], b: [-30, 60], c: [8, 6], d: [-18, 24] },
    mats: () => ({
      skin: M('#c98a68'), hair: M('#2b1b47'), top: M('#3d2a63'), pant: M('#251d3d'), boot: M('#171228'),
      wrap: M('#7a4bb8'), steel: M('#c9d3e6', { shine: 0.6 }), lens: M('#7dffb0', { glow: true }), eye: M('#7dffb0', { glow: true })
    }),
    ribbons: [{ at: 'neck', color: ['#5b3a92', '#2c1b50'], len: 10, width: 7 }],
    draw(B, J, m) {
      const blade = (arm) => {
        const a = arm.angle + 70;
        const base = along(arm.hand, a, -3), tip = along(arm.hand, a, 17);
        B.cap(base, along(arm.hand, a, 2), 1.5, 1.5, m.wrap);
        B.cloth([[base[0] + Math.cos(a * RAD) * 1.2, base[1] + Math.sin(a * RAD) * 1.2], [tip[0], tip[1]], [arm.hand[0] - Math.cos(a * RAD) * 2.4, arm.hand[1] - Math.sin(a * RAD) * 2.4]], arm.hand[2] + 5, m.steel, 2);
      };
      legs(B, J.legF, { pant: m.pant, boot: m.boot, cuff: m.wrap });
      arms(B, J.armF, { upper: m.top, fore: m.boot, wrap: m.wrap, hand: m.skin });
      blade(J.armF);
      torso(B, J, { top: m.top, low: m.pant, skin: m.skin });
      B.line([J.collar[0] - 3, J.collar[1] - 3, 13], [J.waist[0] + 5, J.waist[1] - 2, 13], 1.3, m.wrap, 2);
      head(B, J, m);
      face(B, J, m, { mouth: false });
      // hood, mask and goggles
      B.oval(B.on(J, -1.8, 1.4, -2), B.P.headX + 1.8, B.P.headY + 1.4, B.P.headX + 1, J.headAngle, m.top);
      B.cap(B.on(J, -3, 8, 9), B.on(J, 5, 6, 9), 3, 2, m.top);
      B.cap(B.on(J, -9.5, 8, -4), B.on(J, -3, 7, -4), 0.8, 3.6, m.top);
      B.cap(B.on(J, -1, -4.2, 12), B.on(J, 5.6, -3.8, 12), 3.3, 2.6, m.wrap);
      B.cap(B.on(J, -4, 3.6, 12), B.on(J, 6.8, 3.6, 12), 1, 1, m.boot);
      B.ball(B.on(J, 2, 3.7, 13), 1.9, m.lens);
      B.ball(B.on(J, 6, 3.7, 13), 1.5, m.lens);
      sash(B, J, m.wrap, 16);
      legs(B, J.legN, { pant: m.pant, boot: m.boot, cuff: m.wrap });
      arms(B, J.armN, { upper: m.top, fore: m.boot, wrap: m.wrap, hand: m.skin });
      blade(J.armN);
    }
  },

  oru: {
    name: 'ORU', title: 'The Bell Monk', element: 'Sound',
    tip: (J, pose) => along(J.armN.hand, 180 - (pose.w || 0), 34),
    color: '#ffcf4a', glow: '#fff3b0',
    bio: 'Keeper of the nine bells for sixty winters. He has heard only eight since autumn.',
    prop: { chestR: 9.4, waistR: 7.4, hipR: 8.6, torso: 25, thigh: 23, shin: 22, headX: 7.6, headY: 8.6 },
    stance: { l: 6, h: -2, a: [34, 62], b: [64, 56], c: [20, 18], d: [-18, 16], w: 8 },
    win: { l: 4, h: 14, a: [30, 100], b: [46, 90], c: [10, 6], d: [-10, 6], w: 0 },
    mats: () => ({
      skin: M('#c58660'), hair: M('#f2eee2', { shade: '#4a4a6a' }), top: M('#e08a1e'), trim: M('#8a2432'), pant: M('#a8631c'),
      boot: M('#6b4a32'), wood: M('#8a5a2e'), bead: M('#7a1f24', { shine: 0.55 }), brass: M('#f0c14b', { shine: 0.55 }), eye: M('#3a2010')
    }),
    ribbons: [],
    draw(B, J, m, t, pose) {
      const w = pose.w || 0;
      const grip = J.armN.hand;
      const top = along(grip, 180 - w, 34), bottom = along(grip, -w, 38);
      legs(B, J.legF, { pant: m.pant, boot: m.boot, foot: m.skin, bootFrom: 0.6 });
      arms(B, J.armF, { upper: m.skin, fore: m.skin, wrap: m.trim, hand: m.skin });
      torso(B, J, { top: m.top, low: m.pant, skin: m.skin });
      // robe falls from one shoulder
      B.cloth([[J.collar[0] + 1, J.collar[1] - 1], [J.collar[0] + 8, J.collar[1] - 4], [J.chest[0] + 4, J.chest[1] - 6]], 15, m.skin, 2);
      B.line([J.collar[0] - 5, J.collar[1], 16], [J.waist[0] + 7, J.waist[1] - 2, 16], 2, m.trim, 2);
      head(B, J, m);
      face(B, J, m, { fierce: false, mouth: false });
      // white brows, long beard
      B.line(B.on(J, 0.4, 2.8, 13), B.on(J, 3.2, 2.6, 13), 0.9, m.hair, 3);
      B.cap(B.on(J, 2, -4, 13), B.on(J, 8, -4.6, 13), 1.5, 1, m.hair);
      B.cap(B.on(J, 2.4, -7, 12), B.on(J, 4.5 + Math.sin(t * 0.5), -19, 14), 4.2, 1.2, m.hair);
      B.cap(B.on(J, -6, 1, 8), B.on(J, -4, -4, 8), 1.8, 2.4, m.hair);
      // prayer beads
      for (let i = 0; i <= 8; i++) {
        const k = i / 8;
        const x = J.collar[0] - 6 + k * 14, y = J.collar[1] - 2 - Math.sin(k * Math.PI) * 9;
        B.ball([x, y, 17], 1.8, m.bead);
      }
      skirt(B, J, m.top, 0.95, 1);
      sash(B, J, m.trim, 18);
      legs(B, J.legN, { pant: m.pant, boot: m.boot, foot: m.skin, bootFrom: 0.6 });
      // the staff
      B.cap([bottom[0], bottom[1], 13], [top[0], top[1], 13], 1.7, 1.7, m.wood);
      B.ball([top[0], top[1], 14], 3.3, m.brass);
      B.ball([bottom[0], bottom[1], 14], 2.4, m.brass);
      arms(B, J.armN, { upper: m.skin, fore: m.skin, wrap: m.trim, hand: m.skin });
      B.ball([J.armN.sh[0], J.armN.sh[1], J.armN.sh[2] - 1], B.P.upperR + 0.6, m.skin);
    }
  },

  maris: {
    name: 'MARIS', title: 'The Tide Dancer', element: 'Water',
    color: '#2fe0c0', glow: '#bdfff0',
    bio: 'Her shrine drowned the night the seal cracked. She dances the water that took it.',
    prop: { chestR: 8.4, waistR: 5.4, hipR: 8, upperR: 4, elbowR: 3.2, wristR: 2.7, handR: 3.2, shoulderX: 4, thighR: 6.3, kneeR: 4, shinR: 4, bootR: 4.2, headX: 7, headY: 8.2 },
    stance: { l: 4, h: -2, a: [84, 36], b: [-42, 72], c: [30, 22], d: [-12, 10] },
    win: { l: -6, h: 10, a: [150, 40], b: [-100, -30], c: [46, 76], d: [-6, 4] },
    mats: () => ({
      skin: M('#b9815c'), hair: M('#16213c'), top: M('#0f8f8c'), silk: M('#2fd3b4'), pant: M('#155a72'),
      boot: M('#e9d8b0'), gold: M('#f2c14e', { shine: 0.55 }), eye: M('#0f4f5a')
    }),
    ribbons: [{ at: 'handF', color: ['#5ff2d4', '#178f95'], len: 12, width: 4 }, { at: 'handN', color: ['#8dfbe6', '#20a8a8'], len: 12, width: 4 }],
    draw(B, J, m) {
      legs(B, J.legF, { pant: m.pant, boot: m.boot, foot: m.skin, bootFrom: 0.55 });
      arms(B, J.armF, { upper: m.skin, fore: m.skin, wrap: m.gold, hand: m.skin });
      torso(B, J, { top: m.top, low: m.skin, skin: m.skin, shoulders: m.skin });
      B.cap([J.waist[0] + 1, J.waist[1] + 5, 0], [J.chest[0] + 2, J.chest[1] + 1, 2], B.P.waistR + 1.4, B.P.chestR + 0.4, m.top, 0.3);
      head(B, J, m);
      face(B, J, m, { fierce: false });
      B.oval(B.on(J, -2.4, 2.6, -1), B.P.headX + 1, B.P.headY, B.P.headX, J.headAngle, m.hair);
      B.cap(B.on(J, -2, 7.6, 9), B.on(J, 6, 5.6, 9), 2.6, 1.5, m.hair);
      B.ball(B.on(J, -6, 9, 2), 5, m.hair);
      B.line(B.on(J, -11, 13, 8), B.on(J, -1, 6.5, 8), 0.8, m.gold, 3);
      B.cap(B.on(J, -4.6, 4, 9), B.on(J, -2, -8, 9), 1.9, 0.9, m.hair);
      skirt(B, J, m.silk, 1, 1.1, 8);
      sash(B, J, m.gold, 0);
      legs(B, J.legN, { pant: m.pant, boot: m.boot, foot: m.skin, bootFrom: 0.55 });
      arms(B, J.armN, { upper: m.skin, fore: m.skin, wrap: m.gold, hand: m.skin });
      B.cap(between(J.armN.sh, J.armN.el, 0.5), between(J.armN.sh, J.armN.el, 0.68), B.P.upperR + 0.5, B.P.upperR + 0.3, m.gold, 0.5);
    }
  },

  serrik: {
    name: 'SERRIK', title: 'The Iron Magistrate', element: 'Law',
    tip: (J, pose) => along(J.armN.hand, pose.w === undefined ? 44 : pose.w, 40),
    color: '#ff4d5e', glow: '#ffd9de',
    bio: 'Captain of the Keep. He signed Kael’s exile with the same hand that sold the ninth bell.',
    prop: { chestR: 11.5, waistR: 8, hipR: 8.6, upperR: 5.6, elbowR: 4.6, wristR: 3.8, handR: 4.3, shoulderX: 6.5, shoulderZ: 11, thighR: 7.4, kneeR: 5.6, shinR: 5.4, bootR: 6, headX: 7.6, headY: 8.6 },
    stance: { l: 8, h: -4, a: [40, 58], b: [50, 96], c: [22, 22], d: [-22, 16], w: 44 },
    win: { l: -2, h: 6, a: [70, 100], b: [30, 90], c: [10, 6], d: [-12, 8], w: 178 },
    mats: () => ({
      skin: M('#d6a585'), steel: M('#8b97b3', { shine: 0.6 }), dark: M('#454c66', { shine: 0.4 }), red: M('#a8202f'),
      gold: M('#d9a63c', { shine: 0.55 }), blade: M('#dfe7f7', { shine: 0.7 }), eye: M('#ff5563', { glow: true }), hair: M('#555a6e')
    }),
    ribbons: [{ at: 'waist', color: ['#b4263a', '#5d0f1c'], len: 9, width: 9 }],
    draw(B, J, m, t, pose) {
      const w = pose.w === undefined ? 44 : pose.w;
      const hand = J.armN.hand;
      legs(B, J.legF, { pant: m.dark, boot: m.steel, cuff: m.gold, bootFrom: 0.2 });
      arms(B, J.armF, { upper: m.dark, fore: m.steel, hand: m.dark });
      torso(B, J, { top: m.steel, low: m.dark, skin: m.dark });
      B.cloth([[J.chest[0] - 1, J.chest[1] + 3], [J.chest[0] + 9, J.chest[1]], [J.pelvis[0] + 9, J.pelvis[1] - 19], [J.pelvis[0] + 3, J.pelvis[1] - 23], [J.pelvis[0] - 1, J.pelvis[1] - 18]], 16, m.red, 2);
      B.line([J.chest[0] + 4, J.chest[1], 17], [J.pelvis[0] + 4, J.pelvis[1] - 14, 17], 1.2, m.gold, 2);
      sash(B, J, m.gold, 0);
      head(B, J, m);
      // great helm with a visor slit and plume
      B.oval(B.on(J, -0.4, 1, 3), B.P.headX + 1.2, B.P.headY + 0.8, B.P.headX + 1, J.headAngle, m.steel);
      B.cap(B.on(J, 2, -3, 12), B.on(J, 6, -5.6, 12), 3.8, 2.6, m.steel);
      B.line(B.on(J, 0.6, 1.2, 17), B.on(J, 8.2, 1.2, 17), 1.1, m.dark, 0);
      B.ball(B.on(J, 3, 1.2, 18), 0.9, m.eye);
      B.ball(B.on(J, 6.6, 1.2, 18), 0.8, m.eye);
      B.line(B.on(J, -1, 9.6, 16), B.on(J, 7.4, 4.4, 16), 0.9, m.gold, 2);
      for (let i = 0; i < 6; i++) B.ball(B.on(J, -1 - i * 2.8, 11 - i * i * 0.34 + Math.sin(t * 0.6 + i) * 0.7, -1), 4 - i * 0.35, m.red);
      // shield on the far arm
      const s = J.armF.hand;
      B.oval([s[0] + 3, s[1], 6], 6.5, 13, 3, 0.1, m.dark);
      B.oval([s[0] + 3.6, s[1], 9], 4.6, 10.5, 2, 0.1, m.red);
      B.ball([s[0] + 4, s[1], 13], 2.4, m.gold);
      legs(B, J.legN, { pant: m.dark, boot: m.steel, cuff: m.gold, bootFrom: 0.2 });
      // longsword
      const tip = along(hand, w, 40), pommel = along(hand, w, -8), guard = along(hand, w, 4);
      const nx = Math.cos(w * RAD), ny = Math.sin(w * RAD);
      B.cloth([[guard[0] + nx * 2.2, guard[1] + ny * 2.2], [tip[0], tip[1]], [guard[0] - nx * 2.2, guard[1] - ny * 2.2]], 17, m.blade, 2);
      B.line([guard[0], guard[1], 17.5], [tip[0], tip[1], 17.5], 0.5, m.blade, 3);
      B.line([guard[0] + nx * 6, guard[1] + ny * 6, 18], [guard[0] - nx * 6, guard[1] - ny * 6, 18], 1.6, m.gold, 2);
      B.line([hand[0], hand[1], 16], [pommel[0], pommel[1], 16], 1.5, m.dark, 1);
      B.ball([pommel[0], pommel[1], 17], 2.1, m.gold);
      arms(B, J.armN, { upper: m.dark, fore: m.steel, hand: m.dark });
      B.oval([J.armN.sh[0], J.armN.sh[1] + 2, J.armN.sh[2] + 3], 8, 7, 6, J.lean, m.steel);
      B.line([J.armN.sh[0] - 7, J.armN.sh[1] - 1, 19], [J.armN.sh[0] + 7, J.armN.sh[1] - 1, 19], 0.9, m.gold, 2);
    }
  },

  morvath: {
    name: 'MORVATH', title: 'The Ash King', element: 'Ash',
    color: '#ff5a1f', glow: '#ffb27a',
    bio: 'Nine bells kept him asleep for nine hundred years. Eight could not.',
    prop: { chestR: 12, waistR: 7.6, hipR: 8.4, upperR: 5.8, elbowR: 4.6, wristR: 3.4, handR: 4.6, shoulderX: 7, shoulderZ: 11.5, thighR: 6.8, headX: 7.4, headY: 9, upper: 18, fore: 18 },
    stance: { l: 6, h: 0, a: [22, 34], b: [-16, 44], c: [18, 14], d: [-18, 12] },
    win: { l: -8, h: 16, a: [112, 30], b: [-112, -30], c: [16, 8], d: [-16, 8] },
    mats: () => ({
      skin: M('#8d8494', { shade: '#1a0818' }), coat: M('#221a2e'), inner: M('#5c1220'), gold: M('#c8952e', { shine: 0.55 }),
      horn: M('#3b2f38'), ember: M('#ff7a1f', { glow: true }), eye: M('#ffd23e', { glow: true }), hair: M('#2b2030'), pant: M('#2a2036'), boot: M('#16101f')
    }),
    ribbons: [{ at: 'neck', color: ['#7a1526', '#2a0812'], len: 14, width: 10 }],
    draw(B, J, m, t) {
      legs(B, J.legF, { pant: m.pant, boot: m.boot, cuff: m.gold });
      arms(B, J.armF, { upper: m.coat, fore: m.skin, hand: m.skin });
      torso(B, J, { top: m.skin, low: m.pant, skin: m.skin, shoulders: m.coat });
      // ember cracks across the chest
      for (const line of [[[4, 6], [8, 1], [6, -4]], [[8, 1], [11, -1]], [[3, -6], [6, -10], [4, -14]]]) {
        for (let i = 0; i + 1 < line.length; i++) B.line([J.chest[0] + line[i][0], J.chest[1] + line[i][1], 16], [J.chest[0] + line[i + 1][0], J.chest[1] + line[i + 1][1], 16], 0.6 + Math.abs(Math.sin(t * 0.4)) * 0.25, m.ember, 2);
      }
      head(B, J, m);
      face(B, J, m, { brow: m.horn });
      // crown of horns
      for (const [x, y, dx, dy] of [[-5, 6, -5, 12], [-0.5, 8, 0, 11], [4, 7.4, 4, 10]]) {
        B.cap(B.on(J, x, y, 9), B.on(J, x + dx, y + dy, 9), 2.4, 0.4, m.horn);
        B.ball(B.on(J, x + dx, y + dy, 11), 0.9, m.ember);
      }
      B.cap(B.on(J, -5, 6, 13), B.on(J, 6, 5.6, 13), 1.6, 1.4, m.gold);
      B.cap(B.on(J, -5.4, 3, 9), B.on(J, -7, -10, 9), 3, 1.6, m.hair);
      // collar and coat
      B.cloth([[J.collar[0] - 8, J.collar[1] - 2], [J.collar[0] - 14, J.collar[1] + 11], [J.collar[0] - 2, J.collar[1] + 1]], -2, m.inner, 2);
      B.cloth([[J.collar[0] - 2, J.collar[1]], [J.collar[0] + 2, J.collar[1]], [J.waist[0] + 3, J.waist[1] - 3], [J.pelvis[0] - 6, J.pelvis[1]], [J.collar[0] - 9, J.collar[1] - 3]], 15, m.coat, 2);
      skirt(B, J, m.coat, 1.35, 1.2);
      sash(B, J, m.inner, 24);
      B.ball([J.pelvis[0] + 7, J.pelvis[1] + 3, 16], 3, m.gold);
      legs(B, J.legN, { pant: m.pant, boot: m.boot, cuff: m.gold });
      arms(B, J.armN, { upper: m.coat, fore: m.skin, wrap: m.gold, hand: m.skin });
      B.line(between(J.armN.el, J.armN.hand, 0.1), between(J.armN.el, J.armN.hand, 0.55), 0.7, m.ember, 2, J.armN.sh[2] - J.armN.el[2] + 8);
      B.oval([J.armN.sh[0], J.armN.sh[1] + 2, J.armN.sh[2] + 3], 8, 6.6, 6, J.lean, m.coat);
      B.cap([J.armN.sh[0] - 3, J.armN.sh[1] + 5, 20], [J.armN.sh[0] - 9, J.armN.sh[1] + 15, 20], 2.6, 0.4, m.horn);
      B.line([J.armN.sh[0] - 7, J.armN.sh[1] - 1, 21], [J.armN.sh[0] + 7, J.armN.sh[1] - 1, 21], 0.9, m.gold, 2);
    }
  }
};

export function propsFor(id) {
  return { ...PROPS, ...LOOKS[id].prop };
}
