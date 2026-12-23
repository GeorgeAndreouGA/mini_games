// The rules of the cove, with no drawing and no browser: the save, shopping,
// friendships, tasks, stamps, walking and where the neighbours are. The build
// check runs it under Node.
import {
  W, H, SPECIES, PALS, CLOTHES, FURNITURE, WALLS, FLOORS, TREATS,
  PLACES, PLACE_IDS, NEIGHBOURS, TASKS, STAMPS
} from './data.js';

const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
export const CLOTHES_BY = byId(CLOTHES);
export const FURN_BY = byId(FURNITURE);
export const WALL_BY = byId(WALLS);
export const FLOOR_BY = byId(FLOORS);
export const TREAT_BY = byId(TREATS);
export const NPC_BY = byId(NEIGHBOURS);
const TASK_BY = byId(TASKS);

export const SLOTS = ['hat', 'face', 'neck', 'body', 'back'];
export const MAX_PLACED = 40;
export const SNOWMAN_GOAL = 30;

const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const int = (v, lo = 0, hi = 1e7) => (Number.isFinite(v) ? clamp(Math.floor(v), lo, hi) : lo);

/* ── Seeded randomness ───────────────────────────────────────────────── */
export function hashStr(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dayKey(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return date.getFullYear() + '-' + p(date.getMonth() + 1) + '-' + p(date.getDate());
}

/* ── The save ────────────────────────────────────────────────────────── */
export function newState({ name, species = 'fox', fur = 0, neck = 'neck_red' } = {}) {
  return {
    v: 1,
    name: String(name || 'Friend'),
    species: has(SPECIES, species) ? species : 'fox',
    fur: int(fur, 0, 3),
    coins: 80,
    earned: 0,
    owned: { neck_red: 1, [neck]: 1 },
    wear: { hat: '', face: '', neck: has(CLOTHES_BY, neck) ? neck : 'neck_red', body: '', back: '' },
    furn: { rug_round: 1, stool: 1, lamp: 1 },
    placed: [['rug_round', 800, 720], ['stool', 660, 700], ['lamp', 960, 660]],
    wall: 'wall_pine', floor: 'floor_plank',
    walls: { wall_pine: 1 }, floors: { floor_plank: 1 },
    pal: '', pals: {},
    treats: { cocoa: 1, bun: 1 },
    friends: {},
    stamps: {},
    visited: { square: 1 },
    quest: null,
    stats: { chats: 0, hits: 0, parcels: 0, favours: 0, gifts: 0, tossBest: 0, skateBest: 0, chimeBest: 0, loopBest: 0, snowmen: 0 },
    tasks: { day: '', list: [], sweeps: 0 }
  };
}

// Anything read back from storage is rebuilt field by field.
export function sanitize(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || typeof raw.name !== 'string') return null;
  const s = newState({ name: raw.name.slice(0, 16), species: raw.species, fur: raw.fur });
  s.coins = int(raw.coins);
  s.earned = int(raw.earned);
  const flags = (src, table, into) => {
    if (src && typeof src === 'object') for (const k of Object.keys(src)) if (has(table, k)) into[k] = 1;
  };
  flags(raw.owned, CLOTHES_BY, s.owned);
  flags(raw.walls, WALL_BY, s.walls);
  flags(raw.floors, FLOOR_BY, s.floors);
  flags(raw.pals, PALS, s.pals);
  flags(raw.visited, PLACES, s.visited);
  if (raw.wear && typeof raw.wear === 'object') {
    for (const slot of SLOTS) {
      const id = raw.wear[slot];
      s.wear[slot] = has(CLOTHES_BY, id) && CLOTHES_BY[id].slot === slot && s.owned[id] ? id : '';
    }
  }
  if (has(WALL_BY, raw.wall) && s.walls[raw.wall]) s.wall = raw.wall;
  if (has(FLOOR_BY, raw.floor) && s.floors[raw.floor]) s.floor = raw.floor;
  if (has(PALS, raw.pal) && s.pals[raw.pal]) s.pal = raw.pal;
  const counts = (src, table) => {
    const out = {};
    if (src && typeof src === 'object') for (const k of Object.keys(src)) if (has(table, k)) out[k] = int(src[k], 0, 99);
    return out;
  };
  s.furn = counts(raw.furn, FURN_BY);
  s.treats = counts(raw.treats, TREAT_BY);
  s.placed = cleanPlaced(raw.placed, s.furn);
  if (raw.friends && typeof raw.friends === 'object') {
    for (const id of Object.keys(raw.friends)) {
      const f = raw.friends[id];
      if (!has(NPC_BY, id) || !f || typeof f !== 'object') continue;
      s.friends[id] = { p: int(f.p, 0, 100), chat: String(f.chat || ''), gift: String(f.gift || ''), favour: String(f.favour || ''), reward: f.reward ? 1 : 0 };
    }
  }
  if (raw.stamps && typeof raw.stamps === 'object') {
    for (const st of STAMPS) if (raw.stamps[st.id]) s.stamps[st.id] = 1;
  }
  if (raw.stats && typeof raw.stats === 'object') {
    for (const k of Object.keys(s.stats)) s.stats[k] = int(raw.stats[k]);
  }
  const t = raw.tasks;
  if (t && typeof t === 'object' && Array.isArray(t.list)) {
    s.tasks = {
      day: String(t.day || ''),
      sweeps: int(t.sweeps),
      list: t.list.filter((x) => x && has(TASK_BY, x.id)).slice(0, 3)
        .map((x) => ({ id: x.id, n: int(x.n, 0, 10000), done: x.done ? 1 : 0 }))
    };
  }
  s.quest = cleanQuest(raw.quest);
  return s;
}

