// The rules of a match, with no rendering: actors, shooting, grenades, the
// bomb, rounds and money. The game draws whatever `drain()` reports.
import { HALF, wx, wz } from '../map/layout.js';
import { createRayGrid } from './rays.js';
import { createNav } from './nav.js';
import { CROUCH, JUMP_SPEED, STAND, blocking, move, separate } from './physics.js';
import { DEFAULT_PISTOL, GEAR, GRENADES, WEAPONS, damageTo, makeWeapon, recoilStep } from './weapons.js';
import { createBrain } from './bots.js';

export const RULES = {
  freeze: 7, round: 115, bomb: 40, over: 5.5, plant: 3.2, defuse: 10, defuseKit: 5,
  buyWindow: 20, toWin: 7, halfAfter: 6, startMoney: 800, maxMoney: 16000
};

const BOT_NAMES = ['Vega', 'Rook', 'Nomad', 'Sable', 'Kestrel', 'Onyx', 'Mako', 'Dune', 'Cipher', 'Harrier'];
const EYE = 1.62;
const EYE_CROUCH = 1.15;

export const other = (team) => (team === 'raider' ? 'sentinel' : 'raider');
export const eyeOf = (a) => ({ x: a.pos.x, y: a.pos.y + (a.crouching ? EYE_CROUCH : EYE), z: a.pos.z });
export const forwardOf = (yaw, pitch = 0) => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });

const own = (table, key) => Object.prototype.hasOwnProperty.call(table, key);

/** The weapon, grenade or gear called `id`, and nothing else (ids come off the network). */
export const itemOf = (id) => [WEAPONS, GRENADES, GEAR].find((table) => own(table, id))?.[id];

/** Which of a map's bomb sites a position is in, or null. */
export function inSite(def, pos) {
  for (const [name, s] of Object.entries(def.sites)) {
    if (pos.x >= wx(s.c0) && pos.x <= wx(s.c1) && pos.z >= wz(s.r0) && pos.z <= wz(s.r1)) return name;
  }
  return null;
}

export const siteCentre = (def, name) => {
  const s = def.sites[name];
  return { x: wx((s.c0 + s.c1) / 2), z: wz((s.r0 + s.r1) / 2) };
};

function rayCylinder(o, d, x, z, y0, y1, r, max) {
  const ox = o.x - x;
  const oz = o.z - z;
  const a = d.x * d.x + d.z * d.z;
  if (a < 1e-8) return null;
  const b = ox * d.x + oz * d.z;
  const c = ox * ox + oz * oz - r * r;
  const disc = b * b - a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  if (t < 0 || t > max) return null;
  const y = o.y + d.y * t;
  return y >= y0 && y <= y1 ? t : null;
}

function raySphere(o, d, x, y, z, r, max) {
  const ox = o.x - x;
  const oy = o.y - y;
  const oz = o.z - z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const c = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t >= 0 && t <= max ? t : null;
}

/** Where a ray meets a soldier: { t, zone } or null. */
export function rayActor(o, d, a, max) {
  const low = a.crouching;
  const f = forwardOf(a.yaw);
  const y = a.pos.y;
  let best = null;
  const consider = (t, zone) => {
    if (t !== null && (!best || t < best.t)) best = { t, zone };
  };
  consider(raySphere(o, d, a.pos.x + f.x * 0.08, y + (low ? 1.15 : 1.63), a.pos.z + f.z * 0.08, 0.15, max), 'head');
  consider(rayCylinder(o, d, a.pos.x, a.pos.z, y + (low ? 0.55 : 0.9), y + (low ? 1.04 : 1.52), 0.28, max), 'body');
  consider(rayCylinder(o, d, a.pos.x, a.pos.z, y, y + (low ? 0.55 : 0.9), 0.23, max), 'legs');
  return best;
}

