// Screens, camera, rendering loop, input and the HUD.
import { ACTIONS, ITEMS, MAPS, MAP_BY_ID, NEEDS, NEED_INFO, SKILLS, SOCIAL, TRAITS, TYPES } from './porch-data.js';
import { Sim, newState, clock12, levelOf } from './porch-sim.js';
import * as Art from './porch-art.js';

const $ = id => document.getElementById(id);
const SLUG = 'porchlight';
const KEY = { save: 'porch:save', stars: 'porch:stars', hero: 'porch:hero' };

const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (_) { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
const drop = k => { try { localStorage.removeItem(k); } catch (_) {} };
const sound = (name) => window.porchSound && window.porchSound.play(name);
const reducedMotion = () => window._porchNoMotion || document.body.classList.contains('force-reduced-motion');

const canvas = $('view');
const ctx = canvas.getContext('2d');
const stage = $('stage');

let sim = null;
let speed = 1;
let resumeSpeed = 1;
let anim = 0;            // animation clock in seconds (stops while paused)
let screen = 'title';
const view = { w: 0, h: 0, dpr: 1, zoom: 1, x: 0, y: 0, pan: null, panUntil: 0, snap: true };
let floorCache = null;
let scenery = null;      // sorted static drawables
let dialog = [];
let afterDialog = null;
let menu = null;         // { target }
let highlight = null;    // { target, until }
let keyPick = null;
let hover = null;
let floats = [];
let confetti = [];
let saveTimer = 0;
let hudTimer = 0;
let lastQueueSig = '';
let lastQuestSig = '';

/* ── sizing and camera ─────────────────────────────────────────────── */
function resize() {
  const r = stage.getBoundingClientRect();
  view.w = Math.max(200, Math.round(r.width) - 0);
  view.h = Math.max(200, Math.round(r.height) - 0);
  view.dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(view.w * view.dpr);
  canvas.height = Math.round(view.h * view.dpr);
  view.snap = true;
  floorCache = null;
}

function bounds() {
  const m = sim.map;
  const x0 = -m.h * Art.TW - 6, x1 = m.w * Art.TW + 6;
  const y0 = -96, y1 = (m.w + m.h) * Art.TH + 24;
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

function updateCamera(dt) {
  const b = bounds();
  const fit = Math.min(view.w / b.w, view.h / b.h);
  // Never shrink below a size where people and furniture stay tappable.
  const min = view.w < 640 ? 0.82 : 0.95;
  view.zoom = Math.min(1.9, Math.max(fit, min));
  const vw = view.w / view.zoom, vh = view.h / view.zoom;
  const h = sim.s.hero;
  let [tx, ty] = Art.iso(h.x + 0.5, h.y + 0.5, 20);
  if (highlight && highlight.until > anim) {
    const p = targetPoint(highlight.target);
    if (p) { tx = p[0]; ty = p[1]; }
  }
  tx = vw >= b.w ? (b.x0 + b.x1) / 2 : Math.max(b.x0 + vw / 2, Math.min(b.x1 - vw / 2, tx));
  ty = vh >= b.h ? (b.y0 + b.y1) / 2 : Math.max(b.y0 + vh / 2, Math.min(b.y1 - vh / 2, ty));
  if (view.pan) {
    if (!view.pan.active && anim > view.panUntil) view.pan = null;
    else { tx = view.pan.x; ty = view.pan.y; }
  }
  const k = view.snap || view.pan || reducedMotion() ? 1 : Math.min(1, dt * 4);
  view.x += (tx - view.x) * k;
  view.y += (ty - view.y) * k;
  view.snap = false;
}

const toScreen = (wx, wy) => [(wx - view.x) * view.zoom + view.w / 2, (wy - view.y) * view.zoom + view.h / 2];
const toWorld = (px, py) => [(px - view.w / 2) / view.zoom + view.x, (py - view.h / 2) / view.zoom + view.y];

/* ── scene preparation ─────────────────────────────────────────────── */
function wallSegments(map) {
  const out = [];
  for (const [dir, x, y, len, kind] of map.walls) {
    for (let k = 0; k < len; k++) {
      const sx = dir === 'h' ? x + k : x, sy = dir === 'h' ? y : y + k;
      const win = kind === 'back' && (dir === 'h' ? sx % 3 === 2 : sy % 3 === 2);
      out.push({ wall: true, dir, x: sx, y: sy, kind, win });
    }
  }
  return out;
}

function sortItem(o) {
  if (o.wall) {
    const h = o.kind === 'back' ? 62 : o.kind === 'mid' ? 24 : 9;
    return o.dir === 'h'
      ? { ref: o, x0: o.x, x1: o.x + 1, y0: o.y - 0.07, y1: o.y + 0.07, h }
      : { ref: o, x0: o.x - 0.07, x1: o.x + 0.07, y0: o.y, y1: o.y + 1, h };
  }
  return { ref: o, x0: o.x + 0.08, x1: o.x + o.w - 0.08, y0: o.y + 0.08, y1: o.y + o.d - 0.08, h: o.def.h };
}

function buildScenery() {
  const items = wallSegments(sim.map).map(sortItem);
  const flats = [];
  for (const o of sim.objects) {
    if (!sim.visible(o)) continue;
    if (o.def.flat) flats.push(o);
    else items.push(sortItem(o));
  }
  items.forEach(screenBox);
  scenery = { flats, items, sig: scenerySig() };
}

const scenerySig = () => Object.keys(sim.s.removed).length + ':' + (sim.s.flags.record ? 1 : 0) + (sim.s.flags.shack ? 1 : 0);

function screenBox(it) {
  it.sx0 = (it.x0 - it.y1) * Art.TW - 14;
  it.sx1 = (it.x1 - it.y0) * Art.TW + 14;
  it.sy0 = (it.x0 + it.y0) * Art.TH - it.h - 14;
  it.sy1 = (it.x1 + it.y1) * Art.TH + 4;
}

function behind(a, b) {
  if (a.x1 <= b.x0 + 0.001 && !(b.y1 <= a.y0 + 0.001)) return true;
  return a.y1 <= b.y0 + 0.001 && !(b.x1 <= a.x0 + 0.001);
}

/* Painter's order for boxes on an isometric floor. */
function paintOrder(items) {
  const n = items.length;
  const edges = items.map(() => []);
  const count = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const a = items[i];
    for (let j = i + 1; j < n; j++) {
      const b = items[j];
      if (a.sx1 < b.sx0 || b.sx1 < a.sx0 || a.sy1 < b.sy0 || b.sy1 < a.sy0) continue;
      if (behind(a, b)) { edges[i].push(j); count[j]++; }
      else if (behind(b, a)) { edges[j].push(i); count[i]++; }
    }
  }
  const depth = it => it.x0 + it.x1 + it.y0 + it.y1;
  const ready = [];
  for (let i = 0; i < n; i++) if (!count[i]) ready.push(i);
  const done = new Array(n).fill(false);
  const out = [];
  while (out.length < n) {
    if (!ready.length) {
      // Break a cycle by taking the farthest remaining piece.
      let pick = -1;
      for (let i = 0; i < n; i++) if (!done[i] && (pick < 0 || depth(items[i]) < depth(items[pick]))) pick = i;
      ready.push(pick);
    }
    let best = 0;
    for (let k = 1; k < ready.length; k++) if (depth(items[ready[k]]) < depth(items[ready[best]])) best = k;
    const i = ready.splice(best, 1)[0];
    if (done[i]) continue;
    done[i] = true;
    out.push(items[i]);
    for (const j of edges[i]) if (--count[j] === 0 && !done[j]) ready.push(j);
  }
  return out;
}

function renderFloor() {
  const b = bounds();
  const scale = view.zoom * view.dpr;
  const c = document.createElement('canvas');
  c.width = Math.ceil(b.w * scale);
  c.height = Math.ceil(b.h * scale);
  const g = c.getContext('2d');
  g.setTransform(scale, 0, 0, scale, -b.x0 * scale, -b.y0 * scale);
  Art.drawFloor(g, sim.map, sim.floor);
  floorCache = { canvas: c, b, scale };
}

/* ── drawing ───────────────────────────────────────────────────────── */
const darkness = () => {
  const h = sim.hour;
  if (h >= 7 && h < 18) return 0;
  if (h >= 18 && h < 21) return (h - 18) / 3;
  if (h >= 5 && h < 7) return (7 - h) / 2;
  return 1;
};

function objectView(o, night) {
  const s = sim.s, c = s.cur;
  const inUse = !!(c && c.phase === 'act' && (c.target === o.id || c.use === o.id));
  const v = { t: anim, night, map: sim.map, flags: s.flags, inUse, party: s.party && !!(c && c.use === o.id) };
  if (o.type === 'plot') {
    v.stage = sim.plotStage(o.id);
    v.watered = !!(s.plots[o.id] && s.plots[o.id].watered);
    v.grown = s.plots[o.id] ? 1 - Math.min(1, sim.growLeft(o.id) / (16 * 60)) : 0;
  }
  if (o.type === 'post') v.lit = !!s.flags['lit:' + o.id];
  if (o.type === 'fireplace') v.lit = !!s.stats.warm || inUse;
  if (o.type === 'mailbox') v.used = s.daily['mail:' + o.id] === sim.day;
  return v;
}

/* Where the hero is while sitting, lying or washing inside an object. */
function seated() {
  const c = sim.s.cur;
  if (!c || c.phase !== 'act') return null;
  if (c.action === 'faint') return { pose: 'lie', o: null };
  if (!c.action || sim.npc(c.target)) return null;
  const o = sim.byId.get(c.use);
  const a = ACTIONS[c.action];
  if (!o || !o.def.seat || a.party) return null;
  return { o, pose: a.pose === 'lie' ? 'lie' : (o.type === 'shower' ? 'work' : 'sit') };
}

function heroPose() {
  const c = sim.s.cur;
  if (!c) return 'idle';
  if (c.phase === 'walk') return c.path && c.path.length ? 'walk' : 'idle';
  if (c.action === 'faint') return 'lie';
  if (sim.npc(c.target)) return 'talk';
  return ACTIONS[c.action].pose || 'work';
}

function drawHero(x, y, z, pose) {
  const h = sim.s.hero;
  const [sx, sy] = Art.iso(x, y, z);
  Art.drawPerson(ctx, sx, sy, h.look, { t: anim, pose, face: h.face, mood: sim.mood() });
}

function drawSeatedIn(o, v, pose) {
  const seat = o.def.seat;
  Art.drawObject(ctx, o, Object.assign({ part: 'base' }, v));
  if (pose === 'lie') {
    const bed = o.type === 'bed';
    drawHero(o.x + (bed ? 0.6 : 0.5), o.y + (bed ? 0.55 : 0.5), bed ? 26 : 20, 'lie');
    if (bed) Art.drawCover(ctx, o, v);
    else {
      Art.drawObject(ctx, o, Object.assign({ part: 'front' }, v));
      const [sx, sy] = Art.iso(o.x + 1.25, o.y + 0.5, 16);
      ctx.fillStyle = '#f4b740';
      ctx.beginPath(); ctx.ellipse(sx, sy, 24, 10, 0.45, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(52,32,28,0.78)'; ctx.stroke();
    }
    return;
  }
  drawHero(o.x + seat.x, o.y + seat.y, seat.z, pose);
  Art.drawObject(ctx, o, Object.assign({ part: 'front' }, v));
}

function draw(dt) {
  const s = sim.s;
  if (!scenery || scenery.sig !== scenerySig()) buildScenery();
  if (!floorCache || Math.abs(floorCache.scale - view.zoom * view.dpr) > 0.001) renderFloor();
  const night = darkness();

  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.fillStyle = sim.map.palette.sky;
  ctx.fillRect(0, 0, view.w, view.h);

  const k = view.zoom * view.dpr;
  ctx.setTransform(k, 0, 0, k, canvas.width / 2 - view.x * k, canvas.height / 2 - view.y * k);
  const fb = floorCache.b;
  ctx.drawImage(floorCache.canvas, fb.x0, fb.y0, floorCache.canvas.width / floorCache.scale, floorCache.canvas.height / floorCache.scale);
  Art.drawWater(ctx, sim.map, sim.floor, anim);
  for (const o of scenery.flats) Art.drawObject(ctx, o, objectView(o, night));

  const seat = seated();
  const items = scenery.items.slice();
  const actor = (x, y, paint) => {
    const it = { x0: x + 0.28, x1: x + 0.72, y0: y + 0.28, y1: y + 0.72, h: 52, paint };
    screenBox(it);
    items.push(it);
  };
  const away = heroPose() === 'away';
  if (!away && !(seat && seat.o)) actor(s.hero.x, s.hero.y, () => drawHero(s.hero.x + 0.5, s.hero.y + 0.5, 0, seat ? seat.pose : heroPose()));
  const npcsOut = sim.npcHere();
  if (npcsOut) {
    for (const n of s.npcs) {
      const info = sim.npcInfo(n.id);
      let pose = n.path.length ? 'walk' : 'idle';
      if (s.cur && s.cur.phase === 'act' && s.cur.target === n.id) pose = 'talk';
      if (s.party) pose = 'dance';
      actor(n.x, n.y, () => {
        const [sx, sy] = Art.iso(n.x + 0.5, n.y + 0.5);
        Art.drawPerson(ctx, sx, sy, info.look, { t: anim + n.id.length, pose, face: n.face });
      });
    }
  }

  for (const it of paintOrder(items)) {
    if (it.paint) { it.paint(); continue; }
    const o = it.ref;
    if (o.wall) Art.drawWall(ctx, o, sim.map, night);
    else if (seat && seat.o === o) drawSeatedIn(o, objectView(o, night), seat.pose);
    else Art.drawObject(ctx, o, objectView(o, night));
  }

  if (night > 0) drawNight(night, k);
  drawMarkers(dt, npcsOut);
}

function drawNight(night, k) {
  const m = Math.min(0.92, night);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = 'rgb(' + Math.round(255 - 150 * m) + ',' + Math.round(255 - 130 * m) + ',' + Math.round(255 - 65 * m) + ')';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const o of sim.objects) {
    if (!sim.visible(o)) continue;
    const lit = o.type === 'post' && sim.s.flags['lit:' + o.id];
    if (!o.def.light && !lit) continue;
    if (o.type === 'fireplace' && !sim.s.stats.warm) continue;
    const [sx, sy] = Art.iso(o.x + o.w / 2 + (lit ? 0.3 : 0), o.y + o.d / 2 + (o.type === 'fireplace' ? 0.4 : 0), o.type === 'campfire' ? 10 : o.type === 'fireplace' ? 14 : lit ? 30 : o.def.h - 14);
    const big = o.type === 'campfire' && sim.s.party ? 2 : 1;
    Art.glow(ctx, sx, sy, 92 * big, '255,170,70', 0.42 * m);
  }
  if (sim.map.id === 'maple') {
    const [sx, sy] = Art.iso(14.5, 1.9, 22);
    Art.glow(ctx, sx, sy, 70, '255,200,100', 0.3 * m);
  }
  // A soft porch light follows the hero so night play stays readable.
  const [hx, hy] = Art.iso(sim.s.hero.x + 0.5, sim.s.hero.y + 0.5, 24);
  Art.glow(ctx, hx, hy, 70, '255,215,150', 0.22 * m);
  ctx.restore();
}

function lowestNeed() {
  let low = null;
  for (const k of NEEDS) if (sim.s.needs[k] < 25 && (!low || sim.s.needs[k] < sim.s.needs[low])) low = k;
  return low;
}

function targetPoint(id) {
  const n = sim.npc(id);
  if (n) return Art.iso(n.x + 0.5, n.y + 0.5, 56);
  const o = sim.byId.get(id);
  return o ? Art.iso(o.x + o.w / 2, o.y + o.d / 2, o.def.h + 6) : null;
}

function drawMarkers(dt, npcsOut) {
  const s = sim.s, c = s.cur;
  if (npcsOut && !s.party) {
    for (const n of s.npcs) {
      const [sx, sy] = Art.iso(n.x + 0.5, n.y + 0.5, 66);
      if (sim.talkObjective(n.id) && !(c && c.target === n.id)) Art.drawBubble(ctx, sx, sy, 'talk', anim);
    }
  }
  const seat = seated();
  if (heroPose() !== 'away') {
    const at = seat && seat.o ? [seat.o.x + seat.o.def.seat.x, seat.o.y + seat.o.def.seat.y] : [s.hero.x + 0.5, s.hero.y + 0.5];
    const [hx, hy] = Art.iso(at[0], at[1], 66);
    const low = lowestNeed();
    if (seat && seat.pose === 'lie') zzz(hx + 6, hy + 14);
    else if (c && c.phase === 'act' && sim.npc(c.target)) Art.drawBubble(ctx, hx, hy, 'social', anim);
    else if (low && !s.party) Art.drawBubble(ctx, hx, hy, low, anim);
    if (c && c.phase === 'act' && !(seat && seat.pose === 'lie')) progressRing(hx + 20, hy + 6, c.t / c.dur);
    const a = c && c.phase === 'act' && ACTIONS[c.action];
    if (a && a.fx === 'notes') Art.notes(ctx, [hx, hy + 20], anim);
    if (a && a.fx === 'spark' && !reducedMotion()) sparks(hx, hy + 30);
  }
  if (highlight) {
    if (highlight.until < anim) highlight = null;
    else {
      const p = targetPoint(highlight.target);
      if (p) Art.drawPointer(ctx, p[0], p[1] - 6, anim);
    }
  }
  const pick = keyPick || hover;
  if (pick && !menu) {
    const p = targetPoint(pick);
    if (p) nameTag(p[0], p[1] - 6, targetName(pick));
  }

  // floating rewards
  floats = floats.filter(f => (f.age += dt) < 1.6);
  ctx.font = '700 17px Bangers, Inter, sans-serif';
  ctx.textAlign = 'center';
  for (const f of floats) {
    ctx.globalAlpha = Math.min(1, (1.6 - f.age) * 2);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#2b1c18';
    ctx.strokeText(f.text, f.x, f.y - f.age * 30);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - f.age * 30);
  }
  ctx.globalAlpha = 1;

  if (s.party && c && c.phase === 'act' && !reducedMotion() && confetti.length < 160) {
    for (let i = 0; i < 3; i++) {
      confetti.push({ x: view.x + (Math.random() - 0.5) * view.w / view.zoom, y: view.y - view.h / view.zoom / 2, vx: (Math.random() - 0.5) * 30, vy: 50 + Math.random() * 60, a: Math.random() * 6, color: ['#ff5d73', '#ffd23f', '#4dabf7', '#69db7c', '#b197fc'][i + (Math.random() * 2 | 0)] });
    }
  }
  confetti = confetti.filter(p => p.y < view.y + view.h / view.zoom / 2);
  for (const p of confetti) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.a += dt * 6;
    ctx.fillStyle = p.color;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    ctx.fillRect(-3.5, -2, 7, 4);
    ctx.restore();
  }
}

