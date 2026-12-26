import Phaser from 'phaser';
import { view, fitView, PLAYERS, INK, WHITE, FONT, Fx, playSound, motionOff, clamp, easeOutBack, drawMascot } from './common.js';
import { Stage } from './stage.js';
import { Tug } from './minis/tug.js';
import { SplashDraw } from './minis/splash-draw.js';
import { Bumper } from './minis/bumper.js';
import { BlindClock } from './minis/blind-clock.js';
import { HurdleDash } from './minis/hurdle-dash.js';

export const MINIS = [Tug, SplashDraw, Bumper, BlindClock, HurdleDash];

const INTRO_FIRST = 2.3;      // seconds the rules card stays up the first time a game shows
const INTRO_AGAIN = 1.3;
const COUNT_STEP = 0.62;
const RESULT_TIME = 2.4;
const LS_SERIES = 'duel:series';

function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
}

export function loadSeries() {
    try {
        const v = JSON.parse(localStorage.getItem(LS_SERIES));
        if (v && typeof v === 'object') return { 1: v[1] | 0, 2: v[2] | 0 };
    } catch (_) { /* ignore */ }
    return { 1: 0, 2: 0 };
}

export function saveSeries(s) {
    try { localStorage.setItem(LS_SERIES, JSON.stringify(s)); } catch (_) { /* ignore */ }
}

export class DuelScene extends Phaser.Scene {
    constructor() {
        super('DuelScene');
        this.cb = { onMatchEnd: null, onMenu: null };
        this.state = 'boot';
        this.paused = false;
        this.scores = [0, 0, 0];
        this.frameStamp = performance.now();
    }

    create() {
        this.applyCamera();

        this.bgG = this.add.graphics().setDepth(0);
        this.g = this.add.graphics().setDepth(1);
        this.hudG = this.add.graphics().setDepth(5);
        this.overG = this.add.graphics().setDepth(10);
        this.fx = new Fx();
        this.mini = null;
        this.stage = null;
        this.round = 0;
        this.cfg = { mode: 'mix', target: 3 };
        this.bag = [];
        this.lastId = null;
        this.seen = {};
        this.stateT = 0;
        this.bannerT = 0;
        this.flashA = 0;
        this.flashC = 0xffffff;
        this.goT = 0;
        this.countShown = -1;
        this.scorePop = [0, 0, 0];
        this.endTimer = 0;
        this.introDur = INTRO_FIRST;

        this.buildHud();
        this.openMenu();
    }

    /* ---------- filling the window ---------- */

    // Make the canvas the window's shape and point the camera at the field in it.
    applyCamera() {
        const { RES } = view;
        const w = view.right - view.left;
        const h = view.bottom - view.top;
        if (this.scale.width !== w * RES || this.scale.height !== h * RES) this.scale.resize(w * RES, h * RES);
        const cam = this.cameras.main;
        cam.setSize(w * RES, h * RES);
        cam.setZoom(RES);
        cam.setScroll(view.left - (w * (RES - 1)) / 2, view.top - (h * (RES - 1)) / 2);
    }

    // The window changed. Mid-match the field keeps its width, as the duel is laid out by it.
    relayout() {
        fitView(this.state === 'menu' || this.state === 'matchend');
        this.applyCamera();
        this.positionHud();
        this.bgG.clear();
        const back = this.mini || this.stage;
        if (back) back.drawBg();
        // A paused duel is not redrawn each frame, so draw it once in its new place.
        if (this.paused && this.mini) {
            this.g.clear();
            this.hudG.clear();
            this.mini.draw(this.g);
            this.drawHud();
        }
    }

    /* ---------- text + HUD ---------- */

    makeText(x, y, str, size, color, opts) {
        opts = opts || {};
        const t = this.add.text(x, y, str, {
            fontFamily: FONT,
            fontSize: size + 'px',
            color: color || '#ffffff',
            stroke: '#111111',
            strokeThickness: opts.stroke !== undefined ? opts.stroke : Math.max(4, Math.round(size * 0.14)),
            align: 'center',
            padding: { left: 12, right: 12, top: 6, bottom: 6 },
            resolution: view.RES
        });
        t.setOrigin(opts.ox !== undefined ? opts.ox : 0.5, opts.oy !== undefined ? opts.oy : 0.5);
        t.setDepth(opts.depth || 2);
        return t;
    }

