import Phaser from 'phaser';

(() => {
    'use strict';

    const stageEl = document.getElementById('game-stage');
    const TOUCH_DEVICE = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    const SIMPLE_RENDER = TOUCH_DEVICE;

    const scoreEl = document.getElementById('score');
    const levelEl = document.getElementById('level');
    const livesEl = document.getElementById('lives');
    const overlay = document.getElementById('overlay');
    const overlayMsg = document.getElementById('overlayMessage');
    const overlaySub = document.getElementById('overlaySubtext');
    const overlayBtn = document.getElementById('overlayBtn');

    const W = TOUCH_DEVICE ? 780 : 900;
    const H = TOUCH_DEVICE ? 520 : 600;

    const MAX_LIVES = 5;

    const PADDLE_W = 100;
    const PADDLE_H = 14;
    const PADDLE_Y = H - 36;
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

    const BRICK_ROWS = 5;
    const BRICK_COLS = 10;
    const BRICK_H = 22;
    const BRICK_PAD = 4;
    const BRICK_TOP = 60;
    const BRICK_SIDE_PAD = 12;
    const BACKGROUND_TEXTURE_KEY = 'breakout-static-bg';

    const ALL_ROW_COLORS = ['#f44336', '#ff9800', '#ffeb3b', '#4caf50', '#2196f3', '#9c27b0', '#00bcd4'];
    const ALL_ROW_SCORES = [70, 60, 50, 40, 30, 20, 10];

    const MAX_TRAIL = TOUCH_DEVICE ? 3 : 6;
    const PARTICLE_SPAWN = TOUCH_DEVICE ? 3 : 6;
    const MAX_PARTICLES = TOUCH_DEVICE ? 52 : 120;

    const DONUT_COLORS = {
        base: '#f9a8d4',
        glaze: '#f472b6',
        hole: '#fff7e6'
    };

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
    const DONUT_COLOR_INTS = {
        base: hexToInt(DONUT_COLORS.base),
        glaze: hexToInt(DONUT_COLORS.glaze),
        hole: hexToInt(DONUT_COLORS.hole)
    };
    const WHITE = 0xffffff;
    const INK = 0x111111;
    const SKY = 0xfff7e6;
    const SPRINKLE_INTS = SPRINKLES.map((s) => ({ ...s, ci: hexToInt(s.c) }));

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

    function playSound(name) {
        if (window.breakoutSound && window.breakoutSound.play) {
            window.breakoutSound.play(name);
        }
    }

    class BreakoutScene extends Phaser.Scene {
        constructor() {
            super('BreakoutScene');

            this.score = 0;
            this.lives = MAX_LIVES;
            this.level = 1;
            this.ballSpeed = BASE_BALL_SPEED;

            this.paddle = null;
            this.ball = null;
            this.bricks = [];
            this.bricksRemaining = 0;

            this.launched = false;
            this.gameOver = false;
            this.paused = false;

            this.particles = [];
            this.trail = [];
            this.trailClock = 0;
            this.graphics = null;
            this.backgroundImage = null;
            this.lastWallSfxAt = 0;
        }

        create() {
            activeScene = this;
            this.createBackgroundLayer();
            this.graphics = this.add.graphics();
            this.cameras.main.setBackgroundColor('#fff7e6');
            this.initGame();
            this.draw();
        }

        createBackgroundLayer() {
            if (this.textures.exists(BACKGROUND_TEXTURE_KEY)) {
                this.textures.remove(BACKGROUND_TEXTURE_KEY);
            }

            const tex = this.textures.createCanvas(BACKGROUND_TEXTURE_KEY, W, H);
            const c = tex.context;

            c.fillStyle = '#fff7e6';
            c.fillRect(0, 0, W, H);

            c.fillStyle = 'rgba(17,17,17,0.12)';
            for (let x = 4; x < W; x += 16) {
                for (let y = 4; y < H; y += 16) {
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

            c.strokeStyle = 'rgba(17,17,17,0.25)';
            c.lineWidth = 6;
            c.strokeRect(6, 6, W - 12, H - 12);

            tex.refresh();

            this.backgroundImage = this.add.image(0, 0, BACKGROUND_TEXTURE_KEY).setOrigin(0, 0);
            this.backgroundImage.setDepth(0);
        }

        brickW() {
            return (W - BRICK_SIDE_PAD * 2 - (BRICK_COLS - 1) * BRICK_PAD) / BRICK_COLS;
        }

        initPaddle() {
            this.paddle = {
                x: W / 2 - PADDLE_W / 2,
                y: PADDLE_Y,
                w: PADDLE_W,
                h: PADDLE_H
            };
        }

        resetBall() {
            this.launched = false;
            this.ball = {
                x: this.paddle.x + this.paddle.w / 2,
                y: this.paddle.y - BALL_R,
                dx: 0,
                dy: 0,
                r: BALL_R
            };
            this.trail = [];
        }

        buildBricks() {
            this.bricks = [];
            this.bricksRemaining = 0;
            const bw = this.brickW();
            const colorOffset = ALL_ROW_COLORS.length - BRICK_ROWS;

            for (let r = 0; r < BRICK_ROWS; r++) {
                const ri = BRICK_ROWS - 1 - r;
                const colorIdx = Math.max(0, colorOffset + ri);

                for (let c = 0; c < BRICK_COLS; c++) {
                    this.bricks.push({
                        x: BRICK_SIDE_PAD + c * (bw + BRICK_PAD),
                        y: BRICK_TOP + r * (BRICK_H + BRICK_PAD),
                        w: bw,
                        h: BRICK_H,
                        color: ROW_COLOR_INTS[colorIdx] || ROW_COLOR_INTS[ROW_COLOR_INTS.length - 1],
                        score: ALL_ROW_SCORES[colorIdx] || 10,
                        alive: true
                    });
                    this.bricksRemaining++;
                }
            }
        }

        initGame() {
            this.score = 0;
            this.lives = MAX_LIVES;
            this.level = 1;
            this.ballSpeed = BASE_BALL_SPEED;
            this.gameOver = false;
            this.paused = false;
            this.particles = [];
            this.trail = [];

            this.initPaddle();
            this.resetBall();
            this.buildBricks();
            this.updateHUD();
            this.showOverlay(START_TEXT, '');
            overlayBtn.style.display = 'none';
        }

        nextLevel() {
            this.level++;
            this.lives = MAX_LIVES;
            this.ballSpeed = BASE_BALL_SPEED + SPEED_INCREMENT * (this.level - 1);
            this.buildBricks();
            this.resetBall();
            this.updateHUD();
            this.showOverlay('Level ' + this.level, LAUNCH_TEXT);
            overlayBtn.style.display = 'none';
            playSound('level-up');
        }

        updateHUD() {
            scoreEl.textContent = String(this.score);
            if (window.HubScores) window.HubScores.report('breakout', this.score);
            levelEl.textContent = String(this.level);
            let hearts = '';
            for (let i = 0; i < this.lives; i++) hearts += '\u2665';
            livesEl.textContent = hearts;
        }

        showOverlay(msg, sub) {
            overlay.classList.remove('hidden');
            overlayMsg.textContent = msg;
            overlaySub.textContent = sub || '';
        }

        hideOverlay() {
            overlay.classList.add('hidden');
        }

        launchBall() {
            if (this.paused) {
                this.resume();
                return;
            }
            if (this.gameOver || this.launched) return;

            this.launched = true;
            this.hideOverlay();

            const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.6;
            this.ball.dx = Math.cos(angle) * this.ballSpeed;
            this.ball.dy = Math.sin(angle) * this.ballSpeed;

            playSound('launch');
        }

        pause() {
            if (this.paused || this.gameOver || !this.launched) return;
            this.paused = true;
            clearKeys();
            this.showOverlay('Paused', RESUME_TEXT);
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

        spawnParticles(x, y, colorInt) {
            const count = PARTICLE_SPAWN;
            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = 1 + Math.random() * 3;
                this.particles.push({
                    x,
                    y,
                    dx: Math.cos(angle) * speed,
                    dy: Math.sin(angle) * speed,
                    life: 1,
                    decay: 0.02 + Math.random() * 0.03,
                    size: 2 + Math.random() * 3,
                    color: colorInt
                });
            }

            if (this.particles.length > MAX_PARTICLES) {
                this.particles.splice(0, this.particles.length - MAX_PARTICLES);
            }
        }

        updateParticles(dt) {
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.x += p.dx * dt;
                p.y += p.dy * dt;
                p.life -= p.decay * (SIMPLE_RENDER ? 1.35 : 1) * dt;
                if (p.life <= 0) this.particles.splice(i, 1);
            }
        }

        updateTrail(dt) {
            if (!this.launched) return;
            // Sample once per 60 Hz frame so the trail looks the same at any refresh rate.
            this.trailClock += dt;
            if (this.trailClock < 1) return;
            this.trailClock %= 1;
            this.trail.push({ x: this.ball.x, y: this.ball.y });
            if (this.trail.length > MAX_TRAIL) this.trail.shift();
        }

        ballRect(rx, ry, rw, rh) {
            const cx = clamp(this.ball.x, rx, rx + rw);
            const cy = clamp(this.ball.y, ry, ry + rh);
            const distX = this.ball.x - cx;
            const distY = this.ball.y - cy;
            return (distX * distX + distY * distY) < (this.ball.r * this.ball.r);
        }

        movePaddle(dt = 1) {
            if (pointerX !== null) {
                const targetX = pointerX - this.paddle.w / 2;
                this.paddle.x = clamp(targetX, 0, W - this.paddle.w);
            } else {
                if (keys.ArrowLeft || keys.a || keys.A) {
                    this.paddle.x -= PADDLE_SPEED * dt;
                }
                if (keys.ArrowRight || keys.d || keys.D) {
                    this.paddle.x += PADDLE_SPEED * dt;
                }
                this.paddle.x = clamp(this.paddle.x, 0, W - this.paddle.w);
            }
        }

        loseLife() {
            this.lives--;
            this.updateHUD();

            if (this.lives <= 0) {
                this.gameOver = true;
                this.showOverlay('Game Over', 'Score: ' + this.score);
                overlayBtn.style.display = 'inline-block';
                playSound('game-over');
            } else {
                this.resetBall();
                this.showOverlay('Ball lost!', LAUNCH_TEXT);
                overlayBtn.style.display = 'none';
                playSound('life-lost');
            }
        }

        handlePaddleCollision() {
            if (!(this.ball.dy > 0 && this.ballRect(this.paddle.x, this.paddle.y, this.paddle.w, this.paddle.h))) {
                return;
            }

            const hitPos = (this.ball.x - (this.paddle.x + this.paddle.w / 2)) / (this.paddle.w / 2);
            const angle = hitPos * (Math.PI / 3);
            const currentSpeed = Math.sqrt(this.ball.dx * this.ball.dx + this.ball.dy * this.ball.dy);
            this.ball.dx = Math.sin(angle) * currentSpeed;
            this.ball.dy = -Math.cos(angle) * currentSpeed;
            this.ball.y = this.paddle.y - this.ball.r;
            playSound('paddle');
        }

        // prevX/prevY is where the ball was before this substep. That spot
        // overlapped no live brick, so on a hit the ball goes back there (no
        // sinking into the row and bouncing twice) and it tells us which face
        // of the brick was hit.
        handleBrickCollisions(prevX, prevY) {
            const ball = this.ball;
            let hit = false;
            let flipX = false;
            let flipY = false;

            for (const brick of this.bricks) {
                if (!brick.alive) continue;
                if (!this.ballRect(brick.x, brick.y, brick.w, brick.h)) continue;

                brick.alive = false;
                hit = true;
                this.bricksRemaining--;
                this.score += brick.score;
                this.spawnParticles(brick.x + brick.w / 2, brick.y + brick.h / 2, brick.color);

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

            if (!hit) return false;

            ball.x = prevX;
            ball.y = prevY;
            if (flipX) ball.dx = -ball.dx;
            if (flipY) ball.dy = -ball.dy;

            this.updateHUD();
            playSound('brick');

            if (this.bricksRemaining <= 0) {
                this.nextLevel();
                return true;
            }
            return false;
        }

        // Moves the ball by `f` 60 Hz frames. Returns true if the round ended
        // (level cleared or ball lost).
        stepBall(f) {
            const ball = this.ball;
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

            this.handlePaddleCollision();

            if (this.handleBrickCollisions(prevX, prevY)) return true;

            if (ball.y - ball.r > H) {
                this.loseLife();
                return true;
            }
            return false;
        }

        // dt = time since the last frame, in 60 Hz frames (0.5 on a 120 Hz screen).
        updateGameState(dt) {
            this.updateParticles(dt);
            if (this.gameOver || this.paused) return;

            this.movePaddle(dt);

            if (!this.launched) {
                this.ball.x = this.paddle.x + this.paddle.w / 2;
                this.ball.y = this.paddle.y - this.ball.r;
                return;
            }

            const speed = Math.hypot(this.ball.dx, this.ball.dy);
            const steps = Math.max(1, Math.ceil((speed * dt) / MAX_SUBSTEP));
            const f = dt / steps;
            for (let i = 0; i < steps; i++) {
                if (this.stepBall(f)) return;
            }

            this.updateTrail(dt);
        }

        drawBricks(g) {
            for (const brick of this.bricks) {
                if (!brick.alive) continue;

                if (SIMPLE_RENDER) {
                    g.fillStyle(INK, 0.18);
                    g.fillRect(brick.x + 2, brick.y + 2, brick.w, brick.h);
                    g.fillStyle(brick.color, 1);
                    g.fillRect(brick.x, brick.y, brick.w, brick.h);
                    g.fillStyle(WHITE, 0.12);
                    g.fillRect(brick.x, brick.y, brick.w, Math.max(4, brick.h * 0.38));
                    g.lineStyle(1.5, INK, 1);
                    g.strokeRect(brick.x, brick.y, brick.w, brick.h);
                    continue;
                }

                g.fillStyle(brick.color, 1);
                g.fillRoundedRect(brick.x, brick.y, brick.w, brick.h, 3);

                g.fillStyle(WHITE, 0.15);
                g.fillRoundedRect(brick.x, brick.y, brick.w, brick.h / 2, 3);

                g.lineStyle(2, INK, 1);
                g.strokeRoundedRect(brick.x, brick.y, brick.w, brick.h, 3);
            }
        }

        drawTrail(g) {
            if (SIMPLE_RENDER) {
                if (!this.trail.length) return;
                const t = this.trail[this.trail.length - 1];
                g.fillStyle(WHITE, 0.16);
                g.fillCircle(t.x, t.y, BALL_R * 0.55);
                return;
            }

            for (let i = 0; i < this.trail.length; i++) {
                const t = this.trail[i];
                const alpha = (i / this.trail.length) * 0.3;
                const size = BALL_R * (i / this.trail.length) * 0.7;
                g.fillStyle(WHITE, alpha);
                g.fillCircle(t.x, t.y, size);
            }
        }

        drawDonutBall(g) {
            if (SIMPLE_RENDER) {
                const bx = this.ball.x;
                const by = this.ball.y;
                const r = this.ball.r;
                g.fillStyle(DONUT_COLOR_INTS.base, 1);
                g.fillCircle(bx, by, r);

                g.fillStyle(DONUT_COLOR_INTS.glaze, 1);
                g.fillCircle(bx, by, r * 0.9);

                g.fillStyle(DONUT_COLOR_INTS.hole, 1);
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
                    g.lineStyle(1.8, s.ci, 1);
                    g.lineBetween(x - dx, y - dy, x + dx, y + dy);
                }
                return;
            }

            const wobble = Math.sin(this.time.now / 140) * 0.08;
            const scaleX = 1 + wobble;
            const scaleY = 1 - wobble;

            const bx = this.ball.x;
            const by = this.ball.y;
            const r = this.ball.r;

            g.fillStyle(DONUT_COLOR_INTS.base, 1);
            g.fillEllipse(bx, by, r * 2 * scaleX, r * 2 * scaleY);

            g.fillStyle(DONUT_COLOR_INTS.glaze, 1);
            g.fillEllipse(bx, by, r * 1.84 * scaleX, r * 1.84 * scaleY);

            g.lineStyle(2, INK, 1);
            g.strokeCircle(bx, by, r * 0.98);

            g.fillStyle(DONUT_COLOR_INTS.hole, 1);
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
                g.lineStyle(2, s.ci, 1);
                g.lineBetween(x - dx, y - dy, x + dx, y + dy);
            }
        }

        drawPaddle(g) {
            if (SIMPLE_RENDER) {
                g.fillStyle(hexToInt('#a0a0b0'), 1);
                g.fillRect(this.paddle.x, this.paddle.y, this.paddle.w, this.paddle.h);
                g.lineStyle(2, INK, 1);
                g.strokeRect(this.paddle.x, this.paddle.y, this.paddle.w, this.paddle.h);
                return;
            }

            g.fillStyle(hexToInt('#a0a0b0'), 1);
            g.fillRoundedRect(this.paddle.x, this.paddle.y, this.paddle.w, this.paddle.h, 5);

            g.fillStyle(WHITE, 0.25);
            g.fillRoundedRect(this.paddle.x, this.paddle.y, this.paddle.w, this.paddle.h / 2, 5);

            g.lineStyle(3, INK, 1);
            g.strokeRoundedRect(this.paddle.x, this.paddle.y, this.paddle.w, this.paddle.h, 5);
        }

        drawParticles(g) {
            const step = SIMPLE_RENDER ? 2 : 1;
            for (let i = 0; i < this.particles.length; i += step) {
                const p = this.particles[i];
                g.fillStyle(p.color, p.life);
                g.fillCircle(p.x, p.y, p.size);
            }
        }

        draw() {
            const g = this.graphics;
            g.clear();

            this.drawBricks(g);
            this.drawTrail(g);
            this.drawDonutBall(g);
            this.drawPaddle(g);
            this.drawParticles(g);
        }

        update(time, delta) {
            const dt = clamp(delta || FRAME_MS, 0, MAX_FRAME_MS) / FRAME_MS;
            this.updateGameState(dt);
            this.draw();
        }
    }

    const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: stageEl,
        width: W,
        height: H,
        backgroundColor: '#fff7e6',
        antialias: false,
        render: {
            powerPreference: 'high-performance',
            roundPixels: true
        },
        scene: [BreakoutScene]
    });

    function clearKeys() {
        for (const k of Object.keys(keys)) keys[k] = false;
        document.querySelectorAll('.touch-btn.pressed').forEach((b) => b.classList.remove('pressed'));
    }

    function withScene(fn) {
        if (!activeScene) return;
        fn(activeScene);
    }

    function isTouchDevice() {
        return ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    }

    if (isTouchDevice()) {
        document.body.classList.add('has-touch');
    }

    function isInteractiveTarget(target) {
        if (!target || !(target instanceof Element)) return false;
        return Boolean(
            target === overlayBtn ||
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
        keys[e.key] = true;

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
