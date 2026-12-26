// Snowbell Cove: the village on screen, walking about in it, and meeting others.
import { W, H, SPECIES, PALS, PLACES, NEIGHBOURS, PHRASES, REPLIES, CLOTHES } from './data.js';
import * as sim from './sim.js';
import { drawCritter, drawPal, heart } from './art-critter.js';
import { SCENES, sky, room, label, box, oval, path, snowman } from './art-scenes.js';
import { drawFurniture } from './art-items.js';
import { MINI } from './mini.js';
import { createPanels } from './panels.js';
import { createEntry } from './entry.js';
import { createAnim, advance, createPal, follow, THROW_RELEASE, THROW_SECS } from './anim.js';

const TAU = Math.PI * 2;
const SAVE_KEY = 'cove:save';
const GAME = 'snowbell-cove';
const FLIGHT = 0.48;   // seconds a snowball is in the air
const $ = (id) => document.getElementById(id);

const stage = $('stage');
const canvas = $('view');
const g = canvas.getContext('2d');

if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h) { this.rect(x, y, w, h); };
}

const sound = (name) => window.coveSound && window.coveSound.play(name);
const chime = (i) => window.coveSound && window.coveSound.chime(i);

/* ── Save ────────────────────────────────────────────────────────────── */
function load() {
  try { return sim.sanitize(JSON.parse(localStorage.getItem(SAVE_KEY))); } catch (_) { return null; }
}

const app = {
  S: load(),
  net: null,
  playing: false,
  place: 'square',
  home: null,          // { id, name, layout } while visiting someone else's cabin
  me: { x: 800, y: 700, facing: 1, path: [], moving: false, emote: '', emoteLeft: 0, emoteSeq: 0, snowed: 0, then: null, chasing: null },
  others: new Map(),   // other players in this place, smoothed for drawing
  bubbles: new Map(),
  balls: [],
  splats: [],
  muted: new Set(),
  parcel: null,
  mini: null,
  challenge: null,
  placing: null,
  offlineSnow: 0,
  visitedToday: new Set(),
  sound
};

let saveTimer = 0;
app.save = () => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(app.saveNow, 250);
};
app.saveNow = () => {
  if (!app.S) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(app.S)); } catch (_) {}
};
window.addEventListener('pagehide', () => app.saveNow());

/* ── Messages on screen ──────────────────────────────────────────────── */
const toasts = [];
let toastBusy = false;
function nextToast() {
  const el = $('toast');
  if (!toasts.length) { toastBusy = false; el.classList.remove('show'); return; }
  toastBusy = true;
  el.textContent = toasts.shift();
  el.classList.add('show');
  setTimeout(() => { el.classList.remove('show'); setTimeout(nextToast, 180); }, toasts.length > 1 ? 1600 : 2600);
}
app.toast = (text) => {
  if (toasts[toasts.length - 1] === text) return;
  toasts.push(text);
  if (toasts.length > 4) toasts.shift();
  if (!toastBusy) nextToast();
};

// After anything that might earn something: tasks, stamps, the hub score, the save.
app.changed = () => {
  const S = app.S;
  for (const stamp of sim.newStamps(S)) {
    app.toast(stamp.icon + ' New stamp: ' + stamp.name);
    sound('level');
  }
  if (window.HubScores) window.HubScores.report(GAME, Object.keys(S.stamps).length, { unit: 'stamps' });
  app.hud();
  app.save();
};

app.task = (id, amount = 1) => {
  for (const def of sim.progress(app.S, id, amount)) {
    app.toast('📋 ' + def.text + ' · +' + def.reward + ' coins');
    sound('cash');
  }
};

/* ── Where things are ────────────────────────────────────────────────── */
const outdoors = () => PLACES[app.place].kind === 'out';
const seconds = () => (app.net && app.net.online ? app.net.now() : Date.now()) / 1000;

function nightAmount() {
  if (!outdoors()) return 0;
  const lock = window._coveThemeLock;
  if (lock) return lock === 'night' ? 1 : 0;
  const t = seconds() % 720; // 8 minutes of day, 4 of night, shared by everyone
  if (t < 450) return 0;
  if (t < 510) return (t - 450) / 60;
  if (t < 660) return 1;
  return 1 - (t - 660) / 60;
}
app.isNight = () => nightAmount() > 0.6;

// The cabin on show: your own, or the one you are visiting.
function cabinLook() {
  if (app.home) return app.home.layout;
  return { wall: app.S.wall, floor: app.S.floor, placed: app.S.placed };
}

const depth = (y) => (outdoors() ? 0.86 + sim.clamp((y - 470) / 390, 0, 1) * 0.34 : 1.12);

let grid = null;
function extraBlocks() { return app.place === 'cabin' ? sim.furnitureBlocks(cabinLook().placed) : null; }
app.rebuild = () => {
  grid = app.place === 'cabin' ? sim.buildGrid('cabin', extraBlocks()) : sim.staticGrid(app.place);
  staticKey = '';
};

function roomFor(place) {
  if (place !== 'cabin') return place;
  if (app.home) return 'home-' + app.home.id;
  return 'home-' + (app.net ? app.net.id : 0);
}

/* ── Running animations, one for each critter and pal on show ────────── */
const actors = new Map();
const pals = new Map();
function actor(key, input, t) {
  let a = actors.get(key);
  if (!a) actors.set(key, (a = createAnim()));
  return advance(a, { ...input, calm: window._coveNoMotion }, t);
}
const PAL_JOINS_IN = new Set(['wave', 'dance', 'cheer', 'laugh', 'love']);
function trail(key, owner, s, emote, t) {
  let pal = pals.get(key);
  if (!pal) pals.set(key, (pal = createPal()));
  return follow(pal, owner.x - owner.facing * 68 * s, owner.y + 6, s, owner.facing, t, PAL_JOINS_IN.has(emote));
}

/* ── Moving between places ───────────────────────────────────────────── */
let fade = 0;
app.goTo = (place, at, home) => {
  if (!own(PLACES, place)) return;
  app.panels.close();
  app.placing = null;
  app.place = place;
  app.home = place === 'cabin' ? home || null : null;
  const me = app.me;
  const [x, y] = at || PLACES[place].spawn;
  me.path = [];
  me.then = null;
  me.chasing = null;
  me.moving = false;
  app.rebuild();
  const free = sim.nearestOpen(grid, x, y);
  me.x = free.x;
  me.y = free.y;
  app.others.clear();
  app.balls = [];
  app.splats = [];
  actors.clear();
  pals.clear();
  footprints.length = 0;
  camera.snap = true;
  fade = 1;
  if (app.net && app.net.online) {
    app.net.setState(myState());
    // Already in that room (just joined, or the map pin for here): nobody new is sent.
    if (app.net.room === roomFor(place)) app.net.players.forEach(upsert);
    else app.net.move(roomFor(place));
  }
  app.S.visited[place] = 1;
  if (!app.visitedToday.has(place)) {
    app.visitedToday.add(place);
    app.task('visit');
  }
  if (window.coveSound) window.coveSound.startMusic(PLACES[place].music);
  app.changed();
};
app.goHome = () => app.goTo('cabin', null, null);

/* ── Chat, emotes and snowballs ──────────────────────────────────────── */
function say(key, text, secs = 4.2) {
  app.bubbles.set(key, { text: String(text).slice(0, 90), left: secs });
}

const timers = [];
const later = (secs, fn) => timers.push({ left: secs, fn });

