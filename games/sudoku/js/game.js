import Phaser from 'phaser';
import {
    DIFFICULTIES,
    PEERS,
    rowOf,
    colOf,
    boxOf,
    generate,
    findConflicts,
    isSolved
} from './sudoku-engine.js';

(() => {
    'use strict';

    const MAX_HINTS = 3;
    const DPR = Math.min(2, window.devicePixelRatio || 1);
    const LS_SAVE = 'sudoku:save';
    const LS_CONFLICTS = 'sudoku:conflicts';
    const LS_BEST = (d) => `sudoku:best:${d}`;

    const COLORS = {
        cell: 0xffffff,
        peer: 0xecfdf5,
        same: 0xa7f3d0,
        selected: 0x6ee7b7,
        conflict: 0xffd5dc,
        flash: 0xfde68a,
        thin: 0xb8c4bf,
        thick: 0x111111
    };
    const TEXT = {
        given: '#111111',
        user: '#0e7490',
        hint: '#7c3aed',
        conflict: '#e8103a',
        note: '#4b5563',
        noteMatch: '#047857'
    };

    const $ = (id) => document.getElementById(id);
    const stageEl = $('game-stage');
    const timerEl = $('timer');
    const bestEl = $('best');
    const diffLabelEl = $('difficulty-label');
    const pauseBtn = $('pause-btn');
    const pausedOverlay = $('paused-overlay');
    const resumeBtn = $('resume-btn');
    const undoBtn = $('undo-btn');
    const eraseBtn = $('erase-btn');
    const notesBtn = $('notes-btn');
    const notesStateEl = $('notes-state');
    const hintBtn = $('hint-btn');
    const hintsLeftEl = $('hints-left');
    const conflictsBtn = $('conflicts-btn');
    const conflictsStateEl = $('conflicts-state');
    const newBtn = $('new-btn');
    const numpadEl = $('numpad');
    const numBtns = Array.from(numpadEl.querySelectorAll('.num-btn'));
    const startOverlay = $('start-overlay');
    const continueBtn = $('continue-btn');
    const cancelNewBtn = $('cancel-new-btn');
    const winOverlay = $('win-overlay');
    const winTimeEl = $('win-time');
    const winBestEl = $('win-best');
    const playAgainBtn = $('play-again-btn');

    const lsGet = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
    const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
    const lsDel = (k) => { try { localStorage.removeItem(k); } catch (_) {} };

    const sound = (name) => {
        if (window.sudokuSound && window.sudokuSound.play) window.sudokuSound.play(name);
    };
    const motionOn = () => !window._sudokuNoMotion &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const fmtTime = (s) => {
        s = Math.floor(s);
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const sec = s % 60;
        const mm = String(m).padStart(2, '0');
        const ss = String(sec).padStart(2, '0');
        return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
    };

    // ── Game state ──
    const state = {
        active: false,      // a puzzle is loaded
        finished: false,
        paused: false,
        menuOpen: true,     // start overlay visible
        difficulty: 'easy',
        puzzle: new Array(81).fill(0),
        solution: new Array(81).fill(0),
        values: new Array(81).fill(0),
        notes: new Array(81).fill(0),
        hinted: new Set(),
        selected: -1,
        notesMode: false,
        showConflicts: lsGet(LS_CONFLICTS) !== '0',
        hintsLeft: MAX_HINTS,
        elapsed: 0,
        undo: []
    };

    const isLocked = (i) => state.puzzle[i] !== 0 || state.hinted.has(i);

    let scene = null;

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

    class SudokuScene extends Phaser.Scene {
        constructor() {
            super('SudokuScene');
            this.cell = 48;
            this.bg = null;
            this.lines = null;
            this.fx = null;
            this.valueTexts = [];
            this.noteTexts = [];
        }

        create() {
            scene = this;
            this.cameras.main.setBackgroundColor('#ffffff');
            this.build();
            render();
        }

        computeCssCell() {
            const fit = fitBoardArea();
            if (fit) return Phaser.Math.Clamp(Math.floor(Math.min(fit.w, fit.h) / 9), 40, 130);
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            if (window.matchMedia('(orientation: landscape) and (max-height: 500px)').matches) {
                // Phone landscape: board fills the height on the left, controls sit on the right.
                const byH = Math.floor((vh - 24) / 9);
                const byW = Math.floor((vw * 0.52) / 9);
                return Phaser.Math.Clamp(Math.min(byH, byW), 24, 56);
            }
            if (vw <= 760) {
                const byW = Math.floor((Math.min(vw - 28, 520)) / 9);
                const byH = Math.floor((vh - 330) / 9);
                return Phaser.Math.Clamp(Math.min(byW, Math.max(byH, 34)), 30, 58);
            }
            // Wider than the stacked layout but still narrow (tablet portrait): leave room for the
            // 250px side panel + gap so the controls don't spill past the right edge.
            const byW = Math.floor((vw - 320) / 9);
            return Phaser.Math.Clamp(Math.min(Math.floor((vh - 240) / 9), byW), 40, 66);
        }

        build() {
            const css = this.computeCssCell();
            this.cssCell = css;
            this.cell = css * DPR;
            const size = this.cell * 9;
            if (this.scale.width !== size || this.scale.height !== size) {
                this.scale.resize(size, size);
            }
            this.game.canvas.style.width = `${css * 9}px`;
            this.game.canvas.style.height = `${css * 9}px`;

            this.children.removeAll(true);
            this.valueTexts = [];
            this.noteTexts = [];

            this.bg = this.add.graphics();
            this.fx = this.add.graphics();
            this.lines = this.add.graphics();

            const c = this.cell;
            const valueStyle = {
                fontFamily: 'Inter, system-ui, sans-serif',
                fontStyle: '800',
                fontSize: `${Math.floor(c * 0.58)}px`,
                color: TEXT.given
            };
            const noteStyle = {
                fontFamily: 'Inter, system-ui, sans-serif',
                fontStyle: '700',
                fontSize: `${Math.max(8, Math.floor(c * 0.24))}px`,
                color: TEXT.note
            };

            for (let i = 0; i < 81; i++) {
                const x = colOf(i) * c;
                const y = rowOf(i) * c;
                const t = this.add.text(x + c / 2, y + c / 2 + c * 0.02, '', valueStyle).setOrigin(0.5);
                this.valueTexts.push(t);
                const notes = [];
                for (let d = 0; d < 9; d++) {
                    const nx = x + c * (0.2 + 0.3 * (d % 3));
                    const ny = y + c * (0.2 + 0.3 * Math.floor(d / 3));
                    const nt = this.add.text(nx, ny, String(d + 1), noteStyle).setOrigin(0.5).setVisible(false);
                    notes.push(nt);
                }
                this.noteTexts.push(notes);
            }

            this.drawLines();
        }

        drawLines() {
            const g = this.lines;
            const c = this.cell;
            const size = c * 9;
            g.clear();
            g.lineStyle(Math.max(1, DPR), COLORS.thin, 1);
            for (let k = 1; k < 9; k++) {
                if (k % 3 === 0) continue;
                g.lineBetween(k * c, 0, k * c, size);
                g.lineBetween(0, k * c, size, k * c);
            }
            g.lineStyle(3 * DPR, COLORS.thick, 1);
            for (let k = 3; k < 9; k += 3) {
                g.lineBetween(k * c, 0, k * c, size);
                g.lineBetween(0, k * c, size, k * c);
            }
        }

        draw(conflicts) {
            const c = this.cell;
            const g = this.bg;
            g.clear();

            const sel = state.selected;
            const selVal = sel >= 0 ? state.values[sel] : 0;
            const hidden = state.paused || !state.active;

            for (let i = 0; i < 81; i++) {
                let color = COLORS.cell;
                if (!hidden && sel >= 0) {
                    if (i === sel) color = COLORS.selected;
                    else if (selVal && state.values[i] === selVal) color = COLORS.same;
                    else if (rowOf(i) === rowOf(sel) || colOf(i) === colOf(sel) || boxOf(i) === boxOf(sel)) color = COLORS.peer;
                }
                if (!hidden && conflicts.has(i) && i !== sel) color = COLORS.conflict;
                if (color !== COLORS.cell) {
                    g.fillStyle(color, 1);
                    g.fillRect(colOf(i) * c, rowOf(i) * c, c, c);
                }

                const t = this.valueTexts[i];
                const v = hidden ? 0 : state.values[i];
                t.setText(v ? String(v) : '');
                if (v) {
                    let col = TEXT.user;
                    if (state.puzzle[i]) col = TEXT.given;
                    else if (state.hinted.has(i)) col = TEXT.hint;
                    else if (conflicts.has(i)) col = TEXT.conflict;
                    t.setColor(col);
                }

                const mask = hidden || v ? 0 : state.notes[i];
                const notes = this.noteTexts[i];
                for (let d = 0; d < 9; d++) {
                    const on = (mask & (1 << d)) !== 0;
                    const nt = notes[d];
                    nt.setVisible(on);
                    if (on) nt.setColor(selVal === d + 1 ? TEXT.noteMatch : TEXT.note);
                }
            }
        }

        popCell(i) {
            if (!motionOn()) return;
            const t = this.valueTexts[i];
            this.tweens.killTweensOf(t);
            t.setScale(1.45);
            this.tweens.add({ targets: t, scale: 1, duration: 220, ease: 'Back.easeOut' });
        }

        shake(i) {
            if (!motionOn()) return;
            const t = this.valueTexts[i];
            const x0 = (colOf(i) + 0.5) * this.cell;
            this.tweens.killTweensOf(t);
            t.x = x0;
            this.tweens.add({
                targets: t, x: x0 + this.cell * 0.08, duration: 50, yoyo: true, repeat: 3,
                onComplete: () => { t.x = x0; }
            });
        }

        flashCells(cells) {
            if (!motionOn() || !cells.length) return;
            const c = this.cell;
            const rect = this.add.graphics();
            rect.fillStyle(COLORS.flash, 1);
            cells.forEach((i) => rect.fillRect(colOf(i) * c, rowOf(i) * c, c, c));
            // keep the flash under the digits and grid lines
            this.children.moveAbove(rect, this.bg);
            rect.setAlpha(0.9);
            this.tweens.add({
                targets: rect, alpha: 0, duration: 650, ease: 'Quad.easeOut',
                onComplete: () => rect.destroy()
            });
        }

        celebrate(done) {
            if (!motionOn()) { done(); return; }
            for (let i = 0; i < 81; i++) {
                const t = this.valueTexts[i];
                const delay = (rowOf(i) + colOf(i)) * 45;
                this.tweens.add({
                    targets: t, scale: 1.35, duration: 160, yoyo: true, delay, ease: 'Sine.easeInOut'
                });
            }
            this.flashCells(Array.from({ length: 81 }, (_, i) => i));
            this.time.delayedCall(1100, done);
        }
    }

    // ── Rendering of DOM + canvas ──
    function render() {
        const conflicts = state.showConflicts ? findConflicts(state.values) : new Set();
        if (scene && scene.valueTexts.length) scene.draw(conflicts);

        const counts = new Array(10).fill(0);
        state.values.forEach((v) => { counts[v] += 1; });
        const selVal = state.selected >= 0 ? state.values[state.selected] : 0;
        numBtns.forEach((b) => {
            const n = Number(b.dataset.n);
            const left = 9 - counts[n];
            b.querySelector('small').textContent = left > 0 ? String(left) : '';
            b.classList.toggle('done', left <= 0);
            b.classList.toggle('active', selVal === n);
        });

        notesBtn.setAttribute('aria-pressed', state.notesMode ? 'true' : 'false');
        notesStateEl.textContent = state.notesMode ? 'On' : 'Off';
        numpadEl.classList.toggle('notes-mode', state.notesMode);
        conflictsBtn.setAttribute('aria-pressed', state.showConflicts ? 'true' : 'false');
        conflictsStateEl.textContent = state.showConflicts ? 'On' : 'Off';
        hintsLeftEl.textContent = String(state.hintsLeft);
        hintBtn.disabled = state.hintsLeft <= 0 || state.finished;
        undoBtn.disabled = state.undo.length === 0 || state.finished;
        diffLabelEl.textContent = DIFFICULTIES[state.difficulty].label;
        pauseBtn.innerHTML = state.paused ? '&#x25B6;' : '&#x23F8;';
        pauseBtn.setAttribute('aria-label', state.paused ? 'Resume' : 'Pause');
        pausedOverlay.classList.toggle('active', state.paused);
        updateBest();
        updateTimer();
    }

    function updateTimer() {
        timerEl.textContent = `⏱ ${fmtTime(state.elapsed)}`;
    }

    function getBest(d) {
        const v = Number(lsGet(LS_BEST(d)));
        return Number.isFinite(v) && v > 0 ? v : 0;
    }

    function updateBest() {
        const b = getBest(state.difficulty);
        bestEl.textContent = `🏆 ${b ? fmtTime(b) : '--:--'}`;
    }

    // ── Persistence ──
    function save() {
        if (!state.active || state.finished) return;
        lsSet(LS_SAVE, JSON.stringify({
            difficulty: state.difficulty,
            puzzle: state.puzzle,
            solution: state.solution,
            values: state.values,
            notes: state.notes,
            hinted: Array.from(state.hinted),
            hintsLeft: state.hintsLeft,
            elapsed: Math.floor(state.elapsed)
        }));
    }

    function loadSaved() {
        const raw = lsGet(LS_SAVE);
        if (!raw) return null;
        try {
            const s = JSON.parse(raw);
            const ok = (a) => Array.isArray(a) && a.length === 81 && a.every((n) => Number.isInteger(n) && n >= 0 && n <= 9);
            if (!DIFFICULTIES[s.difficulty] || !ok(s.puzzle) || !ok(s.solution) || !ok(s.values)) return null;
            if (!Array.isArray(s.notes) || s.notes.length !== 81) return null;
            return s;
        } catch (_) {
            return null;
        }
    }

    // ── Timer ──
    let lastTick = performance.now();
    setInterval(() => {
        const now = performance.now();
        const dt = (now - lastTick) / 1000;
        lastTick = now;
        if (!state.active || state.finished || state.paused || state.menuOpen || document.hidden) return;
        const before = Math.floor(state.elapsed);
        state.elapsed += dt;
        if (Math.floor(state.elapsed) !== before) {
            updateTimer();
            if (Math.floor(state.elapsed) % 5 === 0) save();
        }
    }, 250);

    // ── Game flow ──
    function startGame(difficulty) {
        const { puzzle, solution } = generate(difficulty);
        state.difficulty = difficulty;
        state.puzzle = puzzle;
        state.solution = solution;
        state.values = puzzle.slice();
        state.notes = new Array(81).fill(0);
        state.hinted = new Set();
        state.hintsLeft = MAX_HINTS;
        state.elapsed = 0;
        state.undo = [];
        state.selected = -1;
        state.notesMode = false;
        beginPlay();
        save();
    }

    function resumeSaved(s) {
        state.difficulty = s.difficulty;
        state.puzzle = s.puzzle.slice();
        state.solution = s.solution.slice();
        state.values = s.values.slice();
        state.notes = s.notes.map((n) => (Number.isInteger(n) ? n & 0x1ff : 0));
        state.hinted = new Set((s.hinted || []).filter((i) => Number.isInteger(i) && i >= 0 && i < 81));
        state.hintsLeft = Phaser.Math.Clamp(Number(s.hintsLeft) || 0, 0, MAX_HINTS);
        state.elapsed = Math.max(0, Number(s.elapsed) || 0);
        state.undo = [];
        state.selected = -1;
        state.notesMode = false;
        beginPlay();
    }

    function beginPlay() {
        state.active = true;
        state.finished = false;
        state.paused = false;
        closeMenu();
        winOverlay.classList.remove('active');
        lastTick = performance.now();
        render();
    }

    function openMenu() {
        const saved = state.active && !state.finished ? null : loadSaved();
        continueBtn.classList.toggle('hidden', !saved);
        cancelNewBtn.classList.toggle('hidden', !(state.active && !state.finished));
        state.menuOpen = true;
        startOverlay.classList.add('active');
    }

    function closeMenu() {
        state.menuOpen = false;
        startOverlay.classList.remove('active');
        lastTick = performance.now();
    }

    function canEdit() {
        return state.active && !state.finished && !state.paused && !state.menuOpen;
    }

    function select(i) {
        if (!canEdit()) return;
        state.selected = i;
        sound('select');
        render();
    }

    function moveSelection(dr, dc) {
        if (!canEdit()) return;
        let i = state.selected;
        if (i < 0) i = 40;
        else {
            const r = (rowOf(i) + dr + 9) % 9;
            const c = (colOf(i) + dc + 9) % 9;
            i = r * 9 + c;
        }
        select(i);
    }

    // Records the previous state of each cell touched by one action.
    function snapshot(cells) {
        return cells.map((i) => ({ i, v: state.values[i], n: state.notes[i] }));
    }

    function pushUndo(entry) {
        state.undo.push(entry);
        if (state.undo.length > 500) state.undo.shift();
    }

    function clearPeerNotes(i, v) {
        const bit = 1 << (v - 1);
        return PEERS[i].filter((p) => !state.values[p] && (state.notes[p] & bit));
    }

    function completedUnits(i) {
        const units = [];
        const r = rowOf(i), c = colOf(i), b = boxOf(i);
        const row = [], col = [], box = [];
        for (let k = 0; k < 81; k++) {
            if (rowOf(k) === r) row.push(k);
            if (colOf(k) === c) col.push(k);
            if (boxOf(k) === b) box.push(k);
        }
        [row, col, box].forEach((u) => {
            if (u.every((k) => state.values[k] === state.solution[k])) units.push(...u);
        });
        return Array.from(new Set(units));
    }

    function input(n) {
        if (!canEdit()) return;
        const i = state.selected;
        if (i < 0) { sound('alert'); return; }
        if (isLocked(i)) {
            if (scene) scene.shake(i);
            sound('alert');
            return;
        }

        if (state.notesMode) {
            if (state.values[i]) { sound('alert'); return; }
            pushUndo(snapshot([i]));
            state.notes[i] ^= 1 << (n - 1);
            sound('note');
            render();
            save();
            return;
        }

        if (state.values[i] === n) {
            // tapping the same number again clears it
            pushUndo(snapshot([i]));
            state.values[i] = 0;
            sound('erase');
            render();
            save();
            return;
        }

        const peers = clearPeerNotes(i, n);
        pushUndo(snapshot([i, ...peers]));
        state.values[i] = n;
        state.notes[i] = 0;
        peers.forEach((p) => { state.notes[p] &= ~(1 << (n - 1)); });
        afterPlacement(i);
    }

    function afterPlacement(i) {
        const conflicts = findConflicts(state.values);
        render();
        if (scene) scene.popCell(i);

        if (isSolved(state.values, state.solution)) {
            win();
            return;
        }
        if (state.showConflicts && conflicts.has(i)) {
            sound('alert');
        } else if (state.values[i] === state.solution[i]) {
            const done = completedUnits(i);
            if (done.length) {
                if (scene) scene.flashCells(done);
                sound('unit');
            } else {
                sound('place');
            }
        } else {
            sound('place');
        }
        save();
    }

    function erase() {
        if (!canEdit()) return;
        const i = state.selected;
        if (i < 0 || isLocked(i)) { sound('alert'); return; }
        if (!state.values[i] && !state.notes[i]) return;
        pushUndo(snapshot([i]));
        if (state.values[i]) state.values[i] = 0;
        else state.notes[i] = 0;
        sound('erase');
        render();
        save();
    }

    function undo() {
        if (!canEdit()) return;
        const entry = state.undo.pop();
        if (!entry) { sound('alert'); return; }
        entry.forEach(({ i, v, n }) => {
            if (isLocked(i)) return; // a hint has since locked this cell
            state.values[i] = v;
            state.notes[i] = n;
        });
        state.selected = entry[0].i;
        sound('erase');
        render();
        save();
    }

    function hint() {
        if (!canEdit() || state.hintsLeft <= 0) { sound('alert'); return; }
        let i = state.selected;
        if (i < 0 || isLocked(i) || state.values[i] === state.solution[i]) {
            const candidates = [];
            for (let k = 0; k < 81; k++) {
                if (!isLocked(k) && state.values[k] !== state.solution[k]) candidates.push(k);
            }
            if (!candidates.length) return;
            // prefer empty cells over wrong ones only when none is selected
            const empty = candidates.filter((k) => !state.values[k]);
            const pool = empty.length ? empty : candidates;
            i = pool[Math.floor(Math.random() * pool.length)];
        }
        const v = state.solution[i];
        const peers = clearPeerNotes(i, v);
        state.values[i] = v;
        state.notes[i] = 0;
        peers.forEach((p) => { state.notes[p] &= ~(1 << (v - 1)); });
        state.hinted.add(i);
        state.hintsLeft -= 1;
        state.selected = i;
        sound('hint');
        render();
        if (scene) scene.popCell(i);
        if (isSolved(state.values, state.solution)) { win(); return; }
        const done = completedUnits(i);
        if (done.length && scene) scene.flashCells(done);
        save();
    }

    function setPaused(p) {
        if (!state.active || state.finished || state.menuOpen) return;
        state.paused = p;
        lastTick = performance.now();
        sound('click');
        render();
        save();
    }

    function win() {
        state.finished = true;
        state.selected = -1;
        const t = Math.floor(state.elapsed);
        const prev = getBest(state.difficulty);
        const record = !prev || t < prev;
        if (record) lsSet(LS_BEST(state.difficulty), String(t));
        lsDel(LS_SAVE);
        render();
        sound('win');

        winTimeEl.textContent = `${DIFFICULTIES[state.difficulty].label} solved in ${fmtTime(t)}` +
            (state.hintsLeft < MAX_HINTS ? ` with ${MAX_HINTS - state.hintsLeft} hint${MAX_HINTS - state.hintsLeft === 1 ? '' : 's'}` : '');
        winBestEl.textContent = record ? '🏆 New best time!' : `Best: ${fmtTime(prev)}`;

        const show = () => winOverlay.classList.add('active');
        if (scene) scene.celebrate(show); else show();
    }

    // ── Phaser ──
    const initial = 48 * 9 * DPR;
    new Phaser.Game({
        type: Phaser.AUTO,
        parent: stageEl,
        width: initial,
        height: initial,
        zoom: 1 / DPR,
        backgroundColor: '#ffffff',
        antialias: true,
        disableContextMenu: true,
        banner: false,
        scene: [SudokuScene]
    });

    // Board taps: map the pointer to a cell using the canvas' on-screen box.
    stageEl.addEventListener('pointerdown', (e) => {
        const canvas = stageEl.querySelector('canvas');
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const c = Math.floor(((e.clientX - rect.left) / rect.width) * 9);
        const r = Math.floor(((e.clientY - rect.top) / rect.height) * 9);
        if (r < 0 || r > 8 || c < 0 || c > 8) return;
        select(r * 9 + c);
    });

    // ── Controls ──
    numBtns.forEach((b) => {
        b.addEventListener('click', () => input(Number(b.dataset.n)));
    });
    undoBtn.addEventListener('click', undo);
    eraseBtn.addEventListener('click', erase);
    hintBtn.addEventListener('click', hint);
    notesBtn.addEventListener('click', () => {
        state.notesMode = !state.notesMode;
        sound('click');
        render();
    });
    conflictsBtn.addEventListener('click', () => {
        state.showConflicts = !state.showConflicts;
        lsSet(LS_CONFLICTS, state.showConflicts ? '1' : '0');
        sound('click');
        render();
    });
    newBtn.addEventListener('click', () => { sound('click'); openMenu(); });
    pauseBtn.addEventListener('click', () => setPaused(!state.paused));
    resumeBtn.addEventListener('click', () => setPaused(false));
    playAgainBtn.addEventListener('click', () => { sound('click'); winOverlay.classList.remove('active'); openMenu(); });
    cancelNewBtn.addEventListener('click', () => { sound('click'); closeMenu(); render(); });
    continueBtn.addEventListener('click', () => {
        const s = loadSaved();
        sound('click');
        if (s) resumeSaved(s);
    });
    startOverlay.querySelectorAll('.diff-btn').forEach((b) => {
        b.addEventListener('click', () => {
            sound('click');
            startGame(b.dataset.difficulty);
        });
    });

    document.addEventListener('keydown', (e) => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        const k = e.key;
        if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'Z')) {
            e.preventDefault();
            undo();
            return;
        }
        if (e.ctrlKey || e.metaKey || e.altKey) return;

        if (k === 'p' || k === 'P' || (k === 'Escape' && state.paused)) {
            setPaused(!state.paused);
            return;
        }
        if (k === 'Escape' && !state.paused && state.active && !state.menuOpen) {
            setPaused(true);
            return;
        }

        const arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
        if (arrows[k]) {
            e.preventDefault();
            moveSelection(arrows[k][0], arrows[k][1]);
            return;
        }

        const digit = /^Digit([1-9])$/.exec(e.code) || /^Numpad([1-9])$/.exec(e.code);
        if (digit || /^[1-9]$/.test(k)) {
            const n = digit ? Number(digit[1]) : Number(k);
            if (e.shiftKey && !state.notesMode) {
                state.notesMode = true;
                input(n);
                state.notesMode = false;
                render();
            } else {
                input(n);
            }
            return;
        }
        if (k === '0' || k === 'Backspace' || k === 'Delete') {
            e.preventDefault();
            erase();
            return;
        }
        if (k === 'n' || k === 'N') { notesBtn.click(); return; }
        if (k === 'h' || k === 'H') { hint(); return; }
        if (k === 'u' || k === 'U') { undo(); }
    });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden && state.active && !state.finished && !state.menuOpen && !state.paused) {
            state.paused = true;
            render();
            save();
        }
    });
    window.addEventListener('pagehide', save);

    let resizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            if (scene) { scene.build(); render(); }
        }, 120);
    });

    // Re-render once web fonts are in so canvas digits use Inter.
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
            if (scene) { scene.build(); render(); }
        });
    }

    openMenu();
    render();

    window.__sudokuState = state;
})();