// Furniture layouts also arrive from other players, so they are checked the same way.
export function cleanPlaced(list, owned) {
  const out = [];
  const used = {};
  if (!Array.isArray(list)) return out;
  for (const item of list) {
    if (out.length >= MAX_PLACED || !Array.isArray(item)) continue;
    const [id, x, y] = item;
    if (!has(FURN_BY, id) || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    used[id] = (used[id] || 0) + 1;
    if (owned && used[id] > (owned[id] || 0)) continue;
    const at = fitSpot(id, x, y);
    out.push([id, at.x, at.y]);
  }
  return out;
}

function cleanQuest(q) {
  if (!q || typeof q !== 'object' || !has(NPC_BY, q.npc)) return null;
  const out = { npc: q.npc, type: q.type, day: String(q.day || '') };
  if (q.type === 'treat' && has(TREAT_BY, q.treat)) out.treat = q.treat;
  else if (q.type === 'score' && ['toss', 'skate', 'chime'].includes(q.game)) { out.game = q.game; out.goal = int(q.goal, 1, 1000); out.met = q.met ? 1 : 0; }
  else if (q.type === 'mitten' && has(PLACES, q.place)) { out.place = q.place; out.x = int(q.x, 0, W); out.y = int(q.y, 0, H); out.met = q.met ? 1 : 0; }
  else return null;
  return out;
}

/* ── Money and things ────────────────────────────────────────────────── */
export function addCoins(s, n) {
  const gain = int(n, 0, 5000);
  s.coins += gain;
  s.earned += gain;
  return gain;
}

function pay(s, price) {
  if (s.coins < price) return false;
  s.coins -= price;
  return true;
}
const no = (why) => ({ ok: false, why });

export function buyClothes(s, id) {
  const item = CLOTHES_BY[id];
  if (!item || item.gift) return no('Not for sale');
  if (s.owned[id]) return no('Already yours');
  if (!pay(s, item.price)) return no('Not enough coins');
  s.owned[id] = 1;
  s.wear[item.slot] = id;
  return { ok: true };
}

export function toggleWear(s, id) {
  const item = CLOTHES_BY[id];
  if (!item || !s.owned[id]) return false;
  s.wear[item.slot] = s.wear[item.slot] === id ? '' : id;
  return true;
}

export function buyFurniture(s, id) {
  const item = FURN_BY[id];
  if (!item) return no('Not for sale');
  if ((s.furn[id] || 0) >= 8) return no('You have plenty');
  if (!pay(s, item.price)) return no('Not enough coins');
  s.furn[id] = (s.furn[id] || 0) + 1;
  return { ok: true };
}

export const spare = (s, id) => (s.furn[id] || 0) - s.placed.filter((p) => p[0] === id).length;

export function fitSpot(id, x, y) {
  const item = FURN_BY[id];
  const half = item.w / 2;
  return {
    x: Math.round(clamp(x, 40 + half, W - 40 - half)),
    y: Math.round(item.zone === 'wall' ? clamp(y, 90 + item.h, 500) : clamp(y, 560, 850))
  };
}

export function place(s, id, x, y) {
  if (!FURN_BY[id] || spare(s, id) < 1) return no('None left to set down');
  if (s.placed.length >= MAX_PLACED) return no('The cabin is full');
  const at = fitSpot(id, x, y);
  s.placed.push([id, at.x, at.y]);
  return { ok: true };
}

export function pickUp(s, index) {
  if (index < 0 || index >= s.placed.length) return false;
  s.placed.splice(index, 1);
  return true;
}

export function buySurface(s, id) {
  const wall = has(WALL_BY, id);
  const item = wall ? WALL_BY[id] : FLOOR_BY[id];
  if (!item) return no('Not for sale');
  const owned = wall ? s.walls : s.floors;
  if (!owned[id]) {
    if (!pay(s, item.price)) return no('Not enough coins');
    owned[id] = 1;
  }
  s[wall ? 'wall' : 'floor'] = id;
  return { ok: true };
}

export function adoptPal(s, id) {
  if (!has(PALS, id)) return no('Who?');
  if (!s.pals[id]) {
    if (!pay(s, PALS[id].price)) return no('Not enough coins');
    s.pals[id] = 1;
  }
  s.pal = s.pal === id ? '' : id;
  return { ok: true };
}

export function buyTreat(s, id) {
  const item = TREAT_BY[id];
  if (!item) return no('Not on the menu');
  if ((s.treats[id] || 0) >= 20) return no('Your bag is full of those');
  if (!pay(s, item.price)) return no('Not enough coins');
  s.treats[id] = (s.treats[id] || 0) + 1;
  return { ok: true };
}

export function useTreat(s, id) {
  if (!TREAT_BY[id] || !s.treats[id]) return false;
  s.treats[id] -= 1;
  return true;
}

export function receiveTreat(s, id) {
  if (!has(TREAT_BY, id) || (s.treats[id] || 0) >= 20) return false;
  s.treats[id] = (s.treats[id] || 0) + 1;
  return true;
}

/* ── Friendship ──────────────────────────────────────────────────────── */
export const hearts = (s, npc) => Math.min(5, Math.floor(((s.friends[npc] && s.friends[npc].p) || 0) / 20));

function friend(s, npc) {
  return s.friends[npc] || (s.friends[npc] = { p: 0, chat: '', gift: '', favour: '', reward: 0 });
}

// Adds friendship and reports a new heart, plus the keepsake that comes at three.
export function warm(s, npc, points) {
  const before = hearts(s, npc);
  const f = friend(s, npc);
  f.p = Math.min(100, f.p + points);
  const after = hearts(s, npc);
  const out = { levelUp: after > before ? after : 0, gift: '' };
  const present = NPC_BY[npc].gift;
  if (after >= 3 && present && !f.reward && !s.owned[present]) {
    f.reward = 1;
    s.owned[present] = 1;
    out.gift = present;
  }
  return out;
}

export function chatWith(s, npc, joy = 1, day = dayKey()) {
  const f = friend(s, npc);
  const first = f.chat !== day;
  if (first) {
    f.chat = day;
    s.stats.chats += 1;
  }
  return { first, ...warm(s, npc, first ? 6 + 4 * joy : joy > 1 ? 2 : 1) };
}

export function giveTreat(s, npc, treat, day = dayKey()) {
  if (friend(s, npc).gift === day) return no('They have had a treat today');
  if (!useTreat(s, treat)) return no('You have none of those');
  friend(s, npc).gift = day;
  s.stats.gifts += 1;
  const loved = NPC_BY[npc].fav === treat;
  return { ok: true, loved, ...warm(s, npc, loved ? 16 : 10) };
}

/* ── Favours: one at a time, one a day from each neighbour ───────────── */
export function favourFor(npc, day = dayKey()) {
  const r = rng(hashStr(npc + day));
  const kind = r();
  if (kind < 0.34) {
    const treat = TREATS[Math.floor(r() * TREATS.length)].id;
    return { npc, type: 'treat', treat, day };
  }
  if (kind < 0.67) {
    const game = ['toss', 'skate', 'chime'][Math.floor(r() * 3)];
    const goal = game === 'toss' ? 100 + Math.floor(r() * 4) * 20 : game === 'skate' ? 80 + Math.floor(r() * 4) * 15 : 4 + Math.floor(r() * 3);
    return { npc, type: 'score', game, goal, day, met: 0 };
  }
  const outdoors = PLACE_IDS.filter((id) => PLACES[id].kind === 'out');
  const where = outdoors[Math.floor(r() * outdoors.length)];
  const at = randomSpot(where, r);
  return { npc, type: 'mitten', place: where, x: at.x, y: at.y, day, met: 0 };
}

export function canAskFavour(s, npc, day = dayKey()) {
  return !s.quest && friend(s, npc).favour !== day;
}

export function favourReady(s) {
  const q = s.quest;
  if (!q) return false;
  return q.type === 'treat' ? !!s.treats[q.treat] : !!q.met;
}

export function finishFavour(s) {
  if (!favourReady(s)) return null;
  const q = s.quest;
  if (q.type === 'treat') useTreat(s, q.treat);
  s.quest = null;
  friend(s, q.npc).favour = dayKey();
  s.stats.favours += 1;
  const coins = addCoins(s, q.type === 'treat' ? 45 : 60);
  return { coins, npc: q.npc, ...warm(s, q.npc, 14) };
}

// A finished game may satisfy a score favour.
export function favourScore(s, game, score) {
  const q = s.quest;
  if (!q || q.type !== 'score' || q.game !== game || q.met || score < q.goal) return false;
  q.met = 1;
  return true;
}

/* ── Daily tasks ─────────────────────────────────────────────────────── */
export function ensureTasks(s, day = dayKey()) {
  if (s.tasks.day === day && s.tasks.list.length === 3) return false;
  const r = rng(hashStr('tasks' + day));
  const pool = TASKS.map((t) => t.id);
  const list = [];
  while (list.length < 3) list.push({ id: pool.splice(Math.floor(r() * pool.length), 1)[0], n: 0, done: 0 });
  s.tasks = { day, list, sweeps: s.tasks.sweeps || 0 };
  return true;
}

// Returns the tasks this completed; their coins are already added.
export function progress(s, id, amount = 1) {
  const finished = [];
  for (const task of s.tasks.list) {
    const def = TASK_BY[task.id];
    if (task.id !== id || task.done) continue;
    task.n = def.best ? Math.max(task.n, amount) : task.n + amount;
    if (task.n >= def.goal) {
      task.n = def.goal;
      task.done = 1;
      addCoins(s, def.reward);
      finished.push(def);
      if (s.tasks.list.every((t) => t.done)) s.tasks.sweeps += 1;
    }
  }
  return finished;
}

/* ── Stamps ──────────────────────────────────────────────────────────── */
const STAMP_RULES = {
  hello: (s) => s.stats.chats >= 1,
  everyone: (s) => NEIGHBOURS.every((n) => s.friends[n.id] && s.friends[n.id].chat),
  bestie: (s) => NEIGHBOURS.some((n) => hearts(s, n.id) >= 5),
  explorer: (s) => PLACE_IDS.every((id) => s.visited[id]),
  arm: (s) => s.stats.tossBest >= 200,
  loop: (s) => s.stats.loopBest >= 5,
  maestro: (s) => s.stats.chimeBest >= 8,
  postie: (s) => s.stats.parcels >= 10,
  dressed: (s) => !!(s.wear.hat && s.wear.face && s.wear.body),
  closet: (s) => Object.keys(s.owned).length >= 10,
  homey: (s) => s.placed.length >= 8,
  pal: (s) => Object.keys(s.pals).length >= 1,
  stars: (s) => !!s.stamps.stars,
  fight: (s) => s.stats.hits >= 15,
  rich: (s) => s.earned >= 1000,
  helper: (s) => s.stats.favours >= 5,
  daily: (s) => s.tasks.sweeps >= 1,
  kind: (s) => s.stats.gifts >= 5
};

export function newStamps(s) {
  const got = [];
  for (const stamp of STAMPS) {
    if (!s.stamps[stamp.id] && STAMP_RULES[stamp.id](s)) {
      s.stamps[stamp.id] = 1;
      got.push(stamp);
    }
  }
  return got;
}

/* ── Walking ─────────────────────────────────────────────────────────── */
export function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function walkable(placeId, x, y, extra) {
  const p = PLACES[placeId];
  if (!inPoly(x, y, p.walk)) return false;
  const hit = (b) => (b.length === 3
    ? (x - b[0]) ** 2 + ((y - b[1]) * 1.6) ** 2 < b[2] ** 2
    : x >= b[0] && x <= b[0] + b[2] && y >= b[1] && y <= b[1] + b[3]);
  return !p.block.some(hit) && !(extra && extra.some(hit));
}

// The floor taken up by cabin furniture.
export function furnitureBlocks(placed) {
  const out = [];
  for (const [id, x, y] of placed) {
    const item = FURN_BY[id];
    if (item.zone === 'floor' && !item.flat) out.push([x - item.w / 2, y - Math.min(34, item.h * 0.6), item.w, Math.min(34, item.h * 0.6)]);
  }
  return out;
}

export const CELL = 20;
const COLS = W / CELL;
const ROWS = H / CELL;

export function buildGrid(placeId, extra) {
  const grid = new Uint8Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) grid[r * COLS + c] = walkable(placeId, c * CELL + CELL / 2, r * CELL + CELL / 2, extra) ? 1 : 0;
  }
  return grid;
}

