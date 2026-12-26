import Phaser from 'phaser';
import { crisp } from './crisp.js';
import { meta, hooks, BALLS, PADDLES } from './breakout-meta.js';

(() => {
    'use strict';

    const stageEl = document.getElementById('game-stage');
    const TOUCH_DEVICE = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    const SIMPLE_RENDER = TOUCH_DEVICE;
    const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const scoreEl = document.getElementById('score');
    const levelEl = document.getElementById('level');
    const livesEl = document.getElementById('lives');
    const overlay = document.getElementById('overlay');
    const overlayContent = overlay.querySelector('.overlay-content');
    const overlayMsg = document.getElementById('overlayMessage');
    const overlaySub = document.getElementById('overlaySubtext');
    const overlayBtn = document.getElementById('overlayBtn');
    const overlayReward = document.getElementById('overlayReward');

    // The design size. The field itself (W x H) is the whole window under the score
    // row, at the same scale, so it changes with the window's shape.
    const DESIGN_W = TOUCH_DEVICE ? 780 : 900;
    const DESIGN_H = TOUCH_DEVICE ? 520 : 600;
    let W = DESIGN_W;
    let H = DESIGN_H;
    let TOP = 0;          // canvas above the field, behind the score row
    let PADDLE_Y = H - 36;

    function measure() {
        const stage = window.hubStage;
        if (!stage) return;
        const insets = stage.insets();
        const vw = Math.max(1, document.documentElement.clientWidth);
        const vh = Math.max(1, window.innerHeight);
        const scale = Math.min(vw / DESIGN_W, (vh - insets.top) / DESIGN_H);
        W = Math.round(vw / scale);
        TOP = Math.round(insets.top / scale);
        H = Math.round(vh / scale) - TOP;
        // Keep the paddle above the touch buttons.
        PADDLE_Y = H - Math.max(36, insets.bottom / scale + 22);
    }

    const MAX_LIVES = 5;
    const LIVES_CAP = 7;

    const BASE_PADDLE_W = 100;
    const PADDLE_H = 14;
    const PADDLE_SPEED = 14;
    const BALL_R = 7;
    // Speeds are in board units per 60 Hz frame. They no longer depend on how big
    // the canvas is drawn, so a narrow window doesn't make the ball faster.
    const BASE_BALL_SPEED = TOUCH_DEVICE ? 4.1 : 4.5;
    const SPEED_INCREMENT = TOUCH_DEVICE ? 0.29 : 0.4;

    // Physics is scaled by real elapsed time (1 = one 60 Hz frame), so the game
    // runs at the same speed on 60, 90, 120 and 144 Hz screens.
    const FRAME_MS = 1000 / 60;
    const MAX_FRAME_MS = 50;
    // The ball never moves more than this per collision check, so it can't
    // skip through a brick or the paddle at high levels.
    const MAX_SUBSTEP = BALL_R * 0.5;

    const START_TEXT = TOUCH_DEVICE ? 'Tap to start' : 'Press SPACE or click to start';
    const LAUNCH_TEXT = TOUCH_DEVICE ? 'Tap to launch' : 'Press SPACE or click to launch';
    const RESUME_TEXT = TOUCH_DEVICE ? 'Tap to resume' : 'Press P, SPACE or click to resume';

    const BRICK_COLS = 10;
    const BRICK_H = 22;
    const BRICK_PAD = 4;
    const BRICK_TOP = 60;
    const BRICK_SIDE_PAD = 12;
    const BACKGROUND_TEXTURE_KEY = 'breakout-static-bg';
    const BEST_KEY = 'breakout:best';

    // Colours from the top row down; the higher rows are worth more.
    const ALL_ROW_COLORS = ['#f44336', '#ff9800', '#ffeb3b', '#4caf50', '#2196f3', '#9c27b0', '#00bcd4'];
    const ALL_ROW_SCORES = [70, 60, 50, 40, 30, 20, 10];

    // Level layouts, ten bricks wide. 1 = brick, 2 = tough brick (two hits), x = bomb brick
    // (blows up the bricks around it), . = gap. After the last layout they repeat, with more
    // tough bricks each time round.
    const PATTERNS = [
        ['1111111111', '1111111111', '1111111111', '1111111111', '1111111111'],
        ['2222222222', '1111111111', '11x1111x11', '1111111111', '1111111111'],
        ['....11....', '...1111...', '..112211..', '.11122111.', '1111xx1111', '.11111111.'],
        ['1111111111', '..........', '2222222222', '..........', '11x1111x11', '1111111111'],
        ['1212121212', '2121212121', '1212121212', '2121212121', '11111x1111'],
        ['2111111112', '2122222212', '2121xx1212', '2122222212', '2111111112']
    ];

    const POWERUPS = {
        wide:  { color: '#22d3ee', label: 'W', name: 'WIDE PADDLE', time: 12000 },
        multi: { color: '#f472b6', label: 'M', name: 'MULTI-BALL' },
        slow:  { color: '#60a5fa', label: 'S', name: 'SLOW BALL', time: 8000 },
        fire:  { color: '#fb923c', label: 'F', name: 'FIREBALL', time: 6000 },
        laser: { color: '#ef4444', label: 'L', name: 'LASERS', time: 10000 },
        life:  { color: '#4ade80', label: '+', name: 'EXTRA BALL' },
        coin:  { color: '#facc15', label: '$', name: '+15 COINS' }
    };
    const DROP_WEIGHTS = [['wide', 20], ['multi', 18], ['slow', 13], ['fire', 12], ['laser', 14], ['life', 5], ['coin', 18]];
    const TIMED = ['wide', 'slow', 'fire', 'laser'];

    const MAX_BALLS = 6;
    const MAX_TRAIL = TOUCH_DEVICE ? 3 : 6;
    const PARTICLE_SPAWN = TOUCH_DEVICE ? 3 : 6;
    const MAX_PARTICLES = TOUCH_DEVICE ? 70 : 160;

    const SPRINKLES = [
        { a: 0.2, r: 0.68, c: '#22d3ee' },
        { a: 1.0, r: 0.62, c: '#fbbf24' },
        { a: 2.1, r: 0.66, c: '#a78bfa' },
        { a: 3.0, r: 0.60, c: '#4ade80' },
        { a: 4.2, r: 0.64, c: '#f97316' },
        { a: 5.1, r: 0.60, c: '#38bdf8' }
    ];

    function hexToInt(hex) {
        return Phaser.Display.Color.HexStringToColor(hex).color;
    }

    const ROW_COLOR_INTS = ALL_ROW_COLORS.map(hexToInt);
    const WHITE = 0xffffff;
    const INK = 0x111111;
    const SPRINKLE_INTS = SPRINKLES.map((s) => ({ ...s, ci: hexToInt(s.c) }));
    const POWER_INTS = {};
    Object.keys(POWERUPS).forEach((k) => { POWER_INTS[k] = hexToInt(POWERUPS[k].color); });

    // Equipped donut and paddle looks, as Phaser colour numbers
    const lookCache = {};
    function ballLook() {
        const id = meta.skin('ball');
        if (!lookCache['b' + id]) {
            const b = BALLS[id] || BALLS.pink;
            lookCache['b' + id] = { base: hexToInt(b.base), glaze: hexToInt(b.glaze), hole: hexToInt(b.hole), stars: !!b.stars };
        }
        return lookCache['b' + id];
    }
    function paddleLook() {
        const id = meta.skin('paddle');
        if (!lookCache['p' + id]) {
            const p = PADDLES[id] || PADDLES.steel;
            lookCache['p' + id] = {
                fill: hexToInt(p.fill), hi: hexToInt(p.hi),
                stripe: p.stripe ? hexToInt(p.stripe) : null,
                glow: p.glow ? hexToInt(p.glow) : null
            };
        }
        return lookCache['p' + id];
    }

    const keys = Object.create(null);
    let pointerX = null;
    let touchActive = false;
    let activeTouchId = null;
    let activeScene = null;

    function clamp(v, lo, hi) {
        return Math.max(lo, Math.min(hi, v));
    }

    function getInputRect() {
        const canvas = stageEl.querySelector('canvas');
        return canvas ? canvas.getBoundingClientRect() : stageEl.getBoundingClientRect();
    }

    function toBoardX(clientX) {
        const rect = getInputRect();
        const width = Math.max(rect.width, 1);
        const localX = clamp(clientX - rect.left, 0, width);
        return (localX / width) * W;
    }

    function findTouchById(touchList, id) {
        for (let i = 0; i < touchList.length; i++) {
            if (touchList[i].identifier === id) return touchList[i];
        }
        return null;
    }

    function playSound(name, arg) {
        if (window.breakoutSound && window.breakoutSound.play) {
            window.breakoutSound.play(name, arg);
        }
    }

    function loadBest() {
        try { return parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (_) { return 0; }
    }

    function pickDrop() {
        let total = 0;
        DROP_WEIGHTS.forEach((d) => { total += d[1]; });
        let r = Math.random() * total;
        for (const d of DROP_WEIGHTS) {
            r -= d[1];
            if (r <= 0) return d[0];
        }
        return 'coin';
    }

    class BreakoutScene extends Phaser.Scene {
        constructor() {
            super('BreakoutScene');

            this.score = 0;
            this.lives = MAX_LIVES;
            this.startLives = MAX_LIVES;
            this.level = 1;
            this.ballSpeed = BASE_BALL_SPEED;

            this.paddle = null;
            this.balls = [];
            this.bricks = [];
            this.bricksRemaining = 0;
            this.caps = [];
            this.bolts = [];
            this.blasts = [];
            this.popups = [];
            this.effects = { wide: 0, slow: 0, fire: 0, laser: 0 };
            this.laserCd = 0;

            this.streak = 0;
            this.mult = 1;
            this.runCoins = 0;
            this.pendingCoins = 0;
            this.dropPity = 0;
            this.best = 0;
            this.levelCleared = false;

            this.launched = false;
            this.gameOver = false;
            this.paused = false;

            this.particles = [];
            this.graphics = null;
            this.backgroundImage = null;
            this.lastWallSfxAt = 0;
            this.clock = 0;
        }

        create() {
            activeScene = this;
            measure();
            this.applyField();
            this.createBackgroundLayer();
            this.graphics = this.add.graphics().setDepth(5);
            this.cameras.main.setBackgroundColor('#fff7e6');
            this.createHudTexts();
            this.best = loadBest();
            this.initGame();
            this.draw();
        }

        // Fit the canvas and camera to the measured field.
        applyField() {
            const k = this.renderK || 1;
            const size = this.scale.gameSize;
            if (size.width !== W * k || size.height !== (H + TOP) * k) this.scale.resize(W * k, (H + TOP) * k);
            this.scale.refresh();
            this.cameras.main.setScroll(0, -TOP);
        }

        // The window changed shape: move everything to the same place in the new field.
        relayout() {
            const oldW = W;
            const oldH = H;
            const oldTop = TOP;
            const oldPaddleY = PADDLE_Y;
            measure();
            this.applyField();
            if (W === oldW && H === oldH && TOP === oldTop && PADDLE_Y === oldPaddleY) return;

            const sx = W / oldW;
            const sy = H / oldH;
            const move = (o) => { o.x *= sx; o.y *= sy; };
            this.balls.forEach((b) => { move(b); b.trail = []; });
            this.caps.forEach((cap) => { move(cap); if (cap.txt) cap.txt.setPosition(cap.x, cap.y); });
            [this.bolts, this.blasts, this.particles].forEach((list) => list.forEach(move));
            this.popups.forEach((p) => { p.txt.x *= sx; p.txt.y *= sy; });
            const bw = this.brickW();
            this.bricks.forEach((br) => { br.x = BRICK_SIDE_PAD + br.col * (bw + BRICK_PAD); br.w = bw; });
            const p = this.paddle;
            p.x = clamp((p.x + p.w / 2) * sx - p.w / 2, 0, W - p.w);
            p.y = PADDLE_Y;
            if (!this.launched && this.balls[0]) {
                this.balls[0].x = p.x + p.w / 2;
                this.balls[0].y = p.y - BALL_R;
            }
            this.backgroundImage.destroy();
            this.createBackgroundLayer();
            this.draw();
        }

        createBackgroundLayer() {
            if (this.textures.exists(BACKGROUND_TEXTURE_KEY)) {
                this.textures.remove(BACKGROUND_TEXTURE_KEY);
            }

            const full = H + TOP;
            const tex = this.textures.createCanvas(BACKGROUND_TEXTURE_KEY, W, full);
            const c = tex.context;

            c.fillStyle = '#fff7e6';
            c.fillRect(0, 0, W, full);

            c.fillStyle = 'rgba(17,17,17,0.12)';
            for (let x = 4; x < W; x += 16) {
                for (let y = 4; y < full; y += 16) {
                    c.beginPath();
                    c.arc(x, y, 2, 0, Math.PI * 2);
                    c.fill();
                }
            }

            const glow = c.createRadialGradient(W * 0.22, H * 0.18, 20, W * 0.22, H * 0.18, 180);
            glow.addColorStop(0, 'rgba(34,211,238,0.18)');
            glow.addColorStop(1, 'rgba(34,211,238,0)');
            c.fillStyle = glow;
            c.beginPath();
            c.arc(W * 0.22, H * 0.18, 180, 0, Math.PI * 2);
            c.fill();

            tex.refresh();

            this.backgroundImage = this.add.image(0, -TOP, BACKGROUND_TEXTURE_KEY).setOrigin(0, 0);
            this.backgroundImage.setDepth(0);
        }

        // Text objects for the coin counter, the streak badge and the power-up timers
        createHudTexts() {
            const base = { fontFamily: "'Bangers', 'Impact', 'Inter', sans-serif", fontSize: '17px', color: '#111111' };
            this.coinTxt = this.add.text(38, 13, '0', base).setDepth(20);
            this.multTxt = this.add.text(0, 13, '', { ...base, color: '#ffffff', stroke: '#111111', strokeThickness: 4 }).setDepth(20).setVisible(false);
            this.fxTxt = {};
            TIMED.forEach((k) => {
                this.fxTxt[k] = this.add.text(0, 0, POWERUPS[k].label, { ...base, fontSize: '14px', color: '#111111' })
                    .setDepth(20).setOrigin(0.5).setVisible(false);
            });
            this.lastCoinShown = -1;
            this.lastMultShown = 0;
        }

        brickW() {
            return (W - BRICK_SIDE_PAD * 2 - (BRICK_COLS - 1) * BRICK_PAD) / BRICK_COLS;
        }

        initPaddle() {
            this.basePadW = BASE_PADDLE_W + (meta.has('widepad') ? 18 : 0);
            this.paddle = {
                x: W / 2 - this.basePadW / 2,
                y: PADDLE_Y,
                w: this.basePadW,
                h: PADDLE_H,
                squash: 0
            };
        }

        newBall(x, y) {
            return { x, y, dx: 0, dy: 0, r: BALL_R, trail: [] };
        }

        resetBalls() {
            this.launched = false;
            this.balls = [this.newBall(this.paddle.x + this.paddle.w / 2, this.paddle.y - BALL_R)];
        }

        buildBricks() {
            this.bricks = [];
            this.bricksRemaining = 0;
            const pat = PATTERNS[(this.level - 1) % PATTERNS.length];
            const cycle = Math.floor((this.level - 1) / PATTERNS.length);
            const bw = this.brickW();

            for (let r = 0; r < pat.length; r++) {
                for (let c = 0; c < BRICK_COLS; c++) {
                    const ch = pat[r][c];
                    if (!ch || ch === '.') continue;

                    let type = 'normal';
                    let hp = 1;
                    if (ch === '2') { type = 'tough'; hp = 2; }
                    else if (ch === 'x') { type = 'bomb'; }
                    else if (cycle > 0 && Math.random() < Math.min(0.5, cycle * 0.18)) { type = 'tough'; hp = 2; }

                    const ci = Math.min(r, ALL_ROW_COLORS.length - 1);
                    this.bricks.push({
                        col: c,
                        x: BRICK_SIDE_PAD + c * (bw + BRICK_PAD),
                        y: BRICK_TOP + r * (BRICK_H + BRICK_PAD),
                        w: bw,
                        h: BRICK_H,
                        color: ROW_COLOR_INTS[ci],
                        score: type === 'bomb' ? 50 : ALL_ROW_SCORES[ci] * (type === 'tough' ? 2 : 1),
                        type,
                        hp,
                        alive: true,
                        flash: 0,
                        // bricks drop in one after another at the start of a level
                        appear: -(r * 70 + c * 18)
                    });
                    this.bricksRemaining++;
                }
            }
        }

        initGame() {
            this.score = 0;
            this.startLives = MAX_LIVES + (meta.has('life') ? 1 : 0);
            this.lives = this.startLives;
            this.level = 1;
            this.ballSpeed = BASE_BALL_SPEED;
            this.gameOver = false;
            this.paused = false;
            this.clearTransient();
            this.runCoins = 0;
            this.pendingCoins = 0;
            this.dropPity = 0;
            this.levelCleared = false;
            this.best = loadBest();
            meta.startRun();

            this.initPaddle();
            this.resetBalls();
            this.buildBricks();
            this.updateHUD();
            this.showOverlay(START_TEXT, this.best > 0 ? 'Best: ' + this.best : '', { meta: true });
            overlayBtn.style.display = 'none';
        }

        // Things that don't survive losing a ball or starting over
        clearTransient() {
            this.particles = [];
            this.caps.forEach((c) => c.txt && c.txt.destroy());
            this.caps = [];
            this.bolts = [];
            this.blasts = [];
            this.popups.forEach((p) => p.txt.destroy());
            this.popups = [];
            this.effects = { wide: 0, slow: 0, fire: 0, laser: 0 };
            this.laserCd = 0;
            this.streak = 0;
            this.mult = 1;
        }

        nextLevel() {
            this.level++;
            meta.add('levels', 1);
            meta.set('level', this.level);
            this.earn(10 * (this.level - 1));
            this.flushCoins();
            this.lives = Math.max(this.lives, this.startLives);
            this.ballSpeed = BASE_BALL_SPEED + SPEED_INCREMENT * (this.level - 1);
            this.clearTransient();
            this.buildBricks();
            this.resetBalls();
            this.updateHUD();
            this.showOverlay('Level ' + this.level, LAUNCH_TEXT);
            overlayBtn.style.display = 'none';
            playSound('level-up');
            this.shake(220, 0.006);
        }

        updateHUD() {
            scoreEl.textContent = String(this.score);
            if (window.HubScores) window.HubScores.report('breakout', this.score);
            levelEl.textContent = String(this.level);
            let hearts = '';
            for (let i = 0; i < this.lives; i++) hearts += '♥';
            livesEl.textContent = hearts;
        }

        showOverlay(msg, sub, opts) {
            overlay.classList.remove('hidden');
            overlayMsg.textContent = msg;
            overlaySub.textContent = sub || '';
            const o = opts || {};
            overlayContent.classList.toggle('with-meta', !!o.meta);
            overlayReward.textContent = o.reward || '';
            overlayReward.style.display = o.reward ? '' : 'none';
        }

        hideOverlay() {
            overlay.classList.add('hidden');
        }

        shake(ms, amount) {
            if (REDUCED_MOTION) return;
            this.cameras.main.shake(ms, amount);
        }

        // ----- coins -----
        earn(n) {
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

        launchBall() {
            if (this.paused) {
                this.resume();
                return;
            }
            if (this.gameOver || this.launched) return;

            this.launched = true;
            this.hideOverlay();

            const ball = this.balls[0];
            const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.6;
            ball.dx = Math.cos(angle) * this.ballSpeed;
            ball.dy = Math.sin(angle) * this.ballSpeed;

            playSound('launch');
        }

        pause() {
            if (this.paused || this.gameOver || !this.launched) return;
            this.paused = true;
            this.flushCoins();
            clearKeys();
            this.showOverlay('Paused', RESUME_TEXT, { meta: true });
            overlayBtn.style.display = 'none';
        }

        resume() {
            if (!this.paused) return;
            this.paused = false;
            this.hideOverlay();
        }

        togglePause() {
            if (this.paused) this.resume();
            else this.pause();
        }

        playWallSfx() {
            const now = this.time.now;
            const gap = TOUCH_DEVICE ? 90 : 45;
            if (now - this.lastWallSfxAt < gap) return;
            this.lastWallSfxAt = now;
            playSound('wall');
        }

        // ----- particles and popups -----
        spawnParticles(x, y, colorInt) {
            for (let i = 0; i < PARTICLE_SPAWN; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = 1 + Math.random() * 3;
                this.particles.push({
                    x, y,
                    dx: Math.cos(angle) * speed,
                    dy: Math.sin(angle) * speed,
                    life: 1,
                    decay: 0.02 + Math.random() * 0.03,
                    size: 2 + Math.random() * 3,
                    color: colorInt,
                    shard: false
                });
            }
            this.capParticles();
        }

        // Rotating chips of brick
        spawnShards(x, y, colorInt, n) {
            const count = SIMPLE_RENDER ? Math.ceil(n * 0.6) : n;
            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = 1.2 + Math.random() * 3.2;
                this.particles.push({
                    x: x + (Math.random() - 0.5) * 14,
                    y: y + (Math.random() - 0.5) * 6,
                    dx: Math.cos(angle) * speed,
                    dy: Math.sin(angle) * speed - 1.2,
                    life: 1,
                    decay: 0.014 + Math.random() * 0.016,
                    size: 3 + Math.random() * 3.5,
                    color: colorInt,
                    shard: true,
                    rot: Math.random() * 6,
                    vr: (Math.random() - 0.5) * 0.4
                });
            }
            this.capParticles();
        }

        capParticles() {
            if (this.particles.length > MAX_PARTICLES) {
                this.particles.splice(0, this.particles.length - MAX_PARTICLES);
            }
        }

        updateParticles(dt) {
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.x += p.dx * dt;
                p.y += p.dy * dt;
                if (p.shard) {
                    p.dy += 0.1 * dt;
                    p.rot += p.vr * dt;
                }
                p.life -= p.decay * (SIMPLE_RENDER ? 1.35 : 1) * dt;
                if (p.life <= 0) this.particles.splice(i, 1);
            }
        }

        popup(text, x, y, color, size) {
            if (this.popups.length >= 7) {
                const old = this.popups.shift();
                old.txt.destroy();
            }
            const txt = this.add.text(x, y, text, {
                fontFamily: "'Bangers', 'Impact', 'Inter', sans-serif",
                fontSize: (size || 18) + 'px',
                color: color || '#ffffff',
                stroke: '#111111',
                strokeThickness: 4
            }).setOrigin(0.5).setDepth(25);
            this.popups.push({ txt, life: 1, vy: -0.9 });
        }

        updatePopups(dt) {
            for (let i = this.popups.length - 1; i >= 0; i--) {
                const p = this.popups[i];
                p.txt.y += p.vy * dt;
                p.life -= 0.022 * dt;
                p.txt.setAlpha(clamp(p.life * 1.6, 0, 1));
                if (p.life <= 0) {
                    p.txt.destroy();
                    this.popups.splice(i, 1);
                }
            }
        }

        updateTrails(dt) {
            for (const b of this.balls) {
                b.trailClock = (b.trailClock || 0) + dt;
                if (b.trailClock < 1) continue;
                b.trailClock %= 1;
                b.trail.push({ x: b.x, y: b.y });
                if (b.trail.length > MAX_TRAIL) b.trail.shift();
            }
        }

        ballRect(ball, rx, ry, rw, rh) {
            const cx = clamp(ball.x, rx, rx + rw);
            const cy = clamp(ball.y, ry, ry + rh);
            const distX = ball.x - cx;
            const distY = ball.y - cy;
            return (distX * distX + distY * distY) < (ball.r * ball.r);
        }

        movePaddle(dt = 1) {
            const p = this.paddle;
            if (pointerX !== null) {
                p.x = clamp(pointerX - p.w / 2, 0, W - p.w);
            } else {
                if (keys.ArrowLeft || keys.a || keys.A) p.x -= PADDLE_SPEED * dt;
                if (keys.ArrowRight || keys.d || keys.D) p.x += PADDLE_SPEED * dt;
                p.x = clamp(p.x, 0, W - p.w);
            }
        }

        // The paddle grows and shrinks smoothly around its middle, and squashes when hit.
        animatePaddle(dt) {
            const p = this.paddle;
            const target = this.basePadW * (this.effects.wide > 0 ? 1.5 : 1);
            if (Math.abs(target - p.w) > 0.3) {
                const cx = p.x + p.w / 2;
                p.w += (target - p.w) * Math.min(1, 0.18 * dt);
                p.x = clamp(cx - p.w / 2, 0, W - p.w);
            } else {
                p.w = target;
            }
            if (p.squash > 0) p.squash = Math.max(0, p.squash - 0.07 * dt);
        }

        // ----- life and level flow -----
        loseLife() {
            this.lives--;
            this.flushCoins();
            this.updateHUD();
            this.clearTransient();
            this.shake(260, 0.008);

            if (this.lives <= 0) {
                this.gameOver = true;
                this.launched = false;
                this.balls = [];
                const isBest = this.score > this.best;
                if (isBest) {
                    this.best = this.score;
                    try { localStorage.setItem(BEST_KEY, String(this.best)); } catch (_) { /* private mode */ }
                }
                meta.endRun(0);
                this.showOverlay('Game Over', 'Score: ' + this.score + (isBest ? '  NEW BEST!' : this.best > 0 ? '  Best: ' + this.best : ''), {
                    meta: true,
                    reward: '+' + this.runCoins + ' COINS'
                });
                overlayBtn.style.display = 'inline-block';
                playSound('game-over');
            } else {
                this.resetBalls();
                this.showOverlay('Ball lost!', LAUNCH_TEXT);
                overlayBtn.style.display = 'none';
                playSound('life-lost');
            }
        }

        handlePaddleCollision(ball) {
            const p = this.paddle;
            if (!(ball.dy > 0 && this.ballRect(ball, p.x, p.y, p.w, p.h))) return;

            const hitPos = (ball.x - (p.x + p.w / 2)) / (p.w / 2);
            const angle = clamp(hitPos, -1, 1) * (Math.PI / 3);
            const currentSpeed = Math.hypot(ball.dx, ball.dy);
            ball.dx = Math.sin(angle) * currentSpeed;
            ball.dy = -Math.cos(angle) * currentSpeed;
            ball.y = p.y - ball.r;
            p.squash = 1;
            this.streak = 0;
            this.mult = 1;
            playSound('paddle');
        }

        // ----- bricks -----
        updateMult() {
            const m = Math.min(4, 1 + Math.floor(this.streak / 5));
            if (m > this.mult) {
                const b = this.balls[0];
                this.popup('x' + m + ' STREAK!', b ? b.x : W / 2, b ? b.y - 18 : H / 2, '#ffe600', 22);
            }
            this.mult = m;
        }

        // Returns true if the brick was destroyed. opts: fire, laser, explosion.
        damageBrick(b, opts) {
            if (!b.alive) return false;
            b.hp -= opts.fire ? b.hp : 1;
            const cx = b.x + b.w / 2;
            const cy = b.y + b.h / 2;

            if (b.hp > 0) {
                b.flash = 1;
                this.spawnShards(cx, cy, b.color, 3);
                playSound('tough');
                return false;
            }

            b.alive = false;
            b.flash = 0;
            this.bricksRemaining--;
            this.streak++;
            this.updateMult();

            const pts = b.score * this.mult;
            this.score += pts;
            this.earn(b.type === 'tough' ? 2 : b.type === 'bomb' ? 3 : 1);
            meta.add('bricks', 1);
            if (b.type === 'tough') meta.add('tough', 1);
            if (opts.laser) meta.add('laserBricks', 1);
            meta.set('score', this.score);
            meta.set('streak', this.streak);

            this.spawnShards(cx, cy, b.color, 9);
            this.spawnParticles(cx, cy, b.color);
            this.popup('+' + pts, cx, cy, '#ffffff', 15);

            if (b.type === 'bomb') this.explode(b);
            else playSound('brick', this.streak);

            this.maybeDrop(cx, cy);
            this.updateHUD();
            if (this.bricksRemaining <= 0) this.levelCleared = true;
            return true;
        }

        // A bomb brick takes out the bricks around it.
        explode(b) {
            const cx = b.x + b.w / 2;
            const cy = b.y + b.h / 2;
            meta.add('blasts', 1);
            playSound('explode');
            this.shake(200, 0.007);
            this.blasts.push({ x: cx, y: cy, life: 1 });
            this.popup('BOOM!', cx, cy - 14, '#ff9800', 22);
            for (let i = 0; i < 14; i++) {
                const a = Math.random() * Math.PI * 2;
                const sp = 2 + Math.random() * 4;
                this.particles.push({
                    x: cx, y: cy, dx: Math.cos(a) * sp, dy: Math.sin(a) * sp,
                    life: 1, decay: 0.03 + Math.random() * 0.03, size: 3 + Math.random() * 4,
                    color: i % 2 ? 0xffb300 : 0xff5722, shard: false
                });
            }
            this.capParticles();
            const reachX = (b.w + BRICK_PAD) * 1.05;
            const reachY = (b.h + BRICK_PAD) * 1.1;
            for (const n of this.bricks) {
                if (!n.alive || n === b) continue;
                if (Math.abs(n.x + n.w / 2 - cx) <= reachX && Math.abs(n.y + n.h / 2 - cy) <= reachY) {
                    this.damageBrick(n, { explosion: true });
                }
            }
        }

        // prevX/prevY is where the ball was before this substep. That spot
        // overlapped no live brick, so on a hit the ball goes back there (no
        // sinking into the row and bouncing twice) and it tells us which face
        // of the brick was hit.
        handleBrickCollisions(ball, prevX, prevY) {
            const fire = this.effects.fire > 0;
            let hit = false;
            let flipX = false;
            let flipY = false;

            for (const brick of this.bricks) {
                if (!brick.alive) continue;
                if (!this.ballRect(ball, brick.x, brick.y, brick.w, brick.h)) continue;

                hit = true;
                this.damageBrick(brick, { fire });
                if (fire) continue;

                const outsideX = prevX < brick.x || prevX > brick.x + brick.w;
                const outsideY = prevY < brick.y || prevY > brick.y + brick.h;

                if (outsideY && !outsideX) {
                    flipY = true;
                } else if (outsideX && !outsideY) {
                    flipX = true;
                } else {
                    // Corner: the face that was crossed last is the one hit.
                    const gapX = ball.dx > 0 ? brick.x - prevX : prevX - (brick.x + brick.w);
                    const gapY = ball.dy > 0 ? brick.y - prevY : prevY - (brick.y + brick.h);
                    const tx = ball.dx !== 0 ? gapX / Math.abs(ball.dx) : -Infinity;
                    const ty = ball.dy !== 0 ? gapY / Math.abs(ball.dy) : -Infinity;
                    if (tx > ty) flipX = true;
                    else flipY = true;
                }
            }

            if (!hit || fire) return;

            ball.x = prevX;
            ball.y = prevY;
            if (flipX) ball.dx = -ball.dx;
            if (flipY) ball.dy = -ball.dy;
        }

        // Moves one ball by `f` 60 Hz frames. Returns true if it fell off the bottom.
        stepBall(ball, f) {
            const prevX = ball.x;
            const prevY = ball.y;

            ball.x += ball.dx * f;
            ball.y += ball.dy * f;

            if (ball.x - ball.r <= 0) {
                ball.x = ball.r;
                ball.dx = Math.abs(ball.dx);
                this.playWallSfx();
            }
            if (ball.x + ball.r >= W) {
                ball.x = W - ball.r;
                ball.dx = -Math.abs(ball.dx);
                this.playWallSfx();
            }
            if (ball.y - ball.r <= 0) {
                ball.y = ball.r;
                ball.dy = Math.abs(ball.dy);
                this.playWallSfx();
            }

            this.handlePaddleCollision(ball);
            this.handleBrickCollisions(ball, prevX, prevY);

            return ball.y - ball.r > H;
        }

        // Keeps every ball at the level's speed (slower while Slow Ball is on) and
        // makes sure it never drifts flat across the board.
        steerBalls(dt) {
            const target = this.ballSpeed * (this.effects.slow > 0 ? 0.72 : 1);
            for (const b of this.balls) {
                const sp = Math.hypot(b.dx, b.dy);
                if (sp < 0.01) continue;
                if (Math.abs(sp - target) > 0.02) {
                    const k = (sp + (target - sp) * Math.min(1, 0.12 * dt)) / sp;
                    b.dx *= k;
                    b.dy *= k;
                }
                const s2 = Math.hypot(b.dx, b.dy);
                if (Math.abs(b.dy) < s2 * 0.25) {
                    const sign = b.dy < 0 ? -1 : 1;
                    b.dy = sign * s2 * 0.25;
                    b.dx = Math.sign(b.dx || 1) * Math.sqrt(s2 * s2 - b.dy * b.dy);
                }
            }
        }

        // ----- power-ups -----
        maybeDrop(x, y) {
            if (this.caps.length >= 3) return;
            this.dropPity++;
            const chance = 0.1 * (meta.has('lucky') ? 1.6 : 1);
            if (Math.random() >= chance && this.dropPity < 14) return;
            this.dropPity = 0;
            let type = pickDrop();
            if (type === 'life' && this.lives >= LIVES_CAP) type = 'coin';
            const def = POWERUPS[type];
            const txt = this.add.text(x, y, def.label, {
                fontFamily: "'Inter', Arial, sans-serif", fontSize: '13px', fontStyle: 'bold', color: '#111111'
            }).setOrigin(0.5).setDepth(15);
            this.caps.push({ x, y, type, vy: 2.1, w: 38, h: 18, txt, t: 0 });
            playSound('capsule');
        }

        updateCaps(dt) {
            const p = this.paddle;
            for (let i = this.caps.length - 1; i >= 0; i--) {
                const c = this.caps[i];
                c.t += dt;
                c.y += c.vy * dt;
                if (meta.has('magnet') && c.y > p.y - 190) {
                    const pull = clamp((p.x + p.w / 2 - c.x) * 0.05, -3, 3);
                    c.x = clamp(c.x + pull * dt, c.w / 2, W - c.w / 2);
                }
                c.txt.setPosition(c.x, c.y + 1);
                const caught = c.y + c.h / 2 >= p.y && c.y - c.h / 2 <= p.y + p.h &&
                    c.x + c.w / 2 >= p.x && c.x - c.w / 2 <= p.x + p.w;
                if (caught) {
                    this.collect(c);
                    c.txt.destroy();
                    this.caps.splice(i, 1);
                } else if (c.y - c.h > H) {
                    c.txt.destroy();
                    this.caps.splice(i, 1);
                }
            }
        }

        collect(c) {
            const def = POWERUPS[c.type];
            meta.add('powerups', 1);
            playSound('power');
            this.popup(def.name, clamp(c.x, 60, W - 60), this.paddle.y - 26, def.color, 17);
            this.spawnParticles(c.x, c.y, POWER_INTS[c.type]);
            switch (c.type) {
                case 'wide':
                case 'slow':
                case 'fire':
                case 'laser':
                    this.effects[c.type] = def.time;
                    if (c.type === 'laser') this.laserCd = 0;
                    break;
                case 'multi':
                    this.splitBalls();
                    break;
                case 'life':
                    this.lives = Math.min(LIVES_CAP, this.lives + 1);
                    this.updateHUD();
                    playSound('life');
                    break;
                case 'coin':
                    this.earn(15);
                    playSound('coin');
                    break;
            }
        }

        splitBalls() {
            playSound('multi');
            const src = this.balls.slice();
            for (const b of src) {
                if (this.balls.length >= MAX_BALLS) break;
                const sp = Math.hypot(b.dx, b.dy) || this.ballSpeed;
                const base = Math.atan2(b.dy, b.dx);
                for (const off of [-0.5, 0.5]) {
                    if (this.balls.length >= MAX_BALLS) break;
                    const nb = this.newBall(b.x, b.y);
                    nb.dx = Math.cos(base + off) * sp;
                    nb.dy = Math.sin(base + off) * sp;
                    if (nb.dy > -0.5) nb.dy = -Math.abs(nb.dy) - 0.5;
                    this.balls.push(nb);
                }
            }
        }

        updateEffects(ms) {
            for (const k of TIMED) {
                if (this.effects[k] > 0) this.effects[k] = Math.max(0, this.effects[k] - ms);
            }
            if (this.effects.laser > 0) {
                this.laserCd -= ms;
                if (this.laserCd <= 0) {
                    this.laserCd = 380;
                    const p = this.paddle;
                    this.bolts.push({ x: p.x + 9, y: p.y - 4 }, { x: p.x + p.w - 9, y: p.y - 4 });
                    playSound('laser');
                }
            }
        }

        updateBolts(dt) {
            for (let i = this.bolts.length - 1; i >= 0; i--) {
                const b = this.bolts[i];
                b.y -= 9 * dt;
                let used = b.y < -12;
                if (!used) {
                    for (const br of this.bricks) {
                        if (!br.alive) continue;
                        if (b.x >= br.x && b.x <= br.x + br.w && b.y <= br.y + br.h && b.y + 12 >= br.y) {
                            this.damageBrick(br, { laser: true });
                            this.spawnParticles(b.x, br.y + br.h, 0xff5252);
                            used = true;
                            break;
                        }
                    }
                }
                if (used) this.bolts.splice(i, 1);
            }
        }

        // dt = time since the last frame, in 60 Hz frames (0.5 on a 120 Hz screen).
        updateGameState(dt) {
            const ms = dt * FRAME_MS;
            this.clock += ms;
            this.updateParticles(dt);
            this.updatePopups(dt);
            for (const br of this.bricks) {
                if (br.appear < 0 || br.appear < 260) br.appear += ms;
                if (br.flash > 0) br.flash = Math.max(0, br.flash - 0.08 * dt);
            }
            for (let i = this.blasts.length - 1; i >= 0; i--) {
                this.blasts[i].life -= 0.05 * dt;
                if (this.blasts[i].life <= 0) this.blasts.splice(i, 1);
            }
            if (this.gameOver || this.paused) return;

            this.movePaddle(dt);
            this.animatePaddle(dt);

            if (!this.launched) {
                const b = this.balls[0];
                if (b) {
                    b.x = this.paddle.x + this.paddle.w / 2;
                    b.y = this.paddle.y - b.r;
                }
                return;
            }

            this.updateEffects(ms);
            this.updateCaps(dt);
            this.updateBolts(dt);
            this.steerBalls(dt);

            for (let bi = this.balls.length - 1; bi >= 0; bi--) {
                const ball = this.balls[bi];
                const speed = Math.hypot(ball.dx, ball.dy);
                const steps = Math.max(1, Math.ceil((speed * dt) / MAX_SUBSTEP));
                const f = dt / steps;
                let lost = false;
                for (let i = 0; i < steps; i++) {
                    if (this.stepBall(ball, f)) { lost = true; break; }
                }
                if (lost) this.balls.splice(bi, 1);
            }

            if (this.levelCleared) {
                this.levelCleared = false;
                this.nextLevel();
                return;
            }
            if (this.balls.length === 0) {
                this.loseLife();
                return;
            }
            this.updateTrails(dt);
        }

        // ----- drawing -----
        drawBricks(g) {
            const simple = SIMPLE_RENDER;
            for (const brick of this.bricks) {
                if (!brick.alive) continue;
                let s = 1;
                if (brick.appear < 260) {
                    if (brick.appear <= 0) continue;
                    const t = brick.appear / 260;
                    s = 1 - Math.pow(1 - t, 3);
                }
                const w = brick.w * s;
                const h = brick.h * s;
                const x = brick.x + (brick.w - w) / 2;
                const y = brick.y + (brick.h - h) / 2;

                if (simple) {
                    g.fillStyle(INK, 0.18);
                    g.fillRect(x + 2, y + 2, w, h);
                    g.fillStyle(brick.color, 1);
                    g.fillRect(x, y, w, h);
                    g.fillStyle(WHITE, 0.12);
                    g.fillRect(x, y, w, Math.max(4, h * 0.38));
                } else {
                    g.fillStyle(brick.color, 1);
                    g.fillRoundedRect(x, y, w, h, 3);
                    g.fillStyle(WHITE, 0.15);
                    g.fillRoundedRect(x, y, w, h / 2, 3);
                }

                if (brick.type === 'tough') {
                    // steel plating: a grey frame, rivets and, once hit, a crack
                    g.lineStyle(4, 0x4b5563, 1);
                    g.strokeRect(x + 2, y + 2, w - 4, h - 4);
                    g.fillStyle(0xe5e7eb, 1);
                    g.fillCircle(x + 6, y + h / 2, 1.8 * s);
                    g.fillCircle(x + w - 6, y + h / 2, 1.8 * s);
                    if (brick.hp < 2) {
                        g.lineStyle(2, INK, 0.9);
                        g.beginPath();
                        g.moveTo(x + w * 0.42, y + 3);
                        g.lineTo(x + w * 0.5, y + h * 0.45);
                        g.lineTo(x + w * 0.4, y + h * 0.6);
                        g.lineTo(x + w * 0.52, y + h - 3);
                        g.strokePath();
                    }
                } else if (brick.type === 'bomb') {
                    // a spark in the middle
                    const cx = x + w / 2;
                    const cy = y + h / 2;
                    const pulse = 1 + Math.sin(this.clock / 130) * 0.15;
                    g.fillStyle(0x1f2937, 1);
                    g.fillCircle(cx, cy, 7 * s * pulse);
                    g.fillStyle(0xfbbf24, 1);
                    g.fillCircle(cx, cy, 3.2 * s * pulse);
                    g.lineStyle(2, 0xfbbf24, 1);
                    g.lineBetween(cx - 11 * s, cy, cx - 8 * s, cy);
                    g.lineBetween(cx + 8 * s, cy, cx + 11 * s, cy);
                }

                if (brick.flash > 0) {
                    g.fillStyle(WHITE, 0.7 * brick.flash);
                    g.fillRect(x, y, w, h);
                }

                g.lineStyle(simple ? 1.5 : 2, INK, 1);
                if (simple) g.strokeRect(x, y, w, h);
                else g.strokeRoundedRect(x, y, w, h, 3);
            }
        }

        drawTrail(g) {
            const fire = this.effects.fire > 0;
            for (const ball of this.balls) {
                if (SIMPLE_RENDER) {
                    if (!ball.trail.length) continue;
                    const t = ball.trail[ball.trail.length - 1];
                    g.fillStyle(fire ? 0xfb923c : WHITE, fire ? 0.4 : 0.16);
                    g.fillCircle(t.x, t.y, BALL_R * 0.65);
                    continue;
                }
                for (let i = 0; i < ball.trail.length; i++) {
                    const t = ball.trail[i];
                    const k = i / ball.trail.length;
                    g.fillStyle(fire ? (i % 2 ? 0xfbbf24 : 0xf97316) : WHITE, fire ? 0.2 + k * 0.4 : k * 0.3);
                    g.fillCircle(t.x, t.y, BALL_R * k * (fire ? 1.1 : 0.7));
                }
            }
        }

        drawDonut(g, ball) {
            const look = ballLook();
            const bx = ball.x;
            const by = ball.y;
            const r = ball.r;

            if (this.effects.fire > 0) {
                const f = 1 + Math.sin(this.clock / 60) * 0.12;
                g.fillStyle(0xf97316, 0.35);
                g.fillCircle(bx, by, r * 2.1 * f);
                g.fillStyle(0xfbbf24, 0.4);
                g.fillCircle(bx, by, r * 1.5 * f);
            }

            if (SIMPLE_RENDER) {
                g.fillStyle(look.base, 1);
                g.fillCircle(bx, by, r);
                g.fillStyle(look.glaze, 1);
                g.fillCircle(bx, by, r * 0.9);
                g.fillStyle(look.hole, 1);
                g.fillCircle(bx, by, r * 0.34);
                g.lineStyle(2, INK, 1);
                g.strokeCircle(bx, by, r);
                g.lineStyle(1.2, INK, 1);
                g.strokeCircle(bx, by, r * 0.34);
                g.fillStyle(WHITE, 0.45);
                g.fillCircle(bx - r * 0.22, by - r * 0.24, r * 0.18);
                for (let i = 0; i < SPRINKLE_INTS.length; i += 2) {
                    const s = SPRINKLE_INTS[i];
                    const x = bx + Math.cos(s.a) * r * s.r;
                    const y = by + Math.sin(s.a) * r * s.r;
                    const dx = Math.cos(s.a + 0.7) * 2.2;
                    const dy = Math.sin(s.a + 0.7) * 2.2;
                    g.lineStyle(1.8, look.stars ? WHITE : s.ci, 1);
                    g.lineBetween(x - dx, y - dy, x + dx, y + dy);
                }
                return;
            }

            const wobble = Math.sin(this.clock / 140) * 0.08;
            const scaleX = 1 + wobble;
            const scaleY = 1 - wobble;

            g.fillStyle(look.base, 1);
            g.fillEllipse(bx, by, r * 2 * scaleX, r * 2 * scaleY);
            g.fillStyle(look.glaze, 1);
            g.fillEllipse(bx, by, r * 1.84 * scaleX, r * 1.84 * scaleY);
            g.lineStyle(2, INK, 1);
            g.strokeCircle(bx, by, r * 0.98);
            g.fillStyle(look.hole, 1);
            g.fillCircle(bx, by, r * 0.38);
            g.lineStyle(1.5, INK, 1);
            g.strokeCircle(bx, by, r * 0.38);
            g.fillStyle(WHITE, 0.65);
            g.fillCircle(bx - r * 0.24, by - r * 0.28, r * 0.22);

            for (const s of SPRINKLE_INTS) {
                const x = bx + Math.cos(s.a) * r * s.r;
                const y = by + Math.sin(s.a) * r * s.r;
                const dx = Math.cos(s.a + 0.7) * 4;
                const dy = Math.sin(s.a + 0.7) * 4;
                g.lineStyle(2, look.stars ? WHITE : s.ci, 1);
                g.lineBetween(x - dx, y - dy, x + dx, y + dy);
            }
        }

        drawPaddle(g) {
            const p = this.paddle;
            const look = paddleLook();
            const sq = p.squash;
            const h = p.h * (1 - 0.3 * sq);
            const y = p.y + (p.h - h);
            const x = p.x - sq * 3;
            const w = p.w + sq * 6;

            if (look.glow) {
                g.fillStyle(look.glow, 0.28);
                g.fillRoundedRect(x - 4, y - 4, w + 8, h + 8, 8);
            }
            if (this.effects.laser > 0) {
                g.fillStyle(0x7f1d1d, 1);
                g.fillRect(x + 4, y - 7, 10, 8);
                g.fillRect(x + w - 14, y - 7, 10, 8);
                g.lineStyle(2, INK, 1);
                g.strokeRect(x + 4, y - 7, 10, 8);
                g.strokeRect(x + w - 14, y - 7, 10, 8);
            }

            if (SIMPLE_RENDER) {
                g.fillStyle(look.fill, 1);
                g.fillRect(x, y, w, h);
                if (look.stripe) {
                    g.fillStyle(look.stripe, 1);
                    for (let sx = x + 4; sx < x + w - 4; sx += 12) g.fillRect(sx, y, 5, h);
                }
                g.lineStyle(2, INK, 1);
                g.strokeRect(x, y, w, h);
                return;
            }

            g.fillStyle(look.fill, 1);
            g.fillRoundedRect(x, y, w, h, 5);
            if (look.stripe) {
                g.fillStyle(look.stripe, 1);
                for (let sx = x + 6; sx < x + w - 8; sx += 12) g.fillRect(sx, y + 1, 5, h - 2);
            }
            g.fillStyle(look.hi, 0.55);
            g.fillRoundedRect(x + 2, y + 1, w - 4, h / 2 - 1, 4);
            g.lineStyle(3, INK, 1);
            g.strokeRoundedRect(x, y, w, h, 5);
        }

        drawParticles(g) {
            const step = SIMPLE_RENDER ? 2 : 1;
            for (let i = 0; i < this.particles.length; i += step) {
                const p = this.particles[i];
                g.fillStyle(p.color, clamp(p.life, 0, 1));
                if (p.shard) {
                    const c = Math.cos(p.rot) * p.size;
                    const s = Math.sin(p.rot) * p.size;
                    g.fillPoints([
                        { x: p.x - c + s, y: p.y - s - c },
                        { x: p.x + c + s, y: p.y + s - c },
                        { x: p.x + c - s, y: p.y + s + c },
                        { x: p.x - c - s, y: p.y - s + c }
                    ], true);
                } else {
                    g.fillCircle(p.x, p.y, p.size);
                }
            }
        }

        drawCaps(g) {
            for (const c of this.caps) {
                const def = POWERUPS[c.type];
                const bob = Math.sin(c.t * 0.2) * 1.5;
                const x = c.x - c.w / 2;
                const y = c.y - c.h / 2 + bob;
                g.fillStyle(INK, 0.2);
                g.fillRoundedRect(x + 2, y + 2, c.w, c.h, 9);
                g.fillStyle(POWER_INTS[c.type], 1);
                g.fillRoundedRect(x, y, c.w, c.h, 9);
                g.fillStyle(WHITE, 0.35);
                g.fillRoundedRect(x + 3, y + 2, c.w - 6, c.h / 2 - 2, 5);
                g.lineStyle(2, INK, 1);
                g.strokeRoundedRect(x, y, c.w, c.h, 9);
                c.txt.setY(c.y + bob + 1);
            }
        }

        drawBolts(g) {
            for (const b of this.bolts) {
                g.fillStyle(0xff5252, 0.35);
                g.fillRect(b.x - 3.5, b.y - 2, 7, 16);
                g.fillStyle(0xfff1f1, 1);
                g.fillRect(b.x - 1.5, b.y, 3, 12);
                g.lineStyle(1, 0xdc2626, 1);
                g.strokeRect(b.x - 1.5, b.y, 3, 12);
            }
        }

        drawBlasts(g) {
            for (const b of this.blasts) {
                const k = 1 - b.life;
                g.lineStyle(5 * b.life + 1, 0xff9800, clamp(b.life, 0, 1));
                g.strokeCircle(b.x, b.y, 14 + k * 70);
                g.fillStyle(0xfff3c4, 0.5 * b.life);
                g.fillCircle(b.x, b.y, 10 + k * 30);
            }
        }

        // Coin counter, streak badge and the power-up timers along the top of the board
        drawStatus(g) {
            if (this.gameOver || (!this.launched && !this.paused && this.runCoins === 0 && this.score === 0)) {
                this.coinTxt.setVisible(false);
                this.multTxt.setVisible(false);
                TIMED.forEach((k) => this.fxTxt[k].setVisible(false));
                return;
            }
            this.coinTxt.setVisible(true);
            if (this.lastCoinShown !== this.runCoins) {
                this.lastCoinShown = this.runCoins;
                this.coinTxt.setText(String(this.runCoins));
            }
            const cw = 46 + this.coinTxt.width;
            g.fillStyle(INK, 0.16);
            g.fillRoundedRect(14, 12, cw, 22, 11);
            g.fillStyle(0xfff3b0, 1);
            g.fillRoundedRect(12, 10, cw, 22, 11);
            g.lineStyle(2, INK, 1);
            g.strokeRoundedRect(12, 10, cw, 22, 11);
            g.fillStyle(0xfacc15, 1);
            g.fillCircle(25, 21, 7);
            g.lineStyle(2, 0x92400e, 1);
            g.strokeCircle(25, 21, 7);
            this.coinTxt.setPosition(38, 12);

            if (this.mult > 1) {
                if (this.lastMultShown !== this.mult) {
                    this.lastMultShown = this.mult;
                    this.multTxt.setText('x' + this.mult);
                }
                const mx = 12 + cw + 10;
                g.fillStyle(0xe8103a, 1);
                g.fillRoundedRect(mx, 10, 42, 22, 11);
                g.lineStyle(2, INK, 1);
                g.strokeRoundedRect(mx, 10, 42, 22, 11);
                this.multTxt.setPosition(mx + 21 - this.multTxt.width / 2, 12).setVisible(true);
            } else {
                this.multTxt.setVisible(false);
            }

            let rx = W - 14;
            for (const k of TIMED) {
                const t = this.effects[k];
                const label = this.fxTxt[k];
                if (t <= 0) { label.setVisible(false); continue; }
                const def = POWERUPS[k];
                const pw = 74;
                rx -= pw;
                g.fillStyle(INK, 0.16);
                g.fillRoundedRect(rx + 2, 12, pw, 20, 10);
                g.fillStyle(0xffffff, 1);
                g.fillRoundedRect(rx, 10, pw, 20, 10);
                g.fillStyle(POWER_INTS[k], 1);
                g.fillRoundedRect(rx + 22, 15, (pw - 28) * clamp(t / def.time, 0, 1), 10, 5);
                g.lineStyle(2, INK, 1);
                g.strokeRoundedRect(rx, 10, pw, 20, 10);
                g.fillStyle(POWER_INTS[k], 1);
                g.fillCircle(rx + 12, 20, 8);
                g.strokeCircle(rx + 12, 20, 8);
                label.setPosition(rx + 12, 20.5).setVisible(true);
                rx -= 8;
            }
        }

        draw() {
            const g = this.graphics;
            g.clear();

            this.drawBricks(g);
            this.drawBlasts(g);
            this.drawTrail(g);
            this.drawCaps(g);
            this.drawBolts(g);
            for (const b of this.balls) this.drawDonut(g, b);
            this.drawPaddle(g);
            this.drawParticles(g);
            this.drawStatus(g);
        }

        update(time, delta) {
            const dt = clamp(delta || FRAME_MS, 0, MAX_FRAME_MS) / FRAME_MS;
            this.updateGameState(dt);
            this.draw();
        }
    }

    // Locker sounds and keeping the Locker's presses away from the game
    hooks.sfx = (name) => playSound(name);
    hooks.onOpen = () => {
        if (window.breakoutSound && window.breakoutSound.play) window.breakoutSound.play('click');
        clearKeys();
    };
    meta.init();

    if (TOUCH_DEVICE) document.body.classList.add('has-touch');
    measure();

    const sharp = crisp(Phaser, {
        type: Phaser.AUTO,
        parent: stageEl,
        width: W,
        height: H + TOP,
        backgroundColor: '#fff7e6',
        antialias: false,
        render: {
            powerPreference: 'high-performance',
            roundPixels: true
        },
        scene: [BreakoutScene]
    });
    BreakoutScene.prototype.renderK = sharp.k;
    const game = new Phaser.Game(sharp.config);
    if (window.hubStage) window.hubStage.onResize(() => withScene((s) => s.relayout()));

    function clearKeys() {
        for (const k of Object.keys(keys)) keys[k] = false;
        document.querySelectorAll('.touch-btn.pressed').forEach((b) => b.classList.remove('pressed'));
    }

    function withScene(fn) {
        if (!activeScene) return;
        fn(activeScene);
    }

    function isInteractiveTarget(target) {
        if (!target || !(target instanceof Element)) return false;
        return Boolean(
            target === overlayBtn ||
            target.closest('[data-locker-open]') ||
            target.closest('.locker') ||
            target.closest('.how-to-play') ||
            target.closest('.back-link') ||
            target.closest('.touch-controls') ||
            target.closest('#breakout-settings-panel') ||
            target.closest('#breakout-settings-btn')
        );
    }

    function isStageTarget(target) {
        if (!target || !(target instanceof Element)) return false;
        return Boolean(target.closest('.canvas-wrapper') || target.closest('#game-stage') || target.closest('#overlay'));
    }

    document.addEventListener('keydown', function (e) {
        if (meta.isOpen) return; // the Locker handles its own keys
        keys[e.key] = true;

        if ((e.key === 'l' || e.key === 'L') && !e.repeat) {
            withScene((scene) => {
                if (!scene.launched || scene.paused || scene.gameOver) meta.open();
            });
            return;
        }

        if (e.key === ' ' || e.code === 'Space' || e.key === 'Spacebar') {
            e.preventDefault();
            withScene((scene) => scene.launchBall());
        } else if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && !e.repeat) {
            e.preventDefault();
            withScene((scene) => scene.togglePause());
        }
    });

    // Pause when the tab or app is hidden, or the window loses focus, so a ball
    // in play isn't lost while you're away.
    document.addEventListener('visibilitychange', function () {
        if (document.hidden) withScene((scene) => scene.pause());
    });
    window.addEventListener('blur', function () {
        clearKeys();
        withScene((scene) => scene.pause());
    });

    document.addEventListener('keyup', function (e) {
        keys[e.key] = false;
    });

    stageEl.addEventListener('mousemove', function (e) {
        if (!touchActive) {
            pointerX = toBoardX(e.clientX);
        }
    });

    stageEl.addEventListener('mouseleave', function () {
        if (!touchActive) {
            pointerX = null;
        }
    });

    stageEl.addEventListener('click', function (e) {
        if (isInteractiveTarget(e.target)) return;
        withScene((scene) => scene.launchBall());
    });

    overlay.addEventListener('click', function (e) {
        if (e.target === overlayBtn || isInteractiveTarget(e.target)) return;
        withScene((scene) => scene.launchBall());
    });

    document.addEventListener('touchstart', function (e) {
        const target = e.target;
        if (isInteractiveTarget(target)) return;
        if (!isStageTarget(target)) return;
        if (activeTouchId !== null) return;

        e.preventDefault();
        touchActive = true;

        const touch = e.changedTouches[0];
        activeTouchId = touch.identifier;
        pointerX = toBoardX(touch.clientX);

        withScene((scene) => {
            scene.movePaddle();
            scene.launchBall();
        });
    }, { passive: false });

    document.addEventListener('touchmove', function (e) {
        if (!touchActive || activeTouchId === null) return;

        const touch = findTouchById(e.touches, activeTouchId);
        if (!touch) return;

        e.preventDefault();
        pointerX = toBoardX(touch.clientX);

        withScene((scene) => scene.movePaddle());
    }, { passive: false });

    document.addEventListener('touchend', function (e) {
        if (!touchActive || activeTouchId === null) return;

        const endedTouch = findTouchById(e.changedTouches, activeTouchId);
        if (!endedTouch) return;

        e.preventDefault();
        touchActive = false;
        activeTouchId = null;
        pointerX = null;
    }, { passive: false });

    document.addEventListener('touchcancel', function (e) {
        if (!touchActive || activeTouchId === null) return;

        const canceledTouch = findTouchById(e.changedTouches, activeTouchId);
        if (!canceledTouch) return;

        touchActive = false;
        activeTouchId = null;
        pointerX = null;
    }, { passive: true });

    overlayBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        withScene((scene) => {
            playSound('click');
            scene.initGame();
        });
    });

    overlayBtn.addEventListener('touchstart', function (e) {
        e.preventDefault();
        e.stopPropagation();
        withScene((scene) => {
            playSound('click');
            scene.initGame();
        });
    }, { passive: false });

    function bindHoldBtn(id, key) {
        const btn = document.getElementById(id);
        if (!btn) return;

        function press(e) {
            e.preventDefault();
            e.stopPropagation();
            pointerX = null;
            touchActive = false;
            activeTouchId = null;
            keys[key] = true;
            btn.classList.add('pressed');
        }

        function release(e) {
            if (e) e.preventDefault();
            keys[key] = false;
            btn.classList.remove('pressed');
        }

        btn.addEventListener('touchstart', press, { passive: false });
        btn.addEventListener('touchend', release, { passive: false });
        btn.addEventListener('touchcancel', release, { passive: false });

        btn.addEventListener('mousedown', press);
        btn.addEventListener('mouseup', release);
        btn.addEventListener('mouseleave', release);
    }

    bindHoldBtn('btn-left', 'ArrowLeft');
    bindHoldBtn('btn-right', 'ArrowRight');

    const btnLaunch = document.getElementById('btn-launch');
    if (btnLaunch) {
        btnLaunch.addEventListener('touchstart', function (e) {
            e.preventDefault();
            e.stopPropagation();
            withScene((scene) => scene.launchBall());
        }, { passive: false });

        btnLaunch.addEventListener('mousedown', function (e) {
            e.preventDefault();
            e.stopPropagation();
            withScene((scene) => scene.launchBall());
        });
    }

    window.__breakoutPhaserGame = game;
})();
