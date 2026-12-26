import Phaser from 'phaser';

(() => {
    'use strict';

    // The board is 24×16 on wide screens and 16×24 (same cells, transposed)
    // on upright ones, whichever gives the bigger cells.
    const LONG_SIDE = 24;
    const SHORT_SIDE = 16;
    const MINE_COUNT = 60;
    const MIN_CELL = 14;
    const MAX_CELL = 80;
    const TOUCH_HOLD_DELAY_MS = window.matchMedia('(max-width: 640px)').matches ? 260 : 300;
    const TOUCH_CANCEL_MOVE_PX = window.matchMedia('(max-width: 640px)').matches ? 11 : 13;
    const TOUCH_CANCEL_MOVE_SQ = TOUCH_CANCEL_MOVE_PX * TOUCH_CANCEL_MOVE_PX;

    const NUMBER_COLORS = {
        1: '#1d4ed8',
        2: '#15803d',
        3: '#e11d48',
        4: '#7c2d12',
        5: '#991b1b',
        6: '#0e7490',
        7: '#111111',
        8: '#6b7280'
    };

    const stageEl = document.getElementById('game-stage');
    const playEl = document.querySelector('.stage-play');

    // The whole space between the score row and the hint.
    function playArea() {
        const style = getComputedStyle(playEl);
        return {
            w: playEl.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
            h: playEl.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
        };
    }

    function wantPortraitBoard() {
        const area = playArea();
        return Math.min(area.w / SHORT_SIDE, area.h / LONG_SIDE) > Math.min(area.w / LONG_SIDE, area.h / SHORT_SIDE);
    }

    const mineCounterEl = document.getElementById('mine-counter');
    const timerEl = document.getElementById('timer');
    const overlayEl = document.getElementById('overlay');
    const overlayMsgEl = document.getElementById('overlay-message');
    const overlayTimeEl = document.getElementById('overlay-time');
    const playAgainBtn = document.getElementById('play-again-btn');

    let activeScene = null;

    class MinesweeperScene extends Phaser.Scene {
        constructor() {
            super('MinesweeperScene');

            this.board = [];
            this.boardLayer = null;
            this.timerEvent = null;
            this.touchHold = null;

            this.gameStarted = false;
            this.gameOver = false;
            this.flagsPlaced = 0;
            this.seconds = 0;
            this.revealedCount = 0;
            this.totalSafe = LONG_SIDE * SHORT_SIDE - MINE_COUNT;
            this.cellSize = 32;
            this.cols = LONG_SIDE;
            this.rows = SHORT_SIDE;
        }

        create() {
            activeScene = this;

            this.cameras.main.setBackgroundColor('#ffffff');
            if (this.input.mouse) {
                this.input.mouse.disableContextMenu();
            }

            this.input.on('gameobjectdown', this.onCellDown, this);
            this.input.on('gameobjectup', this.onCellUp, this);
            this.input.on('gameobjectout', this.onCellOut, this);
            this.input.on('pointerup', this.onPointerUp, this);
            this.input.on('pointermove', this.onPointerMove, this);

            this.newGame();
        }

        computeCellSize() {
            const area = playArea();
            const size = Math.floor(Math.min(area.w / this.cols, area.h / this.rows));
            return Phaser.Math.Clamp(size, MIN_CELL, MAX_CELL);
        }

        applyOrientation() {
            const portrait = wantPortraitBoard();
            const cols = portrait ? SHORT_SIDE : LONG_SIDE;
            const rows = portrait ? LONG_SIDE : SHORT_SIDE;
            if (cols === this.cols && rows === this.rows) return;

            // Transpose the board in place of the old one. Neighbours stay
            // neighbours, so a game in progress carries on unchanged.
            const old = this.board;
            this.cols = cols;
            this.rows = rows;
            if (!old.length) return;
            const next = [];
            for (let r = 0; r < rows; r++) {
                const row = [];
                for (let c = 0; c < cols; c++) {
                    const cell = old[c][r];
                    cell.row = r;
                    cell.col = c;
                    row.push(cell);
                }
                next.push(row);
            }
            this.board = next;
        }

        initBoardData() {
            this.board = [];
            for (let r = 0; r < this.rows; r++) {
                const row = [];
                for (let c = 0; c < this.cols; c++) {
                    row.push({
                        row: r,
                        col: c,
                        mine: false,
                        revealed: false,
                        flagged: false,
                        adjacent: 0,
                        hitMine: false,
                        rect: null,
                        label: null
                    });
                }
                this.board.push(row);
            }
        }

        buildBoardVisual() {
            this.cellSize = this.computeCellSize();
            const width = this.cols * this.cellSize;
            const height = this.rows * this.cellSize;

            if (this.scale.width !== width || this.scale.height !== height) {
                this.scale.resize(width, height);
            }

            if (this.boardLayer) {
                this.boardLayer.destroy(true);
            }

            this.boardLayer = this.add.container(0, 0);
            const stroke = Math.max(2, Math.floor(this.cellSize * 0.08));

            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    const cell = this.board[r][c];
                    const x = c * this.cellSize;
                    const y = r * this.cellSize;

                    const rect = this.add.rectangle(x, y, this.cellSize, this.cellSize, 0xfff7e6);
                    rect.setOrigin(0, 0);
                    rect.setStrokeStyle(stroke, 0x111111, 1);
                    rect.setInteractive(new Phaser.Geom.Rectangle(0, 0, this.cellSize, this.cellSize), Phaser.Geom.Rectangle.Contains);

                    const label = this.add.text(x + this.cellSize / 2, y + this.cellSize / 2, '', {
                        fontFamily: 'Inter, sans-serif',
                        fontStyle: '800',
                        fontSize: `${Math.max(11, Math.floor(this.cellSize * 0.52))}px`,
                        color: '#111111'
                    });
                    label.setOrigin(0.5, 0.5);

                    rect.cellData = cell;
                    cell.rect = rect;
                    cell.label = label;

                    this.boardLayer.add(rect);
                    this.boardLayer.add(label);
                }
            }

            // The outside edge is half off the canvas, so draw it at double width.
            const edge = this.add.rectangle(0, 0, width, height).setOrigin(0, 0);
            edge.setStrokeStyle(stroke * 2, 0x111111, 1);
            this.boardLayer.add(edge);
        }

        relayout() {
            const portrait = wantPortraitBoard();
            if (portrait === (this.cols === SHORT_SIDE) && this.computeCellSize() === this.cellSize) {
                this.scale.updateBounds(); // same size, but it may have moved
                return;
            }
            this.cancelTouchHold(false);
            this.applyOrientation();
            this.buildBoardVisual();
            this.refreshAllCells();
        }

        refreshAllCells() {
            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    this.refreshCell(this.board[r][c]);
                }
            }
        }

        refreshCell(cell) {
            if (!cell.rect || !cell.label) return;

            cell.rect.setScale(1);
            cell.rect.setAlpha(1);
            cell.label.setText('');

            if (cell.revealed) {
                if (cell.mine) {
                    if (cell.hitMine) {
                        cell.rect.setFillStyle(0xffb3a8, 1);
                    } else {
                        cell.rect.setFillStyle(0xffe0db, 1);
                    }
                    cell.label.setText('💣');
                    cell.label.setColor('#111111');
                } else {
                    cell.rect.setFillStyle(0xffffff, 1);
                    if (cell.adjacent > 0) {
                        cell.label.setText(String(cell.adjacent));
                        cell.label.setColor(NUMBER_COLORS[cell.adjacent] || '#111111');
                    }
                }
                return;
            }

            if (cell.flagged) {
                cell.rect.setFillStyle(0xfff1d6, 1);
                cell.label.setText('🚩');
                cell.label.setColor('#111111');
                return;
            }

            cell.rect.setFillStyle(0xfff7e6, 1);
        }

        updateMineCounter() {
            const remaining = MINE_COUNT - this.flagsPlaced;
            mineCounterEl.textContent = `💣 ${remaining}`;
        }

        resetTimer() {
            this.seconds = 0;
            timerEl.textContent = '⏱ 000';
        }

        startTimer() {
            if (this.timerEvent) return;
            this.timerEvent = this.time.addEvent({
                delay: 1000,
                loop: true,
                callback: () => {
                    this.seconds += 1;
                    timerEl.textContent = `⏱ ${String(this.seconds).padStart(3, '0')}`;
                }
            });
        }

        stopTimer() {
            if (this.timerEvent) {
                this.timerEvent.remove(false);
                this.timerEvent = null;
            }
        }

        forNeighbors(row, col, fn) {
            for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                    if (dr === 0 && dc === 0) continue;
                    const nr = row + dr;
                    const nc = col + dc;
                    if (nr >= 0 && nr < this.rows && nc >= 0 && nc < this.cols) {
                        fn(nr, nc);
                    }
                }
            }
        }

        placeMines(safeRow, safeCol) {
            const safeCells = new Set();

            for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                    const nr = safeRow + dr;
                    const nc = safeCol + dc;
                    if (nr >= 0 && nr < this.rows && nc >= 0 && nc < this.cols) {
                        safeCells.add(nr * this.cols + nc);
                    }
                }
            }

            let placed = 0;
            while (placed < MINE_COUNT) {
                const row = Math.floor(Math.random() * this.rows);
                const col = Math.floor(Math.random() * this.cols);
                const cell = this.board[row][col];
                const flat = row * this.cols + col;

                if (!cell.mine && !safeCells.has(flat)) {
                    cell.mine = true;
                    placed += 1;
                }
            }

            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    const cell = this.board[r][c];
                    if (cell.mine) continue;
                    let count = 0;
                    this.forNeighbors(r, c, (nr, nc) => {
                        if (this.board[nr][nc].mine) count += 1;
                    });
                    cell.adjacent = count;
                }
            }
        }

        revealFlood(startRow, startCol) {
            const stack = [[startRow, startCol]];

            while (stack.length > 0) {
                const pair = stack.pop();
                const row = pair[0];
                const col = pair[1];
                const cell = this.board[row][col];

                if (cell.revealed || cell.flagged || cell.mine) continue;

                cell.revealed = true;
                this.revealedCount += 1;
                this.refreshCell(cell);

                if (cell.adjacent !== 0) continue;

                this.forNeighbors(row, col, (nr, nc) => {
                    const neighbor = this.board[nr][nc];
                    if (!neighbor.revealed && !neighbor.flagged && !neighbor.mine) {
                        stack.push([nr, nc]);
                    }
                });
            }
        }

        handleReveal(cell) {
            if (this.gameOver || cell.revealed || cell.flagged) return;

            if (!this.gameStarted) {
                this.gameStarted = true;
                this.placeMines(cell.row, cell.col);
                this.startTimer();
            }

            if (window.minesSound && window.minesSound.play) {
                window.minesSound.play('click');
            }

            if (cell.mine) {
                this.loseGame(cell);
                return;
            }

            this.revealFlood(cell.row, cell.col);
            this.checkWin();
        }

        // Clicking a revealed number whose flags are all placed clears the
        // rest of its neighbours.
        handleChord(cell) {
            if (this.gameOver || !cell.revealed || cell.mine || cell.adjacent === 0) return;

            let flags = 0;
            const hidden = [];
            this.forNeighbors(cell.row, cell.col, (nr, nc) => {
                const n = this.board[nr][nc];
                if (n.flagged) flags += 1;
                else if (!n.revealed) hidden.push(n);
            });
            if (flags !== cell.adjacent || hidden.length === 0) return;

            if (window.minesSound && window.minesSound.play) {
                window.minesSound.play('click');
            }

            const hitMine = hidden.find((n) => n.mine);
            if (hitMine) {
                this.loseGame(hitMine);
                return;
            }
            for (const n of hidden) {
                this.revealFlood(n.row, n.col);
            }
            this.checkWin();
        }

        handleFlag(cell) {
            if (this.gameOver || cell.revealed) return;

            cell.flagged = !cell.flagged;
            this.flagsPlaced += cell.flagged ? 1 : -1;

            this.refreshCell(cell);
            this.updateMineCounter();

            if (window.minesSound && window.minesSound.play) {
                window.minesSound.play('click');
            }
        }

        checkWin() {
            if (this.revealedCount !== this.totalSafe) return;

            this.gameOver = true;
            this.stopTimer();

            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    const cell = this.board[r][c];
                    if (cell.mine && !cell.flagged) {
                        cell.flagged = true;
                        this.flagsPlaced += 1;
                        this.refreshCell(cell);
                    }
                }
            }

            this.updateMineCounter();
            this.showOverlay(true);
            if (window.HubScores) window.HubScores.report('minesweeper', this.seconds, { lower: true, fmt: 'time' });
        }

        loseGame(hitCell) {
            this.gameOver = true;
            this.stopTimer();

            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    const cell = this.board[r][c];
                    if (cell.mine) {
                        cell.revealed = true;
                    }
                }
            }

            hitCell.hitMine = true;
            this.refreshAllCells();
            this.showOverlay(false);
        }

        showOverlay(won) {
            if (won) {
                overlayMsgEl.textContent = 'You Win! 🎉';
                overlayMsgEl.style.color = '#4caf50';
            } else {
                overlayMsgEl.textContent = 'Game Over 💥';
                overlayMsgEl.style.color = '#e74c3c';
            }

            overlayTimeEl.textContent = `Time: ${this.seconds} second${this.seconds === 1 ? '' : 's'}`;
            overlayEl.classList.add('active');

            if (window.minesSound && window.minesSound.play && !won) {
                window.minesSound.play('alert');
            }
        }

        beginTouchHold(pointer, gameObject, cell) {
            if (cell.revealed) return;

            this.cancelTouchHold(false);

            gameObject.setFillStyle(0xffe0c1, 1);
            gameObject.setScale(0.92);

            this.touchHold = {
                pointerId: pointer.id,
                cell,
                gameObject,
                fired: false,
                timer: this.time.delayedCall(TOUCH_HOLD_DELAY_MS, () => {
                    if (!this.touchHold || this.touchHold.pointerId !== pointer.id) return;
                    this.touchHold.fired = true;
                    this.touchHold.gameObject.setScale(1);
                    this.handleFlag(cell);
                })
            };
        }

        cancelTouchHold(resetVisual) {
            if (!this.touchHold) return;

            if (this.touchHold.timer) {
                this.touchHold.timer.remove(false);
            }

            if (resetVisual !== false && this.touchHold.cell) {
                this.refreshCell(this.touchHold.cell);
            }

            this.touchHold = null;
        }

        onCellDown(pointer, gameObject) {
            if (!gameObject || !gameObject.cellData) return;

            const cell = gameObject.cellData;
            if (this.gameOver) return;

            if (pointer.rightButtonDown()) {
                this.handleFlag(cell);
                return;
            }

            if (cell.revealed) {
                this.handleChord(cell);
                return;
            }

            if (pointer.wasTouch) {
                this.beginTouchHold(pointer, gameObject, cell);
                return;
            }

            this.handleReveal(cell);
        }

        onCellUp(pointer, gameObject) {
            if (!pointer.wasTouch || !gameObject || !gameObject.cellData) return;
            if (!this.touchHold || this.touchHold.pointerId !== pointer.id) return;

            const hold = this.touchHold;
            const sameCell = gameObject.cellData === hold.cell;
            const shouldReveal = sameCell && !hold.fired;

            this.cancelTouchHold(true);

            if (shouldReveal) {
                this.handleReveal(gameObject.cellData);
            }
        }

        onCellOut(pointer, gameObject) {
            if (!pointer.wasTouch || !gameObject || !gameObject.cellData) return;
            if (!this.touchHold || this.touchHold.pointerId !== pointer.id) return;
            if (gameObject.cellData !== this.touchHold.cell) return;

            this.cancelTouchHold(true);
        }

        onPointerUp(pointer) {
            if (!pointer.wasTouch) return;
            if (!this.touchHold || this.touchHold.pointerId !== pointer.id) return;

            this.cancelTouchHold(true);
        }

        onPointerMove(pointer) {
            if (!pointer.wasTouch) return;
            if (!this.touchHold || this.touchHold.pointerId !== pointer.id) return;

            const dx = pointer.x - pointer.downX;
            const dy = pointer.y - pointer.downY;
            if (dx * dx + dy * dy > TOUCH_CANCEL_MOVE_SQ) {
                this.cancelTouchHold(true);
            }
        }

        newGame() {
            this.cancelTouchHold(false);
            this.stopTimer();

            this.gameStarted = false;
            this.gameOver = false;
            this.flagsPlaced = 0;
            this.revealedCount = 0;

            this.resetTimer();
            this.updateMineCounter();
            overlayEl.classList.remove('active');

            this.board = [];
            this.applyOrientation();
            this.initBoardData();
            this.buildBoardVisual();
            this.refreshAllCells();
        }
    }

    const initialCellSize = 32;
    const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: stageEl,
        width: LONG_SIDE * initialCellSize,
        height: SHORT_SIDE * initialCellSize,
        backgroundColor: '#ffffff',
        antialias: true,
        input: {
            mouse: { capture: true },
            touch: { capture: true }
        },
        scene: [MinesweeperScene]
    });

    // The space changes with the window, full screen and the rows around it.
    // (Not while a turned phone is showing the "turn upright" card.)
    new ResizeObserver(() => {
        if (activeScene && !window.__landscapeBlocked) activeScene.relayout();
    }).observe(playEl);
    // The board can move without changing size; measure it again before a press.
    ['mousedown', 'touchstart'].forEach((type) => {
        stageEl.addEventListener(type, () => game.scale.updateBounds(), { capture: true, passive: true });
    });

    playAgainBtn.addEventListener('click', () => {
        if (activeScene) {
            activeScene.newGame();
        }
    });

    window.__minesPhaserGame = game;
})();
