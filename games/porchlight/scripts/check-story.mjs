// Build-time check: every map is walkable and every chapter can be finished.
// A simple bot plays each story through the same rules the browser uses.
import { MAPS, NEEDS, TRAITS } from '../js/porch-data.js';
import { Sim, newState, MIN_PER_SEC } from '../js/porch-sim.js';

const verbose = process.argv.includes('--verbose');
let failed = false;
const fail = msg => { failed = true; console.error('  FAIL ' + msg); };

function checkMap(map) {
  const state = newState(map.id, { name: 'Bot', look: {}, trait: 'early' });
  // Turn on everything that appears later so it gets checked too.
  state.flags = { record: true, shack: true };
  const sim = new Sim(state);
  for (const o of sim.objects) {
    if (!o.def.actions.length) continue;
    const tiles = sim.useTiles(o);
    if (!tiles.length || !sim.path(state.hero, tiles)) fail(map.id + ': cannot reach ' + o.id);
  }
  for (const npc of map.npcs) {
    const [x, y, w, h] = npc.area;
    let open = 0;
    for (let j = y; j < y + h; j++) {
      for (let i = x; i < x + w; i++) if (sim.walkable(i, j) && sim.path(state.hero, [{ x: i, y: j }])) open++;
    }
    if (open < 2) fail(map.id + ': ' + npc.id + ' has nowhere to stand');
    const start = state.npcs.find(n => n.id === npc.id);
    if (!sim.walkable(start.x, start.y)) fail(map.id + ': ' + npc.id + ' starts inside something at ' + start.x + ',' + start.y);
  }
  if (!sim.walkable(map.home.x, map.home.y)) fail(map.id + ': home tile is blocked');
}

function play(map, trait) {
  const state = newState(map.id, { name: 'Bot', look: {}, trait }, 7);
  const sim = new Sim(state);
  let real = 0, faints = 0, lastStep = 0;
  const limit = 25 * 1440;
  while (!state.done && state.t < limit) {
    if (!state.cur && !state.queue.length) {
      const n = state.needs;
      const low = NEEDS.slice().sort((a, b) => n[a] - n[b])[0];
      const night = sim.hour >= 23 || sim.hour < 5;
      let plan = null;
      if (night && n.energy < 70) plan = sim.suggestNeed('energy');
      if (!plan && n[low] < 30) plan = sim.suggestNeed(low);
      if (!plan && sim.step) {
        for (let i = 0; i < sim.step.objectives.length && !plan; i++) plan = sim.suggestObjective(i);
      }
      if (!plan && n[low] < 75) plan = sim.suggestNeed(low);
      if (!plan) plan = sim.suggestNeed('fun');
      if (plan) sim.enqueue(plan);
    }
    real += 1 / (MIN_PER_SEC * sim.clockBoost());
    sim.tick(1);
    for (const e of sim.drain()) {
      if (e.type === 'toast' && /dozed|brought/.test(e.text)) faints++;
      if (e.type === 'step' && verbose) console.log('    day ' + sim.day + ' ' + (sim.hour | 0) + 'h  done: ' + e.title + '  $' + state.money);
    }
    lastStep = state.step;
  }
  if (!state.done) {
    fail(map.id + ' (' + trait + '): stuck at step ' + (lastStep + 1) + ' "' + sim.step.title + '" money=$' + state.money +
      ' needs=' + NEEDS.map(k => k + ':' + Math.round(state.needs[k])).join(' ') + ' inv=' + JSON.stringify(state.inv));
    return null;
  }
  return { days: state.done.days, stars: state.done.stars, secs: Math.round(real), faints };
}

/* Stopping a job before it finishes must not lose what was paid for it. */
function checkCancel() {
  const state = newState('harbor', { name: 'Bot', look: {}, trait: 'cook' }, 3);
  const sim = new Sim(state);
  state.money = 200;
  const shack = sim.objects.find(o => o.type === 'shack');
  sim.enqueue({ target: shack.id, action: 'repair' });
  for (let i = 0; i < 600 && !(state.cur && state.cur.phase === 'act'); i++) sim.tick(1);
  if (state.money !== 90) fail('cancel: repair did not start');
  sim.cancel(0);
  if (state.money !== 200 || state.flags.shack) fail('cancel: repair money was not returned, $' + state.money);
  state.inv.fish = 1;
  const grill = sim.objects.find(o => o.type === 'grill');
  sim.enqueue({ target: grill.id, action: 'grill' });
  for (let i = 0; i < 600 && !(state.cur && state.cur.phase === 'act'); i++) sim.tick(1);
  if (state.inv.fish !== 0) fail('cancel: grilling did not start');
  sim.clearQueue();
  if (state.inv.fish !== 1) fail('cancel: the fish was not returned');
}

checkCancel();
for (const map of MAPS) {
  checkMap(map);
  const rows = [];
  for (const trait of Object.keys(TRAITS)) {
    const r = play(map, trait);
    if (r) rows.push(trait + ' day ' + r.days + ' (' + r.stars + '★, ' + Math.floor(r.secs / 60) + ':' + String(r.secs % 60).padStart(2, '0') + ' at 1x' + (r.faints ? ', ' + r.faints + ' faints' : '') + ')');
  }
  console.log(map.name + ' (par ' + map.par + '): ' + rows.join(' | '));
}

if (failed) process.exit(1);
console.log('Story check passed.');