export class Match {
  constructor({ map, perTeam = 5, difficulty = 'normal', playerTeam = 'sentinel', spectate = false, rng = Math.random, sight = Infinity }) {
    this.map = map;
    this.sight = sight; // how far the weather lets anyone make somebody out
    // A browser's copy of an online match: it moves and shoots for its own
    // player straight away, while the server decides who is hurt.
    this.puppet = false;
    this.rng = rng;
    this.difficulty = difficulty;
    this.grid = createRayGrid(map.boxes.filter((b) => !b.ground), HALF);
    this.nav = createNav(this.grid, HALF);
    this.sides = [playerTeam, other(playerTeam)];
    this.score = [0, 0];
    this.streak = [0, 0];
    this.round = 0;
    this.events = [];
    this.clock = 0;
    this.actors = [];
    const names = [...BOT_NAMES].sort(() => rng() - 0.5);
    for (let squad = 0; squad < 2; squad++) {
      for (let i = 0; i < perTeam; i++) {
        const isPlayer = !spectate && squad === 0 && i === 0;
        this.actors.push({
          id: this.actors.length, squad, team: this.sides[squad], isBot: !isPlayer,
          name: isPlayer ? 'You' : names.pop() || 'Bot ' + this.actors.length,
          pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0,
          money: RULES.startMoney, kills: 0, deaths: 0, alive: false
        });
      }
    }
    this.player = spectate ? null : this.actors[0];
    for (const a of this.actors) {
      this.resetInventory(a);
      a.brain = a.isBot ? createBrain(this, a) : null;
    }
    this.nextRound();
  }

  emit(type, data) {
    this.events.push({ type, ...data });
  }

  drain() {
    const out = this.events;
    this.events = [];
    return out;
  }

  alive(team) {
    return this.actors.filter((a) => a.alive && a.team === team);
  }

  scoreOf(team) {
    return this.score[this.sides.indexOf(team)];
  }

  /* ---------------- rounds ---------------- */

  resetInventory(a) {
    a.inventory = { primary: null, secondary: makeWeapon(DEFAULT_PISTOL), knife: makeWeapon('knife'), he: 0, flash: 0, smoke: 0 };
    a.armor = 0;
    a.helmet = false;
    a.kit = false;
  }

  nextRound() {
    this.round++;
    if (this.round === RULES.halfAfter + 1) {
      this.sides.reverse();
      this.streak = [0, 0];
      for (const a of this.actors) {
        a.money = RULES.startMoney;
        this.resetInventory(a);
        a.alive = true;
      }
      this.emit('halftime', {});
    }
    const slots = { raider: 0, sentinel: 0 };
    for (const a of this.actors) {
      a.team = this.sides[a.squad];
      if (!a.alive && this.round > 1) this.resetInventory(a);
      const spots = this.map.def.spawns[a.team];
      const [col, row] = spots[slots[a.team]++ % spots.length];
      Object.assign(a, {
        alive: true, hp: 100, hasBomb: false, crouching: false, onGround: true, active: a.inventory.primary ? 'primary' : 'secondary',
        lastActive: 'knife', drawTimer: 0, fireTimer: 0, reloadTimer: 0, shots: 0, sinceShot: 9, scoped: 0, flashTime: 0,
        progress: 0, action: null, stride: 0, landSpeed: 0, fired: false
      });
      a.punch = { pitch: 0, yaw: 0 };
      a.pos.x = wx(col);
      a.pos.y = 0;
      a.pos.z = wz(row);
      a.vel.x = a.vel.y = a.vel.z = 0;
      a.yaw = this.map.def.spawnYaw[a.team];
      a.pitch = 0;
      for (const w of [a.inventory.primary, a.inventory.secondary]) {
        if (!w) continue;
        const def = WEAPONS[w.id];
        w.mag = def.mag;
        w.reserve = def.reserve;
      }
    }
    const raiders = this.alive('raider');
    const carrier = raiders[Math.floor(this.rng() * raiders.length)];
    this.bomb = { state: 'carried', carrier, pos: { ...carrier.pos }, timer: 0, site: null, defuser: null };
    carrier.hasBomb = true;
    this.grenades = [];
    this.smokes = [];
    this.phase = 'freeze';
    this.time = RULES.freeze;
    this.liveFor = 0;
    this.strategy = {
      site: this.rng() < 0.5 ? 'A' : 'B',
      spotted: []
    };
    for (const a of this.actors) if (a.brain) a.brain.newRound();
    this.emit('round-start', { round: this.round });
  }

  endRound(winner, reason) {
    if (this.phase === 'over' || this.phase === 'done') return;
    this.phase = 'over';
    this.time = RULES.over;
    const squad = this.sides.indexOf(winner);
    this.score[squad]++;
    const loser = 1 - squad;
    this.streak[loser] = Math.min(4, this.streak[loser] + 1);
    this.streak[squad] = Math.max(0, this.streak[squad] - 1);
    const winPay = reason === 'bomb' || reason === 'defuse' ? 3500 : 3250;
    const lossPay = 900 + 500 * this.streak[loser];
    const planted = this.bomb.state === 'planted' || this.bomb.state === 'exploded' || this.bomb.state === 'defused';
    for (const a of this.actors) {
      let pay = a.squad === squad ? winPay : lossPay;
      if (a.squad !== squad && a.team === 'raider' && planted) pay += 800;
      a.money = Math.min(RULES.maxMoney, a.money + pay);
    }
    this.emit('round-end', { winner, reason, squad });
  }

