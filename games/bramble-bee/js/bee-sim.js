// Flight rules for Bramble Bee. No DOM here: the browser draws this state and
// scripts/check-flight.mjs flies it at build time.
//
// Coordinates: the bee sits at x = 0 and the meadow moves left past it.
// y grows downwards, in a world 640 units tall.

export const H = 640;
export const GROUND = 572;          // top of the meadow
export const GRAVITY = 1500;
export const FLAP_V = -430;
export const MAX_FALL = 560;
export const BEE_R = 13;            // hit circle, a little smaller than the drawn bee
export const STEM_W = 40;
export const BLOOM_W = 80;
export const BLOOM_H = 32;
export const BLOOM_ROUND = 14;      // rounded corners, so grazes feel fair
export const SPACING = 262;         // distance between flower gates
export const FIRST_X = 470;
export const POLLEN_R = 11;
export const JAR = 5;               // pollen needed for a honey shield
export const SHIELD_GRACE = 1.2;    // seconds of safety after the shield pops

const SPAWN_AHEAD = 1300;
const DROP_BEHIND = -420;
const EDGE = 56;                    // least stem showing above or below a gap
const MAX_STEP = 150;               // largest height change between two gates
const START_Y = 280;

export const speedFor = score => Math.min(218, 158 + score * 1.6);
export const gapFor = n => Math.max(146, 190 - n * 1.1);

function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Height of a gate's gap centre at flight time t (some gates sway). */
export function centreAt(gate, t) {
    return gate.amp ? gate.c + gate.amp * Math.sin(t * gate.freq + gate.ph) : gate.c;
}

function hitsBox(x, y, r, x0, y0, x1, y1, round) {
    const cx = clamp(x, x0 + round, x1 - round);
    const cy = clamp(y, y0 + round, y1 - round);
    const dx = x - cx;
    const dy = y - cy;
    return dx * dx + dy * dy < (r + round) * (r + round);
}

/** Does a circle of radius r at height y (x = 0) touch this gate at time t? */
export function hitsGate(gate, y, r, t) {
    if (Math.abs(gate.x) > BLOOM_W / 2 + r) return false;
    const c = centreAt(gate, t);
    const top = c - gate.gap / 2;
    const bottom = c + gate.gap / 2;
    const sl = gate.x - STEM_W / 2;
    const sr = gate.x + STEM_W / 2;
    const bl = gate.x - BLOOM_W / 2;
    const br = gate.x + BLOOM_W / 2;
    return hitsBox(0, y, r, bl, top - BLOOM_H, br, top, BLOOM_ROUND) ||
        hitsBox(0, y, r, bl, bottom, br, bottom + BLOOM_H, BLOOM_ROUND) ||
        hitsBox(0, y, r, sl, -2000, sr, top - BLOOM_H + 8, 0) ||
        hitsBox(0, y, r, sl, bottom + BLOOM_H - 8, sr, GROUND + 40, 0);
}

export class Flight {
    constructor(seed = 1) {
        this.reset(seed);
    }

    reset(seed) {
        this.rand = mulberry32(seed);
        this.phase = 'flying';      // flying → falling → done
        this.ceiling = 0;           // highest the bee can climb (above 0 on tall screens)
        this.ahead = SPAWN_AHEAD;   // how far ahead gates exist (more on very wide screens)
        this.t = 0;
        this.y = START_Y;
        this.vy = 0;
        this.score = 0;
        this.jar = 0;               // 0..JAR; a full jar is the shield
        this.pollenTotal = 0;
        this.grace = 0;
        this.count = 0;             // gates made so far
        this.lastC = START_Y;
        this.gates = [];
        this.events = [];
        this.spawn();
    }

    get shield() {
        return this.jar >= JAR;
    }

    get speed() {
        return speedFor(this.score);
    }

    spawn() {
        const last = this.gates[this.gates.length - 1];
        let x = last ? last.x + SPACING : FIRST_X;
        while (!this.gates.length || this.gates[this.gates.length - 1].x < this.ahead) {
            this.gates.push(this.makeGate(x));
            x += SPACING;
        }
    }

