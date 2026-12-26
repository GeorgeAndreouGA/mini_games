import test from 'node:test';
import assert from 'node:assert/strict';
import { playStory, playRandom } from '../scripts/solver.mjs';

test('the whole story can be played through, at a profit', () => {
  const log = playStory(11);
  assert.equal(log.failed.length, 0, log.failed.join('\n'));
  assert.equal(log.done, 18);
});

test('every kind of everyday job can be finished at a profit', () => {
  const log = playRandom(60);
  assert.equal(log.failed.length, 0, log.failed.slice(0, 8).join('\n'));
});
