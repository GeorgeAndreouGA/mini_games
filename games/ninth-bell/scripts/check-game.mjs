// Headless checks run before every build: every move of every fighter can land,
// computer fighters finish real matches, and a rolled-back fight replays exactly.
import assert from 'node:assert/strict';
import { newMatch, step, cloneState, hashState } from '../js/sim/match.js';
import { createAI } from '../js/sim/ai.js';
import { createRollback } from '../js/net/rollback.js';
import { B, SUB } from '../js/sim/consts.js';
import { FIGHTER_IDS, SPECIALS, NORMALS, BODY, moveOf } from '../js/sim/moves.js';
import { frameFor } from '../js/art/anims.js';
import { solve } from '../js/art/rig.js';
import { propsFor } from '../js/art/looks.js';

let seed = 12345;
const random = () => {
  seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
  return seed / 4294967296;
};

function ready(chars, gap, meter = 0) {
  const m = newMatch({ chars, meter: [meter, meter] });
  while (m.phase !== 'fight') step(m, [0, 0]);
  m.p[0].x = (380 - gap / 2) * SUB;
  m.p[1].x = (380 + gap / 2) * SUB;
  return m;
}

// Press `bits` once and report whether the other fighter lost health.
function lands(char, script, gap, meter = 0, prep) {
  const m = ready([char, 'kael'], gap, meter);
  if (prep) prep(m);
  for (let i = 0; i < 200; i++) {
    step(m, [script(i, m), 0]);
    if (m.p[1].hp < m.p[1].maxHp) return true;
  }
  return false;
}

const at = (bits, when = 0) => (i) => (i === when || i === when + 1 ? bits : 0);
const jumpAttack = (bits) => (i, m) => (i < 2 ? B.U | B.R : m.p[0].st === 'jump' && m.p[0].vy < 500 ? bits : 0);

const inputs = {
  lp: at(B.LP), hp: at(B.HP), lk: at(B.LK), hk: at(B.HK),
  crlp: (i) => (i < 4 ? B.D | (i > 1 ? B.LP : 0) : 0),
  uppercut: (i) => (i < 4 ? B.D | (i > 1 ? B.HP : 0) : 0),
  crlk: (i) => (i < 4 ? B.D | (i > 1 ? B.LK : 0) : 0),
  sweep: (i) => (i < 4 ? B.D | (i > 1 ? B.HK : 0) : 0),
  jp: jumpAttack(B.LP), jk: jumpAttack(B.LK),
  throw: at(B.BL | B.LP)
};
const gaps = { throw: [34], jp: [70, 90, 110], jk: [80, 100, 120] };

for (const char of FIGHTER_IDS) {
  for (const id of Object.keys(NORMALS)) {
    const ok = (gaps[id] || [42, 50]).some((g) => lands(char, inputs[id], g));
    assert.ok(ok, `${char} ${id} never lands`);
  }
  const special = { s1: at(B.SP), s2: (i) => (i < 3 ? B.D | (i > 0 ? B.SP : 0) : 0), s3: (i) => (i < 3 ? B.L | (i > 0 ? B.SP : 0) : 0), su: at(B.SU) };
  for (const slot of ['s1', 's2', 's3', 'su']) {
    const mv = SPECIALS[char][slot];
    if (mv.counter || mv.tele) continue;
    const ok = [42, 60, 90, 120, 160, 220].some((g) => lands(char, special[slot], g, 100));
    assert.ok(ok, `${char} ${slot} (${mv.name}) never lands`);
  }
}

// Holding block stops a jab; a sweep needs a crouching block.
{
  const jab = ready(['kael', 'kael'], 44);
  for (let i = 0; i < 40; i++) step(jab, [i < 2 ? B.LP : 0, B.BL]);
  assert.equal(jab.p[1].hp, jab.p[1].maxHp, 'standing block stops a jab');
  const low = ready(['kael', 'kael'], 48);
  for (let i = 0; i < 40; i++) step(low, [i < 3 ? B.D | (i > 0 ? B.HK : 0) : 0, B.BL]);
  assert.ok(low.p[1].hp < low.p[1].maxHp, 'a sweep goes under a standing block');
}

