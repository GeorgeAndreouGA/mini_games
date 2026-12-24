// Live rooms held in memory: who is here, what they look like, what they say.
// Knows nothing about sockets; `attach` takes anything with send(string) and
// close(code), which is how the tests drive it.
'use strict';

const crypto = require('node:crypto');
const { checkName, cleanChat, cleanData, Bucket } = require('./safety');
const GAMES = require('../games');

const LIMITS = {
  players: 200,          // whole server
  profileBytes: 2048,
  stateBytes: 512,
  dataBytes: 512,
  sharedKeys: 16,
  sharedMax: 1000000,
  dataBytesMax: 2048,
  refusals: 10,          // name attempts per connection
  strikes: 80            // over-limit messages before we hang up
};

const ROOM_RE = /^[a-z0-9-]{1,32}$/;
const KIND_RE = /^[a-z_]{1,16}$/;
const KEY_RE = /^[a-z0-9_]{1,24}$/;

class Rooms {
  constructor({ chat = 'open', games = GAMES, limits = {}, now = Date.now } = {}) {
    this.chat = chat;                    // 'open' (filtered) or 'phrases'
    this.games = games;
    this.limits = { ...LIMITS, ...limits };
    this.now = now;
    this.rooms = new Map();              // "game/label" -> room
    this.names = new Map();              // "game/namekey" -> player
    this.ids = new Map();                // id -> player
    this.nextId = 1;
  }

  get playerCount() { return this.ids.size; }
  get roomCount() { return this.rooms.size; }

  buckets(rates = {}) {
    const t = this.now();
    const make = (name, rate, burst) => new Bucket(...(rates[name] || [rate, burst]), t);
    return {
      all: make('all', 30, 60),
      state: make('state', 10, 20),
      msg: make('msg', 3, 8),
      chat: make('chat', 0.8, 4),
      input: make('input', 40, 60),
      add: make('add', 4, 8),
      move: make('move', 1.5, 5),
      profile: make('profile', 2, 6),
      who: make('who', 1, 4)
    };
  }

  attach(conn) {
    const player = {
      conn,
      id: 0,
      joined: false,
      refusals: 0,
      strikes: 0,
      dirty: false,
      state: {},
      buckets: this.buckets()
    };
    return {
      message: (raw) => this.receive(player, raw),
      closed: () => this.drop(player),
      player
    };
  }

  send(player, obj) {
    try { player.conn.send(JSON.stringify(obj)); } catch (_) {}
  }

  broadcast(room, obj, except) {
    const text = JSON.stringify(obj);
    for (const p of room.players) {
      if (p === except) continue;
      try { p.conn.send(text); } catch (_) {}
    }
  }

  hangUp(player, code, message) {
    this.send(player, { t: 'error', code, message });
    this.drop(player);
    try { player.conn.close(4000); } catch (_) {}
  }

  over(player, bucket) {
    if (player.buckets[bucket].take(this.now())) return false;
    player.strikes += 1;
    if (player.strikes > this.limits.strikes) this.hangUp(player, 'flood', 'Too many messages.');
    return true;
  }

