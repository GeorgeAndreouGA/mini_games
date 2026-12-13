/* hub/js/settings.js — Phase 7 settings panel
   Gear icon (bottom-left, comic-styled) opens a panel with four toggles:
     Sound on/off       → window.hubAudio.setMute()
     Motion on/off      → body.force-reduced-motion class + window.ambientLayer.setMotion()
     Cursor cartoon/native → window.cursorSystem.enable()/.disable()
     Theme auto/day/night  → window.ambientLayer.setTheme()
   All state persisted to localStorage. */

(function () {
  'use strict';

  /* ── localStorage helpers ────────────────────────────────────────────── */
  var LS = {
    MUTED:  'hub-muted',
    MOTION: 'hub-no-motion',
    CURSOR: 'hub-cursor',
    THEME:  'hub-theme',
  };

  function lsGet(key, def) {
    try { var v = localStorage.getItem(key); return v !== null ? v : def; } catch (_) { return def; }
  }
  function lsSet(key, val) {
    try { localStorage.setItem(key, val); } catch (_) {}
  }

  /* ── Read initial state ──────────────────────────────────────────────── */
  var isTouchOnly = window.matchMedia('(hover:none)').matches;
  var osReduced = window.matchMedia('(prefers-reduced-motion:reduce)').matches;

  var storedMotion = lsGet(LS.MOTION, null);

  var state = {
    sound:  lsGet(LS.MUTED,  '0') !== '1',   /* true = sound ON  */
    motion: storedMotion === '1' ? false       /* explicit OFF     */
          : storedMotion === '0' ? true        /* explicit ON      */
          : !osReduced,                         /* default: follow the OS "reduce motion" setting */
    cursor: lsGet(LS.CURSOR, 'cartoon') !== 'native', /* true = cartoon */
    theme:  lsGet(LS.THEME, 'auto'),          /* 'auto'|'day'|'night' */
  };

  /* ── Appliers ────────────────────────────────────────────────────────── */
  function applyMotion(on) {
    if (on) {
      document.body.classList.remove('force-reduced-motion');
      window._hubNoMotion = false;
    } else {
      document.body.classList.add('force-reduced-motion');
      window._hubNoMotion = true;
    }
    if (window.ambientLayer && window.ambientLayer.setMotion) {
      window.ambientLayer.setMotion(on);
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
    window._hubThemeLock = lock;
    var starLayer = document.getElementById('star-layer');
    if (starLayer) starLayer.style.opacity = fallbackTheme === 'night' ? '1' : '0';
    if (window.ambientLayer && window.ambientLayer.setTheme) {
      window.ambientLayer.setTheme(lock);
    }
  }

  /* Apply persisted state on load */
  applyMotion(state.motion);
  applyCursor(state.cursor);
  applyTheme(state.theme);
  /* Sound is already applied by hub-audio.js reading hub-muted from localStorage */

  /* ── Inject CSS ──────────────────────────────────────────────────────── */
  var styleEl = document.createElement('style');
  styleEl.textContent = [

    /* force-reduced-motion: kill decorative animations */
    'body.force-reduced-motion {',
    '  transition: none !important;',
    '}',
    'body.force-reduced-motion .card-emoji,',
    'body.force-reduced-motion .ambient-cloud,',
    'body.force-reduced-motion .speech-bubble,',
    'body.force-reduced-motion #star-layer div,',
    'body.force-reduced-motion .mascot-arm,',
    'body.force-reduced-motion .splash-arm,',
    'body.force-reduced-motion .card-scene * {',
    '  animation: none !important;',
    '}',
    'body.force-reduced-motion .game-card {',
    '  transition: none !important;',
    '}',

    /* ── Gear button ── */
    '#settings-btn {',
    '  position: fixed;',
    '  bottom: 1.5rem;',
    '  left: 1.5rem;',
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
    '#settings-btn:hover {',
    '  transform: rotate(35deg) scale(1.1);',
    '  box-shadow: 5px 5px 0 #111;',
    '}',
    '#settings-btn:active {',
    '  transform: rotate(35deg) scale(0.94) translate(2px,2px);',
    '  box-shadow: 2px 2px 0 #111;',
    '}',
    '#settings-btn[aria-expanded="true"] {',
    '  transform: rotate(90deg);',
    '  background: #111;',
    '}',
    '#settings-btn[aria-expanded="true"] svg path,',
    '#settings-btn[aria-expanded="true"] svg circle {',
    '  stroke: #ffe600;',
    '}',

    /* ── Panel ── */
    '#settings-panel {',
    '  position: fixed;',
    '  bottom: 5.4rem;',
    '  left: 1.5rem;',
    '  z-index: 8000;',
    '  width: 280px;',
    '  background: #ffe600;',
    '  border: 4px solid #111;',
    '  box-shadow: 6px 6px 0 #111;',
    '  border-radius: 0.5rem;',
    '  overflow: hidden;',
    '  transform-origin: bottom left;',
    '  transform: scale(0);',
    '  opacity: 0;',
    '  transition: transform 0.25s cubic-bezier(.5,1.6,.5,1), opacity 0.2s ease, visibility 0s linear 0.25s;',
    '  pointer-events: none;',
    '  visibility: hidden;',
    '}',
    '#settings-panel.open {',
    '  transform: scale(1);',
    '  opacity: 1;',
    '  pointer-events: all;',
    '  visibility: visible;',
    '  transition: transform 0.25s cubic-bezier(.5,1.6,.5,1), opacity 0.2s ease, visibility 0s;',
    '}',

    /* Panel header */
    '#settings-header {',
    '  background: #111;',
    '  color: #ffe600;',
    '  font-family: "Bangers","Inter",cursive;',
    '  font-size: 1.3rem;',
    '  letter-spacing: 0.10em;',
    '  padding: 0.5rem 1rem;',
    '}',

    /* Setting rows */
    '.s-row {',
    '  display: flex;',
    '  align-items: center;',
    '  justify-content: space-between;',
    '  padding: 0.55rem 1rem;',
    '  border-bottom: 2.5px solid rgba(0,0,0,0.14);',
    '  gap: 0.5rem;',
    '}',
    '.s-row:last-child { border-bottom: none; }',

    '.s-label {',
    '  font-family: "Bangers","Inter",cursive;',
    '  font-size: 1.05rem;',
    '  letter-spacing: 0.05em;',
    '  color: #111;',
    '  white-space: nowrap;',
    '}',

    /* Toggle pill (shared by all rows) */
    '.s-toggle {',
    '  display: flex;',
    '  background: #fff;',
    '  border: 2.5px solid #111;',
    '  border-radius: 2rem;',
    '  overflow: hidden;',
    '  box-shadow: 2px 2px 0 #111;',
    '  flex-shrink: 0;',
    '}',
    '.s-toggle button {',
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
    '.s-toggle button + button {',
    '  border-left: 2px solid rgba(0,0,0,0.14);',
    '}',
    '.s-toggle button.active {',
    '  background: #111;',
    '  color: #ffe600;',
    '}',

    /* Mobile adjustments */
    '@media (max-width: 560px) {',
    '  #settings-panel { width: calc(100vw - 2rem); left: 1rem; }',
    '  #settings-btn   { bottom: 1rem; left: 1rem; width: 44px; height: 44px; }',
    '  #settings-btn svg { width: 20px; height: 20px; }',
    '}',

    '@media (prefers-reduced-motion:reduce) {',
    '  #settings-panel, #settings-btn { transition: none !important; }',
    '}',

  ].join('\n');
  document.head.appendChild(styleEl);

  /* ── Build DOM ───────────────────────────────────────────────────────── */

  /* Gear icon button */
  var btn = document.createElement('button');
  btn.id = 'settings-btn';
  btn.setAttribute('aria-label', 'Settings');
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'settings-panel');
  btn.innerHTML = [
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">',
    '  <circle cx="12" cy="12" r="3" stroke="#111" stroke-width="2.2"/>',
    '  <path stroke="#111" stroke-width="2.2" stroke-linecap="round"',
    '    d="M12 2v2m0 16v2M2 12h2m16 0h2',
    '       m-3.07-7.07-1.42 1.42M6.49 17.51l-1.42 1.42',
    '       M20.07 17.07l-1.42-1.42M6.49 6.49 5.07 5.07"/>',
    '</svg>',
  ].join('');
  document.body.appendChild(btn);

  /* Panel */
  var panel = document.createElement('div');
  panel.id = 'settings-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Settings');

  var header = document.createElement('div');
  header.id = 'settings-header';
  header.textContent = '⚙ SETTINGS';
  panel.appendChild(header);

  /* ── Row builder ─────────────────────────────────────────────────────── */
  function makeRow(icon, label, opts, activeVal, onChange) {
    var row = document.createElement('div');
    row.className = 's-row';

    var lbl = document.createElement('span');
    lbl.className = 's-label';
    lbl.textContent = icon + '\u00A0' + label;
    row.appendChild(lbl);

    var toggle = document.createElement('div');
    toggle.className = 's-toggle';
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
  }

  /* ── Sound ── */
  makeRow('🔊', 'Sound',
    [{ label: 'ON', val: 'on' }, { label: 'OFF', val: 'off' }],
    state.sound ? 'on' : 'off',
    function (val) {
      state.sound = val === 'on';
      lsSet(LS.MUTED, state.sound ? '0' : '1');
      if (window.hubAudio) window.hubAudio.setMute(!state.sound);
    }
  );

  /* ── Motion ── */
  makeRow('✨', 'Motion',
    [{ label: 'ON', val: 'on' }, { label: 'OFF', val: 'off' }],
    state.motion ? 'on' : 'off',
    function (val) {
      state.motion = val === 'on';
      lsSet(LS.MOTION, state.motion ? '0' : '1');
      applyMotion(state.motion);
    }
  );

  /* ── Cursor (grayed out hint on touch devices) ── */
  makeRow('🖱', 'Cursor',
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
  makeRow('🌙', 'Theme',
    [
      { label: 'AUTO',    val: 'auto'  },
      { label: '☀ DAY',  val: 'day'   },
      { label: '☽ NIGHT', val: 'night' },
    ],
    state.theme,
    function (val) {
      state.theme = val;
      lsSet(LS.THEME, val);
      applyTheme(val);
    }
  );

  document.body.appendChild(panel);

  /* ── Open / close logic ──────────────────────────────────────────────── */
  var isOpen = false;

  function openPanel() {
    isOpen = true;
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

  /* Click outside → close */
  document.addEventListener('click', function (e) {
    if (isOpen && !panel.contains(e.target) && !btn.contains(e.target)) {
      closePanel();
    }
  });

  /* Escape → close */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen) {
      closePanel();
      btn.focus();
    }
  });

}());