const open = (grid, c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && grid[r * COLS + c] === 1;
const cellOf = (v, max) => clamp(Math.floor(v / CELL), 0, max - 1);

export function nearestOpen(grid, x, y) {
  const c0 = cellOf(x, COLS);
  const r0 = cellOf(y, ROWS);
  if (open(grid, c0, r0)) return { x, y };
  let best = null;
  let bestD = Infinity;
  for (let ring = 1; ring < COLS && (!best || ring * CELL < bestD); ring++) {
    for (let c = c0 - ring; c <= c0 + ring; c++) {
      for (let r = r0 - ring; r <= r0 + ring; r++) {
        if (Math.max(Math.abs(c - c0), Math.abs(r - r0)) !== ring || !open(grid, c, r)) continue;
        const px = c * CELL + CELL / 2;
        const py = r * CELL + CELL / 2;
        const d = Math.hypot(px - x, py - y);
        if (d < bestD) { bestD = d; best = { x: px, y: py }; }
      }
    }
  }
  return best || { x, y };
}

export function clearLine(grid, a, b) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (CELL / 3));
  for (let i = 1; i <= steps; i++) {
    const x = a.x + ((b.x - a.x) * i) / steps;
    const y = a.y + ((b.y - a.y) * i) / steps;
    if (!open(grid, cellOf(x, COLS), cellOf(y, ROWS))) return false;
  }
  return true;
}

