// Online play without a network: the server's host and real browser-side
// matches, passing each other the same JSON the socket would carry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMap } from '../js/map/build.js';
import { wx, wz } from '../js/map/layout.js';
import { OnlineMatch } from '../js/net/client.js';
import { createHost } from '../js/net/host.js';
import { RULES } from '../js/sim/match.js';

const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const wire = (data) => JSON.parse(JSON.stringify(data));

/** A room on the server plus the browsers in it. */
function arena(seed = 9) {
  const players = [];
  const browsers = new Map();
  let largest = 0;
  const deliver = (id, kind, data) => {
    const browser = browsers.get(id);
    if (!browser) return;
    if (kind === 'start') {
      browser.match = new OnlineMatch({
        start: wire(data),
        send: (message) => {
          largest = Math.max(largest, JSON.stringify(message).length);
          host.input(id, wire(message));
        }
      });
      browser.starts++;
    } else if (kind === 'roster') browser.match?.setRoster(wire(data));
    else if (kind === 'snap') browser.match?.receive(wire(data));
  };
  const room = {
    players: () => players.map((p) => ({ ...p })),
    send: deliver,
    broadcast: (kind, data) => { for (const id of browsers.keys()) deliver(id, kind, data); }
  };
  const host = createHost(room, { rng: seeded(seed) });

  return {
    host,
    get largest() { return largest; },
    join(id, name, team = 'sentinel') {
      players.push({ id, name, profile: { team }, state: {} });
      const browser = { match: null, starts: 0, events: [], command: {} };
      browsers.set(id, browser);
      host.sync(room.players());
      return browser;
    },
    leave(id) {
      players.splice(players.findIndex((p) => p.id === id), 1);
      browsers.delete(id);
      host.sync(room.players());
    },
    /** Let time pass: the server ticks every 50 ms, browsers draw at 60 Hz. */
    run(seconds) {
      for (let t = 0; t < seconds - 1e-9; t += 0.05) {
        host.tick(50);
        for (const b of browsers.values()) {
          for (let i = 0; i < 3; i++) {
            const me = b.match.player;
            b.match.update(1 / 60, me.alive ? { yaw: me.yaw, pitch: me.pitch, moveX: 0, moveZ: 0, ...b.command } : null);
            b.events.push(...b.match.drain());
          }
        }
      }
    }
  };
}

/** The server's actor for a browser, with the bots switched off. */
function quiet(world, browser) {
  for (const a of world.host.match.actors) a.brain = null;
  return world.host.match.actors[browser.match.player.id];
}

test('players take over bots and are given their places back', () => {
  const world = arena();
  const ada = world.join(1, 'Ada', 'raider');
  const bo = world.join(2, 'Bo', 'raider');
  const { actors } = world.host.match;
  assert.equal(actors.filter((a) => !a.isBot).length, 2);
  assert.equal(ada.match.player.name, 'Ada');
  // Both wanted the same side; the second is sent across to keep it even.
  assert.notEqual(actors[ada.match.player.id].squad, actors[bo.match.player.id].squad);
  world.run(0.5);
  assert.equal(ada.match.actors[bo.match.player.id].name, 'Bo');
  const seat = bo.match.player.id;
  world.leave(2);
  assert.ok(actors[seat].isBot && actors[seat].brain);
  world.run(0.2);
  assert.notEqual(ada.match.actors[seat].name, 'Bo');
});

test('walking moves you on the server and jumping across the map does not', () => {
  const world = arena();
  const ada = world.join(1, 'Ada');
  const actor = quiet(world, ada);
  world.run(RULES.freeze + 0.3);
  const start = { ...actor.pos };
  ada.command = { moveZ: 1 };
  world.run(1);
  ada.command = {};
  world.run(0.3);
  assert.ok(Math.hypot(actor.pos.x - start.x, actor.pos.z - start.z) > 1.5, 'did not move');
  assert.ok(Math.hypot(actor.pos.x - ada.match.player.pos.x, actor.pos.z - ada.match.player.pos.z) < 0.1, 'the two disagree');

  const honest = { ...actor.pos };
  ada.match.player.pos.x += 12;
  world.run(0.3);
  assert.ok(Math.abs(actor.pos.x - honest.x) < 0.1, 'the server accepted a teleport');
  assert.ok(Math.abs(ada.match.player.pos.x - honest.x) < 0.2, 'the cheat was not put back');

  // Creeping ahead in many small jumps is caught too.
  const from = { ...actor.pos };
  for (let i = 0; i < 20; i++) {
    const p = [actor.pos.x, actor.pos.y, actor.pos.z + 0.6];
    world.host.input(1, { c: ada.match.epoch, p, v: [0, 0], a: [0, 0], f: 2 });
  }
  assert.ok(Math.abs(actor.pos.z - from.z) <= 2.5, `crept ${Math.abs(actor.pos.z - from.z)} m in no time`);
});

