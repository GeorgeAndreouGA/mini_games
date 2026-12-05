// Sudoku engine: grid generation, uniqueness check, conflict detection.
// Grids are flat arrays of 81 numbers, 0 = empty.

export const DIFFICULTIES = {
    easy: { label: 'Easy', minGivens: 38, maxGivens: 42 },
    medium: { label: 'Medium', minGivens: 30, maxGivens: 34 },
    hard: { label: 'Hard', minGivens: 24, maxGivens: 28 }
};

const ALL = 0x1ff; // bits 0..8 = digits 1..9

export const rowOf = (i) => Math.floor(i / 9);
export const colOf = (i) => i % 9;
export const boxOf = (i) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);

// PEERS[i] = indexes of the 20 cells sharing a row, column or box with i.
export const PEERS = (() => {
    const peers = [];
    for (let i = 0; i < 81; i++) {
        const set = new Set();
        for (let j = 0; j < 81; j++) {
            if (j === i) continue;
            if (rowOf(j) === rowOf(i) || colOf(j) === colOf(i) || boxOf(j) === boxOf(i)) set.add(j);
        }
        peers.push(Array.from(set));
    }
    return peers;
})();

function popcount(n) {
    let c = 0;
    while (n) { n &= n - 1; c++; }
    return c;
}

function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
}

// Count solutions of `grid` up to `limit` using bitmask backtracking with
// minimum-remaining-values ordering. When `rng` is given, candidate order is
// randomised and the first solution found is written into `out`.
export function solve(grid, limit, rng, out) {
    const g = grid.slice();
    const rows = new Array(9).fill(0);
    const cols = new Array(9).fill(0);
    const boxes = new Array(9).fill(0);

    for (let i = 0; i < 81; i++) {
        const v = g[i];
        if (!v) continue;
        const bit = 1 << (v - 1);
        const r = rowOf(i), c = colOf(i), b = boxOf(i);
        if ((rows[r] | cols[c] | boxes[b]) & bit) return 0; // invalid givens
        rows[r] |= bit; cols[c] |= bit; boxes[b] |= bit;
    }

    let count = 0;

    function search() {
        let best = -1;
        let bestMask = 0;
        let bestCount = 10;
        for (let i = 0; i < 81; i++) {
            if (g[i]) continue;
            const mask = ALL & ~(rows[rowOf(i)] | cols[colOf(i)] | boxes[boxOf(i)]);
            const n = popcount(mask);
            if (n === 0) return false;
            if (n < bestCount) {
                best = i; bestMask = mask; bestCount = n;
                if (n === 1) break;
            }
        }
        if (best === -1) {
            count++;
            if (out && count === 1) for (let i = 0; i < 81; i++) out[i] = g[i];
            return count >= limit;
        }

        const digits = [];
        for (let d = 0; d < 9; d++) if (bestMask & (1 << d)) digits.push(d);
        if (rng) shuffle(digits, rng);

        const r = rowOf(best), c = colOf(best), b = boxOf(best);
        for (const d of digits) {
            const bit = 1 << d;
            g[best] = d + 1;
            rows[r] |= bit; cols[c] |= bit; boxes[b] |= bit;
            if (search()) return true;
            rows[r] &= ~bit; cols[c] &= ~bit; boxes[b] &= ~bit;
        }
        g[best] = 0;
        return false;
    }

    search();
    return count;
}

export function hasUniqueSolution(grid) {
    return solve(grid, 2) === 1;
}

// Build a puzzle for the given difficulty. Returns { puzzle, solution }.
export function generate(difficulty, rng) {
    rng = rng || Math.random;
    const spec = DIFFICULTIES[difficulty] || DIFFICULTIES.easy;
    const target = spec.minGivens + Math.floor(rng() * (spec.maxGivens - spec.minGivens + 1));

    let best = null;
    // A few attempts: harder targets occasionally get stuck above the minimum.
    for (let attempt = 0; attempt < 6; attempt++) {
        const solution = new Array(81).fill(0);
        solve(new Array(81).fill(0), 1, rng, solution);

        const puzzle = solution.slice();
        let givens = 81;
        const order = shuffle(Array.from({ length: 81 }, (_, i) => i), rng);

        for (const i of order) {
            if (givens <= target) break;
            if (!puzzle[i]) continue;
            // Remove symmetric pairs (180° rotation) for a nicer-looking grid.
            const j = 80 - i;
            const saveI = puzzle[i];
            const saveJ = puzzle[j];
            puzzle[i] = 0;
            puzzle[j] = 0;
            const removed = i === j ? 1 : (saveJ ? 2 : 1);
            if (givens - removed < target - 1 || !hasUniqueSolution(puzzle)) {
                puzzle[i] = saveI;
                puzzle[j] = saveJ;
                continue;
            }
            givens -= removed;
        }

        if (!best || givens < best.givens) best = { puzzle, solution, givens };
        if (givens <= spec.maxGivens) break;
    }

    return { puzzle: best.puzzle, solution: best.solution };
}

// Return the set of indexes whose value clashes with a peer.
export function findConflicts(values) {
    const bad = new Set();
    for (let i = 0; i < 81; i++) {
        const v = values[i];
        if (!v) continue;
        for (const p of PEERS[i]) {
            if (values[p] === v) { bad.add(i); bad.add(p); }
        }
    }
    return bad;
}

export function isSolved(values, solution) {
    for (let i = 0; i < 81; i++) if (values[i] !== solution[i]) return false;
    return true;
}
