import Phaser from 'phaser';

(() => {
    'use strict';

    // ── Directions as bit flags: an opening on each side of a tile ──
    const N = 1, E = 2, S = 4, W = 8;
    const DIRS = [
        { bit: N, dr: -1, dc: 0, opp: S, ang: -Math.PI / 2 },
        { bit: E, dr: 0, dc: 1, opp: W, ang: 0 },
        { bit: S, dr: 1, dc: 0, opp: N, ang: Math.PI / 2 },
        { bit: W, dr: 0, dc: -1, opp: E, ang: Math.PI }
    ];

    // Rotate an opening mask 90° clockwise n times (N→E→S→W).
    const rotMask = (m, n) => {
        let r = m;
        for (let i = 0; i < ((n % 4) + 4) % 4; i++) r = ((r << 1) | (r >> 3)) & 15;
        return r;
    };
    const bitCount = (m) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);

    // Canonical shapes drawn at rotation 0; every pipe is one of these turned.
    const SHAPES = { straight: N | S, elbow: N | E, tee: N | E | S, cross: N | E | S | W };
    const PERIOD = { straight: 2, elbow: 4, tee: 4, cross: 1 };

    const SIZE = 720; // internal canvas width (scaled to fit)
    const PAD = 12;
    const MAX_EXTRA_ROWS = 2;
    const COLORS = {
        bg: 0xfff7e6,
        bgLive: 0xdff4ff,
        grid: 0x111111,
        pipe: 0xcbd5e1,
        flange: 0x94a3b8,
        ink: 0x111111,
        water: 0x38bdf8,
        waterDeep: 0x0284c7,
        pump: 0x2dd4bf,
        drain: 0xffffff,
        leak: 0xe8103a,
        select: 0xffe600,
        hover: 0x2dd4bf
    };

    const LS = {
        BEST: 'flow:best',
        BEST_LEVEL: 'flow:bestLevel',
        ZEN_LEVEL: 'flow:zenLevel'
    };
    const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (_) { return d; } };
    const lsSet = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (_) { /* storage may be blocked */ } };

    const osReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const noMotion = () => osReduced.matches || !!window._flowNoMotion;
    const sound = (name, arg) => { if (window.flowSound) window.flowSound.play(name, arg); };

    // ── DOM ──
    const $ = (id) => document.getElementById(id);
    const el = {
        play: document.querySelector('.stage-play'),
        wrapper: $('canvas-wrapper'),
        stage: $('game-stage'),
        level: $('level'),
        score: $('score'),
        moves: $('moves'),
        timer: $('timer'),
        lives: $('lives'),
        best: $('best'),
        valveFill: $('valve-fill'),
        btnValve: $('btn-valve'),
        btnPause: $('btn-pause'),
        btnMusic: $('btn-music'),
        btnMute: $('btn-mute'),
        overlay: $('overlay'),
        oTitle: $('overlay-title'),
        oStars: $('overlay-stars'),
        oText: $('overlay-text'),
        oModes: $('overlay-modes'),
        oActions: $('overlay-actions'),
        btnTimed: $('btn-timed'),
        btnZen: $('btn-zen'),
        btnPrimary: $('btn-primary'),
        btnSecondary: $('btn-secondary')
    };

    // ── Puzzle generation ──
    // Grow a random spanning tree over the whole grid from the pump (depth-first,
    // so it makes long winding runs). Every dead end of the tree becomes a drain,
    // so a solved board has no open pipe ends at all. Then scramble rotations.
    function boardSize(level) {
        return Math.min(8, 5 + Math.floor((level - 1) / 3));
    }

    // A tall screen gets a few more rows than columns, so the pipes fill it.
    function extraRows(cols) {
        const w = el.play.clientWidth;
        const h = el.play.clientHeight;
        if (!w || !h) return 0;
        return Math.max(0, Math.min(MAX_EXTRA_ROWS, Math.floor(cols * h / w - cols)));
    }

    function buildTree(rows, cols, sr, sc) {
        const masks = Array.from({ length: rows }, () => new Array(cols).fill(0));
        const seen = Array.from({ length: rows }, () => new Array(cols).fill(false));
        const stack = [[sr, sc]];
        seen[sr][sc] = true;
        while (stack.length) {
            const [r, c] = stack[stack.length - 1];
            const options = DIRS.filter((d) => {
                const nr = r + d.dr, nc = c + d.dc;
                return nr >= 0 && nc >= 0 && nr < rows && nc < cols && !seen[nr][nc];
            });
            if (!options.length) { stack.pop(); continue; }
            const d = options[Math.floor(Math.random() * options.length)];
            const nr = r + d.dr, nc = c + d.dc;
            masks[r][c] |= d.bit;
            masks[nr][nc] |= d.opp;
            seen[nr][nc] = true;
            stack.push([nr, nc]);
        }
        return masks;
    }

    function shapeOf(mask) {
        const n = bitCount(mask);
        if (n === 4) return 'cross';
        if (n === 3) return 'tee';
        if (n === 2) return (mask === (N | S) || mask === (E | W)) ? 'straight' : 'elbow';
        return null;
    }

    function generatePuzzle(level) {
        const cols = boardSize(level);
        const rows = cols + extraRows(cols);
        const wantMin = Math.min(2 + Math.floor((level - 1) / 2), cols - 1);
        const wantMax = wantMin + 2;
        let best = null;

        for (let attempt = 0; attempt < 300; attempt++) {
            // Pump somewhere in the inner area so it can feed several directions.
            const sr = 1 + Math.floor(Math.random() * (rows - 2));
            const sc = 1 + Math.floor(Math.random() * (cols - 2));
            const masks = buildTree(rows, cols, sr, sc);
            let leaves = 0;
            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    if ((r !== sr || c !== sc) && bitCount(masks[r][c]) === 1) leaves++;
                }
            }
            const cand = { sr, sc, masks, leaves };
            const score = leaves < wantMin ? wantMin - leaves : leaves > wantMax ? leaves - wantMax : 0;
            if (!best || score < best.score) best = Object.assign(cand, { score });
            if (score === 0) break;
        }

        const { sr, sc, masks } = best;
        const tiles = [];
        let par = 0;
        for (let r = 0; r < rows; r++) {
            const row = [];
            for (let c = 0; c < cols; c++) {
                const mask = masks[r][c];
                if (r === sr && c === sc) {
                    row.push({ r, c, kind: 'source', base: mask, rot: 0, fixed: true });
                } else if (bitCount(mask) === 1) {
                    row.push({ r, c, kind: 'drain', base: mask, rot: 0, fixed: true });
                } else {
                    const shape = shapeOf(mask);
                    const base = SHAPES[shape];
                    let solRot = 0;
                    while (rotMask(base, solRot) !== mask) solRot++;
                    row.push({ r, c, kind: 'pipe', shape, base, rot: solRot, solRot, fixed: false });
                }
            }
            tiles.push(row);
        }

        // Scramble until a decent share of the pipes is out of place.
        const pipes = tiles.flat().filter((t) => !t.fixed);
        const minPar = Math.ceil(pipes.length * 0.6);
        for (let tries = 0; tries < 50; tries++) {
            par = 0;
            pipes.forEach((t) => {
                t.rot = Math.floor(Math.random() * 4);
                par += (((t.solRot - t.rot) % PERIOD[t.shape]) + PERIOD[t.shape]) % PERIOD[t.shape];
            });
            if (par >= minPar) break;
        }
        pipes.forEach((t) => { t.startRot = t.rot; });

        return { rows, cols, sr, sc, tiles, par };
    }

    const openings = (t) => rotMask(t.base, t.rot);

    // Walk the pipes joined to the pump. Returns the reached tiles with their
    // depth (for the water animation) and every open end the water hits.
    function traceWater(puzzle) {
        const { rows, cols, sr, sc, tiles } = puzzle;
        const depth = Array.from({ length: rows }, () => new Array(cols).fill(-1));
        const order = [];
        const leaks = [];
        const queue = [[sr, sc]];
        depth[sr][sc] = 0;
        while (queue.length) {
            const [r, c] = queue.shift();
            const t = tiles[r][c];
            order.push(t);
            const m = openings(t);
            DIRS.forEach((d) => {
                if (!(m & d.bit)) return;
                const nr = r + d.dr, nc = c + d.dc;
                const inside = nr >= 0 && nc >= 0 && nr < rows && nc < cols;
                if (!inside || !(openings(tiles[nr][nc]) & d.opp)) {
                    leaks.push({ tile: t, dir: d, depth: depth[r][c] });
                    return;
                }
                if (depth[nr][nc] === -1) {
                    depth[nr][nc] = depth[r][c] + 1;
                    queue.push([nr, nc]);
                }
            });
        }
        return { depth, order, leaks };
    }

    // ── Scene ──
    let scene = null;

    class FlowScene extends Phaser.Scene {
        constructor() {
            super('FlowScene');
            this.state = 'menu';
            this.zen = false;
            this.level = 1;
            this.score = 0;
            this.lives = 3;
            this.moves = 0;
            this.timeLeft = 0;
            this.timeTotal = 0;
            this.lastTickSec = -1;
            this.puzzle = null;
            this.sel = { r: 0, c: 0, visible: false };
            this.hoverTile = null;
            this.boardLayer = null;
            this.fxLayer = null;
            this.liveSet = new Set();
        }

        create() {
            scene = this;
            if (this.input.mouse) this.input.mouse.disableContextMenu();
            this.input.on('gameobjectdown', this.onTileDown, this);
            this.input.on('gameobjectover', (p, obj) => { if (obj.tile) { this.hoverTile = obj.tile; this.drawCursor(); } });
            this.input.on('gameobjectout', (p, obj) => { if (obj.tile === this.hoverTile) { this.hoverTile = null; this.drawCursor(); } });

            // An attractive idle board behind the start menu.
            this.puzzle = generatePuzzle(1);
            this.buildBoard();
            this.refreshLive();
            updateHud();
            showMenu();
        }

        update(time, delta) {
            if (this.state !== 'play' || this.zen) return;
            this.timeLeft = Math.max(0, this.timeLeft - delta / 1000);
            const sec = Math.ceil(this.timeLeft);
            if (sec !== this.lastTickSec) {
                this.lastTickSec = sec;
                if (sec <= 10 && sec > 0) sound('tick');
                updateTimer();
            }
            if (this.timeLeft <= 0) this.openValve();
        }

        // ── Level lifecycle ──
        startRun(zen) {
            this.zen = zen;
            this.level = 1;
            this.score = 0;
            this.lives = 3;
            this.startLevel();
        }

        startLevel() {
            this.puzzle = generatePuzzle(this.level);
            this.moves = 0;
            const cells = this.puzzle.rows * this.puzzle.cols;
            const ramp = Math.max(0.7, 1 - 0.025 * (this.level - 1));
            this.timeTotal = Math.round((20 + cells * 1.6) * ramp);
            this.timeLeft = this.timeTotal;
            this.lastTickSec = -1;
            this.sel = { r: this.puzzle.sr, c: this.puzzle.sc, visible: this.sel.visible };
            this.buildBoard();
            this.refreshLive();
            this.state = 'play';
            hideOverlay();
            updateHud();
        }

        retryLevel() {
            // Keep the player's current rotations, mop up and reset the valve.
            // Leak markers stay until the next turn so the player can see the spill.
            this.clearWater(true);
            this.timeLeft = this.timeTotal;
            this.lastTickSec = -1;
            this.state = 'play';
            hideOverlay();
            updateHud();
        }

        pause() {
            if (this.state !== 'play') return;
            this.state = 'paused';
            this.boardLayer.setVisible(false);
            showOverlay({
                title: 'Paused',
                text: 'Take a breather. The valve is waiting.',
                primary: { label: 'Resume', fn: () => this.resume() },
                secondary: { label: 'Menu', fn: () => this.toMenu() }
            });
        }

        resume() {
            if (this.state !== 'paused') return;
            this.state = 'play';
            this.boardLayer.setVisible(true);
            hideOverlay();
        }

        toMenu() {
            this.state = 'menu';
            this.boardLayer.setVisible(true);
            this.clearWater();
            showMenu();
            updateHud();
        }

        // ── Drawing ──
        buildBoard() {
            if (this.boardLayer) this.boardLayer.destroy(true);
            if (this.fxLayer) this.fxLayer.destroy(true);
            this.tweens.killAll();
            this.time.removeAllEvents();

            const { rows, cols, tiles } = this.puzzle;
            const pad = PAD;
            const cs = (SIZE - pad * 2) / cols;
            const height = Math.round(pad * 2 + rows * cs);
            if (this.scale.height !== height) this.scale.setGameSize(SIZE, height);
            el.wrapper.style.setProperty('--stage-ar', String(SIZE / height));
            this.cs = cs;
            this.pad = pad;
            this.boardLayer = this.add.container(0, 0);
            this.fxLayer = this.add.container(0, 0);

            tiles.flat().forEach((t) => {
                const cx = pad + t.c * cs + cs / 2;
                const cy = pad + t.r * cs + cs / 2;
                t.cx = cx;
                t.cy = cy;

                const bg = this.add.rectangle(cx, cy, cs - 4, cs - 4, COLORS.bg);
                bg.setStrokeStyle(2, COLORS.grid, 0.18);
                bg.setInteractive({ useHandCursor: !t.fixed });
                bg.tile = t;
                t.bg = bg;

                const holder = this.add.container(cx, cy);
                const pipe = this.add.graphics();
                const water = this.add.graphics();
                drawTile(pipe, t, cs, false);
                drawTile(water, t, cs, true);
                water.setAlpha(t.kind === 'source' ? 1 : 0);
                holder.add([pipe, water]);
                holder.angle = t.rot * 90;
                t.holder = holder;
                t.water = water;
                t.spin = null;

                this.boardLayer.add([bg, holder]);
            });

            this.cursorGfx = this.add.graphics();
            this.boardLayer.add(this.cursorGfx);
            this.drawCursor();
        }

        drawCursor() {
            const g = this.cursorGfx;
            if (!g) return;
            g.clear();
            const cs = this.cs;
            const box = (t, color, w) => {
                g.lineStyle(w, COLORS.ink, 1);
                g.strokeRoundedRect(t.cx - cs / 2 + 3, t.cy - cs / 2 + 3, cs - 6, cs - 6, 8);
                g.lineStyle(w - 3, color, 1);
                g.strokeRoundedRect(t.cx - cs / 2 + 3, t.cy - cs / 2 + 3, cs - 6, cs - 6, 8);
            };
            if (this.hoverTile && !this.hoverTile.fixed && this.state === 'play') box(this.hoverTile, COLORS.hover, 6);
            if (this.sel.visible && this.puzzle) box(this.puzzle.tiles[this.sel.r][this.sel.c], COLORS.select, 7);
        }

        // Shade every tile already joined to the pump so progress is visible.
        refreshLive() {
            const { order } = traceWater(this.puzzle);
            const live = new Set(order);
            let newlyJoined = 0;
            order.forEach((t) => { if (t.kind === 'drain' && !this.liveSet.has(t)) newlyJoined++; });
            this.puzzle.tiles.flat().forEach((t) => {
                t.bg.setFillStyle(live.has(t) ? COLORS.bgLive : COLORS.bg);
            });
            const wasPlaying = this.state === 'play';
            this.liveSet = live;
            if (wasPlaying && newlyJoined > 0) sound('connect');
        }

        // ── Input ──
        onTileDown(pointer, obj) {
            if (!obj.tile) return;
            this.sel.visible = false;
            const back = pointer.rightButtonDown() || (pointer.event && pointer.event.shiftKey);
            this.rotateTile(obj.tile, back ? -1 : 1);
        }

        rotateTile(t, dir) {
            if (this.state !== 'play' || t.fixed) return;
            if (t.spin) { t.spin.stop(); t.holder.angle = t.rot * 90; }
            t.rot = (t.rot + dir + 4) % 4;
            this.moves++;
            if (this.fxLayer && this.fxLayer.length) this.fxLayer.removeAll(true);
            sound('rotate');
            if (noMotion()) {
                t.holder.angle = t.rot * 90;
            } else {
                const from = t.holder.angle;
                const obj = { a: from };
                t.spin = this.tweens.add({
                    targets: obj,
                    a: from + dir * 90,
                    duration: 130,
                    ease: 'Back.easeOut',
                    onUpdate: () => { t.holder.angle = obj.a; },
                    onComplete: () => { t.holder.angle = t.rot * 90; t.spin = null; }
                });
            }
            this.refreshLive();
            updateHud();
        }

        moveSel(dr, dc) {
            if (this.state !== 'play') return;
            const { rows, cols } = this.puzzle;
            if (this.sel.visible) {
                this.sel.r = Phaser.Math.Clamp(this.sel.r + dr, 0, rows - 1);
                this.sel.c = Phaser.Math.Clamp(this.sel.c + dc, 0, cols - 1);
            }
            this.sel.visible = true;
            this.drawCursor();
        }

        rotateSel(dir) {
            if (this.state !== 'play') return;
            if (!this.sel.visible) { this.sel.visible = true; this.drawCursor(); return; }
            this.rotateTile(this.puzzle.tiles[this.sel.r][this.sel.c], dir);
        }

        // ── Water ──
        clearWater(keepMarkers) {
            this.time.removeAllEvents();
            if (this.fxLayer && !keepMarkers) this.fxLayer.removeAll(true);
            if (!this.puzzle) return;
            this.puzzle.tiles.flat().forEach((t) => {
                if (t.kind !== 'source') {
                    this.tweens.killTweensOf(t.water);
                    t.water.setAlpha(0);
                }
            });
        }

        openValve() {
            if (this.state !== 'play') return;
            this.state = 'flowing';
            this.hoverTile = null;
            this.drawCursor();
            this.puzzle.tiles.flat().forEach((t) => {
                if (t.spin) { t.spin.stop(); t.spin = null; }
                t.holder.angle = t.rot * 90;
            });
            updateHud();
            sound('valve');

            const { order, depth, leaks } = traceWater(this.puzzle);
            const instant = noMotion();
            const step = instant ? 0 : Math.max(55, 140 - this.puzzle.cols * 10);
            let maxDepth = 0;

            order.forEach((t) => {
                const d = depth[t.r][t.c];
                maxDepth = Math.max(maxDepth, d);
                if (t.kind === 'source') return;
                if (instant) { t.water.setAlpha(1); return; }
                this.tweens.add({ targets: t.water, alpha: 1, delay: d * step, duration: step + 40 });
            });
            if (!instant) {
                for (let d = 1; d <= maxDepth; d++) this.time.delayedCall(d * step, () => sound('fill', d));
            }

            leaks.forEach((lk) => {
                this.time.delayedCall(instant ? 0 : (lk.depth + 1) * step, () => this.showLeak(lk, instant));
            });

            const drains = this.puzzle.tiles.flat().filter((t) => t.kind === 'drain');
            const reached = new Set(order);
            const dry = drains.filter((t) => !reached.has(t));
            const done = instant ? 300 : (maxDepth + 1) * step + 650;

            this.time.delayedCall(done, () => {
                if (leaks.length === 0 && dry.length === 0) this.levelWon();
                else this.levelFailed(leaks.length > 0, dry.length);
            });
        }

        showLeak(lk, instant) {
            const half = this.cs / 2;
            const x = lk.tile.cx + Math.cos(lk.dir.ang) * half * 0.92;
            const y = lk.tile.cy + Math.sin(lk.dir.ang) * half * 0.92;
            sound('leak');

            const ring = this.add.circle(x, y, this.cs * 0.16);
            ring.setStrokeStyle(5, COLORS.leak, 1);
            const bang = this.add.text(x, y, '!', {
                fontFamily: 'Bangers, Inter, sans-serif',
                fontSize: `${Math.round(this.cs * 0.3)}px`,
                color: '#e8103a',
                stroke: '#ffffff',
                strokeThickness: 4
            }).setOrigin(0.5);
            this.fxLayer.add([ring, bang]);
            if (instant) return;

            this.tweens.add({ targets: ring, scale: 1.4, alpha: 0.6, yoyo: true, repeat: -1, duration: 380 });
            for (let i = 0; i < 14; i++) {
                const spread = (Math.random() - 0.5) * 1.3;
                const a = lk.dir.ang + spread;
                const dist = this.cs * (0.4 + Math.random() * 0.7);
                const drop = this.add.circle(x, y, 3 + Math.random() * 4, COLORS.water);
                drop.setStrokeStyle(1.5, COLORS.waterDeep, 1);
                this.fxLayer.add(drop);
                this.tweens.add({
                    targets: drop,
                    x: x + Math.cos(a) * dist,
                    y: y + Math.sin(a) * dist + this.cs * 0.35,
                    alpha: 0,
                    scale: 0.4,
                    duration: 520 + Math.random() * 300,
                    delay: Math.random() * 160,
                    ease: 'Quad.easeOut',
                    onComplete: () => drop.destroy()
                });
            }
        }

        celebrate() {
            if (noMotion()) return;
            this.puzzle.tiles.flat().filter((t) => t.kind === 'drain').forEach((t, i) => {
                for (let k = 0; k < 6; k++) {
                    const b = this.add.circle(t.cx + (Math.random() - 0.5) * this.cs * 0.4, t.cy, 3 + Math.random() * 5, 0xffffff, 0.9);
                    b.setStrokeStyle(2, COLORS.waterDeep, 1);
                    this.fxLayer.add(b);
                    this.tweens.add({
                        targets: b,
                        y: t.cy - this.cs * (0.5 + Math.random() * 0.6),
                        alpha: 0,
                        duration: 700 + Math.random() * 400,
                        delay: i * 60 + k * 70,
                        ease: 'Sine.easeOut',
                        onComplete: () => b.destroy()
                    });
                }
            });
        }

        levelWon() {
            this.state = 'result';
            const par = this.puzzle.par;
            const stars = this.moves <= par ? 3 : this.moves <= Math.ceil(par * 1.5) + 2 ? 2 : 1;
            const timeBonus = this.zen ? 0 : Math.ceil(this.timeLeft) * 5;
            const gained = 100 * this.level + timeBonus + stars * 50;
            this.score += gained;
            sound('win');
            this.celebrate();
            for (let i = 0; i < stars; i++) setTimeout(() => sound('star', i), 350 + i * 160);

            let newBest = false;
            if (this.zen) {
                if (this.level > Number(lsGet(LS.ZEN_LEVEL, 0))) lsSet(LS.ZEN_LEVEL, this.level);
            } else {
                if (this.level > Number(lsGet(LS.BEST_LEVEL, 0))) lsSet(LS.BEST_LEVEL, this.level);
                if (this.score > Number(lsGet(LS.BEST, 0))) { lsSet(LS.BEST, this.score); newBest = true; }
            }
            updateHud();

            const lines = [`Moves ${this.moves} · par ${par}`];
            if (!this.zen) lines.push(`Time bonus +${timeBonus}`);
            lines.push(`+${gained} points${newBest ? ' · NEW BEST!' : ''}`);
            const finish = () => {
                if (this.state !== 'result') return;
                showOverlay({
                    title: `Level ${this.level} flowing!`,
                    soft: true,
                    stars,
                    text: lines.join('\n'),
                    primary: { label: 'Next level', fn: () => { this.level++; this.startLevel(); } },
                    secondary: { label: 'Menu', fn: () => this.toMenu() }
                });
            };
            if (noMotion()) finish(); else this.time.delayedCall(700, finish);
        }

        levelFailed(leaked, dryCount) {
            this.state = 'result';
            const why = leaked ? 'Water spilled out of an open pipe.' : `${dryCount} drain${dryCount > 1 ? 's' : ''} stayed dry.`;

            if (this.zen) {
                showOverlay({
                    title: leaked ? 'Leak!' : 'Dry drains!',
                    soft: true,
                    text: `${why}\nNo rush in zen mode. Keep tinkering.`,
                    primary: { label: 'Keep going', fn: () => this.retryLevel() },
                    secondary: { label: 'Menu', fn: () => this.toMenu() }
                });
                sound('lose');
                return;
            }

            this.lives--;
            updateHud();
            if (this.lives > 0) {
                sound('lose');
                showOverlay({
                    title: leaked ? 'Leak!' : 'Dry drains!',
                    soft: true,
                    text: `${why}\nYou lost a 💧. Fix it before the valve opens again.`,
                    primary: { label: 'Try again', fn: () => this.retryLevel() },
                    secondary: { label: 'Menu', fn: () => this.toMenu() }
                });
                return;
            }

            this.state = 'over';
            sound('lose');
            const best = Number(lsGet(LS.BEST, 0));
            showOverlay({
                title: 'Game over',
                text: `${why}\nYou reached level ${this.level} with ${this.score} points.\nBest score: ${best}`,
                primary: { label: 'Play again', fn: () => this.startRun(false) },
                secondary: { label: 'Menu', fn: () => this.toMenu() }
            });
        }
    }

    // Draw one tile at rotation 0 into a graphics object centred on the tile.
    // The holder container is rotated to show the tile's current rotation.
    function drawTile(g, t, cs, water) {
        const half = cs / 2;
        const pw = cs * 0.30;
        const ink = Math.max(2.5, cs * 0.045);
        const arms = DIRS.filter((d) => t.base & d.bit);

        const armRect = (d, w, inset) => {
            // Arm from the centre to the tile edge, in the direction d.
            if (d.bit === N) return [-w / 2, -half + inset, w, half - inset];
            if (d.bit === S) return [-w / 2, 0, w, half - inset];
            if (d.bit === E) return [0, -w / 2, half - inset, w];
            return [-half + inset, -w / 2, half - inset, w];
        };
        const flangeRect = (d, w, depth) => {
            if (d.bit === N) return [-w / 2, -half + 2, w, depth];
            if (d.bit === S) return [-w / 2, half - 2 - depth, w, depth];
            if (d.bit === E) return [half - 2 - depth, -w / 2, depth, w];
            return [-half + 2, -w / 2, depth, w];
        };

        if (water) {
            const ww = pw * 0.48;
            g.fillStyle(COLORS.water, 1);
            arms.forEach((d) => { const r = armRect(d, ww, 2); g.fillRect(r[0], r[1], r[2], r[3]); });
            g.fillCircle(0, 0, ww / 2);
            if (t.kind === 'drain') {
                g.fillStyle(COLORS.water, 1);
                g.fillCircle(0, 0, cs * 0.22);
                g.fillStyle(0xffffff, 0.7);
                g.fillEllipse(-cs * 0.07, -cs * 0.06, cs * 0.1, cs * 0.06);
            }
            if (t.kind === 'source') {
                g.fillStyle(COLORS.water, 1);
                g.fillCircle(0, 0, cs * 0.13);
            }
            return;
        }

        // Outline pass then fill pass so joints merge cleanly.
        g.fillStyle(COLORS.ink, 1);
        arms.forEach((d) => {
            const r = armRect(d, pw + ink * 2, 0);
            g.fillRect(r[0], r[1], r[2], r[3]);
            const f = flangeRect(d, pw * 1.35 + ink * 2, cs * 0.1 + ink);
            g.fillRect(f[0], f[1], f[2], f[3]);
        });
        g.fillCircle(0, 0, pw / 2 + ink);

        g.fillStyle(COLORS.pipe, 1);
        arms.forEach((d) => {
            const r = armRect(d, pw, ink);
            g.fillRect(r[0], r[1], r[2], r[3]);
        });
        g.fillCircle(0, 0, pw / 2);
        g.fillStyle(COLORS.flange, 1);
        arms.forEach((d) => {
            const f = flangeRect(d, pw * 1.35, cs * 0.1 - ink);
            const o = ink;
            // Shift the flange inward by the outline thickness on the outer edge.
            if (d.bit === N) g.fillRect(f[0], f[1] + o, f[2], f[3]);
            else if (d.bit === S) g.fillRect(f[0], f[1], f[2], f[3]);
            else if (d.bit === E) g.fillRect(f[0], f[1], f[2], f[3]);
            else g.fillRect(f[0] + o, f[1], f[2], f[3]);
        });
        // Inner channel shadow so dry pipes read as hollow.
        g.fillStyle(0x64748b, 0.35);
        arms.forEach((d) => { const r = armRect(d, pw * 0.48, ink + 2); g.fillRect(r[0], r[1], r[2], r[3]); });
        g.fillCircle(0, 0, pw * 0.24);

        if (t.kind === 'source') {
            const r = cs * 0.3;
            g.fillStyle(COLORS.ink, 1);
            g.fillCircle(0, 0, r + ink);
            g.fillStyle(COLORS.pump, 1);
            g.fillCircle(0, 0, r);
            // Valve wheel spokes.
            g.lineStyle(ink, COLORS.ink, 1);
            for (let i = 0; i < 4; i++) {
                const a = (Math.PI / 4) + i * (Math.PI / 2);
                g.lineBetween(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85);
            }
            g.strokeCircle(0, 0, r * 0.45);
        } else if (t.kind === 'drain') {
            const r = cs * 0.27;
            g.fillStyle(COLORS.ink, 1);
            g.fillCircle(0, 0, r + ink);
            g.fillStyle(COLORS.drain, 1);
            g.fillCircle(0, 0, r);
            g.lineStyle(Math.max(2, ink * 0.7), COLORS.ink, 0.6);
            g.strokeCircle(0, 0, r * 0.62);
            g.lineBetween(-r * 0.35, 0, r * 0.35, 0);
            g.lineBetween(0, -r * 0.35, 0, r * 0.35);
        }
    }

    // ── HUD & overlay helpers ──
    function fmtTime(s) {
        const sec = Math.max(0, Math.ceil(s));
        return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    }

    function updateTimer() {
        if (!scene) return;
        if (scene.zen) {
            el.timer.textContent = '∞';
            el.timer.classList.remove('urgent');
            el.valveFill.style.transform = 'scaleX(1)';
            el.valveFill.classList.add('zen');
            el.valveFill.classList.remove('low');
            return;
        }
        const frac = scene.timeTotal ? scene.timeLeft / scene.timeTotal : 1;
        el.timer.textContent = fmtTime(scene.timeLeft);
        el.timer.classList.toggle('urgent', scene.state === 'play' && scene.timeLeft <= 10);
        el.valveFill.classList.remove('zen');
        el.valveFill.classList.toggle('low', scene.timeLeft <= 10);
        el.valveFill.style.transform = `scaleX(${Math.max(0, Math.min(1, frac)).toFixed(3)})`;
    }

    function updateHud() {
        if (!scene) return;
        el.level.textContent = String(scene.level);
        el.score.textContent = String(scene.score);
        el.moves.textContent = String(scene.moves);
        el.lives.textContent = scene.zen ? '∞' : '💧'.repeat(Math.max(0, scene.lives)) + '·'.repeat(3 - Math.max(0, scene.lives));
        const zenBest = Number(lsGet(LS.ZEN_LEVEL, 0));
        el.best.textContent = scene.zen ? (zenBest > 0 ? `Lv ${zenBest}` : '–') : lsGet(LS.BEST, '0');
        el.btnValve.disabled = scene.state !== 'play';
        updateTimer();
    }

    let overlayPrimary = null;
    let overlaySecondary = null;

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
        el.oActions.hidden = !!o.modes;
        overlayPrimary = o.primary ? o.primary.fn : null;
        overlaySecondary = o.secondary ? o.secondary.fn : null;
        if (o.primary) el.btnPrimary.textContent = o.primary.label;
        el.btnSecondary.hidden = !o.secondary;
        if (o.secondary) el.btnSecondary.textContent = o.secondary.label;
        el.overlay.classList.toggle('soft', !!o.soft);
        el.overlay.classList.add('active');
        updateHud();
    }

    function hideOverlay() {
        el.overlay.classList.remove('active');
        overlayPrimary = null;
        overlaySecondary = null;
    }

    function showMenu() {
        const bestLevel = lsGet(LS.BEST_LEVEL, 0);
        const best = lsGet(LS.BEST, 0);
        const zenLevel = lsGet(LS.ZEN_LEVEL, 0);
        const lines = ['Turn the pipes so water reaches every drain before the valve opens.'];
        if (Number(bestLevel) > 0 || Number(zenLevel) > 0) {
            lines.push(`Best: ${best} pts · level ${bestLevel}${Number(zenLevel) > 0 ? ` · zen level ${zenLevel}` : ''}`);
        }
        showOverlay({ title: 'Flow Works', text: lines.join('\n'), modes: true });
    }

    // ── Wiring ──
    el.btnTimed.addEventListener('click', () => { if (scene) { sound('click'); scene.startRun(false); } });
    el.btnZen.addEventListener('click', () => { if (scene) { sound('click'); scene.startRun(true); } });
    el.btnPrimary.addEventListener('click', () => { sound('click'); if (overlayPrimary) overlayPrimary(); });
    el.btnSecondary.addEventListener('click', () => { sound('click'); if (overlaySecondary) overlaySecondary(); });
    el.btnValve.addEventListener('click', () => { if (scene) scene.openValve(); });
    el.btnPause.addEventListener('click', () => {
        if (!scene) return;
        if (scene.state === 'play') scene.pause();
        else if (scene.state === 'paused') scene.resume();
    });

    function syncAudioButtons() {
        const s = window.flowSound;
        if (!s) return;
        el.btnMute.textContent = s.isMuted() ? '🔇' : '🔊';
        el.btnMute.classList.toggle('off', s.isMuted());
        el.btnMusic.classList.toggle('off', !s.isMusicEnabled() || s.isMuted());
    }

    function toggleMute() {
        const s = window.flowSound;
        if (!s) return;
        const m = !s.isMuted();
        s.setMute(m);
        lsSet('flow:muted', m ? '1' : '0');
        if (m) s.stopMusic(); else if (s.isMusicEnabled()) s.startMusic();
        syncAudioButtons();
    }

    function toggleMusic() {
        const s = window.flowSound;
        if (!s) return;
        const on = !s.isMusicEnabled();
        s.setMusicEnabled(on);
        lsSet('flow:music', on ? '1' : '0');
        if (on) s.startMusic(); else s.stopMusic();
        syncAudioButtons();
    }

    el.btnMute.addEventListener('click', toggleMute);
    el.btnMusic.addEventListener('click', toggleMusic);
    syncAudioButtons();

    document.addEventListener('keydown', (e) => {
        if (!scene || e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key;
        const inOverlay = el.overlay.classList.contains('active');
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'SUMMARY' && (k === ' ' || k === 'Enter')) return;

        if (k === 'm' || k === 'M') { toggleMute(); return; }

        if (inOverlay) {
            if (k === ' ' || k === 'Enter') {
                e.preventDefault();
                if (scene.state === 'menu') scene.startRun(false);
                else if (overlayPrimary) overlayPrimary();
            } else if ((k === 'p' || k === 'P' || k === 'Escape') && scene.state === 'paused') {
                scene.resume();
            }
            return;
        }

        switch (k) {
            case 'ArrowUp': case 'w': case 'W': e.preventDefault(); scene.moveSel(-1, 0); break;
            case 'ArrowDown': case 's': case 'S': e.preventDefault(); scene.moveSel(1, 0); break;
            case 'ArrowLeft': case 'a': case 'A': e.preventDefault(); scene.moveSel(0, -1); break;
            case 'ArrowRight': case 'd': case 'D': e.preventDefault(); scene.moveSel(0, 1); break;
            case ' ': e.preventDefault(); scene.rotateSel(e.shiftKey ? -1 : 1); break;
            case 'q': case 'Q': scene.rotateSel(-1); break;
            case 'e': case 'E': scene.rotateSel(1); break;
            case 'Enter': e.preventDefault(); scene.openValve(); break;
            case 'p': case 'P': case 'Escape': scene.pause(); break;
            default: break;
        }
    });

    // Pause automatically when the tab is hidden.
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && scene && scene.state === 'play') scene.pause();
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
        scene: [FlowScene]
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

    window.__flowPhaserGame = game;
})();
