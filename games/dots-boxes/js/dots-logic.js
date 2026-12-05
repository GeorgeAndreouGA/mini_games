// Pure game logic for Dots & Boxes (no DOM, no Phaser) so it can be tested in Node.
//
// A board has N x N boxes and (N + 1) x (N + 1) dots.
// Edges are numbered 0..E-1:
//   horizontal edge (r, c), r in 0..N, c in 0..N-1  -> id = r * N + c
//   vertical edge   (r, c), r in 0..N-1, c in 0..N  -> id = H + r * (N + 1) + c
// where H = (N + 1) * N is the number of horizontal edges.

export function createBoard(n) {
    const H = (n + 1) * n;
    const E = H * 2;
    const edgeBoxes = [];
    const boxEdges = [];

    for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
            boxEdges.push([
                r * n + c,                 // top
                (r + 1) * n + c,           // bottom
                H + r * (n + 1) + c,       // left
                H + r * (n + 1) + c + 1    // right
            ]);
        }
    }

    for (let e = 0; e < E; e++) edgeBoxes.push([]);
    boxEdges.forEach((edges, b) => edges.forEach((e) => edgeBoxes[e].push(b)));

    return {
        n,
        H,
        E,
        edgeBoxes,
        boxEdges,
        lines: new Array(E).fill(0),       // 0 = empty, otherwise player (1 or 2) who drew it
        sides: new Array(n * n).fill(0),   // number of drawn sides per box
        owner: new Array(n * n).fill(0),   // 0 = unclaimed, otherwise player
        scores: [0, 0, 0],
        movesLeft: E
    };
}

export function edgeInfo(board, e) {
    const { n, H } = board;
    if (e < H) return { horizontal: true, r: Math.floor(e / n), c: e % n };
    const k = e - H;
    return { horizontal: false, r: Math.floor(k / (n + 1)), c: k % (n + 1) };
}

export function cloneBoard(b) {
    return {
        n: b.n, H: b.H, E: b.E,
        edgeBoxes: b.edgeBoxes,
        boxEdges: b.boxEdges,
        lines: b.lines.slice(),
        sides: b.sides.slice(),
        owner: b.owner.slice(),
        scores: b.scores.slice(),
        movesLeft: b.movesLeft
    };
}

// Draw edge e for player p. Returns the list of boxes it completed.
export function applyMove(board, e, p) {
    if (board.lines[e]) return null;
    board.lines[e] = p;
    board.movesLeft--;
    const done = [];
    for (const b of board.edgeBoxes[e]) {
        board.sides[b]++;
        if (board.sides[b] === 4) {
            board.owner[b] = p;
            board.scores[p]++;
            done.push(b);
        }
    }
    return done;
}

export function isOver(board) {
    return board.movesLeft === 0;
}

export function freeEdges(board) {
    const out = [];
    for (let e = 0; e < board.E; e++) if (!board.lines[e]) out.push(e);
    return out;
}

function completes(board, e) {
    return board.edgeBoxes[e].some((b) => board.sides[b] === 3);
}

// A safe edge completes nothing and gives no box its third side.
function isSafe(board, e) {
    return board.edgeBoxes[e].every((b) => board.sides[b] < 2);
}

function missingEdges(board, b) {
    return board.boxEdges[b].filter((e) => !board.lines[e]);
}

// Greedy capture sequence: how many boxes the player to move collects by
// taking every available box in a row. Mutates the board.
function greedyCapture(board, p) {
    let total = 0;
    for (;;) {
        let found = -1;
        for (let e = 0; e < board.E; e++) {
            if (!board.lines[e] && completes(board, e)) { found = e; break; }
        }
        if (found < 0) return total;
        total += applyMove(board, found, p).length;
    }
}

function pick(list, rng) {
    return list[Math.floor(rng() * list.length)];
}

// How many boxes the opponent can grab right after we play e.
function giveaway(board, e) {
    const sim = cloneBoard(board);
    applyMove(sim, e, 1);
    return greedyCapture(sim, 2);
}

function leastDamaging(board, free, rng) {
    let best = Infinity;
    let bestMoves = [];
    for (const e of free) {
        const g = giveaway(board, e);
        if (g < best) { best = g; bestMoves = [e]; }
        else if (g === best) bestMoves.push(e);
    }
    return pick(bestMoves, rng);
}

// Easy CPU: grabs most free boxes, otherwise plays a random safe line.
function easyMove(board, rng) {
    const free = freeEdges(board);
    const captures = free.filter((e) => completes(board, e));
    if (captures.length && rng() < 0.75) return pick(captures, rng);
    const safe = free.filter((e) => isSafe(board, e) && !completes(board, e));
    if (safe.length) return pick(safe, rng);
    if (captures.length) return pick(captures, rng);
    return pick(free, rng);
}

// When a 3-sided box A is the second-to-last box of a chain whose last box B
// has 2 sides, return B's far edge: playing it hands the opponent both boxes
// (a "domino") but forces them to open the next chain for us.
function doubleDealEdge(board, captureEdge) {
    const boxes = board.edgeBoxes[captureEdge];
    const a = boxes.find((b) => board.sides[b] === 3);
    if (a === undefined) return -1;
    // The capture edge must be shared with B, a 2-sided box.
    const bBox = boxes.find((b) => b !== a);
    if (bBox === undefined || board.sides[bBox] !== 2) return -1;
    const far = missingEdges(board, bBox).find((e) => e !== captureEdge);
    if (far === undefined) return -1;
    // B must be the end of the chain: far edge leads off-board or to a box
    // that won't become capturable.
    const beyond = board.edgeBoxes[far].find((b) => b !== bBox);
    if (beyond !== undefined && board.sides[beyond] >= 2) return -1;
    return far;
}

// Hard CPU: takes boxes, avoids giving away third sides, sacrifices the
// smallest chain when forced, and keeps control in the endgame with
// "all but two" double-dealing.
function hardMove(board, rng) {
    const free = freeEdges(board);
    const captures = free.filter((e) => completes(board, e));

    if (captures.length) {
        // Look ahead: after grabbing everything on offer, is there still a safe move?
        const after = cloneBoard(board);
        greedyCapture(after, 1);
        const safeAfter = freeEdges(after).some((e) => isSafe(after, e));
        const remaining = after.owner.filter((o) => o === 0).length;
        if (!safeAfter && remaining >= 3) {
            // Only double-deal when this capture is the last pair of a chain and
            // nothing else is capturable right now.
            const capBoxes = new Set();
            captures.forEach((e) => board.edgeBoxes[e].forEach((b) => { if (board.sides[b] === 3) capBoxes.add(b); }));
            if (capBoxes.size === 1) {
                for (const e of captures) {
                    const far = doubleDealEdge(board, e);
                    if (far >= 0) return far;
                }
            }
        }
        // Prefer captures that set up another capture (keeps walking the chain).
        return pick(captures, rng);
    }

    const safe = free.filter((e) => isSafe(board, e));
    if (safe.length) return pick(safe, rng);

    // Forced to open something: give away as little as possible.
    return leastDamaging(board, free, rng);
}

export function cpuMove(board, level, rng) {
    rng = rng || Math.random;
    return level === 'hard' ? hardMove(board, rng) : easyMove(board, rng);
}
