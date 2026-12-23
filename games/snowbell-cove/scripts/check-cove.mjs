// Build-time check: the village can be walked, everything can be reached,
// every picture draws and every mini-game plays through.
import { W, H, PLACES, PLACE_IDS, MAP_PINS, NEIGHBOURS, SPECIES, PALS, CLOTHES, FURNITURE, WALLS, FLOORS, TREATS, TASKS, STAMPS } from '../js/data.js';
import * as sim from '../js/sim.js';
import { drawCritter, drawPal } from '../js/art-critter.js';
import { SCENES, sky, snowman } from '../js/art-scenes.js';
import { drawFurniture, furnitureIcon } from '../js/art-items.js';
import { MINI } from '../js/mini.js';
import { createAnim, advance, poseOf, createPal, follow, fidgetAt, THROW_SECS } from '../js/anim.js';

let failures = 0;
const fail = (msg) => { failures += 1; console.error('  FAIL ' + msg); };

/* A canvas that draws nothing, but still refuses numbers that are not numbers. */
function stubContext() {
  const gradient = { addColorStop() {} };
  const state = {};
  return new Proxy(state, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'measureText') return (text) => ({ width: String(text).length * 10 });
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => gradient;
      return (...args) => {
        if (args.some((a) => typeof a === 'number' && !Number.isFinite(a))) throw new Error(String(key) + ' got ' + args.join(','));
      };
    },
    set(target, key, value) { target[key] = value; return true; }
  });
}
const g = stubContext();
const draws = (what, fn) => { try { fn(); } catch (e) { fail(what + ' does not draw: ' + e.message); } };

const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) <= sim.CELL * 1.5;
function reach(place, from, to, what) {
  const grid = sim.staticGrid(place);
  const path = sim.findPath(grid, from, to);
  const end = path[path.length - 1];
  if (!end || !near(end, to)) fail(place + ': cannot walk to ' + what);
}

for (const id of PLACE_IDS) {
  const p = PLACES[id];
  const spawn = { x: p.spawn[0], y: p.spawn[1] };
  if (!sim.walkable(id, spawn.x, spawn.y)) fail(id + ': spawn is blocked');
  if (!SCENES[id]) fail(id + ': has no scene');
  if (!MAP_PINS[id]) fail(id + ': has no map pin');
  for (const exit of p.exits) {
    const walk = { x: exit.walkTo[0], y: exit.walkTo[1] };
    if (!sim.walkable(id, walk.x, walk.y)) fail(id + ': the way to ' + exit.to + ' is blocked');
    reach(id, spawn, walk, 'the way to ' + exit.to);
    if (!PLACES[exit.to]) { fail(id + ': leads nowhere (' + exit.to + ')'); continue; }
    if (!sim.walkable(exit.to, exit.at[0], exit.at[1])) fail(id + ': arriving in ' + exit.to + ' lands in something');
    if (!PLACES[exit.to].exits.some((back) => back.to === id)) fail(exit.to + ': no way back to ' + id);
  }
  for (const spot of p.spots) {
    const at = { x: spot.at[0], y: spot.at[1] };
    if (!sim.walkable(id, at.x, at.y)) fail(id + ': cannot stand at ' + spot.id);
    reach(id, spawn, at, spot.id);
  }
  draws(id, () => {
    const scene = SCENES[id];
    const look = id === 'cabin' ? { wall: 'wall_pine', floor: 'floor_plank', placed: [] } : null;
    scene.back(g, look);
    if (scene.live) { scene.live(g, 1.3, 0); scene.live(g, 7.7, 1); }
    for (const prop of scene.props) prop.draw(g, 2.1, 1);
    if (p.kind === 'out') sky(g, 3, 0.5, id);
  });
}

const treats = new Set(TREATS.map((t) => t.id));
const clothes = new Map(CLOTHES.map((c) => [c.id, c]));
for (const n of NEIGHBOURS) {
  if (!treats.has(n.fav)) fail(n.id + ': unknown favourite treat');
  if (n.gift && !(clothes.get(n.gift) && clothes.get(n.gift).gift)) fail(n.id + ': gift is not a gift item');
  if (n.places.some((p) => !PLACES[p])) fail(n.id + ': unknown place');
  let blocked = 0;
  if (!n.keeper) {
    for (let t = 0; t < 7200; t += 7) {
      const pose = sim.npcPose(n.id, t);
      if (!sim.walkable(pose.place, pose.x, pose.y)) blocked += 1;
    }
  }
  // They walk straight between spots, so a brush past a corner is allowed now and then.
  if (blocked > 20) fail(n.id + ': stands inside things (' + blocked + ' times)');
  draws(n.id, () => drawCritter(g, { x: 100, y: 200, s: 1, species: n.species, fur: n.fur, wear: n.wear, facing: -1, t: 1.5 }));
}

for (const species of Object.keys(SPECIES)) {
  for (const emote of ['', 'wave', 'dance', 'cheer', 'sit', 'laugh', 'love', 'throw']) {
    draws(species + ' ' + emote, () => drawCritter(g, { x: 100, y: 200, s: 1, species, fur: 3, wear: {}, facing: 1, t: 0.4, emote, moving: !emote, snowed: emote === 'laugh' }));
  }
}

