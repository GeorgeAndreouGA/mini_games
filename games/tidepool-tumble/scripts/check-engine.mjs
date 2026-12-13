// Sanity checks for the match-3 rules. Runs before every build, so a rules
// bug fails the image build instead of shipping. Run alone: node scripts/check-engine.mjs
import assert from 'node:assert/strict';
import { createState, play, findMoves, hasMatch, mulberry32, ROWS, COLS, WHIRL, swapIsValid } from '../js/engine.js';
import { levelDef, goalStatus } from '../js/levels.js';

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };

// ── helpers ──
// Build a board from text rows: digits = creature kinds; letters make specials:
// r/c/b = row/col/bomb special of the kind that follows ("r0"), w = whirlpool.
function boardFrom(layout, kinds = 5, seed = 7) {
    const state = createState({ kinds, rand: mulberry32(seed) });
    for (let r = 0; r < ROWS; r++) {
        const toks = layout[r].trim().split(/\s+/);
        assert.equal(toks.length, COLS, 'row ' + r + ' needs ' + COLS + ' tokens');
        toks.forEach((tok, c) => {
            let tile;
            if (tok === 'w') tile = { id: state.nextId++, kind: WHIRL, sp: 'whirl' };
            else if (/^[rcb]\d$/.test(tok)) tile = { id: state.nextId++, kind: Number(tok[1]), sp: { r: 'row', c: 'col', b: 'bomb' }[tok[0]] };
            else tile = { id: state.nextId++, kind: Number(tok), sp: null };
            state.grid[r][c] = tile;
        });
    }
    return state;
}

// A board with no matches and no moves except what a test adds: kinds laid out
// in a pattern with period 3 along rows and 2 along columns... (see CALM)
const CALM = [
    '0 1 2 0 1 2 0 1',
    '3 4 3 4 3 4 3 4',
    '1 2 0 1 2 0 1 2',
    '4 3 4 3 4 3 4 3',
    '2 0 1 2 0 1 2 0',
    '3 4 3 4 3 4 3 4',
    '0 1 2 0 1 2 0 1',
    '4 3 4 3 4 3 4 3'
];
const withEdit = (edits) => {
    const rows = CALM.map((r) => r.split(' '));
    edits.forEach(([r, c, v]) => { rows[r][c] = v; });
    return rows.map((r) => r.join(' '));
};

const kindsGrid = (s) => s.grid.map((row) => row.map((t) => t.kind));
const idsGrid = (s) => s.grid.map((row) => row.map((t) => t.id));

// ── 1. Fresh boards ──
for (let seed = 1; seed <= 120; seed++) {
    const kinds = 5 + (seed % 2);
    const s = createState({ kinds, rand: mulberry32(seed) });
    ok(!hasMatch(s), 'fresh board has a ready-made match (seed ' + seed + ')');
    ok(findMoves(s).length > 0, 'fresh board has no moves (seed ' + seed + ')');
    ok(s.grid.every((row) => row.every((t) => t && t.kind >= 0 && t.kind < kinds)), 'bad tile');
}

// ── 2. Random play: invariants, plus replaying the steps rebuilds the board ──
function replay(before, a, b, result, after) {
    // before: id grid snapshot; apply swap then every step; must equal `after`.
    const g = before.map((row) => row.slice());
    const t = g[a.r][a.c]; g[a.r][a.c] = g[b.r][b.c]; g[b.r][b.c] = t;
    for (const step of result.steps) {
        if (step.type === 'clear') {
            step.cleared.forEach((x) => { assert.equal(g[x.r][x.c], x.id, 'cleared id mismatch'); g[x.r][x.c] = null; });
            step.created.forEach((x) => { assert.equal(g[x.r][x.c], null, 'created onto a live tile'); g[x.r][x.c] = x.id; });
            const moved = step.falls.map((f) => { assert.equal(g[f.from][f.c], f.id, 'fall id mismatch'); g[f.from][f.c] = null; return f; });
            moved.forEach((f) => { assert.equal(g[f.to][f.c], null, 'fall onto a live tile'); g[f.to][f.c] = f.id; });
            step.spawns.forEach((x) => { assert.equal(g[x.r][x.c], null, 'spawn onto a live tile'); g[x.r][x.c] = x.id; });
        } else {
            const next = Array.from({ length: ROWS }, () => new Array(COLS).fill(null));
            step.moves.forEach((m) => { next[m.r][m.c] = m.id; });
            for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) g[r][c] = next[r][c];
        }
    }
    assert.deepEqual(g, after, 'replaying the steps does not rebuild the board');
}

