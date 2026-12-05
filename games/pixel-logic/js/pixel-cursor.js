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
    '#pixel-cursor-layer {',
    '  position:fixed; top:0; left:0;',
    '  pointer-events:none; z-index:9999;',
    '}',
    '#pixel-cursor-el {',
    '  position:fixed; top:0; left:0;',
    '  will-change:transform; pointer-events:none;',
    '}',
    '#pixel-cursor-inner {',
    '  display:block; line-height:0;',
    '  transition: transform 0.1s cubic-bezier(.5,1.8,.5,1), opacity 0.1s ease;',
    '  transform-origin:50% 50%;',
    '}',
    'body.cursor-pressed #pixel-cursor-inner {',
    '  transform: scale(0.82) translateY(2px);',
    '}',
    '.pixel-particle {',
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

  // Chunky pencil; the hotspot is the graphite tip at the bottom-left.
  var CURSOR_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 46" width="44" height="46">' +
    '<g transform="rotate(-45 22 23)">' +
    '<rect x="12" y="17" width="24" height="12" rx="1.5" fill="#ffd43b" stroke="#111" stroke-width="2.5"/>' +
    '<rect x="12" y="21" width="24" height="4" fill="#fab005"/>' +
    '<rect x="36" y="17" width="5" height="12" rx="1.5" fill="#cfc8e6" stroke="#111" stroke-width="2.5"/>' +
    '<rect x="41" y="17" width="4" height="12" rx="2" fill="#f783ac" stroke="#111" stroke-width="2.5"/>' +
    '<path d="M12,17 L1,23 L12,29 Z" fill="#f4c27a" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>' +
    '<path d="M5.5,20.5 L1,23 L5.5,25.5 Z" fill="#2b2257"/>' +
    '</g>' +
    '</svg>';

  var PARTICLE_CHARS = ['■', '□', '✕', '+'];
  var PARTICLE_COLOR = '#6d28d9';
  var particleIdx = 0;

  var mouseX = -300, mouseY = -300;
  var HX = 8, HY = 37;
  var disabled = false;

  var lastPX = -999, lastPY = -999;
  var POOL_SIZE = 26;
  var particlePool = [];
  var poolIdx = 0;

  var layer = document.createElement('div');
  layer.id = 'pixel-cursor-layer';
  layer.setAttribute('aria-hidden', 'true');

  var cursorEl = document.createElement('div');
  cursorEl.id = 'pixel-cursor-el';

  var cursorInner = document.createElement('div');
  cursorInner.id = 'pixel-cursor-inner';
  cursorInner.innerHTML = CURSOR_SVG;

  cursorEl.appendChild(cursorInner);
  layer.appendChild(cursorEl);

  for (var i = 0; i < POOL_SIZE; i++) {
    var p = document.createElement('span');
    p.className = 'pixel-particle';
    layer.appendChild(p);
    particlePool.push(p);
  }

  document.body.appendChild(layer);
  document.body.classList.add('cursor-custom');

  function spawnParticle(x, y) {
    if (reducedMotion || disabled || window._pixelNoMotion) return;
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
