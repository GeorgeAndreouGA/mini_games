import Phaser from 'phaser';
import { crisp } from './crisp.js';
import {
    Sim, MAPS, TOWERS, TOWER_ORDER, TARGET_LABELS, BUGS, TILE, COLS, ROWS, WIDTH, HEIGHT,
    WIN_WAVE, MAX_LEVEL, makeWave, towerStats, SELL_RATE
} from './pest-logic.js';
import { makeTextures, drawGarden, makeCtx, INK, BUG_COLOR, FRAMES } from './pest-art.js';
import { Stunts } from './pest-anim.js';

(() => {
    'use strict';

    // ── DOM ──
    const $ = (id) => document.getElementById(id);
    const stageEl = $('game-stage');
    const boardEl = $('board');
    const toastEl = $('toast');
    const overlay = $('overlay');
    const overlayMsg = $('overlayMessage');
    const overlaySub = $('overlaySubtext');
    const mapPickerEl = $('mapPicker');
    const overlayActions = $('overlayActions');
    const shopEl = $('shop');
    const inspectEl = $('inspect');
    const waveBtn = $('waveBtn');
    const waveBtnMain = $('waveBtnMain');
    const waveBtnSub = $('waveBtnSub');
    const speedBtn = $('speedBtn');
    const pauseBtn = $('pauseBtn');
    const livesEl = $('lives');
    const coinsEl = $('coins');
    const waveEl = $('wave');
    const scoreEl = $('score');
    const bestEl = $('best');

    const TOUCH_DEVICE = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    const OS_REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const portraitMQ = window.matchMedia('(orientation: portrait)');

    const KEY_BEST = 'pest:best:';
    const KEY_MAP = 'pest:map';

    const BUG_SCALE = { aphid: 0.85, ant: 0.8, beetle: 0.95, wasp: 0.9, snail: 1.0, stag: 1.05 };
    // board pixels walked in one turn of each bug's leg loop
    const STRIDE = { aphid: 26, ant: 24, beetle: 30, wasp: 40, snail: 30, stag: 46 };
    const BUG_PLURAL = { aphid: 'Aphids', ant: 'Ants', beetle: 'Beetles', wasp: 'Wasps', snail: 'Snails', stag: 'Stag King' };
    const ROTATING = { sling: true, pepper: true, hawk: true, honey: false };
    const LEVEL_RING = [0, 0xd5dbe3, 0xffd23f];

    let portrait = portraitMQ.matches;
    let scene = null;
    let game = null;
    let renderK = 1; // backing pixels per game pixel on big desktop boards (crisp.js)

    const state = {
        phase: 'menu',          // menu | playing | paused | over | victory
        mapIndex: loadMap(),
        speed: 1,
        selType: null,
        selTile: null,          // {c, r}
        selTower: null,
        hover: null,            // {c, r}
        sellArmedUntil: 0,
        sim: null,
        lastRender: {}
    };

    // ── helpers ──
    function noMotion() { return OS_REDUCED || Boolean(window._pestNoMotion); }
    function playSound(name, arg) { if (window.pestSound && window.pestSound.play) window.pestSound.play(name, arg); }
    function loadBest(i) { try { return parseInt(localStorage.getItem(KEY_BEST + MAPS[i].id), 10) || 0; } catch (_) { return 0; } }
    function saveBest(i, v) { try { localStorage.setItem(KEY_BEST + MAPS[i].id, String(v)); } catch (_) {} }
    function loadMap() {
        try {
            const v = parseInt(localStorage.getItem(KEY_MAP), 10);
            if (v >= 0 && v < MAPS.length) return v;
        } catch (_) {}
        return 0;
    }
    function saveMap(i) { try { localStorage.setItem(KEY_MAP, String(i)); } catch (_) {} }
    function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
    function setText(el, v) { if (el.textContent !== v) el.textContent = v; }
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function frameW() { return portrait ? HEIGHT : WIDTH; }
    function frameH() { return portrait ? WIDTH : HEIGHT; }
    // Map-space (landscape frame) point to screen (canvas) point.
    function PX(x, y) { return portrait ? y : x; }
    function PY(x, y) { return portrait ? x : y; }
    function screenAngle(a) { return portrait ? Math.PI / 2 - a : a; }
    function lerpAngle(a, b, t) {
        let d = (b - a) % (Math.PI * 2);
        if (d > Math.PI) d -= Math.PI * 2;
        if (d < -Math.PI) d += Math.PI * 2;
        return a + d * t;
    }
    function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
    }
    function coinSpan(n) {
        const s = el('span', 'cost');
        s.appendChild(el('i', 'coin-dot'));
        s.appendChild(document.createTextNode(String(n)));
        return s;
    }

    // ── Toasts ──
    let toastTimer = 0;
    function toast(msg, kind, ms) {
        toastEl.textContent = msg;
        toastEl.className = 'toast show' + (kind ? ' ' + kind : '');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { toastEl.className = 'toast'; }, ms || 1900);
    }

    // ── Scene ──
    class PestScene extends Phaser.Scene {
        constructor() { super('pest'); }

        create() {
            scene = this;
            makeTextures(this);

            this.mapGfx = this.add.graphics().setDepth(0);
            this.decor = this.add.container(0, 0).setDepth(1);
            this.uiGfx = this.add.graphics().setDepth(5);
            this.fxGfx = this.add.graphics().setDepth(40);
            this.hpGfx = this.add.graphics().setDepth(50);

            this.towerSprites = new Map();
            this.bugSprites = new Map();
            this.particles = [];
            this.effects = [];
            this.recoil = new Map();
            this.texts = [];
            this.clock = 0;
            this.pumpkins = [];
            this.burrows = [];
            this.stunts = new Stunts(this);
            this.anim = 0;             // animation clock: stands still while the game is paused

            this.ghostBase = this.add.image(0, 0, 'tb_sling').setDepth(12).setVisible(false).setAlpha(0.7);
            this.ghostHead = this.add.image(0, 0, 'th_sling').setDepth(13).setVisible(false).setAlpha(0.7);

            for (let i = 0; i < 18; i++) {
                const t = this.add.text(0, 0, '', {
                    fontFamily: 'Bangers, Inter, sans-serif', fontSize: '26px', color: '#ffe14d',
                    stroke: '#111111', strokeThickness: 5
                }).setOrigin(0.5).setDepth(60).setVisible(false);
                this.texts.push({ obj: t, t: 0, dur: 1, vy: 0, active: false });
            }

            this.applyOrientation();
            buildShop();
            setSim(new Sim(state.mapIndex));
            showMenu();
            refreshAll(true);
        }

        applyOrientation() {
            boardEl.dataset.orient = portrait ? 'portrait' : 'landscape';
            const w = frameW();
            const h = frameH();
            if (this.scale.width !== w * renderK || this.scale.height !== h * renderK) this.scale.resize(w * renderK, h * renderK);
            this.uiCtx = makeCtx(this.uiGfx, portrait);
            this.fxCtx = makeCtx(this.fxGfx, portrait);
            this.particles.length = 0;
            this.effects.length = 0;
            this.stunts.clear();
            this.redrawGarden();
            // sprites are re-aimed next frame
            for (const s of this.towerSprites.values()) s.rot = null;
            for (const s of this.bugSprites.values()) s.rot = null;
        }

        redrawGarden() {
            const sim = state.sim;
            if (!sim) return;
            drawGarden(this.mapGfx, sim, portrait, state.mapIndex + 1);
            for (const s of this.pumpkins) s.destroy();
            for (const s of this.burrows) s.destroy();
            this.pumpkins = [];
            this.burrows = [];
            const seen = new Set();
            for (const wps of sim.map.paths) {
                const [gc, gr] = wps[wps.length - 1];
                if (!seen.has(gc + ',' + gr)) {
                    seen.add(gc + ',' + gr);
                    const x = (gc + 0.5) * TILE;
                    const y = (gr + 0.5) * TILE;
                    const p = this.add.image(PX(x, y), PY(x, y) - 4, 'pumpkin0').setDepth(8).setScale(0.78);
                    Object.assign(p, { baseScale: 0.78, homeX: p.x, homeY: p.y, squash: 0, squashV: 0, hurt: 0, happy: 0 });
                    this.pumpkins.push(p);
                }
                const [sc, sr] = wps[0];
                const bx = (sc + 0.5) * TILE + 20;
                const by = (sr + 0.5) * TILE;
                this.burrows.push(this.add.image(PX(bx, by), PY(bx, by), 'burrow').setDepth(2));
            }
            this.setPumpkinMood(0, true);
        }

        setPumpkinMood(mood) {
            this.mood = mood;
        }

        // the pumpkin breathes, blinks, trembles when a bug is close and winces at a bite
        animatePumpkins(sim, dt) {
            const still = noMotion();
            const t = this.anim;
            for (const p of this.pumpkins) {
                // squash spring, kicked by bites and cheers
                p.squashV += (-260 * p.squash - 11 * p.squashV) * Math.min(dt, 0.033);
                p.squash += p.squashV * Math.min(dt, 0.033);
                if (p.hurt > 0) p.hurt -= dt;
                if (p.happy > 0) p.happy -= dt;
                let near = false;
                for (const e of sim.enemies) {
                    if (Math.hypot(PX(e.x, e.y) - p.homeX, PY(e.x, e.y) - p.homeY) < 165) { near = true; break; }
                }
                let key = 'pumpkin' + this.mood;
                if (p.hurt > 0) key = 'pumpkin_ouch';
                else if ((t + p.homeX) % 3.6 < 0.13) key += 'b';
                if (p.texture.key !== key) p.setTexture(key);
                const k = still ? 0 : p.squash;
                const breathe = still ? 0 : Math.sin(t * 2.2) * 0.02;
                const hop = still || p.happy <= 0 ? 0 : Math.abs(Math.sin(p.happy * 11)) * 12;
                const shiver = still || !near || p.hurt > 0 ? 0 : Math.sin(t * 38) * 1.6;
                p.setScale(p.baseScale * (1 + k * 0.6 - breathe * 0.5), p.baseScale * (1 - k + breathe));
                p.setPosition(p.homeX + shiver, p.homeY - hop + k * 22);
                p.setRotation(still ? 0 : p.hurt > 0 ? Math.sin(p.hurt * 45) * 0.12 : 0);
                if (near && !still && Math.random() < dt * 2.2) {
                    this.particles.push({ x: p.homeX + (Math.random() < 0.5 ? -30 : 30), y: p.homeY - 16, vx: 0, vy: -20, life: 0.5, max: 0.5, size: 3.2, color: 0x7ed3ff });
                }
            }
        }

        // the sprite of a bug that has just left the game, for its send-off
        takeBug(e) {
            const s = this.bugSprites.get(e.id);
            if (!s) return null;
            this.bugSprites.delete(e.id);
            s.shadow.destroy();
            return s.img;
        }

        // dirt flies when a bug crawls out of its burrow
        emerge(x, y) {
            this.burst(x, y + 6, 0x8a6035, 4, 70, 0.4, 3.5);
        }

        // ── effects ──
        burst(x, y, color, n, speed, life, size) {
            if (noMotion()) n = Math.ceil(n / 3);
            for (let i = 0; i < n && this.particles.length < 280; i++) {
                const a = Math.random() * Math.PI * 2;
                const s = speed * (0.35 + Math.random() * 0.8);
                this.particles.push({
                    x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.2,
                    life: life * (0.6 + Math.random() * 0.6), max: life, size: size * (0.7 + Math.random() * 0.6), color
                });
            }
        }

        ring(x, y, r0, r1, dur, color, width, fill) {
            if (this.effects.length < 60) this.effects.push({ kind: 'ring', x, y, r0, r1, dur, t: 0, color, width: width || 4, fill: fill || 0 });
        }

        pop(x, y, text, color) {
            const slot = this.texts.find((s) => !s.active) || this.texts[0];
            slot.active = true;
            slot.t = 0;
            slot.dur = 0.9;
            slot.vy = -46;
            slot.obj.setText(text).setColor(color || '#ffe14d').setPosition(x, y).setVisible(true).setAlpha(1).setScale(0.6);
        }

        // ── events from the rules ──
        handleEvents(events) {
            for (const ev of events) {
                switch (ev.t) {
                    case 'place': {
                        const t = ev.tower;
                        const x = PX(t.x, t.y);
                        const y = PY(t.x, t.y);
                        this.burst(x, y + 10, 0xe6bb80, 9, 90, 0.5, 4);
                        this.ring(x, y, 10, 44, 0.3, 0xffffff, 3);
                        playSound('place');
                        break;
                    }
                    case 'upgrade': {
                        const t = ev.tower;
                        const x = PX(t.x, t.y);
                        const y = PY(t.x, t.y);
                        this.burst(x, y, 0xffe14d, 12, 130, 0.6, 3.5);
                        this.ring(x, y, 12, 52, 0.4, 0xffe14d, 4);
                        const ts = this.towerSprites.get(t.id);
                        if (ts) ts.pulse = 0.3;
                        playSound('upgrade');
                        break;
                    }
                    case 'sell': {
                        const t = ev.tower;
                        const x = PX(t.x, t.y);
                        const y = PY(t.x, t.y);
                        this.burst(x, y, 0xe6bb80, 10, 100, 0.5, 4);
                        this.pop(x, y - 10, '+' + ev.value, '#ffe14d');
                        playSound('sell');
                        break;
                    }
                    case 'shot': {
                        const t = ev.tower;
                        this.recoil.set(t.id, 1);
                        if (ev.kind === 'hawk') {
                            const x2 = PX(ev.x, ev.y);
                            const y2 = PY(ev.x, ev.y);
                            const ts = this.towerSprites.get(t.id);
                            if (noMotion() || !ts || ts.away) {
                                this.effects.push({ kind: 'claw', x: x2, y: y2, t: 0, dur: 0.22 });
                            } else {
                                ts.away = true;
                                this.stunts.swoop(PX(t.x, t.y), PY(t.x, t.y), x2, y2, 0.75 + 0.06 * t.level,
                                    () => this.effects.push({ kind: 'claw', x: x2, y: y2, t: 0, dur: 0.24 }),
                                    () => { ts.away = false; });
                            }
                        } else if (ev.kind === 'pepper') {
                            const ang = screenAngle(t.aim);
                            const x = PX(t.x, t.y) + Math.cos(ang) * 30;
                            const y = PY(t.x, t.y) + Math.sin(ang) * 30;
                            this.burst(x, y, 0xffb347, 5, 110, 0.3, 3.5);
                            if (!noMotion()) {
                                for (let i = 0; i < 4; i++) {
                                    this.particles.push({
                                        x: x + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 8,
                                        vx: Math.cos(ang) * (20 + i * 9), vy: Math.sin(ang) * (20 + i * 9) - 70,
                                        life: 0.6, max: 0.6, size: 5 + i, color: 0xd9dde3
                                    });
                                }
                            }
                        }
                        playSound(ev.kind);
                        break;
                    }
                    case 'pulse': {
                        const t = ev.tower;
                        const x = PX(t.x, t.y);
                        const y = PY(t.x, t.y);
                        this.ring(x, y, 14, t.stats.rangePx, 0.55, 0xffc933, 5, 0.1);
                        const ts = this.towerSprites.get(t.id);
                        if (ts) ts.jiggle = 1;
                        playSound('honey');
                        break;
                    }
                    case 'splash': {
                        const x = PX(ev.x, ev.y);
                        const y = PY(ev.x, ev.y);
                        this.ring(x, y, 6, ev.r, 0.32, 0xff8a1f, 6, 0.35);
                        this.burst(x, y, 0xffb347, 12, 170, 0.45, 4.5);
                        this.burst(x, y, 0x6b3d1d, 6, 100, 0.5, 4);
                        playSound('splash');
                        break;
                    }
                    case 'hit': {
                        const x = PX(ev.x, ev.y);
                        const y = PY(ev.x, ev.y);
                        this.burst(x, y, ev.big ? 0xffffff : 0xffe9a8, ev.big ? 8 : 3, ev.big ? 140 : 80, 0.25, ev.big ? 3.4 : 2.4);
                        playSound('hit');
                        break;
                    }
                    case 'kill': {
                        const e = ev.enemy;
                        const x = PX(ev.x, ev.y);
                        const y = PY(ev.x, ev.y);
                        this.burst(x, y, BUG_COLOR[e.type], e.boss ? 40 : 8, e.boss ? 260 : 130, e.boss ? 0.9 : 0.5, e.boss ? 6 : 3.5);
                        const img = noMotion() ? null : this.takeBug(e);
                        if (img) this.stunts.corpse(img, e.type, BUG_SCALE[e.type], e.boss);
                        this.ring(x, y, 4, e.boss ? 90 : 26, e.boss ? 0.5 : 0.25, 0xffffff, 3);
                        if (ev.reward >= 8) this.pop(x, y - 12, '+' + ev.reward, '#ffe14d');
                        playSound('kill');
                        if (e.boss) { playSound('boss'); this.cameras.main.shake(noMotion() ? 0 : 260, 0.006); }
                        break;
                    }
                    case 'leak': {
                        const x = PX(ev.x, ev.y);
                        const y = PY(ev.x, ev.y);
                        this.burst(x, y, 0xff5a4d, 10, 150, 0.5, 4);
                        // the pumpkin this bug was heading for takes the bite
                        const p = this.pumpkins.slice().sort((a, b) =>
                            Math.hypot(a.homeX - x, a.homeY - y) - Math.hypot(b.homeX - x, b.homeY - y))[0];
                        const bite = () => {
                            if (!p || !p.active) return;
                            p.hurt = 0.45;
                            p.squashV += 3.2;
                            this.burst(p.homeX, p.homeY, 0xff8a1f, 8, 120, 0.5, 4);
                        };
                        const img = noMotion() || !p ? null : this.takeBug(ev.enemy);
                        if (img) this.stunts.leap(img, p.homeX, p.homeY, BUG_SCALE[ev.enemy.type], bite);
                        else bite();
                        if (!noMotion()) this.cameras.main.shake(160, 0.005);
                        livesEl.classList.remove('flash');
                        void livesEl.offsetWidth;
                        livesEl.classList.add('flash');
                        playSound('leak');
                        break;
                    }
                    case 'boss':
                        toast('The Stag Beetle King is here!', 'danger', 2600);
                        break;
                    case 'waveStart':
                        playSound('waveStart');
                        break;
                    case 'waveClear':
                        for (const p of this.pumpkins) { p.happy = 1.1; p.squashV -= 2; }
                        reportScore();
                        toast('Wave ' + ev.n + ' cleared! +' + ev.bonus + ' coins', 'good', 2200);
                        playSound('waveClear');
                        break;
                    case 'early':
                        toast('Early bonus +' + ev.bonus + ' coins', 'good', 1500);
                        break;
                    case 'victory':
                        onVictory();
                        break;
                    case 'lose':
                        onGameOver();
                        break;
                    default:
                        break;
                }
            }
        }

        // ── per-frame ──
        update(time, delta) {
            const dtReal = Math.min(delta / 1000, 0.1);
            this.clock += dtReal;
            const sim = state.sim;
            if (sim && state.phase === 'playing') {
                let dt = dtReal * state.speed;
                while (dt > 1e-6 && !sim.over) {
                    const h = Math.min(dt, 1 / 60);
                    sim.update(h);
                    dt -= h;
                    const ev = sim.drainEvents();
                    if (ev.length) this.handleEvents(ev);
                    if (state.phase !== 'playing') break;
                }
            }
            const animDt = state.phase === 'paused' ? 0 : dtReal;
            this.anim += animDt;
            this.stunts.update(animDt);
            this.render(dtReal, sim);
            refreshHud();
        }

        render(dt, sim) {
            if (!sim) return;
            const t = this.clock;
            const moving = state.phase === 'playing' ? 1 : 0;

            // towers ---------------------------------------------------------
            const liveT = new Set();
            for (const tw of sim.towers) {
                liveT.add(tw.id);
                let s = this.towerSprites.get(tw.id);
                if (!s) {
                    s = {
                        base: this.add.image(0, 0, 'tb_' + tw.type).setDepth(10),
                        head: this.add.image(0, 0, 'th_' + tw.type).setDepth(11),
                        rot: null, born: t, pulse: 0, jiggle: 0, away: false, bee: null
                    };
                    if (tw.type === 'honey') s.bee = this.add.image(0, 0, 'bee0').setDepth(14);
                    this.towerSprites.set(tw.id, s);
                }
                const x = PX(tw.x, tw.y);
                const y = PY(tw.x, tw.y);
                const age = clamp((t - s.born) / 0.28, 0, 1);
                const pop = age < 1 ? 1 + Math.sin(age * Math.PI) * 0.18 - (1 - age) * 0.5 : 1;
                if (s.pulse > 0) s.pulse -= dt;
                const pulse = s.pulse > 0 ? 1 + Math.sin((1 - s.pulse / 0.3) * Math.PI) * 0.2 : 1;
                const lvScale = 1 + 0.06 * (tw.level - 1);
                s.base.setPosition(x, y).setScale(pop * lvScale);
                let rec = this.recoil.get(tw.id) || 0;
                if (rec > 0) { rec = Math.max(0, rec - dt * 7); this.recoil.set(tw.id, rec); }
                if (ROTATING[tw.type]) {
                    const target = screenAngle(tw.aim);
                    s.rot = s.rot === null ? target : lerpAngle(s.rot, target, clamp(dt * 14, 0, 1));
                    s.head.setRotation(s.rot);
                    s.head.setPosition(x - Math.cos(s.rot) * rec * 5, y - Math.sin(s.rot) * rec * 5);
                } else {
                    s.head.setRotation(0);
                    const bob = noMotion() ? 0 : Math.sin(t * 3 + tw.id) * 1.5;
                    s.head.setPosition(x, y + bob - rec * 3);
                }
                const size = pop * lvScale * pulse;
                let sx = size, sy = size;
                if (noMotion()) {
                    // no wobbles
                } else if (tw.type === 'sling') {
                    // drawn back further the closer the next pebble is
                    const ready = clamp(1 - tw.cd * tw.stats.rate, 0, 1);
                    const key = 'sling' + Math.round(ready * 4);
                    if (s.head.texture.key !== key) s.head.setTexture(key);
                } else if (tw.type === 'pepper') {
                    sx *= 1 - rec * 0.26;
                    sy *= 1 + rec * 0.22;
                } else if (tw.type === 'hawk') {
                    sy *= 1 + Math.sin(t * 2.4 + tw.id) * 0.04;
                    // a little shuffle of the wings now and then
                    if ((t + tw.id * 1.3) % 4 < 0.5) sy *= 1 + Math.sin(t * 40) * 0.12;
                } else if (tw.type === 'honey') {
                    if (s.jiggle > 0) s.jiggle = Math.max(0, s.jiggle - this.game.loop.delta / 420);
                    const wob = Math.sin(s.jiggle * 17) * s.jiggle * 0.2;
                    sx *= 1 + wob;
                    sy *= 1 - wob;
                }
                s.head.setScale(sx, sy);
                s.head.setVisible(!s.away);
                if (s.bee) {
                    const a = (noMotion() ? 0 : this.anim * 2.7) + tw.id;
                    s.bee.setTexture('bee' + (noMotion() ? 0 : Math.floor(this.anim * 18) % 2));
                    s.bee.setPosition(x + Math.cos(a) * 26, y - 8 + Math.sin(a) * 13 + Math.sin(a * 3) * 2);
                    s.bee.setFlipX(Math.sin(a) > 0).setScale(pop);
                }
            }
            for (const [id, s] of this.towerSprites) {
                if (!liveT.has(id)) {
                    s.base.destroy();
                    s.head.destroy();
                    if (s.bee) s.bee.destroy();
                    this.towerSprites.delete(id);
                    this.recoil.delete(id);
                }
            }

            // bugs ------------------------------------------------------------
            const hp = this.hpGfx;
            hp.clear();
            const liveB = new Set();
            for (const e of sim.enemies) {
                liveB.add(e.id);
                let s = this.bugSprites.get(e.id);
                if (!s) {
                    s = {
                        img: this.add.image(0, 0, 'bug_' + e.type + '0').setDepth(20),
                        shadow: this.add.image(0, 0, 'dot').setTint(0x000000).setAlpha(0.22).setDepth(15),
                        rot: null, tex: 0, born: this.anim, flash: 0, squash: 0
                    };
                    this.bugSprites.set(e.id, s);
                    if (e.d < 20 && !noMotion()) this.emerge(PX(e.x, e.y), PY(e.x, e.y));
                }
                const x = PX(e.x, e.y);
                const y = PY(e.x, e.y);
                // legs follow the distance walked, so slowed bugs really do trudge
                const turn = e.type === 'wasp' ? this.anim * 3.2 + e.id * 0.37 : (e.d + e.id * 7) / STRIDE[e.type];
                const frame = noMotion() ? 0 : Math.floor((turn % 1) * FRAMES);
                if (frame !== s.tex) { s.tex = frame; s.img.setTexture('bug_' + e.type + frame); }
                const target = screenAngle(e.ang);
                s.rot = s.rot === null ? target : lerpAngle(s.rot, target, clamp(dt * 12, 0, 1));
                const still = noMotion();
                const wob = still || e.type === 'snail' ? 0 : Math.sin(turn * Math.PI * 2) * 0.07;
                const fly = e.type === 'wasp' && !still ? Math.sin(this.anim * 9 + e.id) * 4 : 0;
                // crawl out of the burrow with a little pop, and flinch when hit
                const age = still ? 1 : clamp((this.anim - s.born) / 0.3, 0, 1);
                const grow = age < 1 ? 0.35 + 0.65 * age + Math.sin(age * Math.PI) * 0.22 : 1;
                if (e.flash > s.flash + 0.001) s.squash = 0.14;
                s.flash = e.flash;
                if (s.squash > 0) s.squash -= dt;
                const flinch = still || s.squash <= 0 ? 0 : Math.sin((s.squash / 0.14) * Math.PI) * (e.boss ? 0.07 : 0.2);
                const size = BUG_SCALE[e.type] * grow;
                s.img.setPosition(x, y + fly).setRotation(s.rot + wob).setScale(size * (1 - flinch), size * (1 + flinch)).setDepth(20 + y / 1000);
                if (e.flash > 0) s.img.setTintFill(0xffffff);
                else if (e.slowMul > 0) s.img.setTint(0xffe08a);
                else s.img.clearTint();
                s.shadow.setPosition(x + 2, y + 7 + (e.type === 'wasp' ? 8 : 0)).setScale((e.r * 2.2) / 16, (e.r * 1.35) / 16);
                if (e.hp < e.maxHp || e.boss) {
                    const w = Math.max(26, e.r * 2.3);
                    const bx = x - w / 2;
                    const by = y - e.r - (e.boss ? 20 : 13);
                    const ratio = clamp(e.hp / e.maxHp, 0, 1);
                    hp.fillStyle(INK, 1);
                    hp.fillRect(bx - 2, by - 2, w + 4, 8);
                    hp.fillStyle(ratio > 0.5 ? 0x6fd35a : ratio > 0.25 ? 0xffc933 : 0xf0453a, 1);
                    hp.fillRect(bx, by, w * ratio, 4);
                }
            }
            for (const [id, s] of this.bugSprites) {
                if (!liveB.has(id)) { s.img.destroy(); s.shadow.destroy(); this.bugSprites.delete(id); }
            }

            // pumpkin ---------------------------------------------------------
            const lifeRatio = sim.lives / sim.maxLives;
            this.setPumpkinMood(lifeRatio > 0.5 ? 0 : lifeRatio > 0.25 ? 1 : 2);
            this.animatePumpkins(sim, state.phase === 'paused' ? 0 : dt);

            this.drawOverlays(sim, dt);
        }

        drawOverlays(sim, dt) {
            const ui = this.uiGfx;
            ui.clear();
            const fx = this.fxGfx;
            fx.clear();
            const ghostOn = this.drawSelection(sim, ui);

            // level rings under tower sprites
            for (const tw of sim.towers) {
                if (tw.level < 2) continue;
                ui.lineStyle(5, INK, 1);
                ui.strokeCircle(PX(tw.x, tw.y), PY(tw.x, tw.y), 33);
                ui.lineStyle(3, LEVEL_RING[tw.level - 1], 1);
                ui.strokeCircle(PX(tw.x, tw.y), PY(tw.x, tw.y), 33);
            }
            if (!ghostOn) this.ghostBase.setVisible(false), this.ghostHead.setVisible(false);

            // level pips on top
            const hp = this.hpGfx;
            for (const tw of sim.towers) {
                const x = PX(tw.x, tw.y);
                const y = PY(tw.x, tw.y) + 31;
                for (let i = 0; i < tw.level; i++) {
                    const px = x + (i - (tw.level - 1) / 2) * 11;
                    hp.fillStyle(INK, 1);
                    hp.fillCircle(px, y, 5.2);
                    hp.fillStyle(i === 2 ? 0xffd23f : i === 1 ? 0xd5dbe3 : 0xe6a35c, 1);
                    hp.fillCircle(px, y, 3.4);
                }
            }

            // projectiles
            for (const p of sim.projectiles) {
                if (p.kind === 'pebble') {
                    const x = PX(p.x, p.y);
                    const y = PY(p.x, p.y);
                    fx.fillStyle(INK, 1);
                    fx.fillCircle(x, y, 5.6);
                    fx.fillStyle(0xc2c9d1, 1);
                    fx.fillCircle(x - 0.6, y - 0.6, 3.6);
                } else {
                    const u = Math.min(1, p.u);
                    const arc = Math.sin(u * Math.PI) * 52;
                    const x = PX(p.x, p.y);
                    const y = PY(p.x, p.y);
                    fx.fillStyle(0x000000, 0.25);
                    fx.fillEllipse(x, y + 4, 12, 7);
                    fx.fillStyle(INK, 1);
                    fx.fillCircle(x, y - arc, 8.6);
                    fx.fillStyle(0xe8372f, 1);
                    fx.fillCircle(x, y - arc, 6.6);
                    fx.fillStyle(0xffb199, 1);
                    fx.fillCircle(x - 2, y - arc - 2, 2.2);
                }
            }

            // effects
            for (let i = this.effects.length - 1; i >= 0; i--) {
                const ef = this.effects[i];
                ef.t += dt;
                const k = ef.t / ef.dur;
                if (k >= 1) { this.effects.splice(i, 1); continue; }
                if (ef.kind === 'ring') {
                    const r = ef.r0 + (ef.r1 - ef.r0) * (1 - (1 - k) * (1 - k));
                    if (ef.fill) { fx.fillStyle(ef.color, ef.fill * (1 - k)); fx.fillCircle(ef.x, ef.y, r); }
                    fx.lineStyle(ef.width, ef.color, 1 - k);
                    fx.strokeCircle(ef.x, ef.y, r);
                } else if (ef.kind === 'claw') {
                    const grow = Math.min(1, k * 2.4);
                    for (let i = -1; i <= 1; i++) {
                        const x0 = ef.x - 14 + i * 10, y0 = ef.y - 17 + i * 3;
                        fx.lineStyle(7, INK, 1 - k);
                        fx.lineBetween(x0, y0, x0 + 26 * grow, y0 + 30 * grow);
                        fx.lineStyle(3, 0xfff2a8, 1 - k);
                        fx.lineBetween(x0, y0, x0 + 26 * grow, y0 + 30 * grow);
                    }
                }
            }

            // particles
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.life -= dt;
                if (p.life <= 0) { this.particles.splice(i, 1); continue; }
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.vy += 260 * dt;
                p.vx *= 0.97;
                const k = p.life / p.max;
                fx.fillStyle(p.color, clamp(k * 1.4, 0, 1));
                fx.fillCircle(p.x, p.y, p.size * (0.4 + 0.6 * k));
            }

            // floating texts
            for (const s of this.texts) {
                if (!s.active) continue;
                s.t += dt;
                const k = s.t / s.dur;
                if (k >= 1) { s.active = false; s.obj.setVisible(false); continue; }
                s.obj.y += s.vy * dt;
                s.obj.setAlpha(k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3);
                s.obj.setScale(Math.min(1, 0.6 + k * 4));
            }
        }

        // Highlights, range rings and the build ghost. Returns true when the ghost is shown.
        drawSelection(sim, ui) {
            const placing = state.selType && state.phase === 'playing';
            let ghost = false;

            if (placing) {
                ui.fillStyle(0xffffff, 0.2);
                for (let r = 0; r < ROWS; r++) {
                    for (let c = 0; c < COLS; c++) {
                        if (!sim.tileFree(c, r)) continue;
                        const x = PX(c * TILE, r * TILE);
                        const y = PY(c * TILE, r * TILE);
                        const w = TILE - 12;
                        ui.fillRoundedRect(x + 6, y + 6, w, w, 12);
                    }
                }
            }

            const hv = state.hover;
            if (placing && hv && hv.c >= 0 && hv.c < COLS && hv.r >= 0 && hv.r < ROWS) {
                const free = sim.tileFree(hv.c, hv.r);
                const cx = (hv.c + 0.5) * TILE;
                const cy = (hv.r + 0.5) * TILE;
                const x = PX(cx, cy);
                const y = PY(cx, cy);
                if (free) {
                    const st = towerStats(state.selType, 1);
                    const afford = sim.coins >= TOWERS[state.selType].cost;
                    ui.fillStyle(afford ? 0xffffff : 0xff6b5a, 0.14);
                    ui.fillCircle(x, y, st.rangePx);
                    ui.lineStyle(3, afford ? 0xffffff : 0xff6b5a, 0.85);
                    ui.strokeCircle(x, y, st.rangePx);
                    this.ghostBase.setTexture('tb_' + state.selType).setPosition(x, y).setVisible(true);
                    this.ghostHead.setTexture('th_' + state.selType).setPosition(x, y).setVisible(true);
                    this.ghostHead.setRotation(ROTATING[state.selType] ? screenAngle(-Math.PI / 4) : 0);
                    if (afford) { this.ghostBase.clearTint(); this.ghostHead.clearTint(); }
                    else { this.ghostBase.setTint(0xff8f85); this.ghostHead.setTint(0xff8f85); }
                    ghost = true;
                } else {
                    ui.lineStyle(4, 0xff4d3d, 0.9);
                    const w = TILE - 20;
                    ui.strokeRoundedRect(PX(hv.c * TILE, hv.r * TILE) + 10, PY(hv.c * TILE, hv.r * TILE) + 10, w, w, 10);
                }
            }

            if (state.selTile && sim.tileFree(state.selTile.c, state.selTile.r)) {
                const { c, r } = state.selTile;
                const x = PX(c * TILE, r * TILE);
                const y = PY(c * TILE, r * TILE);
                const pulse = noMotion() ? 0 : Math.sin(this.clock * 6) * 2;
                ui.fillStyle(0xffffff, 0.3);
                ui.fillRoundedRect(x + 4, y + 4, TILE - 8, TILE - 8, 12);
                ui.lineStyle(6, INK, 1);
                ui.strokeRoundedRect(x + 4 - pulse / 2, y + 4 - pulse / 2, TILE - 8 + pulse, TILE - 8 + pulse, 12);
                ui.lineStyle(3, 0xffe600, 1);
                ui.strokeRoundedRect(x + 4 - pulse / 2, y + 4 - pulse / 2, TILE - 8 + pulse, TILE - 8 + pulse, 12);
            }

            const tw = state.selTower;
            if (tw && sim.towers.includes(tw)) {
                const x = PX(tw.x, tw.y);
                const y = PY(tw.x, tw.y);
                ui.fillStyle(0xffffff, 0.16);
                ui.fillCircle(x, y, tw.stats.rangePx);
                ui.lineStyle(4, INK, 0.9);
                ui.strokeCircle(x, y, tw.stats.rangePx);
                ui.lineStyle(2.5, 0xffffff, 1);
                ui.strokeCircle(x, y, tw.stats.rangePx);
                ui.lineStyle(5, INK, 1);
                ui.strokeCircle(x, y, 38);
                ui.lineStyle(3, 0xffe600, 1);
                ui.strokeCircle(x, y, 38);
            } else if (!tw && !placing && state.hover && state.phase === 'playing') {
                const ht = sim.towerOn(state.hover.c, state.hover.r);
                if (ht) {
                    const x = PX(ht.x, ht.y);
                    const y = PY(ht.x, ht.y);
                    ui.lineStyle(2.5, 0xffffff, 0.8);
                    ui.strokeCircle(x, y, ht.stats.rangePx);
                }
            }
            return ghost;
        }
    }

    // ── Game flow ──
    function setSim(sim) {
        state.sim = sim;
        if (scene) scene.redrawGarden();
        clearSelection();
        state.lastRender = {};
        // wipe sprites of the previous run
        if (scene) {
            for (const s of scene.towerSprites.values()) { s.base.destroy(); s.head.destroy(); if (s.bee) s.bee.destroy(); }
            scene.stunts.clear();
            for (const s of scene.bugSprites.values()) { s.img.destroy(); s.shadow.destroy(); }
            scene.towerSprites.clear();
            scene.bugSprites.clear();
            scene.particles.length = 0;
            scene.effects.length = 0;
        }
    }

    function startRun(mapIndex) {
        state.mapIndex = mapIndex;
        saveMap(mapIndex);
        setSim(new Sim(mapIndex));
        state.phase = 'playing';
        state.speed = 1;
        hideOverlay();
        refreshAll(true);
        toast('Pick a spot, build a tower, then send the first wave!', '', 3200);
        playSound('select');
    }

    // Tell the hub's high-score board (shared hub-scores.js, same origin).
    function reportScore() {
        const sim = state.sim;
        if (!sim || !window.HubScores) return;
        const m = MAPS[state.mapIndex];
        window.HubScores.report('pest-patrol', sim.score, { variant: m.id, label: m.name, order: state.mapIndex + 1 });
    }

    function endRunSaveBest() {
        const sim = state.sim;
        if (!sim) return false;
        reportScore();
        const prev = loadBest(state.mapIndex);
        if (sim.score > prev) { saveBest(state.mapIndex, sim.score); return prev > 0; }
        return false;
    }

    function onVictory() {
        state.phase = 'victory';
        const newBest = endRunSaveBest();
        playSound('win');
        if (newBest) playSound('best');
        const sim = state.sim;
        showOverlay({
            title: 'Garden Saved!',
            text: 'All ' + WIN_WAVE + ' waves beaten with ' + sim.lives + ' lives to spare. Score ' + fmt(sim.score) + (newBest ? ' (new best!)' : '') + '.',
            actions: [
                { label: 'Keep Going (Endless)', primary: true, fn: () => { state.phase = 'playing'; hideOverlay(); refreshAll(true); } },
                { label: 'Play Again', fn: () => startRun(state.mapIndex) },
                { label: 'Choose Garden', fn: () => showMenu() }
            ]
        });
    }

    function onGameOver() {
        state.phase = 'over';
        clearSelection();
        const newBest = endRunSaveBest();
        playSound('lose');
        const sim = state.sim;
        showOverlay({
            title: 'Garden Overrun!',
            text: 'The pests ate the Prize Pumpkin on wave ' + sim.wave + '. Score ' + fmt(sim.score) + (newBest ? ' (new best!)' : '') + '.',
            actions: [
                { label: 'Try Again', primary: true, fn: () => startRun(state.mapIndex) },
                { label: 'Choose Garden', fn: () => showMenu() }
            ]
        });
        refreshAll(true);
    }

    function togglePause() {
        if (state.phase === 'playing') {
            state.phase = 'paused';
            showOverlay({
                title: 'Paused',
                text: 'The bugs are holding still. Take your time.',
                actions: [
                    { label: 'Resume', primary: true, fn: () => togglePause() },
                    { label: 'Restart Garden', fn: () => startRun(state.mapIndex) },
                    { label: 'Choose Garden', fn: () => showMenu() }
                ]
            });
        } else if (state.phase === 'paused') {
            state.phase = 'playing';
            hideOverlay();
        }
        refreshAll(true);
    }

    function sendWave() {
        const sim = state.sim;
        if (state.phase !== 'playing' || !sim || !sim.canSendWave()) return;
        const info = sim.nextWaveInfo();
        sim.sendWave();
        if (info.boss) toast('Boss wave! The Stag Beetle King marches in.', 'danger', 2600);
        else toast('Wave ' + sim.wave + ' is coming!', '', 1300);
        const ev = sim.drainEvents();
        if (scene) scene.handleEvents(ev);
        refreshAll(true);
    }

    function cycleSpeed() {
        state.speed = state.speed >= 3 ? 1 : state.speed + 1;
        playSound('click');
        refreshAll(true);
    }

    // ── Overlay ──
    function hideOverlay() {
        overlay.classList.add('hidden');
        // A hidden button must not keep keyboard focus, or Space would press it.
        if (document.activeElement && overlay.contains(document.activeElement)) document.activeElement.blur();
    }

    function showOverlay(opts) {
        overlay.classList.remove('hidden');
        setText(overlayMsg, opts.title);
        setText(overlaySub, opts.text || '');
        mapPickerEl.hidden = !opts.maps;
        overlayActions.textContent = '';
        for (const a of opts.actions || []) {
            const b = el('button', 'overlay-btn' + (a.primary ? ' primary' : ''), a.label);
            b.type = 'button';
            b.addEventListener('click', (e) => {
                e.stopPropagation();
                playSound('click');
                a.fn();
            });
            overlayActions.appendChild(b);
        }
        const first = overlayActions.querySelector('.primary');
        if (first && !TOUCH_DEVICE) first.focus({ preventScroll: true });
    }

    function buildMapPicker() {
        mapPickerEl.textContent = '';
        MAPS.forEach((m, i) => {
            const b = el('button', 'map-btn' + (i === state.mapIndex ? ' active' : ''));
            b.type = 'button';
            b.dataset.map = String(i);
            b.appendChild(el('strong', '', m.name));
            b.appendChild(el('span', 'map-blurb', m.blurb));
            const best = loadBest(i);
            b.appendChild(el('em', '', best ? 'Best ' + fmt(best) : 'New garden'));
            b.addEventListener('click', (e) => {
                e.stopPropagation();
                playSound('select');
                state.mapIndex = i;
                saveMap(i);
                setSim(new Sim(i));
                buildMapPicker();
                refreshAll(true);
            });
            mapPickerEl.appendChild(b);
        });
    }

    function showMenu() {
        state.phase = 'menu';
        setSim(new Sim(state.mapIndex));
        buildMapPicker();
        showOverlay({
            title: 'Pest Patrol',
            text: 'Bugs are marching on the Prize Pumpkin! Build towers along their path and survive ' + WIN_WAVE + ' waves. Pick a garden:',
            maps: true,
            actions: [{ label: 'Start Defending', primary: true, fn: () => startRun(state.mapIndex) }]
        });
        refreshAll(true);
    }

    // ── Shop / inspector ──
    const shopButtons = {};

    function towerIcon(type, size) {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        try {
            const base = scene.textures.get('tb_' + type).getSourceImage();
            const head = scene.textures.get('th_' + type).getSourceImage();
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(base, 0, 0, size, size);
            const hs = size * 0.8;
            const rot = ROTATING[type] ? -0.5 : 0;
            ctx.save();
            ctx.translate(size / 2, size / 2);
            ctx.rotate(rot);
            ctx.drawImage(head, -hs / 2, -hs / 2, hs, hs);
            ctx.restore();
        } catch (_) { /* icon stays blank */ }
        return c;
    }

    function buildShop() {
        shopEl.textContent = '';
        TOWER_ORDER.forEach((type) => {
            const def = TOWERS[type];
            const b = el('button', 'shop-btn');
            b.type = 'button';
            b.dataset.type = type;
            b.title = def.name + ': ' + def.blurb + ' (' + def.key + ')';
            b.setAttribute('aria-label', def.name + ', costs ' + def.cost + ' coins');
            const icon = towerIcon(type, 56);
            icon.className = 'shop-icon';
            b.appendChild(icon);
            b.appendChild(el('span', 'shop-name', def.short));
            b.appendChild(coinSpan(def.cost));
            b.appendChild(el('kbd', 'shop-key', def.key));
            b.addEventListener('click', (e) => { onShop(type); if (e.detail > 0) b.blur(); });
            shopEl.appendChild(b);
            shopButtons[type] = b;
        });
    }

    function onShop(type) {
        const sim = state.sim;
        if (state.phase !== 'playing' || !sim) return;
        const def = TOWERS[type];
        if (state.selTile) {
            const { c, r } = state.selTile;
            if (sim.coins < def.cost) { notEnough(type); return; }
            if (tryBuild(type, c, r)) { state.selTile = null; }
            return;
        }
        if (state.selType === type) { state.selType = null; playSound('click'); refreshAll(true); return; }
        if (sim.coins < def.cost) { notEnough(type); return; }
        state.selType = type;
        state.selTower = null;
        playSound('select');
        if (TOUCH_DEVICE) toast('Tap a free square to build', '', 1600);
        refreshAll(true);
    }

    function notEnough(type) {
        const need = TOWERS[type].cost - state.sim.coins;
        toast('Need ' + need + ' more coins', 'warn', 1400);
        playSound('error');
        const b = shopButtons[type];
        if (b) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
    }

    function tryBuild(type, c, r) {
        const sim = state.sim;
        const res = sim.build(type, c, r);
        if (!res.ok) {
            if (res.reason === 'coins') notEnough(type);
            else { toast('Can’t build there', 'warn', 1000); playSound('error'); }
            return false;
        }
        if (scene) scene.handleEvents(sim.drainEvents());
        if (state.selType && sim.coins < TOWERS[state.selType].cost) state.selType = null;
        refreshAll(true);
        return true;
    }

    function selectTower(t) {
        state.selTower = t;
        state.selType = null;
        state.selTile = null;
        state.sellArmedUntil = 0;
        playSound('select');
        refreshAll(true);
    }

    function clearSelection() {
        state.selType = null;
        state.selTile = null;
        state.selTower = null;
        state.sellArmedUntil = 0;
    }

    function doUpgrade() {
        const sim = state.sim;
        const t = state.selTower;
        if (!t || state.phase !== 'playing') return;
        const res = sim.upgrade(t);
        if (!res.ok) {
            if (res.reason === 'coins') { toast('Need ' + (sim.upgradeCost(t) - sim.coins) + ' more coins', 'warn', 1400); playSound('error'); }
            return;
        }
        if (scene) scene.handleEvents(sim.drainEvents());
        refreshAll(true);
    }

    function doSell() {
        const sim = state.sim;
        const t = state.selTower;
        if (!t || state.phase !== 'playing') return;
        const now = performance.now();
        if (now > state.sellArmedUntil) {
            state.sellArmedUntil = now + 2600;
            playSound('click');
            refreshInspect(true);
            return;
        }
        sim.sell(t);
        if (scene) scene.handleEvents(sim.drainEvents());
        state.selTower = null;
        state.sellArmedUntil = 0;
        refreshAll(true);
    }

    function doCycleTarget() {
        const t = state.selTower;
        if (!t || state.phase !== 'playing' || t.type === 'honey') return;
        state.sim.cycleTarget(t);
        playSound('click');
        refreshInspect(true);
    }

    function towerStatLine(type, level) {
        const s = towerStats(type, level);
        if (type === 'honey') return 'Slow ' + Math.round(s.slow * 100) + '% · Range ' + s.range;
        const parts = ['Dmg ' + s.dmg, s.rate.toFixed(1) + '/s', 'Range ' + s.range];
        if (type === 'pepper') parts.push('Blast ' + s.splash);
        return parts.join(' · ');
    }

    function refreshInspect(force) {
        const sim = state.sim;
        const t = state.selTower;
        const visible = Boolean(t && sim && sim.towers.includes(t) && state.phase === 'playing');
        if (!visible) {
            if (state.selTower && sim && !sim.towers.includes(state.selTower)) state.selTower = null;
            inspectEl.hidden = true;
            shopEl.hidden = false;
            state.lastRender.inspectKey = null;
            return;
        }
        shopEl.hidden = true;
        inspectEl.hidden = false;
        const sellArmed = performance.now() < state.sellArmedUntil;
        const upCost = sim.upgradeCost(t);
        const key = [t.id, t.level, t.target, sellArmed, upCost !== null && sim.coins >= upCost].join('|');
        if (!force && key === state.lastRender.inspectKey) return;
        state.lastRender.inspectKey = key;

        const def = TOWERS[t.type];
        inspectEl.textContent = '';
        const head = el('div', 'insp-head');
        const icon = towerIcon(t.type, 48);
        icon.className = 'insp-icon';
        head.appendChild(icon);
        const info = el('div', 'insp-info');
        const title = el('div', 'insp-title');
        title.appendChild(el('strong', '', def.name));
        title.appendChild(el('span', 'insp-level', 'Lv ' + t.level + (t.level >= MAX_LEVEL ? ' MAX' : '')));
        info.appendChild(title);
        info.appendChild(el('div', 'insp-stats', towerStatLine(t.type, t.level)));
        head.appendChild(info);
        const close = el('button', 'insp-close', '✕');
        close.type = 'button';
        close.setAttribute('aria-label', 'Close');
        close.addEventListener('click', (e) => { state.selTower = null; playSound('click'); refreshAll(true); if (e.detail > 0) close.blur(); });
        head.appendChild(close);
        inspectEl.appendChild(head);

        const actions = el('div', 'insp-actions');
        const up = el('button', 'insp-btn insp-up');
        up.type = 'button';
        if (upCost === null) {
            up.appendChild(el('span', 'insp-btn-main', 'Maxed out'));
            up.disabled = true;
        } else {
            up.appendChild(el('span', 'insp-btn-main', 'Upgrade'));
            const sub = el('span', 'insp-btn-sub');
            sub.appendChild(coinSpan(upCost));
            up.appendChild(sub);
            up.title = 'Next: ' + towerStatLine(t.type, t.level + 1);
            if (sim.coins < upCost) up.classList.add('poor');
        }
        up.addEventListener('click', (e) => { doUpgrade(); if (e.detail > 0) up.blur(); });
        actions.appendChild(up);

        const tg = el('button', 'insp-btn insp-target');
        tg.type = 'button';
        if (t.type === 'honey') {
            tg.appendChild(el('span', 'insp-btn-main', 'Aura'));
            tg.appendChild(el('span', 'insp-btn-sub', 'hits all'));
            tg.disabled = true;
        } else {
            tg.appendChild(el('span', 'insp-btn-main', 'Aim'));
            tg.appendChild(el('span', 'insp-btn-sub', TARGET_LABELS[t.target]));
            tg.title = 'Change target (T)';
        }
        tg.addEventListener('click', (e) => { doCycleTarget(); if (e.detail > 0) tg.blur(); });
        actions.appendChild(tg);

        const sell = el('button', 'insp-btn insp-sell' + (sellArmed ? ' armed' : ''));
        sell.type = 'button';
        sell.appendChild(el('span', 'insp-btn-main', sellArmed ? 'Sure?' : 'Sell'));
        const ssub = el('span', 'insp-btn-sub');
        ssub.appendChild(coinSpan('+' + sim.sellValue(t)));
        sell.appendChild(ssub);
        sell.addEventListener('click', (e) => { doSell(); if (e.detail > 0) sell.blur(); });
        actions.appendChild(sell);
        inspectEl.appendChild(actions);
    }

    function refreshShop() {
        const sim = state.sim;
        const playing = state.phase === 'playing' && sim;
        for (const type of TOWER_ORDER) {
            const b = shopButtons[type];
            if (!b) continue;
            const poor = !playing || sim.coins < TOWERS[type].cost;
            b.classList.toggle('poor', Boolean(poor && playing));
            b.classList.toggle('selected', state.selType === type);
            b.disabled = !playing;
        }
    }

    // ── HUD ──
    let waveKey = '';

    function refreshHud() {
        const sim = state.sim;
        if (!sim) return;
        setText(livesEl, '♥ ' + sim.lives);
        setText(coinsEl, fmt(sim.coins));
        setText(waveEl, sim.wave > WIN_WAVE ? String(sim.wave) : sim.wave + ' / ' + WIN_WAVE);
        setText(scoreEl, fmt(sim.score));
        setText(bestEl, fmt(Math.max(loadBestCached(), sim.score)));

        const playing = state.phase === 'playing';
        const can = playing && sim.canSendWave();
        const next = sim.wave + 1;
        const key = [sim.wave, can, sim.enemies.length > 0, playing].join('|');
        if (key !== waveKey) {
            waveKey = key;
            const info = makeWave(next);
            waveBtn.disabled = !can;
            const early = sim.enemies.length > 0;
            setText(waveBtnMain, (early ? 'Call Wave ' : 'Send Wave ') + next + (info.boss ? ' ⚠' : ''));
            const names = info.groups.slice(0, 3).map((g) => g.count + ' ' + (g.type === 'stag' ? BUG_PLURAL.stag : BUG_PLURAL[g.type]));
            const extra = early ? ' · +' + (8 + next * 2) + ' bonus' : '';
            setText(waveBtnSub, names.join(', ') + extra);
            waveBtn.classList.toggle('boss', info.boss);
        }
        setText(speedBtn, state.speed + '×');
        speedBtn.classList.toggle('fast', state.speed > 1);
        const paused = state.phase === 'paused';
        pauseBtn.textContent = paused ? '▶' : '❚❚';
        pauseBtn.disabled = !(playing || paused);
        speedBtn.disabled = !(playing || paused);
        refreshShopCheap();
        refreshInspect(false);
    }

    let bestCache = { i: -1, v: 0 };
    function loadBestCached() {
        if (bestCache.i !== state.mapIndex) bestCache = { i: state.mapIndex, v: loadBest(state.mapIndex) };
        return bestCache.v;
    }

    let shopKey = '';
    function refreshShopCheap() {
        const sim = state.sim;
        const key = [sim ? sim.coins : 0, state.selType, state.phase].join('|');
        if (key === shopKey) return;
        shopKey = key;
        refreshShop();
    }

    function refreshAll(force) {
        bestCache = { i: -1, v: 0 };
        waveKey = '';
        shopKey = '';
        refreshHud();
        refreshShop();
        refreshInspect(force);
        boardEl.classList.toggle('placing', Boolean(state.selType));
    }

    // ── Pointer input on the board ──
    function tileFromEvent(e) {
        const canvas = stageEl.querySelector('canvas');
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width) return null;
        const sx = ((e.clientX - rect.left) / rect.width) * frameW();
        const sy = ((e.clientY - rect.top) / rect.height) * frameH();
        const lx = portrait ? sy : sx;
        const ly = portrait ? sx : sy;
        return { c: Math.floor(lx / TILE), r: Math.floor(ly / TILE) };
    }

    function onBoardDown(e) {
        if (e.button !== undefined && e.button !== 0) return;
        const sim = state.sim;
        if (state.phase !== 'playing' || !sim) return;
        const p = tileFromEvent(e);
        if (!p || p.c < 0 || p.c >= COLS || p.r < 0 || p.r >= ROWS) return;
        e.preventDefault();
        state.hover = e.pointerType === 'mouse' ? p : null;
        const tower = sim.towerOn(p.c, p.r);
        if (tower) { selectTower(tower); return; }
        if (sim.tileFree(p.c, p.r)) {
            if (state.selType) {
                tryBuild(state.selType, p.c, p.r);
            } else {
                state.selTile = { c: p.c, r: p.r };
                state.selTower = null;
                playSound('select');
                refreshAll(true);
            }
            return;
        }
        // path, scenery: just deselect
        if (state.selType) { toast('Can’t build there', 'warn', 900); playSound('error'); return; }
        if (state.selTile || state.selTower) { clearSelection(); refreshAll(true); }
    }

    stageEl.addEventListener('pointerdown', onBoardDown);
    stageEl.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        state.hover = tileFromEvent(e);
    });
    stageEl.addEventListener('pointerleave', () => { state.hover = null; });
    stageEl.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (state.selType || state.selTile || state.selTower) { clearSelection(); refreshAll(true); }
    });

    // ── Buttons ──
    waveBtn.addEventListener('click', (e) => { sendWave(); if (e.detail > 0) waveBtn.blur(); });
    speedBtn.addEventListener('click', (e) => { cycleSpeed(); if (e.detail > 0) speedBtn.blur(); });
    pauseBtn.addEventListener('click', (e) => { playSound('click'); togglePause(); if (e.detail > 0) pauseBtn.blur(); });

    // ── Keyboard ──
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
        const k = e.key;
        const onControl = e.target instanceof Element && e.target.closest('button, a, summary');
        const sim = state.sim;

        if (state.phase === 'menu' && (k === 'Enter' || k === ' ')) {
            if (onControl) return;
            e.preventDefault();
            startRun(state.mapIndex);
            return;
        }
        if (k === 'Escape') {
            if (state.selType || state.selTile || state.selTower) { clearSelection(); refreshAll(true); return; }
            if (state.phase === 'playing' || state.phase === 'paused') togglePause();
            return;
        }
        if (k === 'p' || k === 'P') {
            if (state.phase === 'playing' || state.phase === 'paused') togglePause();
            return;
        }
        if (state.phase !== 'playing' || !sim) return;
        if (k === ' ' || k === 'Spacebar' || (k === 'Enter' && !onControl)) {
            if (onControl) return;
            e.preventDefault();
            if (!e.repeat) sendWave();
        } else if (k >= '1' && k <= '4') {
            const type = TOWER_ORDER[Number(k) - 1];
            if (type) onShop(type);
        } else if (k === 'u' || k === 'U') {
            doUpgrade();
        } else if (k === 's' || k === 'S' || k === 'Delete' || k === 'Backspace') {
            if (state.selTower) { e.preventDefault(); doSell(); }
        } else if (k === 't' || k === 'T') {
            doCycleTarget();
        } else if (k === 'f' || k === 'F') {
            cycleSpeed();
        }
    });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden && state.phase === 'playing') togglePause();
    });

    // ── Orientation ──
    function onOrientation() {
        const next = portraitMQ.matches;
        if (next === portrait) return;
        portrait = next;
        if (scene) scene.applyOrientation();
    }
    if (portraitMQ.addEventListener) portraitMQ.addEventListener('change', onOrientation);
    else if (portraitMQ.addListener) portraitMQ.addListener(onOrientation);

    if (TOUCH_DEVICE) document.body.classList.add('has-touch');

    const sharp = crisp(Phaser, {
        type: Phaser.AUTO,
        parent: stageEl,
        width: frameW(),
        height: frameH(),
        backgroundColor: '#82d457',
        render: { powerPreference: 'high-performance' },
        audio: { noAudio: true },
        input: { keyboard: false, mouse: false, touch: false, gamepad: false },
        scene: [PestScene]
    });
    renderK = sharp.k;
    game = new Phaser.Game(sharp.config);

    // Small hook for automated checks and debugging.
    window.__pestPhaserGame = game;
    window.__pest = {
        state,
        get scene() { return scene; },
        startRun,
        sendWave,
        refreshAll
    };
})();