// A* over the grid, then straightened. Returns points to walk to, ending at the target.
export function findPath(grid, from, to) {
  const start = nearestOpen(grid, from.x, from.y);
  const goal = nearestOpen(grid, to.x, to.y);
  if (clearLine(grid, start, goal)) return [goal];
  const sc = cellOf(start.x, COLS), sr = cellOf(start.y, ROWS);
  const gc = cellOf(goal.x, COLS), gr = cellOf(goal.y, ROWS);
  const size = COLS * ROWS;
  const cost = new Float64Array(size).fill(Infinity);
  const from_ = new Int32Array(size).fill(-1);
  const done = new Uint8Array(size);
  const heap = [];
  const push = (n, f) => {
    heap.push([f, n]);
    let i = heap.length - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up][0] <= heap[i][0]) break;
      [heap[up], heap[i]] = [heap[i], heap[up]];
      i = up;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        let k = i * 2 + 1;
        if (k >= heap.length) break;
        if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++;
        if (heap[i][0] <= heap[k][0]) break;
        [heap[k], heap[i]] = [heap[i], heap[k]];
        i = k;
      }
    }
    return top[1];
  };
  const first = sr * COLS + sc;
  const last = gr * COLS + gc;
  cost[first] = 0;
  push(first, 0);
  while (heap.length) {
    const n = pop();
    if (n === last) break;
    if (done[n]) continue;
    done[n] = 1;
    const c = n % COLS;
    const r = (n - c) / COLS;
    for (let dc = -1; dc <= 1; dc++) {
      for (let dr = -1; dr <= 1; dr++) {
        if ((!dc && !dr) || !open(grid, c + dc, r + dr)) continue;
        if (dc && dr && (!open(grid, c + dc, r) || !open(grid, c, r + dr))) continue;
        const next = (r + dr) * COLS + c + dc;
        const g = cost[n] + (dc && dr ? 1.414 : 1);
        if (g >= cost[next]) continue;
        cost[next] = g;
        from_[next] = n;
        push(next, g + Math.hypot(c + dc - gc, r + dr - gr));
      }
    }
  }
  if (from_[last] < 0) return [];
  const cells = [];
  for (let n = last; n !== first && n >= 0; n = from_[n]) cells.push({ x: (n % COLS) * CELL + CELL / 2, y: Math.floor(n / COLS) * CELL + CELL / 2 });
  cells.reverse();
  cells[cells.length - 1] = goal;
  const path = [];
  let at = start;
  let i = 0;
  while (i < cells.length) {
    let far = i;
    while (far + 1 < cells.length && clearLine(grid, at, cells[far + 1])) far++;
    at = cells[far];
    path.push(at);
    i = far + 1;
  }
  return path;
}

