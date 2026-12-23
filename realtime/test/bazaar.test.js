'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Rooms } = require('../lib/rooms');
const shooter = require('../games/bazaar-breach');

function client(rooms) {
  const got = [];
  const session = rooms.attach({ send: (s) => got.push(JSON.parse(s)), close: () => {} });
  return {
    got,
    say: (o) => session.message(JSON.stringify(o)),
    gone: () => session.closed(),
    last: (t) => [...got].reverse().find((m) => m.t === t),
    game: (k) => [...got].reverse().find((m) => m.t === 'game' && m.k === k)
  };
}

test('Bazaar Breach: the server runs a match for whoever is in the room', async () => {
  await shooter.ready;
  let clock = 1000;
  const rooms = new Rooms({ now: () => clock });
  const run = (ms) => {
    for (let t = 0; t < ms; t += 25) {
      clock += 25;
      rooms.tick();
    }
  };
  const join = (name, team) => {
    const c = client(rooms);
    c.say({ t: 'hello', game: 'bazaar-breach', room: 'arena', name, profile: { team } });
    return c;
  };

  const ada = join('Ada', 'raider');
  const { d: start } = ada.game('start');
  assert.equal(start.roster.length, 10);
  assert.deepEqual(start.roster[start.you], ['Ada', 0]);
  assert.equal(start.roster.filter(([, bot]) => bot).length, 9);
  assert.ok(start.map && start.weather);

  // The same name is refused while Ada is online.
  assert.equal(join('ada', 'sentinel').last('refused').code, 'name_taken');

  const bo = join('Bo', 'sentinel');
  assert.equal(bo.game('start').d.roster.filter(([, bot]) => !bot).length, 2);
  run(500);
  const snap = bo.game('snap').d;
  assert.equal(snap.a.length, 10);
  assert.equal(snap.ph, 'freeze');

  // Nothing players send reaches each other directly, and input reaches the match.
  const before = bo.got.length;
  ada.say({ t: 'msg', k: 'boo', d: {} });
  ada.say({ t: 'state', s: { x: 1 } });
  ada.say({ t: 'input', d: { c: 1, p: [0, 0, 0], v: [0, 0], a: [0, 0], f: 2 } });
  assert.equal(bo.got.length, before);

  ada.gone();
  run(100);
  assert.equal(bo.game('roster').d.filter(([, bot]) => !bot).length, 1);
  bo.gone();
  assert.equal(rooms.roomCount, 0);
});
