import Phaser from 'phaser';
import { ROWS, COLS, createState, play, findMoves, sandLeft } from './engine.js';
import { levelDef, goalStatus, allDone, starsFor } from './levels.js';
import { CELL, TEX, KIND_COLORS, FRAMES, bakeTextures, texKey, iconURL } from './art.js';

(() => {
    'use strict';

    const SIZE = 720;                 // internal canvas resolution (square, scaled to fit)
    const PAD = (SIZE - CELL * COLS) / 2;
    const RUSH_SECONDS = 60;
    const HINT_AFTER = 7000;
    const SCALE = CELL / TEX;         // textures are 2x, sprites show at 1x
    const FONT = "'Bangers', 'Inter', cursive";
    const ACCENT = 0xe879f9;
    const CHEERS = ['', '', 'Nice!', 'Great!', 'Super!', 'Tidal Wave!'];

    const LS = {
        LEVEL: 'tide:level',
        STARS: 'tide:stars',
        BEST_RUSH: 'tide:bestRush',
        BEST_RELAX: 'tide:bestRelax'
    };
    const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (_) { return d; } };
    const lsSet = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (_) { /* storage may be blocked */ } };

    const osReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const noMotion = () => osReduced.matches || !!window._tideNoMotion;
    const D = (ms) => (noMotion() ? Math.max(1, Math.round(ms * 0.12)) : ms);
    const sound = (name, arg) => { if (window.tideSound) window.tideSound.play(name, arg); };
    const fmt = (n) => Number(n).toLocaleString('en-US');
    // Best results also go to the hub's high-score board (Tide Rush first, as the headline).
    const report = (value, opts) => { if (window.HubScores) window.HubScores.report('tidepool-tumble', value, opts); };

    const cellX = (c) => PAD + c * CELL + CELL / 2;
    const cellY = (r) => PAD + r * CELL + CELL / 2;

    // ── DOM ──
    const $ = (id) => document.getElementById(id);
    const el = {
        stage: $('game-stage'),
        modeLabel: $('mode-label'),
        mode: $('mode'),
        score: $('score'),
        movesLabel: $('moves-label'),
        moves: $('moves'),
        bestLabel: $('best-label'),
        best: $('best'),
        goals: $('goals'),
        btnHint: $('btn-hint'),
        btnPause: $('btn-pause'),
        btnMusic: $('btn-music'),
        btnMute: $('btn-mute'),
        timeBar: $('time-bar'),
        timeFill: $('time-fill'),
        overlay: $('overlay'),
        oTitle: $('overlay-title'),
        oStars: $('overlay-stars'),
        oText: $('overlay-text'),
        oModes: $('overlay-modes'),
        oLevels: $('overlay-levels'),
        oActions: $('overlay-actions'),
        btnVoyage: $('btn-voyage'),
        btnRush: $('btn-rush'),
        btnRelax: $('btn-relax'),
        levelPick: $('level-pick'),
        levelPrev: $('btn-level-prev'),
        levelNext: $('btn-level-next'),
        btnPrimary: $('btn-primary'),
        btnSecondary: $('btn-secondary'),
        btnTertiary: $('btn-tertiary')
    };

    let scene = null;

    // ── Saved progress ──
    const progress = {
        unlocked: Math.max(1, parseInt(lsGet(LS.LEVEL, '1'), 10) || 1),
        stars: (() => { try { return JSON.parse(lsGet(LS.STARS, '{}')) || {}; } catch (_) { return {}; } })(),
        bestRush: parseInt(lsGet(LS.BEST_RUSH, '0'), 10) || 0,
        bestRelax: parseInt(lsGet(LS.BEST_RELAX, '0'), 10) || 0
    };
    let pickedLevel = progress.unlocked;

    const starText = (n) => '⭐'.repeat(n) + '☆'.repeat(3 - n);

    // ── Scene ──
    class TideScene extends Phaser.Scene {
        constructor() {
            super('tide');
            this.state = 'menu';      // menu | idle | busy | over
            this.paused = false;
            this.mode = 'relax';
            this.def = null;
            this.token = 0;           // bumped on every new run so old animations stop
            this.sprites = new Map();
            this.sandSprites = new Map();
            this.acts = new Map();    // creature sprites that are mid-routine or mid-blink
            this.fidgetIn = 600;
            this.sel = null;
            this.cursor = null;
            this.grab = false;
            this.drag = null;
            this.hintTimer = null;
            this.hintObjs = [];
            this.cheerText = null;
            this.stats = { score: 0, collected: [], sandLeft: 0, sandTotal: 0, movesMade: 0 };
            this.movesLeft = 0;
            this.timeLeft = RUSH_SECONDS;
            this.tickedAt = -1;
        }

        create() {
            scene = this;
            bakeTextures(this, KIND_COLORS.length, SIZE, PAD, ROWS, COLS);
            this.add.image(SIZE / 2, SIZE / 2, 'board').setDepth(0);

            this.ring = this.add.graphics().setDepth(8).setVisible(false);
            this.ring.lineStyle(6, ACCENT, 1).strokeRoundedRect(-CELL / 2 + 3, -CELL / 2 + 3, CELL - 6, CELL - 6, 16);
            this.ring.lineStyle(2.5, 0x111111, 1).strokeRoundedRect(-CELL / 2 + 1, -CELL / 2 + 1, CELL - 2, CELL - 2, 18);
            this.cursorRing = this.add.graphics().setDepth(8).setVisible(false);
            this.cursorRing.lineStyle(4, 0x111111, 0.9).strokeRoundedRect(-CELL / 2 + 4, -CELL / 2 + 4, CELL - 8, CELL - 8, 14);

            this.bubbles();

            this.input.on('pointerdown', (p) => this.onDown(p));
            this.input.on('pointermove', (p) => this.onMove(p));
            this.input.on('pointerup', () => { this.drag = null; });
            this.input.on('pointerupoutside', () => { this.drag = null; });

            // Something pretty behind the menu.
            this.E = createState({ kinds: 5 });
            this.buildBoard(false);
            showMenu();
        }

        // ── drifting ambient bubbles inside the board ──
        bubbles() {
            (this.bubbleSprites || []).forEach((b) => { this.tweens.killTweensOf(b); b.destroy(); });
            this.bubbleSprites = [];
            if (noMotion()) return;
            const top = PAD + 6, bottom = PAD + CELL * ROWS - 6;
            for (let i = 0; i < 7; i++) {
                const b = this.add.image(0, bottom, 'bubble')
                    .setDepth(2).setAlpha(0).setScale((0.12 + Math.random() * 0.2) * 0.9);
                this.bubbleSprites.push(b);
                const rise = () => {
                    const dur = 9000 + Math.random() * 7000;
                    const delay = Math.random() * 5000;
                    b.x = PAD + 16 + Math.random() * (CELL * COLS - 32);
                    b.y = bottom;
                    this.tweens.add({ targets: b, y: top, x: b.x + (Math.random() - 0.5) * 50, duration: dur, delay, onComplete: rise });
                    this.tweens.add({ targets: b, alpha: 0.5, duration: dur / 2, yoyo: true, delay });
                };
                rise();
            }
        }

        // ── promises over tweens / timers ──
        tween(cfg) {
            return new Promise((resolve) => {
                this.tweens.add({ ...cfg, duration: D(cfg.duration || 200), delay: cfg.delay ? D(cfg.delay) : 0, onComplete: () => resolve() });
            });
        }

        wait(ms) {
            return new Promise((resolve) => { this.time.delayedCall(D(ms), resolve); });
        }

        // ── board building ──
        clearBoard() {
            this.sprites.forEach((s) => { this.tweens.killTweensOf(s); s.destroy(); });
            this.sprites.clear();
            this.acts.clear();
            this.sandSprites.forEach((s) => s.destroy());
            this.sandSprites.clear();
            this.hintObjs.forEach((o) => o.destroy());
            this.hintObjs = [];
        }

        makeSprite(tile, r, c, y) {
            const img = this.add.image(cellX(c), y === undefined ? cellY(r) : y, texKey(tile.kind, tile.sp))
                .setScale(SCALE).setDepth(5);
            img.setData('kind', tile.sp ? -1 : tile.kind);     // specials have their own animation
            this.sprites.set(tile.id, img);
            if (tile.sp && !noMotion()) {
                if (tile.sp === 'whirl') {
                    this.tweens.add({ targets: img, angle: 360, duration: 3200, repeat: -1 });
                } else {
                    this.tweens.add({ targets: img, scale: SCALE * 1.07, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
                }
            }
            return img;
        }

        buildBoard(intro) {
            this.clearBoard();
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    const layers = this.E.sand[r][c];
                    if (layers > 0) {
                        const s = this.add.image(cellX(c), cellY(r), layers > 1 ? 'sand2' : 'sand1').setScale(SCALE).setDepth(1);
                        this.sandSprites.set(r * 100 + c, s);
                    }
                    const tile = this.E.grid[r][c];
                    if (!tile) continue;
                    if (intro && !noMotion()) {
                        const img = this.makeSprite(tile, r, c, cellY(r) - SIZE);
                        this.tweens.add({
                            targets: img, y: cellY(r), duration: 380 + r * 40, delay: c * 45 + (ROWS - r) * 25,
                            ease: 'Bounce.easeOut'
                        });
                    } else {
                        this.makeSprite(tile, r, c);
                    }
                }
            }
        }

        spriteAt(r, c) {
            const t = this.E.grid[r][c];
            return t ? this.sprites.get(t.id) : null;
        }

        // ── starting and ending a run ──
        startRun(mode, level) {
            this.token++;
            this.tweens.killAll();
            this.time.removeAllEvents();
            this.paused = false;
            this.time.paused = false;
            this.clearTexts();
            this.mode = mode;
            this.level = level || 1;
            this.def = mode === 'voyage' ? levelDef(this.level) : null;
            this.E = createState({
                kinds: this.def ? this.def.kinds : 5,
                sand: this.def ? this.def.sand : null
            });
            const total = sandLeft(this.E);
            this.stats = { score: 0, collected: new Array(this.E.kinds).fill(0), sandLeft: total, sandTotal: total, movesMade: 0 };
            this.movesLeft = this.def ? this.def.moves : 0;
            this.timeLeft = RUSH_SECONDS;
            this.sel = null; this.cursor = null; this.grab = false; this.drag = null;
            this.ring.setVisible(false); this.cursorRing.setVisible(false);
            this.bubbles();
            this.buildBoard(true);
            hideOverlay();
            buildGoals();
            updateHud();
            this.state = 'busy';
            const T = this.token;
            this.time.delayedCall(noMotion() ? 20 : 900, () => {
                if (T !== this.token) return;
                this.state = 'idle';
                this.armHint();
            });
        }

        clearTexts() {
            if (this.cheerText) { this.cheerText.destroy(); this.cheerText = null; }
        }

        // ── input ──
        cellAt(p) {
            const c = Math.floor((p.x - PAD) / CELL);
            const r = Math.floor((p.y - PAD) / CELL);
            return r >= 0 && c >= 0 && r < ROWS && c < COLS ? { r, c } : null;
        }

        canPlay() {
            return this.state === 'idle' && !this.paused;
        }

        onDown(p) {
            if (!this.canPlay()) return;
            const cell = this.cellAt(p);
            if (!cell) return;
            this.cursorRing.setVisible(false);
            this.grab = false;
            this.clearHint();
            const near = this.sel && Math.abs(this.sel.r - cell.r) + Math.abs(this.sel.c - cell.c) === 1;
            if (near) {
                const from = this.sel;
                this.deselect();
                this.attemptSwap(from, cell);
                return;
            }
            if (this.sel && this.sel.r === cell.r && this.sel.c === cell.c) {
                this.deselect();
                return;
            }
            this.select(cell);
            this.drag = { cell, x: p.x, y: p.y };
        }

        onMove(p) {
            if (!this.drag || !p.isDown || !this.canPlay()) return;
            const dx = p.x - this.drag.x, dy = p.y - this.drag.y;
            if (Math.abs(dx) < CELL * 0.38 && Math.abs(dy) < CELL * 0.38) return;
            const from = this.drag.cell;
            this.drag = null;
            const horizontal = Math.abs(dx) > Math.abs(dy);
            const to = { r: from.r + (horizontal ? 0 : Math.sign(dy)), c: from.c + (horizontal ? Math.sign(dx) : 0) };
            if (to.r < 0 || to.c < 0 || to.r >= ROWS || to.c >= COLS) return;
            this.deselect();
            this.attemptSwap(from, to);
        }

        select(cell) {
            this.sel = cell;
            sound('select');
            this.ring.setPosition(cellX(cell.c), cellY(cell.r)).setVisible(true).setScale(1);
            this.tweens.killTweensOf(this.ring);
            if (!noMotion()) this.tweens.add({ targets: this.ring, scale: 1.07, duration: 360, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
            const s = this.spriteAt(cell.r, cell.c);
            if (s && !noMotion()) this.tweens.add({ targets: s, angle: { from: -6, to: 6 }, duration: 160, yoyo: true, repeat: 1, onComplete: () => { s.angle = this.E.grid[cell.r][cell.c] && this.E.grid[cell.r][cell.c].sp === 'whirl' ? s.angle : 0; } });
        }

        deselect() {
            this.sel = null;
            this.tweens.killTweensOf(this.ring);
            this.ring.setVisible(false);
        }

        // keyboard
        moveCursor(dr, dc) {
            if (!this.canPlay()) return;
            this.clearHint();
            if (!this.cursor) this.cursor = { r: Math.floor(ROWS / 2), c: Math.floor(COLS / 2) };
            else if (this.grab) {
                const to = { r: this.cursor.r + dr, c: this.cursor.c + dc };
                if (to.r >= 0 && to.c >= 0 && to.r < ROWS && to.c < COLS) {
                    const from = this.cursor;
                    this.grab = false;
                    this.deselect();
                    this.attemptSwap(from, to);
                    this.cursor = to;
                    this.cursorRing.setVisible(false);
                    return;
                }
            } else {
                this.cursor = {
                    r: Phaser.Math.Clamp(this.cursor.r + dr, 0, ROWS - 1),
                    c: Phaser.Math.Clamp(this.cursor.c + dc, 0, COLS - 1)
                };
            }
            this.cursorRing.setPosition(cellX(this.cursor.c), cellY(this.cursor.r)).setVisible(true);
        }

        toggleGrab() {
            if (!this.canPlay()) return;
            if (!this.cursor) { this.moveCursor(0, 0); return; }
            this.grab = !this.grab;
            if (this.grab) this.select(this.cursor); else this.deselect();
        }

        // ── hints ──
        armHint() {
            this.clearHint();
            if (this.state !== 'idle') return;
            this.hintTimer = this.time.delayedCall(HINT_AFTER, () => this.showHint());
        }

        clearHint() {
            if (this.hintTimer) { this.hintTimer.remove(false); this.hintTimer = null; }
            this.hintObjs.forEach((o) => { this.tweens.killTweensOf(o); if (o.setScale && o.texture) o.setScale(SCALE); else o.destroy(); });
            this.hintObjs = [];
        }

        // A legal move to suggest; specials are favoured because they are more fun.
        pickHint() {
            const moves = findMoves(this.E);
            if (!moves.length) return null;
            const special = moves.filter(([a, b]) => this.E.grid[a.r][a.c].sp || this.E.grid[b.r][b.c].sp);
            const pool = special.length && Math.random() < 0.6 ? special : moves;
            return pool[Math.floor(Math.random() * pool.length)];
        }

        showHint(user) {
            if (!this.canPlay()) return;
            const pick = this.pickHint();
            if (!pick) return;
            const [a, b] = pick;
            sound('hint');
            [a, b].forEach((p) => {
                const s = this.spriteAt(p.r, p.c);
                if (!s) return;
                this.hintObjs.push(s);
                if (!noMotion()) this.tweens.add({ targets: s, scale: SCALE * 1.2, duration: 260, yoyo: true, repeat: user ? 5 : 3, ease: 'Sine.easeInOut', onComplete: () => { s.setScale(SCALE); } });
            });
            const g = this.add.graphics().setDepth(7);
            g.lineStyle(5, ACCENT, 0.9);
            [a, b].forEach((p) => g.strokeRoundedRect(cellX(p.c) - CELL / 2 + 4, cellY(p.r) - CELL / 2 + 4, CELL - 8, CELL - 8, 14));
            this.hintObjs.push(g);
            this.tweens.add({ targets: g, alpha: { from: 1, to: 0.25 }, duration: 400, yoyo: true, repeat: -1 });
            if (!user) this.hintTimer = this.time.delayedCall(HINT_AFTER, () => { this.clearHint(); this.showHint(); });
        }

        // ── one move ──
        async attemptSwap(a, b) {
            if (!this.canPlay()) return;
            const T = this.token;
            this.state = 'busy';
            this.clearHint();
            const sa = this.spriteAt(a.r, a.c);
            const sb = this.spriteAt(b.r, b.c);
            const res = play(this.E, a, b);
            sound('swap');
            const moveTo = (s, cell, dur) => this.tween({ targets: s, x: cellX(cell.c), y: cellY(cell.r), duration: dur, ease: 'Sine.easeInOut' });
            await Promise.all([moveTo(sa, b, 150), moveTo(sb, a, 150)]);
            if (T !== this.token) return;

            if (!res.valid) {
                sound('invalid');
                await Promise.all([moveTo(sa, a, 150), moveTo(sb, b, 150)]);
                if (T !== this.token) return;
                if (!noMotion()) {
                    await Promise.all([sa, sb].map((s) => this.tween({ targets: s, angle: { from: -8, to: 8 }, duration: 70, yoyo: true, repeat: 1 })));
                    sa.angle = 0; sb.angle = 0;
                    if (T !== this.token) return;
                }
                this.state = 'idle';
                this.armHint();
                return;
            }

            this.stats.movesMade++;
            if (this.mode === 'voyage') this.movesLeft--;
            updateHud();
            for (const step of res.steps) {
                if (step.type === 'clear') await this.animateClear(step, T);
                else await this.animateShuffle(step, T);
                if (T !== this.token) return;
            }
            await this.afterMove(res, T);
        }

        floatText(x, y, str, color, size, rise) {
            const t = this.add.text(x, y, str, { fontFamily: FONT, fontSize: size + 'px', color: color || '#fff' })
                .setOrigin(0.5).setDepth(20).setStroke('#111111', Math.round(size / 5));
            this.tweens.add({
                targets: t, y: y - (rise || 50), alpha: { from: 1, to: 0 }, scale: { from: 0.7, to: 1.15 },
                duration: D(900), ease: 'Cubic.easeOut', onComplete: () => t.destroy()
            });
            return t;
        }

        cheer(chain) {
            if (chain < 2) return;
            const word = CHEERS[Math.min(chain, CHEERS.length - 1)];
            this.clearTexts();
            const t = this.add.text(SIZE / 2, SIZE / 2, word, { fontFamily: FONT, fontSize: (62 + chain * 5) + 'px', color: '#ffe600' })
                .setOrigin(0.5).setDepth(25).setStroke('#111111', 12);
            this.cheerText = t;
            this.tweens.add({ targets: t, scale: { from: 0.4, to: 1.1 }, duration: D(260), ease: 'Back.easeOut' });
            this.tweens.add({
                targets: t, alpha: 0, y: SIZE / 2 - 70, delay: D(520), duration: D(380),
                onComplete: () => { t.destroy(); if (this.cheerText === t) this.cheerText = null; }
            });
        }

        particles(x, y, color, count, spread) {
            if (noMotion()) return;
            for (let i = 0; i < count; i++) {
                const a = Math.random() * Math.PI * 2;
                const dist = (spread || 52) * (0.5 + Math.random() * 0.7);
                const p = this.add.image(x, y, 'spark').setTint(color).setDepth(12)
                    .setScale((6 + Math.random() * 8) / 32).setAlpha(0.95);
                this.tweens.add({
                    targets: p, x: x + Math.cos(a) * dist, y: y + Math.sin(a) * dist - 10,
                    alpha: 0, scale: 0, duration: 380 + Math.random() * 260, ease: 'Cubic.easeOut',
                    onComplete: () => p.destroy()
                });
            }
        }

        blastFx(b) {
            const W = CELL * COLS;
            if (b.type === 'row' || b.type === 'col') {
                const wide = b.wide ? 3 : 1;
                const g = this.add.rectangle(
                    b.type === 'row' ? PAD + W / 2 : cellX(b.c),
                    b.type === 'row' ? cellY(b.r) : PAD + W / 2,
                    b.type === 'row' ? W : CELL * wide,
                    b.type === 'row' ? CELL * wide : W,
                    0xffffff, 0.85
                ).setDepth(11).setStrokeStyle(4, ACCENT, 1);
                if (b.type === 'row') g.scaleX = 0.05; else g.scaleY = 0.05;
                sound('line');
                return this.tween({
                    targets: g, scaleX: 1, scaleY: 1, alpha: 0, duration: 380, ease: 'Cubic.easeOut',
                    onComplete: () => g.destroy()
                });
            }
            if (b.type === 'bomb') {
                const r = (b.radius || 1) * CELL + CELL * 0.5;
                const g = this.add.circle(cellX(b.c), cellY(b.r), CELL * 0.4, 0xfff7ae, 0.85).setDepth(11).setStrokeStyle(6, 0x7c3aed, 1);
                sound('bomb');
                this.shake(0.007);
                this.particles(cellX(b.c), cellY(b.r), 0xa78bfa, 14, r);
                return this.tween({
                    targets: g, scale: r / (CELL * 0.4), alpha: 0, duration: 420, ease: 'Cubic.easeOut',
                    onComplete: () => g.destroy()
                });
            }
            if (b.type === 'whirl') {
                const g = this.add.graphics().setDepth(11);
                g.lineStyle(5, 0xffffff, 0.9);
                (b.targets || []).forEach(([r, c]) => g.lineBetween(cellX(b.c), cellY(b.r), cellX(c), cellY(r)));
                const ring = this.add.circle(cellX(b.c), cellY(b.r), CELL * 0.5, 0x7dd3fc, 0.7).setDepth(11).setStrokeStyle(6, 0x0284c7, 1);
                sound('whirl');
                this.shake(0.006);
                this.tweens.add({ targets: ring, scale: 2.4, alpha: 0, duration: D(500), onComplete: () => ring.destroy() });
                return this.tween({ targets: g, alpha: 0, duration: 480, ease: 'Cubic.easeIn', onComplete: () => g.destroy() });
            }
            // wipe
            const flash = this.add.rectangle(PAD + W / 2, PAD + W / 2, W, W, 0xffffff, 0.95).setDepth(11);
            sound('whirl'); sound('bomb');
            this.shake(0.012);
            return this.tween({ targets: flash, alpha: 0, duration: 700, onComplete: () => flash.destroy() });
        }

        shake(amount) {
            if (!noMotion()) this.cameras.main.shake(180, amount);
        }

        popSprite(info, big) {
            const s = this.sprites.get(info.id);
            if (!s) return Promise.resolve();
            this.sprites.delete(info.id);
            this.tweens.killTweensOf(s);
            this.acts.delete(s);
            const kind = s.getData('kind');
            if (kind >= 0) s.setTexture('c' + kind + '-happy');
            this.particles(s.x, s.y, KIND_COLORS[info.kind] !== undefined ? KIND_COLORS[info.kind] : 0xbae6fd, big ? 2 : 6, 46);
            return new Promise((resolve) => {
                this.tweens.add({
                    targets: s, scale: SCALE * 1.28, duration: D(150), ease: 'Quad.easeOut',
                    onComplete: () => {
                        this.tweens.add({
                            targets: s, scale: 0, alpha: 0, duration: D(150), ease: 'Back.easeIn',
                            onComplete: () => { s.destroy(); resolve(); }
                        });
                    }
                });
            });
        }

        async animateClear(step, T) {
            const big = step.cleared.length > 16;
            const blasts = step.blasts.map((b) => this.blastFx(b));
            const sandLifts = step.sand.map((h) => this.liftSand(h));
            if (!step.blasts.length) sound('match', step.chain - 1);
            else sound('match', Math.min(step.chain + 1, 9));

            // progress counters move with the animation
            this.stats.score += step.score;
            step.cleared.forEach((x) => { if (x.kind >= 0) this.stats.collected[x.kind]++; });
            this.stats.sandLeft -= step.sand.length;
            updateHud();

            let cx = 0, cy = 0;
            step.cleared.forEach((x) => { cx += cellX(x.c); cy += cellY(x.r); });
            cx /= step.cleared.length; cy /= step.cleared.length;
            this.floatText(cx, cy, '+' + fmt(step.score), '#ffffff', 40 + Math.min(step.chain, 5) * 4);
            this.cheer(step.chain);

            await Promise.all([...step.cleared.map((x) => this.popSprite(x, big)), ...blasts, ...sandLifts]);
            if (T !== this.token) return;

            // new specials
            if (step.created.length) {
                sound('special');
                step.created.forEach((x) => {
                    const s = this.makeSprite(x, x.r, x.c);
                    s.setScale(0);
                    this.particles(cellX(x.c), cellY(x.r), 0xffe600, 10, 56);
                    this.tweens.add({ targets: s, scale: SCALE, duration: D(260), ease: 'Back.easeOut' });
                });
                if (this.mode === 'rush') {
                    this.timeLeft = Math.min(99, this.timeLeft + 2 * step.created.length);
                    this.floatText(SIZE / 2, PAD + 14, '+' + (2 * step.created.length) + 's', '#7dd3fc', 44);
                }
                await this.wait(200);
                if (T !== this.token) return;
            }

            // gravity
            const drops = [];
            let longest = 0;
            step.falls.forEach((f) => {
                const s = this.sprites.get(f.id);
                if (!s) return;
                const dist = f.to - f.from;
                longest = Math.max(longest, dist);
                drops.push(this.tween({ targets: s, y: cellY(f.to), duration: 110 + dist * 55, ease: 'Sine.easeIn' }).then(() => this.squash(s)));
            });
            step.spawns.forEach((sp) => {
                const s = this.makeSprite(sp, sp.r, sp.c, cellY(sp.from));
                s.setAlpha(0);
                const dist = sp.r - sp.from;
                longest = Math.max(longest, dist);
                this.tweens.add({ targets: s, alpha: 1, duration: D(140) });
                drops.push(this.tween({ targets: s, y: cellY(sp.r), duration: 120 + dist * 55, ease: 'Sine.easeIn' }).then(() => this.squash(s)));
            });
            if (drops.length) sound('drop');
            await Promise.all(drops);
        }

        squash(s) {
            if (noMotion() || !s.active) return;
            this.tweens.add({ targets: s, scaleY: SCALE * 0.88, scaleX: SCALE * 1.08, duration: 70, yoyo: true, onComplete: () => { s.setScale(SCALE); } });
        }

        liftSand(h) {
            const key = h.r * 100 + h.c;
            const s = this.sandSprites.get(key);
            if (!s) return Promise.resolve();
            this.particles(cellX(h.c), cellY(h.r), 0xe9c46a, 6, 40);
            if (h.left > 0) {
                s.setTexture(h.left > 1 ? 'sand2' : 'sand1');
                return Promise.resolve();
            }
            this.sandSprites.delete(key);
            return this.tween({ targets: s, alpha: 0, scale: SCALE * 1.2, duration: 380, onComplete: () => s.destroy() });
        }

        async animateShuffle(step, T) {
            sound('shuffle');
            this.floatText(SIZE / 2, SIZE / 2, 'Shuffle!', '#7dd3fc', 70, 30);
            await this.wait(250);
            if (T !== this.token) return;
            if (step.moves.some((m) => m.isNew)) {
                this.sprites.forEach((s) => s.destroy());
                this.sprites.clear();
                step.moves.forEach((m) => { const s = this.makeSprite(m, m.r, m.c); s.setAlpha(0); this.tweens.add({ targets: s, alpha: 1, duration: D(300) }); });
                await this.wait(320);
                return;
            }
            await Promise.all(step.moves.map((m) => {
                const s = this.sprites.get(m.id);
                return s ? this.tween({ targets: s, x: cellX(m.c), y: cellY(m.r), duration: 520, ease: 'Cubic.easeInOut' }) : Promise.resolve();
            }));
        }

        async afterMove(res, T) {
            if (T !== this.token) return;
            updateHud();
            if (this.mode === 'voyage') {
                const status = goalStatus(this.def, this.stats);
                if (allDone(status)) { await this.levelComplete(T); return; }
                if (this.movesLeft <= 0) { this.levelFailed(status); return; }
            } else if (this.mode === 'relax') {
                if (this.stats.score > progress.bestRelax) { progress.bestRelax = this.stats.score; lsSet(LS.BEST_RELAX, progress.bestRelax); }
                report(this.stats.score, { variant: 'relax', label: 'Relax', order: 3 });
            }
            updateHud();
            this.state = 'idle';
            this.armHint();
        }

        async levelComplete(T) {
            this.state = 'over';
            const left = this.movesLeft;
            const stars = starsFor(this.def, left);
            const bonus = left * 100;
            this.stats.score += bonus;
            sound('win');
            // the whole reef joins in, rippling from the top left
            if (!noMotion()) this.sprites.forEach((s) => { if (s.getData('kind') >= 0) this.acts.set(s, { t: -(s.x + s.y) * 0.7, blink: false }); });
            for (let i = 0; i < 18; i++) {
                this.particles(PAD + Math.random() * CELL * COLS, PAD + Math.random() * CELL * COLS * 0.7, KIND_COLORS[i % KIND_COLORS.length], 5, 80);
            }
            updateHud();
            const prev = progress.stars[this.level] || 0;
            if (stars > prev) { progress.stars[this.level] = stars; lsSet(LS.STARS, JSON.stringify(progress.stars)); }
            if (this.level >= progress.unlocked) { progress.unlocked = this.level + 1; lsSet(LS.LEVEL, progress.unlocked); }
            pickedLevel = Math.min(this.level + 1, progress.unlocked);
            report(this.level, { variant: 'voyage', label: 'Voyage', unit: 'levels', order: 2 });
            await this.wait(700);
            if (T !== this.token) return;
            const lines = [`Score ${fmt(this.stats.score)}`];
            lines.push(left > 0 ? `${left} move${left === 1 ? '' : 's'} to spare (+${fmt(bonus)})` : 'Just in time!');
            const next = this.level + 1;
            showOverlay({
                title: `Level ${this.level} clear!`, stars, soft: true, text: lines.join('\n'),
                primary: { label: `Level ${next} ▶`, fn: () => this.startRun('voyage', next) },
                secondary: { label: 'Menu', fn: () => showMenu() },
                tertiary: { label: 'Replay', fn: () => this.startRun('voyage', this.level) }
            });
        }

        levelFailed(status) {
            this.state = 'over';
            sound('lose');
            const parts = status.filter((s) => !s.done).map((s) => {
                if (s.goal.type === 'score') return `Score ${fmt(s.cur)}/${fmt(s.target)}`;
                if (s.goal.type === 'sand') return `Sand cleared ${s.cur}/${s.target}`;
                return `${creatureName(s.goal.kind, true)} ${s.cur}/${s.target}`;
            });
            showOverlay({
                title: 'Out of moves', soft: true, text: parts.join('\n'),
                primary: { label: 'Try again', fn: () => this.startRun('voyage', this.level) },
                secondary: { label: 'Menu', fn: () => showMenu() }
            });
        }

        endRush() {
            this.state = 'over';
            this.timeLeft = 0;
            updateHud();
            sound('lose');
            const score = this.stats.score;
            const isBest = score > progress.bestRush;
            if (isBest) { progress.bestRush = score; lsSet(LS.BEST_RUSH, score); }
            report(score, { variant: 'rush', label: 'Tide Rush', order: 1 });
            updateHud();
            showOverlay({
                title: "Time's up!", soft: true,
                text: `Score ${fmt(score)}${isBest && score > 0 ? '\nNew best!' : `\nBest ${fmt(progress.bestRush)}`}`,
                primary: { label: 'Play again', fn: () => this.startRun('rush') },
                secondary: { label: 'Menu', fn: () => showMenu() }
            });
        }

        // ── pause ──
        pause() {
            if (this.paused || (this.state !== 'idle' && this.state !== 'busy')) return;
            this.paused = true;
            this.tweens.pauseAll();
            this.time.paused = true;
            showOverlay({
                title: 'Paused', text: 'Take a breath. The tide will wait.',
                primary: { label: 'Resume', fn: () => this.resume() },
                secondary: { label: 'Menu', fn: () => showMenu() },
                tertiary: { label: 'Restart', fn: () => this.startRun(this.mode, this.level) }
            });
        }

        resume() {
            if (!this.paused) return;
            this.paused = false;
            this.tweens.resumeAll();
            this.time.paused = false;
            hideOverlay();
        }

        // ── creatures fidget, blink and perk up when picked or hinted ──
        animateCreatures(delta) {
            if (this.paused) return;
            const dt = Math.min(delta, 60);
            if (!noMotion()) {
                this.fidgetIn -= dt;
                if (this.fidgetIn <= 0) {
                    this.fidgetIn = 90 + Math.random() * 220;
                    const free = [...this.sprites.values()].filter((s) => s.getData('kind') >= 0 && !this.acts.has(s));
                    if (free.length) this.acts.set(free[Math.floor(Math.random() * free.length)], { t: 0, blink: Math.random() < 0.55 });
                }
                const keen = this.hintObjs.filter((o) => o.active && o.getData('kind') >= 0);
                const picked = this.sel && this.spriteAt(this.sel.r, this.sel.c);
                if (picked && picked.getData('kind') >= 0) keen.push(picked);
                keen.forEach((s) => {
                    const act = this.acts.get(s);
                    if (!act || act.blink) this.acts.set(s, { t: 0, blink: false });
                });
            }
            this.acts.forEach((act, s) => {
                if (!s.active) { this.acts.delete(s); return; }
                act.t += dt;
                let key = 'c' + s.getData('kind');
                if (act.blink) {
                    if (act.t < 140) key += '-blink'; else this.acts.delete(s);
                } else if (act.t >= 0) {
                    const f = Math.floor(act.t / 105);
                    if (f >= FRAMES) this.acts.delete(s);
                    else if (f > 0) key += '-a' + f;
                }
                if (s.texture.key !== key) s.setTexture(key);
            });
        }

        // rush clock: only runs while the board is waiting for you
        update(time, delta) {
            this.animateCreatures(delta);
            if (this.mode !== 'rush' || this.state !== 'idle' || this.paused) return;
            this.timeLeft -= Math.min(delta, 100) / 1000;
            const whole = Math.ceil(this.timeLeft);
            if (whole !== this.tickedAt) {
                this.tickedAt = whole;
                if (whole <= 10 && whole > 0) sound('tick');
            }
            updateTimeBar();
            if (this.timeLeft <= 0) this.endRush();
        }
    }

    const creatureName = (kind, plural) => {
        const names = ['starfish', 'crabs', 'jellyfish', 'pufferfish', 'shells', 'fish'];
        const singular = ['starfish', 'crab', 'jellyfish', 'pufferfish', 'shell', 'fish'];
        return plural ? names[kind] : singular[kind];
    };

    // ── HUD ──
    let goalEls = [];

    function buildGoals() {
        el.goals.innerHTML = '';
        goalEls = [];
        if (!scene) return;
        if (scene.mode !== 'voyage') {
            const chip = document.createElement('div');
            chip.className = 'goal-chip goal-note';
            chip.textContent = scene.mode === 'rush'
                ? '⏱ The clock only runs while you think · specials add 2s'
                : '🧘 No goal, no limit. Just match.';
            el.goals.appendChild(chip);
            return;
        }
        scene.def.goals.forEach((g) => {
            const chip = document.createElement('div');
            chip.className = 'goal-chip';
            let icon;
            if (g.type === 'collect') {
                icon = document.createElement('img');
                icon.src = iconURL[g.kind];
                icon.alt = creatureName(g.kind, true);
            } else if (g.type === 'sand') {
                icon = document.createElement('img');
                icon.src = iconURL.sand;
                icon.alt = 'sand';
            } else {
                icon = document.createElement('span');
                icon.textContent = '🎯';
            }
            icon.className = 'goal-icon';
            const text = document.createElement('span');
            text.className = 'goal-text';
            chip.appendChild(icon);
            chip.appendChild(text);
            el.goals.appendChild(chip);
            goalEls.push({ chip, text, goal: g });
        });
    }

    function updateGoals() {
        if (!scene || scene.mode !== 'voyage' || !goalEls.length) return;
        const status = goalStatus(scene.def, scene.stats);
        status.forEach((s, i) => {
            const g = goalEls[i];
            if (!g) return;
            g.text.textContent = s.done ? '✓' : `${fmt(s.cur)}/${fmt(s.target)}`;
            g.chip.classList.toggle('done', s.done);
        });
    }

    function updateTimeBar() {
        if (!scene) return;
        const rush = scene.mode === 'rush' && scene.state !== 'menu';
        el.timeBar.classList.toggle('on', rush);
        if (!rush) return;
        const t = Math.max(0, scene.timeLeft);
        el.timeFill.style.transform = `scaleX(${Math.min(1, t / RUSH_SECONDS)})`;
        el.timeFill.classList.toggle('low', t <= 10);
        const secs = Math.ceil(t);
        el.moves.textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
        el.moves.classList.toggle('urgent', t <= 10);
    }

    function updateHud() {
        if (!scene) return;
        const mode = scene.mode;
        el.score.textContent = fmt(scene.stats.score);
        if (mode === 'voyage') {
            el.modeLabel.textContent = 'Level';
            el.mode.textContent = String(scene.level);
            el.movesLabel.textContent = 'Moves';
            el.moves.textContent = String(scene.movesLeft);
            el.moves.classList.toggle('urgent', scene.movesLeft <= 3 && scene.state !== 'menu');
            el.bestLabel.textContent = 'Reached';
            el.best.textContent = String(progress.unlocked);
        } else if (mode === 'rush') {
            el.modeLabel.textContent = 'Mode';
            el.mode.textContent = 'Rush';
            el.movesLabel.textContent = 'Time';
            el.bestLabel.textContent = 'Best';
            el.best.textContent = fmt(Math.max(progress.bestRush, 0));
            updateTimeBar();
        } else {
            el.modeLabel.textContent = 'Mode';
            el.mode.textContent = 'Relax';
            el.movesLabel.textContent = 'Moves';
            el.moves.textContent = String(scene.stats.movesMade);
            el.moves.classList.remove('urgent');
            el.bestLabel.textContent = 'Best';
            el.best.textContent = fmt(progress.bestRelax);
        }
        updateTimeBar();
        updateGoals();
    }

    // ── Overlay ──
    let overlayPrimary = null;
    let overlaySecondary = null;
    let overlayTertiary = null;

    function showOverlay(o) {
        el.oTitle.textContent = o.title || '';
        el.oText.textContent = o.text || '';
        el.oStars.innerHTML = '';
        if (o.stars) {
            for (let i = 0; i < 3; i++) {
                const s = document.createElement('span');
                s.textContent = '⭐';
                if (i >= o.stars) s.className = 'star-off';
                el.oStars.appendChild(s);
            }
        }
        el.oModes.hidden = !o.modes;
        el.oLevels.hidden = !o.modes;
        el.oActions.hidden = !!o.modes;
        overlayPrimary = o.primary ? o.primary.fn : null;
        overlaySecondary = o.secondary ? o.secondary.fn : null;
        overlayTertiary = o.tertiary ? o.tertiary.fn : null;
        if (o.primary) el.btnPrimary.textContent = o.primary.label;
        el.btnSecondary.hidden = !o.secondary;
        if (o.secondary) el.btnSecondary.textContent = o.secondary.label;
        el.btnTertiary.hidden = !o.tertiary;
        if (o.tertiary) el.btnTertiary.textContent = o.tertiary.label;
        el.overlay.classList.toggle('soft', !!o.soft);
        el.overlay.classList.add('active');
    }

    function hideOverlay() {
        el.overlay.classList.remove('active');
        overlayPrimary = null;
        overlaySecondary = null;
        overlayTertiary = null;
    }

    function updateLevelPick() {
        const s = progress.stars[pickedLevel] || 0;
        el.levelPick.textContent = `Level ${pickedLevel}` + (s ? ` ${'⭐'.repeat(s)}` : '');
        el.levelPrev.disabled = pickedLevel <= 1;
        el.levelNext.disabled = pickedLevel >= progress.unlocked;
    }

    function showMenu() {
        if (scene) {
            scene.token++;
            scene.tweens.resumeAll();
            scene.time.paused = false;
            scene.paused = false;
            scene.state = 'menu';
            scene.clearHint();
            scene.deselect();
            scene.cursorRing.setVisible(false);
        }
        pickedLevel = Math.min(Math.max(1, pickedLevel), progress.unlocked);
        updateLevelPick();
        const lines = ['Swap neighbours to line up three or more reef creatures.'];
        const bits = [];
        if (progress.unlocked > 1) bits.push(`Voyage: level ${progress.unlocked}`);
        if (progress.bestRush > 0) bits.push(`Rush best ${fmt(progress.bestRush)}`);
        if (progress.bestRelax > 0) bits.push(`Relax best ${fmt(progress.bestRelax)}`);
        if (bits.length) lines.push(bits.join(' · '));
        showOverlay({ title: 'Tidepool Tumble', text: lines.join('\n'), modes: true });
        if (scene) updateTimeBar();
    }

    // ── Wiring ──
    el.btnVoyage.addEventListener('click', () => { if (scene) { sound('click'); scene.startRun('voyage', pickedLevel); } });
    el.btnRush.addEventListener('click', () => { if (scene) { sound('click'); scene.startRun('rush'); } });
    el.btnRelax.addEventListener('click', () => { if (scene) { sound('click'); scene.startRun('relax'); } });
    el.levelPrev.addEventListener('click', () => { sound('click'); pickedLevel = Math.max(1, pickedLevel - 1); updateLevelPick(); });
    el.levelNext.addEventListener('click', () => { sound('click'); pickedLevel = Math.min(progress.unlocked, pickedLevel + 1); updateLevelPick(); });
    el.btnPrimary.addEventListener('click', () => { sound('click'); if (overlayPrimary) overlayPrimary(); });
    el.btnSecondary.addEventListener('click', () => { sound('click'); if (overlaySecondary) overlaySecondary(); });
    el.btnTertiary.addEventListener('click', () => { sound('click'); if (overlayTertiary) overlayTertiary(); });
    el.btnHint.addEventListener('click', () => {
        if (!scene || !scene.canPlay()) return;
        scene.clearHint();
        scene.showHint(true);
    });
    el.btnPause.addEventListener('click', () => {
        if (!scene) return;
        if (scene.paused) scene.resume(); else scene.pause();
    });

    function syncAudioButtons() {
        const s = window.tideSound;
        if (!s) return;
        el.btnMute.textContent = s.isMuted() ? '🔇' : '🔊';
        el.btnMute.classList.toggle('off', s.isMuted());
        el.btnMusic.classList.toggle('off', !s.isMusicEnabled() || s.isMuted());
    }

    function toggleMute() {
        const s = window.tideSound;
        if (!s) return;
        const m = !s.isMuted();
        s.setMute(m);
        lsSet('tide:muted', m ? '1' : '0');
        if (m) s.stopMusic(); else if (s.isMusicEnabled()) s.startMusic();
        syncAudioButtons();
    }

    function toggleMusic() {
        const s = window.tideSound;
        if (!s) return;
        const on = !s.isMusicEnabled();
        s.setMusicEnabled(on);
        lsSet('tide:music', on ? '1' : '0');
        if (on) s.startMusic(); else s.stopMusic();
        syncAudioButtons();
    }

    el.btnMute.addEventListener('click', toggleMute);
    el.btnMusic.addEventListener('click', toggleMusic);
    syncAudioButtons();

    document.addEventListener('keydown', (e) => {
        if (!scene || e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key;
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'SUMMARY' && (k === ' ' || k === 'Enter')) return;
        if (tag === 'BUTTON' && (k === ' ' || k === 'Enter')) return; // let focused buttons act normally

        if (k === 'm' || k === 'M') { toggleMute(); return; }

        if (el.overlay.classList.contains('active')) {
            if (k === ' ' || k === 'Enter') {
                e.preventDefault();
                if (scene.state === 'menu') scene.startRun('voyage', pickedLevel);
                else if (overlayPrimary) overlayPrimary();
            } else if ((k === 'p' || k === 'P' || k === 'Escape') && scene.paused) {
                scene.resume();
            }
            return;
        }

        switch (k) {
            case 'ArrowUp': case 'w': case 'W': e.preventDefault(); scene.moveCursor(-1, 0); break;
            case 'ArrowDown': case 's': case 'S': e.preventDefault(); scene.moveCursor(1, 0); break;
            case 'ArrowLeft': case 'a': case 'A': e.preventDefault(); scene.moveCursor(0, -1); break;
            case 'ArrowRight': case 'd': case 'D': e.preventDefault(); scene.moveCursor(0, 1); break;
            case ' ': case 'Enter': e.preventDefault(); scene.toggleGrab(); break;
            case 'h': case 'H': scene.clearHint(); scene.showHint(true); break;
            case 'p': case 'P': case 'Escape': scene.pause(); break;
            default: break;
        }
    });

    // Pause automatically when the tab is hidden.
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && scene) scene.pause();
    });

    const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: el.stage,
        width: SIZE,
        height: SIZE,
        transparent: true,
        antialias: true,
        scale: {
            mode: Phaser.Scale.FIT,
            autoCenter: Phaser.Scale.CENTER_BOTH
        },
        input: {
            mouse: { preventDefaultWheel: false },
            touch: { capture: true }
        },
        scene: [TideScene]
    });

    // Phaser only re-measures its parent on window resize, and on a fast
    // rotate-and-back it can keep the old (larger) size. Watch the board frame
    // itself and refresh the scale whenever its size changes.
    const refreshScale = () => {
        if (game.scale && game.isBooted) game.scale.refresh();
    };
    if (typeof ResizeObserver === 'function') {
        new ResizeObserver(refreshScale).observe(el.stage);
    }
    window.addEventListener('orientationchange', () => setTimeout(refreshScale, 150));
    game.events.once('ready', refreshScale);

    window.__tidePhaserGame = game;
})();
