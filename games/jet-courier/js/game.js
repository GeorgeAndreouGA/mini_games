import Phaser from 'phaser';
import { buildScenery, STAGES, NUM, PX } from './jet-scenery.js';
import { COURIER, SCOOTER, WALKER, NOZZLE } from './jet-rig.js';
import { CourierAnim } from './jet-anim.js';
import { meta } from './jet-meta.js';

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

    // The field is 450 units high and takes the window's shape (16:9 is 800 wide, a 20:9
    // phone sees ~1000). A squarer window keeps the 800 and shows extra sky above the field
    // and more road below it, so the game plays the same on every screen.
    const H = 450;
    const MAX_W = 1800;
    let W = 800;
    let viewH = H;   // world units from the top of the screen to the bottom
    let viewY = 0;   // world y at the top of the screen (0 or above)
    let barY = 58;   // the timer bars sit under the back button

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

    const INK = NUM.ink;
    const WHITE = 0xffffff;
    const COIN = NUM.yellow;
    const ZAP = NUM.cyan;

    // Retro look: the game renders at half size (400x225) and the canvas is scaled up with
    // nearest-neighbour, so every shape lands on a chunky pixel grid. Game logic still runs
    // in 800x450 units; the main camera zooms out by 1/PX.
    let BW = W / PX;
    let BH = H / PX;

    function fitWorld() {
        const vw = Math.max(1, document.documentElement.clientWidth);
        const vh = Math.max(1, window.innerHeight);
        const wide = (H * vw) / vh;
        W = Math.round(Math.min(Math.max(wide, 800), MAX_W) / 4) * 4;
        viewH = wide < 800 ? Math.round((800 * vh) / vw / 4) * 4 : H;
        viewY = -Math.round(((viewH - H) * 0.6) / 2) * 2;
        barY = Math.round(viewY + (56 * viewH) / vh);
        BW = W / PX;
        BH = viewH / PX;
    }

    const FONT = '"Press Start 2P", "Courier New", monospace';
    const SKY_SPAN = 900; // metres per sky stage (day, sunset, dusk, night, then back)

    function pixText(scene, x, y, str, color, size) {
        // Text is rendered at 8px*size and shown at 2x, so one font pixel = one art pixel.
        return scene.add.text(x, y, str, {
            fontFamily: FONT, fontSize: (8 * (size || 1)) + 'px', color,
            shadow: { offsetX: 1, offsetY: 1, color: '#14112b', fill: true }
        }).setScale(PX).setOrigin(0.5);
    }

    function rand(lo, hi) { return lo + Math.random() * (hi - lo); }
    function randInt(lo, hi) { return Math.floor(rand(lo, hi + 1)); }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    function lerp(a, b, t) { return a + (b - a) * t; }
    function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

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
    let tapQueued = false; // a press that may be shorter than one frame
    meta.init({
        onMission: (m) => { if (activeScene) activeScene.onMission(m); },
        onOpenMissions: () => { releaseAll(); if (activeScene) activeScene.pause(); }
    });

    class CourierScene extends Phaser.Scene {
        constructor() {
            super('CourierScene');
            this.best = lsGetNum(LS_BEST);
            this.bestDist = lsGetNum(LS_BEST_DIST);
            this.anim = new CourierAnim();
        }

        create() {
            activeScene = this;
            this.clock = 0;
            this.stage = -1;

            const cam = this.cameras.main;
            cam.setZoom(1 / PX);
            cam.setBackgroundColor(INK);

            // Pixel-art scenery and sprites (see jet-scenery.js). Stage textures (sky, three
            // skyline layers, sun or moon) are swapped when the run moves from day to night.
            const long = Math.max(window.screen.width, window.screen.height);
            const short = Math.max(1, Math.min(window.screen.width, window.screen.height));
            const sceneW = Math.min(MAX_W, Math.max(W, Math.ceil((H * long) / short / 4) * 4));
            const sc = buildScenery(this, sceneW);
            this.scenery = sc;
            this.sky = this.add.image(0, 0, 'jc-sky0').setOrigin(0, 0).setScale(PX).setDepth(0);
            this.starsA = this.add.image(0, 0, 'jc-stars-a').setOrigin(0, 0).setScale(PX).setDepth(0.04).setVisible(false);
            this.starsB = this.add.image(0, 0, 'jc-stars-b').setOrigin(0, 0).setScale(PX).setDepth(0.04).setVisible(false);
            this.sunImg = this.add.image(W * 0.8, 88, 'jc-sun0').setScale(PX).setDepth(0.05);
            this.cloudImgs = [];
            for (let i = 0; i < 6; i++) {
                this.cloudImgs.push({
                    img: this.add.image(0, 0, 'jc-cloud' + (i % 3)).setDepth(0.2).setScale(i % 2 ? PX * 2 : PX),
                    x: rand(0, W + 300), y: rand(30, 190), f: rand(0.05, 0.16)
                });
            }
            const layer = (key, y, h, depth) => this.add.tileSprite(0, y, MAX_W, h, key).setOrigin(0, 0).setTileScale(PX, PX).setDepth(depth);
            this.far = layer('jc-far0', FLOOR - 30 - sc.FAR_H, sc.FAR_H, 1);
            this.mid = layer('jc-mid0', FLOOR - sc.MID_H + 4, sc.MID_H, 1.5);
            this.near = layer('jc-near0', FLOOR - sc.NEAR_H, sc.NEAR_H, 2);
            this.road = layer('jc-road', FLOOR, sc.ROAD_H, 2.2);
            // Screens squarer than 16:9 see past the field: sky above it, road below.
            this.skyTop = this.add.rectangle(0, -2000, MAX_W, 2000, INK).setOrigin(0, 0).setDepth(0);
            this.roadBelow = this.add.rectangle(0, H, MAX_W, 2000, INK).setOrigin(0, 0).setDepth(2.1);

            // Particles: jetpack fire + smoke trail, and sparks for hits and pickups. All are
            // square pixels (a 1x1 texture), no blending or glow.
            this.smoke = this.add.particles(0, 0, 'jc-px', {
                lifespan: { min: 400, max: 700 }, speedX: { min: -320, max: -200 }, speedY: { min: 20, max: 90 },
                scale: { start: 4, end: 8 }, alpha: { start: 0.9, end: 0 }, tint: [NUM.lgray, NUM.lav, NUM.white],
                frequency: 55, emitting: false
            }).setDepth(3.3);
            this.exhaust = this.add.particles(0, 0, 'jc-px', {
                lifespan: { min: 160, max: 300 }, speedX: { min: -140, max: -40 }, speedY: { min: 260, max: 420 },
                scale: { start: 4, end: 2 }, alpha: { start: 1, end: 0 }, tint: [NUM.white, NUM.yellow, NUM.orange, NUM.red],
                frequency: 16, quantity: 2, emitting: false
            }).setDepth(3.45);
            this.sparks = this.add.particles(0, 0, 'jc-px', {
                lifespan: { min: 250, max: 600 }, speed: { min: 120, max: 420 }, gravityY: 500,
                scale: { start: 4, end: 2 }, alpha: { start: 1, end: 0 }, emitting: false
            }).setDepth(4.2);

            this.g = this.add.graphics().setDepth(3);
            this.courierSprite = this.add.sprite(0, 0, 'jc-c-run0', 0).setDepth(3.5).setScale(PX).setVisible(false);
            this.flameSprite = this.add.image(0, 0, 'jc-flame0').setDepth(3.45).setScale(PX).setOrigin(0.5, 0).setVisible(false);
            this.pools = { drone: [], rocket: [], rflame: [], coin: [], emit: [], pu: [], warn: [], crate: [], token: [], walker: [], lcapL: [], lcapR: [] };
            this.poolUsed = { drone: 0, rocket: 0, rflame: 0, coin: 0, emit: 0, pu: 0, warn: 0, crate: 0, token: 0, walker: 0, lcapL: 0, lcapR: 0 };
            this.laserG = this.add.graphics().setDepth(4.3);
            this.over = this.add.graphics().setDepth(3.8);
            this.fx = this.add.graphics().setDepth(4);
            this.flash = this.add.rectangle(0, -2000, MAX_W, 4000, 0xffffff).setOrigin(0, 0).setDepth(5.5).setAlpha(0);
            this.flashT = 0;

            this.banner = pixText(this, W / 2, 96, '', '#ffec27', 2).setDepth(6).setAlpha(0);
            this.toastText = pixText(this, W / 2, 150, '', '#ffffff', 1).setDepth(6).setAlpha(0);
            this.toastT = 0;
            this.rideLabel = pixText(this, 0, 0, '', '#ffffff', 1).setDepth(4.1).setVisible(false);
            meta.ready(this.textures);
            this.placeScenery();
            if (window.hubStage) window.hubStage.onResize(() => this.relayout());

            this.floaters = [];
            this.resetGame();
            bestEl.textContent = this.best;
            showOverlay('Hold SPACE or tap to fly', 'Deliver as far as you can. Dodge the storm rods!', false);
        }

        /* ---------- filling the window ---------- */

        relayout() {
            fitWorld();
            this.scale.resize(BW, BH);
            this.cameras.main.setSize(BW, BH);
            this.placeScenery();
            this.render();
        }

        placeScenery() {
            const skyW = this.sky.width * PX;
            this.sky.setScale(W > skyW ? W / this.sky.width : PX, PX);
            this.sunImg.setX(W * 0.8);
            this.starsA.setY(viewY);
            this.starsB.setY(viewY);
            this.banner.setX(W / 2);
            this.toastText.setX(W / 2);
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
            this.crates = [];
            this.tokenItems = [];
            this.lasers = [];
            this.walkers = [];
            this.ride = null;
            this.tokensGot = 0;
            this.prevThrust = false;
            this.jumpBuf = 0;
            this.particles = [];
            this.floaters.forEach((f) => f.text.destroy());
            this.floaters = [];
            this.nextSpawn = W + 260;
            this.rocketTimer = 12;
            this.powerTimer = rand(18, 26);
            this.rideTimer = rand(18, 26) * (meta.has('radar') ? 0.7 : 1);
            this.tokenTimer = rand(30, 50);
            this.laserTimer = rand(5, 9);
            this.magnetMax = meta.has('magnet') ? MAGNET_TIME * 1.6 : MAGNET_TIME;
            this.shield = meta.has('shield');
            this.magnet = 0;
            this.invuln = 0;
            this.shake = 0;
            this.overAt = 0;
            this.coinStreak = 0;
            this.coinStreakT = 0;
            this.player = { y: FLOOR - FOOT, vy: 0, run: 0, spin: 0, onFloor: true };
            this.anim.reset();
            this.passedBest = false;
            this.thrusting = false;
            this.banner.setAlpha(0);
            this.updateHud();
        }

        metres() { return Math.floor(this.wx / PX_PER_M); }

        difficulty() { return clamp(this.metres() / 2600, 0, 1); }

        action() {
            if (meta.isOpen() || this.state === 'spin') return;
            if (this.state === 'ready') {
                this.start();
            } else if (this.state === 'over') {
                if (this.time.now - this.overAt > 600) this.restart();
            }
        }

        start() {
            this.state = 'play';
            hideOverlay();
            meta.startRun();
            tapQueued = false;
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
            if (this.ride && this.ride.type === 'scooter') this.spawnCoinRow(x0 + 40, FLOOR - 26 - rand(0, 40), 5 + randInt(0, 3));
            else if (this.ride) this.spawnCoinRow(x0, Math.random() < 0.5 ? FLOOR - 24 : CEIL + 36, 6);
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
            if (this.state !== 'paused') this.anim.step(dt, this.state, this.crashed() && this.resting());
            this.stepWalkers(dt);
            this.stepParticles(dt);
            this.render();
        }

        crashed() { return this.state === 'dying' || this.state === 'over' || this.state === 'spin'; }

        // A crashed courier has stopped sliding and can collapse on the pavement.
        resting() { return this.player.y >= FLOOR - FOOT - 0.5 && this.speed <= 60; }

        step(dt) {
            const p = this.player;
            const d = this.difficulty();
            const held = inputHeld();
            const pressed = tapQueued || (held && !this.prevThrust);
            tapQueued = false;
            this.prevThrust = held;
            if (pressed) this.jumpBuf = 0.14;
            else this.jumpBuf = Math.max(0, this.jumpBuf - dt);
            const ride = this.ride;
            const thrust = held && !ride; // the jetpack only fires when not riding something
            if (thrust !== this.thrusting) {
                this.thrusting = thrust;
                setThrustSound(thrust);
            }

            this.speed = lerp(START_SPEED, MAX_SPEED, d) * (ride && ride.type === 'scooter' ? 1.08 : 1);
            this.wx += this.speed * dt;

            if (ride) {
                this.stepRide(dt, held, pressed);
            } else {
                p.vy += GRAVITY * dt;
                if (thrust) p.vy -= THRUST * dt;
                p.vy = clamp(p.vy, MAX_UP, MAX_DOWN);
                const wasOnFloor = p.onFloor;
                p.y += p.vy * dt;
                if (p.y > FLOOR - FOOT) {
                    p.y = FLOOR - FOOT;
                    if (p.vy > 200) {
                        playSound('land');
                        this.anim.play('land');
                        this.dust(8);
                    }
                    p.vy = 0;
                    p.onFloor = true;
                } else {
                    p.onFloor = false;
                }
                if (p.y < CEIL + HEAD - 14) {
                    p.y = CEIL + HEAD - 14;
                    if (p.vy < 0) p.vy = 0;
                }
                if (wasOnFloor && !p.onFloor && thrust) {
                    this.anim.play('takeoff');
                    this.dust(6);
                }
                if (p.onFloor) {
                    // a puff of dust each time a foot comes down
                    const stepBefore = Math.floor((p.run * 1.05 + 2) / 4);
                    p.run += dt * this.speed / 22;
                    if (Math.floor((p.run * 1.05 + 2) / 4) !== stepBefore) this.dust(1);
                }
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
            if (this.metres() > 300) {
                if (!this.ride) {
                    this.rideTimer -= dt;
                    if (this.rideTimer <= 0) {
                        this.crates.push({ x: this.wx + W + 40, baseY: rand(CEIL + 80, FLOOR - 60), ph: 0, y: 0 });
                        this.rideTimer = rand(26, 38) * (meta.has('radar') ? 0.7 : 1);
                    }
                }
                this.tokenTimer -= dt;
                if (this.tokenTimer <= 0) {
                    this.tokenItems.push({ x: this.wx + W + 40, baseY: rand(CEIL + 70, FLOOR - 70), ph: 0, y: 0 });
                    this.tokenTimer = rand(45, 70);
                }
            }
            if (this.metres() > 450) {
                this.laserTimer -= dt;
                if (this.laserTimer <= 0 && !this.lasers.length && !this.rockets.some((r) => r.phase !== 'fly')) {
                    this.spawnLaser(d);
                    this.laserTimer = lerp(16, 8, d) + rand(0, 5);
                }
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

            // laser walls (screen-space): flashing warning, then a short burst of beam
            for (const L of this.lasers) {
                L.t += dt;
                if (L.phase === 'warn') {
                    if (L.t > L.warn) {
                        L.phase = 'fire';
                        L.t = 0;
                        playSound('laserFire');
                        if (!motionOff()) this.shake = Math.max(this.shake, 0.15);
                    }
                } else if (L.phase === 'fire') {
                    if (L.sweep) for (const b of L.bands) b.y = clamp(b.y + L.sweep * dt, CEIL + 24, FLOOR - 24);
                    for (const b of L.bands) {
                        if (Math.abs(hy - b.y) < b.th / 2 + hitR - 2) this.hit({ type: 'laser' });
                    }
                    if (L.t > L.fire) { L.phase = 'done'; meta.add('lasers', 1); }
                }
            }
            this.lasers = this.lasers.filter((L) => L.phase !== 'done');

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
                    meta.add('coins', 1);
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
                        meta.add('shields', 1);
                        this.floatText(PLAYER_X, p.y - 30, 'SHIELD!', '#29adff');
                    } else {
                        this.magnet = this.magnetMax;
                        meta.add('magnets', 1);
                        this.floatText(PLAYER_X, p.y - 30, 'MAGNET!', '#ff77a8');
                    }
                    playSound('power');
                    this.anim.play('cheer');
                }
            }
            this.powerups = this.powerups.filter((u) => !u.got && u.x > this.wx - 60);
            for (const c of this.crates) {
                c.ph += dt * 2.2;
                c.y = c.baseY + Math.sin(c.ph) * 18;
                if (!this.ride && Math.hypot(c.x - px, c.y - p.y) < PLAYER_R + 20) {
                    c.got = true;
                    this.startRide(pick(['scooter', 'scooter', 'belt']));
                }
            }
            this.crates = this.crates.filter((c) => !c.got && c.x > this.wx - 60);
            for (const t of this.tokenItems) {
                t.ph += dt * 3;
                t.y = t.baseY + Math.sin(t.ph) * 22;
                if (Math.hypot(t.x - px, t.y - p.y) < PLAYER_R + 18) {
                    t.got = true;
                    this.tokensGot++;
                    meta.add('tokens', 1);
                    this.floatText(PLAYER_X, p.y - 30, 'LUCKY TOKEN!', '#b46cff');
                    playSound('token');
                    this.anim.play('cheer');
                }
            }
            this.tokenItems = this.tokenItems.filter((t) => !t.got && t.x > this.wx - 60);
            if (this.magnet > 0) this.magnet = Math.max(0, this.magnet - dt);
            if (this.invuln > 0) this.invuln = Math.max(0, this.invuln - dt);

            // deliveries
            const m = this.metres();
            const due = Math.floor(m / DELIVERY_EVERY);
            if (due > this.deliveries) {
                this.deliveries = due;
                meta.add('deliveries', 1);
                this.bonus += DELIVERY_BONUS;
                this.showBanner('DELIVERY ' + due + '! +' + DELIVERY_BONUS);
                playSound('delivery');
                this.anim.play('cheer');
            }
            if (!this.passedBest && this.bestDist > 20 && m > this.bestDist) {
                this.passedBest = true;
                this.anim.play('cheer');
            }

            meta.set('dist', m);
            this.updateHud();
        }

        hit(src) {
            if (this.state !== 'play' || this.invuln > 0) return;
            const ride = this.ride;
            if (ride && ride.type === 'scooter') {
                ride.hp -= 1;
                if (src && src.type === 'drone') src.dead = true;
                if (ride.hp <= 0) this.endRide(true);
                else {
                    this.invuln = 1.0;
                    this.burst(PLAYER_X, this.player.y, NUM.orange, 16);
                    playSound('shieldPop');
                    if (!motionOff()) this.shake = 0.25;
                }
                return;
            }
            if (this.shield) {
                this.shield = false;
                this.invuln = 1.2;
                if (src && src.type === 'drone') src.dead = true;
                this.burst(PLAYER_X, this.player.y, 0x7dd3fc, 18);
                playSound('shieldPop');
                this.anim.play('flinch');
                if (!motionOff()) this.shake = 0.25;
                return;
            }
            this.die();
        }

        die() {
            this.state = 'dying';
            this.ride = null;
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
            meta.endRun(this.coins);
            if (newBest) playSound('best');
            else playSound('lose');
            const summary = () => showOverlay(
                newBest ? 'New best: ' + this.score + '!' : 'Crash landing!',
                m + ' m flown, ' + this.coins + ' coins banked, ' + this.deliveries + ' deliveries. Best distance: ' + this.bestDist + ' m',
                true
            );
            if (this.tokensGot > 0) {
                this.state = 'spin';
                this.time.delayedCall(900, () => meta.spin(this.tokensGot, () => {
                    this.state = 'over';
                    this.overAt = this.time.now;
                    summary();
                }));
            } else summary();
        }

        calcScore() {
            return this.metres() + this.coins * (meta.has('gold') ? 3 : 2) + this.bonus;
        }

        updateHud() {
            this.score = this.calcScore();
            scoreEl.textContent = this.score;
            distEl.textContent = this.metres() + ' m';
            bestEl.textContent = Math.max(this.best, this.state === 'play' ? this.score : 0);
        }

        /* ---------- rides, lasers, missions ---------- */

        startRide(type) {
            this.ride = type === 'scooter'
                ? { type, hp: meta.has('armor') ? 2 : 1, acc: 0 }
                : { type, t: 14, gdir: 1, acc: 0 };
            this.thrusting = false;
            setThrustSound(false);
            this.exhaust.emitting = false;
            this.smoke.emitting = false;
            this.jumpBuf = 0;
            meta.add('rides', 1);
            playSound('crate');
            this.showBanner(type === 'scooter' ? 'SCOOTER!' : 'FLIP BELT!');
            this.burst(PLAYER_X, this.player.y, NUM.yellow, 14);
        }

        endRide(broke) {
            if (!this.ride) return;
            this.ride = null;
            this.player.vy = broke ? -320 : 0;
            this.rideTimer = rand(24, 34) * (meta.has('radar') ? 0.7 : 1);
            if (broke) {
                this.invuln = 1.4;
                this.burst(PLAYER_X, this.player.y + 10, NUM.orange, 26);
                this.sparks.explode(motionOff() ? 8 : 24, PLAYER_X, this.player.y + 10);
                playSound('rideBreak');
                this.anim.play('flinch');
                if (!motionOff()) this.shake = 0.3;
            }
        }

        stepRide(dt, held, pressed) {
            const p = this.player;
            const ride = this.ride;
            const m = this.speed * dt / PX_PER_M;
            ride.acc += m;
            const whole = Math.floor(ride.acc);
            if (whole > 0) {
                ride.acc -= whole;
                meta.add(ride.type === 'scooter' ? 'scooterM' : 'beltM', whole);
            }
            if (ride.type === 'scooter') {
                // heavy gravity, tap to hop, hold to hop higher
                const g = held && p.vy < 0 ? 1700 : 3200;
                p.vy = Math.min(p.vy + g * dt, 900);
                if (this.jumpBuf > 0 && p.onFloor) {
                    p.vy = -760;
                    p.onFloor = false;
                    this.jumpBuf = 0;
                    playSound('hop');
                }
                p.y += p.vy * dt;
                if (p.y >= FLOOR - FOOT) {
                    if (!p.onFloor && p.vy > 250) {
                        playSound('land');
                        this.anim.play('land');
                        if (!motionOff()) this.sparkle(PLAYER_X, FLOOR, NUM.lgray, 4);
                    }
                    p.y = FLOOR - FOOT;
                    p.vy = 0;
                    p.onFloor = true;
                } else p.onFloor = false;
                if (p.y < CEIL + HEAD - 14) {
                    p.y = CEIL + HEAD - 14;
                    if (p.vy < 0) p.vy = 0;
                }
                if (p.onFloor) p.run += dt * this.speed / 14;
            } else {
                // flip belt: every tap turns gravity around, so the courier runs on the road or the cables
                ride.t -= dt;
                if (pressed) {
                    ride.gdir *= -1;
                    p.vy = ride.gdir * 160;
                    p.onFloor = false;
                    playSound('flip');
                    this.anim.play('flip');
                    if (!motionOff()) this.sparkle(PLAYER_X, p.y, NUM.cyan, 8);
                }
                p.vy = clamp(p.vy + 2300 * ride.gdir * dt, -MAX_DOWN, MAX_DOWN);
                p.y += p.vy * dt;
                const floorY = FLOOR - FOOT;
                const ceilY = CEIL + FOOT + 2;
                const was = p.onFloor;
                p.onFloor = false;
                if (p.y >= floorY) {
                    p.y = floorY;
                    if (p.vy > 0) p.vy = 0;
                    if (ride.gdir > 0) p.onFloor = true;
                } else if (p.y <= ceilY) {
                    p.y = ceilY;
                    if (p.vy < 0) p.vy = 0;
                    if (ride.gdir < 0) p.onFloor = true;
                }
                if (p.onFloor && !was) {
                    playSound('land');
                    this.anim.play('land');
                }
                if (p.onFloor) p.run += dt * this.speed / 22;
                if (ride.t <= 0) this.endRide(false);
            }
        }

        spawnLaser(d) {
            const kind = pick(d < 0.2 ? ['single', 'double'] : ['single', 'double', 'triple', 'sweep']);
            const th = 22;
            const lo = CEIL + 50;
            const hi = FLOOR - 50;
            let bands;
            let sweep = 0;
            if (kind === 'double') {
                const y = rand(lo, hi - 150);
                bands = [{ y, th }, { y: y + 150, th }];
            } else if (kind === 'triple') {
                const y = rand(lo, hi - 260);
                bands = [{ y, th }, { y: y + 130, th }, { y: y + 260, th }];
            } else if (kind === 'sweep') {
                sweep = (Math.random() < 0.5 ? -1 : 1) * rand(70, 110);
                bands = [{ y: sweep > 0 ? rand(lo, lo + 90) : rand(hi - 90, hi), th }];
            } else bands = [{ y: rand(lo, hi), th }];
            this.lasers.push({ phase: 'warn', t: 0, warn: lerp(1.6, 1.15, d), fire: kind === 'sweep' ? 1.3 : 0.8, bands, sweep });
            playSound('laserWarn');
        }

        onMission(m) {
            this.toastText.setText('MISSION DONE! +' + m.reward + ' COINS').setColor('#ffec27').setAlpha(1);
            this.toastT = 2.6;
            if (this.state === 'play') this.anim.play('cheer');
        }

        stepWalkers(dt) {
            const w = this.walkers;
            while (w.length < 5) {
                w.push({
                    x: this.wx + (w.length < 3 ? rand(0, W) : W + rand(0, 300)),
                    dir: Math.random() < 0.5 ? -1 : 1, spd: rand(14, 26), kind: randInt(0, 2), ph: rand(0, 6)
                });
            }
            for (const c of w) {
                const x = c.x - this.wx;
                if (this.crashed() && Math.abs(x - PLAYER_X) < 150) c.mood = 'gasp';
                else if (this.player.y < FLOOR - 90 && Math.abs(x - PLAYER_X) < 90) c.mood = 'wave';
                else c.mood = 'walk';
                if (c.mood === 'walk') c.x += c.dir * c.spd * dt;
            }
            this.walkers = w.filter((c) => c.x > this.wx - 120);
        }

        /* ---------- effects ---------- */

        dust(n) {
            if (motionOff()) return;
            for (let i = 0; i < n; i++) {
                this.particles.push({ x: PLAYER_X + rand(-12, 6), y: FLOOR - 2, vx: rand(-150, -60), vy: rand(-90, -20), life: 0.25, max: 0.25, r: rand(3, 5), c: NUM.lgray, screen: true });
            }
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
            if (this.toastT > 0) {
                this.toastT -= dt;
                this.toastText.setAlpha(clamp(this.toastT / 0.5, 0, 1));
            }
            if (this.bannerT > 0) {
                this.bannerT -= dt;
                this.banner.setAlpha(clamp(this.bannerT / 0.4, 0, 1));
                this.banner.setScale(!motionOff() && this.bannerT > 1.85 ? PX * 2 : PX);
            }
        }

        floatText(x, y, text, color) {
            const t = pixText(this, x, y, text, color, 1).setDepth(6);
            this.floaters.push({ text: t, t: 0 });
        }

        showBanner(msg) {
            this.banner.setText(msg);
            this.banner.setAlpha(1);
            this.bannerT = 2.0;
        }

        /* ---------- rendering ---------- */

        // Day, sunset, dusk, night, dusk, sunset, day... each stage lasts SKY_SPAN metres.
        stageIndex() {
            const lock = window._jetThemeLock;
            if (lock === 'day') return 0;
            if (lock === 'night') return 3;
            return [0, 1, 2, 3, 2, 1][Math.floor(this.wx / PX_PER_M / SKY_SPAN) % 6];
        }

        setStage(i) {
            if (i === this.stage) return;
            const first = this.stage < 0;
            this.stage = i;
            const st = STAGES[i];
            this.sky.setTexture('jc-sky' + i);
            this.sunImg.setTexture('jc-sun' + i).setPosition(W * 0.8, [88, 150, 176, 84][i]);
            this.far.setTexture('jc-far' + i);
            this.mid.setTexture('jc-mid' + i);
            this.near.setTexture('jc-near' + i);
            this.road.setTint(st.road);
            this.skyTop.setFillStyle(parseInt(st.sky[0].slice(1), 16));
            // the road's darkest shade, under the same tint as the road
            const shade = (mask) => Math.round((((0x2e324e >> mask) & 255) * ((st.road >> mask) & 255)) / 255) << mask;
            this.roadBelow.setFillStyle(shade(16) | shade(8) | shade(0));
            for (const c of this.cloudImgs) c.img.setTint(st.cloud);
            this.starsA.setVisible(st.stars);
            this.starsB.setVisible(false);
            if (!first && this.state === 'play') {
                this.flashT = 0.12;
                this.showBanner(st.name);
            }
        }

        render() {
            const still = motionOff();
            const cam = this.cameras.main;
            const k = this.shake > 0 && !still ? Math.ceil(this.shake * 8) : 0;
            cam.setScroll(W / 2 - BW / 2 + (k ? randInt(-k, k) * PX : 0), viewY + viewH / 2 - BH / 2 + (k ? randInt(-k, k) * PX : 0));
            this.setStage(this.stageIndex());
            const st = STAGES[this.stage];

            // stars twinkle between two frames
            if (st.stars) {
                const a = still || Math.floor(this.clock * 1.6) % 2 === 0;
                this.starsA.setVisible(a);
                this.starsB.setVisible(!a);
            }
            for (const c of this.cloudImgs) {
                const span = W + 340;
                const cx = ((c.x - this.wx * c.f) % span + span) % span - 170;
                c.img.setPosition(Math.round(cx / PX) * PX, c.y);
            }

            // skyline layers scroll in whole art pixels
            this.far.tilePositionX = Math.floor(this.wx * 0.15 / PX);
            this.mid.tilePositionX = Math.floor(this.wx * 0.38 / PX);
            this.near.tilePositionX = Math.floor(this.wx * 0.75 / PX);
            this.road.tilePositionX = Math.floor(this.wx / PX);

            const g = this.g;
            g.clear();
            this.over.clear();
            for (const key in this.poolUsed) this.poolUsed[key] = 0;

            // ceiling: power cables between poles
            const cabOff = (Math.floor(this.wx * 0.9 / PX) * PX) % 200;
            for (let x = -cabOff - 200; x < W + 200; x += 200) {
                const pts = [];
                for (let j = 0; j <= 10; j++) {
                    const t = j / 10;
                    pts.push({ x: x + t * 200, y: 8 + Math.sin(t * Math.PI) * 12 });
                }
                g.lineStyle(2, INK, 1);
                g.strokePoints(pts, false);
                g.fillStyle(NUM.dgray, 1);
                g.fillRect(x - 4, viewY, 8, 14 - viewY);
                g.fillStyle(NUM.lgray, 1);
                g.fillRect(x - 4, viewY, 8, 2);
                g.fillStyle(INK, 1);
                g.fillRect(x + 4, viewY, 2, 14 - viewY);
            }

            // best-distance marker: a dashed pink gate the courier flies through
            if (this.bestDist > 20) {
                const bx = this.bestDist * PX_PER_M - this.wx + PLAYER_X;
                if (bx > -40 && bx < W + 40) {
                    g.fillStyle(NUM.pink, 1);
                    for (let y = CEIL; y < FLOOR; y += 12) g.fillRect(Math.round(bx / PX) * PX - 2, y, 4, 6);
                    if (!this.bestLabel) this.bestLabel = pixText(this, 0, 0, '', '#ff77a8', 1).setDepth(4.5);
                    this.bestLabel.setText('BEST ' + this.bestDist + 'M').setPosition(Math.round(bx / PX) * PX, CEIL + 22).setVisible(true);
                } else if (this.bestLabel) this.bestLabel.setVisible(false);
            } else if (this.bestLabel) this.bestLabel.setVisible(false);

            // courier's shadow on the pavement, smaller the higher he flies
            if (this.state !== 'over') {
                const hgt = clamp((FLOOR - FOOT - this.player.y) / (FLOOR - CEIL), 0, 1);
                const sw = Math.round(46 * (1 - hgt * 0.5) / PX) * PX;
                g.fillStyle(INK, 0.5);
                g.fillRect(PLAYER_X - sw / 2, FLOOR + 6, sw, 6);
            }

            // coins: spinning pixel discs
            const spinStep = still ? 0 : Math.floor(this.clock * 9);
            for (const c of this.coinList) {
                const x = c.x - this.wx;
                if (x < -20 || x > W + 20) continue;
                this.poolSprite('coin', 'jc-coin' + ((spinStep + Math.floor(c.x / 30)) % 4), x, c.y, 3.2);
            }

            // power-ups
            for (const u of this.powerups) {
                const x = u.x - this.wx;
                if (x < -30 || x > W + 30) continue;
                this.poolSprite('pu', 'jc-pu-' + u.kind, x, u.y, 3.2);
            }

            for (const c of this.crates) {
                const x = c.x - this.wx;
                if (x > -30 && x < W + 30) this.poolSprite('crate', 'jc-crate', x, c.y, 3.2);
            }
            for (const t of this.tokenItems) {
                const x = t.x - this.wx;
                if (x > -30 && x < W + 30) this.poolSprite('token', 'jc-token', x, t.y, 3.2);
            }

            // sidewalk commuters, walking along the shopfronts and waving at the courier
            for (const c of this.walkers) {
                const x = c.x - this.wx;
                if (x < -30 || x > W + 30) continue;
                // strides follow the ground covered, so feet don't slide
                let f = 'walk' + (still ? 0 : Math.floor(Math.abs(c.x) / 3.5 + c.ph) % 6);
                let flip = c.dir < 0;
                if (c.mood === 'wave') f = 'wave' + (still ? 1 : [0, 1, 2, 1][Math.floor(this.clock * 8 + c.ph) % 4]);
                if (c.mood === 'gasp') f = 'gasp0';
                if (c.mood !== 'walk') flip = x > PLAYER_X; // turn to look at the courier
                this.poolSprite('walker', 'jc-w' + c.kind + f, x, FLOOR + 8, 2.3).setOrigin(WALKER.ox, WALKER.oy).setFlipX(flip);
            }

            // hazards
            for (const h of this.hazards) {
                const x = h.x - this.wx;
                if (x < -h.len - 40 && h.type === 'rod') continue;
                if (x > W + 260) continue;
                if (h.type === 'rod') this.drawRod(g, x, h.cy, h.len, h.ang, still);
                else if (h.type === 'drone') this.drawDrone(x, h.y, still);
            }

            // player
            this.drawCourier(g, PLAYER_X, this.player.y);

            // rockets + warnings
            for (const r of this.rockets) {
                if (r.phase === 'fly') this.drawRocket(r.x, r.y);
                else this.drawWarning(W - 34, r.y, r.phase === 'lock');
            }

            this.drawLasers(still);
            for (const key in this.pools) {
                const pool = this.pools[key];
                for (let i = this.poolUsed[key]; i < pool.length; i++) pool[i].setVisible(false);
            }

            const f = this.fx;
            f.clear();
            for (const q of this.particles) {
                const a = clamp(q.life / q.max, 0, 1);
                const s = Math.max(2, Math.round(q.r * (a > 0.5 ? 1 : 0.6) / PX) * PX);
                f.fillStyle(q.c, 1);
                f.fillRect(Math.round(q.x / PX) * PX - s / 2, Math.round(q.y / PX) * PX - s / 2, s, s);
            }

            // speed lines once the courier is really moving
            if (this.state === 'play' && !still && this.speed > 380) {
                const sp = (this.speed - 380) / (MAX_SPEED - 380);
                f.fillStyle(NUM.white, 0.3);
                for (let i = 0; i < 7; i++) {
                    const ly = Math.round((((i * 97 + Math.floor(this.clock * 7) * 53) % (FLOOR - 40)) + 30) / PX) * PX;
                    const lx = Math.round((W - ((this.clock * 1400 + i * 211) % (W + 200))) / PX) * PX;
                    f.fillRect(lx, ly, 40 + Math.round(60 * sp / PX) * PX, 2);
                }
            }
            if (this.flashT > 0) {
                this.flashT = Math.max(0, this.flashT - 1 / 60);
                this.flash.setAlpha(Math.min(0.9, this.flashT * 4));
            } else this.flash.setAlpha(0);

            // timer bars: magnet, and the ride (belt time or scooter hits)
            let y = barY;
            if (this.magnet > 0 && this.state === 'play') {
                f.fillStyle(INK, 1);
                f.fillRect(12, y, 132, 18);
                f.fillStyle(NUM.pink, 1);
                f.fillRect(16, y + 4, Math.round(124 * (this.magnet / this.magnetMax) / PX) * PX, 10);
                y += 26;
            }
            if (this.ride && this.state === 'play') {
                f.fillStyle(INK, 1);
                f.fillRect(12, y, 132, 18);
                if (this.ride.type === 'belt') {
                    f.fillStyle(NUM.cyan, 1);
                    f.fillRect(16, y + 4, Math.round(124 * (this.ride.t / 14) / PX) * PX, 10);
                } else {
                    f.fillStyle(NUM.red, 1);
                    for (let i = 0; i < this.ride.hp; i++) f.fillRect(16 + i * 30, y + 4, 26, 10);
                }
                this.rideLabel.setText(this.ride.type === 'belt' ? 'FLIP BELT' : 'SCOOTER').setPosition(158 + (this.ride.type === 'belt' ? 66 : 50), y + 9).setVisible(true);
            } else this.rideLabel.setVisible(false);
        }

        // Next free sprite from a per-kind pool (unused ones are hidden after drawing).
        poolSprite(key, tex, x, y, depth) {
            const pool = this.pools[key];
            const i = this.poolUsed[key]++;
            if (!pool[i]) pool[i] = this.add.image(0, 0, tex).setScale(PX);
            return pool[i].setTexture(tex).setPosition(x, y).setDepth(depth).setVisible(true);
        }

        drawLasers(still) {
            const lg = this.laserG;
            lg.clear();
            const blink = still || Math.floor(this.clock * 12) % 2 === 0;
            for (const L of this.lasers) {
                const lit = L.phase === 'fire' || blink;
                for (const b of L.bands) {
                    const y = Math.round(b.y / PX) * PX;
                    if (L.phase === 'warn') {
                        if (blink) {
                            lg.fillStyle(NUM.red, 1);
                            for (let x = 24; x < W - 24; x += 16) lg.fillRect(x, y - 1, 8, 2);
                        }
                    } else {
                        const j = still ? 0 : (Math.floor(this.clock * 30) % 3) * 2;
                        lg.fillStyle(NUM.red, 1);
                        lg.fillRect(14, y - b.th / 2 - j / 2, W - 28, b.th + j);
                        lg.fillStyle(NUM.orange, 1);
                        lg.fillRect(14, y - b.th / 4, W - 28, b.th / 2);
                        lg.fillStyle(NUM.white, 1);
                        lg.fillRect(14, y - 2, W - 28, 4);
                        lg.fillStyle(NUM.pink, 1);
                        for (let x = 20 + ((Math.floor(this.clock * 20) * 12) % 36); x < W - 20; x += 36) lg.fillRect(x, y - b.th / 2 - 6, 4, 4);
                    }
                    this.poolSprite('lcapL', 'jc-lcap' + (lit ? 1 : 0), 8, y, 4.4);
                    this.poolSprite('lcapR', 'jc-lcap' + (lit ? 1 : 0), W - 8, y, 4.4).setFlipX(true);
                }
            }
        }

        drawRod(g, x, cy, len, ang, still) {
            // Electric barrier: two emitter heads joined by a crackling energy beam.
            const dx = Math.cos(ang) * len / 2;
            const dy = Math.sin(ang) * len / 2;
            const ax = x - dx;
            const ay = cy - dy;
            const bx = x + dx;
            const by = cy + dy;
            const tick = still ? 0 : Math.floor(this.clock * 18);
            g.lineStyle(8, tick % 2 ? NUM.blue : 0x1f6fb5, 1);
            g.lineBetween(ax, ay, bx, by);
            // two crackling bolts around the core
            const n = Math.max(5, Math.floor(len / 14));
            const nx = -Math.sin(ang);
            const ny = Math.cos(ang);
            const seed = still ? 0 : tick;
            for (const kk of [0, 1]) {
                const pts = [];
                for (let i = 0; i <= n; i++) {
                    const t = i / n;
                    const j = (i === 0 || i === n) ? 0 : ((((i * 7 + seed * 3 + kk * 5) % 7) - 3) * 2.2);
                    pts.push({ x: ax + (bx - ax) * t + nx * j, y: ay + (by - ay) * t + ny * j });
                }
                g.lineStyle(2, kk ? NUM.white : NUM.cyan, 1);
                g.strokePoints(pts, false);
            }
            g.lineStyle(2, NUM.white, 1);
            g.lineBetween(ax, ay, bx, by);
            this.poolSprite('emit', 'jc-emit' + (tick % 2), ax, ay, 3.2);
            this.poolSprite('emit', 'jc-emit' + ((tick + 1) % 2), bx, by, 3.2);
            if (!still && Math.random() < 0.08) {
                this.sparks.setParticleTint(ZAP);
                this.sparks.explode(3, Math.random() < 0.5 ? ax : bx, Math.random() < 0.5 ? ay : by);
            }
        }

        drawDrone(x, y, still) {
            // buzzing drone: the rotor blurs between two frames
            const bob = still ? 0 : Math.round(Math.sin(this.clock * 9 + x) * 1.5);
            const rot = still ? 0 : Math.floor(this.clock * 20 + x * 0.05) % 2;
            this.poolSprite('drone', 'jc-drone' + rot, x, y + bob, 3.3);
        }

        drawRocket(x, y) {
            const f = Math.floor(this.clock * 20) % 2;
            this.poolSprite('rocket', 'jc-rocket', x, y, 3.3);
            this.poolSprite('rflame', 'jc-rflame' + f, x + 22, y, 3.25).setOrigin(0, 0.5);
        }

        drawWarning(x, y, locked) {
            const on = motionOff() || Math.floor(this.clock * (locked ? 16 : 8)) % 2 === 0;
            if (on) this.poolSprite('warn', 'jc-warn' + (locked ? 1 : 0), x, y, 4.5);
        }

        drawCourier(g, x, y) {
            const p = this.player;
            const sprite = this.courierSprite;
            const still = motionOff();
            const dying = this.crashed();
            // after a hit the courier blinks, once the flinch has been seen
            const blink = this.invuln > 0 && !dying && this.anim.progress('flinch') < 0 && Math.floor(this.clock * 14) % 2 === 0;
            this.flameSprite.setVisible(false);
            if (blink) { sprite.setVisible(false); this.exhaust.emitting = false; this.smoke.emitting = false; return; }
            // tilt in 15 degree steps, like a sprite with a few drawn angles
            const STEP = Math.PI / 12;
            const ride = !dying ? this.ride : null;
            const belt = ride && ride.type === 'belt';
            const sgn = belt ? ride.gdir : 1;
            const resting = dying && this.resting();
            const raw = dying ? (resting ? 0 : p.spin) : belt ? 0 : clamp(p.vy / 2200, -0.18, 0.22);
            let ang = Math.round(raw / STEP) * STEP;
            const c = Math.cos(ang);
            const s = Math.sin(ang);
            const P = (lx, ly) => ({ x: x + lx * c - ly * s, y: y + lx * s + ly * c });

            const key = this.anim.frame({
                state: this.state, crashed: dying, resting, onFloor: p.onFloor, vy: p.vy, run: p.run,
                thrusting: this.thrusting, ride: ride ? ride.type : null, still
            });
            const org = key.startsWith('jc-sc') ? SCOOTER : COURIER;

            // jetpack: pixel flame + fire and smoke particles from the nozzle
            const thrust = this.thrusting && this.state === 'play';
            const n = NOZZLE[key] || NOZZLE['jc-c-fly0'];
            const noz = P(n.x, FOOT + n.y);
            this.exhaust.setPosition(noz.x, noz.y + 12);
            this.smoke.setPosition(noz.x, noz.y + 20);
            this.exhaust.emitting = thrust && !still;
            this.smoke.emitting = thrust && !still;
            if (thrust) {
                const fi = still ? 0 : Math.floor(this.clock * 24) % 3;
                this.flameSprite.setTexture('jc-flame' + fi).setPosition(noz.x, noz.y).setRotation(ang).setVisible(true);
            }

            // Feet sit FOOT below the centre; the sprite turns around its boots.
            let pos = P(0, FOOT * sgn);
            let originY = org.oy;
            let scaleY = sgn;
            const flip = this.anim.progress('flip');
            if (belt && !still && flip >= 0) {
                // somersault about the middle of the body while gravity turns over
                pos = { x, y };
                originY = org.oy - FOOT / PX / org.h;
                ang = flip * Math.PI * 2 * sgn;
                scaleY = flip < 0.5 ? -sgn : sgn;
            }
            sprite.setTexture(key)
                .setOrigin(org.ox, originY)
                .setScale(PX, PX * scaleY)
                .setRotation(ang)
                .setPosition(pos.x, pos.y)
                .setVisible(true);

            // dazed: little stars circle the courier's head
            if (key.startsWith('jc-c-daze')) {
                const o = this.over;
                for (let i = 0; i < 3; i++) {
                    const a = (still ? 0 : this.anim.clock * 4) + i * Math.PI * 2 / 3;
                    const sx = Math.round((x + 4 + Math.cos(a) * 22) / PX) * PX;
                    const sy = Math.round((y - 20 + Math.sin(a) * 6) / PX) * PX;
                    o.fillStyle(NUM.yellow, 1);
                    o.fillRect(sx - 4, sy, 10, 2);
                    o.fillRect(sx, sy - 4, 2, 10);
                    o.fillStyle(NUM.white, 1);
                    o.fillRect(sx, sy, 2, 2);
                }
            }

            // shield bubble
            g = this.over;
            if (this.shield) {
                const pulse = motionOff() ? 0 : (Math.floor(this.clock * 4) % 2) * 2;
                g.fillStyle(NUM.blue, 0.2);
                g.fillCircle(x - 2, y - 4, 40 + pulse);
                g.lineStyle(4, NUM.blue, 1);
                g.strokeCircle(x - 2, y - 4, 40 + pulse);
                g.lineStyle(2, NUM.white, 1);
                g.beginPath();
                g.arc(x - 2, y - 4, 40 + pulse, Math.PI * 1.1, Math.PI * 1.45, false);
                g.strokePath();
            }
            if (belt) {
                for (let i = 0; i < 6; i++) {
                    const a = (i / 6) * Math.PI * 2 + (motionOff() ? 0 : this.clock * 3);
                    g.fillStyle(i % 2 ? NUM.cyan : NUM.pink, 1);
                    g.fillRect(Math.round((x + Math.cos(a) * 30) / PX) * PX - 2, Math.round((y + Math.sin(a) * 30) / PX) * PX - 2, 4, 4);
                }
            }
            if (this.magnet > 0 && this.state === 'play') {
                g.fillStyle(NUM.pink, 1);
                const rr = 40 + (this.clock * 60) % 30;
                for (let i = 0; i < 12; i++) {
                    const a = (i / 12) * Math.PI * 2 + (motionOff() ? 0 : this.clock * 2);
                    g.fillRect(Math.round((x + Math.cos(a) * rr) / PX) * PX - 2, Math.round((y + Math.sin(a) * rr) / PX) * PX - 2, 4, 4);
                }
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

    // Wait for the pixel font so the in-game text is drawn with it, then start Phaser.
    const fontReady = (document.fonts && document.fonts.load)
        ? Promise.race([document.fonts.load('16px "Press Start 2P"'), new Promise((r) => setTimeout(r, 2000))]).catch(() => {})
        : Promise.resolve();
    fontReady.then(() => {
        fitWorld();
        window.__jetPhaserGame = new Phaser.Game({
            type: Phaser.AUTO,
            parent: stageEl,
            width: BW,
            height: BH,
            backgroundColor: '#14112b',
            pixelArt: true,
            render: { powerPreference: 'high-performance', pixelArt: true, antialias: false, roundPixels: true },
            input: { keyboard: false },
            scene: [CourierScene]
        });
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
            target.closest('.jet-ui') ||
            target.closest('#jet-settings-panel') ||
            target.closest('#jet-settings-btn')
        );
    }

    const THRUST_KEYS = new Set(['Space', 'ArrowUp', 'KeyW']);

    document.addEventListener('keydown', function (e) {
        if (meta.isOpen()) {
            if (e.key === 'Escape') meta.closeTop();
            return;
        }
        if (THRUST_KEYS.has(e.code) || e.key === ' ') {
            e.preventDefault();
            held.key = true;
            if (!e.repeat) { tapQueued = true; withScene((s) => s.action()); }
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
        tapQueued = true;
        withScene((s) => s.action());
    });
    window.addEventListener('mouseup', function () { held.pointer = false; });

    wrapper.addEventListener('touchstart', function (e) {
        if (isInteractiveTarget(e.target)) return;
        e.preventDefault();
        for (const t of e.changedTouches) activeTouches.add(t.identifier);
        tapQueued = true;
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

    bindHoldBtn('btn-boost', () => { held.button = true; tapQueued = true; withScene((s) => s.action()); }, () => { held.button = false; });
    bindHoldBtn('btn-pause', () => withScene((s) => s.togglePause()));

    // stage.js: a phone held upright is covered by a "turn your phone" card, so pause the run.
    window.addEventListener('landscape-guard', function (e) {
        if (e.detail && e.detail.blocked) {
            releaseAll();
            withScene((s) => s.pause());
        }
    });

    document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
            releaseAll();
            withScene((s) => s.pause());
            const s = sound();
            if (s && s.stopMusic) s.stopMusic();
            setThrustSound(false);
        }
    });

})();