function neighboursHere() {
  const t = seconds();
  return NEIGHBOURS.map((n) => ({ n, pose: sim.npcPose(n.id, t) })).filter((e) => e.pose.place === app.place);
}
app.neighboursHere = neighboursHere;

function neighbourAnswers(text) {
  const me = app.me;
  const near = neighboursHere().filter((e) => Math.hypot(e.pose.x - me.x, e.pose.y - me.y) < 420);
  if (!near.length) return;
  const found = REPLIES.find(([pattern]) => pattern.test(text));
  if (!found) return;
  const { n } = near[Math.floor(Math.random() * near.length)];
  const lines = found[1];
  later(0.9, () => { say(n.id, lines[Math.floor(Math.random() * lines.length)]); sound('talk'); });
}

app.say = (message) => {
  if (!app.playing) return;
  const text = typeof message === 'number' ? PHRASES[message] : String(message).trim().slice(0, 80);
  if (!text) return;
  if (app.net && app.net.online) {
    // The bubble appears when the server echoes it back, filtered.
    app.net.send('chat', typeof message === 'number' ? { p: message } : { text });
  } else {
    say('me', text);
    sound('talk');
  }
  neighbourAnswers(text);
};

app.emote = (id) => {
  const me = app.me;
  me.emote = id;
  me.emoteSeq += 1;
  me.emoteLeft = id === 'sit' ? 600 : id === 'throw' ? THROW_SECS : 3.2;
  me.path = [];
  me.then = null;
  if (id !== 'throw') {
    if (app.net) app.net.send('emote', { e: id });
    if (id === 'wave' || id === 'dance') {
      app.task('emote');
      for (const { n, pose } of neighboursHere()) {
        if (Math.hypot(pose.x - me.x, pose.y - me.y) < 320 && Math.random() < 0.6) later(0.8 + Math.random(), () => app.npcEmote(n.id, id));
      }
    }
    sound(id === 'dance' ? 'done' : 'pick');
    app.changed();
  }
};

const npcActs = new Map();
let npcSeq = 0;
app.npcEmote = (id, emote, secs = 2.4, face = 0) => npcActs.set(id, { emote, face, seq: ++npcSeq, left: secs, snowed: (npcActs.get(id) || {}).snowed || 0 });

// The ball shows once the throwing arm has come over.
const snowball = (x0, y0, x1, y1, mine) => ({ x0, y0, x1, y1, t: -THROW_RELEASE / FLIGHT, mine });

app.throwAt = (tx, ty) => {
  const me = app.me;
  if (app.balls.filter((b) => b.mine).length >= 3) return;
  const reach = Math.hypot(tx - me.x, ty - me.y);
  if (reach > 700) { tx = me.x + ((tx - me.x) * 700) / reach; ty = me.y + ((ty - me.y) * 700) / reach; }
  me.facing = tx < me.x ? -1 : 1;
  app.emote('throw');
  const ball = snowball(me.x + me.facing * 58, me.y - 100, tx, ty, true);
  app.balls.push(ball);
  if (app.net) app.net.send('ball', { x0: Math.round(ball.x0), y0: Math.round(ball.y0), x1: Math.round(tx), y1: Math.round(ty) });
  sound('throw');
};

function land(ball) {
  sound('puff');
  app.splats.push({ x: ball.x1, y: ball.y1, age: 0 });
  const hit = (x, y) => Math.abs(ball.x1 - x) < 52 && ball.y1 < y + 24 && ball.y1 > y - 150;
  const me = app.me;
  if (!ball.mine) {
    if (hit(me.x, me.y)) me.snowed = 2;
    return;
  }
  for (const { n, pose } of neighboursHere()) {
    if (!hit(pose.x, pose.y)) continue;
    const act = npcActs.get(n.id) || { emote: '', left: 0 };
    npcActs.set(n.id, { ...act, snowed: 1.8 });
    say(n.id, ['Hey! ❄', 'Brrr!', 'Good arm!', 'Oh, it’s on!'][Math.floor(Math.random() * 4)], 2);
    app.S.stats.hits += 1;
    app.task('snowball');
    if (!n.keeper && Math.random() < 0.55) {
      later(1.1, () => {
        const p = sim.npcPose(n.id, seconds());
        if (p.place !== app.place) return;
        const side = app.me.x < p.x ? -1 : 1;
        app.npcEmote(n.id, 'throw', THROW_SECS, side);
        app.balls.push(snowball(p.x + side * 58, p.y - 100, app.me.x, app.me.y - 30, false));
      });
    }
    app.changed();
    return;
  }
  for (const o of app.others.values()) {
    if (!hit(o.x, o.y)) continue;
    app.S.stats.hits += 1;
    app.task('snowball');
    app.changed();
    return;
  }
}

/* ── Other players ───────────────────────────────────────────────────── */
const num = (v, lo, hi, or) => (Number.isFinite(v) ? sim.clamp(v, lo, hi) : or);
const own = (table, key) => Object.prototype.hasOwnProperty.call(table, key);

// Whatever another browser says about itself is checked before it is drawn.
function lookOf(profile) {
  const p = profile || {};
  const wear = {};
  for (const slot of sim.SLOTS) {
    const id = p.wear && p.wear[slot];
    wear[slot] = own(sim.CLOTHES_BY, id) && sim.CLOTHES_BY[id].slot === slot ? id : '';
  }
  return { species: own(SPECIES, p.sp) ? p.sp : 'fox', fur: num(p.fur, 0, 3, 0) | 0, wear, pal: own(PALS, p.pal) ? p.pal : '' };
}

function layoutOf(home) {
  const h = home || {};
  return {
    wall: own(sim.WALL_BY, h.w) ? h.w : 'wall_pine',
    floor: own(sim.FLOOR_BY, h.f) ? h.f : 'floor_plank',
    placed: sim.cleanPlaced(h.p)
  };
}

const myProfile = () => ({
  sp: app.S.species, fur: app.S.fur, wear: app.S.wear, pal: app.S.pal,
  home: { w: app.S.wall, f: app.S.floor, p: app.S.placed }
});
app.myLook = () => ({ species: app.S.species, fur: app.S.fur, wear: app.S.wear });
app.publish = () => {
  if (app.net) app.net.setProfile(myProfile());
  app.save();
};

const myState = () => {
  const me = app.me;
  return {
    x: Math.round(me.x), y: Math.round(me.y), f: me.facing, m: me.moving ? 1 : 0,
    e: me.emote === 'throw' ? 'throw' : me.emote, g: app.mini ? app.mini.id : ''
  };
};

const EMOTE_OK = new Set(['', 'wave', 'dance', 'cheer', 'sit', 'laugh', 'love', 'throw']);
function upsert(player) {
  const s = player.state || {};
  const spawn = PLACES[app.place].spawn;
  let o = app.others.get(player.id);
  if (!o) {
    o = { id: player.id, name: String(player.name).slice(0, 16), x: num(s.x, 0, W, spawn[0]), y: num(s.y, 0, H, spawn[1]), facing: 1, moving: false, emote: '', snowed: 0, mini: '', throwing: 0, throws: 0 };
    app.others.set(player.id, o);
  }
  o.look = lookOf(player.profile);
  o.profile = player.profile;
  o.tx = num(s.x, 0, W, o.x);
  o.ty = num(s.y, 0, H, o.y);
  o.facing = s.f < 0 ? -1 : 1;
  o.walking = !!s.m;
  o.emote = EMOTE_OK.has(s.e) ? s.e : '';
  o.mini = own(MINI, s.g) ? s.g : '';
  if (app.home && app.home.id === player.id && player.profile && player.profile.home) {
    const next = layoutOf(player.profile.home);
    if (JSON.stringify(next) !== JSON.stringify(app.home.layout)) { app.home.layout = next; app.rebuild(); }
  }
}

