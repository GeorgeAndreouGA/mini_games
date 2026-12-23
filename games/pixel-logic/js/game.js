import Phaser from 'phaser';
import { PUZZLES, SIZES, puzzleGrid } from './pixel-puzzles.mjs';
import { gridClues, lineClue, sameClue, generatePuzzle } from './pixel-solver.mjs';

(() => {
    'use strict';

    const EMPTY = 0;
    const FILL = 1;
    const MARK = 2;

    const LONG_PRESS_MS = 380;
    const SLOT_K = 0.68; // clue slot size, in cells
    const LANDSCAPE_MQ = window.matchMedia('(orientation: landscape) and (max-height: 500px)');

    const COLORS = {
        bg: 0xffffff,
        clueBg: 0xf3f0ff,
        clueBgAlt: 0xe9e3ff,
        hover: 0xe5dbff,
        ink: 0x111111,
        filled: 0x2b2257,
        mark: 0x9c92b8,
        thin: 0xcfc8e6,
        cursor: 0xf06595,
        pending: 0xd0bfff,
        error: 0xe8103a
    };

    const LS = {
        PROGRESS: 'pixel:progress',
        LAST: 'pixel:last',
        RANDOM: 'pixel:random',
        RANDOM_SOLVED: 'pixel:randomSolved',
        CHECK: 'pixel:check'
    };

    // ── DOM ──
    const stageEl = document.getElementById('game-stage');
    const puzzleNameEl = document.getElementById('puzzle-name');
    const timerEl = document.getElementById('timer');
    const mistakesEl = document.getElementById('mistakes');
    const bestEl = document.getElementById('best');
    const listEl = document.getElementById('puzzle-list');
    const pickerEl = document.getElementById('picker');
    const pickerToggle = document.getElementById('picker-toggle');
    const sizeTabs = Array.prototype.slice.call(document.querySelectorAll('.size-tab'));
    const modeFillBtn = document.getElementById('mode-fill');
    const modeMarkBtn = document.getElementById('mode-mark');
    const undoBtn = document.getElementById('undo-btn');
    const restartBtn = document.getElementById('restart-btn');
    const checkBtn = document.getElementById('check-btn');
    const overlayEl = document.getElementById('overlay');
    const overlayMsgEl = document.getElementById('overlay-message');
    const overlayPicEl = document.getElementById('overlay-picture');
    const overlayTimeEl = document.getElementById('overlay-time');
    const nextBtn = document.getElementById('next-btn');
    const closeBtn = document.getElementById('close-btn');

    // ── Storage ──
    function lsGet(key, def) {
        try {
            const v = localStorage.getItem(key);
            return v === null ? def : v;
        } catch (_) {
            return def;
        }
    }

    function lsSet(key, val) {
        try { localStorage.setItem(key, val); } catch (_) { /* storage full or blocked */ }
    }

    function lsJson(key, def) {
        try {
            const v = JSON.parse(lsGet(key, 'null'));
            return v && typeof v === 'object' ? v : def;
        } catch (_) {
            return def;
        }
    }

    const progress = lsJson(LS.PROGRESS, {});
    const randomSeeds = lsJson(LS.RANDOM, {});
    let randomSolved = parseInt(lsGet(LS.RANDOM_SOLVED, '0'), 10) || 0;
    let checkMode = lsGet(LS.CHECK, '0') === '1';

    function saveProgressStore() {
        lsSet(LS.PROGRESS, JSON.stringify(progress));
    }

    function play(name) {
        if (window.pixelSound && window.pixelSound.play) window.pixelSound.play(name);
    }

    function noMotion() {
        return !!window._pixelNoMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function fmtTime(sec) {
        const s = Math.max(0, Math.floor(sec));
        const m = Math.floor(s / 60);
        return `${m}:${String(s % 60).padStart(2, '0')}`;
    }

    function hexToInt(hex) {
        return parseInt(hex.replace('#', ''), 16);
    }

    function intToCss(n) {
        return `#${n.toString(16).padStart(6, '0')}`;
    }

    function hslToInt(h, s, l) {
        return Phaser.Display.Color.HSLToColor(((h % 360) + 360) % 360 / 360, s, l).color;
    }

    // ── Puzzle models ──
    function bundledModel(p) {
        const solution = puzzleGrid(p);
        const colors = p.rows.map((row) => row.split('').map((ch) => (ch === '.' ? null : hexToInt(p.palette[ch]))));
        const clues = gridClues(solution);
        return {
            id: p.id,
            name: p.name,
            number: PUZZLES.filter((q) => q.size === p.size).indexOf(p) + 1,
            size: p.size,
            solution,
            colors,
            rowClues: clues.rowClues,
            colClues: clues.colClues,
            random: false
        };
    }

    function randomModel(size, seed) {
        const { grid } = generatePuzzle(size, seed);
        const baseHue = (seed * 47) % 360;
        const colors = grid.map((row, r) => row.map((on, c) => {
            if (!on) return null;
            const t = (r + c) / (2 * size - 2 || 1);
            return hslToInt(baseHue + t * 110, 0.72, 0.52 + 0.08 * Math.sin((r * 3 + c) * 0.7));
        }));
        const clues = gridClues(grid);
        return {
            id: `rand${size}`,
            name: 'Random',
            number: 0,
            size,
            seed,
            solution: grid,
            colors,
            rowClues: clues.rowClues,
            colClues: clues.colClues,
            random: true
        };
    }

    function newSeed() {
        return (Math.floor(Math.random() * 0x7fffffff) ^ Date.now()) >>> 0;
    }

    function modelById(id) {
        const m = /^rand(\d+)$/.exec(id);
        if (m) {
            const size = parseInt(m[1], 10);
            if (SIZES.indexOf(size) === -1) return null;
            let seed = randomSeeds[size];
            if (typeof seed !== 'number') {
                seed = newSeed();
                randomSeeds[size] = seed;
                lsSet(LS.RANDOM, JSON.stringify(randomSeeds));
            }
            return randomModel(size, seed);
        }
        const p = PUZZLES.find((q) => q.id === id);
        return p ? bundledModel(p) : null;
    }

    function lineSum(clue) {
        let s = 0;
        for (let i = 0; i < clue.length; i++) s += clue[i];
        return s;
    }

    let activeScene = null;

    // Desktop layout (css/desktop-fit.css in the hub): the space kept for the board, or
    // null on phones and tablets, where the board is sized as before.
    const FIT_QUERY = '(min-width: 1000px) and (min-height: 560px) and (min-aspect-ratio: 5/4) and (hover: hover) and (pointer: fine)';
    function fitBoardArea() {
        if (!window.matchMedia(FIT_QUERY).matches) return null;
        const style = getComputedStyle(document.querySelector('.fit-root'));
        const column = parseFloat(String(style.gridTemplateColumns).split(' ')[1]);
        if (!column) return null;
        // Less the padding above and below, the drop shadow and the 4px frame.
        return { w: column - 8, h: window.innerHeight - 2 * parseFloat(style.paddingTop) - 14 };
    }

    class PixelLogicScene extends Phaser.Scene {
        constructor() {
            super('PixelLogicScene');
            this.puzzle = null;
            this.cells = null;
            this.mode = FILL;
            this.undoStack = [];
            this.stroke = null;
            this.pending = null;
            this.keyStroke = false;
            this.hoverR = -1;
            this.hoverC = -1;
            this.cursorR = 0;
            this.cursorC = 0;
            this.kbActive = false;
            this.rowOk = [];
            this.colOk = [];
            this.rowOver = [];
            this.colOver = [];
            this.elapsed = 0;
            this.started = false;
            this.solved = false;
            this.reveal = 0;
            this.mistakes = 0;
            this.dirty = true;
            this.lastSoundAt = 0;
            this.clueTexts = { rows: [], cols: [] };
            this.layoutInfo = null;
        }

        create() {
            activeScene = this;
            this.cameras.main.setBackgroundColor('#ffffff');
            if (this.input.mouse) this.input.mouse.disableContextMenu();

            this.gfx = this.add.graphics();
            this.clueLayer = this.add.container(0, 0);
            this.fxLayer = this.add.container(0, 0);

            this.input.on('pointerdown', this.onPointerDown, this);
            this.input.on('pointermove', this.onPointerMove, this);
            this.input.on('pointerup', this.onPointerUp, this);
            this.input.on('pointerupoutside', this.onPointerUp, this);
            this.input.on('gameout', () => {
                if (!this.stroke) {
                    this.hoverR = -1;
                    this.hoverC = -1;
                    this.dirty = true;
                }
            });

            this.time.addEvent({
                delay: 1000,
                loop: true,
                callback: this.tick,
                callbackScope: this
            });

            const last = lsGet(LS.LAST, 'heart');
            this.loadPuzzle(modelById(last) || modelById('heart'));
        }

        // ── Puzzle lifecycle ──
        loadPuzzle(model) {
            this.saveState();
            this.cancelPending();
            this.stroke = null;
            this.keyStroke = false;
            this.tweens.killTweensOf(this);
            overlayEl.classList.remove('active');

            this.puzzle = model;
            const n = model.size;
            this.cells = new Uint8Array(n * n);
            this.undoStack = [];
            this.elapsed = 0;
            this.mistakes = 0;
            this.started = false;
            this.solved = false;
            this.reveal = 0;
            this.cursorR = Math.min(this.cursorR, n - 1);
            this.cursorC = Math.min(this.cursorC, n - 1);

            const saved = progress[model.id];
            if (saved && !saved.solved && typeof saved.g === 'string' && saved.g.length === n * n &&
                (!model.random || saved.s === model.seed)) {
                for (let i = 0; i < n * n; i++) {
                    const v = saved.g.charCodeAt(i) - 48;
                    this.cells[i] = v === FILL || v === MARK ? v : EMPTY;
                }
                this.elapsed = saved.t || 0;
                this.mistakes = saved.m || 0;
                this.started = this.elapsed > 0 || saved.g.indexOf('1') !== -1 || saved.g.indexOf('2') !== -1;
            }

            lsSet(LS.LAST, model.id);
            selectedSize = n;
            this.recomputeAllLines();
            this.layout();
            this.updateHud();
            renderPicker();
        }

        stateString() {
            let s = '';
            for (let i = 0; i < this.cells.length; i++) s += String(this.cells[i]);
            return s;
        }

        saveState() {
            if (!this.puzzle || !this.cells) return;
            const id = this.puzzle.id;
            const prev = progress[id] || {};
            if (this.solved) return; // solved state is written once in onSolved()
            const hasWork = this.cells.some((v) => v !== EMPTY);
            if (!hasWork && this.elapsed === 0) {
                if (prev.g) {
                    delete prev.g;
                    delete prev.t;
                    delete prev.m;
                    progress[id] = prev;
                    saveProgressStore();
                }
                return;
            }
            progress[id] = Object.assign(prev, {
                g: this.stateString(),
                t: Math.floor(this.elapsed),
                m: this.mistakes,
                solved: false
            });
            if (this.puzzle.random) progress[id].s = this.puzzle.seed;
            saveProgressStore();
        }

        tick() {
            if (!this.started || this.solved || document.hidden) return;
            this.elapsed += 1;
            timerEl.textContent = fmtTime(this.elapsed);
            if (this.elapsed % 10 === 0) this.saveState();
        }

        updateHud() {
            const p = this.puzzle;
            const saved = progress[p.id];
            const known = p.random || (saved && saved.best != null) || this.solved;
            puzzleNameEl.textContent = p.random ? `🎲 ${p.size}×${p.size}` : `#${p.number} ${known ? p.name : '???'}`;
            timerEl.textContent = fmtTime(this.elapsed);
            mistakesEl.textContent = checkMode ? String(this.mistakes) : 'off';
            mistakesEl.classList.toggle('has-mistakes', checkMode && this.mistakes > 0);
            bestEl.textContent = saved && saved.best != null ? fmtTime(saved.best) : '—';
            undoBtn.disabled = this.solved || this.undoStack.length === 0;
        }

        // ── Clue bookkeeping ──
        rowLine(r) {
            const n = this.puzzle.size;
            const line = [];
            for (let c = 0; c < n; c++) line.push(this.cells[r * n + c] === FILL);
            return line;
        }

        colLine(c) {
            const n = this.puzzle.size;
            const line = [];
            for (let r = 0; r < n; r++) line.push(this.cells[r * n + c] === FILL);
            return line;
        }

        evalRow(r) {
            const line = this.rowLine(r);
            const clue = this.puzzle.rowClues[r];
            this.rowOk[r] = sameClue(lineClue(line), clue);
            this.rowOver[r] = line.filter(Boolean).length > lineSum(clue);
        }

        evalCol(c) {
            const line = this.colLine(c);
            const clue = this.puzzle.colClues[c];
            this.colOk[c] = sameClue(lineClue(line), clue);
            this.colOver[c] = line.filter(Boolean).length > lineSum(clue);
        }

        recomputeAllLines() {
            const n = this.puzzle.size;
            this.rowOk = new Array(n);
            this.colOk = new Array(n);
            this.rowOver = new Array(n);
            this.colOver = new Array(n);
            for (let i = 0; i < n; i++) {
                this.evalRow(i);
                this.evalCol(i);
            }
        }

        isSolvedNow() {
            for (let i = 0; i < this.puzzle.size; i++) {
                if (!this.rowOk[i] || !this.colOk[i]) return false;
            }
            return true;
        }

        // ── Layout ──
        computeLayout() {
            const n = this.puzzle.size;
            const rowSlots = Math.max(1, ...this.puzzle.rowClues.map((c) => c.length));
            const colSlots = Math.max(1, ...this.puzzle.colClues.map((c) => c.length));
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            // Short landscape screens (phones on their side): the board sits
            // on the left and is sized by height; see the last CSS block.
            const landscape = LANDSCAPE_MQ.matches;
            const mobile = vw <= 600 || landscape;
            const fit = fitBoardArea();
            let availW;
            let availH;
            if (landscape) {
                // Right column: at least 280px or 40% of the width.
                const side = Math.max(280, Math.round(vw * 0.4));
                availW = Math.max(160, vw - side - 24 - 14 - 8);
                availH = Math.max(160, vh - 16 - 8);
            } else if (vw <= 600) {
                // Phones: body side padding (2 x 4px) + board border (2 x 4px) + 2px slack.
                availW = Math.max(260, vw - 18);
                availH = Infinity;
            } else if (fit) {
                availW = fit.w;
                availH = fit.h;
            } else {
                availW = Math.min(860, vw - 64);
                availH = Math.max(300, vh - 400);
            }
            const unitsW = n + rowSlots * SLOT_K + 0.5;
            const unitsH = n + colSlots * SLOT_K + 0.5;
            let maxCell = n <= 5 ? 64 : n <= 10 ? 48 : 40;
            if (fit && !mobile) maxCell = n <= 5 ? 130 : n <= 10 ? 86 : 60;
            const cell = Phaser.Math.Clamp(Math.floor(Math.min(availW / unitsW, availH / unitsH)), landscape ? 12 : 16, maxCell);
            const slot = cell * SLOT_K;
            const gridX = Math.round(rowSlots * slot + cell * 0.4);
            const gridY = Math.round(colSlots * slot + cell * 0.4);
            return {
                n,
                cell,
                slot,
                gridX,
                gridY,
                width: gridX + n * cell + 3,
                height: gridY + n * cell + 3,
                fontSize: mobile ? Math.max(11, Math.round(cell * 0.56)) : Math.max(10, Math.round(cell * 0.5))
            };
        }

        layout() {
            const L = this.computeLayout();
            this.layoutInfo = L;
            if (this.scale.width !== L.width || this.scale.height !== L.height) {
                this.scale.resize(L.width, L.height);
            }

            this.clueLayer.removeAll(true);
            this.clueTexts = { rows: [], cols: [] };
            const style = {
                fontFamily: 'Inter, sans-serif',
                fontStyle: '800',
                fontSize: `${L.fontSize}px`,
                color: '#111111'
            };

            for (let r = 0; r < L.n; r++) {
                const clue = this.puzzle.rowClues[r].length ? this.puzzle.rowClues[r] : [0];
                const texts = [];
                const y = L.gridY + r * L.cell + L.cell / 2;
                for (let i = 0; i < clue.length; i++) {
                    const x = L.gridX - L.cell * 0.2 - (clue.length - 1 - i) * L.slot - L.slot / 2;
                    const t = this.add.text(x, y, String(clue[i]), style).setOrigin(0.5, 0.5);
                    this.clueLayer.add(t);
                    texts.push(t);
                }
                this.clueTexts.rows.push(texts);
            }

            for (let c = 0; c < L.n; c++) {
                const clue = this.puzzle.colClues[c].length ? this.puzzle.colClues[c] : [0];
                const texts = [];
                const x = L.gridX + c * L.cell + L.cell / 2;
                for (let i = 0; i < clue.length; i++) {
                    const y = L.gridY - L.cell * 0.2 - (clue.length - 1 - i) * L.slot - L.slot / 2;
                    const t = this.add.text(x, y, String(clue[i]), style).setOrigin(0.5, 0.5);
                    this.clueLayer.add(t);
                    texts.push(t);
                }
                this.clueTexts.cols.push(texts);
            }

            this.dirty = true;
        }

        relayout() {
            if (!this.puzzle) return;
            this.layout();
        }

        // ── Drawing ──
        update() {
            if (this.dirty) {
                this.dirty = false;
                this.draw();
            }
        }

        styleClues(texts, ok, over, hot) {
            const color = over ? '#e8103a' : hot ? '#6d28d9' : '#111111';
            for (let i = 0; i < texts.length; i++) {
                texts[i].setColor(color);
                texts[i].setAlpha(this.solved ? Math.max(0.15, 1 - this.reveal) * 0.35 : ok ? 0.3 : 1);
            }
        }

        draw() {
            const g = this.gfx;
            const L = this.layoutInfo;
            if (!L) return;
            const { n, cell, gridX, gridY } = L;
            const gridW = n * cell;
            const showHover = !this.solved && this.hoverR >= 0 && this.hoverC >= 0;

            g.clear();
            g.fillStyle(COLORS.bg, 1);
            g.fillRect(0, 0, L.width, L.height);

            // Clue panels, shaded in bands of five
            for (let i = 0; i < n; i++) {
                const band = Math.floor(i / 5) % 2 === 0 ? COLORS.clueBg : COLORS.clueBgAlt;
                g.fillStyle(band, 1);
                g.fillRect(gridX + i * cell, 0, cell, gridY - 2);
                g.fillRect(0, gridY + i * cell, gridX - 2, cell);
            }

            if (showHover) {
                g.fillStyle(COLORS.hover, 1);
                g.fillRect(0, gridY + this.hoverR * cell, gridX + gridW, cell);
                g.fillRect(gridX + this.hoverC * cell, 0, cell, gridY + gridW);
            }

            // Cells
            const inset = Math.max(1, Math.round(cell * 0.06));
            const markW = Math.max(1.5, cell * 0.08);
            for (let r = 0; r < n; r++) {
                for (let c = 0; c < n; c++) {
                    const x = gridX + c * cell;
                    const y = gridY + r * cell;
                    const v = this.cells[r * n + c];

                    if (this.solved) {
                        const shown = (r + c) / (2 * n - 1) < this.reveal;
                        const col = this.puzzle.colors[r][c];
                        if (col != null) {
                            g.fillStyle(shown ? col : COLORS.filled, 1);
                            g.fillRect(x, y, cell, cell);
                        }
                        continue;
                    }

                    if (this.pending && this.pending.r === r && this.pending.c === c) {
                        g.fillStyle(COLORS.pending, 1);
                        g.fillRect(x + 1, y + 1, cell - 2, cell - 2);
                    }

                    if (v === FILL) {
                        g.fillStyle(COLORS.filled, 1);
                        g.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2);
                    } else if (v === MARK) {
                        const p = cell * 0.3;
                        g.lineStyle(markW, COLORS.mark, 1);
                        g.lineBetween(x + p, y + p, x + cell - p, y + cell - p);
                        g.lineBetween(x + cell - p, y + p, x + p, y + cell - p);
                    }
                }
            }

            // Grid lines
            const gridAlpha = this.solved ? Math.max(0, 1 - this.reveal) : 1;
            if (gridAlpha > 0) {
                g.lineStyle(1, COLORS.thin, gridAlpha);
                for (let i = 1; i < n; i++) {
                    if (i % 5 === 0) continue;
                    g.lineBetween(gridX + i * cell, gridY, gridX + i * cell, gridY + gridW);
                    g.lineBetween(gridX, gridY + i * cell, gridX + gridW, gridY + i * cell);
                }
                g.lineStyle(2, COLORS.ink, gridAlpha);
                for (let i = 5; i < n; i += 5) {
                    g.lineBetween(gridX + i * cell, 0, gridX + i * cell, gridY + gridW);
                    g.lineBetween(0, gridY + i * cell, gridX + gridW, gridY + i * cell);
                }
            }
            g.lineStyle(3, COLORS.ink, 1);
            g.strokeRect(gridX, gridY, gridW, gridW);

            if (this.kbActive && !this.solved) {
                g.lineStyle(3, COLORS.cursor, 1);
                g.strokeRect(gridX + this.cursorC * cell + 1.5, gridY + this.cursorR * cell + 1.5, cell - 3, cell - 3);
            }

            for (let r = 0; r < n; r++) {
                this.styleClues(this.clueTexts.rows[r], this.rowOk[r], this.rowOver[r], showHover && r === this.hoverR);
            }
            for (let c = 0; c < n; c++) {
                this.styleClues(this.clueTexts.cols[c], this.colOk[c], this.colOver[c], showHover && c === this.hoverC);
            }
        }

        flashCell(r, c) {
            const L = this.layoutInfo;
            const rect = this.add.rectangle(L.gridX + c * L.cell, L.gridY + r * L.cell, L.cell, L.cell, COLORS.error, 0.6)
                .setOrigin(0, 0);
            this.fxLayer.add(rect);
            if (noMotion()) {
                this.time.delayedCall(250, () => rect.destroy());
            } else {
                this.tweens.add({ targets: rect, alpha: 0, duration: 450, onComplete: () => rect.destroy() });
            }
        }

        // ── Input ──
        cellAt(x, y, clamp) {
            const L = this.layoutInfo;
            if (!L) return null;
            let c = Math.floor((x - L.gridX) / L.cell);
            let r = Math.floor((y - L.gridY) / L.cell);
            if (clamp) {
                c = Phaser.Math.Clamp(c, 0, L.n - 1);
                r = Phaser.Math.Clamp(r, 0, L.n - 1);
                return { r, c };
            }
            if (r < 0 || c < 0 || r >= L.n || c >= L.n) return null;
            return { r, c };
        }

        onPointerDown(pointer) {
            if (this.solved || overlayEl.classList.contains('active')) return;
            const cell = this.cellAt(pointer.x, pointer.y, false);
            if (!cell) return;
            this.kbActive = false;
            this.setHover(cell.r, cell.c);

            if (pointer.rightButtonDown()) {
                this.beginStroke(cell.r, cell.c, this.mode === FILL ? MARK : FILL);
                return;
            }
            if (pointer.button !== 0 && !pointer.wasTouch) return;

            if (pointer.wasTouch || pointer.pointerType === 'touch') {
                this.cancelPending();
                const pend = { id: pointer.id, r: cell.r, c: cell.c, fired: false, timer: null };
                pend.timer = this.time.delayedCall(LONG_PRESS_MS, () => {
                    if (this.pending !== pend) return;
                    pend.fired = true;
                    this.pending = null;
                    if (navigator.vibrate && !noMotion()) {
                        try { navigator.vibrate(12); } catch (_) { /* unsupported */ }
                    }
                    this.beginStroke(pend.r, pend.c, this.mode === FILL ? MARK : FILL);
                });
                this.pending = pend;
                this.dirty = true;
                return;
            }

            this.beginStroke(cell.r, cell.c, this.mode);
        }

        onPointerMove(pointer) {
            if (this.pending && pointer.id === this.pending.id) {
                const cell = this.cellAt(pointer.x, pointer.y, true);
                if (cell.r !== this.pending.r || cell.c !== this.pending.c) {
                    const p = this.pending;
                    this.cancelPending();
                    this.beginStroke(p.r, p.c, this.mode);
                    this.extendStroke(cell.r, cell.c);
                }
                return;
            }

            if (this.stroke && pointer.isDown) {
                const cell = this.cellAt(pointer.x, pointer.y, true);
                this.extendStroke(cell.r, cell.c);
                return;
            }

            if (!pointer.wasTouch) {
                const cell = this.cellAt(pointer.x, pointer.y, false);
                if (cell) this.setHover(cell.r, cell.c);
                else this.setHover(-1, -1);
            }
        }

        onPointerUp(pointer) {
            if (this.pending && pointer.id === this.pending.id) {
                const p = this.pending;
                this.cancelPending();
                this.beginStroke(p.r, p.c, this.mode);
            }
            if (this.stroke && !this.keyStroke) this.endStroke();
            if (pointer.wasTouch) this.setHover(-1, -1);
        }

        cancelPending() {
            if (!this.pending) return;
            if (this.pending.timer) this.pending.timer.remove(false);
            this.pending = null;
            this.dirty = true;
        }

        setHover(r, c) {
            if (r === this.hoverR && c === this.hoverC) return;
            this.hoverR = r;
            this.hoverC = c;
            this.dirty = true;
        }

        setMode(mode) {
            this.mode = mode;
            modeFillBtn.classList.toggle('active', mode === FILL);
            modeMarkBtn.classList.toggle('active', mode === MARK);
            modeFillBtn.setAttribute('aria-checked', mode === FILL ? 'true' : 'false');
            modeMarkBtn.setAttribute('aria-checked', mode === MARK ? 'true' : 'false');
        }

        // ── Strokes ──
        beginStroke(r, c, action) {
            if (this.solved) return;
            if (this.stroke) this.endStroke();
            const n = this.puzzle.size;
            const start = this.cells[r * n + c];
            this.stroke = {
                action,
                target: start === action ? EMPTY : action,
                r0: r,
                c0: c,
                axis: null,
                lastR: r,
                lastC: c,
                changes: new Map(),
                dead: false
            };
            if (!this.started) {
                this.started = true;
            }
            this.applyCell(r, c, true);
        }

        extendStroke(r, c) {
            const s = this.stroke;
            if (!s || s.dead) return;
            if (r === s.lastR && c === s.lastC) return;
            if (!s.axis) {
                if (r === s.r0 && c === s.c0) return;
                s.axis = Math.abs(r - s.r0) > Math.abs(c - s.c0) ? 'col' : 'row';
            }
            const tr = s.axis === 'col' ? r : s.r0;
            const tc = s.axis === 'row' ? c : s.c0;
            s.lastR = r;
            s.lastC = c;
            this.setHover(tr, tc);
            const steps = Math.max(Math.abs(tr - s.r0), Math.abs(tc - s.c0));
            const dr = Math.sign(tr - s.r0);
            const dc = Math.sign(tc - s.c0);
            for (let i = 1; i <= steps && !s.dead; i++) {
                this.applyCell(s.r0 + dr * i, s.c0 + dc * i, false);
            }
        }

        applyCell(r, c, force) {
            const s = this.stroke;
            if (!s || s.dead) return;
            const n = this.puzzle.size;
            const idx = r * n + c;
            const cur = this.cells[idx];
            let next;

            if (s.target === EMPTY) {
                if (cur !== s.action) return;
                next = EMPTY;
            } else {
                if (cur === s.target) return;
                if (cur !== EMPTY && !force) return;
                next = s.target;
                if (checkMode) {
                    const shouldFill = this.puzzle.solution[r][c];
                    if (next === FILL && !shouldFill) {
                        next = MARK;
                        s.dead = true;
                    } else if (next === MARK && shouldFill) {
                        next = FILL;
                        s.dead = true;
                    }
                    if (s.dead) {
                        this.mistakes += 1;
                        this.flashCell(r, c);
                        play('error');
                        this.updateHud();
                    }
                }
            }

            if (!s.changes.has(idx)) s.changes.set(idx, cur);
            this.cells[idx] = next;

            const wasRow = this.rowOk[r];
            const wasCol = this.colOk[c];
            this.evalRow(r);
            this.evalCol(c);
            this.dirty = true;

            if (!s.dead) {
                const now = this.time.now;
                if ((!wasRow && this.rowOk[r] && this.puzzle.rowClues[r].length) ||
                    (!wasCol && this.colOk[c] && this.puzzle.colClues[c].length)) {
                    play('line');
                    this.lastSoundAt = now;
                } else if (now - this.lastSoundAt > 35) {
                    play(next === FILL ? 'fill' : next === MARK ? 'mark' : 'erase');
                    this.lastSoundAt = now;
                }
            }

            if (this.isSolvedNow()) {
                this.endStroke();
                this.onSolved();
            }
        }

        endStroke() {
            const s = this.stroke;
            this.stroke = null;
            this.keyStroke = false;
            if (!s) return;
            if (s.changes.size) {
                this.undoStack.push(Array.from(s.changes.entries()));
                if (this.undoStack.length > 300) this.undoStack.shift();
                if (!this.solved) this.saveState();
                this.updateHud();
                renderPickerSoon();
            }
        }

        undo() {
            if (this.solved || !this.undoStack.length) return;
            if (this.stroke) this.endStroke();
            const changes = this.undoStack.pop();
            for (let i = changes.length - 1; i >= 0; i--) {
                this.cells[changes[i][0]] = changes[i][1];
            }
            this.recomputeAllLines();
            this.dirty = true;
            if (this.isSolvedNow()) {
                this.onSolved();
                return;
            }
            this.saveState();
            this.updateHud();
            play('erase');
        }

        clearGrid() {
            if (this.solved) return;
            if (this.stroke) this.endStroke();
            const changes = [];
            for (let i = 0; i < this.cells.length; i++) {
                if (this.cells[i] !== EMPTY) {
                    changes.push([i, this.cells[i]]);
                    this.cells[i] = EMPTY;
                }
            }
            if (!changes.length) return;
            this.undoStack.push(changes);
            this.recomputeAllLines();
            this.saveState();
            this.updateHud();
            this.dirty = true;
            play('erase');
            renderPickerSoon();
        }

        // ── Keyboard ──
        onKeyDown(e) {
            if (!this.puzzle || overlayEl.classList.contains('active')) return;
            const tag = e.target && e.target.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            const key = e.key;
            const n = this.puzzle.size;

            if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'Z')) {
                e.preventDefault();
                this.undo();
                return;
            }
            if (e.ctrlKey || e.metaKey || e.altKey) return;

            const moves = {
                ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
                w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1],
                W: [-1, 0], S: [1, 0], A: [0, -1], D: [0, 1]
            };
            if (moves[key]) {
                if (this.solved) return;
                e.preventDefault();
                if (!this.kbActive) {
                    this.kbActive = true;
                    this.dirty = true;
                    return;
                }
                this.cursorR = Phaser.Math.Clamp(this.cursorR + moves[key][0], 0, n - 1);
                this.cursorC = Phaser.Math.Clamp(this.cursorC + moves[key][1], 0, n - 1);
                this.setHover(this.cursorR, this.cursorC);
                if (this.stroke && this.keyStroke) this.extendStroke(this.cursorR, this.cursorC);
                this.dirty = true;
                return;
            }

            const onButton = tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY';
            let action = null;
            if ((key === ' ' || key === 'Enter') && !onButton) action = FILL;
            else if (key === 'f' || key === 'F') action = FILL;
            else if (key === 'x' || key === 'X' || key === 'm' || key === 'M') action = MARK;
            else if (key === 'u' || key === 'U') {
                this.undo();
                return;
            }
            if (action === null || this.solved) return;
            e.preventDefault();
            if (e.repeat) return;
            this.kbActive = true;
            this.setHover(this.cursorR, this.cursorC);
            this.beginStroke(this.cursorR, this.cursorC, action);
            this.keyStroke = true;
        }

        onKeyUp(e) {
            if (!this.keyStroke) return;
            const k = e.key;
            if (k === ' ' || k === 'Enter' || k === 'f' || k === 'F' || k === 'x' || k === 'X' || k === 'm' || k === 'M') {
                this.endStroke();
            }
        }

        // ── Solve ──
        onSolved() {
            this.solved = true;
            this.cancelPending();
            this.kbActive = false;
            this.hoverR = -1;
            this.hoverC = -1;
            const p = this.puzzle;
            const prev = progress[p.id] || {};
            const time = Math.max(1, Math.floor(this.elapsed));
            const isBest = prev.best == null || time < prev.best;
            progress[p.id] = {
                solved: true,
                best: isBest ? time : prev.best,
                bm: isBest ? this.mistakes : prev.bm
            };
            saveProgressStore();
            if (p.random) {
                randomSolved += 1;
                lsSet(LS.RANDOM_SOLVED, String(randomSolved));
            }
            this.updateHud();
            renderPicker();
            play('solve');

            const finish = () => {
                this.reveal = 1;
                this.dirty = true;
                this.time.delayedCall(noMotion() ? 150 : 500, () => {
                    if (this.solved && this.puzzle === p) this.showSolvedOverlay(time, isBest);
                });
            };
            if (noMotion()) {
                finish();
            } else {
                this.reveal = 0;
                this.tweens.add({
                    targets: this,
                    reveal: 1,
                    duration: 900 + p.size * 40,
                    ease: 'Sine.easeInOut',
                    onUpdate: () => { this.dirty = true; },
                    onComplete: finish
                });
            }
        }

        showSolvedOverlay(time, isBest) {
            const p = this.puzzle;
            const saved = progress[p.id] || {};
            overlayMsgEl.textContent = p.random ? 'Solved! 🎉' : `${p.name}! 🎉`;
            overlayMsgEl.style.color = '#6d28d9';
            const bits = [`Time ${fmtTime(time)}`];
            if (checkMode) bits.push(`${this.mistakes} mistake${this.mistakes === 1 ? '' : 's'}`);
            bits.push(isBest ? 'New best!' : `Best ${fmtTime(saved.best)}`);
            overlayTimeEl.textContent = bits.join(' · ');

            overlayPicEl.innerHTML = '';
            const px = Math.max(6, Math.floor(120 / p.size));
            const canvas = document.createElement('canvas');
            canvas.width = p.size * px;
            canvas.height = p.size * px;
            const ctx = canvas.getContext('2d');
            for (let r = 0; r < p.size; r++) {
                for (let c = 0; c < p.size; c++) {
                    const col = p.colors[r][c];
                    if (col == null) continue;
                    ctx.fillStyle = intToCss(col);
                    ctx.fillRect(c * px, r * px, px, px);
                }
            }
            overlayPicEl.appendChild(canvas);
            nextBtn.textContent = p.random ? 'New Random' : 'Next Puzzle';
            overlayEl.classList.add('active');
        }

        nextPuzzle() {
            const p = this.puzzle;
            if (p.random) {
                randomSeeds[p.size] = newSeed();
                lsSet(LS.RANDOM, JSON.stringify(randomSeeds));
                delete progress[p.id];
                saveProgressStore();
                this.loadPuzzle(modelById(p.id));
                return;
            }
            const order = PUZZLES.slice();
            const start = order.findIndex((q) => q.id === p.id);
            for (let k = 1; k <= order.length; k++) {
                const q = order[(start + k) % order.length];
                if (!(progress[q.id] && progress[q.id].best != null)) {
                    this.loadPuzzle(bundledModel(q));
                    return;
                }
            }
            // Everything solved: go to a random puzzle of the same size.
            this.loadPuzzle(modelById(`rand${p.size}`));
        }
    }

    // ── Picker (DOM) ──
    let selectedSize = 5;
    let pickerTimer = null;

    function setPickerOpen(open) {
        const was = pickerEl.classList.contains('open');
        pickerEl.classList.toggle('open', open);
        pickerToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    function renderPickerSoon() {
        clearTimeout(pickerTimer);
        pickerTimer = setTimeout(renderPicker, 150);
    }

    function chip(label, sub, classes, onClick) {
        const b = document.createElement('button');
        b.className = `puzzle-chip ${classes}`.trim();
        const main = document.createElement('span');
        main.textContent = label;
        const s = document.createElement('span');
        s.className = 'chip-sub';
        s.textContent = sub;
        b.appendChild(main);
        b.appendChild(s);
        b.addEventListener('click', () => {
            play('click');
            onClick();
        });
        return b;
    }

    function renderPicker() {
        const scene = activeScene;
        const currentId = scene && scene.puzzle ? scene.puzzle.id : null;
        sizeTabs.forEach((t) => {
            const on = parseInt(t.dataset.size, 10) === selectedSize;
            t.classList.toggle('active', on);
            t.setAttribute('aria-pressed', on ? 'true' : 'false');
        });

        listEl.innerHTML = '';
        const list = PUZZLES.filter((q) => q.size === selectedSize);
        list.forEach((q, i) => {
            const saved = progress[q.id];
            const solved = saved && saved.best != null;
            const inProgress = (scene && currentId === q.id && !scene.solved && scene.cells && scene.cells.some((v) => v !== EMPTY)) ||
                (saved && saved.g && !saved.solved);
            const classes = [solved ? 'solved' : '', inProgress ? 'in-progress' : '', currentId === q.id ? 'current' : ''].join(' ');
            const label = `#${i + 1} ${solved ? q.name : '???'}`;
            const sub = inProgress ? 'in progress' : solved ? `✓ ${fmtTime(saved.best)}` : 'new';
            listEl.appendChild(chip(label, sub, classes, () => {
                if (scene && currentId !== q.id) scene.loadPuzzle(bundledModel(q));
                setPickerOpen(false);
            }));
        });

        const rid = `rand${selectedSize}`;
        const isCurrent = currentId === rid;
        const rsaved = progress[rid];
        const rProgress = rsaved && rsaved.g && !rsaved.solved;
        const rsub = isCurrent ? 'tap for new' : rProgress ? 'in progress' : `${randomSolved} solved`;
        listEl.appendChild(chip('🎲 Random', rsub, `random ${isCurrent ? 'current' : ''}`, () => {
            if (!scene) return;
            if (isCurrent) {
                scene.nextPuzzle();
            } else {
                scene.loadPuzzle(modelById(rid));
            }
            setPickerOpen(false);
        }));
    }

    // Picking a size loads a puzzle of that size straight away: the one
    // already in progress, else the first unsolved one, else a random one.
    function firstPuzzleOfSize(size) {
        const list = PUZZLES.filter((q) => q.size === size);
        const started = list.find((q) => progress[q.id] && progress[q.id].g && !progress[q.id].solved && progress[q.id].best == null);
        if (started) return bundledModel(started);
        const fresh = list.find((q) => !(progress[q.id] && progress[q.id].best != null));
        if (fresh) return bundledModel(fresh);
        return modelById(`rand${size}`);
    }

    sizeTabs.forEach((t) => {
        t.addEventListener('click', () => {
            const size = parseInt(t.dataset.size, 10);
            selectedSize = size;
            play('click');
            const scene = activeScene;
            if (scene && scene.puzzle && scene.puzzle.size !== size) {
                scene.loadPuzzle(firstPuzzleOfSize(size));
            }
            renderPicker();
        });
    });

    // On phones the puzzle list folds away so the board gets the room.
    pickerToggle.addEventListener('click', () => {
        play('click');
        setPickerOpen(!pickerEl.classList.contains('open'));
    });

    function syncCheckBtn() {
        checkBtn.textContent = `✓ Check: ${checkMode ? 'On' : 'Off'}`;
        checkBtn.setAttribute('aria-pressed', checkMode ? 'true' : 'false');
    }

    modeFillBtn.addEventListener('click', () => { if (activeScene) activeScene.setMode(FILL); play('click'); });
    modeMarkBtn.addEventListener('click', () => { if (activeScene) activeScene.setMode(MARK); play('click'); });
    undoBtn.addEventListener('click', () => { if (activeScene) activeScene.undo(); });
    restartBtn.addEventListener('click', () => { if (activeScene) activeScene.clearGrid(); });
    checkBtn.addEventListener('click', () => {
        checkMode = !checkMode;
        lsSet(LS.CHECK, checkMode ? '1' : '0');
        syncCheckBtn();
        play('click');
        if (activeScene && activeScene.puzzle) activeScene.updateHud();
    });
    nextBtn.addEventListener('click', () => { if (activeScene) activeScene.nextPuzzle(); });
    closeBtn.addEventListener('click', () => {
        overlayEl.classList.remove('active');
        play('click');
    });
    syncCheckBtn();

    // Mouse/touch clicks should not leave a button focused, or Space would
    // re-press it instead of filling the cell under the keyboard cursor.
    document.addEventListener('click', (e) => {
        const el = e.target && e.target.closest ? e.target.closest('button') : null;
        if (el && e.detail > 0) el.blur();
    });
    stageEl.addEventListener('pointerdown', () => {
        const el = document.activeElement;
        if (el && el !== document.body && el.blur) el.blur();
    });

    window.addEventListener('keydown', (e) => { if (activeScene) activeScene.onKeyDown(e); });
    window.addEventListener('keyup', (e) => { if (activeScene) activeScene.onKeyUp(e); });
    document.addEventListener('visibilitychange', () => { if (activeScene) activeScene.saveState(); });
    window.addEventListener('pagehide', () => { if (activeScene) activeScene.saveState(); });

    const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: stageEl,
        width: 320,
        height: 320,
        backgroundColor: '#ffffff',
        antialias: true,
        input: {
            mouse: { capture: true },
            touch: { capture: true }
        },
        scene: [PixelLogicScene]
    });

    let resizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            if (activeScene) activeScene.relayout();
        }, 120);
    });

    window.__pixelPhaserGame = game;
})();
