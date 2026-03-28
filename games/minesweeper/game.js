(function () {
    'use strict';

    // --- Difficulty presets ---
    const DIFFICULTIES = {
        easy:   { cols: 9,  rows: 9,  mines: 10 },
        medium: { cols: 16, rows: 16, mines: 40 },
        hard:   { cols: 30, rows: 16, mines: 99 }
    };

    // --- State ---
    let difficulty = 'easy';
    let cols, rows, mineCount;
    let board;          // 2D array of cell data
    let gameStarted;
    let gameOver;
    let flagsPlaced;
    let timerInterval;
    let seconds;
    let revealedCount;
    let totalSafe;

    // --- DOM refs ---
    const gridEl         = document.getElementById('grid');
    const gridWrapperEl  = document.getElementById('grid-wrapper');
    const mineCounterEl  = document.getElementById('mine-counter');
    const timerEl        = document.getElementById('timer');
    const overlayEl      = document.getElementById('overlay');
    const overlayMsgEl   = document.getElementById('overlay-message');
    const overlayTimeEl  = document.getElementById('overlay-time');
    const playAgainBtn   = document.getElementById('play-again-btn');
    const diffBtns       = document.querySelectorAll('.diff-btn');

    // --- Long-press tracking ---
    let longPressTimer = null;
    let longPressFired = false;
    let touchStartCell = null;
    let longPressHighlightEl = null;

    // --- Init ---
    function init() {
        const preset = DIFFICULTIES[difficulty];
        cols      = preset.cols;
        rows      = preset.rows;
        mineCount = preset.mines;

        gameStarted   = false;
        gameOver      = false;
        flagsPlaced   = 0;
        seconds       = 0;
        revealedCount = 0;
        totalSafe     = cols * rows - mineCount;

        clearInterval(timerInterval);
        timerInterval = null;

        updateMineCounter();
        timerEl.textContent = '\u23F1 000';
        overlayEl.classList.remove('active');

        // Allow horizontal scroll only for hard mode (wide grid)
        gridWrapperEl.style.touchAction = difficulty === 'hard' ? 'pan-x' : 'none';

        buildBoard();
        renderGrid();
    }

    // --- Board construction ---
    function buildBoard() {
        board = [];
        for (let r = 0; r < rows; r++) {
            board[r] = [];
            for (let c = 0; c < cols; c++) {
                board[r][c] = {
                    mine: false,
                    revealed: false,
                    flagged: false,
                    adjacent: 0,
                    el: null
                };
            }
        }
    }

    function placeMines(safeRow, safeCol) {
        // Cells that must stay safe: the clicked cell and its neighbors
        const safeCells = new Set();
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                const nr = safeRow + dr;
                const nc = safeCol + dc;
                if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
                    safeCells.add(nr * cols + nc);
                }
            }
        }

        let placed = 0;
        while (placed < mineCount) {
            const r = Math.floor(Math.random() * rows);
            const c = Math.floor(Math.random() * cols);
            if (!board[r][c].mine && !safeCells.has(r * cols + c)) {
                board[r][c].mine = true;
                placed++;
            }
        }

        // Compute adjacency numbers
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (board[r][c].mine) continue;
                let count = 0;
                forNeighbors(r, c, (nr, nc) => {
                    if (board[nr][nc].mine) count++;
                });
                board[r][c].adjacent = count;
            }
        }
    }

    function forNeighbors(r, c, fn) {
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                const nr = r + dr;
                const nc = c + dc;
                if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
                    fn(nr, nc);
                }
            }
        }
    }

    // --- Compute cell size based on difficulty and viewport ---
    function computeCellSize() {
        const vw = window.innerWidth;
        const isMobile = vw <= 600;

        if (!isMobile) {
            // Desktop: comfortable 34px cells
            return 34;
        }

        // Mobile: fill available width with larger minimum sizes
        const availableWidth = vw - 16; // 8px padding on each side
        const gridBorder = 6; // 3px border on each side of wrapper
        const usableWidth = availableWidth - gridBorder;

        if (difficulty === 'easy') {
            // 9 columns: make cells large, but cap at 48px
            const size = Math.floor(usableWidth / cols);
            return Math.min(Math.max(size, 40), 48);
        } else if (difficulty === 'medium') {
            // 16 columns: fit to screen width with bigger minimum
            const size = Math.floor(usableWidth / cols);
            return Math.max(size, 32);
        } else {
            // Hard: 30 columns, allow horizontal scroll, minimum 30px
            return 30;
        }
    }

    // --- Rendering ---
    function renderGrid() {
        gridEl.innerHTML = '';
        const cellSize = computeCellSize();
        gridEl.style.gridTemplateColumns = `repeat(${cols}, ${cellSize}px)`;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const cellEl = document.createElement('div');
                cellEl.className = 'cell';
                cellEl.style.width = cellSize + 'px';
                cellEl.style.height = cellSize + 'px';
                cellEl.style.fontSize = (cellSize >= 34 ? 15 : cellSize >= 30 ? 14 : 12) + 'px';
                cellEl.dataset.row = r;
                cellEl.dataset.col = c;

                // Mouse events
                cellEl.addEventListener('mousedown', onCellMouseDown);
                cellEl.addEventListener('contextmenu', (e) => e.preventDefault());

                gridEl.appendChild(cellEl);
                board[r][c].el = cellEl;
            }
        }

        // Touch events on the grid (delegated)
        // Remove old listeners by re-cloning is not needed since we rebuild innerHTML
        // Instead we use grid-level delegation set up once (see bottom)
    }

    function updateCellSizes() {
        const cellSize = computeCellSize();
        gridEl.style.gridTemplateColumns = `repeat(${cols}, ${cellSize}px)`;

        const cells = gridEl.querySelectorAll('.cell');
        cells.forEach(cell => {
            cell.style.width  = cellSize + 'px';
            cell.style.height = cellSize + 'px';
            cell.style.fontSize = (cellSize >= 34 ? 15 : cellSize >= 30 ? 14 : 12) + 'px';
        });
    }

    function updateCellDisplay(r, c) {
        const cell = board[r][c];
        const el = cell.el;

        // Reset classes
        el.className = 'cell';
        el.textContent = '';

        if (cell.revealed) {
            el.classList.add('revealed');
            if (cell.mine) {
                el.textContent = '\uD83D\uDCA3';
                el.classList.add('mine-revealed');
            } else if (cell.adjacent > 0) {
                el.textContent = cell.adjacent;
                el.classList.add('n' + cell.adjacent);
            }
        } else if (cell.flagged) {
            el.classList.add('flagged');
            el.textContent = '\uD83D\uDEA9';
        }
    }

    function updateMineCounter() {
        const remaining = mineCount - flagsPlaced;
        mineCounterEl.textContent = '\uD83D\uDCA3 ' + remaining;
    }

    // --- Timer ---
    function startTimer() {
        if (timerInterval) return;
        timerInterval = setInterval(() => {
            seconds++;
            timerEl.textContent = '\u23F1 ' + String(seconds).padStart(3, '0');
        }, 1000);
    }

    function stopTimer() {
        clearInterval(timerInterval);
        timerInterval = null;
    }

    // --- Input handling ---
    function onCellMouseDown(e) {
        e.preventDefault();
        const r = parseInt(e.currentTarget.dataset.row);
        const c = parseInt(e.currentTarget.dataset.col);

        if (e.button === 0) {
            // Left click -> reveal
            handleReveal(r, c);
        } else if (e.button === 2) {
            // Right click -> flag
            handleFlag(r, c);
        }
    }

    // --- Mobile touch handling (delegated on grid) ---
    function getCellFromTouch(touch) {
        const el = document.elementFromPoint(touch.clientX, touch.clientY);
        if (el && el.classList.contains('cell')) {
            return {
                el: el,
                r: parseInt(el.dataset.row),
                c: parseInt(el.dataset.col)
            };
        }
        return null;
    }

    function clearLongPress() {
        clearTimeout(longPressTimer);
        longPressTimer = null;
        if (longPressHighlightEl) {
            longPressHighlightEl.classList.remove('long-press-active');
            longPressHighlightEl = null;
        }
    }

    function onGridTouchStart(e) {
        // Prevent scrolling when touching the grid
        e.preventDefault();

        const touch = e.touches[0];
        // Use target element directly for faster response
        const targetEl = e.target.closest('.cell');
        if (!targetEl) {
            // Fallback to elementFromPoint
            const cellInfo = getCellFromTouch(touch);
            if (!cellInfo) return;
            touchStartCell = { r: cellInfo.r, c: cellInfo.c };
            longPressHighlightEl = cellInfo.el;
        } else {
            const r = parseInt(targetEl.dataset.row);
            const c = parseInt(targetEl.dataset.col);
            touchStartCell = { r, c };
            longPressHighlightEl = targetEl;
        }
        longPressFired = false;

        // Visual feedback: add highlight class immediately
        const hlEl = longPressHighlightEl;
        if (hlEl && !hlEl.classList.contains('revealed')) {
            setTimeout(() => {
                if (longPressHighlightEl === hlEl && !longPressFired) {
                    hlEl.classList.add('long-press-active');
                }
            }, 100);
        }

        longPressTimer = setTimeout(() => {
            longPressFired = true;
            if (longPressHighlightEl) {
                longPressHighlightEl.classList.remove('long-press-active');
                longPressHighlightEl = null;
            }
            if (touchStartCell) {
                handleFlag(touchStartCell.r, touchStartCell.c);
            }
        }, 350);
    }

    function onGridTouchEnd(e) {
        e.preventDefault();
        clearLongPress();

        if (!longPressFired && touchStartCell) {
            handleReveal(touchStartCell.r, touchStartCell.c);
        }
        touchStartCell = null;
        longPressFired = false;
    }

    function onGridTouchMove(e) {
        // Prevent page scrolling while touching the grid
        e.preventDefault();
        // Cancel long press if finger moves more than a small threshold
        clearLongPress();
        touchStartCell = null;
    }

    // --- Game actions ---
    function handleReveal(r, c) {
        if (gameOver) return;
        const cell = board[r][c];
        if (cell.revealed || cell.flagged) return;

        // First click: place mines ensuring safety
        if (!gameStarted) {
            gameStarted = true;
            placeMines(r, c);
            startTimer();
        }

        if (cell.mine) {
            // Hit a mine
            loseGame(r, c);
            return;
        }

        reveal(r, c);
        checkWin();
    }

    function handleFlag(r, c) {
        if (gameOver) return;
        const cell = board[r][c];
        if (cell.revealed) return;

        if (cell.flagged) {
            cell.flagged = false;
            flagsPlaced--;
        } else {
            cell.flagged = true;
            flagsPlaced++;
        }

        updateCellDisplay(r, c);
        updateMineCounter();
    }

    function reveal(r, c) {
        const cell = board[r][c];
        if (cell.revealed || cell.flagged || cell.mine) return;

        cell.revealed = true;
        revealedCount++;
        updateCellDisplay(r, c);

        // Flood fill if zero adjacent mines
        if (cell.adjacent === 0) {
            forNeighbors(r, c, (nr, nc) => {
                reveal(nr, nc);
            });
        }
    }

    function checkWin() {
        if (revealedCount === totalSafe) {
            gameOver = true;
            stopTimer();

            // Flag all remaining mines
            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    if (board[r][c].mine && !board[r][c].flagged) {
                        board[r][c].flagged = true;
                        flagsPlaced++;
                        updateCellDisplay(r, c);
                    }
                }
            }
            updateMineCounter();

            showOverlay(true);
        }
    }

    function loseGame(hitRow, hitCol) {
        gameOver = true;
        stopTimer();

        // Reveal all mines
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (board[r][c].mine) {
                    board[r][c].revealed = true;
                    updateCellDisplay(r, c);
                }
            }
        }

        // Highlight the clicked mine
        board[hitRow][hitCol].el.classList.add('mine-hit');

        showOverlay(false);
    }

    function showOverlay(won) {
        if (won) {
            overlayMsgEl.textContent = 'You Win! \uD83C\uDF89';
            overlayMsgEl.style.color = '#4caf50';
        } else {
            overlayMsgEl.textContent = 'Game Over \uD83D\uDCA5';
            overlayMsgEl.style.color = '#e74c3c';
        }
        overlayTimeEl.textContent = 'Time: ' + seconds + ' second' + (seconds !== 1 ? 's' : '');
        overlayEl.classList.add('active');
    }

    // --- Difficulty buttons ---
    diffBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            difficulty = btn.dataset.difficulty;
            diffBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            init();
        });
    });

    // --- Play Again ---
    playAgainBtn.addEventListener('click', () => {
        init();
    });

    // --- Handle resize ---
    window.addEventListener('resize', () => {
        updateCellSizes();
    });

    // --- Prevent context menu on grid ---
    gridEl.addEventListener('contextmenu', (e) => e.preventDefault());

    // --- Touch event delegation on the grid (set up once) ---
    gridEl.addEventListener('touchstart', onGridTouchStart, { passive: false });
    gridEl.addEventListener('touchend', onGridTouchEnd, { passive: false });
    gridEl.addEventListener('touchmove', onGridTouchMove, { passive: false });

    // Also prevent scrolling on the wrapper when touching
    gridWrapperEl.addEventListener('touchmove', (e) => {
        // Allow scrolling inside the wrapper for hard mode (horizontal scroll)
        // but prevent page bounce/scroll
        if (difficulty !== 'hard') {
            e.preventDefault();
        }
    }, { passive: false });

    // --- Start the game ---
    init();
})();
