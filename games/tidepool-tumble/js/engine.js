// Tidepool Tumble: pure match-3 rules. No Phaser and no DOM in here, so the
// whole thing can be tested from Node. play() applies one move to the board and
// returns a list of "steps" (what cleared, what was created, what fell, what
// spawned); the scene just animates them in order.

export const ROWS = 8;
export const COLS = 8;
export const WHIRL = -1; // kind of the whirlpool tile: it matches nothing

// Specials, by the shape of the match that makes them:
//   4 in a line  -> 'row' / 'col' (Riptide, clears the line it was made on)
//   L, T or plus -> 'bomb'        (Urchin, clears the 3x3 around it)
//   5 in a line  -> 'whirl'       (Whirlpool, swap it to clear a whole species)

export function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function createState(opts = {}) {
    const rows = opts.rows || ROWS;
    const cols = opts.cols || COLS;
    const state = {
        rows,
        cols,
        kinds: opts.kinds || 5,
        rand: opts.rand || Math.random,
        nextId: 1,
        grid: Array.from({ length: rows }, () => new Array(cols).fill(null)),
        // sand[r][c] = layers of sand lying on that square (0 = open water)
        sand: Array.from({ length: rows }, () => new Array(cols).fill(0))
    };
    if (opts.sand) {
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) state.sand[r][c] = opts.sand[r][c] || 0;
        }
    }
    fillBoard(state);
    return state;
}

function makeTile(state, kind, sp = null) {
    return { id: state.nextId++, kind, sp };
}

function randKind(state) {
    return Math.floor(state.rand() * state.kinds);
}

// Fill the board with no ready-made matches and at least one legal move.
export function fillBoard(state) {
    const { rows, cols, grid } = state;
    for (let attempt = 0; attempt < 200; attempt++) {
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const banned = new Set();
                if (c >= 2 && grid[r][c - 1] && grid[r][c - 2] && grid[r][c - 1].kind === grid[r][c - 2].kind) {
                    banned.add(grid[r][c - 1].kind);
                }
                if (r >= 2 && grid[r - 1][c] && grid[r - 2][c] && grid[r - 1][c].kind === grid[r - 2][c].kind) {
                    banned.add(grid[r - 1][c].kind);
                }
                const options = [];
                for (let k = 0; k < state.kinds; k++) if (!banned.has(k)) options.push(k);
                const kind = options[Math.floor(state.rand() * options.length)];
                grid[r][c] = makeTile(state, kind);
            }
        }
        if (findMoves(state).length > 0) return;
    }
}

// ── Finding matches ──

// Every straight run of 3+ equal creatures.
function findRuns(state) {
    const { rows, cols, grid } = state;
    const runs = [];
    for (let r = 0; r < rows; r++) {
        let c = 0;
        while (c < cols) {
            const t = grid[r][c];
            if (!t || t.kind < 0) { c++; continue; }
            let e = c + 1;
            while (e < cols && grid[r][e] && grid[r][e].kind === t.kind) e++;
            if (e - c >= 3) {
                const cells = [];
                for (let x = c; x < e; x++) cells.push([r, x]);
                runs.push({ kind: t.kind, dir: 'h', cells });
            }
            c = e;
        }
    }
    for (let c = 0; c < cols; c++) {
        let r = 0;
        while (r < rows) {
            const t = grid[r][c];
            if (!t || t.kind < 0) { r++; continue; }
            let e = r + 1;
            while (e < rows && grid[e][c] && grid[e][c].kind === t.kind) e++;
            if (e - r >= 3) {
                const cells = [];
                for (let y = r; y < e; y++) cells.push([y, c]);
                runs.push({ kind: t.kind, dir: 'v', cells });
            }
            r = e;
        }
    }
    return runs;
}

// Runs that share a square belong to one shape (an L, T or plus).
function groupRuns(runs) {
    const parent = runs.map((_, i) => i);
    const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    const owner = new Map();
    runs.forEach((run, i) => {
        run.cells.forEach(([r, c]) => {
            const key = r * 100 + c;
            if (owner.has(key)) parent[find(i)] = find(owner.get(key));
            else owner.set(key, i);
        });
    });
    const groups = new Map();
    runs.forEach((run, i) => {
        const root = find(i);
        if (!groups.has(root)) groups.set(root, { kind: run.kind, runs: [], cells: new Map() });
        const g = groups.get(root);
        g.runs.push(run);
        run.cells.forEach(([r, c]) => g.cells.set(r * 100 + c, [r, c]));
    });
    return [...groups.values()];
}

export function hasMatch(state) {
    return findRuns(state).length > 0;
}

const inside = (state, r, c) => r >= 0 && c >= 0 && r < state.rows && c < state.cols;
const adjacent = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;

