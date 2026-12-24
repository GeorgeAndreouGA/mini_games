'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Rooms } = require('../lib/rooms');
const { cleanText } = require('../lib/safety');
const sparks = require('../games/bright-sparks');

const KEY = 'h'.repeat(32);

function world(options) {
  let now = 1000000;
  const rooms = new Rooms({ now: () => now, ...options });
  const client = (name, room = '123456', profile = {}) => {
    const got = [];
    const session = rooms.attach({ send: (s) => got.push(JSON.parse(s)), close: () => {} });
    const c = {
      got,
      say: (o) => { now += 100; session.message(JSON.stringify(o)); },
      input: (d) => c.say({ t: 'input', d }),
      gone: () => session.closed(),
      last: (t) => [...got].reverse().find((m) => m.t === t),
      game: (k) => ([...got].reverse().find((m) => m.t === 'game' && m.k === k) || {}).d
    };
    c.say({ t: 'hello', game: 'bright-sparks', room, name, profile });
    c.id = (c.last('welcome') || {}).id;
    return c;
  };
  const host = (room) => {
    const h = client('Quizmaster 1', room, { role: 'host' });
    h.input({ do: 'host', key: KEY });
    return h;
  };
  const wait = (ms) => { now += ms; rooms.tick(); };
  return { rooms, client, host, wait };
}

const ASK = { do: 'ask', q: 'Which planet is known as the Red Planet?', a: ['Venus', 'Mars', 'Jupiter', 'Mercury'], c: 1, t: 10, n: 1, of: 1 };

test('a full round over the wire: the server times it, scores it and keeps the answer', () => {
  const w = world();
  const host = w.host();
  const ada = w.client('Ada'), bo = w.client('Bo');
  assert.equal(host.game('roster').players.length, 2);
  host.input(ASK);
  assert.equal(ada.game('view').phase, 'ready');
  assert.equal(JSON.stringify(ada.got).includes('"correct"'), false);
  w.wait(3000);
  assert.equal(ada.game('view').phase, 'open');
  ada.input({ do: 'answer', n: 1, i: 1 });
  assert.equal(JSON.stringify(ada.got).includes('"correct"'), false);
  bo.input({ do: 'answer', n: 1, i: 0 });
  assert.equal(bo.game('view').phase, 'reveal');
  assert.equal(bo.game('view').correct, 1);
  assert.ok(ada.game('me').gain > 900);
  assert.equal(bo.game('me').gain, 0);
});

test('two games may each have an Ada, but one game may not have two', () => {
  const w = world();
  w.host('111111');
  w.host('222222');
  assert.ok(w.client('Ada', '111111').last('welcome'));
  assert.ok(w.client('Ada', '222222').last('welcome'));
  assert.equal(w.client('a da', '111111').last('refused').code, 'name_taken');
});

test('players cannot find games, move between them or talk to each other', () => {
  const w = world();
  w.host();
  const ada = w.client('Ada'), bo = w.client('Bo');
  ada.say({ t: 'who', rid: 1 });
  assert.deepEqual(ada.last('who').list, []);
  ada.say({ t: 'msg', k: 'chat', d: { text: 'hello' } });
  ada.say({ t: 'msg', k: 'poke', d: {}, to: bo.id });
  ada.say({ t: 'msg', k: 'poke', d: {} });
  assert.equal(bo.last('msg'), undefined);
  ada.say({ t: 'move', room: '999999' });
  assert.equal(ada.last('welcome').room, '123456');
});

test('a wrong PIN finds nothing and a removed player is disconnected', () => {
  const w = world();
  const host = w.host();
  assert.ok(w.client('Lost', '000000').game('nogame'));
  const rude = w.client('Pest');
  host.input({ do: 'kick', id: rude.id });
  assert.equal(rude.last('error').code, 'kicked');
  assert.equal(host.game('roster').players.length, 0);
  assert.equal(w.client('Pest').last('error').code, 'kicked');
});

test('the game holds its players and turns the next one away', () => {
  const w = world();
  w.host();
  for (let i = 0; i < sparks.cap - 1; i++) assert.ok(w.client('P' + (i + 10)).game('view'));
  assert.ok(w.client('Late').game('full'));
});

test('quiz text is filtered but its numbers stay', () => {
  assert.equal(cleanText('Is 1000000 a million? see www.example.com'), 'Is 1000000 a million? see [removed]');
  assert.equal(cleanText('  two   words  '), 'two words');
  assert.equal(cleanText(7), '');
});

test('with typing switched off only the built-in questions can be asked', () => {
  const w = world({ chat: 'phrases' });
  const host = w.host();
  w.client('Ada');
  host.input({ ...ASK, q: 'Anything I like?' });
  assert.ok(host.game('rejected'));
  host.input(ASK);
  assert.equal(host.game('view').phase, 'ready');
});
