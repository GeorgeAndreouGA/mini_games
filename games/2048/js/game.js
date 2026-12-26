import Phaser from 'phaser';

(() => {
  'use strict';

  const stageEl = document.getElementById('game-stage');
  const gameContainerEl = document.getElementById('game-container');
  const scoreEl = document.getElementById('score');
  const overlayGameOver = document.getElementById('overlay-gameover');
  const overlayWin = document.getElementById('overlay-win');
  const finalScoreEl = document.getElementById('final-score');
  const hintEl = document.getElementById('hint');

  const COLOR_MAP = {
    2: { fill: 0xfff7e6, text: '#5c4b36' },
    4: { fill: 0xffe9c7, text: '#5c4b36' },
    8: { fill: 0xf9b26b, text: '#111111' },
    16: { fill: 0xf58c4c, text: '#111111' },
    32: { fill: 0xf56a4b, text: '#111111' },
    64: { fill: 0xf24a2e, text: '#ffffff' },
    128: { fill: 0xffd05a, text: '#111111' },
    256: { fill: 0xffc135, text: '#111111' },
    512: { fill: 0xffad1f, text: '#111111' },
    1024: { fill: 0xff9c00, text: '#111111' },
    2048: { fill: 0xffe600, text: '#111111' },
    4096: { fill: 0xb57bee, text: '#111111' },
    super: { fill: 0x3c3a32, text: '#ffffff' }
  };

  const diffButtons = document.querySelectorAll('.diff-btn');
  const keyMap = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    w: 'up',
    s: 'down',
    a: 'left',
    d: 'right'
  };

  let activeScene = null;

  function reduceMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches || !!window._g2048NoMotion;
  }

  function playSound(name) {
    if (window.g2048Sound && window.g2048Sound.play) {
      window.g2048Sound.play(name);
    }
  }

  function setHint() {
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    hintEl.textContent = isTouch ? 'Swipe to move tiles' : 'Arrow keys to move';
  }

  function setActiveDifficulty(size) {
    diffButtons.forEach((btn) => {
      const match = Number(btn.dataset.size) === size;
      btn.classList.toggle('active', match);
    });
  }

  class Game2048Scene extends Phaser.Scene {
    constructor() {
      super('Game2048Scene');

      this.size = 4;
      this.winTarget = 2048;
      this.grid = [];
      this.score = 0;
      this.won = false;
      this.keepGoing = false;
      this.moving = false;
      this.tileId = 0;

      this.metrics = { boardSize: 540, gap: 14, cell: 121 };

      this.bgGraphics = null;
      this.tileLayer = null;
      this.tileSprites = new Map();
    }

    create() {
      activeScene = this;
      this.bgGraphics = this.add.graphics();
      this.tileLayer = this.add.container(0, 0);

      this.newGame();
    }

    setBoardSize(size) {
      if (![3, 4, 5].includes(size)) return;
      this.size = size;
      this.winTarget = size === 5 ? 4096 : 2048;
      this.newGame();
    }

    computeMetrics() {
      const boardSize = Math.floor(Math.max(200, Math.min(stageEl.clientWidth || 540, 1600)));
      const gap = Math.max(8, Math.floor(boardSize * 0.028));
      const cell = (boardSize - gap * (this.size + 1)) / this.size;
      return { boardSize, gap, cell };
    }

    tilePos(row, col) {
      const x = this.metrics.gap + col * (this.metrics.cell + this.metrics.gap) + this.metrics.cell / 2;
      const y = this.metrics.gap + row * (this.metrics.cell + this.metrics.gap) + this.metrics.cell / 2;
      return { x, y };
    }

    fontSizeForValue(value) {
      const cell = this.metrics.cell;
      if (value >= 100000) return Math.floor(cell * 0.22);
      if (value >= 10000) return Math.floor(cell * 0.28);
      if (value >= 1024) return Math.floor(cell * 0.34);
      if (value >= 128) return Math.floor(cell * 0.4);
      return Math.floor(cell * 0.48);
    }

    styleForValue(value) {
      if (value > 4096) return COLOR_MAP.super;
      return COLOR_MAP[value] || COLOR_MAP.super;
    }

    layoutBoard() {
      this.metrics = this.computeMetrics();
      this.scale.resize(this.metrics.boardSize, this.metrics.boardSize);

      this.bgGraphics.clear();

      for (let r = 0; r < this.size; r++) {
        for (let c = 0; c < this.size; c++) {
          const x = this.metrics.gap + c * (this.metrics.cell + this.metrics.gap);
          const y = this.metrics.gap + r * (this.metrics.cell + this.metrics.gap);
          const radius = Math.max(6, Math.floor(this.metrics.cell * 0.08));

          this.bgGraphics.fillStyle(0xfffef8, 1);
          this.bgGraphics.fillRoundedRect(x, y, this.metrics.cell, this.metrics.cell, radius);
          this.bgGraphics.lineStyle(2, 0x111111, 0.16);
          this.bgGraphics.strokeRoundedRect(x, y, this.metrics.cell, this.metrics.cell, radius);
        }
      }
    }

    initGrid() {
      this.grid = Array.from({ length: this.size }, () => Array(this.size).fill(null));
    }

    makeTile(row, col, value) {
      return {
        id: ++this.tileId,
        row,
        col,
        value,
        merged: false,
        newlySpawned: false
      };
    }

    emptyCells() {
      const cells = [];
      for (let r = 0; r < this.size; r++) {
        for (let c = 0; c < this.size; c++) {
          if (!this.grid[r][c]) {
            cells.push({ r, c });
          }
        }
      }
      return cells;
    }

    spawnTile() {
      const cells = this.emptyCells();
      if (cells.length === 0) return null;

      const pick = cells[Math.floor(Math.random() * cells.length)];
      const value = Math.random() < 0.9 ? 2 : 4;
      const tile = this.makeTile(pick.r, pick.c, value);
      this.grid[pick.r][pick.c] = tile;
      return tile;
    }

    forEachTile(cb) {
      for (let r = 0; r < this.size; r++) {
        for (let c = 0; c < this.size; c++) {
          const tile = this.grid[r][c];
          if (tile) cb(tile, r, c);
        }
      }
    }

    collectTiles() {
      const arr = [];
      this.forEachTile((tile) => arr.push(tile));
      return arr;
    }

    findTileById(id) {
      for (let r = 0; r < this.size; r++) {
        for (let c = 0; c < this.size; c++) {
          const tile = this.grid[r][c];
          if (tile && tile.id === id) return tile;
        }
      }
      return null;
    }

    createTileSprite(tile) {
      const pos = this.tilePos(tile.row, tile.col);
      const style = this.styleForValue(tile.value);

      const container = this.add.container(pos.x, pos.y);
      const rect = this.add.rectangle(0, 0, this.metrics.cell, this.metrics.cell, style.fill);
      rect.setStrokeStyle(3, 0x111111, 1);
      rect.setOrigin(0.5, 0.5);

      const text = this.add.text(0, 0, String(tile.value), {
        fontFamily: 'Inter, sans-serif',
        fontStyle: '800',
        fontSize: `${this.fontSizeForValue(tile.value)}px`,
        color: style.text
      }).setOrigin(0.5, 0.5);

      container.add([rect, text]);
      this.tileLayer.add(container);
      this.tileSprites.set(tile.id, { container, rect, text });

      if (tile.newlySpawned && !reduceMotion()) {
        container.setScale(0);
        this.tweens.add({
          targets: container,
          scale: 1,
          duration: 190,
          ease: 'Back.Out'
        });
      }

      return { container, rect, text };
    }

    updateTileSprite(tile, sprite) {
      const style = this.styleForValue(tile.value);
      sprite.rect.setFillStyle(style.fill, 1);
      sprite.text.setText(String(tile.value));
      sprite.text.setColor(style.text);
      sprite.text.setFontSize(this.fontSizeForValue(tile.value));
    }

    clearTileSprites() {
      for (const [, sprite] of this.tileSprites) {
        sprite.container.destroy();
      }
      this.tileSprites.clear();
    }

    renderFromGrid() {
      this.clearTileSprites();
      this.forEachTile((tile) => {
        this.createTileSprite(tile);
      });
    }

    syncSprites() {
      const validIds = new Set();
      this.forEachTile((tile) => validIds.add(tile.id));

      for (const [id, sprite] of [...this.tileSprites.entries()]) {
        if (!validIds.has(id)) {
          sprite.container.destroy();
          this.tileSprites.delete(id);
        }
      }

      this.forEachTile((tile) => {
        let sprite = this.tileSprites.get(tile.id);
        if (!sprite) {
          sprite = this.createTileSprite(tile);
        } else {
          const pos = this.tilePos(tile.row, tile.col);
          sprite.container.setPosition(pos.x, pos.y);
          this.updateTileSprite(tile, sprite);
          sprite.container.setScale(1);
        }
      });
    }

    clearFlags() {
      this.forEachTile((tile) => {
        tile.merged = false;
        tile.newlySpawned = false;
      });
    }

    slide(direction) {
      let moved = false;
      const mergeMap = {};

      const rows = [...Array(this.size).keys()];
      const cols = [...Array(this.size).keys()];

      if (direction === 'down') rows.reverse();
      if (direction === 'right') cols.reverse();

      const dr = direction === 'up' ? -1 : direction === 'down' ? 1 : 0;
      const dc = direction === 'left' ? -1 : direction === 'right' ? 1 : 0;

      for (const r of rows) {
        for (const c of cols) {
          const tile = this.grid[r][c];
          if (!tile) continue;

          let nr = r + dr;
          let nc = c + dc;
          let lastEmpty = null;

          while (nr >= 0 && nr < this.size && nc >= 0 && nc < this.size) {
            const target = this.grid[nr][nc];

            if (!target) {
              lastEmpty = { r: nr, c: nc };
            } else if (target.value === tile.value && !target.merged && !tile.merged) {
              const consumedId = tile.id;
              target.value *= 2;
              target.merged = true;
              this.score += target.value;
              this.grid[r][c] = null;
              mergeMap[consumedId] = { row: target.row, col: target.col };
              moved = true;
              playSound('merge');
              break;
            } else {
              break;
            }

            nr += dr;
            nc += dc;
          }

          if (this.grid[r][c] === tile && lastEmpty) {
            this.grid[r][c] = null;
            tile.row = lastEmpty.r;
            tile.col = lastEmpty.c;
            this.grid[tile.row][tile.col] = tile;
            moved = true;
          }
        }
      }

      return { moved, mergeMap };
    }

    animateMove(previousMap, mergeMap, spawned) {
      const duration = reduceMotion() ? 0 : 150;

      const liveIds = new Set();
      this.forEachTile((tile) => {
        if (!spawned || tile.id !== spawned.id) {
          liveIds.add(tile.id);
        }
      });

      liveIds.forEach((id) => {
        const tile = this.findTileById(id);
        if (!tile) return;

        let sprite = this.tileSprites.get(id);
        if (!sprite) {
          sprite = this.createTileSprite(tile);
        }

        this.updateTileSprite(tile, sprite);
        const pos = this.tilePos(tile.row, tile.col);

        if (duration === 0) {
          sprite.container.setPosition(pos.x, pos.y);
        } else {
          this.tweens.add({
            targets: sprite.container,
            x: pos.x,
            y: pos.y,
            duration,
            ease: 'Sine.Out'
          });
        }

        if (tile.merged && !reduceMotion()) {
          this.tweens.add({
            targets: sprite.container,
            scale: 1.14,
            yoyo: true,
            duration: 180,
            ease: 'Sine.InOut'
          });
        }
      });

      for (const [id, sprite] of [...this.tileSprites.entries()]) {
        if (liveIds.has(id)) continue;

        const mergeDest = mergeMap[id];
        if (mergeDest && duration > 0) {
          const pos = this.tilePos(mergeDest.row, mergeDest.col);
          this.tweens.add({
            targets: sprite.container,
            x: pos.x,
            y: pos.y,
            duration,
            ease: 'Sine.Out',
            onComplete: () => {
              sprite.container.destroy();
              this.tileSprites.delete(id);
            }
          });
        } else {
          sprite.container.destroy();
          this.tileSprites.delete(id);
        }
      }

      const finalize = () => {
        this.clearFlags();

        if (spawned) {
          this.createTileSprite(spawned);
          spawned.newlySpawned = false;
        }

        this.syncSprites();
        scoreEl.textContent = String(this.score);
        if (window.HubScores) window.HubScores.report('2048', this.score);
        this.moving = false;
        this.checkEndConditions();
      };

      if (duration === 0) {
        finalize();
      } else {
        window.setTimeout(finalize, duration + 120);
      }
    }

    isGameOver() {
      if (this.emptyCells().length > 0) return false;

      for (let r = 0; r < this.size; r++) {
        for (let c = 0; c < this.size; c++) {
          const value = this.grid[r][c].value;
          if (c < this.size - 1 && this.grid[r][c + 1].value === value) return false;
          if (r < this.size - 1 && this.grid[r + 1][c].value === value) return false;
        }
      }
      return true;
    }

    checkEndConditions() {
      if (!this.won && !this.keepGoing) {
        let reached = false;
        this.forEachTile((tile) => {
          if (tile.value >= this.winTarget) reached = true;
        });

        if (reached) {
          this.won = true;
          overlayWin.classList.remove('hidden');
          return;
        }
      }

      if (this.isGameOver()) {
        finalScoreEl.textContent = String(this.score);
        overlayGameOver.classList.remove('hidden');
      }
    }

    handleMove(direction) {
      if (this.moving) return;

      const previousMap = {};
      this.forEachTile((tile, r, c) => {
        previousMap[tile.id] = { row: r, col: c };
      });

      const result = this.slide(direction);
      if (!result.moved) return;

      this.moving = true;
      const spawned = this.spawnTile();
      if (spawned) spawned.newlySpawned = true;

      this.animateMove(previousMap, result.mergeMap, spawned);
    }

    keepPlaying() {
      this.keepGoing = true;
      overlayWin.classList.add('hidden');
      // The winning move may also have filled the board with no merges left.
      if (this.isGameOver()) {
        finalScoreEl.textContent = String(this.score);
        overlayGameOver.classList.remove('hidden');
      }
    }

    newGame() {
      this.moving = false;
      this.score = 0;
      this.won = false;
      this.keepGoing = false;
      this.tileId = 0;

      overlayGameOver.classList.add('hidden');
      overlayWin.classList.add('hidden');
      scoreEl.textContent = '0';

      this.layoutBoard();
      this.initGrid();

      const first = this.spawnTile();
      const second = this.spawnTile();
      if (first) first.newlySpawned = true;
      if (second) second.newlySpawned = true;

      this.renderFromGrid();
      this.time.delayedCall(220, () => this.clearFlags());
    }

    relayout() {
      this.layoutBoard();
      this.syncSprites();
    }
  }

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: stageEl,
    width: 540,
    height: 540,
    transparent: true,
    antialias: true,
    scene: [Game2048Scene]
  });

  function withScene(fn) {
    if (!activeScene) return;
    fn(activeScene);
  }

  document.getElementById('new-game-btn').addEventListener('click', () => {
    playSound('click');
    withScene((scene) => scene.newGame());
  });

  document.getElementById('try-again-btn').addEventListener('click', () => {
    playSound('click');
    withScene((scene) => scene.newGame());
  });

  document.getElementById('win-new-game-btn').addEventListener('click', () => {
    playSound('click');
    withScene((scene) => scene.newGame());
  });

  document.getElementById('keep-playing-btn').addEventListener('click', () => {
    playSound('click');
    withScene((scene) => scene.keepPlaying());
  });

  diffButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const size = Number(btn.dataset.size);
      setActiveDifficulty(size);
      playSound('click');
      withScene((scene) => scene.setBoardSize(size));
    });
  });

  document.addEventListener('keydown', (e) => {
    const dir = keyMap[e.key];
    if (!dir) return;

    e.preventDefault();
    withScene((scene) => scene.handleMove(dir));
  });

  let touchStartX;
  let touchStartY;
  let touchStartTime = 0;
  let activeTouchId = null;
  let swipeTracking = false;
  const SWIPE_MIN = Math.max(22, Math.min(34, Math.round(window.innerWidth * 0.07)));
  const SWIPE_MAX_TIME = 650;
  const SWIPE_AXIS_RATIO = 1.12;

  function findTouchById(touchList, id) {
    for (let i = 0; i < touchList.length; i++) {
      if (touchList[i].identifier === id) return touchList[i];
    }
    return null;
  }

  function isInteractive(el) {
    return !!(el && el.closest('button, a, details, summary, .how-to-play, .diff-btn, .overlay-btn, .new-game-btn'));
  }

  // Swipes count anywhere on the screen, apart from the buttons and panels.
  function isGameSurface(el) {
    return !!(el && !el.closest('#g2048-settings-panel, [id^="hub-"]'));
  }

  document.addEventListener('touchstart', (e) => {
    if (isInteractive(e.target) || !isGameSurface(e.target)) return;
    if (swipeTracking) return;

    const t = e.changedTouches[0];
    activeTouchId = t.identifier;
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    touchStartTime = Date.now();
    swipeTracking = true;
    e.preventDefault();
  }, { passive: false });

  document.addEventListener('touchmove', (e) => {
    if (!swipeTracking || activeTouchId === null || isInteractive(e.target)) return;

    const touch = findTouchById(e.touches, activeTouchId);
    if (!touch) return;

    e.preventDefault();
  }, { passive: false });

  window.addEventListener('touchend', (e) => {
    if (!swipeTracking || activeTouchId === null) return;

    const t = findTouchById(e.changedTouches, activeTouchId);
    if (!t) return;
    if (isInteractive(e.target) || !isGameSurface(e.target)) {
      swipeTracking = false;
      activeTouchId = null;
      touchStartX = undefined;
      touchStartY = undefined;
      return;
    }

    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    const elapsed = Date.now() - touchStartTime;

    swipeTracking = false;
    activeTouchId = null;
    touchStartX = undefined;
    touchStartY = undefined;
    touchStartTime = 0;

    if (elapsed > SWIPE_MAX_TIME) return;

    if (Math.max(absDx, absDy) < SWIPE_MIN) return;

    e.preventDefault();

    if (absDx > absDy * SWIPE_AXIS_RATIO) {
      withScene((scene) => scene.handleMove(dx > 0 ? 'right' : 'left'));
    } else if (absDy > absDx * SWIPE_AXIS_RATIO) {
      withScene((scene) => scene.handleMove(dy > 0 ? 'down' : 'up'));
    }
  }, { passive: false });

  window.addEventListener('touchcancel', (e) => {
    if (!swipeTracking || activeTouchId === null) return;
    const canceled = findTouchById(e.changedTouches, activeTouchId);
    if (!canceled) return;

    swipeTracking = false;
    activeTouchId = null;
    touchStartX = undefined;
    touchStartY = undefined;
    touchStartTime = 0;
  }, { passive: true });

  let resizeTimer;
  function queueRelayout() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      withScene((scene) => scene.relayout());
    }, 120);
  }
  window.addEventListener('resize', queueRelayout);
  // The board also changes size when the score row above it does.
  if (window.ResizeObserver) new ResizeObserver(queueRelayout).observe(stageEl);

  setHint();
  setActiveDifficulty(4);
  window.__g2048PhaserGame = game;
})();
