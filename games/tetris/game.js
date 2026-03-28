(function () {
    'use strict';

    // ───────────────────── constants ─────────────────────
    const COLS = 10;
    const ROWS = 20;
    const LINE_SCORES = [0, 100, 300, 500, 800];

    const COLORS = {
        I: '#00f0f0',
        O: '#f0f000',
        T: '#a000f0',
        S: '#00f000',
        Z: '#f00000',
        L: '#f0a000',
        J: '#0000f0',
    };

    // shapes — each is an array of rotation states (matrices)
    const SHAPES = {
        I: [
            [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
            [[0,0,1,0],[0,0,1,0],[0,0,1,0],[0,0,1,0]],
            [[0,0,0,0],[0,0,0,0],[1,1,1,1],[0,0,0,0]],
            [[0,1,0,0],[0,1,0,0],[0,1,0,0],[0,1,0,0]],
        ],
        O: [
            [[1,1],[1,1]],
            [[1,1],[1,1]],
            [[1,1],[1,1]],
            [[1,1],[1,1]],
        ],
        T: [
            [[0,1,0],[1,1,1],[0,0,0]],
            [[0,1,0],[0,1,1],[0,1,0]],
            [[0,0,0],[1,1,1],[0,1,0]],
            [[0,1,0],[1,1,0],[0,1,0]],
        ],
        S: [
            [[0,1,1],[1,1,0],[0,0,0]],
            [[0,1,0],[0,1,1],[0,0,1]],
            [[0,0,0],[0,1,1],[1,1,0]],
            [[1,0,0],[1,1,0],[0,1,0]],
        ],
        Z: [
            [[1,1,0],[0,1,1],[0,0,0]],
            [[0,0,1],[0,1,1],[0,1,0]],
            [[0,0,0],[1,1,0],[0,1,1]],
            [[0,1,0],[1,1,0],[1,0,0]],
        ],
        L: [
            [[0,0,1],[1,1,1],[0,0,0]],
            [[0,1,0],[0,1,0],[0,1,1]],
            [[0,0,0],[1,1,1],[1,0,0]],
            [[1,1,0],[0,1,0],[0,1,0]],
        ],
        J: [
            [[1,0,0],[1,1,1],[0,0,0]],
            [[0,1,1],[0,1,0],[0,1,0]],
            [[0,0,0],[1,1,1],[0,0,1]],
            [[0,1,0],[0,1,0],[1,1,0]],
        ],
    };

    const PIECE_NAMES = Object.keys(SHAPES); // I O T S Z L J

    // ───────────────────── difficulty presets ─────────────────────
    const DIFFICULTIES = {
        easy:   { baseSpeed: 1200, speedStep: 80,  startLevel: 1 },
        medium: { baseSpeed: 1000, speedStep: 100, startLevel: 1 },
        hard:   { baseSpeed: 600,  speedStep: 50,  startLevel: 5 },
    };
    let difficulty = 'medium';

    // ───────────────────── DOM refs ─────────────────────
    const boardCanvas  = document.getElementById('board');
    const boardCtx     = boardCanvas.getContext('2d');
    const nextCanvas   = document.getElementById('next-piece');
    const nextCtx      = nextCanvas.getContext('2d');
    const startOverlay = document.getElementById('start-overlay');
    const goOverlay    = document.getElementById('gameover-overlay');
    const scoreEl      = document.getElementById('score');
    const levelEl      = document.getElementById('level');
    const linesEl      = document.getElementById('lines');
    const finalScoreEl = document.getElementById('final-score');
    const finalLevelEl = document.getElementById('final-level');
    const finalLinesEl = document.getElementById('final-lines');
    const playAgainBtn = document.getElementById('play-again-btn');

    // ───────────────────── canvas sizing ─────────────────────
    // Use a fixed internal resolution; CSS handles visual sizing
    const BLOCK = 30;
    const BOARD_W = COLS * BLOCK;   // 300
    const BOARD_H = ROWS * BLOCK;   // 600
    boardCanvas.width  = BOARD_W;
    boardCanvas.height = BOARD_H;

    // ───────────────────── game state ─────────────────────
    let board, score, level, linesCleared;
    let current, next;
    let bag;
    let dropInterval, dropTimer, lastTime;
    let running, paused;
    let animatingRows;          // rows currently flashing
    let animStart;
    let baseSpeed, speedStep, startLevel;

    // ───────────────────── 7-bag randomiser ─────────────────────
    function shuffleArray(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    function nextFromBag() {
        if (!bag || bag.length === 0) {
            bag = shuffleArray([...PIECE_NAMES]);
        }
        return bag.pop();
    }

    // ───────────────────── piece helpers ─────────────────────
    function makePiece(name) {
        const shape = SHAPES[name];
        const size = shape[0].length;
        return {
            name,
            rotation: 0,
            matrix: shape[0],
            x: Math.floor((COLS - size) / 2),
            y: 0,
        };
    }

    function getMatrix(piece, rot) {
        return SHAPES[piece.name][rot];
    }

    // ───────────────────── collision detection ─────────────────────
    function collides(piece, mx, my, matrix) {
        matrix = matrix || piece.matrix;
        const px = (mx !== undefined) ? mx : piece.x;
        const py = (my !== undefined) ? my : piece.y;
        for (let r = 0; r < matrix.length; r++) {
            for (let c = 0; c < matrix[r].length; c++) {
                if (!matrix[r][c]) continue;
                const bx = px + c;
                const by = py + r;
                if (bx < 0 || bx >= COLS || by >= ROWS) return true;
                if (by >= 0 && board[by][bx]) return true;
            }
        }
        return false;
    }

    // ───────────────────── lock & clear ─────────────────────
    function lockPiece() {
        const m = current.matrix;
        for (let r = 0; r < m.length; r++) {
            for (let c = 0; c < m[r].length; c++) {
                if (!m[r][c]) continue;
                const bx = current.x + c;
                const by = current.y + r;
                if (by < 0) { gameOver(); return; }
                board[by][bx] = current.name;
            }
        }
        checkLines();
    }

    function checkLines() {
        const full = [];
        for (let r = 0; r < ROWS; r++) {
            if (board[r].every(cell => cell !== 0)) full.push(r);
        }
        if (full.length === 0) {
            spawnNext();
            return;
        }
        // start flash animation
        animatingRows = full;
        animStart = performance.now();
    }

    function clearRows(rows) {
        rows.sort((a, b) => a - b);
        for (const r of rows) {
            board.splice(r, 1);
            board.unshift(new Array(COLS).fill(0));
        }
        const count = rows.length;
        const pts = LINE_SCORES[count] * level;
        score += pts;
        linesCleared += count;
        level = startLevel + Math.floor(linesCleared / 10);
        dropInterval = Math.max(50, baseSpeed - (level - 1) * speedStep);
        updateHUD();
        spawnNext();
    }

    // ───────────────────── spawn ─────────────────────
    function spawnNext() {
        current = makePiece(next.name);
        next = makePiece(nextFromBag());
        if (collides(current)) {
            gameOver();
        }
        drawNextPreview();
    }

    // ───────────────────── movement ─────────────────────
    function moveLeft() {
        if (!running || animatingRows) return;
        if (!collides(current, current.x - 1, current.y)) current.x--;
    }

    function moveRight() {
        if (!running || animatingRows) return;
        if (!collides(current, current.x + 1, current.y)) current.x++;
    }

    function rotate() {
        if (!running || animatingRows) return;
        const newRot = (current.rotation + 1) % 4;
        const newMatrix = getMatrix(current, newRot);
        if (!collides(current, current.x, current.y, newMatrix)) {
            current.rotation = newRot;
            current.matrix = newMatrix;
        } else if (!collides(current, current.x - 1, current.y, newMatrix)) {
            // wall kick left
            current.x--;
            current.rotation = newRot;
            current.matrix = newMatrix;
        } else if (!collides(current, current.x + 1, current.y, newMatrix)) {
            // wall kick right
            current.x++;
            current.rotation = newRot;
            current.matrix = newMatrix;
        }
        // else: rotation blocked
    }

    function softDrop() {
        if (!running || animatingRows) return;
        if (!collides(current, current.x, current.y + 1)) {
            current.y++;
            score += 1;
            updateHUD();
        }
    }

    function hardDrop() {
        if (!running || animatingRows) return;
        let dist = 0;
        while (!collides(current, current.x, current.y + dist + 1)) dist++;
        current.y += dist;
        score += dist * 2;
        updateHUD();
        lockPiece();
        dropTimer = 0;
    }

    // ───────────────────── rendering ─────────────────────
    function drawBlock(ctx, x, y, color, size) {
        size = size || BLOCK;
        ctx.fillStyle = color;
        ctx.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);

        // highlight
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(x * size + 1, y * size + 1, size - 2, 3);
        ctx.fillRect(x * size + 1, y * size + 1, 3, size - 2);
    }

    function drawBoard() {
        boardCtx.fillStyle = '#111';
        boardCtx.fillRect(0, 0, BOARD_W, BOARD_H);

        // grid lines
        boardCtx.strokeStyle = 'rgba(255,255,255,0.04)';
        boardCtx.lineWidth = 1;
        for (let c = 1; c < COLS; c++) {
            boardCtx.beginPath();
            boardCtx.moveTo(c * BLOCK, 0);
            boardCtx.lineTo(c * BLOCK, BOARD_H);
            boardCtx.stroke();
        }
        for (let r = 1; r < ROWS; r++) {
            boardCtx.beginPath();
            boardCtx.moveTo(0, r * BLOCK);
            boardCtx.lineTo(BOARD_W, r * BLOCK);
            boardCtx.stroke();
        }

        // locked blocks
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (board[r][c]) {
                    // If this row is animating, draw white
                    if (animatingRows && animatingRows.includes(r)) {
                        drawBlock(boardCtx, c, r, '#fff');
                    } else {
                        drawBlock(boardCtx, c, r, COLORS[board[r][c]]);
                    }
                }
            }
        }

        // ghost piece
        if (current && !animatingRows) {
            let ghostY = current.y;
            while (!collides(current, current.x, ghostY + 1)) ghostY++;
            const m = current.matrix;
            for (let r = 0; r < m.length; r++) {
                for (let c = 0; c < m[r].length; c++) {
                    if (!m[r][c]) continue;
                    const bx = current.x + c;
                    const by = ghostY + r;
                    if (by >= 0) {
                        boardCtx.fillStyle = 'rgba(255,255,255,0.1)';
                        boardCtx.fillRect(bx * BLOCK + 1, by * BLOCK + 1, BLOCK - 2, BLOCK - 2);
                    }
                }
            }
        }

        // current piece
        if (current && !animatingRows) {
            const m = current.matrix;
            for (let r = 0; r < m.length; r++) {
                for (let c = 0; c < m[r].length; c++) {
                    if (!m[r][c]) continue;
                    const bx = current.x + c;
                    const by = current.y + r;
                    if (by >= 0) {
                        drawBlock(boardCtx, bx, by, COLORS[current.name]);
                    }
                }
            }
        }
    }

    function drawNextPreview() {
        const size = 28;
        nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
        if (!next) return;
        const m = SHAPES[next.name][0];
        const dim = m.length;
        const ox = Math.floor((nextCanvas.width / size - dim) / 2);
        const oy = Math.floor((nextCanvas.height / size - dim) / 2);
        for (let r = 0; r < dim; r++) {
            for (let c = 0; c < dim; c++) {
                if (m[r][c]) {
                    nextCtx.fillStyle = COLORS[next.name];
                    nextCtx.fillRect((ox + c) * size + 1, (oy + r) * size + 1, size - 2, size - 2);
                    nextCtx.fillStyle = 'rgba(255,255,255,0.18)';
                    nextCtx.fillRect((ox + c) * size + 1, (oy + r) * size + 1, size - 2, 3);
                    nextCtx.fillRect((ox + c) * size + 1, (oy + r) * size + 1, 3, size - 2);
                }
            }
        }
    }

    function updateHUD() {
        scoreEl.textContent = score;
        levelEl.textContent = level;
        linesEl.textContent = linesCleared;
    }

    // ───────────────────── game loop ─────────────────────
    function gameLoop(time) {
        if (!running) return;

        const delta = time - lastTime;
        lastTime = time;

        // row-clear animation (200 ms flash)
        if (animatingRows) {
            if (time - animStart > 200) {
                clearRows(animatingRows);
                animatingRows = null;
            }
            drawBoard();
            requestAnimationFrame(gameLoop);
            return;
        }

        dropTimer += delta;
        if (dropTimer >= dropInterval) {
            dropTimer = 0;
            if (!collides(current, current.x, current.y + 1)) {
                current.y++;
            } else {
                lockPiece();
            }
        }

        drawBoard();
        requestAnimationFrame(gameLoop);
    }

    // ───────────────────── start / restart / gameover ─────────────────────
    function applyDifficulty() {
        const d = DIFFICULTIES[difficulty];
        baseSpeed  = d.baseSpeed;
        speedStep  = d.speedStep;
        startLevel = d.startLevel;
    }

    function initGame() {
        applyDifficulty();
        board = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
        score = 0;
        level = startLevel;
        linesCleared = 0;
        dropInterval = Math.max(50, baseSpeed - (level - 1) * speedStep);
        dropTimer = 0;
        animatingRows = null;
        bag = null;
        current = makePiece(nextFromBag());
        next = makePiece(nextFromBag());
        updateHUD();
        drawNextPreview();
    }

    function startGame() {
        initGame();
        startOverlay.classList.add('hidden');
        goOverlay.classList.add('hidden');
        running = true;
        lastTime = performance.now();
        requestAnimationFrame(gameLoop);
    }

    function gameOver() {
        running = false;
        finalScoreEl.textContent = score;
        finalLevelEl.textContent = level;
        finalLinesEl.textContent = linesCleared;
        goOverlay.classList.remove('hidden');
    }

    // ───────────────────── difficulty buttons ─────────────────────
    const diffButtons = document.querySelectorAll('.diff-btn');
    diffButtons.forEach(function (btn) {
        btn.addEventListener('click', function () {
            const chosen = btn.dataset.diff;
            if (chosen === difficulty && !running) return;
            difficulty = chosen;
            diffButtons.forEach(function (b) { b.classList.remove('active'); });
            btn.classList.add('active');
            // Reset and restart
            running = false;
            initGame();
            drawBoard();
            startOverlay.classList.remove('hidden');
            goOverlay.classList.add('hidden');
        });
    });

    // ───────────────────── input: keyboard ─────────────────────
    document.addEventListener('keydown', function (e) {
        // start game on space
        if (e.code === 'Space' && !running) {
            if (!startOverlay.classList.contains('hidden') || !goOverlay.classList.contains('hidden')) {
                e.preventDefault();
                startGame();
                return;
            }
        }
        if (!running) return;

        switch (e.code) {
            case 'ArrowLeft':
                e.preventDefault();
                moveLeft();
                break;
            case 'ArrowRight':
                e.preventDefault();
                moveRight();
                break;
            case 'ArrowUp':
                e.preventDefault();
                rotate();
                break;
            case 'ArrowDown':
                e.preventDefault();
                softDrop();
                break;
            case 'Space':
                e.preventDefault();
                hardDrop();
                break;
        }
    });

    // ───────────────────── input: touch detection ─────────────────────
    function isTouchDevice() {
        return ('ontouchstart' in window) ||
               (navigator.maxTouchPoints > 0);
    }

    if (isTouchDevice()) {
        document.body.classList.add('has-touch');
    }

    // Start game on overlay tap/click
    // Both click (desktop) and touchend (mobile) needed — touchstart on the
    // swipe handler calls preventDefault which blocks click on mobile.
    function startOnTap(e) {
        e.preventDefault();
        startGame();
    }
    startOverlay.addEventListener('click', startGame);
    startOverlay.addEventListener('touchend', startOnTap, { passive: false });

    goOverlay.addEventListener('click', function (e) {
        if (e.target === goOverlay || e.target.closest('.overlay-content')) startGame();
    });
    goOverlay.addEventListener('touchend', function (e) {
        if (e.target === playAgainBtn) return; // button handles itself
        e.preventDefault();
        startGame();
    }, { passive: false });

    playAgainBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        startGame();
    });
    playAgainBtn.addEventListener('touchend', function (e) {
        e.preventDefault();
        e.stopPropagation();
        startGame();
    }, { passive: false });

    // ───────────────────── input: touch buttons with auto-repeat ─────────────────────
    function addTouchHandler(id, action, repeatable) {
        const btn = document.getElementById(id);
        if (!btn) return;

        let repeatInterval = null;

        function stopRepeat() {
            if (repeatInterval !== null) {
                clearInterval(repeatInterval);
                repeatInterval = null;
            }
            btn.classList.remove('pressed');
        }

        function startAction(e) {
            e.preventDefault();
            e.stopPropagation();
            action();
            btn.classList.add('pressed');
            if (repeatable) {
                stopRepeat();
                repeatInterval = setInterval(action, 100);
            }
        }

        function endAction(e) {
            e.preventDefault();
            stopRepeat();
        }

        // Touch events
        btn.addEventListener('touchstart', startAction, { passive: false });
        btn.addEventListener('touchend', endAction, { passive: false });
        btn.addEventListener('touchcancel', endAction, { passive: false });

        // Mouse events (fallback for desktop testing)
        btn.addEventListener('mousedown', function (e) {
            e.preventDefault();
            action();
            btn.classList.add('pressed');
            if (repeatable) {
                stopRepeat();
                repeatInterval = setInterval(action, 100);
            }
        });
        btn.addEventListener('mouseup', endAction);
        btn.addEventListener('mouseleave', stopRepeat);
    }

    addTouchHandler('btn-left', moveLeft, true);
    addTouchHandler('btn-right', moveRight, true);
    addTouchHandler('btn-rotate', rotate, false);
    addTouchHandler('btn-soft-drop', softDrop, true);
    addTouchHandler('btn-hard-drop', hardDrop, false);

    // ───────────────────── input: swipe on document ─────────────────────
    (function () {
        let touchStartX = 0;
        let touchStartY = 0;
        let touchStartTime = 0;
        let swipeTracking = false;

        const SWIPE_THRESHOLD = 30;
        const TAP_THRESHOLD = 15;
        const TAP_TIME = 250;

        function isInteractive(el) {
            return el.closest('button, a, details, summary, .diff-btn, .how-to-play, .touch-controls');
        }

        function isGameArea(el) {
            // Do NOT include .overlay — we need click/touchend to reach the
            // overlay's own handlers to start/restart the game.
            return el.closest('.game-area, #board');
        }

        document.addEventListener('touchstart', function (e) {
            if (isInteractive(e.target)) return;
            // When no game is running, overlays are visible — let their own
            // handlers fire instead of swallowing the event here.
            if (!running) { swipeTracking = false; return; }
            // Only prevent default and track swipes on the game area
            if (isGameArea(e.target)) {
                e.preventDefault();
                swipeTracking = true;
            } else {
                swipeTracking = false;
                return; // allow normal scrolling outside game area
            }
            const touch = e.touches[0];
            touchStartX = touch.clientX;
            touchStartY = touch.clientY;
            touchStartTime = Date.now();
        }, { passive: false });

        document.addEventListener('touchmove', function (e) {
            if (!swipeTracking) return;
            if (isInteractive(e.target)) return;
            e.preventDefault();
        }, { passive: false });

        document.addEventListener('touchend', function (e) {
            if (!swipeTracking) return;
            if (isInteractive(e.target)) return;
            if (!running) return;
            e.preventDefault();
            swipeTracking = false;

            const touch = e.changedTouches[0];
            const dx = touch.clientX - touchStartX;
            const dy = touch.clientY - touchStartY;
            const absDx = Math.abs(dx);
            const absDy = Math.abs(dy);
            const elapsed = Date.now() - touchStartTime;

            if (absDx < TAP_THRESHOLD && absDy < TAP_THRESHOLD && elapsed < TAP_TIME) {
                hardDrop();
                return;
            }

            if (absDx > absDy && absDx > SWIPE_THRESHOLD) {
                if (dx < 0) moveLeft(); else moveRight();
            } else if (absDy > SWIPE_THRESHOLD) {
                if (dy < 0) rotate(); else softDrop();
            }
        }, { passive: false });
    })();

    // ───────────────────── initial draw ─────────────────────
    initGame();
    drawBoard();
})();
