import Phaser from 'phaser';
import { crisp } from './crisp.js';
import { createBoard, applyMove, cpuMove, isOver, edgeInfo } from './dots-logic.js';

(() => {
    'use strict';

    const stageEl = document.getElementById('game-stage');
    const wrapperEl = document.querySelector('.canvas-wrapper');
    const TOUCH_DEVICE = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

    const p1ScoreEl = document.getElementById('p1Score');
    const p2ScoreEl = document.getElementById('p2Score');
    const p1LabelEl = document.getElementById('p1Label');
    const p2LabelEl = document.getElementById('p2Label');
    const p1Item = document.getElementById('p1Item');
    const p2Item = document.getElementById('p2Item');
    const turnEl = document.getElementById('turn');
    const recordEl = document.getElementById('record');
    const overlay = document.getElementById('overlay');
    const overlayMsg = document.getElementById('overlayMessage');
    const overlaySub = document.getElementById('overlaySubtext');
    const overlayBtn = document.getElementById('overlayBtn');
    const newGameBtn = document.getElementById('newGameBtn');
    const modeBtns = Array.from(document.querySelectorAll('[data-mode]'));
    const sizeBtns = Array.from(document.querySelectorAll('[data-size]'));

    // The board is S units wide; on a tall screen it is drawn taller to fill it.
    const S = 640;
    const MARGIN = 34;
    const MAX_STRETCH = 1.35;
    const playEl = document.querySelector('.stage-play');

    function boardHeight() {
        const w = playEl.clientWidth;
        const h = playEl.clientHeight;
        if (!w || !h) return S;
        return Math.round(S * Math.min(MAX_STRETCH, Math.max(1, h / w)));
    }

    let H = boardHeight();
    wrapperEl.style.setProperty('--stage-ar', String(S / H));
    const CPU_DELAY = 520;
    const LINE_ANIM = 160;
    const BOX_ANIM = 260;

    const INK = 0x111111;
    const PLAYER_COLORS = [0x999999, 0xe8103a, 0x2563eb];
    const PLAYER_SOFT = [0xffffff, 0xffb3c1, 0xb4c9ff];
    const PLAYER_CSS = ['#999', '#e8103a', '#2563eb'];

    const LS = { MODE: 'dots:mode', SIZE: 'dots:size', RECORD: 'dots:record' };

    function lsGet(key, def) {
        try { const v = localStorage.getItem(key); return v !== null ? v : def; } catch (_) { return def; }
    }
    function lsSet(key, val) {
        try { localStorage.setItem(key, val); } catch (_) { /* storage blocked */ }
    }

    function loadRecord() {
        try {
            const r = JSON.parse(lsGet(LS.RECORD, '{}')) || {};
            return {
                easy: Object.assign({ w: 0, l: 0, d: 0 }, r.easy),
                hard: Object.assign({ w: 0, l: 0, d: 0 }, r.hard)
            };
        } catch (_) {
            return { easy: { w: 0, l: 0, d: 0 }, hard: { w: 0, l: 0, d: 0 } };
        }
    }

    const settings = {
        mode: ['2p', 'easy', 'hard'].includes(lsGet(LS.MODE, 'easy')) ? lsGet(LS.MODE, 'easy') : 'easy',
        size: [3, 4, 5].includes(Number(lsGet(LS.SIZE, '4'))) ? Number(lsGet(LS.SIZE, '4')) : 4
    };
    let record = loadRecord();
    let firstPlayer = 1;
    let activeScene = null;

    function noMotion() {
        return Boolean(window._dotsNoMotion) || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function playSound(name, arg) {
        if (window.dotsSound && window.dotsSound.play) window.dotsSound.play(name, arg);
    }

    function isCpu(p) {
        return settings.mode !== '2p' && p === 2;
    }

    function playerName(p) {
        if (settings.mode === '2p') return p === 1 ? 'Red' : 'Blue';
        return p === 1 ? 'You' : 'CPU';
    }

    function recordText() {
        if (settings.mode === '2p') return 'Red vs Blue on one device';
        const r = record[settings.mode];
        const label = settings.mode === 'hard' ? 'Hard' : 'Easy';
        return 'Record vs ' + label + ' CPU: ' + r.w + 'W · ' + r.l + 'L · ' + r.d + 'D';
    }

    class DotsScene extends Phaser.Scene {
        constructor() {
            super('DotsScene');
            this.board = null;
            this.turn = 1;
            this.over = false;
            this.hoverEdge = -1;
            this.keyEdge = -1;
            this.lastEdge = -1;
            this.combo = 0;
            this.lineAnims = new Map();
            this.boxAnims = new Map();
            this.particles = [];
            this.cpuTimer = null;
            this.finishTimer = null;
            this.dirty = true;
        }

        create() {
            activeScene = this;
            this.gfx = this.add.graphics();
            this.newGame();
        }

        newGame() {
            if (this.cpuTimer) { this.cpuTimer.remove(false); this.cpuTimer = null; }
            if (this.finishTimer) { this.finishTimer.remove(false); this.finishTimer = null; }
            const n = settings.size;
            this.board = createBoard(n);
            this.n = n;
            this.turn = firstPlayer;
            this.over = false;
            this.hoverEdge = -1;
            this.keyEdge = -1;
            this.lastEdge = -1;
            this.combo = 0;
            this.lineAnims.clear();
            this.boxAnims.clear();
            this.particles = [];
            this.layoutEdges();
            hideOverlay();
            this.updateHud();
            this.dirty = true;
            this.maybeCpu();
        }

        // Where the lines sit, for the current board height.
        layoutEdges() {
            this.cellX = (S - MARGIN * 2) / this.n;
            this.cellY = (H - MARGIN * 2) / this.n;
            this.cell = Math.min(this.cellX, this.cellY);
            this.edgeGeom = [];
            for (let e = 0; e < this.board.E; e++) {
                const { horizontal, r, c } = edgeInfo(this.board, e);
                const x1 = MARGIN + c * this.cellX;
                const y1 = MARGIN + r * this.cellY;
                this.edgeGeom.push(horizontal
                    ? { x1, y1, x2: x1 + this.cellX, y2: y1, cx: x1 + this.cellX / 2, cy: y1 }
                    : { x1, y1, x2: x1, y2: y1 + this.cellY, cx: x1, cy: y1 + this.cellY / 2 });
            }
            this.particles = [];
            this.dirty = true;
        }

        humanCanMove() {
            return !this.over && !isCpu(this.turn) && !this.cpuTimer;
        }

        edgeAt(x, y) {
            const reach = this.cell * (TOUCH_DEVICE ? 0.42 : 0.34);
            let best = -1;
            let bestD = Infinity;
            for (let e = 0; e < this.board.E; e++) {
                if (this.board.lines[e]) continue;
                const g = this.edgeGeom[e];
                const px = Math.max(Math.min(x, Math.max(g.x1, g.x2)), Math.min(g.x1, g.x2));
                const py = Math.max(Math.min(y, Math.max(g.y1, g.y2)), Math.min(g.y1, g.y2));
                const d = Math.hypot(x - px, y - py);
                if (d < bestD) { bestD = d; best = e; }
            }
            return bestD <= reach ? best : -1;
        }

        setHover(e) {
            if (e !== this.hoverEdge) {
                this.hoverEdge = e;
                this.dirty = true;
            }
        }

        moveKeyCursor(dx, dy) {
            if (!this.humanCanMove()) return;
            const free = [];
            for (let e = 0; e < this.board.E; e++) if (!this.board.lines[e]) free.push(e);
            if (!free.length) return;
            if (this.keyEdge < 0 || this.board.lines[this.keyEdge]) {
                // Start near the middle of the board.
                let best = free[0];
                let bestD = Infinity;
                for (const e of free) {
                    const g = this.edgeGeom[e];
                    const d = Math.hypot(g.cx - S / 2, g.cy - H / 2);
                    if (d < bestD) { bestD = d; best = e; }
                }
                this.keyEdge = best;
                this.dirty = true;
                return;
            }
            const from = this.edgeGeom[this.keyEdge];
            let best = -1;
            let bestScore = Infinity;
            for (const e of free) {
                if (e === this.keyEdge) continue;
                const g = this.edgeGeom[e];
                const along = (g.cx - from.cx) * dx + (g.cy - from.cy) * dy;
                const across = Math.abs((g.cx - from.cx) * dy) + Math.abs((g.cy - from.cy) * dx);
                if (along <= 1 || across > along * 1.2) continue;
                const score = along + across * 2;
                if (score < bestScore) { bestScore = score; best = e; }
            }
            if (best >= 0) {
                this.keyEdge = best;
                this.dirty = true;
                playSound('click');
            }
        }

        placeKeyEdge() {
            if (this.humanCanMove() && this.keyEdge >= 0 && !this.board.lines[this.keyEdge]) {
                this.play(this.keyEdge);
            } else if (this.keyEdge < 0) {
                this.moveKeyCursor(0, 0);
            }
        }

        humanPlay(e) {
            if (!this.humanCanMove() || e < 0) return;
            this.play(e);
        }

        play(e) {
            const p = this.turn;
            const done = applyMove(this.board, e, p);
            if (!done) return;
            const now = this.time.now;
            this.lastEdge = e;
            this.lineAnims.set(e, now);
            this.hoverEdge = -1;
            if (this.keyEdge === e) this.keyEdge = -1;
            playSound(isCpu(p) ? 'cpuLine' : 'line');

            if (done.length) {
                done.forEach((b) => {
                    this.boxAnims.set(b, now + LINE_ANIM * 0.6);
                    this.burst(b, p);
                });
                playSound('box', this.combo);
                this.combo += done.length;
            } else {
                this.combo = 0;
                this.turn = 3 - p;
            }

            this.dirty = true;
            this.updateHud();

            if (isOver(this.board)) {
                this.over = true;
                this.finishTimer = this.time.delayedCall(noMotion() ? 200 : 650, () => {
                    this.finishTimer = null;
                    this.finish();
                });
                return;
            }
            this.maybeCpu();
        }

        maybeCpu() {
            if (this.over || !isCpu(this.turn) || this.cpuTimer) return;
            this.cpuTimer = this.time.delayedCall(CPU_DELAY, () => {
                this.cpuTimer = null;
                if (this.over || !isCpu(this.turn)) return;
                this.play(cpuMove(this.board, settings.mode));
            });
            this.updateHud();
        }

        finish() {
            const s1 = this.board.scores[1];
            const s2 = this.board.scores[2];
            const winner = s1 > s2 ? 1 : s2 > s1 ? 2 : 0;
            let title;
            if (winner === 0) title = "It's a draw!";
            else if (settings.mode === '2p') title = playerName(winner) + ' wins!';
            else title = winner === 1 ? 'You win!' : 'CPU wins!';

            if (settings.mode !== '2p') {
                const r = record[settings.mode];
                if (winner === 1) r.w++;
                else if (winner === 2) r.l++;
                else r.d++;
                lsSet(LS.RECORD, JSON.stringify(record));
            }

            if (winner === 0) playSound('draw');
            else if (settings.mode !== '2p' && winner === 2) playSound('lose');
            else playSound('win');

            // Loser (or the other player on a draw) starts the rematch.
            firstPlayer = winner === 0 ? 3 - firstPlayer : 3 - winner;
            this.updateHud();
            showOverlay(title, playerName(1) + ' ' + s1 + ' – ' + s2 + ' ' + playerName(2), winner);
        }

        burst(b, p) {
            if (noMotion()) return;
            const r = Math.floor(b / this.n);
            const c = b % this.n;
            const cx = MARGIN + (c + 0.5) * this.cellX;
            const cy = MARGIN + (r + 0.5) * this.cellY;
            const count = TOUCH_DEVICE ? 8 : 14;
            for (let i = 0; i < count; i++) {
                const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
                const v = 1.6 + Math.random() * 2.6;
                this.particles.push({
                    x: cx, y: cy,
                    vx: Math.cos(a) * v, vy: Math.sin(a) * v,
                    life: 1,
                    color: i % 3 === 0 ? 0xffe600 : PLAYER_COLORS[p],
                    size: 3 + Math.random() * 3
                });
            }
        }

        updateHud() {
            const b = this.board;
            p1ScoreEl.textContent = String(b.scores[1]);
            p2ScoreEl.textContent = String(b.scores[2]);
            p1LabelEl.textContent = playerName(1);
            p2LabelEl.textContent = playerName(2);
            p1Item.classList.toggle('active', !this.over && this.turn === 1);
            p2Item.classList.toggle('active', !this.over && this.turn === 2);
            if (this.over) {
                turnEl.textContent = 'Game over';
                turnEl.style.color = '';
            } else {
                turnEl.textContent = isCpu(this.turn) ? 'CPU thinking…' : (settings.mode === '2p' ? playerName(this.turn) + "'s turn" : 'Your turn');
                turnEl.style.color = PLAYER_CSS[this.turn];
            }
            wrapperEl.dataset.turn = this.over ? '0' : String(this.turn);
            recordEl.textContent = recordText();
        }

        update(time) {
            const animating = this.lineAnims.size || this.boxAnims.size || this.particles.length;
            if (!this.dirty && !animating) return;
            this.dirty = false;
            this.draw(time);
        }

        draw(now) {
            const g = this.gfx;
            const b = this.board;
            const n = this.n;
            const cell = this.cell;
            const still = noMotion();
            g.clear();

            // Claimed boxes.
            for (let i = 0; i < n * n; i++) {
                const p = b.owner[i];
                if (!p) continue;
                let t = 1;
                if (this.boxAnims.has(i)) {
                    t = still ? 1 : Phaser.Math.Clamp((now - this.boxAnims.get(i)) / BOX_ANIM, 0, 1);
                    if (t >= 1) this.boxAnims.delete(i);
                }
                if (t <= 0) continue;
                const k = still ? 1 : Phaser.Math.Easing.Back.Out(t);
                const r = Math.floor(i / n);
                const c = i % n;
                const cx = MARGIN + (c + 0.5) * this.cellX;
                const cy = MARGIN + (r + 0.5) * this.cellY;
                const w = (this.cellX - 10) * k;
                const h = (this.cellY - 10) * k;
                g.fillStyle(PLAYER_SOFT[p], 1);
                g.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, Math.max(0, Math.min(10, w / 4, h / 4)));
                // Player mark: a cross for red, a ring for blue.
                const m = cell * 0.18 * k;
                g.lineStyle(Math.max(3, cell * 0.07), PLAYER_COLORS[p], 1);
                if (p === 1) {
                    g.lineBetween(cx - m, cy - m, cx + m, cy + m);
                    g.lineBetween(cx - m, cy + m, cx + m, cy - m);
                } else {
                    g.strokeCircle(cx, cy, m * 1.1);
                }
            }

            const lineW = Math.max(6, cell * 0.075);

            // Hover / keyboard preview.
            const preview = this.humanCanMove() ? (this.hoverEdge >= 0 ? this.hoverEdge : this.keyEdge) : -1;
            if (preview >= 0 && !b.lines[preview]) {
                const e = this.edgeGeom[preview];
                g.lineStyle(lineW + 6, 0xa3e635, 0.55);
                g.lineBetween(e.x1, e.y1, e.x2, e.y2);
                g.lineStyle(lineW, PLAYER_COLORS[this.turn], 0.45);
                g.lineBetween(e.x1, e.y1, e.x2, e.y2);
            }

            // Drawn lines.
            for (let i = 0; i < b.E; i++) {
                const p = b.lines[i];
                if (!p) continue;
                const e = this.edgeGeom[i];
                let t = 1;
                if (this.lineAnims.has(i)) {
                    t = still ? 1 : Phaser.Math.Clamp((now - this.lineAnims.get(i)) / LINE_ANIM, 0, 1);
                    if (t >= 1) this.lineAnims.delete(i);
                }
                const x2 = e.x1 + (e.x2 - e.x1) * t;
                const y2 = e.y1 + (e.y2 - e.y1) * t;
                if (i === this.lastEdge && !this.over) {
                    g.lineStyle(lineW + 8, 0xffe600, 1);
                    g.lineBetween(e.x1, e.y1, x2, y2);
                }
                g.lineStyle(lineW + 3, INK, 1);
                g.lineBetween(e.x1, e.y1, x2, y2);
                g.lineStyle(lineW - 1, PLAYER_COLORS[p], 1);
                g.lineBetween(e.x1, e.y1, x2, y2);
            }

            // Dots.
            const dotR = Math.max(6, cell * 0.075);
            for (let r = 0; r <= n; r++) {
                for (let c = 0; c <= n; c++) {
                    const x = MARGIN + c * this.cellX;
                    const y = MARGIN + r * this.cellY;
                    // A light rim keeps the dots visible on a night sky.
                    g.fillStyle(0xffffff, 0.9);
                    g.fillCircle(x, y, dotR + 5);
                    g.fillStyle(INK, 1);
                    g.fillCircle(x, y, dotR + 2);
                    g.fillStyle(0xffffff, 1);
                    g.fillCircle(x - dotR * 0.3, y - dotR * 0.3, dotR * 0.35);
                }
            }

            // Particles.
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const pt = this.particles[i];
                pt.x += pt.vx;
                pt.y += pt.vy;
                pt.vy += 0.08;
                pt.life -= 0.03;
                if (pt.life <= 0 || still) { this.particles.splice(i, 1); continue; }
                g.fillStyle(pt.color, pt.life);
                g.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
            }
        }
    }

    function showOverlay(title, sub, winner) {
        overlayMsg.textContent = title;
        overlayMsg.style.color = PLAYER_CSS[winner] && winner ? PLAYER_CSS[winner] : '';
        overlaySub.textContent = sub;
        overlay.classList.remove('hidden');
        overlayBtn.focus({ preventScroll: true });
    }

    function hideOverlay() {
        overlay.classList.add('hidden');
    }

    const sharp = crisp(Phaser, {
        type: Phaser.AUTO,
        parent: stageEl,
        width: S,
        height: H,
        transparent: true,
        antialias: true,
        render: { powerPreference: 'high-performance' },
        scene: [DotsScene]
    });
    const game = new Phaser.Game(sharp.config);

    // A resized window changes how tall the board can be; the game in play carries over.
    function fitBoard() {
        const next = boardHeight();
        if (!game.isBooted || Math.abs(next - H) < 4) return;
        H = next;
        wrapperEl.style.setProperty('--stage-ar', String(S / H));
        game.scale.resize(S * sharp.k, H * sharp.k);
        if (activeScene) activeScene.layoutEdges();
    }
    if (typeof ResizeObserver === 'function') new ResizeObserver(fitBoard).observe(playEl);
    game.events.once('ready', fitBoard);

    if (TOUCH_DEVICE) document.body.classList.add('has-touch');

    // ── Pointer input (works for mouse, pen and touch) ──
    function toBoard(e) {
        const canvas = stageEl.querySelector('canvas');
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        return {
            x: ((e.clientX - rect.left) / rect.width) * S,
            y: ((e.clientY - rect.top) / rect.height) * H
        };
    }

    stageEl.addEventListener('pointermove', (e) => {
        if (!activeScene || e.pointerType === 'touch') return;
        const pt = toBoard(e);
        if (pt) activeScene.setHover(activeScene.humanCanMove() ? activeScene.edgeAt(pt.x, pt.y) : -1);
    });

    stageEl.addEventListener('pointerleave', () => {
        if (activeScene) activeScene.setHover(-1);
    });

    stageEl.addEventListener('pointerdown', (e) => {
        if (!activeScene) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        const pt = toBoard(e);
        if (!pt) return;
        activeScene.humanPlay(activeScene.edgeAt(pt.x, pt.y));
    });

    // ── Keyboard: arrows pick a line, Enter/Space draws it, N = new game ──
    document.addEventListener('keydown', (e) => {
        if (!activeScene) return;
        const t = e.target;
        if (t instanceof Element && t.closest('button, a, summary, input, select') && (e.key === 'Enter' || e.key === ' ')) return;
        const dirs = {
            ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
            a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1]
        };
        const dir = dirs[e.key];
        if (!overlay.classList.contains('hidden')) {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); rematch(); }
            return;
        }
        if (dir) {
            e.preventDefault();
            activeScene.moveKeyCursor(dir[0], dir[1]);
        } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            activeScene.placeKeyEdge();
        } else if (e.key === 'n' || e.key === 'N') {
            startNew();
        }
    });

    // ── Options ──
    function syncOptionButtons() {
        modeBtns.forEach((b) => {
            const on = b.dataset.mode === settings.mode;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        sizeBtns.forEach((b) => {
            const on = Number(b.dataset.size) === settings.size;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
    }

    function startNew() {
        firstPlayer = 1;
        playSound('click');
        if (activeScene) activeScene.newGame();
    }

    function rematch() {
        playSound('click');
        if (activeScene) activeScene.newGame();
    }

    modeBtns.forEach((b) => b.addEventListener('click', () => {
        settings.mode = b.dataset.mode;
        lsSet(LS.MODE, settings.mode);
        syncOptionButtons();
        startNew();
    }));

    sizeBtns.forEach((b) => b.addEventListener('click', () => {
        settings.size = Number(b.dataset.size);
        lsSet(LS.SIZE, String(settings.size));
        syncOptionButtons();
        startNew();
    }));

    newGameBtn.addEventListener('click', startNew);
    overlayBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        rematch();
    });

    syncOptionButtons();
    recordEl.textContent = recordText();

    // Test hook (no-op in normal play): lets automated checks inspect state.
    window.__dotsDebug = {
        state: () => activeScene && {
            turn: activeScene.turn,
            over: activeScene.over,
            scores: activeScene.board.scores.slice(1),
            movesLeft: activeScene.board.movesLeft,
            size: activeScene.n,
            mode: settings.mode
        },
        edgePoint: (e) => activeScene && { x: activeScene.edgeGeom[e].cx / S, y: activeScene.edgeGeom[e].cy / H }
    };
})();