  matchWinner() {
    if (this.score[0] >= RULES.toWin) return 0;
    if (this.score[1] >= RULES.toWin) return 1;
    return this.round >= RULES.toWin * 2 - 1 ? (this.score[0] > this.score[1] ? 0 : 1) : null;
  }

  /* ---------------- buying ---------------- */

  canBuy(a) {
    if (!a.alive || (this.phase !== 'freeze' && !(this.phase === 'live' && this.liveFor < RULES.buyWindow))) return false;
    const [col, row] = this.map.def.spawns[a.team][0];
    return Math.hypot(a.pos.x - wx(col), a.pos.z - wz(row)) < 16;
  }

  priceOf(a, id) {
    const def = WEAPONS[id] || GRENADES[id] || GEAR[id];
    if (!def) return null;
    // The helmet upgrade is cheaper for someone already wearing a vest.
    if (id === 'helmet' && a.armor >= 100 && !a.helmet) return def.price - GEAR.armor.price;
    return def.price;
  }

  /** Why `id` cannot be bought right now, or null when it can. */
  refusal(a, id) {
    const def = itemOf(id);
    if (!def?.price) return 'Unknown item';
    if (!this.canBuy(a)) return 'Buy time is over';
    if (def.team && def.team !== a.team) return 'Not for your team';
    if (GRENADES[id]) {
      if (a.inventory[id] >= def.max) return 'Carrying the maximum';
      if (a.inventory.he + a.inventory.flash + a.inventory.smoke >= 4) return 'Carrying the maximum';
    }
    if (id === 'armor' && a.armor >= 100) return 'Already wearing it';
    if (id === 'helmet' && a.armor >= 100 && a.helmet) return 'Already wearing it';
    if (id === 'kit' && a.kit) return 'Already owned';
    if (WEAPONS[id] && (a.inventory.primary?.id === id || a.inventory.secondary?.id === id)) return 'Already owned';
    if (a.money < this.priceOf(a, id)) return 'Not enough money';
    return null;
  }

  buy(a, id) {
    if (this.refusal(a, id)) return false;
    a.money -= this.priceOf(a, id);
    if (GRENADES[id]) a.inventory[id]++;
    else if (id === 'armor') a.armor = 100;
    else if (id === 'helmet') {
      a.armor = 100;
      a.helmet = true;
    } else if (id === 'kit') a.kit = true;
    else {
      const slot = WEAPONS[id].slot;
      a.inventory[slot] = makeWeapon(id);
      this.switchTo(a, slot, true);
    }
    this.emit('buy', { actor: a, id });
    return true;
  }

  /* ---------------- weapons ---------------- */

  has(a, slot) {
    if (slot === 'bomb') return a.hasBomb;
    if (slot === 'he' || slot === 'flash' || slot === 'smoke') return a.inventory[slot] > 0;
    return !!a.inventory[slot];
  }

  weaponOf(a) {
    const item = a.inventory[a.active];
    return item && typeof item === 'object' ? item : null;
  }

  switchTo(a, slot, force) {
    if (!this.has(a, slot) || (slot === a.active && !force)) return;
    if (slot !== a.active) a.lastActive = a.active;
    a.active = slot;
    const w = this.weaponOf(a);
    a.drawTimer = w ? WEAPONS[w.id].draw : 0.5;
    a.reloadTimer = 0;
    a.scoped = 0;
    a.shots = 0;
    this.emit('switch', { actor: a, slot });
  }

  bestSlot(a) {
    return a.inventory.primary ? 'primary' : 'secondary';
  }

  reload(a) {
    const w = this.weaponOf(a);
    if (!w || a.reloadTimer > 0 || a.drawTimer > 0) return;
    const def = WEAPONS[w.id];
    if (!def.mag || w.mag >= def.mag || w.reserve <= 0) return;
    a.reloadTimer = def.reload;
    a.scoped = 0;
    this.emit('reload', { actor: a, weapon: w.id, empty: w.mag === 0 });
  }

