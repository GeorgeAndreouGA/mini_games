import Phaser from 'phaser';
import {
    EPOCH_KEY,
    WEEKDAY_SHORT,
    addDays,
    computeStreaks,
    configFor,
    dateKey,
    dayNumber,
    findViolations,
    generatePuzzle,
    isComplete,
    nextForced,
    prettyDate,
    weekday
} from './weave-engine.js';

(() => {
    'use strict';

    const DPR = Math.min(2, window.devicePixelRatio || 1);
    const LS_RESULTS = 'weave:results';
    const LS_DAY = (k) => `weave:day:${k}`;
    const LS_ERRORS = 'weave:errors';
    const KEEP_DAYS = 400;

    const COLORS = {
        cellA: 0xfff8e8,
        cellB: 0xfdeed0,
        locked: 0xf0dfb8,
        selected: 0xfde68a,
        violation: 0xffc9d2,
        wrong: 0xffa8a8,
        flash: 0xfcd34d,
        line: 0xd9c7a1,
        ink: 0x111111,
        rose: 0xff6b81,
        roseShine: 0xffd1d8,
        sea: 0x3b82f6,
        seaShine: 0xbfdbfe,
        stitch: 0x111111,
        hint: 0x7c3aed,
        cross: 0xb91c1c
    };

    const $ = (id) => document.getElementById(id);
    const stageEl = $('game-stage');
    const boardWrapper = $('board-wrapper');
    const toastEl = $('toast');
    const timerEl = $('timer');
    const dayLabelEl = $('day-label');
    const streakEl = $('streak');
    const pauseBtn = $('pause-btn');
    const pausedOverlay = $('paused-overlay');
    const resumeBtn = $('resume-btn');
    const brushBtns = Array.from(document.querySelectorAll('.brush-btn'));
    const undoBtn = $('undo-btn');
    const checkBtn = $('check-btn');
    const hintBtn = $('hint-btn');
    const hintsUsedEl = $('hints-used');
    const errorsBtn = $('errors-btn');
    const daysBtn = $('days-btn');
    const statsBtn = $('stats-btn');
    const menuOverlay = $('menu-overlay');
    const menuDayEl = $('menu-day');
    const menuMetaEl = $('menu-meta');
    const menuStreakEl = $('menu-streak');
    const menuPlayBtn = $('menu-play');
    const menuBackBtn = $('menu-back');
    const menuStatsBtn = $('menu-stats');
    const dayStripEl = $('day-strip');
    const winOverlay = $('win-overlay');
    const winTitleEl = $('win-title');
    const winLineEl = $('win-line');
    const shareGridEl = $('share-grid');
    const winStreakEl = $('win-streak');
    const shareBtn = $('share-btn');
    const resultStatsBtn = $('result-stats-btn');
    const resultDaysBtn = $('result-days-btn');
    const resultCloseBtn = $('result-close');
    const nextLineEl = $('next-line');
    const statsOverlay = $('stats-overlay');
    const statsGridEl = $('stats-grid');
    const statsHeatEl = $('stats-heat');
    const statsCloseBtn = $('stats-close');

    const lsGet = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
    const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };

    const sound = (name) => {
        if (window.weaveSound && window.weaveSound.play) window.weaveSound.play(name);
    };
    const motionOn = () => !window._weaveNoMotion &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isTouch = () => window.matchMedia('(pointer: coarse)').matches;

    const fmtTime = (s) => {
        s = Math.floor(s);
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const sec = s % 60;
        const mm = String(m).padStart(2, '0');
        const ss = String(sec).padStart(2, '0');
        return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
    };

    // ── Results (one entry per solved day) ──
    function loadResults() {
        try {
            const r = JSON.parse(lsGet(LS_RESULTS) || '{}');
            return r && typeof r === 'object' && !Array.isArray(r) ? r : {};
        } catch (_) {
            return {};
        }
    }
    let results = loadResults();

    function saveResults() {
        const keys = Object.keys(results).sort();
        while (keys.length > KEEP_DAYS) delete results[keys.shift()];
        lsSet(LS_RESULTS, JSON.stringify(results));
    }

    // ── Game state ──
    const state = {
        today: dateKey(),
        key: dateKey(),
        daily: null,
        n: 6,
        values: [],
        edits: [],
        hinted: new Set(),
        wrong: new Set(),
        selected: -1,
        brush: 1,
        hints: 0,
        checks: 0,
        elapsed: 0,
        startedOn: '',
        undo: [],
        active: false,
        finished: false,
        paused: false,
        menuOpen: true,
        showErrors: lsGet(LS_ERRORS) !== '0'
    };

    const isLocked = (i) => state.daily.puzzle[i] !== 0 || state.hinted.has(i);
    const overlayOpen = () => state.menuOpen ||
        winOverlay.classList.contains('active') || statsOverlay.classList.contains('active');
    const canEdit = () => state.active && !state.finished && !state.paused && !overlayOpen();

    const puzzleCache = new Map();
    function puzzleFor(key) {
        let p = puzzleCache.get(key);
        if (!p) {
            p = generatePuzzle(key);
            puzzleCache.set(key, p);
        }
        return p;
    }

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

    class WeaveScene extends Phaser.Scene {
        constructor() {
            super('WeaveScene');
            this.cell = 48;
            this.n = 6;
            this.bg = null;
            this.lines = null;
            this.marks = null;
            this.beads = [];
            this.rings = [];
        }

        create() {
            scene = this;
            this.cameras.main.setBackgroundColor('#fff8e8');
            this.build();
            render();
        }

        computeCssCell(n) {
            const fit = fitBoardArea();
            if (fit) return Phaser.Math.Clamp(Math.floor(Math.min(fit.w, fit.h) / n), 44, 180);
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            if (window.matchMedia('(orientation: landscape) and (max-height: 500px)').matches) {
                // Phone landscape: board fills the height on the left, controls sit on the right.
                const byH = Math.floor((vh - 24) / n);
                const byW = Math.floor((vw * 0.52) / n);
                return Phaser.Math.Clamp(Math.min(byH, byW), 24, 64);
            }
            if (vw <= 760) {
                const byW = Math.floor(Math.min(vw - 28, 520) / n);
                const byH = Math.floor((vh - 340) / n);
                return Phaser.Math.Clamp(Math.min(byW, Math.max(byH, 34)), 30, 80);
            }
            const byH = Math.floor((vh - 285) / n);
            const byW = Math.floor((vw - 360) / n);
            return Phaser.Math.Clamp(Math.min(byH, byW), 44, 86);
        }

        makeTextures() {
            const s = this.cell;
            const drawBase = (key, draw) => {
                if (this.textures.exists(key)) this.textures.remove(key);
                const g = this.make.graphics({ x: 0, y: 0, add: false });
                draw(g);
                g.generateTexture(key, s, s);
                g.destroy();
            };
            const lw = Math.max(2, s * 0.045);
            const cx = s / 2, cy = s / 2;

            drawBase('weave-rose', (g) => {
                const r = s * 0.35;
                g.fillStyle(COLORS.rose, 1);
                g.fillCircle(cx, cy, r);
                g.lineStyle(lw, COLORS.ink, 1);
                g.strokeCircle(cx, cy, r);
                g.fillStyle(COLORS.roseShine, 0.75);
                g.fillCircle(cx - r * 0.38, cy - r * 0.38, r * 0.24);
            });

            drawBase('weave-sea', (g) => {
                const d = s * 0.4;
                const t = 0.07;
                const corners = [[cx, cy - d], [cx + d, cy], [cx, cy + d], [cx - d, cy]];
                const pts = [];
                for (let i = 0; i < 4; i++) {
                    const c = corners[i];
                    const prev = corners[(i + 3) % 4];
                    const next = corners[(i + 1) % 4];
                    pts.push({ x: c[0] + (prev[0] - c[0]) * t, y: c[1] + (prev[1] - c[1]) * t });
                    pts.push({ x: c[0] + (next[0] - c[0]) * t, y: c[1] + (next[1] - c[1]) * t });
                }
                g.fillStyle(COLORS.sea, 1);
                g.fillPoints(pts, true);
                g.lineStyle(lw, COLORS.ink, 1);
                g.strokePoints(pts, true);
                g.lineStyle(Math.max(2, s * 0.05), COLORS.seaShine, 0.85);
                g.lineBetween(cx - d * 0.52, cy - d * 0.1, cx - d * 0.12, cy - d * 0.5);
            });

            const ring = (key, color) => drawBase(key, (g) => {
                const r = s * 0.46;
                const segs = 14;
                g.lineStyle(Math.max(1.5, s * 0.035), color, 0.8);
                for (let i = 0; i < segs; i++) {
                    const a0 = (i / segs) * Math.PI * 2;
                    const a1 = a0 + (Math.PI * 2 / segs) * 0.55;
                    g.beginPath();
                    g.arc(cx, cy, r, a0, a1);
                    g.strokePath();
                }
            });
            ring('weave-ring', COLORS.stitch);
            ring('weave-ring-hint', COLORS.hint);
        }

        build() {
            const n = state.n;
            this.n = n;
            const css = this.computeCssCell(n);
            this.cssCell = css;
            this.cell = Math.round(css * DPR);
            const size = this.cell * n;
            if (this.scale.width !== size || this.scale.height !== size) {
                this.scale.resize(size, size);
            }
            const cssSize = size / DPR;
            this.game.canvas.style.width = `${cssSize}px`;
            this.game.canvas.style.height = `${cssSize}px`;

            this.tweens.killAll();
            this.children.removeAll(true);
            this.beads = [];
            this.rings = [];
            this.makeTextures();

            this.bg = this.add.graphics();
            this.lines = this.add.graphics();
            this.marks = this.add.graphics();
            const c = this.cell;
            for (let i = 0; i < n * n; i++) {
                const x = (i % n) * c + c / 2;
                const y = Math.floor(i / n) * c + c / 2;
                const ring = this.add.image(x, y, 'weave-ring').setVisible(false);
                const bead = this.add.image(x, y, 'weave-rose').setVisible(false);
                this.rings.push(ring);
                this.beads.push(bead);
            }
            this.marks.setDepth(10);
            this.drawLines();
        }

        drawLines() {
            const g = this.lines;
            const c = this.cell;
            const n = this.n;
            const size = c * n;
            g.clear();
            g.lineStyle(Math.max(1, DPR), COLORS.line, 1);
            for (let k = 1; k < n; k++) {
                g.lineBetween(k * c, 0, k * c, size);
                g.lineBetween(0, k * c, size, k * c);
            }
        }

        draw(violations) {
            if (!state.daily || this.n !== state.n || !this.beads.length) return;
            const n = this.n;
            const c = this.cell;
            const g = this.bg;
            const m = this.marks;
            g.clear();
            m.clear();
            const hidden = state.paused || !state.active;

            for (let i = 0; i < n * n; i++) {
                const r = Math.floor(i / n), col = i % n;
                const given = state.daily.puzzle[i] !== 0;
                const hinted = state.hinted.has(i);
                let color = (r + col) % 2 === 0 ? COLORS.cellA : COLORS.cellB;
                if (given || hinted) color = COLORS.locked;
                if (!hidden && state.selected === i && !state.finished) color = COLORS.selected;
                if (!hidden && violations.has(i)) color = COLORS.violation;
                if (!hidden && state.wrong.has(i)) color = COLORS.wrong;
                g.fillStyle(color, 1);
                g.fillRect(col * c, r * c, c, c);

                const v = hidden ? 0 : state.values[i];
                const bead = this.beads[i];
                const ring = this.rings[i];
                bead.setVisible(!!v);
                if (v) bead.setTexture(v === 1 ? 'weave-rose' : 'weave-sea');
                const locked = !hidden && v && (given || hinted);
                ring.setVisible(!!locked);
                if (locked) ring.setTexture(hinted && !given ? 'weave-ring-hint' : 'weave-ring');

                if (!hidden && state.wrong.has(i) && v) {
                    m.lineStyle(Math.max(3, c * 0.08), COLORS.cross, 0.9);
                    const p = c * 0.2;
                    m.lineBetween(col * c + p, r * c + p, (col + 1) * c - p, (r + 1) * c - p);
                    m.lineBetween((col + 1) * c - p, r * c + p, col * c + p, (r + 1) * c - p);
                }
            }

            if (!hidden && state.selected >= 0 && !state.finished) {
                const sr = Math.floor(state.selected / n), sc = state.selected % n;
                m.lineStyle(Math.max(3, DPR * 3), 0xd97706, 1);
                m.strokeRect(sc * c + 2, sr * c + 2, c - 4, c - 4);
            }
        }

        popCell(i, big) {
            if (!motionOn() || !this.beads[i]) return;
            const b = this.beads[i];
            this.tweens.killTweensOf(b);
            b.setScale(big ? 1.5 : 1.28);
            this.tweens.add({ targets: b, scale: 1, duration: 200, ease: 'Back.easeOut' });
        }

        shake(i) {
            if (!motionOn() || !this.beads[i]) return;
            const b = this.beads[i];
            const x0 = (i % this.n + 0.5) * this.cell;
            this.tweens.killTweensOf(b);
            b.x = x0;
            this.tweens.add({
                targets: b, x: x0 + this.cell * 0.07, duration: 50, yoyo: true, repeat: 3,
                onComplete: () => { b.x = x0; }
            });
        }

        flashCells(cells) {
            if (!motionOn() || !cells.length) return;
            const c = this.cell;
            const n = this.n;
            const rect = this.add.graphics();
            rect.fillStyle(COLORS.flash, 1);
            cells.forEach((i) => rect.fillRect((i % n) * c, Math.floor(i / n) * c, c, c));
            this.children.moveAbove(rect, this.bg);
            rect.setAlpha(0.85);
            this.tweens.add({
                targets: rect, alpha: 0, duration: 650, ease: 'Quad.easeOut',
                onComplete: () => rect.destroy()
            });
        }

        celebrate(done) {
            if (!motionOn()) { done(); return; }
            const n = this.n;
            for (let i = 0; i < n * n; i++) {
                const b = this.beads[i];
                if (!b) continue;
                const delay = ((i % n) + Math.floor(i / n)) * 55;
                this.tweens.add({
                    targets: b, scale: 1.3, angle: 360, duration: 260, yoyo: false, delay, ease: 'Sine.easeInOut',
                    onComplete: () => { b.setScale(1); b.setAngle(0); }
                });
            }
            this.flashCells(Array.from({ length: n * n }, (_, i) => i));
            this.time.delayedCall(Math.min(1500, 400 + n * 140), done);
        }
    }

    // ── Rendering of DOM + canvas ──
    function render() {
        if (state.daily) {
            const violations = state.showErrors ? findViolations(state.values, state.n) : new Set();
            if (scene) scene.draw(violations);
        }
        brushBtns.forEach((b) => {
            const on = Number(b.dataset.brush) === state.brush;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        errorsBtn.setAttribute('aria-pressed', state.showErrors ? 'true' : 'false');
        hintsUsedEl.textContent = String(state.hints);
        const live = state.active && !state.finished;
        hintBtn.disabled = !live;
        checkBtn.disabled = !live;
        undoBtn.disabled = state.undo.length === 0 || !live;
        if (state.daily) {
            dayLabelEl.textContent = `#${dayNumber(state.key)} · ${state.n}×${state.n}`;
            dayLabelEl.title = `${prettyDate(state.key)} · ${state.daily.label}`;
        }
        pauseBtn.innerHTML = state.paused ? '&#x25B6;' : '&#x23F8;';
        pauseBtn.setAttribute('aria-label', state.paused ? 'Resume' : 'Pause');
        pausedOverlay.classList.toggle('active', state.paused);
        updateStreak();
        updateTimer();
    }

    function updateTimer() {
        timerEl.textContent = `⏱ ${fmtTime(state.elapsed)}`;
    }

    function updateStreak() {
        const s = computeStreaks(results, state.today);
        streakEl.textContent = `🔥 ${s.current}`;
        streakEl.title = `${s.current} day streak (best ${s.best})`;
    }

    let toastTimer = null;
    function toast(msg, ms = 1900) {
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
    }

    // ── Persistence of the day in progress ──
    const sigOf = (p) => p.puzzle.join('');

    function saveDay() {
        if (!state.daily || !state.active) return;
        lsSet(LS_DAY(state.key), JSON.stringify({
            sig: sigOf(state.daily),
            v: state.values.join(''),
            e: state.edits,
            h: Array.from(state.hinted),
            hints: state.hints,
            checks: state.checks,
            t: Math.floor(state.elapsed),
            s: state.startedOn,
            fin: state.finished ? 1 : 0
        }));
    }

    function readDay(key, daily) {
        const raw = lsGet(LS_DAY(key));
        if (!raw) return null;
        try {
            const s = JSON.parse(raw);
            const len = daily.n * daily.n;
            if (s.sig !== sigOf(daily) || typeof s.v !== 'string' || s.v.length !== len) return null;
            if (!/^[012]+$/.test(s.v)) return null;
            if (!Array.isArray(s.e) || s.e.length !== len) return null;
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
        if (!state.active || state.finished || state.paused || overlayOpen() || document.hidden) return;
        const before = Math.floor(state.elapsed);
        state.elapsed += dt;
        if (Math.floor(state.elapsed) !== before) {
            updateTimer();
            if (Math.floor(state.elapsed) % 5 === 0) saveDay();
        }
    }, 250);

    // ── Day flow ──
    function loadDay(key) {
        const daily = puzzleFor(key);
        const saved = readDay(key, daily);
        state.key = key;
        state.daily = daily;
        state.n = daily.n;
        state.hinted = new Set();
        state.wrong = new Set();
        state.undo = [];
        state.selected = -1;
        state.paused = false;
        state.finished = false;
        if (saved) {
            state.values = saved.v.split('').map(Number);
            state.edits = saved.e.map((x) => (Number.isInteger(x) && x >= 0 ? x : 0));
            state.hinted = new Set((saved.h || []).filter((i) => Number.isInteger(i) && i >= 0 && i < state.n * state.n));
            state.hints = Math.max(0, Number(saved.hints) || 0);
            state.checks = Math.max(0, Number(saved.checks) || 0);
            state.elapsed = Math.max(0, Number(saved.t) || 0);
            state.startedOn = typeof saved.s === 'string' ? saved.s : '';
            state.finished = !!saved.fin;
        } else {
            state.values = daily.puzzle.slice();
            state.edits = new Array(state.n * state.n).fill(0);
            state.hints = 0;
            state.checks = 0;
            state.elapsed = 0;
            state.startedOn = '';
        }
        state.active = true;
        if (scene) scene.build();
    }

    function dayStatus(key) {
        if (results[key]) return 'done';
        const cfg = configFor(key);
        const raw = lsGet(LS_DAY(key));
        if (raw) {
            try {
                const s = JSON.parse(raw);
                if (s && typeof s.v === 'string' && s.v.length === cfg.n * cfg.n) {
                    return s.fin ? 'done' : 'started';
                }
            } catch (_) { /* ignore */ }
        }
        return 'new';
    }

    function playDay(key) {
        loadDay(key);
        if (!state.startedOn && !state.finished) state.startedOn = state.today;
        closeMenu();
        lastTick = performance.now();
        render();
        saveDay();
        if (state.finished) showResult(false);
    }

    // ── Menu (today + the last six days) ──
    let menuKey = state.today;

    function buildMenu() {
        const first = EPOCH_KEY;
        dayStripEl.innerHTML = '';
        for (let i = 0; i < 7; i++) {
            const key = addDays(state.today, -i);
            if (key < first) break;
            const cfg = configFor(key);
            const st = dayStatus(key);
            const b = document.createElement('button');
            b.type = 'button';
            b.className = `day-chip${key === menuKey ? ' current' : ''}${st === 'done' ? ' done' : ''}`;
            const name = i === 0 ? 'Today' : i === 1 ? 'Yest.' : WEEKDAY_SHORT[weekday(key)];
            b.innerHTML =
                `<span class="dc-name">${name}</span>` +
                `<span class="dc-num">#${dayNumber(key)}</span>` +
                `<span class="dc-size">${cfg.n}×${cfg.n}</span>` +
                `<span class="dc-state">${st === 'done' ? '✓' : st === 'started' ? '…' : ' '}</span>`;
            b.setAttribute('aria-label', `${prettyDate(key)}, number ${dayNumber(key)}, ${cfg.n} by ${cfg.n}, ${cfg.label}${st === 'done' ? ', solved' : ''}`);
            b.addEventListener('click', () => { sound('click'); menuKey = key; buildMenu(); });
            dayStripEl.appendChild(b);
        }
        const cfg = configFor(menuKey);
        const st = dayStatus(menuKey);
        const streak = computeStreaks(results, state.today);
        menuDayEl.textContent = `#${dayNumber(menuKey)} · ${prettyDate(menuKey)}`;
        menuMetaEl.textContent = `${cfg.n}×${cfg.n} · ${cfg.label}` +
            (menuKey === state.today ? '' : ' · practice (no streak)');
        menuStreakEl.textContent = streak.current
            ? `🔥 ${streak.current} day streak`
            : 'Solve today’s weave to start a streak';
        menuPlayBtn.textContent = st === 'done' ? 'View result' : st === 'started' ? 'Continue' : 'Play';
        menuBackBtn.classList.toggle('hidden', !state.active);
    }

    function openMenu() {
        closeOverlays();
        menuKey = state.active ? state.key : state.today;
        state.menuOpen = true;
        buildMenu();
        menuOverlay.classList.add('active');
    }

    function closeMenu() {
        state.menuOpen = false;
        menuOverlay.classList.remove('active');
        lastTick = performance.now();
    }

    function closeOverlays() {
        winOverlay.classList.remove('active');
        statsOverlay.classList.remove('active');
    }

    // ── Painting ──
    let stroke = null; // { action, changes: [{ i, prev }], last }

    function cellAt(clientX, clientY) {
        const canvas = stageEl.querySelector('canvas');
        if (!canvas) return -1;
        const rect = canvas.getBoundingClientRect();
        const n = state.n;
        const c = Math.floor(((clientX - rect.left) / rect.width) * n);
        const r = Math.floor(((clientY - rect.top) / rect.height) * n);
        if (r < 0 || r >= n || c < 0 || c >= n) return -1;
        return r * n + c;
    }

    function beginStroke(i, forceErase) {
        if (!canEdit() || i < 0) return false;
        state.selected = i;
        let action = forceErase || state.brush === 0 ? 0 : state.brush;
        if (action && state.values[i] === action) action = 0; // same bead again: clear it
        stroke = { action, changes: [], last: -1 };
        paintCell(i);
        return true;
    }

    function paintCell(i) {
        if (!stroke || i < 0 || i === stroke.last) return;
        stroke.last = i;
        state.selected = i;
        if (isLocked(i)) {
            if (scene) scene.shake(i);
            sound('alert');
            render();
            return;
        }
        const prev = state.values[i];
        const next = stroke.action;
        if (prev === next) { render(); return; }
        stroke.changes.push({ i, prev });
        state.values[i] = next;
        state.wrong.delete(i);
        if (next) state.edits[i] += 1;
        sound(next === 1 ? 'rose' : next === 2 ? 'sea' : 'erase');
        render();
        if (next && scene) scene.popCell(i);
    }

    function endStroke() {
        if (!stroke) return;
        const s = stroke;
        stroke = null;
        if (!s.changes.length) return;
        state.undo.push(s.changes);
        if (state.undo.length > 300) state.undo.shift();
        afterEdit(s.changes.map((c) => c.i));
    }

    function lineCells(i) {
        const n = state.n;
        const r = Math.floor(i / n), c = i % n;
        const row = [], col = [];
        for (let k = 0; k < n; k++) { row.push(r * n + k); col.push(k * n + c); }
        return [row, col];
    }

    function afterEdit(changed) {
        const sol = state.daily.solution;
        if (isComplete(state.values)) {
            if (state.values.every((v, i) => v === sol[i])) { win(); return; }
            if (!state.completeWarned) {
                state.completeWarned = true;
                toast('All filled, but something is off. Try Check!', 2600);
            }
        } else {
            state.completeWarned = false;
        }
        // flash any row or column that just became correct
        const done = new Set();
        changed.forEach((i) => {
            lineCells(i).forEach((line) => {
                if (line.every((k) => state.values[k] === sol[k])) line.forEach((k) => done.add(k));
            });
        });
        if (done.size) {
            if (scene) scene.flashCells(Array.from(done));
            sound('unit');
        }
        render();
        saveDay();
    }

    function undo() {
        if (!canEdit()) return;
        const entry = state.undo.pop();
        if (!entry) { sound('alert'); return; }
        entry.forEach(({ i, prev }) => {
            if (isLocked(i)) return; // a hint has since locked this cell
            state.values[i] = prev;
            state.wrong.delete(i);
        });
        state.selected = entry[0].i;
        state.completeWarned = false;
        sound('erase');
        render();
        saveDay();
    }

    function hint() {
        if (!canEdit()) return;
        const sol = state.daily.solution;
        const n2 = state.n * state.n;
        let i = state.selected;
        let v = 0;
        // A selected cell that is empty or wrong gets its right bead; otherwise
        // reveal the next cell the rules force from what is already correct.
        if (i >= 0 && !isLocked(i) && state.values[i] !== sol[i]) {
            v = sol[i];
        } else {
            const trusted = state.values.map((x, k) => (x && x === sol[k] ? x : 0));
            const f = nextForced(trusted, state.n);
            if (f) { i = f.i; v = f.v; }
            else {
                const open = [];
                for (let k = 0; k < n2; k++) if (state.values[k] !== sol[k]) open.push(k);
                if (!open.length) return;
                i = open[0];
                v = sol[i];
            }
        }
        state.undo.forEach((entry) => {
            for (let k = entry.length - 1; k >= 0; k--) if (entry[k].i === i) entry.splice(k, 1);
        });
        state.undo = state.undo.filter((e) => e.length);
        state.values[i] = v;
        state.hinted.add(i);
        state.wrong.delete(i);
        state.hints += 1;
        state.selected = i;
        sound('hint');
        toast('Hint placed');
        render();
        if (scene) { scene.popCell(i, true); scene.flashCells([i]); }
        if (isComplete(state.values) && state.values.every((x, k) => x === sol[k])) { win(); return; }
        saveDay();
    }

    function check() {
        if (!canEdit()) return;
        const sol = state.daily.solution;
        const filled = state.values.some((v, i) => v && !state.daily.puzzle[i]);
        if (!filled) { toast('Place a few beads first'); sound('alert'); return; }
        const bad = [];
        state.values.forEach((v, i) => { if (v && v !== sol[i]) bad.push(i); });
        state.checks += 1;
        state.wrong = new Set(bad);
        if (bad.length) {
            sound('alert');
            toast(`${bad.length} bead${bad.length === 1 ? ' is' : 's are'} wrong`);
        } else {
            sound('check');
            toast('All good so far ✓');
        }
        render();
        saveDay();
    }

    function setPaused(p) {
        if (!state.active || state.finished || overlayOpen()) return;
        state.paused = p;
        lastTick = performance.now();
        sound('click');
        render();
        saveDay();
    }

    // ── Finishing and sharing ──
    function effortGrid() {
        const n = state.n;
        const rows = [];
        for (let r = 0; r < n; r++) {
            let line = '';
            for (let c = 0; c < n; c++) {
                const i = r * n + c;
                if (state.daily.puzzle[i]) line += '⬜';       // white square: a starting bead
                else if (state.hinted.has(i)) line += '🟦'; // blue square: a hint
                else if (state.edits[i] <= 1) line += '🟩'; // green: placed once
                else if (state.edits[i] === 2) line += '🟨'; // yellow: changed once
                else line += '🟧';                        // orange: changed more
            }
            rows.push(line);
        }
        return rows.join('\n');
    }

    function shareText(res) {
        const url = `${location.origin}${location.pathname}`;
        const streak = computeStreaks(results, state.today);
        const lines = [
            `Daily Weave #${dayNumber(state.key)} · ${prettyDate(state.key)}`,
            `${state.n}×${state.n} ${state.daily.label} · ⏱ ${fmtTime(res.t)} · 💡${res.h} ✅${res.c}`,
            effortGrid()
        ];
        if (res.on && streak.current > 1) lines.push(`🔥 ${streak.current} day streak`);
        lines.push(url);
        return lines.join('\n');
    }

    function win() {
        state.finished = true;
        state.selected = -1;
        state.wrong = new Set();
        const t = Math.floor(state.elapsed);
        if (!results[state.key]) {
            results[state.key] = {
                t, h: state.hints, c: state.checks, n: state.n,
                on: state.startedOn === state.key ? 1 : 0
            };
            saveResults();
            reportScores(results[state.key]);
        }
        saveDay();
        render();
        sound('win');
        const show = () => showResult(true);
        if (scene) scene.celebrate(show); else show();
    }

    // The hub's score board: best streak, and the fastest clean time for each size.
    function reportScores(res) {
        if (!window.HubScores) return;
        try {
            if (res.on) {
                const s = computeStreaks(results, state.today);
                window.HubScores.report('daily-weave', s.best, { unit: 'day streak', label: 'Best streak' });
            }
            if (res.h === 0 && res.c === 0 && res.t > 0) {
                window.HubScores.report('daily-weave', res.t, {
                    lower: true, fmt: 'time', variant: `${res.n}x${res.n}`, label: `${res.n}\u00D7${res.n}`,
                    order: { 10: 1, 8: 2, 6: 3 }[res.n]
                });
            }
        } catch (_) { /* the score board is optional */ }
    }

    let countdownTimer = null;
    function msUntilTomorrow() {
        const now = new Date();
        const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
        return next - now;
    }

    function updateCountdown() {
        const ms = msUntilTomorrow();
        if (dateKey() !== state.today) {
            refreshToday();
            nextLineEl.textContent = 'A new weave is ready! Open Days to play it.';
            return;
        }
        const s = Math.max(0, Math.floor(ms / 1000));
        const hh = String(Math.floor(s / 3600)).padStart(2, '0');
        const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
        const ss = String(s % 60).padStart(2, '0');
        nextLineEl.textContent = `Next weave in ${hh}:${mm}:${ss}`;
    }

    function showResult(fresh) {
        closeMenu();
        statsOverlay.classList.remove('active');
        const res = results[state.key] || {
            t: Math.floor(state.elapsed), h: state.hints, c: state.checks, n: state.n, on: 0
        };
        const streak = computeStreaks(results, state.today);
        winTitleEl.textContent = state.key === state.today ? 'Woven! 🧵' : 'Woven! 🧵 (practice)';
        winLineEl.textContent =
            `#${dayNumber(state.key)} · ${state.n}×${state.n} ${state.daily.label} · ` +
            `⏱ ${fmtTime(res.t)} · 💡 ${res.h} · ✅ ${res.c}`;
        shareGridEl.textContent = effortGrid();
        winStreakEl.textContent = res.on
            ? `🔥 ${streak.current} day streak · best ${streak.best}`
            : 'Practice weaves do not count towards the streak.';
        shareBtn.textContent = 'Share';
        shareBtn.dataset.text = shareText(res);
        winOverlay.classList.add('active');
        updateCountdown();
        clearInterval(countdownTimer);
        countdownTimer = setInterval(() => {
            if (!winOverlay.classList.contains('active')) { clearInterval(countdownTimer); return; }
            updateCountdown();
        }, 1000);
        if (fresh) updateStreak();
    }

    async function share() {
        const text = shareBtn.dataset.text || '';
        if (!text) return;
        sound('click');
        let done = false;
        if (navigator.share && isTouch()) {
            try {
                await navigator.share({ text });
                done = true;
            } catch (e) {
                if (e && e.name === 'AbortError') return;
            }
        }
        if (!done && navigator.clipboard && navigator.clipboard.writeText) {
            try { await navigator.clipboard.writeText(text); done = true; } catch (_) { /* fall through */ }
        }
        if (!done) {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.cssText = 'position:fixed;left:-9999px;top:0';
            document.body.appendChild(ta);
            ta.select();
            try { done = document.execCommand('copy'); } catch (_) { done = false; }
            ta.remove();
        }
        shareBtn.textContent = done ? 'Copied ✓' : 'Select the text to copy';
        setTimeout(() => { shareBtn.textContent = 'Share'; }, 2200);
    }

    // ── Stats ──
    let statsReturn = 'board';
    function openStats(from) {
        statsReturn = from || 'board';
        closeMenu();
        winOverlay.classList.remove('active');
        const keys = Object.keys(results);
        const streak = computeStreaks(results, state.today);
        const clean = keys.filter((k) => results[k].h === 0 && results[k].c === 0).length;
        const fast = {};
        keys.forEach((k) => {
            const r = results[k];
            if (r.n && (!fast[r.n] || r.t < fast[r.n])) fast[r.n] = r.t;
        });
        const stat = (num, label) => `<div class="stat"><b>${num}</b><span>${label}</span></div>`;
        statsGridEl.innerHTML =
            stat(keys.length, 'Solved') +
            stat(streak.current, 'Streak') +
            stat(streak.best, 'Best') +
            stat(clean, 'No help') +
            `<div class="stats-fast">` +
            [6, 8, 10].map((s) => `<span>${s}×${s}: ${fast[s] ? fmtTime(fast[s]) : '--:--'}</span>`).join('') +
            `</div>`;
        statsHeatEl.innerHTML = '';
        for (let i = 13; i >= 0; i--) {
            const k = addDays(state.today, -i);
            const cell = document.createElement('i');
            const r = results[k];
            if (r) cell.className = r.on ? 'on' : 'late';
            if (i === 0) cell.classList.add('today');
            cell.title = `${prettyDate(k)}${r ? ' ✓' : ''}`;
            statsHeatEl.appendChild(cell);
        }
        statsOverlay.classList.add('active');
    }

    function closeStats() {
        statsOverlay.classList.remove('active');
        if (statsReturn === 'result' && state.finished) showResult(false);
        else if (statsReturn === 'menu' || !state.active) openMenu();
    }

    // ── Day roll-over ──
    function refreshToday() {
        const t = dateKey();
        if (t === state.today) return;
        state.today = t;
        if (!state.active) menuKey = t;
        updateStreak();
        if (state.menuOpen) buildMenu();
    }

    // ── Phaser ──
    const initial = 48 * 6 * DPR;
    new Phaser.Game({
        type: Phaser.AUTO,
        parent: stageEl,
        width: initial,
        height: initial,
        zoom: 1 / DPR,
        backgroundColor: '#fff8e8',
        antialias: true,
        disableContextMenu: true,
        banner: false,
        scene: [WeaveScene]
    });

    // Board input: press to paint, drag to keep painting the same way.
    stageEl.addEventListener('pointerdown', (e) => {
        if (e.button > 2) return;
        const i = cellAt(e.clientX, e.clientY);
        if (i < 0) return;
        const started = beginStroke(i, e.button === 2);
        if (started) {
            try { stageEl.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
            e.preventDefault();
        }
    });
    stageEl.addEventListener('pointermove', (e) => {
        if (!stroke) return;
        const i = cellAt(e.clientX, e.clientY);
        if (i >= 0) paintCell(i);
    });
    const finishStroke = () => endStroke();
    stageEl.addEventListener('pointerup', finishStroke);
    stageEl.addEventListener('pointercancel', finishStroke);
    stageEl.addEventListener('contextmenu', (e) => e.preventDefault());

    // ── Controls ──
    function setBrush(b) {
        state.brush = b;
        sound('select');
        render();
    }
    brushBtns.forEach((b) => b.addEventListener('click', () => setBrush(Number(b.dataset.brush))));
    undoBtn.addEventListener('click', undo);
    hintBtn.addEventListener('click', hint);
    checkBtn.addEventListener('click', check);
    errorsBtn.addEventListener('click', () => {
        state.showErrors = !state.showErrors;
        lsSet(LS_ERRORS, state.showErrors ? '1' : '0');
        sound('click');
        render();
    });
    daysBtn.addEventListener('click', () => { sound('click'); openMenu(); });
    statsBtn.addEventListener('click', () => { sound('click'); openStats('board'); });
    pauseBtn.addEventListener('click', () => setPaused(!state.paused));
    resumeBtn.addEventListener('click', () => setPaused(false));
    menuPlayBtn.addEventListener('click', () => {
        sound('click');
        if (state.active && menuKey === state.key && !state.finished) {
            closeMenu();
            render();
        } else {
            playDay(menuKey);
        }
    });
    menuBackBtn.addEventListener('click', () => { sound('click'); closeMenu(); render(); });
    shareBtn.addEventListener('click', share);
    resultStatsBtn.addEventListener('click', () => { sound('click'); openStats('result'); });
    menuStatsBtn.addEventListener('click', () => { sound('click'); openStats('menu'); });
    resultDaysBtn.addEventListener('click', () => { sound('click'); openMenu(); });
    resultCloseBtn.addEventListener('click', () => { sound('click'); winOverlay.classList.remove('active'); render(); });
    statsCloseBtn.addEventListener('click', () => { sound('click'); closeStats(); render(); });

    document.addEventListener('click', (e) => {
        const b = e.target && e.target.closest ? e.target.closest('button') : null;
        if (b && e.detail > 0) b.blur();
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

        if (k === 'Escape') {
            if (statsOverlay.classList.contains('active')) { closeStats(); render(); return; }
            if (winOverlay.classList.contains('active')) { winOverlay.classList.remove('active'); render(); return; }
            if (state.menuOpen) { if (state.active) { closeMenu(); render(); } return; }
            setPaused(!state.paused);
            return;
        }
        if (k === 'p' || k === 'P') { setPaused(!state.paused); return; }
        if (!canEdit()) return;

        const n = state.n;
        const arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
        if (arrows[k]) {
            e.preventDefault();
            let i = state.selected;
            if (i < 0) i = 0;
            else {
                const r = (Math.floor(i / n) + arrows[k][0] + n) % n;
                const c = ((i % n) + arrows[k][1] + n) % n;
                i = r * n + c;
            }
            state.selected = i;
            sound('select');
            render();
            return;
        }
        if (k === '1' || k === '2' || k === '3') { setBrush(k === '3' ? 0 : Number(k)); return; }
        if (k === ' ' || k === 'Enter') {
            e.preventDefault();
            if (state.selected < 0) state.selected = 0;
            if (beginStroke(state.selected, false)) endStroke();
            return;
        }
        if (k === '0' || k === 'Backspace' || k === 'Delete') {
            e.preventDefault();
            if (state.selected >= 0 && beginStroke(state.selected, true)) endStroke();
            return;
        }
        if (k === 'h' || k === 'H') { hint(); return; }
        if (k === 'c' || k === 'C') { check(); return; }
        if (k === 'u' || k === 'U') { undo(); }
    });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            if (state.active && !state.finished && !overlayOpen() && !state.paused) {
                state.paused = true;
                render();
                saveDay();
            }
        } else {
            refreshToday();
        }
    });
    window.addEventListener('pagehide', saveDay);
    setInterval(refreshToday, 30000);

    let resizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            if (scene && state.daily) { scene.build(); render(); }
        }, 120);
    });

    // Re-render once web fonts are in so the page text matches.
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
            if (scene && state.daily) { scene.build(); render(); }
        });
    }

    // Load today's weave behind the menu so the board is ready when the menu closes.
    loadDay(state.today);
    state.active = false;
    openMenu();
    render();

    window.__weaveState = state;
    window.__weaveResults = () => results;
})();
