import Phaser from 'phaser';
import { crisp } from './crisp.js';
import playerMeta from '../assets/models/player.json';
import shamblerMeta from '../assets/models/shambler.json';
import runnerMeta from '../assets/models/runner.json';
import bruteMeta from '../assets/models/brute.json';
import spitterMeta from '../assets/models/spitter.json';
import bossMeta from '../assets/models/boss.json';
// Extra moves (flinches, falls, side-steps) in a second atlas per model, loaded after the game starts.
import playerExtra from '../assets/models/player-x.json';
import shamblerExtra from '../assets/models/shambler-x.json';
import runnerExtra from '../assets/models/runner-x.json';
import bruteExtra from '../assets/models/brute-x.json';
import spitterExtra from '../assets/models/spitter-x.json';
import bossExtra from '../assets/models/boss-x.json';

(() => {
    'use strict';

    const stageEl = document.getElementById('game-stage');
    const TOUCH_DEVICE = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    const SIMPLE_RENDER = TOUCH_DEVICE;
    // A phone is played sideways, so it gets a wide arena that fills the landscape screen
    const PHONE = TOUCH_DEVICE && Math.min(window.innerWidth, window.innerHeight) <= 500;

    const scoreEl = document.getElementById('score');
    const bestEl = document.getElementById('best');
    const waveEl = document.getElementById('wave');
    const healthEl = document.getElementById('health');
    const overlay = document.getElementById('overlay');
    const overlayMsg = document.getElementById('overlayMessage');
    const overlaySub = document.getElementById('overlaySubtext');
    const overlayBtn = document.getElementById('overlayBtn');
    const pauseBtn = document.getElementById('pauseBtn');
    const upgradePanel = document.getElementById('upgradePanel');
    const upgradeTitle = document.getElementById('upgradeTitle');
    const upgradeChoices = document.getElementById('upgradeChoices');
    const weaponBtn = document.getElementById('btn-weapon');

    // The arena fills the window: a comfortable height for the device, and as wide as the
    // screen is. Narrower windows grow it downwards instead of shrinking it sideways.
    const BASE_H = PHONE ? 440 : TOUCH_DEVICE ? 520 : 600;
    const MIN_W = PHONE ? 760 : TOUCH_DEVICE ? 700 : 820;
    const MAX_W = 1600;
    let W = 0;
    let H = 0;
    function fitWorld() {
        const vw = Math.max(1, document.documentElement.clientWidth);
        const vh = Math.max(1, window.innerHeight);
        let aspect = vw / vh;
        // A phone or tablet held upright is covered by the "turn your device" card.
        if (aspect < 1 && window.matchMedia('(pointer: coarse)').matches) aspect = 1 / aspect;
        H = Math.round(Math.max(BASE_H, MIN_W / aspect));
        W = Math.round(H * aspect);
        if (W > MAX_W) { W = MAX_W; H = Math.round(W / aspect); }
    }
    fitWorld();
    const TAU = Math.PI * 2;

    const BEST_KEY = 'shamble:best';
    const BEST_WAVE_KEY = 'shamble:bestWave';

    const PLAYER_R = 14;
    const PLAYER_SPEED = 2.5;
    const START_HP = 100;
    const HURT_INVULN = 450;
    const PICKUP_LIFE = 9000;
    const MAX_PARTICLES = TOUCH_DEVICE ? 120 : 260;
    const MAX_ALIVE = TOUCH_DEVICE ? 30 : 40;
    const STICK_R = 52;

    const INK = 0x111111;

    // ── Weapons (all cartoon goo, no gore) ──
    const WEAPONS = {
        pea: { name: 'Pea Popper', emoji: '🟡', dmg: 1, cooldown: 260, speed: 9.5, pellets: 1, spread: 0.05, life: 900, r: 4, color: 0xffe066, sound: 'shoot' },
        scatter: { name: 'Splat Scatter', emoji: '💦', dmg: 0.9, cooldown: 640, speed: 8.5, pellets: 5, spread: 0.55, life: 480, r: 3.5, color: 0x7dd3fc, sound: 'scatter' },
        gatling: { name: 'Goo Gatling', emoji: '⚙️', dmg: 0.55, cooldown: 85, speed: 10.5, pellets: 1, spread: 0.16, life: 750, r: 3, color: 0xf9a8d4, sound: 'gatling' },
        pumpkin: { name: 'Pumpkin Lobber', emoji: '🎃', dmg: 2.5, cooldown: 820, speed: 6.5, pellets: 1, spread: 0.04, life: 900, r: 8, color: 0xfb923c, sound: 'lob', blast: 70 }
    };
    const WEAPON_ORDER = ['pea', 'scatter', 'gatling', 'pumpkin'];

    // ── 3D models ──
    // Each character is a rigged Sketchfab model pre-rendered (tools/model-bake) into a
    // sprite atlas: 16 facing directions x animation frames, seen from a 50 degree camera.
    // `height` is how tall the model stands on screen relative to its hit radius and
    // `fps` is the walk cycle speed (frames per z.t unit, z.t grows ~4.8/s).
    // Models that must be ready when wave 1 starts; the rest load in the background.
    const EARLY_MODELS = ['player', 'shambler', 'runner'];
    const MODELS = {
        player: { meta: playerMeta, extra: playerExtra, height: 4.6, fps: 1.2 },
        shambler: { meta: shamblerMeta, extra: shamblerExtra, height: 4.3, fps: 0.85 },
        runner: { meta: runnerMeta, extra: runnerExtra, height: 6.2, fps: 1.5 },
        brute: { meta: bruteMeta, extra: bruteExtra, height: 3.5, fps: 0.75 },
        spitter: { meta: spitterMeta, extra: spitterExtra, height: 4.4, fps: 0.85 },
        boss: { meta: bossMeta, extra: bossExtra, height: 3.4, fps: 0.8 }
    };
    const ATTACK_MS = 520;
    const WINDUP_MS = 650;
    // A flinch plays at most this often, so rapid fire doesn't freeze the walk cycle.
    const FLINCH_MS = 220;
    const FLINCH_EVERY_MS = 500;
    // Fallen zombies: fall, lie there, fade out. Capped so a big wave stays smooth.
    const FALL_MS = 560;
    const BOSS_FALL_MS = 1300;
    const CORPSE_LIE_MS = 1100;
    const CORPSE_FADE_MS = 700;
    const MAX_CORPSES = TOUCH_DEVICE ? 14 : 26;
    const PLAYER_FALL_MS = 700;
    const CHEER_FPS = 12;

    // Which of the baked directions is closest to `ang` (screen angle, clockwise from facing right).
    function dirIndex(a, ang) {
        if (a.angles) {
            let best = 0;
            let bd = Infinity;
            for (let i = 0; i < a.angles.length; i++) {
                const d = Math.abs(Phaser.Math.Angle.Wrap(ang - a.angles[i] * Math.PI / 180));
                if (d < bd) { bd = d; best = i; }
            }
            return best;
        }
        return ((Math.round(ang / TAU * a.dirs) % a.dirs) + a.dirs) % a.dirs;
    }
    // Frame `f` of a looping move; moves that play once pass progress 0..1 to onceFrame instead.
    function modelFrame(a, ang, f) {
        const frame = ((Math.floor(f) % a.frames) + a.frames) % a.frames;
        return a.start + (a.angles || a.dirs > 1 ? dirIndex(a, ang) : 0) * a.frames + frame;
    }
    function onceFrame(a, ang, progress) {
        return modelFrame(a, ang, clamp(Math.floor(progress * a.frames), 0, a.frames - 1));
    }

    // ── Zombie types ──
    const ZOMBIES = {
        shambler: { r: 15, hp: 3, speed: 0.85, dps: 14, score: 10, body: 0x86c26a, shade: 0x5f9a4a },
        runner: { r: 11, hp: 1.5, speed: 1.85, dps: 10, score: 15, body: 0xb6d96a, shade: 0x86a845 },
        brute: { r: 24, hp: 12, speed: 0.55, dps: 24, score: 40, body: 0x6fa58a, shade: 0x4a7a63 },
        spitter: { r: 14, hp: 3, speed: 0.8, dps: 10, score: 25, body: 0xa99be0, shade: 0x7c6cc0 },
        boss: { r: 42, hp: 70, speed: 0.65, dps: 32, score: 500, body: 0x7fb069, shade: 0x55803f }
    };

    // ── Upgrades offered between waves ──
    const UPGRADES = [
        { id: 'scatter', emoji: '💦', name: 'Splat Scatter', desc: 'New weapon: 5-blob spray', weight: 3, ok: (s) => !s.owned.includes('scatter') },
        { id: 'gatling', emoji: '⚙️', name: 'Goo Gatling', desc: 'New weapon: super fast fire', weight: 3, ok: (s) => !s.owned.includes('gatling') && s.wave >= 2 },
        { id: 'pumpkin', emoji: '🎃', name: 'Pumpkin Lobber', desc: 'New weapon: exploding pumpkins', weight: 3, ok: (s) => !s.owned.includes('pumpkin') && s.wave >= 3 },
        { id: 'dmg', emoji: '💪', name: 'Extra Splat', desc: '+25% damage', weight: 2, ok: (s) => s.up.dmg < 6 },
        { id: 'rate', emoji: '⚡', name: 'Quick Trigger', desc: '+15% fire rate', weight: 2, ok: (s) => s.up.rate < 5 },
        { id: 'speed', emoji: '👟', name: 'Sneakers', desc: '+10% move speed', weight: 1, ok: (s) => s.up.speed < 4 },
        { id: 'hp', emoji: '❤️', name: 'Big Heart', desc: '+25 max health, full heal', weight: 2, ok: (s) => s.up.hp < 4 },
        { id: 'pierce', emoji: '🎯', name: 'Pierce', desc: 'Shots pass through +1 zombie', weight: 1, ok: (s) => s.up.pierce < 3 },
        { id: 'multi', emoji: '✨', name: 'Double Up', desc: '+1 blob per shot', weight: 1, ok: (s) => s.up.multi < 3 && s.wave >= 2 },
        { id: 'magnet', emoji: '🧲', name: 'Magnet', desc: 'Grab pickups from further away', weight: 1, ok: (s) => s.up.magnet < 2 },
        { id: 'heal', emoji: '🩹', name: 'Snack Break', desc: 'Heal 50 health', weight: 1, ok: () => true }
    ];

    const keys = Object.create(null);
    let activeScene = null;

    // Twin-stick touch: left half moves, right half aims and fires.
    const sticks = {
        move: { id: null, origin: null, pos: null },
        aim: { id: null, origin: null, pos: null }
    };
    const mouse = { x: W / 2, y: H / 2, down: false, inside: false, moved: false };

    function rand(a, b) { return a + Math.random() * (b - a); }
    function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    function dist2(a, b) { const dx = a.x - b.x; const dy = a.y - b.y; return dx * dx + dy * dy; }
    function noMotion() { return Boolean(window._shambleNoMotion); }

    function playSound(name) {
        if (window.shambleSound && window.shambleSound.play) window.shambleSound.play(name);
    }

    function loadNum(key) {
        try { return parseInt(localStorage.getItem(key), 10) || 0; } catch (_) { return 0; }
    }

    function saveNum(key, v) {
        try { localStorage.setItem(key, String(v)); } catch (_) {}
    }

    function stickVector(st) {
        if (st.id === null || !st.origin || !st.pos) return null;
        const dx = st.pos.x - st.origin.x;
        const dy = st.pos.y - st.origin.y;
        const m = Math.hypot(dx, dy);
        return { dx, dy, m };
    }

    class ShambleScene extends Phaser.Scene {
        constructor() {
            super('ShambleScene');
            this.state = 'ready';
            this.best = loadNum(BEST_KEY);
            this.bestWave = loadNum(BEST_WAVE_KEY);
        }

        preload() {
            // Wave 1 only needs these. The heavy models (brute, spitter, boss: ~1.6 MB of the
            // 2.5 MB) first appear from wave 3, so they load in the background after the game
            // starts (see loadLateModels). That cuts the first load a lot on phone networks.
            for (const key of EARLY_MODELS) this.loadModel(key);
        }

        loadModel(key) {
            const c = MODELS[key].meta.cell;
            this.load.spritesheet('m-' + key, 'assets/models/' + key + '.webp?v=3', { frameWidth: c, frameHeight: c });
        }

        loadLateModels() {
            let any = false;
            for (const key of Object.keys(MODELS)) {
                if (this.textures.exists('m-' + key)) continue;
                this.loadModel(key);
                any = true;
            }
            for (const key of Object.keys(MODELS)) {
                if (this.textures.exists('x-' + key)) continue;
                const c = MODELS[key].extra.cell;
                this.load.spritesheet('x-' + key, 'assets/models/' + key + '-x.webp?v=1', { frameWidth: c, frameHeight: c });
                any = true;
            }
            if (any) this.load.start();
        }

        // A move from the model's main atlas, or from its extra atlas once that has arrived.
        move(key, name) {
            const m = MODELS[key];
            if (m.meta.anims[name]) return this.textures.exists('m-' + key) ? { tex: 'm-' + key, meta: m.meta, a: m.meta.anims[name] } : null;
            if (m.extra.anims[name] && this.textures.exists('x-' + key)) return { tex: 'x-' + key, meta: m.extra, a: m.extra.anims[name] };
            return null;
        }

        hasModel(key) {
            return this.textures.exists('m-' + key);
        }

        create() {
            activeScene = this;
            this.loadLateModels();
            this.placeObstacles();
            this.createBackground();
            this.graphics = this.add.graphics().setDepth(1.9);
            // Shots, particles and touch sticks draw above the 3D characters.
            this.fxGraphics = this.add.graphics().setDepth(2.5);
            this.topGraphics = this.add.graphics().setDepth(3);
            this.zombieSprites = [];
            this.corpseSprites = [];
            this.playerSprite = this.add.sprite(0, 0, 'm-player', 0).setVisible(false);
            this.drawCanopies();

            this.banner = this.add.text(W / 2, H / 2 - 50, '', {
                fontFamily: 'Bangers, Inter, sans-serif',
                fontSize: '56px',
                color: '#ffe066',
                stroke: '#111111',
                strokeThickness: 8
            }).setOrigin(0.5).setDepth(6).setAlpha(0);

            this.weaponText = this.add.text(14, H - 32, '', {
                fontFamily: 'Bangers, Inter, sans-serif',
                fontSize: '20px',
                color: '#ffffff',
                stroke: '#111111',
                strokeThickness: 5
            }).setDepth(6);

            this.leftText = this.add.text(W - 14, H - 32, '', {
                fontFamily: 'Bangers, Inter, sans-serif',
                fontSize: '20px',
                color: '#ffffff',
                stroke: '#111111',
                strokeThickness: 5
            }).setOrigin(1, 0).setDepth(6);

            this.resetGame();
            this.state = 'ready';
            this.updateHud();
            this.draw(0);
            // The window may have changed while the pictures were loading.
            relayout();
        }

        placeObstacles() {
            this.obstacles = [
                { x: W * 0.2, y: H * 0.27, r: 26, kind: 'tree' },
                { x: W * 0.8, y: H * 0.26, r: 20, kind: 'grave' },
                { x: W * 0.27, y: H * 0.76, r: 20, kind: 'grave' },
                { x: W * 0.76, y: H * 0.74, r: 28, kind: 'tree' }
            ];
        }

        // The window changed shape: keep everything at the same spot of the town square.
        resizeArena(oldW, oldH) {
            const sx = W / oldW;
            const sy = H / oldH;
            const lists = [[this.player], this.zombies, this.bullets, this.goo, this.particles,
                this.ghosts, this.corpses, this.pickups, this.blasts || []];
            for (const list of lists) {
                for (const o of list) { o.x *= sx; o.y *= sy; }
            }
            this.placeObstacles();
            this.createBackground();
            this.drawCanopies();
            this.banner.setPosition(W / 2, H / 2 - 50);
            this.weaponText.setPosition(14, H - 32);
            this.leftText.setPosition(W - 14, H - 32);
            this.draw(0);
        }

        createBackground() {
            const key = 'shamble-bg';
            if (this.bgImage) this.bgImage.destroy();
            if (this.textures.exists(key)) this.textures.remove(key);
            let seed = 20261226;
            const next = () => {
                seed = (seed * 16807) % 2147483647;
                return seed / 2147483647;
            };
            const rand = (a, b) => a + next() * (b - a);
            const pick = (arr) => arr[Math.floor(next() * arr.length)];
            const area = (W * H) / (900 * 600);
            const tex = this.textures.createCanvas(key, W, H);
            const c = tex.context;

            c.fillStyle = '#3d5a35';
            c.fillRect(0, 0, W, H);

            // Grass patches
            for (let i = 0; i < 60 * area; i++) {
                c.fillStyle = next() < 0.5 ? 'rgba(90,130,70,0.35)' : 'rgba(40,64,36,0.35)';
                c.beginPath();
                c.ellipse(rand(0, W), rand(0, H), rand(20, 70), rand(12, 36), rand(0, TAU), 0, TAU);
                c.fill();
            }

            // Dirt paths crossing the town square
            c.strokeStyle = '#8a7350';
            c.lineCap = 'round';
            c.lineWidth = 46;
            c.beginPath();
            c.moveTo(-20, H * 0.52);
            c.bezierCurveTo(W * 0.3, H * 0.42, W * 0.6, H * 0.62, W + 20, H * 0.48);
            c.stroke();
            c.beginPath();
            c.moveTo(W * 0.5, -20);
            c.bezierCurveTo(W * 0.44, H * 0.35, W * 0.58, H * 0.65, W * 0.5, H + 20);
            c.stroke();
            c.strokeStyle = 'rgba(0,0,0,0.12)';
            c.lineWidth = 2;
            for (let i = 0; i < 40 * area; i++) {
                c.beginPath();
                const x = rand(0, W);
                const y = rand(0, H);
                c.moveTo(x, y);
                c.lineTo(x + rand(-4, 4), y + rand(-3, 3));
                c.stroke();
            }

            // Grass tufts
            c.strokeStyle = 'rgba(150,200,110,0.45)';
            c.lineWidth = 2;
            for (let i = 0; i < 140 * area; i++) {
                const x = rand(0, W);
                const y = rand(0, H);
                c.beginPath();
                c.moveTo(x - 3, y); c.lineTo(x - 5, y - 6);
                c.moveTo(x, y); c.lineTo(x, y - 8);
                c.moveTo(x + 3, y); c.lineTo(x + 5, y - 6);
                c.stroke();
            }

            // Little flowers
            for (let i = 0; i < 26 * area; i++) {
                c.fillStyle = pick(['#fde68a', '#f9a8d4', '#ffffff', '#c4b5fd']);
                c.beginPath();
                c.arc(rand(0, W), rand(0, H), 2.4, 0, TAU);
                c.fill();
            }

            // Picket fence around the edge
            c.fillStyle = '#e7dcc8';
            c.strokeStyle = '#111';
            c.lineWidth = 2;
            const post = (x, y, w, h) => { c.fillRect(x, y, w, h); c.strokeRect(x, y, w, h); };
            for (let x = 6; x < W; x += 26) { post(x, 2, 10, 12); post(x, H - 14, 10, 12); }
            for (let y = 22; y < H - 20; y += 26) { post(2, y, 12, 10); post(W - 14, y, 12, 10); }

            // Obstacle bases (trunks and gravestones); canopies are drawn above the action.
            for (const o of this.obstacles) {
                c.fillStyle = 'rgba(0,0,0,0.25)';
                c.beginPath();
                c.ellipse(o.x + 4, o.y + 6, o.r + 4, o.r * 0.7 + 3, 0, 0, TAU);
                c.fill();
                c.lineWidth = 3;
                c.strokeStyle = '#111';
                if (o.kind === 'grave') {
                    c.fillStyle = '#a8b0bd';
                    c.beginPath();
                    c.moveTo(o.x - o.r, o.y + o.r);
                    c.lineTo(o.x - o.r, o.y - o.r * 0.3);
                    c.arc(o.x, o.y - o.r * 0.3, o.r, Math.PI, 0);
                    c.lineTo(o.x + o.r, o.y + o.r);
                    c.closePath();
                    c.fill();
                    c.stroke();
                    c.fillStyle = '#6b7280';
                    c.fillRect(o.x - 2.5, o.y - o.r * 0.6, 5, o.r * 0.9);
                    c.fillRect(o.x - o.r * 0.4, o.y - o.r * 0.35, o.r * 0.8, 5);
                } else {
                    c.fillStyle = '#7a5230';
                    c.beginPath();
                    c.arc(o.x, o.y, o.r * 0.45, 0, TAU);
                    c.fill();
                    c.stroke();
                }
            }

            // Soft moonlit vignette
            const vig = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.7);
            vig.addColorStop(0, 'rgba(20,24,48,0)');
            vig.addColorStop(1, 'rgba(20,24,48,0.45)');
            c.fillStyle = vig;
            c.fillRect(0, 0, W, H);

            tex.refresh();
            this.bgImage = this.add.image(0, 0, key).setOrigin(0, 0).setDepth(0);
        }

        drawCanopies() {
            const g = this.topGraphics;
            g.clear();
            for (const o of this.obstacles) {
                if (o.kind !== 'tree') continue;
                g.fillStyle(0x2f5d34, 0.92);
                g.lineStyle(3, INK, 1);
                const blobs = [[0, -0.3, 1], [-0.8, 0.1, 0.72], [0.8, 0.1, 0.72], [0, 0.6, 0.7]];
                for (const [bx, by, br] of blobs) {
                    g.fillCircle(o.x + bx * o.r, o.y + by * o.r - 10, o.r * br + 6);
                    g.strokeCircle(o.x + bx * o.r, o.y + by * o.r - 10, o.r * br + 6);
                }
                for (const [bx, by, br] of blobs) g.fillCircle(o.x + bx * o.r, o.y + by * o.r - 10, o.r * br + 4);
                g.fillStyle(0x4c8a46, 1);
                g.fillCircle(o.x - o.r * 0.3, o.y - o.r * 0.5 - 10, o.r * 0.35);
                g.fillCircle(o.x + o.r * 0.4, o.y - 10, o.r * 0.25);
            }
        }

        resetGame() {
            this.score = 0;
            this.wave = 0;
            this.kills = 0;
            this.player = { x: W / 2, y: H / 2, aim: -Math.PI / 2, hp: START_HP, maxHp: START_HP, invuln: 0, step: 0, heading: 0, flinch: 0, fallen: 0 };
            this.corpses = [];
            this.cheerTime = 0;
            this.zombies = [];
            this.bullets = [];
            this.goo = [];
            this.particles = [];
            this.ghosts = [];
            this.pickups = [];
            this.owned = ['pea'];
            this.weapon = 'pea';
            this.up = { dmg: 0, rate: 0, speed: 0, hp: 0, pierce: 0, multi: 0, magnet: 0 };
            this.fireTimer = 0;
            this.toSpawn = 0;
            this.spawnTimer = 0;
            this.dyingTimer = 0;
            this.zid = 0;
            this.updateWeaponUi();
        }

        // ── Waves ──
        startWave(n) {
            this.wave = n;
            // Fall back to a normal wave if the boss model hasn't arrived yet (slow connection).
            const boss = n % 5 === 0 && this.hasModel('boss');
            this.toSpawn = Math.min(6 + n * 3, 70) - (boss ? 4 : 0);
            this.spawnTimer = 900;
            if (boss) {
                this.spawnZombie('boss');
                this.showBanner('BOSS WAVE ' + n + '!');
                playSound('boss');
            } else {
                this.showBanner('WAVE ' + n);
                playSound('wave');
            }
            this.updateHud();
        }

        spawnInterval() {
            return Math.max(260, 1150 - this.wave * 70);
        }

        pickZombieType() {
            const n = this.wave;
            const table = [['shambler', 10]];
            if (n >= 2) table.push(['runner', 3 + n]);
            if (n >= 3 && this.hasModel('brute')) table.push(['brute', 1 + n * 0.4]);
            if (n >= 4 && this.hasModel('spitter')) table.push(['spitter', 1 + n * 0.5]);
            let total = 0;
            for (const t of table) total += t[1];
            let r = Math.random() * total;
            for (const t of table) {
                r -= t[1];
                if (r <= 0) return t[0];
            }
            return 'shambler';
        }

        spawnZombie(type) {
            const def = ZOMBIES[type];
            let x;
            let y;
            let tries = 0;
            do {
                const side = Math.floor(Math.random() * 4);
                const m = def.r + 6;
                if (side === 0) { x = -m; y = rand(0, H); }
                else if (side === 1) { x = W + m; y = rand(0, H); }
                else if (side === 2) { x = rand(0, W); y = -m; }
                else { x = rand(0, W); y = H + m; }
                tries++;
            } while (dist2({ x, y }, this.player) < 260 * 260 && tries < 8);
            const hpScale = 1 + (this.wave - 1) * 0.13;
            const hp = type === 'boss' ? def.hp + this.wave * 14 : def.hp * hpScale;
            const speedScale = Math.min(1 + (this.wave - 1) * 0.03, 1.4);
            this.zombies.push({
                id: ++this.zid,
                type, x, y, kx: 0, ky: 0,
                r: def.r,
                hp, maxHp: hp,
                speed: def.speed * speedScale * rand(0.9, 1.1),
                t: rand(0, TAU),
                flash: 0,
                spitTimer: rand(1500, 2800),
                chargeTimer: 3500,
                charge: 0,
                windup: 0,
                atk: 0,
                flinch: 0,
                flinchWait: 0,
                ang: 0
            });
        }

        // ── HUD + banners ──
        showBanner(text) {
            this.banner.setText(text);
            this.banner.setAlpha(1);
            this.banner.setScale(noMotion() ? 1 : 0.6);
            this.tweens.killTweensOf(this.banner);
            if (!noMotion()) {
                this.tweens.add({ targets: this.banner, scale: 1, duration: 260, ease: 'Back.Out' });
            }
            this.tweens.add({ targets: this.banner, alpha: 0, delay: 1100, duration: 500 });
        }

        updateHud() {
            scoreEl.textContent = this.score;
            bestEl.textContent = Math.max(this.best, this.score);
            waveEl.textContent = Math.max(1, this.wave);
            const p = this.player;
            healthEl.textContent = Math.max(0, Math.ceil(p.hp));
            healthEl.classList.toggle('low', p.hp <= p.maxHp * 0.3);
        }

        updateWeaponUi() {
            const w = WEAPONS[this.weapon];
            if (this.weaponText) {
                const multi = this.owned.length > 1 ? '  (' + (this.owned.indexOf(this.weapon) + 1) + '/' + this.owned.length + ')' : '';
                this.weaponText.setText(w.emoji + ' ' + w.name + multi);
            }
            if (weaponBtn) {
                weaponBtn.textContent = w.emoji;
                weaponBtn.disabled = this.owned.length < 2;
                weaponBtn.setAttribute('aria-label', 'Switch weapon (current: ' + w.name + ')');
            }
        }

        addScore(v) {
            this.score += v;
            this.updateHud();
        }

        burst(x, y, color, count, speed, size) {
            const n = noMotion() ? Math.ceil(count / 2) : count;
            for (let i = 0; i < n; i++) {
                if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
                const a = rand(0, TAU);
                const s = rand(0.4, speed);
                this.particles.push({
                    x, y,
                    vx: Math.cos(a) * s,
                    vy: Math.sin(a) * s,
                    life: 1,
                    decay: rand(0.02, 0.045),
                    size: rand(2, size || 5),
                    color
                });
            }
        }

        shake(duration, intensity) {
            if (noMotion()) return;
            this.cameras.main.shake(duration, intensity);
        }

        // ── Weapons ──
        switchWeapon(dir, index) {
            if (this.owned.length < 2) return;
            let i = this.owned.indexOf(this.weapon);
            if (typeof index === 'number') {
                const target = WEAPON_ORDER[index];
                if (!target || !this.owned.includes(target)) return;
                i = this.owned.indexOf(target);
            } else {
                i = (i + dir + this.owned.length) % this.owned.length;
            }
            if (this.owned[i] === this.weapon) return;
            this.weapon = this.owned[i];
            this.fireTimer = Math.min(this.fireTimer, 120);
            playSound('swap');
            this.updateWeaponUi();
        }

        nearestZombie(maxDist) {
            let best = null;
            let bd = maxDist * maxDist;
            for (const z of this.zombies) {
                if (z.x < -10 || z.x > W + 10 || z.y < -10 || z.y > H + 10) continue;
                const d = dist2(z, this.player);
                if (d < bd) { bd = d; best = z; }
            }
            return best;
        }

        fire() {
            const w = WEAPONS[this.weapon];
            const p = this.player;
            const pellets = w.pellets + this.up.multi;
            const spread = w.spread + (pellets > 1 && w.pellets === 1 ? 0.12 * this.up.multi : 0);
            const dmg = w.dmg * (1 + this.up.dmg * 0.25);
            for (let i = 0; i < pellets; i++) {
                const off = pellets === 1 ? rand(-spread, spread) : -spread / 2 + (spread * i) / (pellets - 1) + rand(-0.04, 0.04);
                const a = p.aim + off;
                const sp = w.speed * rand(0.94, 1.06);
                this.bullets.push({
                    x: p.x + Math.cos(p.aim) * (PLAYER_R + 8),
                    y: p.y + Math.sin(p.aim) * (PLAYER_R + 8),
                    vx: Math.cos(a) * sp,
                    vy: Math.sin(a) * sp,
                    life: w.life,
                    dmg,
                    pierce: this.up.pierce,
                    hit: [],
                    r: w.r,
                    color: w.color,
                    blast: w.blast || 0,
                    spin: 0
                });
            }
            playSound(w.sound);
            this.fireTimer = w.cooldown / (1 + this.up.rate * 0.15);
            p.recoil = 1;
        }

        explode(x, y, radius, dmg) {
            this.burst(x, y, 0xfb923c, 18, 4.5, 7);
            this.burst(x, y, 0xfde68a, 10, 3, 5);
            this.shake(120, 0.006);
            playSound('boom');
            for (const z of this.zombies) {
                const rr = radius + z.r;
                const d2 = dist2(z, { x, y });
                if (d2 < rr * rr) {
                    const d = Math.sqrt(d2) || 1;
                    this.damageZombie(z, dmg, (z.x - x) / d * 4, (z.y - y) / d * 4);
                }
            }
            this.blasts = this.blasts || [];
            this.blasts.push({ x, y, r: radius, life: 1 });
        }

        damageZombie(z, dmg, kx, ky) {
            z.hp -= dmg;
            z.flash = 90;
            if (!(z.flinchWait > 0)) {
                z.flinch = FLINCH_MS;
                z.flinchWait = FLINCH_EVERY_MS;
            }
            const weight = z.type === 'boss' ? 0.15 : z.type === 'brute' ? 0.4 : 1;
            z.kx += kx * weight;
            z.ky += ky * weight;
        }

        killZombie(index) {
            const z = this.zombies[index];
            const def = ZOMBIES[z.type];
            this.zombies.splice(index, 1);
            this.kills++;
            this.addScore(def.score * (1 + Math.floor((this.wave - 1) / 5)));
            this.burst(z.x, z.y, def.body, z.type === 'boss' ? 30 : 12, 3.2, z.type === 'boss' ? 10 : 6);
            this.burst(z.x, z.y, 0xe5e7eb, z.type === 'boss' ? 16 : 6, 2, 6);
            if (!noMotion()) this.ghosts.push({ x: z.x, y: z.y, life: 1, s: z.r / 15 });
            this.dropCorpse(z);
            playSound(z.type === 'boss' ? 'bossDown' : 'poof');
            if (z.type === 'boss') {
                this.shake(300, 0.012);
                for (let i = 0; i < 3; i++) this.dropPickup(z.x + rand(-30, 30), z.y + rand(-30, 30), 'heart');
            } else {
                const r = Math.random();
                if (r < 0.06) this.dropPickup(z.x, z.y, 'heart');
                else if (r < 0.22) this.dropPickup(z.x, z.y, 'coin');
            }
        }

        // Leaves the zombie's body behind to play its fall. It only decorates: nothing collides with it.
        dropCorpse(z) {
            const falls = ['die', 'die2'].filter((n) => this.move(z.type, n));
            if (!falls.length) return;
            if (this.corpses.length >= MAX_CORPSES) this.corpses.shift();
            this.corpses.push({
                type: z.type, r: z.r, x: z.x, y: z.y, ang: z.ang,
                kx: z.kx, ky: z.ky, move: pick(falls), age: 0
            });
        }

        dropPickup(x, y, kind) {
            this.pickups.push({ x: clamp(x, 24, W - 24), y: clamp(y, 24, H - 24), kind, life: PICKUP_LIFE, bob: rand(0, TAU) });
        }

        hurtPlayer(amount) {
            const p = this.player;
            if (p.invuln > 0) return;
            p.hp -= amount;
            p.invuln = HURT_INVULN;
            p.flinch = FLINCH_MS;
            playSound('hurt');
            this.shake(110, 0.006);
            this.burst(p.x, p.y, 0xff6b81, 6, 2.2, 4);
            this.updateHud();
            if (p.hp <= 0) this.playerDown();
        }

        playerDown() {
            this.state = 'dying';
            this.dyingTimer = 1500;
            this.player.fallen = 0;
            this.burst(this.player.x, this.player.y, 0x60a5fa, 20, 3.5, 6);
            this.burst(this.player.x, this.player.y, 0xffe066, 12, 3, 5);
            playSound('lose');
            updatePauseBtn();
        }

        // ── Controls ──
        readMove() {
            let mx = 0;
            let my = 0;
            if (keys.a || keys.A) mx -= 1;
            if (keys.d || keys.D) mx += 1;
            if (keys.w || keys.W) my -= 1;
            if (keys.s || keys.S) my += 1;
            const sv = stickVector(sticks.move);
            if (sv && sv.m > 6) {
                const k = Math.min(sv.m, STICK_R) / STICK_R;
                mx = (sv.dx / sv.m) * k;
                my = (sv.dy / sv.m) * k;
            }
            const m = Math.hypot(mx, my);
            if (m > 1) { mx /= m; my /= m; }
            return { mx, my };
        }

        readAim() {
            const p = this.player;
            // Touch aim stick: direction aims, holding it fires. A short hold auto-aims.
            const sv = stickVector(sticks.aim);
            if (sv) {
                if (sv.m > 14) return { a: Math.atan2(sv.dy, sv.dx), fire: true };
                const z = this.nearestZombie(420);
                return { a: z ? Math.atan2(z.y - p.y, z.x - p.x) : p.aim, fire: true };
            }
            // Arrow keys: keyboard twin-stick
            let ax = 0;
            let ay = 0;
            if (keys.ArrowLeft) ax -= 1;
            if (keys.ArrowRight) ax += 1;
            if (keys.ArrowUp) ay -= 1;
            if (keys.ArrowDown) ay += 1;
            if (ax || ay) return { a: Math.atan2(ay, ax), fire: true };
            // Mouse
            const firing = mouse.down || keys[' '];
            if (mouse.moved) return { a: Math.atan2(mouse.y - p.y, mouse.x - p.x), fire: firing };
            if (firing) {
                const z = this.nearestZombie(500);
                return { a: z ? Math.atan2(z.y - p.y, z.x - p.x) : p.aim, fire: true };
            }
            return { a: p.aim, fire: false };
        }

        // ── Update ──
        update(time, delta) {
            const dtMs = Math.min(delta, 50);
            const dt = dtMs / 16.667;

            if (this.state === 'playing') {
                this.stepPlay(dt, dtMs);
            } else if (this.state === 'dying') {
                this.dyingTimer -= dtMs;
                this.stepZombies(dt, dtMs, true);
                if (this.dyingTimer <= 0) this.endGame();
            }
            if (this.state !== 'paused') this.stepEffects(dt, dtMs);
            this.draw(time);
        }

        stepPlay(dt, dtMs) {
            const p = this.player;
            const { mx, my } = this.readMove();
            const speed = PLAYER_SPEED * (1 + this.up.speed * 0.1);
            p.x += mx * speed * dt;
            p.y += my * speed * dt;
            p.moving = Math.abs(mx) + Math.abs(my) > 0.1;
            if (p.moving) {
                p.step += dt * 0.35;
                p.heading = Math.atan2(my, mx);
            }
            p.x = clamp(p.x, PLAYER_R + 14, W - PLAYER_R - 14);
            p.y = clamp(p.y, PLAYER_R + 14, H - PLAYER_R - 14);
            this.pushOutOfObstacles(p, PLAYER_R);
            if (p.invuln > 0) p.invuln -= dtMs;
            if (p.recoil > 0) p.recoil = Math.max(0, p.recoil - 0.15 * dt);

            const aim = this.readAim();
            p.aim = aim.a;
            this.fireTimer -= dtMs;
            if (aim.fire && this.fireTimer <= 0) this.fire();

            // Spawning
            if (this.toSpawn > 0) {
                this.spawnTimer -= dtMs;
                if (this.spawnTimer <= 0 && this.zombies.length < MAX_ALIVE) {
                    const group = Math.min(this.toSpawn, this.wave >= 6 && Math.random() < 0.35 ? 3 : 1);
                    for (let i = 0; i < group; i++) this.spawnZombie(this.pickZombieType());
                    this.toSpawn -= group;
                    this.spawnTimer = this.spawnInterval() * rand(0.7, 1.3);
                }
            }

            this.stepBullets(dt, dtMs);
            this.stepZombies(dt, dtMs, false);
            this.stepGoo(dt, dtMs);
            this.stepPickups(dt, dtMs);

            if (this.state === 'playing' && this.toSpawn <= 0 && this.zombies.length === 0) this.waveCleared();
            this.leftText.setText(this.state === 'playing' ? '🧟 ' + (this.toSpawn + this.zombies.length) : '');
        }

        pushOutOfObstacles(o, r) {
            for (const ob of this.obstacles) {
                const rr = ob.r + r;
                const dx = o.x - ob.x;
                const dy = o.y - ob.y;
                const d2 = dx * dx + dy * dy;
                if (d2 < rr * rr) {
                    const d = Math.sqrt(d2) || 0.01;
                    o.x = ob.x + (dx / d) * rr;
                    o.y = ob.y + (dy / d) * rr;
                }
            }
        }

        stepBullets(dt, dtMs) {
            for (let i = this.bullets.length - 1; i >= 0; i--) {
                const b = this.bullets[i];
                b.x += b.vx * dt;
                b.y += b.vy * dt;
                b.life -= dtMs;
                b.spin += 0.2 * dt;
                let dead = b.life <= 0 || b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20;
                if (!dead) {
                    for (const ob of this.obstacles) {
                        if (dist2(b, ob) < ob.r * ob.r) {
                            dead = true;
                            this.burst(b.x, b.y, b.color, 3, 1.5, 3);
                            break;
                        }
                    }
                }
                if (!dead) {
                    for (let k = this.zombies.length - 1; k >= 0; k--) {
                        const z = this.zombies[k];
                        if (b.hit.includes(z.id)) continue;
                        const rr = z.r + b.r;
                        if (dist2(b, z) < rr * rr) {
                            if (b.blast) {
                                dead = true;
                                break;
                            }
                            const sp = Math.hypot(b.vx, b.vy) || 1;
                            this.damageZombie(z, b.dmg, (b.vx / sp) * 2.2, (b.vy / sp) * 2.2);
                            this.burst(b.x, b.y, b.color, 3, 1.8, 3.5);
                            playSound('splat');
                            b.hit.push(z.id);
                            if (b.pierce-- <= 0) { dead = true; break; }
                        }
                    }
                }
                if (dead) {
                    if (b.blast && b.life > -9999) this.explode(b.x, b.y, b.blast * (1 + this.up.dmg * 0.05), b.dmg);
                    this.bullets.splice(i, 1);
                }
            }
            for (let k = this.zombies.length - 1; k >= 0; k--) {
                if (this.zombies[k].hp <= 0) this.killZombie(k);
            }
        }

        stepZombies(dt, dtMs, idle) {
            const p = this.player;
            const zs = this.zombies;
            for (const z of zs) {
                z.t += 0.08 * dt;
                if (z.flash > 0) z.flash -= dtMs;
                if (z.atk > 0) z.atk -= dtMs;
                if (z.flinch > 0) z.flinch -= dtMs;
                if (z.flinchWait > 0) z.flinchWait -= dtMs;
                let tx = p.x - z.x;
                let ty = p.y - z.y;
                const d = Math.hypot(tx, ty) || 1;
                tx /= d; ty /= d;
                z.ang = Math.atan2(ty, tx);
                let sp = z.speed;
                if (idle) sp *= 0.3;

                if (z.type === 'spitter' && !idle) {
                    // Keep a polite distance and lob goo.
                    if (d < 190) sp = -z.speed * 0.8;
                    else if (d < 240) sp = 0;
                    z.spitTimer -= dtMs;
                    if (z.spitTimer <= 0 && d < 420 && z.x > 0 && z.x < W && z.y > 0 && z.y < H) {
                        z.spitTimer = rand(2000, 3000);
                        this.goo.push({ x: z.x, y: z.y, vx: tx * 3.6, vy: ty * 3.6, life: 2200 });
                        z.atk = ATTACK_MS;
                        playSound('spit');
                    }
                }
                if (z.type === 'boss' && !idle) {
                    if (z.windup > 0) {
                        z.windup -= dtMs;
                        sp = 0;
                        if (z.windup <= 0) { z.charge = 750; z.cx = tx; z.cy = ty; playSound('charge'); }
                    } else if (z.charge > 0) {
                        z.charge -= dtMs;
                        z.x += z.cx * 5 * dt;
                        z.y += z.cy * 5 * dt;
                        sp = 0;
                    } else {
                        z.chargeTimer -= dtMs;
                        if (z.chargeTimer <= 0 && d < 520) {
                            z.chargeTimer = rand(3500, 5000);
                            z.windup = WINDUP_MS;
                            this.shake(200, 0.004);
                        }
                    }
                }

                z.x += (tx * sp) * dt + z.kx * dt;
                z.y += (ty * sp) * dt + z.ky * dt;
                const fr = Math.pow(0.82, dt);
                z.kx *= fr;
                z.ky *= fr;
            }

            // Separation so the horde spreads out instead of stacking.
            for (let i = 0; i < zs.length; i++) {
                const a = zs[i];
                for (let j = i + 1; j < zs.length; j++) {
                    const b = zs[j];
                    const rr = (a.r + b.r) * 0.85;
                    const dx = b.x - a.x;
                    const dy = b.y - a.y;
                    const d2 = dx * dx + dy * dy;
                    if (d2 < rr * rr && d2 > 0.0001) {
                        const d = Math.sqrt(d2);
                        const push = (rr - d) * 0.5;
                        const wa = b.r / (a.r + b.r);
                        const wb = 1 - wa;
                        a.x -= (dx / d) * push * wa;
                        a.y -= (dy / d) * push * wa;
                        b.x += (dx / d) * push * wb;
                        b.y += (dy / d) * push * wb;
                    }
                }
            }
            for (const z of zs) {
                if (z.x > 0 && z.x < W && z.y > 0 && z.y < H) this.pushOutOfObstacles(z, z.r * 0.8);
            }

            if (idle) return;
            for (const z of zs) {
                const rr = z.r + PLAYER_R - 3;
                if (dist2(z, p) < rr * rr) {
                    const def = ZOMBIES[z.type];
                    if (!(z.atk > 0)) z.atk = ATTACK_MS;
                    this.hurtPlayer(def.dps * (HURT_INVULN / 1000) * (1 + this.wave * 0.02));
                    if (this.state !== 'playing') return;
                }
            }
        }

        stepGoo(dt, dtMs) {
            const p = this.player;
            for (let i = this.goo.length - 1; i >= 0; i--) {
                const g = this.goo[i];
                g.x += g.vx * dt;
                g.y += g.vy * dt;
                g.life -= dtMs;
                let dead = g.life <= 0 || g.x < -10 || g.x > W + 10 || g.y < -10 || g.y > H + 10;
                if (!dead) {
                    for (const ob of this.obstacles) {
                        if (dist2(g, ob) < ob.r * ob.r) { dead = true; break; }
                    }
                }
                if (!dead && dist2(g, p) < (PLAYER_R + 6) * (PLAYER_R + 6)) {
                    dead = true;
                    this.hurtPlayer(12);
                    if (this.state !== 'playing') return;
                }
                if (dead) {
                    this.burst(g.x, g.y, 0xc084fc, 4, 1.5, 3);
                    this.goo.splice(i, 1);
                }
            }
        }

        stepPickups(dt, dtMs) {
            const p = this.player;
            const magnet = 70 + this.up.magnet * 70;
            for (let i = this.pickups.length - 1; i >= 0; i--) {
                const k = this.pickups[i];
                k.life -= dtMs;
                k.bob += 0.1 * dt;
                const d = Math.sqrt(dist2(k, p));
                if (d < magnet && d > 1) {
                    const pull = (1 - d / magnet) * 6 + 1;
                    k.x += ((p.x - k.x) / d) * pull * dt;
                    k.y += ((p.y - k.y) / d) * pull * dt;
                }
                if (d < PLAYER_R + 10) {
                    if (k.kind === 'heart') {
                        p.hp = Math.min(p.maxHp, p.hp + 20);
                        playSound('heal');
                    } else {
                        this.addScore(25);
                        playSound('coin');
                    }
                    this.burst(k.x, k.y, k.kind === 'heart' ? 0xff6b81 : 0xffe066, 6, 2, 4);
                    this.pickups.splice(i, 1);
                    this.updateHud();
                    continue;
                }
                if (k.life <= 0) this.pickups.splice(i, 1);
            }
        }

        stepEffects(dt, dtMs) {
            for (let i = this.corpses.length - 1; i >= 0; i--) {
                const c = this.corpses[i];
                c.age += dtMs;
                // The body slides on with the knock-back of the last hit.
                c.x += c.kx * dt;
                c.y += c.ky * dt;
                const fr = Math.pow(0.82, dt);
                c.kx *= fr;
                c.ky *= fr;
                const fall = c.type === 'boss' ? BOSS_FALL_MS : FALL_MS;
                if (c.age > fall + CORPSE_LIE_MS + CORPSE_FADE_MS) this.corpses.splice(i, 1);
            }
            const p = this.player;
            if (p.flinch > 0) p.flinch -= dtMs;
            if (this.state === 'dying' || this.state === 'over') p.fallen += dtMs;
            if (this.state === 'shop') this.cheerTime += dtMs;
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const q = this.particles[i];
                q.x += q.vx * dt;
                q.y += q.vy * dt;
                q.vx *= 0.94;
                q.vy *= 0.94;
                q.life -= q.decay * dt;
                if (q.life <= 0) this.particles.splice(i, 1);
            }
            for (let i = this.ghosts.length - 1; i >= 0; i--) {
                const gh = this.ghosts[i];
                gh.y -= 0.9 * dt;
                gh.life -= 0.022 * dt;
                if (gh.life <= 0) this.ghosts.splice(i, 1);
            }
            if (this.blasts) {
                for (let i = this.blasts.length - 1; i >= 0; i--) {
                    this.blasts[i].life -= 0.08 * dt;
                    if (this.blasts[i].life <= 0) this.blasts.splice(i, 1);
                }
            }
        }

        // ── Flow ──
        waveCleared() {
            this.state = 'shop';
            this.cheerTime = 0;
            this.player.flinch = 0;
            this.bullets = [];
            this.goo = [];
            const bonus = 50 * this.wave;
            this.addScore(bonus);
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + 15);
            this.updateHud();
            playSound('cleared');
            this.showBanner('WAVE CLEAR!');
            // Collect remaining pickups automatically.
            for (const k of this.pickups) {
                if (k.kind === 'heart') this.player.hp = Math.min(this.player.maxHp, this.player.hp + 20);
                else this.addScore(25);
            }
            this.pickups = [];
            this.updateHud();
            updatePauseBtn();
            // A short beat to see the survivor cheer before the upgrades cover the arena.
            this.time.delayedCall(1100, () => {
                if (this.state === 'shop') showUpgrades(this);
            });
        }

        offerUpgrades() {
            const pool = UPGRADES.filter((u) => u.ok(this));
            const out = [];
            while (out.length < 3 && pool.length) {
                let total = 0;
                for (const u of pool) total += u.weight;
                let r = Math.random() * total;
                let idx = 0;
                for (; idx < pool.length; idx++) {
                    r -= pool[idx].weight;
                    if (r <= 0) break;
                }
                idx = Math.min(idx, pool.length - 1);
                out.push(pool[idx]);
                pool.splice(idx, 1);
            }
            return out;
        }

        applyUpgrade(id) {
            const p = this.player;
            if (WEAPONS[id]) {
                this.owned.push(id);
                this.owned.sort((a, b) => WEAPON_ORDER.indexOf(a) - WEAPON_ORDER.indexOf(b));
                this.weapon = id;
            } else if (id === 'hp') {
                this.up.hp++;
                p.maxHp += 25;
                p.hp = p.maxHp;
            } else if (id === 'heal') {
                p.hp = Math.min(p.maxHp, p.hp + 50);
            } else if (this.up[id] !== undefined) {
                this.up[id]++;
            }
            playSound('upgrade');
            this.updateWeaponUi();
            this.updateHud();
            this.state = 'playing';
            this.fireTimer = 300;
            updatePauseBtn();
            this.startWave(this.wave + 1);
        }

        start() {
            if (this.state === 'playing' || this.state === 'shop' || this.state === 'dying') return;
            if (this.state === 'paused') { this.resume(); return; }
            playSound('click');
            this.resetGame();
            this.state = 'playing';
            hideOverlay();
            hideUpgrades();
            this.startWave(1);
            updatePauseBtn();
        }

        pause() {
            if (this.state !== 'playing') return;
            this.state = 'paused';
            this.tweens.pauseAll();
            showOverlay('Paused', TOUCH_DEVICE ? 'Tap to resume' : 'Press P, ESC or click to resume', false);
            updatePauseBtn();
        }

        resume() {
            if (this.state !== 'paused') return;
            this.state = 'playing';
            this.tweens.resumeAll();
            hideOverlay();
            updatePauseBtn();
        }

        togglePause() {
            if (this.state === 'playing') this.pause();
            else if (this.state === 'paused') this.resume();
        }

        endGame() {
            this.state = 'over';
            this.bullets = [];
            this.goo = [];
            let sub = 'Score ' + this.score + ' · reached wave ' + this.wave + ' · ' + this.kills + ' zombies poofed';
            if (this.score > this.best) {
                this.best = this.score;
                saveNum(BEST_KEY, this.best);
                sub = 'New best! ' + sub;
            }
            if (this.wave > this.bestWave) {
                this.bestWave = this.wave;
                saveNum(BEST_WAVE_KEY, this.bestWave);
            }
            this.updateHud();
            showOverlay('Overrun!', sub, true);
            updatePauseBtn();
        }

        // ── Drawing ──
        // Places a pre-rendered 3D model sprite with its feet just below (x, y).
        placeModel(sprite, key, r, x, y, move, frame) {
            const scale = (r * MODELS[key].height) / (move.a.unitPx || move.meta.unitPx);
            sprite.setTexture(move.tex, frame)
                .setOrigin(0.5, move.a.originY || move.meta.originY)
                .setScale(scale)
                .setPosition(x, y + r * 0.45)
                .setDepth(2 + (y + 100) / 100000)
                .setAlpha(1)
                .setVisible(true);
        }

        drawZombie(g, fx, z, time, sprite) {
            const r = z.r;
            const m = MODELS[z.type];
            const flash = z.flash > 0;

            // Ground shadow
            g.fillStyle(0x000000, 0.28);
            g.fillEllipse(z.x + 2, z.y + r * 0.45, r * 2.1, r * 0.9);

            const winding = z.type === 'boss' && z.windup > 0;
            const roar = winding && !noMotion() && this.move(z.type, 'roar');
            const flinch = z.flinch > 0 && !noMotion() && this.move(z.type, 'hit');
            let move;
            let frame;
            if (roar) {
                move = roar;
                frame = onceFrame(move.a, z.ang, 1 - z.windup / WINDUP_MS);
            } else if (z.atk > 0 || winding) {
                move = this.move(z.type, 'attack');
                frame = onceFrame(move.a, z.ang, winding ? 1 - z.windup / WINDUP_MS : 1 - z.atk / ATTACK_MS);
            } else if (flinch && !(z.charge > 0)) {
                move = flinch;
                frame = onceFrame(move.a, z.ang, 1 - z.flinch / FLINCH_MS);
            } else {
                move = this.move(z.type, 'walk');
                const still = noMotion() ? 0 : z.t * m.fps * (z.charge > 0 ? 2.2 : 1);
                frame = modelFrame(move.a, z.ang, still);
            }
            this.placeModel(sprite, z.type, r, z.x, z.y, move, frame);
            // A quick squash on impact, so a hit reads even at a glance.
            if (z.flinch > FLINCH_MS - 90 && !noMotion()) sprite.setScale(sprite.scaleX * 1.08, sprite.scaleY * 0.92);
            if (flash) sprite.setTintFill(0xffffff);
            else if (z.type === 'boss' && z.charge > 0) sprite.setTint(0xffb4b4);
            else sprite.clearTint();

            if (z.type === 'boss' && z.windup > 0) {
                fx.lineStyle(4, 0xffe066, 0.5 + 0.5 * Math.sin(time * 0.04));
                fx.strokeEllipse(z.x, z.y + r * 0.45, r * 2.6, r * 1.3);
            }

            // Health bar for tough ones
            if ((z.type === 'brute' || z.type === 'boss') && z.hp < z.maxHp) {
                const bw = r * 1.8;
                const top = z.y + r * 0.45 - r * m.height * 0.62 - 10;
                fx.fillStyle(INK, 0.8);
                fx.fillRect(z.x - bw / 2 - 1, top, bw + 2, 7);
                fx.fillStyle(0xa3e635, 1);
                fx.fillRect(z.x - bw / 2, top + 1, bw * Math.max(0, z.hp / z.maxHp), 5);
            }
        }

        // The survivor faces where they aim; the legs follow where they walk.
        playerStride() {
            const p = this.player;
            const off = Phaser.Math.Angle.Wrap(p.heading - p.aim);
            const name = Math.abs(off) < Math.PI * 0.3 ? 'run'
                : Math.abs(off) > Math.PI * 0.7 ? 'back'
                    : off > 0 ? 'strafeR' : 'strafeL';
            return this.move('player', name) || this.move('player', 'run');
        }

        drawPlayer(g, fx, time) {
            const p = this.player;
            const sprite = this.playerSprite;
            const flinching = p.flinch > 0 && this.state === 'playing';
            // Blink while invulnerable, but only after the flinch has been seen.
            if (this.state === 'playing' && !flinching && p.invuln > 0 && Math.floor(time / 70) % 2 === 0) { sprite.setVisible(false); return; }
            const r = PLAYER_R;
            const ca = Math.cos(p.aim);
            const sa = Math.sin(p.aim);

            g.fillStyle(0x000000, 0.3);
            g.fillEllipse(p.x + 2, p.y + r * 0.45, r * 2.1, r * 0.9);

            const m = MODELS.player;
            const still = noMotion();
            const cheer = this.state === 'shop' && !still && this.move('player', 'cheer');
            const hit = flinching && !p.moving && !still && this.move('player', 'hit');
            let move;
            let frame;
            if (cheer) {
                move = cheer;
                frame = modelFrame(move.a, 0, this.cheerTime * CHEER_FPS / 1000);
            } else if (hit) {
                move = hit;
                frame = onceFrame(move.a, p.aim, 1 - p.flinch / FLINCH_MS);
            } else if (p.moving && this.state === 'playing' && !still) {
                move = this.playerStride();
                frame = modelFrame(move.a, p.aim, p.step * m.fps);
            } else {
                move = this.move('player', 'idle');
                frame = modelFrame(move.a, p.aim, still ? 0 : time / 600);
            }
            const kick = cheer ? 0 : (p.recoil || 0) * 3;
            this.placeModel(sprite, 'player', r, p.x - ca * kick, p.y - sa * kick, move, frame);
            if (flinching) sprite.setTint(0xff9a9a);
            else sprite.clearTint();
            if (this.state === 'shop') return;

            // Muzzle glow in the current weapon colour
            if (p.recoil > 0.2) {
                const w = WEAPONS[this.weapon];
                fx.fillStyle(w.color, 0.75 * p.recoil);
                fx.fillCircle(p.x + ca * (r + 10), p.y + sa * (r + 10) - 10, 5 + p.recoil * 4);
            }

            // Aim reticle (mouse users see the custom cursor instead)
            if (TOUCH_DEVICE || !mouse.inside) {
                const rx = p.x + ca * 70;
                const ry = p.y + sa * 70;
                fx.lineStyle(2, 0xffffff, 0.35);
                fx.strokeCircle(rx, ry, 7);
            }
        }

        // The knocked-down survivor, shown while the game ends.
        drawFallenPlayer(g) {
            const p = this.player;
            const sprite = this.playerSprite;
            const move = this.move('player', 'die');
            if (!move || (this.state !== 'dying' && this.state !== 'over')) { sprite.setVisible(false); return; }
            g.fillStyle(0x000000, 0.3);
            g.fillEllipse(p.x + 2, p.y + PLAYER_R * 0.45, PLAYER_R * 2.6, PLAYER_R);
            const frame = onceFrame(move.a, p.aim, noMotion() ? 1 : p.fallen / PLAYER_FALL_MS);
            this.placeModel(sprite, 'player', PLAYER_R, p.x, p.y, move, frame);
            sprite.clearTint().setDepth(1.86);
        }

        drawCorpses(g) {
            const pool = this.corpseSprites;
            let used = 0;
            for (const c of this.corpses) {
                const move = this.move(c.type, c.move);
                if (!move) continue;
                if (!pool[used]) pool[used] = this.add.sprite(0, 0, move.tex, 0);
                const sprite = pool[used++];
                const fall = c.type === 'boss' ? BOSS_FALL_MS : FALL_MS;
                const alpha = clamp((fall + CORPSE_LIE_MS + CORPSE_FADE_MS - c.age) / CORPSE_FADE_MS, 0, 1);
                g.fillStyle(0x000000, 0.2 * alpha);
                g.fillEllipse(c.x + 2, c.y + c.r * 0.45, c.r * 2.4, c.r);
                const frame = onceFrame(move.a, c.ang, noMotion() ? 1 : c.age / fall);
                this.placeModel(sprite, c.type, c.r, c.x, c.y, move, frame);
                // Bodies lie under pickups, the living and the effects.
                sprite.clearTint().setAlpha(alpha).setDepth(1.8 + (c.y + 100) / 100000);
            }
            for (let i = used; i < pool.length; i++) pool[i].setVisible(false);
        }

        drawPickups(g, time) {
            for (const k of this.pickups) {
                if (k.life < 2000 && Math.floor(time / 120) % 2 === 0) continue;
                const by = noMotion() ? 0 : Math.sin(k.bob) * 3;
                if (k.kind === 'heart') {
                    const x = k.x;
                    const y = k.y + by;
                    g.fillStyle(0xff6b81, 1);
                    g.lineStyle(2.5, INK, 1);
                    g.fillCircle(x - 5, y - 3, 6);
                    g.fillCircle(x + 5, y - 3, 6);
                    g.fillTriangle(x - 10.5, y - 1, x + 10.5, y - 1, x, y + 11);
                    g.strokeCircle(x - 5, y - 3, 6);
                    g.strokeCircle(x + 5, y - 3, 6);
                    g.lineBetween(x - 10.5, y - 1, x, y + 11);
                    g.lineBetween(x + 10.5, y - 1, x, y + 11);
                    g.fillStyle(0xff6b81, 1);
                    g.fillCircle(x - 5, y - 3, 4.5);
                    g.fillCircle(x + 5, y - 3, 4.5);
                    g.fillRect(x - 6, y - 3, 12, 6);
                } else {
                    g.fillStyle(0xffe066, 1);
                    g.lineStyle(2.5, INK, 1);
                    g.fillCircle(k.x, k.y + by, 7);
                    g.strokeCircle(k.x, k.y + by, 7);
                    g.fillStyle(0xf59e0b, 1);
                    g.fillRect(k.x - 1.5, k.y + by - 4, 3, 8);
                }
            }
        }

        drawStick(g, st, color) {
            if (st.id === null || !st.origin) return;
            const o = st.origin;
            const p = st.pos || o;
            let dx = p.x - o.x;
            let dy = p.y - o.y;
            const m = Math.hypot(dx, dy);
            if (m > STICK_R) { dx *= STICK_R / m; dy *= STICK_R / m; }
            g.lineStyle(3, color, 0.45);
            g.strokeCircle(o.x, o.y, STICK_R);
            g.fillStyle(color, 0.4);
            g.fillCircle(o.x + dx, o.y + dy, 22);
        }

        draw(time) {
            const g = this.graphics;
            g.clear();
            const fx = this.fxGraphics;
            fx.clear();

            this.drawCorpses(g);
            this.drawPickups(g, time);

            // Explosion rings
            if (this.blasts) {
                for (const b of this.blasts) {
                    g.fillStyle(0xfb923c, 0.25 * b.life);
                    g.fillCircle(b.x, b.y, b.r * (1.2 - b.life * 0.4));
                    g.lineStyle(4, 0xfde68a, b.life);
                    g.strokeCircle(b.x, b.y, b.r * (1.2 - b.life * 0.4));
                }
            }

            const pool = this.zombieSprites;
            for (let i = 0; i < this.zombies.length; i++) {
                if (!pool[i]) pool[i] = this.add.sprite(0, 0, 'm-shambler', 0);
                this.drawZombie(g, fx, this.zombies[i], time, pool[i]);
            }
            for (let i = this.zombies.length; i < pool.length; i++) pool[i].setVisible(false);

            if (this.state !== 'over' && this.state !== 'dying') this.drawPlayer(g, fx, time);
            else this.drawFallenPlayer(g);

            this.drawEffects(fx);
        }

        // Shots, goo, particles, ghosts, sticks and the player's health bar (above the models).
        drawEffects(g) {
            // Player shots
            for (const b of this.bullets) {
                if (b.blast) {
                    g.fillStyle(0xfb923c, 1);
                    g.lineStyle(2, INK, 1);
                    g.fillCircle(b.x, b.y, b.r);
                    g.strokeCircle(b.x, b.y, b.r);
                    g.lineStyle(3, 0x4d7c0f, 1);
                    g.lineBetween(b.x, b.y - b.r, b.x + Math.cos(b.spin) * 4, b.y - b.r - 4);
                } else {
                    if (!SIMPLE_RENDER) {
                        g.fillStyle(b.color, 0.3);
                        g.fillCircle(b.x - b.vx * 0.6, b.y - b.vy * 0.6, b.r * 1.3);
                    }
                    g.fillStyle(INK, 1);
                    g.fillCircle(b.x, b.y, b.r + 1.5);
                    g.fillStyle(b.color, 1);
                    g.fillCircle(b.x, b.y, b.r);
                }
            }

            // Spitter goo
            for (const o of this.goo) {
                g.fillStyle(INK, 1);
                g.fillCircle(o.x, o.y, 7);
                g.fillStyle(0xc084fc, 1);
                g.fillCircle(o.x, o.y, 5.5);
                g.fillStyle(0xffffff, 0.6);
                g.fillCircle(o.x - 2, o.y - 2, 1.8);
            }

            for (const q of this.particles) {
                g.fillStyle(q.color, Math.max(0, q.life));
                g.fillCircle(q.x, q.y, q.size * (0.5 + q.life * 0.5));
            }

            // Friendly little ghosts float up from poofed zombies
            for (const gh of this.ghosts) {
                const a = Math.max(0, gh.life) * 0.8;
                const s = gh.s;
                const x = gh.x + Math.sin(gh.life * 10) * 4;
                const y = gh.y;
                g.fillStyle(0xffffff, a);
                g.fillCircle(x, y - 4 * s, 9 * s);
                g.fillRect(x - 9 * s, y - 4 * s, 18 * s, 10 * s);
                g.fillStyle(INK, a);
                g.fillCircle(x - 3.5 * s, y - 5 * s, 1.8 * s);
                g.fillCircle(x + 3.5 * s, y - 5 * s, 1.8 * s);
            }
            this.drawStick(g, sticks.move, 0xffffff);
            this.drawStick(g, sticks.aim, 0xffe066);

            // Health bar under the player when hurt
            const p = this.player;
            if (this.state === 'playing' && p.hp < p.maxHp) {
                const bw = 36;
                g.fillStyle(INK, 0.75);
                g.fillRect(p.x - bw / 2 - 1, p.y + PLAYER_R + 8, bw + 2, 6);
                g.fillStyle(p.hp <= p.maxHp * 0.3 ? 0xff6b81 : 0x4ade80, 1);
                g.fillRect(p.x - bw / 2, p.y + PLAYER_R + 9, bw * Math.max(0, p.hp / p.maxHp), 4);
            }
        }
    }

    // ── Overlay helpers ──
    function showOverlay(msg, sub, showBtn) {
        overlayMsg.textContent = msg;
        overlaySub.textContent = sub || '';
        overlayBtn.style.display = showBtn ? 'inline-block' : 'none';
        overlay.classList.remove('hidden');
    }

    function hideOverlay() {
        overlay.classList.add('hidden');
    }

    let currentChoices = [];

    function showUpgrades(scene) {
        currentChoices = scene.offerUpgrades();
        scene.tweens.killTweensOf(scene.banner);
        scene.banner.setAlpha(0);
        upgradeTitle.textContent = 'Wave ' + scene.wave + ' survived! Pick an upgrade';
        upgradeChoices.textContent = '';
        currentChoices.forEach((u, i) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'upgrade-card';
            const em = document.createElement('span');
            em.className = 'upgrade-emoji';
            em.textContent = u.emoji;
            const nm = document.createElement('span');
            nm.className = 'upgrade-name';
            nm.textContent = u.name;
            const ds = document.createElement('span');
            ds.className = 'upgrade-desc';
            ds.textContent = u.desc;
            const key = document.createElement('span');
            key.className = 'upgrade-key desktop-hint';
            key.textContent = String(i + 1);
            b.append(key, em, nm, ds);
            b.addEventListener('click', (e) => {
                e.stopPropagation();
                chooseUpgrade(i);
            });
            upgradeChoices.appendChild(b);
        });
        upgradePanel.classList.remove('hidden');
        const first = upgradeChoices.querySelector('button');
        if (first && !TOUCH_DEVICE) first.focus({ preventScroll: true });
        playSound('shop');
    }

    function hideUpgrades() {
        upgradePanel.classList.add('hidden');
        currentChoices = [];
    }

    function chooseUpgrade(i) {
        const u = currentChoices[i];
        if (!u || !activeScene || activeScene.state !== 'shop') return;
        hideUpgrades();
        activeScene.applyUpgrade(u.id);
    }

    function updatePauseBtn() {
        if (!pauseBtn || !activeScene) return;
        const st = activeScene.state;
        pauseBtn.disabled = !(st === 'playing' || st === 'paused');
        pauseBtn.textContent = st === 'paused' ? '▶' : '❚❚';
        pauseBtn.setAttribute('aria-label', st === 'paused' ? 'Resume' : 'Pause');
    }

    const { k: renderScale, config } = crisp(Phaser, {
        type: Phaser.AUTO,
        parent: stageEl,
        width: W,
        height: H,
        backgroundColor: '#3d5a35',
        antialias: true,
        render: { powerPreference: 'high-performance' },
        // Load images through <img> tags. The default (XHR + blob: URLs) is blocked
        // by the production CSP (img-src 'self' data:), so no monster sprites showed up.
        loader: { imageLoadType: 'HTMLImageElement' },
        input: { touch: false, mouse: false, keyboard: false },
        scene: [ShambleScene]
    });
    const game = new Phaser.Game(config);

    function relayout() {
        if (!activeScene) return;
        const oldW = W;
        const oldH = H;
        fitWorld();
        if (W === oldW && H === oldH) return;
        resetInputs();
        mouse.x *= W / oldW;
        mouse.y *= H / oldH;
        game.scale.resize(W * renderScale, H * renderScale);
        activeScene.resizeArena(oldW, oldH);
    }
    if (window.hubStage) window.hubStage.onResize(relayout);

    function withScene(fn) {
        if (activeScene) fn(activeScene);
    }

    if (TOUCH_DEVICE) document.body.classList.add('has-touch');

    function isInteractiveTarget(target) {
        if (!target || !(target instanceof Element)) return false;
        return Boolean(
            target === overlayBtn ||
            target === pauseBtn ||
            target.closest('.how-to-play') ||
            target.closest('.back-link') ||
            target.closest('.touch-controls') ||
            target.closest('.upgrade-panel') ||
            target.closest('#shamble-settings-panel') ||
            target.closest('#shamble-settings-btn')
        );
    }

    function resetInputs() {
        for (const k in keys) keys[k] = false;
        mouse.down = false;
        sticks.move.id = null; sticks.move.origin = null; sticks.move.pos = null;
        sticks.aim.id = null; sticks.aim.origin = null; sticks.aim.pos = null;
    }

    // ── Keyboard ──
    const GAME_KEYS = new Set([' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
    document.addEventListener('keydown', function (e) {
        const inPanel = e.target instanceof Element && e.target.closest('#shamble-settings-panel, .how-to-play');
        if (inPanel) return;
        if (GAME_KEYS.has(e.key)) e.preventDefault();
        keys[e.key] = true;
        if (e.repeat) return;
        const s = activeScene;
        if (!s) return;
        if (s.state === 'shop') {
            if (e.key === '1' || e.key === '2' || e.key === '3') {
                e.preventDefault();
                chooseUpgrade(parseInt(e.key, 10) - 1);
            }
            return;
        }
        if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
            s.togglePause();
            return;
        }
        if (s.state === 'playing') {
            if (e.key === 'q' || e.key === 'Q') s.switchWeapon(-1);
            else if (e.key === 'e' || e.key === 'E') s.switchWeapon(1);
            else if (e.key >= '1' && e.key <= '4') s.switchWeapon(0, parseInt(e.key, 10) - 1);
            return;
        }
        if (e.key === ' ' || e.key === 'Enter') s.start();
    });

    document.addEventListener('keyup', function (e) {
        keys[e.key] = false;
    });

    window.addEventListener('blur', function () {
        resetInputs();
        withScene((s) => s.pause());
    });

    // stage.js: a phone held upright covers the game with a "turn your phone" card,
    // so pause (the player taps to resume after turning back).
    window.addEventListener('landscape-guard', function (e) {
        if (e.detail && e.detail.blocked) {
            resetInputs();
            withScene((s) => s.pause());
        }
    });

    document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
            resetInputs();
            withScene((s) => s.pause());
        }
    });

    // ── Overlay / buttons ──
    overlay.addEventListener('click', function (e) {
        if (isInteractiveTarget(e.target)) return;
        withScene((s) => s.start());
    });

    overlayBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        withScene((s) => s.start());
    });

    if (pauseBtn) {
        pauseBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            playSound('click');
            withScene((s) => s.togglePause());
        });
    }

    if (weaponBtn) {
        weaponBtn.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            withScene((s) => { if (s.state === 'playing') s.switchWeapon(1); });
        });
    }

    function toBoard(clientX, clientY) {
        const canvas = stageEl.querySelector('canvas');
        const rect = (canvas || stageEl).getBoundingClientRect();
        return {
            x: ((clientX - rect.left) / Math.max(rect.width, 1)) * W,
            y: ((clientY - rect.top) / Math.max(rect.height, 1)) * H
        };
    }

    // ── Mouse: aim with the pointer, hold to fire, wheel to switch ──
    stageEl.addEventListener('mousemove', function (e) {
        const p = toBoard(e.clientX, e.clientY);
        mouse.x = p.x;
        mouse.y = p.y;
        mouse.inside = true;
        mouse.moved = true;
    });
    stageEl.addEventListener('mouseleave', function () { mouse.inside = false; });
    stageEl.addEventListener('mousedown', function (e) {
        if (e.button !== 0) return;
        const p = toBoard(e.clientX, e.clientY);
        mouse.x = p.x;
        mouse.y = p.y;
        mouse.moved = true;
        mouse.down = true;
    });
    window.addEventListener('mouseup', function () { mouse.down = false; });
    stageEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    stageEl.addEventListener('wheel', function (e) {
        if (!activeScene || activeScene.state !== 'playing') return;
        e.preventDefault();
        activeScene.switchWeapon(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });

    // ── Touch: twin floating sticks (left half moves, right half aims + fires) ──
    stageEl.addEventListener('touchstart', function (e) {
        if (!activeScene || activeScene.state !== 'playing') return;
        e.preventDefault();
        for (const t of Array.from(e.changedTouches)) {
            const p = toBoard(t.clientX, t.clientY);
            const st = p.x < W * 0.5 ? sticks.move : sticks.aim;
            if (st.id !== null) continue;
            st.id = t.identifier;
            st.origin = p;
            st.pos = p;
        }
    }, { passive: false });

    stageEl.addEventListener('touchmove', function (e) {
        if (sticks.move.id === null && sticks.aim.id === null) return;
        e.preventDefault();
        for (const t of Array.from(e.changedTouches)) {
            const p = toBoard(t.clientX, t.clientY);
            for (const st of [sticks.move, sticks.aim]) {
                if (t.identifier !== st.id) continue;
                st.pos = p;
                // Let the base follow a finger that drags far past the rim.
                const dx = p.x - st.origin.x;
                const dy = p.y - st.origin.y;
                const m = Math.hypot(dx, dy);
                if (m > STICK_R * 1.6) {
                    st.origin = { x: p.x - (dx / m) * STICK_R * 1.6, y: p.y - (dy / m) * STICK_R * 1.6 };
                }
            }
        }
    }, { passive: false });

    function endTouches(e) {
        for (const t of Array.from(e.changedTouches)) {
            for (const st of [sticks.move, sticks.aim]) {
                if (t.identifier === st.id) {
                    st.id = null;
                    st.origin = null;
                    st.pos = null;
                }
            }
        }
    }

    stageEl.addEventListener('touchend', endTouches, { passive: true });
    stageEl.addEventListener('touchcancel', endTouches, { passive: true });

    // Wait for the scene, then sync the pause button.
    const syncTimer = setInterval(function () {
        if (activeScene) { updatePauseBtn(); clearInterval(syncTimer); }
    }, 50);

    window.__shamblePhaserGame = game;
})();
