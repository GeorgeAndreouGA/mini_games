// Verifies every bundled puzzle has one solution reachable by line logic,
// and that the random generator produces unique puzzles. Run: npm run check
import { PUZZLES, puzzleGrid } from '../js/pixel-puzzles.mjs';
import { isUniquelySolvable, gridClues, lineSolve, generatePuzzle, UNKNOWN } from '../js/pixel-solver.mjs';

let failed = 0;
const ids = new Set();
for (const p of PUZZLES) {
  if (ids.has(p.id)) { console.error(`duplicate id ${p.id}`); failed++; }
  ids.add(p.id);
  if (p.rows.length !== p.size || p.rows.some((r) => r.length !== p.size)) {
    console.error(`${p.id}: wrong dimensions`); failed++; continue;
  }
  for (const ch of p.rows.join('')) {
    if (ch !== '.' && !p.palette[ch]) { console.error(`${p.id}: no colour for '${ch}'`); failed++; break; }
  }
  const grid = puzzleGrid(p);
  if (!isUniquelySolvable(grid)) {
    const { rowClues, colClues } = gridClues(grid);
    const res = lineSolve(rowClues, colClues);
    console.error(`${p.id}: NOT uniquely line-solvable`);
    console.error(res.grid.map((row) => row.map((v) => (v === UNKNOWN ? '?' : v ? '#' : '.')).join('')).join('\n'));
    failed++;
  } else {
    console.log(`ok  ${p.id} (${p.size}x${p.size})`);
  }
}

for (const size of [5, 10, 15]) {
  let fallback = 0; let total = 0; const t0 = Date.now();
  for (let seed = 1; seed <= 40; seed++) {
    const { grid, attempts } = generatePuzzle(size, seed * 7919);
    total += attempts > 0 ? attempts : 0;
    if (attempts < 0) fallback++;
    if (!isUniquelySolvable(grid)) { console.error(`random ${size} seed ${seed} not unique`); failed++; }
  }
  console.log(`random ${size}x${size}: 40 puzzles, avg attempts ${(total / 40).toFixed(1)}, fallbacks ${fallback}, ${Date.now() - t0}ms`);
}

if (failed) { console.error(`${failed} problem(s)`); process.exit(1); }
console.log('all puzzles valid');