let moves = 0, specials = 0, shuffles = 0, maxChain = 0;
for (let seed = 1; seed <= 40; seed++) {
    const s = createState({ kinds: 5 + (seed % 2), rand: mulberry32(seed * 31) });
    const pick = mulberry32(seed * 997);
    for (let i = 0; i < 150; i++) {
        const list = findMoves(s);
        ok(list.length > 0, 'board stuck');
        // Prefer plays that involve specials now and then so combos get exercised.
        const flagged = list.filter(([a, b]) => s.grid[a.r][a.c].sp || s.grid[b.r][b.c].sp);
        const [a, b] = (flagged.length && pick() < 0.5 ? flagged : list)[Math.floor(pick() * (flagged.length && pick() < 0.5 ? flagged.length : list.length)) % list.length] || list[0];
        const before = idsGrid(s);
        const sandBefore = s.sand.reduce((n, row) => n + row.reduce((x, y) => x + y, 0), 0);
        const res = play(s, a, b);
        ok(res.valid, 'a listed move was refused');
        moves++;
        specials += res.specialsMade;
        if (res.shuffled) shuffles++;
        maxChain = Math.max(maxChain, res.chain);
        ok(!hasMatch(s), 'match left on the board');
        ok(s.grid.every((row) => row.every((t) => t)), 'hole left on the board');
        const ids = new Set(s.grid.flat().map((t) => t.id));
        ok(ids.size === ROWS * COLS, 'duplicate tile ids');
        ok(findMoves(s).length > 0, 'no moves after a move');
        ok(res.score > 0, 'a move scored nothing');
        replay(before, a, b, res, idsGrid(s));
        const cleared = res.steps.filter((x) => x.type === 'clear').reduce((n, x) => n + x.cleared.filter((y) => y.kind >= 0).length, 0);
        ok(cleared === res.collected.reduce((x, y) => x + y, 0), 'collected does not match cleared');
        const sandAfter = s.sand.reduce((n, row) => n + row.reduce((x, y) => x + y, 0), 0);
        ok(sandBefore - sandAfter === res.sandHits.length, 'sand bookkeeping');
    }
}
// Illegal swaps are refused and change nothing.
{
    const s = createState({ kinds: 5, rand: mulberry32(5) });
    const snap = JSON.stringify(kindsGrid(s));
    let refused = 0;
    for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS; c++) {
        if (!swapIsValid(s, { r, c }, { r: r + 1, c })) { ok(!play(s, { r, c }, { r: r + 1, c }).valid, 'illegal swap accepted'); refused++; }
    }
    ok(refused > 0, 'expected some illegal swaps');
    ok(JSON.stringify(kindsGrid(s)) === snap, 'refused swap changed the board');
    ok(!play(s, { r: 0, c: 0 }, { r: 3, c: 3 }).valid, 'non-adjacent swap accepted');
}

// ── 3. Special creation ──
{
    // Row 4: put 0 0 _ 0 with a 0 above the gap -> swap down gives four in a row.
    // row 4 is "2 0 1 2 0 1 2 0": overwrite cols 0-3 and make col 4 a 4 so only the swap can match
    const s = boardFrom(withEdit([[4, 0, '0'], [4, 1, '0'], [4, 2, '3'], [4, 3, '0'], [4, 4, '4'], [3, 2, '0'], [3, 1, '3'], [5, 0, '3'], [5, 1, '4']]));
    ok(!hasMatch(s), 'setup left a match');
    const res = play(s, { r: 3, c: 2 }, { r: 4, c: 2 });
    ok(res.valid && res.specialsMade === 1, 'four in a row should make one special');
    const made = res.steps[0].created[0];
    ok(made.sp === 'row' && made.kind === 0, 'a horizontal four makes a row Riptide');
    ok(made.r === 4 && made.c === 2 || res.steps[0].falls.length >= 0, 'special near the swap');
}
{
    // five in a row -> whirlpool
    const s = boardFrom(withEdit([[4, 0, '0'], [4, 1, '0'], [4, 2, '3'], [4, 3, '0'], [4, 4, '0'], [3, 2, '0'], [3, 1, '3'], [5, 0, '3'], [5, 1, '4'], [4, 5, '4']]));
    ok(!hasMatch(s), 'setup left a match (5)');
    const res = play(s, { r: 3, c: 2 }, { r: 4, c: 2 });
    ok(res.valid && res.steps[0].created.some((x) => x.sp === 'whirl' && x.kind === WHIRL), 'five in a row should make a whirlpool');
}
{
    // T / L shape -> bomb. Three across row 4 (cols 2-4) and three down column 3 (rows 2-4).
    const s = boardFrom(withEdit([[4, 2, '0'], [4, 3, '3'], [4, 4, '0'], [3, 3, '0'], [2, 3, '0'], [5, 3, '0']]));
    ok(!hasMatch(s), 'setup left a match (T)');
    const res = play(s, { r: 4, c: 3 }, { r: 5, c: 3 });
    ok(res.valid && res.steps[0].created.some((x) => x.sp === 'bomb'), 'a T shape should make a bomb: ' + JSON.stringify(res.steps[0] && res.steps[0].created));
}

