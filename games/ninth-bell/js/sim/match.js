// The fight itself. No drawing, no sound, no randomness and no floating point
// that could differ between machines: the same inputs give the same fight, which
// is what lets online play predict and roll back.
import { SUB, STAGE_W, MARGIN, MAX_GAP, GRAVITY, ROUND_FRAMES, WINS_NEEDED, B, ATTACK_BITS } from './consts.js';
import { BODY, moveOf } from './moves.js';

const HIST = 26;
const INTRO = 100;
const KO_FRAMES = 170;
const FINISH_FRAMES = 330;
const RITE_FRAMES = 230;

export function cloneState(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) {
    const out = new Array(v.length);
    for (let i = 0; i < v.length; i++) out[i] = cloneState(v[i]);
    return out;
  }
  const out = {};
  for (const k in v) out[k] = cloneState(v[k]);
  return out;
}

function newFighter(char, side) {
  const body = BODY[char];
  return {
    char, side,
    x: (STAGE_W / 2 + (side ? 90 : -90)) * SUB,
    y: 0, vx: 0, vy: 0,
    face: side ? -1 : 1,
    hp: body.hp, maxHp: body.hp,
    meter: 0,
    st: 'idle', t: 0,
    mv: '', done: 0, connected: false, airUsed: false,
    stun: 0, combo: 0, comboDmg: 0, freeze: 0, freezeWait: 0,
    prev: 0, buf: 0, bufT: 0, spBuf: 0, spDir: 0,
    hist: [],
    dashTap: 0, dashDir: 0,
    jx: 0, landT: 4
  };
}

// opts: { chars: [a, b], finisher: bool, hp: [scaleA, scaleB], meter: [a, b], rounds }
export function newMatch(opts) {
  const m = {
    f: 0,
    chars: opts.chars.slice(),
    phase: 'intro', pt: 0,
    round: 1, wins: [0, 0],
    need: opts.rounds || WINS_NEEDED,
    timer: ROUND_FRAMES,
    hitstop: 0, flash: 0, flashSide: 0,
    finisher: opts.finisher !== false,
    hpScale: opts.hp || [1, 1],
    startMeter: opts.meter || [0, 0],
    winner: -1, roundWinner: -1, rite: false, perfect: false,
    p: [newFighter(opts.chars[0], 0), newFighter(opts.chars[1], 1)],
    proj: [],
    nextProj: 1,
    stats: [{ hits: 0, maxCombo: 0, dmg: 0 }, { hits: 0, maxCombo: 0, dmg: 0 }]
  };
  setupRound(m);
  return m;
}

function setupRound(m) {
  for (let i = 0; i < 2; i++) {
    const meter = m.round === 1 ? m.startMeter[i] : m.p[i].meter;
    const f = newFighter(m.chars[i], i);
    f.maxHp = f.hp = Math.round(f.maxHp * m.hpScale[i]);
    f.meter = meter;
    m.p[i] = f;
  }
  m.proj = [];
  m.timer = ROUND_FRAMES;
  m.phase = 'intro';
  m.pt = 0;
  m.hitstop = 0;
  m.flash = 0;
  m.roundWinner = -1;
}

/* ── boxes ─────────────────────────────────────────────────────────────── */
const NEUTRAL = { idle: 1, walkf: 1, walkb: 1, crouch: 1, block: 1, cblock: 1 };

export function isCrouching(f) {
  if (f.st === 'crouch' || f.st === 'cblock') return true;
  if (f.st === 'attack' && f.y === 0) return !!moveOf(f.char, f.mv).crouch;
  if (f.st === 'blockstun' || f.st === 'hitstun') return f.jx === 1;
  return false;
}

// Where the fighter can be hit, or null while they cannot be.
export function hurtBox(f) {
  if (f.st === 'down' || f.st === 'getup' || f.st === 'thrown' || f.st === 'thrower' || f.st === 'collapsed') return null;
  if (f.st === 'attack') {
    const mv = moveOf(f.char, f.mv);
    if (mv.invuln && f.t >= mv.invuln[0] && f.t < mv.invuln[1]) return null;
  }
  const sc = BODY[f.char].scale;
  let w = 15, lo = 0, hi = 98;
  if (isCrouching(f)) { w = 18; hi = 64; }
  else if (f.y > 0) { w = 16; lo = 6; hi = 82; }
  if (f.st === 'attack' && f.mv === 'sweep') hi = 46;
  if (f.st === 'attack' && moveOf(f.char, f.mv).anim === 'slide') { w = 24; hi = 40; }
  return rect(f, -w * sc, lo * sc, w * sc, hi * sc);
}

function rect(f, back, bottom, front, top) {
  const x = f.x / SUB, y = f.y / SUB;
  const a = x + f.face * back, b = x + f.face * front;
  return { x0: Math.min(a, b), x1: Math.max(a, b), y0: y + bottom, y1: y + top };
}
const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

export function attackWindow(f) {
  if (f.st !== 'attack') return null;
  const mv = moveOf(f.char, f.mv);
  if (!mv.box) return null;
  if (mv.hits) {
    for (let i = 0; i < mv.hits.length; i++) {
      if (f.t >= mv.hits[i] && f.t < mv.hits[i] + 4) return { mv, index: i };
    }
    return null;
  }
  if (f.t >= mv.s && f.t < mv.s + mv.a) return { mv, index: 0 };
  return null;
}