app.onlineCount = () => (app.net && app.net.online ? app.others.size + 1 : 0);

function wireNet(net) {
  net.on('welcome', (w) => {
    app.others.clear();
    for (const p of w.players) upsert(p);
    net.setProfile(myProfile());
    // A new connection has a new id, so your own cabin has a new room number.
    if (app.playing && w.room.split('~')[0] !== roomFor(app.place)) net.move(roomFor(app.place));
    app.entry.welcomed();
    app.hud();
  });
  net.on('refused', (r) => app.entry.refused(r.message));
  net.on('join', (p) => {
    upsert(p);
    if (app.playing) app.toast(p.name + ' is here');
    sound('pick');
    app.hud();
  });
  net.on('leave', (p) => {
    app.others.delete(p.id);
    app.bubbles.delete('p' + p.id);
    app.hud();
  });
  net.on('state', upsert);
  net.on('profile', upsert);
  net.on('shared', ({ key, value }) => {
    if (key !== 'snow' || app.place !== 'square') return;
    if (value > 0 && value % sim.SNOWMAN_GOAL === 0) app.snowmanDone();
  });
  net.on('status', (status) => {
    if (status !== 'online') { app.others.clear(); app.hud(); }
    app.entry.status(status);
  });
  net.on('closed', ({ message }) => app.toast(message));
  net.on('msg', onMessage);
}

function onMessage({ from, name, kind, data, self }) {
  const d = data || {};
  if (kind === 'chat') {
    const text = Number.isInteger(d.p) ? PHRASES[d.p] : typeof d.text === 'string' ? d.text : '';
    if (!text || (!self && app.muted.has(String(name).toLowerCase()))) return;
    say(self ? 'me' : 'p' + from, text);
    sound('talk');
    return;
  }
  const o = app.others.get(from);
  if (kind === 'emote') {
    if (o && EMOTE_OK.has(d.e)) o.emote = d.e;
  } else if (kind === 'ball') {
    if (app.balls.length < 24) app.balls.push(snowball(num(d.x0, 0, W, 0), num(d.y0, 0, H, 0), num(d.x1, 0, W, 0), num(d.y1, 0, H, 0), false));
    if (o) { o.throwing = THROW_SECS; o.throws += 1; o.facing = num(d.x1, 0, W, 0) < o.x ? -1 : 1; }
  } else if (!app.muted.has(String(name).toLowerCase())) {
    // The rest are private: gifts, challenges and cabin visits.
    if (kind === 'gift' && own(sim.TREAT_BY, d.treat)) {
      if (sim.receiveTreat(app.S, d.treat)) {
        app.toast('🎁 ' + name + ' gave you ' + sim.TREAT_BY[d.treat].name.toLowerCase() + '!');
        sound('level');
        app.changed();
      }
    } else if (kind === 'chal' && own(MINI, d.g) && Number.isInteger(d.seed)) {
      app.panels.challenged(from, String(name), d.g, d.seed);
    } else if (kind === 'chalyes') {
      const c = app.challenge;
      if (c && c.id === from && !c.started && !app.mini) app.startMini(c.game, c.seed, c);
      else app.net.send('chalno', {}, from);
    } else if (kind === 'chalno' && app.challenge && app.challenge.id === from) {
      app.challenge = null;
      app.toast(name + ' can’t play right now');
    } else if ((kind === 'chalsc' || kind === 'chalend') && app.challenge && app.challenge.id === from) {
      app.challenge.theirs = num(d.s, 0, 100000, 0) | 0;
      app.challenge.heard = Date.now();
      if (kind === 'chalend') { app.challenge.theyEnded = true; app.settleChallenge(); }
    } else if (kind === 'homeq') {
      app.net.send('homeis', { w: app.S.wall, f: app.S.floor, p: app.S.placed }, from);
    } else if (kind === 'homeis' && app.awaitingHome === from) {
      app.awaitingHome = 0;
      app.goTo('cabin', null, { id: from, name: String(name), layout: layoutOf(d) });
      app.toast('Visiting ' + name + '’s cabin');
    }
  }
}

app.visit = (id, name) => {
  const o = app.others.get(id);
  if (o && o.profile && o.profile.home) {
    app.goTo('cabin', null, { id, name, layout: layoutOf(o.profile.home) });
    app.toast('Visiting ' + name + '’s cabin');
    return;
  }
  app.awaitingHome = id;
  app.net.send('homeq', {}, id);
};

/* ── Mini-games ──────────────────────────────────────────────────────── */
app.startMini = (id, seed, challenge = null) => {
  if (!MINI[id]) return;
  app.panels.close();
  const seedNow = seed !== undefined ? seed : Math.floor(Math.random() * 1e9);
  const game = MINI[id]({ seed: seedNow, look: app.myLook(), sound, chime });
  app.mini = { id, game, sent: 0, over: false };
  app.challenge = challenge;
  if (challenge) Object.assign(challenge, { theirs: challenge.theirs || 0, done: false, started: true, heard: Date.now() });
  app.me.path = [];
  app.me.moving = false;
  keys.clear();
  $('hud').hidden = true;
  $('miniBar').hidden = false;
  stage.classList.add('in-mini');
  stage.dataset.mini = app.mini.id;
  $('miniTitle').textContent = game.title;
  resize();
  app.toast(game.help);
  if (window.coveSound) window.coveSound.startMusic('game');
};

app.endMini = (quit) => {
  const mini = app.mini;
  if (!mini) return;
  const score = mini.game.score;
  app.mini = null;
  $('miniBar').hidden = true;
  $('hud').hidden = false;
  stage.classList.remove('in-mini');
  resize();
  camera.snap = true;
  if (window.coveSound) window.coveSound.startMusic(PLACES[app.place].music);

  const S = app.S;
  const stats = mini.game.stats;
  const best = { toss: 'tossBest', skate: 'skateBest', chime: 'chimeBest' }[mini.id];
  const isBest = score > S.stats[best];
  S.stats[best] = Math.max(S.stats[best], score);
  if (stats.loop) S.stats.loopBest = Math.max(S.stats.loopBest, stats.loop);
  const coins = sim.addCoins(S, mini.id === 'chime' ? score * 8 : score / (mini.id === 'toss' ? 6 : 5));
  app.task(mini.id, score);
  const favoured = sim.favourScore(S, mini.id, score);
  const title = mini.game.title;
  if (app.net && score > 0) app.net.send('score', { g: mini.id, s: score });
  app.changed();
  if (app.challenge) {
    app.challenge.mine = score;
    app.challenge.done = true;
    if (app.net) app.net.send('chalend', { s: score }, app.challenge.id);
    app.settleChallenge();
    return;
  }
  if (!quit) app.panels.result(mini.id, title, score, coins, isBest, favoured);
};

app.settleChallenge = () => {
  const c = app.challenge;
  if (!c || !c.done || !c.theyEnded) {
    if (c && c.done) app.toast('Waiting for ' + c.name + ' to finish…');
    return;
  }
  app.panels.versus(c);
  app.challenge = null;
};

