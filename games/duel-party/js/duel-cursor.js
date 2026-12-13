(function () {
  'use strict';

  if (window.matchMedia('(hover: none)').matches) {
    window.cursorSystem = { enable: function () {}, disable: function () {} };
    return;
  }

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var style = document.createElement('style');
  style.textContent = [
    'body.cursor-custom,',
    'body.cursor-custom * { cursor: none !important; }',
    '#duel-cursor-layer {',
    '  position:fixed; top:0; left:0;',
    '  pointer-events:none; z-index:9999;',
    '}',
    '#duel-cursor-el {',
    '  position:fixed; top:0; left:0;',
    '  will-change:transform; pointer-events:none;',
    '}',
    '#duel-cursor-inner {',
    '  display:block; line-height:0;',
    '  transition: transform 0.1s cubic-bezier(.5,1.8,.5,1), opacity 0.1s ease;',
    '  transform-origin:50% 50%;',
    '}',
    'body.cursor-pressed #duel-cursor-inner {',
    '  transform: scale(0.82) translateY(2px);',
    '}',
    '.duel-particle {',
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

  var CURSOR_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="40" height="40">' +
    '<path d="M3 37 L10 14 L26 30 Z" fill="#e879f9" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>' +
    '<path d="M8 24 L16 32" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>' +
    '<path d="M6 31 L11 36" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>' +
    '<path d="M24 14 Q28 8 33 10" fill="none" stroke="#3b82f6" stroke-width="2.5" stroke-linecap="round"/>' +
    '<path d="M28 20 Q34 18 36 23" fill="none" stroke="#f97316" stroke-width="2.5" stroke-linecap="round"/>' +
    '<circle cx="30" cy="6" r="2.4" fill="#4ade80" stroke="#111" stroke-width="1.2"/>' +
    '<circle cx="36" cy="14" r="2.4" fill="#f472b6" stroke="#111" stroke-width="1.2"/>' +
    '<circle cx="22" cy="6" r="2" fill="#fde047" stroke="#111" stroke-width="1.2"/>' +
    '</svg>';

  var PARTICLE_CHARS = ['*', '\u2022', '+', '\u2726'];
  var PARTICLE_COLOR = '#a21caf';
  var particleIdx = 0;

  var mouseX = -300, mouseY = -300;
  var HX = 6, HY = 34;
  var disabled = false;

  var lastPX = -999, lastPY = -999;
  var POOL_SIZE = 26;
  var particlePool = [];
  var poolIdx = 0;

  var layer = document.createElement('div');
  layer.id = 'duel-cursor-layer';
  layer.setAttribute('aria-hidden', 'true');

  var cursorEl = document.createElement('div');
  cursorEl.id = 'duel-cursor-el';

  var cursorInner = document.createElement('div');
  cursorInner.id = 'duel-cursor-inner';
  cursorInner.innerHTML = CURSOR_SVG;

  cursorEl.appendChild(cursorInner);
  layer.appendChild(cursorEl);

  for (var i = 0; i < POOL_SIZE; i++) {
    var p = document.createElement('span');
    p.className = 'duel-particle';
    layer.appendChild(p);
    particlePool.push(p);
  }

  document.body.appendChild(layer);
  document.body.classList.add('cursor-custom');

  function spawnParticle(x, y) {
    if (reducedMotion || disabled || window._duelNoMotion) return;
    var dx = x - lastPX, dy = y - lastPY;
    if (dx * dx + dy * dy < 64) return;
    lastPX = x; lastPY = y;

    var p = particlePool[poolIdx % POOL_SIZE];
    poolIdx++;
    if (p.getAnimations) p.getAnimations().forEach(function (a) { a.cancel(); });

    var ci = particleIdx % PARTICLE_CHARS.length;
    particleIdx++;

    var angle = Math.random() * Math.PI * 2;
    var dist = 18 + Math.random() * 24;
    var sx = x - 5;
    var sy = y - 5;
    var ex = x + Math.cos(angle) * dist - 5;
    var ey = y + Math.sin(angle) * dist - 12 - 5;

    p.textContent = PARTICLE_CHARS[ci];
    p.style.color = PARTICLE_COLOR;
    p.style.fontSize = (9 + Math.random() * 5) + 'px';

    p.animate([
      { transform: 'translate(' + sx + 'px,' + sy + 'px) scale(1.4)', opacity: 0.9 },
      { transform: 'translate(' + ex + 'px,' + ey + 'px) scale(0.2)', opacity: 0 }
    ], { duration: 440 + Math.random() * 200, easing: 'ease-out', fill: 'forwards' });
  }

  function tick() {
    if (!disabled) {
      cursorEl.style.transform =
        'translate(' + (mouseX - HX) + 'px,' + (mouseY - HY) + 'px)';
    }
    requestAnimationFrame(tick);
  }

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
