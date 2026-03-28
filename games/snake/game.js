(() => {
  "use strict";

  /* ── Difficulty presets ──────────────────────────────────── */
  const DIFFICULTIES = {
    easy:   { cols: 15, rows: 15, baseInterval: 180, speedStep: 2, bombs: 0, bombInterval: 0 },
    medium: { cols: 20, rows: 20, baseInterval: 140, speedStep: 3, bombs: 3, bombInterval: 5 },
    hard:   { cols: 25, rows: 25, baseInterval: 100, speedStep: 4, bombs: 5, bombInterval: 3 },
  };

  /* ── Mutable config (set by difficulty) ──────────────────── */
  let COLS, ROWS, BASE_INTERVAL, SPEED_STEP, MAX_BOMBS, BOMB_INTERVAL;
  let currentDifficulty = "medium";

  function applyDifficulty(key) {
    const d = DIFFICULTIES[key];
    COLS          = d.cols;
    ROWS          = d.rows;
    BASE_INTERVAL = d.baseInterval;
    SPEED_STEP    = d.speedStep;
    MAX_BOMBS     = d.bombs;
    BOMB_INTERVAL = d.bombInterval;
    currentDifficulty = key;
  }

  /* ── Constants ───────────────────────────────────────────── */
  const MIN_INTERVAL   = 60;    // fastest possible tick
  const SCORE_PER_FOOD = 10;

  /* ── Colours ─────────────────────────────────────────────── */
  const CLR_BOARD       = "#1b5e20";
  const CLR_GRID        = "rgba(0,0,0,0.12)";
  const CLR_SNAKE_HEAD  = "#66bb6a";
  const CLR_SNAKE_BODY  = "#4caf50";
  const CLR_FOOD        = "#f44336";
  const CLR_FOOD_GLOW   = "rgba(244,67,54,0.35)";
  const CLR_BOMB        = "#ff9800";
  const CLR_BOMB_GLOW   = "rgba(255,152,0,0.4)";

  /* ── Direction vectors ───────────────────────────────────── */
  const DIR = {
    UP:    { x:  0, y: -1 },
    DOWN:  { x:  0, y:  1 },
    LEFT:  { x: -1, y:  0 },
    RIGHT: { x:  1, y:  0 },
  };

  /* ── DOM refs ────────────────────────────────────────────── */
  const canvas         = document.getElementById("game-canvas");
  const ctx            = canvas.getContext("2d");
  const scoreEl        = document.getElementById("score");
  const bestScoreEl    = document.getElementById("best-score");
  const finalScoreEl   = document.getElementById("final-score");
  const overlayStart   = document.getElementById("overlay-start");
  const overlayOver    = document.getElementById("overlay-gameover");
  const overlayPaused  = document.getElementById("overlay-paused");
  const btnPlayAgain   = document.getElementById("play-again");
  const diffButtons    = document.querySelectorAll(".diff-btn");

  /* ── State ───────────────────────────────────────────────── */
  let cellSize;
  let snake, direction, nextDirection, food;
  let bombs, foodEatenSinceBomb;
  let score, bestScore = 0;
  let gameState; // "idle" | "running" | "paused" | "over"
  let loopTimer = null;

  /* ── Helpers ─────────────────────────────────────────────── */
  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    canvas.width  = rect.width  * devicePixelRatio;
    canvas.height = rect.height * devicePixelRatio;
    cellSize = canvas.width / COLS;
    ctx.setTransform(1, 0, 0, 1, 0, 0); // reset any old transform
    draw(); // redraw after resize
  }

  function occupiedSet() {
    const occ = new Set(snake.map(s => `${s.x},${s.y}`));
    occ.add(`${food.x},${food.y}`);
    for (const b of bombs) occ.add(`${b.x},${b.y}`);
    return occ;
  }

  function randomFreePos() {
    const occupied = occupiedSet();
    let pos;
    do {
      pos = { x: Math.floor(Math.random() * COLS),
              y: Math.floor(Math.random() * ROWS) };
    } while (occupied.has(`${pos.x},${pos.y}`));
    return pos;
  }

  function randomFoodPos() {
    const occupied = new Set(snake.map(s => `${s.x},${s.y}`));
    if (bombs) for (const b of bombs) occupied.add(`${b.x},${b.y}`);
    let pos;
    do {
      pos = { x: Math.floor(Math.random() * COLS),
              y: Math.floor(Math.random() * ROWS) };
    } while (occupied.has(`${pos.x},${pos.y}`));
    return pos;
  }

  function currentInterval() {
    // Speed up by SPEED_STEP ms for every food eaten, capped at MIN_INTERVAL
    return Math.max(MIN_INTERVAL, BASE_INTERVAL - Math.floor(score / SCORE_PER_FOOD) * SPEED_STEP);
  }

  /* ── Init / Reset ────────────────────────────────────────── */
  function initGame() {
    const mid = Math.floor(COLS / 2);
    snake = [
      { x: mid,     y: Math.floor(ROWS / 2) },
      { x: mid - 1, y: Math.floor(ROWS / 2) },
      { x: mid - 2, y: Math.floor(ROWS / 2) },
    ];
    direction     = DIR.RIGHT;
    nextDirection = DIR.RIGHT;
    score         = 0;
    scoreEl.textContent = 0;
    bombs = [];
    foodEatenSinceBomb = 0;
    food = randomFoodPos();
  }

  /* ── Game loop ───────────────────────────────────────────── */
  function tick() {
    direction = nextDirection;

    const head = {
      x: snake[0].x + direction.x,
      y: snake[0].y + direction.y,
    };

    // Wall collision
    if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS) {
      return gameOver();
    }

    // Self collision
    for (const seg of snake) {
      if (seg.x === head.x && seg.y === head.y) {
        return gameOver();
      }
    }

    // Bomb collision
    for (const b of bombs) {
      if (head.x === b.x && head.y === b.y) {
        return gameOver();
      }
    }

    snake.unshift(head);

    // Eat food?
    if (head.x === food.x && head.y === food.y) {
      score += SCORE_PER_FOOD;
      scoreEl.textContent = score;
      food = randomFoodPos();

      // Spawn bomb on higher difficulties
      if (MAX_BOMBS > 0) {
        foodEatenSinceBomb++;
        if (foodEatenSinceBomb >= BOMB_INTERVAL && bombs.length < MAX_BOMBS) {
          bombs.push(randomFreePos());
          foodEatenSinceBomb = 0;
        }
      }
    } else {
      snake.pop();
    }

    draw();
    scheduleNextTick();
  }

  function scheduleNextTick() {
    clearTimeout(loopTimer);
    loopTimer = setTimeout(tick, currentInterval());
  }

  /* ── Drawing ─────────────────────────────────────────────── */
  function draw() {
    const w = canvas.width;
    const h = canvas.height;

    // Board background
    ctx.fillStyle = CLR_BOARD;
    ctx.fillRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = CLR_GRID;
    ctx.lineWidth = 1;
    for (let i = 1; i < COLS; i++) {
      const x = Math.round(i * cellSize) + 0.5;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let j = 1; j < ROWS; j++) {
      const y = Math.round(j * cellSize) + 0.5;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // Food (circle with glow)
    if (food) {
      const fx = food.x * cellSize + cellSize / 2;
      const fy = food.y * cellSize + cellSize / 2;
      const r  = cellSize * 0.38;

      ctx.save();
      ctx.shadowColor = CLR_FOOD_GLOW;
      ctx.shadowBlur  = cellSize * 0.6;
      ctx.fillStyle   = CLR_FOOD;
      ctx.beginPath();
      ctx.arc(fx, fy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Bombs (diamond shape with glow)
    for (const b of bombs) {
      const bx = b.x * cellSize + cellSize / 2;
      const by = b.y * cellSize + cellSize / 2;
      const br = cellSize * 0.38;

      ctx.save();
      ctx.shadowColor = CLR_BOMB_GLOW;
      ctx.shadowBlur  = cellSize * 0.6;
      ctx.fillStyle   = CLR_BOMB;
      ctx.beginPath();
      ctx.moveTo(bx, by - br);
      ctx.lineTo(bx + br, by);
      ctx.lineTo(bx, by + br);
      ctx.lineTo(bx - br, by);
      ctx.closePath();
      ctx.fill();
      // X mark
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = Math.max(1, cellSize * 0.06);
      const xr = br * 0.45;
      ctx.beginPath();
      ctx.moveTo(bx - xr, by - xr); ctx.lineTo(bx + xr, by + xr);
      ctx.moveTo(bx + xr, by - xr); ctx.lineTo(bx - xr, by + xr);
      ctx.stroke();
      ctx.restore();
    }

    // Snake
    snake.forEach((seg, i) => {
      const pad = cellSize * 0.06;
      ctx.fillStyle = i === 0 ? CLR_SNAKE_HEAD : CLR_SNAKE_BODY;
      const rx = seg.x * cellSize + pad;
      const ry = seg.y * cellSize + pad;
      const rs = cellSize - pad * 2;
      const cornerR = cellSize * 0.2;
      roundRect(ctx, rx, ry, rs, rs, cornerR);
      ctx.fill();
    });
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  /* ── State transitions ───────────────────────────────────── */
  function startGame() {
    initGame();
    overlayStart.classList.add("hidden");
    overlayOver.classList.add("hidden");
    overlayPaused.classList.add("hidden");
    gameState = "running";
    draw();
    scheduleNextTick();
  }

  function gameOver() {
    clearTimeout(loopTimer);
    gameState = "over";
    if (score > bestScore) {
      bestScore = score;
      bestScoreEl.textContent = bestScore;
    }
    finalScoreEl.textContent = score;
    overlayOver.classList.remove("hidden");
  }

  function togglePause() {
    if (gameState === "running") {
      clearTimeout(loopTimer);
      gameState = "paused";
      overlayPaused.classList.remove("hidden");
    } else if (gameState === "paused") {
      overlayPaused.classList.add("hidden");
      gameState = "running";
      scheduleNextTick();
    }
  }

  function resetToIdle() {
    clearTimeout(loopTimer);
    gameState = "idle";
    initGame();
    overlayStart.classList.remove("hidden");
    overlayOver.classList.add("hidden");
    overlayPaused.classList.add("hidden");
    resizeCanvas();
  }

  /* ── Difficulty buttons ──────────────────────────────────── */
  diffButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const diff = btn.dataset.difficulty;
      if (diff === currentDifficulty) return;

      // Update active button
      diffButtons.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");

      // Apply and reset
      applyDifficulty(diff);
      resetToIdle();
    });
  });

  /* ── Input: direction change ─────────────────────────────── */
  function setDirection(dir) {
    // Prevent 180-degree reversal
    if (dir.x + direction.x === 0 && dir.y + direction.y === 0) return;
    nextDirection = dir;
  }

  /* ── Keyboard input ──────────────────────────────────────── */
  document.addEventListener("keydown", (e) => {
    // Prevent scrolling for game keys
    if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"," "].includes(e.key)) {
      e.preventDefault();
    }

    if (e.key === " " || e.key === "Space") {
      if (gameState === "idle" || gameState === "over") { startGame(); return; }
      togglePause();
      return;
    }

    if (gameState !== "running") return;

    switch (e.key) {
      case "ArrowUp":    case "w": case "W": setDirection(DIR.UP);    break;
      case "ArrowDown":  case "s": case "S": setDirection(DIR.DOWN);  break;
      case "ArrowLeft":  case "a": case "A": setDirection(DIR.LEFT);  break;
      case "ArrowRight": case "d": case "D": setDirection(DIR.RIGHT); break;
    }
  });

  /* ── Touch / swipe input ─────────────────────────────────── */
  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartTime = 0;

  const SWIPE_THRESHOLD = 30;

  function isInteractive(el) {
    return el && el.closest("button, a, details, summary, .diff-btn, .how-to-play, .touch-controls");
  }

  // Listen on document so touches work even over overlays
  document.addEventListener("touchstart", (e) => {
    if (isInteractive(e.target)) return; // let buttons/links work normally
    const t = e.touches[0];
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    touchStartTime = Date.now();
    e.preventDefault();
  }, { passive: false });

  document.addEventListener("touchmove", (e) => {
    if (isInteractive(e.target)) return;
    // Prevent page scrolling / pull-to-refresh while playing
    e.preventDefault();
  }, { passive: false });

  document.addEventListener("touchend", (e) => {
    if (isInteractive(e.target)) return;
    e.preventDefault();

    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;

    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    // If short distance, treat as tap
    if (absDx < SWIPE_THRESHOLD && absDy < SWIPE_THRESHOLD) {
      // Tap on Play Again button in game-over overlay
      if (gameState === "over") {
        const btnRect = btnPlayAgain.getBoundingClientRect();
        if (t.clientX >= btnRect.left && t.clientX <= btnRect.right &&
            t.clientY >= btnRect.top  && t.clientY <= btnRect.bottom) {
          startGame();
          return;
        }
      }

      if (gameState === "idle" || gameState === "over") { startGame(); return; }
      togglePause();
      return;
    }

    // Swipe direction
    if (gameState !== "running") return;

    if (absDx > absDy) {
      setDirection(dx > 0 ? DIR.RIGHT : DIR.LEFT);
    } else {
      setDirection(dy > 0 ? DIR.DOWN : DIR.UP);
    }
  }, { passive: false });

  // Prevent canvas context-menu on long press
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  /* ── Play Again button ───────────────────────────────────── */
  btnPlayAgain.addEventListener("click", startGame);

  /* ── Touch arrow buttons ─────────────────────────────────── */
  function bindDirBtn(id, dir) {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener("touchstart", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (gameState === "idle" || gameState === "over") { startGame(); return; }
      if (gameState === "paused") { togglePause(); return; }
      setDirection(dir);
    }, { passive: false });
    btn.addEventListener("click", () => {
      if (gameState === "idle" || gameState === "over") { startGame(); return; }
      if (gameState === "paused") { togglePause(); return; }
      setDirection(dir);
    });
  }
  bindDirBtn("btn-up",    DIR.UP);
  bindDirBtn("btn-down",  DIR.DOWN);
  bindDirBtn("btn-left",  DIR.LEFT);
  bindDirBtn("btn-right", DIR.RIGHT);

  /* ── Resize handling ─────────────────────────────────────── */
  window.addEventListener("resize", resizeCanvas);

  /* ── Touch detection ─────────────────────────────────────── */
  if (('ontouchstart' in window) || navigator.maxTouchPoints > 0) {
    document.body.classList.add("has-touch");
  }

  /* ── Boot ─────────────────────────────────────────────────── */
  applyDifficulty("medium");
  gameState = "idle";
  initGame();
  resizeCanvas();
})();
