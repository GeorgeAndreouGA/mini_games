// Daily Weave engine: date helpers, seeded puzzle generation, logic solver,
// rule checks and streak maths. No DOM, no Math.random: the same date always
// produces the same puzzle on every device.
//
// A grid is a flat array of n*n numbers: 0 = empty, 1 = rose bead, 2 = sea bead.
// Rules (n is always even):
//   1. no more than two matching beads in a row, across or down;
//   2. every row and column holds exactly n/2 of each colour;
//   3. no two rows are identical and no two columns are identical.

export const EPOCH_KEY = '2026-12-12'; // puzzle #1

// ── Dates ──
const pad2 = (n) => String(n).padStart(2, '0');

export function dateKey(d = new Date()) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function utcMs(key) {
    const [y, m, d] = key.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
}

export function addDays(key, delta) {
    const dt = new Date(utcMs(key) + delta * 86400000);
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function dayNumber(key) {
    return Math.max(1, Math.round((utcMs(key) - utcMs(EPOCH_KEY)) / 86400000) + 1);
}

export function weekday(key) {
    return new Date(utcMs(key)).getUTCDay(); // 0 = Sunday
}

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function prettyDate(key) {
    const [y, m, d] = key.split('-').map(Number);
    return `${WEEKDAY_SHORT[weekday(key)]} ${d} ${MONTH_SHORT[m - 1]}`;
}

// ── Difficulty by weekday: Monday is gentle, Sunday is the big one. ──
// tier 1 = local rules only; tier 2 = also whole-line reasoning (counts,
// triples and "no twin lines" together).
// `floor` is the fewest starting beads we will leave, so easy days stay friendly.
const WEEK = [
    { n: 10, tier: 2, floor: 22, label: 'Expert' },   // Sun
    { n: 6, tier: 1, floor: 12, label: 'Gentle' },    // Mon
    { n: 6, tier: 2, floor: 10, label: 'Easy' },      // Tue
    { n: 8, tier: 1, floor: 20, label: 'Medium' },    // Wed
    { n: 8, tier: 2, floor: 17, label: 'Tricky' },    // Thu
    { n: 8, tier: 2, floor: 14, label: 'Tricky' },    // Fri
    { n: 10, tier: 1, floor: 32, label: 'Hard' }      // Sat
];

export function configFor(key) {
    return WEEK[weekday(key)];
}

// ── Seeded random numbers ──
export function hashStr(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
}

export function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
}

// ── Lines ──
const lineCache = new Map();
function linesFor(n) {
    let l = lineCache.get(n);
    if (l) return l;
    l = { rows: [], cols: [] };
    for (let k = 0; k < n; k++) {
        const row = [], col = [];
        for (let j = 0; j < n; j++) { row.push(k * n + j); col.push(j * n + k); }
        l.rows.push(row);
        l.cols.push(col);
    }
    lineCache.set(n, l);
    return l;
}

// All rows with n/2 of each colour and no three in a row.
const rowCache = new Map();
function validRows(n) {
    let rows = rowCache.get(n);
    if (rows) return rows;
    rows = [];
    const cur = new Array(n).fill(0);
    const half = n / 2;
    (function walk(pos, a, b) {
        if (pos === n) { rows.push(cur.slice()); return; }
        for (let v = 1; v <= 2; v++) {
            if (v === 1 ? a >= half : b >= half) continue;
            if (pos >= 2 && cur[pos - 1] === v && cur[pos - 2] === v) continue;
            cur[pos] = v;
            walk(pos + 1, a + (v === 1 ? 1 : 0), b + (v === 2 ? 1 : 0));
        }
        cur[pos] = 0;
    })(0, 0, 0);
    rowCache.set(n, rows);
    return rows;
}

const full = (g, line) => { for (let k = 0; k < line.length; k++) if (!g[line[k]]) return false; return true; };
const sameLine = (g, la, lb) => { for (let k = 0; k < la.length; k++) if (g[la[k]] !== g[lb[k]]) return false; return true; };

// ── Rule checks (for the player's current grid) ──
// Returns the set of cell indexes that break a rule right now.
export function findViolations(g, n) {
    const bad = new Set();
    const { rows, cols } = linesFor(n);
    const half = n / 2;
    const lines = rows.concat(cols);
    for (const line of lines) {
        let a = 0, b = 0;
        for (let k = 0; k < n; k++) {
            const v = g[line[k]];
            if (v === 1) a++; else if (v === 2) b++;
            if (k >= 2 && v && g[line[k - 1]] === v && g[line[k - 2]] === v) {
                bad.add(line[k]); bad.add(line[k - 1]); bad.add(line[k - 2]);
            }
        }
        if (a > half) line.forEach((i) => { if (g[i] === 1) bad.add(i); });
        if (b > half) line.forEach((i) => { if (g[i] === 2) bad.add(i); });
    }
    for (const set of [rows, cols]) {
        for (let x = 0; x < n; x++) {
            if (!full(g, set[x])) continue;
            for (let y = x + 1; y < n; y++) {
                if (full(g, set[y]) && sameLine(g, set[x], set[y])) {
                    set[x].forEach((i) => bad.add(i));
                    set[y].forEach((i) => bad.add(i));
                }
            }
        }
    }
    return bad;
}

