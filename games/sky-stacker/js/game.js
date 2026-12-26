import Phaser from 'phaser';
import { crisp } from './crisp.js';

(() => {
    'use strict';

    const stageEl = document.getElementById('game-stage');
    const wrapperEl = document.querySelector('.canvas-wrapper');
    const TOUCH_DEVICE = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    const OS_REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const heightEl = document.getElementById('height');
    const comboEl = document.getElementById('combo');
    const bestEl = document.getElementById('best');
    const overlay = document.getElementById('overlay');
    const overlayMsg = document.getElementById('overlayMessage');
    const overlaySub = document.getElementById('overlaySubtext');
    const overlayBtn = document.getElementById('overlayBtn');

    // ── Board ──
    // The tower is played on a W x H field; the sky and ground around it fill the window.
    const W = 480;
    const H = 640;
    const BH = 26;                 // block height
    const START_W = 200;           // starting (and maximum) block width
    const GROUND_Y = H - 72;       // top of the pedestal the tower stands on
    const CAMERA_ANCHOR = 0.36;    // moving block sits this far down the screen

    // ── Feel ──
    const PERFECT_TOL = TOUCH_DEVICE ? 7 : 5;   // px either side counted as perfect
    const GROW_AFTER = 3;          // combo needed before perfect drops regrow width
    const GROW_PX = 12;
    const BASE_SPEED = TOUCH_DEVICE ? 170 : 190;  // px/s
    const SPEED_STEP = TOUCH_DEVICE ? 6 : 7;
    const MAX_SPEED = TOUCH_DEVICE ? 480 : 560;
    const SWING = W / 2 - 16;      // how far the block's centre swings from the middle
    const GRAVITY = 1500;
    const MAX_PARTICLES = TOUCH_DEVICE ? 60 : 140;

    const BEST_KEY = 'stack:best';
    const INK = 0x111111;
    const WHITE = 0xffffff;

    // Sky gradient stops by altitude (in blocks): day → sunset → dusk → space.
    const SKY_STOPS = [
        { at: 0, top: '#7cc8ff', bottom: '#e3f5ff' },
        { at: 18, top: '#ff8f7a', bottom: '#ffd89a' },
        { at: 36, top: '#3d2b72', bottom: '#c9679b' },
        { at: 56, top: '#070b24', bottom: '#232a66' }
    ].map((s) => ({ at: s.at, top: hexRgb(s.top), bottom: hexRgb(s.bottom) }));

    function hexRgb(hex) {
        const c = Phaser.Display.Color.HexStringToColor(hex);
        return [c.red, c.green, c.blue];
    }

    function mixRgb(a, b, t) {
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    }

    function rgbInt(c) {
        return (Math.round(c[0]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[2]);
    }

    function skyAt(alt) {
        for (let i = SKY_STOPS.length - 1; i >= 0; i--) {
            if (alt >= SKY_STOPS[i].at) {
                const a = SKY_STOPS[i];
                const b = SKY_STOPS[i + 1];
                if (!b) return { top: a.top, bottom: a.bottom };
                const t = (alt - a.at) / (b.at - a.at);
                const e = t * t * (3 - 2 * t);
                return { top: mixRgb(a.top, b.top, e), bottom: mixRgb(a.bottom, b.bottom, e) };
            }
        }
        return { top: SKY_STOPS[0].top, bottom: SKY_STOPS[0].bottom };
    }

    function blockColor(i) {
        const hue = ((8 + i * 9) % 360) / 360;
        return {
            main: Phaser.Display.Color.HSLToColor(hue, 0.78, 0.62).color,
            light: Phaser.Display.Color.HSLToColor(hue, 0.85, 0.78).color,
            dark: Phaser.Display.Color.HSLToColor(hue, 0.65, 0.45).color
        };
    }

    function noMotion() {
        return OS_REDUCED || Boolean(window._stackNoMotion);
    }

    function loadBest() {
        try { return parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (_) { return 0; }
    }

    function saveBest(v) {
        try { localStorage.setItem(BEST_KEY, String(v)); } catch (_) {}
    }

    function playSound(name, arg) {
        if (window.stackSound && window.stackSound.play) window.stackSound.play(name, arg);
    }

    // Small deterministic PRNG so clouds and stars stay put between games.
    function mulberry32(seed) {
        return function () {
            seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    if (TOUCH_DEVICE) document.body.classList.add('has-touch');

    function measure() {
        return window.hubStage
            ? window.hubStage.layout(W, H, { alignY: 1 })
            : { width: W, height: H, x: 0, y: 0 };
    }
    let view = measure();

    const rand = mulberry32(4242);
    // Star and cloud places are fractions of the window, so they cover any shape of it.
    const STARS = Array.from({ length: TOUCH_DEVICE ? 70 : 130 }, () => ({
        x: rand(), y: rand(), r: 0.6 + rand() * 1.4, tw: rand() * Math.PI * 2
    }));
    const CLOUD_ROWS = 26;
    const CLOUDS = Array.from({ length: CLOUD_ROWS * 3 }, (_, i) => ({
        x: rand(),
        wy: GROUND_Y - 60 - (i % CLOUD_ROWS) * 150 - rand() * 60 - Math.floor(i / CLOUD_ROWS) * 47,
        s: 0.6 + rand() * 0.7,
        drift: (rand() < 0.5 ? -1 : 1) * (6 + rand() * 10)
    }));

    let activeScene = null;

    class StackScene extends Phaser.Scene {
        constructor() {
            super('StackScene');
        }

        create() {
            activeScene = this;
            this.best = loadBest();
            this.bg = this.add.graphics().setScrollFactor(0);
            this.g = this.add.graphics();
            this.fx = this.add.graphics();
            this.resetGame();
            this.relayout();
            this.setOverlay(TOUCH_DEVICE ? 'Tap to start' : 'Press SPACE or click to start', 'Drop each block right on top of the tower.', false);
        }

        resetGame() {
            this.state = 'ready';
            this.blocks = [{ x: (W - START_W) / 2, w: START_W, y: GROUND_Y - BH, color: blockColor(0) }];
            this.cur = null;
            this.combo = 0;
            this.bestCombo = 0;
            this.debris = [];
            this.particles = [];
            this.flash = 0;
            this.overAt = 0;
            this.newBest = false;
            this.followY = 0;   // how far the camera has climbed (0 or negative)
            this.cameras.main.setScroll(-view.x, -view.y);
            this.updateHud();
        }

        // The window changed: grow or shrink the world around the field.
        relayout() {
            view = measure();
            const k = this.renderK || 1;
            const size = this.scale.gameSize;
            if (size.width !== view.width * k || size.height !== view.height * k) {
                this.scale.resize(view.width * k, view.height * k);
            }
            this.scale.refresh();
            this.cameras.main.setScroll(-view.x, this.followY - view.y);
        }

        get height() {
            return this.blocks.length - 1;
        }

        speed() {
            return Math.min(MAX_SPEED, BASE_SPEED + this.height * SPEED_STEP);
        }

        spawnBlock() {
            const top = this.blocks[this.blocks.length - 1];
            const idx = this.blocks.length;
            const fromLeft = idx % 2 === 1;
            const cx = W / 2 + (fromLeft ? -SWING : SWING);
            this.cur = {
                x: cx - top.w / 2,
                w: top.w,
                y: top.y - BH,
                dir: fromLeft ? 1 : -1,
                color: blockColor(idx)
            };
        }

        start() {
            this.state = 'playing';
            this.hideOverlay();
            playSound('start');
            this.spawnBlock();
        }

        restart() {
            playSound('click');
            this.resetGame();
            this.start();
        }

        drop() {
            const cur = this.cur;
            if (!cur) return;
            const top = this.blocks[this.blocks.length - 1];
            const delta = cur.x - top.x;
            const reduced = noMotion();

            if (Math.abs(delta) <= PERFECT_TOL) {
                cur.x = top.x;
                this.combo += 1;
                this.bestCombo = Math.max(this.bestCombo, this.combo);
                let grew = false;
                if (this.combo >= GROW_AFTER && cur.w < START_W) {
                    const nw = Math.min(START_W, cur.w + GROW_PX);
                    cur.x -= (nw - cur.w) / 2;
                    cur.w = nw;
                    grew = true;
                }
                playSound('perfect', this.combo);
                if (grew) playSound('grow');
                this.flash = 1;
                this.burst(cur.x + cur.w / 2, cur.y + BH / 2, cur.w, reduced ? 6 : 18, cur.color.light);
                this.popText(cur.x + cur.w / 2, cur.y - 8,
                    this.combo > 1 ? 'PERFECT x' + this.combo : 'PERFECT!', grew ? '#2b8a3e' : '#111111');
                this.place(cur);
                return;
            }

            const left = Math.max(cur.x, top.x);
            const right = Math.min(cur.x + cur.w, top.x + top.w);
            const overlap = right - left;

            if (overlap <= 0) {
                this.miss();
                return;
            }

            // Slice off the overhang and send it tumbling.
            const sliceX = delta < 0 ? cur.x : right;
            const sliceW = cur.w - overlap;
            this.debris.push({
                x: sliceX, y: cur.y, w: sliceW, h: BH,
                vx: (delta < 0 ? -1 : 1) * (40 + Math.random() * 60),
                vy: -60,
                rot: 0,
                vr: (delta < 0 ? -1 : 1) * (2 + Math.random() * 3),
                color: cur.color
            });
            cur.x = left;
            cur.w = overlap;
            this.combo = 0;
            playSound('slice');
            playSound('place');
            if (!reduced) this.cameras.main.shake(90, 0.004);
            this.place(cur);
        }

        place(block) {
            this.blocks.push({ x: block.x, w: block.w, y: block.y, color: block.color });
            this.cur = null;
            if (this.height > 0 && this.height % 10 === 0) {
                this.popText(W / 2, block.y - 40, this.height + ' HIGH!', '#c2410c', true);
            }
            this.updateHud();
            this.spawnBlock();
        }

        miss() {
            const cur = this.cur;
            this.debris.push({
                x: cur.x, y: cur.y, w: cur.w, h: BH,
                vx: cur.dir * 60, vy: 0, rot: 0, vr: cur.dir * 2.5, color: cur.color
            });
            this.cur = null;
            this.combo = 0;
            this.state = 'over';
            this.overAt = this.time.now;
            playSound('lose');
            if (!noMotion()) this.cameras.main.shake(220, 0.008);

            if (this.height > this.best) {
                this.best = this.height;
                this.newBest = true;
                saveBest(this.best);
            }
            this.updateHud();

            this.time.delayedCall(750, () => {
                if (this.state !== 'over') return;
                if (this.newBest && this.height > 0) playSound('best');
                const sub = 'Height ' + this.height + ' · Best ' + this.best +
                    (this.bestCombo > 1 ? ' · Top combo x' + this.bestCombo : '');
                this.setOverlay(this.newBest && this.height > 0 ? 'New record!' : 'Tower toppled!', sub, true);
            });
        }

        togglePause() {
            if (this.state === 'playing') {
                this.state = 'paused';
                this.setOverlay('Paused', TOUCH_DEVICE ? 'Tap to resume' : 'Press P, ESC, SPACE or click to resume', false);
            } else if (this.state === 'paused') {
                this.state = 'playing';
                this.hideOverlay();
            }
        }

        action() {
            if (this.state === 'ready') this.start();
            else if (this.state === 'playing') this.drop();
            else if (this.state === 'paused') this.togglePause();
            else if (this.state === 'over' && this.time.now - this.overAt > 900) this.restart();
        }

        // ── Overlay / HUD ──
        setOverlay(msg, sub, showBtn) {
            overlayMsg.textContent = msg;
            overlaySub.textContent = sub || '';
            overlayBtn.hidden = !showBtn;
            overlay.classList.remove('hidden');
        }

        hideOverlay() {
            overlay.classList.add('hidden');
        }

        updateHud() {
            heightEl.textContent = String(this.height);
            comboEl.textContent = this.combo > 1 ? 'x' + this.combo : '–';
            bestEl.textContent = String(Math.max(this.best, this.height));
        }

        // ── Effects ──
        burst(cx, cy, w, n, color) {
            for (let i = 0; i < n && this.particles.length < MAX_PARTICLES; i++) {
                const side = i % 2 === 0 ? -1 : 1;
                this.particles.push({
                    x: cx + side * (w / 2) * Math.random(),
                    y: cy - BH / 2,
                    vx: (Math.random() - 0.5) * 220,
                    vy: -80 - Math.random() * 180,
                    life: 1,
                    size: 2 + Math.random() * 3,
                    color: i % 3 === 0 ? WHITE : color
                });
            }
        }

        popText(x, y, text, color, big) {
            const t = this.add.text(x, y, text, {
                fontFamily: 'Bangers, Inter, sans-serif',
                fontSize: big ? '34px' : '24px',
                color,
                stroke: '#ffffff',
                strokeThickness: 5
            }).setOrigin(0.5, 1);
            this.tweens.add({
                targets: t,
                y: noMotion() ? y : y - 46,
                alpha: 0,
                delay: 250,
                duration: 700,
                ease: 'Cubic.easeIn',
                onComplete: () => t.destroy()
            });
        }

        // ── Simulation ──
        update(time, deltaMs) {
            const dt = Math.min(deltaMs / 1000, 0.05);

            if (this.state === 'playing' && this.cur) {
                const c = this.cur;
                const cx = c.x + c.w / 2 + c.dir * this.speed() * dt;
                const lo = W / 2 - SWING;
                const hi = W / 2 + SWING;
                if (cx > hi) { c.dir = -1; c.x = hi - c.w / 2; }
                else if (cx < lo) { c.dir = 1; c.x = lo - c.w / 2; }
                else c.x = cx - c.w / 2;
            }

            if (this.state !== 'paused') {
                for (const d of this.debris) {
                    d.vy += GRAVITY * dt;
                    d.x += d.vx * dt;
                    d.y += d.vy * dt;
                    d.rot += d.vr * dt;
                }
                const cam = this.cameras.main;
                this.debris = this.debris.filter((d) => d.y < cam.scrollY + view.height + 200);

                for (const p of this.particles) {
                    p.vy += 600 * dt;
                    p.x += p.vx * dt;
                    p.y += p.vy * dt;
                    p.life -= dt * 1.6;
                }
                this.particles = this.particles.filter((p) => p.life > 0);
                this.flash = Math.max(0, this.flash - dt * 4);

                const span = view.width + 200;
                for (const cl of CLOUDS) {
                    cl.x = (cl.x + (cl.drift * dt) / span + 1) % 1;
                }
            }

            // Camera follows the top of the tower.
            const topY = this.cur ? this.cur.y : this.blocks[this.blocks.length - 1].y - BH;
            const target = Math.min(0, topY - H * CAMERA_ANCHOR);
            const k = noMotion() ? 1 : Math.min(1, dt * 5);
            this.followY += (target - this.followY) * k;
            this.cameras.main.setScroll(-view.x, this.followY - view.y);

            this.draw(time);
        }

        // ── Rendering ──
        draw(time) {
            const cam = this.cameras.main;
            const alt = Math.max(0, -this.followY / BH);
            this.drawSky(alt, time, this.followY);

            const g = this.g;
            g.clear();
            this.drawGround(g);

            const viewTop = cam.scrollY - BH;
            const viewBottom = cam.scrollY + view.height + BH;
            const last = this.blocks.length - 1;
            for (let i = 0; i <= last; i++) {
                const b = this.blocks[i];
                if (b.y > viewBottom || b.y + BH < viewTop) continue;
                this.drawBlock(g, b.x, b.y, b.w, BH, b.color);
            }

            if (this.flash > 0) {
                const b = this.blocks[last];
                g.lineStyle(4, WHITE, this.flash);
                g.strokeRect(b.x - 3, b.y - 3, b.w + 6, BH + 6);
            }

            if (this.cur) {
                const c = this.cur;
                // Drop guide: faint outline of where the tower top is.
                const top = this.blocks[last];
                g.lineStyle(2, WHITE, 0.45);
                g.strokeRect(top.x, c.y, top.w, BH);
                this.drawBlock(g, c.x, c.y, c.w, BH, c.color);
            }

            const fx = this.fx;
            fx.clear();
            for (const d of this.debris) this.drawRotated(fx, d);
            for (const p of this.particles) {
                fx.fillStyle(p.color, Math.max(0, p.life));
                fx.fillCircle(p.x, p.y, p.size);
            }
        }

        drawSky(alt, time, scrollY) {
            const bg = this.bg;
            bg.clear();
            const sky = skyAt(alt);
            const bands = 32;
            const bandH = view.height / bands;
            for (let i = 0; i < bands; i++) {
                bg.fillStyle(rgbInt(mixRgb(sky.top, sky.bottom, i / (bands - 1))), 1);
                bg.fillRect(0, Math.floor(i * bandH), view.width, Math.ceil(bandH) + 1);
            }

            // Stars fade in once you climb past the sunset.
            const starA = Phaser.Math.Clamp((alt - 30) / 20, 0, 1);
            if (starA > 0) {
                const still = noMotion();
                for (const s of STARS) {
                    const y = ((s.y * view.height - scrollY * 0.08) % view.height + view.height) % view.height;
                    const tw = still ? 0.8 : 0.55 + 0.45 * Math.sin(time / 600 + s.tw);
                    bg.fillStyle(WHITE, starA * tw);
                    bg.fillCircle(s.x * view.width, y, s.r);
                }
            }

            // Clouds drift in the lower sky with parallax.
            const cloudA = 1 - Phaser.Math.Clamp((alt - 26) / 14, 0, 1);
            if (cloudA > 0) {
                for (const cl of CLOUDS) {
                    const y = view.y + cl.wy - scrollY * 0.55;
                    if (y < -60 || y > view.height + 60) continue;
                    this.drawCloud(bg, cl.x * (view.width + 200) - 100, y, cl.s, 0.85 * cloudA);
                }
            }
        }

        drawCloud(g, x, y, s, a) {
            g.fillStyle(WHITE, a);
            g.fillEllipse(x, y, 90 * s, 34 * s);
            g.fillEllipse(x - 24 * s, y + 4 * s, 50 * s, 26 * s);
            g.fillEllipse(x + 22 * s, y - 8 * s, 56 * s, 34 * s);
        }

        drawGround(g) {
            const top = GROUND_Y;
            const left = -view.x - 20;
            const right = view.width - view.x + 20;
            g.fillStyle(0x6cc46a, 1);
            g.fillRect(left, top + 18, right - left, view.height);
            g.lineStyle(3, INK, 1);
            g.lineBetween(left, top + 18, right, top + 18);
            // Pedestal
            const pw = START_W + 60;
            const px = (W - pw) / 2;
            g.fillStyle(0x9aa3b5, 1);
            g.fillRect(px, top, pw, 22);
            g.fillStyle(WHITE, 0.25);
            g.fillRect(px, top, pw, 7);
            g.lineStyle(3, INK, 1);
            g.strokeRect(px, top, pw, 22);
        }

        drawBlock(g, x, y, w, h, color) {
            g.fillStyle(color.main, 1);
            g.fillRect(x, y, w, h);
            g.fillStyle(color.light, 1);
            g.fillRect(x, y, w, 6);
            g.fillStyle(color.dark, 1);
            g.fillRect(x, y + h - 5, w, 5);
            g.lineStyle(3, INK, 1);
            g.strokeRect(x, y, w, h);
        }

        drawRotated(g, d) {
            const cx = d.x + d.w / 2;
            const cy = d.y + d.h / 2;
            const cos = Math.cos(d.rot);
            const sin = Math.sin(d.rot);
            const hw = d.w / 2;
            const hh = d.h / 2;
            const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([px, py]) => ({
                x: cx + px * cos - py * sin,
                y: cy + px * sin + py * cos
            }));
            g.fillStyle(d.color.main, 1);
            g.fillPoints(pts, true);
            g.lineStyle(3, INK, 1);
            g.strokePoints(pts, true);
        }
    }

    const sharp = crisp(Phaser, {
        type: Phaser.AUTO,
        parent: stageEl,
        width: view.width,
        height: view.height,
        backgroundColor: '#e3f5ff',
        render: { powerPreference: 'high-performance' },
        scene: [StackScene]
    });
    StackScene.prototype.renderK = sharp.k;
    const game = new Phaser.Game(sharp.config);
    if (window.hubStage) window.hubStage.onResize(() => withScene((s) => s.relayout()));

    // ── Input ──
    function withScene(fn) {
        if (activeScene) fn(activeScene);
    }

    document.addEventListener('keydown', function (e) {
        if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
        const k = e.key;
        if (k === ' ' || k === 'Spacebar' || e.code === 'Space' || k === 'Enter') {
            // Let Enter/Space activate focused buttons and links normally.
            if (e.target instanceof Element && e.target.closest('button, a, summary') && e.target !== overlayBtn) return;
            e.preventDefault();
            if (e.repeat) return;
            withScene((s) => s.action());
        } else if (k === 'p' || k === 'P' || k === 'Escape') {
            withScene((s) => s.togglePause());
        }
    });

    wrapperEl.addEventListener('pointerdown', function (e) {
        if (e.target === overlayBtn) return;
        if (e.button !== undefined && e.button !== 0) return;
        e.preventDefault();
        withScene((s) => s.action());
    });

    overlayBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        withScene((s) => s.restart());
    });

    const btnDrop = document.getElementById('btn-drop');
    const btnPause = document.getElementById('btn-pause');

    function bindTap(btn, fn) {
        if (!btn) return;
        btn.addEventListener('pointerdown', function (e) {
            e.preventDefault();
            btn.classList.add('pressed');
            fn();
        });
        const release = () => btn.classList.remove('pressed');
        btn.addEventListener('pointerup', release);
        btn.addEventListener('pointercancel', release);
        btn.addEventListener('pointerleave', release);
    }

    bindTap(btnDrop, () => withScene((s) => s.action()));
    bindTap(btnPause, () => withScene((s) => {
        if (s.state === 'playing' || s.state === 'paused') s.togglePause();
    }));

    document.addEventListener('visibilitychange', function () {
        if (document.hidden) withScene((s) => { if (s.state === 'playing') s.togglePause(); });
    });

    window.__stackPhaserGame = game;
})();