  spreadOf(a, def) {
    const speed = Math.hypot(a.vel.x, a.vel.z);
    let spread = def.scope && a.scoped ? def.scopedSpread : def.spread;
    spread += def.moveSpread * Math.min(1, Math.max(0, speed - 1.2) / (def.speed - 1.2));
    if (!a.onGround) spread += 0.08;
    if (a.crouching) spread *= 0.65;
    return spread + Math.min(a.shots, 10) * def.spread * 0.3;
  }

  /** Fire once. `aim` is what an online player saw down their own sights. */
  shoot(a, w, aim = { yaw: a.yaw + a.punch.yaw, pitch: a.pitch + a.punch.pitch }) {
    const def = WEAPONS[w.id];
    w.mag--;
    a.fireTimer = def.interval;
    const spread = this.spreadOf(a, def);
    const r = spread * Math.sqrt(this.rng());
    const angle = this.rng() * Math.PI * 2;
    const pitch = aim.pitch + r * Math.sin(angle);
    const yaw = aim.yaw + (r * Math.cos(angle)) / Math.max(0.3, Math.cos(pitch));
    const origin = eyeOf(a);
    const dir = forwardOf(yaw, pitch);
    const end = this.trace(a, origin, dir, def, w.id);
    const step = recoilStep(def, a.shots);
    a.punch.pitch += step.pitch;
    a.punch.yaw += step.yaw;
    a.shots++;
    a.sinceShot = 0;
    if (def.scope) a.scoped = 0;
    this.emit('shot', { actor: a, weapon: w.id, origin, dir, end, aim });
    this.noise(a, origin);
  }

  /** Let the other side's bots hear something. */
  noise(source, pos, range = Infinity) {
    for (const t of this.actors) {
      if (!t.alive || !t.brain || t.team === source.team) continue;
      if (Math.hypot(t.pos.x - pos.x, t.pos.z - pos.z) <= range) t.brain.hear(pos);
    }
  }

  /** Follow a bullet through the world (and thin wood); returns where it stopped. */
  trace(shooter, origin, dir, def, weapon) {
    let { x, y, z } = origin;
    let strength = 1;
    let travelled = 0;
    for (let bounce = 0; bounce < 3; bounce++) {
      const wall = this.grid.cast(x, y, z, dir.x, dir.y, dir.z, 150);
      const box = this.grid.hitIndex;
      const normal = [...this.grid.normal];
      let hit = null;
      let victim = null;
      for (const t of this.actors) {
        if (!t.alive || t.team === shooter.team) continue;
        const h = rayActor({ x, y, z }, dir, t, wall);
        if (h && (!hit || h.t < hit.t)) {
          hit = h;
          victim = t;
        }
      }
      if (victim) {
        const point = { x: x + dir.x * hit.t, y: y + dir.y * hit.t, z: z + dir.z * hit.t };
        const { damage, armorLoss } = damageTo(victim, def, hit.zone, travelled + hit.t);
        this.damage(victim, Math.max(1, Math.round(damage * strength)), shooter, weapon, hit.zone, armorLoss, point);
        return point;
      }
      const point = { x: x + dir.x * wall, y: y + dir.y * wall, z: z + dir.z * wall };
      if (wall >= 150) return point;
      const kind = box >= 0 ? this.grid.boxes[box].kind : 'sand';
      this.emit('impact', { point, normal, kind, by: shooter.id });
      if (kind !== 'wood' || !def.wallbang) return point;
      // Punch through the crate or door and carry on, weaker.
      strength *= def.wallbang;
      const b = this.grid.boxes[box];
      let step = 0.05;
      while (step < 2.5) {
        const px = point.x + dir.x * step;
        const py = point.y + dir.y * step;
        const pz = point.z + dir.z * step;
        if (px < b.min[0] || px > b.max[0] || py < b.min[1] || py > b.max[1] || pz < b.min[2] || pz > b.max[2]) break;
        step += 0.08;
      }
      if (step >= 2.5) return point;
      x = point.x + dir.x * step;
      y = point.y + dir.y * step;
      z = point.z + dir.z * step;
      travelled += wall + step;
    }
    return { x, y, z };
  }

