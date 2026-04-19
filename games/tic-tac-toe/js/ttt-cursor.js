/* ttt-cursor.js — Custom cartoon cursor + X/O particle trail
   Adapted from hub/js/cursor.js.
   Cursor: bold inked X (cherry red). Particle trail: alternating X/O in cyan+red.
   Skips on touch devices (hover: none).
   API: window.cursorSystem = { enable(), disable() } */

(function () {
  'use strict';

  if (window.matchMedia('(hover: none)').matches) {
    window.cursorSystem = { enable: function(){}, disable: function(){} };
    return;
  }

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── Inject CSS ───────────────────────────────────────────────────────── */
  var style = document.createElement('style');
  style.textContent = [
    'body.cursor-custom,',
    'body.cursor-custom * { cursor: none !important; }',
    '#ttt-cursor-layer {',
    '  position:fixed; top:0; left:0;',
    '  pointer-events:none; z-index:9999;',
    '}',
    '#ttt-cursor-el {',
    '  position:fixed; top:0; left:0;',
    '  will-change:transform; pointer-events:none;',
    '}',
    '#ttt-cursor-inner {',
    '  display:block; line-height:0;',
    '  transition: transform 0.1s cubic-bezier(.5,1.8,.5,1), opacity 0.1s ease;',
    '  transform-origin:50% 50%;',
    '}',
    'body.cursor-pressed #ttt-cursor-inner {',
    '  transform: scale(0.78) translateY(3px);',
    '}',
    '.ttt-particle {',
    '  position:fixed; top:0; left:0;',
    '  pointer-events:none;',
    '  font-size:11px; line-height:1;',
    '  font-weight:700;',
    '  user-select:none;',
    '  z-index:9998;',
    '  opacity:0;',
    '}',
  ].join('\n');
  document.head.appendChild(style);

  /* ── Cursor SVG: bold inked X ─────────────────────────────────────────── */
  var CURSOR_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44" width="44" height="44">' +
    '<line x1="5" y1="5" x2="39" y2="39" stroke="#e8103a" stroke-width="10" stroke-linecap="round"/>' +
    '<line x1="39" y1="5" x2="5" y2="39" stroke="#e8103a" stroke-width="10" stroke-linecap="round"/>' +
    '<line x1="5" y1="5" x2="39" y2="39" stroke="white" stroke-width="4" stroke-linecap="round" opacity="0.3"/>' +
    '<line x1="39" y1="5" x2="5" y2="39" stroke="white" stroke-width="4" stroke-linecap="round" opacity="0.3"/>' +
    '</svg>';

  /* ── Particle config ─────────────────────────────────────────────────── */
  var PARTICLE_CHARS  = ['\u2715', '\u25CB', '\u2715', '\u25CB']; /* ✕ ○ ✕ ○ */
  var PARTICLE_COLORS = ['#22d3ee', '#e8103a', '#22d3ee', '#e8103a'];
  var particleIdx     = 0;

  /* ── Module state ────────────────────────────────────────────────────── */
  var mouseX = -300, mouseY = -300;
  var HX = 22, HY = 22;   /* hotspot: center of the X */
  var disabled = false;

  var lastPX = -999, lastPY = -999;
  var POOL_SIZE   = 24;
  var particlePool = [];
  var poolIdx      = 0;

  /* ── Build DOM ───────────────────────────────────────────────────────── */
  var layer = document.createElement('div');
  layer.id = 'ttt-cursor-layer';
  layer.setAttribute('aria-hidden', 'true');

  var cursorEl = document.createElement('div');
  cursorEl.id = 'ttt-cursor-el';

  var cursorInner = document.createElement('div');
  cursorInner.id = 'ttt-cursor-inner';
  cursorInner.innerHTML = CURSOR_SVG;

  cursorEl.appendChild(cursorInner);
  layer.appendChild(cursorEl);

  for (var i = 0; i < POOL_SIZE; i++) {
    var p = document.createElement('span');
    p.className = 'ttt-particle';
    layer.appendChild(p);
    particlePool.push(p);
  }

  document.body.appendChild(layer);
  document.body.classList.add('cursor-custom');

  /* ── Spawn particle ──────────────────────────────────────────────────── */
  function spawnParticle(x, y) {
    if (reducedMotion || disabled || window._tttNoMotion) return;
    var dx = x - lastPX, dy = y - lastPY;
    if (dx * dx + dy * dy < 64) return;
    lastPX = x; lastPY = y;

    var p     = particlePool[poolIdx % POOL_SIZE];
    poolIdx++;
    if (p.getAnimations) p.getAnimations().forEach(function (a) { a.cancel(); });

    var ci    = particleIdx % PARTICLE_CHARS.length;
    particleIdx++;

    var angle = Math.random() * Math.PI * 2;
    var dist  = 18 + Math.random() * 24;
    var sx    = x - 5;
    var sy    = y - 5;
    var ex    = x + Math.cos(angle) * dist - 5;
    var ey    = y + Math.sin(angle) * dist - 12 - 5;

    p.textContent     = PARTICLE_CHARS[ci];
    p.style.color     = PARTICLE_COLORS[ci];
    p.style.fontSize  = (9 + Math.random() * 5) + 'px';

    p.animate([
      { transform: 'translate(' + sx + 'px,' + sy + 'px) scale(1.4)', opacity: 0.9 },
      { transform: 'translate(' + ex + 'px,' + ey + 'px) scale(0.2)', opacity: 0   }
    ], { duration: 440 + Math.random() * 200, easing: 'ease-out', fill: 'forwards' });
  }

  /* ── RAF ─────────────────────────────────────────────────────────────── */
  function tick() {
    if (!disabled) {
      cursorEl.style.transform =
        'translate(' + (mouseX - HX) + 'px,' + (mouseY - HY) + 'px)';
    }
    requestAnimationFrame(tick);
  }

  /* ── Events ──────────────────────────────────────────────────────────── */
  document.addEventListener('pointermove', function (e) {
    mouseX = e.clientX; mouseY = e.clientY;
    spawnParticle(e.clientX, e.clientY);
  }, { passive: true });

  document.addEventListener('pointerdown', function () {
    document.body.classList.add('cursor-pressed');
  }, { passive: true });

  document.addEventListener('pointerup', function () {
    document.body.classList.remove('cursor-pressed');
  }, { passive: true });

  /* ── Public API ──────────────────────────────────────────────────────── */
  window.cursorSystem = {
    disable: function () {
      disabled = true;
      document.body.classList.remove('cursor-custom');
      layer.style.display = 'none';
    },
    enable: function () {
      disabled = false;
      layer.style.display = '';
      document.body.classList.add('cursor-custom');
    }
  };

  requestAnimationFrame(tick);

}());