    buildHud() {
        const { W } = view;
        this.hud = {
            label: [null],
            score: [null],
            bw: 168, x: [0, 0, 0], y: 0
        };
        for (const p of [1, 2]) {
            this.hud.label[p] = this.makeText(0, 22, PLAYERS[p].name, 18, '#ffffff', { depth: 6, stroke: 4 });
            this.hud.score[p] = this.makeText(0, 47, '0', 42, '#ffffff', { depth: 6, stroke: 7 });
        }
        this.hud.title = this.makeText(W / 2, 24, '', 34, '#ffffff', { depth: 6, stroke: 6 });
        this.hud.sub = this.makeText(W / 2, 52, '', 19, '#fde68a', { depth: 6, stroke: 4 });

        // key hints / tap-zone hints at the bottom
        const keys = view.finePointer;
        this.hint = [null];
        for (const p of [1, 2]) {
            const label = keys
                ? PLAYERS[p].name + (p === 1 ? '  ·  A W S D' : '  ·  ← ↑ ↓ →')
                : PLAYERS[p].name + '  ·  TAP THIS SIDE';
            this.hint[p] = this.makeText(0, 0, label, 19, '#ffffff', { depth: 6, stroke: 4 });
        }

        // banner (round card, countdown, result)
        this.bRound = this.makeText(W / 2, 142, '', 30, '#fde047', { depth: 12, stroke: 6 });
        this.bMain = this.makeText(W / 2, 218, '', 88, '#ffffff', { depth: 12, stroke: 12 });
        this.bSub = this.makeText(W / 2, 306, '', 30, '#ffffff', { depth: 12, stroke: 6 });
        this.positionHud();
        this.hideBanner();
        this.setHudVisible(false);
    }

    // The scoreboard sits at the top of the screen, clear of the corner buttons: the back arrow
    // on the left, settings, full screen and help on the right.
    positionHud() {
        const { W } = view;
        const { bw } = this.hud;
        const padL = Math.max(22, 60 / view.scale);
        const padR = Math.max(22, 154 / view.scale);
        let x1 = view.left + padL;
        let x2 = view.right - padR - bw;
        let y = view.top;
        // A very narrow window has no room between the buttons: go underneath them.
        if (x2 - (x1 + bw) < 210) {
            x1 = view.left + 22;
            x2 = view.right - 22 - bw;
            y = view.top + 56 / view.scale;
        }
        this.hud.x = [0, x1, x2];
        this.hud.y = y;
        for (const p of [1, 2]) {
            const lx = p === 1 ? x1 + 114 : x2 + 54;
            this.hud.label[p].setPosition(lx, y + 22);
            this.hud.score[p].setPosition(lx, y + 47);
            this.hint[p].setPosition(p === 1 ? W * 0.25 : W * 0.75, view.bottom - 20);
        }
        // the title takes the middle of the gap between the two scores
        const mid = Math.max(Math.min(W / 2, x2 - 105), x1 + bw + 105);
        this.hud.title.setPosition(mid, y + 24);
        this.hud.sub.setPosition(mid, y + 52);
        for (const t of [this.bRound, this.bMain, this.bSub]) t.setX(W / 2);
        this.bSub.setWordWrapWidth(Math.min(W * 0.8, 820));
    }

    setHudVisible(v) {
        for (const p of [1, 2]) {
            this.hud.label[p].setVisible(v);
            this.hud.score[p].setVisible(v);
            this.hint[p].setVisible(v);
        }
        this.hud.title.setVisible(v);
        this.hud.sub.setVisible(v);
        this.hudOn = v;
    }

    hideBanner() {
        this.bRound.setVisible(false);
        this.bMain.setVisible(false);
        this.bSub.setVisible(false);
        this.bannerOn = false;
    }

