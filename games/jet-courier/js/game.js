import Phaser from 'phaser';
import courierMeta from '../assets/models/courier.json';
import droneMeta from '../assets/models/drone.json';
import rocketMeta from '../assets/models/rocket.json';
import { buildScenery } from './jet-scenery.js';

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
        { top: 0x3b9fe8, bot: 0xd6efff, far: 0xa9c8e8, near: 0xffffff, sun: 0xfff6d5, lit: 0 },
        { top: 0xf59e0b, bot: 0xffe2a8, far: 0xe8b98a, near: 0xffe1c2, sun: 0xffb347, lit: 0.2 },
        { top: 0x5b21b6, bot: 0xfb7185, far: 0x9b7bbf, near: 0xc9a3c8, sun: 0xff7a7a, lit: 0.65 },
        { top: 0x070b1d, bot: 0x1d2b64, far: 0x2a3558, near: 0x5a6386, sun: 0xdfe8ff, lit: 1 }
    ];
    const SKY_SPAN = 900; // metres per palette stage

    // 3D models pre-rendered into sprite atlases by tools/model-bake (Sketchfab sources
    // are credited in each .json). `size` is the on-screen size, in game pixels, of the
    // model's tallest (courier) or longest (drone, rocket) side.
    const MODELS = {
        courier: { meta: courierMeta, size: 72 },
        drone: { meta: droneMeta, size: 62 },
        rocket: { meta: rocketMeta, size: 60 }
    };
    function modelFrame(meta, anim, f) {
        const a = meta.anims[anim];
        return a.start + ((Math.floor(f) % a.frames) + a.frames) % a.frames;
    }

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

        preload() {
            for (const key of Object.keys(MODELS)) {
                const c = MODELS[key].meta.cell;
                this.load.spritesheet('m-' + key, 'assets/models/' + key + '.webp?v=1', { frameWidth: c, frameHeight: c });
            }
        }

        create() {
            activeScene = this;
            this.clock = 0;

            this.sky = this.add.graphics().setDepth(0);
            this.stars = [];
            for (let i = 0; i < 50; i++) {
                this.stars.push({ x: Math.random() * W, y: Math.random() * (FLOOR - 120), r: Math.random() < 0.2 ? 1.8 : 1, tw: Math.random() * 6 });
            }
            // Painted city in parallax layers (see jet-scenery.js); lit windows and neon
            // signs are separate ADD layers that fade in toward dusk and night.
            const sc = buildScenery(this);
            this.scenery = sc;
            const ADD = Phaser.BlendModes.ADD;
            this.sunGlow = this.add.image(W * 0.8, 92, 'jet-glow').setDepth(0.05).setBlendMode(ADD).setScale(5);
            this.cloudImgs = [];
            for (let i = 0; i < 6; i++) {
                this.cloudImgs.push({
                    img: this.add.image(0, 0, 'jet-cloud' + (i % 3)).setDepth(0.2).setScale(rand(0.5, 1.05)),
                    x: rand(0, W + 300), y: rand(30, 190), f: rand(0.05, 0.16)
                });
            }
            this.far = this.add.tileSprite(0, FLOOR - 40 - sc.FAR_H, W, sc.FAR_H, 'jet-far').setOrigin(0, 0).setDepth(1);
            this.farLit = this.add.tileSprite(0, FLOOR - 40 - sc.FAR_H, W, sc.FAR_H, 'jet-far-lit').setOrigin(0, 0).setDepth(1.05).setBlendMode(ADD);
            this.haze = this.add.graphics().setDepth(1.1);
            this.mid = this.add.tileSprite(0, FLOOR - sc.MID_H + 4, W, sc.MID_H, 'jet-mid').setOrigin(0, 0).setDepth(1.5);
            this.midLit = this.add.tileSprite(0, FLOOR - sc.MID_H + 4, W, sc.MID_H, 'jet-mid-lit').setOrigin(0, 0).setDepth(1.55).setBlendMode(ADD);
            this.near = this.add.tileSprite(0, FLOOR - sc.NEAR_H, W, sc.NEAR_H, 'jet-near').setOrigin(0, 0).setDepth(2);
            this.road = this.add.tileSprite(0, FLOOR, W, H - FLOOR, 'jet-road').setOrigin(0, 0).setDepth(2.2);
            this.lampGlows = [];
            for (let i = 0; i < 6; i++) this.lampGlows.push(this.add.image(0, 0, 'jet-glow').setDepth(2.1).setBlendMode(ADD).setTint(0xffd27a));
            this.glow = this.add.graphics().setDepth(3.4).setBlendMode(ADD);

            // Particles: jetpack fire + smoke trail, and sparks for hits and pickups.
            this.smoke = this.add.particles(0, 0, 'jet-smoke', {
                lifespan: { min: 500, max: 800 }, speedX: { min: -320, max: -200 }, speedY: { min: 40, max: 110 },
                scale: { start: 0.35, end: 1.3 }, alpha: { start: 0.45, end: 0 }, rotate: { min: 0, max: 360 },
                frequency: 45, emitting: false
            }).setDepth(3.3);
            this.exhaust = this.add.particles(0, 0, 'jet-spark', {
                lifespan: { min: 160, max: 300 }, speedX: { min: -140, max: -40 }, speedY: { min: 260, max: 420 },
                scale: { start: 1.6, end: 0.2 }, alpha: { start: 1, end: 0 }, tint: [0xfff3b0, 0xfbbf24, 0xf97316, 0xef4444],
                blendMode: 'ADD', frequency: 14, quantity: 2, emitting: false
            }).setDepth(3.45);
            this.sparks = this.add.particles(0, 0, 'jet-spark', {
                lifespan: { min: 250, max: 600 }, speed: { min: 120, max: 420 }, gravityY: 500,
                scale: { start: 0.9, end: 0 }, alpha: { start: 1, end: 0 }, blendMode: 'ADD', emitting: false
            }).setDepth(4.2);

            this.g = this.add.graphics().setDepth(3);
            // 3D model sprites sit between the street layer and the shield/particle layers.
            this.courierSprite = this.add.sprite(0, 0, 'm-courier', 0).setDepth(3.5).setVisible(false);
            this.pools = { drone: [], rocket: [], coin: [], glow: [] };
            this.poolUsed = { drone: 0, rocket: 0, coin: 0, glow: 0 };
            this.over = this.add.graphics().setDepth(3.8);
            this.fx = this.add.graphics().setDepth(4);
            this.vignette = this.add.image(W / 2, H / 2, 'jet-vignette').setDisplaySize(W, H).setDepth(5).setAlpha(0.7);
            this.flash = this.add.rectangle(W / 2, H / 2, W, H, 0xffffff).setDepth(5.5).setAlpha(0).setBlendMode(ADD);
            this.flashT = 0;

            this.banner = this.add.text(W / 2, 92, '', {
                fontFamily: 'Bangers, Inter, sans-serif', fontSize: '42px', color: '#ffe600',
                stroke: '#111111', strokeThickness: 7
            }).setOrigin(0.5).setDepth(6).setAlpha(0);

            this.floaters = [];
            this.resetGame();
            bestEl.textContent = this.best;
            showOverlay('Hold SPACE or tap to fly', 'Deliver as far as you can. Dodge the storm rods!', false);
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
            this.sparks.explode(motionOff() ? 10 : 36, PLAYER_X, this.player.y);
            if (!motionOff()) { this.shake = 0.4; this.flashT = 0.22; }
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

        sparkle(x, y, color, n) {
            for (let i = 0; i < n; i++) {
                const a = rand(0, Math.PI * 2);
                const sp = rand(60, 160);
                this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.3, max: 0.3, r: rand(2, 3.5), c: color, screen: true });
            }
        }

        burst(x, y, color, n) {
            const count = motionOff() ? Math.ceil(n / 3) : n;
            this.sparks.setParticleTint(color);
            this.sparks.explode(Math.ceil(count * 0.8), x, y);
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
                sun: mixColor(a.sun, b.sun, t), lit: lerp(a.lit, b.lit, t),
                night: i === SKIES.length - 2 ? t : 0
            };
        }

        render() {
            const still = motionOff();
            const sk = this.skyColors();
            const cam = this.cameras.main;
            if (this.shake > 0 && !still) cam.setScroll(rand(-5, 5) * this.shake * 3, rand(-5, 5) * this.shake * 3);
            else cam.setScroll(0, 0);

            // sky: gradient, sun or moon with a soft glow, stars at night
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
            const sunY = 92 + sk.lit * 40;
            s.fillStyle(sk.sun, 1);
            s.fillCircle(W * 0.8, sunY, 26 - sk.night * 6);
            if (sk.night > 0.3) {
                s.fillStyle(sk.top, sk.night);
                s.fillCircle(W * 0.8 + 9, sunY - 6, 18);
            }
            this.sunGlow.setPosition(W * 0.8, sunY).setTint(sk.sun).setAlpha(0.55 - sk.night * 0.25);

            const cloudCol = mixColor(mixColor(WHITE, sk.bot, 0.3), sk.top, sk.night * 0.7);
            for (const c of this.cloudImgs) {
                const span = W + 340;
                const cx = ((c.x - this.wx * c.f) % span + span) % span - 170;
                c.img.setPosition(cx, c.y).setTint(cloudCol).setAlpha(0.9 - sk.night * 0.4);
            }

            // city layers
            const lit = clamp(sk.lit, 0, 1);
            this.far.tilePositionX = this.wx * 0.15;
            this.far.setTint(sk.far);
            this.farLit.tilePositionX = this.wx * 0.15;
            this.farLit.setAlpha(lit * 0.9);
            this.mid.tilePositionX = this.wx * 0.38;
            this.mid.setTint(mixColor(sk.near, 0x2b3159, lit * 0.55));
            this.midLit.tilePositionX = this.wx * 0.38;
            this.midLit.setAlpha(0.12 + lit * 0.88);
            this.near.tilePositionX = this.wx * 0.75;
            this.near.setTint(mixColor(mixColor(0xffffff, sk.near, 0.4), 0x1b2140, lit * 0.6));
            this.road.tilePositionX = this.wx;
            this.road.setTint(mixColor(0xffffff, 0x6b74a8, lit * 0.6));
            // atmospheric haze where the far skyline meets the street
            const hz = this.haze;
            hz.clear();
            hz.fillGradientStyle(sk.bot, sk.bot, sk.bot, sk.bot, 0, 0, 0.55, 0.55);
            hz.fillRect(0, FLOOR - 170, W, 170);
            // street lamps light up from dusk
            const sc = this.scenery;
            const nearOff = this.wx * 0.75;
            this.lampGlows.forEach((img, i) => {
                const lamp = sc.lamps[i % sc.lamps.length];
                const lap = Math.floor(i / sc.lamps.length);
                const x = ((lamp.x + lap * sc.NEAR_W - nearOff) % (sc.NEAR_W * 2) + sc.NEAR_W * 2) % (sc.NEAR_W * 2) - 60;
                img.setPosition(x, FLOOR - sc.NEAR_H + lamp.y + 6).setScale(2.6, 3.4).setAlpha(lit * 0.75);
            });

            const g = this.g;
            g.clear();
            this.over.clear();
            const gl = this.glow;
            gl.clear();
            for (const k in this.poolUsed) this.poolUsed[k] = 0;

            // ceiling: power cables between poles
            const cabOff = (this.wx * 0.9) % 200;
            for (let x = -cabOff - 200; x < W + 200; x += 200) {
                const pts = [];
                for (let k = 0; k <= 10; k++) {
                    const t = k / 10;
                    pts.push({ x: x + t * 200, y: 8 + Math.sin(t * Math.PI) * 12 });
                }
                g.lineStyle(3, 0x111827, 0.9);
                g.strokePoints(pts, false);
                g.fillStyle(0x4b5563, 1);
                g.fillRect(x - 4, 0, 8, 14);
                g.fillStyle(0x9ca3af, 1);
                g.fillRect(x - 4, 0, 8, 3);
            }

            // best-distance marker: a glowing gate the courier flies through
            if (this.bestDist > 20) {
                const bx = this.bestDist * PX_PER_M - this.wx + PLAYER_X;
                if (bx > -40 && bx < W + 40) {
                    gl.fillStyle(0xf472b6, 0.18);
                    gl.fillRect(bx - 10, CEIL, 20, FLOOR - CEIL);
                    gl.fillStyle(0xf9a8d4, 0.6);
                    gl.fillRect(bx - 2, CEIL, 4, FLOOR - CEIL);
                    if (!this.bestLabel) {
                        this.bestLabel = this.add.text(0, 0, '', {
                            fontFamily: 'Bangers, Inter, sans-serif', fontSize: '20px', color: '#ffffff',
                            stroke: '#be185d', strokeThickness: 5
                        }).setOrigin(0.5, 0).setDepth(4.5);
                    }
                    this.bestLabel.setText('BEST ' + this.bestDist + ' m').setPosition(bx, CEIL + 8).setVisible(true);
                } else if (this.bestLabel) this.bestLabel.setVisible(false);
            } else if (this.bestLabel) this.bestLabel.setVisible(false);

            // courier's shadow on the pavement, smaller the higher he flies
            if (this.state !== 'over') {
                const hgt = clamp((FLOOR - FOOT - this.player.y) / (FLOOR - CEIL), 0, 1);
                g.fillStyle(0x000000, 0.35 * (1 - hgt * 0.7));
                g.fillEllipse(PLAYER_X, FLOOR + 6, 46 * (1 - hgt * 0.5), 9 * (1 - hgt * 0.5));
            }

            // coins: shiny spinning discs with a warm glow
            const spin = still ? 1 : Math.cos(this.clock * 5);
            for (const c of this.coinList) {
                const x = c.x - this.wx;
                if (x < -20 || x > W + 20) continue;
                const img = this.poolImage('coin', 'jet-coin', 3.3).setPosition(x, c.y);
                img.setScale(Math.max(0.12, Math.abs(spin)) * (COIN_R * 2.2 / 40), COIN_R * 2.2 / 40);
                img.setTint(spin < 0 ? 0xe8c060 : 0xffffff);
                this.glowAt(x, c.y, 0.55, 0xffc94d, 0.35 + 0.15 * lit);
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
            for (const k in this.pools) {
                const pool = this.pools[k];
                for (let i = this.poolUsed[k]; i < pool.length; i++) pool[i].setVisible(false);
            }

            const f = this.fx;
            f.clear();
            for (const q of this.particles) {
                const a = clamp(q.life / q.max, 0, 1);
                f.fillStyle(q.c, a);
                f.fillCircle(q.x, q.y, q.r);
                this.glow.fillStyle(q.c, a * 0.35);
                this.glow.fillCircle(q.x, q.y, q.r * 2.2);
            }

            // speed lines once the courier is really moving
            if (this.state === 'play' && !still && this.speed > 380) {
                const k = (this.speed - 380) / (MAX_SPEED - 380);
                f.lineStyle(2, 0xffffff, 0.18 * k);
                for (let i = 0; i < 7; i++) {
                    const ly = ((i * 97 + Math.floor(this.clock * 7) * 53) % (FLOOR - 40)) + 30;
                    const lx = W - ((this.clock * 1400 + i * 211) % (W + 200));
                    f.lineBetween(lx, ly, lx + 60 + 80 * k, ly);
                }
            }
            if (this.flashT > 0) {
                this.flashT = Math.max(0, this.flashT - 1 / 60);
                this.flash.setAlpha(this.flashT * 3);
            } else this.flash.setAlpha(0);

            // magnet timer bar
            if (this.magnet > 0 && this.state === 'play') {
                f.fillStyle(INK, 0.7);
                f.fillRoundedRect(14, H - 26, 124, 14, 6);
                f.fillStyle(0xf472b6, 1);
                f.fillRoundedRect(16, H - 24, 120 * (this.magnet / MAGNET_TIME), 10, 5);
            }
        }

        drawRod(g, x, cy, len, ang, still) {
            // Electric barrier: two metal emitter heads joined by a crackling energy beam.
            const dx = Math.cos(ang) * len / 2;
            const dy = Math.sin(ang) * len / 2;
            const ax = x - dx;
            const ay = cy - dy;
            const bx = x + dx;
            const by = cy + dy;
            const gl = this.glow;
            const flick = still ? 1 : 0.8 + 0.2 * Math.sin(this.clock * 40 + x);
            gl.lineStyle(26, ZAP, 0.12 * flick);
            gl.lineBetween(ax, ay, bx, by);
            gl.lineStyle(12, ZAP, 0.25 * flick);
            gl.lineBetween(ax, ay, bx, by);
            // two crackling bolts around the core
            const n = Math.max(5, Math.floor(len / 14));
            const nx = -Math.sin(ang);
            const ny = Math.cos(ang);
            const seed = still ? 0 : Math.floor(this.clock * 24);
            for (const k of [0, 1]) {
                const pts = [];
                for (let i = 0; i <= n; i++) {
                    const t = i / n;
                    const j = (i === 0 || i === n) ? 0 : ((((i * 7 + seed * 3 + k * 5) % 7) - 3) * 2.2);
                    pts.push({ x: ax + (bx - ax) * t + nx * j, y: ay + (by - ay) * t + ny * j });
                }
                gl.lineStyle(k ? 2 : 3.5, k ? 0xa5f3fc : ZAP, 0.9);
                gl.strokePoints(pts, false);
            }
            gl.lineStyle(2, 0xffffff, 0.95);
            gl.lineBetween(ax, ay, bx, by);
            // emitter heads
            for (const [ex, ey] of [[ax, ay], [bx, by]]) {
                this.glowAt(ex, ey, 1.1, ZAP, 0.7 * flick);
                g.fillStyle(0x1f2937, 1);
                g.fillCircle(ex, ey, 13);
                g.fillStyle(0x6b7280, 1);
                g.fillCircle(ex, ey, 11);
                g.fillStyle(0x9ca3af, 1);
                g.fillCircle(ex - 3, ey - 3, 5);
                g.lineStyle(2, 0x111827, 1);
                g.strokeCircle(ex, ey, 13);
                g.fillStyle(0xe0fbff, 1);
                g.fillCircle(ex, ey, 4);
            }
            if (!still && Math.random() < 0.08) {
                this.sparks.setParticleTint(ZAP);
                this.sparks.explode(3, Math.random() < 0.5 ? ax : bx, Math.random() < 0.5 ? ay : by);
            }
        }

        // Next free sprite from a per-model pool (unused ones are hidden after drawing).
        modelSprite(key, frame, x, y) {
            const pool = this.pools[key];
            const i = this.poolUsed[key]++;
            if (!pool[i]) pool[i] = this.add.sprite(0, 0, 'm-' + key, 0).setDepth(3.5);
            const m = MODELS[key];
            return pool[i].setTexture('m-' + key, frame).setPosition(x, y)
                .setScale(m.size / m.meta.unitPx).setVisible(true);
        }

        poolImage(key, tex, depth, add) {
            const pool = this.pools[key];
            const i = this.poolUsed[key]++;
            if (!pool[i]) {
                pool[i] = this.add.image(0, 0, tex).setDepth(depth);
                if (add) pool[i].setBlendMode(Phaser.BlendModes.ADD);
            }
            return pool[i].setVisible(true);
        }

        // Soft additive light at (x, y); scale 1 = 64 px wide.
        glowAt(x, y, scale, color, alpha) {
            return this.poolImage('glow', 'jet-glow', 3.42, true).setPosition(x, y).setScale(scale).setTint(color).setAlpha(alpha);
        }

        drawDrone(g, x, y, still) {
            // Buster Drone hovering, rotors spinning; frames ping-pong through its flight loop.
            const n = MODELS.drone.meta.anims.hover.frames;
            const t = still ? 0 : Math.floor(this.clock * 12 + x * 0.05) % (n * 2 - 2);
            const f = t < n ? t : n * 2 - 2 - t;
            const bob = still ? 0 : Math.sin(this.clock * 9 + x) * 1.5;
            this.modelSprite('drone', modelFrame(MODELS.drone.meta, 'hover', f), x, y + bob);
            this.glowAt(x - 6, y + bob + 4, 0.9, 0xff3b3b, still ? 0.5 : 0.4 + 0.25 * Math.sin(this.clock * 12 + x));
        }

        drawRocket(g, x, y) {
            // exhaust flame behind the 3D missile (nose points left, toward the player)
            g.fillStyle(0xfb923c, 0.9);
            g.fillTriangle(x + 24, y - 7, x + 24, y + 7, x + 52 + Math.random() * 12, y);
            g.fillStyle(0xfde047, 1);
            g.fillTriangle(x + 24, y - 4, x + 24, y + 4, x + 40 + Math.random() * 6, y);
            this.glowAt(x + 34, y, 1.3, 0xff9a3c, 0.8);
            const f = Math.floor(this.clock * 20) % MODELS.rocket.meta.anims.fly.frames;
            this.modelSprite('rocket', modelFrame(MODELS.rocket.meta, 'fly', f), x - 2, y);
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
            const sprite = this.courierSprite;
            const dying = this.state === 'dying' || this.state === 'over';
            const blink = this.invuln > 0 && Math.floor(this.clock * 14) % 2 === 0;
            if (blink) { sprite.setVisible(false); return; }
            const ang = dying ? p.spin : clamp(p.vy / 2200, -0.18, 0.22);
            const c = Math.cos(ang);
            const s = Math.sin(ang);
            const P = (lx, ly) => ({ x: x + lx * c - ly * s, y: y + lx * s + ly * c });

            // jetpack: fire + smoke particles from the nozzle, a hot core and a light glow
            const thrust = this.thrusting && this.state === 'play';
            const noz = P(-20, 13);
            this.exhaust.setPosition(noz.x, noz.y);
            this.smoke.setPosition(noz.x, noz.y + 12);
            this.exhaust.emitting = thrust && !motionOff();
            this.smoke.emitting = thrust && !motionOff();
            if (thrust) {
                const fl = motionOff() ? 22 : 18 + Math.random() * 12;
                const gl = this.glow;
                gl.fillStyle(0xf97316, 0.9);
                gl.fillTriangle(P(-23, 6).x, P(-23, 6).y, P(-11, 6).x, P(-11, 6).y, P(-17, 6 + fl).x, P(-17, 6 + fl).y);
                gl.fillStyle(0xfff3b0, 1);
                gl.fillTriangle(P(-20, 6).x, P(-20, 6).y, P(-14, 6).x, P(-14, 6).y, P(-17, 6 + fl * 0.55).x, P(-17, 6 + fl * 0.55).y);
                this.glowAt(noz.x, noz.y + 10, 1.6, 0xff8a2a, 0.75);
            }

            const meta = MODELS.courier.meta;
            let frame;
            if (dying) frame = modelFrame(meta, 'hit', Math.min(3, this.deathTime * 6));
            else if (p.onFloor) frame = modelFrame(meta, 'run', motionOff() ? 0 : p.run * 1.3);
            else if (this.thrusting || p.vy < 0) frame = modelFrame(meta, 'fly', motionOff() ? 0 : this.clock * 10);
            else frame = modelFrame(meta, 'fall', Math.min(3, p.vy / 140));
            // Feet sit FOOT below the centre; the model turns around its middle.
            const feet = P(0, FOOT);
            sprite.setTexture('m-courier', frame)
                .setOrigin(0.5, meta.originY)
                .setScale(MODELS.courier.size / meta.unitPx)
                .setRotation(ang)
                .setPosition(feet.x, feet.y)
                .setVisible(true);

            // shield bubble
            g = this.over;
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
