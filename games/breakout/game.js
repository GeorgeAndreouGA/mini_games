(function () {
    'use strict';

    // --- Canvas & Context ---
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');

    const W = canvas.width;   // 900
    const H = canvas.height;  // 600

    // --- DOM refs ---
    const scoreEl = document.getElementById('score');
    const levelEl = document.getElementById('level');
    const livesEl = document.getElementById('lives');
    const overlay = document.getElementById('overlay');
    const overlayMsg = document.getElementById('overlayMessage');
    const overlaySub = document.getElementById('overlaySubtext');
    const overlayBtn = document.getElementById('overlayBtn');
    const diffBtns = document.querySelectorAll('.diff-btn');

    // --- Difficulty presets ---
    const MAX_LIVES = 5;

    const DIFFICULTIES = {
        easy:   { ballSpeed: 3.5, paddleW: 120, brickRows: 5, speedIncrement: 0.3 },
        medium: { ballSpeed: 4.5, paddleW: 100, brickRows: 5, speedIncrement: 0.4 },
        hard:   { ballSpeed: 6,   paddleW: 70,  brickRows: 7, speedIncrement: 0.6 }
    };
    let currentDifficulty = 'medium';

    // --- Constants ---
    let PADDLE_W = DIFFICULTIES[currentDifficulty].paddleW;
    const PADDLE_H = 14;
    const PADDLE_Y = H - 36;
    const PADDLE_SPEED = 14;      // for keyboard / touch buttons
    const BALL_R = 7;
    let BASE_BALL_SPEED = DIFFICULTIES[currentDifficulty].ballSpeed;
    let SPEED_INCREMENT = DIFFICULTIES[currentDifficulty].speedIncrement;

    let BRICK_ROWS = DIFFICULTIES[currentDifficulty].brickRows;
    const BRICK_COLS = 10;
    const BRICK_H = 22;
    const BRICK_PAD = 4;
    const BRICK_TOP = 60;
    const BRICK_SIDE_PAD = 12;

    const ALL_ROW_COLORS = ['#f44336', '#ff9800', '#ffeb3b', '#4caf50', '#2196f3', '#9c27b0', '#00bcd4'];
    const ALL_ROW_SCORES = [70, 60, 50, 40, 30, 20, 10];
    const ALL_ROW_GLOW   = [
        'rgba(244,67,54,0.6)', 'rgba(255,152,0,0.6)', 'rgba(255,235,59,0.6)',
        'rgba(76,175,80,0.6)', 'rgba(33,150,243,0.6)', 'rgba(156,39,176,0.6)',
        'rgba(0,188,212,0.6)'
    ];

    const MAX_TRAIL = 8;

    // --- State ---
    let score, lives, level;
    let ballSpeed;
    let paddle, ball;
    let bricks;
    let bricksRemaining;
    let launched;
    let gameOver;
    let particles;
    let trail;

    // Input state
    let keys = {};
    let mouseX = null;
    let touchActive = false;

    // --- Helpers ---
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

    function brickW() {
        return (W - BRICK_SIDE_PAD * 2 - (BRICK_COLS - 1) * BRICK_PAD) / BRICK_COLS;
    }

    // --- Difficulty ---
    function applyDifficulty(diff) {
        currentDifficulty = diff;
        const preset = DIFFICULTIES[diff];
        PADDLE_W = preset.paddleW;
        BASE_BALL_SPEED = preset.ballSpeed;
        SPEED_INCREMENT = preset.speedIncrement;
        BRICK_ROWS = preset.brickRows;

        // Update button states
        diffBtns.forEach(function (btn) {
            btn.classList.toggle('active', btn.dataset.diff === diff);
        });
    }

    // --- Init ---
    function initGame() {
        score = 0;
        lives = MAX_LIVES;
        level = 1;
        ballSpeed = BASE_BALL_SPEED;
        gameOver = false;
        particles = [];
        trail = [];
        initPaddle();
        resetBall();
        buildBricks();
        updateHUD();
        showOverlay('Press SPACE or tap to start', '');
        overlayBtn.style.display = 'none';
    }

    function initPaddle() {
        paddle = { x: W / 2 - PADDLE_W / 2, y: PADDLE_Y, w: PADDLE_W, h: PADDLE_H };
    }

    function resetBall() {
        launched = false;
        ball = {
            x: paddle.x + paddle.w / 2,
            y: paddle.y - BALL_R,
            dx: 0,
            dy: 0,
            r: BALL_R
        };
        trail = [];
    }

    function buildBricks() {
        bricks = [];
        bricksRemaining = 0;
        const bw = brickW();
        // Use colors/scores from the end of the arrays so top rows always get highest scores
        const colorOffset = ALL_ROW_COLORS.length - BRICK_ROWS;
        for (let r = 0; r < BRICK_ROWS; r++) {
            const ci = Math.max(0, colorOffset + r);
            // Flip so top row = index 0 of the sliced portion (highest score)
            const ri = BRICK_ROWS - 1 - r;
            const colorIdx = Math.max(0, colorOffset + ri);
            for (let c = 0; c < BRICK_COLS; c++) {
                bricks.push({
                    x: BRICK_SIDE_PAD + c * (bw + BRICK_PAD),
                    y: BRICK_TOP + r * (BRICK_H + BRICK_PAD),
                    w: bw,
                    h: BRICK_H,
                    color: ALL_ROW_COLORS[colorIdx] || ALL_ROW_COLORS[ALL_ROW_COLORS.length - 1],
                    glow: ALL_ROW_GLOW[colorIdx] || ALL_ROW_GLOW[ALL_ROW_GLOW.length - 1],
                    score: ALL_ROW_SCORES[colorIdx] || 10,
                    alive: true
                });
                bricksRemaining++;
            }
        }
    }

    function nextLevel() {
        level++;
        lives = MAX_LIVES;
        ballSpeed = BASE_BALL_SPEED + SPEED_INCREMENT * (level - 1);
        buildBricks();
        resetBall();
        updateHUD();
        showOverlay('Level ' + level, 'Press SPACE or tap to launch');
        overlayBtn.style.display = 'none';
    }

    // --- HUD ---
    function updateHUD() {
        scoreEl.textContent = score;
        levelEl.textContent = level;
        let h = '';
        for (let i = 0; i < lives; i++) h += '\u2665';
        livesEl.textContent = h;
    }

    function showOverlay(msg, sub) {
        overlay.classList.remove('hidden');
        overlayMsg.textContent = msg;
        overlaySub.textContent = sub || '';
    }

    function hideOverlay() {
        overlay.classList.add('hidden');
    }

    // --- Launch ball ---
    function launchBall() {
        if (gameOver) return;
        if (launched) return;
        launched = true;
        hideOverlay();
        // Scale speed so the ball feels the same regardless of how small the
        // canvas is rendered on mobile (canvas is 900 px wide internally but
        // displays at ~40 % of that on phones).
        const displayW = canvas.getBoundingClientRect().width;
        const scale = displayW > 0 ? displayW / W : 1;
        const effectiveSpeed = ballSpeed / Math.max(scale, 0.3);
        // Slight random angle to keep it interesting
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.6;
        ball.dx = Math.cos(angle) * effectiveSpeed;
        ball.dy = Math.sin(angle) * effectiveSpeed;
    }

    // --- Particles ---
    function spawnParticles(x, y, color) {
        const count = 10;
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 1 + Math.random() * 3;
            particles.push({
                x: x,
                y: y,
                dx: Math.cos(angle) * speed,
                dy: Math.sin(angle) * speed,
                life: 1.0,
                decay: 0.02 + Math.random() * 0.03,
                size: 2 + Math.random() * 3,
                color: color
            });
        }
    }

    function updateParticles() {
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += p.dx;
            p.y += p.dy;
            p.life -= p.decay;
            if (p.life <= 0) {
                particles.splice(i, 1);
            }
        }
    }

    function drawParticles() {
        for (const p of particles) {
            ctx.globalAlpha = p.life;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    // --- Trail ---
    function updateTrail() {
        if (launched) {
            trail.push({ x: ball.x, y: ball.y });
            if (trail.length > MAX_TRAIL) trail.shift();
        }
    }

    function drawTrail() {
        for (let i = 0; i < trail.length; i++) {
            const t = trail[i];
            const alpha = (i / trail.length) * 0.3;
            const size = BALL_R * (i / trail.length) * 0.7;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(t.x, t.y, size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    // --- Collision helpers ---
    function ballRect(rx, ry, rw, rh) {
        const cx = clamp(ball.x, rx, rx + rw);
        const cy = clamp(ball.y, ry, ry + rh);
        const distX = ball.x - cx;
        const distY = ball.y - cy;
        return (distX * distX + distY * distY) < (ball.r * ball.r);
    }

    // --- Update ---
    function update() {
        if (gameOver) return;
        if (!launched) {
            // Ball follows paddle
            ball.x = paddle.x + paddle.w / 2;
            ball.y = paddle.y - ball.r;
            movePaddle();
            return;
        }

        movePaddle();

        // Move ball
        ball.x += ball.dx;
        ball.y += ball.dy;

        updateTrail();

        // Wall collisions
        // Left
        if (ball.x - ball.r <= 0) {
            ball.x = ball.r;
            ball.dx = Math.abs(ball.dx);
        }
        // Right
        if (ball.x + ball.r >= W) {
            ball.x = W - ball.r;
            ball.dx = -Math.abs(ball.dx);
        }
        // Top
        if (ball.y - ball.r <= 0) {
            ball.y = ball.r;
            ball.dy = Math.abs(ball.dy);
        }

        // Paddle collision
        if (ball.dy > 0 && ballRect(paddle.x, paddle.y, paddle.w, paddle.h)) {
            // Where on paddle? -1 (left edge) to +1 (right edge)
            const hitPos = (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2);
            const angle = hitPos * (Math.PI / 3); // max 60 degrees
            const currentSpeed = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy);
            ball.dx = Math.sin(angle) * currentSpeed;
            ball.dy = -Math.cos(angle) * currentSpeed;
            ball.y = paddle.y - ball.r;
        }

        // Brick collisions
        for (const brick of bricks) {
            if (!brick.alive) continue;
            if (ballRect(brick.x, brick.y, brick.w, brick.h)) {
                brick.alive = false;
                bricksRemaining--;
                score += brick.score;
                updateHUD();
                spawnParticles(brick.x + brick.w / 2, brick.y + brick.h / 2, brick.color);

                // Determine bounce direction
                const bcx = brick.x + brick.w / 2;
                const bcy = brick.y + brick.h / 2;
                const dx = ball.x - bcx;
                const dy = ball.y - bcy;

                if (Math.abs(dx / brick.w) > Math.abs(dy / brick.h)) {
                    ball.dx = -ball.dx;
                } else {
                    ball.dy = -ball.dy;
                }

                // Check win
                if (bricksRemaining <= 0) {
                    nextLevel();
                    return;
                }
                break; // only one brick per frame
            }
        }

        // Ball out bottom
        if (ball.y - ball.r > H) {
            lives--;
            updateHUD();
            if (lives <= 0) {
                gameOver = true;
                showOverlay('Game Over', 'Score: ' + score);
                overlayBtn.style.display = 'inline-block';
            } else {
                resetBall();
                showOverlay('Ball lost!', 'Press SPACE or tap to launch');
                overlayBtn.style.display = 'none';
            }
        }

        updateParticles();
    }

    function movePaddle() {
        // Mouse / touch takes priority
        if (mouseX !== null) {
            const rect = canvas.getBoundingClientRect();
            const scaleX = W / rect.width;
            const targetX = (mouseX - rect.left) * scaleX - paddle.w / 2;
            paddle.x = clamp(targetX, 0, W - paddle.w);
        } else {
            // Keyboard
            if (keys['ArrowLeft'] || keys['a']) {
                paddle.x -= PADDLE_SPEED;
            }
            if (keys['ArrowRight'] || keys['d']) {
                paddle.x += PADDLE_SPEED;
            }
            paddle.x = clamp(paddle.x, 0, W - paddle.w);
        }
    }

    // --- Draw ---
    function draw() {
        // Clear
        ctx.fillStyle = '#0a0a2a';
        ctx.fillRect(0, 0, W, H);

        // Bricks
        for (const brick of bricks) {
            if (!brick.alive) continue;
            // Glow
            ctx.shadowColor = brick.glow;
            ctx.shadowBlur = 6;
            ctx.fillStyle = brick.color;
            roundRect(ctx, brick.x, brick.y, brick.w, brick.h, 3);
            ctx.fill();
            // Highlight on top
            ctx.shadowBlur = 0;
            ctx.fillStyle = 'rgba(255,255,255,0.15)';
            roundRect(ctx, brick.x, brick.y, brick.w, brick.h / 2, 3);
            ctx.fill();
        }
        ctx.shadowBlur = 0;

        // Trail
        drawTrail();

        // Ball
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = 'rgba(255,255,255,0.8)';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Paddle
        const grad = ctx.createLinearGradient(paddle.x, paddle.y, paddle.x, paddle.y + paddle.h);
        grad.addColorStop(0, '#e0e0e0');
        grad.addColorStop(1, '#a0a0b0');
        ctx.fillStyle = grad;
        ctx.shadowColor = 'rgba(255,255,255,0.3)';
        ctx.shadowBlur = 8;
        roundRect(ctx, paddle.x, paddle.y, paddle.w, paddle.h, 5);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Particles
        drawParticles();
    }

    function roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }

    // --- Game Loop ---
    function loop() {
        update();
        draw();
        requestAnimationFrame(loop);
    }

    // --- Input ---

    // Keyboard
    document.addEventListener('keydown', function (e) {
        keys[e.key] = true;
        if (e.key === ' ' || e.key === 'Spacebar') {
            e.preventDefault();
            launchBall();
        }
    });

    document.addEventListener('keyup', function (e) {
        keys[e.key] = false;
    });

    // Mouse (on canvas only)
    canvas.addEventListener('mousemove', function (e) {
        if (!touchActive) {
            mouseX = e.clientX;
        }
    });

    canvas.addEventListener('mouseleave', function () {
        if (!touchActive) {
            mouseX = null;
        }
    });

    canvas.addEventListener('click', function (e) {
        if (!touchActive) {
            launchBall();
        }
    });

    // --- Touch input (registered on document for reliability) ---
    document.addEventListener('touchstart', function (e) {
        // Let the overlay button, difficulty buttons, and touch controls handle their own events
        const target = e.target;
        if (target === overlayBtn || target.classList.contains('diff-btn') ||
            target.closest('.how-to-play') || target.closest('.back-link') ||
            target.closest('.touch-controls')) {
            return;
        }
        e.preventDefault();
        touchActive = true;
        const touch = e.touches[0];
        const rect = canvas.getBoundingClientRect();
        mouseX = touch.clientX;
        // Compute paddle position directly
        const paddleTarget = (touch.clientX - rect.left) * (W / rect.width) - PADDLE_W / 2;
        paddle.x = clamp(paddleTarget, 0, W - paddle.w);
        launchBall();
    }, { passive: false });

    document.addEventListener('touchmove', function (e) {
        if (!touchActive) return;
        e.preventDefault();
        const touch = e.touches[0];
        const rect = canvas.getBoundingClientRect();
        mouseX = touch.clientX;
        // Directly position paddle from touch
        const paddleTarget = (touch.clientX - rect.left) * (W / rect.width) - PADDLE_W / 2;
        paddle.x = clamp(paddleTarget, 0, W - paddle.w);
    }, { passive: false });

    document.addEventListener('touchend', function (e) {
        if (!touchActive) return;
        e.preventDefault();
        touchActive = false;
    }, { passive: false });

    document.addEventListener('touchcancel', function (e) {
        if (!touchActive) return;
        touchActive = false;
    }, { passive: false });

    // Play Again button
    overlayBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        initGame();
    });

    overlayBtn.addEventListener('touchstart', function (e) {
        e.preventDefault();
        e.stopPropagation();
        initGame();
    }, { passive: false });

    // --- Difficulty buttons ---
    diffBtns.forEach(function (btn) {
        btn.addEventListener('click', function (e) {
            e.stopPropagation();
            applyDifficulty(btn.dataset.diff);
            initGame();
        });
        btn.addEventListener('touchstart', function (e) {
            e.preventDefault();
            e.stopPropagation();
            applyDifficulty(btn.dataset.diff);
            initGame();
        }, { passive: false });
    });

    // --- Touch detection & arrow buttons ---
    if (('ontouchstart' in window) || navigator.maxTouchPoints > 0) {
        document.body.classList.add('has-touch');
    }

    function bindHoldBtn(id, key) {
        const btn = document.getElementById(id);
        if (!btn) return;
        function press(e) {
            e.preventDefault();
            e.stopPropagation();
            // Clear mouse/touch position so the keyboard path in movePaddle() is used
            mouseX = null;
            touchActive = false;
            keys[key] = true;
            btn.classList.add('pressed');
        }
        function release(e) {
            e.preventDefault();
            keys[key] = false;
            btn.classList.remove('pressed');
        }
        btn.addEventListener('touchstart',  press,   { passive: false });
        btn.addEventListener('touchend',    release, { passive: false });
        btn.addEventListener('touchcancel', release, { passive: false });
    }

    bindHoldBtn('btn-left',  'ArrowLeft');
    bindHoldBtn('btn-right', 'ArrowRight');

    const btnLaunch = document.getElementById('btn-launch');
    if (btnLaunch) {
        btnLaunch.addEventListener('touchstart', function (e) {
            e.preventDefault();
            e.stopPropagation();
            launchBall();
        }, { passive: false });
    }

    // --- Start ---
    applyDifficulty(currentDifficulty);
    initGame();
    loop();
})();
