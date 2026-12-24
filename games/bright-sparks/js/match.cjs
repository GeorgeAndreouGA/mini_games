// The quiz match: phases, timing and scoring. No DOM and no sockets, so the
// hub's server runs it for live games (realtime/games/bright-sparks.js) and the
// browser runs the very same code for solo play.
//
// The host keeps the quiz and sends one question at a time. The answer stays
// here until the question closes, so players' browsers never see it early.
//
//   setup -> lobby -> ready -> open -> reveal -> (ready ...) -> final -> lobby
'use strict';

const READY_MS = 3000;     // the question is shown before the answers open
const GRACE_MS = 500;      // an answer pressed on time may arrive a little late
const MAX_PLAYERS = 60;
const TOP = 5;
const AVATARS = 12;
const LIMITS = { question: 140, answer: 60, minSecs: 5, maxSecs: 120, questions: 100 };

const nameKey = (name) => String(name).toLowerCase().replace(/[ _-]/g, '');
const plainText = (raw, max) => String(raw).replace(/\s+/g, ' ').trim().slice(0, max);
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

/* 1000 points at once, sliding to 500 at the last moment. */
function pointsFor(ms, secs, double) {
  const part = Math.min(Math.max(ms / (secs * 1000), 0), 1);
  return Math.round(1000 * (1 - part / 2)) * (double ? 2 : 1);
}

/* +100 for every correct answer in a row, up to +500. */
const streakBonus = (streak) => Math.min(Math.max(streak - 1, 0), 5) * 100;

function readQuestion(data, clean) {
  if (!data || typeof data.q !== 'string' || !Array.isArray(data.a)) return null;
  if (data.a.length < 2 || data.a.length > 4 || !isInt(data.c, 0, data.a.length - 1)) return null;
  const q = clean(data.q, LIMITS.question);
  const a = data.a.map((x) => (typeof x === 'string' ? clean(x, LIMITS.answer) : ''));
  if (!q || a.some((x) => !x)) return null;
  const of = isInt(data.of, 1, LIMITS.questions) ? data.of : 1;
  return {
    q, a, c: data.c, of,
    n: isInt(data.n, 1, of) ? data.n : 1,
    secs: isInt(data.t, LIMITS.minSecs, LIMITS.maxSecs) ? data.t : 20,
    double: data.d === true
  };
}

/*
 * io:   now(), send(id, kind, data), broadcast(kind, data), kick(id, message)
 * opts: clean(text, max) filters quiz text; allowed(question) may refuse one.
 */
