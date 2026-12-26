import Phaser from 'phaser';
import { crisp } from './crisp.js';

(() => {
    'use strict';

    const stageEl = document.getElementById('game-stage');
    const TOUCH_DEVICE = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    const SIMPLE_RENDER = TOUCH_DEVICE;

    const scoreEl = document.getElementById('score');
    const bestEl = document.getElementById('best');
    const waveEl = document.getElementById('wave');
    const livesEl = document.getElementById('lives');
    const overlay = document.getElementById('overlay');
    const overlayMsg = document.getElementById('overlayMessage');
    const overlaySub = document.getElementById('overlaySubtext');
    const overlayBtn = document.getElementById('overlayBtn');
    const pauseBtn = document.getElementById('pauseBtn');

    // The design size. The arena (W x H) is the whole window at the same scale, so it
    // changes with the window's shape.
    const DESIGN_W = TOUCH_DEVICE ? 780 : 900;
    const DESIGN_H = TOUCH_DEVICE ? 520 : 600;
    let W = DESIGN_W;
    let H = DESIGN_H;

    function measure() {
        if (!window.hubStage) return;
        const vw = Math.max(1, document.documentElement.clientWidth);
        const vh = Math.max(1, window.innerHeight);
        const scale = Math.min(vw / DESIGN_W, vh / DESIGN_H);
        W = Math.round(vw / scale);
        H = Math.round(vh / scale);
    }

    const TAU = Math.PI * 2;

    const BEST_KEY = 'debris:best';
    const START_LIVES = 3;
    const MAX_LIVES = 5;

    const SHIP_R = 13;
    const TURN_SPEED = 0.075;
    const THRUST = 0.14;
    const FRICTION = 0.991;
    const MAX_SPEED = 6.5;
    const RESPAWN_DELAY = 1500;
    const INVULN_TIME = 2600;

    const BULLET_SPEED = 9;
    const BULLET_LIFE = 900;
    const FIRE_COOLDOWN = 230;
    const RAPID_COOLDOWN = 95;
    const MAX_BULLETS = 7;

    const POWER_TIME = 10000;
    const POWERUP_LIFE = 9000;

    // Junk sizes: 0 = large, 1 = medium, 2 = small
    const JUNK_R = [44, 25, 14];
    const JUNK_SCORE = [20, 50, 100];
    const JUNK_SPEED = [[0.55, 1.1], [0.95, 1.75], [1.4, 2.5]];
    const JUNK_KINDS = ['nut', 'panel', 'canister', 'girder'];
    const NEON = [0x22d3ee, 0xf472b6, 0xa3e635, 0xfacc15, 0xfb923c, 0xc084fc];

    const SATELLITE_SCORE = 150;
    const DRONE_SCORE = 300;
    const DRONE_HP = 3;

    const POWER_TYPES = {
        shield: { color: 0x38bdf8, label: 'SHIELD' },
        triple: { color: 0xfacc15, label: 'TRIPLE' },
        rapid: { color: 0xf472b6, label: 'RAPID' }
    };

    const SHIP_COLOR = 0xffffff;
    const SHIP_TRIM = 0x22d3ee;
    const FLAME = 0xfb923c;
    const ENEMY_BULLET = 0xff4d6d;
    const MAX_PARTICLES = TOUCH_DEVICE ? 90 : 220;

    const keys = Object.create(null);
    let activeScene = null;

    // Touch state: a virtual stick (left half) and a fire zone (right half)
    const touchState = {
        stickId: null,
        stickOrigin: null,
        stickPos: null,
        fireIds: new Set()
    };
    const heldButtons = Object.create(null);

    function rand(a, b) { return a + Math.random() * (b - a); }
    function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    function dist2(a, b) { const dx = a.x - b.x; const dy = a.y - b.y; return dx * dx + dy * dy; }
    function noMotion() { return Boolean(window._debrisNoMotion); }

    function playSound(name) {
        if (window.debrisSound && window.debrisSound.play) window.debrisSound.play(name);
    }

    function loadBest() {
        try { return parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (_) { return 0; }
    }

    function saveBest(v) {
        try { localStorage.setItem(BEST_KEY, String(v)); } catch (_) {}
    }

    function wrap(o, margin) {
        if (o.x < -margin) o.x = W + margin;
        else if (o.x > W + margin) o.x = -margin;
        if (o.y < -margin) o.y = H + margin;
        else if (o.y > H + margin) o.y = -margin;
    }

    function rotPts(pts, x, y, a) {
        const c = Math.cos(a);
        const s = Math.sin(a);
        return pts.map(([px, py]) => ({ x: x + px * c - py * s, y: y + px * s + py * c }));
    }

    function shortestAngle(from, to) {
        let d = (to - from) % TAU;
        if (d > Math.PI) d -= TAU;
        if (d < -Math.PI) d += TAU;
        return d;
    }

    class DebrisScene extends Phaser.Scene {
        constructor() {
            super('DebrisScene');
            this.state = 'ready';
            this.best = loadBest();
        }

        create() {
            activeScene = this;
            measure();
            this.applyField();
            this.createBackground();
            this.graphics = this.add.graphics();
            this.graphics.setDepth(1);

            this.banner = this.add.text(W / 2, H / 2 - 40, '', {
                fontFamily: 'Bangers, Inter, sans-serif',
                fontSize: '56px',
                color: '#ffffff',
                stroke: '#111111',
                strokeThickness: 8
            }).setOrigin(0.5).setDepth(5).setAlpha(0);

            this.powerText = this.add.text(16, H - 34, '', {
                fontFamily: 'Bangers, Inter, sans-serif',
                fontSize: '18px',
                color: '#ffffff'
            }).setDepth(5);

            this.resetGame();
            this.state = 'ready';
            this.updateHud();
            this.draw(0);
        }

        // Fit the canvas to the measured arena.
        applyField() {
            const k = this.renderK || 1;
            const size = this.scale.gameSize;
            if (size.width !== W * k || size.height !== H * k) this.scale.resize(W * k, H * k);
            this.scale.refresh();
        }

        // The window changed shape: move everything to the same place in the new arena.
        relayout() {
            const oldW = W;
            const oldH = H;
            measure();
            this.applyField();
            if (W === oldW && H === oldH) return;

            const sx = W / oldW;
            const sy = H / oldH;
            const move = (o) => {
                if (!o) return;
                o.x *= sx;
                o.y *= sy;
                if (o.baseY !== undefined) o.baseY *= sy;
            };
            [this.junk, this.bullets, this.enemyBullets, this.particles, this.powerups].forEach((list) => list.forEach(move));
            [this.ship, this.satellite, this.drone].forEach(move);
            touchState.stickId = null;
            touchState.stickOrigin = null;
            touchState.stickPos = null;
            touchState.fireIds.clear();
            this.banner.setPosition(W / 2, H / 2 - 40);
            this.powerText.y = H - 34;
            this.createBackground();
            this.draw(this.time.now);
        }

        createBackground() {
            const key = 'debris-bg';
            if (this.bgImage) this.bgImage.destroy();
            if (this.textures.exists(key)) this.textures.remove(key);
            const tex = this.textures.createCanvas(key, W, H);
            const c = tex.context;

            const grad = c.createLinearGradient(0, 0, W, H);
            grad.addColorStop(0, '#0b1026');
            grad.addColorStop(1, '#1a1040');
            c.fillStyle = grad;
            c.fillRect(0, 0, W, H);

            const neb = c.createRadialGradient(W * 0.75, H * 0.3, 10, W * 0.75, H * 0.3, 260);
            neb.addColorStop(0, 'rgba(192,132,252,0.18)');
            neb.addColorStop(1, 'rgba(192,132,252,0)');
            c.fillStyle = neb;
            c.fillRect(0, 0, W, H);

            const neb2 = c.createRadialGradient(W * 0.2, H * 0.8, 10, W * 0.2, H * 0.8, 220);
            neb2.addColorStop(0, 'rgba(34,211,238,0.14)');
            neb2.addColorStop(1, 'rgba(34,211,238,0)');
            c.fillStyle = neb2;
            c.fillRect(0, 0, W, H);

            const stars = Math.round(160 * (W * H) / (DESIGN_W * DESIGN_H));
            for (let i = 0; i < stars; i++) {
                const r = Math.random() < 0.1 ? 1.6 : 0.9;
                c.fillStyle = 'rgba(255,255,255,' + rand(0.25, 0.9).toFixed(2) + ')';
                c.beginPath();
                c.arc(Math.random() * W, Math.random() * H, r, 0, TAU);
                c.fill();
            }
            tex.refresh();
            this.bgImage = this.add.image(0, 0, key).setOrigin(0, 0).setDepth(0);
        }

        resetGame() {
            this.score = 0;
            this.lives = START_LIVES;
            this.wave = 0;
            this.bullets = [];
            this.enemyBullets = [];
            this.junk = [];
            this.particles = [];
            this.powerups = [];
            this.satellite = null;
            this.drone = null;
            this.power = { shield: 0, triple: 0, rapid: 0 };
            this.fireTimer = 0;
            this.respawnTimer = 0;
            this.waveTimer = 0;
            this.satTimer = rand(12000, 18000);
            this.overTimer = 0;
            this.thrustSfx = 0;
            this.spawnShip();
            this.startWave(1);
        }

        spawnShip() {
            this.ship = {
                x: W / 2, y: H / 2, vx: 0, vy: 0, a: -Math.PI / 2,
                alive: true, invuln: INVULN_TIME, thrusting: false
            };
        }

        startWave(n) {
            this.wave = n;
            const count = Math.min(2 + n, 10);
            for (let i = 0; i < count; i++) this.spawnJunk(0);
            if (n >= 3 && n % 3 === 0) this.spawnDrone();
            this.showBanner('WAVE ' + n);
            if (n > 1) playSound('wave');
            this.updateHud();
        }

        waveSpeedFactor() {
            return Math.min(1 + (this.wave - 1) * 0.08, 2.1);
        }

        spawnJunk(size, x, y) {
            if (x === undefined) {
                // Spawn along the edges, away from the ship.
                let tries = 0;
                do {
                    if (Math.random() < 0.5) {
                        x = Math.random() < 0.5 ? -JUNK_R[size] : W + JUNK_R[size];
                        y = rand(0, H);
                    } else {
                        x = rand(0, W);
                        y = Math.random() < 0.5 ? -JUNK_R[size] : H + JUNK_R[size];
                    }
                    tries++;
                } while (this.ship && dist2({ x, y }, this.ship) < 200 * 200 && tries < 10);
            }
            const ang = rand(0, TAU);
            const sp = rand(JUNK_SPEED[size][0], JUNK_SPEED[size][1]) * this.waveSpeedFactor();
            this.junk.push({
                x, y,
                vx: Math.cos(ang) * sp,
                vy: Math.sin(ang) * sp,
                r: JUNK_R[size],
                size,
                kind: pick(JUNK_KINDS),
                color: pick(NEON),
                rot: rand(0, TAU),
                spin: rand(-0.03, 0.03) * (1 + size * 0.6)
            });
        }

        spawnDrone() {
            const fromLeft = Math.random() < 0.5;
            this.drone = {
                x: fromLeft ? -30 : W + 30,
                baseY: rand(H * 0.2, H * 0.8),
                y: 0,
                vx: (fromLeft ? 1 : -1) * rand(1.2, 1.7),
                t: 0,
                hp: DRONE_HP,
                fireTimer: 1800,
                flash: 0
            };
            this.drone.y = this.drone.baseY;
            playSound('drone');
        }

        spawnSatellite() {
            const fromLeft = Math.random() < 0.5;
            const y = rand(H * 0.15, H * 0.85);
            this.satellite = {
                x: fromLeft ? -40 : W + 40,
                y,
                vx: (fromLeft ? 1 : -1) * rand(1.0, 1.5),
                vy: rand(-0.35, 0.35),
                rot: 0,
                blink: 0
            };
        }

        showBanner(text) {
            this.banner.setText(text);
            this.banner.setAlpha(1);
            this.banner.setScale(noMotion() ? 1 : 0.6);
            this.tweens.killTweensOf(this.banner);
            if (!noMotion()) {
                this.tweens.add({ targets: this.banner, scale: 1, duration: 260, ease: 'Back.Out' });
            }
            this.tweens.add({ targets: this.banner, alpha: 0, delay: 1100, duration: 500 });
        }

        updateHud() {
            scoreEl.textContent = this.score;
            bestEl.textContent = Math.max(this.best, this.score);
            waveEl.textContent = this.wave;
            const n = Math.max(0, this.lives);
            livesEl.textContent = n > 0 ? '▲'.repeat(n) : '—';
        }

        addScore(v) {
            this.score += v;
            const before = this.lives;
            // Extra life every 10,000 points
            if (Math.floor(this.score / 10000) > Math.floor((this.score - v) / 10000) && this.lives < MAX_LIVES) {
                this.lives++;
                playSound('powerup');
            }
            if (before !== this.lives) this.showBanner('EXTRA SHIP!');
            this.updateHud();
        }

        burst(x, y, color, count, speed) {
            const n = noMotion() ? Math.ceil(count / 2) : count;
            for (let i = 0; i < n; i++) {
                if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
                const a = rand(0, TAU);
                const s = rand(0.4, speed);
                this.particles.push({
                    x, y,
                    vx: Math.cos(a) * s,
                    vy: Math.sin(a) * s,
                    life: 1,
                    decay: rand(0.016, 0.035),
                    size: rand(1.2, 3.2),
                    color
                });
            }
        }

        shake(duration, intensity) {
            if (noMotion()) return;
            this.cameras.main.shake(duration, intensity);
        }

        // ── Input ──
        readControls() {
            const left = keys.ArrowLeft || keys.a || keys.A || heldButtons.left;
            const right = keys.ArrowRight || keys.d || keys.D || heldButtons.right;
            let thrust = keys.ArrowUp || keys.w || keys.W || heldButtons.thrust;
            const fire = keys[' '] || keys.j || keys.J || heldButtons.fire || touchState.fireIds.size > 0;
            let turn = (right ? 1 : 0) - (left ? 1 : 0);
            let targetAngle = null;

            if (touchState.stickId !== null && touchState.stickOrigin && touchState.stickPos) {
                const dx = touchState.stickPos.x - touchState.stickOrigin.x;
                const dy = touchState.stickPos.y - touchState.stickOrigin.y;
                const mag = Math.sqrt(dx * dx + dy * dy);
                if (mag > 12) {
                    targetAngle = Math.atan2(dy, dx);
                    turn = 0;
                }
                if (mag > 28) thrust = true;
            }
            return { turn, thrust, fire, targetAngle };
        }

        fire() {
            const s = this.ship;
            const maxB = this.power.rapid > 0 ? MAX_BULLETS * 2 : MAX_BULLETS;
            if (this.bullets.length >= maxB) return;
            const angles = this.power.triple > 0 ? [-0.2, 0, 0.2] : [0];
            for (const off of angles) {
                const a = s.a + off;
                this.bullets.push({
                    x: s.x + Math.cos(a) * SHIP_R,
                    y: s.y + Math.sin(a) * SHIP_R,
                    vx: Math.cos(a) * BULLET_SPEED + s.vx * 0.4,
                    vy: Math.sin(a) * BULLET_SPEED + s.vy * 0.4,
                    life: BULLET_LIFE
                });
            }
            playSound('shoot');
        }

        // ── Update ──
        update(time, delta) {
            const ms = Math.min(delta, 50);
            const dt = ms / 16.667;

            if (this.state === 'playing') {
                this.step(ms, dt);
            } else if (this.state === 'dying') {
                this.stepWorld(ms, dt);
                this.overTimer -= ms;
                if (this.overTimer <= 0) this.endGame();
            } else if (this.state === 'ready' || this.state === 'over') {
                // Let junk drift behind the overlay for atmosphere
                this.stepJunk(dt);
                this.stepParticles(dt);
            }
            this.draw(time);
        }

        step(ms, dt) {
            const s = this.ship;
            const ctl = this.readControls();

            if (s.alive) {
                if (ctl.targetAngle !== null) {
                    const d = shortestAngle(s.a, ctl.targetAngle);
                    s.a += clamp(d, -TURN_SPEED * 1.3 * dt, TURN_SPEED * 1.3 * dt);
                } else {
                    s.a += ctl.turn * TURN_SPEED * dt;
                }
                s.thrusting = Boolean(ctl.thrust);
                if (s.thrusting) {
                    s.vx += Math.cos(s.a) * THRUST * dt;
                    s.vy += Math.sin(s.a) * THRUST * dt;
                    const sp = Math.hypot(s.vx, s.vy);
                    if (sp > MAX_SPEED) { s.vx *= MAX_SPEED / sp; s.vy *= MAX_SPEED / sp; }
                    this.thrustSfx -= ms;
                    if (this.thrustSfx <= 0) { playSound('thrust'); this.thrustSfx = 140; }
                    if (Math.random() < 0.6 * dt && this.particles.length < MAX_PARTICLES) {
                        const ba = s.a + Math.PI + rand(-0.35, 0.35);
                        this.particles.push({
                            x: s.x - Math.cos(s.a) * SHIP_R, y: s.y - Math.sin(s.a) * SHIP_R,
                            vx: Math.cos(ba) * rand(1, 2.5) + s.vx * 0.3, vy: Math.sin(ba) * rand(1, 2.5) + s.vy * 0.3,
                            life: 1, decay: 0.06, size: rand(1.5, 2.6), color: FLAME
                        });
                    }
                }
                const fr = Math.pow(FRICTION, dt);
                s.vx *= fr; s.vy *= fr;
                s.x += s.vx * dt; s.y += s.vy * dt;
                wrap(s, SHIP_R);
                if (s.invuln > 0) s.invuln -= ms;

                this.fireTimer -= ms;
                if (ctl.fire && this.fireTimer <= 0) {
                    this.fire();
                    this.fireTimer = this.power.rapid > 0 ? RAPID_COOLDOWN : FIRE_COOLDOWN;
                }

                for (const k in this.power) {
                    if (this.power[k] > 0) this.power[k] = Math.max(0, this.power[k] - ms);
                }
            } else {
                this.respawnTimer -= ms;
                if (this.respawnTimer <= 0) this.spawnShip();
            }

            this.stepWorld(ms, dt);
            this.collide();

            // Satellite schedule
            if (!this.satellite) {
                this.satTimer -= ms;
                if (this.satTimer <= 0) {
                    this.spawnSatellite();
                    this.satTimer = rand(16000, 26000);
                }
            }

            // Wave clear
            if (this.junk.length === 0 && !this.drone) {
                if (this.waveTimer <= 0) this.waveTimer = 1600;
                else {
                    this.waveTimer -= ms;
                    if (this.waveTimer <= 0) this.startWave(this.wave + 1);
                }
            }
        }

        stepJunk(dt) {
            for (const j of this.junk) {
                j.x += j.vx * dt; j.y += j.vy * dt;
                j.rot += j.spin * dt;
                wrap(j, j.r);
            }
        }

        stepParticles(dt) {
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.x += p.vx * dt; p.y += p.vy * dt;
                p.vx *= 0.98; p.vy *= 0.98;
                p.life -= p.decay * dt;
                if (p.life <= 0) this.particles.splice(i, 1);
            }
        }

        stepWorld(ms, dt) {
            this.stepJunk(dt);
            this.stepParticles(dt);

            for (let i = this.bullets.length - 1; i >= 0; i--) {
                const b = this.bullets[i];
                b.x += b.vx * dt; b.y += b.vy * dt;
                wrap(b, 2);
                b.life -= ms;
                if (b.life <= 0) this.bullets.splice(i, 1);
            }
            for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
                const b = this.enemyBullets[i];
                b.x += b.vx * dt; b.y += b.vy * dt;
                b.life -= ms;
                if (b.life <= 0 || b.x < -10 || b.x > W + 10 || b.y < -10 || b.y > H + 10) this.enemyBullets.splice(i, 1);
            }

            for (let i = this.powerups.length - 1; i >= 0; i--) {
                const p = this.powerups[i];
                p.x += p.vx * dt; p.y += p.vy * dt;
                wrap(p, 12);
                p.life -= ms;
                p.t += ms;
                if (p.life <= 0) this.powerups.splice(i, 1);
            }

            const sat = this.satellite;
            if (sat) {
                sat.x += sat.vx * dt; sat.y += sat.vy * dt;
                sat.rot += 0.01 * dt;
                sat.blink += ms;
                if (sat.x < -60 || sat.x > W + 60 || sat.y < -60 || sat.y > H + 60) this.satellite = null;
            }

            const d = this.drone;
            if (d) {
                d.t += ms;
                d.x += d.vx * dt;
                d.y = d.baseY + Math.sin(d.t / 700) * 70;
                if (d.x < -40) d.x = W + 40;
                else if (d.x > W + 40) d.x = -40;
                if (d.flash > 0) d.flash -= ms;
                d.fireTimer -= ms;
                if (d.fireTimer <= 0 && this.ship.alive && this.state === 'playing') {
                    d.fireTimer = Math.max(900, 1900 - this.wave * 60);
                    const a = Math.atan2(this.ship.y - d.y, this.ship.x - d.x) + rand(-0.18, 0.18);
                    this.enemyBullets.push({ x: d.x, y: d.y, vx: Math.cos(a) * 4.2, vy: Math.sin(a) * 4.2, life: 2600 });
                    playSound('droneShot');
                }
            }
        }

        breakJunk(index) {
            const j = this.junk[index];
            this.junk.splice(index, 1);
            this.addScore(JUNK_SCORE[j.size]);
            this.burst(j.x, j.y, j.color, j.size === 0 ? 22 : j.size === 1 ? 14 : 9, j.size === 0 ? 4 : 3);
            playSound(j.size === 0 ? 'boomBig' : j.size === 1 ? 'boom' : 'boomSmall');
            if (j.size === 0) this.shake(120, 0.006);
            if (j.size < 2) {
                const n = 2;
                for (let k = 0; k < n; k++) {
                    this.spawnJunk(j.size + 1, j.x + rand(-6, 6), j.y + rand(-6, 6));
                    const child = this.junk[this.junk.length - 1];
                    child.vx += j.vx * 0.5;
                    child.vy += j.vy * 0.5;
                }
            }
        }

        killShip() {
            const s = this.ship;
            s.alive = false;
            this.burst(s.x, s.y, SHIP_TRIM, 26, 5);
            this.burst(s.x, s.y, FLAME, 18, 4);
            this.shake(320, 0.014);
            playSound('lose');
            this.lives--;
            this.power = { shield: 0, triple: 0, rapid: 0 };
            this.updateHud();
            if (this.lives <= 0) {
                this.state = 'dying';
                this.overTimer = 1300;
            } else {
                this.respawnTimer = RESPAWN_DELAY;
            }
        }

        shipVulnerable() {
            return this.ship.alive && this.ship.invuln <= 0 && this.power.shield <= 0;
        }

        collide() {
            const s = this.ship;

            // Player bullets vs junk / satellite / drone
            for (let i = this.bullets.length - 1; i >= 0; i--) {
                const b = this.bullets[i];
                let hit = false;
                for (let k = this.junk.length - 1; k >= 0; k--) {
                    const j = this.junk[k];
                    const rr = j.r * 0.9;
                    if (dist2(b, j) < rr * rr) {
                        this.breakJunk(k);
                        hit = true;
                        break;
                    }
                }
                if (!hit && this.satellite && dist2(b, this.satellite) < 24 * 24) {
                    const sat = this.satellite;
                    this.satellite = null;
                    this.addScore(SATELLITE_SCORE);
                    this.burst(sat.x, sat.y, 0xfacc15, 16, 3.5);
                    playSound('boom');
                    this.powerups.push({
                        x: sat.x, y: sat.y, vx: sat.vx * 0.3, vy: sat.vy * 0.3,
                        type: pick(Object.keys(POWER_TYPES)), life: POWERUP_LIFE, t: 0
                    });
                    hit = true;
                }
                if (!hit && this.drone && dist2(b, this.drone) < 22 * 22) {
                    const d = this.drone;
                    d.hp--;
                    d.flash = 120;
                    hit = true;
                    if (d.hp <= 0) {
                        this.drone = null;
                        this.addScore(DRONE_SCORE);
                        this.burst(d.x, d.y, ENEMY_BULLET, 28, 5);
                        this.shake(200, 0.01);
                        playSound('boomBig');
                    } else {
                        playSound('hit');
                    }
                }
                if (hit) this.bullets.splice(i, 1);
            }

            if (!s.alive) return;

            // Ship vs powerups
            for (let i = this.powerups.length - 1; i >= 0; i--) {
                const p = this.powerups[i];
                if (dist2(s, p) < (SHIP_R + 14) * (SHIP_R + 14)) {
                    this.power[p.type] = POWER_TIME;
                    this.powerups.splice(i, 1);
                    this.burst(p.x, p.y, POWER_TYPES[p.type].color, 14, 3);
                    this.showBanner(POWER_TYPES[p.type].label + '!');
                    playSound('powerup');
                }
            }

            // Ship vs junk
            for (let k = this.junk.length - 1; k >= 0; k--) {
                const j = this.junk[k];
                const rr = j.r * 0.8 + SHIP_R * 0.8;
                if (dist2(s, j) < rr * rr) {
                    if (this.power.shield > 0) {
                        this.breakJunk(k);
                    } else if (this.shipVulnerable()) {
                        this.breakJunk(k);
                        this.killShip();
                        return;
                    }
                }
            }

            // Ship vs enemy bullets
            for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
                const b = this.enemyBullets[i];
                if (dist2(s, b) < (SHIP_R + 3) * (SHIP_R + 3)) {
                    this.enemyBullets.splice(i, 1);
                    if (this.power.shield > 0) {
                        playSound('hit');
                    } else if (this.shipVulnerable()) {
                        this.killShip();
                        return;
                    }
                }
            }

            // Ship vs drone
            if (this.drone && dist2(s, this.drone) < (SHIP_R + 18) * (SHIP_R + 18) && this.shipVulnerable()) {
                this.killShip();
            }
        }

        // ── Game flow ──
        start() {
            if (this.state === 'playing') return;
            if (this.state === 'paused') { this.resume(); return; }
            if (this.state === 'dying') return;
            playSound('click');
            this.junk = [];
            this.resetGame();
            this.state = 'playing';
            hideOverlay();
            updatePauseBtn();
        }

        pause() {
            if (this.state !== 'playing') return;
            this.state = 'paused';
            this.tweens.pauseAll();
            showOverlay('Paused', 'Press P, ESC or tap to resume', false);
            updatePauseBtn();
        }

        resume() {
            if (this.state !== 'paused') return;
            this.state = 'playing';
            this.tweens.resumeAll();
            hideOverlay();
            updatePauseBtn();
        }

        togglePause() {
            if (this.state === 'playing') this.pause();
            else if (this.state === 'paused') this.resume();
        }

        endGame() {
            this.state = 'over';
            this.drone = null;
            this.satellite = null;
            this.powerups = [];
            this.bullets = [];
            this.enemyBullets = [];
            this.power = { shield: 0, triple: 0, rapid: 0 };
            let sub = 'Score: ' + this.score + ' · Wave ' + this.wave;
            if (this.score > this.best) {
                this.best = this.score;
                saveBest(this.best);
                sub = 'New best! ' + sub;
                playSound('win');
            }
            this.updateHud();
            showOverlay('Game Over', sub, true);
            updatePauseBtn();
        }

        // ── Drawing ──
        stroke(g, width, color, alpha, drawFn) {
            if (!SIMPLE_RENDER) {
                g.lineStyle(width + 5, color, alpha * 0.18);
                drawFn();
            }
            g.lineStyle(width, color, alpha);
            drawFn();
        }

        drawJunk(g, j) {
            const r = j.r;
            const c = j.color;
            const lw = j.size === 2 ? 2 : 2.5;
            if (j.kind === 'nut') {
                const pts = [];
                for (let i = 0; i < 6; i++) {
                    const a = (i / 6) * TAU;
                    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
                }
                const p = rotPts(pts, j.x, j.y, j.rot);
                this.stroke(g, lw, c, 1, () => {
                    g.strokePoints(p, true);
                    g.strokeCircle(j.x, j.y, r * 0.42);
                });
            } else if (j.kind === 'panel') {
                const w = r * 1.1;
                const h = r * 0.7;
                const outer = rotPts([[-w, -h], [w, -h], [w, h], [-w, h]], j.x, j.y, j.rot);
                const lines = [
                    rotPts([[-w / 3, -h], [-w / 3, h]], j.x, j.y, j.rot),
                    rotPts([[w / 3, -h], [w / 3, h]], j.x, j.y, j.rot),
                    rotPts([[-w, 0], [w, 0]], j.x, j.y, j.rot)
                ];
                g.fillStyle(c, 0.12);
                g.fillPoints(outer, true);
                this.stroke(g, lw, c, 1, () => {
                    g.strokePoints(outer, true);
                    for (const l of lines) g.lineBetween(l[0].x, l[0].y, l[1].x, l[1].y);
                });
            } else if (j.kind === 'canister') {
                const w = r * 1.05;
                const h = r * 0.55;
                const pts = [];
                // Capsule outline: two half-circles joined by straight sides
                for (let i = 0; i <= 8; i++) {
                    const a = -Math.PI / 2 + (i / 8) * Math.PI;
                    pts.push([w - h + Math.cos(a) * h, Math.sin(a) * h]);
                }
                for (let i = 0; i <= 8; i++) {
                    const a = Math.PI / 2 + (i / 8) * Math.PI;
                    pts.push([-w + h + Math.cos(a) * h, Math.sin(a) * h]);
                }
                const p = rotPts(pts, j.x, j.y, j.rot);
                const bands = [
                    rotPts([[-w * 0.3, -h], [-w * 0.3, h]], j.x, j.y, j.rot),
                    rotPts([[w * 0.3, -h], [w * 0.3, h]], j.x, j.y, j.rot)
                ];
                this.stroke(g, lw, c, 1, () => {
                    g.strokePoints(p, true);
                    for (const l of bands) g.lineBetween(l[0].x, l[0].y, l[1].x, l[1].y);
                });
            } else {
                // girder: long truss segment with zig-zag bracing
                const w = r * 1.25;
                const h = r * 0.32;
                const outer = rotPts([[-w, -h], [w, -h], [w, h], [-w, h]], j.x, j.y, j.rot);
                const zz = [];
                const segs = j.size === 2 ? 3 : 5;
                for (let i = 0; i <= segs; i++) {
                    zz.push([-w + (2 * w * i) / segs, i % 2 === 0 ? -h : h]);
                }
                const zp = rotPts(zz, j.x, j.y, j.rot);
                this.stroke(g, lw, c, 1, () => {
                    g.strokePoints(outer, true);
                    g.strokePoints(zp, false);
                });
            }
        }

        drawShip(g, time) {
            const s = this.ship;
            if (!s.alive) return;
            if (s.invuln > 0 && Math.floor(time / 110) % 2 === 0) return;

            const body = rotPts([[18, 0], [-12, -11], [-6, 0], [-12, 11]], s.x, s.y, s.a);
            g.fillStyle(0x111827, 0.9);
            g.fillPoints(body, true);
            this.stroke(g, 2.5, SHIP_TRIM, 1, () => g.strokePoints(body, true));
            g.lineStyle(2, SHIP_COLOR, 1);
            g.strokePoints(body, true);

            const cockpit = rotPts([[6, 0]], s.x, s.y, s.a)[0];
            g.fillStyle(SHIP_TRIM, 1);
            g.fillCircle(cockpit.x, cockpit.y, 2.6);

            if (s.thrusting) {
                const len = rand(10, 18);
                const flame = rotPts([[-8, -5], [-8 - len, 0], [-8, 5]], s.x, s.y, s.a);
                this.stroke(g, 2, FLAME, 1, () => g.strokePoints(flame, false));
            }

            if (this.power.shield > 0) {
                const warn = this.power.shield < 2000 && Math.floor(time / 150) % 2 === 0;
                if (!warn) {
                    this.stroke(g, 2, POWER_TYPES.shield.color, 0.85, () => g.strokeCircle(s.x, s.y, SHIP_R + 9));
                }
            }
        }

        drawSatellite(g) {
            const sat = this.satellite;
            if (!sat) return;
            const bodyPts = rotPts([[-8, -8], [8, -8], [8, 8], [-8, 8]], sat.x, sat.y, sat.rot);
            const wingL = rotPts([[-30, -6], [-12, -6], [-12, 6], [-30, 6]], sat.x, sat.y, sat.rot);
            const wingR = rotPts([[12, -6], [30, -6], [30, 6], [12, 6]], sat.x, sat.y, sat.rot);
            g.fillStyle(0x38bdf8, 0.25);
            g.fillPoints(wingL, true);
            g.fillPoints(wingR, true);
            this.stroke(g, 2, 0xfacc15, 1, () => {
                g.strokePoints(bodyPts, true);
                g.strokePoints(wingL, true);
                g.strokePoints(wingR, true);
            });
            if (Math.floor(sat.blink / 300) % 2 === 0) {
                g.fillStyle(0xff4d6d, 1);
                g.fillCircle(sat.x, sat.y, 3);
            }
        }

        drawDrone(g, time) {
            const d = this.drone;
            if (!d) return;
            const col = d.flash > 0 ? 0xffffff : ENEMY_BULLET;
            const spin = time / 300;
            this.stroke(g, 2.5, col, 1, () => {
                g.strokeEllipse(d.x, d.y, 44, 18);
                g.strokeCircle(d.x, d.y - 6, 8);
            });
            for (let i = 0; i < 3; i++) {
                const a = spin + (i / 3) * TAU;
                g.fillStyle(0xfacc15, 1);
                g.fillCircle(d.x + Math.cos(a) * 18, d.y + Math.sin(a) * 5, 2.2);
            }
            // HP pips
            for (let i = 0; i < d.hp; i++) {
                g.fillStyle(ENEMY_BULLET, 1);
                g.fillRect(d.x - 10 + i * 8, d.y - 22, 5, 3);
            }
        }

        drawPowerups(g) {
            for (const p of this.powerups) {
                if (p.life < 2500 && Math.floor(p.life / 160) % 2 === 0) continue;
                const col = POWER_TYPES[p.type].color;
                const pulse = noMotion() ? 0 : Math.sin(p.t / 180) * 2;
                g.fillStyle(col, 0.18);
                g.fillCircle(p.x, p.y, 14 + pulse);
                this.stroke(g, 2, col, 1, () => g.strokeCircle(p.x, p.y, 14 + pulse));
                g.lineStyle(2.5, 0xffffff, 1);
                if (p.type === 'shield') {
                    g.strokeCircle(p.x, p.y, 6);
                } else if (p.type === 'triple') {
                    g.lineBetween(p.x, p.y + 6, p.x, p.y - 7);
                    g.lineBetween(p.x, p.y + 6, p.x - 6, p.y - 5);
                    g.lineBetween(p.x, p.y + 6, p.x + 6, p.y - 5);
                } else {
                    g.strokePoints([{ x: p.x - 6, y: p.y + 1 }, { x: p.x - 1, y: p.y - 5 }, { x: p.x + 4, y: p.y + 1 }], false);
                    g.strokePoints([{ x: p.x - 4, y: p.y + 6 }, { x: p.x + 1, y: p.y }, { x: p.x + 6, y: p.y + 6 }], false);
                }
            }
        }

        drawStick(g) {
            if (touchState.stickId === null || !touchState.stickOrigin) return;
            const o = touchState.stickOrigin;
            const p = touchState.stickPos || o;
            let dx = p.x - o.x;
            let dy = p.y - o.y;
            const m = Math.hypot(dx, dy);
            if (m > 50) { dx *= 50 / m; dy *= 50 / m; }
            g.lineStyle(3, 0xffffff, 0.35);
            g.strokeCircle(o.x, o.y, 50);
            g.fillStyle(0xffffff, 0.35);
            g.fillCircle(o.x + dx, o.y + dy, 20);
        }

        draw(time) {
            const g = this.graphics;
            g.clear();

            for (const j of this.junk) this.drawJunk(g, j);
            this.drawSatellite(g);
            this.drawDrone(g, time);
            this.drawPowerups(g);

            g.fillStyle(0xffffff, 1);
            for (const b of this.bullets) g.fillCircle(b.x, b.y, 2.4);
            if (!SIMPLE_RENDER) {
                g.fillStyle(SHIP_TRIM, 0.3);
                for (const b of this.bullets) g.fillCircle(b.x, b.y, 5);
            }
            g.fillStyle(ENEMY_BULLET, 1);
            for (const b of this.enemyBullets) g.fillCircle(b.x, b.y, 3.5);

            for (const p of this.particles) {
                g.fillStyle(p.color, Math.max(0, p.life));
                g.fillCircle(p.x, p.y, p.size);
            }

            if (this.state === 'playing' || this.state === 'paused') this.drawShip(g, time);
            this.drawStick(g);

            // Active power-up timers
            const active = Object.keys(this.power).filter((k) => this.power[k] > 0);
            // Bottom centre, between the corner buttons.
            let x = Math.round(W / 2 - (active.length * 92 - 12) / 2);
            this.powerText.x = x;
            for (const k of active) {
                const frac = this.power[k] / POWER_TIME;
                g.fillStyle(0x000000, 0.4);
                g.fillRect(x, H - 14, 80, 6);
                g.fillStyle(POWER_TYPES[k].color, 1);
                g.fillRect(x, H - 14, 80 * frac, 6);
                x += 92;
            }
            this.powerText.setText(active.map((k) => POWER_TYPES[k].label).join('        '));
        }
    }

    // ── Overlay helpers ──
    function showOverlay(msg, sub, showBtn) {
        overlayMsg.textContent = msg;
        overlaySub.textContent = sub || '';
        overlayBtn.style.display = showBtn ? 'inline-block' : 'none';
        overlay.classList.remove('hidden');
    }

    function hideOverlay() {
        overlay.classList.add('hidden');
    }

    function updatePauseBtn() {
        if (!pauseBtn || !activeScene) return;
        const st = activeScene.state;
        pauseBtn.disabled = !(st === 'playing' || st === 'paused');
        pauseBtn.textContent = st === 'paused' ? '▶' : '❚❚';
        pauseBtn.setAttribute('aria-label', st === 'paused' ? 'Resume' : 'Pause');
    }

    if (TOUCH_DEVICE) document.body.classList.add('has-touch');
    measure();

    const sharp = crisp(Phaser, {
        type: Phaser.AUTO,
        parent: stageEl,
        width: W,
        height: H,
        backgroundColor: '#0b1026',
        antialias: true,
        render: { powerPreference: 'high-performance' },
        scene: [DebrisScene]
    });
    DebrisScene.prototype.renderK = sharp.k;
    const game = new Phaser.Game(sharp.config);
    if (window.hubStage) window.hubStage.onResize(() => withScene((s) => s.relayout()));

    function withScene(fn) {
        if (activeScene) fn(activeScene);
    }

    function isInteractiveTarget(target) {
        if (!target || !(target instanceof Element)) return false;
        return Boolean(
            target === overlayBtn ||
            target === pauseBtn ||
            target.closest('.how-to-play') ||
            target.closest('.back-link') ||
            target.closest('.touch-controls') ||
            target.closest('#debris-settings-panel') ||
            target.closest('#debris-settings-btn')
        );
    }

    // ── Keyboard ──
    const GAME_KEYS = new Set([' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
    document.addEventListener('keydown', function (e) {
        if (GAME_KEYS.has(e.key)) e.preventDefault();
        keys[e.key] = true;
        if (e.repeat) return;
        if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
            withScene((s) => s.togglePause());
            return;
        }
        if (e.key === ' ' || e.key === 'Enter') {
            withScene((s) => {
                if (s.state !== 'playing') s.start();
            });
        }
    });

    document.addEventListener('keyup', function (e) {
        keys[e.key] = false;
    });

    window.addEventListener('blur', function () {
        for (const k in keys) keys[k] = false;
        withScene((s) => s.pause());
    });

    document.addEventListener('visibilitychange', function () {
        if (document.hidden) withScene((s) => s.pause());
    });

    // ── Overlay / buttons ──
    overlay.addEventListener('click', function (e) {
        if (isInteractiveTarget(e.target)) return;
        withScene((s) => s.start());
    });

    overlayBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        withScene((s) => s.start());
    });

    if (pauseBtn) {
        pauseBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            playSound('click');
            withScene((s) => s.togglePause());
        });
    }

    // ── Touch: virtual stick on the left half, fire on the right half ──
    function toBoard(clientX, clientY) {
        const canvas = stageEl.querySelector('canvas');
        const rect = (canvas || stageEl).getBoundingClientRect();
        return {
            x: ((clientX - rect.left) / Math.max(rect.width, 1)) * W,
            y: ((clientY - rect.top) / Math.max(rect.height, 1)) * H
        };
    }

    stageEl.addEventListener('touchstart', function (e) {
        if (!activeScene || activeScene.state !== 'playing') return;
        e.preventDefault();
        for (const t of Array.from(e.changedTouches)) {
            const p = toBoard(t.clientX, t.clientY);
            if (p.x < W * 0.5 && touchState.stickId === null) {
                touchState.stickId = t.identifier;
                touchState.stickOrigin = p;
                touchState.stickPos = p;
            } else {
                touchState.fireIds.add(t.identifier);
            }
        }
    }, { passive: false });

    stageEl.addEventListener('touchmove', function (e) {
        if (touchState.stickId === null) return;
        e.preventDefault();
        for (const t of Array.from(e.changedTouches)) {
            if (t.identifier === touchState.stickId) touchState.stickPos = toBoard(t.clientX, t.clientY);
        }
    }, { passive: false });

    function endTouches(e) {
        for (const t of Array.from(e.changedTouches)) {
            if (t.identifier === touchState.stickId) {
                touchState.stickId = null;
                touchState.stickOrigin = null;
                touchState.stickPos = null;
            }
            touchState.fireIds.delete(t.identifier);
        }
    }

    stageEl.addEventListener('touchend', endTouches, { passive: true });
    stageEl.addEventListener('touchcancel', endTouches, { passive: true });

    // ── On-screen hold buttons (touch fallback) ──
    function bindHoldBtn(id, name) {
        const btn = document.getElementById(id);
        if (!btn) return;
        function press(e) {
            e.preventDefault();
            e.stopPropagation();
            heldButtons[name] = true;
            btn.classList.add('pressed');
            withScene((s) => {
                if (s.state === 'ready' || s.state === 'over') s.start();
            });
        }
        function release(e) {
            if (e) e.preventDefault();
            heldButtons[name] = false;
            btn.classList.remove('pressed');
        }
        btn.addEventListener('touchstart', press, { passive: false });
        btn.addEventListener('touchend', release, { passive: false });
        btn.addEventListener('touchcancel', release, { passive: false });
        btn.addEventListener('mousedown', press);
        btn.addEventListener('mouseup', release);
        btn.addEventListener('mouseleave', release);
    }

    bindHoldBtn('btn-left', 'left');
    bindHoldBtn('btn-right', 'right');
    bindHoldBtn('btn-thrust', 'thrust');
    bindHoldBtn('btn-fire', 'fire');

    // Wait for the scene, then sync the pause button.
    const syncTimer = setInterval(function () {
        if (activeScene) { updatePauseBtn(); clearInterval(syncTimer); }
    }, 50);

    window.__debrisPhaserGame = game;
})();
