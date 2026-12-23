// The rules, bots and map, run without a browser: `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMap } from '../js/map/build.js';
import { HALF, wx, wz } from '../js/map/layout.js';
import { MAP_IDS } from '../js/map/maps/index.js';
import { Match, RULES, inSite, siteCentre } from '../js/sim/match.js';
import { WEAPONS, damageTo } from '../js/sim/weapons.js';
import { WEATHER } from '../js/sim/weather.js';

const maps = Object.fromEntries(MAP_IDS.map((id) => [id, buildMap(id)]));
const map = maps.bazaar;

const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/** A match with the bots switched off, so a test can move people itself. */
function quietMatch(on = map, options = {}) {
  const match = new Match({ map: on, spectate: true, rng: seeded(3), ...options });
  for (const a of match.actors) a.brain = null;
  return match;
}

function run(match, seconds, commands = new Map()) {
  for (let t = 0; t < seconds; t += 1 / 60) {
    for (const [actor, cmd] of commands) if (actor.alive) match.applyCommand(actor, { yaw: actor.yaw, pitch: 0, ...cmd }, 1 / 60);
    match.update(1 / 60);
  }
}

const place = (actor, spot) => Object.assign(actor.pos, { x: spot.x, y: 0, z: spot.z });

/** Play a match between bots to the end, checking everyone stays in bounds. */
function playOut(on, options) {
  const match = new Match({ map: on, spectate: true, ...options });
  let plants = 0;
  for (let tick = 0; tick < 60 * 60 * 30 && match.phase !== 'done'; tick++) {
    match.update(1 / 60);
    for (const e of match.drain()) if (e.type === 'planted') plants++;
    for (const a of match.actors) {
      assert.ok(Number.isFinite(a.pos.x + a.pos.y + a.pos.z), `${a.name} has a broken position`);
      assert.ok(Math.abs(a.pos.x) <= HALF && Math.abs(a.pos.z) <= HALF && a.pos.y > -0.01, `${a.name} left the map`);
    }
  }
  assert.equal(match.phase, 'done');
  assert.ok(plants > 0, 'the bomb was never planted');
  return match;
}

for (const id of MAP_IDS) {
  const on = maps[id];

  test(`${id}: every spawn can reach both bomb sites and the other side`, () => {
    const { nav } = quietMatch(on);
    const { spawns } = on.def;
    for (const team of ['raider', 'sentinel']) {
      for (const [col, row] of spawns[team]) {
        const from = [wx(col), wz(row)];
        for (const name of ['A', 'B']) {
          const to = siteCentre(on.def, name);
          assert.equal(inSite(on.def, to), name);
          assert.ok(nav.findPath(...from, to.x, to.z), `${team} ${col},${row} has no path to ${name}`);
        }
        const [c2, r2] = spawns[team === 'raider' ? 'sentinel' : 'raider'][0];
        assert.ok(nav.findPath(...from, wx(c2), wz(r2)));
      }
    }
  });

  test(`${id}: every place a bot is told to go can be reached`, () => {
    const { nav } = quietMatch(on);
    const [col, row] = on.def.spawns.raider[0];
    for (const [name, points] of Object.entries(on.def.points)) {
      points.forEach(([c, r], i) => {
        const path = nav.findPath(wx(col), wz(row), wx(c), wz(r));
        assert.ok(path, `${name} ${i} [${c}, ${r}] has no path`);
        const end = path[path.length - 1];
        assert.ok(Math.hypot(end.x - wx(c), end.z - wz(r)) < 1, `${name} ${i} [${c}, ${r}] is out of reach`);
      });
    }
  });

  test(`${id}: bots play a whole match and stay inside the map`, () => {
    const match = playOut(on, { rng: seeded(11) });
    assert.equal(Math.max(...match.score), RULES.toWin);
  });
}

