// Frame data. s = startup, a = active, r = recovery (all in 60ths of a second).
// box is [back, bottom, front, top] in px from the fighter's feet, facing right.
// h: 'high' | 'mid' | 'low' (block crouching) | 'over' (block standing)

export const NORMALS = {
  lp: { anim: 'jab', s: 5, a: 3, r: 8, dmg: 34, hs: 15, bs: 11, push: 260, h: 'high', box: [10, 66, 50, 92], cancel: true, chain: ['lp', 'hp', 'lk', 'hk', 'crlp'] },
  hp: { anim: 'hook', s: 10, a: 4, r: 18, dmg: 82, hs: 21, bs: 15, push: 460, h: 'mid', box: [8, 56, 56, 96], cancel: true, heavy: true },
  lk: { anim: 'kick', s: 7, a: 3, r: 11, dmg: 46, hs: 16, bs: 12, push: 320, h: 'mid', box: [8, 36, 60, 64], cancel: true, chain: ['hk', 'hp'] },
  hk: { anim: 'roundhouse', s: 13, a: 4, r: 22, dmg: 104, hs: 24, bs: 17, push: 620, h: 'high', box: [10, 58, 66, 100], kd: true, heavy: true },
  crlp: { anim: 'crouchjab', s: 5, a: 3, r: 9, dmg: 28, hs: 14, bs: 10, push: 230, h: 'mid', box: [8, 38, 46, 60], cancel: true, crouch: true, chain: ['crlp', 'lp', 'crlk', 'uppercut'] },
  uppercut: { anim: 'uppercut', s: 9, a: 5, r: 26, dmg: 112, hs: 24, bs: 16, push: 200, h: 'mid', box: [2, 40, 40, 118], launch: [130, 1120], heavy: true, crouch: true },
  crlk: { anim: 'crouchkick', s: 6, a: 3, r: 11, dmg: 32, hs: 14, bs: 10, push: 260, h: 'low', box: [8, 0, 58, 20], cancel: true, crouch: true, chain: ['sweep', 'crlp'] },
  sweep: { anim: 'sweep', s: 11, a: 4, r: 24, dmg: 76, hs: 20, bs: 15, push: 300, h: 'low', box: [10, 0, 70, 20], kd: true, crouch: true, heavy: true },
  jp: { anim: 'airpunch', s: 6, a: 14, r: 4, dmg: 66, hs: 20, bs: 13, push: 320, h: 'over', box: [2, 26, 46, 72], air: true },
  jk: { anim: 'airkick', s: 8, a: 16, r: 4, dmg: 82, hs: 22, bs: 14, push: 420, h: 'over', box: [0, 12, 58, 62], air: true, heavy: true },
  throw: { anim: 'grab', s: 5, a: 2, r: 24, dmg: 125, grab: true, box: [0, 30, 40, 90], h: 'mid' }
};

