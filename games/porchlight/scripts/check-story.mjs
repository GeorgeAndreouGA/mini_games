// Build-time check: every town is walkable and every chapter can be finished.
// A simple bot plays each story through the same rules the browser uses.
// Also that everything you can do has an animation.
import { ACTIONS, JOBS, NEEDS, SOCIAL, TRAITS } from '../js/porch-data.js';
import { ACTION_MOVE, JOB_MOVE, REPLY_MOVE, hasMove, moveFor, poseAt, skeleton } from '../js/porch-anim.js';
import { MAPS } from '../js/porch-maps.js';
import { Sim, newState, MIN_PER_SEC } from '../js/porch-sim.js';
import { EMOTES, PARTY, START_MONEY, offer, progress, wanted } from '../js/porch-together.js';

const verbose = process.argv.includes('--verbose');
const only = process.argv.find(a => MAPS.some(m => m.id === a));
let failed = false;
const fail = msg => { failed = true; console.error('  FAIL ' + msg); };

function checkMap(map) {
  const state = newState(map.id, { name: 'Bot', look: {}, trait: 'early' });
  state.flags = { shack: true };
  const sim = new Sim(state);
  for (const o of sim.objects) {
    if (!o.def.actions.length && !o.job) continue;
    const tiles = sim.useTiles(o);
    if (!tiles.length || !sim.path(state.hero, tiles)) fail(map.id + ': cannot reach ' + o.id + ' at ' + o.x + ',' + o.y);
  }
  for (const npc of map.npcs) {
    for (const [hour, [x, y, w, h]] of npc.plan) {
      let open = 0;
      for (let j = y; j < y + h; j++) {
        for (let i = x; i < x + w; i++) if (sim.walkable(i, j) && sim.path(state.hero, [{ x: i, y: j }])) open++;
      }
      if (open < 2) fail(map.id + ': ' + npc.id + ' has nowhere to stand at ' + hour + 'h');
    }
  }
  if (!sim.walkable(map.home.x, map.home.y)) fail(map.id + ': home tile is blocked');
  // Two objects must never share a tile.
  const used = new Map();
  for (const o of sim.objects) {
    if (o.def.flat) continue;
    for (let j = o.y; j < o.y + o.d; j++) {
      for (let i = o.x; i < o.x + o.w; i++) {
        const k = i + ',' + j;
        if (used.has(k)) fail(map.id + ': ' + o.id + ' overlaps ' + used.get(k) + ' at ' + k);
        used.set(k, o.id);
        if (i >= map.w || j >= map.h || sim.floor[j][i] === 'water' && !['boat', 'rock'].includes(o.type)) fail(map.id + ': ' + o.id + ' is off the ground at ' + k);
      }
    }
  }
  // The spare room must have space for every piece of furniture at once.
  state.money = 100000;
  const want = sim.wares().filter(id => !['cloudbed', 'rainshower', 'chefstove', 'bike', 'rod', 'can', 'basket'].includes(id));
  for (const id of want) {
    sim.buy(id);
    if (!sim.autoPlace(id)) fail(map.id + ': no room at home for ' + id);
  }
  if (!sim.houseReachable()) fail(map.id + ': furniture walls something off');
  for (const id of state.home.map(f => f.id)) sim.pickUp(id);
  if (state.home.length) fail(map.id + ': furniture would not pick up');
}

/* Stopping a job before it finishes must not lose what was paid for it. */
function checkCancel() {
  const state = newState('harbor', { name: 'Bot', look: {}, trait: 'cook' }, 3);
  const sim = new Sim(state);
  state.money = 200;
  const shack = sim.objects.find(o => o.type === 'shack');
  sim.enqueue({ target: shack.id, action: 'repair' });
  for (let i = 0; i < 900 && !(state.cur && state.cur.phase === 'act'); i++) sim.tick(1);
  if (state.money !== 50) fail('cancel: repair did not start, $' + state.money);
  sim.cancel(0);
  if (state.money !== 200 || state.flags.shack) fail('cancel: repair money was not returned, $' + state.money);
  state.inv.fish = 1;
  const grill = sim.objects.find(o => o.type === 'grill');
  sim.enqueue({ target: grill.id, action: 'grill' });
  for (let i = 0; i < 900 && !(state.cur && state.cur.phase === 'act'); i++) sim.tick(1);
  if (state.inv.fish !== 0) fail('cancel: grilling did not start');
  sim.clearQueue();
  if (state.inv.fish !== 1) fail('cancel: the fish was not returned');
}