function createMatch(io, opts = {}) {
  const clean = opts.clean || plainText;
  const players = new Map();      // name key -> entry; kept while they are away
  const banned = new Set();
  let phase = 'setup';
  let hostKey = '';
  let hostId = 0;
  let question = null;
  let answers = new Map();        // name key -> { i, ms }
  let tally = [];
  let before = new Map();         // name key -> rank before the last question
  let openAt = 0;
  let openedAt = 0;
  let joined = 0;

  const present = () => [...players.values()].filter((p) => p.id);
  const byId = (id) => (id ? present().find((p) => p.id === id) : undefined);
  const ranked = () => [...players.values()].sort((a, b) => b.score - a.score || a.order - b.order);
  const rankOf = (entry) => 1 + [...players.values()].filter((p) => p.score > entry.score).length;
  const answeredNow = () => present().filter((p) => answers.has(p.key)).length;

  function view() {
    const v = { phase, host: !!hostId, players: present().length };
    if (question && (phase === 'ready' || phase === 'open' || phase === 'reveal')) {
      Object.assign(v, { n: question.n, of: question.of, q: question.q, secs: question.secs, double: question.double, count: question.a.length });
      if (phase !== 'ready') v.a = question.a;
    }
    if (phase === 'ready') v.left = Math.max(0, openAt - io.now());
    if (phase === 'open') {
      v.left = Math.max(0, openedAt + question.secs * 1000 - io.now());
      v.answered = answeredNow();
    }
    if (phase === 'reveal') Object.assign(v, { correct: question.c, tally });
    if (phase === 'reveal' || phase === 'final') {
      v.total = players.size;
      v.top = ranked().slice(0, TOP).map((p) => ({
        name: p.name, avatar: p.avatar, score: p.score, gain: p.gain, right: p.right,
        rank: rankOf(p), was: before.get(p.key) || 0
      }));
    }
    return v;
  }

  function mine(entry) {
    const out = {
      score: entry.score, rank: rankOf(entry), total: players.size, streak: entry.streak,
      right: entry.right, chose: answers.has(entry.key) ? answers.get(entry.key).i : -1, gain: entry.gain
    };
    // Who is just above, so a player knows what to chase.
    const above = ranked().filter((p) => p.score > entry.score).pop();
    if (above) out.ahead = { name: above.name, by: above.score - entry.score };
    return out;
  }

  function publish() {
    io.broadcast('view', view());
    for (const p of present()) io.send(p.id, 'me', mine(p));
  }

  function tellHost() {
    if (!hostId) return;
    io.send(hostId, 'roster', {
      players: present().map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, score: p.score })),
      answered: phase === 'open' ? answeredNow() : 0
    });
  }

  function open() {
    phase = 'open';
    openedAt = io.now();
    publish();
  }

  function reveal() {
    phase = 'reveal';
    before = new Map([...players.values()].map((p) => [p.key, rankOf(p)]));
    tally = question.a.map(() => 0);
    for (const p of players.values()) {
      const got = answers.get(p.key);
      if (got) tally[got.i] += 1;
      if (got && got.i === question.c) {
        p.streak += 1;
        p.right += 1;
        p.gain = pointsFor(got.ms, question.secs, question.double) + streakBonus(p.streak);
        p.score += p.gain;
      } else {
        p.streak = 0;
        p.gain = 0;
      }
    }
    publish();
  }

  function revealIfAllIn() {
    if (phase !== 'open') return;
    const here = present();
    if (here.length && here.every((p) => answers.has(p.key))) reveal();
  }

  function claim(player, data) {
    const key = typeof data.key === 'string' && data.key.length >= 16 && data.key.length <= 64 ? data.key : '';
    if (!key || (hostKey && key !== hostKey)) return io.send(player.id, 'hosting', { ok: false });
    hostKey = key;
    hostId = player.id;
    players.delete(nameKey(player.name));
    if (phase === 'setup') phase = 'lobby';
    io.send(player.id, 'hosting', { ok: true });
    io.broadcast('host', { here: true });
    io.send(player.id, 'view', view());
    tellHost();
  }

  const host = {
    ask(data) {
      if (phase !== 'lobby' && phase !== 'reveal') return;
      const next = readQuestion(data, clean);
      if (!next || (opts.allowed && !opts.allowed(next))) return io.send(hostId, 'rejected', {});
      question = next;
      answers = new Map();
      for (const p of players.values()) p.gain = 0;
      phase = 'ready';
      openAt = io.now() + READY_MS;
      publish();
    },
    skip() {
      if (phase === 'ready') open();
      else if (phase === 'open') reveal();
    },
    finish() {
      if (phase === 'setup' || phase === 'lobby' || phase === 'final') return;
      if (phase === 'open') reveal();
      phase = 'final';
      publish();
    },
    again() {
      for (const p of [...players.values()]) {
        if (!p.id) players.delete(p.key);
        else Object.assign(p, { score: 0, streak: 0, right: 0, gain: 0 });
      }
      question = null;
      answers = new Map();
      before = new Map();
      phase = 'lobby';
      publish();
      tellHost();
    },
    kick(data) {
      const p = byId(data.id);
      if (!p) return;
      banned.add(p.key);
      players.delete(p.key);
      io.kick(p.id, 'The host removed you from this game.');
      tellHost();
      revealIfAllIn();
    }
  };

  return {
    get phase() { return phase; },

    join(player) {
      const profile = player.profile || {};
      if (profile.role === 'host') return;          // a claim follows
      if (phase === 'setup') return io.send(player.id, 'nogame', {});
      const key = nameKey(player.name);
      if (banned.has(key)) return io.kick(player.id, 'The host removed you from this game.');
      let p = players.get(key);
      if (!p) {
        if (players.size >= MAX_PLAYERS) return io.send(player.id, 'full', {});
        p = { key, order: ++joined, score: 0, streak: 0, right: 0, gain: 0 };
        players.set(key, p);
      }
      p.id = player.id;
      p.name = player.name;
      p.avatar = isInt(profile.look, 0, AVATARS - 1) ? profile.look : 0;
      io.send(p.id, 'view', view());
      io.send(p.id, 'me', mine(p));
      tellHost();
    },

    leave(player) {
      if (player.id === hostId) {
        hostId = 0;
        io.broadcast('host', { here: false });
        return;
      }
      const p = byId(player.id);
      if (!p) return;
      p.id = 0;
      if (phase === 'lobby') players.delete(p.key);
      tellHost();
      revealIfAllIn();
    },

    input(player, data) {
      if (!data || typeof data.do !== 'string') return;
      if (data.do === 'host') return claim(player, data);
      if (player.id === hostId) {
        if (Object.prototype.hasOwnProperty.call(host, data.do)) host[data.do](data);
        return;
      }
      if (data.do !== 'answer' || phase !== 'open') return;
      const p = byId(player.id);
      if (!p || answers.has(p.key) || data.n !== question.n || !isInt(data.i, 0, question.a.length - 1)) return;
      answers.set(p.key, { i: data.i, ms: Math.min(io.now() - openedAt, question.secs * 1000) });
      io.send(p.id, 'me', mine(p));
      if (hostId) io.send(hostId, 'count', { answered: answeredNow(), players: present().length });
      revealIfAllIn();
    },

    tick() {
      if (phase === 'ready' && io.now() >= openAt) open();
      else if (phase === 'open' && io.now() >= openedAt + question.secs * 1000 + GRACE_MS) reveal();
    }
  };
}

module.exports = { createMatch, pointsFor, streakBonus, readQuestion, nameKey, LIMITS, READY_MS, GRACE_MS, MAX_PLAYERS, AVATARS };
