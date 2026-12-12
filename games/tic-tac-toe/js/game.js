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
  var aiTimer = null;    // pending AI move timeout (cleared on reset)
  var WIN_COMBOS = [];

  // ---- DOM references ----
  var boardEl        = document.getElementById('board');
  var statusEl       = document.getElementById('status');
  var scoreXEl       = document.getElementById('score-x');
  var scoreOEl       = document.getElementById('score-o');
  var scoreDEl       = document.getElementById('score-d');
  var newGameBtn     = document.getElementById('new-game');
  var modeBtns       = document.querySelectorAll('.mode-btn');
  var gridBtns       = document.querySelectorAll('.grid-btn');
  var explosionLayer = document.getElementById('explosion-layer');
  var resultOverlay  = document.getElementById('result-overlay');
  var cells          = [];

  // ---- SVG Character functions ----
  function getNinjaStarSVG() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60" width="100%" height="100%">' +
      '<path d="M30,2 L38,22 L58,30 L38,38 L30,58 L22,38 L2,30 L22,22 Z" fill="#22d3ee" stroke="#111" stroke-width="3" stroke-linejoin="round"/>' +
      '<circle cx="24" cy="27" r="5" fill="white" stroke="#111" stroke-width="1.5"/>' +
      '<circle cx="36" cy="27" r="5" fill="white" stroke="#111" stroke-width="1.5"/>' +
      '<circle cx="25" cy="27" r="2.5" fill="#111"/>' +
      '<circle cx="37" cy="27" r="2.5" fill="#111"/>' +
      '<path d="M24,34 Q30,37 36,34" fill="none" stroke="#111" stroke-width="2" stroke-linecap="round"/>' +
      '</svg>';
  }

  function getDonutSVG() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60" width="100%" height="100%">' +
      '<circle cx="30" cy="30" r="26" fill="#e8103a" stroke="#111" stroke-width="3"/>' +
      '<rect x="22" y="18" width="4" height="3" rx="1" fill="#ffe600" transform="rotate(-20,24,19.5)"/>' +
      '<rect x="32" y="15" width="4" height="3" rx="1" fill="#22d3ee" transform="rotate(15,34,16.5)"/>' +
      '<rect x="38" y="22" width="3" height="4" rx="1" fill="#ffe600" transform="rotate(35,39.5,24)"/>' +
      '<circle cx="30" cy="30" r="11" fill="#f5f0e8" stroke="#111" stroke-width="2"/>' +
      '<circle cx="25" cy="26" r="4" fill="white" stroke="#111" stroke-width="1.5"/>' +
      '<circle cx="35" cy="26" r="4" fill="white" stroke="#111" stroke-width="1.5"/>' +
      '<circle cx="26" cy="26" r="2" fill="#111"/>' +
      '<circle cx="36" cy="26" r="2" fill="#111"/>' +
      '<path d="M24,33 Q30,37 36,33" fill="none" stroke="#111" stroke-width="2" stroke-linecap="round"/>' +
      '</svg>';
  }

  // ---- spawnExplosions ----
  function spawnExplosions(combo) {
    if (!explosionLayer) return;
    explosionLayer.innerHTML = '';
    var layerRect = explosionLayer.parentElement.getBoundingClientRect();

    combo.forEach(function (idx) {
      var cell = cells[idx];
      if (!cell) return;
      var cellRect = cell.getBoundingClientRect();
      var cx = (cellRect.left + cellRect.width  * 0.5) - layerRect.left;
      var cy = (cellRect.top  + cellRect.height * 0.5) - layerRect.top;

      var burst = document.createElement('div');
      burst.className = 'explosion-burst';
      burst.style.left = cx + 'px';
      burst.style.top  = cy + 'px';
      burst.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60" width="60" height="60">' +
        '<path d="M30,2 L35,20 L53,14 L42,28 L58,30 L42,32 L53,46 L35,40 L30,58 L25,40 L7,46 L18,32 L2,30 L18,28 L7,14 L25,20 Z"' +
        ' fill="#ffe600" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>' +
        '</svg>';
      explosionLayer.appendChild(burst);
    });
  }

  // ---- Fullscreen result overlay ----
  var CONFETTI_COLORS = ['#ffe600','#22d3ee','#e8103a','#ff6b35','#7c3aed','#10b981'];
  var WIN_SFX_WORDS   = ['POW!', 'WHAM!', 'BAM!', 'BOOM!'];
  var DRAW_SFX_WORDS  = ['HMM...', 'OOPS!', 'TIE!', 'MEH!'];
  var SFX_ROTS        = ['-12deg', '8deg', '-6deg', '10deg'];

  function showFullscreenResult(result, winner) {
    if (!resultOverlay) return;

    var isDraw = result === 'draw';
    var cls    = isDraw ? 'result-draw' : (winner === 'X' ? 'result-win-x' : 'result-win-o');

    // Determine title text
    var title = '';
    if (isDraw) {
      title = 'DRAW!';
    } else if (gameMode !== '2p' && winner === 'X') {
      title = 'YOU WIN!';
    } else if (gameMode !== '2p' && winner === 'O') {
      title = 'AI WINS!';
    } else {
      title = (winner === 'X' ? 'X' : 'O') + ' WINS!';
    }

    resultOverlay.className = 'result-overlay ' + cls;
    resultOverlay.innerHTML = '';

    // Speed lines radiating from center
    var speedlines = document.createElement('div');
    speedlines.className = 'result-speedlines';
    resultOverlay.appendChild(speedlines);

    // Giant starburst behind panel
    var burstColor = isDraw ? '#ffe600' : (winner === 'X' ? '#22d3ee' : '#e8103a');
    var burst = document.createElement('div');
    burst.className = 'result-burst';
    burst.innerHTML = '<svg viewBox="0 0 200 200"><path d="M100,5 L115,65 L175,30 L140,85 L195,100 L140,115 L175,170 L115,135 L100,195 L85,135 L25,170 L60,115 L5,100 L60,85 L25,30 L85,65 Z" fill="' + burstColor + '" stroke="#111" stroke-width="3" stroke-linejoin="round"/></svg>';
    resultOverlay.appendChild(burst);

    // Floating character SVGs (bigger, with drop shadows)
    var charSvgs = [getNinjaStarSVG(), getDonutSVG(), getNinjaStarSVG(), getDonutSVG()];
    var charRots = ['-15deg', '10deg', '12deg', '-8deg'];
    var charSizes = ['clamp(55px,14vmin,100px)', 'clamp(50px,13vmin,95px)', 'clamp(45px,11vmin,80px)', 'clamp(48px,12vmin,85px)'];
    for (var ci = 0; ci < 4; ci++) {
      var charEl = document.createElement('div');
      charEl.className = 'result-char char-' + (ci + 1);
      charEl.style.setProperty('--char-rot', charRots[ci]);
      charEl.style.width = charSizes[ci];
      charEl.style.height = charSizes[ci];
      charEl.innerHTML = charSvgs[ci];
      resultOverlay.appendChild(charEl);
    }

    // Comic SFX word bubbles in corners
    var sfxWords = isDraw ? DRAW_SFX_WORDS : WIN_SFX_WORDS;
    for (var si = 0; si < 4; si++) {
      var sfxEl = document.createElement('div');
      sfxEl.className = 'result-sfx sfx-' + (si + 1);
      sfxEl.style.setProperty('--sfx-rot', SFX_ROTS[si]);
      sfxEl.textContent = sfxWords[si];
      resultOverlay.appendChild(sfxEl);
    }

    // Speech-bubble panel with title
    var panel = document.createElement('div');
    panel.className = 'result-panel';
    var titleEl = document.createElement('div');
    titleEl.className = 'result-title';
    titleEl.textContent = title;
    panel.appendChild(titleEl);
    var subEl = document.createElement('div');
    subEl.className = 'result-subtitle';
    subEl.textContent = 'Tap anywhere to continue';
    panel.appendChild(subEl);
    resultOverlay.appendChild(panel);

    // Confetti particles with ink outlines
    for (var pi = 0; pi < 45; pi++) {
      var conf = document.createElement('div');
      conf.className = 'result-confetti';
      var color = CONFETTI_COLORS[pi % CONFETTI_COLORS.length];
      var leftPos = (Math.random() * 100).toFixed(1);
      var delay = (Math.random() * 1.5).toFixed(2);
      var dur = (2.2 + Math.random() * 2.5).toFixed(2);
      var spin = (360 + Math.random() * 720).toFixed(0);
      var size = (8 + Math.random() * 10).toFixed(0);
      conf.style.cssText = 'left:' + leftPos + '%;top:-20px;width:' + size + 'px;height:' + size + 'px;' +
        'background:' + color + ';border-radius:' + (Math.random() > 0.5 ? '50%' : '3px') + ';' +
        '--conf-spin:' + spin + 'deg;' +
        'animation-delay:' + delay + 's;animation-duration:' + dur + 's;';
      resultOverlay.appendChild(conf);
    }

    resultOverlay.classList.remove('hidden');

    // Click to dismiss
    function dismiss() {
      resultOverlay.classList.add('hidden');
      resultOverlay.innerHTML = '';
      resultOverlay.removeEventListener('click', dismiss);
    }
    resultOverlay.addEventListener('click', dismiss);
  }

  function hideFullscreenResult() {
    if (!resultOverlay) return;
    resultOverlay.classList.add('hidden');
    resultOverlay.innerHTML = '';
  }

  // ---- Generate win combinations dynamically ----
  function generateWinCombos(size, len) {
    var combos = [];
    for (var r = 0; r < size; r++) {
      for (var c = 0; c <= size - len; c++) {
        var h = [];
        for (var k = 0; k < len; k++) h.push(r * size + (c + k));
        combos.push(h);
      }
    }
    for (var c = 0; c < size; c++) {
      for (var r = 0; r <= size - len; r++) {
        var v = [];
        for (var k = 0; k < len; k++) v.push((r + k) * size + c);
        combos.push(v);
      }
    }
    for (var r = 0; r <= size - len; r++) {
      for (var c = 0; c <= size - len; c++) {
        var d1 = [];
        for (var k = 0; k < len; k++) d1.push((r + k) * size + (c + k));
        combos.push(d1);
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
    document.documentElement.style.setProperty('--grid-size', gridSize);
    boardEl.style.gridTemplateColumns = 'repeat(' + gridSize + ', 1fr)';
    cells = [];

    for (var i = 0; i < totalCells; i++) {
      var cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.index = i;

      // Add grid-line border classes
      var col = i % gridSize;
      var row = Math.floor(i / gridSize);
      if (col === gridSize - 1) cell.classList.add('col-last');
      if (row === gridSize - 1) cell.classList.add('row-last');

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
    winLength = Math.min(size, 4);
    WIN_COMBOS = generateWinCombos(gridSize, winLength);
    scores = { X: 0, O: 0, D: 0 };
    updateScoreboard();
    buildBoard();
    resetBoard();
  }

  // ---- Initialise ----
  function init() {
    totalCells = gridSize * gridSize;
    winLength = Math.min(gridSize, 4);
    WIN_COMBOS = generateWinCombos(gridSize, winLength);

    buildBoard();
    board = new Array(totalCells).fill(null);

    newGameBtn.addEventListener('click', function () {
      if (window.tttSound) window.tttSound.play('click');
      resetBoard();
    });

    modeBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var newMode = btn.dataset.mode;
        if (newMode === gameMode) return;
        if (window.tttSound) window.tttSound.play('click');
        gameMode = newMode;
        modeBtns.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        resetBoard();
      });
    });

    gridBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (window.tttSound) window.tttSound.play('click');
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
    cell.classList.add('taken', currentPlayer.toLowerCase());

    // SVG character mark
    var mark = document.createElement('span');
    mark.className = 'mark';
    mark.innerHTML = currentPlayer === 'X' ? getNinjaStarSVG() : getDonutSVG();
    cell.appendChild(mark);

    // SFX text pop
    var sfxTexts = { X: 'WHAM!', O: 'SPLAT!' };
    var sfx = document.createElement('span');
    sfx.className = 'sfx-text';
    sfx.textContent = sfxTexts[currentPlayer];
    cell.appendChild(sfx);
    setTimeout(function () { if (sfx.parentNode) sfx.parentNode.removeChild(sfx); }, 700);

    // Sound
    if (window.tttSound) {
      window.tttSound.play(currentPlayer === 'X' ? 'placeX' : 'placeO');
    }

    // Settle into idle after entrance animation
    var settleDelay = currentPlayer === 'X' ? 380 : 420;
    (function (c, m) {
      // Skip if the board was reset meanwhile (mark no longer in the cell)
      setTimeout(function () { if (c.contains(m)) c.classList.add('settled'); }, settleDelay);
    }(cell, mark));

    var winCombo = checkWin(currentPlayer);
    if (winCombo) {
      gameActive = false;
      highlightWin(winCombo);
      scores[currentPlayer]++;
      updateScoreboard();
      markAllGameOver();

      // Mark losing cells
      cells.forEach(function (c, i) {
        if (winCombo.indexOf(i) === -1 && board[i] !== null) {
          c.classList.add('lose-cell');
        }
      });

      if (gameMode !== '2p' && currentPlayer === 'O') {
        statusEl.textContent = 'AI Wins!';
      } else if (gameMode !== '2p' && currentPlayer === 'X') {
        statusEl.textContent = 'You Win!';
        if (window.HubScores) {
          window.HubScores.add('tic-tac-toe', 1, {
            unit: 'wins', variant: gameMode,
            label: gameMode.charAt(0).toUpperCase() + gameMode.slice(1),
            order: { hard: 1, medium: 2, easy: 3 }[gameMode]
          });
        }
      } else {
        statusEl.textContent = 'Player ' + currentPlayer + ' Wins!';
      }
      statusEl.className = 'status winner-' + currentPlayer.toLowerCase();

      spawnExplosions(winCombo);
      showFullscreenResult('win', currentPlayer);
      if (window.tttSound) window.tttSound.play('win');
      return;
    }

    if (board.every(function (c) { return c !== null; })) {
      gameActive = false;
      scores.D++;
      updateScoreboard();
      markAllGameOver();
      statusEl.textContent = "It's a Draw!";
      statusEl.className = 'status draw';
      showFullscreenResult('draw', null);
      if (window.tttSound) window.tttSound.play('draw');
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
    if (window.tttSound) window.tttSound.play('aiThink');

    clearTimeout(aiTimer);
    aiTimer = setTimeout(function () {
      aiTimer = null;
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

    var center = Math.floor(totalCells / 2);
    if (board[center] === null) return center;

    return empty[Math.floor(Math.random() * empty.length)];
  }

  function aiHard() {
    if (gridSize === 3) {
      return minimaxRoot(Infinity);
    } else {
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

  function heuristicEval() {
    var score = 0;
    for (var i = 0; i < WIN_COMBOS.length; i++) {
      var combo = WIN_COMBOS[i];
      var oCount = 0, xCount = 0;
      for (var k = 0; k < combo.length; k++) {
        if (board[combo[k]] === 'O') oCount++;
        else if (board[combo[k]] === 'X') xCount++;
      }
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
    // Cancel a pending AI move so it can't play on the fresh board
    clearTimeout(aiTimer);
    aiTimer = null;

    // Clear explosions and fullscreen overlay
    if (explosionLayer) explosionLayer.innerHTML = '';
    hideFullscreenResult();

    cells.forEach(function (cell) {
      cell.innerHTML = '';
      // Preserve grid-line classes, remove state classes
      var col = parseInt(cell.dataset.index, 10) % gridSize;
      var row = Math.floor(parseInt(cell.dataset.index, 10) / gridSize);
      cell.className = 'cell';
      if (col === gridSize - 1) cell.classList.add('col-last');
      if (row === gridSize - 1) cell.classList.add('row-last');
    });

    updateStatus();
  }

  // ---- Start ----
  init();
})();