function hitBox(f, mv) {
  const sc = BODY[f.char].scale;
  return rect(f, mv.box[0] * sc, mv.box[1] * sc, mv.box[2] * sc, mv.box[3] * sc);
}

/* ── input ─────────────────────────────────────────────────────────────── */
function relative(bits, face) {
  const fwd = face === 1 ? B.R : B.L;
  const back = face === 1 ? B.L : B.R;
  let d = 0;
  if (bits & fwd) d |= 1;
  if (bits & back) d |= 2;
  if (bits & B.D) d |= 4;
  if (bits & B.U) d |= 8;
  return d;
}

// Did the stick pass through these directions, in order, in the last frames?
function motion(hist, steps, within) {
  let k = steps.length - 1;
  for (let i = hist.length - 1, n = 0; i >= 0 && n < within; i--, n++) {
    if (steps[k](hist[i])) { k--; if (k < 0) return true; }
  }
  return false;
}
const down = (d) => (d & 4) && !(d & 3);
const downF = (d) => (d & 5) === 5;
const downB = (d) => (d & 6) === 6;
const fwdOnly = (d) => (d & 1) && !(d & 4);
const backOnly = (d) => (d & 2) && !(d & 4);

function readInput(f, bits) {
  const pressed = bits & ~f.prev;
  f.prev = bits;
  f.hist.push(relative(bits, f.face));
  if (f.hist.length > HIST) f.hist.shift();
  if (pressed & (ATTACK_BITS | B.SU)) { f.buf = pressed & (ATTACK_BITS | B.SU); f.bufT = 9; }
  if (pressed & B.SP) {
    f.spBuf = 9;
    const d = f.hist[f.hist.length - 1];
    f.spDir = d & 4 ? 2 : d & 2 ? 3 : 1;
  }
  // Double tap forward or back to dash.
  const d = f.hist[f.hist.length - 1];
  const before = f.hist.length > 1 ? f.hist[f.hist.length - 2] : 0;
  if (f.dashTap > 0) f.dashTap--;
  f.dashDir &= 15;
  for (const bit of [1, 2]) {
    if ((d & bit) && !(before & bit) && !(d & 4)) {
      if (f.dashTap > 0 && f.dashDir === bit) { f.dashDir = bit | 16; f.dashTap = 0; }
      else { f.dashDir = bit; f.dashTap = 13; }
    }
  }
  return pressed;
}

function eatBuffers(f) { f.buf = 0; f.bufT = 0; f.spBuf = 0; }

// Which special or super the player is asking for right now, or ''.
function wantedSpecial(f, bits) {
  const full = f.meter >= 100;
  if (full && ((f.bufT > 0 && (f.buf & B.SU)) || (f.spBuf > 0 && (bits & B.BL)))) return 'su';
  if (f.spBuf > 0) return f.spDir === 2 ? 's2' : f.spDir === 3 ? 's3' : 's1';
  if (f.bufT > 0) {
    const punch = f.buf & (B.LP | B.HP), kick = f.buf & (B.LK | B.HK);
    if (punch && motion(f.hist, [fwdOnly, down, downF], 18)) return 's2';
    if (punch && motion(f.hist, [down, downF, fwdOnly], 16)) return 's1';
    if (kick && motion(f.hist, [down, downB, backOnly], 16)) return 's3';
  }
  return '';
}

/* ── starting moves ────────────────────────────────────────────────────── */
function setState(f, st) {
  f.st = st;
  f.t = 0;
  if (st !== 'attack') { f.mv = ''; }
}

function startMove(m, f, o, id, ev) {
  const mv = moveOf(f.char, id);
  f.st = 'attack';
  f.t = 0;
  f.mv = id;
  f.done = 0;
  f.connected = false;
  eatBuffers(f);
  if (f.y === 0) { f.vx = 0; f.vy = 0; }
  if (id === 'su') {
    f.meter = 0;
    m.flash = 42;
    m.flashSide = f.side;
    ev.push({ type: 'super', side: f.side });
  } else if (id[0] === 's' && id !== 'sweep') {
    ev.push({ type: 'special', side: f.side, id });
  } else {
    ev.push({ type: 'whiff', side: f.side, heavy: !!mv.heavy });
  }
}

function tryNormal(m, f, o, bits, ev) {
  if (f.bufT <= 0) return false;
  const near = Math.abs(o.x - f.x) <= 46 * SUB && o.y === 0 && NEUTRAL[o.st];
  if (((bits & B.BL) && (f.buf & B.LP)) || ((f.buf & B.LP) && (f.buf & B.LK))) {
    if (near) { startMove(m, f, o, 'throw', ev); return true; }
  }
  const crouch = bits & B.D;
  let id = '';
  if (f.buf & B.HP) id = crouch ? 'uppercut' : 'hp';
  else if (f.buf & B.HK) id = crouch ? 'sweep' : 'hk';
  else if (f.buf & B.LP) id = crouch ? 'crlp' : 'lp';
  else if (f.buf & B.LK) id = crouch ? 'crlk' : 'lk';
  if (!id) return false;
  startMove(m, f, o, id, ev);
  return true;
}

