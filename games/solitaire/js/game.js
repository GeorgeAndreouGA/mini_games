import Phaser from 'phaser';

(() => {
    'use strict';

    const stageEl = document.getElementById('game-stage');
    const TOUCH_DEVICE = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    // The table takes the shape of the room it has: upright on phones and tablets,
    // wide in a wide PC window.
    const ROOM = { w: stageEl.clientWidth || window.innerWidth, h: stageEl.clientHeight || window.innerHeight };
    const NARROW = ROOM.h >= ROOM.w;

    const movesEl = document.getElementById('moves');
    const timeEl = document.getElementById('time');
    const bestEl = document.getElementById('best');
    const drawModeEl = document.getElementById('draw-mode');
    const overlay = document.getElementById('overlay');
    const overlayMsg = document.getElementById('overlayMessage');
    const overlaySub = document.getElementById('overlaySubtext');
    const overlayActions = document.getElementById('overlayActions');
    const overlayBtn = document.getElementById('overlayBtn');
    const btnUndo = document.getElementById('btn-undo');
    const btnNew = document.getElementById('btn-new');
    const btnDraw = document.getElementById('btn-draw');
    const btnPause = document.getElementById('btn-pause');

    // ── Table geometry (portrait layout on narrow screens) ──
    const W = NARROW ? 600 : 960;
    const H = NARROW ? Math.round(Math.min(1250, Math.max(760, W * ROOM.h / ROOM.w))) : 760;
    const CW = NARROW ? 80 : 110;
    const CH = Math.round(CW * 1.4);
    const GAP = (W - 7 * CW) / 8;
    const TOP = NARROW ? 14 : 20;
    const TAB_Y = TOP + CH + (NARROW ? 18 : 26);
    const FD = Math.round(CH * 0.11);
    // A long table fans the face-up cards further apart, so they are easier to pick up.
    const FU = Math.round(CH * (H > 950 ? 0.34 : 0.27));
    const FU_MIN = Math.round(CH * 0.13);
    const BOTTOM = H - 10;
    const RADIUS = NARROW ? 7 : 9;
    const WASTE_FAN = Math.round(CW * 0.24);
    const DRAG_THRESHOLD = 6;

    const INK = 0x111111;
    const RED = 0xe8103a;
    const CANARY = 0xffe600;

    const SUITS = ['spade', 'heart', 'diamond', 'club'];
    const RANK_LABEL = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

    const colX = (i) => GAP + i * (CW + GAP);

    // ── Storage ──
    function lsGet(key, def) {
        try { const v = localStorage.getItem(key); return v !== null ? v : def; } catch (_) { return def; }
    }
    function lsSet(key, val) {
        try { localStorage.setItem(key, val); } catch (_) { /* ignore */ }
    }
    function loadBest(mode) {
        try { return JSON.parse(lsGet('sol:best:d' + mode, 'null')); } catch (_) { return null; }
    }
    function saveBest(mode, rec) {
        lsSet('sol:best:d' + mode, JSON.stringify(rec));
    }

    function noMotion() {
        return Boolean(window._solNoMotion) || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function sfx(name, arg) {
        if (window.solSound) window.solSound.play(name, arg);
    }

    function fmtTime(ms) {
        const s = Math.floor(ms / 1000);
        return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }

    function shuffle(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
        }
        return arr;
    }

    let activeScene = null;

    // ── Suit shapes (our own simple geometric pips) ──
    function drawSuit(g, suit, cx, cy, s, color) {
        g.fillStyle(color, 1);
        if (suit === 'heart') {
            g.fillCircle(cx - s * 0.24, cy - s * 0.14, s * 0.27);
            g.fillCircle(cx + s * 0.24, cy - s * 0.14, s * 0.27);
            g.fillTriangle(cx - s * 0.5, cy - s * 0.06, cx + s * 0.5, cy - s * 0.06, cx, cy + s * 0.5);
        } else if (suit === 'diamond') {
            g.fillPoints([
                { x: cx, y: cy - s * 0.52 },
                { x: cx + s * 0.38, y: cy },
                { x: cx, y: cy + s * 0.52 },
                { x: cx - s * 0.38, y: cy }
            ], true);
        } else if (suit === 'spade') {
            g.fillCircle(cx - s * 0.24, cy + s * 0.08, s * 0.25);
            g.fillCircle(cx + s * 0.24, cy + s * 0.08, s * 0.25);
            g.fillTriangle(cx - s * 0.48, cy + s * 0.04, cx + s * 0.48, cy + s * 0.04, cx, cy - s * 0.5);
            g.fillTriangle(cx, cy + s * 0.1, cx - s * 0.17, cy + s * 0.5, cx + s * 0.17, cy + s * 0.5);
        } else {
            g.fillCircle(cx, cy - s * 0.22, s * 0.21);
            g.fillCircle(cx - s * 0.24, cy + s * 0.07, s * 0.21);
            g.fillCircle(cx + s * 0.24, cy + s * 0.07, s * 0.21);
            g.fillCircle(cx, cy + s * 0.02, s * 0.12);
            g.fillTriangle(cx, cy + s * 0.04, cx - s * 0.17, cy + s * 0.5, cx + s * 0.17, cy + s * 0.5);
        }
    }

    class SolitaireScene extends Phaser.Scene {
        constructor() {
            super('solitaire');
        }

        create() {
            activeScene = this;
            this.input.mouse && this.input.mouse.disableContextMenu();

            this.makeTextures();
            this.add.image(0, 0, 'sol-felt').setOrigin(0, 0).setDepth(0);

            this.stockLabel = this.add.text(colX(0) + CW / 2, TOP + CH / 2, '↻', {
                fontFamily: 'Inter, sans-serif', fontSize: Math.round(CW * 0.42) + 'px', fontStyle: '800', color: '#ffffff'
            }).setOrigin(0.5).setAlpha(0.55).setDepth(1);

            this.cards = [];
            for (let s = 0; s < 4; s++) {
                for (let r = 1; r <= 13; r++) {
                    const card = {
                        id: this.cards.length,
                        suit: s,
                        rank: r,
                        red: s === 1 || s === 2,
                        faceUp: false,
                        key: 'sol-card-' + s + '-' + r
                    };
                    card.img = this.add.image(colX(0) + CW / 2, TOP + CH / 2, 'sol-back').setDepth(10);
                    this.cards.push(card);
                }
            }

            this.toast = this.add.text(W / 2, H - 28, '', {
                fontFamily: 'Bangers, Inter, sans-serif', fontSize: (NARROW ? 22 : 26) + 'px', color: '#ffffff',
                stroke: '#111111', strokeThickness: 5
            }).setOrigin(0.5).setDepth(6000).setAlpha(0);

            this.drawMode = lsGet('sol:draw', '1') === '3' ? 3 : 1;
            this.pendingMode = null;
            this.bouncers = [];
            this.drag = null;
            this.locked = false;

            this.input.on('pointerdown', this.onDown, this);
            this.input.on('pointermove', this.onMove, this);
            this.input.on('pointerup', this.onUp, this);
            this.input.on('pointerupoutside', this.onUp, this);

            this.newGame(this.drawMode, false);
            showStartOverlay();
        }

        // ── Textures ──
        makeTextures() {
            const g = this.make.graphics({}, false);

            // Empty-slot outlines. The felt itself is the page (css/style.css).
            const slot = (x, y) => {
                g.fillStyle(0x0b5a37, 0.45);
                g.fillRoundedRect(x, y, CW, CH, RADIUS);
                g.lineStyle(3, 0xffffff, 0.4);
                g.strokeRoundedRect(x + 1.5, y + 1.5, CW - 3, CH - 3, RADIUS);
            };
            slot(colX(0), TOP);
            for (let i = 0; i < 4; i++) {
                slot(colX(3 + i), TOP);
                g.lineStyle(3, 0xffffff, 0.22);
                g.strokeCircle(colX(3 + i) + CW / 2, TOP + CH / 2, CW * 0.26);
            }
            for (let i = 0; i < 7; i++) slot(colX(i), TAB_Y);
            g.generateTexture('sol-felt', W, H);
            g.clear();

            const dt = (key) => this.textures.addDynamicTexture(key, CW, CH);
            const tmpTexts = [];
            const txt = (str, size, color, family) => {
                const t = this.make.text({
                    text: str,
                    style: {
                        fontFamily: family || 'Inter, sans-serif',
                        fontSize: size + 'px',
                        fontStyle: family ? 'normal' : '800',
                        color: color
                    }
                }, false);
                tmpTexts.push(t);
                return t;
            };

            // Card back: cherry red, canary frame, halftone dots, centre diamond.
            g.fillStyle(RED, 1);
            g.fillRoundedRect(1, 1, CW - 2, CH - 2, RADIUS);
            g.fillStyle(0xffffff, 0.22);
            for (let y = 10; y < CH - 6; y += 8) {
                for (let x = ((y / 8) % 2 ? 10 : 6); x < CW - 6; x += 8) g.fillCircle(x, y, 1.6);
            }
            g.lineStyle(3, CANARY, 1);
            g.strokeRoundedRect(6, 6, CW - 12, CH - 12, RADIUS - 3);
            g.fillStyle(CANARY, 1);
            g.lineStyle(2.5, INK, 1);
            const dpts = [
                { x: CW / 2, y: CH / 2 - CW * 0.26 },
                { x: CW / 2 + CW * 0.18, y: CH / 2 },
                { x: CW / 2, y: CH / 2 + CW * 0.26 },
                { x: CW / 2 - CW * 0.18, y: CH / 2 }
            ];
            g.fillPoints(dpts, true);
            g.strokePoints(dpts, true);
            g.lineStyle(2.5, INK, 1);
            g.strokeRoundedRect(1.25, 1.25, CW - 2.5, CH - 2.5, RADIUS);
            dt('sol-back').draw(g, 0, 0);
            g.clear();

            // Faces.
            const rankSize = Math.round(CW * 0.23);
            const pipSmall = CW * 0.16;
            for (let s = 0; s < 4; s++) {
                const suit = SUITS[s];
                const isRed = s === 1 || s === 2;
                const col = isRed ? RED : INK;
                const colStr = isRed ? '#e8103a' : '#111111';
                for (let r = 1; r <= 13; r++) {
                    const tex = dt('sol-card-' + s + '-' + r);
                    g.clear();
                    g.fillStyle(0xffffff, 1);
                    g.fillRoundedRect(1, 1, CW - 2, CH - 2, RADIUS);
                    // corner pip (top-right) – visible when cards overlap
                    drawSuit(g, suit, CW - 6 - pipSmall / 2, 6 + rankSize * 0.62, pipSmall, col);
                    if (r >= 11) {
                        // Court cards: tinted framed panel with a big letter.
                        const px = CW * 0.16, py = CH * 0.3, pw = CW * 0.68, ph = CH * 0.6;
                        g.fillStyle(isRed ? 0xffe1e7 : 0xe3e8f0, 1);
                        g.fillRoundedRect(px, py, pw, ph, 6);
                        g.lineStyle(2.5, col, 1);
                        g.strokeRoundedRect(px, py, pw, ph, 6);
                        g.fillStyle(CANARY, 1);
                        g.fillTriangle(px + pw / 2 - CW * 0.15, py + 6, px + pw / 2 + CW * 0.15, py + 6, px + pw / 2, py + CW * 0.2);
                        drawSuit(g, suit, px + pw / 2, py + ph - CW * 0.16, CW * 0.2, col);
                    } else if (r === 1) {
                        drawSuit(g, suit, CW / 2, CH * 0.6, CW * 0.6, col);
                    } else {
                        drawSuit(g, suit, CW / 2, CH * 0.6, CW * 0.44, col);
                    }
                    g.lineStyle(2.5, INK, 1);
                    g.strokeRoundedRect(1.25, 1.25, CW - 2.5, CH - 2.5, RADIUS);
                    tex.draw(g, 0, 0);

                    const rt = txt(RANK_LABEL[r], rankSize, colStr);
                    tex.draw(rt, 6, 3);
                    if (r >= 11) {
                        const big = txt(RANK_LABEL[r], Math.round(CW * 0.42), colStr, 'Bangers, Inter, sans-serif');
                        tex.draw(big, Math.round(CW / 2 - big.width / 2), Math.round(CH * 0.3 + CW * 0.16));
                    } else if (r !== 1) {
                        // small rank in the bottom corner for readability
                        const br = txt(RANK_LABEL[r], Math.round(rankSize * 0.7), colStr);
                        tex.draw(br, Math.round(CW - 6 - br.width), Math.round(CH - 6 - br.height));
                    }
                }
            }
            g.destroy();
            tmpTexts.forEach((t) => t.destroy());
        }

        // ── Game setup ──
        newGame(mode, announce) {
            this.clearBouncers();
            this.tweens.killAll();
            if (this.autoTimer) { this.autoTimer.remove(); this.autoTimer = null; }
            this.drawMode = mode;
            this.pendingMode = null;
            lsSet('sol:draw', String(mode));
            const deck = shuffle(this.cards.slice());
            this.piles = { stock: [], waste: [], f: [[], [], [], []], t: [[], [], [], [], [], [], []] };
            for (let i = 0; i < 7; i++) {
                for (let j = i; j < 7; j++) {
                    const c = deck.pop();
                    c.faceUp = j === i;
                    this.piles.t[j].push(c);
                }
            }
            while (deck.length) {
                const c = deck.pop();
                c.faceUp = false;
                this.piles.stock.push(c);
            }
            this.cards.forEach((c) => {
                c.img.setVisible(true).setAngle(0).setScale(1);
                c.img.setTexture(c.faceUp ? c.key : 'sol-back');
                c.img.setPosition(colX(0) + CW / 2, TOP + CH / 2);
            });
            this.undoStack = [];
            this.moves = 0;
            this.elapsed = 0;
            this.started = false;
            this.paused = false;
            this.won = false;
            this.autoCompleting = false;
            this.locked = false;
            this.drag = null;
            this.layoutAll(!noMotion(), true);
            if (announce) sfx('shuffle');
            updateHud();
        }

        // ── Layout ──
        pileOf(ref) {
            if (ref.type === 'stock') return this.piles.stock;
            if (ref.type === 'waste') return this.piles.waste;
            if (ref.type === 'f') return this.piles.f[ref.i];
            return this.piles.t[ref.i];
        }

        tableauOffsets(col) {
            const pile = this.piles.t[col];
            let nDown = 0, nUpGaps = 0;
            for (let k = 0; k < pile.length - 1; k++) {
                if (pile[k].faceUp) nUpGaps++; else nDown++;
            }
            let fu = FU;
            const avail = BOTTOM - TAB_Y - CH - nDown * FD;
            if (nUpGaps > 0 && nUpGaps * fu > avail) fu = Math.max(FU_MIN, Math.floor(avail / nUpGaps));
            const ys = [];
            let y = TAB_Y;
            for (let k = 0; k < pile.length; k++) {
                ys.push(y);
                y += pile[k].faceUp ? fu : FD;
            }
            return ys;
        }

        targets() {
            const out = [];
            const p = this.piles;
            p.stock.forEach((c, k) => out.push({ c, x: colX(0), y: TOP, d: 10 + k }));
            const wl = p.waste.length;
            p.waste.forEach((c, k) => {
                let x = colX(1);
                if (this.drawMode === 3) {
                    const visible = Math.min(3, wl);
                    const pos = k - (wl - visible);
                    if (pos > 0) x += pos * WASTE_FAN;
                }
                out.push({ c, x, y: TOP, d: 100 + k });
            });
            p.f.forEach((pile, i) => pile.forEach((c, k) => out.push({ c, x: colX(3 + i), y: TOP, d: 200 + k })));
            p.t.forEach((pile, i) => {
                const ys = this.tableauOffsets(i);
                pile.forEach((c, k) => out.push({ c, x: colX(i), y: ys[k], d: 300 + k }));
            });
            return out;
        }

        layoutAll(animate, staggered) {
            const list = this.targets();
            list.forEach((t, n) => {
                const img = t.c.img;
                const tx = t.x + CW / 2, ty = t.y + CH / 2;
                t.c.x = t.x; t.c.y = t.y;
                const tex = t.c.faceUp ? t.c.key : 'sol-back';
                this.tweens.killTweensOf(img);
                img.setScale(1).setAngle(0);
                if (img.texture.key !== tex) this.flipImg(t.c, tex, animate);
                if (!animate || (Math.abs(img.x - tx) < 0.5 && Math.abs(img.y - ty) < 0.5)) {
                    img.setPosition(tx, ty).setDepth(t.d);
                    return;
                }
                img.setDepth(2000 + t.d);
                this.tweens.add({
                    targets: img,
                    x: tx,
                    y: ty,
                    duration: staggered ? 260 : 160,
                    delay: staggered ? n * 14 : 0,
                    ease: 'Cubic.easeOut',
                    onComplete: () => img.setDepth(t.d)
                });
            });
            this.stockLabel.setVisible(this.piles.stock.length === 0 && this.piles.waste.length > 0);
        }

        flipImg(card, tex, animate) {
            const img = card.img;
            if (!animate) { img.setTexture(tex); return; }
            this.tweens.add({
                targets: img,
                scaleX: 0,
                duration: 70,
                ease: 'Quad.easeIn',
                onComplete: () => {
                    img.setTexture(tex);
                    this.tweens.add({ targets: img, scaleX: 1, duration: 70, ease: 'Quad.easeOut' });
                }
            });
        }

        // ── Rules ──
        canFoundation(card, fi) {
            const f = this.piles.f[fi];
            if (!f.length) return card.rank === 1;
            const top = f[f.length - 1];
            return top.suit === card.suit && card.rank === top.rank + 1;
        }

        canTableau(card, ti) {
            const t = this.piles.t[ti];
            if (!t.length) return card.rank === 13;
            const top = t[t.length - 1];
            return top.faceUp && top.red !== card.red && card.rank === top.rank - 1;
        }

        snapshot() {
            const ser = (pile) => pile.map((c) => [c.id, c.faceUp]);
            const p = this.piles;
            return {
                stock: ser(p.stock),
                waste: ser(p.waste),
                f: p.f.map(ser),
                t: p.t.map(ser),
                moves: this.moves
            };
        }

        restore(snap) {
            const de = (arr) => arr.map(([id, up]) => { const c = this.cards[id]; c.faceUp = up; return c; });
            this.piles = { stock: de(snap.stock), waste: de(snap.waste), f: snap.f.map(de), t: snap.t.map(de) };
            this.moves = snap.moves;
        }

        pushUndo() {
            this.undoStack.push(this.snapshot());
            if (this.undoStack.length > 500) this.undoStack.shift();
        }

        undo() {
            if (this.locked || this.won || this.paused || !this.undoStack.length) {
                if (!this.undoStack.length && !this.won) this.showToast('Nothing to undo');
                return;
            }
            this.restore(this.undoStack.pop());
            sfx('undo');
            this.layoutAll(!noMotion());
            updateHud();
        }

        startClock() {
            if (!this.started) {
                this.started = true;
                this.lastTick = this.time.now;
            }
        }

        moveCards(from, idx, to) {
            const src = this.pileOf(from);
            const dst = this.pileOf(to);
            this.pushUndo();
            const moving = src.splice(idx);
            moving.forEach((c) => dst.push(c));
            this.moves++;
            let flipped = false;
            if (from.type === 't' && src.length && !src[src.length - 1].faceUp) {
                src[src.length - 1].faceUp = true;
                flipped = true;
            }
            if (to.type === 'f') sfx('foundation', dst.length - 1);
            else sfx('place');
            if (flipped) this.time.delayedCall(90, () => sfx('flip'));
            this.startClock();
            this.layoutAll(!noMotion());
            updateHud();
            this.afterMove();
        }

        drawStock() {
            if (this.locked || this.won || this.paused) return;
            const p = this.piles;
            if (!p.stock.length) {
                if (!p.waste.length) { sfx('invalid'); return; }
                this.pushUndo();
                while (p.waste.length) {
                    const c = p.waste.pop();
                    c.faceUp = false;
                    p.stock.push(c);
                }
                this.moves++;
                sfx('shuffle');
            } else {
                this.pushUndo();
                const n = Math.min(this.drawMode, p.stock.length);
                for (let k = 0; k < n; k++) {
                    const c = p.stock.pop();
                    c.faceUp = true;
                    p.waste.push(c);
                }
                this.moves++;
                sfx('draw');
            }
            this.startClock();
            this.layoutAll(!noMotion());
            updateHud();
            this.afterMove();
        }

        // Tap / double-click: send the card (and anything on it) to the best legal spot.
        autoMove(ref, idx) {
            const src = this.pileOf(ref);
            const card = src[idx];
            const single = idx === src.length - 1;
            if (single && ref.type !== 'f') {
                for (let i = 0; i < 4; i++) {
                    if (this.canFoundation(card, i)) { this.moveCards(ref, idx, { type: 'f', i }); return true; }
                }
            }
            let emptyTarget = -1;
            for (let n = 1; n <= 7; n++) {
                const i = ref.type === 't' ? (ref.i + n) % 7 : n - 1;
                if (ref.type === 't' && i === ref.i) continue;
                if (!this.canTableau(card, i)) continue;
                if (this.piles.t[i].length) { this.moveCards(ref, idx, { type: 't', i }); return true; }
                if (emptyTarget < 0) emptyTarget = i;
            }
            const pointless = ref.type === 't' && idx === 0;
            if (emptyTarget >= 0 && !pointless) {
                this.moveCards(ref, idx, { type: 't', i: emptyTarget });
                return true;
            }
            sfx('invalid');
            this.nudge(src.slice(idx));
            return false;
        }

        nudge(cards) {
            if (noMotion()) return;
            cards.forEach((c) => {
                const x0 = c.x + CW / 2;
                this.tweens.killTweensOf(c.img);
                c.img.x = x0;
                this.tweens.add({ targets: c.img, x: x0 + 6, duration: 45, yoyo: true, repeat: 2, onComplete: () => { c.img.x = x0; } });
            });
        }

        afterMove() {
            const p = this.piles;
            const onFoundations = p.f.reduce((n, f) => n + f.length, 0);
            if (onFoundations === 52) { this.win(); return; }
            if (!this.autoCompleting && !p.stock.length && !p.waste.length &&
                p.t.every((col) => col.every((c) => c.faceUp))) {
                this.runAutoComplete();
            }
        }

        runAutoComplete() {
            this.autoCompleting = true;
            this.locked = true;
            this.showToast('Auto-complete!');
            const step = () => {
                this.autoTimer = null;
                if (this.won) return;
                let best = null;
                this.piles.t.forEach((col, i) => {
                    if (!col.length) return;
                    const c = col[col.length - 1];
                    for (let fi = 0; fi < 4; fi++) {
                        if (this.canFoundation(c, fi) && (!best || c.rank < best.c.rank)) best = { c, i, fi };
                    }
                });
                if (!best) { this.locked = false; this.autoCompleting = false; return; }
                this.moveCards({ type: 't', i: best.i }, this.piles.t[best.i].length - 1, { type: 'f', i: best.fi });
                if (!this.won) this.autoTimer = this.time.delayedCall(noMotion() ? 20 : 85, step);
            };
            this.autoTimer = this.time.delayedCall(250, step);
        }

        win() {
            this.won = true;
            this.locked = true;
            this.autoCompleting = false;
            this.undoStack = [];
            const best = loadBest(this.drawMode) || {};
            const newTime = !best.time || this.elapsed < best.time;
            const newMoves = !best.moves || this.moves < best.moves;
            const rec = {
                time: newTime ? this.elapsed : best.time,
                moves: newMoves ? this.moves : best.moves
            };
            saveBest(this.drawMode, rec);
            this.winInfo = { newTime, newMoves };
            updateHud();
            this.time.delayedCall(300, () => sfx('win'));
            if (noMotion()) {
                this.time.delayedCall(500, () => showWinOverlay());
            } else {
                this.startCascade();
            }
        }

        // ── Victory cascade: cards hop off the foundations and bounce across the felt ──
        startCascade() {
            const order = [];
            for (let r = 12; r >= 0; r--) {
                for (let fi = 0; fi < 4; fi++) {
                    const c = this.piles.f[fi][r];
                    if (c) order.push(c);
                }
            }
            this.cascadeQueue = order;
            this.cascadeNext = 0;
            this.cascadeDone = false;
            this.cascadeEnd = this.time.now + 9000;
        }

        clearBouncers() {
            this.bouncers = [];
            this.cascadeQueue = null;
        }

        updateCascade(dt) {
            if (!this.cascadeQueue) return;
            const now = this.time.now;
            if (this.cascadeQueue.length && now >= (this.cascadeNext || 0)) {
                const c = this.cascadeQueue.shift();
                const dir = Math.random() < 0.5 ? -1 : 1;
                c.img.setDepth(4000 + this.bouncers.length);
                this.bouncers.push({
                    c,
                    vx: dir * (140 + Math.random() * 260),
                    vy: -(Math.random() * 380),
                    spin: dir * (90 + Math.random() * 200)
                });
                this.cascadeNext = now + 110;
            }
            const g = NARROW ? 1700 : 1500;
            for (let k = this.bouncers.length - 1; k >= 0; k--) {
                const b = this.bouncers[k];
                const img = b.c.img;
                b.vy += g * dt;
                img.x += b.vx * dt;
                img.y += b.vy * dt;
                img.angle += b.spin * dt;
                if (img.y > H - CH / 2) {
                    img.y = H - CH / 2;
                    b.vy = -Math.abs(b.vy) * 0.72;
                    b.spin *= 0.8;
                    if (Math.abs(b.vy) > 160 && Math.random() < 0.35) sfx('bounce');
                }
                if (img.x < -CW || img.x > W + CW) {
                    img.setVisible(false);
                    this.bouncers.splice(k, 1);
                }
            }
            if ((!this.cascadeQueue.length && !this.bouncers.length) || now > this.cascadeEnd) {
                this.cascadeQueue = null;
                showWinOverlay();
            }
        }

        // ── Input ──
        hitTest(x, y) {
            const inRect = (rx, ry, w, h) => x >= rx && x <= rx + w && y >= ry && y <= ry + h;
            const p = this.piles;
            if (inRect(colX(0), TOP, CW, CH)) return { kind: 'stock' };
            if (p.waste.length) {
                const top = p.waste[p.waste.length - 1];
                if (inRect(top.x, top.y, CW, CH)) return { kind: 'card', ref: { type: 'waste' }, idx: p.waste.length - 1 };
            }
            for (let i = 0; i < 4; i++) {
                const f = p.f[i];
                if (f.length && inRect(colX(3 + i), TOP, CW, CH)) return { kind: 'card', ref: { type: 'f', i }, idx: f.length - 1 };
            }
            for (let i = 0; i < 7; i++) {
                if (x < colX(i) || x > colX(i) + CW) continue;
                const col = p.t[i];
                for (let k = col.length - 1; k >= 0; k--) {
                    const c = col[k];
                    if (inRect(c.x, c.y, CW, CH)) {
                        if (!c.faceUp) return null;
                        return { kind: 'card', ref: { type: 't', i }, idx: k };
                    }
                }
            }
            return null;
        }

        onDown(pointer) {
            if (this.won && this.cascadeQueue) { this.cascadeEnd = 0; return; }
            if (this.locked || this.paused || this.drag) return;
            const hit = this.hitTest(pointer.x, pointer.y);
            if (!hit) return;
            if (hit.kind === 'stock') { this.drawStock(); return; }
            const pile = this.pileOf(hit.ref);
            const cards = pile.slice(hit.idx);
            this.drag = {
                ref: hit.ref,
                idx: hit.idx,
                cards,
                sx: pointer.x,
                sy: pointer.y,
                offs: cards.map((c) => ({ dx: c.x + CW / 2 - pointer.x, dy: c.y + CH / 2 - pointer.y })),
                active: false,
                id: pointer.id
            };
        }

        onMove(pointer) {
            const d = this.drag;
            if (!d || pointer.id !== d.id) return;
            if (!d.active) {
                if (Math.hypot(pointer.x - d.sx, pointer.y - d.sy) < DRAG_THRESHOLD) return;
                d.active = true;
                d.cards.forEach((c, k) => {
                    this.tweens.killTweensOf(c.img);
                    c.img.setScale(1).setDepth(5000 + k);
                });
            }
            d.cards.forEach((c, k) => {
                c.img.setPosition(pointer.x + d.offs[k].dx, pointer.y + d.offs[k].dy);
            });
        }

        onUp(pointer) {
            const d = this.drag;
            if (!d || pointer.id !== d.id) return;
            this.drag = null;
            if (this.locked || this.paused) { this.layoutAll(false); return; }
            if (!d.active) { this.autoMove(d.ref, d.idx); return; }

            const lead = d.cards[0].img;
            const lx = lead.x - CW / 2, ly = lead.y - CH / 2;
            const overlap = (rx, ry, rw, rh) => {
                const ox = Math.min(lx + CW, rx + rw) - Math.max(lx, rx);
                const oy = Math.min(ly + CH, ry + rh) - Math.max(ly, ry);
                return ox > 0 && oy > 0 ? ox * oy : 0;
            };
            let best = null;
            const consider = (ref, area) => {
                if (area > 0 && (!best || area > best.area)) best = { ref, area };
            };
            const card = d.cards[0];
            if (d.cards.length === 1) {
                for (let i = 0; i < 4; i++) {
                    if (d.ref.type === 'f' && d.ref.i === i) continue;
                    if (this.canFoundation(card, i)) consider({ type: 'f', i }, overlap(colX(3 + i), TOP, CW, CH));
                }
            }
            for (let i = 0; i < 7; i++) {
                if (d.ref.type === 't' && d.ref.i === i) continue;
                if (!this.canTableau(card, i)) continue;
                const col = this.piles.t[i];
                const bottom = col.length ? col[col.length - 1].y + CH : TAB_Y + CH;
                consider({ type: 't', i }, overlap(colX(i), TAB_Y, CW, Math.max(bottom - TAB_Y, CH) + CH * 0.3));
            }
            if (best) {
                this.moveCards(d.ref, d.idx, best.ref);
            } else {
                this.layoutAll(!noMotion());
            }
        }

        showToast(msg) {
            this.tweens.killTweensOf(this.toast);
            this.toast.setText(msg).setAlpha(1);
            this.tweens.add({ targets: this.toast, alpha: 0, delay: 1100, duration: 400 });
        }

        setPaused(p) {
            if (this.won) return;
            this.paused = p;
            if (!p) this.lastTick = this.time.now;
        }

        update(time, delta) {
            const dt = Math.min(delta, 50) / 1000;
            if (this.started && !this.paused && !this.won) {
                this.elapsed += delta;
                if (!this._lastSec || Math.floor(this.elapsed / 1000) !== this._lastSec) {
                    this._lastSec = Math.floor(this.elapsed / 1000);
                    timeEl.textContent = fmtTime(this.elapsed);
                }
            }
            if (this.won && this.cascadeQueue) this.updateCascade(dt);
        }
    }

    // ── DOM / HUD ──
    function updateHud() {
        const s = activeScene;
        if (!s) return;
        movesEl.textContent = String(s.moves);
        timeEl.textContent = fmtTime(s.elapsed);
        drawModeEl.textContent = String(s.pendingMode || s.drawMode);
        const best = loadBest(s.drawMode);
        bestEl.textContent = best ? fmtTime(best.time) + ' · ' + best.moves + ' mv' : '–';
        btnUndo.disabled = !s.undoStack.length || s.won || s.locked;
        btnPause.disabled = !s.started || s.won;
    }

    function showOverlay() {
        overlay.classList.remove('hidden');
    }
    function hideOverlay() {
        overlay.classList.add('hidden');
    }

    function showStartOverlay() {
        overlayMsg.textContent = 'Solitaire';
        overlaySub.textContent = 'Build each suit from Ace to King. Pick a draw mode to deal.';
        overlayActions.style.display = '';
        overlayBtn.style.display = 'none';
        overlay.dataset.mode = 'start';
        showOverlay();
    }

    function showPauseOverlay() {
        overlayMsg.textContent = 'Paused';
        overlaySub.textContent = 'The clock is stopped.';
        overlayActions.style.display = 'none';
        overlayBtn.textContent = 'Resume';
        overlayBtn.style.display = '';
        overlay.dataset.mode = 'pause';
        showOverlay();
    }

    function showWinOverlay() {
        const s = activeScene;
        overlayMsg.textContent = 'You won!';
        let sub = 'Time ' + fmtTime(s.elapsed) + ' · ' + s.moves + ' moves';
        const tags = [];
        if (s.winInfo && s.winInfo.newTime) tags.push('best time');
        if (s.winInfo && s.winInfo.newMoves) tags.push('fewest moves');
        if (tags.length) sub += ' — New ' + tags.join(' & ') + '!';
        overlaySub.textContent = sub + ' Deal again?';
        overlayActions.style.display = '';
        overlayBtn.style.display = 'none';
        overlay.dataset.mode = 'win';
        showOverlay();
    }

    overlayActions.addEventListener('click', (e) => {
        const b = e.target.closest('[data-draw]');
        if (!b || !activeScene) return;
        const mode = Number(b.dataset.draw) === 3 ? 3 : 1;
        sfx('click');
        hideOverlay();
        const s = activeScene;
        if (overlay.dataset.mode === 'start' && mode === s.drawMode && s.moves === 0) {
            sfx('shuffle');
            return;
        }
        s.newGame(mode, true);
    });

    overlayBtn.addEventListener('click', () => {
        sfx('click');
        togglePause(false);
    });

    function togglePause(force) {
        const s = activeScene;
        if (!s || s.won) return;
        const want = typeof force === 'boolean' ? force : !s.paused;
        if (want && !s.started) return;
        if (want === s.paused) return;
        s.setPaused(want);
        if (want) showPauseOverlay(); else hideOverlay();
        btnPause.innerHTML = want ? '&#9654; Resume' : '&#10074;&#10074; Pause';
    }

    function overlayOpen() {
        return !overlay.classList.contains('hidden');
    }

    btnUndo.addEventListener('click', () => { if (activeScene && !overlayOpen()) activeScene.undo(); });
    btnNew.addEventListener('click', () => {
        if (!activeScene) return;
        sfx('click');
        hideOverlay();
        btnPause.innerHTML = '&#10074;&#10074; Pause';
        activeScene.newGame(activeScene.pendingMode || activeScene.drawMode, true);
    });
    btnDraw.addEventListener('click', () => {
        const s = activeScene;
        if (!s) return;
        sfx('click');
        const current = s.pendingMode || s.drawMode;
        const next = current === 1 ? 3 : 1;
        if (!s.started || s.won) {
            hideOverlay();
            s.newGame(next, true);
        } else {
            s.pendingMode = next === s.drawMode ? null : next;
            s.showToast(s.pendingMode ? 'Draw ' + next + ' starts on your next deal' : 'Back to Draw ' + next);
            updateHud();
        }
    });
    btnPause.addEventListener('click', () => { sfx('click'); togglePause(); });

    document.addEventListener('keydown', (e) => {
        const s = activeScene;
        if (!s) return;
        if (e.target instanceof Element && e.target.closest('input, textarea, select, #sol-settings-panel')) return;
        const k = e.key.toLowerCase();
        if ((k === 'z' && (e.ctrlKey || e.metaKey)) || k === 'u') {
            e.preventDefault();
            if (!overlayOpen()) s.undo();
        } else if (k === 'd' || k === ' ' || k === 'spacebar') {
            e.preventDefault();
            if (!overlayOpen()) s.drawStock();
        } else if (k === 'p' || k === 'escape') {
            togglePause();
        } else if (k === 'n') {
            btnNew.click();
        }
    });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden && activeScene && activeScene.started && !activeScene.won && !activeScene.paused) togglePause(true);
    });

    if (TOUCH_DEVICE) document.body.classList.add('has-touch');
    function boot() {
        const game = new Phaser.Game({
            type: Phaser.AUTO,
            parent: stageEl,
            width: W,
            height: H,
            transparent: true,
            scale: {
                mode: Phaser.Scale.FIT,
                autoCenter: Phaser.Scale.CENTER_BOTH
            },
            input: { activePointers: 2 },
            render: { powerPreference: 'high-performance', antialias: true },
            scene: [SolitaireScene]
        });
        window.__solPhaserGame = game;
        if (typeof ResizeObserver === 'function') {
            new ResizeObserver(() => { if (game.isBooted) game.scale.refresh(); }).observe(stageEl);
        }
        game.events.once('ready', () => game.scale.refresh());
    }

    // Card faces are baked once, so wait (briefly) for the web fonts first.
    const fontsReady = document.fonts && document.fonts.load
        ? Promise.all([
            document.fonts.load('800 24px Inter'),
            document.fonts.load('40px Bangers')
        ]).catch(() => null)
        : Promise.resolve();
    Promise.race([fontsReady, new Promise((r) => setTimeout(r, 1500))]).then(boot);
})();
