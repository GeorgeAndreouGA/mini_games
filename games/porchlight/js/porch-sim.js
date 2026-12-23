// The whole game rules, with no DOM: used by the browser game and by
// scripts/check-story.mjs, which plays every chapter to prove it can be won.
import { ACTIONS, DECAY, FURNITURE, ITEMS, JOBS, LEVEL_XP, NEEDS, PERKS, SKILLS, SOCIAL, TYPES, UPGRADES } from './porch-data.js';
import { MAP_BY_ID } from './porch-maps.js';

export const MIN_PER_SEC = 12;      // game minutes per real second at 1x
export const SLEEP_BOOST = 4;       // extra clock speed while asleep or on a shift
export const START_MIN = 8 * 60;    // day 1, 08:00
export const QUEUE_MAX = 6;
export const SAVE_VERSION = 2;
const WALK = 0.42;                  // tiles per game minute
const NPC_WALK = 0.11;
const NPC_COMMUTE = 0.34;
const GROW_MIN = 16 * 60;
const GROW_WATERED = 9 * 60;
const PRESENT = 12;
/* Roughly what one of each is worth, for errand pay. */
const WORTH = { berries: 5, flower: 6, shell: 6, mushroom: 7, fish: 16, meal: 22, wood: 8, veg: 12 };

