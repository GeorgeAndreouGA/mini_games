// A browser's copy of an online match. It looks like any other Match to the
// renderer and the interface: your own player moves and shoots at once, and
// everything else follows the server's snapshots, a tenth of a second behind.
import { buildMap } from '../map/build.js';
import { Match } from '../sim/match.js';
import { RADIUS, STAND, blocking } from '../sim/physics.js';
import { makeWeapon } from '../sim/weapons.js';
import { WEATHER } from '../sim/weather.js';
import { INPUT, decodeEvent, readRow, round2, round3 } from './protocol.js';

const BEHIND = 0.1;    // how far behind the server others are drawn, seconds
const SEND = 0.05;     // between position reports
const PATIENCE = 0.6;  // how long a prediction is trusted over an older snapshot

// Things this browser has already shown for its own player.
const PREDICTED = new Set(['shot', 'reload', 'switch', 'swing', 'buy', 'footstep', 'jump', 'land', 'dry', 'throw', 'plant-start', 'defuse-start']);
const KEEP = new Set(['round-start', 'round-end', 'halftime', 'match-end', 'planted', 'death']);

const turn = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

export class OnlineMatch extends Match {
  constructor({ start, map = buildMap(start.map), send }) {
    super({ map, perTeam: 5, spectate: true, sight: WEATHER[start.weather].sight });
    this.puppet = true;
    this.online = true;
    this.send = send;
    this.outbox = [];
    this.pending = [];
    this.frames = [];
    this.renderClock = null;
    this.trust = 0;
    this.sendIn = 0;
    this.epoch = null;
    this.seenRound = null;
    this.spawnYaw = 0;
    this.things = new Map(); // grenades and smokes by server number
    for (const a of this.actors) a.brain = null;
    this.player = this.actors[start.you];
    this.events = [];
    this.setRoster(start.roster);
    this.receive(start.snap);
    this.pending = [];
  }

  setRoster(list) {
    list.forEach(([name, bot], i) => {
      this.actors[i].name = name;
      this.actors[i].isBot = !!bot;
    });
  }

  emit(type, data) {
    super.emit(type, data);
    const a = this.player;
    if (!a || data.actor !== a) return;
    const at = () => round3(this.renderClock || 0);
    if (type === 'shot') this.outbox.push(['s', round3(data.aim.yaw), round3(data.aim.pitch), at()]);
    else if (type === 'swing') this.outbox.push(['k', data.heavy ? 1 : 0, round3(a.yaw), round3(a.pitch), at()]);
    else if (type === 'throw') this.outbox.push(['g', data.type, data.soft ? 1 : 0, round3(a.yaw), round3(a.pitch)]);
    else if (type === 'reload') this.outbox.push(['r']);
    else if (type === 'switch') this.outbox.push(['w', data.slot]);
    else if (type === 'buy') this.outbox.push(['b', data.id]);
    else return;
    this.trust = PATIENCE;
  }

  /* ---------------- from the server ---------------- */

