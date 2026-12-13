// Balance simulator: plays whole games with simple bots so wave strength and
// prices can be tuned without a browser.
//
//   node --no-warnings scripts/simulate.mjs            # every map, every bot
//   node --no-warnings scripts/simulate.mjs meadow     # one map
//   node --no-warnings scripts/simulate.mjs meadow smart -v
import { Sim, MAPS, TOWERS, COLS, ROWS, TILE, WIN_WAVE, BALANCE, coverage, makeWave } from '../js/pest-logic.js';

const args = process.argv.slice(2);
const verbose = args.includes('-v');
const wanted = args.filter((a) => !a.startsWith('-'));
for (const a of args) { const m = /^--(hpA|hpB|budgetA|budgetB|bossExp)=(.+)$/.exec(a); if (m) BALANCE[m[1]] = Number(m[2]); }
const maxWave = Number((args.find((a) => a.startsWith('--waves=')) || '--waves=26').split('=')[1]);

function bestTile(sim, type) {
    const range = TOWERS[type].levels[0].range * TILE;
    let best = null;
    let bestScore = -1;
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (!sim.tileFree(c, r)) continue;
            // Spread towers out a little so the same spot is not stacked.
            let near = 0;
            for (const t of sim.towers) near += Math.hypot(t.c - c, t.r - r) < 1.5 ? 1 : 0;
            const score = coverage(sim, c, r, range) - near * 3;
            if (score > bestScore) { bestScore = score; best = [c, r]; }
        }
    }
    return best;
}

const PLANS = {
    // A sensible player: mixed towers, upgrades as money allows.
    smart: { plan: ['sling', 'sling', 'pepper', 'honey', 'hawk', 'pepper', 'sling', 'hawk', 'honey', 'pepper', 'hawk', 'sling'], upgrades: true, maxTowers: 16 },
    // Only cheap towers, never upgraded.
    naive: { plan: ['sling'], upgrades: false, maxTowers: 24 },
    // Spams the sniper and the cannon.
    heavy: { plan: ['hawk', 'pepper', 'hawk', 'pepper'], upgrades: true, maxTowers: 16 },
    // Builds a few towers, upgrades them all, then stops placing.
    turtle: { plan: ['sling', 'pepper', 'hawk', 'honey'], upgrades: true, maxTowers: 7 }
};

function spend(sim, bot, counter) {
    for (let guard = 0; guard < 80; guard++) {
        const maxT = bot.maxTowers || 40;
        const builds = sim.towers.length;
        const upgradeSpend = sim.towers.reduce((a, t) => a + (t.spent - TOWERS[t.type].cost), 0);
        const buildSpend = sim.towers.reduce((a, t) => a + TOWERS[t.type].cost, 0);
        const preferBuild = builds < 4 || !bot.upgrades || (builds < maxT && upgradeSpend > buildSpend * (bot.ratio || 1.0));
        if (preferBuild && builds < maxT) {
            const type = bot.plan[counter.n % bot.plan.length];
            if (sim.coins < TOWERS[type].cost) break;
            const spot = bestTile(sim, type);
            if (!spot) break;
            if (sim.build(type, spot[0], spot[1]).ok) { counter.n++; continue; }
            break;
        }
        const cands = sim.towers.filter((t) => sim.upgradeCost(t) !== null).sort((a, b) => a.level - b.level || b.damage - a.damage);
        if (!cands.length) {
            if (builds < maxT && sim.coins >= TOWERS[bot.plan[counter.n % bot.plan.length]].cost) {
                const type = bot.plan[counter.n % bot.plan.length];
                const spot = bestTile(sim, type);
                if (spot && sim.build(type, spot[0], spot[1]).ok) { counter.n++; continue; }
            }
            break;
        }
        const t = cands[0];
        if (sim.coins < sim.upgradeCost(t)) break;
        sim.upgrade(t);
    }
}

function play(mapIndex, botName) {
    const bot = PLANS[botName];
    const sim = new Sim(mapIndex, 12345);
    const counter = { n: 0 };
    const log = [];
    const dt = 1 / 30;
    let reached = 0;
    while (!sim.over && sim.wave < maxWave) {
        spend(sim, bot, counter);
        const livesBefore = sim.lives;
        sim.sendWave();
        const wave = sim.wave;
        let t = 0;
        while (!sim.over && (sim.spawners.length || sim.enemies.length) && t < 400) {
            sim.update(dt);
            sim.drainEvents();
            t += dt;
            // Spend between kills too, like a player would.
            if (Math.round(t / dt) % 90 === 0) spend(sim, bot, counter);
        }
        reached = wave;
        log.push({ wave, lost: livesBefore - sim.lives, lives: sim.lives, coins: sim.coins, towers: sim.towers.length, lv: sim.towers.reduce((a, b) => a + b.level, 0), secs: Math.round(t) });
    }
    return { sim, log, reached };
}

const maps = MAPS.map((m, i) => ({ m, i })).filter(({ m }) => !wanted.length || wanted.includes(m.id) || wanted.includes(String(MAPS.indexOf(m))));
const bots = Object.keys(PLANS).filter((b) => !wanted.length || wanted.includes(b) || !wanted.some((w) => PLANS[w]));

if (verbose) {
    for (let n = 1; n <= 25; n++) {
        const w = makeWave(n);
        console.log('wave', n, w.groups.map((g) => g.count + 'x' + g.type).join(' + '));
    }
}

for (const { m, i } of maps) {
    for (const b of bots) {
        const { sim, log, reached } = play(i, b);
        const status = sim.over ? 'LOST on wave ' + reached : sim.wave >= WIN_WAVE ? 'survived ' + reached + ' waves' : 'stopped at ' + reached;
        console.log(`${m.id.padEnd(7)} ${b.padEnd(6)} ${status.padEnd(22)} lives ${String(sim.lives).padStart(2)}  score ${sim.score}  towers ${sim.towers.length}`);
        if (verbose) {
            for (const l of log) {
                console.log(`   w${String(l.wave).padStart(2)} lost ${String(l.lost).padStart(2)} lives ${String(l.lives).padStart(2)} coins ${String(l.coins).padStart(4)} towers ${String(l.towers).padStart(2)} lvSum ${String(l.lv).padStart(2)} ${l.secs}s`);
            }
        }
    }
}