function zzz(x, y) {
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#2b1c18';
  ctx.lineWidth = 3;
  ctx.textAlign = 'center';
  for (let i = 0; i < 3; i++) {
    const p = (anim * 0.6 + i / 3) % 1;
    ctx.font = '700 ' + (10 + p * 10) + 'px Bangers, Inter, sans-serif';
    ctx.globalAlpha = 1 - p;
    ctx.strokeText('z', x + p * 22, y - p * 30);
    ctx.fillText('z', x + p * 22, y - p * 30);
  }
  ctx.globalAlpha = 1;
}

function sparks(x, y) {
  ctx.fillStyle = '#ffe14d';
  for (let i = 0; i < 4; i++) {
    const p = (anim * 1.3 + i / 4) % 1;
    const a = i * 1.7 + Math.floor(anim * 1.3 + i / 4);
    ctx.globalAlpha = 1 - p;
    ctx.fillRect(x + Math.cos(a) * (8 + p * 18), y + Math.sin(a) * (6 + p * 12), 3.5, 3.5);
  }
  ctx.globalAlpha = 1;
}

function progressRing(x, y, p) {
  ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = '#2b1c18'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, 7.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, p)); ctx.closePath();
  ctx.fillStyle = '#57b36a'; ctx.fill();
}

function nameTag(x, y, text) {
  ctx.font = '700 14px Bangers, Inter, sans-serif';
  const w = ctx.measureText(text).width + 14;
  ctx.fillStyle = '#fff8ea';
  ctx.strokeStyle = '#2b1c18';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - 22, w, 20, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#2b1c18';
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y - 7);
}

