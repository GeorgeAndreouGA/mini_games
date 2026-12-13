// Pest Patrol: pure game rules. No Phaser, no DOM, so the same code runs in the
// browser scene and in the balance simulator (scripts/simulate.mjs).
//
// Everything is measured in the "landscape frame": a 12 x 8 grid of 80px tiles
// (960 x 640). The scene draws that frame transposed when the screen is portrait.

export const TILE = 80;
export const COLS = 12;
export const ROWS = 8;
export const WIDTH = COLS * TILE;
export const HEIGHT = ROWS * TILE;
export const WIN_WAVE = 20;
export const MAX_LEVEL = 3;
export const SELL_RATE = 0.7;

export function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ── Bugs ──────────────────────────────────────────────────────────────────
// speed = px/s along the path, armor = flat damage removed from every hit,
// slowResist = share of a slow effect the bug shrugs off.
export const BUGS = {
    aphid:  { name: 'Aphid',            hp: 24,  speed: 62,  reward: 5,  leak: 1,  r: 15, armor: 0, slowResist: 0 },
    ant:    { name: 'Ant',              hp: 16,  speed: 112, reward: 5,  leak: 1,  r: 12, armor: 0, slowResist: 0 },
    beetle: { name: 'Armored Beetle',   hp: 110, speed: 52,  reward: 12, leak: 2,  r: 19, armor: 3, slowResist: 0 },
    wasp:   { name: 'Wasp',             hp: 52,  speed: 98,  reward: 11, leak: 2,  r: 14, armor: 0, slowResist: 0.4 },
    snail:  { name: 'Slime Snail',      hp: 260, speed: 30,  reward: 24, leak: 3,  r: 22, armor: 4, slowResist: 0 },
    stag:   { name: 'Stag Beetle King', hp: 600, speed: 38,  reward: 120, leak: 10, r: 32, armor: 6, slowResist: 0.5, boss: true }
};

const UNLOCK = { aphid: 1, ant: 3, beetle: 5, wasp: 8, snail: 11 };
const POINTS = { aphid: 1, ant: 1, beetle: 4, wasp: 3, snail: 9 };
const GAPS = { aphid: 0.8, ant: 0.45, beetle: 1.3, wasp: 0.75, snail: 1.9, stag: 3 };

// Tuned with scripts/simulate.mjs. Bug health grows faster than a wave's head count.
export const BALANCE = { hpA: 0.5, hpB: 0.07, budgetA: 3.4, budgetB: 0.13, bossExp: 0.85 };

export function hpMul(n) {
    return 1 + BALANCE.hpA * (n - 1) + BALANCE.hpB * (n - 1) * (n - 1);
}

// One wave: groups of bugs that walk in one after another.
export function makeWave(n) {
    const rnd = mulberry32(n * 7919 + 101);
    const unlocked = Object.keys(UNLOCK).filter((k) => n >= UNLOCK[k]);
    const boss = n % 5 === 0;
    let budget = 10 + n * BALANCE.budgetA + n * n * BALANCE.budgetB;
    if (boss) budget *= 0.6;

    const groupCount = n < 3 ? 1 : Math.min(4, 1 + Math.floor((n + 1) / 4));
    const picks = [];
    for (let i = 0; i < groupCount; i++) {
        let pool = unlocked.filter((t) => !picks.includes(t));
        if (!pool.length) pool = unlocked;
        // Newer bugs are more likely, so waves keep feeling fresh.
        const weights = pool.map((t) => 1 + unlocked.indexOf(t) * 0.9);
        const total = weights.reduce((a, b) => a + b, 0);
        let roll = rnd() * total;
        let idx = 0;
        while (idx < pool.length - 1 && roll > weights[idx]) { roll -= weights[idx]; idx++; }
        picks.push(pool[idx]);
    }
    const shares = picks.map(() => 0.6 + rnd() * 0.8);
    const shareSum = shares.reduce((a, b) => a + b, 0);
    const gapScale = Math.max(0.6, 1 - n * 0.012);
    const groups = picks.map((type, i) => ({
        type,
        count: Math.max(3, Math.round((budget * shares[i] / shareSum) / POINTS[type])),
        gap: GAPS[type] * gapScale
    }));
    if (boss) {
        groups.push({ type: 'stag', count: 1 + Math.floor(n / 15), gap: GAPS.stag });
    }
    return { n, boss, groups };
}