function swapCells(state, a, b) {
    const g = state.grid;
    const t = g[a.r][a.c];
    g[a.r][a.c] = g[b.r][b.c];
    g[b.r][b.c] = t;
}

const isSpecial = (t) => !!t && !!t.sp;

export function swapIsValid(state, a, b) {
    if (!inside(state, a.r, a.c) || !inside(state, b.r, b.c) || !adjacent(a, b)) return false;
    const ta = state.grid[a.r][a.c];
    const tb = state.grid[b.r][b.c];
    if (!ta || !tb) return false;
    if (ta.sp === 'whirl' || tb.sp === 'whirl') return true;
    if (isSpecial(ta) && isSpecial(tb)) return true;
    swapCells(state, a, b);
    const ok = hasMatch(state);
    swapCells(state, a, b);
    return ok;
}

// Every legal swap, each pair listed once (right and down neighbours).
export function findMoves(state) {
    const moves = [];
    for (let r = 0; r < state.rows; r++) {
        for (let c = 0; c < state.cols; c++) {
            const a = { r, c };
            if (c + 1 < state.cols && swapIsValid(state, a, { r, c: c + 1 })) moves.push([a, { r, c: c + 1 }]);
            if (r + 1 < state.rows && swapIsValid(state, a, { r: r + 1, c })) moves.push([a, { r: r + 1, c }]);
        }
    }
    return moves;
}

// ── Special effects ──

function lineCells(state, sp, r, c) {
    const out = [];
    if (sp === 'row') for (let x = 0; x < state.cols; x++) out.push([r, x]);
    else for (let y = 0; y < state.rows; y++) out.push([y, c]);
    return out;
}

function areaCells(state, r, c, radius) {
    const out = [];
    for (let y = r - radius; y <= r + radius; y++) {
        for (let x = c - radius; x <= c + radius; x++) if (inside(state, y, x)) out.push([y, x]);
    }
    return out;
}

function cellsOfKind(state, kind) {
    const out = [];
    for (let r = 0; r < state.rows; r++) {
        for (let c = 0; c < state.cols; c++) {
            const t = state.grid[r][c];
            if (t && t.kind === kind) out.push([r, c]);
        }
    }
    return out;
}

function commonestKind(state) {
    const counts = new Array(state.kinds).fill(0);
    for (let r = 0; r < state.rows; r++) {
        for (let c = 0; c < state.cols; c++) {
            const t = state.grid[r][c];
            if (t && t.kind >= 0) counts[t.kind]++;
        }
    }
    let best = 0;
    for (let k = 1; k < counts.length; k++) if (counts[k] > counts[best]) best = k;
    return best;
}

const key = (r, c) => r * 100 + c;

// A clear in progress: the set of squares being cleared, the blasts that
// caused them, and which special tiles have already gone off.
function newClear() {
    return { cells: new Map(), blasts: [], fired: new Set(), bonus: 0 };
}

function addCells(clear, list) {
    list.forEach(([r, c]) => clear.cells.set(key(r, c), [r, c]));
}

// Fire every special among the cleared squares, including ones caught in
// another special's blast (chain reactions).
function fireSpecials(state, clear) {
    let progress = true;
    while (progress) {
        progress = false;
        for (const [r, c] of [...clear.cells.values()]) {
            const t = state.grid[r][c];
            if (!t || !t.sp || clear.fired.has(t.id)) continue;
            clear.fired.add(t.id);
            progress = true;
            clear.bonus += 40;
            if (t.sp === 'row' || t.sp === 'col') {
                addCells(clear, lineCells(state, t.sp, r, c));
                clear.blasts.push({ type: t.sp, r, c });
            } else if (t.sp === 'bomb') {
                addCells(clear, areaCells(state, r, c, 1));
                clear.blasts.push({ type: 'bomb', r, c, radius: 1 });
            } else if (t.sp === 'whirl') {
                const kind = commonestKind(state);
                const targets = cellsOfKind(state, kind);
                addCells(clear, targets);
                clear.blasts.push({ type: 'whirl', r, c, kind, targets });
            }
        }
    }
}