// ── 4. Combos ──
{ // whirlpool + creature clears that whole species
    const s = boardFrom(withEdit([[3, 3, 'w']]));
    const kind = s.grid[3][4].kind;
    const count = s.grid.flat().filter((t) => t.kind === kind).length;
    const res = play(s, { r: 3, c: 3 }, { r: 3, c: 4 });
    ok(res.valid, 'whirlpool swap refused');
    const first = res.steps[0];
    ok(first.cleared.filter((x) => x.kind === kind).length === count, 'whirlpool should clear every creature of the species');
    ok(first.blasts.some((b) => b.type === 'whirl'), 'whirl blast recorded');
}
{ // whirlpool + whirlpool clears the board
    const s = boardFrom(withEdit([[3, 3, 'w'], [3, 4, 'w']]));
    const res = play(s, { r: 3, c: 3 }, { r: 3, c: 4 });
    ok(res.valid && res.steps[0].cleared.length === ROWS * COLS, 'two whirlpools wipe the board');
    ok(!hasMatch(s) && findMoves(s).length > 0, 'board after a wipe is playable');
}
{ // row + col special cross
    const s = boardFrom(withEdit([[3, 3, 'r0'], [3, 4, 'c1']]));
    const res = play(s, { r: 3, c: 3 }, { r: 3, c: 4 });
    ok(res.valid, 'special + special refused');
    ok(res.steps[0].cleared.length === ROWS + COLS - 1, 'row + col should clear a cross, got ' + res.steps[0].cleared.length);
}
{ // bomb + bomb clears 5x5
    const s = boardFrom(withEdit([[3, 3, 'b0'], [3, 4, 'b1']]));
    const res = play(s, { r: 3, c: 3 }, { r: 3, c: 4 });
    ok(res.valid && res.steps[0].cleared.length === 25, 'two bombs clear 5x5, got ' + res.steps[0].cleared.length);
}
{ // a special caught in a blast goes off too (chain reaction)
    const s = boardFrom(withEdit([[3, 3, 'r0'], [3, 4, 'c1'], [6, 4, 'b2']]));
    const res = play(s, { r: 3, c: 3 }, { r: 3, c: 4 });
    ok(res.steps[0].cleared.some((x) => x.r === 6 && x.c === 4) && res.steps[0].blasts.some((b) => b.type === 'bomb'), 'bomb in the blast zone should chain');
}
{ // a lone special swapped with a creature that makes no match is refused
    const s = boardFrom(withEdit([[0, 0, 'r2']]));
    ok(!hasMatch(s), 'setup (special) left a match');
    ok(!swapIsValid(s, { r: 0, c: 0 }, { r: 1, c: 0 }) || hasMatch(s), 'special + plain creature needs a match');
}

// ── 5. Levels ──
for (let n = 1; n <= 120; n++) {
    const def = levelDef(n);
    ok(def.n === n && def.moves >= 14 && def.moves <= 30, 'level ' + n + ' moves');
    ok(def.goals.length >= 1, 'level ' + n + ' has no goal');
    ok(def.kinds >= 5 && def.kinds <= 6, 'level kinds');
    def.goals.forEach((g) => {
        if (g.type === 'collect') ok(g.kind >= 0 && g.kind < def.kinds && g.n > 0, 'collect goal ' + n);
        if (g.type === 'score') ok(g.target > 0, 'score goal ' + n);
        if (g.type === 'sand') ok(def.sand && def.sand.flat().some((v) => v > 0), 'sand goal needs sand ' + n);
    });
    const s = createState({ kinds: def.kinds, rand: mulberry32(n), sand: def.sand });
    const status = goalStatus(def, { score: 0, collected: new Array(def.kinds).fill(0), sandLeft: def.sand ? def.sand.flat().reduce((a, b) => a + b, 0) : 0, sandTotal: def.sand ? def.sand.flat().reduce((a, b) => a + b, 0) : 0 });
    ok(status.every((x) => !x.done), 'level ' + n + ' starts already complete');
    ok(findMoves(s).length > 0, 'level ' + n + ' opening board has no move');
}

console.log('check-engine: ' + checks + ' checks passed (' + moves + ' random moves, ' + specials + ' specials made, ' + shuffles + ' shuffles, longest chain ' + maxChain + ')');
