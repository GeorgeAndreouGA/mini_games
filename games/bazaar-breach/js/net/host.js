// The server's side of an online match (run by realtime/games/bazaar-breach.js).
// It owns the rules and the bots: players take over bots' places, send where
// they are and what they did, and get back what happened.
//
// Players move themselves (checked here against walls and running speed);
// money, ammunition, hits and rounds are all decided here.
import { buildMap } from '../map/build.js';
import { MAP_IDS } from '../map/maps/index.js';
import { HALF } from '../map/layout.js';
import { createBrain } from '../sim/bots.js';
import { Match, RULES } from '../sim/match.js';
import { CROUCH, RADIUS, blocking } from '../sim/physics.js';
import { GRENADES, WEAPONS, makeWeapon } from '../sim/weapons.js';
import { WEATHER, WEATHER_IDS } from '../sim/weather.js';
import { INPUT, encodeEvent, roster, snapshot } from './protocol.js';

const DT = 1 / 30;
const PER_TEAM = 5;
const BETWEEN_MATCHES = 12000;
const REWIND = 0.35;      // the most a shot may look back, seconds
const FASTEST = 6.5;      // metres a second, a little over the knife's sprint
const BUNCHED = 2.5;      // metres allowed at once, when messages arrive together
const SLOTS = ['primary', 'secondary', 'knife', 'he', 'flash', 'smoke', 'bomb'];

const maps = new Map();
const mapFor = (id) => maps.get(id) || maps.set(id, buildMap(id)).get(id);
const numbers = (list, length) => Array.isArray(list) && list.length === length && list.every((v) => Number.isFinite(v));
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

