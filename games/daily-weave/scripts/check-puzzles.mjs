// Build-time safety net for the daily generator. Every puzzle must be
//  - the same every time it is generated (players share one puzzle per day),
//  - a valid grid with exactly one answer (checked by brute force),
//  - solvable by logic alone at its stated tier (no guessing).
// A change that alters day #1's puzzle would also break saved games, so a
// fingerprint of it is pinned below: update it on purpose, never by accident.
import {
  EPOCH_KEY, addDays, computeStreaks, configFor, countSolutions, dayNumber,
  findViolations, generatePuzzle, hashStr, nextForced, solveLogic, weekday
} from '../js/weave-engine.js';

const DAYS = 70; // ten full weeks, so every weekday and size is covered
const DAY_ONE_FINGERPRINT = '44f176ce';

let failures = 0;
const fail = (msg) => { failures++; console.error('FAIL: ' + msg); };

let key = EPOCH_KEY;
const seen = new Set();
for (let d = 0; d < DAYS; d++) {
  const a = generatePuzzle(key);
  const b = generatePuzzle(key);
  const cfg = configFor(key);
  const tag = `${key} (${cfg.label} ${cfg.n}x${cfg.n})`;

  if (a.puzzle.join('') !== b.puzzle.join('') || a.solution.join('') !== b.solution.join('')) fail(`${tag}: not deterministic`);
  if (a.n !== cfg.n || a.puzzle.length !== cfg.n * cfg.n) fail(`${tag}: wrong size`);
  if (findViolations(a.solution, a.n).size) fail(`${tag}: solution breaks a rule`);
  if (a.solution.some((v) => v !== 1 && v !== 2)) fail(`${tag}: solution not full`);
  if (a.puzzle.some((v, i) => v && v !== a.solution[i])) fail(`${tag}: givens disagree with the solution`);
  if (a.givens < cfg.floor || a.givens !== a.puzzle.filter(Boolean).length) fail(`${tag}: given count off`);
  if (countSolutions(a.puzzle, a.n, 2) !== 1) fail(`${tag}: not exactly one solution`);
  const logic = solveLogic(a.puzzle, a.n, a.tier);
  if (!logic.solved || logic.grid.some((v, i) => v !== a.solution[i])) fail(`${tag}: needs more than tier ${a.tier} logic`);
  const hint = nextForced(a.puzzle, a.n);
  if (!hint || a.solution[hint.i] !== hint.v) fail(`${tag}: hint helper gave a wrong cell`);
  if (seen.has(a.puzzle.join(''))) fail(`${tag}: repeats an earlier puzzle`);
  seen.add(a.puzzle.join(''));
  key = addDays(key, 1);
}

// Dates and streaks
if (dayNumber(EPOCH_KEY) !== 1 || dayNumber('2026-12-14') !== 3) fail('day numbers');
if (addDays('2026-12-31', 1) !== '2027-01-01' || addDays('2027-03-01', -1) !== '2027-02-28') fail('addDays');
if (weekday('2026-12-14') !== 1) fail('weekday');
const run = { '2026-12-10': { on: 1 }, '2026-12-11': { on: 1 }, '2026-12-12': { on: 1 }, '2026-12-08': { on: 1 }, '2026-12-09': { on: 0 } };
const s = computeStreaks(run, '2026-12-12');
if (s.current !== 3 || s.best !== 3) fail(`streaks ${JSON.stringify(s)}`);
if (computeStreaks(run, '2026-12-13').current !== 3) fail('streak survives until the day is over');
if (computeStreaks(run, '2026-12-14').current !== 0) fail('streak breaks after a missed day');

const fp = hashStr(generatePuzzle(EPOCH_KEY).puzzle.join('') + generatePuzzle(EPOCH_KEY).solution.join('')).toString(16);
if (DAY_ONE_FINGERPRINT !== '' && DAY_ONE_FINGERPRINT !== fp) {
  fail(`day #1 changed: fingerprint is now ${fp}`);
}

if (failures) {
  console.error(`${failures} problem(s) found`);
  process.exit(1);
}
console.log(`weave check passed: ${DAYS} days from ${EPOCH_KEY} (day #1 fingerprint ${fp})`);
