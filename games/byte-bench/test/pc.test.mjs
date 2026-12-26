import test from 'node:test';
import assert from 'node:assert/strict';
import { createPC, buildPC, makeItem, install, remove, screw, unscrewAll, latch, applyPaste, plug, unplug, requiredCables } from '../js/sim/pc.js';
import { boot, temps, stress, benchmark } from '../js/sim/checks.js';

const rig = (over = {}) => buildPC({
  case: 'case-mesh', board: 'mb-b5n', cpu: 'cpu-n5-500', cooler: 'cool-tower', ram: ['ram5-16', 'ram5-16'],
  gpu: 'gpu-550', psu: 'psu-650', m2: ['m2-1t'], fans: ['fan-120', 'fan-120', 'fan-120'], ...over
});

test('nothing inside can be touched with the side panel closed', () => {
  const pc = rig();
  assert.equal(remove(pc, 'ram2').ok, false);
  pc.panel = 'open';
  assert.equal(remove(pc, 'ram2').ok, true);
});

test('a processor for the wrong socket is refused with the reason', () => {
  const pc = createPC('case-mesh'); pc.panel = 'open';
  install(pc, 'board', makeItem('mb-b5n'));
  latch(pc, false);
  const r = install(pc, 'cpu', makeItem('cpu-c5-700'));
  assert.equal(r.ok, false);
  assert.match(r.reason, /socket/i);
  assert.equal(install(pc, 'cpu', makeItem('cpu-n5-500')).ok, true);
});

test('the processor goes in only with the lever open and comes out only with the cooler off', () => {
  const pc = createPC('case-mesh'); pc.panel = 'open';
  install(pc, 'board', makeItem('mb-b5n'));
  assert.match(install(pc, 'cpu', makeItem('cpu-n5-500')).reason, /lever/i);
  latch(pc, false);
  install(pc, 'cpu', makeItem('cpu-n5-500'));
  assert.match(install(pc, 'cooler', makeItem('cool-tower')).reason, /lever/i);
  latch(pc, true);
  applyPaste(pc, 0.55, 'paste-std');
  install(pc, 'cooler', makeItem('cool-tower'));
  assert.match(remove(pc, 'cpu').reason, /cooler/i);
});

test('size limits: long card, tall cooler, wrong power supply shape, ATX board in a small case', () => {
  const office = createPC('case-office'); office.panel = 'open';
  assert.match(install(office, 'board', makeItem('mb-b5')).reason, /fit/i);
  install(office, 'board', makeItem('mb-h5'));
  assert.match(install(office, 'gpu', makeItem('gpu-750')).reason, /long/i);
  latch(office, false); install(office, 'cpu', makeItem('cpu-c5-560')); latch(office, true);
  assert.match(install(office, 'cooler', makeItem('cool-twin')).reason, /tall/i);
  const cube = createPC('case-cube'); cube.panel = 'open';
  assert.match(install(cube, 'psu', makeItem('psu-650')).reason, /SFX/);
});

test('a screwed-down board with plugs in cannot be lifted out', () => {
  const pc = rig(); pc.panel = 'open';
  assert.equal(remove(pc, 'board').ok, false);
  for (const s of ['gpu']) { for (const c of requiredCables(pc)) if (c.slot === s) unplug(pc, c.id); unscrewAll(pc, s); remove(pc, s); }
  for (const c of requiredCables(pc)) unplug(pc, c.id);
  unscrewAll(pc, 'cooler'); remove(pc, 'cooler'); latch(pc, false); remove(pc, 'cpu');
  remove(pc, 'ram2'); remove(pc, 'ram4'); unscrewAll(pc, 'm2a'); remove(pc, 'm2a');
  assert.match(remove(pc, 'board').reason, /screw/i);
  unscrewAll(pc, 'board');
  assert.equal(remove(pc, 'board').ok, true);
});

