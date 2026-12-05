// Nonogram helpers: clue extraction, a line solver, a uniqueness check and a
// random picture generator. Pure functions, no DOM, so they can be tested in Node.

export const EMPTY = 0;
export const FILLED = 1;
export const UNKNOWN = -1;

/** Run lengths of filled cells in a line (array of truthy/falsy). [] for none. */
export function lineClue(line) {
    const runs = [];
    let run = 0;
    for (let i = 0; i < line.length; i++) {
        if (line[i] === true || line[i] === 1) {
            run += 1;
        } else if (run > 0) {
            runs.push(run);
            run = 0;
        }
    }
    if (run > 0) runs.push(run);
    return runs;
}

/** Row and column clues for a boolean grid (grid[r][c]). */
export function gridClues(grid) {
    const rows = grid.length;
    const cols = grid[0].length;
    const rowClues = [];
    const colClues = [];
    for (let r = 0; r < rows; r++) rowClues.push(lineClue(grid[r]));
    for (let c = 0; c < cols; c++) {
        const col = [];
        for (let r = 0; r < rows; r++) col.push(grid[r][c]);
        colClues.push(lineClue(col));
    }
    return { rowClues, colClues };
}

export function sameClue(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
}

/**
 * Solve one line as far as the clue allows.
 * cells: array of UNKNOWN / EMPTY / FILLED. Returns a new array, or null on contradiction.
 */
export function solveLine(cells, clue) {
    const n = cells.length;
    const k = clue.length;
    // memo[i * (k + 1) + j]: 0 unknown, 1 possible, 2 impossible.
    // possible(i, j): cells i..n-1 can hold clues j..k-1.
    const memo = new Uint8Array((n + 2) * (k + 1));

    function blockFits(i, len) {
        if (i + len > n) return false;
        for (let x = i; x < i + len; x++) if (cells[x] === EMPTY) return false;
        if (i + len < n && cells[i + len] === FILLED) return false;
        return true;
    }

    function possible(i, j) {
        if (i >= n) return j === k;
        const key = i * (k + 1) + j;
        if (memo[key]) return memo[key] === 1;
        let ok = false;
        if (cells[i] !== FILLED && possible(i + 1, j)) ok = true;
        if (!ok && j < k && blockFits(i, clue[j]) && possible(i + clue[j] + 1, j + 1)) ok = true;
        memo[key] = ok ? 1 : 2;
        return ok;
    }

    if (!possible(0, 0)) return null;

    const canFill = new Uint8Array(n);
    const canEmpty = new Uint8Array(n);
    const seen = new Uint8Array((n + 2) * (k + 1));
    const stack = [[0, 0]];
    while (stack.length) {
        const [i, j] = stack.pop();
        if (i >= n) continue;
        const key = i * (k + 1) + j;
        if (seen[key]) continue;
        seen[key] = 1;
        if (cells[i] !== FILLED && possible(i + 1, j)) {
            canEmpty[i] = 1;
            stack.push([i + 1, j]);
        }
        if (j < k && blockFits(i, clue[j]) && possible(i + clue[j] + 1, j + 1)) {
            for (let x = i; x < i + clue[j]; x++) canFill[x] = 1;
            if (i + clue[j] < n) canEmpty[i + clue[j]] = 1;
            stack.push([i + clue[j] + 1, j + 1]);
        }
    }

    const out = cells.slice();
    for (let i = 0; i < n; i++) {
        if (canFill[i] && !canEmpty[i]) out[i] = FILLED;
        else if (canEmpty[i] && !canFill[i]) out[i] = EMPTY;
        else if (!canFill[i] && !canEmpty[i]) return null;
    }
    return out;
}

/**
 * Repeated line solving until nothing changes.
 * Returns { solved, grid, contradiction }. When solved is true the puzzle has
 * exactly one solution and it can be found without guessing.
 */
