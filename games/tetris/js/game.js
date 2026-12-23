import Phaser from 'phaser';
import { crisp } from './crisp.js';
import { meta, hooks, THEMES, paintBlock, canvasPainter } from './tetris-meta.js';

(() => {
    'use strict';

    const TOUCH_DEVICE = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || window.matchMedia('(pointer: coarse)').matches;
    const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Standard 10-wide, 20-tall well on every device.
    const COLS = 10;
    const ROWS = 20;
    const LOCK_DELAY = 500;      // ms a grounded piece waits before locking
    const GRACE_EXTRA = 250;     // extra ms with the Lock Grace perk
    const MAX_LOCK_RESETS = 15;  // moves/rotations that may restart the lock timer
    const LINE_SCORES = [0, 100, 300, 500, 800];
    const TSPIN_SCORES = [400, 800, 1200, 1600];
    const CLEAR_MS = 340;        // how long the line-clear animation runs
    const QUEUE_LEN = 6;
    const BEST_KEY = 'tetris:best';

    const COLORS = {
        I: '#00f0f0',
        O: '#f0f000',
        T: '#a000f0',
        S: '#00f000',
        Z: '#f00000',
        L: '#f0a000',
        J: '#0000f0'
    };

    const SHAPES = {
        I: [
            [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
            [[0,0,1,0],[0,0,1,0],[0,0,1,0],[0,0,1,0]],
            [[0,0,0,0],[0,0,0,0],[1,1,1,1],[0,0,0,0]],
            [[0,1,0,0],[0,1,0,0],[0,1,0,0],[0,1,0,0]]
        ],
        O: [
            [[1,1],[1,1]],
            [[1,1],[1,1]],
            [[1,1],[1,1]],
            [[1,1],[1,1]]
        ],
        T: [
            [[0,1,0],[1,1,1],[0,0,0]],
            [[0,1,0],[0,1,1],[0,1,0]],
            [[0,0,0],[1,1,1],[0,1,0]],
            [[0,1,0],[1,1,0],[0,1,0]]
        ],
        S: [
            [[0,1,1],[1,1,0],[0,0,0]],
            [[0,1,0],[0,1,1],[0,0,1]],
            [[0,0,0],[0,1,1],[1,1,0]],
            [[1,0,0],[1,1,0],[0,1,0]]
        ],
        Z: [
            [[1,1,0],[0,1,1],[0,0,0]],
            [[0,0,1],[0,1,1],[0,1,0]],
            [[0,0,0],[1,1,0],[0,1,1]],
            [[0,1,0],[1,1,0],[1,0,0]]
        ],
        L: [
            [[0,0,1],[1,1,1],[0,0,0]],
            [[0,1,0],[0,1,0],[0,1,1]],
            [[0,0,0],[1,1,1],[1,0,0]],
            [[1,1,0],[0,1,0],[0,1,0]]
        ],
        J: [
            [[1,0,0],[1,1,1],[0,0,0]],
            [[0,1,1],[0,1,0],[0,1,0]],
            [[0,0,0],[1,1,1],[0,0,1]],
            [[0,1,0],[0,1,0],[1,1,0]]
        ]
    };

    const PIECE_NAMES = Object.keys(SHAPES);

    // SRS wall-kick offsets for clockwise rotation, indexed by the starting
    // rotation state. Written as [dx, dy] with y pointing down (screen space).
    const KICKS_JLSTZ = [
        [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],   // 0 -> R
        [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],     // R -> 2
        [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],      // 2 -> L
        [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]]   // L -> 0
    ];
    const KICKS_I = [
        [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],    // 0 -> R
        [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],    // R -> 2
        [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],    // 2 -> L
        [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]]     // L -> 0
    ];

    const BASE_SPEED = 1000;
    const SPEED_STEP = 100;
    const START_LEVEL = 1;

    const BLOCK = 30;
    const BOARD_W = COLS * BLOCK;
    const BOARD_H = ROWS * BLOCK;

    // Preview canvases (hold box and next queue)
    const PREVIEW_W = 120;
    const SLOT_H = 64;
    const PREVIEW_SIZE = 26;
    const NARROW_MQ = window.matchMedia('(max-width: 600px), (orientation: landscape) and (max-height: 500px)');

    const POP_FONT = 'Bangers, Impact, "Arial Black", sans-serif';

    const stageEl = document.getElementById('game-stage');
    const nextCanvas = document.getElementById('next-piece');
    const nextCtx = nextCanvas.getContext('2d');
    const holdCanvas = document.getElementById('hold-piece');
    const holdCtx = holdCanvas.getContext('2d');
    const nextPainter = canvasPainter(nextCtx);
    const holdPainter = canvasPainter(holdCtx);

    document.documentElement.style.setProperty('--tetris-board-aspect', `${COLS} / ${ROWS}`);
    document.documentElement.style.setProperty('--tetris-board-aspect-num', String(COLS / ROWS));

    const startOverlay = document.getElementById('start-overlay');
    const goOverlay = document.getElementById('gameover-overlay');
    const pauseOverlay = document.getElementById('pause-overlay');
    const startHintEl = document.getElementById('start-hint');
    const pauseHintEl = document.getElementById('pause-hint');
    const startBestEl = document.getElementById('start-best');

    if (startHintEl) {
        startHintEl.innerHTML = TOUCH_DEVICE
            ? '<strong>Tap</strong> to start'
            : 'Press <strong>SPACE</strong> or click to start';
    }
    if (pauseHintEl) {
        pauseHintEl.innerHTML = TOUCH_DEVICE
            ? '<strong>Tap</strong> to resume'
            : 'Press <strong>P</strong> or <strong>SPACE</strong> to resume';
    }

    const scoreEl = document.getElementById('score');
    const levelEl = document.getElementById('level');
    const linesEl = document.getElementById('lines');
    const finalScoreEl = document.getElementById('final-score');
    const finalLevelEl = document.getElementById('final-level');
    const finalLinesEl = document.getElementById('final-lines');
    const finalBestEl = document.getElementById('final-best');
    const runRewardEl = document.getElementById('run-reward');
    const playAgainBtn = document.getElementById('play-again-btn');

    let activeScene = null;
    const stopRepeaters = [];

    function playSound(name, arg) {
        if (window.tetrisSound && window.tetrisSound.play) {
            window.tetrisSound.play(name, arg);
        }
    }

    function hexNum(s) {
        return parseInt(s.slice(1), 16);
    }

    function lerpHex(a, b, t) {
        const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
        const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
        return (Math.round(ar + (br - ar) * t) << 16) | (Math.round(ag + (bg - ag) * t) << 8) | Math.round(ab + (bb - ab) * t);
    }

    function readBest() {
        try { return parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (_) { return 0; }
    }

    // ----- preview canvases -----
    function previewSlots() {
        return NARROW_MQ.matches ? 1 : 3;
    }

    function drawSlot(ctx, painter, slot, name, style, alpha) {
        const m = SHAPES[name][0];
        let minR = 9, maxR = -1, minC = 9, maxC = -1;
        for (let r = 0; r < m.length; r++) {
            for (let c = 0; c < m[r].length; c++) {
                if (!m[r][c]) continue;
                if (r < minR) minR = r;
                if (r > maxR) maxR = r;
                if (c < minC) minC = c;
                if (c > maxC) maxC = c;
            }
        }
        const s = PREVIEW_SIZE;
        const pw = (maxC - minC + 1) * s;
        const ph = (maxR - minR + 1) * s;
        const ox = Math.round((PREVIEW_W - pw) / 2) - minC * s;
        const oy = slot * SLOT_H + Math.round((SLOT_H - ph) / 2) - minR * s;
        for (let r = minR; r <= maxR; r++) {
            for (let c = minC; c <= maxC; c++) {
                if (m[r][c]) paintBlock(painter, ox + c * s, oy + r * s, s, COLORS[name], style, alpha);
            }
        }
    }

    class TetrisScene extends Phaser.Scene {
        constructor() {
            super('TetrisScene');

            this.board = [];
            this.score = 0;
            this.scoreF = 0;
            this.level = START_LEVEL;
            this.linesCleared = 0;

            this.current = null;
            this.queue = [];
            this.holdName = null;
            this.holdUsed = false;
            this.bag = null;

            this.combo = -1;
            this.b2b = false;
            this.lastRotate = false;
            this.rescueUsed = false;

            this.dropInterval = BASE_SPEED;
            this.dropTimer = 0;

            this.running = false;
            this.paused = false;
            this.animatingRows = null;
            this.animElapsed = 0;

            this.lockTimer = 0;
            this.lockResets = 0;
            this.lowestY = 0;

            this.runCoins = 0;
            this.pendingCoins = 0;
            this.best = readBest();

            this.particles = [];
            this.trails = [];
            this.popups = [];
            this.lockFx = null;
            this.clock = 0;
            this.danger = false;

            this.graphics = null;
            this.painter = null;
            this.look = null;
        }

        create() {
            activeScene = this;
            this.graphics = this.add.graphics();
            this.cameras.main.setBackgroundColor('#111111');

            const g = this.graphics;
            this.painter = {
                rect(x, y, w, h, color, a) {
                    g.fillStyle(hexNum(color), a === undefined ? 1 : a);
                    g.fillRect(x, y, w, h);
                },
                tri(x1, y1, x2, y2, x3, y3, color, a) {
                    g.fillStyle(hexNum(color), a === undefined ? 1 : a);
                    g.fillTriangle(x1, y1, x2, y2, x3, y3);
                },
                frame(x, y, w, h, lw, color, a) {
                    g.lineStyle(lw, hexNum(color), a === undefined ? 1 : a);
                    g.strokeRect(x + lw / 2, y + lw / 2, w - lw, h - lw);
                }
            };

            this.applyLook();
            this.initGameState();
            this.drawBoard();
        }

        // Block style and board theme from the Locker
        applyLook() {
            const theme = THEMES[meta.skin('theme')] || THEMES.midnight;
            const top = hexNum(theme.top);
            const bottom = hexNum(theme.bottom);
            this.look = {
                style: meta.skin('blocks') || 'classic',
                theme,
                grid: hexNum(theme.grid),
                ghost: hexNum(theme.ghost),
                rowBg: Array.from({ length: ROWS }, (_, r) => lerpHex(top, bottom, r / (ROWS - 1)))
            };
            this.cameras.main.setBackgroundColor(theme.top);
            this.drawPreviews();
        }

        shuffleArray(arr) {
            for (let i = arr.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [arr[i], arr[j]] = [arr[j], arr[i]];
            }
            return arr;
        }

        nextFromBag() {
            if (!this.bag || this.bag.length === 0) {
                this.bag = this.shuffleArray([...PIECE_NAMES]);
            }
            return this.bag.pop();
        }

        refillQueue() {
            while (this.queue.length < QUEUE_LEN) this.queue.push(this.nextFromBag());
        }

        makePiece(name) {
            const shape = SHAPES[name];
            const size = shape[0].length;
            return {
                name,
                rotation: 0,
                matrix: shape[0],
                x: Math.floor((COLS - size) / 2),
                y: 0
            };
        }

        getMatrix(piece, rot) {
            return SHAPES[piece.name][rot];
        }

        collides(piece, mx, my, matrix) {
            matrix = matrix || piece.matrix;
            const px = (mx !== undefined) ? mx : piece.x;
            const py = (my !== undefined) ? my : piece.y;

            for (let r = 0; r < matrix.length; r++) {
                for (let c = 0; c < matrix[r].length; c++) {
                    if (!matrix[r][c]) continue;
                    const bx = px + c;
                    const by = py + r;
                    if (bx < 0 || bx >= COLS || by >= ROWS) return true;
                    if (by >= 0 && this.board[by][bx]) return true;
                }
            }
            return false;
        }

        solid(x, y) {
            if (x < 0 || x >= COLS || y >= ROWS) return true;
            return y >= 0 && !!this.board[y][x];
        }

        initGameState() {
            this.board = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
            this.score = 0;
            this.scoreF = 0;
            this.level = START_LEVEL;
            this.linesCleared = 0;
            this.dropInterval = this.gravityMs();
            this.dropTimer = 0;
            this.animatingRows = null;
            this.animElapsed = 0;
            this.paused = false;
            this.combo = -1;
            this.b2b = false;
            this.lastRotate = false;
            this.rescueUsed = false;
            this.holdName = null;
            this.holdUsed = false;
            this.runCoins = 0;
            this.pendingCoins = 0;
            this.danger = false;
            this.clearFx();
            this.bag = null;
            this.queue = [];
            this.refillQueue();
            this.current = this.makePiece(this.queue.shift());
            this.refillQueue();
            this.resetLockState();
            this.updateHUD();
            this.drawPreviews();
        }

        clearFx() {
            this.particles = [];
            this.trails = [];
            this.lockFx = null;
            this.popups.forEach((p) => p.destroy());
            this.popups = [];
        }

        gravityMs() {
            const base = Math.max(50, BASE_SPEED - (this.level - 1) * SPEED_STEP);
            return meta.has('slow') ? Math.round(base * 1.25) : base;
        }

        lockDelay() {
            return LOCK_DELAY + (meta.has('grace') ? GRACE_EXTRA : 0);
        }

        resetLockState() {
            this.lockTimer = 0;
            this.lockResets = 0;
            this.lowestY = this.current ? this.current.y : 0;
        }

        isGrounded() {
            return !!this.current && this.collides(this.current, this.current.x, this.current.y + 1);
        }

        // A successful move or rotation restarts the lock timer while the piece
        // rests on something, up to MAX_LOCK_RESETS times per piece.
        onPieceMoved() {
            if (this.current.y > this.lowestY) {
                this.lowestY = this.current.y;
                this.lockResets = 0;
            }
            if (this.lockTimer > 0 || this.isGrounded()) {
                this.lockTimer = 0;
                this.lockResets++;
            }
        }

        canAct() {
            return this.running && !this.paused && !this.animatingRows && !!this.current;
        }

        startGame() {
            this.applyLook();
            this.initGameState();
            meta.startRun();
            meta.set('level', this.level);
            startOverlay.classList.add('hidden');
            goOverlay.classList.add('hidden');
            pauseOverlay.classList.add('hidden');
            this.running = true;
            playSound('click');
        }

        pause() {
            if (!this.running || this.paused) return;
            this.paused = true;
            this.flushCoins();
            pauseOverlay.classList.remove('hidden');
        }

        resume() {
            if (!this.paused) return;
            this.paused = false;
            pauseOverlay.classList.add('hidden');
        }

        togglePause() {
            if (this.paused) this.resume();
            else this.pause();
        }

        gameOver() {
            if (!this.running) return;
            this.running = false;
            this.paused = false;
            this.animatingRows = null;
            pauseOverlay.classList.add('hidden');

            this.flushCoins();
            const isBest = this.score > 0 && this.score > this.best;
            if (isBest) {
                this.best = this.score;
                try { localStorage.setItem(BEST_KEY, String(this.best)); } catch (_) { /* private mode */ }
            }
            meta.endRun(0);

            finalScoreEl.textContent = String(this.score);
            finalLevelEl.textContent = String(this.level);
            finalLinesEl.textContent = String(this.linesCleared);
            finalBestEl.textContent = isBest ? 'NEW BEST!' : (this.best > 0 ? 'Best: ' + this.best : '');
            runRewardEl.textContent = '+' + this.runCoins + ' COINS';
            if (startBestEl) startBestEl.textContent = this.best > 0 ? 'Best: ' + this.best : '';

            // The stack crumbles before the results show
            this.crumble();
            this.shake(420, 0.012);
            playSound('over');
            this.time.delayedCall(REDUCED_MOTION ? 0 : 650, () => {
                if (!this.running) goOverlay.classList.remove('hidden');
            });
        }

        // ----- coins -----
        earn(n) {
            if (n <= 0) return;
            const got = Math.round(n * (meta.has('sack') ? 1.5 : 1));
            this.runCoins += got;
            this.pendingCoins += got;
        }

        flushCoins() {
            if (this.pendingCoins > 0) {
                meta.addBank(this.pendingCoins);
                this.pendingCoins = 0;
            }
        }

        addScore(n) {
            if (n <= 0) return;
            this.scoreF += n * (meta.has('boost') ? 1.15 : 1);
            this.score = Math.floor(this.scoreF);
            meta.set('score', this.score);
            this.updateHUD();
        }

        updateHUD() {
            scoreEl.textContent = String(this.score);
            if (window.HubScores) window.HubScores.report('tetris', this.score);
            levelEl.textContent = String(this.level);
            linesEl.textContent = String(this.linesCleared);
        }

        // ----- effects -----
        shake(ms, amount) {
            if (REDUCED_MOTION) return;
            this.cameras.main.shake(ms, amount);
        }

        burst(x, y, color, count, speed, size) {
            if (REDUCED_MOTION) return;
            for (let i = 0; i < count && this.particles.length < 420; i++) {
                const a = Math.random() * Math.PI * 2;
                const v = speed * (0.35 + Math.random() * 0.65);
                this.particles.push({
                    x, y,
                    vx: Math.cos(a) * v,
                    vy: Math.sin(a) * v - speed * 0.35,
                    life: 520 + Math.random() * 380,
                    max: 900,
                    size: size * (0.6 + Math.random() * 0.7),
                    color: hexNum(color)
                });
            }
        }

        popup(text, color, size) {
            const idx = this.popups.length;
            const y = BOARD_H * 0.3 + idx * 36;
            const t = this.add.text(BOARD_W / 2, y, text, {
                fontFamily: POP_FONT,
                fontSize: (size || 28) + 'px',
                color: color || '#ffe600',
                stroke: '#111111',
                strokeThickness: 6,
                align: 'center',
                wordWrap: { width: BOARD_W - 16 }
            });
            t.setOrigin(0.5).setDepth(20);
            this.popups.push(t);
            if (REDUCED_MOTION) {
                this.time.delayedCall(1000, () => this.dropPopup(t));
                return;
            }
            t.setScale(0.55);
            this.tweens.add({ targets: t, scale: 1, duration: 150, ease: 'Back.Out' });
            this.tweens.add({
                targets: t,
                y: y - 48,
                alpha: 0,
                delay: 700,
                duration: 450,
                onComplete: () => this.dropPopup(t)
            });
        }

        dropPopup(t) {
            const i = this.popups.indexOf(t);
            if (i >= 0) this.popups.splice(i, 1);
            t.destroy();
        }

        // Pieces of the whole stack fall apart when the game ends
        crumble() {
            if (REDUCED_MOTION) return;
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    if (!this.board[r][c] || Math.random() < 0.45) continue;
                    this.burst(c * BLOCK + BLOCK / 2, r * BLOCK + BLOCK / 2, COLORS[this.board[r][c]], 1, 4.5, 7);
                }
            }
        }

        updateFx(delta) {
            this.clock += delta;
            const dt = delta / 16.67;
            const ps = this.particles;
            for (let i = ps.length - 1; i >= 0; i--) {
                const p = ps[i];
                p.life -= delta;
                if (p.life <= 0) { ps.splice(i, 1); continue; }
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.vy += 0.22 * dt;
            }
            for (let i = this.trails.length - 1; i >= 0; i--) {
                this.trails[i].t += delta;
                if (this.trails[i].t > 220) this.trails.splice(i, 1);
            }
            if (this.lockFx) {
                this.lockFx.t += delta;
                if (this.lockFx.t > 170) this.lockFx = null;
            }
        }

        // ----- drawing -----
        drawBlock(x, y, color, alpha) {
            paintBlock(this.painter, x * BLOCK, y * BLOCK, BLOCK, color, this.look.style, alpha);
        }

        drawClearingBlock(c, r, color, t) {
            if (t < 0.3) {
                this.drawBlock(c, r, Math.floor(t * 10) % 2 === 0 ? '#ffffff' : color);
                return;
            }
            const k = (t - 0.3) / 0.7;
            const s = BLOCK * (1 - k * k);
            if (s < 4) return;
            const cx = c * BLOCK + BLOCK / 2;
            const cy = r * BLOCK + BLOCK / 2;
            paintBlock(this.painter, cx - s / 2, cy - s / 2, s, '#ffffff', this.look.style, 1 - k * 0.5);
        }

        drawBoard() {
            const g = this.graphics;
            const L = this.look;
            g.clear();

            for (let r = 0; r < ROWS; r++) {
                g.fillStyle(L.rowBg[r], 1);
                g.fillRect(0, r * BLOCK, BOARD_W, BLOCK);
            }

            g.lineStyle(1, L.grid, L.theme.gridA);
            for (let c = 1; c < COLS; c++) {
                g.beginPath();
                g.moveTo(c * BLOCK, 0);
                g.lineTo(c * BLOCK, BOARD_H);
                g.strokePath();
            }
            for (let r = 1; r < ROWS; r++) {
                g.beginPath();
                g.moveTo(0, r * BLOCK);
                g.lineTo(BOARD_W, r * BLOCK);
                g.strokePath();
            }

            const clearT = this.animatingRows ? Math.min(1, this.animElapsed / CLEAR_MS) : 0;
            for (let r = 0; r < ROWS; r++) {
                const clearing = this.animatingRows && this.animatingRows.includes(r);
                for (let c = 0; c < COLS; c++) {
                    if (!this.board[r][c]) continue;
                    if (clearing) this.drawClearingBlock(c, r, COLORS[this.board[r][c]], clearT);
                    else this.drawBlock(c, r, COLORS[this.board[r][c]]);
                }
                if (clearing) {
                    g.fillStyle(0xffffff, 0.55 * (1 - clearT));
                    g.fillRect(0, r * BLOCK + 6, BOARD_W, BLOCK - 12);
                }
            }

            for (const tr of this.trails) {
                g.fillStyle(tr.color, 0.4 * (1 - tr.t / 220));
                g.fillRect(tr.x * BLOCK + 5, tr.y0 * BLOCK, BLOCK - 10, (tr.y1 - tr.y0) * BLOCK);
            }

            if (this.lockFx && !this.animatingRows) {
                g.fillStyle(0xffffff, 0.5 * (1 - this.lockFx.t / 170));
                for (const [bx, by] of this.lockFx.cells) g.fillRect(bx * BLOCK + 1, by * BLOCK + 1, BLOCK - 2, BLOCK - 2);
            }

            if (this.current && !this.animatingRows) {
                let ghostY = this.current.y;
                while (!this.collides(this.current, this.current.x, ghostY + 1)) ghostY++;
                const m = this.current.matrix;
                const gcol = hexNum(COLORS[this.current.name]);
                for (let r = 0; r < m.length; r++) {
                    for (let c = 0; c < m[r].length; c++) {
                        if (!m[r][c]) continue;
                        const bx = this.current.x + c;
                        const by = ghostY + r;
                        if (by < 0) continue;
                        g.fillStyle(L.ghost, L.theme.ghostA);
                        g.fillRect(bx * BLOCK + 1, by * BLOCK + 1, BLOCK - 2, BLOCK - 2);
                        g.lineStyle(2, gcol, 0.55);
                        g.strokeRect(bx * BLOCK + 3, by * BLOCK + 3, BLOCK - 6, BLOCK - 6);
                    }
                }

                for (let r = 0; r < m.length; r++) {
                    for (let c = 0; c < m[r].length; c++) {
                        if (!m[r][c]) continue;
                        const bx = this.current.x + c;
                        const by = this.current.y + r;
                        if (by >= 0) this.drawBlock(bx, by, COLORS[this.current.name]);
                    }
                }
            }

            for (const p of this.particles) {
                g.fillStyle(p.color, Math.min(1, p.life / 350));
                g.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
            }

            if (this.danger && this.running && !REDUCED_MOTION) {
                g.fillStyle(0xff2030, 0.1 + 0.07 * Math.sin(this.clock / 150));
                g.fillRect(0, 0, BOARD_W, BLOCK * 3);
            }
        }

        drawPreviews() {
            if (!this.look) return;
            const style = this.look.style;
            const slots = previewSlots();
            if (nextCanvas.height !== SLOT_H * slots) nextCanvas.height = SLOT_H * slots;
            nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
            for (let i = 0; i < slots && i < this.queue.length; i++) {
                drawSlot(nextCtx, nextPainter, i, this.queue[i], style, i === 0 ? 1 : 0.8);
            }
            holdCtx.clearRect(0, 0, holdCanvas.width, holdCanvas.height);
            if (this.holdName) drawSlot(holdCtx, holdPainter, 0, this.holdName, style, this.holdUsed ? 0.3 : 1);
        }

        // ----- piece flow -----
        spawnNext() {
            this.current = this.makePiece(this.queue.shift());
            this.refillQueue();
            this.holdUsed = false;
            this.lastRotate = false;
            this.resetLockState();
            this.dropTimer = 0;
            if (this.collides(this.current)) {
                // Second Chance may clear room; if it did not, the run is over.
                if (!this.topOut() || this.collides(this.current)) {
                    this.gameOver();
                    this.drawPreviews();
                    return;
                }
            }
            this.drawPreviews();
        }

        // The stack reached the top. Second Chance clears the top of it once per run.
        topOut() {
            if (meta.has('rescue') && !this.rescueUsed) {
                this.rescueUsed = true;
                for (let r = 0; r < 8; r++) {
                    for (let c = 0; c < COLS; c++) {
                        if (this.board[r][c]) this.burst(c * BLOCK + BLOCK / 2, r * BLOCK + BLOCK / 2, COLORS[this.board[r][c]], 2, 5, 7);
                        this.board[r][c] = 0;
                    }
                }
                this.danger = false;
                this.popup('SECOND CHANCE!', '#7dd3fc', 26);
                this.shake(300, 0.01);
                playSound('rescue');
                return true;
            }
            this.gameOver();
            return false;
        }

        isTSpin() {
            const cur = this.current;
            if (cur.name !== 'T' || !this.lastRotate) return false;
            const cx = cur.x + 1;
            const cy = cur.y + 1;
            let n = 0;
            if (this.solid(cx - 1, cy - 1)) n++;
            if (this.solid(cx + 1, cy - 1)) n++;
            if (this.solid(cx - 1, cy + 1)) n++;
            if (this.solid(cx + 1, cy + 1)) n++;
            return n >= 3;
        }

        lockPiece(hard) {
            const cur = this.current;
            const spin = this.isTSpin();
            const m = cur.matrix;
            const cells = [];
            let above = false;
            for (let r = 0; r < m.length; r++) {
                for (let c = 0; c < m[r].length; c++) {
                    if (!m[r][c]) continue;
                    const bx = cur.x + c;
                    const by = cur.y + r;
                    if (by < 0) {
                        above = true;
                        continue;
                    }
                    this.board[by][bx] = cur.name;
                    cells.push([bx, by]);
                }
            }
            if (above && !this.topOut()) return;

            this.lockFx = { cells, t: 0 };
            if (!hard) playSound('lock');
            this.checkLines(spin, cur.name);
        }

        checkLines(spin) {
            const full = [];
            for (let r = 0; r < ROWS; r++) {
                if (this.board[r].every((cell) => cell !== 0)) full.push(r);
            }
            const lines = full.length;
            const lvl = this.level;
            let pts = 0;
            let coins = 0;

            if (spin) {
                meta.add('tspins', 1);
                pts += TSPIN_SCORES[lines] * lvl;
                coins += 10;
            }

            if (lines === 0) {
                this.combo = -1;
                if (spin) {
                    this.popup('T-SPIN!', '#c084fc', 26);
                    playSound('tspin');
                    this.shake(120, 0.003);
                }
                this.addScore(pts);
                this.earn(coins);
                this.updateDanger();
                this.spawnNext();
                return;
            }

            // Scoring for a clear
            const hard = lines === 4 || spin;
            let b2bBonus = false;
            if (!spin) pts += LINE_SCORES[lines] * lvl;
            if (hard) {
                if (this.b2b) {
                    pts = Math.round(pts * 1.5);
                    b2bBonus = true;
                }
                this.b2b = true;
            } else {
                this.b2b = false;
            }
            this.combo++;
            if (this.combo > 0) pts += 50 * this.combo * lvl;

            const perfect = this.board.every((row, r) => full.includes(r) || row.every((cell) => !cell));
            if (perfect) pts += 800 * lvl;

            coins += 4 * lines;
            if (lines === 4) coins += 12;
            if (this.combo > 0) coins += 2 * this.combo;
            if (perfect) coins += 40;

            // Stats for missions
            meta.add('lines', lines);
            if (lines === 4) meta.add('fours', 1);
            if (lines >= 2) meta.add('multis', 1);
            meta.set('combo', this.combo + 1);

            this.addScore(pts);
            this.linesCleared += lines;

            const newLevel = START_LEVEL + Math.floor(this.linesCleared / 10);
            const leveled = newLevel > this.level;
            if (leveled) {
                this.level = newLevel;
                this.dropInterval = this.gravityMs();
                meta.set('level', this.level);
                coins += 5;
            }
            this.earn(coins);
            this.flushCoins();
            this.updateHUD();

            // Feedback
            const names = spin
                ? ['T-SPIN', 'T-SPIN SINGLE', 'T-SPIN DOUBLE', 'T-SPIN TRIPLE']
                : ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'TETRIS!'];
            const colors = ['', '#ffffff', '#86efac', '#fde047', '#ffe600'];
            this.popup(names[lines], spin ? '#c084fc' : colors[lines], lines === 4 ? 38 : (spin ? 26 : 30));
            if (b2bBonus) this.popup('BACK-TO-BACK', '#fbbf24', 22);
            if (this.combo > 0) this.popup((this.combo + 1) + ' IN A ROW', '#7dd3fc', 22);
            if (perfect) this.popup('PERFECT CLEAR!', '#5eead4', 30);
            if (leveled) this.popup('LEVEL ' + this.level, '#fda4af', 26);

            if (perfect) playSound('perfect');
            else if (spin) playSound('tspin');
            else playSound('line', lines);
            if (this.combo > 0) playSound('combo', this.combo);
            if (leveled) playSound('level');

            const shakes = [0, [90, 0.002], [130, 0.004], [190, 0.007], [280, 0.011]];
            const sh = shakes[lines];
            if (sh) this.shake(sh[0], sh[1]);

            for (const r of full) {
                for (let c = 0; c < COLS; c++) {
                    this.burst(c * BLOCK + BLOCK / 2, r * BLOCK + BLOCK / 2, COLORS[this.board[r][c]], lines >= 3 ? 3 : 2, 4 + lines, 6);
                }
            }

            this.animatingRows = full;
            this.animElapsed = 0;
            this.updateDanger();
        }

        updateDanger() {
            let top = ROWS;
            for (let r = 0; r < ROWS; r++) {
                if (this.board[r].some((cell) => cell)) { top = r; break; }
            }
            this.danger = top <= 4;
        }

        clearRows(rows) {
            rows.sort((a, b) => a - b);
            for (const r of rows) {
                this.board.splice(r, 1);
                this.board.unshift(new Array(COLS).fill(0));
            }
            this.updateDanger();
            this.spawnNext();
        }

        moveLeft() {
            if (!this.canAct()) return;
            if (!this.collides(this.current, this.current.x - 1, this.current.y)) {
                this.current.x--;
                this.lastRotate = false;
                this.onPieceMoved();
                playSound('move');
            }
        }

        moveRight() {
            if (!this.canAct()) return;
            if (!this.collides(this.current, this.current.x + 1, this.current.y)) {
                this.current.x++;
                this.lastRotate = false;
                this.onPieceMoved();
                playSound('move');
            }
        }

        rotate() {
            if (!this.canAct()) return;
            const cur = this.current;
            if (cur.name === 'O') return;

            const from = cur.rotation;
            const newRot = (from + 1) % 4;
            const newMatrix = this.getMatrix(cur, newRot);
            const kicks = (cur.name === 'I' ? KICKS_I : KICKS_JLSTZ)[from];

            for (const [dx, dy] of kicks) {
                const nx = cur.x + dx;
                const ny = cur.y + dy;
                if (!this.collides(cur, nx, ny, newMatrix)) {
                    cur.x = nx;
                    cur.y = ny;
                    cur.rotation = newRot;
                    cur.matrix = newMatrix;
                    this.lastRotate = true;
                    this.onPieceMoved();
                    playSound('rotate');
                    return;
                }
            }
        }

        softDrop() {
            if (!this.canAct()) return;
            if (!this.collides(this.current, this.current.x, this.current.y + 1)) {
                this.current.y++;
                this.dropTimer = 0;
                this.lastRotate = false;
                this.onPieceMoved();
                this.addScore(1);
            }
        }

        hardDrop() {
            if (!this.canAct()) return;
            const cur = this.current;
            let dist = 0;
            while (!this.collides(cur, cur.x, cur.y + dist + 1)) dist++;

            if (dist > 0) {
                this.lastRotate = false;
                // A streak of light behind each column the piece fell through
                const m = cur.matrix;
                const color = hexNum(COLORS[cur.name]);
                for (let c = 0; c < m[0].length; c++) {
                    let top = -1;
                    let bottom = -1;
                    for (let r = 0; r < m.length; r++) {
                        if (!m[r][c]) continue;
                        if (top < 0) top = r;
                        bottom = r;
                    }
                    if (top < 0) continue;
                    this.trails.push({ x: cur.x + c, y0: Math.max(0, cur.y + top), y1: cur.y + dist + bottom, color, t: 0 });
                }
            }
            cur.y += dist;
            this.addScore(dist * 2);
            meta.add('hardDrops', 1);
            playSound('hardDrop');
            this.shake(70, 0.0025);
            this.lockPiece(true);
            this.dropTimer = 0;
        }

        holdPiece() {
            if (!this.canAct()) return;
            if (this.holdUsed) {
                playSound('deny');
                return;
            }
            const outgoing = this.current.name;
            let incoming;
            if (this.holdName) {
                incoming = this.holdName;
            } else {
                incoming = this.queue.shift();
                this.refillQueue();
            }
            this.holdName = outgoing;
            this.current = this.makePiece(incoming);
            this.holdUsed = true;
            this.lastRotate = false;
            this.resetLockState();
            this.dropTimer = 0;
            meta.add('holds', 1);
            playSound('hold');
            this.drawPreviews();
            if (this.collides(this.current)) this.gameOver();
        }

        update(_time, delta) {
            // A long frame (tab switch, debugger) must not dump a burst of gravity.
            delta = Math.min(delta, 100);

            if (this.paused) {
                this.drawBoard();
                return;
            }
            this.updateFx(delta);

            if (!this.running) {
                this.drawBoard();
                return;
            }

            if (this.animatingRows) {
                this.animElapsed += delta;
                if (this.animElapsed > CLEAR_MS) {
                    const rows = this.animatingRows;
                    this.animatingRows = null;
                    this.clearRows(rows);
                }
                this.drawBoard();
                return;
            }

            if (this.isGrounded()) {
                // Resting on the stack or floor: wait the lock delay before locking,
                // so the player can still slide or rotate the piece.
                this.dropTimer = 0;
                this.lockTimer += delta;
                if (this.lockTimer >= this.lockDelay() || this.lockResets >= MAX_LOCK_RESETS) {
                    this.lockPiece(false);
                }
            } else {
                this.lockTimer = 0;
                this.dropTimer += delta;
                if (this.dropTimer >= this.dropInterval) {
                    this.dropTimer = 0;
                    this.current.y++;
                    this.lastRotate = false;
                    this.onPieceMoved();
                }
            }

            this.drawBoard();
        }
    }

    // Locker sounds, and keeping the Locker's presses away from the game
    hooks.sfx = (name) => playSound(name);
    hooks.onOpen = () => {
        stopRepeaters.forEach((fn) => fn());
        if (activeScene) activeScene.pause();
        playSound('click');
    };
    hooks.onClose = () => {
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    };
    hooks.onChange = () => {
        if (activeScene) activeScene.applyLook();
    };
    meta.init();

    if (startBestEl) {
        const b = readBest();
        startBestEl.textContent = b > 0 ? 'Best: ' + b : '';
    }

    const game = new Phaser.Game(crisp(Phaser, {
        type: Phaser.AUTO,
        parent: stageEl,
        width: BOARD_W,
        height: BOARD_H,
        backgroundColor: '#111111',
        antialias: false,
        scene: [TetrisScene]
    }).config);

    // The preview canvases show one piece on small screens and three on big ones.
    const onNarrowChange = () => { if (activeScene) activeScene.drawPreviews(); };
    if (NARROW_MQ.addEventListener) NARROW_MQ.addEventListener('change', onNarrowChange);
    else if (NARROW_MQ.addListener) NARROW_MQ.addListener(onNarrowChange);

    function withScene(fn) {
        if (!activeScene) return;
        fn(activeScene);
    }

    if (TOUCH_DEVICE) {
        document.body.classList.add('has-touch');
    }

    function startGameFromOverlay(e) {
        if (e) e.preventDefault();
        withScene((scene) => scene.startGame());
    }

    startOverlay.addEventListener('click', startGameFromOverlay);
    startOverlay.addEventListener('touchend', startGameFromOverlay, { passive: false });

    goOverlay.addEventListener('click', function (e) {
        if (e.target === goOverlay || e.target.closest('.overlay-content')) {
            startGameFromOverlay(e);
        }
    });

    goOverlay.addEventListener('touchend', function (e) {
        if (e.target === playAgainBtn) return;
        e.preventDefault();
        startGameFromOverlay(e);
    }, { passive: false });

    playAgainBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        startGameFromOverlay(e);
    });

    playAgainBtn.addEventListener('touchend', function (e) {
        e.preventDefault();
        e.stopPropagation();
        startGameFromOverlay(e);
    }, { passive: false });

    function resumeFromOverlay(e) {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        withScene((scene) => scene.resume());
    }

    pauseOverlay.addEventListener('click', resumeFromOverlay);
    pauseOverlay.addEventListener('touchend', resumeFromOverlay, { passive: false });

    // Tapping the Hold box swaps the piece too.
    const holdBox = document.querySelector('.hold-box');
    if (holdBox) {
        holdBox.addEventListener('click', function () {
            withScene((scene) => scene.holdPiece());
        });
    }

    function pauseGame() {
        stopRepeaters.forEach((fn) => fn());
        withScene((scene) => scene.pause());
    }

    document.addEventListener('visibilitychange', function () {
        if (document.hidden) pauseGame();
    });
    window.addEventListener('blur', pauseGame);

    document.addEventListener('keydown', function (e) {
        if (meta.isOpen) return;

        if (e.code === 'KeyL' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
            withScene((scene) => {
                if (!scene.running || scene.paused) {
                    e.preventDefault();
                    meta.open();
                }
            });
            return;
        }

        if (e.code === 'Space') {
            if (!startOverlay.classList.contains('hidden') || !goOverlay.classList.contains('hidden')) {
                e.preventDefault();
                startGameFromOverlay(e);
                return;
            }
        }

        withScene((scene) => {
            if (!scene.running) return;

            if (e.code === 'KeyP' || e.code === 'Escape') {
                e.preventDefault();
                if (e.repeat) return;
                stopRepeaters.forEach((fn) => fn());
                scene.togglePause();
                return;
            }

            if (scene.paused) {
                if (e.code === 'Space') {
                    e.preventDefault();
                    scene.resume();
                }
                return;
            }

            switch (e.code) {
                case 'ArrowLeft':
                    e.preventDefault();
                    scene.moveLeft();
                    break;
                case 'ArrowRight':
                    e.preventDefault();
                    scene.moveRight();
                    break;
                case 'ArrowUp':
                    e.preventDefault();
                    scene.rotate();
                    break;
                case 'ArrowDown':
                    e.preventDefault();
                    scene.softDrop();
                    break;
                case 'Space':
                    e.preventDefault();
                    scene.hardDrop();
                    break;
                case 'KeyC':
                case 'ShiftLeft':
                case 'ShiftRight':
                    e.preventDefault();
                    if (!e.repeat) scene.holdPiece();
                    break;
            }
        });
    });

    function addTouchHandler(id, action, repeatable) {
        const btn = document.getElementById(id);
        if (!btn) return;

        let repeatInterval = null;
        let repeatDelayTimer = null;
        const HOLD_REPEAT_DELAY = 120;
        const HOLD_REPEAT_INTERVAL = 75;

        function stopRepeat() {
            if (repeatInterval !== null) {
                clearInterval(repeatInterval);
                repeatInterval = null;
            }
            if (repeatDelayTimer !== null) {
                clearTimeout(repeatDelayTimer);
                repeatDelayTimer = null;
            }
            btn.classList.remove('pressed');
        }
        stopRepeaters.push(stopRepeat);

        function beginRepeat(scene) {
            if (!repeatable) return;
            stopRepeat();
            repeatDelayTimer = setTimeout(() => {
                repeatInterval = setInterval(() => action(scene), HOLD_REPEAT_INTERVAL);
            }, HOLD_REPEAT_DELAY);
        }

        function startAction(e) {
            e.preventDefault();
            e.stopPropagation();
            withScene((scene) => {
                if (scene.canAct()) {
                    action(scene);
                    btn.classList.add('pressed');
                    beginRepeat(scene);
                }
            });
        }

        function endAction(e) {
            e.preventDefault();
            stopRepeat();
        }

        btn.addEventListener('touchstart', startAction, { passive: false });
        btn.addEventListener('touchend', endAction, { passive: false });
        btn.addEventListener('touchcancel', endAction, { passive: false });

        btn.addEventListener('mousedown', function (e) {
            e.preventDefault();
            withScene((scene) => {
                if (!scene.canAct()) return;
                action(scene);
                btn.classList.add('pressed');
                beginRepeat(scene);
            });
        });
        btn.addEventListener('mouseup', endAction);
        btn.addEventListener('mouseleave', stopRepeat);
    }

    addTouchHandler('btn-left', (scene) => scene.moveLeft(), true);
    addTouchHandler('btn-right', (scene) => scene.moveRight(), true);
    addTouchHandler('btn-rotate', (scene) => scene.rotate(), false);
    addTouchHandler('btn-hold', (scene) => scene.holdPiece(), false);
    addTouchHandler('btn-soft-drop', (scene) => scene.softDrop(), true);
    addTouchHandler('btn-hard-drop', (scene) => scene.hardDrop(), false);

    (function () {
        let touchStartX = 0;
        let touchStartY = 0;
        let touchStartTime = 0;
        let activeTouchId = null;
        let swipeTracking = false;

        const SWIPE_THRESHOLD = Math.max(22, Math.min(34, Math.round(window.innerWidth * 0.075)));
        const TAP_THRESHOLD = Math.max(10, Math.round(SWIPE_THRESHOLD * 0.45));
        const TAP_TIME = 220;
        const AXIS_RATIO = 1.12;

        function findTouchById(touchList, id) {
            for (let i = 0; i < touchList.length; i++) {
                if (touchList[i].identifier === id) return touchList[i];
            }
            return null;
        }

        function resetSwipeTracking() {
            swipeTracking = false;
            activeTouchId = null;
        }

        function isInteractive(el) {
            return el.closest('button, a, details, summary, .how-to-play, .touch-controls, .hold-box');
        }

        function isGameArea(el) {
            return el.closest('.game-area, #game-stage');
        }

        document.addEventListener('touchstart', function (e) {
            if (isInteractive(e.target)) return;
            if (swipeTracking) return;
            withScene((scene) => {
                if (!scene.canAct()) {
                    resetSwipeTracking();
                    return;
                }
                if (isGameArea(e.target)) {
                    e.preventDefault();
                    swipeTracking = true;
                } else {
                    resetSwipeTracking();
                    return;
                }

                const touch = e.changedTouches[0];
                activeTouchId = touch.identifier;
                touchStartX = touch.clientX;
                touchStartY = touch.clientY;
                touchStartTime = Date.now();
            });
        }, { passive: false });

        document.addEventListener('touchmove', function (e) {
            if (!swipeTracking || activeTouchId === null) return;
            if (isInteractive(e.target)) return;
            const touch = findTouchById(e.touches, activeTouchId);
            if (!touch) return;
            e.preventDefault();
        }, { passive: false });

        document.addEventListener('touchend', function (e) {
            if (!swipeTracking || activeTouchId === null) return;

            const touch = findTouchById(e.changedTouches, activeTouchId);
            if (!touch) return;
            if (isInteractive(e.target)) return;

            const dx = touch.clientX - touchStartX;
            const dy = touch.clientY - touchStartY;
            const absDx = Math.abs(dx);
            const absDy = Math.abs(dy);
            const elapsed = Date.now() - touchStartTime;

            resetSwipeTracking();

            withScene((scene) => {
                if (!scene.canAct()) return;

                e.preventDefault();

                if (absDx < TAP_THRESHOLD && absDy < TAP_THRESHOLD && elapsed < TAP_TIME) {
                    scene.hardDrop();
                    return;
                }

                if (absDx > absDy * AXIS_RATIO && absDx > SWIPE_THRESHOLD) {
                    if (dx < 0) scene.moveLeft();
                    else scene.moveRight();
                } else if (absDy > absDx * AXIS_RATIO && absDy > SWIPE_THRESHOLD) {
                    if (dy < 0) scene.rotate();
                    else scene.softDrop();
                }
            });
        }, { passive: false });

        document.addEventListener('touchcancel', function (e) {
            if (!swipeTracking || activeTouchId === null) return;
            const canceled = findTouchById(e.changedTouches, activeTouchId);
            if (!canceled) return;

            resetSwipeTracking();
        }, { passive: true });
    })();

    window.__tetrisPhaserGame = game;
})();
