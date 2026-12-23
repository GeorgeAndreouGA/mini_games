// Build-time check: every course can be flown. A bot plays many seeds through the
// same rules the browser uses, with the honey shield ignored.
import {
    Flight, BEE_R, GROUND, BLOOM_W, centreAt, gapFor
} from '../js/bee-sim.js';

const DT = 1 / 120;
const SEEDS = 60;
const TARGET = 200;
let failed = false;
const fail = msg => { failed = true; console.error('  FAIL ' + msg); };

// The course itself: gaps stay on screen and never shrink below the floor.
for (let seed = 1; seed <= SEEDS; seed++) {
    const f = new Flight(seed);
    for (let i = 0; i < 400; i++) {
        const g = f.makeGate(0);
        const top = g.c - g.amp - g.gap / 2;
        const bottom = g.c + g.amp + g.gap / 2;
        if (g.gap < gapFor(1000) - 0.001) fail('seed ' + seed + ': gap ' + g.gap + ' too small at gate ' + g.n);
        if (top < 40 || bottom > GROUND - 40) fail('seed ' + seed + ': gate ' + g.n + ' leaves the screen');
        if (failed) break;
    }
}

function botWantsFlap(f) {
    const next = f.gates.find(g => g.x + BLOOM_W / 2 + BEE_R > 0);
    // A flap replaces the bee's speed, so its top is always 62 above where it
    // flapped: flapping just under the middle of the gap keeps both edges clear.
    const arrive = Math.max(0, next.x - BLOOM_W / 2) / f.speed;
    const target = centreAt(next, f.t + arrive / 2) + 30;
    return f.vy > -80 && f.y > target;
}

let worst = Infinity;
for (let seed = 1; seed <= SEEDS; seed++) {
    const f = new Flight(seed);
    let steps = 0;
    while (f.phase === 'flying' && f.score < TARGET && steps++ < 120 * 600) {
        if (botWantsFlap(f)) f.flap();
        f.jar = 0;
        f.step(DT);
        f.drain();
    }
    worst = Math.min(worst, f.score);
    if (f.score < TARGET) fail('seed ' + seed + ': bot stopped at ' + f.score + ' (y=' + Math.round(f.y) + ')');
}

// The shield saves exactly one bump, then the next one ends the flight.
{
    const f = new Flight(5);
    f.jar = 5;
    let pops = 0, hits = 0;
    for (let i = 0; i < 120 * 30 && f.phase !== 'done'; i++) {
        f.step(DT);
        for (const e of f.drain()) {
            if (e.type === 'pop') pops++;
            if (e.type === 'hit') hits++;
        }
    }
    if (pops !== 1) fail('shield: expected one pop, got ' + pops);
    if (f.phase !== 'done') fail('shield: the flight never ended');
    if (hits > 1) fail('shield: hit reported ' + hits + ' times');
}

if (failed) process.exit(1);
console.log('Flight check passed: ' + SEEDS + ' courses flown to ' + worst + ' gates.');