function control(m, f, o, bits, pressed, ev) {
  f.face = o.x >= f.x ? 1 : -1;
  const d = relative(bits, f.face);
  const sp = wantedSpecial(f, bits);
  if (sp) { startMove(m, f, o, sp, ev); return; }
  if (tryNormal(m, f, o, bits, ev)) return;
  const body = BODY[f.char];
  if (bits & B.U) {
    setState(f, 'jumpstart');
    f.jx = d & 1 ? 1 : d & 2 ? -1 : 0;
    f.vx = 0;
    return;
  }
  if (bits & B.BL) { setState(f, bits & B.D ? 'cblock' : 'block'); f.vx = 0; return; }
  if (f.dashDir & 16) {
    const forward = f.dashDir & 1;
    f.dashDir = 0;
    setState(f, forward ? 'dashf' : 'dashb');
    ev.push({ type: 'dash', side: f.side });
    return;
  }
  let next = 'idle';
  f.vx = 0;
  if (bits & B.D) next = 'crouch';
  else if (d & 1) { next = 'walkf'; f.vx = f.face * body.walk; }
  else if (d & 2) { next = 'walkb'; f.vx = -f.face * body.back; }
  if (f.st !== next) setState(f, next);
  else f.t++;
}

/* ── one fighter, one frame ────────────────────────────────────────────── */
function land(f, frames) {
  f.y = 0; f.vy = 0; f.vx = 0;
  f.airUsed = false;
  setState(f, 'land');
  f.landT = frames;
}

function airborne(f) {
  f.vy -= GRAVITY;
  f.y += f.vy;
  f.x += f.vx;
}

function spawn(m, f, o, spec, ev) {
  const sc = BODY[f.char].scale;
  const p = {
    id: m.nextProj++, o: f.side, k: spec.k,
    x: f.x + f.face * Math.round((spec.x || 0) * sc) * SUB,
    y: Math.round((spec.y || 0) * sc) * SUB,
    vx: f.face * (spec.vx || 0),
    vy: spec.vy || 0,
    w: spec.w, h: spec.h,
    dmg: spec.dmg, hs: spec.hs, bs: spec.bs, chip: spec.chip || 0, push: spec.push || 0,
    ht: spec.ht || 'mid',
    kd: !!spec.kd, freeze: spec.freeze || 0, home: spec.home || 0,
    delay: spec.delay || 0, life: spec.life || 90, age: 0,
    hits: spec.hits || 1, every: spec.every || 0, cd: 0,
    lx: spec.launch ? spec.launch[0] : 0, ly: spec.launch ? spec.launch[1] : 0,
    fx: spec.finalLaunch ? spec.finalLaunch[0] : 0, fy: spec.finalLaunch ? spec.finalLaunch[1] : 0,
    face: f.face
  };
  if (spec.atFoe) {
    p.x = o.x + f.face * (spec.dx || 0) * SUB;
    p.x = Math.max(MARGIN * SUB, Math.min((STAGE_W - MARGIN) * SUB, p.x));
  }
  m.proj.push(p);
  ev.push({ type: 'spawn', side: f.side, k: spec.k });
}

function attackFrame(m, f, o, bits, ev) {
  const mv = moveOf(f.char, f.mv);
  f.t++;
  if (mv.move) {
    for (const [from, to, vx, vy] of mv.move) {
      if (f.t >= from && f.t < to) {
        f.vx = f.face * vx;
        if (vy) { f.vy = vy; if (f.y === 0) f.y = 1; }
      } else if (f.t === to && f.y === 0) f.vx = 0;
    }
  }
  if (mv.tele && f.t === mv.tele) {
    ev.push({ type: 'vanish', side: f.side, x: f.x });
    f.x = o.x + f.face * 46 * SUB;
    if (f.x < MARGIN * SUB || f.x > (STAGE_W - MARGIN) * SUB) f.x = o.x - f.face * 46 * SUB;
    f.face = o.x >= f.x ? 1 : -1;
    ev.push({ type: 'appear', side: f.side, x: f.x });
  }
  if (mv.proj) for (const spec of mv.proj) if (spec.at === f.t) spawn(m, f, o, spec, ev);
  if (mv.quake && f.t === mv.s) ev.push({ type: 'quake', side: f.side });

  // Cancels: once a move has touched the other fighter it may flow into another.
  if (f.connected && f.y === 0) {
    if (mv.cancel) {
      const sp = wantedSpecial(f, bits);
      if (sp) { startMove(m, f, o, sp, ev); return; }
    }
    if (mv.chain && f.bufT > 0 && f.t >= mv.s + mv.a - 1) {
      const crouch = bits & B.D;
      let id = '';
      if (f.buf & B.HP) id = crouch ? 'uppercut' : 'hp';
      else if (f.buf & B.HK) id = crouch ? 'sweep' : 'hk';
      else if (f.buf & B.LP) id = crouch ? 'crlp' : 'lp';
      else if (f.buf & B.LK) id = crouch ? 'crlk' : 'lk';
      if (id && mv.chain.includes(id)) { startMove(m, f, o, id, ev); return; }
    }
  }

  if (mv.air) {
    airborne(f);
    if (f.y <= 0) land(f, 6);
    return;
  }
  if (f.y > 0 || f.vy > 0) {
    airborne(f);
    if (f.y <= 0) { land(f, mv.land || 8); return; }
    if (f.t >= mv.s + mv.a + mv.r) { setState(f, 'jump'); f.airUsed = true; }
    return;
  }
  f.x += f.vx;
  if (!mv.move) f.vx = 0;
  if (f.t >= mv.s + mv.a + mv.r) { setState(f, 'idle'); f.vx = 0; }
}