  stab(a, heavy) {
    const def = WEAPONS.knife;
    a.fireTimer = heavy ? 1.0 : def.interval;
    const f = forwardOf(a.yaw, a.pitch);
    const eye = eyeOf(a);
    let victim = null;
    let best = def.range;
    for (const t of this.actors) {
      if (!t.alive || t.team === a.team) continue;
      const to = { x: t.pos.x - eye.x, y: t.pos.y + 1 - eye.y, z: t.pos.z - eye.z };
      const flat = Math.hypot(to.x, to.z);
      const facing = (to.x * f.x + to.z * f.z) / (flat * Math.hypot(f.x, f.z) || 1);
      if (flat < best && facing > 0.6 && Math.abs(t.pos.y - a.pos.y) < 1.2 && this.grid.clear(eye, eyeOf(t))) {
        best = flat;
        victim = t;
      }
    }
    this.emit('swing', { actor: a, heavy, hit: !!victim });
    if (!victim) return;
    const theirs = forwardOf(victim.yaw);
    const behind = theirs.x * f.x + theirs.z * f.z > 0.5;
    let damage = behind ? def.backDamage : def.damage;
    if (heavy) damage = Math.round(damage * 1.6);
    if (victim.armor > 0) damage = Math.round(damage * 0.85);
    this.damage(victim, damage, a, 'knife', 'body', 0, { x: victim.pos.x, y: victim.pos.y + 1.2, z: victim.pos.z });
  }

  damage(victim, amount, attacker, weapon, zone, armorLoss, point) {
    if (this.puppet || !victim.alive || this.phase === 'done') return;
    victim.armor = Math.max(0, victim.armor - armorLoss);
    victim.hp -= amount;
    this.emit('hit', { victim, attacker, weapon, zone, damage: amount, point });
    if (victim.brain) victim.brain.hurt(attacker);
    if (victim.hp <= 0) this.kill(victim, attacker, weapon, zone === 'head');
  }

  kill(victim, attacker, weapon, headshot) {
    victim.hp = 0;
    victim.alive = false;
    victim.deaths++;
    victim.scoped = 0;
    victim.action = null;
    if (attacker && attacker !== victim && attacker.team !== victim.team) {
      attacker.kills++;
      const reward = WEAPONS[weapon]?.reward || 300;
      attacker.money = Math.min(RULES.maxMoney, attacker.money + reward);
    } else if (attacker === victim) {
      victim.kills--;
    }
    if (victim.hasBomb) {
      victim.hasBomb = false;
      this.bomb.state = 'dropped';
      this.bomb.carrier = null;
      this.bomb.pos = { x: victim.pos.x, y: victim.pos.y, z: victim.pos.z };
      this.emit('bomb-dropped', { actor: victim });
    }
    this.emit('death', { victim, attacker, weapon, headshot });
  }

  /* ---------------- grenades ---------------- */

  throwGrenade(a, type, soft) {
    a.inventory[type]--;
    // The server throws the real one.
    if (this.puppet) return this.emit('throw', { actor: a, type, soft });
    const dir = forwardOf(a.yaw, a.pitch + 0.08);
    const speed = soft ? 8 : 17;
    const eye = eyeOf(a);
    this.grenades.push({
      type, owner: a, fuse: GRENADES[type].fuse,
      pos: { x: eye.x + dir.x * 0.3, y: eye.y - 0.1, z: eye.z + dir.z * 0.3 },
      vel: { x: dir.x * speed + a.vel.x * 0.6, y: dir.y * speed + 1.5, z: dir.z * speed + a.vel.z * 0.6 }
    });
    // Do not let the throw start inside a wall.
    const g = this.grenades[this.grenades.length - 1];
    if (!this.grid.clear(eye, g.pos)) Object.assign(g.pos, eye);
    this.emit('throw', { actor: a, grenade: g, type, soft });
  }