    showBanner(round, main, sub, mainColor, mainSize, mainY) {
        this.bRound.setText(round || '').setVisible(!!round);
        this.bMain.setText(main || '').setColor(mainColor || '#ffffff').setFontSize((mainSize || 88) + 'px').setVisible(!!main);
        this.bMain.setY(mainY || 218);
        this.bSub.setText(sub || '').setVisible(!!sub);
        this.bannerT = 0;
        this.bannerOn = true;
    }

    drawHud() {
        if (!this.hudOn) return;
        const { W, bottom } = view;
        const g = this.hudG;
        const { bw, y } = this.hud;
        for (const p of [1, 2]) {
            const bx = this.hud.x[p];
            g.fillStyle(0x000000, 0.25);
            g.fillRoundedRect(bx + 4, y + 14, bw, 58, 12);
            g.fillStyle(PLAYERS[p].dark, 1);
            g.fillRoundedRect(bx, y + 8, bw, 58, 12);
            g.lineStyle(4, INK, 1);
            g.strokeRoundedRect(bx, y + 8, bw, 58, 12);
            const mx = p === 1 ? bx + 34 : bx + bw - 34;
            const winning = this.scores[p] > this.scores[3 - p];
            drawMascot(g, mx, y + 38, 18, PLAYERS[p], {
                face: winning ? 'cheer' : 'happy', feet: false, lookX: p === 1 ? 1 : -1,
                t: motionOff() ? undefined : this.frameStamp / 1000
            });
            // match point pips
            const need = this.cfg.target;
            for (let i = 0; i < need; i++) {
                const px = p === 1 ? bx + 82 + i * 14 : bx + bw - 82 - i * 14;
                g.fillStyle(i < this.scores[p] ? 0xfde047 : 0x000000, i < this.scores[p] ? 1 : 0.35);
                g.fillCircle(px, y + 59, 4);
            }
            const sc = 1 + this.scorePop[p] * 0.6;
            this.hud.score[p].setScale(sc);
            this.scorePop[p] = Math.max(0, this.scorePop[p] - 0.04);
        }
        // key / tap hints
        for (const p of [1, 2]) {
            const w = 210;
            const x = (p === 1 ? W * 0.25 : W * 0.75) - w / 2;
            g.fillStyle(PLAYERS[p].dark, 0.92);
            g.fillRoundedRect(x, bottom - 36, w, 32, 16);
            g.lineStyle(3, INK, 1);
            g.strokeRoundedRect(x, bottom - 36, w, 32, 16);
        }
        // touch: show the two halves
        if (view.touch && this.state !== 'menu') {
            g.lineStyle(3, WHITE, 0.25);
            for (let ly = y + 84; ly < bottom - 44; ly += 22) g.lineBetween(W / 2, ly, W / 2, ly + 10);
        }
    }

    updateHudText() {
        for (const p of [1, 2]) this.hud.score[p].setText(String(this.scores[p]));
        const mini = this.mini ? this.mini.constructor.meta.title : '';
        this.hud.title.setText(mini);
        const r = this.cfg.mode === 'mix' ? 'Round ' + this.round : 'Round ' + this.round;
        this.hud.sub.setText(r + '  ·  first to ' + this.cfg.target);
    }

    /* ---------- flow ---------- */

    clearStage() {
        if (this.mini) { this.mini.destroy(); this.mini = null; }
        this.bgG.clear();
        this.g.clear();
        this.fx.clear();
        this.stage = null;
        // Between duels the field can take the window's new shape.
        fitView(true);
        this.applyCamera();
        if (this.hud) this.positionHud();
    }

    openMenu() {
        this.clearStage();
        this.stage = new Stage(this, 0);
        this.state = 'menu';
        this.stateT = 0;
        this.paused = false;
        this.hideBanner();
        this.setHudVisible(false);
        this.hudG.clear();
        this.overG.clear();
        if (this.cb.onMenu) this.cb.onMenu();
    }