export function randomSpot(placeId, r, extra) {
  const poly = PLACES[placeId].walk;
  const ys = poly.map((p) => p[1]);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  for (let i = 0; i < 80; i++) {
    const x = Math.round(120 + r() * (W - 240));
    const y = Math.round(top + 30 + r() * (bottom - top - 60));
    if (walkable(placeId, x, y, extra) && walkable(placeId, x - 30, y, extra) && walkable(placeId, x + 30, y, extra)) return { x, y };
  }
  const [x, y] = PLACES[placeId].spawn;
  return { x, y };
}

/* ── Where the neighbours are ────────────────────────────────────────── */
// Worked out from the clock alone, so every player sees the same neighbour in
// the same spot without the server knowing anything about them.
const VISIT = 100;       // seconds in one place
const LEG = 9;           // seconds per stroll
const PACE = 105;
const grids = {};
const legs = new Map();
export const staticGrid = (placeId) => grids[placeId] || (grids[placeId] = buildGrid(placeId));

const stop = (npc, visit, leg, placeId) => randomSpot(placeId, rng(hashStr(npc + ':' + visit + ':' + leg)));

export function npcPose(id, seconds) {
  const npc = NPC_BY[id];
  if (npc.keeper) return { place: npc.places[0], x: npc.at[0], y: npc.at[1], moving: false, facing: 1 };
  const t = seconds + (hashStr(id) % VISIT);
  const visit = Math.floor(t / VISIT);
  const placeId = npc.places[Math.floor(rng(hashStr(id + '@' + visit))() * npc.places.length)];
  const into = t - visit * VISIT;
  const leg = Math.floor(into / LEG);
  const key = id + ':' + visit + ':' + leg;
  let plan = legs.get(key);
  if (!plan) {
    const a = stop(id, visit, leg - 1, placeId);
    const b = stop(id, visit, leg, placeId);
    plan = { a, path: findPath(staticGrid(placeId), a, b) };
    if (legs.size > 200) legs.clear();
    legs.set(key, plan);
  }
  let walk = (into - leg * LEG) * PACE;
  let from = plan.a;
  for (const to of plan.path) {
    const d = Math.hypot(to.x - from.x, to.y - from.y);
    if (walk < d) {
      const k = d ? walk / d : 1;
      return { place: placeId, x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, moving: true, facing: to.x < from.x ? -1 : 1 };
    }
    walk -= d;
    from = to;
  }
  return { place: placeId, x: from.x, y: from.y, moving: false, facing: hashStr(key) & 1 ? 1 : -1 };
}

/* ── Loop Skate geometry ─────────────────────────────────────────────── */
function cross(p, q, a, b) {
  const d = (q.x - p.x) * (b.y - a.y) - (q.y - p.y) * (b.x - a.x);
  if (Math.abs(d) < 1e-9) return null;
  const t = ((a.x - p.x) * (b.y - a.y) - (a.y - p.y) * (b.x - a.x)) / d;
  const u = ((a.x - p.x) * (q.y - p.y) - (a.y - p.y) * (q.x - p.x)) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) } : null;
}

// If the newest stretch of the trail crosses an older one, returns the closed loop.
export function findLoop(trail) {
  const n = trail.length;
  if (n < 6) return null;
  const a = trail[n - 2];
  const b = trail[n - 1];
  for (let i = n - 5; i >= 0; i--) {
    const hit = cross(a, b, trail[i], trail[i + 1]);
    if (hit) return [hit, ...trail.slice(i + 1, n - 1)].map((p) => [p.x, p.y]);
  }
  return null;
}

export const loopScore = (caught) => caught * caught * 5 + caught * 5;