export function createHost(room, { rng = Math.random } = {}) {
  const seats = new Map(); // player id -> seat
  const epochs = [];       // bumped whenever the server moves someone
  let match = null;
  let mapId = null;
  let weather = null;
  let history = [];
  let pending = [];
  let waiting = 0;         // ms until the next match, once one is over
  let backlog = 0;

  const another = (list, last) => {
    const rest = list.filter((id) => id !== last);
    return rest[Math.floor(rng() * rest.length)];
  };

  const actorOf = (seat) => match.actors[seat.actor];
  const moved = (actor) => { epochs[actor.id] = (epochs[actor.id] || 0) + 1; };

  /* ---------------- who sits where ---------------- */

  function sit(seat) {
    const humans = [0, 0];
    for (const other of seats.values()) if (other !== seat && other.actor !== null) humans[actorOf(other).squad]++;
    const wanted = Math.max(0, match.sides.indexOf(seat.team));
    const squad = humans[wanted] <= humans[1 - wanted] ? wanted : 1 - wanted;
    const bots = match.actors.filter((a) => a.squad === squad && a.isBot);
    const actor = bots.find((a) => a.alive) || bots[0];
    if (!actor) return;
    for (const a of match.actors) {
      if (a !== actor && a.isBot && a.name.toLowerCase() === seat.name.toLowerCase()) a.name = `${a.name} 2`;
    }
    Object.assign(actor, { isBot: false, brain: null, name: seat.name, kills: 0, deaths: 0 });
    // At the very start, the bot's shopping is undone so you can do your own.
    if (match.round === 1 && match.phase === 'freeze') {
      match.resetInventory(actor);
      Object.assign(actor, { money: RULES.startMoney, active: 'secondary' });
    } else {
      // Joining later, you get the bot's gear, loaded, and something to spend.
      for (const w of [actor.inventory.primary, actor.inventory.secondary]) {
        if (w) Object.assign(w, makeWeapon(w.id));
      }
      actor.money = Math.max(actor.money, RULES.startMoney);
    }
    seat.actor = actor.id;
    seat.use = false;
    seat.movedAt = match.clock;
    seat.reach = 1;
    moved(actor);
  }

  function stand(seat) {
    if (seat.actor === null) return;
    const actor = actorOf(seat);
    Object.assign(actor, { isBot: true, name: actor.botName, action: null });
    if (match.bomb.defuser === actor) match.bomb.defuser = null;
    actor.brain = createBrain(match, actor);
    actor.brain.newRound();
    seat.actor = null;
  }

  const welcome = (seat) => room.send(seat.id, 'start', {
    map: mapId, weather, you: seat.actor, roster: roster(match), snap: snapshot(match, epochs)
  });

  function newMatch() {
    mapId = another(MAP_IDS, mapId);
    weather = another(WEATHER_IDS, weather);
    match = new Match({ map: mapFor(mapId), perTeam: PER_TEAM, spectate: true, rng, sight: WEATHER[weather].sight });
    for (const a of match.actors) a.botName = a.name;
    match.drain();
    history = [];
    pending = [];
    waiting = 0;
    for (const seat of seats.values()) seat.actor = null;
    for (const seat of seats.values()) sit(seat);
    for (const seat of seats.values()) welcome(seat);
  }

  /** Seat whoever is new in the room and hand back the places of those gone. */
  function sync(players) {
    const here = new Set(players.map((p) => p.id));
    let changed = false;
    for (const [id, seat] of seats) {
      if (here.has(id)) continue;
      if (match) stand(seat);
      seats.delete(id);
      changed = true;
    }
    const fresh = [];
    for (const player of players) {
      if (seats.has(player.id)) continue;
      const team = player.profile?.team === 'raider' ? 'raider' : 'sentinel';
      const seat = { id: player.id, name: player.name, team, actor: null, use: false, credit: 1, creditAt: 0, movedAt: 0, reach: 1 };
      seats.set(player.id, seat);
      fresh.push(seat);
      changed = true;
    }
    if (!match) {
      if (seats.size) newMatch();
      return;
    }
    for (const seat of fresh) sit(seat);
    if (changed) room.broadcast('roster', roster(match));
    for (const seat of fresh) welcome(seat);
  }

  /* ---------------- what players send ---------------- */

  /** Accept a new position if it could have been walked, else put them back. */
  function place(seat, a, data) {
    const [x, y, z] = data.p;
    seat.reach = Math.min(BUNCHED, seat.reach + FASTEST * Math.max(0, match.clock - seat.movedAt));
    seat.movedAt = match.clock;
    const frozen = match.phase === 'freeze';
    const step = Math.hypot(x - a.pos.x, z - a.pos.z);
    const height = data.f & INPUT.crouch ? CROUCH : 1.7;
    const possible = step <= (frozen ? 0.3 : seat.reach) && Math.abs(y - a.pos.y) < 1.8 &&
      Math.abs(x) < HALF && Math.abs(z) < HALF && y > -0.05 &&
      blocking(match.grid, x, y + 0.5, z, height - 0.5, RADIUS * 0.6) === null;
    if (!possible) {
      moved(a);
      return false;
    }
    seat.reach -= step;
    Object.assign(a.pos, { x, y, z });
    if (data.f & INPUT.ground && !a.action) match.footsteps(a, step, !!(data.f & (INPUT.walk | INPUT.crouch)));
    return true;
  }

  /** Shots are timed by the player; this stops them coming faster than the gun. */
  function spend(seat, interval) {
    seat.credit = Math.min(3, seat.credit + (match.clock - seat.creditAt) / interval);
    seat.creditAt = match.clock;
    if (seat.credit < 0.9) return false;
    seat.credit -= 1;
    return true;
  }

  /** Run `shot` with everyone else where the shooter saw them. */
  function rewound(shooter, at, shot) {
    const when = clamp(Number.isFinite(at) ? at : match.clock, match.clock - REWIND, match.clock);
    let then = null;
    for (const frame of history) if (!then || Math.abs(frame.c - when) < Math.abs(then.c - when)) then = frame;
    const now = [];
    if (then) {
      for (const a of match.actors) {
        const was = then.at[a.id];
        if (a === shooter || !a.alive) continue;
        now.push([a, a.pos.x, a.pos.y, a.pos.z, a.crouching]);
        [a.pos.x, a.pos.y, a.pos.z, a.crouching] = was;
      }
    }
    shot();
    for (const [a, x, y, z, crouching] of now) {
      Object.assign(a.pos, { x, y, z });
      a.crouching = crouching;
    }
  }

  function aim(a, yaw, pitch) {
    if (!Number.isFinite(yaw) || !Number.isFinite(pitch)) return false;
    a.yaw = yaw;
    a.pitch = clamp(pitch, -1.6, 1.6);
    return true;
  }

  function act(seat, a, [kind, ...args]) {
    const frozen = match.phase === 'freeze';
    if (kind === 'b') {
      match.buy(a, String(args[0]));
    } else if (kind === 'w') {
      if (SLOTS.includes(args[0])) match.switchTo(a, args[0]);
    } else if (kind === 'r') {
      if (a.drawTimer < 0.25) a.drawTimer = 0;
      match.reload(a);
    } else if (frozen || a.action || a.drawTimer > 0.25) {
      return;
    } else if (kind === 's') {
      const [yaw, pitch, at] = args;
      const w = match.weaponOf(a);
      const def = w && WEAPONS[w.id];
      if (!def?.mag || a.reloadTimer > 0.25) return;
      // A reload that has all but finished on their screen has finished.
      if (a.reloadTimer > 0) match.coolDown(a, a.reloadTimer);
      if (w.mag <= 0 || !aim(a, yaw, pitch) || !spend(seat, def.interval)) return;
      rewound(a, at, () => match.shoot(a, w, { yaw: a.yaw, pitch: a.pitch }));
    } else if (kind === 'k') {
      const [heavy, yaw, pitch, at] = args;
      if (a.active !== 'knife' || !aim(a, yaw, pitch) || !spend(seat, heavy ? 1 : WEAPONS.knife.interval)) return;
      rewound(a, at, () => match.stab(a, !!heavy));
    } else if (kind === 'g') {
      const [type, soft, yaw, pitch] = args;
      if (!Object.prototype.hasOwnProperty.call(GRENADES, type) || !a.inventory[type] || !aim(a, yaw, pitch)) return;
      match.throwGrenade(a, type, !!soft);
      match.switchTo(a, match.bestSlot(a), true);
    }
  }

  function input(playerId, data) {
    const seat = seats.get(playerId);
    if (!match || !seat || seat.actor === null) return;
    const a = actorOf(seat);
    // Sent before the server last moved them: out of date.
    if (!a.alive || data.c !== (epochs[a.id] || 0)) return;
    if (!numbers(data.p, 3) || !numbers(data.v, 2) || !numbers(data.a, 2) || !place(seat, a, data)) return;
    aim(a, data.a[0], data.a[1]);
    a.vel.x = clamp(data.v[0], -FASTEST, FASTEST);
    a.vel.z = clamp(data.v[1], -FASTEST, FASTEST);
    a.vel.y = 0;
    a.crouching = !!(data.f & INPUT.crouch);
    a.onGround = !!(data.f & INPUT.ground);
    a.scoped = [1, 2].includes(data.z) ? data.z : 0;
    seat.use = !!(data.f & INPUT.use);
    for (const item of Array.isArray(data.d) ? data.d.slice(0, 8) : []) if (Array.isArray(item)) act(seat, a, item);
    if (SLOTS.includes(data.s) && data.s !== a.active && !a.action) match.switchTo(a, data.s);
  }

  /* ---------------- the clock ---------------- */

  function step() {
    for (const seat of seats.values()) {
      if (seat.actor === null) continue;
      const a = actorOf(seat);
      if (!a.alive) continue;
      if (!match.has(a, a.active)) match.switchTo(a, match.bestSlot(a));
      match.useAction(a, { use: seat.use }, DT);
      match.coolDown(a, DT);
    }
    match.update(DT);
    history.push({ c: match.clock, at: match.actors.map((a) => [a.pos.x, a.pos.y, a.pos.z, a.crouching]) });
    while (history[0].c < match.clock - REWIND - 0.1) history.shift();
    for (const event of match.drain()) {
      // A new round puts everyone back on their spawn.
      if (event.type === 'round-start') {
        match.actors.forEach(moved);
        for (const seat of seats.values()) seat.movedAt = match.clock;
        history = [];
      }
      if (event.type === 'match-end') waiting = BETWEEN_MATCHES;
      pending.push(encodeEvent(event));
    }
  }

  function tick(ms) {
    if (!match) return;
    if (waiting) {
      waiting -= ms;
      if (waiting <= 0) newMatch();
    }
    backlog = Math.min(0.25, backlog + ms / 1000);
    while (backlog >= DT) {
      if (match.phase === 'done') backlog = 0;
      else {
        step();
        backlog -= DT;
      }
    }
    room.broadcast('snap', snapshot(match, epochs, pending));
    pending = [];
  }

  return {
    sync,
    input,
    tick,
    get match() { return match; },
    get mapId() { return mapId; },
    seatOf: (playerId) => seats.get(playerId)
  };
}