    startMatch(cfg) {
        this.cfg = { mode: cfg.mode || 'mix', target: cfg.target || 3 };
        this.scores = [0, 0, 0];
        this.round = 0;
        this.bag = [];
        this.lastId = null;
        this.seen = {};
        this.paused = false;
        this.setHudVisible(true);
        this.nextRound();
    }

    pickNext() {
        if (this.cfg.mode !== 'mix') return MINIS.find((m) => m.meta.id === this.cfg.mode) || MINIS[0];
        if (!this.bag.length) {
            this.bag = shuffle(MINIS.slice());
            if (this.bag.length > 1 && this.bag[this.bag.length - 1].meta.id === this.lastId) {
                this.bag.unshift(this.bag.pop());
            }
        }
        return this.bag.pop();
    }

    nextRound() {
        this.clearStage();
        const Cls = this.pickNext();
        this.round++;
        this.lastId = Cls.meta.id;
        this.mini = new Cls(this);
        this.mini.texts.forEach((t) => t.setVisible(false));   // the rules card comes first
        this.state = 'intro';
        this.stateT = 0;
        this.goT = 0;
        this.countShown = -1;
        this.introDur = this.seen[Cls.meta.id] ? INTRO_AGAIN : INTRO_FIRST;
        this.seen[Cls.meta.id] = true;
        this.updateHudText();
        const tip = view.touch && !view.finePointer ? Cls.meta.tipTouch : Cls.meta.tipKey;
        this.showBanner('ROUND ' + this.round, Cls.meta.title.toUpperCase(), tip, '#ffffff', 84, 214);
        playSound('whoosh');
    }

    startPlay() {
        this.state = 'play';
        this.stateT = 0;
        this.mini.texts.forEach((t) => t.setVisible(true));
        this.mini.begin();
        if (!this.mini.ownCountdown) {
            this.goT = 0.6;
            this.showBanner('', 'GO!', '', '#86efac', 120, 250);
            playSound('go');
        } else {
            this.hideBanner();
        }
    }

    endRound(winner, text) {
        if (this.state !== 'play' || !this.mini || this.mini.ended) return;
        this.mini.ended = true;
        if (winner) {
            this.scores[winner]++;
            this.scorePop[winner] = 1;
            const { W } = view;
            const x = winner === 1 ? W * 0.28 : W * 0.72;
            this.fx.confetti(x, 380, 34, [PLAYERS[winner].main, 0xfde047, WHITE, PLAYERS[winner].light], 1.3);
            playSound('point', winner);
        } else {
            playSound('draw');
        }
        this.hud.score[1].setText(String(this.scores[1]));
        this.hud.score[2].setText(String(this.scores[2]));
        this.state = 'result';
        this.stateT = 0;
        this.resultWinner = winner;
        this.showBanner('', winner ? PLAYERS[winner].name + ' SCORES!' : 'NO POINT!', text,
            winner ? PLAYERS[winner].css : '#e5e7eb', 78, winner ? 236 : 236);
        if (winner) this.bMain.setColor(winner === 1 ? '#93c5fd' : '#fdba74');
    }

    afterResult() {
        const t = this.cfg.target;
        if (this.scores[1] >= t || this.scores[2] >= t) {
            this.finishMatch();
        } else {
            this.nextRound();
        }
    }

    finishMatch() {
        const winner = this.scores[1] >= this.cfg.target ? 1 : 2;
        const series = loadSeries();
        series[winner]++;
        saveSeries(series);
        this.clearStage();
        this.hideBanner();
        this.stage = new Stage(this, winner);
        this.state = 'matchend';
        this.stateT = 0;
        this.endTimer = 1.1;
        this.matchInfo = { winner, scores: this.scores.slice(), series };
        this.fx.confetti(view.W / 2, 330, 80, [0xf472b6, 0xfde047, 0x38bdf8, 0x4ade80, WHITE], 2.2);
        playSound('win');
        this.setHudVisible(true);
        this.hud.title.setText('MATCH OVER');
        this.hud.sub.setText('P' + winner + ' wins ' + Math.max(this.scores[1], this.scores[2]) + ' \u2013 ' + Math.min(this.scores[1], this.scores[2]));
    }

