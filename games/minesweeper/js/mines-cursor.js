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
    '#mines-cursor-layer {',
    '  position:fixed; top:0; left:0;',
    '  pointer-events:none; z-index:9999;',
    '}',
    '#mines-cursor-el {',
    '  position:fixed; top:0; left:0;',
    '  will-change:transform; pointer-events:none;',
    '}',
    '#mines-cursor-inner {',
    '  display:block; line-height:0;',
    '  transition: transform 0.1s cubic-bezier(.5,1.8,.5,1), opacity 0.1s ease;',
    '  transform-origin:50% 50%;',
    '}',
    'body.cursor-pressed #mines-cursor-inner {',
    '  transform: scale(0.82) translateY(2px);',
    '}',
    '.mines-particle {',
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
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 46" width="44" height="46">' +
    '<line x1="22" y1="10" x2="22" y2="6" stroke="#444" stroke-width="3" stroke-linecap="round"/>' +
    '<line x1="6" y1="24" x2="2" y2="24" stroke="#444" stroke-width="3" stroke-linecap="round"/>' +
    '<line x1="38" y1="24" x2="42" y2="24" stroke="#444" stroke-width="3" stroke-linecap="round"/>' +
    '<line x1="22" y1="38" x2="22" y2="43" stroke="#444" stroke-width="3" stroke-linecap="round"/>' +
    '<circle cx="22" cy="24" r="14" fill="#222" stroke="#111" stroke-width="2.5"/>' +
    '<ellipse cx="16" cy="17" rx="5" ry="3" fill="#fff" opacity="0.3" transform="rotate(-30 16 17)"/>' +
    '<rect x="20" y="9" width="4" height="4" rx="1" fill="#666"/>' +
    '<path d="M22,9 Q29,5 34,8" fill="none" stroke="#999" stroke-width="2.5" stroke-linecap="round"/>' +
    '<ellipse cx="35" cy="7" rx="4" ry="5" fill="#ffe600"/>' +
    '<ellipse cx="35" cy="8" rx="2.5" ry="3" fill="#f97316"/>' +
    '</svg>';

  var PARTICLE_CHARS = ['x', '!', '*', '+'];
  var PARTICLE_COLOR = '#c2410c';
  var particleIdx = 0;

  var mouseX = -300, mouseY = -300;
  var HX = 22, HY = 6;
  var disabled = false;

  var lastPX = -999, lastPY = -999;
  var POOL_SIZE = 26;
  var particlePool = [];
  var poolIdx = 0;

  var layer = document.createElement('div');
  layer.id = 'mines-cursor-layer';
  layer.setAttribute('aria-hidden', 'true');

  var cursorEl = document.createElement('div');
  cursorEl.id = 'mines-cursor-el';

  var cursorInner = document.createElement('div');
  cursorInner.id = 'mines-cursor-inner';
  cursorInner.innerHTML = CURSOR_SVG;

  cursorEl.appendChild(cursorInner);
  layer.appendChild(cursorEl);

  for (var i = 0; i < POOL_SIZE; i++) {
    var p = document.createElement('span');
    p.className = 'mines-particle';
    layer.appendChild(p);
    particlePool.push(p);
  }

  document.body.appendChild(layer);
  document.body.classList.add('cursor-custom');

  function spawnParticle(x, y) {
    if (reducedMotion || disabled || window._minesNoMotion) return;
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