// A challenge never waits for ever: on an answer, or on someone who has gone.
function checkChallenge() {
  const c = app.challenge;
  if (!c) return;
  if (!c.started && Date.now() - c.asked > 30000) {
    app.challenge = null;
    app.toast(c.name + ' didn’t answer');
  } else if (c.done && !c.theyEnded && Date.now() - c.heard > 15000) {
    c.theyEnded = true;
    app.settleChallenge();
  }
}

/* ── The co-op snowman ───────────────────────────────────────────────── */
let snowWait = 0;
const snowTotal = () => (app.net && app.net.online ? app.net.shared.snow || 0 : app.offlineSnow);
app.addSnow = () => {
  if (snowWait > 0) return;
  snowWait = 0.5;
  app.me.facing = 1;
  app.emote('throw');
  sound('puff');
  if (app.net && app.net.online) app.net.add('snow', 1);
  else {
    app.offlineSnow += 1;
    if (app.offlineSnow % sim.SNOWMAN_GOAL === 0) app.snowmanDone();
  }
};
app.snowmanDone = () => {
  sim.addCoins(app.S, 25);
  app.S.stats.snowmen += 1;
  app.toast('⛄ The snowman is finished! +25 coins for everyone here');
  sound('level');
  app.changed();
};

/* ── Parcel Run ──────────────────────────────────────────────────────── */
app.startParcels = () => {
  const pool = NEIGHBOURS.filter((n) => n.id !== 'barnaby').map((n) => n.id);
  const list = [];
  while (list.length < 5) list.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  app.parcel = { list, i: 0, left: 180 };
  app.panels.close();
  app.toast('📦 Five parcels, three minutes. Check the map!');
  sound('start');
  app.hud();
};
app.parcelFor = () => (app.parcel ? app.parcel.list[app.parcel.i] : '');
app.deliver = () => {
  const p = app.parcel;
  const id = app.parcelFor();
  p.i += 1;
  app.S.stats.parcels += 1;
  app.task('parcel');
  const coins = sim.addCoins(app.S, 14);
  app.toast('📦 Delivered to ' + sim.NPC_BY[id].name + ' · +' + coins + ' coins');
  say(id, ['A parcel! Thank you!', 'For me? Lovely.', 'Right on time!'][p.i % 3]);
  app.npcEmote(id, 'cheer');
  sound('cash');
  if (p.i >= p.list.length) {
    const bonus = sim.addCoins(app.S, 10 + Math.floor(p.left / 3));
    app.toast('All delivered! Speed bonus +' + bonus + ' coins');
    app.parcel = null;
  }
  app.changed();
};

/* ── Things to touch ─────────────────────────────────────────────────── */
function targetsHere() {
  const list = [];
  const t = PLACES[app.place];
  for (const { n, pose } of neighboursHere()) {
    const s = depth(pose.y);
    // Keepers stand behind counters, so they can be spoken to from further off.
    list.push({ type: 'npc', id: n.id, name: n.name, x: pose.x, y: pose.y, r: { x: pose.x - 40 * s, y: pose.y - 150 * s, w: 80 * s, h: 160 * s }, reach: n.keeper ? 160 : 110 });
  }
  for (const o of app.others.values()) {
    const s = depth(o.y);
    list.push({ type: 'player', id: o.id, name: o.name, x: o.x, y: o.y, r: { x: o.x - 40 * s, y: o.y - 150 * s, w: 80 * s, h: 160 * s }, reach: 160 });
  }
  list.sort((a, b) => b.y - a.y);
  for (const spot of t.spots) {
    if (app.home && spot.id === 'chest') continue;
    list.push({ type: 'spot', id: spot.id, name: spot.label, x: spot.at[0], y: spot.at[1], r: spot, reach: 36 });
  }
  for (const exit of t.exits) list.push({ type: 'exit', id: exit.id, name: exit.label, x: exit.walkTo[0], y: exit.walkTo[1], r: exit, reach: 36, exit });
  return list;
}

const inside = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

function walkTo(x, y, then) {
  const me = app.me;
  if (me.emote) { me.emote = ''; me.emoteLeft = 0; }
  me.chasing = null;
  me.path = sim.findPath(grid, me, { x, y });
  me.then = then || null;
}

function use(target) {
  const me = app.me;
  me.facing = target.r.x + target.r.w / 2 < me.x ? -1 : 1;
  if (target.type === 'npc') app.panels.neighbour(target.id);
  else if (target.type === 'player') app.panels.player(target.id);
  else if (target.type === 'exit') app.goTo(target.exit.to, target.exit.at);
  else app.panels.spot(target.id);
}

function approach(target) {
  const me = app.me;
  if (target.type === 'npc' || target.type === 'player') {
    if (Math.hypot(target.x - me.x, target.y - me.y) <= target.reach) { use(target); return; }
    const side = me.x < target.x ? -1 : 1;
    walkTo(target.x + side * 80, target.y + 8);
    me.chasing = { type: target.type, id: target.id, repath: 0.5 };
  } else {
    walkTo(target.x, target.y, () => use(target));
  }
}
app.approach = (type, id) => {
  const target = targetsHere().find((t) => t.type === type && t.id === id);
  if (target) approach(target);
  return !!target;
};

function chase(dt) {
  const me = app.me;
  const c = me.chasing;
  if (!c) return;
  const target = targetsHere().find((t) => t.type === c.type && t.id === c.id);
  if (!target) { me.chasing = null; return; }
  if (Math.hypot(target.x - me.x, target.y - me.y) <= target.reach) {
    me.chasing = null;
    me.path = [];
    use(target);
    return;
  }
  if ((c.repath -= dt) <= 0) {
    c.repath = 0.5;
    const side = me.x < target.x ? -1 : 1;
    me.path = sim.findPath(grid, me, { x: target.x + side * 80, y: target.y + 8 });
  }
}

/* ── Input ───────────────────────────────────────────────────────────── */
const keys = new Set();
let pointer = { x: -1, y: -1, down: false, type: 'mouse' };
let highlight = -1;
let ballMode = false;

app.setBallMode = (on) => {
  ballMode = on;
  $('ballBtn').setAttribute('aria-pressed', on ? 'true' : 'false');
  stage.classList.toggle('aiming', on);
};

const view = { cw: 0, ch: 0, dpr: 1, scale: 1 };
const camera = { x: 0, y: 0, snap: true };
const miniView = { w: 1000, h: 620, scale: 1 };