// Per fighter: s1 (SPECIAL), s2 (down + SPECIAL), s3 (back + SPECIAL), su (super).
export const SPECIALS = {
  kael: {
    s1: { name: 'Cinder Bolt', anim: 'cast', s: 14, a: 1, r: 26, proj: [{ at: 14, k: 'fire', x: 30, y: 66, vx: 640, w: 24, h: 18, dmg: 82, hs: 20, bs: 14, chip: 10, push: 380 }] },
    s2: { name: 'Phoenix Rise', anim: 'rise', s: 5, a: 14, r: 30, dmg: 132, chip: 14, hs: 24, bs: 18, push: 200, h: 'mid', box: [0, 30, 42, 126], launch: [220, 1000], invuln: [0, 9], move: [[5, 6, 260, 980]], land: 18, heavy: true, fx: 'fire' },
    s3: { name: 'Ember Step', anim: 'rush', s: 11, a: 18, r: 18, dmg: 104, chip: 12, hs: 24, bs: 15, push: 520, h: 'mid', box: [0, 30, 40, 96], kd: true, move: [[11, 29, 880, 0]], heavy: true, fx: 'fire' },
    su: { name: 'Ninefold Flame', anim: 'flurry', s: 10, a: 36, r: 34, dmg: 58, chip: 8, hs: 22, bs: 12, push: 120, h: 'mid', box: [-4, 16, 58, 112], hits: [10, 16, 22, 28, 34, 40], finalLaunch: [300, 1050], invuln: [0, 14], move: [[10, 34, 520, 0]], heavy: true, fx: 'fire' }
  },
  nyra: {
    s1: { name: 'Frost Shard', anim: 'cast', s: 16, a: 1, r: 24, proj: [{ at: 16, k: 'ice', x: 30, y: 64, vx: 700, w: 22, h: 14, dmg: 46, hs: 14, bs: 14, chip: 8, push: 100, freeze: 52 }] },
    s2: { name: 'Glacier Slide', anim: 'slide', s: 8, a: 18, r: 20, dmg: 92, chip: 10, hs: 22, bs: 14, push: 300, h: 'low', box: [0, 0, 48, 26], kd: true, move: [[8, 26, 760, 0]], heavy: true, fx: 'ice' },
    s3: { name: 'Rime Mirror', anim: 'guardcast', s: 3, a: 30, r: 16, counter: [3, 32] },
    riposte: { name: 'Mirror Riposte', anim: 'rise', s: 4, a: 8, r: 22, dmg: 150, chip: 0, hs: 26, bs: 16, push: 300, h: 'mid', box: [0, 20, 60, 112], launch: [260, 1050], invuln: [0, 12], heavy: true, fx: 'ice' },
    su: { name: 'Whiteout', anim: 'summon', s: 12, a: 40, r: 30, invuln: [0, 14], proj: [{ at: 12, k: 'blizzard', atFoe: true, y: 0, w: 150, h: 140, dmg: 46, hs: 24, bs: 12, chip: 8, push: 0, hits: 7, every: 7, life: 52, finalLaunch: [260, 1000] }] }
  },
  brakka: {
    s1: { name: 'Anvil Quake', anim: 'stomp', s: 19, a: 1, r: 28, proj: [{ at: 19, k: 'quake', x: 36, y: 0, vx: 470, w: 34, h: 22, dmg: 94, hs: 22, bs: 15, chip: 11, push: 300, ht: 'low', kd: true, life: 66 }] },
    s2: { name: 'Furnace Charge', anim: 'rush', s: 15, a: 24, r: 24, dmg: 142, chip: 16, hs: 26, bs: 16, push: 640, h: 'mid', box: [0, 8, 44, 104], kd: true, move: [[15, 39, 620, 0]], armor: [4, 39], heavy: true, fx: 'fire' },
    s3: { name: 'Iron Grip', anim: 'grab', s: 8, a: 3, r: 32, dmg: 215, grab: true, box: [0, 30, 52, 96], h: 'mid', heavy: true },
    su: { name: 'Meltdown', anim: 'hammer', s: 16, a: 8, r: 40, dmg: 340, chip: 40, hs: 30, bs: 22, push: 500, h: 'mid', box: [-10, 0, 96, 130], launch: [300, 1200], armor: [0, 20], invuln: [0, 14], move: [[6, 16, 700, 0]], heavy: true, fx: 'fire', quake: true }
  },
  vex: {
    s1: { name: 'Knife Fan', anim: 'cast', s: 11, a: 1, r: 22, proj: [
      { at: 11, k: 'knife', x: 26, y: 72, vx: 800, vy: 70, w: 16, h: 8, dmg: 30, hs: 13, bs: 9, chip: 4, push: 120 },
      { at: 11, k: 'knife', x: 26, y: 62, vx: 860, w: 16, h: 8, dmg: 30, hs: 13, bs: 9, chip: 4, push: 120 },
      { at: 11, k: 'knife', x: 26, y: 52, vx: 800, vy: -55, w: 16, h: 8, dmg: 30, hs: 13, bs: 9, chip: 4, push: 120 }] },
    s2: { name: 'Shadow Step', anim: 'vanish', s: 14, a: 1, r: 13, tele: 14, invuln: [4, 20] },
    s3: { name: 'Talon Dive', anim: 'dive', s: 12, a: 34, r: 12, dmg: 102, chip: 10, hs: 22, bs: 14, push: 300, h: 'over', box: [-4, -4, 44, 48], move: [[2, 3, 260, 940], [12, 13, 720, -760]], land: 12, heavy: true },
    su: { name: 'Thousand Cuts', anim: 'flurry', s: 7, a: 42, r: 26, dmg: 46, chip: 6, hs: 20, bs: 11, push: 60, h: 'mid', box: [-6, 10, 56, 108], hits: [7, 13, 19, 25, 31, 37, 43, 47], finalLaunch: [320, 1000], invuln: [0, 10], move: [[7, 14, 1100, 0], [14, 46, 180, 0]], heavy: true }
  },
  oru: {
    s1: { name: 'Bell Toll', anim: 'cast', s: 20, a: 1, r: 28, proj: [{ at: 20, k: 'ring', x: 30, y: 36, vx: 370, w: 22, h: 62, dmg: 96, hs: 22, bs: 18, chip: 14, push: 440, life: 130 }] },
    s2: { name: 'Vault Kick', anim: 'vault', s: 14, a: 26, r: 12, dmg: 112, chip: 11, hs: 24, bs: 15, push: 420, h: 'over', box: [0, 6, 54, 72], kd: true, move: [[6, 7, 440, 1060]], land: 14, heavy: true },
    s3: { name: 'Staff Wheel', anim: 'spin', s: 8, a: 30, r: 18, dmg: 44, chip: 5, hs: 20, bs: 12, push: 240, h: 'mid', box: [-8, 18, 64, 108], hits: [8, 18, 28], eats: [6, 38], move: [[8, 34, 120, 0]] },
    su: { name: 'The Ninth Toll', anim: 'summon', s: 14, a: 30, r: 34, invuln: [0, 18], proj: [{ at: 14, k: 'bell', atFoe: true, y: 250, vy: -900, delay: 16, w: 74, h: 70, dmg: 330, hs: 30, bs: 20, chip: 40, push: 200, launch: [200, 1100], life: 60 }] }
  },
  maris: {
    s1: { name: 'Tide Whip', anim: 'whip', s: 13, a: 5, r: 24, dmg: 72, chip: 9, hs: 22, bs: 15, push: 360, h: 'mid', box: [20, 48, 132, 78], fx: 'water' },
    s2: { name: 'Riptide', anim: 'summon', s: 16, a: 1, r: 26, proj: [{ at: 16, k: 'geyser', atFoe: true, y: 0, delay: 16, w: 34, h: 132, dmg: 102, hs: 24, bs: 16, chip: 12, push: 0, launch: [60, 1100], life: 14 }] },
    s3: { name: 'Undertow', anim: 'slide', s: 8, a: 20, r: 16, dmg: 80, chip: 9, hs: 22, bs: 13, push: 120, h: 'low', box: [0, 0, 42, 30], kd: true, move: [[8, 28, 860, 0]], through: true, fx: 'water' },
    su: { name: 'Maelstrom', anim: 'summon', s: 12, a: 40, r: 30, invuln: [0, 14], proj: [{ at: 12, k: 'vortex', atFoe: true, y: 0, w: 104, h: 122, dmg: 44, hs: 24, bs: 12, chip: 8, push: 0, hits: 8, every: 6, life: 52, finalLaunch: [200, 1150] }] }
  },
  serrik: {
    s1: { name: 'Verdict', anim: 'slash', s: 18, a: 1, r: 27, proj: [{ at: 18, k: 'crescent', x: 34, y: 34, vx: 540, w: 18, h: 60, dmg: 92, hs: 22, bs: 15, chip: 12, push: 420 }] },
    s2: { name: 'Bulwark', anim: 'rush', s: 11, a: 16, r: 22, dmg: 112, chip: 12, hs: 24, bs: 16, push: 640, h: 'mid', box: [0, 14, 42, 104], kd: true, move: [[11, 27, 760, 0]], armor: [2, 27], heavy: true },
    s3: { name: 'Sentence', anim: 'leap', s: 20, a: 20, r: 14, dmg: 152, chip: 16, hs: 28, bs: 18, push: 300, h: 'over', box: [0, -4, 68, 84], launch: [220, 850], move: [[6, 7, 430, 1100], [22, 23, 200, -900]], land: 22, heavy: true },
    su: { name: 'Final Judgment', anim: 'flurry', s: 12, a: 32, r: 36, dmg: 104, chip: 14, hs: 26, bs: 14, push: 100, h: 'mid', box: [-4, 10, 72, 120], hits: [12, 22, 34], finalLaunch: [360, 1100], armor: [0, 20], invuln: [0, 14], move: [[12, 36, 480, 0]], heavy: true }
  },
  morvath: {
    s1: { name: 'Ash Orb', anim: 'cast', s: 17, a: 1, r: 24, proj: [{ at: 17, k: 'orb', x: 36, y: 62, vx: 410, w: 24, h: 24, dmg: 100, hs: 22, bs: 16, chip: 14, push: 420, home: 16, life: 150 }] },
    s2: { name: 'Grave Hands', anim: 'summon', s: 16, a: 1, r: 26, proj: [{ at: 16, k: 'hands', atFoe: true, y: 0, delay: 22, w: 46, h: 40, dmg: 110, hs: 24, bs: 16, chip: 14, push: 0, ht: 'low', launch: [40, 900], life: 14 }] },
    s3: { name: 'Cinder Blink', anim: 'vanish', s: 13, a: 1, r: 11, tele: 13, invuln: [3, 20] },
    su: { name: 'Cataclysm', anim: 'summon', s: 14, a: 50, r: 34, invuln: [0, 20], proj: [
      { at: 14, k: 'meteor', atFoe: true, dx: -40, y: 270, vy: -850, vx: 130, delay: 8, w: 46, h: 46, dmg: 120, hs: 28, bs: 18, chip: 20, push: 100, launch: [100, 800], life: 70 },
      { at: 28, k: 'meteor', atFoe: true, dx: 40, y: 270, vy: -850, vx: -130, delay: 8, w: 46, h: 46, dmg: 120, hs: 28, bs: 18, chip: 20, push: 100, launch: [100, 800], life: 70 },
      { at: 44, k: 'meteor', atFoe: true, dx: 0, y: 270, vy: -900, delay: 8, w: 56, h: 56, dmg: 160, hs: 30, bs: 20, chip: 30, push: 300, launch: [260, 1150], life: 70 }] }
  }
};

