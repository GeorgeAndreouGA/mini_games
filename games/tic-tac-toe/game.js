(function () {
  'use strict';

  // ---- Grid config ----
  var gridSize = 3;    // 3, 4, or 5
  var winLength = 3;   // how many in a row to win
  var totalCells = 9;

  // ---- State ----
  var board;
  var currentPlayer = 'X';
  var gameActive = true;
  var scores = { X: 0, O: 0, D: 0 };
  var gameMode = '2p';   // '2p' | 'easy' | 'medium' | 'hard'
  var aiThinking = false;
  var WIN_COMBOS = [];

  // ---- DOM references ----
  var boardEl = document.getElementById('board');
  var statusEl = document.getElementById('status');
  var scoreXEl = document.getElementById('score-x');
  var scoreOEl = document.getElementById('score-o');
  var scoreDEl = document.getElementById('score-d');
  var newGameBtn = document.getElementById('new-game');
  var modeBtns = document.querySelectorAll('.mode-btn');
  var gridBtns = document.querySelectorAll('.grid-btn');
  var cells = [];

  // ---- Generate win combinations dynamically ----
  function generateWinCombos(size, len) {
    var combos = [];
    for (var r = 0; r < size; r++) {
      for (var c = 0; c <= size - len; c++) {
        // Horizontal
        var h = [];
        for (var k = 0; k < len; k++) h.push(r * size + (c + k));
        combos.push(h);
      }
    }
    for (var c = 0; c < size; c++) {
      for (var r = 0; r <= size - len; r++) {
        // Vertical
        var v = [];
        for (var k = 0; k < len; k++) v.push((r + k) * size + c);
        combos.push(v);
      }
    }
    for (var r = 0; r <= size - len; r++) {
      for (var c = 0; c <= size - len; c++) {
        // Diagonal ↘
        var d1 = [];
        for (var k = 0; k < len; k++) d1.push((r + k) * size + (c + k));
        combos.push(d1);
        // Diagonal ↗
        var d2 = [];
        for (var k = 0; k < len; k++) d2.push((r + len - 1 - k) * size + (c + k));
        combos.push(d2);
      }
    }
    return combos;
  }

  // ---- Build board DOM ----
  function buildBoard() {
    boardEl.innerHTML = '';
    boardEl.style.gridTemplateColumns = 'repeat(' + gridSize + ', 1fr)';
    boardEl.style.gridTemplateRows = 'repeat(' + gridSize + ', 1fr)';
    cells = [];

    for (var i = 0; i < totalCells; i++) {
      var cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.index = i;
      cell.addEventListener('click', handleCellClick);
      boardEl.appendChild(cell);
      cells.push(cell);
    }
  }

  // ---- Set grid size ----
  function setGridSize(size) {
    if (size === gridSize) return;
    gridSize = size;
    totalCells = size * size;
    winLength = size; // must fill the full row/column/diagonal to win
    WIN_COMBOS = generateWinCombos(gridSize, winLength);
    scores = { X: 0, O: 0, D: 0 };
    updateScoreboard();
    buildBoard();
    resetBoard();
  }

  // ---- Initialise ----
  function init() {
    totalCells = gridSize * gridSize;
    winLength = gridSize;
    WIN_COMBOS = generateWinCombos(gridSize, winLength);

    buildBoard();
    board = new Array(totalCells).fill(null);

    newGameBtn.addEventListener('click', resetBoard);

    modeBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var newMode = btn.dataset.mode;
        if (newMode === gameMode) return;
        gameMode = newMode;
        modeBtns.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        resetBoard();
      });
    });

    gridBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var newSize = parseInt(btn.dataset.grid, 10);
        gridBtns.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        setGridSize(newSize);
      });
    });

    updateStatus();
  }

  // ---- Cell click handler ----
  function handleCellClick(e) {
    var cell = e.currentTarget;
    var idx = parseInt(cell.dataset.index, 10);

    if (aiThinking) return;
    if (board[idx] !== null || !gameActive) return;
    if (gameMode !== '2p' && currentPlayer === 'O') return;

    placeMove(idx);
  }

  // ---- Place a move on the board ----
  function placeMove(idx) {
    board[idx] = currentPlayer;
    var cell = cells[idx];
    cell.classList.add('taken', currentPlayer.toLowerCase(), 'pop');
    // Use DOM construction instead of innerHTML to avoid injection risk
    var mark = document.createElement('span');
    mark.className = 'mark';
    mark.textContent = currentPlayer;
    cell.appendChild(mark);

    var winCombo = checkWin(currentPlayer);
    if (winCombo) {
      gameActive = false;
      highlightWin(winCombo);
      scores[currentPlayer]++;
      updateScoreboard();
      markAllGameOver();
      if (gameMode !== '2p' && currentPlayer === 'O') {
        statusEl.textContent = 'AI Wins!';
      } else if (gameMode !== '2p' && currentPlayer === 'X') {
        statusEl.textContent = 'You Win!';
      } else {
        statusEl.textContent = 'Player ' + currentPlayer + ' Wins!';
      }
      statusEl.className = 'status winner-' + currentPlayer.toLowerCase();
      return;
    }

    if (board.every(function (c) { return c !== null; })) {
      gameActive = false;
      scores.D++;
      updateScoreboard();
      markAllGameOver();
      statusEl.textContent = "It's a Draw!";
      statusEl.className = 'status draw';
      return;
    }

    currentPlayer = currentPlayer === 'X' ? 'O' : 'X';
    updateStatus();

    if (gameMode !== '2p' && currentPlayer === 'O' && gameActive) {
      scheduleAIMove();
    }
  }

  // ---- AI Logic ----
  function scheduleAIMove() {
    aiThinking = true;
    statusEl.textContent = 'AI Thinking...';
    statusEl.className = 'status turn-o';

    setTimeout(function () {
      if (!gameActive) { aiThinking = false; return; }

      var move = -1;
      if (gameMode === 'easy') {
        move = aiEasy();
      } else if (gameMode === 'medium') {
        move = aiMedium();
      } else if (gameMode === 'hard') {
        move = aiHard();
      }

      aiThinking = false;
      if (move !== -1) placeMove(move);
    }, 400);
  }

  function aiEasy() {
    var empty = getEmptyCells();
    if (empty.length === 0) return -1;
    return empty[Math.floor(Math.random() * empty.length)];
  }

  function aiMedium() {
    var empty = getEmptyCells();
    if (empty.length === 0) return -1;

    var winMove = findWinningMove('O');
    if (winMove !== -1) return winMove;

    var blockMove = findWinningMove('X');
    if (blockMove !== -1) return blockMove;

    // Prefer center
    var center = Math.floor(totalCells / 2);
    if (board[center] === null) return center;

    return empty[Math.floor(Math.random() * empty.length)];
  }

  function aiHard() {
    if (gridSize === 3) {
      // Full minimax for 3x3
      return minimaxRoot(Infinity);
    } else {
      // Depth-limited minimax with alpha-beta for larger boards
      // First check immediate wins/blocks
      var winMove = findWinningMove('O');
      if (winMove !== -1) return winMove;
      var blockMove = findWinningMove('X');
      if (blockMove !== -1) return blockMove;

      var maxDepth = gridSize === 4 ? 5 : 3;
      return minimaxRoot(maxDepth);
    }
  }

  function minimaxRoot(maxDepth) {
    var bestScore = -Infinity;
    var bestMove = -1;
    var empty = getEmptyCells();

    for (var i = 0; i < empty.length; i++) {
      var idx = empty[i];
      board[idx] = 'O';
      var s = minimax(0, false, -Infinity, Infinity, maxDepth);
      board[idx] = null;
      if (s > bestScore) {
        bestScore = s;
        bestMove = idx;
      }
    }
    return bestMove;
  }

  function minimax(depth, isMaximizing, alpha, beta, maxDepth) {
    var winO = checkWin('O');
    if (winO) return 100 - depth;

    var winX = checkWin('X');
    if (winX) return depth - 100;

    var empty = getEmptyCells();
    if (empty.length === 0) return 0;

    if (depth >= maxDepth) return heuristicEval();

    if (isMaximizing) {
      var best = -Infinity;
      for (var i = 0; i < empty.length; i++) {
        board[empty[i]] = 'O';
        var s = minimax(depth + 1, false, alpha, beta, maxDepth);
        board[empty[i]] = null;
        if (s > best) best = s;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
      return best;
    } else {
      var best = Infinity;
      for (var i = 0; i < empty.length; i++) {
        board[empty[i]] = 'X';
        var s = minimax(depth + 1, true, alpha, beta, maxDepth);
        board[empty[i]] = null;
        if (s < best) best = s;
        if (best < beta) beta = best;
        if (beta <= alpha) break;
      }
      return best;
    }
  }

  // Heuristic for depth-limited search on larger boards
  function heuristicEval() {
    var score = 0;
    for (var i = 0; i < WIN_COMBOS.length; i++) {
      var combo = WIN_COMBOS[i];
      var oCount = 0, xCount = 0;
      for (var k = 0; k < combo.length; k++) {
        if (board[combo[k]] === 'O') oCount++;
        else if (board[combo[k]] === 'X') xCount++;
      }
      // Only score lines that are still winnable
      if (xCount === 0 && oCount > 0) score += oCount * oCount;
      if (oCount === 0 && xCount > 0) score -= xCount * xCount;
    }
    return score;
  }

  function getEmptyCells() {
    var empty = [];
    for (var i = 0; i < totalCells; i++) {
      if (board[i] === null) empty.push(i);
    }
    return empty;
  }

  function findWinningMove(player) {
    var empty = getEmptyCells();
    for (var i = 0; i < empty.length; i++) {
      var idx = empty[i];
      board[idx] = player;
      if (checkWin(player)) { board[idx] = null; return idx; }
      board[idx] = null;
    }
    return -1;
  }

  // ---- Win detection ----
  function checkWin(player) {
    for (var i = 0; i < WIN_COMBOS.length; i++) {
      var combo = WIN_COMBOS[i];
      var won = true;
      for (var k = 0; k < combo.length; k++) {
        if (board[combo[k]] !== player) { won = false; break; }
      }
      if (won) return combo;
    }
    return null;
  }

  function highlightWin(combo) {
    combo.forEach(function (idx) { cells[idx].classList.add('win-cell'); });
  }

  function markAllGameOver() {
    cells.forEach(function (cell) { cell.classList.add('game-over'); });
  }

  function updateStatus() {
    if (gameMode !== '2p') {
      statusEl.textContent = currentPlayer === 'X' ? 'Your Turn' : "AI's Turn";
    } else {
      statusEl.textContent = "Player " + currentPlayer + "'s Turn";
    }
    statusEl.className = 'status turn-' + currentPlayer.toLowerCase();
  }

  function updateScoreboard() {
    scoreXEl.textContent = scores.X;
    scoreOEl.textContent = scores.O;
    scoreDEl.textContent = scores.D;
  }

  function resetBoard() {
    board = new Array(totalCells).fill(null);
    currentPlayer = 'X';
    gameActive = true;
    aiThinking = false;

    cells.forEach(function (cell) {
      cell.innerHTML = '';
      cell.className = 'cell';
    });

    updateStatus();
  }

  // ---- Start ----
  init();
})();
