'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const { Rooms } = require('../lib/rooms');
const { checkName, cleanChat, cleanData } = require('../lib/safety');
const { createServer, originAllowed } = require('../server');

function client(rooms) {
  const got = [];
  let closed = null;
  const session = rooms.attach({ send: (s) => got.push(JSON.parse(s)), close: (c) => { closed = c; } });
  return {
    got,
    get closed() { return closed; },
    say: (o) => session.message(JSON.stringify(o)),
    raw: (s) => session.message(s),
    gone: () => session.closed(),
    last: (t) => [...got].reverse().find((m) => m.t === t),
    all: (t) => got.filter((m) => m.t === t)
  };
}
const join = (rooms, name, extra = {}) => {
  const c = client(rooms);
  c.say({ t: 'hello', game: 'snowbell-cove', room: 'square', name, ...extra });
  return c;
};

test('a name is taken while its owner is online and free once they leave', () => {
  const rooms = new Rooms();
  const a = join(rooms, 'Ada');
  assert.equal(a.last('welcome').name, 'Ada');
  const b = join(rooms, 'a_DA');
  assert.equal(b.last('refused').code, 'name_taken');
  assert.equal(b.last('welcome'), undefined);
  a.gone();
  b.say({ t: 'hello', game: 'snowbell-cove', room: 'square', name: 'a_DA' });
  assert.equal(b.last('welcome').name, 'a_DA');
});

test('names are unique across the rooms of one game but not across games', () => {
  const rooms = new Rooms();
  join(rooms, 'Ada');
  const elsewhere = join(rooms, 'Ada', { room: 'pond' });
  assert.equal(elsewhere.last('refused').code, 'name_taken');
  const other = client(rooms);
  other.say({ t: 'hello', game: 'porchlight', room: 'maple', name: 'Ada' });
  assert.ok(other.last('welcome'));
});

test('the same browser takes its name back with its token', () => {
  const rooms = new Rooms();
  const a = join(rooms, 'Ada');
  const token = a.last('welcome').token;
  const b = join(rooms, 'Ada', { token });
  assert.ok(b.last('welcome'));
  assert.equal(a.last('error').code, 'replaced');
  assert.equal(rooms.playerCount, 1);
});

test('bad, rude and reserved names are refused', () => {
  for (const name of ['', 'a', 'x'.repeat(17), '<b>hi</b>', 'Pip', 'admin', 'sh1t', 'F u c k', 'me 6912345678']) {
    assert.equal(checkName(name, ['pip']).ok, false, name);
  }
  for (const name of ['Ada', 'Cass Grape', 'Essex', 'Bob_2', 'Peacock']) assert.equal(checkName(name, ['pip']).ok, true, name);
});

test('chat is filtered: swearing, links, emails and phone numbers', () => {
  assert.equal(cleanChat('hello   there'), 'hello there');
  assert.ok(!/shit/i.test(cleanChat('oh sh1t no')));
  assert.ok(!/u c k/i.test(cleanChat('f u c k')));
  assert.equal(cleanChat('go to https://example.com/x now'), 'go to [removed] now');
  assert.equal(cleanChat('visit evil dot com'), 'visit [removed]');
  assert.equal(cleanChat('mail me: a.b@mail.org'), 'mail me: [removed]');
  assert.match(cleanChat('call 697 123 4567 ok'), /\[removed\]/);
  assert.equal(cleanChat('I scored 120 in class'), 'I scored 120 in class');
  assert.equal(cleanChat('x'.repeat(500)).length, 80);
  assert.equal(cleanChat('a\u202e\u0000b'), 'a b');
});

test('client data is limited in size, depth and shape', () => {
  assert.deepEqual(cleanData({ x: 1, a: [1, 'b'] }, 100), { x: 1, a: [1, 'b'] });
  assert.equal(cleanData({ s: 'y'.repeat(300) }, 1000), null);
  assert.equal(cleanData({ a: { b: { c: { d: { e: 1 } } } } }, 1000), null);
  assert.equal(cleanData(JSON.parse('{"__proto__":{"x":1}}'), 100), null);
  assert.equal(cleanData([1], 100), null);
  assert.equal(cleanData({ a: 'y'.repeat(90) }, 50), null);
});

test('players in a room see each other join, move and leave', () => {
  const rooms = new Rooms();
  const a = join(rooms, 'Ada', { profile: { species: 'fox' } });
  const b = join(rooms, 'Bea');
  assert.equal(b.last('welcome').players[0].profile.species, 'fox');
  assert.equal(a.last('join').player.name, 'Bea');
  b.say({ t: 'state', s: { x: 5, y: 6 } });
  rooms.tick();
  assert.deepEqual(a.last('states').list, [[b.last('welcome').id, { x: 5, y: 6 }]]);
  b.say({ t: 'move', room: 'pond' });
  assert.equal(a.last('leave').id, b.last('welcome').id);
  assert.equal(b.last('welcome').room, 'pond');
  assert.equal(rooms.roomCount, 2);
});

test('full rooms overflow into a second copy', () => {
  const rooms = new Rooms({ games: { g: { cap: 2 } } });
  const labels = ['Ada', 'Bea', 'Cal'].map((name) => {
    const c = client(rooms);
    c.say({ t: 'hello', game: 'g', room: 'maple', name });
    return c.last('welcome').room;
  });
  assert.deepEqual(labels, ['maple', 'maple', 'maple~2']);
});