function targetName(id) {
  const n = sim.npc(id);
  if (n) return sim.npcInfo(id).name;
  const o = sim.byId.get(id);
  if (!o) return '';
  if (o.type === 'shack' && sim.s.flags.shack) return 'Your café';
  return o.def.name;
}

/* ── picking ───────────────────────────────────────────────────────── */
function inPoly(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const usable = id => sim.actionsFor(id).length > 0;

function pickAt(px, py) {
  const [wx, wy] = toWorld(px, py);
  if (sim.npcHere()) {
    const hit = sim.s.npcs
      .filter(n => { const [sx, sy] = Art.iso(n.x + 0.5, n.y + 0.5); return Math.abs(wx - sx) < 18 && wy > sy - 58 && wy < sy + 10; })
      .sort((a, b) => (b.x + b.y) - (a.x + a.y))[0];
    if (hit) return { target: hit.id };
  }
  const list = paintOrder(scenery.items.filter(i => !i.ref.wall)).map(i => i.ref);
  for (let i = list.length - 1; i >= 0; i--) {
    const o = list[i];
    const h = Math.max(10, o.def.h);
    const hull = [Art.iso(o.x, o.y, h), Art.iso(o.x + o.w, o.y, h), Art.iso(o.x + o.w, o.y, 0), Art.iso(o.x + o.w, o.y + o.d, 0), Art.iso(o.x, o.y + o.d, 0), Art.iso(o.x, o.y + o.d, h)];
    if (inPoly(wx, wy, hull) && usable(o.id)) return { target: o.id };
  }
  const g = Art.unIso(wx, wy);
  const tx = Math.floor(g.x), ty = Math.floor(g.y);
  for (const o of scenery.flats) {
    if (tx >= o.x && tx < o.x + o.w && ty >= o.y && ty < o.y + o.d && usable(o.id)) return { target: o.id };
  }
  if (sim.walkable(tx, ty)) return { walk: { x: tx, y: ty } };
  return null;
}

function interactables() {
  const out = [];
  if (sim.npcHere()) for (const n of sim.s.npcs) out.push(n.id);
  for (const o of sim.objects) if (sim.visible(o) && usable(o.id)) out.push(o.id);
  return out;
}

/* ── action menu ───────────────────────────────────────────────────── */
function metaFor(opt, npc) {
  const a = opt.def;
  const bits = [a.mins >= 60 ? Math.round(a.mins / 6) / 10 + 'h' : a.mins + 'm'];
  if (opt.id === 'sleep') bits[0] = 'till rested';
  const gains = Object.entries(a.need || {}).filter(([, v]) => v > 0).map(([k]) => NEED_INFO[k].icon);
  if (gains.length) bits.push(gains.join(''));
  if (a.cost) bits.push('−$' + a.cost);
  if (opt.id === 'gift') bits.push('−$12');
  if (a.pay) bits.push('+$' + a.pay);
  if (a.give) bits.push('+' + Object.keys(a.give).map(i => ITEMS[i].icon).join(''));
  if (a.take) bits.push('uses ' + Object.entries(a.take).map(([i, n]) => n + ITEMS[i].icon).join(' '));
  if (npc) bits.push('♥ ' + Math.floor(sim.s.friends[npc.id]));
  return bits.join('  ');
}

function openMenu(target, at) {
  const list = sim.actionsFor(target);
  const npc = sim.npc(target);
  const el = $('menu');
  if (!list.length) { closeMenu(); return; }
  menu = { target };
  keyPick = null;
  el.textContent = '';
  const title = document.createElement('div');
  title.className = 'menu-title';
  title.textContent = targetName(target);
  if (npc) {
    const sub = document.createElement('small');
    sub.textContent = sim.npcInfo(target).role;
    title.appendChild(sub);
  }
  el.appendChild(title);
  list.forEach((opt, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'menu-item';
    b.setAttribute('role', 'menuitem');
    b.disabled = !opt.ok && !(opt.def.take || opt.def.plot);
    if (!opt.ok) b.setAttribute('aria-disabled', 'true');
    const label = (i + 1) + '';
    b.innerHTML = '<span class="mi-icon" aria-hidden="true"></span><span class="mi-text"><span class="mi-label"></span><span class="mi-meta"></span></span><kbd aria-hidden="true"></kbd>';
    b.querySelector('.mi-icon').textContent = opt.def.icon;
    b.querySelector('.mi-label').textContent = opt.id === 'talk' ? 'Talk (quest)' : opt.def.label;
    b.querySelector('.mi-meta').textContent = opt.ok ? metaFor(opt, npc) : opt.why;
    b.querySelector('kbd').textContent = label;
    b.addEventListener('click', () => choose(target, opt));
    el.appendChild(b);
  });
  el.hidden = false;
  const w = el.offsetWidth, h = el.offsetHeight;
  const p = at || toScreen(...targetPoint(target));
  el.style.left = Math.max(6, Math.min(view.w - w - 6, p[0] - w / 2)) + 'px';
  el.style.top = Math.max(6, Math.min(view.h - h - 6, p[1] + 10)) + 'px';
  const first = el.querySelector('button:not([disabled])');
  if (first && !at) first.focus();
  sound('open');
}

function choose(target, opt) {
  // Actions that need an item or a plant can be queued behind the step that provides it.
  const queued = sim.s.cur || sim.s.queue.length;
  if (!opt.ok && !(queued && (opt.def.take || opt.def.plot))) { toast(opt.why); sound('no'); return; }
  if (sim.enqueue({ target, action: opt.id })) sound('pick');
  closeMenu();
  canvas.focus({ preventScroll: true });
}

function closeMenu() {
  menu = null;
  $('menu').hidden = true;
}

/* ── input ─────────────────────────────────────────────────────────── */
let drag = null;
canvas.addEventListener('pointerdown', e => {
  if (screen !== 'play') return;
  drag = { x: e.clientX, y: e.clientY, cx: view.x, cy: view.y, moved: false, id: e.pointerId };
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
});
canvas.addEventListener('pointermove', e => {
  if (screen !== 'play') return;
  if (drag && drag.id === e.pointerId) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (drag.moved || Math.hypot(dx, dy) > 10) {
      drag.moved = true;
      closeMenu();
      view.pan = { x: drag.cx - dx / view.zoom, y: drag.cy - dy / view.zoom, active: true };
    }
    return;
  }
  if (e.pointerType === 'mouse' && scenery) {
    const r = canvas.getBoundingClientRect();
    const hit = pickAt(e.clientX - r.left, e.clientY - r.top);
    hover = hit && hit.target || null;
    canvas.style.cursor = hover ? 'pointer' : '';
    document.body.classList.toggle('over-target', !!hover);
  }
});
canvas.addEventListener('pointerleave', () => { hover = null; });
function endDrag(e, tap) {
  if (!drag || drag.id !== e.pointerId) return;
  const moved = drag.moved;
  drag = null;
  if (moved) {
    if (view.pan) { view.pan.active = false; view.panUntil = anim + 3; }
    return;
  }
  if (!tap || screen !== 'play' || dialog.length || !scenery) return;
  const r = canvas.getBoundingClientRect();
  const px = e.clientX - r.left, py = e.clientY - r.top;
  const hit = pickAt(px, py);
  highlight = null;
  keyPick = null;
  if (menu) { closeMenu(); if (!hit || !hit.target) return; }
  if (!hit) return;
  view.pan = null;
  if (hit.target) openMenu(hit.target, [px, py]);
  else if (sim.enqueue({ walk: hit.walk })) sound('step');
}
canvas.addEventListener('pointerup', e => endDrag(e, true));
canvas.addEventListener('pointercancel', e => endDrag(e, false));