function toStage(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
function toWorld(p) { return { x: p.x / view.scale + camera.x, y: p.y / view.scale + camera.y }; }
app.toScreen = (x, y) => ({ x: (x - camera.x) * view.scale, y: (y - camera.y) * view.scale });

canvas.addEventListener('pointerdown', (e) => {
  if (!app.playing) return;
  e.preventDefault();
  canvas.focus({ preventScroll: true });
  document.body.classList.remove('kbd');
  canvas.setPointerCapture(e.pointerId);
  const p = toStage(e);
  pointer = { x: p.x, y: p.y, down: true, type: e.pointerType };
  if (app.mini) { app.mini.game.down(p.x / miniView.scale, p.y / miniView.scale, e.pointerType); return; }
  app.panels.closePop();
  const at = toWorld(p);
  if (app.placing) { app.panels.placeAt(at.x, at.y); return; }
  if (ballMode) { app.throwAt(at.x, at.y); return; }
  highlight = -1;
  const target = targetsHere().find((t) => inside(t.r, at.x, at.y));
  if (target) { approach(target); return; }
  if (app.place === 'cabin' && !app.home && app.panels.pickFurniture(at.x, at.y)) return;
  walkTo(at.x, at.y);
});
canvas.addEventListener('pointermove', (e) => {
  const p = toStage(e);
  pointer.x = p.x; pointer.y = p.y; pointer.type = e.pointerType;
  if (app.mini) { app.mini.game.move(p.x / miniView.scale, p.y / miniView.scale, pointer.down, e.pointerType); return; }
  if (e.pointerType === 'mouse' && app.playing) {
    const at = toWorld(p);
    const over = targetsHere().some((t) => inside(t.r, at.x, at.y));
    canvas.style.cursor = app.placing || ballMode ? 'crosshair' : over ? 'pointer' : 'default';
  }
});
const lift = (e) => {
  const p = toStage(e);
  pointer.down = false;
  if (app.mini) app.mini.game.up(p.x / miniView.scale, p.y / miniView.scale, e.pointerType);
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('pointerleave', () => { if (!pointer.down) pointer.x = -1; });

const MOVE_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
window.addEventListener('keydown', (e) => {
  if (!app.playing || e.ctrlKey || e.metaKey || e.altKey) return;
  const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement && document.activeElement.tagName);
  if (e.code === 'Escape') {
    if (typing) document.activeElement.blur();
    else if (app.mini) app.endMini(true);
    else if (app.panels.isOpen()) app.panels.close();
    else { app.placing = null; app.setBallMode(false); app.panels.closePop(); }
    return;
  }
  if (typing) return;
  document.body.classList.add('kbd');
  const onControl = /^(BUTTON|A|SUMMARY)$/.test(document.activeElement && document.activeElement.tagName);
  if (app.mini) {
    if (onControl && (e.code === 'Space' || e.code === 'Enter')) return;
    if (MOVE_KEYS.includes(e.code) || e.code === 'Space') e.preventDefault();
    app.mini.game.key(e.code, true);
    return;
  }
  if (app.panels.isOpen()) return;
  if (MOVE_KEYS.includes(e.code)) {
    e.preventDefault();
    keys.add(e.code);
    app.me.path = [];
    app.me.then = null;
    app.me.chasing = null;
    return;
  }
  if (onControl && (e.code === 'Space' || e.code === 'Enter')) return;
  const emotes = ['wave', 'dance', 'cheer', 'sit', 'laugh', 'love'];
  const digit = /^Digit([1-6])$/.exec(e.code);
  if (digit) app.emote(emotes[digit[1] - 1]);
  else if (e.code === 'KeyT') { e.preventDefault(); $('chatInput').focus(); }
  else if (e.code === 'KeyM') app.panels.map();
  else if (e.code === 'KeyB') app.panels.bag();
  else if (e.code === 'Space') {
    e.preventDefault();
    const me = app.me;
    const near = targetsHere().filter((t) => t.type === 'npc' || t.type === 'player').sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    app.throwAt(near ? near.x : me.x + me.facing * 260, near ? near.y - 50 : me.y - 30);
  } else if (e.code === 'KeyQ') { highlight = (highlight <= 0 ? targetsHere().length : highlight) - 1; announce(); }
  else if (e.code === 'KeyE') { highlight = (highlight + 1) % targetsHere().length; announce(); }
  else if (e.code === 'Enter') {
    const list = targetsHere();
    const me = app.me;
    const chosen = highlight >= 0 ? list[highlight % list.length] : list.slice().sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (chosen) { e.preventDefault(); approach(chosen); }
  }
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (app.mini) app.mini.game.key(e.code, false);
});
window.addEventListener('blur', () => keys.clear());

function announce() {
  const list = targetsHere();
  if (list[highlight]) $('sr').textContent = list[highlight].name + '. Press Enter.';
}

/* ── Update ──────────────────────────────────────────────────────────── */
const footprints = [];
let stepClock = 0;

function walk(dt) {
  const me = app.me;
  let dx = 0, dy = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) dx -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) dx += 1;
  if (keys.has('ArrowUp') || keys.has('KeyW')) dy -= 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) dy += 1;
  const pace = 290 * dt;
  me.moving = false;
  if (dx || dy) {
    if (me.emote) { me.emote = ''; me.emoteLeft = 0; }
    const len = Math.hypot(dx, dy);
    const nx = me.x + (dx / len) * pace;
    const ny = me.y + (dy / len) * pace * 0.8;
    const extra = extraBlocks();
    if (sim.walkable(app.place, nx, me.y, extra)) { me.moving = me.moving || nx !== me.x; me.x = nx; }
    if (sim.walkable(app.place, me.x, ny, extra)) { me.moving = me.moving || ny !== me.y; me.y = ny; }
    if (dx) me.facing = dx < 0 ? -1 : 1;
    // Walking off a side of the screen takes you there.
    for (const exit of PLACES[app.place].exits) {
      const leaving = (exit.x === 0 && dx < 0) || (exit.x + exit.w >= W && dx > 0) || (exit.y + exit.h >= H && dy > 0);
      if (leaving && Math.abs(me.x - exit.walkTo[0]) < 40 && Math.abs(me.y - exit.walkTo[1]) < (exit.x === 0 || exit.x + exit.w >= W ? 130 : 30)) {
        keys.clear();
        app.goTo(exit.to, exit.at);
        return;
      }
    }
  } else if (me.path.length) {
    let left = pace;
    while (left > 0 && me.path.length) {
      const to = me.path[0];
      const d = Math.hypot(to.x - me.x, to.y - me.y);
      if (Math.abs(to.x - me.x) > 2) me.facing = to.x < me.x ? -1 : 1;
      if (d <= left) { me.x = to.x; me.y = to.y; left -= d; me.path.shift(); }
      else { me.x += ((to.x - me.x) / d) * left; me.y += ((to.y - me.y) / d) * left; left = 0; }
      me.moving = true;
    }
    if (!me.path.length && me.then) {
      const then = me.then;
      me.then = null;
      me.moving = false;
      then();
    }
  }
}

