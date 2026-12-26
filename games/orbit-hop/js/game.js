import Phaser from 'phaser';
import { crisp } from './crisp.js';
import { Astronaut } from './astro.js';

(() => {
    'use strict';

    const stageEl = document.getElementById('game-stage');
    const TOUCH_DEVICE = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

    const scoreEl = document.getElementById('score');
    const heightEl = document.getElementById('height');
    const bestEl = document.getElementById('best');
    const overlay = document.getElementById('overlay');
    const overlayMsg = document.getElementById('overlayMessage');
    const overlaySub = document.getElementById('overlaySubtext');
    const overlayBtn = document.getElementById('overlayBtn');

    // The climb is played on a W x H field; the space around it fills the window.
    const W = 480;
    const H = 720;

    const LS_BEST = 'orbit:best';
    const LS_BEST_HEIGHT = 'orbit:bestHeight';

    const PLAYER_R = 13;
    const HOP_SPEED = 610;
    const SPIN_CARRY = 0.35;
    const CAPTURE_RANGE = 44;
    const CAPTURE_PULL = 1500;
    const DUST_R = 7;
    const DUST_PICK = 20;
    const MAX_FLIGHT = 2.6;
    const CAMERA_ANCHOR = 0.66;
    const CAMERA_FOLLOW = 0.30;

    const HOP_POINTS = 10;
    const DUST_POINTS = 5;
    const TRAIL_BONUS = 25;

    const PLANET_COLORS = ['#f472b6', '#fbbf24', '#4ade80', '#60a5fa', '#a78bfa', '#fb923c', '#22d3ee', '#f87171'];
    const INK = 0x111111;
    const WHITE = 0xffffff;
    const SPACE = 0x1b1f4b;
    const DUST = 0xffe600;
    const VOID_EDGE = 0xd946ef;
    const VOID_FILL = 0x0b0620;

    function hexToInt(hex) {
        return Phaser.Display.Color.HexStringToColor(hex).color;
    }

    function shade(color, amt) {
        const c = Phaser.Display.Color.IntegerToColor(color);
        const f = (v) => Phaser.Math.Clamp(Math.round(v * amt), 0, 255);
        return Phaser.Display.Color.GetColor(f(c.red), f(c.green), f(c.blue));
    }

    function rand(lo, hi) { return lo + Math.random() * (hi - lo); }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    function lerp(a, b, t) { return a + (b - a) * t; }

    function lsGetNum(key) {
        try { return parseInt(localStorage.getItem(key), 10) || 0; } catch (_) { return 0; }
    }
    function lsSet(key, v) {
        try { localStorage.setItem(key, String(v)); } catch (_) {}
    }

    function playSound(name, arg) {
        if (window.orbitSound && window.orbitSound.play) window.orbitSound.play(name, arg);
    }

    function motionOff() {
        if (window._orbitNoMotion !== undefined) return !!window._orbitNoMotion;
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    if (TOUCH_DEVICE) document.body.classList.add('has-touch');

    // The window in game units, with the field at (x, y) inside it, clear of the
    // score row and buttons.
    function measure() {
        return window.hubStage
            ? window.hubStage.layout(W, H, { alignY: 1 })
            : { width: W, height: H, x: 0, y: 0 };
    }
    let view = measure();
    // The window's edges in field coordinates.
    const viewLeft = () => -view.x;
    const viewRight = () => view.width - view.x;
    const viewTop = () => -view.y;
    const viewBottom = () => view.height - view.y;

    let activeScene = null;

    class OrbitScene extends Phaser.Scene {
        constructor() {
            super('OrbitScene');
            this.best = lsGetNum(LS_BEST);
            this.bestHeight = lsGetNum(LS_BEST_HEIGHT);
        }

        create() {
            activeScene = this;
            this.g = this.add.graphics();
            // Star places are fractions of the window, so they cover any shape of it.
            this.stars = [];
            const starCount = Math.min(200, Math.round(80 * (view.width * view.height) / (W * H)));
            for (let i = 0; i < starCount; i++) {
                this.stars.push({
                    x: Math.random(),
                    y: Math.random(),
                    r: Math.random() < 0.15 ? 2 : 1.1,
                    f: Math.random() < 0.5 ? 0.15 : 0.35,
                    tw: Math.random() * Math.PI * 2
                });
            }
            this.floaters = [];
            this.clock = 0;
            this.resetGame();
            this.relayout();
            bestEl.textContent = this.best;
            showOverlay(TOUCH_DEVICE ? 'Tap to start' : 'Press SPACE or click to start', 'Hop from planet to planet. Don\'t drift into the void!', false);
        }

        /* ---------- setup ---------- */

        // The window changed: grow or shrink the world around the field.
        relayout() {
            view = measure();
            const k = this.renderK || 1;
            const size = this.scale.gameSize;
            if (size.width !== view.width * k || size.height !== view.height * k) {
                this.scale.resize(view.width * k, view.height * k);
            }
            this.scale.refresh();
            this.cameras.main.setScroll(-view.x, -view.y);
            this.ensurePlanets();
        }

        resetGame() {
            this.state = 'ready';
            this.score = 0;
            this.height = 0;
            this.dustStreak = 0;
            this.hopDust = 0;
            this.hopDustTotal = 0;
            this.planets = [];
            this.dust = [];
            this.comets = [];
            this.particles = [];
            this.floaters.forEach((f) => f.text.destroy());
            this.floaters = [];
            this.astro = new Astronaut();
            this.waveIn = 2.5;          // seconds until the next hello on the start screen
            this.wreck = null;          // the astronaut's last tumble after a game over
            this.shake = 0;
            this.cometTimer = 7;
            this.flightTime = 0;
            this.overAt = 0;

            const home = {
                idx: 0, x: W / 2, y: 0, r: 62, spin: 1.1, rot: 0,
                color: hexToInt(PLANET_COLORS[0]), ring: false, vx: 0, craters: this.makeCraters()
            };
            this.planets.push(home);
            this.camY = home.y - H * CAMERA_ANCHOR;
            this.voidY = this.camY + H + 60;
            this.voidActive = false;

            this.player = {
                planet: home,
                angle: -Math.PI / 2,
                x: 0, y: 0, vx: 0, vy: 0,
                facing: 1,
                tumble: 0,
                launchedFrom: null
            };
            this.placeOnPlanet();
            this.ensurePlanets();
            this.updateHud();
        }

        makeCraters() {
            const n = 3 + Math.floor(Math.random() * 2);
            const out = [];
            for (let i = 0; i < n; i++) {
                out.push({ a: (i / n) * Math.PI * 2 + rand(-0.4, 0.4), d: rand(0.3, 0.62), s: rand(0.12, 0.2) });
            }
            return out;
        }

        difficulty(idx) {
            return clamp(idx / 45, 0, 1);
        }

        makePlanet(prev) {
            const idx = prev.idx + 1;
            const d = this.difficulty(idx);
            const r = clamp(lerp(54, 30, d) + rand(-8, 8), 24, 62);
            const margin = r + 18;
            let x = 0;
            for (let tries = 0; tries < 6; tries++) {
                x = rand(margin, W - margin);
                if (Math.abs(x - prev.x) > 50) break;
            }
            let dy = rand(150, 200) + d * 45;
            const minDist = prev.r + r + 85;
            const dx = x - prev.x;
            if (Math.sqrt(dx * dx + dy * dy) < minDist) {
                dy = Math.sqrt(Math.max(minDist * minDist - dx * dx, 0)) + 4;
            }
            const y = prev.y - dy;
            let spin = lerp(1.15, 2.6, d) + rand(0, 0.45);
            if (idx >= 4 && Math.random() < 0.45) spin = -spin;
            let vx = 0;
            if (idx >= 14 && Math.random() < 0.25 + d * 0.2) vx = (Math.random() < 0.5 ? -1 : 1) * rand(25, 45 + d * 25);
            const planet = {
                idx, x, y, r, spin, rot: Math.random() * Math.PI * 2, vx,
                color: hexToInt(PLANET_COLORS[idx % PLANET_COLORS.length]),
                ring: Math.random() < 0.25,
                craters: this.makeCraters()
            };
            this.placeDust(prev, planet);
            return planet;
        }

        placeDust(a, b) {
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const nx = dx / dist;
            const ny = dy / dist;
            const start = a.r + 30;
            const end = dist - b.r - 26;
            if (end - start < 30) return;
            const count = end - start > 110 ? 4 : 3;
            const bend = rand(-14, 14);
            for (let i = 0; i < count; i++) {
                const t = count === 1 ? 0.5 : i / (count - 1);
                const along = lerp(start, end, t);
                const off = Math.sin(t * Math.PI) * bend;
                this.dust.push({
                    seg: b.idx,
                    x: a.x + nx * along - ny * off,
                    y: a.y + ny * along + nx * off,
                    taken: false,
                    ph: Math.random() * Math.PI * 2
                });
            }
        }

        ensurePlanets() {
            let last = this.planets[this.planets.length - 1];
            while (last.y > this.camY + viewTop() - H * 0.6) {
                last = this.makePlanet(last);
                this.planets.push(last);
            }
            const cutoff = this.camY + viewBottom() + 260;
            this.planets = this.planets.filter((p) => p.y - p.r < cutoff || p === this.player.planet);
            this.dust = this.dust.filter((d) => d.y < cutoff && !(d.taken && d.y > this.camY + viewBottom()));
        }

        placeOnPlanet() {
            const p = this.player.planet;
            const R = p.r + 1;
            this.player.x = p.x + Math.cos(this.player.angle) * R;
            this.player.y = p.y + Math.sin(this.player.angle) * R;
        }

        /* ---------- flow ---------- */

        action() {
            if (this.state === 'ready') {
                this.start();
                return;
            }
            if (this.state === 'paused') {
                this.resume();
                return;
            }
            if (this.state === 'over') {
                if (this.time.now - this.overAt > 600) this.restart();
                return;
            }
            if (this.state === 'playing') this.hop();
        }

        start() {
            this.state = 'playing';
            hideOverlay();
            playSound('click');
            if (window.orbitSound && window.orbitSound.startMusic) window.orbitSound.startMusic();
        }

        restart() {
            playSound('click');
            this.resetGame();
            this.start();
        }

        pause() {
            if (this.state !== 'playing') return;
            this.state = 'paused';
            showOverlay('Paused', TOUCH_DEVICE ? 'Tap to resume' : 'Press P, SPACE or click to resume', false);
        }

        resume() {
            if (this.state !== 'paused') return;
            this.state = 'playing';
            hideOverlay();
            if (window.orbitSound && window.orbitSound.startMusic) window.orbitSound.startMusic();
        }

        togglePause() {
            if (this.state === 'playing') this.pause();
            else if (this.state === 'paused') this.resume();
        }

        hop() {
            const pl = this.player;
            if (!pl.planet) return;
            const p = pl.planet;
            const ux = Math.cos(pl.angle);
            const uy = Math.sin(pl.angle);
            const tang = p.spin * p.r * SPIN_CARRY;
            pl.vx = ux * HOP_SPEED + -uy * tang + p.vx;
            pl.vy = uy * HOP_SPEED + ux * tang;
            pl.facing = p.spin >= 0 ? 1 : -1;
            pl.launchedFrom = p;
            pl.planet = null;
            pl.tumble = pl.angle + Math.PI / 2;
            this.flightTime = 0;
            this.hopDust = 0;
            this.hopDustTotal = this.dust.filter((d) => d.seg === p.idx + 1).length;
            this.voidActive = true;
            this.burst(pl.x, pl.y, p.color, 8, 120);
            if (!motionOff()) {
                // a puff from the jetpack
                for (let i = 0; i < 6; i++) {
                    this.particles.push({ x: pl.x + rand(-4, 4), y: pl.y + rand(-4, 4), vx: -ux * rand(90, 200) + rand(-40, 40), vy: -uy * rand(90, 200) + rand(-40, 40), life: 0.8, color: i % 2 ? 0xfb923c : 0xfde68a, size: rand(2.5, 5) });
                }
            }
            this.astro.play('jump', 'fly', 2.4);
            playSound('hop');
        }

        land(p) {
            const pl = this.player;
            pl.planet = p;
            pl.angle = Math.atan2(pl.y - p.y, pl.x - p.x);
            pl.vx = 0;
            pl.vy = 0;
            this.placeOnPlanet();
            this.burst(pl.x, pl.y, WHITE, 10, 150);
            this.astro.play('land', 'idle', 1.5);
            playSound('land');

            if (p.idx > this.height) {
                const climbed = p.idx - this.height;
                this.height = p.idx;
                this.score += HOP_POINTS * climbed;
                this.addFloater(p.x, p.y - p.r - 34, '+' + (HOP_POINTS * climbed), '#ffffff');
                if (this.hopDustTotal > 0 && this.hopDust >= this.hopDustTotal && climbed === 1) {
                    this.score += TRAIL_BONUS;
                    this.addFloater(p.x, p.y - p.r - 62, 'FULL TRAIL +' + TRAIL_BONUS, '#ffe600');
                    this.astro.play('land', 'wave', 2.4);       // well flown: a cheer
                    playSound('best');
                }
            }
            if (!motionOff()) this.shake = Math.max(this.shake, 3);
            this.updateHud();
        }

        gameOver(reason) {
            if (this.state !== 'playing') return;
            this.state = 'over';
            this.overAt = this.time.now;
            const pl = this.player;
            const sinking = reason === 'Swallowed by the void!';
            this.astro.play('hit', 'hit', 1.6);
            this.wreck = {
                t: 0,
                spin: sinking ? 1.6 : 7,
                vx: sinking ? (pl.vx || 0) * 0.1 : (pl.vx || 0) * 0.5 + rand(-60, 60),
                vy: sinking ? 34 : (pl.vy || 0) * 0.5 - 60,
                angle: pl.planet ? pl.angle : pl.tumble - Math.PI / 2
            };
            playSound('lose');
            if (!motionOff()) this.shake = 12;
            this.burst(this.player.x, this.player.y, WHITE, 18, 220);
            let isBest = false;
            if (this.score > this.best) {
                this.best = this.score;
                lsSet(LS_BEST, this.best);
                isBest = this.score > 0;
            }
            if (this.height > this.bestHeight) {
                this.bestHeight = this.height;
                lsSet(LS_BEST_HEIGHT, this.bestHeight);
            }
            this.updateHud();
            if (isBest) this.time.delayedCall(450, () => playSound('best'));
            const sub = 'Score ' + this.score + ' · Height ' + this.height +
                (isBest ? ' · NEW BEST!' : ' · Best height ' + this.bestHeight);
            this.time.delayedCall(350, () => {
                if (this.state === 'over') showOverlay(reason, sub, true);
            });
        }

        updateHud() {
            scoreEl.textContent = this.score;
            heightEl.textContent = this.height;
            bestEl.textContent = Math.max(this.best, this.score);
        }

        /* ---------- effects ---------- */

        burst(x, y, color, n, speed) {
            if (motionOff()) n = Math.ceil(n / 3);
            for (let i = 0; i < n; i++) {
                const a = Math.random() * Math.PI * 2;
                const s = rand(0.3, 1) * speed;
                this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color, size: rand(1.5, 3.5) });
            }
            if (this.particles.length > 160) this.particles.splice(0, this.particles.length - 160);
        }

        addFloater(x, y, str, color) {
            const text = this.add.text(0, 0, str, {
                fontFamily: 'Bangers, Inter, sans-serif',
                fontSize: '24px',
                color,
                stroke: '#111111',
                strokeThickness: 5
            }).setOrigin(0.5);
            this.floaters.push({ x, y, life: 1, text });
        }

        /* ---------- update ---------- */

        update(time, delta) {
            const dt = Math.min(delta / 1000, 0.05);
            this.clock += dt;
            const running = this.state === 'playing';

            if (this.state !== 'paused') {
                for (const p of this.planets) {
                    p.rot += p.spin * dt;
                    if (p.vx && (running || this.state === 'ready')) {
                        p.x += p.vx * dt;
                        if (p.x < p.r + 12 || p.x > W - p.r - 12) {
                            p.vx = -p.vx;
                            p.x = clamp(p.x, p.r + 12, W - p.r - 12);
                        }
                    }
                }
                this.updateParticles(dt);
            }

            if (this.state !== 'paused') this.updateAstronaut(dt);

            if (running) this.updatePlaying(dt);
            else if (this.state === 'ready' || this.state === 'over') {
                if (this.player.planet && this.state === 'ready') {
                    this.player.angle += this.player.planet.spin * dt;
                    this.placeOnPlanet();
                }
            }

            if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 30);
            this.draw();
        }

        updateAstronaut(dt) {
            this.astro.update(dt);
            if (this.state === 'ready') {
                this.waveIn -= dt;
                if (this.waveIn <= 0) {
                    this.waveIn = 4.5;
                    this.astro.play('wave');
                }
            }
            const w = this.wreck;
            if (!w) return;
            w.t += dt;
            if (motionOff()) return;
            const pl = this.player;
            w.angle += w.spin * dt;
            pl.x += w.vx * dt;
            pl.y += w.vy * dt;
        }

        updatePlaying(dt) {
            const pl = this.player;

            if (pl.planet) {
                pl.angle += pl.planet.spin * dt;
                this.placeOnPlanet();
            } else {
                this.flightTime += dt;
                let nearest = null;
                for (const p of this.planets) {
                    if (p === pl.launchedFrom && this.flightTime < 0.4) continue;
                    const dx = p.x - pl.x;
                    const dy = p.y - pl.y;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    const surf = dist - p.r;
                    if (surf <= PLAYER_R * 0.6) { nearest = p; break; }
                    if (surf < CAPTURE_RANGE && p !== pl.launchedFrom) {
                        const pull = CAPTURE_PULL * (1 - surf / CAPTURE_RANGE);
                        pl.vx += (dx / dist) * pull * dt;
                        pl.vy += (dy / dist) * pull * dt;
                    }
                }
                if (nearest) {
                    this.land(nearest);
                } else {
                    pl.x += pl.vx * dt;
                    pl.y += pl.vy * dt;
                    pl.tumble += 6 * dt * pl.facing;
                    this.collectDust();
                    const sy = pl.y - this.camY;
                    // Lost once out of sight at the sides, or below the field.
                    if (pl.x < viewLeft() - PLAYER_R * 2 || pl.x > viewRight() + PLAYER_R * 2 || sy > H + 30 || this.flightTime > MAX_FLIGHT) {
                        this.gameOver('Lost in space!');
                        return;
                    }
                }
            }

            // camera: rest above the current planet, follow the player upward in flight
            let target = this.camY;
            if (pl.planet) target = Math.min(target, pl.planet.y - H * CAMERA_ANCHOR);
            else if (pl.y - this.camY < H * CAMERA_FOLLOW) target = pl.y - H * CAMERA_FOLLOW;
            this.camY += (target - this.camY) * Math.min(1, dt * (pl.planet ? 3.2 : 9));

            // rising void
            if (this.voidActive) {
                const speed = Math.min(16 + this.height * 1.4, 72);
                this.voidY -= speed * dt;
            }
            this.voidY = Math.min(this.voidY, this.camY + H + 40);
            if (pl.y + PLAYER_R * 0.5 > this.voidY) {
                this.gameOver('Swallowed by the void!');
                return;
            }

            this.updateComets(dt);
            this.ensurePlanets();
        }

        collectDust() {
            const pl = this.player;
            for (const d of this.dust) {
                if (d.taken) continue;
                const dx = d.x - pl.x;
                const dy = d.y - pl.y;
                if (dx * dx + dy * dy < DUST_PICK * DUST_PICK) {
                    d.taken = true;
                    this.hopDust++;
                    this.dustStreak++;
                    this.score += DUST_POINTS;
                    this.addFloater(d.x, d.y - 16, '+' + DUST_POINTS, '#ffe600');
                    this.burst(d.x, d.y, DUST, 6, 90);
                    playSound('dust', this.hopDust);
                    this.updateHud();
                }
            }
        }

        updateComets(dt) {
            if (this.height >= 6) {
                this.cometTimer -= dt;
                if (this.cometTimer <= 0) {
                    const d = this.difficulty(this.height);
                    this.cometTimer = rand(lerp(7, 3.2, d), lerp(10, 5.5, d));
                    const fromLeft = Math.random() < 0.5;
                    const y = this.player.y - rand(70, H * 0.45);
                    this.comets.push({
                        x: fromLeft ? viewLeft() - 40 : viewRight() + 40,
                        y,
                        vx: (fromLeft ? 1 : -1) * rand(330, 420 + d * 160),
                        vy: rand(-30, 30),
                        warn: 1.1,
                        trail: []
                    });
                }
            }
            const pl = this.player;
            for (const c of this.comets) {
                if (c.warn > 0) {
                    const before = c.warn;
                    c.warn -= dt;
                    if (before > 0.35 && c.warn <= 0.35) playSound('comet');
                    continue;
                }
                c.trail.push({ x: c.x, y: c.y });
                if (c.trail.length > 10) c.trail.shift();
                c.x += c.vx * dt;
                c.y += c.vy * dt;
                const dx = c.x - pl.x;
                const dy = c.y - (pl.y - 8);
                if (dx * dx + dy * dy < (PLAYER_R + 12) * (PLAYER_R + 12)) {
                    this.gameOver('Hit by a comet!');
                    return;
                }
            }
            this.comets = this.comets.filter((c) => c.warn > 0 || (c.x > viewLeft() - 80 && c.x < viewRight() + 80));
        }

        updateParticles(dt) {
            for (const p of this.particles) {
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.vx *= 0.94;
                p.vy *= 0.94;
                p.life -= dt * 1.6;
            }
            this.particles = this.particles.filter((p) => p.life > 0);
            for (const f of this.floaters) {
                f.y -= 40 * dt;
                f.life -= dt * 1.1;
            }
            this.floaters = this.floaters.filter((f) => {
                if (f.life <= 0) { f.text.destroy(); return false; }
                return true;
            });
        }

        /* ---------- drawing ---------- */

        draw() {
            const g = this.g;
            g.clear();
            let ox = 0, oy = 0;
            if (this.shake > 0) {
                ox = rand(-this.shake, this.shake);
                oy = rand(-this.shake, this.shake);
            }
            const cy = this.camY - oy;
            const cx = -ox;
            const still = motionOff();

            // starfield with parallax
            for (const s of this.stars) {
                const y = (((s.y * view.height - this.camY * s.f) % view.height) + view.height) % view.height;
                const a = still ? 0.7 : 0.45 + 0.35 * Math.sin(this.clock * 2 + s.tw);
                g.fillStyle(WHITE, a);
                g.fillCircle(viewLeft() + s.x * view.width, viewTop() + y, s.r);
            }

            // dust
            for (const d of this.dust) {
                if (d.taken) continue;
                const y = d.y - cy;
                if (y < viewTop() - 20 || y > viewBottom() + 20) continue;
                const pulse = still ? 1 : 1 + 0.18 * Math.sin(this.clock * 5 + d.ph);
                this.drawSpark(g, d.x - cx, y, DUST_R * pulse, still ? 0 : this.clock * 1.5 + d.ph);
            }

            // planets
            for (const p of this.planets) {
                const y = p.y - cy;
                if (y < viewTop() - p.r - 40 || y > viewBottom() + p.r + 40) continue;
                this.drawPlanet(g, p, p.x - cx, y);
            }

            // aim guide
            const pl = this.player;
            if (pl.planet && this.state !== 'over') {
                const ux = Math.cos(pl.angle);
                const uy = Math.sin(pl.angle);
                const dots = Math.round(lerp(7, 4, this.difficulty(this.height)));
                for (let i = 1; i <= dots; i++) {
                    const dist = 18 + i * 16;
                    g.fillStyle(WHITE, 0.55 * (1 - i / (dots + 1)));
                    g.fillCircle(pl.x - cx + ux * dist, pl.y - cy + uy * dist, 2.6);
                }
            }

            // comets
            for (const c of this.comets) {
                const y = c.y - cy;
                if (c.warn > 0) {
                    const blink = still || Math.floor(c.warn * 8) % 2 === 0;
                    if (blink) this.drawWarning(g, c.vx > 0 ? viewLeft() + 18 : viewRight() - 18, y);
                    continue;
                }
                for (let i = 0; i < c.trail.length; i++) {
                    const t = c.trail[i];
                    const k = (i + 1) / c.trail.length;
                    g.fillStyle(0xfb923c, 0.5 * k);
                    g.fillCircle(t.x - cx, t.y - cy, 3 + 7 * k);
                }
                g.fillStyle(0xfde68a, 1);
                g.fillCircle(c.x - cx, y, 11);
                g.lineStyle(3, INK, 1);
                g.strokeCircle(c.x - cx, y, 11);
            }

            // player (the last tumble stays on show for a moment after a game over)
            if (!(this.state === 'over' && this.wreck && this.wreck.t > 1.4)) {
                const angle = this.wreck && !still ? this.wreck.angle : pl.planet ? pl.angle : pl.tumble - Math.PI / 2;
                this.astro.draw(g, pl.x - cx, pl.y - cy, angle, pl.facing, still);
            }

            // particles
            for (const p of this.particles) {
                g.fillStyle(p.color, Math.max(p.life, 0));
                g.fillCircle(p.x - cx, p.y - cy, p.size);
            }

            // void
            this.drawVoid(g, this.voidY - cy, cx);

            for (const f of this.floaters) {
                f.text.setPosition(f.x - cx, f.y - cy);
                f.text.setAlpha(Math.max(0, Math.min(1, f.life * 1.5)));
            }
        }

        drawPlanet(g, p, x, y) {
            const r = p.r;
            if (p.ring) {
                g.lineStyle(7, INK, 1);
                g.strokeEllipse(x, y, r * 2.9, r * 0.75);
                g.lineStyle(3, shade(p.color, 1.25), 1);
                g.strokeEllipse(x, y, r * 2.9, r * 0.75);
            }
            g.fillStyle(p.color, 1);
            g.fillCircle(x, y, r);
            g.fillStyle(shade(p.color, 0.72), 1);
            g.fillCircle(x + r * 0.18, y + r * 0.18, r * 0.8);
            g.fillStyle(p.color, 1);
            g.fillCircle(x - r * 0.06, y - r * 0.06, r * 0.74);
            for (const c of p.craters) {
                const a = c.a + p.rot;
                g.fillStyle(shade(p.color, 0.6), 0.75);
                g.fillCircle(x + Math.cos(a) * r * c.d, y + Math.sin(a) * r * c.d, r * c.s);
            }
            g.fillStyle(WHITE, 0.35);
            g.fillCircle(x - r * 0.38, y - r * 0.38, r * 0.2);
            g.lineStyle(3, INK, 1);
            g.strokeCircle(x, y, r);
            // spin arrows on the rim
            const dir = p.spin >= 0 ? 1 : -1;
            for (let i = 0; i < 2; i++) {
                const a = p.rot + i * Math.PI;
                const ra = r + 7;
                const ax = x + Math.cos(a) * ra;
                const ay = y + Math.sin(a) * ra;
                const tx = -Math.sin(a) * dir;
                const ty = Math.cos(a) * dir;
                g.fillStyle(WHITE, 0.5);
                g.fillTriangle(
                    ax + tx * 6, ay + ty * 6,
                    ax - tx * 3 + Math.cos(a) * 4, ay - ty * 3 + Math.sin(a) * 4,
                    ax - tx * 3 - Math.cos(a) * 4, ay - ty * 3 - Math.sin(a) * 4
                );
            }
            if (p.ring) {
                // front half of the ring over the planet
                const front = [];
                for (let i = 0; i <= 16; i++) {
                    const a = (i / 16) * Math.PI;
                    front.push({ x: x + Math.cos(a) * r * 1.45, y: y + Math.sin(a) * r * 0.375 });
                }
                g.lineStyle(7, INK, 1);
                g.strokePoints(front, false);
                g.lineStyle(3, shade(p.color, 1.25), 1);
                g.strokePoints(front, false);
            }
        }

        drawSpark(g, x, y, s, rot) {
            const pts = [];
            for (let i = 0; i < 8; i++) {
                const a = rot + (i / 8) * Math.PI * 2;
                const rr = i % 2 === 0 ? s * 1.5 : s * 0.6;
                pts.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr });
            }
            g.fillStyle(DUST, 1);
            g.fillPoints(pts, true);
            g.lineStyle(2, INK, 1);
            g.strokePoints(pts, true);
        }

        drawWarning(g, x, y) {
            g.fillStyle(0xef4444, 1);
            g.fillTriangle(x, y - 14, x - 13, y + 10, x + 13, y + 10);
            g.lineStyle(3, INK, 1);
            g.strokeTriangle(x, y - 14, x - 13, y + 10, x + 13, y + 10);
            g.fillStyle(WHITE, 1);
            g.fillRect(x - 1.5, y - 6, 3, 9);
            g.fillRect(x - 1.5, y + 5, 3, 3);
        }

        drawVoid(g, top, cx) {
            // Only once it has risen into the field, not while it waits under the buttons.
            if (top > H + 10) return;
            const still = motionOff();
            const pts = [];
            const step = 16;
            const from = viewLeft() - step;
            const to = viewRight() + step;
            for (let x = from; x <= to + step; x += step) {
                const wave = still ? 0 : Math.sin(x * 0.04 + this.clock * 3) * 5 + Math.sin(x * 0.11 - this.clock * 2) * 3;
                pts.push({ x: x - cx, y: top + wave });
            }
            const bottom = viewBottom() + 20;
            const fill = pts.concat([{ x: pts[pts.length - 1].x, y: bottom }, { x: pts[0].x, y: bottom }]);
            g.fillStyle(VOID_FILL, 0.88);
            g.fillPoints(fill, true);
            g.lineStyle(4, VOID_EDGE, 1);
            g.strokePoints(pts, false);
            g.lineStyle(10, VOID_EDGE, 0.2);
            g.strokePoints(pts, false);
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

    const sharp = crisp(Phaser, {
        type: Phaser.AUTO,
        parent: stageEl,
        width: view.width,
        height: view.height,
        backgroundColor: '#1b1f4b',
        render: { powerPreference: 'high-performance' },
        scene: [OrbitScene]
    });
    OrbitScene.prototype.renderK = sharp.k;
    const game = new Phaser.Game(sharp.config);
    if (window.hubStage) window.hubStage.onResize(() => withScene((s) => s.relayout()));

    function withScene(fn) {
        if (activeScene) fn(activeScene);
    }

    function isInteractiveTarget(target) {
        if (!target || !(target instanceof Element)) return false;
        return Boolean(
            target === overlayBtn ||
            target.closest('.how-to-play') ||
            target.closest('.back-link') ||
            target.closest('.touch-controls') ||
            target.closest('#orbit-settings-panel') ||
            target.closest('#orbit-settings-btn')
        );
    }

    document.addEventListener('keydown', function (e) {
        if (e.repeat) {
            if (e.code === 'Space') e.preventDefault();
            return;
        }
        if (e.key === ' ' || e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
            e.preventDefault();
            withScene((s) => s.action());
        } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
            withScene((s) => s.togglePause());
        } else if (e.key === 'Enter') {
            withScene((s) => { if (s.state === 'over' || s.state === 'ready') s.action(); });
        }
    });

    function stageTap(e) {
        if (isInteractiveTarget(e.target)) return;
        if (e.type === 'touchstart') e.preventDefault();
        withScene((s) => s.action());
    }

    const wrapper = document.querySelector('.canvas-wrapper');
    wrapper.addEventListener('mousedown', function (e) {
        if (e.button !== 0) return;
        stageTap(e);
    });
    wrapper.addEventListener('touchstart', stageTap, { passive: false });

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

    function bindTouchBtn(id, fn) {
        const btn = document.getElementById(id);
        if (!btn) return;
        function press(e) {
            e.preventDefault();
            e.stopPropagation();
            btn.classList.add('pressed');
            fn();
        }
        function release() { btn.classList.remove('pressed'); }
        btn.addEventListener('touchstart', press, { passive: false });
        btn.addEventListener('touchend', release);
        btn.addEventListener('touchcancel', release);
        btn.addEventListener('mousedown', press);
        btn.addEventListener('mouseup', release);
        btn.addEventListener('mouseleave', release);
    }

    bindTouchBtn('btn-hop', () => withScene((s) => s.action()));
    bindTouchBtn('btn-pause', () => withScene((s) => s.togglePause()));

    document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
            withScene((s) => s.pause());
            if (window.orbitSound && window.orbitSound.stopMusic) window.orbitSound.stopMusic();
        }
    });

    window.__orbitPhaserGame = game;
})();
