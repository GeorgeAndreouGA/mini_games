import Phaser from 'phaser';

(() => {
    'use strict';

    const stageEl = document.getElementById('game-stage');
    const TOUCH_DEVICE = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

    const scoreEl = document.getElementById('score');
    const distEl = document.getElementById('distance');
    const bestEl = document.getElementById('best');
    const overlay = document.getElementById('overlay');
    const overlayMsg = document.getElementById('overlayMessage');
    const overlaySub = document.getElementById('overlaySubtext');
    const overlayBtn = document.getElementById('overlayBtn');

    const W = 800;
    const H = 450;

    const LS_BEST = 'jet:best';
    const LS_BEST_DIST = 'jet:bestDistance';

    const CEIL = 26;
    const FLOOR = H - 50;
    const PLAYER_X = 170;
    const PLAYER_R = 17;
    const FOOT = 26; // centre to boots
    const HEAD = 34; // centre to cap top
    const GRAVITY = 1500;
    const THRUST = 2900;
    const MAX_UP = -430;
    const MAX_DOWN = 560;
    const PX_PER_M = 30;
    const START_SPEED = 270;
    const MAX_SPEED = 600;
    const COIN_R = 9;
    const MAGNET_RANGE = 230;
    const MAGNET_TIME = 9;
    const DELIVERY_EVERY = 500;
    const DELIVERY_BONUS = 50;

    const INK = 0x111111;
    const WHITE = 0xffffff;
    const COIN = 0xffd23f;
    const COIN_DARK = 0xb45309;
    const ZAP = 0x67e8f9;
    const ZAP_CORE = 0xfef9c3;

    // Sky palettes by stage of the run: day -> golden -> dusk -> night (then loops back toward day).
    const SKIES = [
        { top: 0x7dd3fc, bot: 0xe0f2fe, far: 0xbfdbfe, near: 0x93c5fd },
        { top: 0xfbbf24, bot: 0xfde68a, far: 0xfcd34d, near: 0xf59e0b },
        { top: 0x7c3aed, bot: 0xf472b6, far: 0xc4b5fd, near: 0xa78bfa },
        { top: 0x0f172a, bot: 0x1e3a8a, far: 0x334155, near: 0x1e293b }
    ];
    const SKY_SPAN = 900; // metres per palette stage

    function rand(lo, hi) { return lo + Math.random() * (hi - lo); }
    function randInt(lo, hi) { return Math.floor(rand(lo, hi + 1)); }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    function lerp(a, b, t) { return a + (b - a) * t; }
    function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

    function mixColor(a, b, t) {
        const ca = Phaser.Display.Color.IntegerToColor(a);
        const cb = Phaser.Display.Color.IntegerToColor(b);
        return Phaser.Display.Color.GetColor(
            Math.round(lerp(ca.red, cb.red, t)),
            Math.round(lerp(ca.green, cb.green, t)),
            Math.round(lerp(ca.blue, cb.blue, t))
        );
    }

    function segDist(px, py, ax, ay, bx, by) {
        const dx = bx - ax;
        const dy = by - ay;
        const len2 = dx * dx + dy * dy || 1;
        const t = clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
        const cx = ax + dx * t;
        const cy = ay + dy * t;
        return Math.hypot(px - cx, py - cy);
    }

    function lsGetNum(key) {
        try { return parseInt(localStorage.getItem(key), 10) || 0; } catch (_) { return 0; }
    }
    function lsSet(key, v) {
        try { localStorage.setItem(key, String(v)); } catch (_) {}
    }

    function sound() { return window.jetSound || null; }
    function playSound(name, arg) {
        const s = sound();
        if (s && s.play) s.play(name, arg);
    }
    function setThrustSound(on) {
        const s = sound();
        if (s && s.setThrust) s.setThrust(on);
    }

    function motionOff() {
        if (window._jetNoMotion !== undefined) return !!window._jetNoMotion;
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    // Coin layouts, as offsets in px from the pattern's left/centre.
    const COIN_PATTERNS = [
        () => { const p = []; for (let i = 0; i < 9; i++) p.push([i * 30, 0]); return p; },
        () => { const p = []; for (let i = 0; i < 11; i++) p.push([i * 28, Math.sin(i / 10 * Math.PI) * -70 + 35]); return p; },
        () => { const p = []; for (let i = 0; i < 12; i++) p.push([i * 28, Math.sin(i * 0.7) * 45]); return p; },
        () => { const p = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) p.push([c * 28, (r - 1) * 26]); return p; },
        () => {
            const p = [];
            const rows = [1, 3, 5, 3, 1];
            rows.forEach((n, c) => { for (let r = 0; r < n; r++) p.push([c * 28, (r - (n - 1) / 2) * 26]); });
            return p;
        },
        () => { const p = []; for (let i = 0; i < 9; i++) p.push([i * 28, (i % 2 ? 1 : -1) * 22]); return p; }
    ];

    let activeScene = null;

    class CourierScene extends Phaser.Scene {
        constructor() {
            super('CourierScene');
            this.best = lsGetNum(LS_BEST);
            this.bestDist = lsGetNum(LS_BEST_DIST);
        }

        create() {
            activeScene = this;
            this.clock = 0;

            this.sky = this.add.graphics().setDepth(0);
            this.stars = [];
            for (let i = 0; i < 50; i++) {
                this.stars.push({ x: Math.random() * W, y: Math.random() * (FLOOR - 120), r: Math.random() < 0.2 ? 1.8 : 1, tw: Math.random() * 6 });
            }
            this.clouds = [];
            for (let i = 0; i < 5; i++) {
                this.clouds.push({ x: rand(0, W), y: rand(40, 170), s: rand(0.7, 1.3), f: rand(0.08, 0.18) });
            }

            this.makeSkyline('jet-far', 1600, 110, 220, 0.55);
            this.makeSkyline('jet-near', 1400, 50, 130, 1);
            this.far = this.add.tileSprite(0, FLOOR - 220, W, 220, 'jet-far').setOrigin(0, 0).setDepth(1).setAlpha(0.55);
            this.near = this.add.tileSprite(0, FLOOR - 130, W, 130, 'jet-near').setOrigin(0, 0).setDepth(2).setAlpha(0.85);

            this.g = this.add.graphics().setDepth(3);
            this.fx = this.add.graphics().setDepth(4);

            this.banner = this.add.text(W / 2, 92, '', {
                fontFamily: 'Bangers, Inter, sans-serif', fontSize: '42px', color: '#ffe600',
                stroke: '#111111', strokeThickness: 7
            }).setOrigin(0.5).setDepth(6).setAlpha(0);

            this.floaters = [];
            this.resetGame();
            bestEl.textContent = this.best;
            showOverlay('Hold SPACE or tap to fly', 'Deliver as far as you can. Dodge the storm rods!', false);
        }

        // Draws a strip of comic buildings once and stores it as a texture for a TileSprite.
        makeSkyline(key, width, minH, maxH, windowAlpha) {
            const g = this.make.graphics({ x: 0, y: 0, add: false });
            const h = maxH;
            let x = 0;
            while (x < width) {
                const bw = randInt(50, 110);
                const bh = randInt(minH, maxH - 6);
                const top = h - bh;
                const w = Math.min(bw, width - x);
                g.fillStyle(WHITE, 1);
                g.fillRect(x, top, w, bh);
                g.lineStyle(3, INK, 1);
                g.strokeRect(x + 1.5, top + 1.5, w - 3, bh);
                if (Math.random() < 0.35 && w > 40) {
                    // roof detail: water tank or antenna
                    if (Math.random() < 0.5) {
                        g.fillStyle(WHITE, 1);
                        g.fillRect(x + w / 2 - 9, top - 16, 18, 16);
                        g.strokeRect(x + w / 2 - 9, top - 16, 18, 16);
                    } else {
                        g.lineStyle(3, INK, 1);
                        g.lineBetween(x + w / 2, top, x + w / 2, top - 24);
                    }
                }
                // windows: drawn in black with low alpha; tinted later
                g.fillStyle(INK, 0.28 * windowAlpha);
                for (let wy = top + 12; wy < h - 14; wy += 22) {
                    for (let wx = x + 9; wx < x + w - 14; wx += 18) {
                        if (Math.random() < 0.7) g.fillRect(wx, wy, 8, 11);
                    }
                }
                x += w;
            }
            g.generateTexture(key, width, h);
            g.destroy();
        }

        /* ---------- state ---------- */

        resetGame() {
            this.state = 'ready';
            this.wx = 0;
            this.speed = START_SPEED;
            this.coins = 0;
            this.bonus = 0;
            this.deliveries = 0;
            this.score = 0;
            this.hazards = [];
            this.coinList = [];
            this.rockets = [];
            this.powerups = [];
            this.particles = [];
            this.floaters.forEach((f) => f.text.destroy());
            this.floaters = [];
            this.nextSpawn = W + 260;
            this.rocketTimer = 12;
            this.powerTimer = rand(18, 26);
            this.shield = false;
            this.magnet = 0;
            this.invuln = 0;
            this.shake = 0;
            this.overAt = 0;
            this.coinStreak = 0;
            this.coinStreakT = 0;
            this.player = { y: FLOOR - FOOT, vy: 0, run: 0, spin: 0, onFloor: true };
            this.thrusting = false;
            this.banner.setAlpha(0);
            this.updateHud();
        }

        metres() { return Math.floor(this.wx / PX_PER_M); }

        difficulty() { return clamp(this.metres() / 2600, 0, 1); }

        action() {
            if (this.state === 'ready') {
                this.start();
            } else if (this.state === 'over') {
                if (this.time.now - this.overAt > 600) this.restart();
            }
        }

        start() {
            this.state = 'play';
            hideOverlay();
            playSound('click');
            const s = sound();
            if (s && s.startMusic) s.startMusic();
        }

        restart() {
            this.resetGame();
            this.start();
        }

        pause() {
            if (this.state !== 'play') return;
            this.state = 'paused';
            setThrustSound(false);
            showOverlay('Paused', 'Press P or tap pause to continue', false);
        }

        togglePause() {
            if (this.state === 'play') this.pause();
            else if (this.state === 'paused') {
                this.state = 'play';
                hideOverlay();
            }
        }

        /* ---------- spawning ---------- */

        spawnChunk() {
            const d = this.difficulty();
            const x0 = this.nextSpawn;
            const roll = Math.random();
            let len = 0;

            if (roll < 0.22) {
                len = this.spawnCoins(x0, rand(CEIL + 70, FLOOR - 70));
            } else if (roll < 0.5) {
                len = this.spawnRod(x0, d);
                if (Math.random() < 0.5) this.spawnCoinsAround(x0, len);
            } else if (roll < 0.68) {
                // two rods that leave a gap to thread through
                const gapY = rand(CEIL + 90, FLOOR - 90);
                const gap = lerp(150, 112, d);
                const topLen = gapY - gap / 2 - CEIL - 8;
                const botLen = FLOOR - (gapY + gap / 2) - 8;
                if (topLen > 40) this.hazards.push({ type: 'rod', x: x0, cy: CEIL + 8 + topLen / 2, len: topLen, ang: Math.PI / 2, spin: 0 });
                if (botLen > 40) this.hazards.push({ type: 'rod', x: x0 + lerp(260, 200, d), cy: FLOOR - 8 - botLen / 2, len: botLen, ang: Math.PI / 2, spin: 0 });
                len = 280;
                this.spawnCoinRow(x0 - 60, gapY, 4);
            } else if (roll < 0.84 || this.metres() < 150) {
                const n = d > 0.45 && Math.random() < 0.5 ? 2 : 1;
                for (let i = 0; i < n; i++) {
                    this.hazards.push({
                        type: 'drone', x: x0 + i * 190, baseY: rand(CEIL + 60, FLOOR - 60),
                        amp: rand(30, 70 + 40 * d), freq: rand(1.2, 2.2), ph: rand(0, 6.28), y: 0
                    });
                }
                len = n * 190;
            } else {
                // spinning rod, only once the run has warmed up
                this.hazards.push({
                    type: 'rod', x: x0 + 60, cy: rand(CEIL + 110, FLOOR - 110), len: rand(120, 160),
                    ang: rand(0, Math.PI), spin: (Math.random() < 0.5 ? -1 : 1) * lerp(1.2, 2.2, d)
                });
                len = 180;
            }
            const gapAfter = lerp(360, 190, d) + rand(0, 120);
            this.nextSpawn = x0 + len + gapAfter;
        }

        spawnRod(x, d) {
            const kind = Math.random();
            const len = rand(110, lerp(170, 220, d));
            let ang;
            let cy;
            if (kind < 0.33) {
                ang = 0;
                cy = rand(CEIL + 30, FLOOR - 30);
            } else if (kind < 0.7) {
                ang = Math.PI / 2;
                cy = Math.random() < 0.5 ? CEIL + 8 + len / 2 + rand(0, 60) : FLOOR - 8 - len / 2 - rand(0, 60);
            } else {
                ang = Math.random() < 0.5 ? Math.PI / 4 : -Math.PI / 4;
                cy = rand(CEIL + len * 0.4, FLOOR - len * 0.4);
            }
            this.hazards.push({ type: 'rod', x: x + len / 2, cy, len, ang, spin: 0 });
            return len + 20;
        }

        spawnCoinsAround(x, len) {
            const rod = this.hazards[this.hazards.length - 1];
            const above = rod.cy - Math.abs(Math.sin(rod.ang)) * rod.len / 2 - 40;
            const below = rod.cy + Math.abs(Math.sin(rod.ang)) * rod.len / 2 + 40;
            const y = above > CEIL + 20 ? above : below;
            if (y < FLOOR - 15 && y > CEIL + 15) this.spawnCoinRow(x, y, Math.max(3, Math.floor(len / 30)));
        }

        spawnCoinRow(x, y, n) {
            for (let i = 0; i < n; i++) this.coinList.push({ x: x + i * 30, y, got: false });
        }

        spawnCoins(x, y) {
            const pts = pick(COIN_PATTERNS)();
            let maxX = 0;
            for (const [ox, oy] of pts) {
                const cy = clamp(y + oy, CEIL + 14, FLOOR - 14);
                this.coinList.push({ x: x + ox, y: cy, got: false });
                maxX = Math.max(maxX, ox);
            }
            return maxX + 30;
        }

        spawnRocket() {
            this.rockets.push({ phase: 'warn', t: 0, y: this.player.y, x: W + 60 });
            playSound('warn');
        }

        /* ---------- update ---------- */

        update(time, deltaMs) {
            const dt = Math.min(deltaMs / 1000, 1 / 30);
            this.clock += dt;
            if (this.state === 'play') this.step(dt);
            else if (this.state === 'dying') this.stepDying(dt);
            else if (this.state === 'ready') {
                this.player.run += dt * 6;
            }
            this.stepParticles(dt);
            this.render();
        }

        step(dt) {
            const p = this.player;
            const d = this.difficulty();
            const thrust = inputHeld();
            if (thrust !== this.thrusting) {
                this.thrusting = thrust;
                setThrustSound(thrust);
            }

            this.speed = lerp(START_SPEED, MAX_SPEED, d);
            this.wx += this.speed * dt;

            p.vy += GRAVITY * dt;
            if (thrust) p.vy -= THRUST * dt;
            p.vy = clamp(p.vy, MAX_UP, MAX_DOWN);
            p.y += p.vy * dt;
            if (p.y > FLOOR - FOOT) {
                p.y = FLOOR - FOOT;
                if (p.vy > 200) playSound('land');
                p.vy = 0;
                p.onFloor = true;
            } else {
                p.onFloor = false;
            }
            if (p.y < CEIL + HEAD - 14) {
                p.y = CEIL + HEAD - 14;
                if (p.vy < 0) p.vy = 0;
            }
            if (p.onFloor) p.run += dt * this.speed / 22;

            if (thrust && !motionOff()) {
                if (Math.random() < 0.8) this.puff();
            }

            // spawning
            while (this.nextSpawn < this.wx + W + 200) this.spawnChunk();
            if (this.metres() > 300) {
                this.rocketTimer -= dt;
                if (this.rocketTimer <= 0) {
                    this.spawnRocket();
                    if (d > 0.6 && Math.random() < 0.4) {
                        this.time.delayedCall(450, () => { if (this.state === 'play') this.spawnRocket(); });
                    }
                    this.rocketTimer = lerp(10, 4, d) + rand(0, 3);
                }
            }
            this.powerTimer -= dt;
            if (this.powerTimer <= 0) {
                this.powerups.push({ x: this.wx + W + 40, baseY: rand(CEIL + 70, FLOOR - 70), kind: Math.random() < 0.55 ? 'shield' : 'magnet', ph: 0, y: 0 });
                this.powerTimer = rand(22, 32);
            }

            // hazards
            const px = this.wx + PLAYER_X;
            const hitR = PLAYER_R - 3;
            const hy = p.y - 6; // body centre (the cap sits higher, the boots lower)
            for (const h of this.hazards) {
                if (h.type === 'rod') {
                    h.ang += h.spin * dt;
                    if (Math.abs(h.x - px) > h.len) continue;
                    const dx = Math.cos(h.ang) * h.len / 2;
                    const dy = Math.sin(h.ang) * h.len / 2;
                    if (segDist(px, hy, h.x - dx, h.cy - dy, h.x + dx, h.cy + dy) < hitR + 7) this.hit(h);
                } else if (h.type === 'drone') {
                    h.ph += dt * h.freq;
                    h.y = clamp(h.baseY + Math.sin(h.ph) * h.amp, CEIL + 22, FLOOR - 22);
                    if (Math.hypot(h.x - px, h.y - hy) < hitR + 17) this.hit(h);
                }
            }
            this.hazards = this.hazards.filter((h) => h.x > this.wx - 200 && !h.dead);

            // rockets (screen-space)
            for (const r of this.rockets) {
                r.t += dt;
                if (r.phase === 'warn') {
                    r.y = lerp(r.y, p.y, Math.min(1, dt * 3.5));
                    if (r.t > 1.3) { r.phase = 'lock'; r.t = 0; }
                } else if (r.phase === 'lock') {
                    if (r.t > 0.35) { r.phase = 'fly'; r.t = 0; playSound('launch'); }
                } else {
                    r.x -= (this.speed + 520) * dt;
                    if (!motionOff() && Math.random() < 0.9) {
                        this.particles.push({ x: r.x + 26, y: r.y + rand(-3, 3), vx: rand(20, 80), vy: rand(-20, 20), life: 0.35, max: 0.35, r: rand(3, 6), c: pick([0xfb923c, 0xfde047, 0x9ca3af]), screen: true });
                    }
                    if (Math.hypot(r.x - PLAYER_X, r.y - hy) < hitR + 12) { r.dead = true; this.hit(r); }
                }
            }
            this.rockets = this.rockets.filter((r) => r.x > -80 && !r.dead);

            // coins
            const magnetOn = this.magnet > 0;
            for (const c of this.coinList) {
                if (c.got) continue;
                if (magnetOn) {
                    const dx = px - c.x;
                    const dy = p.y - c.y;
                    const dist = Math.hypot(dx, dy);
                    if (dist < MAGNET_RANGE) {
                        const pull = (700 + this.speed) * dt;
                        c.x += dx / dist * pull;
                        c.y += dy / dist * pull;
                    }
                }
                if (Math.hypot(c.x - px, c.y - p.y) < PLAYER_R + COIN_R + 2) {
                    c.got = true;
                    this.coins++;
                    this.coinStreak++;
                    this.coinStreakT = 0.5;
                    playSound('coin', this.coinStreak);
                    if (!motionOff()) this.sparkle(c.x - this.wx, c.y, COIN, 4);
                }
            }
            this.coinList = this.coinList.filter((c) => !c.got && c.x > this.wx - 40);
            if (this.coinStreakT > 0) {
                this.coinStreakT -= dt;
                if (this.coinStreakT <= 0) this.coinStreak = 0;
            }

            // power-ups
            for (const u of this.powerups) {
                u.ph += dt * 2.4;
                u.y = u.baseY + Math.sin(u.ph) * 26;
                if (Math.hypot(u.x - px, u.y - p.y) < PLAYER_R + 18) {
                    u.got = true;
                    if (u.kind === 'shield') {
                        this.shield = true;
                        this.floatText(PLAYER_X, p.y - 30, 'SHIELD!', '#7dd3fc');
                    } else {
                        this.magnet = MAGNET_TIME;
                        this.floatText(PLAYER_X, p.y - 30, 'MAGNET!', '#f472b6');
                    }
                    playSound('power');
                }
            }
            this.powerups = this.powerups.filter((u) => !u.got && u.x > this.wx - 60);
            if (this.magnet > 0) this.magnet = Math.max(0, this.magnet - dt);
            if (this.invuln > 0) this.invuln = Math.max(0, this.invuln - dt);

            // deliveries
            const m = this.metres();
            const due = Math.floor(m / DELIVERY_EVERY);
            if (due > this.deliveries) {
                this.deliveries = due;
                this.bonus += DELIVERY_BONUS;
                this.showBanner('Delivery #' + due + '!  +' + DELIVERY_BONUS);
                playSound('delivery');
            }

            this.updateHud();
        }

        hit(src) {
            if (this.state !== 'play' || this.invuln > 0) return;
            if (this.shield) {
                this.shield = false;
                this.invuln = 1.2;
                if (src && src.type === 'drone') src.dead = true;
                this.burst(PLAYER_X, this.player.y, 0x7dd3fc, 18);
                playSound('shieldPop');
                if (!motionOff()) this.shake = 0.25;
                return;
            }
            this.die();
        }

        die() {
            this.state = 'dying';
            this.thrusting = false;
            setThrustSound(false);
            const s = sound();
            if (s && s.stopMusic) s.stopMusic();
            playSound('zap');
            this.burst(PLAYER_X, this.player.y, ZAP, 22);
            if (!motionOff()) this.shake = 0.4;
            this.player.vy = -260;
            this.deathTime = 0;
        }

        stepDying(dt) {
            const p = this.player;
            this.deathTime += dt;
            p.vy = Math.min(p.vy + GRAVITY * dt, MAX_DOWN);
            p.y += p.vy * dt;
            if (p.y > FLOOR - FOOT) {
                p.y = FLOOR - FOOT;
                if (Math.abs(p.vy) > 120) {
                    p.vy = -p.vy * 0.35;
                    playSound('land');
                } else p.vy = 0;
                this.speed = Math.max(0, this.speed - 700 * dt);
            } else {
                this.speed = Math.max(0, this.speed - 150 * dt);
            }
            p.spin += dt * (this.speed / 40 + 2);
            this.wx += this.speed * dt;
            for (const r of this.rockets) if (r.phase === 'fly') r.x -= 600 * dt;
            if (this.deathTime > 1.4 && this.speed < 5) this.gameOver();
            else if (this.deathTime > 3) this.gameOver();
        }

        gameOver() {
            this.state = 'over';
            this.overAt = this.time.now;
            this.score = this.calcScore();
            const m = this.metres();
            let newBest = false;
            if (this.score > this.best) {
                this.best = this.score;
                lsSet(LS_BEST, this.best);
                newBest = true;
            }
            if (m > this.bestDist) {
                this.bestDist = m;
                lsSet(LS_BEST_DIST, m);
            }
            this.updateHud();
            if (newBest) playSound('best');
            else playSound('lose');
            showOverlay(
                newBest ? 'New best: ' + this.score + '!' : 'Crash landing!',
                m + ' m flown, ' + this.coins + ' coins, ' + this.deliveries + ' deliveries. Best distance: ' + this.bestDist + ' m',
                true
            );
        }

        calcScore() {
            return this.metres() + this.coins * 2 + this.bonus;
        }

        updateHud() {
            this.score = this.calcScore();
            scoreEl.textContent = this.score;
            distEl.textContent = this.metres() + ' m';
            bestEl.textContent = Math.max(this.best, this.state === 'play' ? this.score : 0);
        }

        /* ---------- effects ---------- */

        puff() {
            const p = this.player;
            this.particles.push({
                x: PLAYER_X - 18 + rand(-3, 3), y: p.y + 22, vx: rand(-120, -40) - this.speed * 0.2, vy: rand(160, 280),
                life: 0.35, max: 0.35, r: rand(3, 6), c: pick([0xfb923c, 0xfde047, 0xef4444]), screen: true
            });
        }

        sparkle(x, y, color, n) {
            for (let i = 0; i < n; i++) {
                const a = rand(0, Math.PI * 2);
                const sp = rand(60, 160);
                this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.3, max: 0.3, r: rand(2, 3.5), c: color, screen: true });
            }
        }

        burst(x, y, color, n) {
            const count = motionOff() ? Math.ceil(n / 3) : n;
            for (let i = 0; i < count; i++) {
                const a = rand(0, Math.PI * 2);
                const sp = rand(100, 340);
                this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.6, max: 0.6, r: rand(3, 6), c: i % 3 ? color : WHITE, screen: true });
            }
        }

        stepParticles(dt) {
            for (const q of this.particles) {
                q.x += q.vx * dt;
                q.y += q.vy * dt;
                q.vy += 300 * dt;
                q.life -= dt;
            }
            this.particles = this.particles.filter((q) => q.life > 0);
            for (const f of this.floaters) {
                f.t += dt;
                f.text.y -= 40 * dt;
                f.text.setAlpha(1 - f.t / 1.0);
            }
            this.floaters = this.floaters.filter((f) => {
                if (f.t >= 1) { f.text.destroy(); return false; }
                return true;
            });
            if (this.shake > 0) this.shake = Math.max(0, this.shake - dt);
            if (this.bannerT > 0) {
                this.bannerT -= dt;
                this.banner.setAlpha(clamp(this.bannerT / 0.4, 0, 1));
                if (!motionOff()) this.banner.setScale(1 + Math.max(0, this.bannerT - 1.6) * 1.5);
            }
        }

        floatText(x, y, text, color) {
            const t = this.add.text(x, y, text, {
                fontFamily: 'Bangers, Inter, sans-serif', fontSize: '24px', color,
                stroke: '#111111', strokeThickness: 5
            }).setOrigin(0.5).setDepth(6);
            this.floaters.push({ text: t, t: 0 });
        }

        showBanner(msg) {
            this.banner.setText(msg);
            this.banner.setAlpha(1);
            this.bannerT = 2.0;
        }

        /* ---------- rendering ---------- */

        skyColors() {
            const m = this.wx / PX_PER_M;
            const stage = (m / SKY_SPAN) % (SKIES.length * 2 - 2);
            // ping-pong through the palettes: day, golden, dusk, night, dusk, golden, day...
            const seq = stage < SKIES.length - 1 ? stage : (SKIES.length * 2 - 2) - stage;
            const i = Math.min(Math.floor(seq), SKIES.length - 2);
            const t = Phaser.Math.Clamp(seq - i, 0, 1);
            const a = SKIES[i];
            const b = SKIES[i + 1];
            return {
                top: mixColor(a.top, b.top, t), bot: mixColor(a.bot, b.bot, t),
                far: mixColor(a.far, b.far, t), near: mixColor(a.near, b.near, t),
                night: i === SKIES.length - 2 ? t : 0
            };
        }

        render() {
            const still = motionOff();
            const sk = this.skyColors();
            const cam = this.cameras.main;
            if (this.shake > 0 && !still) cam.setScroll(rand(-5, 5) * this.shake * 3, rand(-5, 5) * this.shake * 3);
            else cam.setScroll(0, 0);

            // sky
            const s = this.sky;
            s.clear();
            s.fillGradientStyle(sk.top, sk.top, sk.bot, sk.bot, 1);
            s.fillRect(-20, -20, W + 40, FLOOR + 20);
            if (sk.night > 0.05) {
                for (const st of this.stars) {
                    const tw = still ? 1 : 0.6 + 0.4 * Math.sin(this.clock * 2 + st.tw);
                    s.fillStyle(WHITE, sk.night * tw);
                    s.fillCircle(st.x, st.y, st.r);
                }
            }
            const cloudCol = mixColor(mixColor(WHITE, sk.bot, 0.25), sk.top, sk.night * 0.75);
            for (const c of this.clouds) {
                const cx = ((c.x - this.wx * c.f) % (W + 200) + (W + 200)) % (W + 200) - 100;
                this.drawCloud(s, cx, c.y, c.s, cloudCol);
            }

            this.far.tilePositionX = this.wx * 0.22;
            this.far.setTint(sk.far);
            this.near.tilePositionX = this.wx * 0.5;
            this.near.setTint(sk.near);

            const g = this.g;
            g.clear();

            // street
            g.fillStyle(0x374151, 1);
            g.fillRect(-20, FLOOR, W + 40, H - FLOOR + 20);
            g.fillStyle(0x9ca3af, 1);
            g.fillRect(-20, FLOOR, W + 40, 8);
            g.lineStyle(4, INK, 1);
            g.lineBetween(-20, FLOOR, W + 20, FLOOR);
            g.lineBetween(-20, FLOOR + 8, W + 20, FLOOR + 8);
            g.fillStyle(0xfde047, 1);
            const dashOff = this.wx % 80;
            for (let x = -dashOff; x < W + 40; x += 80) g.fillRect(x, FLOOR + 26, 40, 6);
            // ceiling: power cables
            g.lineStyle(3, INK, 0.9);
            const cabOff = (this.wx * 0.9) % 200;
            for (let x = -cabOff - 200; x < W + 200; x += 200) {
                const pts = [];
                for (let k = 0; k <= 10; k++) {
                    const t = k / 10;
                    pts.push({ x: x + t * 200, y: 8 + Math.sin(t * Math.PI) * 12 });
                }
                g.strokePoints(pts, false);
                g.fillStyle(0x6b7280, 1);
                g.fillRect(x - 4, 0, 8, 12);
            }

            // coins
            const spin = still ? 1 : Math.abs(Math.cos(this.clock * 5));
            for (const c of this.coinList) {
                const x = c.x - this.wx;
                if (x < -20 || x > W + 20) continue;
                const rx = Math.max(2.5, COIN_R * spin);
                g.fillStyle(COIN, 1);
                g.fillEllipse(x, c.y, rx * 2, COIN_R * 2);
                g.lineStyle(2.5, INK, 1);
                g.strokeEllipse(x, c.y, rx * 2, COIN_R * 2);
                if (rx > 5) {
                    g.lineStyle(2, COIN_DARK, 1);
                    g.strokeEllipse(x, c.y, rx, COIN_R);
                }
            }

            // power-ups
            for (const u of this.powerups) {
                const x = u.x - this.wx;
                if (x < -30 || x > W + 30) continue;
                this.drawPowerup(g, x, u.y, u.kind);
            }

            // hazards
            for (const h of this.hazards) {
                const x = h.x - this.wx;
                if (x < -h.len - 40 && h.type === 'rod') continue;
                if (x > W + 260) continue;
                if (h.type === 'rod') this.drawRod(g, x, h.cy, h.len, h.ang, still);
                else if (h.type === 'drone') this.drawDrone(g, x, h.y, still);
            }

            // player
            this.drawCourier(g, PLAYER_X, this.player.y);

            // rockets + warnings
            for (const r of this.rockets) {
                if (r.phase === 'fly') this.drawRocket(g, r.x, r.y);
                else this.drawWarning(g, W - 34, r.y, r.phase === 'lock');
            }

            // particles (screen-space)
            const f = this.fx;
            f.clear();
            for (const q of this.particles) {
                f.fillStyle(q.c, clamp(q.life / q.max, 0, 1));
                f.fillCircle(q.x, q.y, q.r);
            }

            // magnet timer bar
            if (this.magnet > 0 && this.state === 'play') {
                f.fillStyle(INK, 0.7);
                f.fillRoundedRect(14, H - 26, 124, 14, 6);
                f.fillStyle(0xf472b6, 1);
                f.fillRoundedRect(16, H - 24, 120 * (this.magnet / MAGNET_TIME), 10, 5);
            }
        }

        drawCloud(g, x, y, s, color) {
            g.fillStyle(color, 1);
            g.fillCircle(x, y, 18 * s);
            g.fillCircle(x + 22 * s, y - 8 * s, 22 * s);
            g.fillCircle(x + 46 * s, y, 17 * s);
            g.fillRect(x, y, 46 * s, 17 * s);
        }

        drawRod(g, x, cy, len, ang, still) {
            const dx = Math.cos(ang) * len / 2;
            const dy = Math.sin(ang) * len / 2;
            const ax = x - dx;
            const ay = cy - dy;
            const bx = x + dx;
            const by = cy + dy;
            // glow
            g.lineStyle(16, ZAP, 0.25);
            g.lineBetween(ax, ay, bx, by);
            // zig-zag bolt
            const n = Math.max(4, Math.floor(len / 16));
            const nx = -Math.sin(ang);
            const ny = Math.cos(ang);
            const pts = [];
            const seed = still ? 0 : Math.floor(this.clock * 18);
            for (let i = 0; i <= n; i++) {
                const t = i / n;
                const j = (i === 0 || i === n) ? 0 : (((i * 7 + seed * 3) % 5) - 2) * 2.6;
                pts.push({ x: ax + (bx - ax) * t + nx * j, y: ay + (by - ay) * t + ny * j });
            }
            g.lineStyle(6, INK, 1);
            g.strokePoints(pts, false);
            g.lineStyle(3.5, ZAP, 1);
            g.strokePoints(pts, false);
            g.lineStyle(1.5, ZAP_CORE, 1);
            g.strokePoints(pts, false);
            // end nodes
            for (const [ex, ey] of [[ax, ay], [bx, by]]) {
                g.fillStyle(0x6b7280, 1);
                g.fillCircle(ex, ey, 11);
                g.lineStyle(3, INK, 1);
                g.strokeCircle(ex, ey, 11);
                g.fillStyle(ZAP, 1);
                g.fillCircle(ex, ey, 5);
            }
        }

        drawDrone(g, x, y, still) {
            // rotor arm + blades
            g.lineStyle(3, INK, 1);
            g.lineBetween(x - 20, y - 14, x + 20, y - 14);
            const bw = still ? 14 : 4 + Math.abs(Math.sin(this.clock * 40)) * 12;
            for (const sx of [-20, 20]) {
                g.fillStyle(0xd1d5db, 1);
                g.fillEllipse(x + sx, y - 17, bw * 2, 4);
                g.lineStyle(2, INK, 1);
                g.strokeEllipse(x + sx, y - 17, bw * 2, 4);
            }
            // body
            g.fillStyle(0xef4444, 1);
            g.fillRoundedRect(x - 17, y - 12, 34, 24, 8);
            g.lineStyle(3, INK, 1);
            g.strokeRoundedRect(x - 17, y - 12, 34, 24, 8);
            // eye looks left toward the player
            g.fillStyle(WHITE, 1);
            g.fillCircle(x - 5, y, 7);
            g.lineStyle(2, INK, 1);
            g.strokeCircle(x - 5, y, 7);
            g.fillStyle(INK, 1);
            g.fillCircle(x - 8, y, 3);
            // spikes
            g.fillStyle(0x9ca3af, 1);
            g.fillTriangle(x - 6, y + 12, x + 6, y + 12, x, y + 21);
            g.lineStyle(2, INK, 1);
            g.strokeTriangle(x - 6, y + 12, x + 6, y + 12, x, y + 21);
        }

        drawRocket(g, x, y) {
            g.fillStyle(0xfde047, 0.9);
            g.fillTriangle(x + 20, y - 6, x + 20, y + 6, x + 44 + Math.random() * 10, y);
            g.fillStyle(WHITE, 1);
            g.fillRoundedRect(x - 16, y - 8, 36, 16, 6);
            g.lineStyle(3, INK, 1);
            g.strokeRoundedRect(x - 16, y - 8, 36, 16, 6);
            g.fillStyle(0xef4444, 1);
            g.fillTriangle(x - 16, y - 8, x - 16, y + 8, x - 28, y);
            g.lineStyle(3, INK, 1);
            g.strokeTriangle(x - 16, y - 8, x - 16, y + 8, x - 28, y);
            g.fillStyle(0xef4444, 1);
            g.fillTriangle(x + 12, y - 8, x + 20, y - 8, x + 22, y - 16);
            g.fillTriangle(x + 12, y + 8, x + 20, y + 8, x + 22, y + 16);
            g.lineStyle(2, INK, 1);
            g.strokeTriangle(x + 12, y - 8, x + 20, y - 8, x + 22, y - 16);
            g.strokeTriangle(x + 12, y + 8, x + 20, y + 8, x + 22, y + 16);
        }

        drawWarning(g, x, y, locked) {
            const pulse = motionOff() ? 1 : 0.6 + 0.4 * Math.abs(Math.sin(this.clock * (locked ? 22 : 10)));
            g.fillStyle(locked ? 0xef4444 : 0xfde047, pulse);
            g.fillCircle(x, y, 17);
            g.lineStyle(3, INK, 1);
            g.strokeCircle(x, y, 17);
            g.fillStyle(INK, 1);
            g.fillRect(x - 2.5, y - 10, 5, 12);
            g.fillRect(x - 2.5, y + 5, 5, 5);
        }

        drawPowerup(g, x, y, kind) {
            const col = kind === 'shield' ? 0x7dd3fc : 0xf472b6;
            g.fillStyle(col, 0.35);
            g.fillCircle(x, y, 22);
            g.fillStyle(WHITE, 1);
            g.fillCircle(x, y, 16);
            g.lineStyle(3, INK, 1);
            g.strokeCircle(x, y, 16);
            if (kind === 'shield') {
                g.fillStyle(col, 1);
                g.fillTriangle(x - 8, y - 8, x + 8, y - 8, x, y + 10);
                g.fillRect(x - 8, y - 9, 16, 6);
                g.lineStyle(2, INK, 1);
                g.strokeTriangle(x - 8, y - 3, x + 8, y - 3, x, y + 10);
            } else {
                g.lineStyle(6, INK, 1);
                g.beginPath();
                g.arc(x, y + 1, 7, Math.PI, 0, false);
                g.strokePath();
                g.lineStyle(4, col, 1);
                g.beginPath();
                g.arc(x, y + 1, 7, Math.PI, 0, false);
                g.strokePath();
                g.fillStyle(0xd1d5db, 1);
                g.fillRect(x - 9, y + 1, 5, 6);
                g.fillRect(x + 4, y + 1, 5, 6);
            }
        }

        drawCourier(g, x, y) {
            const p = this.player;
            const dying = this.state === 'dying' || this.state === 'over';
            const blink = this.invuln > 0 && Math.floor(this.clock * 14) % 2 === 0;
            if (blink) return;
            const ang = dying ? p.spin : clamp(p.vy / 2200, -0.18, 0.22);
            const c = Math.cos(ang);
            const s = Math.sin(ang);
            const K = 1.3;
            const P = (lx, ly) => ({ x: x + (lx * c - ly * s) * K, y: y + (lx * s + ly * c) * K });

            // flame
            if (this.thrusting && this.state === 'play') {
                const fl = motionOff() ? 18 : 14 + Math.random() * 10;
                const n1 = P(-17, 14);
                const n2 = P(-9, 14);
                const tip = P(-13, 14 + fl);
                g.fillStyle(0xfb923c, 1);
                g.fillTriangle(n1.x, n1.y, n2.x, n2.y, tip.x, tip.y);
                const tip2 = P(-13, 14 + fl * 0.6);
                g.fillStyle(0xfde047, 1);
                g.fillTriangle(P(-15, 14).x, P(-15, 14).y, P(-11, 14).x, P(-11, 14).y, tip2.x, tip2.y);
            }

            // jetpack
            const jp = [P(-21, -10), P(-7, -10), P(-7, 14), P(-21, 14)];
            g.fillStyle(0x9ca3af, 1);
            g.fillPoints(jp, true);
            g.lineStyle(2.5, INK, 1);
            g.strokePoints(jp, true);
            const tank = P(-14, -4);
            g.fillStyle(0xfb923c, 1);
            g.fillCircle(tank.x, tank.y, 4 * K);

            // legs (running when on the floor)
            const run = p.onFloor && this.state !== 'dying' ? Math.sin(p.run) : 0.35;
            for (const side of [-1, 1]) {
                const kneeSwing = side * run * 6;
                const hip = P(-1, 10);
                const foot = P(kneeSwing, 20);
                g.lineStyle(6, INK, 1);
                g.lineBetween(hip.x, hip.y, foot.x, foot.y);
                g.lineStyle(3.5, 0x1e3a8a, 1);
                g.lineBetween(hip.x, hip.y, foot.x, foot.y);
                g.fillStyle(INK, 1);
                g.fillCircle(foot.x + 2, foot.y, 3.5 * K);
            }

            // body (courier jacket)
            const body = [P(-9, -10), P(9, -10), P(10, 11), P(-9, 11)];
            g.fillStyle(0xf97316, 1);
            g.fillPoints(body, true);
            g.lineStyle(2.5, INK, 1);
            g.strokePoints(body, true);
            // strap + parcel under arm
            const s1 = P(-8, -9);
            const s2 = P(8, 10);
            g.lineStyle(3, 0x7c2d12, 1);
            g.lineBetween(s1.x, s1.y, s2.x, s2.y);
            const parcel = [P(4, 0), P(16, 0), P(16, 11), P(4, 11)];
            g.fillStyle(0xd9a066, 1);
            g.fillPoints(parcel, true);
            g.lineStyle(2, INK, 1);
            g.strokePoints(parcel, true);
            const pt1 = P(10, 0);
            const pt2 = P(10, 11);
            g.lineStyle(2, 0xef4444, 1);
            g.lineBetween(pt1.x, pt1.y, pt2.x, pt2.y);

            // head
            const head = P(1, -20);
            g.fillStyle(0xfcd9b6, 1);
            g.fillCircle(head.x, head.y, 10 * K);
            g.lineStyle(2.5, INK, 1);
            g.strokeCircle(head.x, head.y, 10 * K);
            // cap
            const cap = [P(-10, -22), P(10, -22), P(8, -30), P(-6, -31)];
            g.fillStyle(0x0369a1, 1);
            g.fillPoints(cap, true);
            g.lineStyle(2.5, INK, 1);
            g.strokePoints(cap, true);
            const brim1 = P(8, -22);
            const brim2 = P(17, -21);
            g.lineStyle(4, INK, 1);
            g.lineBetween(brim1.x, brim1.y, brim2.x, brim2.y);
            // goggles / eye
            const eye = P(6, -18);
            if (dying) {
                g.lineStyle(2, INK, 1);
                g.lineBetween(eye.x - 3, eye.y - 3, eye.x + 3, eye.y + 3);
                g.lineBetween(eye.x - 3, eye.y + 3, eye.x + 3, eye.y - 3);
            } else {
                g.fillStyle(WHITE, 1);
                g.fillCircle(eye.x, eye.y, 4 * K);
                g.lineStyle(2, INK, 1);
                g.strokeCircle(eye.x, eye.y, 4 * K);
                g.fillStyle(INK, 1);
                g.fillCircle(eye.x + 2, eye.y, 2 * K);
            }

            // shield bubble
            if (this.shield) {
                const pulse = motionOff() ? 0 : Math.sin(this.clock * 6) * 2;
                g.fillStyle(0x7dd3fc, 0.18);
                g.fillCircle(x - 2, y - 4, 40 + pulse);
                g.lineStyle(3, 0x0ea5e9, 0.9);
                g.strokeCircle(x - 2, y - 4, 40 + pulse);
            }
            if (this.magnet > 0 && this.state === 'play') {
                g.lineStyle(2, 0xf472b6, 0.35 + 0.25 * Math.sin(this.clock * 8));
                g.strokeCircle(x, y, 40 + (this.clock * 60) % 30);
            }
        }
    }

    function showOverlay(msg, sub, showBtn) {
        overlayMsg.textContent = msg;
        overlaySub.textContent = sub || '';
        overlayBtn.style.display = showBtn ? 'inline-block' : 'none';
        overlay.classList.remove('hidden');
    }

    function hideOverlay() {
        overlay.classList.add('hidden');
    }

    const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: stageEl,
        width: W,
        height: H,
        backgroundColor: '#7dd3fc',
        render: { powerPreference: 'high-performance' },
        input: { keyboard: false },
        scene: [CourierScene]
    });

    function withScene(fn) {
        if (activeScene) fn(activeScene);
    }

    if (TOUCH_DEVICE) document.body.classList.add('has-touch');

    /* ---------- input: thrust is held by any of keyboard, pointer or the BOOST button ---------- */

    const held = { key: false, pointer: false, button: false };
    const activeTouches = new Set();
    function inputHeld() { return held.key || held.pointer || held.button || activeTouches.size > 0; }

    function releaseAll() {
        held.key = false;
        held.pointer = false;
        held.button = false;
        activeTouches.clear();
    }

    function isInteractiveTarget(target) {
        if (!target || !(target instanceof Element)) return false;
        return Boolean(
            target === overlayBtn ||
            target.closest('.how-to-play') ||
            target.closest('.back-link') ||
            target.closest('.touch-controls') ||
            target.closest('#jet-settings-panel') ||
            target.closest('#jet-settings-btn')
        );
    }

    const THRUST_KEYS = new Set(['Space', 'ArrowUp', 'KeyW']);

    document.addEventListener('keydown', function (e) {
        if (THRUST_KEYS.has(e.code) || e.key === ' ') {
            e.preventDefault();
            held.key = true;
            if (!e.repeat) withScene((s) => s.action());
            return;
        }
        if (e.repeat) return;
        if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
            withScene((s) => s.togglePause());
        } else if (e.key === 'Enter') {
            withScene((s) => { if (s.state === 'over' || s.state === 'ready') s.action(); });
        }
    });
    document.addEventListener('keyup', function (e) {
        if (THRUST_KEYS.has(e.code) || e.key === ' ') held.key = false;
    });
    window.addEventListener('blur', releaseAll);

    const wrapper = document.querySelector('.canvas-wrapper');
    wrapper.addEventListener('mousedown', function (e) {
        if (e.button !== 0 || isInteractiveTarget(e.target)) return;
        held.pointer = true;
        withScene((s) => s.action());
    });
    window.addEventListener('mouseup', function () { held.pointer = false; });

    wrapper.addEventListener('touchstart', function (e) {
        if (isInteractiveTarget(e.target)) return;
        e.preventDefault();
        for (const t of e.changedTouches) activeTouches.add(t.identifier);
        withScene((s) => s.action());
    }, { passive: false });
    function touchEnd(e) {
        for (const t of e.changedTouches) activeTouches.delete(t.identifier);
    }
    wrapper.addEventListener('touchend', touchEnd);
    wrapper.addEventListener('touchcancel', touchEnd);

    overlayBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        withScene((s) => s.restart());
    });
    overlayBtn.addEventListener('mousedown', (e) => e.stopPropagation());
    overlayBtn.addEventListener('touchstart', function (e) {
        e.preventDefault();
        e.stopPropagation();
        withScene((s) => s.restart());
    }, { passive: false });

    function bindHoldBtn(id, onDown, onUp) {
        const btn = document.getElementById(id);
        if (!btn) return;
        function press(e) {
            e.preventDefault();
            e.stopPropagation();
            btn.classList.add('pressed');
            onDown();
        }
        function release() {
            btn.classList.remove('pressed');
            if (onUp) onUp();
        }
        btn.addEventListener('touchstart', press, { passive: false });
        btn.addEventListener('touchend', release);
        btn.addEventListener('touchcancel', release);
        btn.addEventListener('mousedown', press);
        btn.addEventListener('mouseup', release);
        btn.addEventListener('mouseleave', release);
    }

    bindHoldBtn('btn-boost', () => { held.button = true; withScene((s) => s.action()); }, () => { held.button = false; });
    bindHoldBtn('btn-pause', () => withScene((s) => s.togglePause()));

    document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
            releaseAll();
            withScene((s) => s.pause());
            const s = sound();
            if (s && s.stopMusic) s.stopMusic();
            setThrustSound(false);
        }
    });

    window.__jetPhaserGame = game;
})();