function bugHp(type, n, scale) {
    const base = BUGS[type];
    if (base.boss) return base.hp * Math.pow(hpMul(n), BALANCE.bossExp) * scale;
    return base.hp * hpMul(n) * scale;
}

// ── Towers ────────────────────────────────────────────────────────────────
// range is in tiles; every level lists its full stats. `cost` on a level is the
// price of upgrading TO that level.
export const TOWERS = {
    sling: {
        name: 'Pebble Slinger', short: 'Slinger', cost: 50, key: '1',
        blurb: 'Fast pebbles at a single bug. Cheap and reliable.',
        target: 'first',
        levels: [
            { dmg: 11, rate: 1.8, range: 2.4, speed: 560 },
            { dmg: 17, rate: 2.0, range: 2.6, speed: 580, cost: 45 },
            { dmg: 26, rate: 2.4, range: 2.8, speed: 600, cost: 85 }
        ]
    },
    honey: {
        name: 'Honey Pot', short: 'Honey', cost: 70, key: '2',
        blurb: 'Sticky pulses slow every bug in reach.',
        target: 'first',
        levels: [
            { dmg: 2, rate: 0.9, range: 2.0, slow: 0.35, dur: 1.5 },
            { dmg: 4, rate: 1.0, range: 2.3, slow: 0.42, dur: 1.7, cost: 60 },
            { dmg: 8, rate: 1.1, range: 2.6, slow: 0.5, dur: 2.0, cost: 100 }
        ]
    },
    pepper: {
        name: 'Pepper Cannon', short: 'Pepper', cost: 110, key: '3',
        blurb: 'Lobs a spicy shell that blasts bugs in an area.',
        target: 'first',
        levels: [
            { dmg: 34, rate: 0.55, range: 2.9, splash: 0.85, speed: 330 },
            { dmg: 55, rate: 0.6, range: 3.1, splash: 0.95, speed: 340, cost: 90 },
            { dmg: 88, rate: 0.7, range: 3.3, splash: 1.1, speed: 350, cost: 150 }
        ]
    },
    hawk: {
        name: 'Hawk Perch', short: 'Hawk', cost: 140, key: '4',
        blurb: 'A far-sighted hawk dives on the toughest bug. Slow, heavy hits.',
        target: 'strong',
        levels: [
            { dmg: 72, rate: 0.5, range: 4.2 },
            { dmg: 130, rate: 0.55, range: 4.5, cost: 110 },
            { dmg: 240, rate: 0.65, range: 4.8, cost: 190 }
        ]
    }
};

export const TOWER_ORDER = ['sling', 'honey', 'pepper', 'hawk'];
export const TARGET_MODES = ['first', 'last', 'strong', 'close'];
export const TARGET_LABELS = { first: 'First', last: 'Last', strong: 'Strong', close: 'Close' };

export function towerStats(type, level) {
    const l = TOWERS[type].levels[level - 1];
    return Object.assign({}, l, { rangePx: l.range * TILE, splashPx: (l.splash || 0) * TILE });
}