// The canvas focus ring is only for people using the keyboard.
document.addEventListener('pointerdown', () => document.body.classList.remove('kbd'), true);
document.addEventListener('keydown', () => document.body.classList.add('kbd'), true);

document.addEventListener('keydown', e => {
  if (screen !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  const onButton = e.target.closest && e.target.closest('button, summary, a, input');
  if (dialog.length) {
    if ((k === 'enter' || k === ' ') && !onButton) { e.preventDefault(); nextLine(); }
    return;
  }
  if (k === 'escape') {
    if (menu) { closeMenu(); canvas.focus({ preventScroll: true }); }
    else sim.clearQueue();
    keyPick = null;
  } else if (menu && /^[1-9]$/.test(k)) {
    const opt = sim.actionsFor(menu.target)[+k - 1];
    if (opt) choose(menu.target, opt);
  } else if (k === ' ' || k === 'p') {
    if (onButton && k === ' ') return;
    e.preventDefault();
    setSpeed(speed ? 0 : resumeSpeed);
  } else if (/^[123]$/.test(k)) setSpeed(+k);
  else if (k === 'q' || k === 'e') {
    const list = interactables();
    const i = list.indexOf(keyPick);
    keyPick = list[(i + (k === 'e' ? 1 : -1) + list.length) % list.length] || null;
    if (keyPick) {
      highlight = { target: keyPick, until: anim + 4 };
      announce(targetName(keyPick));
    }
  } else if (k === 'enter' && !onButton && keyPick) {
    e.preventDefault();
    openMenu(keyPick);
  } else if (k === 'g') showMe();
});

/* ── HUD ───────────────────────────────────────────────────────────── */
let toastTimer = 0;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}
function announce(text) { $('sr').textContent = text; }