let idleClock = 4;
let slowClock = 0;
function update(dt) {
  if (app.mini) {
    const mini = app.mini;
    mini.game.update(dt);
    if (app.challenge && (mini.sent -= dt) <= 0) {
      mini.sent = 1;
      if (app.net) app.net.send('chalsc', { s: mini.game.score }, app.challenge.id);
    }
    const c = app.challenge;
    $('miniStatus').textContent = mini.game.status;
    $('miniScore').textContent = 'Score ' + mini.game.score + (c ? '  ·  ' + c.name + ' ' + (c.theirs || 0) : '');
    if (mini.game.done) app.endMini(false);
  }
  const me = app.me;
  if (!app.mini) {
    walk(dt);
    chase(dt);
  }
  if (me.emote && (me.emoteLeft -= dt) <= 0) me.emote = '';
  me.snowed = Math.max(0, me.snowed - dt);
  snowWait = Math.max(0, snowWait - dt);

  for (let i = timers.length - 1; i >= 0; i--) {
    if ((timers[i].left -= dt) <= 0) timers.splice(i, 1)[0].fn();
  }
  for (const [key, b] of app.bubbles) if ((b.left -= dt) <= 0) app.bubbles.delete(key);
  for (const [key, a] of npcActs) {
    a.left -= dt;
    a.snowed = Math.max(0, (a.snowed || 0) - dt);
    if (a.left <= 0) { a.emote = ''; a.face = 0; }
    if (a.left <= 0 && !a.snowed) npcActs.delete(key);
  }
  for (const o of app.others.values()) {
    const d = Math.hypot(o.tx - o.x, o.ty - o.y);
    if (d > 320) { o.x = o.tx; o.y = o.ty; }
    else {
      const k = Math.min(1, dt * 9);
      o.x += (o.tx - o.x) * k;
      o.y += (o.ty - o.y) * k;
    }
    o.moving = o.walking || d > 6;
    o.snowed = Math.max(0, o.snowed - dt);
    o.throwing = Math.max(0, o.throwing - dt);
  }
  for (const splat of app.splats) splat.age += dt;
  app.splats = app.splats.filter((splat) => splat.age < 0.45);
  for (const ball of app.balls) {
    ball.t += dt / FLIGHT;
    if (ball.t >= 1) {
      if (!ball.mine) for (const o of app.others.values()) if (Math.abs(o.x - ball.x1) < 52 && ball.y1 < o.y + 24 && ball.y1 > o.y - 150) o.snowed = 2;
      land(ball);
      ball.gone = true;
    }
  }
  app.balls = app.balls.filter((b) => !b.gone);

  if (app.parcel) {
    app.parcel.left -= dt;
    if (app.parcel.left <= 0) {
      app.parcel = null;
      app.toast('📦 Out of time! The post office will have more.');
      sound('no');
      app.hud();
    }
  }
  const q = app.S.quest;
  if (q && q.type === 'mitten' && !q.met && q.place === app.place && !app.mini && Math.hypot(me.x - q.x, me.y - q.y) < 56) {
    q.met = 1;
    app.toast('🧤 You found ' + sim.NPC_BY[q.npc].name + '’s mitten!');
    sound('level');
    app.changed();
  }

  // Neighbours chatter now and then.
  if ((idleClock -= dt) <= 0) {
    idleClock = 6 + Math.random() * 8;
    const here = neighboursHere();
    if (here.length && app.bubbles.size < 2) {
      const { n } = here[Math.floor(Math.random() * here.length)];
      say(n.id, n.idle[Math.floor(Math.random() * n.idle.length)], 2.6);
    }
  }
  if ((slowClock -= dt) <= 0) {
    slowClock = 1;
    checkChallenge();
    if (sim.ensureTasks(app.S)) { app.visitedToday.clear(); app.changed(); }
    app.hud();
  }

  if (me.moving && outdoors() && !app.mini && (stepClock -= dt) <= 0) {
    stepClock = 0.14;
    footprints.push({ x: me.x + (footprints.length % 2 ? 9 : -9), y: me.y + (footprints.length % 2 ? 3 : -3), age: 0 });
    if (footprints.length > 70) footprints.shift();
  }
  for (const f of footprints) f.age += dt;
  if (app.net) app.net.setState(myState());
}

/* ── Drawing ─────────────────────────────────────────────────────────── */
function resize() {
  // A mini-game gets the room below its bar; the village gets the whole stage.
  const top = app.mini ? $('miniBar').offsetHeight + 16 : 0;
  canvas.style.top = top + 'px';
  canvas.style.height = top ? 'calc(100% - ' + top + 'px)' : '';
  view.cw = Math.max(1, stage.clientWidth);
  view.ch = Math.max(1, stage.clientHeight - top);
  view.dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(view.cw * view.dpr);
  canvas.height = Math.round(view.ch * view.dpr);
  view.scale = Math.max(view.cw / W, view.ch / H);
  if (app.mini) {
    miniView.scale = Math.min(view.cw / 720, view.ch / 620);
    miniView.w = view.cw / miniView.scale;
    miniView.h = view.ch / miniView.scale;
    app.mini.game.resize(miniView.w, miniView.h);
  }
  camera.snap = true;
  staticKey = '';
}
new ResizeObserver(() => resize()).observe(stage);

// The unmoving part of a place is painted once per size.
const backCanvas = document.createElement('canvas');
let staticKey = '';
let backScale = 1;
function backdrop() {
  const scale = Math.min(view.scale * view.dpr, 1.7);
  const look = app.place === 'cabin' ? cabinLook() : null;
  const key = app.place + '|' + scale.toFixed(3) + (look ? look.wall + look.floor : '');
  if (key === staticKey) return;
  staticKey = key;
  backScale = scale;
  backCanvas.width = Math.ceil(W * scale);
  backCanvas.height = Math.ceil(H * scale);
  const b = backCanvas.getContext('2d');
  b.scale(scale, scale);
  SCENES[app.place].back(b, look);
}
if (document.fonts && document.fonts.load) document.fonts.load('40px Bangers').then(() => { staticKey = ''; }, () => {});

const flakes = Array.from({ length: 130 }, (_, i) => ({ x: Math.random(), y: Math.random(), r: 1 + (i % 4) * 0.7, v: 0.03 + Math.random() * 0.06, p: Math.random() * TAU }));
function snowfall(t, dt) {
  if (window._coveNoMotion) return;
  g.fillStyle = 'rgba(255,255,255,0.92)';
  for (const f of flakes) {
    f.y = (f.y + f.v * dt * (1 + f.r * 0.2)) % 1;
    const x = (((f.x + Math.sin(t * 0.6 + f.p) * 0.012) % 1) + 1) % 1;
    g.beginPath();
    g.arc(x * view.cw, f.y * view.ch, f.r * Math.max(0.8, view.scale), 0, TAU);
    g.fill();
  }
}

function moveCamera(dt) {
  const vw = view.cw / view.scale;
  const vh = view.ch / view.scale;
  const gx = sim.clamp(app.me.x - vw / 2, 0, Math.max(0, W - vw));
  const gy = sim.clamp(app.me.y - vh * 0.62, 0, Math.max(0, H - vh));
  const k = camera.snap ? 1 : Math.min(1, dt * 5);
  camera.x += (gx - camera.x) * k;
  camera.y += (gy - camera.y) * k;
  camera.snap = false;
}

function nameTag(x, y, text, mine, hot) {
  g.font = '800 20px Inter, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const w = g.measureText(text).width + 20;
  box(g, x - w / 2, y + 8, w, 30, mine ? '#ffe600' : hot ? '#9ff0c4' : '#fff', 15, 3);
  g.fillStyle = '#2b2140';
  g.fillText(text, x, y + 24);
}

