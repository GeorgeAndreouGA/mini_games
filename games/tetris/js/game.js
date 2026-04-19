import Phaser from 'phaser';

(() => {
    'use strict';

    const TOUCH_DEVICE = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || window.matchMedia('(pointer: coarse)').matches;

    const COLS = 20;
    const ROWS = TOUCH_DEVICE ? 24 : 16;
    const LINE_SCORES = [0, 100, 300, 500, 800];

    const COLORS = {
        I: '#00f0f0',
        O: '#f0f000',
        T: '#a000f0',
        S: '#00f000',
        Z: '#f00000',
        L: '#f0a000',
        J: '#0000f0'
    };

    const SHAPES = {
        I: [
            [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
            [[0,0,1,0],[0,0,1,0],[0,0,1,0],[0,0,1,0]],
            [[0,0,0,0],[0,0,0,0],[1,1,1,1],[0,0,0,0]],
            [[0,1,0,0],[0,1,0,0],[0,1,0,0],[0,1,0,0]]
        ],
        O: [
            [[1,1],[1,1]],
            [[1,1],[1,1]],
            [[1,1],[1,1]],
            [[1,1],[1,1]]
        ],
        T: [
            [[0,1,0],[1,1,1],[0,0,0]],
            [[0,1,0],[0,1,1],[0,1,0]],
            [[0,0,0],[1,1,1],[0,1,0]],
            [[0,1,0],[1,1,0],[0,1,0]]
        ],
        S: [
            [[0,1,1],[1,1,0],[0,0,0]],
            [[0,1,0],[0,1,1],[0,0,1]],
            [[0,0,0],[0,1,1],[1,1,0]],
            [[1,0,0],[1,1,0],[0,1,0]]
        ],
        Z: [
            [[1,1,0],[0,1,1],[0,0,0]],
            [[0,0,1],[0,1,1],[0,1,0]],
            [[0,0,0],[1,1,0],[0,1,1]],
            [[0,1,0],[1,1,0],[1,0,0]]
        ],
        L: [
            [[0,0,1],[1,1,1],[0,0,0]],
            [[0,1,0],[0,1,0],[0,1,1]],
            [[0,0,0],[1,1,1],[1,0,0]],
            [[1,1,0],[0,1,0],[0,1,0]]
        ],
        J: [
            [[1,0,0],[1,1,1],[0,0,0]],
            [[0,1,1],[0,1,0],[0,1,0]],
            [[0,0,0],[1,1,1],[0,0,1]],
            [[0,1,0],[0,1,0],[1,1,0]]
        ]
    };

    const PIECE_NAMES = Object.keys(SHAPES);

    const BASE_SPEED = 1000;
    const SPEED_STEP = 100;
    const START_LEVEL = 1;

    const BLOCK = 30;
    const BOARD_W = COLS * BLOCK;
    const BOARD_H = ROWS * BLOCK;

    const stageEl = document.getElementById('game-stage');
    const nextCanvas = document.getElementById('next-piece');
    const nextCtx = nextCanvas.getContext('2d');

    document.documentElement.style.setProperty('--tetris-board-aspect', `${COLS} / ${ROWS}`);
    document.documentElement.style.setProperty('--tetris-board-aspect-num', String(COLS / ROWS));

    const startOverlay = document.getElementById('start-overlay');
    const goOverlay = document.getElementById('gameover-overlay');

    const scoreEl = document.getElementById('score');
    const levelEl = document.getElementById('level');
    const linesEl = document.getElementById('lines');
    const finalScoreEl = document.getElementById('final-score');
    const finalLevelEl = document.getElementById('final-level');
    const finalLinesEl = document.getElementById('final-lines');
    const playAgainBtn = document.getElementById('play-again-btn');

    let activeScene = null;

    function playSound(name) {
        if (window.tetrisSound && window.tetrisSound.play) {
            window.tetrisSound.play(name);
        }
    }

    class TetrisScene extends Phaser.Scene {
        constructor() {
            super('TetrisScene');

            this.board = [];
            this.score = 0;
            this.level = START_LEVEL;
            this.linesCleared = 0;

            this.current = null;
            this.next = null;
            this.bag = null;

            this.dropInterval = BASE_SPEED;
            this.dropTimer = 0;

            this.running = false;
            this.animatingRows = null;
            this.animElapsed = 0;

            this.graphics = null;
        }

        create() {
            activeScene = this;
            this.graphics = this.add.graphics();
            this.cameras.main.setBackgroundColor('#111111');

            this.initGameState();
            this.drawBoard();
        }

        shuffleArray(arr) {
            for (let i = arr.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [arr[i], arr[j]] = [arr[j], arr[i]];
            }
            return arr;
        }

        nextFromBag() {
            if (!this.bag || this.bag.length === 0) {
                this.bag = this.shuffleArray([...PIECE_NAMES]);
            }
            return this.bag.pop();
        }

        makePiece(name) {
            const shape = SHAPES[name];
            const size = shape[0].length;
            return {
                name,
                rotation: 0,
                matrix: shape[0],
                x: Math.floor((COLS - size) / 2),
                y: 0
            };
        }

        getMatrix(piece, rot) {
            return SHAPES[piece.name][rot];
        }

        collides(piece, mx, my, matrix) {
            matrix = matrix || piece.matrix;
            const px = (mx !== undefined) ? mx : piece.x;
            const py = (my !== undefined) ? my : piece.y;

            for (let r = 0; r < matrix.length; r++) {
                for (let c = 0; c < matrix[r].length; c++) {
                    if (!matrix[r][c]) continue;
                    const bx = px + c;
                    const by = py + r;
                    if (bx < 0 || bx >= COLS || by >= ROWS) return true;
                    if (by >= 0 && this.board[by][bx]) return true;
                }
            }
            return false;
        }

        initGameState() {
            this.board = Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
            this.score = 0;
            this.level = START_LEVEL;
            this.linesCleared = 0;
            this.dropInterval = Math.max(50, BASE_SPEED - (this.level - 1) * SPEED_STEP);
            this.dropTimer = 0;
            this.animatingRows = null;
            this.animElapsed = 0;
            this.bag = null;
            this.current = this.makePiece(this.nextFromBag());
            this.next = this.makePiece(this.nextFromBag());
            this.updateHUD();
            this.drawNextPreview();
        }

        startGame() {
            this.initGameState();
            startOverlay.classList.add('hidden');
            goOverlay.classList.add('hidden');
            this.running = true;
            playSound('click');
        }

        gameOver() {
            this.running = false;
            finalScoreEl.textContent = String(this.score);
            finalLevelEl.textContent = String(this.level);
            finalLinesEl.textContent = String(this.linesCleared);
            goOverlay.classList.remove('hidden');
        }

        updateHUD() {
            scoreEl.textContent = String(this.score);
            levelEl.textContent = String(this.level);
            linesEl.textContent = String(this.linesCleared);
        }

        drawBlock(g, x, y, color) {
            g.fillStyle(Phaser.Display.Color.HexStringToColor(color).color, 1);
            g.fillRect(x * BLOCK + 1, y * BLOCK + 1, BLOCK - 2, BLOCK - 2);
            g.fillStyle(0xffffff, 0.18);
            g.fillRect(x * BLOCK + 1, y * BLOCK + 1, BLOCK - 2, 3);
            g.fillRect(x * BLOCK + 1, y * BLOCK + 1, 3, BLOCK - 2);
        }

        drawBoard() {
            const g = this.graphics;
            g.clear();

            g.fillStyle(0x111111, 1);
            g.fillRect(0, 0, BOARD_W, BOARD_H);

            g.lineStyle(1, 0xffffff, 0.04);
            for (let c = 1; c < COLS; c++) {
                g.beginPath();
                g.moveTo(c * BLOCK, 0);
                g.lineTo(c * BLOCK, BOARD_H);
                g.strokePath();
            }
            for (let r = 1; r < ROWS; r++) {
                g.beginPath();
                g.moveTo(0, r * BLOCK);
                g.lineTo(BOARD_W, r * BLOCK);
                g.strokePath();
            }

            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    if (!this.board[r][c]) continue;
                    if (this.animatingRows && this.animatingRows.includes(r)) {
                        this.drawBlock(g, c, r, '#ffffff');
                    } else {
                        this.drawBlock(g, c, r, COLORS[this.board[r][c]]);
                    }
                }
            }

            if (this.current && !this.animatingRows) {
                let ghostY = this.current.y;
                while (!this.collides(this.current, this.current.x, ghostY + 1)) ghostY++;
                const m = this.current.matrix;
                g.fillStyle(0xffffff, 0.1);
                for (let r = 0; r < m.length; r++) {
                    for (let c = 0; c < m[r].length; c++) {
                        if (!m[r][c]) continue;
                        const bx = this.current.x + c;
                        const by = ghostY + r;
                        if (by >= 0) {
                            g.fillRect(bx * BLOCK + 1, by * BLOCK + 1, BLOCK - 2, BLOCK - 2);
                        }
                    }
                }
            }

            if (this.current && !this.animatingRows) {
                const m = this.current.matrix;
                for (let r = 0; r < m.length; r++) {
                    for (let c = 0; c < m[r].length; c++) {
                        if (!m[r][c]) continue;
                        const bx = this.current.x + c;
                        const by = this.current.y + r;
                        if (by >= 0) {
                            this.drawBlock(g, bx, by, COLORS[this.current.name]);
                        }
                    }
                }
            }
        }

        drawNextPreview() {
            const size = 28;
            nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
            if (!this.next) return;

            const m = SHAPES[this.next.name][0];
            const dim = m.length;
            const ox = Math.floor((nextCanvas.width / size - dim) / 2);
            const oy = Math.floor((nextCanvas.height / size - dim) / 2);

            for (let r = 0; r < dim; r++) {
                for (let c = 0; c < dim; c++) {
                    if (!m[r][c]) continue;
                    nextCtx.fillStyle = COLORS[this.next.name];
                    nextCtx.fillRect((ox + c) * size + 1, (oy + r) * size + 1, size - 2, size - 2);
                    nextCtx.fillStyle = 'rgba(255,255,255,0.18)';
                    nextCtx.fillRect((ox + c) * size + 1, (oy + r) * size + 1, size - 2, 3);
                    nextCtx.fillRect((ox + c) * size + 1, (oy + r) * size + 1, 3, size - 2);
                }
            }
        }

        spawnNext() {
            this.current = this.makePiece(this.next.name);
            this.next = this.makePiece(this.nextFromBag());
            if (this.collides(this.current)) {
                this.gameOver();
            }
            this.drawNextPreview();
        }

        lockPiece() {
            const m = this.current.matrix;
            for (let r = 0; r < m.length; r++) {
                for (let c = 0; c < m[r].length; c++) {
                    if (!m[r][c]) continue;
                    const bx = this.current.x + c;
                    const by = this.current.y + r;
                    if (by < 0) {
                        this.gameOver();
                        return;
                    }
                    this.board[by][bx] = this.current.name;
                }
            }
            this.checkLines();
        }

        checkLines() {
            const full = [];
            for (let r = 0; r < ROWS; r++) {
                if (this.board[r].every((cell) => cell !== 0)) full.push(r);
            }

            if (full.length === 0) {
                this.spawnNext();
                return;
            }

            this.animatingRows = full;
            this.animElapsed = 0;
        }

        clearRows(rows) {
            rows.sort((a, b) => a - b);
            for (const r of rows) {
                this.board.splice(r, 1);
                this.board.unshift(new Array(COLS).fill(0));
            }

            const count = rows.length;
            if (count > 0) playSound('line');
            const pts = LINE_SCORES[count] * this.level;
            this.score += pts;
            this.linesCleared += count;
            this.level = START_LEVEL + Math.floor(this.linesCleared / 10);
            this.dropInterval = Math.max(50, BASE_SPEED - (this.level - 1) * SPEED_STEP);
            this.updateHUD();
            this.spawnNext();
        }

        moveLeft() {
            if (!this.running || this.animatingRows) return;
            if (!this.collides(this.current, this.current.x - 1, this.current.y)) {
                this.current.x--;
            }
        }

        moveRight() {
            if (!this.running || this.animatingRows) return;
            if (!this.collides(this.current, this.current.x + 1, this.current.y)) {
                this.current.x++;
            }
        }

        rotate() {
            if (!this.running || this.animatingRows) return;

            const newRot = (this.current.rotation + 1) % 4;
            const newMatrix = this.getMatrix(this.current, newRot);
            let rotated = false;

            if (!this.collides(this.current, this.current.x, this.current.y, newMatrix)) {
                this.current.rotation = newRot;
                this.current.matrix = newMatrix;
                rotated = true;
            } else if (!this.collides(this.current, this.current.x - 1, this.current.y, newMatrix)) {
                this.current.x--;
                this.current.rotation = newRot;
                this.current.matrix = newMatrix;
                rotated = true;
            } else if (!this.collides(this.current, this.current.x + 1, this.current.y, newMatrix)) {
                this.current.x++;
                this.current.rotation = newRot;
                this.current.matrix = newMatrix;
                rotated = true;
            }

            if (rotated) playSound('rotate');
        }

        softDrop() {
            if (!this.running || this.animatingRows) return;
            if (!this.collides(this.current, this.current.x, this.current.y + 1)) {
                this.current.y++;
                this.score += 1;
                this.updateHUD();
            }
        }

        hardDrop() {
            if (!this.running || this.animatingRows) return;
            let dist = 0;
            while (!this.collides(this.current, this.current.x, this.current.y + dist + 1)) dist++;
            this.current.y += dist;
            this.score += dist * 2;
            this.updateHUD();
            this.lockPiece();
            this.dropTimer = 0;
        }

        update(_time, delta) {
            if (!this.running) {
                this.drawBoard();
                return;
            }

            if (this.animatingRows) {
                this.animElapsed += delta;
                if (this.animElapsed > 200) {
                    this.clearRows(this.animatingRows);
                    this.animatingRows = null;
                }
                this.drawBoard();
                return;
            }

            this.dropTimer += delta;
            if (this.dropTimer >= this.dropInterval) {
                this.dropTimer = 0;
                if (!this.collides(this.current, this.current.x, this.current.y + 1)) {
                    this.current.y++;
                } else {
                    this.lockPiece();
                }
            }

            this.drawBoard();
        }
    }

    const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: stageEl,
        width: BOARD_W,
        height: BOARD_H,
        backgroundColor: '#111111',
        antialias: false,
        scene: [TetrisScene]
    });

    function withScene(fn) {
        if (!activeScene) return;
        fn(activeScene);
    }

    if (TOUCH_DEVICE) {
        document.body.classList.add('has-touch');
    }

    function startGameFromOverlay(e) {
        if (e) e.preventDefault();
        withScene((scene) => scene.startGame());
    }

    startOverlay.addEventListener('click', startGameFromOverlay);
    startOverlay.addEventListener('touchend', startGameFromOverlay, { passive: false });

    goOverlay.addEventListener('click', function (e) {
        if (e.target === goOverlay || e.target.closest('.overlay-content')) {
            startGameFromOverlay(e);
        }
    });

    goOverlay.addEventListener('touchend', function (e) {
        if (e.target === playAgainBtn) return;
        e.preventDefault();
        startGameFromOverlay(e);
    }, { passive: false });

    playAgainBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        startGameFromOverlay(e);
    });

    playAgainBtn.addEventListener('touchend', function (e) {
        e.preventDefault();
        e.stopPropagation();
        startGameFromOverlay(e);
    }, { passive: false });

    document.addEventListener('keydown', function (e) {
        if (e.code === 'Space') {
            if (!startOverlay.classList.contains('hidden') || !goOverlay.classList.contains('hidden')) {
                e.preventDefault();
                startGameFromOverlay(e);
                return;
            }
        }

        withScene((scene) => {
            if (!scene.running) return;

            switch (e.code) {
                case 'ArrowLeft':
                    e.preventDefault();
                    scene.moveLeft();
                    break;
                case 'ArrowRight':
                    e.preventDefault();
                    scene.moveRight();
                    break;
                case 'ArrowUp':
                    e.preventDefault();
                    scene.rotate();
                    break;
                case 'ArrowDown':
                    e.preventDefault();
                    scene.softDrop();
                    break;
                case 'Space':
                    e.preventDefault();
                    scene.hardDrop();
                    break;
            }
        });
    });

    function addTouchHandler(id, action, repeatable) {
        const btn = document.getElementById(id);
        if (!btn) return;

        let repeatInterval = null;
        let repeatDelayTimer = null;
        const HOLD_REPEAT_DELAY = 120;
        const HOLD_REPEAT_INTERVAL = 75;

        function stopRepeat() {
            if (repeatInterval !== null) {
                clearInterval(repeatInterval);
                repeatInterval = null;
            }
            if (repeatDelayTimer !== null) {
                clearTimeout(repeatDelayTimer);
                repeatDelayTimer = null;
            }
            btn.classList.remove('pressed');
        }

        function beginRepeat(scene) {
            if (!repeatable) return;
            stopRepeat();
            repeatDelayTimer = setTimeout(() => {
                repeatInterval = setInterval(() => action(scene), HOLD_REPEAT_INTERVAL);
            }, HOLD_REPEAT_DELAY);
        }

        function startAction(e) {
            e.preventDefault();
            e.stopPropagation();
            withScene((scene) => {
                if (scene.running) {
                    action(scene);
                    btn.classList.add('pressed');
                    beginRepeat(scene);
                }
            });
        }

        function endAction(e) {
            e.preventDefault();
            stopRepeat();
        }

        btn.addEventListener('touchstart', startAction, { passive: false });
        btn.addEventListener('touchend', endAction, { passive: false });
        btn.addEventListener('touchcancel', endAction, { passive: false });

        btn.addEventListener('mousedown', function (e) {
            e.preventDefault();
            withScene((scene) => {
                if (!scene.running) return;
                action(scene);
                btn.classList.add('pressed');
                beginRepeat(scene);
            });
        });
        btn.addEventListener('mouseup', endAction);
        btn.addEventListener('mouseleave', stopRepeat);
    }

    addTouchHandler('btn-left', (scene) => scene.moveLeft(), true);
    addTouchHandler('btn-right', (scene) => scene.moveRight(), true);
    addTouchHandler('btn-rotate', (scene) => scene.rotate(), false);
    addTouchHandler('btn-soft-drop', (scene) => scene.softDrop(), true);
    addTouchHandler('btn-hard-drop', (scene) => scene.hardDrop(), false);

    (function () {
        let touchStartX = 0;
        let touchStartY = 0;
        let touchStartTime = 0;
        let activeTouchId = null;
        let swipeTracking = false;

        const SWIPE_THRESHOLD = Math.max(22, Math.min(34, Math.round(window.innerWidth * 0.075)));
        const TAP_THRESHOLD = Math.max(10, Math.round(SWIPE_THRESHOLD * 0.45));
        const TAP_TIME = 220;
        const AXIS_RATIO = 1.12;

        function findTouchById(touchList, id) {
            for (let i = 0; i < touchList.length; i++) {
                if (touchList[i].identifier === id) return touchList[i];
            }
            return null;
        }

        function resetSwipeTracking() {
            swipeTracking = false;
            activeTouchId = null;
        }

        function isInteractive(el) {
            return el.closest('button, a, details, summary, .how-to-play, .touch-controls');
        }

        function isGameArea(el) {
            return el.closest('.game-area, #game-stage');
        }

        document.addEventListener('touchstart', function (e) {
            if (isInteractive(e.target)) return;
            if (swipeTracking) return;
            withScene((scene) => {
                if (!scene.running) {
                    resetSwipeTracking();
                    return;
                }
                if (isGameArea(e.target)) {
                    e.preventDefault();
                    swipeTracking = true;
                } else {
                    resetSwipeTracking();
                    return;
                }

                const touch = e.changedTouches[0];
                activeTouchId = touch.identifier;
                touchStartX = touch.clientX;
                touchStartY = touch.clientY;
                touchStartTime = Date.now();
            });
        }, { passive: false });

        document.addEventListener('touchmove', function (e) {
            if (!swipeTracking || activeTouchId === null) return;
            if (isInteractive(e.target)) return;
            const touch = findTouchById(e.touches, activeTouchId);
            if (!touch) return;
            e.preventDefault();
        }, { passive: false });

        document.addEventListener('touchend', function (e) {
            if (!swipeTracking || activeTouchId === null) return;

            const touch = findTouchById(e.changedTouches, activeTouchId);
            if (!touch) return;
            if (isInteractive(e.target)) return;

            const dx = touch.clientX - touchStartX;
            const dy = touch.clientY - touchStartY;
            const absDx = Math.abs(dx);
            const absDy = Math.abs(dy);
            const elapsed = Date.now() - touchStartTime;

            resetSwipeTracking();

            withScene((scene) => {
                if (!scene.running) return;

                e.preventDefault();

                if (absDx < TAP_THRESHOLD && absDy < TAP_THRESHOLD && elapsed < TAP_TIME) {
                    scene.hardDrop();
                    return;
                }

                if (absDx > absDy * AXIS_RATIO && absDx > SWIPE_THRESHOLD) {
                    if (dx < 0) scene.moveLeft();
                    else scene.moveRight();
                } else if (absDy > absDx * AXIS_RATIO && absDy > SWIPE_THRESHOLD) {
                    if (dy < 0) scene.rotate();
                    else scene.softDrop();
                }
            });
        }, { passive: false });

        document.addEventListener('touchcancel', function (e) {
            if (!swipeTracking || activeTouchId === null) return;
            const canceled = findTouchById(e.changedTouches, activeTouchId);
            if (!canceled) return;

            resetSwipeTracking();
        }, { passive: true });
    })();

    window.__tetrisPhaserGame = game;
})();