// Body and speed of each fighter. scale also grows hit boxes and the drawing.
export const BODY = {
  kael: { hp: 1000, walk: 230, back: 190, dash: 640, jump: 1140, jumpX: 300, scale: 1.0, power: 100 },
  nyra: { hp: 940, walk: 252, back: 215, dash: 680, jump: 1160, jumpX: 320, scale: 0.98, power: 96 },
  brakka: { hp: 1200, walk: 168, back: 140, dash: 500, jump: 1030, jumpX: 230, scale: 1.14, power: 108 },
  vex: { hp: 880, walk: 290, back: 240, dash: 780, jump: 1200, jumpX: 350, scale: 0.94, power: 92 },
  oru: { hp: 990, walk: 212, back: 185, dash: 600, jump: 1120, jumpX: 290, scale: 0.97, power: 100 },
  maris: { hp: 930, walk: 262, back: 225, dash: 700, jump: 1180, jumpX: 320, scale: 0.97, power: 95 },
  serrik: { hp: 1090, walk: 192, back: 160, dash: 560, jump: 1060, jumpX: 260, scale: 1.07, power: 101 },
  morvath: { hp: 1350, walk: 186, back: 165, dash: 600, jump: 1080, jumpX: 270, scale: 1.2, power: 108 }
};
export const FIGHTER_IDS = Object.keys(BODY);

export function moveOf(char, id) {
  return NORMALS[id] || SPECIALS[char][id];
}