function play(map, trait, seed) {
  const state = newState(map.id, { name: 'Bot', look: {}, trait }, seed);
  const sim = new Sim(state);
  let real = 0, faints = 0, want = null, take = false;
  const limit = 40 * 1440;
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
      // Nothing to do for the story: go to work, then look after yourself.
      if (!plan && state.job && state.daily.shift !== sim.day) plan = sim.planAction(['workshift'], 9);
      if (!plan && n[low] < 75) plan = sim.suggestNeed(low);
      if (!plan) plan = sim.suggestNeed('fun');
      if (plan && plan.place) {
        if (!sim.autoPlace(plan.place)) { fail(map.id + ': could not place ' + plan.place); break; }
      } else if (plan) {
        want = plan.want || null;
        take = !!plan.takeErrand;
        sim.enqueue({ target: plan.target, action: plan.action });
      }
    }
    real += 1 / (MIN_PER_SEC * sim.clockBoost());
    sim.tick(1);
    for (const e of sim.drain()) {
      if (e.type === 'toast' && /dozed|brought/.test(e.text)) faints++;
      if (e.type === 'shop' && want) { if (sim.buy(want)) want = null; }
      if (e.type === 'errands' && take) {
        const list = sim.errandList();
        // Deliveries that are already in the bag first, then whatever is quickest.
        const pick = list.find(x => x.type === 'deliver' && state.inv[x.item] >= x.n && !state.errandsTaken[x.index]) ||
          [list[2], list[1], list[0]].find(x => !state.errandsTaken[x.index]);
        if (pick) sim.takeErrand(pick.index);
        take = false;
      }
      if (e.type === 'step' && verbose) console.log('    day ' + sim.day + ' ' + (sim.hour | 0) + 'h  done: ' + e.title + '  $' + state.money);
    }
  }
  if (!state.done) {
    fail(map.id + ' (' + trait + '): stuck at step ' + (state.step + 1) + ' "' + sim.step.title + '" day ' + sim.day + ' money=$' + state.money + ' job=' + state.job +
      ' needs=' + NEEDS.map(k => k + ':' + Math.round(state.needs[k])).join(' ') + ' inv=' + JSON.stringify(state.inv) + ' prog=' + JSON.stringify(sim.step.objectives.map((o, i) => sim.objectiveProgress(o, i))) + ' errand=' + JSON.stringify(state.errand));
    return null;
  }
  return { days: state.done.days, stars: state.done.stars, secs: Math.round(real), faints };
}

/* A shared town: one player alone must be able to fill every party round. */
function party(map) {
  const state = newState(map.id, { name: 'Bot', look: {}, trait: 'chatty' }, 11);
  state.together = true;
  state.money = START_MONEY;
  const sim = new Sim(state);
  const shared = {};
  const times = [];
  let real = 0, since = 0;
  while (times.length < PARTY[map.id].length && real < 45 * 60) {
    const prog = progress(map.id, shared);
    if (prog.round > times.length) { times.push(Math.round(real - since)); since = real; continue; }
    for (const o of offer(state.inv, prog)) { state.inv[o.item] -= o.n; shared[o.key] = (shared[o.key] || 0) + o.n; }
    if (!state.cur && !state.queue.length) {
      const low = NEEDS.slice().sort((a, b) => state.needs[a] - state.needs[b])[0];
      let plan = state.needs[low] < 25 ? sim.suggestNeed(low) : null;
      for (const item of wanted(state.inv, progress(map.id, shared))) if (!plan) plan = sim.planItem(item, 0);
      if (!plan) plan = sim.suggestNeed(low);
      if (plan && plan.target) sim.enqueue({ target: plan.target, action: plan.action });
    }
    real += 1 / MIN_PER_SEC;
    sim.tick(1);
    sim.drain();
  }
  if (times.length < PARTY[map.id].length) fail(map.id + ': party round ' + (times.length + 1) + ' cannot be filled: ' + JSON.stringify(progress(map.id, shared).goals) + ' inv=' + JSON.stringify(state.inv) + ' money=$' + state.money);
  else console.log(map.name + ' together, one player: rounds take ' + times.map(t => Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0')).join(', '));
}

function checkMoves() {
  for (const id of Object.keys(ACTIONS)) if (!ACTION_MOVE[id]) fail('no animation for action ' + id);
  const moves = new Set(['idle', 'walk', 'sit', 'lie', 'collapse', 'listen', 'arcade', 'browse', 'stretch']);
  for (const id of [...Object.keys(ACTIONS), ...Object.keys(SOCIAL)]) {
    for (const seated of [true, false]) moves.add(moveFor(id, { seated }));
  }
  for (const id of Object.keys(JOBS)) {
    if (!JOB_MOVE[id]) fail('no animation for job ' + id);
    else moves.add(moveFor('workshift', { job: id }));
  }
  for (const e of EMOTES) moves.add(e.id);
  for (const id of Object.values(REPLY_MOVE)) moves.add(id);
  for (const move of moves) {
    if (!hasMove(move)) { fail('unknown animation ' + move); continue; }
    for (let i = 0; i <= 100; i++) {
      const pose = poseAt(move, i * 0.11, i / 100, { fidget: true, seed: i, pace: (i % 3) / 2 });
      const j = skeleton(pose);
      const points = [j.head, j.neck, ...[j.armL, j.armR, j.legL, j.legR].flatMap(l => [l.root, l.joint, l.end])];
      if (points.flat().some(v => !Number.isFinite(v))) { fail('animation ' + move + ' breaks at step ' + i); break; }
    }
  }
}

checkMoves();
checkCancel();
for (const map of MAPS) {
  if (only && map.id !== only) continue;
  checkMap(map);
  const rows = [];
  Object.keys(TRAITS).forEach((trait, i) => {
    const r = play(map, trait, 7 + i * 1013);
    if (r) rows.push(trait + ' day ' + r.days + ' (' + r.stars + '★, ' + Math.floor(r.secs / 60) + ':' + String(r.secs % 60).padStart(2, '0') + ' at 1x' + (r.faints ? ', ' + r.faints + ' faints' : '') + ')');
  });
  console.log(map.name + ' (par ' + map.par + '): ' + rows.join(' | '));
  party(map);
}

if (failed) process.exit(1);
console.log('Story check passed.');
