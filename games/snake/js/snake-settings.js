/* snake-settings.js — Phase 9 settings panel
   Gear button (bottom-left) opens a 280px panel with 4 toggles:
     Sound   → dispatches click on #btn-mute (game.js handles state)
     Motion  → body.force-reduced-motion + window.snakeAmbient.setMotion()
     Cursor  → window.cursorSystem.enable() / .disable()
     Theme   → window.snakeAmbient.setTheme()
   State persisted via localStorage. Self-contained (injects own CSS). */

(function () {
  'use strict';

  /* ── localStorage helpers ────────────────────────────────────────────── */
  var LS = {
    MUTED:  'snake:muted',       /* shared with game.js */
    MOTION: 'snake-no-motion',
    CURSOR: 'snake-cursor',
    THEME:  'snake-theme',
  };

  function lsGet(key, def) {
    try { var v = localStorage.getItem(key); return v !== null ? v : def; } catch (_) { return def; }
  }
  function lsSet(key, val) {
    try { localStorage.setItem(key, val); } catch (_) {}
  }

  /* ── Read initial state ──────────────────────────────────────────────── */
  var osReduced   = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  var isTouchOnly = window.matchMedia('(hover:none)').matches;

  var storedMotion = lsGet(LS.MOTION, null);

  var state = {
    sound:  lsGet(LS.MUTED,  'false') !== 'true',     /* true = sound ON  */
    motion: storedMotion === '1' ? false              /* explicit OFF     */
          : storedMotion === '0' ? true               /* explicit ON      */
          : !osReduced,                               /* default from OS  */
    cursor: lsGet(LS.CURSOR, 'cartoon') !== 'native',/* true = cartoon   */
    theme:  lsGet(LS.THEME,  'auto'),                /* 'auto'|'day'|'night' */
  };

  /* ── Appliers ────────────────────────────────────────────────────────── */
  function applyMotion(on) {
    if (on) {
      document.body.classList.remove('force-reduced-motion');
      window._snakeNoMotion = false;
    } else {
      document.body.classList.add('force-reduced-motion');
      window._snakeNoMotion = true;
    }
    if (window.snakeAmbient && window.snakeAmbient.setMotion) {
      window.snakeAmbient.setMotion(on);
    }
  }

  function applyCursor(cartoon) {
    if (!window.cursorSystem) return;
    cartoon ? window.cursorSystem.enable() : window.cursorSystem.disable();
  }

  function applyTheme(theme) {
    var lock = theme === 'auto' ? null : theme;
    var fallbackTheme = lock || 'day';
    document.documentElement.style.setProperty('--sky-now', fallbackTheme === 'night' ? '#0d1b3e' : '#d4eaf7');
    window._snakeThemeLock = lock;
    var starLayer = document.getElementById('snake-star-layer');
    if (starLayer) starLayer.style.opacity = fallbackTheme === 'night' ? '1' : '0';
    if (window.snakeAmbient && window.snakeAmbient.setTheme) {
      window.snakeAmbient.setTheme(lock);
    }
  }

  /* Apply persisted state on load */
  applyMotion(state.motion);
  applyCursor(state.cursor);
  applyTheme(state.theme);
  /* Sound already applied by game.js reading snake:muted on init */

  /* ── Inject CSS ──────────────────────────────────────────────────────── */
  var styleEl = document.createElement('style');
  styleEl.textContent = [

    /* force-reduced-motion rules are in style.css — no duplication needed */

    /* ── Gear button ── */
    '#snake-settings-btn {',
    '  position: fixed;',
    '  top: 0.8rem;',
    '  right: 0.8rem;',
    '  z-index: 8000;',
    '  width: 52px;',
    '  height: 52px;',
    '  border-radius: 50%;',
    '  background: #ffe600;',
    '  border: 3px solid #111;',
    '  box-shadow: 4px 4px 0 #111;',
    '  cursor: pointer;',
    '  display: flex;',
    '  align-items: center;',
    '  justify-content: center;',
    '  transition: transform 0.2s cubic-bezier(.5,1.8,.5,1), box-shadow 0.2s ease;',
    '  user-select: none;',
    '  padding: 0;',
    '}',
    '#snake-settings-btn:hover {',
    '  transform: rotate(35deg) scale(1.1);',
    '  box-shadow: 5px 5px 0 #111;',
    '}',
    '#snake-settings-btn:active {',
    '  transform: rotate(35deg) scale(0.94) translate(2px,2px);',
    '  box-shadow: 2px 2px 0 #111;',
    '}',
    '#snake-settings-btn[aria-expanded="true"] {',
    '  transform: rotate(90deg);',
    '  background: #111;',
    '}',
    '#snake-settings-btn[aria-expanded="true"] svg path,',
    '#snake-settings-btn[aria-expanded="true"] svg circle {',
    '  stroke: #ffe600;',
    '}',

    '#snake-settings-btn.ss-inline {',
    '  position: static;',
    '  top: auto;',
    '  right: auto;',
    '  bottom: auto;',
    '  left: auto;',
    '  width: 40px;',
    '  height: 40px;',
    '  box-shadow: 2px 2px 0 #111;',
    '  flex: 0 0 auto;',
    '}',
    '#snake-settings-btn.ss-inline:hover {',
    '  transform: rotate(25deg) scale(1.06);',
    '}',

    /* ── Panel ── */
    '#snake-settings-panel {',
    '  position: fixed;',
    '  top: 4.2rem;',
    '  right: 0.8rem;',
    '  z-index: 8000;',
    '  width: 280px;',
    '  background: #ffe600;',
    '  border: 4px solid #111;',
    '  box-shadow: 6px 6px 0 #111;',
    '  border-radius: 0.5rem;',
    '  overflow: hidden;',
    '  transform-origin: top right;',
    '  transform: scale(0);',
    '  opacity: 0;',
    '  transition: transform 0.25s cubic-bezier(.5,1.6,.5,1), opacity 0.2s ease, visibility 0s linear 0.25s;',
    '  pointer-events: none;',
    '  visibility: hidden;',
    '  max-height: min(70dvh, 560px);',
    '  overflow-y: auto;',
    '}',
    '#snake-settings-panel.open {',
    '  transform: scale(1);',
    '  opacity: 1;',
    '  pointer-events: all;',
    '  visibility: visible;',
    '  transition: transform 0.25s cubic-bezier(.5,1.6,.5,1), opacity 0.2s ease, visibility 0s;',
    '}',

    /* Panel header */
    '#snake-settings-header {',
    '  background: #111;',
    '  color: #ffe600;',
    '  font-family: "Bangers","Inter",cursive;',
    '  font-size: 1.3rem;',
    '  letter-spacing: 0.10em;',
    '  padding: 0.5rem 1rem;',
    '}',

    /* Setting rows */
    '.ss-row {',
    '  display: flex;',
    '  align-items: center;',
    '  justify-content: space-between;',
    '  padding: 0.55rem 1rem;',
    '  border-bottom: 2.5px solid rgba(0,0,0,0.14);',
    '  gap: 0.5rem;',
    '}',
    '.ss-row:last-child { border-bottom: none; }',

    '.ss-label {',
    '  font-family: "Bangers","Inter",cursive;',
    '  font-size: 1.05rem;',
    '  letter-spacing: 0.05em;',
    '  color: #111;',
    '  white-space: nowrap;',
    '}',

    /* Toggle pill */
    '.ss-toggle {',
    '  display: flex;',
    '  background: #fff;',
    '  border: 2.5px solid #111;',
    '  border-radius: 2rem;',
    '  overflow: hidden;',
    '  box-shadow: 2px 2px 0 #111;',
    '  flex-shrink: 0;',
    '}',
    '.ss-toggle button {',
    '  border: none;',
    '  background: transparent;',
    '  font-family: "Bangers","Inter",cursive;',
    '  font-size: 0.82rem;',
    '  letter-spacing: 0.04em;',
    '  color: rgba(0,0,0,0.66);',
    '  padding: 0.2rem 0.6rem;',
    '  cursor: pointer;',
    '  transition: background 0.15s, color 0.15s;',
    '  line-height: 1.6;',
    '}',
    '.ss-toggle button + button {',
    '  border-left: 2px solid rgba(0,0,0,0.14);',
    '}',
    '.ss-toggle button.active {',
    '  background: #111;',
    '  color: #ffe600;',
    '}',

    /* Mobile */
    '@media (max-width: 560px) {',
    '  #snake-settings-panel { width: min(320px, calc(100vw - 1rem)); right: 0.5rem; }',
    '  #snake-settings-btn   { width: 44px; height: 44px; top: 0.5rem; right: 0.5rem; }',
    '  #snake-settings-btn.ss-inline { width: 36px; height: 36px; }',
    '  #snake-settings-btn svg { width: 20px; height: 20px; }',
    '}',

    '@media (prefers-reduced-motion:reduce) {',
    '  #snake-settings-panel, #snake-settings-btn { transition: none !important; }',
    '}',

  ].join('\n');
  document.head.appendChild(styleEl);

  /* ── Build DOM ───────────────────────────────────────────────────────── */
  var btn = document.createElement('button');
  btn.id = 'snake-settings-btn';
  btn.setAttribute('aria-label', 'Settings');
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'snake-settings-panel');
  btn.innerHTML = [
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">',
    '  <circle cx="12" cy="12" r="3" stroke="#111" stroke-width="2.2"/>',
    '  <path stroke="#111" stroke-width="2.2" stroke-linecap="round"',
    '    d="M12 2v2m0 16v2M2 12h2m16 0h2',
    '       m-3.07-7.07-1.42 1.42M6.49 17.51l-1.42 1.42',
    '       M20.07 17.07l-1.42-1.42M6.49 6.49 5.07 5.07"/>',
    '</svg>',
  ].join('');
  var scoreArea = document.querySelector('.score-area');
  if (scoreArea) {
    btn.classList.add('ss-inline');
    scoreArea.appendChild(btn);
  } else {
    document.body.appendChild(btn);
  }

  var panel = document.createElement('div');
  panel.id = 'snake-settings-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Settings');

  var header = document.createElement('div');
  header.id = 'snake-settings-header';
  header.textContent = '\u2699 SETTINGS';
  panel.appendChild(header);

  /* ── Row builder ─────────────────────────────────────────────────────── */
  function makeRow(icon, label, opts, activeVal, onChange) {
    var row = document.createElement('div');
    row.className = 'ss-row';

    var lbl = document.createElement('span');
    lbl.className = 'ss-label';
    lbl.textContent = icon + '\u00A0' + label;
    row.appendChild(lbl);

    var toggle = document.createElement('div');
    toggle.className = 'ss-toggle';
    toggle.setAttribute('role', 'group');
    toggle.setAttribute('aria-label', label);

    var buttons = opts.map(function (opt) {
      var b = document.createElement('button');
      b.textContent = opt.label;
      b.dataset.val = opt.val;
      b.setAttribute('aria-pressed', opt.val === activeVal ? 'true' : 'false');
      if (opt.val === activeVal) b.classList.add('active');
      b.addEventListener('click', function () {
        buttons.forEach(function (bb) { bb.classList.remove('active'); bb.setAttribute('aria-pressed', 'false'); });
        b.classList.add('active');
        b.setAttribute('aria-pressed', 'true');
        onChange(opt.val);
      });
      toggle.appendChild(b);
      return b;
    });

    row.appendChild(toggle);
    panel.appendChild(row);
    return buttons; /* returned so Sound can hold a ref for external sync */
  }

  /* ── Sound ── */
  /* Sync by dispatching a click on #btn-mute (game.js owns that state).
     We read the current key to decide whether a click is needed.         */
  var soundButtons = makeRow('🔊', 'Sound',
    [{ label: 'ON', val: 'on' }, { label: 'OFF', val: 'off' }],
    state.sound ? 'on' : 'off',
    function (val) {
      var wantMuted = val === 'off';
      var isMuted   = lsGet(LS.MUTED, 'false') === 'true';
      if (wantMuted !== isMuted) {
        var muteBtn = document.getElementById('btn-mute');
        if (muteBtn) muteBtn.dispatchEvent(new MouseEvent('click', { bubbles: false }));
      }
      state.sound = val === 'on';
    }
  );
  void soundButtons; /* suppress unused-var lint */

  /* ── Motion ── */
  makeRow('\u2728', 'Motion',
    [{ label: 'ON', val: 'on' }, { label: 'OFF', val: 'off' }],
    state.motion ? 'on' : 'off',
    function (val) {
      state.motion = val === 'on';
      lsSet(LS.MOTION, state.motion ? '0' : '1');
      applyMotion(state.motion);
    }
  );

  /* ── Cursor ── */
  makeRow('\uD83D\uDDB1', 'Cursor',
    [{ label: 'CARTOON', val: 'cartoon' }, { label: 'NATIVE', val: 'native' }],
    isTouchOnly ? 'native' : (state.cursor ? 'cartoon' : 'native'),
    function (val) {
      if (isTouchOnly) return;
      state.cursor = val === 'cartoon';
      lsSet(LS.CURSOR, val);
      applyCursor(state.cursor);
    }
  );

  /* ── Theme ── */
  makeRow('\uD83C\uDF19', 'Theme',
    [
      { label: 'AUTO',     val: 'auto'  },
      { label: '\u2600 DAY',   val: 'day'   },
      { label: '\u263D NIGHT', val: 'night' },
    ],
    state.theme,
    function (val) {
      state.theme = val;
      lsSet(LS.THEME, val);
      applyTheme(val);
    }
  );

  document.body.appendChild(panel);

  function visibleControlsTop() {
    var controls = document.getElementById('touch-controls');
    if (!controls) return null;
    if (window.getComputedStyle(controls).display === 'none') return null;
    return controls.getBoundingClientRect().top;
  }

  function positionPanel() {
    var rect = btn.getBoundingClientRect();
    var gutter = window.innerWidth <= 560 ? 8 : 12;
    var width = window.innerWidth <= 560
      ? Math.min(320, Math.max(240, window.innerWidth - gutter * 2))
      : 280;
    var controlsTop = visibleControlsTop();
    var bottomLimit = controlsTop === null
      ? window.innerHeight - gutter
      : Math.max(gutter + 180, controlsTop - gutter);
    var availableHeight = Math.max(180, bottomLimit - gutter);

    panel.style.width = width + 'px';
    panel.style.left = 'auto';
    panel.style.right = Math.max(gutter, window.innerWidth - rect.right) + 'px';
    panel.style.bottom = 'auto';
    panel.style.maxHeight = Math.min(560, availableHeight) + 'px';

    var desiredTop = rect.bottom + 8;
    var panelHeight = panel.offsetHeight || Math.min(360, availableHeight);
    var top = desiredTop;

    if (desiredTop + panelHeight > bottomLimit) {
      var aboveTop = rect.top - panelHeight - 8;
      if (aboveTop >= gutter) {
        top = aboveTop;
      } else {
        top = Math.max(gutter, bottomLimit - panelHeight);
      }
    }

    panel.style.top = Math.max(gutter, top) + 'px';
  }

  /* ── Open / close ────────────────────────────────────────────────────── */
  var isOpen = false;

  function openPanel()  {
    isOpen = true;
    positionPanel();
    panel.classList.add('open');
    btn.setAttribute('aria-expanded', 'true');
  }
  function closePanel() {
    isOpen = false;
    panel.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
  }

  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    isOpen ? closePanel() : openPanel();
  });

  document.addEventListener('click', function (e) {
    if (isOpen && !panel.contains(e.target) && !btn.contains(e.target)) closePanel();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen) { closePanel(); btn.focus(); }
  });

  window.addEventListener('resize', function () {
    if (isOpen) positionPanel();
  });

  window.addEventListener('scroll', function () {
    if (isOpen) positionPanel();
  }, { passive: true });

  document.addEventListener('toggle', function (e) {
    if (!isOpen) return;
    if (e.target && e.target.classList && e.target.classList.contains('how-to-play')) {
      positionPanel();
    }
  }, true);

}());