// Nyra's mirror answers a punch.
{
  const m = ready(['kael', 'nyra'], 44);
  for (let i = 0; i < 80; i++) step(m, [i > 6 && i < 9 ? B.LP : 0, i < 3 ? B.R | (i ? B.SP : 0) : 0]);
  assert.ok(m.p[0].hp < m.p[0].maxHp, 'counter hits back');
}

// Computer against computer: matches end, and every phase behaves.
let matches = 0, rites = 0, frames = 0;
const wins = {};
for (let n = 0; n < 48; n++) {
  const chars = [FIGHTER_IDS[n % 8], FIGHTER_IDS[(n * 3 + 1 + Math.floor(n / 8)) % 8]];
  const m = newMatch({ chars });
  const ai = [createAI(n % 3 ? 'hard' : 'normal', random), createAI('hard', random)];
  for (let i = 0; i < 60 * 60 * 9 && m.phase !== 'matchover'; i++) {
    step(m, [ai[0].think(m, 0), ai[1].think(m, 1)]);
    for (const f of m.p) {
      assert.ok(Number.isInteger(f.x) && Number.isInteger(f.y) && Number.isInteger(f.hp), `whole numbers (${f.char} ${f.st} ${f.mv} ${f.x},${f.y},${f.hp})`);
      assert.ok(f.y >= 0 && f.hp >= 0 && f.x >= 0 && f.x <= 760 * SUB, `${f.char} stays on the stage: ${f.st} ${f.mv} t${f.t} x${f.x} y${f.y} hp${f.hp}`);
    }
    frames++;
  }
  assert.equal(m.phase, 'matchover', `match ${chars} ends (round ${m.round}, ${m.wins})`);
  matches++;
  if (m.rite) rites++;
  wins[m.chars[m.winner]] = (wins[m.chars[m.winner]] || 0) + 1;
}

// Rollback: guess the other side's buttons, rewind when wrong, same result.
{
  const ai = [createAI('hard', random), createAI('hard', random)];
  const live = newMatch({ chars: ['vex', 'maris'] });
  const log = [];
  for (let i = 0; i < 2400; i++) {
    const pair = [ai[0].think(live, 0), ai[1].think(live, 1)];
    log.push(pair);
    step(live, pair);
  }
  const m = newMatch({ chars: ['vex', 'maris'] });
  let confirmed = cloneState(m);
  let cur = m;
  const LAG = 9;
  for (let i = 0; i < log.length; i++) {
    const known = i - LAG;
    const guess = known >= 0 ? log[known][1] : 0;
    step(cur, [log[i][0], guess]);
    if (known >= 0) {
      step(confirmed, log[known]);
      cur = cloneState(confirmed);
      for (let j = known + 1; j <= i; j++) step(cur, [log[j][0], log[known][1]]);
    }
  }
  for (let j = log.length - LAG; j < log.length; j++) step(confirmed, log[j]);
  assert.equal(hashState(confirmed), hashState(live), 'a rolled-back fight matches the straight one');
}

