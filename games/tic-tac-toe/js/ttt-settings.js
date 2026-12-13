/* ttt-settings.js — Settings panel for Tic-Tac-Toe
   Gear button + 4 toggles: Sound / Motion / Cursor / Theme
   Adapted from hub/js/settings.js.
   localStorage keys: ttt:muted, ttt-no-motion, ttt-cursor, ttt-theme */

(function () {
  'use strict';

  var LS = {
    MUTED:  'ttt:muted',
    MUSIC:  'ttt:music',
    MOTION: 'ttt-no-motion',
    CURSOR: 'ttt-cursor',
    THEME:  'ttt-theme',
  };

  function lsGet(key, def) {
    try { var v = localStorage.getItem(key); return v !== null ? v : def; } catch (_) { return def; }
  }
  function lsSet(key, val) {
    try { localStorage.setItem(key, val); } catch (_) {}
  }

  var osReduced   = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  var isTouchOnly = window.matchMedia('(hover:none)').matches;

  var storedMotion = lsGet(LS.MOTION, null);
  var state = {
    sound:  lsGet(LS.MUTED,  '0') !== '1',
    music:  lsGet(LS.MUSIC,  '1') !== '0',
    motion: storedMotion === '1' ? false : storedMotion === '0' ? true : !osReduced,
    cursor: lsGet(LS.CURSOR, 'cartoon') !== 'native',
    theme:  lsGet(LS.THEME,  'auto'),
  };

  /* ── Appliers ─────────────────────────────────────────────────────────── */
  function applyMotion(on) {
    if (on) {
      document.body.classList.remove('force-reduced-motion');
      window._tttNoMotion = false;
    } else {
      document.body.classList.add('force-reduced-motion');
      window._tttNoMotion = true;
    }
    if (window.tttAmbient && window.tttAmbient.setMotion) {
      window.tttAmbient.setMotion(on);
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
    window._tttThemeLock = lock;
    var starLayer = document.getElementById('ttt-star-layer');
    if (starLayer) starLayer.style.opacity = fallbackTheme === 'night' ? '1' : '0';
    if (window.tttAmbient && window.tttAmbient.setTheme) {
      window.tttAmbient.setTheme(lock);
    }
  }

  /* Apply persisted state on load */
  applyMotion(state.motion);
  applyCursor(state.cursor);
  applyTheme(state.theme);

  /* ── Inject CSS ───────────────────────────────────────────────────────── */
  var styleEl = document.createElement('style');
  styleEl.textContent = [
    'body.force-reduced-motion .cell .mark,',
    'body.force-reduced-motion .cell.x .mark,',
    'body.force-reduced-motion .cell.o .mark,',
    'body.force-reduced-motion .cell.x.settled .mark,',
    'body.force-reduced-motion .cell.o.settled .mark,',
    'body.force-reduced-motion .cell.win-cell .mark,',
    'body.force-reduced-motion .cell.win-cell::before,',
    'body.force-reduced-motion .sfx-text,',
    'body.force-reduced-motion .explosion-burst svg,',
    'body.force-reduced-motion .ambient-float,',
    'body.force-reduced-motion .ttt-star,',
    'body.force-reduced-motion .ttt-speech-bubble,',
    'body.force-reduced-motion .result-overlay,',
    'body.force-reduced-motion .result-panel,',
    'body.force-reduced-motion .result-title,',
    'body.force-reduced-motion .result-subtitle,',
    'body.force-reduced-motion .result-sfx,',
    'body.force-reduced-motion .result-char,',
    'body.force-reduced-motion .result-confetti,',
    'body.force-reduced-motion .result-burst,',
    'body.force-reduced-motion .result-speedlines { animation: none !important; }',

    '#ttt-settings-btn {',
    '  position:fixed; bottom:1.5rem; left:1.5rem; z-index:8000;',
    '  width:52px; height:52px; border-radius:50%;',
    '  background:#ffe600; border:3px solid #111; box-shadow:4px 4px 0 #111;',
    '  cursor:pointer; display:flex; align-items:center; justify-content:center;',
    '  transition:transform 0.2s cubic-bezier(.5,1.8,.5,1), box-shadow 0.2s ease;',
    '  user-select:none; padding:0;',
    '}',
    '#ttt-settings-btn:hover { transform:rotate(35deg) scale(1.1); box-shadow:5px 5px 0 #111; }',
    '#ttt-settings-btn:active { transform:rotate(35deg) scale(0.94) translate(2px,2px); box-shadow:2px 2px 0 #111; }',
    '#ttt-settings-btn[aria-expanded="true"] { transform:rotate(90deg); background:#111; }',
    '#ttt-settings-btn[aria-expanded="true"] svg path,',
    '#ttt-settings-btn[aria-expanded="true"] svg circle { stroke:#ffe600; }',

    '#ttt-settings-panel {',
    '  position:fixed; bottom:5.4rem; left:1.5rem; z-index:8000;',
    '  width:280px; background:#ffe600;',
    '  border:4px solid #111; box-shadow:6px 6px 0 #111;',
    '  border-radius:0.5rem; overflow:hidden;',
    '  transform-origin:bottom left;',
    '  transform:scale(0); opacity:0;',
    '  transition:transform 0.25s cubic-bezier(.5,1.6,.5,1), opacity 0.2s ease, visibility 0s linear 0.25s;',
    '  pointer-events:none; visibility:hidden;',
    '}',
    '#ttt-settings-panel.open { transform:scale(1); opacity:1; pointer-events:all; visibility:visible; transition:transform 0.25s cubic-bezier(.5,1.6,.5,1), opacity 0.2s ease, visibility 0s; }',

    '#ttt-settings-header {',
    '  background:#111; color:#ffe600;',
    '  font-family:"Bangers","Inter",cursive;',
    '  font-size:1.3rem; letter-spacing:0.10em;',
    '  padding:0.5rem 1rem;',
    '}',

    '.ts-row {',
    '  display:flex; align-items:center; justify-content:space-between;',
    '  padding:0.55rem 1rem; border-bottom:2.5px solid rgba(0,0,0,0.14); gap:0.5rem;',
    '}',
    '.ts-row:last-child { border-bottom:none; }',

    '.ts-label {',
    '  font-family:"Bangers","Inter",cursive;',
    '  font-size:1.05rem; letter-spacing:0.05em; color:#111; white-space:nowrap;',
    '}',

    '.ts-toggle {',
    '  display:flex; background:#fff;',
    '  border:2.5px solid #111; border-radius:2rem;',
    '  overflow:hidden; box-shadow:2px 2px 0 #111; flex-shrink:0;',
    '}',
    '.ts-toggle button {',
    '  border:none; background:transparent;',
    '  font-family:"Bangers","Inter",cursive;',
    '  font-size:0.82rem; letter-spacing:0.04em;',
    '  color:rgba(0,0,0,0.66); padding:0.2rem 0.6rem;',
    '  cursor:pointer; transition:background 0.15s, color 0.15s; line-height:1.6;',
    '}',
    '.ts-toggle button + button { border-left:2px solid rgba(0,0,0,0.14); }',
    '.ts-toggle button.active { background:#111; color:#ffe600; }',

    '@media (max-width:560px) {',
    '  #ttt-settings-panel { width:calc(100vw - 2rem); left:1rem; }',
    '  #ttt-settings-btn { bottom:1rem; left:1rem; width:44px; height:44px; }',
    '  #ttt-settings-btn svg { width:20px; height:20px; }',
    '}',
    '@media (prefers-reduced-motion:reduce) {',
    '  #ttt-settings-panel, #ttt-settings-btn { transition:none !important; }',
    '}',
  ].join('\n');
  document.head.appendChild(styleEl);

  /* ── Build DOM ────────────────────────────────────────────────────────── */
  var btn = document.createElement('button');
  btn.id = 'ttt-settings-btn';
  btn.setAttribute('aria-label', 'Settings');
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'ttt-settings-panel');
  btn.innerHTML = [
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">',
    '  <circle cx="12" cy="12" r="3" stroke="#111" stroke-width="2.2"/>',
    '  <path stroke="#111" stroke-width="2.2" stroke-linecap="round"',
    '    d="M12 2v2m0 16v2M2 12h2m16 0h2m-3.07-7.07-1.42 1.42M6.49 17.51l-1.42 1.42M20.07 17.07l-1.42-1.42M6.49 6.49 5.07 5.07"/>',
    '</svg>',
  ].join('');
  document.body.appendChild(btn);

  var panel = document.createElement('div');
  panel.id = 'ttt-settings-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Settings');

  var header = document.createElement('div');
  header.id = 'ttt-settings-header';
  header.textContent = '\u2699 SETTINGS';
  panel.appendChild(header);

  /* ── Row builder ─────────────────────────────────────────────────────── */
  function makeRow(icon, label, opts, activeVal, onChange) {
    var row = document.createElement('div');
    row.className = 'ts-row';

    var lbl = document.createElement('span');
    lbl.className = 'ts-label';
    lbl.textContent = icon + '\u00A0' + label;
    row.appendChild(lbl);

    var toggle = document.createElement('div');
    toggle.className = 'ts-toggle';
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

  /* Sound */
  makeRow('\uD83D\uDD0A', 'Sound',
    [{ label: 'ON', val: 'on' }, { label: 'OFF', val: 'off' }],
    state.sound ? 'on' : 'off',
    function (val) {
      state.sound = val === 'on';
      lsSet(LS.MUTED, state.sound ? '0' : '1');
      if (window.tttSound) window.tttSound.setMute(!state.sound);
    }
  );

  /* Music */
  makeRow('\uD83C\uDFB5', 'Music',
    [{ label: 'ON', val: 'on' }, { label: 'OFF', val: 'off' }],
    state.music ? 'on' : 'off',
    function (val) {
      state.music = val === 'on';
      lsSet(LS.MUSIC, state.music ? '1' : '0');
      if (window.tttSound) {
        if (state.music) window.tttSound.startMusic();
        else window.tttSound.stopMusic();
      }
    }
  );

  /* Motion */
  makeRow('\u2728', 'Motion',
    [{ label: 'ON', val: 'on' }, { label: 'OFF', val: 'off' }],
    state.motion ? 'on' : 'off',
    function (val) {
      state.motion = val === 'on';
      lsSet(LS.MOTION, state.motion ? '0' : '1');
      applyMotion(state.motion);
    }
  );

  /* Cursor */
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

  /* Theme */
  makeRow('\uD83C\uDF19', 'Theme',
    [
      { label: 'AUTO',     val: 'auto'  },
      { label: '\u2600 DAY',  val: 'day'   },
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

  /* ── Open / close ─────────────────────────────────────────────────────── */
  var isOpen = false;

  function openPanel()  { isOpen = true;  panel.classList.add('open');    btn.setAttribute('aria-expanded', 'true');  }
  function closePanel() { isOpen = false; panel.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }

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

}());