for (const difficulty of ['easy', 'hard']) {
  test(`bots play a whole ${difficulty} match`, () => {
    playOut(map, { difficulty, rng: seeded(11) });
  });
}

test('thick weather shortens how far bots see', () => {
  assert.ok(WEATHER.fog.sight < WEATHER.rain.sight && WEATHER.rain.sight < WEATHER.clear.sight);
  const spotted = (sight) => {
    const match = new Match({ map, spectate: true, rng: seeded(5), sight });
    run(match, RULES.freeze + 0.1);
    const [raider, ...raiders] = match.alive('raider');
    const [sentinel, ...sentinels] = match.alive('sentinel');
    for (const a of [...raiders, ...sentinels]) a.alive = false;
    // 33 m apart down the long lane, the raider looking at the sentinel.
    place(raider, { x: wx(23.6), z: wz(22) });
    place(sentinel, { x: wx(23.6), z: wz(9) });
    sentinel.brain = null;
    raider.yaw = 0;
    match.strategy.spotted.length = 0;
    for (let t = 0; t < 0.4; t += 1 / 60) match.update(1 / 60);
    return match.strategy.spotted.length > 0;
  };
  assert.ok(spotted(Infinity));
  assert.ok(!spotted(WEATHER.fog.sight));
});

test('buying follows money, team and the buy window', () => {
  const match = quietMatch();
  const raider = match.alive('raider')[0];
  assert.equal(match.refusal(raider, 'ak'), 'Not enough money');
  raider.money = 5000;
  assert.equal(match.refusal(raider, 'm4'), 'Not for your team');
  assert.ok(match.buy(raider, 'ak'));
  assert.equal(raider.money, 5000 - WEAPONS.ak.price);
  assert.equal(raider.active, 'primary');
  run(match, RULES.freeze + RULES.buyWindow + 1);
  assert.equal(match.refusal(raider, 'armor'), 'Buy time is over');
});

test('a planted bomb explodes and pays the raiders', () => {
  const match = quietMatch();
  run(match, RULES.freeze + 0.1);
  const carrier = match.bomb.carrier;
  place(carrier, siteCentre(map.def, 'A'));
  run(match, RULES.plant + 0.2, new Map([[carrier, { use: true }]]));
  assert.equal(match.phase, 'planted');
  const [col, row] = map.def.spawns.sentinel[0];
  for (const a of match.actors) place(a, { x: wx(col), z: wz(row) });
  run(match, RULES.bomb + 0.2);
  assert.equal(match.bomb.state, 'exploded');
  assert.equal(match.scoreOf('raider'), 1);
});

test('a defender with a kit can defuse in time', () => {
  const match = quietMatch();
  run(match, RULES.freeze + 0.1);
  const carrier = match.bomb.carrier;
  place(carrier, siteCentre(map.def, 'B'));
  run(match, RULES.plant + 0.2, new Map([[carrier, { use: true }]]));
  const defender = match.alive('sentinel')[0];
  defender.kit = true;
  place(defender, match.bomb.pos);
  run(match, RULES.defuseKit + 0.2, new Map([[defender, { use: true }]]));
  assert.equal(match.bomb.state, 'defused');
  assert.equal(match.scoreOf('sentinel'), 1);
});

test('helmets and vests soften hits, head shots hurt most', () => {
  const bare = { armor: 0, helmet: false };
  const armoured = { armor: 100, helmet: true };
  const head = damageTo(bare, WEAPONS.ak, 'head', 0).damage;
  assert.ok(head >= 100);
  assert.ok(damageTo(armoured, WEAPONS.ak, 'head', 0).damage < head);
  assert.ok(damageTo(armoured, WEAPONS.ak, 'body', 0).damage < damageTo(bare, WEAPONS.ak, 'body', 0).damage);
  assert.ok(damageTo(bare, WEAPONS.ak, 'legs', 0).damage < damageTo(bare, WEAPONS.ak, 'body', 0).damage);
});