// ── Maps ──────────────────────────────────────────────────────────────────
// Waypoints are tile coordinates [col, row]; -1 means "just off the board".
// decor = tiles blocked by scenery.
export const MAPS = [
    {
        id: 'meadow', name: 'Sunny Meadow', blurb: 'One long winding path. A gentle start.',
        coins: 170, lives: 20, hpScale: 1.05,
        paths: [[[-1, 1], [10, 1], [10, 3], [1, 3], [1, 5], [10, 5], [10, 7], [11, 7]]],
        decor: [[2, 2, 'tree'], [6, 0, 'rock'], [4, 4, 'pond'], [8, 6, 'tree'], [0, 6, 'bush'], [11, 4, 'rock'], [7, 2, 'bush']]
    },
    {
        id: 'spiral', name: 'Spiral Patch', blurb: 'The bugs spiral in toward the pumpkin.',
        coins: 170, lives: 20, hpScale: 1,
        paths: [[[-1, 0], [11, 0], [11, 7], [0, 7], [0, 2], [9, 2], [9, 5], [3, 5]]],
        decor: [[5, 1, 'tree'], [2, 3, 'rock'], [6, 4, 'pond'], [10, 5, 'bush'], [4, 6, 'tree'], [8, 3, 'bush'], [1, 6, 'rock']]
    },
    {
        id: 'fork', name: 'Fork in the Road', blurb: 'Two burrows, one pumpkin. Bugs come from both sides.',
        coins: 210, lives: 20, hpScale: 0.78,
        paths: [
            [[-1, 1], [4, 1], [4, 4], [8, 4], [8, 2], [11, 2]],
            [[-1, 6], [6, 6], [6, 4], [8, 4], [8, 2], [11, 2]]
        ],
        decor: [[1, 3, 'tree'], [2, 4, 'rock'], [10, 5, 'tree'], [9, 0, 'pond'], [2, 7, 'bush'], [10, 3, 'rock'], [7, 7, 'bush']]
    }
];

// ── Paths ─────────────────────────────────────────────────────────────────
export class Path {
    constructor(waypoints) {
        this.waypoints = waypoints;
        this.pts = waypoints.map(([c, r]) => ({ x: (c + 0.5) * TILE, y: (r + 0.5) * TILE }));
        this.segs = [];
        let len = 0;
        for (let i = 1; i < this.pts.length; i++) {
            const a = this.pts[i - 1];
            const b = this.pts[i];
            const l = Math.hypot(b.x - a.x, b.y - a.y);
            this.segs.push({ a, b, l, start: len, ang: Math.atan2(b.y - a.y, b.x - a.x) });
            len += l;
        }
        this.length = len;
    }

    // Fills out.x / out.y / out.ang for a distance along the path.
    at(d, out) {
        const o = out || {};
        const segs = this.segs;
        if (d <= 0) {
            o.x = this.pts[0].x; o.y = this.pts[0].y; o.ang = segs[0].ang;
            return o;
        }
        for (let i = 0; i < segs.length; i++) {
            const s = segs[i];
            if (d <= s.start + s.l || i === segs.length - 1) {
                const t = Math.min(1, (d - s.start) / s.l);
                o.x = s.a.x + (s.b.x - s.a.x) * t;
                o.y = s.a.y + (s.b.y - s.a.y) * t;
                o.ang = s.ang;
                return o;
            }
        }
        return o;
    }
}

export function buildGrid(map) {
    const grid = [];
    for (let r = 0; r < ROWS; r++) grid.push(new Array(COLS).fill(0));
    for (const wps of map.paths) {
        for (let i = 1; i < wps.length; i++) {
            const [c0, r0] = wps[i - 1];
            const [c1, r1] = wps[i];
            for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) {
                for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) {
                    if (c >= 0 && c < COLS && r >= 0 && r < ROWS) grid[r][c] = 1;
                }
            }
        }
    }
    for (const [c, r] of map.decor) {
        if (grid[r][c] === 0) grid[r][c] = 2;
    }
    return grid;
}

// ── Simulation ────────────────────────────────────────────────────────────
export class Sim {
    constructor(mapIndex, seed) {
        this.mapIndex = mapIndex;
        this.map = MAPS[mapIndex];
        this.paths = this.map.paths.map((w) => new Path(w));
        this.grid = buildGrid(this.map);
        this.seed = seed === undefined ? (Math.random() * 4294967296) >>> 0 : seed;
        this.reset();
    }

    reset() {
        this.rng = mulberry32(this.seed);
        this.coins = this.map.coins;
        this.lives = this.map.lives;
        this.maxLives = this.map.lives;
        this.wave = 0;
        this.clearedWave = 0;
        this.score = 0;
        this.kills = 0;
        this.time = 0;
        this.over = false;
        this.won = false;
        this.enemies = [];
        this.towers = [];
        this.projectiles = [];
        this.spawners = [];
        this.events = [];
        this.nextId = 1;
        this.spawnCount = 0;
        this.towerAt = new Map();
    }

