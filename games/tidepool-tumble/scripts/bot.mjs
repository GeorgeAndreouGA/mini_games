// Level-balance helper (not part of the build): a greedy bot plays Voyage levels
// so we can see roughly how hard each one is.  node scripts/bot.mjs [from] [to] [games]
import { createState, play, findMoves, mulberry32, sandLeft } from '../js/engine.js';
import { levelDef, goalStatus, allDone, starsFor } from '../js/levels.js';

function clone(s) {
    return {
        rows: s.rows, cols: s.cols, kinds: s.kinds, rand: mulberry32(12345), nextId: s.nextId,
        grid: s.grid.map((row) => row.map((t) => ({ ...t }))),
        sand: s.sand.map((row) => row.slice())
    };
}

function playLevel(n, seed) {
    const def = levelDef(n);
    const s = createState({ kinds: def.kinds, rand: mulberry32(seed), sand: def.sand });
    const sandTotal = sandLeft(s);
    const stats = { score: 0, collected: new Array(def.kinds).fill(0), sandLeft: sandTotal, sandTotal };
    let movesLeft = def.moves;
    while (movesLeft > 0) {
        const status = goalStatus(def, stats);
        if (allDone(status)) return { win: true, stars: starsFor(def, movesLeft), movesLeft };
        let best = null, bestVal = -1;
        for (const [a, b] of findMoves(s)) {
            const c = clone(s);
            const res = play(c, a, b);
            let val = res.score * 0.05;
            def.goals.forEach((g) => {
                if (g.type === 'collect') val += Math.min(res.collected[g.kind], Math.max(0, g.n - stats.collected[g.kind])) * 10;
                if (g.type === 'sand') val += res.sandHits.length * 14;
            });
            val += Math.random() * 2;
            if (val > bestVal) { bestVal = val; best = [a, b]; }
        }
        const res = play(s, best[0], best[1]);
        movesLeft--;
        stats.score += res.score;
        res.collected.forEach((v, k) => { stats.collected[k] += v; });
        stats.sandLeft = sandLeft(s);
    }
    return { win: allDone(goalStatus(def, stats)), stars: 0, movesLeft: 0 };
}

const from = Number(process.argv[2] || 1), to = Number(process.argv[3] || 40), games = Number(process.argv[4] || 20);
for (let n = from; n <= to; n++) {
    let wins = 0, stars = 0;
    for (let g = 0; g < games; g++) {
        const r = playLevel(n, n * 1000 + g);
        if (r.win) { wins++; stars += r.stars; }
    }
    const def = levelDef(n);
    const label = def.goals.map((g) => g.type === 'score' ? 'score ' + g.target : g.type === 'collect' ? 'collect ' + g.n + 'x' + g.kind : 'sand ' + def.sand.flat().reduce((a, b) => a + b, 0)).join(' + ');
    console.log('level ' + String(n).padStart(2) + '  moves ' + def.moves + '  ' + label.padEnd(34) + ' bot wins ' + String(Math.round(100 * wins / games)).padStart(3) + '%  avg stars ' + (wins ? (stars / wins).toFixed(1) : '-'));
}