// What happens when two specials, or a whirlpool and anything, are swapped.
// p is the square of the second tile. Returns null for an ordinary swap.
function comboFromSwap(state, tileA, tileB, posA, posB) {
    const spA = tileA.sp, spB = tileB.sp;
    const whirl = spA === 'whirl' || spB === 'whirl';
    if (!whirl && !(spA && spB)) return null;
    const clear = newClear();
    clear.fired.add(tileA.id);
    clear.fired.add(tileB.id);
    // After the swap tileA sits on posB and tileB sits on posA.
    const here = [posA.r, posA.c], there = [posB.r, posB.c];
    addCells(clear, [here, there]);
    const p = posB;

    if (spA === 'whirl' && spB === 'whirl') {
        const all = [];
        for (let r = 0; r < state.rows; r++) for (let c = 0; c < state.cols; c++) all.push([r, c]);
        addCells(clear, all);
        clear.blasts.push({ type: 'wipe', r: p.r, c: p.c });
        clear.bonus += 400;
        return clear;
    }
    if (spA === 'whirl' || spB === 'whirl') {
        const whirlPos = spA === 'whirl' ? posB : posA;
        const other = spA === 'whirl' ? tileB : tileA;
        if (!other.sp) {
            const targets = cellsOfKind(state, other.kind);
            addCells(clear, targets);
            clear.blasts.push({ type: 'whirl', r: whirlPos.r, c: whirlPos.c, kind: other.kind, targets });
            clear.bonus += 100;
        } else {
            // Every creature of that species becomes the special, then they all go off.
            const targets = cellsOfKind(state, other.kind);
            const kind = other.kind;
            targets.forEach(([r, c]) => {
                if (other.sp === 'bomb') addCells(clear, areaCells(state, r, c, 1));
                else addCells(clear, lineCells(state, other.sp, r, c));
                const t = state.grid[r][c];
                if (t) clear.fired.add(t.id);
            });
            addCells(clear, targets);
            clear.blasts.push({ type: 'whirl', r: whirlPos.r, c: whirlPos.c, kind, targets });
            targets.forEach(([r, c]) => clear.blasts.push({ type: other.sp, r, c }));
            clear.bonus += 300;
        }
        return clear;
    }
    // Two of row / col / bomb.
    const bombs = (spA === 'bomb' ? 1 : 0) + (spB === 'bomb' ? 1 : 0);
    if (bombs === 2) {
        addCells(clear, areaCells(state, p.r, p.c, 2));
        clear.blasts.push({ type: 'bomb', r: p.r, c: p.c, radius: 2 });
        clear.bonus += 200;
    } else if (bombs === 1) {
        for (let d = -1; d <= 1; d++) {
            if (inside(state, p.r + d, p.c)) addCells(clear, lineCells(state, 'row', p.r + d, p.c));
            if (inside(state, p.r, p.c + d)) addCells(clear, lineCells(state, 'col', p.r, p.c + d));
        }
        clear.blasts.push({ type: 'row', r: p.r, c: p.c, wide: true });
        clear.blasts.push({ type: 'col', r: p.r, c: p.c, wide: true });
        clear.bonus += 200;
    } else {
        addCells(clear, lineCells(state, 'row', p.r, p.c));
        addCells(clear, lineCells(state, 'col', p.r, p.c));
        clear.blasts.push({ type: 'row', r: p.r, c: p.c });
        clear.blasts.push({ type: 'col', r: p.r, c: p.c });
        clear.bonus += 120;
    }
    return clear;
}

// ── One move ──

// Decide what special (if any) a matched shape turns into, and where.
function specialFor(group, preferred, rand) {
    let longest = 0;
    group.runs.forEach((run) => { longest = Math.max(longest, run.cells.length); });
    const hasH = group.runs.some((run) => run.dir === 'h');
    const hasV = group.runs.some((run) => run.dir === 'v');
    let sp = null;
    if (longest >= 5) sp = 'whirl';
    else if (hasH && hasV) sp = 'bomb';
    else if (longest === 4) sp = group.runs[0].dir === 'h' ? 'row' : 'col';
    if (!sp) return null;

    let pivot = null;
    for (const p of preferred) {
        if (group.cells.has(key(p.r, p.c))) { pivot = [p.r, p.c]; break; }
    }
    if (!pivot) {
        if (sp === 'bomb') {
            // the square where a horizontal and a vertical run cross
            const hs = new Set();
            group.runs.filter((x) => x.dir === 'h').forEach((x) => x.cells.forEach(([r, c]) => hs.add(key(r, c))));
            for (const x of group.runs.filter((y) => y.dir === 'v')) {
                const hit = x.cells.find(([r, c]) => hs.has(key(r, c)));
                if (hit) { pivot = hit; break; }
            }
        } else {
            const run = group.runs.reduce((a, b) => (b.cells.length > a.cells.length ? b : a));
            pivot = run.cells[Math.min(run.cells.length - 1, 1 + Math.floor(rand() * (run.cells.length - 2 || 1)))];
        }
    }
    if (!pivot) pivot = [...group.cells.values()][0];
    return { sp, r: pivot[0], c: pivot[1], kind: sp === 'whirl' ? WHIRL : group.kind };
}

function scoreStep(tileCount, bonus, specialsMade, chain) {
    const base = tileCount * 10 + Math.max(0, tileCount - 3) * 10;
    return (base + bonus + specialsMade * 50) * chain;
}

