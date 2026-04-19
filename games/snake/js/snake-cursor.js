/* snake-cursor.js — Phase 8 custom cursor (CSS-native approach)
   Uses CSS cursor: url(data:image/svg+xml;base64,...) so the browser
   renders the cursor natively — no DOM overlay blocking clicks.
   Particle trail kept as DOM spans (they don't sit at click point).
   Skipped on touch-only devices. Self-contained (injects own CSS). */

(function () {
  'use strict';

  /* ── Touch bail-out ───────────────────────────────────────────────────── */
  if (window.matchMedia('(hover: none)').matches) return;

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── Cursor SVG definitions (raw SVG strings, will be base64-encoded) ── */
  var CURSORS = {

    'green': {
      hx: 21, hy: 6,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 50" width="42" height="50">'
        + '<ellipse cx="21" cy="20" rx="16" ry="14" fill="#4ade80" stroke="#111" stroke-width="2.5"/>'
        + '<circle cx="13" cy="15" r="5" fill="white" stroke="#111" stroke-width="1.5"/>'
        + '<circle cx="29" cy="15" r="5" fill="white" stroke="#111" stroke-width="1.5"/>'
        + '<ellipse cx="14" cy="15" rx="2.5" ry="3.5" fill="#111"/>'
        + '<ellipse cx="30" cy="15" rx="2.5" ry="3.5" fill="#111"/>'
        + '<circle cx="13.5" cy="14" r="1.5" fill="#ef4444"/>'
        + '<circle cx="29.5" cy="14" r="1.5" fill="#ef4444"/>'
        + '<path d="M12,27 Q21,33 30,27" fill="none" stroke="#111" stroke-width="2"/>'
        + '<line x1="21" y1="32" x2="21" y2="42" stroke="#dc2626" stroke-width="2.5" stroke-linecap="round"/>'
        + '<line x1="21" y1="42" x2="17" y2="48" stroke="#dc2626" stroke-width="2.5" stroke-linecap="round"/>'
        + '<line x1="21" y1="42" x2="25" y2="48" stroke="#dc2626" stroke-width="2.5" stroke-linecap="round"/>'
        + '</svg>'
    },

    'default': {
      hx: 12, hy: 2,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 54" width="42" height="54">'
        + '<path d="M10,23 L8,8 Q8,2 12,2 Q16,2 16,8 L16,23" fill="white" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>'
        + '<path d="M16,21 L16,11 Q16,7 19.5,7 Q23,7 23,11 L23,22" fill="white" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>'
        + '<path d="M23,22 L23,15 Q23,12 26,12 Q29,12 29,15 L29,24" fill="white" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>'
        + '<path d="M29,24 L29,18 Q29,15 31.5,15 Q34,15 34,18 L34,26" fill="white" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>'
        + '<path d="M8,23 Q6,31 8,39 Q10,47 22,47 Q34,47 36,39 L36,26 L34,26 L29,24 L23,22 L16,21 L10,23 Z" fill="white" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>'
        + '<path d="M8,23 Q3,20 2,27 Q1,33 6,36 L9,35 Z" fill="white" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>'
        + '<rect x="7" y="43" width="28" height="10" rx="5" fill="white" stroke="#111" stroke-width="2.5"/>'
        + '<line x1="7" y1="48" x2="35" y2="48" stroke="#ddd" stroke-width="1.5"/>'
        + '</svg>'
    },
  };

  /* ── Build CSS cursor value using base64 encoding ────────────────────── */
  function cssCursorValue(def) {
    var b64 = btoa(def.svg);
    return 'url("data:image/svg+xml;base64,' + b64 + '") ' + def.hx + ' ' + def.hy + ', default';
  }

  /* ── Particle theme: green scales ────────────────────────────────────── */
  var PARTICLE = {
    chars: ['\u25C6', '\u25B2', '\u2605', '\u25AA'],  /* ◆ ▲ ★ ▪ */
    color: '#16a34a'
  };

  /* ── State ────────────────────────────────────────────────────────────── */
  var disabled = false;

  var lastParticleX = -999, lastParticleY = -999;
  var POOL_SIZE     = 20;
  var particlePool  = [];
  var poolIdx       = 0;

  /* ── Inject CSS ───────────────────────────────────────────────────────── */
  var styleEl = document.createElement('style');
  styleEl.id = 'snake-cursor-style';
  styleEl.textContent = [
    'body.cursor-custom,',
    'body.cursor-custom * {',
    '  cursor: ' + cssCursorValue(CURSORS['green']) + ' !important;',
    '}',

    '.snake-cursor-particle {',
    '  position: fixed; top: 0; left: 0;',
    '  pointer-events: none;',
    '  font-size: 10px; line-height: 1;',
    '  user-select: none;',
    '  z-index: 9998;',
    '  opacity: 0;',
    '}',
  ].join('\n');
  document.head.appendChild(styleEl);

  /* Re-append style after all other scripts have loaded, ensuring it wins cascade */
  window.addEventListener('DOMContentLoaded', function () {
    document.head.appendChild(styleEl);
  });

  /* ── Build particle layer (no cursor DOM element needed) ─────────────── */
  var layer = document.createElement('div');
  layer.id = 'snake-cursor-layer';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:fixed;top:0;left:0;pointer-events:none;z-index:9998;';

  for (var i = 0; i < POOL_SIZE; i++) {
    var p = document.createElement('span');
    p.className = 'snake-cursor-particle';
    layer.appendChild(p);
    particlePool.push(p);
  }

  document.body.appendChild(layer);
  document.body.classList.add('cursor-custom');

  /* ── spawnParticle ────────────────────────────────────────────────────── */
  function spawnParticle(x, y) {
    if (reducedMotion || disabled || window._snakeNoMotion) return;

    var dx = x - lastParticleX;
    var dy = y - lastParticleY;
    if (dx * dx + dy * dy < 64) return;  /* skip if < 8 px from last */
    lastParticleX = x;
    lastParticleY = y;

    var p = particlePool[poolIdx % POOL_SIZE];
    poolIdx++;

    if (p.getAnimations) {
      p.getAnimations().forEach(function (a) { a.cancel(); });
    }

    var char  = PARTICLE.chars[Math.floor(Math.random() * PARTICLE.chars.length)];
    var angle = Math.random() * Math.PI * 2;
    var dist  = 18 + Math.random() * 24;
    var sx    = x - 5;
    var sy    = y - 5;
    var ex    = x + Math.cos(angle) * dist - 5;
    var ey    = y + Math.sin(angle) * dist - 12 - 5;

    p.textContent      = char;
    p.style.color      = PARTICLE.color;
    p.style.fontSize   = (8 + Math.random() * 6) + 'px';
    p.style.fontWeight = '700';

    p.animate([
      { transform: 'translate(' + sx + 'px,' + sy + 'px) scale(1.3)', opacity: 0.85 },
      { transform: 'translate(' + ex + 'px,' + ey + 'px) scale(0.2)', opacity: 0    },
    ], { duration: 440 + Math.random() * 200, easing: 'ease-out', fill: 'forwards' });
  }

  /* ── Events ───────────────────────────────────────────────────────────── */
  document.addEventListener('pointermove', function (e) {
    spawnParticle(e.clientX, e.clientY);
  }, { passive: true });

  /* ── Public API ───────────────────────────────────────────────────────── */
  window.cursorSystem = {
    enable: function () {
      disabled = false;
      layer.style.display = '';
      document.body.classList.add('cursor-custom');
    },
    disable: function () {
      disabled = true;
      document.body.classList.remove('cursor-custom');
      layer.style.display = 'none';
    },
  };

}());