  updateGrenades(dt) {
    for (const g of this.grenades) {
      g.fuse -= dt;
      g.vel.y -= 14 * dt;
      let left = dt;
      for (let i = 0; i < 3 && left > 1e-5; i++) {
        const speed = Math.hypot(g.vel.x, g.vel.y, g.vel.z);
        if (speed < 0.05) break;
        const d = { x: g.vel.x / speed, y: g.vel.y / speed, z: g.vel.z / speed };
        const dist = speed * left;
        const t = this.grid.cast(g.pos.x, g.pos.y, g.pos.z, d.x, d.y, d.z, dist + 0.06);
        if (t >= dist + 0.06) {
          g.pos.x += d.x * dist;
          g.pos.y += d.y * dist;
          g.pos.z += d.z * dist;
          break;
        }
        const travel = Math.max(0, t - 0.06);
        g.pos.x += d.x * travel;
        g.pos.y += d.y * travel;
        g.pos.z += d.z * travel;
        left -= travel / speed;
        const n = this.grid.normal;
        const into = g.vel.x * n[0] + g.vel.y * n[1] + g.vel.z * n[2];
        g.vel.x = (g.vel.x - 1.45 * into * n[0]) * 0.72;
        g.vel.y = (g.vel.y - 1.45 * into * n[1]) * 0.72;
        g.vel.z = (g.vel.z - 1.45 * into * n[2]) * 0.72;
        if (speed > 3) this.emit('bounce', { point: { ...g.pos } });
      }
      if (g.pos.y < 0.05) g.pos.y = 0.05;
      if (g.fuse <= 0) this.detonate(g);
    }
    this.grenades = this.grenades.filter((g) => g.fuse > 0);
    for (const s of this.smokes) s.time -= dt;
    this.smokes = this.smokes.filter((s) => s.time > 0);
  }

  detonate(g) {
    const at = { x: g.pos.x, y: g.pos.y + 0.15, z: g.pos.z };
    this.emit('detonate', { grenade: g.type, point: at });
    if (g.type === 'smoke') {
      this.smokes.push({ x: at.x, y: Math.max(0, g.pos.y - 0.1) + 1.4, z: at.z, radius: 3.4, time: 15 });
      return;
    }
    for (const a of this.actors) {
      if (!a.alive) continue;
      const eye = eyeOf(a);
      const dist = Math.hypot(eye.x - at.x, eye.y - at.y, eye.z - at.z);
      if (g.type === 'he') {
        if (dist > 8 || (a.team === g.owner.team && a !== g.owner)) continue;
        const open = this.grid.clear(at, eye) || this.grid.clear(at, { x: a.pos.x, y: a.pos.y + 0.6, z: a.pos.z });
        if (!open) continue;
        let damage = 105 * Math.max(0, 1 - dist / 8);
        const armorLoss = a.armor > 0 ? Math.ceil(damage * 0.2) : 0;
        if (a.armor > 0) damage *= 0.6;
        if (damage >= 1) this.damage(a, Math.round(damage), g.owner, 'he', 'body', armorLoss, eye);
      } else {
        if (dist > 22 || !this.grid.clear(at, eye)) continue;
        const f = forwardOf(a.yaw, a.pitch);
        const facing = ((at.x - eye.x) * f.x + (at.y - eye.y) * f.y + (at.z - eye.z) * f.z) / (dist || 1);
        const strength = Math.max(0.15, (facing + 0.35) / 1.35) * Math.min(1, 1.4 - dist / 22);
        const time = 3.6 * strength;
        if (time > a.flashTime) {
          a.flashTime = time;
          this.emit('flashed', { actor: a, time });
        }
      }
    }
  }

  smokeBetween(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const len2 = dx * dx + dy * dy + dz * dz || 1;
    return this.smokes.some((s) => {
      if (s.time > 14.2) return false;
      const t = Math.min(1, Math.max(0, ((s.x - a.x) * dx + (s.y - a.y) * dy + (s.z - a.z) * dz) / len2));
      return Math.hypot(a.x + dx * t - s.x, a.y + dy * t - s.y, a.z + dz * t - s.z) < s.radius * 0.85;
    });
  }

  /* ---------------- per tick ---------------- */

  applyCommand(a, cmd, dt) {
    a.yaw = cmd.yaw;
    a.pitch = Math.max(-1.5, Math.min(1.5, cmd.pitch));
    if (cmd.weapon) this.switchTo(a, cmd.weapon === 'last' ? a.lastActive : cmd.weapon);
    if (!this.has(a, a.active)) this.switchTo(a, this.bestSlot(a));

    if (cmd.crouch) a.crouching = true;
    else if (a.crouching && blocking(this.grid, a.pos.x, a.pos.y, a.pos.z, STAND) === null) a.crouching = false;

    this.useAction(a, cmd, dt);
    this.walk(a, cmd, dt);
    this.coolDown(a, dt);
    this.trigger(a, cmd);
  }

