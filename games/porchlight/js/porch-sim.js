// The whole game rules, with no DOM: used by the browser game and by
// scripts/check-story.mjs, which plays every chapter to prove it can be won.
import { ACTIONS, DECAY, ITEMS, LEVEL_XP, MAP_BY_ID, NEEDS, SKILLS, SOCIAL, TYPES } from './porch-data.js';

export const MIN_PER_SEC = 12;      // game minutes per real second at 1x
export const SLEEP_BOOST = 4;       // extra clock speed while asleep
export const START_MIN = 8 * 60;    // day 1, 08:00
export const QUEUE_MAX = 5;
const WALK = 0.36;                  // tiles per game minute
const NPC_WALK = 0.12;
const GROW_MIN = 16 * 60;
const GROW_WATERED = 9 * 60;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const key = (x, y) => x + ',' + y;

export function levelOf(xp) {
  let l = 0;
  while (l + 1 < LEVEL_XP.length && xp >= LEVEL_XP[l + 1]) l++;
  return l;
}

export function newState(mapId, hero, seed) {
  const map = MAP_BY_ID[mapId];
  return {
    v: 1,
    map: mapId,
    t: START_MIN,
    money: map.money,
    needs: { food: 72, energy: 90, hygiene: 55, fun: 62, social: 55 },
    xp: { cooking: 0, charm: 0, handy: 0, fishing: 0, gardening: 0 },
    inv: { meal: 0, fish: 0, veg: 0, wood: 0, soup: 0, lantern: 0 },
    friends: Object.fromEntries(map.npcs.map(n => [n.id, 0])),
    flags: {},
    removed: {},
    plots: {},
    daily: {},
    chats: {},
    stats: {},
    step: 0,
    prog: [],
    earned: 0,
    hero: { name: hero.name, look: hero.look, trait: hero.trait, x: map.home.x, y: map.home.y, face: 'se' },
    npcs: map.npcs.map((n, i) => ({ id: n.id, x: n.area[0] + (i % n.area[2]), y: n.area[1], wait: 30 * i, path: [], face: 'sw' })),
    queue: [],
    cur: null,
    starve: 0,
    party: false,
    done: null,
    seed: seed || 12345
  };
}

export class Sim {
  constructor(state) {
    this.s = state;
    this.map = MAP_BY_ID[state.map];
    this.events = [];
    this.objects = this.map.objects.map((o, i) => {
      const t = TYPES[o.type];
      return Object.assign({ id: o.id || o.type + '_' + i, w: t.w, d: t.d }, o, { def: t });
    });
    this.byId = new Map(this.objects.map(o => [o.id, o]));
    this.buildFloor();
    this.buildWalls();
    this.rebuild();
  }