    emit(e) { this.events.push(e); }

    drainEvents() {
        const e = this.events;
        this.events = [];
        return e;
    }

    // ── building ──
    tileFree(c, r) {
        return c >= 0 && c < COLS && r >= 0 && r < ROWS && this.grid[r][c] === 0 && !this.towerAt.has(c + r * COLS);
    }

    towerOn(c, r) { return this.towerAt.get(c + r * COLS) || null; }

    build(type, c, r) {
        const def = TOWERS[type];
        if (!def || this.over) return { ok: false, reason: 'over' };
        if (!this.tileFree(c, r)) return { ok: false, reason: 'blocked' };
        if (this.coins < def.cost) return { ok: false, reason: 'coins' };
        this.coins -= def.cost;
        const t = {
            id: this.nextId++, type, c, r,
            x: (c + 0.5) * TILE, y: (r + 0.5) * TILE,
            level: 1, cd: 0.25, angle: -Math.PI / 2, aim: -Math.PI / 2,
            spent: def.cost, target: def.target, kills: 0, damage: 0,
            stats: towerStats(type, 1), fired: 0
        };
        this.towers.push(t);
        this.towerAt.set(c + r * COLS, t);
        this.emit({ t: 'place', tower: t });
        return { ok: true, tower: t };
    }

    upgradeCost(t) {
        return t.level >= MAX_LEVEL ? null : TOWERS[t.type].levels[t.level].cost;
    }

    upgrade(t) {
        const cost = this.upgradeCost(t);
        if (cost === null) return { ok: false, reason: 'max' };
        if (this.coins < cost) return { ok: false, reason: 'coins' };
        this.coins -= cost;
        t.spent += cost;
        t.level++;
        t.stats = towerStats(t.type, t.level);
        this.emit({ t: 'upgrade', tower: t });
        return { ok: true };
    }

    sellValue(t) { return Math.floor(t.spent * SELL_RATE); }

    sell(t) {
        const i = this.towers.indexOf(t);
        if (i < 0) return false;
        this.towers.splice(i, 1);
        this.towerAt.delete(t.c + t.r * COLS);
        this.coins += this.sellValue(t);
        this.emit({ t: 'sell', tower: t, value: this.sellValue(t) });
        return true;
    }

    cycleTarget(t) {
        if (t.type === 'honey') return;
        t.target = TARGET_MODES[(TARGET_MODES.indexOf(t.target) + 1) % TARGET_MODES.length];
    }

    // ── waves ──
    canSendWave() { return !this.over && this.spawners.length === 0; }

    nextWaveInfo() { return makeWave(this.wave + 1); }

    sendWave() {
        if (!this.canSendWave()) return false;
        const n = ++this.wave;
        const w = makeWave(n);
        if (this.enemies.length > 0) {
            const bonus = 8 + n * 2;
            this.coins += bonus;
            this.emit({ t: 'early', bonus });
        }
        const queue = [];
        let t = 0;
        for (const g of w.groups) {
            for (let i = 0; i < g.count; i++) {
                queue.push({ t, type: g.type, path: this.spawnCount++ % this.paths.length });
                t += g.gap;
            }
            t += 1.8;
        }
        this.spawners.push({ n, queue, i: 0, t: 0 });
        this.emit({ t: 'waveStart', n, boss: w.boss });
        return true;
    }

    spawn(type, pathIdx, n) {
        const base = BUGS[type];
        const hp = bugHp(type, n, this.map.hpScale);
        const path = this.paths[pathIdx];
        const jitter = 0.94 + this.rng() * 0.12;
        const e = {
            id: this.nextId++, type, path, pathIdx, n,
            hp, maxHp: hp, speed: base.speed * jitter, d: 0,
            x: 0, y: 0, ang: 0, r: base.r, armor: base.armor, reward: base.reward,
            leak: base.leak, slowMul: 0, slowT: 0, slowResist: base.slowResist,
            flash: 0, dead: false, leaked: false, boss: !!base.boss
        };
        if (base.boss) e.reward = base.reward + n * 6;
        path.at(0, e);
        e.remaining = path.length;
        this.enemies.push(e);
        if (base.boss) this.emit({ t: 'boss', enemy: e });
        return e;
    }