function stepFighter(m, f, o, bits, canControl, ev) {
  const pressed = readInput(f, bits);
  if (f.freezeWait > 0) f.freezeWait--;
  if (f.freeze > 0) {
    f.freeze--;
    if (f.y > 0) { airborne(f); if (f.y <= 0) { f.y = 0; f.vy = 0; f.vx = 0; } }
    return;
  }
  const body = BODY[f.char];
  switch (f.st) {
    case 'idle': case 'walkf': case 'walkb': case 'crouch':
      if (canControl) control(m, f, o, bits, pressed, ev);
      else { f.vx = 0; if (f.st !== 'idle') setState(f, 'idle'); else f.t++; }
      if (NEUTRAL[f.st]) f.x += f.vx;
      break;
    case 'block': case 'cblock': {
      f.t++;
      if (!canControl) { setState(f, 'idle'); break; }
      f.face = o.x >= f.x ? 1 : -1;
      // Holding block still lets you special, super or throw out of it.
      const sp = wantedSpecial(f, bits);
      if (sp) { startMove(m, f, o, sp, ev); break; }
      if (tryNormal(m, f, o, bits, ev)) break;
      if (!(bits & B.BL)) { setState(f, bits & B.D ? 'crouch' : 'idle'); break; }
      const want = bits & B.D ? 'cblock' : 'block';
      if (f.st !== want) f.st = want;
      break;
    }
    case 'jumpstart':
      f.t++;
      if (f.t >= 4) {
        setState(f, 'jump');
        f.vy = body.jump;
        f.vx = f.face * f.jx * body.jumpX;
        f.y = 1;
        f.airUsed = false;
        ev.push({ type: 'jump', side: f.side });
      }
      break;
    case 'jump':
      f.t++;
      if (canControl && !f.airUsed && f.bufT > 0) {
        const id = f.buf & (B.HK | B.LK) ? 'jk' : f.buf & (B.LP | B.HP) ? 'jp' : '';
        if (id) {
          f.airUsed = true;
          startMove(m, f, o, id, ev);
          airborne(f);
          if (f.y <= 0) land(f, 6);
          break;
        }
      }
      airborne(f);
      if (f.y <= 0) land(f, 4);
      break;
    case 'land':
      f.t++;
      if (f.t >= f.landT) setState(f, 'idle');
      break;
    case 'dashf': case 'dashb': {
      f.t++;
      const dir = f.st === 'dashf' ? 1 : -1;
      f.vx = f.face * dir * (f.t < 11 ? body.dash : body.dash >> 2);
      f.x += f.vx;
      // A dash can be cut short by an attack.
      if (canControl && f.t > 6) {
        const sp = wantedSpecial(f, bits);
        if (sp) { startMove(m, f, o, sp, ev); break; }
        if (tryNormal(m, f, o, bits, ev)) break;
      }
      if (f.t >= (dir === 1 ? 15 : 18)) { setState(f, 'idle'); f.vx = 0; }
      break;
    }
    case 'attack':
      attackFrame(m, f, o, bits, ev);
      break;
    case 'hitstun': case 'blockstun':
      f.t++;
      f.x += f.vx;
      f.vx = Math.trunc(f.vx * 82 / 100);
      if (--f.stun <= 0) {
        f.combo = 0;
        f.comboDmg = 0;
        const blocking = f.st === 'blockstun' && (bits & B.BL);
        setState(f, blocking ? (bits & B.D ? 'cblock' : 'block') : 'idle');
        f.vx = 0;
      }
      break;
    case 'airhit':
      f.t++;
      airborne(f);
      if (f.y <= 0) {
        f.y = 0; f.vy = 0;
        f.vx = Math.trunc(f.vx / 2);
        setState(f, f.hp > 0 ? 'down' : 'collapsed');
        ev.push({ type: 'thud', side: f.side });
      }
      break;
    case 'down': case 'collapsed':
      f.t++;
      f.x += f.vx;
      f.vx = Math.trunc(f.vx * 80 / 100);
      if (f.st === 'down' && f.t >= 34) { setState(f, 'getup'); f.combo = 0; f.comboDmg = 0; }
      break;
    case 'getup':
      f.t++;
      if (f.t >= 22) setState(f, 'idle');
      break;
    default: // thrower, thrown, dizzy, win: moved by the match
      f.t++;
  }
  if (f.bufT > 0) f.bufT--;
  if (f.spBuf > 0) f.spBuf--;
}

/* ── throws ────────────────────────────────────────────────────────────── */
const THROW_HIT = 26, THROW_END = 46;