function setSpeed(v) {
  speed = v;
  if (v) resumeSpeed = v;
  document.querySelectorAll('.speed button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.speed === v)));
  stage.classList.toggle('paused', v === 0 && screen === 'play');
}
document.querySelectorAll('.speed button').forEach(b => b.addEventListener('click', () => { setSpeed(+b.dataset.speed); sound('pick'); }));

const needEls = {};
for (const k of NEEDS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'need';
  b.innerHTML = '<span class="need-icon" aria-hidden="true">' + NEED_INFO[k].icon + '</span><span class="need-name">' + NEED_INFO[k].label + '</span><span class="need-bar" aria-hidden="true"><i></i></span>';
  b.addEventListener('click', () => {
    if (screen !== 'play' || dialog.length) return;
    const plan = sim.suggestNeed(k);
    if (!plan) { toast('Nothing for that right now'); sound('no'); return; }
    if (sim.enqueue(plan)) { sound('pick'); highlight = { target: plan.target, until: anim + 1.6 }; view.pan = null; }
  });
  $('needs').appendChild(b);
  needEls[k] = b;
}

function showMe() {
  if (!sim || !sim.step) return;
  for (let i = 0; i < sim.step.objectives.length; i++) {
    const ob = sim.step.objectives[i];
    if (sim.objectiveDone(ob, i)) continue;
    const plan = sim.suggestObjective(i);
    if (plan) {
      highlight = { target: plan.target, until: anim + 4 };
      view.pan = null;
      const opt = sim.actionsFor(plan.target).find(a => a.id === plan.action);
      toast(targetName(plan.target) + ' → ' + (opt ? opt.def.label : ''));
      return;
    }
  }
  toast(sim.npcHere() ? 'Wait a little, or sleep on it' : 'The neighbours are asleep. Get some rest!');
}
$('showMe').addEventListener('click', showMe);
$('questToggle').addEventListener('click', () => {
  const q = $('quest');
  const open = q.classList.toggle('closed');
  $('questToggle').setAttribute('aria-expanded', String(!open));
});
$('menuBtn').addEventListener('click', () => { save(); showTitle(); });

function updateHud() {
  const s = sim.s;
  const h = sim.hour;
  const mm = Math.floor((s.t % 60) / 10) * 10;
  $('clock').textContent = 'Day ' + sim.day + ' · ' + ((Math.floor(h) + 11) % 12 + 1) + ':' + String(mm).padStart(2, '0') + (h < 12 ? 'am' : 'pm');
  $('money').textContent = '$' + s.money;
  const m = sim.mood();
  $('mood').textContent = m >= 70 ? '😄' : m >= 45 ? '🙂' : m >= 28 ? '😕' : '😫';
  $('mood').title = 'Mood: ' + (m >= 70 ? 'great' : m >= 45 ? 'fine' : m >= 28 ? 'grumpy' : 'awful');
  for (const k of NEEDS) {
    const v = Math.round(s.needs[k]);
    const el = needEls[k];
    el.querySelector('i').style.width = v + '%';
    el.classList.toggle('low', v < 25);
    el.classList.toggle('mid', v >= 25 && v < 55);
    el.setAttribute('aria-label', NEED_INFO[k].label + ' ' + v + ' percent. Press to look after it.');
  }

  const st = sim.step;
  const sig = s.step + '|' + (st ? st.objectives.map((ob, i) => sim.objectiveProgress(ob, i)[0]).join(',') : '');
  if (sig !== lastQuestSig && st) {
    lastQuestSig = sig;
    $('questStep').textContent = sim.map.chapter + ' · ' + (s.step + 1) + '/' + sim.map.steps.length;
    $('questTitle').textContent = st.title;
    const ul = $('questList');
    ul.textContent = '';
    st.objectives.forEach((ob, i) => {
      const [have, want] = sim.objectiveProgress(ob, i);
      const li = document.createElement('li');
      li.className = have >= want ? 'done' : '';
      li.textContent = ob.label + (want > 1 && have < want ? ' (' + Math.min(have, want) + '/' + want + ')' : '');
      ul.appendChild(li);
    });
  }

  const bag = [];
  for (const [id, n] of Object.entries(s.inv)) if (n > 0) bag.push(ITEMS[id].icon + ' ' + n + ' ' + ITEMS[id].label);
  for (const id of Object.keys(SKILLS)) {
    const l = levelOf(s.xp[id]);
    if (l > 0) bag.push(SKILLS[id].icon + ' ' + SKILLS[id].label + ' ' + l);
  }
  for (const n of sim.map.npcs) if (s.friends[n.id] >= 1) bag.push('♥ ' + n.name + ' ' + Math.floor(s.friends[n.id]));
  const bagText = bag.join('|');
  const bagEl = $('bag');
  if (bagEl.dataset.sig !== bagText) {
    bagEl.dataset.sig = bagText;
    bagEl.textContent = '';
    for (const t of bag) {
      const span = document.createElement('span');
      span.textContent = t;
      bagEl.appendChild(span);
    }
  }
  updateQueue();
}

function queueLabel(item) {
  if (item.walk) return { icon: '👣', text: 'Walk' };
  if (item.action === 'faint') return { icon: '😵', text: 'Dozing' };
  const def = sim.npc(item.target) ? SOCIAL[item.action] : ACTIONS[item.action];
  return { icon: def.icon, text: sim.npc(item.target) ? def.label + ' · ' + sim.npcInfo(item.target).name : def.label };
}

function updateQueue() {
  const s = sim.s;
  const list = (s.cur ? [s.cur] : []).concat(s.queue);
  const sig = list.map(i => (i.walk ? 'w' : i.target + i.action)).join('|');
  const el = $('queue');
  if (sig !== lastQueueSig) {
    lastQueueSig = sig;
    el.textContent = '';
    list.forEach((item, i) => {
      const { icon, text } = queueLabel(item);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (i === 0 && s.cur ? ' now' : '');
      b.setAttribute('aria-label', 'Cancel: ' + text);
      b.innerHTML = '<span aria-hidden="true"></span><span class="chip-text"></span><span class="chip-x" aria-hidden="true">×</span><i></i>';
      b.children[0].textContent = icon;
      b.children[1].textContent = text;
      b.addEventListener('click', () => { sim.cancel(i); sound('no'); });
      el.appendChild(b);
    });
  }
  if (s.cur && el.firstChild) {
    const bar = el.firstChild.querySelector('i');
    bar.style.width = s.cur.phase === 'act' ? Math.min(100, s.cur.t / s.cur.dur * 100) + '%' : '0';
  }
}

/* ── dialogue ──────────────────────────────────────────────────────── */
function say(lines, then) {
  if (then) afterDialog = then;
  const wasOpen = dialog.length > 0;
  dialog.push(...lines);
  if (!wasOpen) showLine();
}

function showLine() {
  const el = $('dialog');
  if (!dialog.length) {
    el.hidden = true;
    canvas.focus({ preventScroll: true });
    const f = afterDialog;
    afterDialog = null;
    if (f) f();
    return;
  }
  closeMenu();
  const [who, text] = dialog[0];
  const npc = sim.map.npcs.find(n => n.id === who);
  const look = npc ? npc.look : sim.s.hero.look;
  $('speaker').textContent = npc ? npc.name : sim.s.hero.name;
  $('line').textContent = text.replace('{name}', sim.s.hero.name);
  const p = $('portrait').getContext('2d');
  p.clearRect(0, 0, 144, 144);
  p.save();
  p.scale(2.7, 2.7);
  Art.drawPerson(p, 26.5, 62, look, { t: 0.4, face: npc ? 'se' : 'sw', pose: 'idle' });
  p.restore();
  el.hidden = false;
  sound('talk');
  $('next').focus({ preventScroll: true });
}

function nextLine() {
  dialog.shift();
  showLine();
}
$('next').addEventListener('click', nextLine);

/* ── events from the rules ─────────────────────────────────────────── */
function floatText(text, color) {
  const h = sim.s.hero;
  const [x, y] = Art.iso(h.x + 0.5, h.y + 0.5, 70);
  const stack = floats.filter(f => f.age < 0.35).length;
  floats.push({ text, color, x, y: y - stack * 18, age: 0 });
  if (floats.length > 4) floats.shift();
}

function handle(events) {
  for (const e of events) {
    if (e.type === 'toast') toast(e.text);
    else if (e.type === 'story') say(e.lines);
    else if (e.type === 'start') sound(e.action === 'party' ? 'party' : ACTIONS[e.action] && ACTIONS[e.action].fx === 'bubbles' ? 'water' : 'start');
    else if (e.type === 'done') sound('done');
    else if (e.type === 'cash') { floatText((e.amount > 0 ? '+$' : '−$') + Math.abs(e.amount), e.amount > 0 ? '#ffe14d' : '#ffb3b3'); if (e.amount > 0) sound('cash'); }
    else if (e.type === 'item') floatText('+' + e.n + ' ' + ITEMS[e.item].label, '#c9f7a5');
    else if (e.type === 'level') { toast(SKILLS[e.skill].icon + ' ' + SKILLS[e.skill].label + ' level ' + e.level + '!'); sound('level'); }
    else if (e.type === 'chatted') { if (e.gain) floatText((e.gain > 0 ? '♥ +' : '♥ ') + e.gain, e.gain > 0 ? '#ff9fb8' : '#cbd5e1'); }
    else if (e.type === 'step') { toast('Quest complete: ' + e.title + (e.reward ? '  +$' + e.reward : '')); sound('quest'); lastQuestSig = ''; save(); }
    else if (e.type === 'party') { sound('party'); closeMenu(); }
    else if (e.type === 'chapter') finishChapter(e);
  }
}

function finishChapter(e) {
  const map = sim.map;
  const stars = read(KEY.stars, {});
  stars[map.id] = Math.max(stars[map.id] || 0, e.stars);
  write(KEY.stars, stars);
  drop(KEY.save);
  const total = Object.values(stars).reduce((a, b) => a + (+b || 0), 0);
  if (window.HubScores) window.HubScores.report(SLUG, total, { unit: '★', label: 'Story stars' });
  sound('win');
  say(map.outro, () => showEnd(e));
}

function save() {
  if (sim && !sim.s.done && !sim.s.party && screen === 'play') write(KEY.save, sim.s);
}

/* ── overlays ──────────────────────────────────────────────────────── */
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function button(text, cls, fn) {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', () => { sound('pick'); fn(); });
  return b;
}

function openOverlay(name) {
  screen = name;
  closeMenu();
  dialog = [];
  afterDialog = null;
  $('dialog').hidden = true;
  $('hud').hidden = true;
  $('overlay').hidden = false;
  document.body.classList.remove('playing');
  stage.classList.remove('paused');
  const card = $('overlayCard');
  card.textContent = '';
  card.className = 'overlay-card ov-' + name;
  return card;
}

/* A little picture of a map, drawn with the same art as the game. */
function thumbnail(map) {
  const c = document.createElement('canvas');
  c.width = 480; c.height = 300;
  c.setAttribute('aria-hidden', 'true');
  const g = c.getContext('2d');
  const preview = new Sim(newState(map.id, { name: '', look: {}, trait: 'cook' }));
  const x0 = -map.h * Art.TW, w = (map.w + map.h) * Art.TW, h = (map.w + map.h) * Art.TH + 100;
  const k = Math.min(c.width / w, c.height / h) * 1.06;
  g.fillStyle = map.palette.sky;
  g.fillRect(0, 0, c.width, c.height);
  g.setTransform(k, 0, 0, k, c.width / 2 - (x0 + w / 2) * k, c.height / 2 - ((h - 100) / 2 - 24) * k);
  Art.drawFloor(g, map, preview.floor);
  Art.drawWater(g, map, preview.floor, 2);
  const items = wallSegments(map).map(sortItem);
  const v = { t: 1, night: 0, map, flags: {}, stage: 'empty', lit: false };
  for (const o of preview.objects) {
    if (!preview.visible(o)) continue;
    if (o.def.flat) Art.drawObject(g, o, v);
    else items.push(sortItem(o));
  }
  items.forEach(screenBox);
  for (const it of paintOrder(items)) {
    if (it.ref.wall) Art.drawWall(g, it.ref, map, 0);
    else Art.drawObject(g, it.ref, v);
  }
  return c;
}

const thumbs = {};

function showTitle() {
  const card = openOverlay('title');
  sim = null;
  window.porchSound && window.porchSound.setTheme(0);
  card.appendChild(el('h2', 'logo', 'Porchlight Stories'));
  card.appendChild(el('p', 'lede', 'Move in, look after yourself, make friends and finish a short story. Pick where your new life starts.'));

  const saved = read(KEY.save, null);
  if (saved && saved.v === 1 && MAP_BY_ID[saved.map] && saved.hero && !saved.done) {
    const map = MAP_BY_ID[saved.map];
    card.appendChild(button('▶ Continue: ' + saved.hero.name + ' in ' + map.name + ', day ' + (Math.floor(saved.t / 1440) + 1), 'primary continue', () => begin(saved, false)));
  }

  const stars = read(KEY.stars, {});
  const grid = el('div', 'maps');
  for (const map of MAPS) {
    const b = button('', 'map-card', () => showCreate(map));
    thumbs[map.id] = thumbs[map.id] || thumbnail(map);
    b.appendChild(thumbs[map.id]);
    b.appendChild(el('strong', '', map.name));
    b.appendChild(el('em', '', '“' + map.chapter + '” · ' + map.level));
    b.appendChild(el('span', 'map-tag', map.tagline));
    const got = stars[map.id] || 0;
    const s = el('span', 'stars', '★'.repeat(got) + '☆'.repeat(3 - got));
    s.setAttribute('aria-label', got + ' of 3 stars');
    b.appendChild(s);
    grid.appendChild(b);
  }
  card.appendChild(grid);
}

const randomLook = () => ({ skin: Math.random() * 5 | 0, hair: Math.random() * 6 | 0, hairColor: Math.random() * 6 | 0, top: Math.random() * 8 | 0, bottom: Math.random() * 5 | 0 });
const NAMES = ['Alex', 'Sam', 'Robin', 'Kai', 'Noor', 'Charlie', 'Ari', 'Jules', 'Remy', 'Sky'];

function showCreate(map) {
  const card = openOverlay('create');
  const prev = read(KEY.hero, null);
  const hero = prev && prev.look ? prev : { name: NAMES[Math.random() * NAMES.length | 0], look: randomLook(), trait: 'cook' };

  card.appendChild(el('h2', 'logo small', 'Who’s moving to ' + map.name + '?'));
  const wrap = el('div', 'creator');
  const left = el('div', 'creator-left');
  const pv = document.createElement('canvas');
  pv.width = 240; pv.height = 300; pv.className = 'preview';
  pv.setAttribute('aria-hidden', 'true');
  left.appendChild(pv);
  const name = document.createElement('input');
  name.type = 'text';
  name.maxLength = 12;
  name.value = hero.name;
  name.className = 'name-input';
  name.setAttribute('aria-label', 'Name');
  left.appendChild(name);
  wrap.appendChild(left);

  const right = el('div', 'creator-right');
  const paint = () => {
    const g = pv.getContext('2d');
    g.clearRect(0, 0, 240, 300);
    g.save();
    g.scale(4.6, 4.6);
    Art.drawPerson(g, 26, 59, hero.look, { t: 0.4, face: 'se' });
    g.restore();
  };
  const rows = [];
  const refresh = () => {
    paint();
    const picked = card.querySelector('.trait-note');
    if (picked) picked.textContent = TRAITS[hero.trait].blurb;
    for (const [buttons, get] of rows) buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(get(i))));
  };
  const row = (label, count, make, get, set) => {
    const r = el('div', 'opt-row');
    r.appendChild(el('span', 'opt-label', label));
    const g = el('div', 'opts');
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', label);
    const buttons = [];
    for (let i = 0; i < count; i++) {
      const b = button('', 'opt', () => { set(i); refresh(); });
      make(b, i);
      g.appendChild(b);
      buttons.push(b);
    }
    rows.push([buttons, get]);
    r.appendChild(g);
    right.appendChild(r);
  };
  const swatch = (colors, label) => (b, i) => { b.classList.add('swatch'); b.style.background = colors[i]; b.setAttribute('aria-label', label + ' ' + (i + 1)); };
  const L = Art.LOOKS;
  row('Skin', L.skin.length, swatch(L.skin, 'Skin'), i => hero.look.skin === i, i => { hero.look.skin = i; });
  row('Hair', L.hair.length, (b, i) => { b.textContent = L.hair[i]; }, i => hero.look.hair === i, i => { hero.look.hair = i; });
  row('Hair colour', L.hairColor.length, swatch(L.hairColor, 'Hair colour'), i => hero.look.hairColor === i, i => { hero.look.hairColor = i; });
  row('Top', L.top.length, swatch(L.top, 'Top'), i => hero.look.top === i, i => { hero.look.top = i; });
  row('Bottom', L.bottom.length, swatch(L.bottom, 'Bottom'), i => hero.look.bottom === i, i => { hero.look.bottom = i; });
  const traits = Object.keys(TRAITS);
  row('Trait', traits.length, (b, i) => {
    const t = TRAITS[traits[i]];
    b.classList.add('trait');
    b.appendChild(el('strong', '', t.icon + ' ' + t.label));
    b.appendChild(el('span', '', t.blurb));
  }, i => hero.trait === traits[i], i => { hero.trait = traits[i]; });
  const note = el('p', 'trait-note');
  right.appendChild(note);
  wrap.appendChild(right);
  card.appendChild(wrap);

  const actions = el('div', 'actions');
  actions.appendChild(button('← Maps', 'ghost', showTitle));
  actions.appendChild(button('🎲 Surprise me', 'ghost', () => { hero.look = randomLook(); name.value = NAMES[Math.random() * NAMES.length | 0]; refresh(); }));
  actions.appendChild(button('Move in ▶', 'primary', () => {
    hero.name = name.value.trim().slice(0, 12) || 'Alex';
    write(KEY.hero, hero);
    begin(newState(map.id, hero, (Math.random() * 1e9) | 0), true);
  }));
  card.appendChild(actions);
  refresh();
  actions.lastChild.focus({ preventScroll: true });
}

