// ── 2048 Game ─────────────────────────────────────────────────────────────────
(function () {
  'use strict';

  /* ── Constants ──────────────────────────────────────── */
  let SIZE = 4;
  let WIN_TARGET = 2048;
  const GAP_RATIO  = 0.028;   // matches CSS gap/padding ratio
  const TILE_ANIM  = 150;     // ms – must match CSS transition duration

  /* ── DOM refs ───────────────────────────────────────── */
  const scoreEl        = document.getElementById('score');
  const tileLayer      = document.getElementById('tile-layer');
  const container      = document.getElementById('game-container');
  const gridBg         = document.getElementById('grid-background');
  const overlayGameOver = document.getElementById('overlay-gameover');
  const overlayWin     = document.getElementById('overlay-win');
  const finalScoreEl   = document.getElementById('final-score');
  const hintEl         = document.getElementById('hint');

  /* ── Buttons ────────────────────────────────────────── */
  document.getElementById('new-game-btn').addEventListener('click', newGame);
  document.getElementById('try-again-btn').addEventListener('click', newGame);
  document.getElementById('win-new-game-btn').addEventListener('click', newGame);
  document.getElementById('keep-playing-btn').addEventListener('click', keepPlaying);

  /* ── Difficulty buttons ─────────────────────────────── */
  const diffButtons = document.querySelectorAll('.diff-btn');
  diffButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const newSize = parseInt(btn.getAttribute('data-size'), 10);
      if (newSize === SIZE) return; // already active
      SIZE = newSize;
      WIN_TARGET = newSize === 5 ? 4096 : 2048;
      diffButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      buildGridBackground();
      newGame();
    });
  });

  /* ── State ──────────────────────────────────────────── */
  let grid;        // 2-D array [row][col] of tile objects | null
  let score;
  let won;
  let keepGoing;
  let moving;      // lock during animation
  let tileId = 0;  // unique id counter for DOM tiles

  /* ── Build grid background cells ────────────────────── */
  function buildGridBackground() {
    gridBg.innerHTML = '';
    gridBg.style.gridTemplateColumns = `repeat(${SIZE}, 1fr)`;
    gridBg.style.gridTemplateRows = `repeat(${SIZE}, 1fr)`;
    for (let i = 0; i < SIZE * SIZE; i++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      gridBg.appendChild(cell);
    }
  }

  /* ── Tile helper ────────────────────────────────────── */
  function makeTile(row, col, value) {
    return { id: ++tileId, row, col, value, merged: false, isNew: false };
  }

  /* ── Coordinate → pixel helpers ─────────────────────── */
  function containerSize() {
    return container.offsetWidth;          // square container
  }
  function cellMetrics() {
    const cs = containerSize();
    const gap = cs * GAP_RATIO;
    const cellSize = (cs - gap * (SIZE + 1)) / SIZE;
    return { gap, cellSize };
  }
  function tilePos(row, col) {
    const { gap, cellSize } = cellMetrics();
    return {
      left: gap + col * (cellSize + gap),
      top:  gap + row * (cellSize + gap),
      size: cellSize,
    };
  }

  /* ── Font size for a value ──────────────────────────── */
  function fontSizeForValue(value, cellSize) {
    if (value >= 100000) return cellSize * 0.22;
    if (value >= 10000)  return cellSize * 0.28;
    if (value >= 1024)   return cellSize * 0.34;
    if (value >= 128)    return cellSize * 0.40;
    return cellSize * 0.48;
  }

  /* ── Render a single tile DOM element ───────────────── */
  function createTileEl(tile) {
    const pos = tilePos(tile.row, tile.col);

    const el = document.createElement('div');
    el.className = 'tile';
    if (tile.isNew)   el.classList.add('tile-new');
    if (tile.merged)  el.classList.add('tile-merged');

    const dataVal = tile.value > 4096 ? 'super' : String(tile.value);
    el.setAttribute('data-value', dataVal);
    el.setAttribute('data-id', tile.id);

    el.style.width  = pos.size + 'px';
    el.style.height = pos.size + 'px';
    el.style.left   = pos.left + 'px';
    el.style.top    = pos.top  + 'px';

    const inner = document.createElement('div');
    inner.className = 'tile-inner';
    inner.textContent = tile.value;
    inner.style.fontSize = fontSizeForValue(tile.value, pos.size) + 'px';

    el.appendChild(inner);
    return el;
  }

  /* ── Full render ────────────────────────────────────── */
  function render() {
    tileLayer.innerHTML = '';
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const t = grid[r][c];
        if (t) tileLayer.appendChild(createTileEl(t));
      }
    }
    scoreEl.textContent = score;
  }

  /* ── Animated render (slide, then pop new/merged) ───── */
  function animatedRender(prev, spawned) {
    // 1. Move existing tiles to new positions (transition in CSS handles it)
    const domTiles = tileLayer.querySelectorAll('.tile');
    const lookup = {};
    domTiles.forEach(el => { lookup[el.getAttribute('data-id')] = el; });

    // Build set of IDs still on board (excluding spawned)
    const liveIds = new Set();
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const t = grid[r][c];
        if (t && t !== spawned) liveIds.add(t.id);
      }
    }

    // Move surviving DOM tiles
    liveIds.forEach(id => {
      const tile = findTileById(id);
      if (!tile) return;
      const el = lookup[id];
      if (!el) return;
      const pos = tilePos(tile.row, tile.col);
      el.style.left = pos.left + 'px';
      el.style.top  = pos.top  + 'px';
      // Update value in case of merge
      const dataVal = tile.value > 4096 ? 'super' : String(tile.value);
      el.setAttribute('data-value', dataVal);
      const inner = el.querySelector('.tile-inner');
      inner.textContent = tile.value;
      inner.style.fontSize = fontSizeForValue(tile.value, pos.size) + 'px';
      if (tile.merged) {
        el.classList.add('tile-merged');
      }
    });

    // Remove tiles that no longer exist after a short wait
    domTiles.forEach(el => {
      const id = Number(el.getAttribute('data-id'));
      if (!liveIds.has(id) && (!spawned || id !== spawned.id)) {
        // This tile was consumed in a merge – find where it went
        const dest = prev[id];
        if (dest) {
          const pos = tilePos(dest.row, dest.col);
          el.style.left = pos.left + 'px';
          el.style.top  = pos.top  + 'px';
        }
        setTimeout(() => el.remove(), TILE_ANIM);
      }
    });

    // 2. After slide animation, add the spawned tile with pop
    if (spawned) {
      setTimeout(() => {
        spawned.isNew = true;
        tileLayer.appendChild(createTileEl(spawned));
        spawned.isNew = false;
      }, TILE_ANIM);
    }

    // 3. After everything, clean up flags & re-render cleanly
    setTimeout(() => {
      clearFlags();
      // do a clean render to sync state perfectly
      render();
      moving = false;
      checkEndConditions();
    }, TILE_ANIM + 220);

    scoreEl.textContent = score;
  }

  function findTileById(id) {
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++)
        if (grid[r][c] && grid[r][c].id === id) return grid[r][c];
    return null;
  }

  function clearFlags() {
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++)
        if (grid[r][c]) { grid[r][c].merged = false; grid[r][c].isNew = false; }
  }

  /* ── Empty cells ────────────────────────────────────── */
  function emptyCells() {
    const cells = [];
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++)
        if (!grid[r][c]) cells.push({ r, c });
    return cells;
  }

  /* ── Spawn tile ─────────────────────────────────────── */
  function spawnTile() {
    const cells = emptyCells();
    if (cells.length === 0) return null;
    const { r, c } = cells[Math.floor(Math.random() * cells.length)];
    const value = Math.random() < 0.9 ? 2 : 4;
    const t = makeTile(r, c, value);
    t.isNew = true;
    grid[r][c] = t;
    return t;
  }

  /* ── Move logic ─────────────────────────────────────── */
  // Returns { moved, mergeMap } where mergeMap maps consumed-id → dest tile
  function slide(direction) {
    let moved = false;
    const mergeMap = {};   // consumedId → { row, col } of destination

    // Build traversal order
    const rows = [...Array(SIZE).keys()];
    const cols = [...Array(SIZE).keys()];

    if (direction === 'down')  rows.reverse();
    if (direction === 'right') cols.reverse();

    const dr = direction === 'up' ? -1 : direction === 'down' ? 1 : 0;
    const dc = direction === 'left' ? -1 : direction === 'right' ? 1 : 0;

    for (const r of rows) {
      for (const c of cols) {
        const tile = grid[r][c];
        if (!tile) continue;

        let nr = r + dr;
        let nc = c + dc;
        let lastEmpty = null;

        // Walk in the move direction
        while (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE) {
          const target = grid[nr][nc];
          if (!target) {
            lastEmpty = { r: nr, c: nc };
          } else if (target.value === tile.value && !target.merged && !tile.merged) {
            // Merge
            const consumedId = tile.id;
            target.value *= 2;
            target.merged = true;
            score += target.value;
            grid[r][c] = null;
            mergeMap[consumedId] = { row: target.row, col: target.col };
            moved = true;
            break;
          } else {
            break;
          }
          nr += dr;
          nc += dc;
        }

        // If we didn't merge, move to last empty
        if (grid[r][c] === tile && lastEmpty) {
          grid[r][c] = null;
          tile.row = lastEmpty.r;
          tile.col = lastEmpty.c;
          grid[tile.row][tile.col] = tile;
          moved = true;
        }
      }
    }

    return { moved, mergeMap };
  }

  /* ── Check end conditions ───────────────────────────── */
  function checkEndConditions() {
    // Win check
    if (!won && !keepGoing) {
      for (let r = 0; r < SIZE; r++)
        for (let c = 0; c < SIZE; c++)
          if (grid[r][c] && grid[r][c].value >= WIN_TARGET) {
            won = true;
            overlayWin.classList.remove('hidden');
            return;
          }
    }

    // Game over check
    if (isGameOver()) {
      finalScoreEl.textContent = score;
      overlayGameOver.classList.remove('hidden');
    }
  }

  function isGameOver() {
    if (emptyCells().length > 0) return false;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const v = grid[r][c].value;
        if (c < SIZE - 1 && grid[r][c + 1].value === v) return false;
        if (r < SIZE - 1 && grid[r + 1][c].value === v) return false;
      }
    }
    return true;
  }

  /* ── Handle move ────────────────────────────────────── */
  function handleMove(direction) {
    if (moving) return;

    // Snapshot current tile ids → positions for animation of consumed tiles
    const prev = {};
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++)
        if (grid[r][c]) prev[grid[r][c].id] = { row: r, col: c };

    const { moved, mergeMap } = slide(direction);
    if (!moved) return;

    moving = true;

    // Build a combined map: consumed tile id → destination position
    const combinedPrev = Object.assign({}, prev);
    Object.keys(mergeMap).forEach(id => {
      combinedPrev[Number(id)] = mergeMap[Number(id)];
    });

    const spawned = spawnTile();
    animatedRender(combinedPrev, spawned);
  }

  /* ── Keep playing ───────────────────────────────────── */
  function keepPlaying() {
    keepGoing = true;
    overlayWin.classList.add('hidden');
  }

  /* ── New game ───────────────────────────────────────── */
  function newGame() {
    grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
    score = 0;
    won = false;
    keepGoing = false;
    moving = false;
    tileId = 0;

    overlayGameOver.classList.add('hidden');
    overlayWin.classList.add('hidden');

    spawnTile();
    spawnTile();
    clearFlags();

    // Mark initial tiles as new for pop-in
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++)
        if (grid[r][c]) grid[r][c].isNew = true;

    render();

    // Remove new flag after animation
    setTimeout(() => {
      clearFlags();
      render();
    }, 250);
  }

  /* ── Keyboard input ─────────────────────────────────── */
  const keyMap = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right',
  };
  document.addEventListener('keydown', e => {
    const dir = keyMap[e.key];
    if (dir) {
      e.preventDefault();
      handleMove(dir);
    }
  });

  /* ── Touch / swipe input ────────────────────────────── */
  let touchStartX, touchStartY;
  const SWIPE_MIN = 30;

  function isInteractive(el) {
    return el && el.closest('button, a, details, summary, .diff-btn, .how-to-play, .overlay-btn, .new-game-btn');
  }

  document.addEventListener('touchstart', e => {
    if (isInteractive(e.target)) return; // let buttons/links work normally
    const t = e.touches[0];
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    e.preventDefault();
  }, { passive: false });

  document.addEventListener('touchmove', e => {
    if (isInteractive(e.target)) return;
    e.preventDefault();
  }, { passive: false });

  document.addEventListener('touchend', e => {
    if (isInteractive(e.target)) return;
    if (touchStartX === undefined) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (Math.max(absDx, absDy) < SWIPE_MIN) return;

    e.preventDefault();

    if (absDx > absDy) {
      handleMove(dx > 0 ? 'right' : 'left');
    } else {
      handleMove(dy > 0 ? 'down' : 'up');
    }
    touchStartX = undefined;
  }, { passive: false });

  /* ── Hint text (touch vs mouse) ─────────────────────── */
  function setHint() {
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    hintEl.textContent = isTouch ? 'Swipe to move tiles' : 'Arrow keys to move';
  }
  setHint();

  /* ── Window resize – re-render to recalculate positions ─ */
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => render(), 100);
  });

  /* ── Start ──────────────────────────────────────────── */
  buildGridBackground();
  newGame();

})();