function stepThrow(m, ev) {
  for (let i = 0; i < 2; i++) {
    const f = m.p[i], o = m.p[1 - i];
    if (f.st !== 'thrower') continue;
    const mv = moveOf(f.char, f.mv || 'throw');
    if (o.st === 'thrown') {
      // Held in front, lifted, then slammed.
      const t = f.t;
      o.x = f.x + f.face * Math.round(t < 16 ? 30 : 30 - (t - 16)) * SUB;
      o.y = Math.round(t < 16 ? t * 2 : Math.max(0, 32 - (t - 16) * 3.2)) * SUB;
      o.face = -f.face;
      if (t >= THROW_HIT) {
        damage(m, f, o, Math.round(mv.dmg * BODY[f.char].power / 100));
        o.st = 'airhit'; o.t = 0; o.y = 100;
        o.vx = f.face * 420; o.vy = 620;
        m.hitstop = 12;
        ev.push({ type: 'hit', side: i, x: o.x / SUB, y: 30, heavy: true, fx: '' });
      }
    }
    if (f.t >= THROW_END) { f.st = 'idle'; f.t = 0; f.mv = ''; }
  }
}

/* ── damage and hits ───────────────────────────────────────────────────── */
function damage(m, attacker, d, amount) {
  d.hp = Math.max(0, d.hp - amount);
  attacker.meter = Math.min(100, attacker.meter + Math.round(amount / 14));
  d.meter = Math.min(100, d.meter + Math.round(amount / 20));
  const s = m.stats[attacker.side];
  s.dmg += amount;
  s.hits++;
}

// Returns 'miss' (nothing happened, try again next frame), 'block' or 'hit'.
function strike(m, a, d, info, ev) {
  if (d.st === 'collapsed' || d.st === 'thrown') return 'miss';
  const facing = d.x !== info.from ? (info.from > d.x ? 1 : -1) : d.face;

  if (d.st === 'attack') {
    const own = moveOf(d.char, d.mv);
    if (own.counter && d.t >= own.counter[0] && d.t < own.counter[1] && !info.grab && !info.projectile && !info.su) {
      d.face = facing;
      startMove(m, d, a, 'riposte', ev);
      m.hitstop = 14;
      ev.push({ type: 'counter', side: d.side, x: d.x / SUB, y: 70 });
      return 'block';
    }
  }

  const holding = d.st === 'block' || d.st === 'cblock' || d.st === 'blockstun';
  if (holding && !info.grab) {
    const low = isCrouching(d);
    const ok = info.ht === 'low' ? low : info.ht === 'over' ? !low : true;
    if (ok) {
      d.face = facing;
      d.jx = low ? 1 : 0;
      d.st = 'blockstun';
      d.t = 0;
      d.stun = info.bs;
      d.vx = -facing * Math.round(info.push * 0.75);
      if (info.chip) d.hp = Math.max(1, d.hp - info.chip);
      a.meter = Math.min(100, a.meter + 4);
      d.meter = Math.min(100, d.meter + 3);
      m.hitstop = Math.max(m.hitstop, info.heavy ? 8 : 5);
      ev.push({ type: 'block', side: a.side, x: (d.x / SUB) + facing * 14, y: info.hy });
      return 'block';
    }
  }

  if (d.st === 'attack') {
    const own = moveOf(d.char, d.mv);
    if (own.armor && d.t >= own.armor[0] && d.t < own.armor[1] && !info.grab) {
      damage(m, a, d, Math.max(1, Math.round(info.dmg / 2)));
      if (d.hp > 0) {
        m.hitstop = Math.max(m.hitstop, 7);
        ev.push({ type: 'armor', side: a.side, x: d.x / SUB, y: info.hy });
        return 'hit';
      }
    }
  }

  const juggled = d.st === 'airhit' || d.y > 0;
  const chained = d.st === 'hitstun' || d.st === 'airhit' || d.freeze > 0;
  d.combo = chained ? d.combo + 1 : 1;
  if (!chained) d.comboDmg = 0;
  const scale = Math.max(40, 112 - 12 * d.combo);
  const amount = Math.max(1, Math.round(info.dmg * BODY[a.char].power * Math.min(100, scale) / 10000));
  damage(m, a, d, amount);
  d.comboDmg += amount;
  if (d.combo > m.stats[a.side].maxCombo) m.stats[a.side].maxCombo = d.combo;
  d.face = facing;
  const wasFrozen = d.freeze > 0;
  d.freeze = 0;
  d.jx = isCrouching(d) ? 1 : 0;
  d.mv = '';

  if (info.freeze && !juggled && !wasFrozen && d.freezeWait === 0 && d.hp > 0) {
    d.freeze = info.freeze;
    d.freezeWait = info.freeze + 150;
    d.st = 'hitstun'; d.t = 0; d.stun = info.hs; d.vx = 0;
  } else if (d.hp <= 0) {
    d.st = 'airhit'; d.t = 0;
    d.y = Math.max(d.y, 100);
    d.vx = -facing * 330; d.vy = 760;
  } else if (info.ly || juggled || info.kd || wasFrozen) {
    d.st = 'airhit'; d.t = 0;
    d.y = Math.max(d.y, 100);
    let vx = info.ly ? info.lx : info.kd ? 300 : 210;
    let vy = info.ly ? info.ly : info.kd ? 560 : 620;
    // Long juggles fall faster and faster so nobody can be kept up forever.
    if (d.combo > 4) vy = Math.max(120, vy - (d.combo - 4) * 130);
    d.vx = -facing * vx; d.vy = vy;
  } else {
    d.st = 'hitstun'; d.t = 0; d.stun = info.hs;
    d.vx = -facing * info.push;
  }
  m.hitstop = Math.max(m.hitstop, info.heavy ? 12 : 7);
  ev.push({ type: 'hit', side: a.side, x: (d.x / SUB) + facing * 8, y: info.hy + d.y / SUB, heavy: info.heavy, fx: info.fx, combo: d.combo, dmg: d.comboDmg });
  return 'hit';
}