  receive(snap) {
    this.phase = snap.ph;
    this.time = snap.tm;
    this.liveFor = snap.lf;
    this.round = snap.rd;
    this.score = snap.sc;
    this.sides = snap.sd;
    this.serverClock = snap.c;
    const rows = snap.a.map(readRow);
    this.frames.push({ c: snap.c, rows });
    if (this.frames.length > 24) this.frames.shift();

    const [state, x, y, z, timer, site, carrier] = snap.b;
    this.bomb = { state, pos: { x, y, z }, timer, site, carrier: this.actors[carrier] || null, defuser: null };

    rows.forEach((row, i) => {
      const a = this.actors[i];
      if (a === this.player) this.reconcile(a, row);
      else this.follow(a, row);
    });
    this.grenades = snap.g.map(([id, type, gx, gy, gz]) => {
      const g = this.things.get(id) || { type, pos: { x: gx, y: gy, z: gz } };
      g.to = { x: gx, y: gy, z: gz };
      this.things.set(id, g);
      return g;
    });
    this.smokes = snap.sm.map(([id, sx, sy, sz, radius, time]) => {
      const s = this.things.get(id) || { x: sx, y: sy, z: sz, radius };
      s.time = time;
      this.things.set(id, s);
      return s;
    });
    this.strategy.spotted = snap.sp.map(([team, id, sx, sz, age]) => ({ team, id, pos: { x: sx, z: sz }, time: (this.renderClock ?? snap.c) - age }));

    for (const event of snap.e) {
      const e = decodeEvent(event, this.actors);
      if (e.actor === this.player && PREDICTED.has(e.type)) continue;
      if (e.type === 'impact' && e.by === this.player.id) continue;
      if (e.type === 'flashed' && e.actor === this.player) this.player.flashTime = e.time;
      this.pending.push(e);
    }
    // A tab left in the background should not replay minutes of noise.
    if (this.pending.length > 120) this.pending = this.pending.filter((e) => KEEP.has(e.type));
  }

  /** Someone else: take the server's word for all of it. */
  follow(a, row) {
    const { x, y, z, yaw, pitch, vx, vz, primary, secondary, epoch, mag, reserve, he, flash, smoke, ...rest } = row;
    Object.assign(a, rest);
    this.equip(a, row);
    if (a.epochSeen !== epoch) {
      a.epochSeen = epoch;
      Object.assign(a.pos, { x, y, z });
      a.yaw = yaw;
    }
  }

  equip(a, row) {
    for (const slot of ['primary', 'secondary']) {
      if ((a.inventory[slot]?.id || '') !== row[slot]) a.inventory[slot] = row[slot] ? makeWeapon(row[slot]) : null;
    }
    a.inventory.he = row.he;
    a.inventory.flash = row.flash;
    a.inventory.smoke = row.smoke;
  }

  /** Your own player: keep what you predicted unless the server disagrees. */
  reconcile(a, row) {
    for (const key of ['team', 'hp', 'armor', 'helmet', 'kit', 'kills', 'deaths', 'hasBomb', 'alive']) a[key] = row[key];
    // The server moved you: a new round, or your position was not believed.
    if (row.epoch !== this.epoch) {
      this.epoch = row.epoch;
      Object.assign(a.pos, { x: row.x, y: row.y, z: row.z });
      a.vel.x = a.vel.y = a.vel.z = 0;
      this.outbox = [];
      if (this.seenRound === this.round) return;
      this.seenRound = this.round;
      this.equip(a, row);
      Object.assign(a, {
        money: row.money, active: row.active, yaw: row.yaw, pitch: 0, crouching: false, onGround: true,
        reloadTimer: 0, drawTimer: 0, fireTimer: 0, shots: 0, sinceShot: 9, scoped: 0, flashTime: 0, action: null, progress: 0
      });
      a.punch.pitch = a.punch.yaw = 0;
      this.spawnYaw = row.yaw;
      this.trust = 0;
      const held = a.inventory[a.active];
      if (held?.id) Object.assign(held, { mag: row.mag, reserve: row.reserve });
      return;
    }
    if (this.trust > 0) return;
    a.money = row.money;
    this.equip(a, row);
    const held = a.inventory[a.active];
    // Ammunition is left alone mid-burst, when the server is a few shots behind.
    if (held?.id && row.active === a.active && a.sinceShot > PATIENCE && a.reloadTimer <= 0 && row.reloadTimer <= 0) {
      held.mag = row.mag;
      held.reserve = row.reserve;
    }
  }

  /* ---------------- every step ---------------- */

