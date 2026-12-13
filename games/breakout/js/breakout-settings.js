(function () {
  'use strict';

  var LS = {
    MUTED: 'breakout:muted',
    MUSIC: 'breakout:music',
    MOTION: 'breakout-no-motion',
    CURSOR: 'breakout-cursor',
    THEME: 'breakout-theme'
  };

  function lsGet(key, def) {
    try { var v = localStorage.getItem(key); return v !== null ? v : def; } catch (_) { return def; }
  }

  function lsSet(key, val) {
    try { localStorage.setItem(key, val); } catch (_) {}
  }

  var osReduced = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  var isTouchOnly = window.matchMedia('(hover:none)').matches;

  var storedMotion = lsGet(LS.MOTION, null);
  var state = {
    sound: lsGet(LS.MUTED, '0') !== '1',
    music: lsGet(LS.MUSIC, '1') !== '0',
    motion: storedMotion === '1' ? false : storedMotion === '0' ? true : !osReduced,
    cursor: lsGet(LS.CURSOR, 'cartoon') !== 'native',
    theme: lsGet(LS.THEME, 'auto')
  };

  function applyMotion(on) {
    if (on) {
      document.body.classList.remove('force-reduced-motion');
      window._breakoutNoMotion = false;
    } else {
      document.body.classList.add('force-reduced-motion');
      window._breakoutNoMotion = true;
    }
    if (window.breakoutAmbient && window.breakoutAmbient.setMotion) {
      window.breakoutAmbient.setMotion(on);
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
    window._breakoutThemeLock = lock;
    var starLayer = document.getElementById('breakout-star-layer');
    if (starLayer) starLayer.style.opacity = fallbackTheme === 'night' ? '1' : '0';
    if (window.breakoutAmbient && window.breakoutAmbient.setTheme) {
      window.breakoutAmbient.setTheme(lock);
    }
  }

  applyMotion(state.motion);
  applyCursor(state.cursor);
  applyTheme(state.theme);

  var styleEl = document.createElement('style');
  styleEl.textContent = [
    'body.force-reduced-motion * { animation: none !important; transition: none !important; }',
    '#breakout-settings-btn {',
    '  position:fixed; bottom:1.5rem; left:1.5rem; z-index:8000;',
    '  width:52px; height:52px; border-radius:50%;',
    '  background:var(--accent); border:3px solid #111; box-shadow:4px 4px 0 #111;',
    '  cursor:pointer; display:flex; align-items:center; justify-content:center;',
    '  transition:transform 0.2s cubic-bezier(.5,1.8,.5,1), box-shadow 0.2s ease;',
    '  user-select:none; padding:0;',
    '}',
    '#breakout-settings-btn:hover { transform:rotate(35deg) scale(1.1); box-shadow:5px 5px 0 #111; }',
    '#breakout-settings-btn:active { transform:rotate(35deg) scale(0.94) translate(2px,2px); box-shadow:2px 2px 0 #111; }',
    '#breakout-settings-btn[aria-expanded="true"] { transform:rotate(90deg); background:#111; }',
    '#breakout-settings-btn[aria-expanded="true"] svg path,',
    '#breakout-settings-btn[aria-expanded="true"] svg circle { stroke:var(--accent); }',
    '#breakout-settings-panel {',
    '  position:fixed; bottom:5.4rem; left:1.5rem; z-index:8000;',
    '  width:280px; background:var(--accent);',
    '  border:4px solid #111; box-shadow:6px 6px 0 #111;',
    '  border-radius:0.5rem; overflow:hidden;',
    '  transform-origin:bottom left;',
    '  transform:scale(0); opacity:0;',
    '  transition:transform 0.25s cubic-bezier(.5,1.6,.5,1), opacity 0.2s ease, visibility 0s linear 0.25s;',
    '  pointer-events:none; visibility:hidden;',
    '}',
    '#breakout-settings-panel.open { transform:scale(1); opacity:1; pointer-events:all; visibility:visible; transition:transform 0.25s cubic-bezier(.5,1.6,.5,1), opacity 0.2s ease, visibility 0s; }',
    '#breakout-settings-header {',
    '  background:#111; color:var(--accent);',
    '  font-family:"Bangers","Inter",cursive;',
    '  font-size:1.3rem; letter-spacing:0.10em;',
    '  padding:0.5rem 1rem;',
    '}',
    '.bs-row {',
    '  display:flex; align-items:center; justify-content:space-between;',
    '  padding:0.55rem 1rem; border-bottom:2.5px solid rgba(0,0,0,0.14); gap:0.5rem;',
    '}',
    '.bs-row:last-child { border-bottom:none; }',
    '.bs-label {',
    '  font-family:"Bangers","Inter",cursive;',
    '  font-size:1.05rem; letter-spacing:0.05em; color:#111; white-space:nowrap;',
    '}',
    '.bs-toggle {',
    '  display:flex; background:#fff;',
    '  border:2.5px solid #111; border-radius:2rem;',
    '  overflow:hidden; box-shadow:2px 2px 0 #111; flex-shrink:0;',
    '}',
    '.bs-toggle button {',
    '  border:none; background:transparent;',
    '  font-family:"Bangers","Inter",cursive;',
    '  font-size:0.82rem; letter-spacing:0.04em;',
    '  color:rgba(0,0,0,0.66); padding:0.2rem 0.6rem;',
    '  cursor:pointer; transition:background 0.15s, color 0.15s; line-height:1.6;',
    '}',
    '.bs-toggle button + button { border-left:2px solid rgba(0,0,0,0.14); }',
    '.bs-toggle button.active { background:#111; color:var(--accent); }',
    '@media (max-width:560px) {',
    '  #breakout-settings-panel { width:calc(100vw - 2rem); }',
    '}',
    /* Phones, tablets and short landscape screens: the bottom-left corner sits on
       the board or controls there, so the gear moves to the free top-right corner
       (next to Back to Hub) and scrolls with the page. */
    '@media (max-width:560px), (pointer:coarse), (orientation:landscape) and (max-height:500px) {',
    '  #breakout-settings-btn { position:absolute; top:0.75rem; right:0.75rem; bottom:auto; left:auto; width:44px; height:44px; }',
    '  #breakout-settings-btn svg { width:20px; height:20px; }',
    '  #breakout-settings-panel { position:absolute; top:4rem; right:0.75rem; bottom:auto; left:auto; max-width:calc(100vw - 1.5rem); transform-origin:top right; }',
    '}',
    '@media (prefers-reduced-motion:reduce) {',
    '  #breakout-settings-panel, #breakout-settings-btn { transition:none !important; }',
    '}',
  ].join('\n');
  document.head.appendChild(styleEl);

  var btn = document.createElement('button');
  btn.id = 'breakout-settings-btn';
  btn.setAttribute('aria-label', 'Settings');
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'breakout-settings-panel');
  btn.innerHTML = [
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">',
    '  <circle cx="12" cy="12" r="3" stroke="#111" stroke-width="2.2"/>',
    '  <path stroke="#111" stroke-width="2.2" stroke-linecap="round"',
    '    d="M12 2v2m0 16v2M2 12h2m16 0h2m-3.07-7.07-1.42 1.42M6.49 17.51l-1.42 1.42M20.07 17.07l-1.42-1.42M6.49 6.49 5.07 5.07"/>',
    '</svg>'
  ].join('');
  document.body.appendChild(btn);

  var panel = document.createElement('div');
  panel.id = 'breakout-settings-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Settings');

  var header = document.createElement('div');
  header.id = 'breakout-settings-header';
  header.textContent = 'SETTINGS';
  panel.appendChild(header);

  function makeRow(label, opts, activeVal, onChange) {
    var row = document.createElement('div');
    row.className = 'bs-row';

    var lbl = document.createElement('span');
    lbl.className = 'bs-label';
    lbl.textContent = label;
    row.appendChild(lbl);

    var toggle = document.createElement('div');
    toggle.className = 'bs-toggle';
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

  makeRow('SOUND',
    [{ label: 'ON', val: 'on' }, { label: 'OFF', val: 'off' }],
    state.sound ? 'on' : 'off',
    function (val) {
      state.sound = val === 'on';
      lsSet(LS.MUTED, state.sound ? '0' : '1');
      if (window.breakoutSound) window.breakoutSound.setMute(!state.sound);
    }
  );

  makeRow('MUSIC',
    [{ label: 'ON', val: 'on' }, { label: 'OFF', val: 'off' }],
    state.music ? 'on' : 'off',
    function (val) {
      state.music = val === 'on';
      lsSet(LS.MUSIC, state.music ? '1' : '0');
      if (window.breakoutSound) {
        window.breakoutSound.setMusicEnabled(state.music);
        if (state.music) window.breakoutSound.startMusic();
        else window.breakoutSound.stopMusic();
      }
    }
  );

  makeRow('MOTION',
    [{ label: 'ON', val: 'on' }, { label: 'OFF', val: 'off' }],
    state.motion ? 'on' : 'off',
    function (val) {
      state.motion = val === 'on';
      lsSet(LS.MOTION, state.motion ? '0' : '1');
      applyMotion(state.motion);
    }
  );

  makeRow('CURSOR',
    [{ label: 'CARTOON', val: 'cartoon' }, { label: 'NATIVE', val: 'native' }],
    isTouchOnly ? 'native' : (state.cursor ? 'cartoon' : 'native'),
    function (val) {
      if (isTouchOnly) return;
      state.cursor = val === 'cartoon';
      lsSet(LS.CURSOR, val);
      applyCursor(state.cursor);
    }
  );

  makeRow('THEME',
    [{ label: 'AUTO', val: 'auto' }, { label: 'DAY', val: 'day' }, { label: 'NIGHT', val: 'night' }],
    state.theme,
    function (val) {
      state.theme = val;
      lsSet(LS.THEME, val);
      applyTheme(state.theme);
    }
  );

  document.body.appendChild(panel);

  var backLink = document.querySelector('.back-link');
  if (backLink) {
    backLink.addEventListener('pointerdown', function () {
      if (window.breakoutSound) window.breakoutSound.play('click');
    }, { passive: true });
  }

  btn.addEventListener('click', function () {
    var open = panel.classList.toggle('open');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (window.breakoutSound) window.breakoutSound.play('click');
  });

  document.addEventListener('click', function (e) {
    if (btn.contains(e.target) || panel.contains(e.target)) return;
    if (panel.classList.contains('open')) {
      panel.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
    }
  });

}());