export function isComplete(g) {
    for (let i = 0; i < g.length; i++) if (!g[i]) return false;
    return true;
}

// ── Logic solver ──
// Returns -1 on contradiction, otherwise the number of cells it filled in.
function localPass(g, n) {
    const { rows, cols } = linesFor(n);
    const half = n / 2;
    let filled = 0;
    const set = (i, v) => {
        if (g[i] === v) return true;
        if (g[i]) return false;
        g[i] = v;
        filled++;
        return true;
    };
    for (const line of rows.concat(cols)) {
        let a = 0, b = 0;
        for (let k = 0; k < n; k++) {
            const v = g[line[k]];
            if (v === 1) a++; else if (v === 2) b++;
        }
        if (a > half || b > half) return -1;
        // pairs: x x _ -> _ must differ; _ x x -> same
        for (let k = 0; k < n - 1; k++) {
            const v = g[line[k]];
            if (!v || g[line[k + 1]] !== v) continue;
            const other = 3 - v;
            if (k > 0 && !set(line[k - 1], other)) return -1;
            if (k + 2 < n && !set(line[k + 2], other)) return -1;
        }
        // gaps: x _ x -> the middle differs
        for (let k = 0; k < n - 2; k++) {
            const v = g[line[k]];
            if (v && g[line[k + 2]] === v && !g[line[k + 1]]) {
                if (!set(line[k + 1], 3 - v)) return -1;
            }
        }
        // a colour is used up: the rest must be the other
        if (a === half && b < half) line.forEach((i) => { if (!g[i]) set(i, 2); });
        if (b === half && a < half) line.forEach((i) => { if (!g[i]) set(i, 1); });
    }
    return filled;
}

// Whole-line reasoning: try every completion of a line that keeps the counts,
// the no-three rule and avoids copying a finished twin line; any cell that is
// the same in all of them is forced.
function linePass(g, n) {
    const { rows, cols } = linesFor(n);
    const half = n / 2;
    let filled = 0;
    for (const set of [rows, cols]) {
        const done = set.filter((line) => full(g, line));
        for (const line of set) {
            if (full(g, line)) continue;
            const twins = done;
            const cur = new Array(n).fill(0);
            const seen = new Array(n).fill(0);
            let any = false;
            let a0 = 0, b0 = 0;
            for (let k = 0; k < n; k++) {
                const v = g[line[k]];
                if (v === 1) a0++; else if (v === 2) b0++;
            }
            (function walk(pos, a, b) {
                if (pos === n) {
                    for (const t of twins) {
                        let same = true;
                        for (let k = 0; k < n; k++) if (g[t[k]] !== cur[k]) { same = false; break; }
                        if (same) return;
                    }
                    any = true;
                    for (let k = 0; k < n; k++) seen[k] |= cur[k];
                    return;
                }
                const fixed = g[line[pos]];
                for (let v = 1; v <= 2; v++) {
                    if (fixed && fixed !== v) continue;
                    const na = a + (v === 1 && !fixed ? 1 : 0);
                    const nb = b + (v === 2 && !fixed ? 1 : 0);
                    if (a0 + na > half || b0 + nb > half) continue;
                    if (pos >= 2 && cur[pos - 1] === v && cur[pos - 2] === v) continue;
                    cur[pos] = v;
                    walk(pos + 1, na, nb);
                }
                cur[pos] = 0;
            })(0, 0, 0);
            if (!any) return -1;
            for (let k = 0; k < n; k++) {
                if (!g[line[k]] && seen[k] !== 3) {
                    g[line[k]] = seen[k];
                    filled++;
                }
            }
        }
    }
    return filled;
}

// Solve with logic only. `tier` 1 = local rules, 2 = also whole-line reasoning.
// Works on a copy; returns { solved, contradiction, grid }.
export function solveLogic(grid, n, tier) {
    const g = grid.slice();
    for (;;) {
        const f1 = localPass(g, n);
        if (f1 < 0) return { solved: false, contradiction: true, grid: g };
        if (f1 > 0) continue;
        if (tier < 2) break;
        const f2 = linePass(g, n);
        if (f2 < 0) return { solved: false, contradiction: true, grid: g };
        if (f2 === 0) break;
    }
    return { solved: isComplete(g), contradiction: false, grid: g };
}

// The next cell the rules force from `grid`, easiest technique first.
// Returns { i, v, kind } or null when nothing is forced.
export function nextForced(grid, n) {
    const probe = (fn, kind) => {
        const g = grid.slice();
        const before = g.slice();
        if (fn(g, n) <= 0) return null;
        // prefer the cell closest to the top-left so the hint is easy to find
        for (let i = 0; i < g.length; i++) {
            if (!before[i] && g[i]) return { i, v: g[i], kind };
        }
        return null;
    };
    return probe(localPass, 'local') || probe(linePass, 'line');
}