test('screws are driven one at a time', () => {
  const pc = createPC('case-mesh'); pc.panel = 'open';
  install(pc, 'board', makeItem('mb-b5n'));
  const r = screw(pc, 'board');
  assert.equal(r.done, 1);
  assert.equal(r.total, 6);
});

test('a finished build boots to the desktop', () => {
  const b = boot(rig());
  assert.equal(b.ok, true, b.title + ' ' + b.detail);
});

test('each missing connection gives its own symptom', () => {
  const sym = (fn) => { const pc = rig(); pc.panel = 'open'; fn(pc); return boot(pc); };
  assert.equal(sym((p) => unplug(p, 'atx24')).stage, 'power');
  assert.equal(sym((p) => unplug(p, 'front')).stage, 'button');
  assert.equal(sym((p) => unplug(p, 'eps')).stage, 'cpupower');
  assert.equal(sym((p) => unplug(p, 'pcie')).stage, 'gpupower');
  assert.equal(sym((p) => { p.slots.ram2 = undefined; p.slots.ram4 = undefined; }).stage, 'ram');
  assert.equal(sym((p) => { p.slots.m2a.os = false; }).stage, 'noboot');
});

test('a dead supply gives nothing; a weak one only dies under load', () => {
  const dead = rig(); dead.slots.psu.fault = 'dead';
  assert.equal(boot(dead).stage, 'power');
  const weak = rig(); weak.slots.psu.fault = 'weak';
  assert.equal(boot(weak).ok, true);
  assert.match(stress(weak).reason, /shut/i);
});

test('faulty memory: dead stick beeps at start, flaky stick crashes under stress', () => {
  const dead = rig(); dead.slots.ram2.fault = 'dead';
  assert.equal(boot(dead).stage, 'ram');
  const flaky = rig(); flaky.slots.ram4.fault = 'flaky';
  assert.equal(boot(flaky).ok, true);
  assert.equal(stress(flaky).ok, false);
});

test('paste matters: none at all overheats, dried paste runs hot, fresh is cool', () => {
  const fresh = rig();
  const bare = rig(); bare.paste = null;
  const dry = rig(); dry.paste.dried = true;
  assert.ok(temps(bare, 1).cpu > 100);
  assert.ok(temps(dry, 1).cpu > temps(fresh, 1).cpu + 10);
  assert.ok(temps(fresh, 1).cpu < 80);
  assert.equal(stress(bare).ok, false);
});

test('dead fans and dust push temperatures up', () => {
  const a = temps(rig(), 1).cpu;
  const dusty = rig(); dusty.dust = 90;
  const broken = rig(); broken.slots.fanF1.fault = 'dead'; broken.slots.fanF2.fault = 'dead';
  assert.ok(temps(dusty, 1).cpu > a + 5);
  assert.ok(temps(broken, 1).cpu > a + 4);
});

test('two sticks in A2 and B2 beat two sticks in A1 and A2', () => {
  const good = rig();
  const bad = rig();
  bad.slots.ram1 = bad.slots.ram4; bad.slots.ram4 = undefined;
  assert.ok(benchmark(good).score > benchmark(bad).score);
});

test('overclocking adds score until the chip gives up', () => {
  const pc = rig();
  const stock = benchmark(pc).score;
  pc.bios.clock = 4.35; pc.bios.volt = 1.3;
  assert.ok(benchmark(pc).score > stock);
  assert.equal(stress(pc).ok, true);
  pc.bios.clock = 5.6;
  assert.equal(stress(pc).ok, false);
});

test('a custom loop only cools when every piece is fitted and filled', () => {
  const pc = rig({ case: 'case-tower', cooler: 'loop-cpublock', rad: 'loop-rad360', pump: 'loop-pump', tubes: 'loop-tubes', coolant: 'cyan', cpu: 'cpu-n9-590', psu: 'psu-850' });
  assert.equal(boot(pc).ok, true);
  assert.ok(temps(pc, 1).cpu < 80);
  pc.coolant = null;
  assert.ok(temps(pc, 1).cpu > 100);
});