    // ── combat ──
    damage(e, amount, owner) {
        if (e.dead) return 0;
        const dealt = Math.max(1, amount - e.armor);
        e.hp -= dealt;
        e.flash = 0.12;
        if (owner) owner.damage += dealt;
        if (e.hp <= 0) {
            e.dead = true;
            this.coins += e.reward;
            this.score += e.reward * 10;
            this.kills++;
            if (owner) owner.kills++;
            this.emit({ t: 'kill', enemy: e, x: e.x, y: e.y, reward: e.reward });
        }
        return dealt;
    }

    pickTarget(t, range) {
        let best = null;
        let bestKey = 0;
        const mode = t.target;
        for (const e of this.enemies) {
            if (e.dead) continue;
            const dx = e.x - t.x;
            const dy = e.y - t.y;
            const reach = range + e.r * 0.5;
            const d2 = dx * dx + dy * dy;
            if (d2 > reach * reach) continue;
            let key;
            if (mode === 'first') key = -e.remaining;
            else if (mode === 'last') key = e.remaining;
            else if (mode === 'strong') key = e.hp;
            else key = -d2;
            if (best === null || key > bestKey) { best = e; bestKey = key; }
        }
        return best;
    }

    // Where will this bug be in `t` seconds? Used to lead the cannon shells.
    predict(e, t) {
        const sp = e.speed * (1 - e.slowMul * (1 - e.slowResist));
        const out = {};
        e.path.at(Math.min(e.path.length, e.d + sp * t), out);
        return out;
    }

    fire(t, target) {
        const st = t.stats;
        t.aim = Math.atan2(target.y - t.y, target.x - t.x);
        t.fired++;
        t.cd = 1 / st.rate;
        if (t.type === 'sling') {
            this.projectiles.push({ kind: 'pebble', x: t.x, y: t.y, target, tx: target.x, ty: target.y, dmg: st.dmg, speed: st.speed, owner: t, done: false });
            this.emit({ t: 'shot', kind: 'sling', tower: t });
        } else if (t.type === 'pepper') {
            let p = { x: target.x, y: target.y };
            let flight = Math.hypot(p.x - t.x, p.y - t.y) / st.speed;
            for (let k = 0; k < 2; k++) {
                p = this.predict(target, flight);
                flight = Math.hypot(p.x - t.x, p.y - t.y) / st.speed;
            }
            this.projectiles.push({
                kind: 'shell', sx: t.x, sy: t.y, x: t.x, y: t.y, tx: p.x, ty: p.y,
                u: 0, dur: Math.max(0.25, flight), dmg: st.dmg, splash: st.splashPx, owner: t, done: false
            });
            t.aim = Math.atan2(p.y - t.y, p.x - t.x);
            this.emit({ t: 'shot', kind: 'pepper', tower: t });
        } else if (t.type === 'hawk') {
            const x = target.x;
            const y = target.y;
            this.damage(target, st.dmg, t);
            this.emit({ t: 'shot', kind: 'hawk', tower: t, x, y });
            this.emit({ t: 'hit', x, y, big: true });
        }
    }

    pulse(t) {
        const st = t.stats;
        let any = false;
        for (const e of this.enemies) {
            if (e.dead) continue;
            const dx = e.x - t.x;
            const dy = e.y - t.y;
            const reach = st.rangePx + e.r * 0.5;
            if (dx * dx + dy * dy > reach * reach) continue;
            any = true;
            const slow = st.slow;
            if (slow >= e.slowMul || e.slowT <= 0) e.slowMul = slow;
            e.slowT = st.dur;
            this.damage(e, st.dmg, t);
        }
        if (any) {
            t.cd = 1 / st.rate;
            t.fired++;
            this.emit({ t: 'pulse', tower: t });
        }
        return any;
    }