function meleeHits(m, ev) {
  const found = [];
  for (let i = 0; i < 2; i++) {
    const f = m.p[i], o = m.p[1 - i];
    if (f.freeze > 0) continue;
    const win = attackWindow(f);
    if (!win || (f.done & (1 << win.index))) continue;
    const box = hitBox(f, win.mv);
    const hurt = hurtBox(o);
    if (!hurt || !overlap(box, hurt)) continue;
    if (win.mv.grab && (o.y > 0 || o.st === 'hitstun' || o.st === 'blockstun')) continue;
    found.push({ f, o, win, box, hurt });
  }
  for (const { f, o, win, box, hurt } of found) {
    const mv = win.mv;
    if (f.st !== 'attack') continue; // both landed at once and this one was interrupted first
    f.done |= 1 << win.index;
    if (mv.grab) {
      if (o.st === 'attack' && moveOf(o.char, o.mv).grab) continue;
      f.st = 'thrower'; f.t = 0; f.vx = 0; f.connected = false;
      o.st = 'thrown'; o.t = 0; o.vx = 0; o.vy = 0; o.freeze = 0; o.mv = '';
      ev.push({ type: 'grab', side: f.side });
      continue;
    }
    const last = mv.hits && win.index === mv.hits.length - 1 && mv.finalLaunch;
    const hy = Math.round((Math.max(box.y0, hurt.y0) + Math.min(box.y1, hurt.y1)) / 2 - o.y / SUB);
    const result = strike(m, f, o, {
      from: f.x,
      dmg: mv.dmg, hs: mv.hs, bs: mv.bs, chip: mv.chip || 0, push: mv.push,
      ht: mv.h, kd: mv.kd, heavy: !!mv.heavy, fx: mv.fx || '', hy,
      lx: last ? mv.finalLaunch[0] : mv.launch ? mv.launch[0] : 0,
      ly: last ? mv.finalLaunch[1] : mv.launch ? mv.launch[1] : 0,
      su: f.mv === 'su'
    }, ev);
    if (result !== 'miss') {
      f.connected = true;
      // A blocked or landed hit near the wall pushes the attacker back instead.
      const edge = o.x <= (MARGIN + 6) * SUB || o.x >= (STAGE_W - MARGIN - 6) * SUB;
      if (edge && f.y === 0 && !mv.move) f.x -= f.face * Math.round(mv.push * 4);
    }
  }
}

function projectiles(m, ev) {
  for (const p of m.proj) {
    p.age++;
    if (p.delay > 0) { p.delay--; continue; }
    p.life--;
    const foe = m.p[1 - p.o];
    if (p.home) {
      const ty = foe.y + 50 * SUB;
      p.vy += ty > p.y ? p.home : -p.home;
      p.vy = Math.max(-200, Math.min(200, p.vy));
    }
    p.x += p.vx;
    p.y += p.vy;
    if ((p.k === 'bell' || p.k === 'meteor') && p.y <= 0) {
      p.y = 0; p.vy = 0; p.vx = 0;
      if (!p.landed) { p.landed = true; p.life = Math.min(p.life, 12); ev.push({ type: 'quake', side: p.o, x: p.x / SUB }); }
    }
    if (p.cd > 0) p.cd--;
  }
  // Staff Wheel knocks shots out of the air.
  for (const f of m.p) {
    if (f.st !== 'attack') continue;
    const mv = moveOf(f.char, f.mv);
    if (!mv.eats || f.t < mv.eats[0] || f.t > mv.eats[1]) continue;
    const box = hitBox(f, mv);
    for (const p of m.proj) {
      if (p.o !== f.side && p.delay === 0 && p.hits === 1 && overlap(box, projBox(p))) { p.life = 0; ev.push({ type: 'clash', x: p.x / SUB, y: p.y / SUB + p.h / 2 }); }
    }
  }
  for (let i = 0; i < m.proj.length; i++) {
    const a = m.proj[i];
    if (a.life <= 0 || a.delay > 0 || a.hits > 1) continue;
    for (let j = i + 1; j < m.proj.length; j++) {
      const b = m.proj[j];
      if (b.o === a.o || b.life <= 0 || b.delay > 0 || b.hits > 1) continue;
      if (overlap(projBox(a), projBox(b))) {
        a.life = 0; b.life = 0;
        ev.push({ type: 'clash', x: (a.x + b.x) / (2 * SUB), y: a.y / SUB + a.h / 2 });
      }
    }
  }
  for (const p of m.proj) {
    if (p.life <= 0 || p.delay > 0 || p.cd > 0 || p.hits <= 0) continue;
    const d = m.p[1 - p.o], a = m.p[p.o];
    const hurt = hurtBox(d);
    if (!hurt || !overlap(projBox(p), hurt)) continue;
    if (d.st === 'attack' && p.hits === 1) {
      const own = moveOf(d.char, d.mv);
      if (own.counter && d.t >= own.counter[0] && d.t < own.counter[1]) {
        p.o = d.side; p.vx = -p.vx; p.face = -p.face; p.life = 90;
        ev.push({ type: 'counter', side: d.side, x: d.x / SUB, y: 70 });
        m.hitstop = 8;
        continue;
      }
    }
    const last = p.hits === 1 && (p.fy || 0);
    const result = strike(m, a, d, {
      from: p.vx ? d.x - (p.vx > 0 ? 1 : -1) * SUB : a.x,
      dmg: p.dmg, hs: p.hs, bs: p.bs, chip: p.chip, push: p.push,
      ht: p.ht, kd: p.kd, heavy: p.dmg >= 90, fx: p.k, hy: Math.round(Math.min(90, p.y / SUB + p.h / 2)),
      lx: last ? p.fx : p.lx, ly: last ? p.fy : p.ly, freeze: p.freeze, projectile: true
    }, ev);
    if (result === 'miss') continue;
    p.hits--;
    p.cd = p.every;
    if (p.hits <= 0 && !['geyser', 'hands', 'bell', 'meteor'].includes(p.k)) p.life = 0;
    if (p.hits <= 0) p.cd = 999;
  }
  m.proj = m.proj.filter((p) => p.life > 0 && p.x > -60 * SUB && p.x < (STAGE_W + 60) * SUB);
}