  update(dt, cmd) {
    this.trust -= dt;
    this.time = Math.max(0, this.time - dt);
    this.liveFor += dt;
    if (this.phase === 'planted') this.bomb.timer = this.time;
    this.interpolate(dt);
    for (const s of this.smokes) s.time -= dt;
    for (const g of this.grenades) {
      for (const k of ['x', 'y', 'z']) g.pos[k] += (g.to[k] - g.pos[k]) * Math.min(1, dt * 22);
    }

    const me = this.player;
    if (me.alive && this.phase !== 'done') {
      this.applyCommand(me, cmd || { yaw: me.yaw, pitch: me.pitch }, dt);
      this.elbow(me);
      if (this.bomb.state === 'carried' && this.bomb.carrier === me) Object.assign(this.bomb.pos, me.pos);
    }
    this.sendIn -= dt;
    if (this.outbox.length || (me.alive && this.sendIn <= 0)) this.report(cmd);
  }

  /** Do not walk through people. */
  elbow(me) {
    for (const a of this.actors) {
      if (a === me || !a.alive || Math.abs(a.pos.y - me.pos.y) > 1.2) continue;
      const dx = me.pos.x - a.pos.x;
      const dz = me.pos.z - a.pos.z;
      const d = Math.hypot(dx, dz);
      const min = RADIUS * 1.8;
      if (d >= min || d < 1e-4) continue;
      const x = me.pos.x + (dx / d) * (min - d) * 0.5;
      const z = me.pos.z + (dz / d) * (min - d) * 0.5;
      if (blocking(this.grid, x, me.pos.y, me.pos.z, STAND) === null) me.pos.x = x;
      if (blocking(this.grid, me.pos.x, me.pos.y, z, STAND) === null) me.pos.z = z;
    }
  }

  interpolate(dt) {
    const latest = this.frames[this.frames.length - 1];
    const target = latest.c - BEHIND;
    if (this.renderClock === null || Math.abs(target - this.renderClock) > 0.5) this.renderClock = target;
    else this.renderClock += dt * (1 + Math.max(-0.25, Math.min(0.25, (target - this.renderClock) * 3)));
    this.clock = this.renderClock;

    let from = this.frames[0];
    let to = latest;
    for (const frame of this.frames) {
      if (frame.c <= this.renderClock) from = frame;
      else {
        to = frame;
        break;
      }
    }
    const span = to.c - from.c;
    const k = span > 0 ? Math.max(0, Math.min(1, (this.renderClock - from.c) / span)) : 1;
    for (const a of this.actors) {
      if (a === this.player && a.alive) continue;
      const p = from.rows[a.id];
      const q = to.rows[a.id];
      // A respawn between the two is a jump, not a walk.
      const t = p.epoch !== q.epoch && Math.hypot(q.x - p.x, q.z - p.z) > 2 ? 1 : k;
      a.pos.x = p.x + (q.x - p.x) * t;
      a.pos.y = p.y + (q.y - p.y) * t;
      a.pos.z = p.z + (q.z - p.z) * t;
      a.yaw = turn(p.yaw, q.yaw, t);
      a.pitch = p.pitch + (q.pitch - p.pitch) * t;
      a.vel.x = q.vx;
      a.vel.z = q.vz;
    }
  }

  report(cmd) {
    const me = this.player;
    this.sendIn = SEND;
    const use = cmd && (cmd.use || (me.active === 'bomb' && cmd.fire));
    this.send({
      c: this.epoch,
      p: [round2(me.pos.x), round2(me.pos.y), round2(me.pos.z)],
      v: [round2(me.vel.x), round2(me.vel.z)],
      a: [round3(me.yaw), round3(me.pitch)],
      f: (me.crouching ? INPUT.crouch : 0) | (me.onGround ? INPUT.ground : 0) | (use ? INPUT.use : 0) | (cmd?.walk ? INPUT.walk : 0),
      z: me.scoped,
      s: me.active,
      d: this.outbox.splice(0, 8)
    });
  }

  drain() {
    const out = this.pending.concat(this.events);
    this.pending = [];
    this.events = [];
    return out;
  }
}