export function lineSolve(rowClues, colClues) {
    const rows = rowClues.length;
    const cols = colClues.length;
    const grid = [];
    for (let r = 0; r < rows; r++) grid.push(new Array(cols).fill(UNKNOWN));

    const rowDirty = new Array(rows).fill(true);
    const colDirty = new Array(cols).fill(true);
    let progress = true;

    while (progress) {
        progress = false;
        for (let r = 0; r < rows; r++) {
            if (!rowDirty[r]) continue;
            rowDirty[r] = false;
            const next = solveLine(grid[r], rowClues[r]);
            if (!next) return { solved: false, grid, contradiction: true };
            for (let c = 0; c < cols; c++) {
                if (next[c] !== grid[r][c]) {
                    grid[r][c] = next[c];
                    colDirty[c] = true;
                    progress = true;
                }
            }
        }
        for (let c = 0; c < cols; c++) {
            if (!colDirty[c]) continue;
            colDirty[c] = false;
            const line = [];
            for (let r = 0; r < rows; r++) line.push(grid[r][c]);
            const next = solveLine(line, colClues[c]);
            if (!next) return { solved: false, grid, contradiction: true };
            for (let r = 0; r < rows; r++) {
                if (next[r] !== grid[r][c]) {
                    grid[r][c] = next[r];
                    rowDirty[r] = true;
                    progress = true;
                }
            }
        }
    }

    let solved = true;
    for (let r = 0; r < rows && solved; r++) {
        for (let c = 0; c < cols; c++) {
            if (grid[r][c] === UNKNOWN) { solved = false; break; }
        }
    }
    return { solved, grid, contradiction: false };
}

/** True when the picture's clues lead to exactly this picture by logic alone. */
export function isUniquelySolvable(grid) {
    const { rowClues, colClues } = gridClues(grid);
    return lineSolve(rowClues, colClues).solved;
}

/** Small seeded PRNG (mulberry32). */
export function makeRng(seed) {
    let a = seed >>> 0;
    return function rng() {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function randomBlobGrid(size, rng) {
    const density = 0.5 + rng() * 0.15;
    const mirror = rng() < 0.4;
    let grid = [];
    for (let r = 0; r < size; r++) {
        const row = [];
        for (let c = 0; c < size; c++) row.push(rng() < density);
        grid.push(row);
    }
    // One smoothing pass turns noise into blobby, picture-like shapes.
    const smooth = [];
    for (let r = 0; r < size; r++) {
        const row = [];
        for (let c = 0; c < size; c++) {
            let on = 0;
            let total = 0;
            for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                    const nr = r + dr;
                    const nc = c + dc;
                    if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
                    total += 1;
                    if (grid[nr][nc]) on += 1;
                }
            }
            row.push(on * 2 > total || (on * 2 === total && grid[r][c]));
        }
        smooth.push(row);
    }
    grid = smooth;
    if (mirror) {
        for (let r = 0; r < size; r++) {
            for (let c = Math.ceil(size / 2); c < size; c++) grid[r][c] = grid[r][size - 1 - c];
        }
    }
    return grid;
}

/**
 * Random picture whose clues have a single solution reachable by line logic.
 * Deterministic for a given (size, seed).
 */
export function generatePuzzle(size, seed) {
    const rng = makeRng(seed);
    let last = null;
    for (let attempt = 0; attempt < 400; attempt++) {
        const grid = randomBlobGrid(size, rng);
        let filled = 0;
        for (const row of grid) for (const v of row) if (v) filled += 1;
        const ratio = filled / (size * size);
        if (ratio < 0.3 || ratio > 0.8) continue;
        last = grid;
        if (isUniquelySolvable(grid)) return { grid, attempts: attempt + 1 };
    }
    // Practically unreachable; fall back to repairing the last candidate by
    // filling every cell the solver could not decide (keeps a unique answer).
    const grid = last || randomBlobGrid(size, rng);
    for (let guard = 0; guard < size * size; guard++) {
        const { rowClues, colClues } = gridClues(grid);
        const res = lineSolve(rowClues, colClues);
        if (res.solved) break;
        let fixed = false;
        for (let r = 0; r < size && !fixed; r++) {
            for (let c = 0; c < size && !fixed; c++) {
                if (res.grid[r][c] === UNKNOWN) {
                    grid[r][c] = !grid[r][c];
                    fixed = true;
                }
            }
        }
    }
    return { grid, attempts: -1 };
}
