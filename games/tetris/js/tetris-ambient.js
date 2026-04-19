(function () {
  'use strict';

  if (window.matchMedia('(hover: none)').matches) {
    window.tetrisAmbient = { setTheme: function () {}, setMotion: function () {}, destroy: function () {} };
    return;
  }

  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var SKY_STAGES = [
    { sky: '#dbeafe' },
    { sky: '#fcd34d' },
    { sky: '#111827' },
    { sky: '#0ea5e9' },
    { sky: '#dbeafe' }
  ];
  var STAGE_DUR = REDUCED ? 0 : 24000;
  var cycleStart = Date.now();
  var totalCycle = STAGE_DUR * (SKY_STAGES.length - 1);

  function hexToRGB(hex) {
    var r = parseInt(hex.slice(1, 3), 16);
    var g = parseInt(hex.slice(3, 5), 16);
    var b = parseInt(hex.slice(5, 7), 16);
    return [r, g, b];
  }

  function lerp(a, b, t) { return a + (b - a) * t; }

  function lerpColor(hexA, hexB, t) {
    var ca = hexToRGB(hexA), cb = hexToRGB(hexB);
    return 'rgb(' + Math.round(lerp(ca[0], cb[0], t)) + ',' +
      Math.round(lerp(ca[1], cb[1], t)) + ',' +
      Math.round(lerp(ca[2], cb[2], t)) + ')';
  }

  var starLayer = null;

  function tickSky() {
    if (REDUCED || window._tetrisNoMotion) {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._tetrisThemeLock === 'day') {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._tetrisThemeLock === 'night') {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[2].sky);
      if (starLayer) starLayer.style.opacity = '1';
      return;
    }
    var elapsed = (Date.now() - cycleStart) % totalCycle;
    var stageIdx = Math.floor(elapsed / STAGE_DUR);
    var t = (elapsed % STAGE_DUR) / STAGE_DUR;
    var stA = SKY_STAGES[stageIdx];
    var stB = SKY_STAGES[stageIdx + 1];
    document.documentElement.style.setProperty('--sky-now', lerpColor(stA.sky, stB.sky, t));
    var night = (stageIdx === 1 && t > 0.5) || stageIdx === 2 || (stageIdx === 3 && t < 0.4);
    if (starLayer) starLayer.style.opacity = night ? '1' : '0';
  }

  var skyInterval = setInterval(tickSky, 120);
  tickSky();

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
    '@keyframes tetris-star {',
    '  0%,100% { opacity: var(--so,0.8); transform: scale(1); }',
    '  50% { opacity: 0.2; transform: scale(0.5); }',
    '}',
    '#tetris-star-layer { transition: opacity 3s ease; opacity:0; position:absolute; inset:0; }',
    '.tetris-star { position:absolute; border-radius:50%; background:#fff; }',
    '.tetris-float { position:absolute; pointer-events:none; user-select:none; }',
  ].join('\n');
  document.head.appendChild(styleEl);

  starLayer = document.createElement('div');
  starLayer.id = 'tetris-star-layer';
  var starHTML = '';
  for (var si = 0; si < 20; si++) {
    var sx = (Math.random() * 92 + 2).toFixed(1);
    var sy = (Math.random() * 55 + 2).toFixed(1);
    var sr = (Math.random() * 2.5 + 1).toFixed(1);
    var sd = (Math.random() * 3 + 1.5).toFixed(2);
    var sdelay = (Math.random() * sd).toFixed(2);
    var sop = (Math.random() * 0.4 + 0.5).toFixed(2);
    starHTML += '<div class="tetris-star" style="left:' + sx + '%;top:' + sy + '%;' +
      'width:' + sr * 2 + 'px;height:' + sr * 2 + 'px;' +
      '--so:' + sop + ';opacity:' + sop + ';' +
      (REDUCED ? '' : 'animation:tetris-star ' + sd + 's ' + sdelay + 's ease-in-out infinite') +
      '"></div>';
  }
  starLayer.innerHTML = starHTML;
  layer.appendChild(starLayer);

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
    { shape: 'T', color: '#60a5fa', left: '12%', top: '18%', anim: 'tetris-float-a 18s ease-in-out infinite', rot: '-6deg', opacity: 0.45 },
    { shape: 'I', color: '#facc15', left: '78%', top: '12%', anim: 'tetris-float-b 20s 2s ease-in-out infinite', rot: '4deg', opacity: 0.4 },
    { shape: 'L', color: '#fb7185', left: '70%', top: '68%', anim: 'tetris-float-a 19s 4s ease-in-out infinite', rot: '8deg', opacity: 0.38 },
    { shape: 'O', color: '#34d399', left: '20%', top: '72%', anim: 'tetris-float-b 17s 1s ease-in-out infinite', rot: '-2deg', opacity: 0.44 },
    { shape: 'Z', color: '#a78bfa', left: '44%', top: '44%', anim: 'tetris-float-a 22s 3s ease-in-out infinite', rot: '2deg', opacity: 0.35 }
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
    setTheme: function (lock) {
      window._tetrisThemeLock = lock || null;
      tickSky();
    },
    setMotion: function (enabled) {
      window._tetrisNoMotion = !enabled;
    },
    destroy: function () {
      rafRunning = false;
      clearInterval(skyInterval);
      layer.remove();
      styleEl.remove();
    }
  };

}());