    setPaused(v) {
        if (v && !(this.state === 'intro' || this.state === 'countdown' || this.state === 'play' || this.state === 'result')) return false;
        this.paused = !!v;
        return true;
    }

    press(p, x, y) {
        if (this.paused) return;
        if (this.state === 'play' || this.state === 'result') {
            if (this.mini) this.mini.press(p);
        }
        if (this.state === 'play') {
            const { W, bottom } = view;
            const px = x === undefined ? (p === 1 ? W * 0.25 : W * 0.75) : x;
            const py = y === undefined ? bottom - 20 : y;
            this.fx.ring(px, py, PLAYERS[p].main, 8, 40, 0.3);
        }
    }

    flash(color, a) {
        if (motionOff()) a *= 0.4;
        this.flashC = color;
        this.flashA = Math.max(this.flashA, a);
    }

    shake(intensity, ms) {
        if (motionOff()) return;
        this.cameras.main.shake(ms || 120, intensity * view.shakeScale);
    }

    /* ---------- frame ---------- */

    update(time, delta) {
        if (this.paused) return;
        const dt = Math.min(delta / 1000, 0.05);
        this.frameStamp = performance.now();
        this.stateT += dt;
        this.bannerT += dt;
        this.g.clear();
        this.hudG.clear();
        this.overG.clear();
        this.fx.update(dt);

        switch (this.state) {
            case 'menu':
                if (this.stage) this.stage.draw(this.g, dt);
                break;
            case 'matchend':
                if (this.stage) this.stage.draw(this.g, dt);
                if (this.endTimer > 0) {
                    this.endTimer -= dt;
                    if (this.endTimer <= 0 && this.cb.onMatchEnd) this.cb.onMatchEnd(this.matchInfo);
                }
                break;
            case 'intro':
                this.mini.update(dt);
                this.mini.draw(this.g);
                this.dim(0.5, 96, 340);
                if (this.stateT >= this.introDur) {
                    if (this.mini.ownCountdown) {
                        this.startPlay();
                    } else {
                        this.state = 'countdown';
                        this.stateT = 0;
                        this.countShown = -1;
                        this.hideBanner();
                        this.mini.texts.forEach((t) => t.setVisible(true));
                    }
                }
                break;
            case 'countdown': {
                this.mini.update(dt);
                this.mini.draw(this.g);
                const n = 3 - Math.floor(this.stateT / COUNT_STEP);
                if (n !== this.countShown && n >= 1) {
                    this.countShown = n;
                    this.showBanner('', String(n), '', '#fde047', 170, 250);
                    playSound('count', n);
                }
                if (this.stateT >= COUNT_STEP * 3) this.startPlay();
                break;
            }
            case 'play':
                this.mini.update(dt);
                this.mini.draw(this.g);
                if (this.goT > 0) {
                    this.goT -= dt;
                    if (this.goT <= 0 && this.state === 'play') this.hideBanner();
                }
                break;
            case 'result':
                this.mini.update(dt);
                this.mini.draw(this.g);
                this.dim(0.35, 176, 346);
                if (this.stateT >= RESULT_TIME) this.afterResult();
                break;
            default:
                break;
        }

        this.fx.draw(this.g);
        this.drawHud();

        if (this.flashA > 0) {
            this.overG.fillStyle(this.flashC, clamp(this.flashA, 0, 1));
            this.overG.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
            this.flashA = Math.max(0, this.flashA - dt * 2.6);
        }

        if (this.bannerOn) {
            const k = easeOutBack(clamp(this.bannerT / 0.3, 0, 1));
            const sc = motionOff() ? 1 : 0.5 + 0.5 * k;
            this.bMain.setScale(sc);
            this.bSub.setScale(1);
        }
    }

    // darken the playfield behind a banner
    dim(alpha, y0, y1) {
        if (!this.bannerOn) return;
        const { W } = view;
        const w = Math.min(W * 0.86, 880);
        this.overG.fillStyle(0x000000, alpha);
        this.overG.fillRoundedRect((W - w) / 2, y0, w, y1 - y0, 20);
    }
}
