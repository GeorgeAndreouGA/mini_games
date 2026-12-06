import Phaser from "phaser";

(() => {
  "use strict";

  const coarsePointer = window.matchMedia("(hover: none), (pointer: coarse)").matches;
  // Short landscape phones (e.g. 844x390) count as narrow too, so they get the phone grid
  const narrowViewport = window.matchMedia("(max-width: 760px), (orientation: landscape) and (max-height: 500px)").matches;
  const portraitViewport = window.innerHeight >= window.innerWidth;
  const hasTouchInput = ("ontouchstart" in window) || navigator.maxTouchPoints > 0 || coarsePointer;

  /* ── Difficulty presets ──────────────────────────────────── */
  const HARD = { cols: 36, rows: 20, baseInterval: 100, speedStep: 1, bombs: 5, bombInterval: 3 };
  const MOBILE_HARD_PORTRAIT = { cols: 16, rows: 20, baseInterval: 104, speedStep: 1, bombs: 4, bombInterval: 4 };
  const MOBILE_HARD_LANDSCAPE = { cols: 24, rows: 14, baseInterval: 102, speedStep: 1, bombs: 4, bombInterval: 4 };
  const ACTIVE = hasTouchInput && narrowViewport
    ? (portraitViewport ? MOBILE_HARD_PORTRAIT : MOBILE_HARD_LANDSCAPE)
    : HARD;

  /* ── Config ──────────────────────────────────────────────── */
  const COLS          = ACTIVE.cols;
  const ROWS          = ACTIVE.rows;
  const BASE_INTERVAL = ACTIVE.baseInterval;
  const SPEED_STEP    = ACTIVE.speedStep;
  const MAX_BOMBS     = ACTIVE.bombs;
  const BOMB_INTERVAL = ACTIVE.bombInterval;

  /* ── Constants ───────────────────────────────────────────── */
  const MIN_INTERVAL          = 60;
  const SCORE_PER_FOOD        = 10;
  const DEATH_ANIM_MS         = 500;
  const COMBO_WINDOW_MS       = 5000;   // ms between eats to maintain combo
  const POWERUP_FOOD_INTERVAL = 15;     // food eaten between powerup spawns
  const POWERUP_TTL           = 8000;   // powerup lifetime ms
  const POWERUP_BLINK_MS      = 2000;   // blink during last N ms of TTL
  const POWERUP_TYPES         = ["golden", "slowmo", "shrink", "ghost"];
  const SLOWMO_DURATION       = 5000;
  const GHOST_DURATION        = 5000;
  const COUNTDOWN_STEP_MS     = 800;    // ms per countdown number

  /* ── Power-up colours ────────────────────────────────────── */
  const POWERUP_PALETTE = {
    golden: { base: "#ffd740", light: "#fff176", shadow: "rgba(255,215,64,0.7)"  },
    slowmo: { base: "#29b6f6", light: "#81d4fa", shadow: "rgba(41,182,246,0.7)"  },
    shrink: { base: "#ce93d8", light: "#f3e5f5", shadow: "rgba(206,147,216,0.7)" },
    ghost:  { base: "#80deea", light: "#e0f7fa", shadow: "rgba(128,222,234,0.7)" },
  };

  /* ── Direction vectors ───────────────────────────────────── */
  const DIR = {
    UP:    { x:  0, y: -1 },
    DOWN:  { x:  0, y:  1 },
    LEFT:  { x: -1, y:  0 },
    RIGHT: { x:  1, y:  0 },
  };

  const BASE_WIDTH  = COLS * 30;
  const BASE_HEIGHT = ROWS * 30;
  const SNAKE_TEXTURE_KEY = "snake-board-texture";
  const SCORE_KEY = `snake:bestScore:hard:${COLS}x${ROWS}`;
  const MOBILE_PERF_MODE = hasTouchInput;

  /* ── DOM refs ────────────────────────────────────────────── */
  const stageEl        = document.getElementById("game-stage");
  const scoreEl        = document.getElementById("score");
  const bestScoreEl    = document.getElementById("best-score");
  const finalScoreEl   = document.getElementById("final-score");
  const overlayStart   = document.getElementById("overlay-start");
  const overlayOver    = document.getElementById("overlay-gameover");
  const overlayPaused  = document.getElementById("overlay-paused");
  const btnPlayAgain   = document.getElementById("play-again");
  const btnMute        = document.getElementById("btn-mute");
  const btnMusic       = document.getElementById("btn-music");
  const newBestLabel   = document.getElementById("new-best-label");
  const comboBarWrap   = document.getElementById("combo-bar-wrap");
  const comboBarFill   = document.getElementById("combo-bar-fill");
  const comboLabelEl   = document.getElementById("combo-label");

  let canvas = null;
  let ctx = null;
  let boardTexture = null;
  let runtimeReady = false;
  let hasBooted = false;

  if (!stageEl) return;

  /* ── Accessibility ───────────────────────────────────────── */
  const prefersReducedMotion =
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TOUCH_FRAME_BUDGET_MS = MOBILE_PERF_MODE ? 26 : 20;

  /* ── Audio module (2a-2d) ────────────────────────────────── */
  const audio = (() => {
    let actx   = null;
    let master = null;

    // Persist mute / music states across sessions (music on by default)
    let muted        = localStorage.getItem("snake:muted") === "true";
    const storedMusic = localStorage.getItem("snake:music");
    let musicEnabled = storedMusic === null ? true : storedMusic === "true";

    // Music scheduler state
    let musicPlaying = false;
    let musicTimer   = null;
    let nextBeat     = 0;
    let beatIdx      = 0;
    const BEAT = 0.25; // 120 BPM, quarter note duration (s)
    const BASS = [65.41, 87.31, 98.00, 110.0];
    const LEAD = [523.25, 659.25, 783.99, 880.0, 783.99, 659.25, 523.25, 659.25];

    function init() {
      if (actx) {
        if (actx.state === "suspended") actx.resume();
        return;
      }
      /* Only create AudioContext after a confirmed user activation */
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      try {
        actx   = new (window.AudioContext || window["webkitAudioContext"])();
        master = actx.createGain();
        master.gain.value = muted ? 0 : 0.3;
        master.connect(actx.destination);
      } catch (_) { /* AudioContext unavailable */ }
    }

    // ── Primitive sound builders ─────────────────────────────
    function beepAt(freq, dur, type, gain, delay = 0) {
      if (!actx || muted) return;
      const t   = actx.currentTime + delay;
      const osc = actx.createOscillator();
      const env = actx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      env.gain.setValueAtTime(gain, t);
      env.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(env); env.connect(master);
      osc.start(t); osc.stop(t + dur + 0.01);
    }

    function sweepAt(f0, f1, dur, type, gain, delay = 0) {
      if (!actx || muted) return;
      const t   = actx.currentTime + delay;
      const osc = actx.createOscillator();
      const env = actx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      env.gain.setValueAtTime(gain, t);
      env.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(env); env.connect(master);
      osc.start(t); osc.stop(t + dur + 0.01);
    }

    function noise(dur, gain = 0.25) {
      if (!actx || muted) return;
      const n    = Math.ceil(actx.sampleRate * dur);
      const buf  = actx.createBuffer(1, n, actx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
      const src  = actx.createBufferSource();
      const env  = actx.createGain();
      src.buffer = buf;
      env.gain.setValueAtTime(gain, actx.currentTime);
      env.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
      src.connect(env); env.connect(master);
      src.start(); src.stop(actx.currentTime + dur + 0.01);
    }

    // ── Sound effects (2b) ───────────────────────────────────
    function eat() {
      beepAt(660, 0.08, "square", 0.28);
      beepAt(880, 0.08, "square", 0.28, 0.09);
    }

    function die() {
      noise(0.3, 0.28);
      sweepAt(300, 80, 0.6, "sawtooth", 0.22);
    }

    function powerup() {
      sweepAt(400, 1200, 0.2, "sawtooth", 0.2);
    }

    function turn() {
      beepAt(220, 0.018, "sine", 0.08);
    }

    function pauseBlip() {
      beepAt(440, 0.06, "square", 0.18);
    }

    function resumeBlip() {
      beepAt(550, 0.06, "square", 0.18);
    }

    function uiClick() {
      beepAt(600, 0.025, "sine", 0.12);
    }

    function combo() {
      beepAt(523, 0.08, "triangle", 0.18);
      beepAt(659, 0.08, "triangle", 0.18, 0.09);
      beepAt(784, 0.08, "triangle", 0.18, 0.18);
    }

    function countBeep(n) {
      // n=3,2,1 → descending pitch; n=0 ("GO!") → ascending sweep
      if (n === 0) {
        sweepAt(600, 1200, 0.18, "square", 0.2);
      } else {
        beepAt(880 - n * 60, 0.12, "square", 0.22);
      }
    }

    // ── Background music (2c) ────────────────────────────────
    function noteAt(freq, dur, type, gain, t) {
      if (!actx) return;
      const osc = actx.createOscillator();
      const env = actx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      env.gain.setValueAtTime(0.001, t);
      env.gain.linearRampToValueAtTime(gain, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.85);
      osc.connect(env); env.connect(master);
      osc.start(t); osc.stop(t + dur + 0.02);
    }

    function scheduleMusicBeat() {
      if (!musicPlaying || !actx) return;
      while (nextBeat < actx.currentTime + 0.2) {
        const li = beatIdx % LEAD.length;
        if (beatIdx % 2 === 0) {
          const bi = (beatIdx / 2 | 0) % BASS.length;
          noteAt(BASS[bi], BEAT * 1.8, "square", 0.06, nextBeat);
        }
        noteAt(LEAD[li], BEAT * 0.75, "triangle", 0.03, nextBeat);
        nextBeat += BEAT;
        beatIdx++;
      }
      musicTimer = setTimeout(scheduleMusicBeat, 50);
    }

    function startMusic() {
      if (musicPlaying || !actx) return;
      musicPlaying = true;
      beatIdx  = 0;
      nextBeat = actx.currentTime + 0.05;
      scheduleMusicBeat();
    }

    function stopMusic() {
      musicPlaying = false;
      clearTimeout(musicTimer);
      musicTimer = null;
    }

    // ── Mute / music toggles (2d) ────────────────────────────
    function toggleMute() {
      muted = !muted;
      localStorage.setItem("snake:muted", muted);
      if (actx && master) {
        master.gain.setTargetAtTime(muted ? 0 : 0.3, actx.currentTime, 0.02);
      }
      return muted;
    }

    function toggleMusic() {
      musicEnabled = !musicEnabled;
      localStorage.setItem("snake:music", musicEnabled);
      if (musicEnabled && actx) startMusic();
      else stopMusic();
      return musicEnabled;
    }

    function isMuted()        { return muted; }
    function isMusicEnabled() { return musicEnabled; }

    return {
      init,
      eat, die, powerup, turn, pauseBlip, resumeBlip, uiClick, combo, countBeep,
      startMusic, stopMusic, toggleMusic, isMusicEnabled,
      toggleMute, isMuted,
    };
  })();

  /* ── State ───────────────────────────────────────────────── */
  let cellSize;
  let snake, direction, food;
  // Up to 2 buffered turns so quick double-taps (e.g. a fast U-turn) aren't lost between ticks
  const MAX_QUEUED_TURNS = 2;
  let dirQueue = [];
  let bombs, foodEatenSinceBomb;
  let score, bestScore = 0;
  let gameState;   // "idle"|"countdown"|"running"|"paused"|"over"|"dying"
  let loopTimer = null;

  // Dual-loop: rAF render at ~60 fps, setTimeout logic ticks
  let lastTickTime  = 0;
  let tickDuration  = 0;
  let rafId         = null;
  let lastFrameTime = 0;

  // Effects
  let shakeAmount    = 0;
  let dyingStartTime = 0;
  let deathPos       = null;
  let deathFlash     = false;

  // Speed tracking — based on apples eaten, not score (score inflates via combos)
  let foodEaten = 0;

  // Combo scoring (3b)
  let comboCount   = 0;
  let lastFoodTime = 0;

  // Floating score popups (3c)
  const scorePopups = [];

  // Power-ups (3a)
  let powerup               = null; // { x, y, type, spawnedAt }
  let foodEatenSincePowerup = 0;
  let slowMoActive          = false;
  let slowMoEnd             = 0;
  let ghostActive           = false;
  let ghostEnd              = 0;

  // Countdown (3e)
  let countdownStartTime = 0;

  // When the game was paused, so timed effects can be shifted on resume
  let pausedAt = 0;

  /* ── Background checker pattern cache (1c) ───────────────── */
  let bgPattern     = null;
  let bgPatternSize = 0;
  let bgVignette = null;
  let bgVignetteW = 0;
  let bgVignetteH = 0;

  function getBgPattern() {
    if (bgPattern && bgPatternSize === cellSize) return bgPattern;
    const cs  = Math.round(cellSize);
    const off = document.createElement("canvas");
    off.width = off.height = cs * 2;
    const oc  = off.getContext("2d");
    oc.fillStyle = "rgba(255,255,255,0.04)";
    oc.fillRect(0, 0, cs * 2, cs * 2);
    oc.fillStyle = "rgba(255,255,255,0.04)";
    oc.fillRect(0, 0, cs, cs);
    oc.fillRect(cs, cs, cs, cs);
    bgPattern     = ctx.createPattern(off, "repeat");
    bgPatternSize = cellSize;
    return bgPattern;
  }

  function getVignette(w, h) {
    if (bgVignette && bgVignetteW === w && bgVignetteH === h) return bgVignette;

    const vig = ctx.createRadialGradient(
      w / 2, h / 2, Math.min(w, h) * 0.1,
      w / 2, h / 2, Math.max(w, h) * 0.75
    );
    vig.addColorStop(0, "#1e6b24");
    vig.addColorStop(1, "#0a2e0e");

    bgVignette = vig;
    bgVignetteW = w;
    bgVignetteH = h;
    return bgVignette;
  }

  /* ── Particle system (1f) ────────────────────────────────── */
  const particles = [];
  const BURST_SCALE = MOBILE_PERF_MODE ? 0.6 : 1;

  function spawnBurst(x, y, color, count = 12) {
    const burstCount = Math.max(4, Math.round(count * BURST_SCALE));
    for (let i = 0; i < burstCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (0.5 + Math.random()) * cellSize * 0.18;
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life:  1.0,
        decay: 0.022 + Math.random() * 0.018,
        size:  (0.25 + Math.random() * 0.45) * cellSize * 0.18,
        color,
      });
    }
  }

  function spawnFuse(x, y) {
    if (Math.random() > 0.4) return;
    particles.push({
      x, y,
      vx: (Math.random() - 0.5) * cellSize * 0.07,
      vy: -(0.6 + Math.random() * 0.6) * cellSize * 0.09,
      life:  1.0,
      decay: 0.055 + Math.random() * 0.04,
      size:  (0.2 + Math.random() * 0.3) * cellSize * 0.14,
      color: Math.random() > 0.5 ? "#ffb300" : "#ff6f00",
    });
  }

  function updateParticles(dtN) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x    += p.vx * dtN;
      p.y    += p.vy * dtN;
      p.vy   += 0.12 * dtN;
      p.life -= p.decay * dtN;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle   = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.5, p.size * p.life), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /* ── Floating score popups (3c) ──────────────────────────── */
  function spawnPopup(text, x, y, color) {
    scorePopups.push({
      text, x, y, color,
      vy:   -cellSize * 0.035,
      life: 1.0,
    });
  }

  function updatePopups(dtN) {
    for (let i = scorePopups.length - 1; i >= 0; i--) {
      const p = scorePopups[i];
      p.y    += p.vy * dtN;
      p.life -= 0.016 * dtN;
      if (p.life <= 0) scorePopups.splice(i, 1);
    }
  }

  function drawPopups() {
    for (const p of scorePopups) {
      ctx.save();
      ctx.globalAlpha  = Math.max(0, p.life);
      ctx.font         = `bold ${Math.round(cellSize * 0.46)}px 'Segoe UI', Tahoma, sans-serif`;
      ctx.textAlign    = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle    = p.color;
      if (!MOBILE_PERF_MODE) {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
      }
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
  }

  /* ── Power-up helpers (3a) ───────────────────────────────── */
  function spawnPowerup() {
    const type = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
    const pos  = randomFreePos();
    powerup = { x: pos.x, y: pos.y, type, spawnedAt: performance.now() };
  }

  function applyPowerup(type) {
    audio.powerup();
    const px  = powerup.x * cellSize + cellSize / 2;
    const py  = powerup.y * cellSize + cellSize / 2;
    const col = POWERUP_PALETTE[type].base;
    spawnBurst(px, py, col, 18);

    switch (type) {
      case "golden":
        score += 50;
        scoreEl.textContent = score;
        spawnPopup("+50 GOLDEN!", px, py, col);
        break;
      case "slowmo":
        slowMoActive = true;
        slowMoEnd    = performance.now() + SLOWMO_DURATION;
        spawnPopup("SLOW-MO!", px, py, col);
        break;
      case "shrink": {
        const removeCount = Math.min(3, snake.length - 1);
        snake.splice(snake.length - removeCount, removeCount);
        spawnPopup("SHRINK!", px, py, col);
        break;
      }
      case "ghost":
        ghostActive = true;
        ghostEnd    = performance.now() + GHOST_DURATION;
        spawnPopup("GHOST!", px, py, col);
        break;
    }
  }

  // Draw a 5-pointed star at (cx, cy)
  function drawStar(cx, cy, outerR, innerR) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const angle = (i * Math.PI) / 5 - Math.PI / 2;
      const r_    = i % 2 === 0 ? outerR : innerR;
      const mx    = cx + Math.cos(angle) * r_;
      const my    = cy + Math.sin(angle) * r_;
      i === 0 ? ctx.moveTo(mx, my) : ctx.lineTo(mx, my);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawPowerupTile(pu, now) {
    const px  = pu.x * cellSize + cellSize / 2;
    const py  = pu.y * cellSize + cellSize / 2;
    const r   = cellSize * 0.38;
    const pal = POWERUP_PALETTE[pu.type];
    const pulse = 1 + Math.sin(now * 0.006) * 0.07;

    // Glowing body
    ctx.save();
    if (!MOBILE_PERF_MODE) {
      ctx.shadowColor = pal.shadow;
      ctx.shadowBlur  = cellSize * 0.9;
    }
    const gr = ctx.createRadialGradient(
      px - r * 0.25, py - r * 0.3, 0, px, py, r * pulse
    );
    gr.addColorStop(0, pal.light);
    gr.addColorStop(1, pal.base);
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(px, py, r * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Type-specific symbol
    const s = cellSize * 0.16;
    ctx.save();
    ctx.strokeStyle = "rgba(0,0,0,0.65)";
    ctx.fillStyle   = "rgba(0,0,0,0.65)";
    ctx.lineWidth   = Math.max(1.5, cellSize * 0.07);
    ctx.lineCap     = "round";
    ctx.lineJoin    = "round";

    switch (pu.type) {
      case "golden":
        drawStar(px, py, s * 1.2, s * 0.55);
        break;
      case "slowmo":
        // Clock face
        ctx.beginPath(); ctx.arc(px, py, s, 0, Math.PI * 2); ctx.stroke();
        // Hour hand (pointing up-left)
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - s * 0.5, py - s * 0.55); ctx.stroke();
        // Minute hand (pointing right)
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + s * 0.72, py); ctx.stroke();
        break;
      case "shrink": {
        // Down-pointing arrow
        const aw = s * 0.55, ah = s * 0.5;
        ctx.beginPath();
        ctx.moveTo(px,        py + s);
        ctx.lineTo(px - s,    py - ah * 0.4);
        ctx.lineTo(px - aw,   py - ah * 0.4);
        ctx.lineTo(px - aw,   py - s);
        ctx.lineTo(px + aw,   py - s);
        ctx.lineTo(px + aw,   py - ah * 0.4);
        ctx.lineTo(px + s,    py - ah * 0.4);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case "ghost": {
        // Simple ghost silhouette
        const gr2 = s * 0.82;
        ctx.beginPath();
        ctx.arc(px, py - s * 0.1, gr2, Math.PI, 0);
        ctx.lineTo(px + gr2, py + s * 0.65);
        ctx.quadraticCurveTo(px + gr2 * 0.6, py + s * 0.3, px + gr2 * 0.4, py + s * 0.65);
        ctx.quadraticCurveTo(px,              py + s * 0.3, px - gr2 * 0.4, py + s * 0.65);
        ctx.quadraticCurveTo(px - gr2 * 0.6, py + s * 0.3, px - gr2,       py + s * 0.65);
        ctx.closePath();
        ctx.fill();
        break;
      }
    }
    ctx.restore();
  }

  /* ── Combo HUD (4) ───────────────────────────────────────── */
  function updateComboHUD() {
    if (!comboBarWrap) return;
    if (comboCount <= 0) {
      comboBarWrap.classList.add("hidden");
      return;
    }
    comboBarWrap.classList.remove("hidden");
    if (comboBarFill) comboBarFill.style.width = `${(comboCount / 4) * 100}%`;
    if (comboLabelEl)  comboLabelEl.textContent  = `x${comboCount + 1} COMBO`;
  }

  /* ── Persistent best score (3d) ─────────────────────────── */
  function loadBestScore() {
    const saved = localStorage.getItem(SCORE_KEY);
    bestScore = saved ? (parseInt(saved, 10) || 0) : 0;
    if (bestScoreEl) bestScoreEl.textContent = bestScore;
  }

  function saveBestScore() {
    localStorage.setItem(SCORE_KEY, bestScore);
  }

  /* ── Helpers ─────────────────────────────────────────────── */
  function lerp(a, b, t) { return a + (b - a) * t; }

  function refreshBoardTexture() {
    if (boardTexture) {
      boardTexture.refresh();
    }
  }

  function resizeCanvas() {
    if (!runtimeReady || !canvas || !ctx) return;
    canvas.width  = BASE_WIDTH;
    canvas.height = BASE_HEIGHT;
    cellSize  = Math.min(canvas.width / COLS, canvas.height / ROWS);
    bgPattern = null;
    bgVignette = null;
    bgVignetteW = 0;
    bgVignetteH = 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    draw(1, performance.now());
    refreshBoardTexture();
  }

  function occupiedSet() {
    const occ = new Set(snake.map(s => `${s.x},${s.y}`));
    occ.add(`${food.x},${food.y}`);
    for (const b of bombs) occ.add(`${b.x},${b.y}`);
    if (powerup) occ.add(`${powerup.x},${powerup.y}`);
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
    const base = Math.max(MIN_INTERVAL, BASE_INTERVAL - foodEaten * SPEED_STEP);
    if (slowMoActive && performance.now() < slowMoEnd) return base * 2;
    slowMoActive = false;
    return base;
  }

  /* ── Init / Reset ────────────────────────────────────────── */
  function initGame() {
    const mid  = Math.floor(COLS / 2);
    const midY = Math.floor(ROWS / 2);
    snake = [
      { x: mid,     y: midY, px: mid,     py: midY },
      { x: mid - 1, y: midY, px: mid - 1, py: midY },
      { x: mid - 2, y: midY, px: mid - 2, py: midY },
    ];
    direction     = DIR.RIGHT;
    dirQueue      = [];
    score         = 0;
    scoreEl.textContent = 0;
    bombs              = [];
    foodEatenSinceBomb = 0;
    food = randomFoodPos();

    // Reset speed / combo
    foodEaten    = 0;
    comboCount   = 0;
    lastFoodTime = 0;
    updateComboHUD();

    // Reset popups and particles
    scorePopups.length = 0;
    particles.length   = 0;

    // Reset power-up state
    powerup               = null;
    foodEatenSincePowerup = 0;
    slowMoActive          = false;
    ghostActive           = false;

    // Reset effects
    shakeAmount = 0;
    deathFlash  = false;
    deathPos    = null;

    // Hide NEW BEST label
    if (newBestLabel) newBestLabel.classList.add("hidden");
  }

  /* ── Game loop ───────────────────────────────────────────── */
  function tick() {
    lastTickTime = performance.now();
    tickDuration = currentInterval();
    if (dirQueue.length) direction = dirQueue.shift();

    const prevPos = snake.map(s => ({ x: s.x, y: s.y }));

    const head = {
      x: snake[0].x + direction.x,
      y: snake[0].y + direction.y,
    };

    // Ghost mode: pass through walls and self
    const isGhost = ghostActive && performance.now() < ghostEnd;
    if (isGhost) {
      head.x = ((head.x % COLS) + COLS) % COLS;
      head.y = ((head.y % ROWS) + ROWS) % ROWS;
    } else {
      ghostActive = false;
      if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS) {
        return gameOver();
      }
      for (const seg of snake) {
        if (seg.x === head.x && seg.y === head.y) return gameOver();
      }
      for (const b of bombs) {
        if (head.x === b.x && head.y === b.y) return gameOver();
      }
    }

    snake.unshift(head);

    // Check power-up pickup
    if (powerup && head.x === powerup.x && head.y === powerup.y) {
      applyPowerup(powerup.type);
      powerup = null;
    }

    if (head.x === food.x && head.y === food.y) {
      const nowMs = performance.now();

      // Combo tracking
      if (lastFoodTime > 0 && nowMs - lastFoodTime < COMBO_WINDOW_MS) {
        comboCount = Math.min(4, comboCount + 1);
      } else {
        comboCount = 0;
      }
      lastFoodTime = nowMs;
      foodEaten++;
      updateComboHUD();

      const mult   = comboCount + 1;
      const earned = SCORE_PER_FOOD * mult;
      score += earned;
      scoreEl.textContent = score;

      const fpx = food.x * cellSize + cellSize / 2;
      const fpy = food.y * cellSize + cellSize / 2;
      const popText = mult > 1 ? `+${earned}  x${mult}!` : `+${earned}`;
      const popColor = mult > 1 ? "#ffd740" : "#ffffff";
      spawnPopup(popText, fpx, fpy, popColor);

      audio.eat();
      if (comboCount >= 1) audio.combo();
      spawnBurst(fpx, fpy, "#ef5350", 15);
      food = randomFoodPos();

      // Powerup spawn
      foodEatenSincePowerup++;
      if (foodEatenSincePowerup >= POWERUP_FOOD_INTERVAL && !powerup) {
        spawnPowerup();
        foodEatenSincePowerup = 0;
      }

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

    for (let i = 0; i < snake.length; i++) {
      snake[i].px = i < prevPos.length ? prevPos[i].x : snake[i].x;
      snake[i].py = i < prevPos.length ? prevPos[i].y : snake[i].y;
    }

    scheduleNextTick();
  }

  function scheduleNextTick() {
    clearTimeout(loopTimer);
    loopTimer = setTimeout(tick, currentInterval());
  }

  /* ── Render loop ─────────────────────────────────────────── */
  function render(now) {
    if (!runtimeReady || !canvas || !ctx) return;

    if (
      hasTouchInput &&
      gameState === "running" &&
      lastFrameTime > 0 &&
      (now - lastFrameTime) < TOUCH_FRAME_BUDGET_MS
    ) {
      rafId = requestAnimationFrame(render);
      return;
    }

    const dtMs = lastFrameTime > 0 ? Math.min(now - lastFrameTime, 50) : 0;
    const dtN  = dtMs / 16.67;
    lastFrameTime = now;

    if (gameState === "dying") {
      const elapsed = now - dyingStartTime;
      if (elapsed >= DEATH_ANIM_MS) { finishGameOver(); return; }
      deathFlash = !prefersReducedMotion && Math.floor(elapsed / 60) % 2 === 0;
    } else {
      deathFlash = false;
    }

    if (shakeAmount > 0.5) shakeAmount *= 0.85; else shakeAmount = 0;

    updateParticles(dtN);
    updatePopups(dtN);

    const t = tickDuration > 0
      ? Math.min(1, (now - lastTickTime) / tickDuration)
      : 1;

    ctx.save();
    if (shakeAmount > 0 && !prefersReducedMotion) {
      ctx.translate(
        (Math.random() * 2 - 1) * shakeAmount,
        (Math.random() * 2 - 1) * shakeAmount
      );
    }
    if (gameState === "dying" && deathPos && !prefersReducedMotion) {
      const zp   = Math.min(1, (now - dyingStartTime) / DEATH_ANIM_MS);
      const zoom = 1 + zp * 0.28;
      ctx.translate(deathPos.x, deathPos.y);
      ctx.scale(zoom, zoom);
      ctx.translate(-deathPos.x, -deathPos.y);
    }

    draw(t, now);
    drawParticles();
    drawPopups();
    ctx.restore();
    refreshBoardTexture();

    if (gameState === "running" || gameState === "dying" || gameState === "countdown") {
      rafId = requestAnimationFrame(render);
    }
  }

  function startRender() {
    if (rafId !== null) cancelAnimationFrame(rafId);
    lastFrameTime = 0;
    rafId = requestAnimationFrame(render);
  }

  function stopRender() {
    if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
  }

  /* ── Drawing ─────────────────────────────────────────────── */
  function draw(t = 1, now = 0) {
    const w = canvas.width;
    const h = canvas.height;

    // ── 1c: Background ─────────────────────────────────────────
    ctx.fillStyle = getVignette(w, h);
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = getBgPattern();
    ctx.fillRect(0, 0, w, h);

    if (!prefersReducedMotion && !MOBILE_PERF_MODE) {
      const scanStep = hasTouchInput ? 4 : 3;
      const scanOff = (now * (hasTouchInput ? 0.01 : 0.015)) % scanStep;
      ctx.save();
      ctx.strokeStyle = "rgba(0,0,0,0.05)";
      ctx.lineWidth   = 1;
      for (let sy = -scanOff; sy < h + scanStep; sy += scanStep) {
        ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(w, sy); ctx.stroke();
      }
      ctx.restore();
    }

    ctx.strokeStyle = "rgba(0,0,0,0.10)";
    ctx.lineWidth   = 1;
    for (let i = 1; i < COLS; i++) {
      const x = Math.round(i * cellSize) + 0.5;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let j = 1; j < ROWS; j++) {
      const y = Math.round(j * cellSize) + 0.5;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath();
    ctx.moveTo(1, h - 1); ctx.lineTo(1, 1); ctx.lineTo(w - 1, 1);
    ctx.stroke();
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.moveTo(w - 1, 1); ctx.lineTo(w - 1, h - 1); ctx.lineTo(1, h - 1);
    ctx.stroke();

    // ── 1d: Food ───────────────────────────────────────────────
    if (food) {
      const fx    = food.x * cellSize + cellSize / 2;
      const fy    = food.y * cellSize + cellSize / 2;
      const r     = cellSize * 0.36;
      const pulse = 1 + Math.sin(now * 0.005) * 0.08;
      const ar    = r * pulse;

      const auraPhase = (now % 1200) / 1200;
      const auraAlpha = 0.35 * (1 - auraPhase);
      if (!MOBILE_PERF_MODE && auraAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = auraAlpha;
        ctx.strokeStyle = "#ef5350";
        ctx.lineWidth   = 2;
        ctx.beginPath();
        ctx.arc(fx, fy, ar * (1 + auraPhase * 1.8), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      if (!MOBILE_PERF_MODE) {
        ctx.shadowColor = "rgba(244,67,54,0.45)";
        ctx.shadowBlur  = cellSize * 0.7;
      }
      const appleGrad = ctx.createRadialGradient(
        fx - ar * 0.2, fy - ar * 0.25, ar * 0.05, fx, fy, ar
      );
      appleGrad.addColorStop(0, "#ef5350");
      appleGrad.addColorStop(1, "#b71c1c");
      ctx.fillStyle = appleGrad;
      ctx.beginPath(); ctx.arc(fx, fy, ar, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle   = "white";
      ctx.beginPath();
      ctx.ellipse(fx - ar * 0.28, fy - ar * 0.30,
                  ar * 0.22, ar * 0.13, -Math.PI / 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = "#5d4037";
      ctx.fillRect(fx - 1, fy - ar - cellSize * 0.23, 2, cellSize * 0.20);

      ctx.save();
      ctx.fillStyle = "#66bb6a";
      ctx.beginPath();
      ctx.ellipse(fx + cellSize * 0.07, fy - ar - cellSize * 0.08,
                  cellSize * 0.11, cellSize * 0.06, Math.PI / 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // ── 3a: Power-up tile ──────────────────────────────────────
    if (powerup) {
      const age = now - powerup.spawnedAt;
      if (age >= POWERUP_TTL) {
        powerup = null;
      } else {
        const blinkAge = age - (POWERUP_TTL - POWERUP_BLINK_MS);
        const visible  = blinkAge < 0 || Math.floor(blinkAge / 180) % 2 === 0;
        if (visible) drawPowerupTile(powerup, now);
      }
    }

    // ── 1e: Bombs ──────────────────────────────────────────────
    for (const b of bombs) {
      const bx = b.x * cellSize + cellSize / 2;
      const by = b.y * cellSize + cellSize / 2;
      const br = cellSize * 0.36;
      const spikeCount = MOBILE_PERF_MODE ? 6 : 8;

      ctx.save();
      ctx.translate(bx, by);
      if (!MOBILE_PERF_MODE) {
        ctx.rotate(now * 0.002);
      }
      ctx.fillStyle = "#212121";
      for (let k = 0; k < spikeCount; k++) {
        ctx.save();
        ctx.rotate(k * (Math.PI * 2 / spikeCount));
        ctx.beginPath();
        ctx.moveTo(-br * 0.18, -br * 0.65);
        ctx.lineTo( br * 0.18, -br * 0.65);
        ctx.lineTo(0,          -br * 1.25);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      ctx.save();
      if (!MOBILE_PERF_MODE) {
        ctx.shadowColor = "rgba(0,0,0,0.7)";
        ctx.shadowBlur  = cellSize * 0.5;
      }
      const bombGrad  = ctx.createRadialGradient(
        bx - br * 0.25, by - br * 0.25, 0, bx, by, br
      );
      bombGrad.addColorStop(0, "#616161");
      bombGrad.addColorStop(1, "#0d0d0d");
      ctx.fillStyle = bombGrad;
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      ctx.save();
      const dotR = br * 0.20 * (1 + Math.sin(now * 0.008) * 0.35);
      if (!MOBILE_PERF_MODE) {
        ctx.shadowColor = "#ef5350";
        ctx.shadowBlur  = cellSize * 0.4;
      }
      ctx.fillStyle   = "#ef5350";
      ctx.beginPath(); ctx.arc(bx, by, dotR, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      spawnFuse(bx, by - br - cellSize * 0.08);
    }

    // ── Snake ──────────────────────────────────────────────────
    if (snake.length > 0) {
      const isGhostVis = ghostActive && performance.now() < ghostEnd;

      const pts = snake.map(seg => ({
        x: lerp(seg.px, seg.x, t) * cellSize + cellSize / 2,
        y: lerp(seg.py, seg.y, t) * cellSize + cellSize / 2,
      }));
      const hd    = pts[0];
      const tl    = pts[pts.length - 1];
      const dx    = direction.x, dy = direction.y;
      const perpX = -dy, perpY = dx;

      const c0 = deathFlash ? "rgba(255,255,255,0.95)" : "hsl(130,68%,42%)";
      const c1 = deathFlash ? "rgba(200,200,200,0.90)" : "hsl(105,50%,26%)";
      const bodyGrad = ctx.createLinearGradient(hd.x, hd.y, tl.x, tl.y);
      bodyGrad.addColorStop(0, c0); bodyGrad.addColorStop(1, c1);

      ctx.save();
      if (isGhostVis) ctx.globalAlpha = 0.48;
      if (!MOBILE_PERF_MODE) {
        ctx.shadowColor   = "rgba(0,0,0,0.55)";
        ctx.shadowBlur    = cellSize * 0.45;
        ctx.shadowOffsetY = cellSize * 0.08;
      }
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.lineWidth   = cellSize * 0.85;
      ctx.strokeStyle = bodyGrad;
      ctx.beginPath(); ctx.moveTo(hd.x, hd.y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      ctx.restore();

      const sheenGrad = ctx.createLinearGradient(hd.x, hd.y, tl.x, tl.y);
      sheenGrad.addColorStop(0,   "rgba(255,255,255,0.22)");
      sheenGrad.addColorStop(0.5, "rgba(255,255,255,0.10)");
      sheenGrad.addColorStop(1,   "rgba(255,255,255,0.04)");
      ctx.save();
      if (isGhostVis) ctx.globalAlpha = 0.48;
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.lineWidth   = cellSize * 0.42;
      ctx.strokeStyle = sheenGrad;
      ctx.beginPath(); ctx.moveTo(hd.x, hd.y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      ctx.restore();

      // Ghost cyan aura outline
      if (isGhostVis) {
        ctx.save();
        ctx.globalAlpha = 0.35 + Math.sin(performance.now() * 0.005) * 0.15;
        ctx.strokeStyle = "#80deea";
        ctx.lineWidth   = cellSize * 0.92;
        ctx.lineCap     = "round";
        ctx.lineJoin    = "round";
        if (!MOBILE_PERF_MODE) {
          ctx.shadowColor = "#80deea";
          ctx.shadowBlur  = cellSize * 0.6;
        }
        ctx.beginPath(); ctx.moveTo(hd.x, hd.y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
        ctx.restore();
      }

      if (gameState !== "dying") {
        const tonguePhase = Math.sin(now * 0.004);
        if (tonguePhase > 0) {
          const tLen  = cellSize * 0.38 * tonguePhase;
          const fLen  = cellSize * 0.13;
          const tBase = { x: hd.x + dx * cellSize * 0.40, y: hd.y + dy * cellSize * 0.40 };
          const tTip  = { x: tBase.x + dx * tLen, y: tBase.y + dy * tLen };
          ctx.save();
          ctx.strokeStyle = "#e53935";
          ctx.lineWidth   = Math.max(1, cellSize * 0.065);
          ctx.lineCap     = "round";
          ctx.beginPath();
          ctx.moveTo(tBase.x, tBase.y); ctx.lineTo(tTip.x, tTip.y);
          ctx.moveTo(tTip.x, tTip.y);
          ctx.lineTo(tTip.x + dx * fLen * 0.5 + perpX * fLen,
                     tTip.y + dy * fLen * 0.5 + perpY * fLen);
          ctx.moveTo(tTip.x, tTip.y);
          ctx.lineTo(tTip.x + dx * fLen * 0.5 - perpX * fLen,
                     tTip.y + dy * fLen * 0.5 - perpY * fLen);
          ctx.stroke();
          ctx.restore();
        }
      }

      if (!deathFlash) {
        const eyeFwd    = cellSize * 0.14;
        const eyeSpread = cellSize * 0.19;
        const eyeR      = cellSize * 0.095;
        const pupilR    = cellSize * 0.052;
        const pOff      = pupilR * 0.35;
        const e1 = { x: hd.x + dx * eyeFwd + perpX * eyeSpread,
                     y: hd.y + dy * eyeFwd + perpY * eyeSpread };
        const e2 = { x: hd.x + dx * eyeFwd - perpX * eyeSpread,
                     y: hd.y + dy * eyeFwd - perpY * eyeSpread };
        ctx.save();
        if (isGhostVis) ctx.globalAlpha = 0.7;
        ctx.fillStyle = "#f0f0f0";
        ctx.beginPath(); ctx.arc(e1.x, e1.y, eyeR, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(e2.x, e2.y, eyeR, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#111";
        ctx.beginPath();
        ctx.arc(e1.x + dx * pOff, e1.y + dy * pOff, pupilR, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(e2.x + dx * pOff, e2.y + dy * pOff, pupilR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // ── 3e: Countdown overlay ──────────────────────────────────
    if (gameState === "countdown") {
      drawCountdownOverlay(now);
    }
  }

  /* ── Countdown overlay renderer (3e) — Comic-book style ─── */
  function drawCountdownOverlay(now) {
    const elapsed = now - countdownStartTime;
    const step    = Math.floor(elapsed / COUNTDOWN_STEP_MS); // 0→3, 3=GO
    if (step > 3) return;

    const label  = step >= 3 ? "GO!" : String(3 - step);
    const frac   = (elapsed % COUNTDOWN_STEP_MS) / COUNTDOWN_STEP_MS;

    // Bouncy pop-in: overshoot then settle
    let scaleIn;
    if (frac < 0.15)      scaleIn = 0.3 + (frac / 0.15) * 1.5;   // 0.3 → 1.8
    else if (frac < 0.30) scaleIn = 1.8 - ((frac - 0.15) / 0.15) * 0.6; // 1.8 → 1.2
    else if (frac < 0.40) scaleIn = 1.2 - ((frac - 0.30) / 0.10) * 0.2; // 1.2 → 1.0
    else                  scaleIn = 1.0;
    const alpha = frac > 0.75 ? 1 - (frac - 0.75) / 0.25 : 1;

    // Slight rotation wobble
    const wobble = frac < 0.4 ? Math.sin(frac * Math.PI * 6) * (0.08 * (1 - frac / 0.4)) : 0;

    const cx = canvas.width  / 2;
    const cy = canvas.height / 2;
    const fs = Math.round(canvas.width * 0.24);

    // Comic starburst background
    ctx.save();
    ctx.globalAlpha = alpha * 0.92;
    ctx.translate(cx, cy);
    ctx.rotate(wobble * 0.3);
    const spikes = 12;
    const outerR = fs * (label === "GO!" ? 1.5 : 1.1);
    const innerR = outerR * 0.65;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r   = i % 2 === 0 ? outerR : innerR;
      const ang = (i * Math.PI) / spikes - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
      else         ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
    }
    ctx.closePath();
    ctx.fillStyle   = step >= 3 ? "#78d64b" : "#ffe600";
    ctx.fill();
    ctx.strokeStyle = "#111111";
    ctx.lineWidth   = Math.max(3, canvas.width * 0.007);
    ctx.lineJoin    = "round";
    ctx.stroke();
    ctx.restore();

    // Comic text with thick ink outline
    ctx.save();
    ctx.globalAlpha  = alpha;
    ctx.translate(cx, cy);
    ctx.scale(scaleIn, scaleIn);
    ctx.rotate(wobble);
    ctx.font         = `${fs}px 'Bangers', 'Impact', sans-serif`;
    ctx.textAlign    = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin     = "round";

    // Ink outline
    ctx.strokeStyle = "#111111";
    ctx.lineWidth   = Math.max(6, fs * 0.08);
    ctx.strokeText(label, 0, 2);

    // Fill color
    if (step >= 3) {
      ctx.fillStyle = "#ffffff";
    } else if (step === 0) {
      ctx.fillStyle = "#e8103a"; // cherry for "3"
    } else if (step === 1) {
      ctx.fillStyle = "#ffe600"; // canary for "2"
    } else {
      ctx.fillStyle = "#78d64b"; // green for "1"
    }
    ctx.fillText(label, 0, 2);

    // Highlight shimmer on top
    ctx.globalAlpha = alpha * 0.3;
    ctx.fillStyle   = "#ffffff";
    ctx.fillText(label, -1, 0);
    ctx.restore();
  }

  /* ── State transitions ───────────────────────────────────── */
  function startCountdown() {
    if (!runtimeReady || !canvas || !ctx) return;

    initGame();
    overlayStart.classList.add("hidden");
    overlayOver.classList.add("hidden");
    overlayPaused.classList.add("hidden");
    gameState          = "countdown";
    countdownStartTime = performance.now();
    audio.init();
    if (audio.isMusicEnabled()) audio.startMusic();
    startRender();

    // Schedule countdown beeps and game start
    audio.countBeep(3);
    setTimeout(() => { if (gameState === "countdown") audio.countBeep(2); }, COUNTDOWN_STEP_MS);
    setTimeout(() => { if (gameState === "countdown") audio.countBeep(1); }, COUNTDOWN_STEP_MS * 2);
    setTimeout(() => { if (gameState === "countdown") audio.countBeep(0); }, COUNTDOWN_STEP_MS * 3);
    setTimeout(() => {
      if (gameState === "countdown") {
        gameState    = "running";
        lastTickTime = performance.now();
        tickDuration = currentInterval();
        scheduleNextTick();
        // Tab was hidden during the countdown: start paused instead of running unseen
        if (document.hidden) togglePause();
      }
    }, COUNTDOWN_STEP_MS * 4);
  }

  function gameOver() {
    clearTimeout(loopTimer);
    audio.die();
    audio.stopMusic();
    gameState      = "dying";
    dyingStartTime = performance.now();
    deathPos = {
      x: lerp(snake[0].px, snake[0].x, 1) * cellSize + cellSize / 2,
      y: lerp(snake[0].py, snake[0].y, 1) * cellSize + cellSize / 2,
    };
    shakeAmount = prefersReducedMotion ? 0 : 15;
    spawnBurst(deathPos.x, deathPos.y, "#ff5722", 20);
    spawnBurst(deathPos.x, deathPos.y, "#ffb300", 20);
    startRender();
  }

  function finishGameOver() {
    stopRender();
    deathFlash = false;
    gameState  = "over";

    // Persistent best score (3d)
    if (score > bestScore) {
      bestScore = score;
      saveBestScore();
      bestScoreEl.textContent = bestScore;
      if (newBestLabel) newBestLabel.classList.remove("hidden");
    } else {
      if (newBestLabel) newBestLabel.classList.add("hidden");
    }

    finalScoreEl.textContent = score;
    draw(1, performance.now());
    refreshBoardTexture();
    overlayOver.classList.remove("hidden");
  }

  function togglePause() {
    if (gameState === "running") {
      clearTimeout(loopTimer);
      stopRender();
      audio.pauseBlip();
      audio.stopMusic();
      for (const seg of snake) { seg.px = seg.x; seg.py = seg.y; }
      pausedAt  = performance.now();
      gameState = "paused";
      overlayPaused.classList.remove("hidden");
    } else if (gameState === "paused") {
      overlayPaused.classList.add("hidden");
      // Time spent paused shouldn't eat into combo, power-up or slow-mo/ghost timers
      const pausedFor = performance.now() - pausedAt;
      if (lastFoodTime > 0) lastFoodTime += pausedFor;
      if (powerup) powerup.spawnedAt += pausedFor;
      slowMoEnd += pausedFor;
      ghostEnd  += pausedFor;
      gameState    = "running";
      lastTickTime = performance.now();
      tickDuration = currentInterval();
      audio.resumeBlip();
      if (audio.isMusicEnabled()) audio.startMusic();
      scheduleNextTick();
      startRender();
    }
  }

  function resetToIdle() {
    clearTimeout(loopTimer);
    stopRender();
    audio.stopMusic();
    gameState = "idle";
    initGame();
    loadBestScore();
    overlayStart.classList.remove("hidden");
    overlayOver.classList.add("hidden");
    overlayPaused.classList.add("hidden");
    resizeCanvas();
  }

  /* ── Update audio button icons ───────────────────────────── */
  function updateAudioBtns() {
    if (btnMute) {
      btnMute.textContent = audio.isMuted() ? "🔇" : "🔊";
      btnMute.classList.toggle("off", audio.isMuted());
    }
    if (btnMusic) {
      btnMusic.classList.toggle("off", !audio.isMusicEnabled());
    }
  }


  /* ── Input: direction ────────────────────────────────────── */
  function setDirection(dir) {
    if (dirQueue.length >= MAX_QUEUED_TURNS) return;
    const last = dirQueue.length ? dirQueue[dirQueue.length - 1] : direction;
    if (dir.x + last.x === 0 && dir.y + last.y === 0) return;
    if (dir.x === last.x && dir.y === last.y) return;
    audio.turn();
    dirQueue.push(dir);
  }

  /* ── Keyboard input ──────────────────────────────────────── */
  document.addEventListener("keydown", (e) => {
    audio.init();
    if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"," "].includes(e.key)) {
      e.preventDefault();
    }
    if (e.key === "m" || e.key === "M") {
      const nowMuted = audio.toggleMute();
      updateAudioBtns();
      if (!nowMuted) audio.uiClick();
      return;
    }
    if (e.key === " " || e.key === "Space") {
      if (gameState === "dying" || gameState === "countdown") return;
      if (gameState === "idle" || gameState === "over") { startCountdown(); return; }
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
  let touchStartX    = 0;
  let touchStartY    = 0;
  let touchStartTime = 0;
  let activeTouchId  = null;
  let swipeTracking  = false;
  const SWIPE_THRESHOLD = Math.max(22, Math.min(34, Math.round(window.innerWidth * 0.07)));
  const TAP_THRESHOLD = Math.max(10, Math.round(SWIPE_THRESHOLD * 0.45));
  const TAP_MAX_MS = 260;
  const SWIPE_AXIS_RATIO = 1.12;

  function findTouchById(touchList, id) {
    for (let i = 0; i < touchList.length; i++) {
      if (touchList[i].identifier === id) return touchList[i];
    }
    return null;
  }

  function isGameArea(el) {
    return el && el.closest(".canvas-wrapper, .touch-controls");
  }

  function isInteractive(el) {
    return el && el.closest(
      "button, a, details, summary, .how-to-play, .touch-controls, [role='dialog'], #snake-settings-btn, #snake-settings-panel"
    );
  }

  document.addEventListener("touchstart", (e) => {
    if (!isGameArea(e.target) || isInteractive(e.target)) return;
    if (swipeTracking) return;

    audio.init();
    const t = e.changedTouches[0];
    activeTouchId = t.identifier;
    swipeTracking = true;
    touchStartX    = t.clientX;
    touchStartY    = t.clientY;
    touchStartTime = Date.now();
    e.preventDefault();
  }, { passive: false });

  document.addEventListener("touchmove", (e) => {
    if (!swipeTracking || activeTouchId === null) return;
    const t = findTouchById(e.touches, activeTouchId);
    if (!t) return;

    e.preventDefault();
  }, { passive: false });

  document.addEventListener("touchend", (e) => {
    if (!swipeTracking || activeTouchId === null) return;

    const t = findTouchById(e.changedTouches, activeTouchId);
    if (!t) return;

    if (isInteractive(e.target)) {
      swipeTracking = false;
      activeTouchId = null;
      return;
    }

    e.preventDefault();
    swipeTracking = false;
    activeTouchId = null;

    const dx   = t.clientX - touchStartX;
    const dy   = t.clientY - touchStartY;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    const elapsed = Date.now() - touchStartTime;

    if (absDx < TAP_THRESHOLD && absDy < TAP_THRESHOLD && elapsed <= TAP_MAX_MS) {
      if (gameState === "dying" || gameState === "countdown") return;
      if (gameState === "over") {
        const r = btnPlayAgain.getBoundingClientRect();
        if (t.clientX >= r.left && t.clientX <= r.right &&
            t.clientY >= r.top  && t.clientY <= r.bottom) {
          startCountdown(); return;
        }
      }
      if (gameState === "idle" || gameState === "over") { startCountdown(); return; }
      togglePause();
      return;
    }

    if (gameState !== "running") return;

    if (absDx > absDy * SWIPE_AXIS_RATIO && absDx > SWIPE_THRESHOLD) {
      setDirection(dx > 0 ? DIR.RIGHT : DIR.LEFT);
    } else if (absDy > absDx * SWIPE_AXIS_RATIO && absDy > SWIPE_THRESHOLD) {
      setDirection(dy > 0 ? DIR.DOWN : DIR.UP);
    }
  }, { passive: false });

  document.addEventListener("touchcancel", (e) => {
    if (!swipeTracking || activeTouchId === null) return;
    const canceled = findTouchById(e.changedTouches, activeTouchId);
    if (!canceled) return;

    swipeTracking = false;
    activeTouchId = null;
  }, { passive: true });

  stageEl.addEventListener("contextmenu", (e) => e.preventDefault());

  /* ── Play Again button ───────────────────────────────────── */
  btnPlayAgain.addEventListener("click", () => {
    audio.init();
    audio.uiClick();
    startCountdown();
  });

  /* ── Mute / music buttons ────────────────────────────────── */
  if (btnMute) {
    btnMute.addEventListener("click", () => {
      audio.init();
      audio.uiClick();
      audio.toggleMute();
      updateAudioBtns();
    });
  }

  if (btnMusic) {
    btnMusic.addEventListener("click", () => {
      audio.init();
      audio.uiClick();
      audio.toggleMusic();
      updateAudioBtns();
    });
  }

  /* ── Touch arrow buttons ─────────────────────────────────── */
  function bindDirBtn(id, dir) {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener("touchstart", (e) => {
      e.preventDefault();
      e.stopPropagation();
      audio.init();
      if (gameState === "dying" || gameState === "countdown") return;
      if (gameState === "idle" || gameState === "over") { startCountdown(); return; }
      if (gameState === "paused") { togglePause(); return; }
      setDirection(dir);
    }, { passive: false });
    btn.addEventListener("click", () => {
      audio.init();
      if (gameState === "dying" || gameState === "countdown") return;
      if (gameState === "idle" || gameState === "over") { startCountdown(); return; }
      if (gameState === "paused") { togglePause(); return; }
      setDirection(dir);
    });
  }
  bindDirBtn("btn-up",    DIR.UP);
  bindDirBtn("btn-down",  DIR.DOWN);
  bindDirBtn("btn-left",  DIR.LEFT);
  bindDirBtn("btn-right", DIR.RIGHT);

  /* ── Auto-pause when the tab/app is hidden or loses focus ── */
  function autoPause() {
    if (gameState === "running") togglePause();
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) autoPause(); });
  window.addEventListener("blur", autoPause);
  window.addEventListener("pagehide", autoPause);

  /* ── Fit the board so header, board and D-pad share one screen ── */
  const containerEl = document.querySelector(".game-container");
  const wrapperEl   = document.querySelector(".canvas-wrapper");
  const touchCtlEl  = document.getElementById("touch-controls");
  function fitBoard() {
    if (!containerEl || !wrapperEl) return;
    const root = document.documentElement;
    // Everything stacked above/below the board that must stay on screen:
    // header, combo bar and (on touch) the D-pad. Measure it as the height
    // of that stack minus the board itself, so wrapping headers are handled.
    const showsPad = touchCtlEl && getComputedStyle(touchCtlEl).display !== "none";
    const lastEl   = showsPad ? touchCtlEl : wrapperEl;
    const top      = containerEl.getBoundingClientRect().top + window.scrollY;
    const bottom   = lastEl.getBoundingClientRect().bottom + window.scrollY;
    const chrome   = (bottom - top) - wrapperEl.getBoundingClientRect().height;
    const padBottom = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    const shadow    = 6; // drop shadow under the last panel
    const avail     = Math.max(120, window.innerHeight - top - chrome - padBottom - shadow);
    root.style.setProperty("--board-avail-h", avail + "px");
  }
  function onResize() {
    fitBoard();
    resizeCanvas();
  }
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", () => setTimeout(onResize, 150));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitBoard);

  /* ── Touch detection ─────────────────────────────────────── */
  if (hasTouchInput) {
    document.body.classList.add("has-touch");
  }

  function bootSnakeRuntime() {
    document.documentElement.style.setProperty('--grid-aspect', (COLS / ROWS).toString());
    fitBoard();
    gameState = "idle";
    loadBestScore();
    initGame();
    resizeCanvas();
    updateAudioBtns();
  }

  class SnakeScene extends Phaser.Scene {
    constructor() {
      super("SnakeScene");
    }

    create() {
      this.cameras.main.setBackgroundColor("#1b5e20");

      boardTexture = this.textures.createCanvas(SNAKE_TEXTURE_KEY, BASE_WIDTH, BASE_HEIGHT);
      canvas = boardTexture.canvas;
      ctx = boardTexture.context;

      this.add.image(0, 0, SNAKE_TEXTURE_KEY).setOrigin(0, 0);

      runtimeReady = true;

      if (!hasBooted) {
        hasBooted = true;
        bootSnakeRuntime();
      }
    }
  }

  const phaserGame = new Phaser.Game({
    type: Phaser.AUTO,
    parent: stageEl,
    width: BASE_WIDTH,
    height: BASE_HEIGHT,
    backgroundColor: "#1b5e20",
    antialias: true,
    scene: [SnakeScene]
  });

  window.__snakePhaserGame = phaserGame;
})();