export function projBox(p) {
  const x = p.x / SUB, y = p.y / SUB;
  return { x0: x - p.w / 2, x1: x + p.w / 2, y0: y, y1: y + p.h };
}

/* ── keeping the two apart and on the stage ────────────────────────────── */
function clampStage(f) {
  const lo = MARGIN * SUB, hi = (STAGE_W - MARGIN) * SUB;
  if (f.x < lo) f.x = lo;
  if (f.x > hi) f.x = hi;
}

function solid(f) {
  if (f.st === 'down' || f.st === 'collapsed' || f.st === 'thrown' || f.st === 'thrower') return false;
  if (f.st === 'attack') {
    const mv = moveOf(f.char, f.mv);
    if (mv.through && f.t >= mv.s && f.t < mv.s + mv.a) return false;
  }
  return true;
}

function separate(m) {
  const [a, b] = m.p;
  clampStage(a);
  clampStage(b);
  if (solid(a) && solid(b) && Math.abs(a.y - b.y) < 74 * SUB) {
    const need = Math.round(15 * BODY[a.char].scale + 15 * BODY[b.char].scale) * SUB;
    const gap = Math.abs(b.x - a.x);
    if (gap < need) {
      let dir = b.x > a.x ? 1 : b.x < a.x ? -1 : a.face;
      const half = Math.ceil((need - gap) / 2);
      a.x -= dir * half;
      b.x += dir * half;
      clampStage(a);
      clampStage(b);
      // Against a wall the other one takes the whole push.
      const left = need - Math.abs(b.x - a.x);
      if (left > 0) {
        const atWall = (f) => f.x <= MARGIN * SUB || f.x >= (STAGE_W - MARGIN) * SUB;
        if (atWall(a)) b.x += dir * left; else a.x -= dir * left;
      }
    }
  }
  const gap = Math.abs(b.x - a.x), max = MAX_GAP * SUB;
  if (gap > max) {
    const extra = gap - max;
    const dir = b.x > a.x ? 1 : -1;
    const aOut = a.vx * dir < 0, bOut = b.vx * dir > 0;
    if (aOut && !bOut) a.x += dir * extra;
    else if (bOut && !aOut) b.x -= dir * extra;
    else { a.x += dir * Math.ceil(extra / 2); b.x -= dir * Math.ceil(extra / 2); }
  }
}

/* ── rounds ────────────────────────────────────────────────────────────── */
function endRound(m, winner) {
  m.proj = [];
  m.roundWinner = winner;
  m.perfect = winner >= 0 && m.p[winner].hp === m.p[winner].maxHp;
  if (winner >= 0) m.wins[winner]++;
}

function checkKO(m, ev) {
  const [a, b] = m.p;
  const timeUp = m.timer <= 0;
  if (a.hp > 0 && b.hp > 0 && !timeUp) return;
  let winner = -1;
  const ra = a.hp / a.maxHp, rb = b.hp / b.maxHp;
  if (ra > rb) winner = 0; else if (rb > ra) winner = 1;
  const deciding = winner >= 0 && m.wins[winner] + 1 >= m.need;
  if (!timeUp && deciding && m.finisher && m.p[1 - winner].hp <= 0) {
    // The last round: the loser stands reeling and the winner may end it.
    const loser = m.p[1 - winner];
    m.phase = 'finish'; m.pt = 0;
    m.roundWinner = winner;
    loser.hp = 0;
    loser.st = 'dizzy'; loser.t = 0; loser.y = 0; loser.vx = 0; loser.vy = 0; loser.freeze = 0;
    const win = m.p[winner];
    eatBuffers(win);
    if (win.y === 0 && win.st !== 'idle') { setState(win, 'idle'); win.vx = 0; }
    m.proj = [];
    ev.push({ type: 'finishprompt', side: winner });
    return;
  }
  m.phase = 'ko'; m.pt = 0;
  endRound(m, winner);
  ev.push({ type: timeUp ? 'timeup' : 'ko', side: winner });
}