  /** Run, walk, crouch and jump. */
  walk(a, cmd, dt) {
    const frozen = this.phase === 'freeze';
    const w = this.weaponOf(a);
    const def = w ? WEAPONS[w.id] : null;
    let speed = def ? def.speed : 5.0;
    if (def?.scope && a.scoped) speed = def.scopedSpeed;
    if (cmd.walk) speed *= 0.52;
    if (a.crouching) speed *= 0.38;
    let mx = cmd.moveX || 0;
    let mz = cmd.moveZ || 0;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }
    if (frozen || a.action) mx = mz = 0;
    const sin = Math.sin(a.yaw);
    const cos = Math.cos(a.yaw);
    const wishX = (-sin * mz + cos * mx) * speed;
    const wishZ = (-cos * mz - sin * mx) * speed;
    const rate = a.onGround ? 38 : len ? 7 : 0;
    const dx = wishX - a.vel.x;
    const dz = wishZ - a.vel.z;
    const gap = Math.hypot(dx, dz);
    const change = Math.min(gap, rate * dt);
    if (gap > 1e-4) {
      a.vel.x += (dx / gap) * change;
      a.vel.z += (dz / gap) * change;
    }
    if (cmd.jump && a.onGround && !frozen && !a.action) {
      a.vel.y = JUMP_SPEED;
      a.onGround = false;
      this.emit('jump', { actor: a });
    }
    const bx = a.pos.x;
    const bz = a.pos.z;
    a.landSpeed = 0;
    move(this.grid, a, dt);
    if (a.landSpeed > 3.5) this.emit('land', { actor: a, speed: a.landSpeed });
    if (a.landSpeed > 10) this.damage(a, Math.round((a.landSpeed - 10) * 12), a, 'fall', 'legs', 0, a.pos);
    if (a.onGround) this.footsteps(a, Math.hypot(a.pos.x - bx, a.pos.z - bz), cmd.walk || a.crouching);
  }

  footsteps(a, distance, quiet) {
    a.stride += distance;
    if (a.stride <= 2.1) return;
    a.stride = 0;
    if (quiet) return;
    this.emit('footstep', { actor: a });
    this.noise(a, a.pos, 13);
  }

  /** Recoil settling, flash blindness, and the draw, fire and reload timers. */
  coolDown(a, dt) {
    const w = this.weaponOf(a);
    const def = w ? WEAPONS[w.id] : null;
    a.sinceShot += dt;
    if (a.sinceShot > Math.max(0.12, (def?.interval || 0) * 1.6)) {
      const fade = Math.exp(-dt * 9);
      a.punch.pitch *= fade;
      a.punch.yaw *= fade;
      if (a.sinceShot > 0.35) a.shots = 0;
    }
    if (a.flashTime > 0) a.flashTime -= dt;
    if (a.fireTimer > 0) a.fireTimer -= dt;
    if (a.drawTimer > 0) a.drawTimer -= dt;
    if (a.reloadTimer > 0) {
      a.reloadTimer -= dt;
      if (a.reloadTimer <= 0 && w) {
        const take = Math.min(def.mag - w.mag, w.reserve);
        w.mag += take;
        w.reserve -= take;
      }
    }
  }

  /** What the fire buttons and reload do. */
  trigger(a, cmd) {
    const frozen = this.phase === 'freeze';
    const w = this.weaponOf(a);
    const def = w ? WEAPONS[w.id] : null;
    const pressed = cmd.fire && !a.fired;
    const altPressed = cmd.alt && !a.alted;
    a.fired = !!cmd.fire;
    a.alted = !!cmd.alt;
    if (cmd.reload) this.reload(a);
    if (altPressed && def?.scope && a.drawTimer <= 0 && a.reloadTimer <= 0) a.scoped = (a.scoped + 1) % 3;
    if (frozen || a.drawTimer > 0 || a.action) return;

    if (a.active === 'he' || a.active === 'flash' || a.active === 'smoke') {
      if (pressed || altPressed) {
        this.throwGrenade(a, a.active, altPressed);
        this.switchTo(a, this.bestSlot(a), true);
      }
    } else if (a.active === 'knife') {
      if (a.fireTimer <= 0 && (cmd.fire || cmd.alt)) this.stab(a, !cmd.fire);
    } else if (w && a.fireTimer <= 0 && a.reloadTimer <= 0) {
      if (w.mag <= 0) {
        if (pressed) this.emit('dry', { actor: a });
        this.reload(a);
      } else if (cmd.fire && (def.auto || pressed)) {
        this.shoot(a, w);
      }
    }
  }

  /** Planting and defusing: holding "use" (or fire, with the bomb in hand). */
  useAction(a, cmd, dt) {
    let action = null;
    const steady = a.onGround && this.phase !== 'freeze';
    const wants = cmd.use || (a.active === 'bomb' && cmd.fire);
    if (steady && wants && a.hasBomb && this.phase === 'live' && inSite(this.map.def, a.pos)) action = 'plant';
    else if (steady && cmd.use && a.team === 'sentinel' && this.phase === 'planted') {
      const p = this.bomb.pos;
      const near = Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < 1.6 && Math.abs(a.pos.y - p.y) < 1.3;
      if (near && (!this.bomb.defuser || this.bomb.defuser === a)) action = 'defuse';
    }
    if (action !== a.action) {
      if (a.action === 'defuse' && this.bomb.defuser === a) this.bomb.defuser = null;
      a.action = action;
      a.progress = 0;
      if (action === 'plant') {
        this.switchTo(a, 'bomb');
        this.emit('plant-start', { actor: a });
      }
      if (action === 'defuse') {
        this.bomb.defuser = a;
        this.emit('defuse-start', { actor: a });
      }
    }
    if (!action) return;
    a.vel.x = a.vel.z = 0;
    a.progress += dt;
    if (this.puppet) return;
    if (action === 'plant' && a.progress >= RULES.plant) {
      a.action = null;
      a.hasBomb = false;
      this.bomb = { state: 'planted', carrier: null, pos: { x: a.pos.x, y: a.pos.y, z: a.pos.z }, timer: RULES.bomb, site: inSite(this.map.def, a.pos), defuser: null };
      this.phase = 'planted';
      this.time = RULES.bomb;
      a.money = Math.min(RULES.maxMoney, a.money + 300);
      this.switchTo(a, this.bestSlot(a), true);
      this.emit('planted', { actor: a, site: this.bomb.site });
    } else if (action === 'defuse' && a.progress >= this.defuseTime(a)) {
      a.action = null;
      this.bomb.state = 'defused';
      this.emit('defused', { actor: a });
      this.endRound('sentinel', 'defuse');
    }
  }

  defuseTime(a) {
    return a.kit ? RULES.defuseKit : RULES.defuse;
  }

  explode() {
    const p = this.bomb.pos;
    this.bomb.state = 'exploded';
    this.emit('explode', { point: { x: p.x, y: p.y + 0.4, z: p.z } });
    this.endRound('raider', 'bomb');
    for (const a of this.actors) {
      if (!a.alive) continue;
      const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z);
      if (d < 16) this.damage(a, Math.round(200 * (1 - d / 16)), null, 'bomb', 'body', 0, eyeOf(a));
    }
  }

  update(dt, playerCmd) {
    if (this.phase === 'done') return;
    this.clock += dt;
    for (const a of this.actors) {
      if (!a.alive) continue;
      const cmd = a === this.player ? playerCmd : a.brain?.think(dt);
      if (cmd) this.applyCommand(a, cmd, dt);
    }
    separate(this.grid, this.actors);
    this.updateGrenades(dt);

    const bomb = this.bomb;
    if (bomb.state === 'carried') Object.assign(bomb.pos, bomb.carrier.pos);
    if (bomb.state === 'dropped') {
      const taker = this.alive('raider').find((a) => Math.hypot(a.pos.x - bomb.pos.x, a.pos.z - bomb.pos.z) < 0.9 && Math.abs(a.pos.y - bomb.pos.y) < 1.2);
      if (taker) {
        taker.hasBomb = true;
        bomb.state = 'carried';
        bomb.carrier = taker;
        this.emit('bomb-taken', { actor: taker });
      }
    }

    this.time -= dt;
    if (this.phase === 'freeze') {
      if (this.time <= 0) {
        this.phase = 'live';
        this.time = RULES.round;
        this.emit('go', {});
      }
    } else if (this.phase === 'live') {
      this.liveFor += dt;
      if (!this.alive('raider').length) this.endRound('sentinel', 'elimination');
      else if (!this.alive('sentinel').length) this.endRound('raider', 'elimination');
      else if (this.time <= 0) this.endRound('sentinel', 'time');
    } else if (this.phase === 'planted') {
      bomb.timer = this.time;
      if (this.time <= 0) this.explode();
      else if (!this.alive('sentinel').length) this.endRound('raider', 'elimination');
    } else if (this.phase === 'over' && this.time <= 0) {
      const winner = this.matchWinner();
      if (winner === null) this.nextRound();
      else {
        this.phase = 'done';
        this.emit('match-end', { squad: winner });
      }
    }
  }
}

export { CROUCH, STAND };