// Apply one move. Returns { valid:false } if the swap is illegal, otherwise
// { valid:true, steps, score, collected, sandHits, specialsMade, shuffled }.
export function play(state, a, b) {
    if (!swapIsValid(state, a, b)) return { valid: false };
    const { rows, cols, grid } = state;
    const tileA = grid[a.r][a.c];
    const tileB = grid[b.r][b.c];
    swapCells(state, a, b);

    const steps = [];
    const collected = new Array(state.kinds).fill(0);
    const sandHits = [];
    let totalScore = 0;
    let specialsMade = 0;
    let chain = 0;
    let first = true;
    let combo = comboFromSwap(state, tileA, tileB, a, b);

    for (;;) {
        const clear = first && combo ? combo : newClear();
        const creations = [];
        if (!(first && combo)) {
            const groups = groupRuns(findRuns(state));
            if (!groups.length) break;
            groups.forEach((g) => {
                addCells(clear, [...g.cells.values()]);
                const made = specialFor(g, first ? [b, a] : [], state.rand);
                if (made) creations.push(made);
            });
        }
        first = false;
        chain++;
        fireSpecials(state, clear);

        // Record and remove everything that cleared.
        const cleared = [];
        const stepSand = [];
        clear.cells.forEach(([r, c]) => {
            const t = grid[r][c];
            if (!t) return;
            cleared.push({ r, c, id: t.id, kind: t.kind, sp: t.sp });
            if (t.kind >= 0) collected[t.kind]++;
            grid[r][c] = null;
            if (state.sand[r][c] > 0) {
                state.sand[r][c]--;
                sandHits.push({ r, c, left: state.sand[r][c] });
                stepSand.push({ r, c, left: state.sand[r][c] });
            }
        });
        // New specials appear where the match was made (and survive blasts).
        const created = creations.map((m) => {
            const tile = makeTile(state, m.kind, m.sp);
            grid[m.r][m.c] = tile;
            return { r: m.r, c: m.c, id: tile.id, kind: tile.kind, sp: tile.sp };
        });
        specialsMade += created.length;

        const gained = scoreStep(cleared.length, clear.bonus, created.length, chain);
        totalScore += gained;

        // Gravity, then fresh creatures from above.
        const falls = [];
        const spawns = [];
        for (let c = 0; c < cols; c++) {
            let write = rows - 1;
            for (let r = rows - 1; r >= 0; r--) {
                const t = grid[r][c];
                if (!t) continue;
                if (r !== write) {
                    falls.push({ id: t.id, c, from: r, to: write });
                    grid[write][c] = t;
                    grid[r][c] = null;
                }
                write--;
            }
            const count = write + 1;
            for (let r = write; r >= 0; r--) {
                const t = makeTile(state, randKind(state));
                grid[r][c] = t;
                spawns.push({ id: t.id, kind: t.kind, sp: null, c, r, from: r - count });
            }
        }

        steps.push({
            type: 'clear',
            chain,
            cleared,
            created,
            blasts: clear.blasts,
            falls,
            spawns,
            score: gained,
            sand: stepSand
        });
        if (chain > 60) break;
    }

    let shuffled = false;
    if (findMoves(state).length === 0) {
        steps.push(shuffleBoard(state));
        shuffled = true;
    }

    return { valid: true, steps, score: totalScore, collected, sandHits, specialsMade, shuffled, chain };
}

// Re-deal the creatures already on the board until it has a move and no match.
export function shuffleBoard(state) {
    const { rows, cols, grid } = state;
    const tiles = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) tiles.push({ t: grid[r][c], r, c });
    const items = tiles.map((x) => x.t);
    for (let attempt = 0; attempt < 400; attempt++) {
        for (let i = items.length - 1; i > 0; i--) {
            const j = Math.floor(state.rand() * (i + 1));
            [items[i], items[j]] = [items[j], items[i]];
        }
        tiles.forEach((slot, i) => { grid[slot.r][slot.c] = items[i]; });
        if (!hasMatch(state) && findMoves(state).length > 0) break;
        if (attempt === 399) {
            // Give up on the old creatures: deal an entirely new board.
            for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) grid[r][c] = null;
            fillBoard(state);
        }
    }
    const moves = [];
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const t = grid[r][c];
            const from = tiles.find((x) => x.t && x.t.id === t.id);
            moves.push({ id: t.id, kind: t.kind, sp: t.sp, r, c, fromR: from ? from.r : r, fromC: from ? from.c : c, isNew: !from });
        }
    }
    return { type: 'shuffle', moves, score: 0 };
}

// A fresh board for "new board" without losing the sand layout.
export function redeal(state) {
    for (let r = 0; r < state.rows; r++) for (let c = 0; c < state.cols; c++) state.grid[r][c] = null;
    fillBoard(state);
}

export function sandLeft(state) {
    let n = 0;
    for (let r = 0; r < state.rows; r++) for (let c = 0; c < state.cols; c++) n += state.sand[r][c];
    return n;
}
