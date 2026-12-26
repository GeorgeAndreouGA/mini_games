import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/sim/career.js';
import { solve } from '../scripts/solver.mjs';

test('a new career starts on day 1 with cash and one tutorial email', () => {
  const s = C.newCareer(1);
  assert.equal(s.day, 1);
  assert.equal(s.cash, 600);
  assert.deepEqual(s.inbox.map((o) => o.id), ['s1']);
});

test('next-day parts arrive when the day ends; express arrive at once', () => {
  const s = C.newCareer(2);
  assert.equal(C.order(s, ['ram-8'], 'next').ok, true);
  assert.equal(s.inventory.length, 0);
  assert.equal(s.cash, 600 - 22 - 8);
  C.endDay(s);
  assert.equal(s.inventory.length, 1);
  C.order(s, ['ram-8'], 'express');
  assert.equal(s.inventory.length, 2);
});

test('parts above your level and orders you cannot pay for are refused', () => {
  const s = C.newCareer(3);
  assert.match(C.order(s, ['gpu-k9'], 'next').reason, /level/i);
  assert.match(C.order(s, Array(40).fill('gpu-k4'), 'next').reason, /afford/i);
});

test('finishing every objective pays, gives xp and a five star review', () => {
  const s = C.newCareer(4);
  const job = C.accept(s, 's1').job;
  const before = s.cash;
  solve(s, job);
  const r = C.finish(s, job.id);
  assert.equal(r.success, true, JSON.stringify(r.results));
  assert.ok(s.cash > before);
  assert.equal(r.stars, 5);
  assert.ok(s.xp > 0);
  assert.ok(s.inbox.some((o) => o.id === 's2'), 'the next mission arrives');
});

test('handing back unfinished work pays nothing and costs reputation', () => {
  const s = C.newCareer(5);
  const job = C.accept(s, 's1').job;
  const r = C.finish(s, job.id);
  assert.equal(r.success, false);
  assert.equal(r.stars, 1);
  assert.equal(s.cash, 600);
});

test('rent comes out every seventh day', () => {
  const s = C.newCareer(6);
  for (let i = 0; i < 6; i++) C.endDay(s);
  assert.equal(s.day, 7);
  assert.ok(s.cash < 600);
});

test("a customer's parts cannot be sold or moved into another machine", () => {
  const s = C.newCareer(7);
  const job = C.accept(s, 's1').job;
  job.pc.panel = 'open';
  C.unplug(s, job, 'pwr-ssd1'); C.unplug(s, job, 'data-ssd1');
  while (job.pc.screws.ssd1) C.unscrew(s, job, 'ssd1');
  assert.equal(C.removeToStorage(s, job, 'ssd1').ok, true);
  assert.equal(C.sell(s, s.inventory[0].uid).ok, false);
});

test('a saved career loads back the same', () => {
  const s = C.newCareer(8);
  C.order(s, ['ram-8'], 'express');
  C.accept(s, 's1');
  const again = C.load(C.save(s));
  assert.equal(again.cash, s.cash);
  assert.equal(again.active.length, 1);
  assert.equal(again.inventory.length, 1);
});