    // ── step ──
    update(dt) {
        if (this.over) return;
        this.time += dt;

        // spawners
        for (const sp of this.spawners) {
            sp.t += dt;
            while (sp.i < sp.queue.length && sp.queue[sp.i].t <= sp.t) {
                const q = sp.queue[sp.i++];
                this.spawn(q.type, q.path, sp.n);
            }
        }
        this.spawners = this.spawners.filter((s) => s.i < s.queue.length);

        // bugs
        for (const e of this.enemies) {
            if (e.dead) continue;
            if (e.slowT > 0) {
                e.slowT -= dt;
                if (e.slowT <= 0) e.slowMul = 0;
            }
            if (e.flash > 0) e.flash -= dt;
            const sp = e.speed * (1 - e.slowMul * (1 - e.slowResist));
            e.d += sp * dt;
            if (e.d >= e.path.length) {
                e.dead = true;
                e.leaked = true;
                this.lives -= e.leak;
                this.emit({ t: 'leak', enemy: e, x: e.x, y: e.y });
                continue;
            }
            e.path.at(e.d, e);
            e.remaining = e.path.length - e.d;
        }

        // towers
        for (const t of this.towers) {
            t.cd -= dt;
            // ease the barrel/head toward the last aim for the renderer
            if (t.cd > 0) continue;
            if (t.type === 'honey') { this.pulse(t); continue; }
            const target = this.pickTarget(t, t.stats.rangePx);
            if (target) this.fire(t, target);
            else t.cd = 0;
        }

        // projectiles
        for (const p of this.projectiles) {
            if (p.kind === 'pebble') {
                if (p.target && !p.target.dead) { p.tx = p.target.x; p.ty = p.target.y; } else p.target = null;
                const dx = p.tx - p.x;
                const dy = p.ty - p.y;
                const dist = Math.hypot(dx, dy);
                const step = p.speed * dt;
                const reach = step + (p.target ? p.target.r * 0.7 : 4);
                if (dist <= reach) {
                    if (p.target) {
                        this.damage(p.target, p.dmg, p.owner);
                        this.emit({ t: 'hit', x: p.tx, y: p.ty });
                    }
                    p.done = true;
                } else {
                    p.x += (dx / dist) * step;
                    p.y += (dy / dist) * step;
                    p.ang = Math.atan2(dy, dx);
                }
            } else if (p.kind === 'shell') {
                p.u += dt / p.dur;
                const u = Math.min(1, p.u);
                p.x = p.sx + (p.tx - p.sx) * u;
                p.y = p.sy + (p.ty - p.sy) * u;
                if (p.u >= 1) {
                    p.done = true;
                    for (const e of this.enemies) {
                        if (e.dead) continue;
                        const reach = p.splash + e.r * 0.6;
                        const dx = e.x - p.tx;
                        const dy = e.y - p.ty;
                        if (dx * dx + dy * dy <= reach * reach) this.damage(e, p.dmg, p.owner);
                    }
                    this.emit({ t: 'splash', x: p.tx, y: p.ty, r: p.splash });
                }
            }
        }

        this.projectiles = this.projectiles.filter((p) => !p.done);
        this.enemies = this.enemies.filter((e) => !e.dead);

        if (this.lives <= 0) {
            this.lives = 0;
            this.over = true;
            this.emit({ t: 'lose' });
            return;
        }

        if (this.wave > 0 && this.spawners.length === 0 && this.enemies.length === 0 && this.clearedWave < this.wave) {
            this.clearedWave = this.wave;
            const bonus = 25 + this.wave * 6;
            this.coins += bonus;
            this.score += this.wave * 50;
            this.emit({ t: 'waveClear', n: this.wave, bonus });
            if (this.wave >= WIN_WAVE && !this.won) {
                this.won = true;
                this.score += this.lives * 100;
                this.emit({ t: 'victory' });
            }
        }
    }
}

// Every path tile the bugs touch within `range` px of a tile centre: used by the
// balance bot and by the "good spot" hint.
export function coverage(sim, c, r, rangePx) {
    const cx = (c + 0.5) * TILE;
    const cy = (r + 0.5) * TILE;
    let hits = 0;
    for (const p of sim.paths) {
        for (let d = 0; d < p.length; d += 20) {
            const q = p.at(d, {});
            const dx = q.x - cx;
            const dy = q.y - cy;
            if (dx * dx + dy * dy <= rangePx * rangePx) hits++;
        }
    }
    return hits;
}