function bubble(x, y, text) {
  g.font = '700 23px Inter, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const words = text.split(' ');
  const lines = [''];
  for (let word of words) {
    while (g.measureText(word).width > 260) {
      let cut = word.length - 1;
      while (cut > 1 && g.measureText(word.slice(0, cut)).width > 260) cut--;
      if (lines[lines.length - 1]) lines.push('');
      lines[lines.length - 1] = word.slice(0, cut);
      lines.push('');
      word = word.slice(cut);
    }
    const line = lines[lines.length - 1];
    const next = line ? line + ' ' + word : word;
    if (g.measureText(next).width > 260 && line) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 34;
  const h = lines.length * 28 + 18;
  const vw = view.cw / view.scale;
  const bx = sim.clamp(x, camera.x + w / 2 + 6, camera.x + vw - w / 2 - 6);
  const by = Math.max(camera.y + h + 6, y);
  box(g, bx - w / 2, by - h, w, h, '#fff', 18, 3.5);
  path(g, '#fff', () => { g.moveTo(x - 10, by - 3); g.lineTo(x, by + 14); g.lineTo(x + 12, by - 3); }, 0);
  g.strokeStyle = '#2b2140';
  g.lineWidth = 3.5;
  g.beginPath(); g.moveTo(x - 10, by); g.lineTo(x, by + 14); g.lineTo(x + 12, by); g.stroke();
  g.fillStyle = '#2b2140';
  lines.forEach((l, i) => g.fillText(l, bx, by - h + 23 + i * 28));
}

function marker(x, y, text, t) {
  const bob = Math.sin(t * 4) * 5;
  oval(g, x, y + bob, 19, 19, '#ffe600', 3.5);
  g.font = '24px Inter, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#2b2140';
  g.fillText(text, x, y + bob + 1);
}

function draw(t, dt) {
  g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  if (app.mini) {
    g.scale(miniView.scale, miniView.scale);
    g.save();
    app.mini.game.draw(g, t);
    g.restore();
    return;
  }
  moveCamera(dt);
  backdrop();
  const night = nightAmount();
  g.fillStyle = '#cfe6ff';
  g.fillRect(0, 0, view.cw, view.ch);
  g.save();
  g.scale(view.scale, view.scale);
  g.translate(-camera.x, -camera.y);
  if (outdoors()) sky(g, t, night, app.place);
  g.drawImage(backCanvas, 0, 0, backCanvas.width / backScale, backCanvas.height / backScale);
  const scene = SCENES[app.place];
  if (scene.live) scene.live(g, t, night);

  g.fillStyle = '#b5cdf0';
  for (const f of footprints) {
    if (f.age > 5) continue;
    g.globalAlpha = 0.75 * (1 - f.age / 5);
    g.beginPath(); g.ellipse(f.x, f.y, 7, 4, 0, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;

  const S = app.S;
  const me = app.me;
  const things = scene.props.map((p) => ({ y: p.y, draw: () => p.draw(g, t, night) }));
  if (app.place === 'cabin') {
    const look = cabinLook();
    for (const [id, x, y] of look.placed) {
      const item = sim.FURN_BY[id];
      things.push({ y: item.zone === 'wall' ? 100 : item.flat ? 540 : y, draw: () => drawFurniture(g, id, x, y, t) });
    }
  }
  if (app.place === 'square') {
    const total = snowTotal();
    const amount = total ? ((total - 1) % sim.SNOWMAN_GOAL) + 1 : 0;
    things.push({ y: 802, draw: () => snowman(g, 1400, 800, amount, sim.SNOWMAN_GOAL) });
  }
  const q = S.quest;
  if (q && q.type === 'mitten' && !q.met && q.place === app.place) {
    things.push({
      y: q.y,
      draw: () => {
        path(g, '#e0455a', () => g.roundRect(q.x - 14, q.y - 30, 28, 30, [14, 14, 3, 3]), 3.5);
        oval(g, q.x + 17, q.y - 14, 7, 10, '#e0455a', 3.5);
        box(g, q.x - 16, q.y - 6, 32, 9, '#fff', 3, 3);
        marker(q.x, q.y - 62, '🧤', t);
      }
    });
  }

  const tags = [];
  const here = neighboursHere();
  for (const { n, pose } of here) {
    const act = npcActs.get(n.id) || {};
    const s = depth(pose.y);
    const facing = act.face || (Math.hypot(pose.x - me.x, pose.y - me.y) < 150 && !pose.moving ? (me.x < pose.x ? -1 : 1) : pose.facing);
    const anim = actor('n:' + n.id, { x: pose.x, y: pose.y, s, facing, moving: pose.moving, emote: act.emote, seq: act.seq, snowed: act.snowed }, t);
    things.push({ y: pose.y, draw: () => drawCritter(g, { x: pose.x, y: pose.y, s, species: n.species, fur: n.fur, wear: n.wear, facing, t, anim, cold: outdoors(), snowed: act.snowed > 0, seed: sim.hashStr(n.id) % 10 }) });
    tags.push({ key: n.id, x: pose.x, y: pose.y, s, name: n.name, npc: true });
  }
  for (const o of app.others.values()) {
    const s = depth(o.y);
    const emote = o.throwing > 0 ? 'throw' : o.emote;
    const anim = actor('p:' + o.id, { x: o.x, y: o.y, s, facing: o.facing, moving: o.moving, emote, seq: o.throws, snowed: o.snowed }, t);
    things.push({ y: o.y, draw: () => drawCritter(g, { x: o.x, y: o.y, s, ...o.look, facing: o.facing, t, anim, cold: outdoors(), snowed: o.snowed > 0, seed: o.id % 10 }) });
    if (o.look.pal) {
      const pal = trail('p:' + o.id, o, s, emote, t);
      things.push({ y: pal.y, draw: () => drawPal(g, o.look.pal, pal.x, pal.y, s, pal.facing, t, o.moving, pal) });
    }
    tags.push({ key: 'p' + o.id, x: o.x, y: o.y, s, name: o.name + (o.mini ? ' 🎮' : ''), player: true });
  }
  const mine = depth(me.y);
  const anim = actor('me', { x: me.x, y: me.y, s: mine, facing: me.facing, moving: me.moving, emote: me.emote, seq: me.emoteSeq, snowed: me.snowed }, t);
  things.push({ y: me.y + 0.5, draw: () => drawCritter(g, { x: me.x, y: me.y, s: mine, ...app.myLook(), facing: me.facing, t, anim, cold: outdoors(), snowed: me.snowed > 0 }) });
  if (S.pal) {
    const pal = trail('me', me, mine, me.emote, t);
    things.push({ y: pal.y, draw: () => drawPal(g, S.pal, pal.x, pal.y, mine, pal.facing, t, me.moving, pal) });
  }
  tags.push({ key: 'me', x: me.x, y: me.y, s: mine, name: S.name, mine: true });

  if (app.placing && pointer.x >= 0) {
    const at = toWorld(pointer);
    const spot = sim.fitSpot(app.placing, at.x, at.y);
    things.push({ y: 2000, draw: () => { g.globalAlpha = 0.65; drawFurniture(g, app.placing, spot.x, spot.y, t); g.globalAlpha = 1; } });
  }
  things.sort((a, b) => a.y - b.y);
  for (const thing of things) thing.draw();

  if (night > 0) {
    g.fillStyle = 'rgba(16,20,82,' + (0.46 * night).toFixed(3) + ')';
    g.fillRect(-20, -600, W + 40, 1500);
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const [x, y, r] of PLACES[app.place].lights) {
      const light = g.createRadialGradient(x, y, 4, x, y, r);
      light.addColorStop(0, 'rgba(255,170,70,' + (0.3 * night).toFixed(3) + ')');
      light.addColorStop(1, 'rgba(255,190,90,0)');
      g.fillStyle = light;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.restore();
  }

  g.fillStyle = '#fff';
  g.strokeStyle = '#9db8e0';
  g.lineWidth = 1.5;
  for (const splat of app.splats) {
    const k = splat.age / 0.45;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      g.beginPath();
      g.arc(splat.x + Math.cos(a) * (8 + k * 46), splat.y + Math.sin(a) * (6 + k * 30) + k * k * 26, 8 * (1 - k) + 1, 0, TAU);
      g.fill();
      g.stroke();
    }
  }
  for (const ball of app.balls) {
    if (ball.t < 0) continue;
    const k = Math.min(1, ball.t);
    const x = ball.x0 + (ball.x1 - ball.x0) * k;
    const y = ball.y0 + (ball.y1 - ball.y0) * k - Math.sin(k * Math.PI) * 90;
    oval(g, x, y, 12, 12, '#fff', 3);
  }

  // Name tags, markers and speech on top of everything.
  const wanted = app.parcelFor();
  const list = highlight >= 0 ? targetsHere() : [];
  const chosen = list[highlight % Math.max(1, list.length)];
  for (const tag of tags) {
    nameTag(tag.x, tag.y, tag.name, tag.mine, tag.player);
    const head = tag.y - 158 * tag.s;
    if (tag.npc && tag.key === wanted) marker(tag.x, head - 8, '📦', t);
    else if (tag.npc && q && q.npc === tag.key && sim.favourReady(S)) marker(tag.x, head - 8, '✔', t);
    else if (tag.npc && sim.hearts(S, tag.key) >= 1 && !app.bubbles.has(tag.key)) {
      for (let i = 0; i < sim.hearts(S, tag.key); i++) heart(g, tag.x - (sim.hearts(S, tag.key) - 1) * 9 + i * 18, tag.y + 50, 7);
    }
  }
  for (const spot of PLACES[app.place].spots) {
    if (app.home && spot.id === 'chest') continue;
    if (Math.hypot(me.x - spot.at[0], me.y - spot.at[1]) < 190) label(g, spot.label, spot.x + spot.w / 2, Math.max(camera.y + 120, spot.y - 8), 30, '#ffe600');
  }
  for (const exit of PLACES[app.place].exits) {
    const at = pointer.x >= 0 ? toWorld(pointer) : null;
    if ((at && inside(exit, at.x, at.y)) || Math.hypot(me.x - exit.walkTo[0], me.y - exit.walkTo[1]) < 150) {
      const vw = view.cw / view.scale;
      // A way out along the bottom is named beside its doormat, above the chat bar.
      const low = exit.y + exit.h >= H;
      const x = sim.clamp(low ? exit.x + exit.w + exit.label.length * 7 + 20 : exit.x + exit.w / 2, camera.x + exit.label.length * 7 + 14, camera.x + vw - exit.label.length * 7 - 14);
      const floor = camera.y + (view.ch - 74) / view.scale;
      label(g, exit.label, x, Math.min(floor, Math.max(camera.y + 120, exit.y - 4)), 30, '#fff');
    }
  }
  if (chosen) {
    g.strokeStyle = '#ffe600';
    g.lineWidth = 6;
    g.setLineDash([14, 10]);
    g.beginPath(); g.roundRect(chosen.r.x, chosen.r.y, chosen.r.w, chosen.r.h, 16); g.stroke();
    g.setLineDash([]);
  }
  for (const tag of tags) {
    const b = app.bubbles.get(tag.key);
    if (b) bubble(tag.x, tag.y - 162 * tag.s, b.text);
  }
  if (app.home) label(g, app.home.name + '’s cabin', camera.x + view.cw / view.scale / 2, 130, 56, '#fff');
  g.restore();

  if (outdoors()) snowfall(t, dt);
  if (fade > 0) {
    g.fillStyle = 'rgba(234,245,255,' + fade.toFixed(3) + ')';
    g.fillRect(0, 0, view.cw, view.ch);
    fade = Math.max(0, fade - dt * 3.2);
  }
}

/* ── The bar on top of the village ───────────────────────────────────── */
const hudCache = {};
function put(id, text) {
  if (hudCache[id] === text) return;
  hudCache[id] = text;
  $(id).textContent = text;
}
app.hud = () => {
  if (!app.playing) return;
  const S = app.S;
  put('placeName', app.home ? app.home.name + '’s cabin' : PLACES[app.place].name);
  put('coins', '🪙 ' + S.coins);
  const online = app.net && app.net.online;
  put('onlineBtn', online ? '🟢 ' + app.onlineCount() + ' here' : '⚪ offline');
  let note = '';
  if (app.parcel) {
    const n = sim.NPC_BY[app.parcelFor()];
    const where = sim.npcPose(n.id, seconds()).place;
    const s = Math.ceil(app.parcel.left);
    note = '📦 ' + (app.parcel.i + 1) + '/5  ' + n.name + ' · ' + PLACES[where].name + '  ·  ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  } else if (S.quest) {
    const q = S.quest;
    const who = sim.NPC_BY[q.npc].name;
    if (sim.favourReady(S)) note = '✔ Tell ' + who + ' the favour is done';
    else if (q.type === 'treat') note = '🤝 Bring ' + who + ' a ' + sim.TREAT_BY[q.treat].name.toLowerCase();
    else if (q.type === 'score') note = '🤝 For ' + who + ': score ' + q.goal + ' at ' + { toss: 'Snow Toss', skate: 'Loop Skate', chime: 'Icicle Chimes' }[q.game];
    else note = '🤝 Find ' + who + '’s mitten in ' + PLACES[q.place].name;
  }
  put('banner', note);
  $('banner').hidden = !note;
};

/* ── Boot ────────────────────────────────────────────────────────────── */
app.panels = createPanels(app);

app.enter = () => {
  const S = app.S;
  app.playing = true;
  sim.ensureTasks(S);
  $('overlay').hidden = true;
  $('hud').hidden = false;
  app.goTo('square', PLACES.square.spawn);
  app.publish();
  canvas.focus({ preventScroll: true });
  if (!Object.keys(S.stamps).length && !S.stats.chats) app.toast('Tap the ground to walk. Tap anyone to say hello!');
  else app.toast('Welcome back, ' + S.name + '!');
};

// The server session: made on the first try, reused for every new name.
app.connect = (name) => {
  if (!window.HubNet) return null;
  if (app.net) { app.net.setProfile(myProfile()); app.net.join(name); return app.net; }
  app.net = window.HubNet.connect({ game: GAME, room: 'square', name, profile: myProfile() });
  wireNet(app.net);
  return app.net;
};

app.entry = createEntry(app);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (app.playing) {
    // A mini-game waits while the page is covered (turn your device, How to Play).
    if (!(app.mini && document.hidden)) update(dt);
    draw(now / 1000, dt);
  }
  requestAnimationFrame(frame);
}
resize();
requestAnimationFrame(frame);
// Keep counting and talking to the server while the tab is out of sight.
setInterval(() => {
  if (!app.playing || !document.hidden) return;
  if (app.net) app.net.setState(myState());
}, 1000);

$('mapBtn').addEventListener('click', () => app.panels.map());
$('bagBtn').addEventListener('click', () => app.panels.bag());
$('tasksBtn').addEventListener('click', () => app.panels.tasks());
$('stampsBtn').addEventListener('click', () => app.panels.stamps());
$('homeBtn').addEventListener('click', () => app.goHome());
$('onlineBtn').addEventListener('click', () => app.panels.online());
$('ballBtn').addEventListener('click', () => app.setBallMode(!ballMode));
$('phraseBtn').addEventListener('click', () => app.panels.phrases());
$('emoteBtn').addEventListener('click', () => app.panels.emotes());
$('miniExit').addEventListener('click', () => app.endMini(true));
$('chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('chatInput');
  app.say(input.value);
  input.value = '';
  if (window.matchMedia('(pointer: coarse)').matches) input.blur();
});

// For tests: look inside and skip the walking.
window.__cove = {
  app, sim,
  get state() { return app.S; },
  goTo: (p, at) => app.goTo(p, at),
  walk: (x, y) => walkTo(x, y),
  targets: () => targetsHere().map((t) => ({ type: t.type, id: t.id, x: t.x, y: t.y, r: { x: t.r.x, y: t.r.y, w: t.r.w, h: t.r.h } })),
  screen: (x, y) => app.toScreen(x, y),
  mini: () => (app.mini ? { ...app.mini, view: miniView } : null),
  seconds, CLOTHES
};