  receive(player, raw) {
    if (player.gone || this.over(player, 'all')) return;
    let m;
    try { m = JSON.parse(raw); } catch (_) { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') return this.hello(player, m);
    if (m.t === 'ping') return this.send(player, { t: 'pong', c: typeof m.c === 'number' ? m.c : 0, now: this.now() });
    if (!player.joined) return;
    switch (m.t) {
      case 'state': return this.setState(player, m);
      case 'msg': return this.message(player, m);
      case 'input': return this.input(player, m);
      case 'move': return this.move(player, m);
      case 'profile': return this.setProfile(player, m);
      case 'add': return this.add(player, m);
      case 'who': return this.who(player, m);
    }
  }

  hello(player, m) {
    if (player.joined) return;
    const config = Object.prototype.hasOwnProperty.call(this.games, m.game) ? this.games[m.game] : null;
    if (!config) return this.hangUp(player, 'bad_game', 'This game is not set up for online play.');
    if (typeof m.room !== 'string' || !ROOM_RE.test(m.room)) return this.hangUp(player, 'bad_room', 'No such room.');

    const refuse = (code, message) => {
      player.refusals += 1;
      this.send(player, { t: 'refused', code, message });
      if (player.refusals >= this.limits.refusals) this.hangUp(player, 'flood', 'Too many tries. Reload to start again.');
    };
    // Other alphabets only where typing is on: the word filter reads English.
    const name = checkName(m.name, config.reserved, config.anyLetters && this.chat !== 'phrases');
    if (!name.ok) return refuse('name_bad', name.message);

    // Most games keep a name unique across the whole game; some only per room.
    const slot = config.namesPerRoom ? m.game + '/' + m.room + '/' + name.key : m.game + '/' + name.key;
    const holder = this.names.get(slot);
    if (holder) {
      // The same browser coming back after a dropped line takes its name back.
      const same = typeof m.token === 'string' && m.token === holder.token;
      if (!same) return refuse('name_taken', 'Someone here is already called that. Try another name.');
      this.hangUp(holder, 'replaced', 'You joined again from somewhere else.');
    }
    if (this.ids.size >= this.limits.players) return this.hangUp(player, 'full', 'The server is full. Try again soon.');

    player.id = this.nextId++;
    player.joined = true;
    player.game = m.game;
    player.config = config;
    player.buckets = this.buckets(config.rates);
    player.name = name.name;
    player.slot = slot;
    player.token = typeof m.token === 'string' && /^[a-f0-9]{32}$/.test(m.token) ? m.token : crypto.randomBytes(16).toString('hex');
    player.profile = cleanData(m.profile, this.limits.profileBytes) || {};
    player.state = cleanData(m.state, this.stateBytes(player)) || {};
    this.names.set(slot, player);
    this.ids.set(player.id, player);
    this.enter(player, m.room);
  }

  // Put a player in the first copy of a room with space: "maple", "maple~2", ...
  enter(player, wanted) {
    let room = null;
    for (let n = 1; !room; n++) {
      const label = n === 1 ? wanted : wanted + '~' + n;
      const key = player.game + '/' + label;
      const found = this.rooms.get(key);
      if (!found) {
        room = { key, label, base: wanted, born: this.now(), players: new Set(), shared: {}, config: player.config, flushed: 0 };
        this.rooms.set(key, room);
        this.openRules(room);
      } else if (found.players.size < (player.config.cap || 12)) {
        room = found;
      }
    }
    const others = [...room.players].map((p) => this.view(p));
    room.players.add(player);
    player.room = room;
    this.send(player, {
      t: 'welcome', id: player.id, name: player.name, token: player.token, game: player.game,
      room: room.label, now: this.now(), age: this.now() - room.born, players: others, shared: room.shared, chat: this.chat
    });
    this.broadcast(room, { t: 'join', player: this.view(player) }, player);
    this.rule(room, 'join', this.view(player));
  }

  // A game's own server rules (games/<slug>.js), given only what they may touch.
  openRules(room) {
    if (typeof room.config.create !== 'function') return;
    const api = {
      label: room.label,
      base: room.base,
      chat: this.chat,
      now: () => this.now(),
      players: () => [...room.players].map((p) => this.view(p)),
      send: (id, kind, data) => {
        const p = this.ids.get(id);
        if (p && p.room === room) this.send(p, { t: 'game', k: kind, d: data });
      },
      broadcast: (kind, data) => this.broadcast(room, { t: 'game', k: kind, d: data }),
      share: (key, value) => {
        room.shared[key] = value;
        this.broadcast(room, { t: 'shared', key, value, by: 0 });
      },
      kick: (id, message) => {
        const p = this.ids.get(id);
        if (p && p.room === room) this.hangUp(p, 'kicked', String(message || 'You were removed.'));
      }
    };
    try { room.rules = room.config.create(api) || null; } catch (err) { this.report(room, 'create', err); }
  }

  report(room, hook, err) {
    console.error('game rule failed: ' + room.key.split('/')[0] + '.' + hook + ': ' + (err && err.message));
  }

  rule(room, hook, ...args) {
    if (!room.rules || typeof room.rules[hook] !== 'function') return undefined;
    try { return room.rules[hook](...args); } catch (err) { this.report(room, hook, err); return undefined; }
  }

  stateBytes(player) { return player.config.stateBytes || this.limits.stateBytes; }

  view(p) { return { id: p.id, name: p.name, profile: p.profile, state: p.state }; }

  exit(player) {
    const room = player.room;
    if (!room) return;
    room.players.delete(player);
    player.room = null;
    player.dirty = false;
    this.rule(room, 'leave', this.view(player));
    if (!room.players.size) {
      this.rule(room, 'close');
      this.rooms.delete(room.key);
    } else this.broadcast(room, { t: 'leave', id: player.id });
  }

  drop(player) {
    if (player.gone) return;
    player.gone = true;
    if (!player.joined) return;
    this.exit(player);
    this.ids.delete(player.id);
    if (this.names.get(player.slot) === player) this.names.delete(player.slot);
  }

  move(player, m) {
    if (typeof m.room !== 'string' || !ROOM_RE.test(m.room) || this.over(player, 'move')) return;
    // A name checked against one room must not be carried into another.
    if (player.config.namesPerRoom) return;
    if (player.room && player.room.base === m.room) return;
    this.exit(player);
    player.state = cleanData(m.state, this.stateBytes(player)) || {};
    this.enter(player, m.room);
  }

  setState(player, m) {
    if (this.over(player, 'state')) return;
    let state = cleanData(m.s, this.stateBytes(player));
    if (!state) return;
    const ruled = this.rule(player.room, 'state', this.view(player), state);
    if (ruled === false) return;
    if (ruled && typeof ruled === 'object') state = ruled;
    player.state = state;
    player.dirty = true;
  }

  // Called often: each room sends one message with everyone who moved, at its own pace.
  tick() {
    const now = this.now();
    for (const room of this.rooms.values()) {
      const every = Math.max(25, room.config.tickMs || 110);
      const since = now - room.flushed;
      if (since < every - 4) continue;
      room.flushed = now;
      this.rule(room, 'tick', Math.min(since, 1000));
      const list = [];
      for (const p of room.players) {
        if (!p.dirty) continue;
        p.dirty = false;
        list.push([p.id, p.state]);
      }
      if (list.length) this.broadcast(room, { t: 'states', at: now, list });
    }
  }

  // Controls for a game the server runs itself: straight to its rules, never relayed.
  input(player, m) {
    if (!player.room.rules || !player.room.rules.input || this.over(player, 'input')) return;
    const data = cleanData(m.d, this.stateBytes(player));
    if (data) this.rule(player.room, 'input', this.view(player), data);
  }

  setProfile(player, m) {
    if (this.over(player, 'profile')) return;
    const profile = cleanData(m.p, this.limits.profileBytes);
    if (!profile) return;
    player.profile = profile;
    this.broadcast(player.room, { t: 'profile', id: player.id, p: profile }, player);
  }

  message(player, m) {
    if (typeof m.k !== 'string' || !KIND_RE.test(m.k) || this.over(player, 'msg')) return;
    const most = Math.min(player.config.dataBytes || this.limits.dataBytes, this.limits.dataBytesMax);
    let data = cleanData(m.d === undefined ? {} : m.d, most);
    if (!data) return;
    const direct = Number.isInteger(m.to);

    if (m.k === 'chat') {
      // Chat is only ever said out loud to the room, never whispered.
      if (direct || this.over(player, 'chat')) return;
      if (Number.isInteger(data.p) && data.p >= 0 && data.p < 64) data = { p: data.p };
      else {
        if (this.chat === 'phrases') return;
        const text = cleanChat(data.text);
        if (!text) return;
        data = { text };
      }
    }

    if (m.k !== 'chat' && this.rule(player.room, 'message', this.view(player), m.k, data) === true) return;
    // In a private game players only ever hear from its rules.
    if (player.config.private) return;

    const out = { t: 'msg', from: player.id, name: player.name, k: m.k, d: data, direct };
    if (direct) {
      const target = this.ids.get(m.to);
      if (target && target !== player && target.game === player.game) this.send(target, out);
      return;
    }
    this.broadcast(player.room, out, player);
    // The sender sees their own chat as everyone else does (after filtering).
    if (m.k === 'chat') this.send(player, { ...out, self: true });
  }

  add(player, m) {
    const n = m.n;
    if (typeof m.k !== 'string' || !KEY_RE.test(m.k) || !Number.isInteger(n) || n < 1 || n > 100) return;
    if (this.over(player, 'add')) return;
    const shared = player.room.shared;
    if (!Object.prototype.hasOwnProperty.call(shared, m.k) && Object.keys(shared).length >= this.limits.sharedKeys) return;
    shared[m.k] = Math.min(this.limits.sharedMax, (Object.prototype.hasOwnProperty.call(shared, m.k) ? shared[m.k] : 0) + n);
    this.broadcast(player.room, { t: 'shared', key: m.k, value: shared[m.k], by: player.id });
  }

  who(player, m) {
    if (this.over(player, 'who')) return;
    const list = [];
    // A private game never says who is playing or in which room.
    for (const p of player.config.private ? [] : this.ids.values()) {
      if (p.game === player.game && p.room && p !== player) list.push({ id: p.id, name: p.name, room: p.room.label });
    }
    this.send(player, { t: 'who', rid: Number.isInteger(m.rid) ? m.rid : 0, list: list.slice(0, 80) });
  }
}

module.exports = { Rooms, GAMES, LIMITS };