function begin(state, fresh) {
  sim = new Sim(state);
  screen = 'play';
  $('overlay').hidden = true;
  $('hud').hidden = false;
  document.body.classList.add('playing');
  scenery = null;
  floorCache = null;
  floats = [];
  confetti = [];
  highlight = null;
  keyPick = null;
  hover = null;
  view.pan = null;
  view.snap = true;
  lastQueueSig = '-';
  lastQuestSig = '';
  $('quest').classList.toggle('closed', window.matchMedia('(max-width: 640px), (max-height: 520px)').matches);
  $('questToggle').setAttribute('aria-expanded', String(!$('quest').classList.contains('closed')));
  setSpeed(1);
  window.porchSound && window.porchSound.setTheme(sim.map.music + 1);
  resize();
  updateHud();
  canvas.focus({ preventScroll: true });
  stage.scrollIntoView({ block: 'nearest' });
  if (fresh) say(sim.map.intro.concat(sim.step.intro || []));
  else toast('Welcome back, ' + state.hero.name + '!');
  save();
}

function showEnd(e) {
  const map = sim.map;
  const s = sim.s;
  const card = openOverlay('end');
  card.appendChild(el('h2', 'logo small', map.chapter + ' complete!'));
  const stars = el('div', 'big-stars', '★'.repeat(e.stars) + '☆'.repeat(3 - e.stars));
  stars.setAttribute('aria-label', e.stars + ' of 3 stars');
  card.appendChild(stars);
  card.appendChild(el('p', 'lede', s.hero.name + ' finished on day ' + e.days + '. Three stars needs day ' + map.par + ' or sooner.'));
  const stats = el('ul', 'end-stats');
  for (const n of map.npcs) stats.appendChild(el('li', '', '♥ ' + n.name + ': ' + Math.floor(s.friends[n.id])));
  stats.appendChild(el('li', '', '$' + s.money + ' in the jar'));
  card.appendChild(stats);
  const actions = el('div', 'actions');
  actions.appendChild(button('Choose a map', 'ghost', showTitle));
  const next = MAPS[(MAPS.indexOf(map) + 1) % MAPS.length];
  const nb = button('Next story: ' + next.name + ' ▶', 'primary', () => showCreate(next));
  actions.appendChild(nb);
  card.appendChild(actions);
  nb.focus({ preventScroll: true });
}

/* ── main loop ─────────────────────────────────────────────────────── */
let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - (last || now)) / 1000);
  last = now;
  if (screen !== 'play' || !sim) return;
  const running = speed > 0 && !dialog.length && !document.hidden;
  if (running) {
    anim += dt;
    handle(sim.update(dt, speed));
  } else {
    anim += dt * 0.15;
    handle(sim.drain());
  }
  if (screen !== 'play') return;
  updateCamera(dt);
  draw(dt);
  hudTimer -= dt;
  if (hudTimer <= 0) { hudTimer = 0.12; updateHud(); }
  saveTimer -= dt;
  if (saveTimer <= 0) { saveTimer = 4; save(); }
  if (menu && !usable(menu.target)) closeMenu();
}

document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('pagehide', save);
if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);
else window.addEventListener('resize', resize);
resize();
showTitle();
requestAnimationFrame(frame);

// Handle for browser tests.
window.__porch = { get sim() { return sim; }, showTitle, showCreate: id => showCreate(MAP_BY_ID[id]), setSpeed, toScreen: id => toScreen(...targetPoint(id)), types: TYPES, clock12 };