// The netcode itself: two players, each with their own copy, over a slow and
// uneven line. Their agreed states must match and never drift.
for (const lag of [1, 5, 11]) {
  const ai = [createAI('hard', random), createAI('hard', random)];
  const wire = [[], []];
  const sides = [0, 1].map((side) => createRollback({
    match: newMatch({ chars: ['kael', 'brakka'] }), side,
    send: (msg) => wire[1 - side].push({ msg: structuredClone(msg), at: 0 })
  }));
  let now = 0, rewinds = 0;
  for (; now < 3000; now++) {
    for (let side = 0; side < 2; side++) {
      // Messages arrive in order, each after the lag plus a little jitter.
      for (const m of wire[side]) if (!m.at) m.at = now + lag + Math.floor(random() * 4);
      while (wire[side].length && wire[side][0].at <= now) sides[side].receive(wire[side].shift().msg);
      sides[side].tick(ai[side].think(sides[side].state, side));
    }
  }
  for (let side = 0; side < 2; side++) wire[side].splice(0).forEach((m) => sides[side].receive(m.msg));
  for (const s of sides) { s.idle(); assert.equal(s.desync, false, `no drift at lag ${lag}`); rewinds += s.rollbacks; }
  const [a, b] = sides.map((s) => s.confirmed);
  assert.ok(Math.abs(a.f - b.f) <= 30, `both sides keep up at lag ${lag}`);
  if (a.f === b.f) assert.equal(hashState(a), hashState(b), `same fight on both sides at lag ${lag}`);
  assert.ok(a.f > 2000, `the fight keeps moving at lag ${lag}`);
  assert.ok(lag < 3 || rewinds > 0, 'a slow line makes it rewind');
}

// Animation: every state of every fighter can be posed, posing never writes to
// the fight (online play depends on that), and a frame's name always stands for
// the same picture, because pictures are kept by name.
const pictures = new Map();
function posed(state) {
  const f = Object.freeze({ side: 0, mv: '', t: 0, x: 38000, y: 0, vy: 0, face: 1, stun: 0, jx: 0, combo: 0, hp: 500, landT: 4, airUsed: false, ...state });
  const [name, build] = frameFor(f);
  const pose = build();
  const joints = solve(propsFor(f.char), pose);
  const where = `${f.char} ${f.st} ${f.mv} t${f.t}`;
  assert.ok(Object.values(joints.head).every(Number.isFinite), `posed: ${where}`);
  for (const limb of [joints.armN, joints.armF]) assert.ok(limb.hand.every(Number.isFinite), `arms: ${where}`);
  for (const limb of [joints.legN, joints.legF]) assert.ok(limb.toe.every(Number.isFinite), `legs: ${where}`);
  const key = `${f.char}|${name}`, picture = JSON.stringify(pose);
  if (pictures.has(key)) assert.equal(picture, pictures.get(key), `one name, one picture: ${key} (${where})`);
  else pictures.set(key, picture);
}

for (const char of FIGHTER_IDS) {
  for (const mv of [...Object.keys(NORMALS), ...Object.keys(SPECIALS[char])]) {
    const { s, a, r } = moveOf(char, mv);
    for (let t = 0; t <= s + a + r; t++) posed({ char, st: 'attack', mv, t });
  }
  for (let t = 0; t < 130; t++) {
    for (const st of ['idle', 'crouch', 'jumpstart', 'dashf', 'dashb', 'block', 'cblock', 'airhit', 'thrown', 'down', 'collapsed', 'getup', 'dizzy', 'thrower', 'win', 'rite']) posed({ char, st, t });
    posed({ char, st: 'walkf', t, x: 30000 + t * BODY[char].walk });
    posed({ char, st: 'walkb', t, x: 30000 - t * BODY[char].back, face: -1 });
  }
  for (let t = 0; t <= 18; t++) posed({ char, st: 'land', t, landT: 18 });
  for (let vy = -BODY[char].jump; vy <= BODY[char].jump; vy += 20) {
    for (const jx of [-1, 0, 1]) for (const airUsed of [false, true]) posed({ char, st: 'jump', vy, jx, airUsed });
  }
  for (let stun = 1; stun <= 60; stun++) {
    for (let t = 0; t < stun; t++) {
      for (const jx of [0, 1]) posed({ char, st: 'blockstun', t, stun: stun - t, jx });
      for (const combo of [1, 2, 3]) posed({ char, st: 'hitstun', t, stun: stun - t, combo });
      posed({ char, st: 'hitstun', t, stun: stun - t, jx: 1 });
    }
  }
}

console.log(`check-game: ${matches} computer matches (${rites} last rites, ${Math.round(frames / matches / 60)}s each on average), every move lands, rollback agrees, ${pictures.size} animation frames pose cleanly`);
if (process.env.VERBOSE) console.log(wins);