test('shots, hits, ammunition and money are the server\'s', () => {
  const world = arena();
  const ada = world.join(1, 'Ada');
  const actor = quiet(world, ada);
  const me = ada.match.player;

  ada.match.buy(me, 'armor');
  world.run(0.3);
  assert.equal(actor.armor, 100);
  assert.equal(actor.money, RULES.startMoney - 650);
  assert.equal(me.money, actor.money);

  world.run(RULES.freeze);
  const victim = world.host.match.alive(actor.team === 'raider' ? 'sentinel' : 'raider')[0];
  // Stand an enemy a few metres ahead, down the open spawn street.
  const ahead = { x: actor.pos.x - Math.sin(actor.yaw) * 4, z: actor.pos.z - Math.cos(actor.yaw) * 4 };
  Object.assign(victim.pos, { ...ahead, y: actor.pos.y });
  world.run(0.3);
  const mag = actor.inventory.secondary.mag;
  ada.command = { fire: true, pitch: -0.08 };
  world.run(0.1);
  ada.command = { pitch: -0.08 };
  world.run(0.5);
  assert.equal(actor.inventory.secondary.mag, mag - 1);
  assert.equal(me.inventory.secondary.mag, mag - 1);
  assert.ok(victim.hp < 100, 'the shot did nothing');
  assert.equal(ada.match.actors[victim.id].hp, Math.max(0, victim.hp));
  assert.equal(ada.events.filter((e) => e.type === 'shot' && e.actor === me).length, 1, 'own shot heard twice');
  assert.ok(ada.events.some((e) => e.type === 'hit' && e.attacker === me));
});

test('nonsense from a browser is ignored', () => {
  const world = arena();
  const ada = world.join(1, 'Ada');
  const actor = quiet(world, ada);
  const money = actor.money;
  const good = { c: ada.match.epoch, p: [actor.pos.x, actor.pos.y, actor.pos.z], v: [0, 0], a: [0, 0], f: 2 };
  for (const d of [[['b', 'constructor']], [['b', 'knife']], [['w', 'constructor']], [['g', 'toString', 0, 0, 0]], [['s', 'x', 1, 2]], [null], 'no']) {
    world.host.input(1, wire({ ...good, d }));
  }
  world.host.input(1, { ...good, p: [NaN, 0, 0] });
  world.host.input(1, {});
  world.run(0.2);
  assert.equal(actor.money, money);
  assert.equal(actor.active, 'secondary');
  assert.ok(Number.isFinite(actor.pos.x));
});

test('a full match ends and the next one starts on another map', () => {
  const world = arena(4);
  const ada = world.join(1, 'Ada');
  const first = world.host.mapId;
  quiet(world, ada);
  world.host.match.score[0] = RULES.toWin - 1;
  const { match } = world.host;
  world.run(RULES.freeze + 0.2);
  for (const a of match.actors) if (a.squad === 1) match.damage(a, 500, null, 'bomb', 'body', 0, a.pos);
  world.run(RULES.over + 1);
  assert.ok(ada.events.some((e) => e.type === 'match-end'));
  world.run(13);
  assert.equal(ada.starts, 2);
  assert.notEqual(world.host.mapId, first);
  assert.equal(ada.match.player.name, 'Ada');
});

test('a busy match with bots runs for minutes and stays small on the wire', () => {
  const world = arena(21);
  const ada = world.join(1, 'Ada');
  let biggest = 0;
  for (let i = 0; i < 90; i++) {
    world.run(2);
    for (const a of world.host.match.actors) assert.ok(Number.isFinite(a.pos.x + a.pos.z));
    biggest = Math.max(biggest, world.largest);
  }
  assert.ok(world.host.match.round > 1 || ada.starts > 1, 'no rounds were played');
  assert.ok(biggest < 700, `input of ${biggest} bytes is over the server's limit`);
  assert.ok(buildMap(world.host.mapId));
  assert.ok(Math.abs(wx(14)) + Math.abs(wz(14)) < 5);
});
