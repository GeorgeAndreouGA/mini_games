'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Rooms } = require('../lib/rooms');

function client(rooms, name) {
  const got = [];
  const session = rooms.attach({ send: (s) => got.push(JSON.parse(s)), close: () => {} });
  const c = {
    got,
    say: (o) => session.message(JSON.stringify(o)),
    gone: () => session.closed(),
    last: (t) => [...got].reverse().find((m) => m.t === t),
    game: (k) => [...got].reverse().find((m) => m.t === 'game' && m.k === k),
    count: (k) => got.filter((m) => m.t === 'game' && m.k === k).length
  };
  c.say({ t: 'hello', game: 'ninth-bell', room: 'arena', name });
  c.id = (c.last('welcome') || {}).id;
  return c;
}

const msg = (k, d) => ({ t: 'msg', k, d });

test('Ninth Bell: names are unique while online and story names are kept', () => {
  const rooms = new Rooms({});
  const ada = client(rooms, 'Ada');
  assert.equal(client(rooms, 'ada').last('refused').code, 'name_taken');
  assert.ok(client(rooms, 'Morvath').last('refused'));
  ada.gone();
  assert.ok(client(rooms, 'Ada').last('welcome'));
});

test('Ninth Bell: quick match pairs two players and passes only their buttons', () => {
  const rooms = new Rooms({});
  const ada = client(rooms, 'Ada'), bo = client(rooms, 'Bo'), cy = client(rooms, 'Cy');

  ada.say(msg('queue', { c: 'vex' }));
  assert.equal(ada.game('match'), undefined);
  bo.say(msg('queue', { c: 'not-a-fighter' }));
  const a = ada.game('match').d, b = bo.game('match').d;
  assert.deepEqual(a.chars, ['vex', 'kael']);
  assert.deepEqual(a.names, ['Ada', 'Bo']);
  assert.deepEqual([a.you, b.you, a.m === b.m, a.stage === b.stage], [0, 1, true, true]);

  ada.say({ t: 'input', d: { m: a.m, f: 3, k: [1, 0], h: [60, 1234] } });
  assert.deepEqual(bo.game('in').d, { m: a.m, f: 3, k: [1, 0], h: [60, 1234] });
  assert.equal(cy.game('in'), undefined);

  // Junk, another match's buttons and a bystander's buttons go nowhere.
  ada.say({ t: 'input', d: { m: a.m, f: 5, k: ['x'] } });
  ada.say({ t: 'input', d: { m: a.m + 1, f: 5, k: [1] } });
  cy.say({ t: 'input', d: { m: a.m, f: 5, k: [1] } });
  assert.equal(bo.count('in'), 1);

  // A rematch needs both of them.
  ada.say(msg('again'));
  assert.ok(bo.game('again'));
  assert.equal(bo.count('match'), 1);
  bo.say(msg('again'));
  assert.equal(ada.count('match'), 2);
  assert.notEqual(ada.game('match').d.m, a.m);

  bo.gone();
  assert.ok(ada.game('left'));
});

test('Ninth Bell: a challenge can be declined or accepted, but not faked', () => {
  const rooms = new Rooms({});
  const ada = client(rooms, 'Ada'), bo = client(rooms, 'Bo'), cy = client(rooms, 'Cy');

  bo.say(msg('accept', { to: ada.id, c: 'oru' }));
  assert.ok(bo.game('gone'));
  assert.equal(bo.game('match'), undefined);

  ada.say(msg('challenge', { to: bo.id, c: 'maris' }));
  assert.deepEqual(bo.game('challenged').d, { from: ada.id, name: 'Ada', c: 'maris' });
  bo.say(msg('decline', { to: ada.id }));
  assert.equal(ada.game('declined').d.busy, false);

  ada.say(msg('challenge', { to: bo.id, c: 'maris' }));
  bo.say(msg('accept', { to: ada.id, c: 'oru' }));
  assert.deepEqual(ada.game('match').d.chars, ['maris', 'oru']);

  cy.say(msg('challenge', { to: ada.id, c: 'nyra' }));
  assert.equal(cy.game('declined').d.busy, true);
});
