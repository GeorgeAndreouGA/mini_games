// The quiz match: phases, timing and scoring. No DOM and no sockets, so the
// hub's server runs it for live games (realtime/games/bright-sparks.js) and the
// browser runs the very same code for solo play.
//
// The host keeps the quiz and sends one question at a time. The answer stays
// here until the question closes, so players' browsers never see it early.
//
//   setup -> lobby -> ready -> open -> reveal -> (ready ...) -> final -> lobby
//
// Three kinds of question: 'c' pick one, 'n' guess a number (closest wins) and
// 'o' put the answers in order.
'use strict';

const READY_MS = 3000;     // the question is shown before the answers open
const GRACE_MS = 500;      // an answer pressed on time may arrive a little late
const MAX_PLAYERS = 60;
const TOP = 5;
const AVATARS = 12;
const HATS = 8;
const LOOKS = AVATARS * HATS;            // a look is spark + 12 * hat
const TEAMS = 4;
const BOOSTS = ['half', 'double', 'shield'];
const PENALTY = 250;       // doubled up and got it wrong
const REACTIONS = 6;
const ACT_MS = 600;        // between one player's reactions or team changes
const BIG = 1e12;
const LIMITS = { question: 140, answer: 60, minSecs: 5, maxSecs: 120, questions: 100 };