// Animations, run frame by frame: nothing may go to NaN or jump between frames.
const SCRIPT = [
  // seconds, what the critter is doing
  [20, {}], [2, { moving: true }], [1, { moving: true, facing: -1 }], [1.5, {}],
  [3, { emote: 'wave' }], [4, { emote: 'dance' }], [2, { emote: 'cheer' }], [4, { emote: 'sit' }],
  [3, { emote: 'laugh' }], [3, { emote: 'love' }], [THROW_SECS, { emote: 'throw', seq: 1 }], [THROW_SECS, { emote: 'throw', seq: 2 }],
  [1.5, { snowed: 2 }], [1, { moving: true, emote: 'wave' }], [1, { aim: 1 }], [0.5, { emote: 'ring', dir: -1 }], [2, { moving: true, gait: 'skate' }]
];
for (const cold of [false, true]) {
  const a = createAnim();
  const pal = createPal();
  let t = 100, x = 300, last = null;
  draws('animation' + (cold ? ' in the cold' : ''), () => {
    for (const [secs, doing] of SCRIPT) {
      for (let f = 0; f < secs * 30; f++) {
        t += 1 / 30;
        if (doing.moving) x += 9;
        advance(a, { x, y: 700, s: 1, facing: 1, ...doing }, t);
        follow(pal, x - 68, 706, 1, doing.facing || 1, t, false);
        const p = poseOf(a, t, 3, cold);
        for (const [key, v] of Object.entries(p)) if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(key + ' is ' + v + ' while ' + JSON.stringify(doing));
        // Hands and feet move fast in a throw or a jump, but never teleport.
        if (last) for (const key of ['lhx', 'lhy', 'rhx', 'rhy', 'lfx', 'lfy', 'rfx', 'rfy']) if (Math.abs(p[key] - last[key]) > 48) throw new Error(key + ' jumps ' + Math.round(p[key] - last[key]) + ' while ' + JSON.stringify(doing));
        last = p;
        drawCritter(g, { x, y: 700, s: 1, species: 'hare', fur: 1, wear: {}, facing: 1, t, anim: a, cold, seed: 3 });
        for (const id of Object.keys(PALS)) drawPal(g, id, pal.x, pal.y, 1, pal.facing, t, false, pal);
      }
    }
  });
}
const fidgets = new Set();
for (let t = 0; t < 600; t += 0.25) { const f = fidgetAt(t, 4, true); if (f) fidgets.add(f.name); }
if (fidgets.size < 5) fail('standing critters only ever ' + [...fidgets].join(', '));

for (const c of CLOTHES) {
  if (!sim.SLOTS.includes(c.slot)) fail(c.id + ': unknown slot');
  draws(c.id, () => drawCritter(g, { x: 100, y: 200, s: 1, species: 'fox', fur: 0, wear: { [c.slot]: c.id }, facing: 1, t: 2 }));
}
for (const id of Object.keys(PALS)) draws(id, () => drawPal(g, id, 100, 100, 1, 1, 1, true));
for (const item of FURNITURE) {
  draws(item.id, () => {
    drawFurniture(g, item.id, 300, item.zone === 'wall' ? 300 : 700, 1);
    furnitureIcon({ width: 180, height: 140, getContext: () => g }, item);
  });
  const state = sim.newState({ name: 'Bot' });
  state.placed = [];
  state.furn[item.id] = 1;
  const got = sim.place(state, item.id, 800, item.zone === 'wall' ? 300 : 700);
  if (!got.ok) fail(item.id + ': cannot be placed (' + got.why + ')');
}
for (const w of WALLS) for (const f of FLOORS) draws(w.id + '/' + f.id, () => SCENES.cabin.back(g, { wall: w.id, floor: f.id, placed: [] }));
draws('snowman', () => { for (let i = 0; i <= sim.SNOWMAN_GOAL; i += 5) snowman(g, 500, 800, i, sim.SNOWMAN_GOAL); });

const start = Date.UTC(2026, 0, 1);
for (let day = 0; day < 400; day++) {
  const state = sim.newState({ name: 'Bot' });
  sim.ensureTasks(state, sim.dayKey(new Date(start + day * 86400000)));
  const ids = state.tasks.list.map((t) => t.id);
  if (ids.length !== 3 || new Set(ids).size !== 3 || ids.some((id) => !TASKS.some((t) => t.id === id))) { fail('day ' + day + ': bad jobs ' + ids.join()); break; }
}
if (new Set(STAMPS.map((s) => s.id)).size !== STAMPS.length) fail('two stamps share an id');
sim.newStamps(sim.newState({ name: 'Bot' }));

// A skate trail that crosses itself closes a loop.
const trail = [[0, 0], [100, 0], [200, 0], [200, 100], [100, 100], [100, 50], [100, -50]].map(([x, y]) => ({ x, y }));
if (!sim.findLoop(trail)) fail('a crossed trail does not close a loop');

for (const [id, create] of Object.entries(MINI)) {
  draws('mini ' + id, () => {
    const game = create({ seed: 7, look: { species: 'fox', fur: 0, wear: {} }, sound() {}, chime() {} });
    game.resize(720, 620);
    let t = 0;
    for (; t < 240 && !game.done; t += 1 / 30) {
      game.update(1 / 30);
      if (Math.round(t * 30) % 45 === 0) {
        // Poke it the way a player would, including a slingshot drag.
        game.down(360, 480, 'mouse');
        game.move(300, 560, true, 'mouse');
        game.up(300, 560, 'mouse');
        if (id === 'chime') for (let k = 1; k <= 6; k++) game.key('Digit' + k, true);
      }
      if (Math.round(t * 30) % 10 === 0) game.draw(g, t);
      if (!Number.isFinite(game.score)) throw new Error('score is ' + game.score);
    }
    if (!game.done) throw new Error('never finishes');
  });
}

if (W !== 1600 || H !== 900) fail('the scenes are painted for 1600x900');
if (failures) {
  console.error('check-cove: ' + failures + ' problem(s)');
  process.exit(1);
}
console.log('check-cove: ' + PLACE_IDS.length + ' places, ' + NEIGHBOURS.length + ' neighbours and ' + Object.keys(MINI).length + ' games check out');