  /* ── world ─────────────────────────────────────────────────────────── */
  buildFloor() {
    const { w, h, floors } = this.map;
    this.floor = [];
    for (let y = 0; y < h; y++) this.floor.push(new Array(w).fill('ground'));
    for (const [kind, x, y, fw, fh] of floors) {
      for (let j = y; j < Math.min(h, y + fh); j++) {
        for (let i = x; i < Math.min(w, x + fw); i++) this.floor[j][i] = kind;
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

  visible(o) {
    if (this.s.removed[o.id]) return false;
    if (o.def.showFlag && !this.s.flags[o.def.showFlag]) return false;
    return true;
  }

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
    const goalSet = new Set(goals.map(g => key(g.x, g.y)));
    const sx = Math.round(from.x), sy = Math.round(from.y);
    if (goalSet.has(key(sx, sy))) return [{ x: sx, y: sy }];
    const prev = new Map([[key(sx, sy), null]]);
    const q = [[sx, sy]];
    while (q.length) {
      const [x, y] = q.shift();
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = key(nx, ny);
        if (prev.has(k) || !this.walkable(nx, ny) || this.wallBetween(x, y, nx, ny)) continue;
        prev.set(k, [x, y]);
        if (goalSet.has(k)) {
          const out = [];
          let cur = [nx, ny];
          while (cur) { out.unshift({ x: cur[0], y: cur[1] }); cur = prev.get(key(cur[0], cur[1])); }
          return out;
        }
        q.push([nx, ny]);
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

  /* ── clock ─────────────────────────────────────────────────────────── */
  get day() { return Math.floor(this.s.t / 1440) + 1; }
  get hour() { return (this.s.t % 1440) / 60; }
  get step() { return this.map.steps[this.s.step] || null; }

  mood() {
    const n = this.s.needs;
    const avg = NEEDS.reduce((a, k) => a + n[k], 0) / NEEDS.length;
    const min = Math.min(...NEEDS.map(k => n[k]));
    return 0.7 * avg + 0.3 * min;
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
    if (a.skill) {
      for (const [sk, lv] of Object.entries(a.skill)) {
        if (this.level(sk) < lv) return 'Needs ' + SKILLS[sk].label + ' ' + lv;
      }
    }
    if (a.flag && !s.flags[a.flag]) return actionId === 'shift' ? 'Repair the shack first' : 'Not yet';
    if (a.hours) {
      const [from, to] = a.hours, h = this.hour;
      const open = from < to ? h >= from && h < to : h >= from || h < to;
      if (!open) return 'Only ' + clock12(from) + ' to ' + clock12(to);
    }
    if (a.daily && s.daily[actionId + ':' + (obj ? obj.id : '')] === this.day) return 'Come back tomorrow';
    if (actionId === 'sleep' && s.needs.energy > 85) return 'Not tired yet';
    return '';
  }

  actionsFor(targetId) {
    const s = this.s;
    const out = [];
    const npc = this.npc(targetId);
    if (npc) {
      if (!this.npcHere()) return out;
      const talk = this.talkObjective(targetId);
      if (talk) {
        let why = '';
        for (const [item, n] of Object.entries(talk.take || {})) {
          if (s.inv[item] < n) why = 'Needs ' + n + ' ' + ITEMS[item].label.toLowerCase();
        }
        out.push({ id: 'talk', def: SOCIAL.talk, ok: !why, why });
      }
      out.push({ id: 'chat', def: SOCIAL.chat, ok: true, why: '' });
      out.push({ id: 'joke', def: SOCIAL.joke, ok: true, why: '' });
      out.push({ id: 'gift', def: SOCIAL.gift, ok: s.money >= 12, why: s.money >= 12 ? '' : 'Costs $12' });
      return out;
    }
    const o = this.byId.get(targetId);
    if (!o || !this.visible(o)) return out;
    const st = this.step;
    if (st && st.party && st.objectives.some(ob => ob.at === o.type)) {
      out.push({ id: 'party', def: ACTIONS.party, ok: true, why: '' });
    }
    for (const id of o.def.actions) {
      const a = ACTIONS[id];
      if (a.once && a.setFlag && s.flags[a.setFlag]) continue;
      if (a.lantern && s.flags['lit:' + o.id]) continue;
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
      // Only offer the soup / fish-dish actions where the chapter uses them.
      if ((id === 'soup' || id === 'eatsoup') && s.map !== 'pine') continue;
      if (id === 'eatmeal' && s.map === 'pine') continue;
      if (id === 'buy' && s.map !== 'maple') continue;
      if (id === 'dish' && s.map === 'pine') continue;
      const why = this.problem(id, o);
      out.push({ id, def: a, ok: !why, why });
    }
    return out;
  }

  plotStage(id) {
    const p = this.s.plots[id];
    if (!p) return 'empty';
    return this.growLeft(id) <= 0 ? 'ready' : 'growing';
  }

  growLeft(id) {
    const p = this.s.plots[id];
    return p ? p.at + (p.watered ? GROW_WATERED : GROW_MIN) - this.s.t : 0;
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
    if (!a || !(a.give || a.setFlag || a.lantern || a.plot)) return;
    if (a.cost) { s.money += a.cost; this.emit('cash', { amount: a.cost }); }
    for (const [item, n] of Object.entries(a.take || {})) s.inv[item] += n;
  }

  snapHero() {
    const h = this.s.hero;
    h.x = Math.round(h.x);
    h.y = Math.round(h.y);
    if (!this.walkable(h.x, h.y)) {
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1]]) {
        if (this.walkable(h.x + dx, h.y + dy)) { h.x += dx; h.y += dy; break; }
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
      const opt = this.actionsFor(item.target).find(a => a.id === item.action);
      if (!opt) continue;
      // Items and money may arrive from earlier entries, so check again on arrival.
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
      const seat = this.objects.find(q => q.type === a.from && this.visible(q));
      if (seat) o = seat;
    }
    return { tiles: this.useTiles(o), use: o.id };
  }

  /* ── time ──────────────────────────────────────────────────────────── */
  clockBoost() {
    const c = this.s.cur;
    return c && c.phase === 'act' && c.action && ((ACTIONS[c.action] && ACTIONS[c.action].fast) || c.action === 'faint') ? SLEEP_BOOST : 1;
  }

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
    const c = s.cur;
    const asleep = c && c.phase === 'act' && (c.action === 'sleep' || c.action === 'nap' || c.action === 'faint');
    if (!s.party && !(c && c.phase === 'act' && c.action === 'work')) {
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

  moveNpcs(dt) {
    const s = this.s;
    if (s.party) return;
    for (const n of s.npcs) {
      const info = this.npcInfo(n.id);
      const wanted = (s.cur && s.cur.target === n.id) || s.queue.some(q => q.target === n.id);
      if (wanted) { n.path = []; n.x = Math.round(n.x); n.y = Math.round(n.y); continue; }
      if (n.path.length) { this.moveToward(n, n.path, NPC_WALK * dt); continue; }
      n.wait -= dt;
      if (n.wait > 0 || !this.npcHere()) continue;
      n.wait = 40 + this.random() * 80;
      const [ax, ay, aw, ah] = info.area;
      const to = { x: ax + Math.floor(this.random() * aw), y: ay + Math.floor(this.random() * ah) };
      if (!this.walkable(to.x, to.y)) continue;
      const p = this.path(n, [to]);
      if (p && p.length < 14) n.path = p;
    }
  }

  runCurrent(dt) {
    const s = this.s, c = s.cur;
    if (c.phase === 'walk') {
      const npc = c.target && this.npc(c.target);
      this.moveToward(s.hero, c.path, WALK * dt * (s.needs.food <= 0 ? 0.6 : 1));
      if (c.path.length) return;
      if (c.walk) { s.cur = null; this.startNext(); return; }
      if (npc) {
        if (!this.npcHere()) { this.toast(this.npcInfo(npc.id).name + ' has gone home'); s.cur = null; return; }
        if (Math.abs(npc.x - s.hero.x) + Math.abs(npc.y - s.hero.y) > 1.6 && c.repath < 4) {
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
    const step = Math.min(dt, c.dur - c.t);
    c.t += step;
    let full = false;
    for (const [k, total] of Object.entries(def.need || {})) {
      let gain = total * step / c.dur;
      if (k === 'food' && gain > 0 && s.hero.trait === 'cook') gain *= 1.2;
      s.needs[k] = clamp(s.needs[k] + gain, 0, 100);
      if (def.until === k && s.needs[k] >= 100) full = true;
    }
    if (c.t >= c.dur - 1e-6 || full) this.finish();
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
    for (let j = o.y - 2; j < o.y + o.d + 2; j++) {
      for (let i = o.x - 2; i < o.x + o.w + 2; i++) {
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
    const boost = this.moodBoost();
    const hustle = s.hero.trait === 'hustle' ? 1.25 : 1;

    for (const [item, n] of Object.entries(a.give || {})) {
      let got = n;
      if (a.bonus && this.random() < this.level(a.bonus) * 0.25) got++;
      s.inv[item] += got;
      this.emit('item', { item, n: got });
    }
    if (a.pay) this.earn(Math.round(a.pay * boost * hustle));
    if (a.sell) {
      let total = 0;
      for (const [item, price] of Object.entries(a.sell)) {
        // Keep what the current quest is asking for.
        const keep = this.reserved(item);
        const n = Math.max(0, s.inv[item] - keep);
        total += n * price;
        s.inv[item] -= n;
      }
      if (total) this.earn(Math.round(total * hustle));
      else this.toast('Keeping those for your quest');
    }
    for (const [sk, xp] of Object.entries(a.xp || {})) this.addXp(sk, xp * boost);
    if (a.setFlag) { s.flags[a.setFlag] = true; this.rebuild(); this.snapHero(); }
    if (a.lantern) s.flags['lit:' + o.id] = true;
    if (a.consume) { s.removed[o.id] = true; this.rebuild(); }
    if (a.daily) s.daily[c.action + ':' + o.id] = this.day;
    if (a.plot === 'plant') s.plots[o.id] = { at: s.t, watered: false };
    if (a.plot === 'water' && s.plots[o.id]) s.plots[o.id].watered = true;
    if (a.plot === 'harvest') delete s.plots[o.id];

    this.count(c.action, o.type);
    this.emit('done', { action: c.action, target: c.target });
    this.startNext();
  }

  finishSocial(c, npc) {
    const s = this.s, a = SOCIAL[c.action];
    const info = this.npcInfo(npc.id);
    const talk = c.action === 'talk' ? this.talkObjective(npc.id) : null;
    if (c.action === 'gift') { s.money -= 12; this.emit('cash', { amount: -12 }); }
    let gain = a.friend || 0;
    if (c.action === 'joke') {
      if (this.random() > 0.6 + 0.08 * this.level('charm')) {
        gain = -3;
        this.toast(info.name + ' didn’t get the joke');
      }
    }
    if (c.action === 'talk') gain = 8;
    if (gain > 0) {
      const k = npc.id + ':' + this.day;
      const times = s.chats[k] || 0;
      s.chats[k] = times + 1;
      gain *= 1 / (1 + 0.22 * times);
      if (s.hero.trait === 'chatty') gain *= 1.4;
      gain *= 1 + 0.08 * this.level('charm');
      if (s.needs.hygiene < 15) gain *= 0.5;
    }
    this.addFriend(npc.id, gain);
    this.addXp('charm', 9);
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
    const before = this.level(skill);
    s.xp[skill] += xp;
    const after = this.level(skill);
    if (after > before) this.emit('level', { skill, level: after });
  }

  count(action, type) {
    const s = this.s;
    s.stats[action] = (s.stats[action] || 0) + 1;
    const st = this.step;
    if (!st) return;
    st.objectives.forEach((ob, i) => {
      if (ob.type !== 'do') return;
      const list = Array.isArray(ob.action) ? ob.action : [ob.action];
      if (list.includes(action) && (!ob.at || ob.at === type)) s.prog[i] = (s.prog[i] || 0) + 1;
    });
  }

  checkTrouble(dt) {
    const s = this.s;
    if (s.party) return;
    if (s.needs.energy <= 0.01 && !(s.cur && s.cur.phase === 'act' && (s.cur.action === 'faint' || s.cur.action === 'sleep' || s.cur.action === 'nap' || s.cur.action === 'work'))) {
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
      default: return [0, 1];
    }
  }

  objectiveDone(ob, i) {
    const [have, want] = this.objectiveProgress(ob, i);
    return have >= want;
  }

  /* Items the current quest still needs, so selling never strands you. */
  reserved(item) {
    const st = this.step;
    let keep = 0;
    if (!st) return 0;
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
      const stars = days <= this.map.par ? 3 : days <= this.map.par + 2 ? 2 : 1;
      s.done = { days, stars };
      s.cur = null;
      s.queue = [];
      this.emit('chapter', { days, stars });
      return;
    }
    this.emit('step', { title: st.title, reward: reward.money || 0 });
    if (this.step.intro) this.emit('story', { lines: this.step.intro });
  }

  /* ── helper brain: powers "Show me", the need buttons and the tests ── */
  options() {
    const out = [];
    for (const o of this.objects) {
      if (!this.visible(o)) continue;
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
    const opts = this.options().filter(o => o.ok && o.def.need && o.def.need[need] > 0 && o.id !== 'work' && o.id !== 'party' && o.id !== 'talk' && o.id !== 'gift');
    if (!opts.length) return null;
    if (need === 'energy') {
      const want = s.needs.energy < 45 || this.hour >= 21 || this.hour < 5 ? 'sleep' : 'nap';
      const bed = opts.filter(o => o.id === want);
      if (bed.length) return this.best(bed, o => -this.distance(o));
    }
    return this.best(opts, o => {
      let gain = Math.min(o.def.need[need], 100 - s.needs[need]);
      if (o.def.take) gain *= s.inv[Object.keys(o.def.take)[0]] > this.reserved(Object.keys(o.def.take)[0]) ? 0.9 : 0.2;
      if (o.def.cost) gain *= s.money < 25 ? 0.6 : 0.95;
      return gain / (o.def.mins * 0.5 + this.distance(o) * 3 + 20);
    });
  }

  planAction(ids, depth) {
    const all = this.options().filter(o => ids.includes(o.id));
    const ready = all.filter(o => o.ok);
    if (ready.length) return this.best(ready, o => -this.distance(o) - ids.indexOf(o.id) * 100);
    if (depth > 4) return null;
    for (const id of ids) {
      const a = ACTIONS[id];
      if (!a) continue;
      for (const [item, n] of Object.entries(a.take || {})) {
        if (this.s.inv[item] < n) {
          const p = this.planItem(item, depth + 1);
          if (p) return p;
        }
      }
      if (a.skill) {
        for (const [sk, lv] of Object.entries(a.skill)) {
          if (this.level(sk) < lv) return this.planSkill(sk, depth + 1);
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
      case 'meal': return this.planAction(this.s.map === 'harbor' ? ['grill'] : ['dish'], depth);
      case 'veg': return this.planAction(['harvest'], depth) || this.planAction(['water'], depth) || this.planAction(['plant'], depth);
      default: return null;
    }
  }

  planSkill(skill, depth) {
    const ids = {
      cooking: this.s.map === 'harbor' ? ['grill', 'cook', 'grilleat'] : ['cook', 'soup'],
      charm: ['mirror', 'read'],
      handy: ['chop', 'carve'],
      fishing: ['fish'],
      gardening: ['harvest', 'water', 'plant']
    }[skill];
    // Grill or cook, whichever is possible without a detour.
    const ready = this.options().filter(o => o.ok && ids.includes(o.id));
    if (ready.length) return this.best(ready, o => (o.def.xp && o.def.xp[skill] || 0) / (o.def.mins + this.distance(o)) - (o.def.cost || 0) * 0.02);
    return this.planAction(ids, depth);
  }

  planMoney(depth) {
    const s = this.s;
    const sellable = ['sellfish', 'sellveg', 'sellwood'].filter(id => {
      const item = Object.keys(ACTIONS[id].sell)[0];
      return s.inv[item] - this.reserved(item) >= 2;
    });
    const ready = this.options().filter(o => o.ok && (sellable.includes(o.id) || ['work', 'shift', 'freelance'].includes(o.id)));
    if (ready.length) {
      return this.best(ready, o => {
        const value = o.def.pay || Object.entries(o.def.sell).reduce((a, [i, p]) => a + Math.max(0, s.inv[i] - this.reserved(i)) * p, 0);
        return value / (o.def.mins + this.distance(o) * 3 + 30);
      });
    }
    if (depth > 4) return null;
    if (s.map === 'harbor') return this.planAction(['fish'], depth + 1) || this.planAction(['shells'], depth + 1);
    if (s.map === 'pine') return this.planAction(['chop'], depth + 1);
    return this.planAction(['freelance'], depth + 1);
  }

  suggestObjective(i) {
    const st = this.step;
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
          if (this.s.inv[item] < n) return this.planItem(item, 0);
        }
        return this.npcHere() ? { target: ob.npc, action: 'talk' } : null;
      }
      case 'friend': {
        if (!this.npcHere()) return null;
        const times = this.s.chats[ob.npc + ':' + this.day] || 0;
        if (this.s.money > 45 && times >= 2) return { target: ob.npc, action: 'gift' };
        return { target: ob.npc, action: times % 2 ? 'joke' : 'chat' };
      }
      case 'skill': return this.planSkill(ob.skill, 0);
      case 'have': return this.planItem(ob.item, 0);
      case 'flag': return this.planAction([ob.action], 0);
      case 'earn': {
        if (this.s.map === 'harbor') {
          if (this.s.inv.fish >= 2) return this.planAction(['sellfish'], 0);
          return this.planAction(['fish'], 0);
        }
        return this.planMoney(0);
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