test('chat reaches the room filtered, is never direct, and can be phrases only', () => {
  const rooms = new Rooms();
  const a = join(rooms, 'Ada');
  const b = join(rooms, 'Bea');
  a.say({ t: 'msg', k: 'chat', d: { text: 'hi www.bad.com' } });
  assert.equal(b.last('msg').d.text, 'hi [removed]');
  assert.equal(a.last('msg').self, true);
  const before = b.all('msg').length;
  a.say({ t: 'msg', k: 'chat', d: { text: 'psst' }, to: b.last('welcome').id });
  assert.equal(b.all('msg').length, before);

  const strict = new Rooms({ chat: 'phrases' });
  const c = join(strict, 'Cal');
  const d = join(strict, 'Dee');
  c.say({ t: 'msg', k: 'chat', d: { text: 'free words' } });
  c.say({ t: 'msg', k: 'chat', d: { p: 2 } });
  assert.deepEqual(d.all('msg').map((m) => m.d), [{ p: 2 }]);
});

test('direct messages reach one player, even in another room', () => {
  const rooms = new Rooms();
  const a = join(rooms, 'Ada');
  const b = join(rooms, 'Bea', { room: 'pond' });
  const c = join(rooms, 'Cal', { room: 'pond' });
  a.say({ t: 'msg', k: 'invite', d: { game: 'toss' }, to: b.last('welcome').id });
  assert.equal(b.last('msg').k, 'invite');
  assert.equal(c.last('msg'), undefined);
});

test('shared room counters add up and clear when the room empties', () => {
  const rooms = new Rooms();
  const a = join(rooms, 'Ada');
  const b = join(rooms, 'Bea');
  a.say({ t: 'add', k: 'snow', n: 3 });
  b.say({ t: 'add', k: 'snow', n: 2 });
  a.say({ t: 'add', k: 'snow', n: 5000 });
  assert.equal(a.last('shared').value, 5);
  assert.equal(join(rooms, 'Cal').last('welcome').shared.snow, 5);
  a.gone(); b.gone();
  assert.equal(rooms.playerCount, 1);
});

test('floods are cut off and junk is ignored', () => {
  let t = 0;
  const rooms = new Rooms({ now: () => t });
  const a = join(rooms, 'Ada');
  a.raw('not json');
  a.raw('null');
  for (let i = 0; i < 200; i++) a.say({ t: 'ping' });
  assert.equal(a.last('error').code, 'flood');
  assert.equal(rooms.playerCount, 0);
});

test('only the hub’s own pages may connect', () => {
  assert.equal(originAllowed('https://games.example', 'games.example', []), true);
  assert.equal(originAllowed('http://localhost:3007', '127.0.0.1', []), true);
  assert.equal(originAllowed('https://evil.example', 'games.example', []), false);
  assert.equal(originAllowed('null', 'games.example', []), false);
});

test('works over real sockets', async () => {
  const { server, stop } = createServer({ env: {} });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = 'ws://127.0.0.1:' + server.address().port + '/ws';
  const open = (name) => new Promise((done, fail) => {
    const ws = new WebSocket(url);
    const got = [];
    ws.got = got;
    ws.on('error', fail);
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', game: 'porchlight', room: 'maple', name })));
    ws.on('message', (raw) => { got.push(JSON.parse(raw)); if (got.length === 1) done(ws); });
  });
  const a = await open('Ada');
  const b = await open('Ada');
  assert.equal(a.got[0].t, 'welcome');
  assert.equal(b.got[0].code, 'name_taken');
  await stop();
});

test('a game’s server rules can veto, answer and share', () => {
  const log = [];
  const games = {
    g: {
      cap: 4,
      tickMs: 50,
      create(room) {
        return {
          join: (p) => log.push('join ' + p.name),
          leave: (p) => log.push('leave ' + p.name),
          close: () => log.push('close'),
          state: (p, next) => (next.x > 100 ? false : { ...next, hp: 100 }),
          input: (p, data) => room.send(p.id, 'ack', { seq: data.seq }),
          message: (p, kind) => {
            if (kind !== 'shot') return false;
            room.send(p.id, 'hit', { dmg: 25 });
            room.share('round', 2);
            return true;
          },
          tick: () => { throw new Error('boom'); }
        };
      }
    }
  };
  let t = 1000;
  const rooms = new Rooms({ games, now: () => t });
  const hello = (name) => {
    const c = client(rooms);
    c.say({ t: 'hello', game: 'g', room: 'dust', name });
    return c;
  };
  const a = hello('Ada');
  const b = hello('Bea');
  a.say({ t: 'state', s: { x: 999 } });
  a.say({ t: 'state', s: { x: 5 } });
  const quiet = console.error;
  console.error = () => {};
  rooms.tick();
  console.error = quiet;
  assert.deepEqual(b.last('states').list[0][1], { x: 5, hp: 100 });
  a.say({ t: 'msg', k: 'shot', d: {} });
  assert.equal(a.last('game').k, 'hit');
  assert.equal(b.last('msg'), undefined);
  a.say({ t: 'input', d: { seq: 7 } });
  assert.deepEqual(a.last('game').d, { seq: 7 });
  assert.equal(b.last('game'), undefined);
  assert.equal(b.last('shared').value, 2);
  a.gone();
  b.gone();
  assert.deepEqual(log, ['join Ada', 'join Bea', 'leave Ada', 'leave Bea', 'close']);
});

test('every listed game has sane settings', () => {
  const games = require('../games');
  for (const [slug, g] of Object.entries(games)) {
    assert.match(slug, /^[a-z0-9-]+$/);
    assert.ok(g.cap >= 2 && g.cap <= 64, slug);
    for (const [rate, burst] of Object.values(g.rates || {})) assert.ok(rate > 0 && burst >= 1, slug);
  }
});