export function step(m, inputs) {
  const ev = [];
  m.f++;
  const [a, b] = m.p;

  if (m.flash > 0) {
    // The super freeze: everything holds its breath, but presses are remembered.
    m.flash--;
    for (let i = 0; i < 2; i++) if (i !== m.flashSide) readInput(m.p[i], inputs[i]);
    return ev;
  }
  if (m.hitstop > 0) {
    m.hitstop--;
    for (let i = 0; i < 2; i++) readInput(m.p[i], inputs[i]);
    return ev;
  }

  m.pt++;
  const phase = m.phase;

  if (phase === 'matchover') {
    for (const f of m.p) f.t++;
    return ev;
  }

  if (phase === 'rite') {
    for (const f of m.p) f.t++;
    if (m.pt >= RITE_FRAMES) {
      endRound(m, m.roundWinner);
      m.winner = m.roundWinner;
      m.phase = 'matchover'; m.pt = 0;
      const w = m.p[m.winner];
      w.st = 'win'; w.t = 0;
      ev.push({ type: 'matchover', side: m.winner });
    }
    return ev;
  }

  const canControl = [false, false];
  if (phase === 'fight') canControl[0] = canControl[1] = true;
  if (phase === 'finish') canControl[m.roundWinner] = true;

  if (phase === 'finish') {
    const w = m.p[m.roundWinner];
    const bits = inputs[m.roundWinner];
    if ((bits & ~w.prev) & (B.SP | B.SU)) {
      m.phase = 'rite'; m.pt = 0; m.rite = true;
      w.prev = bits;
      const l = m.p[1 - m.roundWinner];
      w.face = l.x >= w.x ? 1 : -1;
      l.face = -w.face;
      w.y = 0; w.vx = 0; w.vy = 0; w.st = 'rite'; w.t = 0; w.mv = '';
      l.st = 'dizzy'; l.t = 0;
      if (Math.abs(l.x - w.x) < 90 * SUB) w.x = l.x - w.face * 100 * SUB;
      clampStage(w);
      ev.push({ type: 'rite', side: m.roundWinner });
      return ev;
    }
  }

  for (let i = 0; i < 2; i++) stepFighter(m, m.p[i], m.p[1 - i], inputs[i], canControl[i], ev);
  stepThrow(m, ev);
  separate(m);
  projectiles(m, ev);
  if (phase === 'fight' || phase === 'finish') meleeHits(m, ev);
  for (const f of m.p) clampStage(f);

  if (phase === 'intro') {
    if (m.pt === 1) ev.push({ type: 'round', round: m.round });
    if (m.pt === 66) ev.push({ type: 'fight' });
    if (m.pt >= INTRO) { m.phase = 'fight'; m.pt = 0; }
  } else if (phase === 'fight') {
    if (m.timer > 0) m.timer--;
    checkKO(m, ev);
  } else if (phase === 'finish') {
    const l = m.p[1 - m.roundWinner];
    // Any ordinary blow, or waiting too long, simply drops them.
    if (l.st !== 'dizzy' || m.pt >= FINISH_FRAMES) {
      if (l.st === 'dizzy') { l.st = 'airhit'; l.t = 0; l.y = 100; l.vy = 300; l.vx = -l.face * 160; }
      m.phase = 'ko'; m.pt = 0;
      endRound(m, m.roundWinner);
      ev.push({ type: 'ko', side: m.roundWinner });
    }
  } else if (phase === 'ko') {
    const w = m.roundWinner;
    if (w >= 0 && m.pt > 50) {
      const f = m.p[w];
      if (f.st === 'idle' || f.st === 'walkf' || f.st === 'walkb' || f.st === 'crouch' || f.st === 'block') { setState(f, 'win'); f.vx = 0; }
    }
    if (m.pt >= KO_FRAMES) {
      if (w >= 0 && m.wins[w] >= m.need) {
        m.winner = w;
        m.phase = 'matchover'; m.pt = 0;
        ev.push({ type: 'matchover', side: w });
      } else if (m.round >= 5) {
        m.winner = m.wins[0] >= m.wins[1] ? 0 : 1;
        m.phase = 'matchover'; m.pt = 0;
        ev.push({ type: 'matchover', side: m.winner });
      } else {
        m.round++;
        setupRound(m);
      }
    }
  }
  return ev;
}

// A short fingerprint of everything that matters, to catch two games drifting apart.
export function hashState(m) {
  let h = 2166136261;
  const add = (n) => { h = Math.imul(h ^ (n | 0), 16777619) >>> 0; };
  add(m.f); add(m.timer); add(m.round); add(m.wins[0]); add(m.wins[1]); add(m.pt);
  for (const f of m.p) {
    add(f.x); add(f.y); add(f.vx); add(f.vy); add(f.hp); add(f.meter); add(f.t); add(f.stun); add(f.face);
    for (let i = 0; i < f.st.length; i++) add(f.st.charCodeAt(i));
  }
  for (const p of m.proj) { add(p.x); add(p.y); add(p.life); add(p.o); }
  return h;
}