// ── Puzzle generation ──
function randomSolution(n, rng) {
    const rows = validRows(n);
    const { cols } = linesFor(n);
    const half = n / 2;
    const idx = rows.map((_, i) => i);
    for (let attempt = 0; attempt < 200; attempt++) {
        const g = new Array(n * n).fill(0);
        const colA = new Array(n).fill(0);
        let nodes = 0;
        const chosen = [];

        const place = (r) => {
            if (++nodes > 60000) return false;
            if (r === n) {
                for (let x = 0; x < n; x++) {
                    for (let y = x + 1; y < n; y++) if (sameLine(g, cols[x], cols[y])) return false;
                }
                return true;
            }
            const order = shuffle(idx.slice(), rng);
            for (const ri of order) {
                if (chosen.includes(ri)) continue;
                const row = rows[ri];
                let ok = true;
                for (let c = 0; c < n && ok; c++) {
                    const v = row[c];
                    // columns: at most n/2 of each colour, never three in a row
                    const a = colA[c] + (v === 1 ? 1 : 0);
                    const b = r - colA[c] + (v === 2 ? 1 : 0);
                    if (a > half || b > half) ok = false;
                    else if (r >= 2 && g[(r - 1) * n + c] === v && g[(r - 2) * n + c] === v) ok = false;
                }
                if (!ok) continue;
                for (let c = 0; c < n; c++) {
                    g[r * n + c] = row[c];
                    if (row[c] === 1) colA[c]++;
                }
                chosen.push(ri);
                if (place(r + 1)) return true;
                chosen.pop();
                for (let c = 0; c < n; c++) {
                    if (row[c] === 1) colA[c]--;
                    g[r * n + c] = 0;
                }
                if (nodes > 60000) return false;
            }
            return false;
        };

        if (place(0)) return g;
    }
    throw new Error('could not build a weave');
}

// The puzzle for a date: { key, n, tier, label, puzzle, solution, givens }.
export function generatePuzzle(key) {
    const cfg = configFor(key);
    const { n, tier } = cfg;
    const rng = mulberry32(hashStr(`weave|${key}|${n}`));
    const solution = randomSolution(n, rng);
    const puzzle = solution.slice();
    // Take cells away in a seeded order, keeping each removal only while the
    // puzzle can still be finished by logic alone (so no guessing, one answer).
    const order = shuffle(solution.map((_, i) => i), rng);
    let givens = n * n;
    for (const i of order) {
        if (givens <= cfg.floor) break;
        const keep = puzzle[i];
        puzzle[i] = 0;
        if (solveLogic(puzzle, n, tier).solved) givens--;
        else puzzle[i] = keep;
    }
    return {
        key,
        n,
        tier,
        label: cfg.label,
        puzzle,
        solution,
        givens
    };
}

// Brute-force solution counter (stops at `limit`). Used by the build check only.
export function countSolutions(puzzle, n, limit = 2) {
    const rows = validRows(n);
    const { cols } = linesFor(n);
    const half = n / 2;
    const g = new Array(n * n).fill(0);
    const colA = new Array(n).fill(0);
    const chosen = [];
    let count = 0;
    const walk = (r) => {
        if (count >= limit) return;
        if (r === n) {
            for (let x = 0; x < n; x++) {
                for (let y = x + 1; y < n; y++) if (sameLine(g, cols[x], cols[y])) return;
            }
            count++;
            return;
        }
        for (let ri = 0; ri < rows.length; ri++) {
            if (chosen.includes(ri)) continue;
            const row = rows[ri];
            let ok = true;
            for (let c = 0; c < n && ok; c++) {
                const given = puzzle[r * n + c];
                const v = row[c];
                if (given && given !== v) { ok = false; break; }
                const a = colA[c] + (v === 1 ? 1 : 0);
                const b = r - colA[c] + (v === 2 ? 1 : 0);
                if (a > half || b > half) ok = false;
                else if (r >= 2 && g[(r - 1) * n + c] === v && g[(r - 2) * n + c] === v) ok = false;
            }
            if (!ok) continue;
            for (let c = 0; c < n; c++) {
                g[r * n + c] = row[c];
                if (row[c] === 1) colA[c]++;
            }
            chosen.push(ri);
            walk(r + 1);
            chosen.pop();
            for (let c = 0; c < n; c++) {
                if (row[c] === 1) colA[c]--;
                g[r * n + c] = 0;
            }
            if (count >= limit) return;
        }
    };
    walk(0);
    return count;
}

// ── Results and streaks ──
// results: { 'YYYY-MM-DD': { t: seconds, h: hints, c: checks, on: 1 if solved on its own day } }
export function computeStreaks(results, todayKey) {
    const onTime = (k) => !!(results[k] && results[k].on);
    let current = 0;
    let k = todayKey;
    if (!onTime(k)) k = addDays(k, -1);
    while (onTime(k)) { current++; k = addDays(k, -1); }

    const keys = Object.keys(results).filter(onTime).sort();
    let best = 0, run = 0, prev = null;
    for (const key of keys) {
        run = prev && addDays(prev, 1) === key ? run + 1 : 1;
        if (run > best) best = run;
        prev = key;
    }
    return { current, best: Math.max(best, current) };
}