    makeGate(x) {
        const r = this.rand;
        const n = this.count++;
        const gap = gapFor(n);
        let amp = 0;
        const swayChance = n >= 12 ? Math.min(0.5, 0.2 + (n - 12) * 0.02) : 0;
        const swayRoll = r();
        const ampRoll = r();
        if (swayRoll < swayChance) amp = 14 + ampRoll * 18;
        const lo = EDGE + gap / 2 + amp;
        const hi = GROUND - EDGE - gap / 2 - amp;
        // The first gate is level with the start, so the opening is gentle.
        const step = n === 0 ? 30 : MAX_STEP - amp;
        const c = clamp(this.lastC + (r() * 2 - 1) * step, lo, hi);
        this.lastC = c;

        const gate = {
            n, x, c, gap, amp,
            freq: 1.2 + r() * 0.7,
            ph: r() * Math.PI * 2,
            petals: Math.floor(r() * 5),
            seed: Math.floor(r() * 1000),
            passed: false,
            pollen: null
        };

        // Pollen sits either inside the gap or in the open air before the gate.
        const pr = r();
        const where = r();
        const off = r() * 2 - 1;
        if (n > 0 && pr < 0.55) {
            if (where < 0.5) {
                gate.pollen = { dx: 0, dy: off * (gap / 2 - 36), free: false };
            } else {
                const prev = this.gates[this.gates.length - 1];
                const mid = prev ? (prev.c + c) / 2 : c;
                gate.pollen = { dx: -SPACING / 2, y: clamp(mid + off * 60, 70, GROUND - 60), free: true };
            }
        }
        return gate;
    }

    /** Where a gate's pollen is right now, or null. */
    pollenPos(gate) {
        const p = gate.pollen;
        if (!p) return null;
        return { x: gate.x + p.dx, y: p.free ? p.y : centreAt(gate, this.t) + p.dy };
    }

    flap() {
        if (this.phase !== 'flying') return false;
        this.vy = FLAP_V;
        this.events.push({ type: 'flap' });
        return true;
    }

    emit(type, data) {
        this.events.push(Object.assign({ type }, data));
    }

    drain() {
        const out = this.events;
        this.events = [];
        return out;
    }

    step(dt) {
        if (this.phase === 'done') return;
        this.t += dt;
        this.vy = Math.min(MAX_FALL, this.vy + GRAVITY * dt);
        this.y += this.vy * dt;
        if (this.y < this.ceiling + BEE_R) {
            this.y = this.ceiling + BEE_R;
            this.vy = 0;
        }

        if (this.phase === 'falling') {
            if (this.y + BEE_R >= GROUND) {
                this.y = GROUND - BEE_R;
                this.phase = 'done';
                this.emit('ground');
            }
            return;
        }

        if (this.grace > 0) this.grace = Math.max(0, this.grace - dt);

        const dx = this.speed * dt;
        for (const g of this.gates) {
            g.x -= dx;
            if (!g.passed && g.x < -10) {
                g.passed = true;
                this.score += 1;
                this.emit('pass', { score: this.score });
            }
            const p = this.pollenPos(g);
            if (p && Math.hypot(p.x, p.y - this.y) < BEE_R + POLLEN_R + 3) {
                g.pollen = null;
                this.pollenTotal += 1;
                const had = this.shield;
                if (!had) this.jar += 1;
                this.emit('pollen', { x: p.x, y: p.y });
                if (!had && this.shield) this.emit('shield');
            }
        }
        while (this.gates.length && this.gates[0].x < DROP_BEHIND) this.gates.shift();
        this.spawn();

        const onGround = this.y + BEE_R >= GROUND;
        let hit = onGround;
        if (!hit && this.grace <= 0) {
            for (const g of this.gates) {
                if (hitsGate(g, this.y, BEE_R, this.t)) { hit = true; break; }
            }
        }
        if (!hit) return;

        if (this.shield || this.grace > 0) {
            if (this.shield) {
                this.jar = 0;
                this.grace = SHIELD_GRACE;
                this.emit('pop');
            }
            if (onGround) {
                this.y = GROUND - BEE_R;
                this.vy = FLAP_V;
            }
            return;
        }

        this.phase = 'falling';
        this.vy = Math.min(this.vy, -220);
        this.emit('hit');
    }
}