/* What each town's neighbours ask for, and what they ask you to go and do. */
const ERRANDS = {
  maple: { items: [['berries', 3], ['flower', 2], ['meal', 1]], doings: [['swing', 'Test the park swings'], ['mail', 'Check your post'], ['wish', 'Toss a lucky coin in the fountain'], ['read', 'Read up on local history (any book)']] },
  harbor: { items: [['fish', 2], ['shell', 3], ['meal', 1], ['flower', 2]], doings: [['volley', 'Make up the numbers at volleyball'], ['swim', 'Check the water (go swimming)'], ['climb', 'Check the lamp up the lighthouse'], ['fish', 'Bring in a catch']] },
  pine: { items: [['wood', 3], ['berries', 4], ['mushroom', 3], ['flower', 2], ['veg', 2]], doings: [['chop', 'Split some logs for the village'], ['stargaze', 'Count the stars tonight'], ['soak', 'Check the hot spring'], ['skip', 'Skip stones at the lake']] }
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const key = (x, y) => x + ',' + y;
const noise = (a, b, c = 0) => {
  const n = Math.sin((a % 100003) * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return n - Math.floor(n);
};

export function levelOf(xp) {
  let l = 0;
  while (l + 1 < LEVEL_XP.length && xp >= LEVEL_XP[l + 1]) l++;
  return l;
}

const planFor = (info, hour) => {
  let area = info.plan[info.plan.length - 1][1];
  for (const [from, a] of info.plan) if (hour >= from) area = a;
  return area;
};

export function newState(mapId, hero, seed) {
  const map = MAP_BY_ID[mapId];
  return {
    v: SAVE_VERSION,
    map: mapId,
    t: START_MIN,
    money: map.money,
    needs: { food: 72, energy: 90, hygiene: 55, fun: 62, social: 55 },
    xp: Object.fromEntries(Object.keys(SKILLS).map(k => [k, 0])),
    inv: Object.fromEntries(Object.keys(ITEMS).map(k => [k, 0])),
    friends: Object.fromEntries(map.npcs.map(n => [n.id, 0])),
    flags: {},
    removed: {},
    plots: {},
    daily: {},
    chats: {},
    stats: {},
    job: null,
    jobs: {},
    home: [],
    storage: {},
    owned: {},
    perks: {},
    errand: null,
    errandsTaken: {},
    day: 1,
    step: 0,
    prog: [],
    earned: 0,
    hero: { name: hero.name, look: hero.look, trait: hero.trait, x: map.home.x, y: map.home.y, face: 'se' },
    npcs: map.npcs.map((n, i) => {
      const [x, y] = planFor(n, 8);
      return { id: n.id, x, y, wait: 20 + i * 15, path: [], face: 'sw', hurry: false };
    }),
    queue: [],
    cur: null,
    starve: 0,
    party: false,
    done: null,
    seed: seed || 12345,
    world: seed || 12345
  };
}

export class Sim {
  constructor(state) {
    this.s = state;
    this.map = MAP_BY_ID[state.map];
    this.events = [];
    this.objects = [];
    this.byId = new Map();
    this.layoutVersion = 0;
    this.map.objects.forEach((o, i) => this.addObject(o, o.id || o.type + '_' + i));
    this.buildFloor();
    this.buildWalls();
    for (const f of state.home) this.addObject({ type: f.type, x: f.x, y: f.y, bought: true }, f.id);
    this.rebuild();
    this.fixNpcs();
  }

  /* ── world ─────────────────────────────────────────────────────────── */
  addObject(o, id) {
    const t = TYPES[o.type];
    const made = Object.assign({ w: t.w, d: t.d }, o, { id, def: t });
    this.objects.push(made);
    this.byId.set(id, made);
    return made;
  }

  removeObject(id) {
    this.objects = this.objects.filter(o => o.id !== id);
    this.byId.delete(id);
    this.rebuild();
  }

  buildFloor() {
    const { w, h, floors } = this.map;
    this.floor = [];
    for (let y = 0; y < h; y++) this.floor.push(new Array(w).fill('ground'));
    for (const [kind, x, y, fw, fh] of floors) {
      for (let j = Math.max(0, y); j < Math.min(h, y + fh); j++) {
        for (let i = Math.max(0, x); i < Math.min(w, x + fw); i++) this.floor[j][i] = kind;
      }
    }
  }

  buildWalls() {
    this.wallH = new Set();
    this.wallV = new Set();
    for (const [dir, x, y, len] of this.map.walls) {
      for (let k = 0; k < len; k++) {
        if (dir === 'h') this.wallH.add(key(x + k, y));
        else this.wallV.add(key(x, y + k));
      }
    }
  }

  visible(o) { return !this.s.removed[o.id]; }

  rebuild() {
    const { w, h } = this.map;
    this.solid = [];
    for (let y = 0; y < h; y++) {
      const row = [];
      for (let x = 0; x < w; x++) row.push(this.floor[y][x] === 'water');
      this.solid.push(row);
    }
    for (const o of this.objects) {
      if (!this.visible(o) || o.def.walk) continue;
      for (let j = o.y; j < o.y + o.d; j++) {
        for (let i = o.x; i < o.x + o.w; i++) {
          if (this.solid[j] && i >= 0 && i < w) this.solid[j][i] = true;
        }
      }
    }
    this.layoutVersion++;
  }

  /* A townsperson saved inside something is moved to open ground. */
  fixNpcs() {
    for (const n of this.s.npcs) {
      if (this.walkable(Math.round(n.x), Math.round(n.y))) continue;
      const spot = this.openTile(planFor(this.npcInfo(n.id), this.hour));
      if (spot) { n.x = spot.x; n.y = spot.y; n.path = []; }
    }
  }

  openTile([ax, ay, aw, ah]) {
    for (let k = 0; k < 12; k++) {
      const x = ax + Math.floor(this.random() * aw), y = ay + Math.floor(this.random() * ah);
      if (this.walkable(x, y)) return { x, y };
    }
    for (let y = ay - 1; y <= ay + ah; y++) for (let x = ax - 1; x <= ax + aw; x++) if (this.walkable(x, y)) return { x, y };
    return null;
  }

  walkable(x, y) {
    return x >= 0 && y >= 0 && x < this.map.w && y < this.map.h && !this.solid[y][x];
  }

  wallBetween(ax, ay, bx, by) {
    if (ax === bx) return this.wallH.has(key(ax, Math.max(ay, by)));
    return this.wallV.has(key(Math.max(ax, bx), ay));
  }

  /* Shortest 4-way path from a tile to any goal tile; null when unreachable. */
  path(from, goals) {
    const w = this.map.w;
    const goalSet = new Set(goals.map(g => g.y * w + g.x));
    const sx = Math.round(from.x), sy = Math.round(from.y);
    if (goalSet.has(sy * w + sx)) return [{ x: sx, y: sy }];
    const prev = new Int16Array(w * this.map.h).fill(-2);
    prev[sy * w + sx] = -1;
    const q = [sy * w + sx];
    for (let head = 0; head < q.length; head++) {
      const at = q[head], x = at % w, y = (at / w) | 0;
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = ny * w + nx;
        if (!this.walkable(nx, ny) || prev[k] !== -2 || this.wallBetween(x, y, nx, ny)) continue;
        prev[k] = at;
        if (goalSet.has(k)) {
          const out = [];
          for (let c = k; c !== -1; c = prev[c]) out.push({ x: c % w, y: (c / w) | 0 });
          return out.reverse();
        }
        q.push(k);
      }
    }
    return null;
  }

  /* Tiles from which an object can be used. */
  useTiles(o) {
    const out = [];
    const add = (x, y, fx, fy) => {
      if (this.walkable(x, y) && (fx === undefined || !this.wallBetween(x, y, fx, fy))) out.push({ x, y });
    };
    if (o.def.walk) {
      for (let j = o.y; j < o.y + o.d; j++) for (let i = o.x; i < o.x + o.w; i++) add(i, j);
      return out;
    }
    for (let i = o.x; i < o.x + o.w; i++) {
      add(i, o.y - 1, i, o.y);
      add(i, o.y + o.d, i, o.y + o.d - 1);
    }
    for (let j = o.y; j < o.y + o.d; j++) {
      add(o.x - 1, j, o.x, j);
      add(o.x + o.w, j, o.x + o.w - 1, j);
    }
    return out;
  }

  /* ── clock, weather, perks ─────────────────────────────────────────── */
  get day() { return Math.floor(this.s.t / 1440) + 1; }
  get hour() { return (this.s.t % 1440) / 60; }
  get step() { return this.s.together ? null : this.map.steps[this.s.step] || null; }

  weather(day = this.day) {
    return day > 1 && noise(this.s.world, day) < 0.24 ? 'rain' : 'sun';
  }

  newDay() {
    const s = this.s;
    s.day = this.day;
    s.errandsTaken = {};
    if (this.weather() !== 'rain') return;
    for (const p of Object.values(s.plots)) {
      if (!p.watered) { p.watered = true; this.bump('water'); }
    }
  }

  perk(id) { return (this.s.perks[id] || 0) > this.s.t; }

  addPerk(id, hours = 6) {
    const had = this.perk(id);
    this.s.perks[id] = this.s.t + hours * 60;
    if (!had) this.toast(PERKS[id].icon + ' ' + PERKS[id].label + '! ' + PERKS[id].blurb);
  }

  mood() {
    const n = this.s.needs;
    const avg = NEEDS.reduce((a, k) => a + n[k], 0) / NEEDS.length;
    const min = Math.min(...NEEDS.map(k => n[k]));
    return Math.min(100, 0.7 * avg + 0.3 * min + Math.min(8, this.comfort() * 0.6));
  }

  moodBoost() {
    const m = this.mood();
    return m >= 70 ? 1.25 : m < 35 ? 0.7 : 1;
  }

  level(skill) { return levelOf(this.s.xp[skill] || 0); }

  random() {
    // mulberry32, kept in the save so reloads do not reroll luck
    let t = this.s.seed = (this.s.seed + 0x6D2B79F5) | 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  emit(type, data) { this.events.push(Object.assign({ type }, data || {})); }
  toast(text) { this.emit('toast', { text }); }
  bump(stat) { this.s.stats[stat] = (this.s.stats[stat] || 0) + 1; }

  /* ── neighbours ────────────────────────────────────────────────────── */
  npc(id) { return this.s.npcs.find(n => n.id === id); }
  npcInfo(id) { return this.map.npcs.find(n => n.id === id); }
  npcHere() { return this.s.party || (this.hour >= 7 && this.hour < 22); }

  talkObjective(id) {
    const st = this.step;
    if (!st) return null;
    const i = st.objectives.findIndex((ob, k) => ob.type === 'talk' && ob.npc === id && !this.objectiveDone(ob, k));
    return i < 0 ? null : st.objectives[i];
  }

  /* ── jobs ──────────────────────────────────────────────────────────── */
  rank(jobId = this.s.job) {
    const j = this.s.jobs[jobId];
    return j ? j.rank : 0;
  }

  bestRank() {
    return Math.max(0, ...Object.values(this.s.jobs).map(j => j.rank + 1));
  }

  checkPromotion() {
    const s = this.s, def = JOBS[s.job];
    if (!def) return;
    const rec = s.jobs[s.job];
    const next = rec.rank + 1;
    if (next >= def.titles.length || rec.shifts < def.shifts[next] || this.level(def.skill) < def.req[next]) return;
    rec.rank = next;
    this.emit('promoted', { job: s.job, title: def.titles[next], pay: def.pay[next] });
  }

  /* What stands between you and the next rank, in words. */
  promotionNeeds() {
    const def = JOBS[this.s.job];
    if (!def) return '';
    const rec = this.s.jobs[this.s.job];
    const next = rec.rank + 1;
    if (next >= def.titles.length) return 'Top of the ladder';
    const bits = [];
    const left = def.shifts[next] - rec.shifts;
    if (left > 0) bits.push(left + ' more shift' + (left > 1 ? 's' : ''));
    if (this.level(def.skill) < def.req[next]) bits.push(SKILLS[def.skill].label + ' ' + def.req[next]);
    return def.titles[next] + ' needs ' + (bits.length ? bits.join(' and ') : 'one more shift');
  }

  /* ── what can be done with a target ────────────────────────────────── */
  problem(actionId, obj) {
    const s = this.s, a = ACTIONS[actionId];
    if (a.cost && s.money < a.cost) return 'Costs $' + a.cost;
    if (a.take) {
      for (const [item, n] of Object.entries(a.take)) {
        if (s.inv[item] < n) return 'Needs ' + n + ' ' + ITEMS[item].label.toLowerCase();
      }
    }
    if (a.sell && !Object.keys(a.sell).some(i => s.inv[i] > 0)) return 'Nothing to sell yet';
    if ((a.apply || a.shift) && obj.type === 'shack' && !s.flags.shack) return 'Repair the shack first';
    if (a.shift) {
      const [from, to] = JOBS[obj.job].hours, h = this.hour;
      if (h < from || h >= to) return 'Shifts ' + clock12(from) + ' to ' + clock12(to);
      if (s.daily.shift === this.day) return 'One shift a day';
    }
    if (a.hours) {
      const [from, to] = a.hours, h = this.hour;
      const open = from < to ? h >= from && h < to : h >= from || h < to;
      if (!open) return 'Only ' + clock12(from) + ' to ' + clock12(to);
    }
    if (a.daily && s.daily[actionId + ':' + (obj ? obj.id : '')] === this.day) return 'Come back tomorrow';
    if (actionId === 'sleep' && s.needs.energy > 85) return 'Not tired yet';
    return '';
  }

  socialOptions(targetId) {
    const s = this.s, info = this.npcInfo(targetId);
    const out = [];
    const short = take => {
      for (const [item, n] of Object.entries(take || {})) {
        if (s.inv[item] < n) return 'Needs ' + n + ' ' + ITEMS[item].label.toLowerCase();
      }
      return '';
    };
    const talk = this.talkObjective(targetId);
    if (talk) {
      const why = short(talk.take);
      out.push({ id: 'talk', def: SOCIAL.talk, ok: !why, why });
    }
    const e = s.errand;
    if (e && e.type === 'deliver' && e.npc === targetId) {
      const why = short({ [e.item]: e.n });
      out.push({ id: 'errand', def: SOCIAL.errand, ok: !why, why });
    }
    out.push({ id: 'chat', def: SOCIAL.chat, ok: true, why: '' });
    out.push({ id: 'joke', def: SOCIAL.joke, ok: true, why: '' });
    out.push({ id: 'gift', def: SOCIAL.gift, ok: s.money >= PRESENT, why: s.money >= PRESENT ? '' : 'Costs $' + PRESENT });
    // Offer spare things from the bag, the ones they love first.
    Object.keys(ITEMS)
      .filter(i => s.inv[i] > this.reserved(i))
      .sort((a, b) => info.likes.includes(b) - info.likes.includes(a))
      .slice(0, 3)
      .forEach(i => out.push({ id: 'give:' + i, def: SOCIAL['give:' + i], ok: true, why: '' }));
    return out;
  }

  actionsFor(targetId) {
    const s = this.s;
    const out = [];
    if (this.npc(targetId)) return this.npcHere() ? this.socialOptions(targetId) : out;
    const o = this.byId.get(targetId);
    if (!o || !this.visible(o)) return out;
    const st = this.step;
    if (st && st.party && st.objectives.some(ob => ob.at === o.type)) {
      out.push({ id: 'party', def: ACTIONS.party, ok: true, why: '' });
    }
    if (o.job) {
      const id = s.job === o.job ? 'workshift' : 'apply';
      const why = this.problem(id, o);
      const def = JOBS[o.job];
      const title = def.titles[this.rank(o.job)];
      const label = (id === 'apply' ? 'Ask for a job: ' : 'Work a shift: ') + title;
      out.push({ id, def: ACTIONS[id], ok: !why, why, label, pay: def.pay[this.rank(o.job)] });
    }
    for (const id of o.def.actions) {
      const a = ACTIONS[id];
      if (a.once && a.setFlag && s.flags[a.setFlag]) continue;
      if (a.lantern && s.flags['lit:' + o.id]) continue;
      if (this.map.off.includes(id)) continue;
      if (a.plot) {
        const stage = this.plotStage(o.id);
        if (a.plot === 'plant' && stage !== 'empty') continue;
        if (a.plot === 'water' && (stage !== 'growing' || s.plots[o.id].watered)) continue;
        if (a.plot === 'harvest') {
          if (stage === 'empty') continue;
          if (stage === 'growing') {
            out.push({ id, def: a, ok: false, why: 'Ready in ' + Math.ceil(this.growLeft(o.id) / 60) + 'h' });
            continue;
          }
        }
      }
      const why = this.problem(id, o);
      out.push({ id, def: a, ok: !why, why });
    }
    return out;
  }

  plotStage(id) {
    if (!this.s.plots[id]) return 'empty';
    return this.growLeft(id) <= 0 ? 'ready' : 'growing';
  }

  growLeft(id) {
    const p = this.s.plots[id];
    if (!p) return 0;
    const need = p.watered ? GROW_WATERED * (this.s.owned.can ? 0.6 : 1) : GROW_MIN;
    return p.at + need - this.s.t;
  }

  /* ── queue ─────────────────────────────────────────────────────────── */
  enqueue(item) {
    const s = this.s;
    if (s.done || s.party) return false;
    if (s.cur && s.cur.action === 'faint') return false;
    if (item.walk) {
      // A plain walk order replaces whatever else was planned.
      if (s.cur && s.cur.walk) s.cur = null;
      s.queue = s.queue.filter(q => !q.walk);
    }
    if (s.queue.length + (s.cur ? 1 : 0) >= QUEUE_MAX) { this.toast('Your to-do list is full'); return false; }
    s.queue.push(item);
    if (!s.cur) this.startNext();
    return true;
  }

  cancel(index) {
    const s = this.s;
    if (s.party) return;
    if (s.cur && index === 0) {
      if (s.cur.action === 'faint') return;
      this.abandon();
      s.cur = null;
      this.snapHero();
      this.startNext();
    } else {
      s.queue.splice(index - (s.cur ? 1 : 0), 1);
    }
  }

  clearQueue() {
    const s = this.s;
    if (s.party || (s.cur && s.cur.action === 'faint')) return;
    this.abandon();
    s.queue = [];
    s.cur = null;
    this.snapHero();
  }

  /* A job stopped part-way gives back what was paid for it, unless it was
     already paying off bit by bit (eating, warming by the fire). */
  abandon() {
    const s = this.s, c = s.cur;
    if (!c || c.phase !== 'act' || this.npc(c.target)) return;
    const a = ACTIONS[c.action];
    if (!a || !(a.give || a.setFlag || a.lantern || a.plot || c.action === 'trip')) return;
    if (a.cost) { s.money += a.cost; this.emit('cash', { amount: a.cost }); }
    for (const [item, n] of Object.entries(a.take || {})) s.inv[item] += n;
  }

  snapHero() {
    const h = this.s.hero;
    h.x = Math.round(h.x);
    h.y = Math.round(h.y);
    if (this.walkable(h.x, h.y)) return;
    for (let r = 1; r < 4; r++) {
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1]]) {
        if (this.walkable(h.x + dx * r, h.y + dy * r)) { h.x += dx * r; h.y += dy * r; return; }
      }
    }
  }

  startNext() {
    const s = this.s;
    while (!s.cur && s.queue.length) {
      const item = s.queue.shift();
      if (item.walk) {
        const p = this.path(s.hero, [item.walk]);
        if (p) s.cur = { walk: item.walk, phase: 'walk', path: p };
        continue;
      }
      // Items and money may arrive from earlier entries, so check again on arrival.
      if (!this.actionsFor(item.target).some(a => a.id === item.action)) continue;
      const goals = this.goalsFor(item.target, item.action);
      const p = this.path(s.hero, goals.tiles);
      if (!p) { this.toast('You can’t get there'); continue; }
      s.cur = { target: item.target, action: item.action, phase: 'walk', path: p, t: 0, use: goals.use, repath: 0 };
    }
  }

  goalsFor(targetId, actionId) {
    const npc = this.npc(targetId);
    if (npc) {
      const x = Math.round(npc.x), y = Math.round(npc.y);
      const tiles = [[1, 0], [0, 1], [-1, 0], [0, -1]]
        .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
        .filter(p => this.walkable(p.x, p.y) && !this.wallBetween(x, y, p.x, p.y));
      return { tiles: tiles.length ? tiles : [{ x, y }], use: targetId };
    }
    let o = this.byId.get(targetId);
    const a = ACTIONS[actionId];
    if (a && a.from) {
      // Sit on the sofa nearest to the screen.
      const screen = o;
      let best = 7;
      for (const q of this.objects) {
        const d = Math.abs(q.x - screen.x) + Math.abs(q.y - screen.y);
        if (q.type === a.from && this.visible(q) && d < best) { best = d; o = q; }
      }
    }
    return { tiles: this.useTiles(o), use: o.id };
  }

  /* ── time ──────────────────────────────────────────────────────────── */
  restful() {
    const c = this.s.cur;
    return !!(c && c.phase === 'act' && c.action && ((ACTIONS[c.action] && ACTIONS[c.action].fast) || c.action === 'faint'));
  }

  /* Alone, sleep and shifts speed the whole clock up. A shared town keeps one
     clock for everyone, so there only your own job goes faster. */
  clockBoost() { return !this.s.together && this.restful() ? SLEEP_BOOST : 1; }

  update(dtSec, speed) {
    let left = dtSec * MIN_PER_SEC * speed * this.clockBoost();
    while (left > 0 && !this.s.done) {
      const d = Math.min(left, 1);
      this.tick(d);
      left -= d;
    }
    return this.drain();
  }

  drain() {
    const e = this.events;
    this.events = [];
    return e;
  }

  tick(dt) {
    const s = this.s;
    if (s.done) return;
    s.t += dt;
    if (this.day !== s.day) this.newDay();
    const c = s.cur;
    const asleep = c && c.phase === 'act' && (c.action === 'sleep' || c.action === 'nap' || c.action === 'faint');
    const busy = c && c.phase === 'act' && (c.action === 'workshift' || c.action === 'trip');
    if (!s.party && !busy) {
      for (const k of NEEDS) {
        let rate = DECAY[k] / 60;
        if (asleep) rate = k === 'energy' ? 0 : rate * 0.4;
        if (k === 'energy' && s.hero.trait === 'early') rate *= 0.75;
        s.needs[k] = clamp(s.needs[k] - rate * dt, 0, 100);
      }
    }
    this.moveNpcs(dt);
    if (!s.cur) this.startNext();
    if (s.cur) this.runCurrent(dt);
    this.checkTrouble(dt);
    this.checkErrand();
    this.checkStep();
  }

  moveToward(who, path, dist) {
    while (dist > 0 && path.length) {
      const p = path[0];
      const dx = p.x - who.x, dy = p.y - who.y;
      const len = Math.hypot(dx, dy);
      if (len > 0.001) who.face = faceFor(dx, dy);
      if (len <= dist) {
        who.x = p.x; who.y = p.y; path.shift(); dist -= len;
      } else {
        who.x += dx / len * dist; who.y += dy / len * dist; dist = 0;
      }
    }
  }

  /* In a shared town the neighbours go where the clock says, so that every
     player finds them in the same place. */
  sharedSpot(i, slot) {
    const info = this.map.npcs[i];
    if (!this.npcHere()) { const [x, y] = planFor(info, 8); return { x, y }; }
    const [ax, ay, aw, ah] = planFor(info, this.hour);
    for (let k = 0; k < 16; k++) {
      const x = ax + Math.floor(noise(this.s.world, slot * 7 + i, k) * aw), y = ay + Math.floor(noise(this.s.world, k + 31, slot * 7 + i) * ah);
      if (this.walkable(x, y)) return { x, y };
    }
    return { x: ax, y: ay };
  }

  followClock(dt, snap) {
    const slot = Math.floor(this.s.t / 180);
    this.s.npcs.forEach((n, i) => {
      if (snap) { Object.assign(n, this.sharedSpot(i, slot), { path: [], slot }); return; }
      if ((this.s.cur && this.s.cur.target === n.id) || this.s.queue.some(q => q.target === n.id)) {
        n.path = []; n.x = Math.round(n.x); n.y = Math.round(n.y); n.slot = -1;
        return;
      }
      if (n.slot !== slot) {
        n.slot = slot;
        const to = this.sharedSpot(i, slot);
        if (!this.npcHere()) { Object.assign(n, to, { path: [] }); return; }
        n.path = this.path(n, [to]) || [];
      }
      this.moveToward(n, n.path, NPC_COMMUTE * dt);
    });
  }

  moveNpcs(dt) {
    const s = this.s;
    if (s.together) { this.followClock(dt); return; }
    if (s.party) return;
    const here = this.npcHere();
    for (const n of s.npcs) {
      const info = this.npcInfo(n.id);
      if ((s.cur && s.cur.target === n.id) || s.queue.some(q => q.target === n.id)) {
        n.path = []; n.x = Math.round(n.x); n.y = Math.round(n.y);
        continue;
      }
      if (!here) {
        // Home for the night: wake up wherever the morning starts.
        const [ax, ay] = planFor(info, 8);
        n.x = ax; n.y = ay; n.path = [];
        continue;
      }
      if (n.path.length) { this.moveToward(n, n.path, (n.hurry ? NPC_COMMUTE : NPC_WALK) * dt); continue; }
      n.wait -= dt;
      const area = planFor(info, this.hour);
      const [ax, ay, aw, ah] = area;
      const away = n.x < ax || n.x >= ax + aw || n.y < ay || n.y >= ay + ah;
      if (n.wait > 0 && !away) continue;
      n.wait = 40 + this.random() * 80;
      const to = this.openTile(area);
      const p = to && this.path(n, [to]);
      if (p) { n.path = p; n.hurry = away; }
    }
  }

  walkSpeed() {
    const s = this.s;
    return WALK * (s.owned.bike ? 1.6 : 1) * (this.perk('wired') ? 1.2 : 1) * (s.needs.food <= 0 ? 0.6 : 1);
  }

  runCurrent(dt) {
    const s = this.s, c = s.cur;
    if (c.phase === 'walk') {
      const npc = c.target && this.npc(c.target);
      this.moveToward(s.hero, c.path, this.walkSpeed() * dt);
      if (c.path.length) return;
      if (c.walk) { s.cur = null; this.startNext(); return; }
      if (npc) {
        if (!this.npcHere()) { this.toast(this.npcInfo(npc.id).name + ' has gone home'); s.cur = null; return; }
        if (Math.abs(npc.x - s.hero.x) + Math.abs(npc.y - s.hero.y) > 1.6 && c.repath < 8) {
          c.path = this.path(s.hero, this.goalsFor(c.target, c.action).tiles) || [];
          c.repath++;
          return;
        }
      }
      this.begin();
      return;
    }
    // acting
    const isSocial = !!this.npc(c.target);
    const def = c.action === 'faint' ? { need: { energy: 34 } } : isSocial ? SOCIAL[c.action] : ACTIONS[c.action];
    const step = Math.min(dt * (s.together && this.restful() ? SLEEP_BOOST : 1), c.dur - c.t);
    c.t += step;
    let full = false;
    for (const [k, total] of Object.entries(def.need || {})) {
      let gain = total * step / c.dur;
      if (gain > 0) gain *= this.gainBoost(c.action, k);
      s.needs[k] = clamp(s.needs[k] + gain, 0, 100);
      if (def.until === k && s.needs[k] >= 100) full = true;
    }
    if (c.t >= c.dur - 1e-6 || full) this.finish();
  }

  gainBoost(action, need) {
    const s = this.s;
    let b = 1;
    if (need === 'food') {
      if (s.hero.trait === 'cook') b *= 1.2;
      if (s.owned.chefstove && action === 'cook') b *= 1.25;
    }
    if (need === 'energy' && s.owned.cloudbed && (action === 'sleep' || action === 'nap')) b *= 1.35;
    if (s.owned.rainshower && (action === 'shower' || action === 'bath' || action === 'wash')) b *= 1.3;
    return b;
  }

  begin() {
    const s = this.s, c = s.cur;
    const npc = this.npc(c.target);
    const opt = this.actionsFor(c.target).find(a => a.id === c.action);
    if (!opt || !opt.ok) {
      if (opt) this.toast(opt.why);
      s.cur = null;
      return;
    }
    c.phase = 'act';
    c.t = 0;
    c.dur = opt.def.mins;
    if (npc) {
      s.hero.face = faceFor(npc.x - s.hero.x, npc.y - s.hero.y);
      npc.face = faceFor(s.hero.x - npc.x, s.hero.y - npc.y);
    } else {
      const a = ACTIONS[c.action];
      const o = this.byId.get(c.use);
      s.hero.face = faceFor(o.x + o.w / 2 - 0.5 - s.hero.x, o.y + o.d / 2 - 0.5 - s.hero.y);
      if (a.cost) { s.money -= a.cost; this.emit('cash', { amount: -a.cost }); }
      for (const [item, n] of Object.entries(a.take || {})) s.inv[item] -= n;
      if (a.party) this.beginParty(o);
    }
    this.emit('start', { action: c.action, target: c.target });
  }

  beginParty(o) {
    const s = this.s;
    s.party = true;
    s.queue = [];
    if (this.step.evening) {
      const h = this.hour;
      if (h < 19.5) s.t += (19.5 - h) * 60;
    }
    // Gather everyone on the near side of the venue, where they can be seen.
    const near = [];
    for (let j = o.y - 2; j < o.y + o.d + 3; j++) {
      for (let i = o.x - 2; i < o.x + o.w + 3; i++) {
        if (!this.walkable(i, j) || (i === s.hero.x && j === s.hero.y)) continue;
        const gap = Math.max(o.x - i, i - (o.x + o.w - 1), 0) + Math.max(o.y - j, j - (o.y + o.d - 1), 0);
        near.push({ x: i, y: j, score: (i + j) - (o.x + o.y) - gap * 1.5 });
      }
    }
    near.sort((a, b) => b.score - a.score);
    const spots = [];
    for (const p of near) {
      if (spots.length < s.npcs.length && !spots.some(q => Math.abs(q.x - p.x) + Math.abs(q.y - p.y) < 2)) spots.push(p);
    }
    for (const p of near) if (spots.length < s.npcs.length && !spots.includes(p)) spots.push(p);
    s.npcs.forEach((n, k) => {
      const p = spots[k] || spots[0];
      n.x = p.x; n.y = p.y; n.path = [];
      n.face = faceFor(o.x - p.x, o.y - p.y);
    });
    this.emit('party', { x: o.x, y: o.y });
  }

  finish() {
    const s = this.s, c = s.cur;
    s.cur = null;
    if (c.action === 'faint') { this.snapHero(); return; }
    const npc = this.npc(c.target);
    if (npc) { this.finishSocial(c, npc); this.startNext(); return; }

    const a = ACTIONS[c.action];
    const o = this.byId.get(c.target);
    const boost = this.moodBoost() * (this.perk('inspired') ? 1.15 : 1);
    const hustle = s.hero.trait === 'hustle' ? 1.25 : 1;

    for (const [item, n] of Object.entries(a.give || {})) {
      let got = n;
      if (a.bonus && this.random() < this.level(a.bonus) * 0.22) got++;
      if (item === 'fish' && s.owned.rod && this.random() < 0.5) got++;
      if (item === 'fish' && this.weather() === 'rain' && this.random() < 0.5) got++;
      if (s.owned.basket && (c.action.startsWith('pick') || c.action === 'shells')) got++;
      s.inv[item] += got;
      this.emit('item', { item, n: got });
    }
    if (a.pay) this.earn(Math.round(a.pay * boost * hustle));
    if (a.lucky && this.random() < 0.4) { this.earn(a.lucky); this.toast('Your wish came true: there’s money in the grass!'); }
    if (a.sell) {
      let total = 0;
      for (const [item, price] of Object.entries(a.sell)) {
        // Keep what the current quest or errand is asking for.
        const n = Math.max(0, s.inv[item] - this.reserved(item));
        total += n * price;
        s.inv[item] -= n;
      }
      if (total) this.earn(Math.round(total * hustle));
      else this.toast('Keeping those for your quest');
    }
    for (const [sk, xp] of Object.entries(a.xp || {})) {
      let v = xp * this.moodBoost();
      if (sk === 'cooking' && s.owned.chefstove && (c.action === 'cook' || c.action === 'dish')) v *= 1.4;
      this.addXp(sk, v);
    }
    if (a.apply) {
      s.job = o.job;
      s.jobs[o.job] = s.jobs[o.job] || { rank: 0, shifts: 0 };
      this.toast('You’re hired! ' + JOBS[o.job].titles[s.jobs[o.job].rank] + ' at ' + JOBS[o.job].name);
    }
    if (a.shift) {
      const def = JOBS[s.job], rec = s.jobs[s.job];
      this.earn(Math.round(def.pay[rec.rank] * boost * hustle));
      rec.shifts++;
      s.daily.shift = this.day;
      this.addXp(def.skill, 35 * this.moodBoost());
      this.checkPromotion();
    }
    if (a.setFlag) { s.flags[a.setFlag] = true; this.rebuild(); this.snapHero(); }
    if (a.lantern) s.flags['lit:' + o.id] = true;
    if (a.consume) { s.removed[o.id] = true; this.rebuild(); }
    if (a.daily) s.daily[c.action + ':' + o.id] = this.day;
    if (a.plot === 'plant') {
      const rain = this.weather() === 'rain';
      s.plots[o.id] = { at: s.t, watered: rain };
      if (rain) this.bump('water');
    }
    if (a.plot === 'water' && s.plots[o.id]) s.plots[o.id].watered = true;
    if (a.plot === 'harvest') delete s.plots[o.id];
    if (a.perk) this.addPerk(a.perk);
    if (c.action === 'sleep') this.addPerk('rested', 10);

    this.count(c.action, o.type);
    this.emit('done', { action: c.action, target: c.target });
    if (a.shop) this.emit('shop', { target: c.target });
    if (a.errands) this.emit('errands', { target: c.target });
    this.startNext();
  }

  finishSocial(c, npc) {
    const s = this.s, a = SOCIAL[c.action];
    const info = this.npcInfo(npc.id);
    const talk = c.action === 'talk' ? this.talkObjective(npc.id) : null;
    if (c.action === 'gift') { s.money -= PRESENT; this.emit('cash', { amount: -PRESENT }); }
    let gain = a.friend || 0;
    if (c.action === 'joke') {
      if (this.random() > 0.6 + 0.08 * this.level('charm')) {
        gain = -3;
        this.toast(info.name + ' didn’t get the joke');
      }
    }
    if (c.action === 'talk' || c.action === 'errand') gain = 8;
    if (a.item) {
      if (s.inv[a.item] <= 0) return;
      s.inv[a.item]--;
      const loves = info.likes.includes(a.item);
      gain = loves ? 28 : 11;
      this.toast(loves ? info.name + ' loves it!' : info.name + ' says thank you');
    }
    if (gain > 0) {
      const k = npc.id + ':' + this.day;
      const times = s.chats[k] || 0;
      s.chats[k] = times + 1;
      gain *= 1 / (1 + 0.2 * times);
      if (s.hero.trait === 'chatty') gain *= 1.4;
      gain *= 1 + 0.08 * this.level('charm');
      if (this.perk('fresh')) gain *= 1.2;
      if (s.needs.hygiene < 15) gain *= 0.5;
    }
    this.addFriend(npc.id, gain);
    this.addXp('charm', 9);
    if (c.action === 'chat' || c.action === 'joke') {
      this.emit('say', { npc: npc.id, text: info.lines[Math.floor(this.random() * info.lines.length)] });
      // Best friends slip you something once a day.
      const k = 'treat:' + npc.id;
      if (s.friends[npc.id] >= 80 && s.daily[k] !== this.day) {
        s.daily[k] = this.day;
        const item = info.likes.find(i => i !== 'painting') || 'berries';
        s.inv[item]++;
        this.toast(info.name + ' gave you a present: ' + ITEMS[item].label.toLowerCase());
      }
      this.errandProgress('chat', npc.id);
    }
    if (c.action === 'errand' && s.errand && s.errand.npc === npc.id) {
      s.inv[s.errand.item] -= s.errand.n;
      s.errand.have = s.errand.count;
    }
    if (talk) {
      for (const [item, n] of Object.entries(talk.take || {})) s.inv[item] -= n;
      const i = this.step.objectives.indexOf(talk);
      s.prog[i] = 1;
      this.emit('story', { lines: talk.lines });
    } else {
      this.emit('chatted', { npc: npc.id, gain: Math.round(gain) });
    }
  }

  addFriend(id, gain) {
    const s = this.s;
    const before = s.friends[id];
    s.friends[id] = clamp(before + gain, 0, 100);
    const name = this.npcInfo(id).name;
    if (before < 45 && s.friends[id] >= 45) this.toast('You and ' + name + ' are friends!');
    else if (before < 80 && s.friends[id] >= 80) this.toast(name + ' is your best friend!');
  }

  earn(n) {
    this.s.money += n;
    this.s.earned += n;
    this.emit('cash', { amount: n });
  }

  addXp(skill, xp) {
    const s = this.s;
    if (skill === 'cooking' && s.hero.trait === 'cook') xp *= 1.5;
    if (this.perk('rested')) xp *= 1.2;
    if (skill === 'art' && this.perk('inspired')) xp *= 1.3;
    const before = this.level(skill);
    s.xp[skill] += xp;
    const after = this.level(skill);
    if (after > before) {
      this.emit('level', { skill, level: after });
      this.checkPromotion();
    }
  }

  count(action, type) {
    const s = this.s;
    this.bump(action);
    this.errandProgress('do', action);
    const st = this.step;
    if (!st) return;
    st.objectives.forEach((ob, i) => {
      if (ob.type !== 'do') return;
      const list = Array.isArray(ob.action) ? ob.action : [ob.action];
      if (list.includes(action) && (!ob.at || ob.at === type)) s.prog[i] = (s.prog[i] || 0) + 1;
    });
  }

  company(dt, near) {
    if (near > 0) this.s.needs.social = clamp(this.s.needs.social + Math.min(3, near) * 0.25 * dt, 0, 100);
  }

  checkTrouble(dt) {
    const s = this.s;
    if (s.party) return;
    const safe = s.cur && s.cur.phase === 'act' && ['faint', 'sleep', 'nap', 'workshift', 'trip'].includes(s.cur.action);
    if (s.needs.energy <= 0.01 && !safe) {
      this.abandon();
      s.queue = [];
      this.snapHero();
      s.cur = { action: 'faint', phase: 'act', t: 0, dur: 180 };
      this.toast('You dozed off where you stood!');
    }
    if (s.needs.food <= 0.01) {
      s.starve += dt;
      if (s.starve > 180) {
        s.starve = 0;
        s.needs.food = 35;
        s.money = Math.max(0, s.money - 10);
        this.toast(this.map.npcs[0].name + ' brought you a bowl of something (-$10)');
      }
    } else s.starve = 0;
  }

  /* ── errands ───────────────────────────────────────────────────────── */
  errandList() {
    const s = this.s, pool = ERRANDS[s.map], npcs = this.map.npcs;
    const pick = (list, salt) => list[Math.floor(noise(s.world, this.day, salt) * list.length)];
    const first = Math.floor(noise(s.world, this.day, 3) * npcs.length);
    return [0, 1, 2].map(i => {
      const who = npcs[(first + i) % npcs.length];
      const base = { index: i, npc: who.id, have: 0, friend: 10 };
      if (i === 0) {
        const [item, n] = pick(pool.items, 11);
        return Object.assign(base, { type: 'deliver', item, n, count: 1, money: 18 + n * WORTH[item], text: 'Bring ' + n + ' ' + ITEMS[item].label.toLowerCase() + ' to ' + who.name });
      }
      if (i === 1) {
        const [action, text] = pick(pool.doings, 23);
        return Object.assign(base, { type: 'do', action, count: 1, money: 28, text: text + ' for ' + who.name });
      }
      return Object.assign(base, { type: 'chat', count: 2, money: 22, text: 'Keep ' + who.name + ' company (chat twice)' });
    });
  }

  takeErrand(i) {
    const s = this.s;
    if (s.errand) { this.toast('Finish your errand first'); return false; }
    if (s.errandsTaken[i]) return false;
    s.errand = this.errandList()[i];
    s.errandsTaken[i] = true;
    this.toast('Errand: ' + s.errand.text);
    return true;
  }

  dropErrand() { this.s.errand = null; }

  errandProgress(kind, what) {
    const e = this.s.errand;
    if (!e || e.type !== kind) return;
    if ((kind === 'do' && e.action === what) || (kind === 'chat' && e.npc === what)) e.have++;
  }

  checkErrand() {
    const s = this.s, e = s.errand;
    if (!e || e.have < e.count) return;
    s.errand = null;
    this.bump('errand');
    this.earn(e.money);
    this.addFriend(e.npc, e.friend);
    this.emit('errand', { text: e.text, money: e.money });
  }

  /* ── shop and home ─────────────────────────────────────────────────── */
  comfort() {
    let total = 0;
    for (const f of this.s.home) total += FURNITURE[f.type] ? FURNITURE[f.type].comfort : 0;
    for (const id of Object.keys(this.s.owned)) total += (UPGRADES[id] && UPGRADES[id].comfort) || 0;
    return total;
  }

  has(id) {
    return !!(this.s.owned[id] || this.s.storage[id] || this.s.home.some(f => f.type === id));
  }

  priceOf(id) { return (FURNITURE[id] || UPGRADES[id]).price; }

  /* Everything the town shop sells. */
  wares() {
    const gearFor = { rod: ['harbor', 'pine'], can: ['maple', 'pine'] };
    const upgrades = Object.keys(UPGRADES).filter(id => !gearFor[id] || gearFor[id].includes(this.s.map));
    return (this.s.together ? [] : Object.keys(FURNITURE)).concat(upgrades);
  }

  buy(id) {
    const s = this.s;
    if (!this.wares().includes(id) || (UPGRADES[id] && s.owned[id])) return false;
    const price = this.priceOf(id);
    if (s.money < price) { this.toast('Not enough money'); return false; }
    s.money -= price;
    this.emit('cash', { amount: -price });
    if (UPGRADES[id]) s.owned[id] = true;
    else s.storage[id] = (s.storage[id] || 0) + 1;
    this.checkStep();
    return true;
  }

  sellStored(id) {
    const s = this.s;
    if (!s.storage[id]) return false;
    s.storage[id]--;
    if (!s.storage[id]) delete s.storage[id];
    const back = Math.round(FURNITURE[id].price * 0.6);
    s.money += back;
    this.emit('cash', { amount: back });
    return true;
  }

  inHouse(x, y) {
    const r = this.map.house;
    return x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
  }

  /* Furniture goes on free floor inside your house, and may never wall anything off. */
  canPlace(type, x, y) {
    const t = TYPES[type];
    if (!t || this.s.party) return false;
    const h = this.s.hero, door = this.map.home;
    for (let j = y; j < y + t.d; j++) {
      for (let i = x; i < x + t.w; i++) {
        if (!this.inHouse(i, j)) return false;
        // The spot you wake up on stays clear: every other path is measured from it.
        if (!t.walk && i === door.x && j === door.y) return false;
        // No straddling an inside wall.
        if (i > x && this.wallBetween(i - 1, j, i, j)) return false;
        if (j > y && this.wallBetween(i, j - 1, i, j)) return false;
        const taken = this.objects.some(o => this.visible(o) && !!o.def.flat === !!t.flat && i >= o.x && i < o.x + o.w && j >= o.y && j < o.y + o.d);
        if (taken) return false;
        if (!t.walk && ((Math.round(h.x) === i && Math.round(h.y) === j) || this.s.npcs.some(n => Math.round(n.x) === i && Math.round(n.y) === j))) return false;
      }
    }
    if (t.walk) return true;
    this.addObject({ type, x, y }, '__probe');
    this.rebuild();
    const ok = this.houseReachable();
    this.removeObject('__probe');
    return ok;
  }

  houseReachable() {
    const home = this.map.home;
    for (const o of this.objects) {
      if (!this.visible(o) || !this.inHouse(o.x, o.y)) continue;
      if (!o.def.actions.length && o.id !== '__probe') continue;
      const tiles = this.useTiles(o);
      if (!tiles.length || !this.path(home, tiles)) return false;
    }
    const h = this.s.hero;
    return !this.inHouse(Math.round(h.x), Math.round(h.y)) || !!this.path(h, [home]);
  }

  place(type, x, y) {
    const s = this.s;
    if (!s.storage[type] || !this.canPlace(type, x, y)) return false;
    s.storage[type]--;
    if (!s.storage[type]) delete s.storage[type];
    let n = s.home.length + 1;
    while (this.byId.has(type + '_h' + n)) n++;
    const id = type + '_h' + n;
    s.home.push({ id, type, x, y });
    this.addObject({ type, x, y, bought: true }, id);
    this.rebuild();
    this.checkStep();
    return true;
  }

  /* First free spot, searching from the spare room backwards. */
  autoPlace(type) {
    const r = this.map.house;
    for (let x = r.x + r.w - 1; x >= r.x; x--) {
      for (let y = r.y; y < r.y + r.h; y++) if (this.place(type, x, y)) return true;
    }
    return false;
  }

  pickUp(id) {
    const s = this.s;
    const i = s.home.findIndex(f => f.id === id);
    if (i < 0) return false;
    if (s.cur && (s.cur.target === id || s.cur.use === id)) this.clearQueue();
    s.queue = s.queue.filter(q => q.target !== id);
    const [f] = s.home.splice(i, 1);
    s.storage[f.type] = (s.storage[f.type] || 0) + 1;
    this.removeObject(id);
    return true;
  }

  /* ── story ─────────────────────────────────────────────────────────── */
  objectiveProgress(ob, i) {
    const s = this.s;
    switch (ob.type) {
      case 'do':
        if (ob.action === 'hang') return [Object.keys(s.flags).filter(k => k.startsWith('lit:')).length, ob.n];
        if (ob.action === 'plant' || ob.action === 'water' || ob.action === 'unpack') return [s.stats[ob.action] || 0, ob.n];
        return [s.prog[i] || 0, ob.n];
      case 'talk': return [s.prog[i] || 0, 1];
      case 'friend': return [Math.floor(s.friends[ob.npc]), ob.v];
      case 'skill': return [this.level(ob.skill), ob.v];
      case 'have': {
        const lit = ob.item === 'lantern' ? Object.keys(s.flags).filter(k => k.startsWith('lit:')).length : 0;
        return [s.inv[ob.item] + lit, ob.n];
      }
      case 'flag': return [s.flags[ob.flag] ? 1 : 0, 1];
      case 'earn': return [Math.floor(s.earned), ob.v];
      case 'job': return [s.job && (!ob.id || s.job === ob.id) ? 1 : 0, 1];
      case 'rank': return [this.bestRank(), ob.v];
      case 'comfort': return [this.comfort(), ob.v];
      case 'own': return [this.has(ob.id) ? 1 : 0, 1];
      case 'errands': return [s.stats.errand || 0, ob.v];
      default: return [0, 1];
    }
  }

  objectiveDone(ob, i) {
    const [have, want] = this.objectiveProgress(ob, i);
    return have >= want;
  }

  /* Items the current quest or errand still needs, so selling never strands you. */
  reserved(item) {
    const st = this.step, e = this.s.errand;
    let keep = e && e.type === 'deliver' && e.item === item ? e.n : 0;
    if (!st) return keep;
    for (const ob of st.objectives) {
      if (ob.type === 'have' && ob.item === item) keep = Math.max(keep, ob.n);
      if (ob.take && ob.take[item]) keep = Math.max(keep, ob.take[item]);
    }
    return keep;
  }

  checkStep() {
    const s = this.s, st = this.step;
    if (!st || s.done) return;
    if (!st.objectives.every((ob, i) => this.objectiveDone(ob, i))) return;
    const reward = st.reward || {};
    if (reward.money) { s.money += reward.money; this.emit('cash', { amount: reward.money }); }
    s.step++;
    s.prog = [];
    s.earned = 0;
    if (s.step >= this.map.steps.length) {
      const days = this.day;
      const stars = days <= this.map.par ? 3 : days <= this.map.par + 4 ? 2 : 1;
      s.done = { days, stars };
      s.cur = null;
      s.queue = [];
      this.emit('chapter', { days, stars });
      return;
    }
    this.emit('step', { title: st.title, reward: reward.money || 0 });
    if (this.step.act !== st.act) this.emit('act', { act: this.step.act });
    if (this.step.intro) this.emit('story', { lines: this.step.intro });
  }

  /* ── helper brain: powers "Show me", the need buttons and the tests ── */
  options() {
    const out = [];
    const party = this.step && this.step.party;
    for (const o of this.objects) {
      if (!this.visible(o) || (!o.def.actions.length && !o.job && !party)) continue;
      for (const a of this.actionsFor(o.id)) out.push(Object.assign({ target: o.id, obj: o }, a));
    }
    if (this.npcHere()) {
      for (const n of this.s.npcs) {
        for (const a of this.actionsFor(n.id)) out.push(Object.assign({ target: n.id, npc: n }, a));
      }
    }
    return out;
  }

  distance(opt) {
    const t = opt.npc || opt.obj;
    return Math.abs(t.x - this.s.hero.x) + Math.abs(t.y - this.s.hero.y);
  }

  best(list, score) {
    let pick = null, top = -Infinity;
    for (const o of list) {
      const v = score(o);
      if (v > top) { top = v; pick = o; }
    }
    return pick ? { target: pick.target, action: pick.id } : null;
  }

  suggestNeed(need) {
    const s = this.s;
    const skip = ['workshift', 'apply', 'party', 'talk', 'gift', 'errand', 'trip'];
    const opts = this.options().filter(o => o.ok && o.def.need && o.def.need[need] > 0 && !skip.includes(o.id) && !o.def.item);
    if (!opts.length) return null;
    if (need === 'energy') {
      const want = s.needs.energy < 45 || this.hour >= 21 || this.hour < 5 ? 'sleep' : 'nap';
      const bed = opts.filter(o => o.id === want);
      if (bed.length) return this.best(bed, o => -this.distance(o));
    }
    return this.best(opts, o => {
      let gain = Math.min(o.def.need[need], 100 - s.needs[need]);
      if (o.def.take) {
        const item = Object.keys(o.def.take)[0];
        gain *= s.inv[item] - o.def.take[item] >= this.reserved(item) ? 0.9 : 0.2;
      }
      if (o.def.cost) gain *= s.money < 25 ? 0.6 : 0.95;
      return gain / (o.def.mins * 0.5 + this.distance(o) * 3 + 20);
    });
  }

  planAction(ids, depth) {
    const all = this.options().filter(o => ids.includes(o.id));
    const ready = all.filter(o => o.ok);
    if (ready.length) return this.best(ready, o => -this.distance(o) - ids.indexOf(o.id) * 100);
    // Something that would do it may be waiting, boxed up, in storage.
    const boxed = Object.keys(this.s.storage).find(t => TYPES[t].actions.some(x => ids.includes(x)));
    if (boxed) return { place: boxed };
    if (depth > 4) return null;
    for (const id of ids) {
      const a = ACTIONS[id];
      if (!a) continue;
      if (id === 'workshift' && !this.s.job) return this.planJob(null);
      for (const [item, n] of Object.entries(a.take || {})) {
        if (this.s.inv[item] < n) {
          const p = this.planItem(item, depth + 1);
          if (p) return p;
        }
      }
      if (a.cost && this.s.money < a.cost) return this.planMoney(depth + 1);
    }
    return null;
  }

  planItem(item, depth) {
    switch (item) {
      case 'fish': return this.planAction(['fish'], depth);
      case 'wood': return this.planAction(['chop'], depth);
      case 'lantern': return this.planAction(['carve'], depth);
      case 'soup': return this.planAction(['soup'], depth);
      case 'meal': {
        if (this.s.map === 'harbor') return this.planAction(['grill'], depth);
        if (this.level('cooking') < 1) return this.planSkill('cooking', depth);
        return this.planAction(['dish'], depth);
      }
      case 'veg': return this.planAction(['harvest'], depth) || this.planAction(['water'], depth) || this.planAction(['plant'], depth);
      case 'berries': return this.planAction(['pickberry'], depth);
      case 'flower': return this.planAction(['pickflower'], depth);
      case 'shell': return this.planAction(['shells'], depth);
      case 'mushroom': return this.planAction(['pickshroom'], depth);
      default: return null;
    }
  }

  planSkill(skill, depth) {
    const ids = {
      cooking: this.s.map === 'harbor' ? ['grill', 'cook', 'grilleat'] : ['cook', 'soup'],
      charm: ['mirror', 'read'],
      handy: ['chop', 'carve'],
      fishing: ['fish'],
      gardening: ['harvest', 'water', 'plant', 'pickberry', 'pickflower'],
      art: ['paint', 'strum']
    }[skill];
    // Whichever is possible without a detour.
    const ready = this.options().filter(o => o.ok && ids.includes(o.id));
    if (ready.length) return this.best(ready, o => ((o.def.xp && o.def.xp[skill]) || 1) / (o.def.mins + this.distance(o) * 3) - (o.def.cost || 0) * 0.001);
    return this.planAction(ids, depth);
  }

  planJob(jobId) {
    const opts = this.options().filter(o => o.id === 'apply' && o.ok && (!jobId || o.obj.job === jobId));
    return this.best(opts, o => -this.distance(o));
  }

  planMoney(depth) {
    const s = this.s;
    const sells = ['sellfish', 'sellveg', 'sellwood', 'sellfinds'];
    const worth = o => Object.entries(o.def.sell).reduce((a, [i, p]) => a + Math.max(0, s.inv[i] - this.reserved(i)) * p, 0);
    const value = o => o.id === 'workshift' ? o.pay : o.def.pay || (o.def.sell ? worth(o) : 0);
    const ready = this.options().filter(o => o.ok && (o.id === 'workshift' || o.id === 'freelance' || (sells.includes(o.id) && worth(o) >= 20)));
    if (ready.length) return this.best(ready, o => value(o) / (o.def.mins / (o.def.fast ? 4 : 1) + this.distance(o) * 3 + 30));
    if (!s.job) { const p = this.planJob(null); if (p) return p; }
    if (depth > 4) return null;
    if (s.map === 'harbor') return this.planAction(['fish'], depth + 1) || this.planAction(['shells'], depth + 1);
    if (s.map === 'pine') return this.planAction(['chop'], depth + 1) || this.planAction(['pickberry'], depth + 1);
    return this.planAction(['freelance'], depth + 1);
  }

  /* Head for the shop with something in mind, or earn until it is affordable. */
  planBuy(id) {
    if (!id) return null;
    if (this.s.money < this.priceOf(id)) return this.planMoney(0);
    const p = this.planAction(['shop'], 0);
    return p && Object.assign(p, { want: id });
  }

  suggestObjective(i) {
    const st = this.step, s = this.s;
    if (!st) return null;
    const ob = st.objectives[i];
    if (!ob || this.objectiveDone(ob, i)) return null;
    switch (ob.type) {
      case 'do': {
        const ids = Array.isArray(ob.action) ? ob.action : [ob.action];
        return this.planAction(ids, 0);
      }
      case 'talk': {
        for (const [item, n] of Object.entries(ob.take || {})) {
          if (s.inv[item] < n) return this.planItem(item, 0);
        }
        return this.npcHere() ? { target: ob.npc, action: 'talk' } : null;
      }
      case 'friend': {
        if (!this.npcHere()) return null;
        const loved = this.npcInfo(ob.npc).likes.find(it => s.inv[it] > this.reserved(it));
        const times = s.chats[ob.npc + ':' + this.day] || 0;
        if (loved) return { target: ob.npc, action: 'give:' + loved };
        if (s.money > 60 && times >= 1) return { target: ob.npc, action: 'gift' };
        return { target: ob.npc, action: times % 2 ? 'joke' : 'chat' };
      }
      case 'skill': return this.planSkill(ob.skill, 0);
      case 'have': return this.planItem(ob.item, 0);
      case 'flag': return this.planAction([ob.action], 0);
      case 'earn': {
        if (s.map === 'harbor') return this.planAction([s.inv.fish >= 2 ? 'sellfish' : 'fish'], 0);
        return this.planMoney(0);
      }
      case 'job': return this.planJob(ob.id || null);
      case 'rank': {
        if (!s.job) return this.planJob(null);
        const def = JOBS[s.job], next = this.rank() + 1;
        const shift = this.options().find(o => o.id === 'workshift' && o.ok);
        if (shift) return { target: shift.target, action: 'workshift' };
        if (def.req[next] > this.level(def.skill)) return this.planSkill(def.skill, 0);
        return null;
      }
      case 'comfort': {
        const stored = Object.keys(s.storage)[0];
        if (stored) return { place: stored };
        const all = Object.assign({}, FURNITURE, UPGRADES);
        const next = this.wares()
          .filter(id => !this.has(id) && all[id].comfort)
          .sort((a, b) => all[a].price / all[a].comfort - all[b].price / all[b].comfort)[0];
        return this.planBuy(next);
      }
      case 'own': return this.planBuy(ob.id);
      case 'errands': {
        const e = s.errand;
        if (!e) {
          const p = this.planAction(['errands'], 0);
          return p && Object.assign(p, { takeErrand: true });
        }
        if (e.type === 'deliver') {
          if (s.inv[e.item] < e.n) return this.planItem(e.item, 0);
          return this.npcHere() ? { target: e.npc, action: 'errand' } : null;
        }
        if (e.type === 'do') return this.planAction([e.action], 0);
        return this.npcHere() ? { target: e.npc, action: 'chat' } : null;
      }
      default: return null;
    }
  }
}

export function faceFor(dx, dy) {
  // Screen-facing from a tile-space direction: +x is down-right, +y down-left.
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'se' : 'nw';
  return dy >= 0 ? 'sw' : 'ne';
}

export function clock12(h) {
  const hh = Math.floor(h) % 24;
  return ((hh + 11) % 12 + 1) + (hh < 12 ? 'am' : 'pm');
}