// Accents and the Greek final sigma do not make a different person.
const nameKey = (name) => String(name).normalize('NFKD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/ς/g, 'σ').replace(/[ _-]/g, '');
const plainText = (raw, max) => String(raw).replace(/\s+/g, ' ').trim().slice(0, max);
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= BIG;
const isOrder = (v, size) => Array.isArray(v) && v.length === size && new Set(v).size === size && v.every((x) => isInt(x, 0, size - 1));

/* 1000 points at once, sliding to 500 at the last moment. */
function pointsFor(ms, secs, double) {
  const part = Math.min(Math.max(ms / (secs * 1000), 0), 1);
  return Math.round(1000 * (1 - part / 2)) * (double ? 2 : 1);
}

/* +100 for every correct answer in a row, up to +500. */
const streakBonus = (streak) => Math.min(Math.max(streak - 1, 0), 5) * 100;

/* How far off a guess can be and still earn something, when nobody said. */
function defaultTol(value) {
  if (Number.isInteger(value) && value >= 1000 && value <= 2100) return 30;   // a year
  return Math.max(2, Math.ceil(Math.abs(value) / 2));
}

function readQuestion(data, clean) {
  if (!data || typeof data.q !== 'string') return null;
  const type = data.type === 'n' || data.type === 'o' ? data.type : 'c';
  const q = clean(data.q, LIMITS.question);
  if (!q) return null;
  let a = [];
  let c;
  let tol = 0;
  if (type === 'n') {
    if (!isNum(data.c)) return null;
    c = data.c;
    tol = isNum(data.tol) && data.tol > 0 ? data.tol : defaultTol(c);
  } else {
    if (!Array.isArray(data.a) || data.a.length < (type === 'o' ? 3 : 2) || data.a.length > 4) return null;
    a = data.a.map((x) => (typeof x === 'string' ? clean(x, LIMITS.answer) : ''));
    if (a.some((x) => !x)) return null;
    if (type === 'o' ? !isOrder(data.c, a.length) : !isInt(data.c, 0, a.length - 1)) return null;
    c = type === 'o' ? data.c.slice() : data.c;
  }
  const of = isInt(data.of, 1, LIMITS.questions) ? data.of : 1;
  return {
    type, q, a, c, tol, of,
    n: isInt(data.n, 1, of) ? data.n : 1,
    secs: isInt(data.t, LIMITS.minSecs, LIMITS.maxSecs) ? data.t : 20,
    double: data.d === true
  };
}

const fresh = () => ({
  score: 0, streak: 0, best: 0, right: 0, gain: 0, ok: false,
  quickMs: 0, quickN: 0, offSum: 0, offN: 0, half: 0,
  boosts: BOOSTS.slice(), boost: '', hide: []
});

/*
 * io:   now(), send(id, kind, data), broadcast(kind, data), kick(id, message)
 * opts: clean(text, max) filters quiz text; allowed(question) may refuse one.
 */
function createMatch(io, opts = {}) {
  const clean = opts.clean || plainText;
  const players = new Map();      // name key -> entry; kept while they are away
  const banned = new Set();
  const settings = { teams: 0, boosts: true };
  const teamScore = new Array(TEAMS).fill(0);
  const teamGain = new Array(TEAMS).fill(0);
  let phase = 'setup';
  let hostKey = '';
  let hostId = 0;
  let question = null;
  let answers = new Map();        // name key -> { i | v | o, ms }
  let tally = [];
  let guesses = [];
  let awards = [];
  let before = new Map();         // name key -> rank before the last question
  let openAt = 0;
  let openedAt = 0;
  let joined = 0;

  const present = () => [...players.values()].filter((p) => p.id);
  const byId = (id) => (id ? present().find((p) => p.id === id) : undefined);
  const ranked = () => [...players.values()].sort((a, b) => b.score - a.score || a.order - b.order);
  const rankOf = (entry) => 1 + [...players.values()].filter((p) => p.score > entry.score).length;
  const answeredNow = () => present().filter((p) => answers.has(p.key)).length;
  const sizeOf = (team) => [...players.values()].filter((p) => p.team === team).length;

  function smallestTeam() {
    let pick = 0;
    for (let t = 1; t < settings.teams; t++) if (sizeOf(t) < sizeOf(pick)) pick = t;
    return pick;
  }

  function standings() {
    const list = Array.from({ length: settings.teams }, (_, t) => ({ t, score: teamScore[t], gain: teamGain[t], size: sizeOf(t) }));
    list.sort((a, b) => b.score - a.score || a.t - b.t);
    for (const x of list) x.rank = 1 + list.filter((y) => y.score > x.score).length;
    return list;
  }

  function view() {
    const v = { phase, host: !!hostId, players: present().length, boosts: settings.boosts };
    if (question && (phase === 'ready' || phase === 'open' || phase === 'reveal')) {
      Object.assign(v, {
        n: question.n, of: question.of, q: question.q, secs: question.secs,
        double: question.double, type: question.type, count: question.a.length
      });
      if (phase !== 'ready') v.a = question.a;
    }
    if (phase === 'ready') v.left = Math.max(0, openAt - io.now());
    if (phase === 'open') {
      v.left = Math.max(0, openedAt + question.secs * 1000 - io.now());
      v.answered = answeredNow();
    }
    if (phase === 'reveal') {
      Object.assign(v, { correct: question.c, got: [...players.values()].filter((p) => p.ok).length });
      if (question.type === 'c') v.tally = tally;
      if (question.type === 'n') v.guesses = guesses;
    }
    if (phase === 'reveal' || phase === 'final') {
      v.total = players.size;
      v.top = ranked().slice(0, TOP).map((p) => ({
        name: p.name, avatar: p.avatar, score: p.score, gain: p.gain, right: p.right,
        streak: p.streak, team: p.team, rank: rankOf(p), was: before.get(p.key) || 0
      }));
    }
    if (settings.teams) v.teams = standings();
    if (phase === 'final') v.awards = awards;
    return v;
  }

  function mine(entry) {
    const got = answers.get(entry.key);
    const out = {
      score: entry.score, rank: rankOf(entry), total: players.size, streak: entry.streak,
      right: entry.right, gain: entry.gain, ok: entry.ok, team: entry.team,
      boosts: entry.boosts, boost: entry.boost, hide: entry.hide,
      at: phase === 'reveal' ? question.n : 0,       // ok and gain are for this one
      answered: !!got, chose: got && got.i !== undefined ? got.i : -1
    };
    if (got && got.v !== undefined) out.guess = got.v;
    if (got && got.o) out.order = got.o;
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
      players: present().map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, score: p.score, team: p.team })),
      teams: settings.teams,
      answered: phase === 'open' ? answeredNow() : 0
    });
  }

  function open() {
    phase = 'open';
    openedAt = io.now();
    publish();
  }

  /* Points for one answer, before streaks and boosts. Marks p.ok. */
  function judge(p, got, closest) {
    const times = question.double ? 2 : 1;
    if (question.type === 'c') {
      tally[got.i] += 1;
      p.ok = got.i === question.c;
      return p.ok ? pointsFor(got.ms, question.secs, question.double) : 0;
    }
    if (question.type === 'o') {
      const placed = got.o.filter((x, k) => x === question.c[k]).length;
      p.ok = placed === question.c.length;
      return p.ok ? pointsFor(got.ms, question.secs, question.double) : placed * 150 * times;
    }
    const off = Math.abs(got.v - question.c);
    p.ok = off <= question.tol / 4;
    p.offSum += Math.min(off / question.tol, 1);
    p.offN += 1;
    return (Math.round(1000 * Math.max(0, 1 - off / question.tol)) + (off === closest ? 200 : 0)) * times;
  }

  function reveal() {
    phase = 'reveal';
    before = new Map([...players.values()].map((p) => [p.key, rankOf(p)]));
    tally = question.type === 'c' ? question.a.map(() => 0) : [];
    guesses = [];
    // With company, the closest guess always earns something.
    const closest = question.type === 'n' && answers.size > 1
      ? Math.min(...[...answers.values()].map((got) => Math.abs(got.v - question.c))) : -1;
    const sum = new Array(TEAMS).fill(0);
    const count = new Array(TEAMS).fill(0);
    for (const p of players.values()) {
      const got = answers.get(p.key);
      p.ok = false;
      let points = got ? judge(p, got, closest) : 0;
      if (p.ok) {
        p.streak += 1;
        p.best = Math.max(p.best, p.streak);
        p.right += 1;
        if (question.type !== 'n') { p.quickMs += got.ms; p.quickN += 1; }
        points += streakBonus(p.streak);
        if (p.boost === 'double') points *= 2;
      } else {
        if (p.boost === 'double') points -= PENALTY;
        if (p.boost !== 'shield') p.streak = 0;
      }
      p.gain = Math.max(points, -p.score) || 0;
      p.score += p.gain;
      if (got && question.type === 'n') guesses.push({ name: p.name, avatar: p.avatar, v: got.v, gain: p.gain, ms: got.ms });
      if (p.id || got) { sum[p.team] += p.gain; count[p.team] += 1; }
    }
    // Teams score their members' average, so a bigger team has no head start.
    for (let t = 0; t < TEAMS; t++) {
      teamGain[t] = t < settings.teams && count[t] ? Math.max(Math.round(sum[t] / count[t]), -teamScore[t]) || 0 : 0;
      teamScore[t] += teamGain[t];
    }
    guesses.sort((a, b) => Math.abs(a.v - question.c) - Math.abs(b.v - question.c) || a.ms - b.ms);
    guesses = guesses.slice(0, 6).map(({ ms, ...rest }) => rest);
    if (question.of >= 4 && question.n === Math.floor(question.of / 2)) {
      for (const p of players.values()) p.half = rankOf(p);
    }
    publish();
  }

  function makeAwards() {
    const all = [...players.values()];
    if (all.length < 2) return [];
    const out = [];
    const give = (id, pool, order, value) => {
      const p = pool.sort((a, b) => order(a) - order(b) || a.order - b.order)[0];
      if (p) out.push({ id, name: p.name, avatar: p.avatar, value: value(p) });
    };
    give('quick', all.filter((p) => p.quickN >= 2), (p) => p.quickMs / p.quickN, (p) => Math.round(p.quickMs / p.quickN / 100) / 10);
    give('streak', all.filter((p) => p.best >= 2), (p) => -p.best, (p) => p.best);
    give('comeback', all.filter((p) => p.half - rankOf(p) >= 1), (p) => rankOf(p) - p.half, (p) => p.half - rankOf(p));
    give('closest', all.filter((p) => p.offN && p.offSum / p.offN < 0.5), (p) => p.offSum / p.offN, (p) => p.offN);
    return out;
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
    setup(data) {
      if (phase !== 'lobby') return;
      const teams = isInt(data.teams, 2, TEAMS) ? data.teams : 0;
      settings.boosts = data.boosts !== false;
      if (teams !== settings.teams) {
        settings.teams = teams;
        teamScore.fill(0);
        [...players.values()].sort((a, b) => a.order - b.order)
          .forEach((p, i) => { p.team = teams ? i % teams : 0; });
      }
      publish();
      tellHost();
    },
    ask(data) {
      if (phase !== 'lobby' && phase !== 'reveal') return;
      const next = readQuestion(data, clean);
      if (!next || (opts.allowed && !opts.allowed(next))) return io.send(hostId, 'rejected', {});
      question = next;
      answers = new Map();
      for (const p of players.values()) Object.assign(p, { gain: 0, ok: false, boost: '', hide: [] });
      teamGain.fill(0);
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
      awards = makeAwards();
      publish();
    },
    again() {
      for (const p of [...players.values()]) {
        if (!p.id) players.delete(p.key);
        else Object.assign(p, fresh());
      }
      question = null;
      answers = new Map();
      before = new Map();
      awards = [];
      teamScore.fill(0);
      teamGain.fill(0);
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

  /* An answer as sent by a phone, or null if it does not fit the question. */
  function readAnswer(p, data) {
    if (question.type === 'n') return isNum(data.v) ? { v: data.v } : null;
    if (question.type === 'o') return isOrder(data.o, question.a.length) ? { o: data.o.slice() } : null;
    return isInt(data.i, 0, question.a.length - 1) && !p.hide.includes(data.i) ? { i: data.i } : null;
  }

  function steady(p) {
    const now = io.now();
    if (p.actedAt !== undefined && now - p.actedAt < ACT_MS) return false;
    p.actedAt = now;
    return true;
  }

  const guest = {
    answer(p, data) {
      if (phase !== 'open' || answers.has(p.key) || data.n !== question.n) return;
      const got = readAnswer(p, data);
      if (!got) return;
      got.ms = Math.min(io.now() - openedAt, question.secs * 1000);
      answers.set(p.key, got);
      io.send(p.id, 'me', mine(p));
      if (hostId) io.send(hostId, 'count', { answered: answeredNow(), players: present().length });
      revealIfAllIn();
    },
    // One power-up a question, each only once a game.
    boost(p, data) {
      if (!settings.boosts || (phase !== 'ready' && phase !== 'open') || data.n !== question.n) return;
      if (p.boost || answers.has(p.key) || !p.boosts.includes(data.b)) return;
      if (data.b === 'half') {
        if (question.type !== 'c' || question.a.length < 3) return;
        const wrong = question.a.map((_, i) => i).filter((i) => i !== question.c);
        for (let i = wrong.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [wrong[i], wrong[j]] = [wrong[j], wrong[i]];
        }
        p.hide = wrong.slice(0, question.a.length - 2);
      }
      p.boost = data.b;
      p.boosts = p.boosts.filter((b) => b !== data.b);
      io.send(p.id, 'me', mine(p));
    },
    team(p, data) {
      if (phase !== 'lobby' || !isInt(data.t, 0, settings.teams - 1) || data.t === p.team || !steady(p)) return;
      p.team = data.t;
      io.send(p.id, 'me', mine(p));
      tellHost();
    },
    react(p, data) {
      if (phase === 'ready' || phase === 'open' || !isInt(data.e, 0, REACTIONS - 1) || !steady(p)) return;
      if (hostId) io.send(hostId, 'react', { e: data.e, name: p.name });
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
        p = { key, order: ++joined, team: smallestTeam(), ...fresh() };
        players.set(key, p);
      }
      p.id = player.id;
      p.name = player.name;
      p.avatar = isInt(profile.look, 0, LOOKS - 1) ? profile.look : 0;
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
      const acts = player.id === hostId ? host : guest;
      if (!Object.prototype.hasOwnProperty.call(acts, data.do)) return;
      if (acts === host) return host[data.do](data);
      const p = byId(player.id);
      if (p) guest[data.do](p, data);
    },

    tick() {
      if (phase === 'ready' && io.now() >= openAt) open();
      else if (phase === 'open' && io.now() >= openedAt + question.secs * 1000 + GRACE_MS) reveal();
    }
  };
}

module.exports = {
  createMatch, pointsFor, streakBonus, defaultTol, readQuestion, nameKey,
  LIMITS, READY_MS, GRACE_MS, MAX_PLAYERS, AVATARS, HATS, LOOKS, TEAMS, BOOSTS, PENALTY, REACTIONS
};
