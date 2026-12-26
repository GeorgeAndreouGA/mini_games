(function () {
  'use strict';

  if (window.matchMedia('(hover: none)').matches) {
    window.tetrisAmbient = { setMotion: function () {}, destroy: function () {} };
    return;
  }

  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var layer = document.createElement('div');
  layer.id = 'tetris-ambient-layer';
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden';
  document.body.prepend(layer);

  var styleEl = document.createElement('style');
  styleEl.textContent = [
    '@keyframes tetris-float-a {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  35% { transform: translate(16px,-12px) rotate(calc(var(--fr,0deg) + 6deg)); }',
    '  70% { transform: translate(-12px,10px) rotate(calc(var(--fr,0deg) - 4deg)); }',
    '}',
    '@keyframes tetris-float-b {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  40% { transform: translate(-18px,12px) rotate(calc(var(--fr,0deg) - 8deg)); }',
    '  75% { transform: translate(12px,-10px) rotate(calc(var(--fr,0deg) + 5deg)); }',
    '}',
    '.tetris-float { position:absolute; pointer-events:none; user-select:none; }',
    // Upright there is no room beside the well, so nothing floats behind it.
    '@media (orientation: portrait) { #tetris-ambient-layer { display:none; } }',
  ].join('\n');
  document.head.appendChild(styleEl);

  function tetroSVG(shape, color) {
    var fill = color || '#60a5fa';
    var rect = function (x, y) {
      return '<rect x="' + x + '" y="' + y + '" width="14" height="14" rx="2" fill="' + fill + '" stroke="#111" stroke-width="2"/>';
    };
    var pieces = '';
    if (shape === 'I') {
      pieces = rect(2, 18) + rect(16, 18) + rect(30, 18) + rect(44, 18);
    } else if (shape === 'O') {
      pieces = rect(16, 16) + rect(30, 16) + rect(16, 30) + rect(30, 30);
    } else if (shape === 'L') {
      pieces = rect(16, 12) + rect(16, 26) + rect(16, 40) + rect(30, 40);
    } else if (shape === 'Z') {
      pieces = rect(16, 18) + rect(30, 18) + rect(30, 32) + rect(44, 32);
    } else if (shape === 'T') {
      pieces = rect(16, 18) + rect(30, 18) + rect(44, 18) + rect(30, 32);
    } else {
      pieces = rect(16, 18) + rect(30, 18) + rect(16, 32) + rect(30, 32);
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" width="58" height="58" viewBox="0 0 60 60">' + pieces + '</svg>';
  }

  var FLOATS = [
    { shape: 'T', color: '#60a5fa', left: '7%', top: '18%', anim: 'tetris-float-a 18s ease-in-out infinite', rot: '-6deg', opacity: 0.45 },
    { shape: 'I', color: '#facc15', left: '84%', top: '12%', anim: 'tetris-float-b 20s 2s ease-in-out infinite', rot: '4deg', opacity: 0.4 },
    { shape: 'L', color: '#fb7185', left: '88%', top: '68%', anim: 'tetris-float-a 19s 4s ease-in-out infinite', rot: '8deg', opacity: 0.38 },
    { shape: 'O', color: '#34d399', left: '12%', top: '72%', anim: 'tetris-float-b 17s 1s ease-in-out infinite', rot: '-2deg', opacity: 0.44 },
    { shape: 'Z', color: '#a78bfa', left: '4%', top: '48%', anim: 'tetris-float-a 22s 3s ease-in-out infinite', rot: '2deg', opacity: 0.35 }
  ];

  var floatInners = [];

  FLOATS.forEach(function (def) {
    var wrap = document.createElement('div');
    wrap.className = 'tetris-float';
    wrap.style.cssText = [
      'left:' + def.left,
      'top:' + def.top,
      'opacity:' + def.opacity,
      '--fr:' + def.rot,
      'transform:rotate(' + def.rot + ')',
      REDUCED ? '' : 'animation:' + def.anim
    ].join(';');

    var inner = document.createElement('div');
    inner.style.cssText = 'will-change:transform';
    inner.innerHTML = tetroSVG(def.shape, def.color);

    wrap.appendChild(inner);
    layer.appendChild(wrap);
    floatInners.push(inner);
  });

  var mouseX = window.innerWidth * 0.5;
  var mouseY = window.innerHeight * 0.5;

  document.addEventListener('mousemove', function (e) {
    mouseX = e.clientX;
    mouseY = e.clientY;
  }, { passive: true });

  var FACTORS = [0.010, 0.014, 0.008, 0.012, 0.009];
  var rafRunning = true;

  (function raf() {
    if (!rafRunning) return;
    requestAnimationFrame(raf);
    if (REDUCED || window._tetrisNoMotion) return;
    var hw = window.innerWidth * 0.5;
    var hh = window.innerHeight * 0.5;
    var ox = mouseX - hw;
    var oy = mouseY - hh;
    floatInners.forEach(function (inner, i) {
      var fx = FACTORS[i] || 0.01;
      inner.style.transform = 'translate(' + (-ox * fx).toFixed(2) + 'px,' + (-oy * fx * 0.5).toFixed(2) + 'px)';
    });
  }());

  window.tetrisAmbient = {
    setMotion: function (enabled) {
      window._tetrisNoMotion = !enabled;
    },
    destroy: function () {
      rafRunning = false;
      layer.remove();
      styleEl.remove();
    }
  };

}());
