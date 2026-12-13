// Tidepool Tumble: the Voyage. Levels are generated from the level number, so
// there is no table to maintain and the voyage never ends.

import { ROWS, COLS, mulberry32 } from './engine.js';

export const KIND_NAMES = ['starfish', 'crab', 'jellyfish', 'pufferfish', 'seashell', 'fish'];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Sand patterns: which squares start under sand.
const PATTERNS = [
    // ring around the edge of the middle
    (r, c) => (r === 2 || r === 5) && c >= 2 && c <= 5 || (c === 2 || c === 5) && r >= 2 && r <= 5,
    // a band across the middle
    (r) => r === 3 || r === 4,
    // checkerboard in the centre
    (r, c) => r >= 1 && r <= 6 && c >= 1 && c <= 6 && (r + c) % 2 === 0,
    // two columns
    (r, c) => c === 2 || c === 5,
    // corners
    (r, c) => (r < 3 || r > 4) && (c < 3 || c > 4),
    // a big diamond
    (r, c) => Math.abs(r - 3.5) + Math.abs(c - 3.5) <= 3.5,
    // bottom rows
    (r) => r >= 5,
    // a plus
    (r, c) => r === 3 || r === 4 || c === 3 || c === 4
];

export function levelDef(n) {
    const rand = mulberry32(n * 7919 + 13);
    const kinds = n < 6 ? 5 : 6;
    const slot = (n - 1) % 4; // 0 score, 1 collect, 2 sand, 3 mixed
    const tier = Math.min(n, 60); // difficulty stops climbing here

    const def = { n, kinds, moves: 0, goals: [], sand: null };

    if (slot === 0) {
        def.moves = clamp(22 - Math.floor(tier / 6), 14, 22);
        def.goals.push({ type: 'score', target: 1500 + Math.min(tier, 45) * 140 });
    } else if (slot === 1) {
        def.moves = clamp(20 - Math.floor(tier / 8), 14, 20);
        def.goals.push({ type: 'collect', kind: Math.floor(rand() * kinds), n: clamp(14 + Math.floor(tier * 0.55), 14, 28) });
    } else if (slot === 2) {
        def.moves = clamp(22 - Math.floor(tier / 8), 16, 22);
        def.goals.push({ type: 'sand' });
        def.sand = makeSand(n, rand);
    } else {
        def.moves = clamp(24 - Math.floor(tier / 8), 18, 24);
        const k1 = Math.floor(rand() * kinds);
        let k2 = Math.floor(rand() * kinds);
        if (k2 === k1) k2 = (k1 + 1) % kinds;
        const amt = clamp(10 + Math.floor(tier * 0.5), 10, 24);
        def.goals.push({ type: 'collect', kind: k1, n: amt });
        def.goals.push({ type: 'collect', kind: k2, n: amt });
        if (n > 8) def.goals.push({ type: 'score', target: 1000 + tier * 120 });
    }
    return def;
}

function makeSand(n, rand) {
    const pick = PATTERNS[Math.floor(rand() * PATTERNS.length)];
    const sand = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
    let cells = 0;
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (pick(r, c)) { sand[r][c] = 1; cells++; }
        }
    }
    // Later levels bury some squares twice.
    if (n >= 11) {
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (sand[r][c] && rand() < Math.min(0.35, (n - 10) * 0.02)) sand[r][c] = 2;
            }
        }
    }
    // Keep the pile climbable: cap the number of squares for the early levels.
    if (n < 8 && cells > 14) {
        let extra = cells - 14;
        for (let r = ROWS - 1; r >= 0 && extra > 0; r--) {
            for (let c = 0; c < COLS && extra > 0; c++) if (sand[r][c]) { sand[r][c] = 0; extra--; }
        }
    }
    return sand;
}

// Progress against each goal. stats = { score, collected: number[], sandLeft }
export function goalStatus(def, stats) {
    return def.goals.map((g) => {
        if (g.type === 'score') {
            return { goal: g, cur: Math.min(stats.score, g.target), target: g.target, done: stats.score >= g.target };
        }
        if (g.type === 'collect') {
            const cur = Math.min(stats.collected[g.kind] || 0, g.n);
            return { goal: g, cur, target: g.n, done: cur >= g.n };
        }
        return { goal: g, cur: stats.sandTotal - stats.sandLeft, target: stats.sandTotal, done: stats.sandLeft <= 0 };
    });
}

export const allDone = (status) => status.every((s) => s.done);

// 3 stars for finishing with plenty of moves in hand, 1 for scraping through.
export function starsFor(def, movesLeft) {
    const ratio = movesLeft / def.moves;
    return ratio >= 0.3 ? 3 : ratio >= 0.12 ? 2 : 1;
}
