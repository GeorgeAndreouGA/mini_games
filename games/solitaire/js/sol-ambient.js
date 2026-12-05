(function () {
  'use strict';

  if (window.matchMedia('(hover: none)').matches) {
    window.solAmbient = { setTheme: function () {}, setMotion: function () {}, destroy: function () {} };
    return;
  }

  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var SKY_STAGES = [
    { sky: '#d4eaf7' },
    { sky: '#f4c08a' },
    { sky: '#0d1b3e' },
    { sky: '#8b4fa8' },
    { sky: '#d4eaf7' }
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
    if (REDUCED || window._solNoMotion) {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._solThemeLock === 'day') {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._solThemeLock === 'night') {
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
  layer.id = 'sol-ambient-layer';
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden';
  document.body.prepend(layer);

  var styleEl = document.createElement('style');
  styleEl.textContent = [
    '@keyframes sol-float-a {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  35% { transform: translate(14px,-12px) rotate(calc(var(--fr,0deg) + 6deg)); }',
    '  70% { transform: translate(-10px,10px) rotate(calc(var(--fr,0deg) - 4deg)); }',
    '}',
    '@keyframes sol-float-b {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  40% { transform: translate(-16px,12px) rotate(calc(var(--fr,0deg) - 8deg)); }',
    '  75% { transform: translate(12px,-10px) rotate(calc(var(--fr,0deg) + 5deg)); }',
    '}',
    '@keyframes sol-star {',
    '  0%,100% { opacity: var(--so,0.8); transform: scale(1); }',
    '  50% { opacity: 0.2; transform: scale(0.5); }',
    '}',
    '#sol-star-layer { transition: opacity 3s ease; opacity:0; position:absolute; inset:0; }',
    '.sol-star { position:absolute; border-radius:50%; background:#fff; }',
    '.sol-float { position:absolute; pointer-events:none; user-select:none; }',
  ].join('\n');
  document.head.appendChild(styleEl);

  starLayer = document.createElement('div');
  starLayer.id = 'sol-star-layer';
  var starHTML = '';
  for (var si = 0; si < 20; si++) {
    var sx = (Math.random() * 92 + 2).toFixed(1);
    var sy = (Math.random() * 55 + 2).toFixed(1);
    var sr = (Math.random() * 2.5 + 1).toFixed(1);
    var sd = (Math.random() * 3 + 1.5).toFixed(2);
    var sdelay = (Math.random() * sd).toFixed(2);
    var sop = (Math.random() * 0.4 + 0.5).toFixed(2);
    starHTML += '<div class="sol-star" style="left:' + sx + '%;top:' + sy + '%;' +
      'width:' + sr * 2 + 'px;height:' + sr * 2 + 'px;' +
      '--so:' + sop + ';opacity:' + sop + ';' +
      (REDUCED ? '' : 'animation:sol-star ' + sd + 's ' + sdelay + 's ease-in-out infinite') +
      '"></div>';
  }
  starLayer.innerHTML = starHTML;
  layer.appendChild(starLayer);

  var SUIT_PATHS = {
    heart: 'M14 24 C4 16 2 11 6 7 C9 4 13 5 14 9 C15 5 19 4 22 7 C26 11 24 16 14 24 Z',
    diamond: 'M14 4 L22 14 L14 24 L6 14 Z',
    spade: 'M14 4 C24 12 26 17 22 20 C19 22 16 20 15 18 L17 24 L11 24 L13 18 C12 20 9 22 6 20 C2 17 4 12 14 4 Z',
    club: 'M14 4 a5 5 0 1 1 0.1 0 Z M8 11 a5 5 0 1 1 0.1 0 Z M20 11 a5 5 0 1 1 0.1 0 Z M13 14 L15 14 L17 24 L11 24 Z'
  };

  function cardSVG(suit, color) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="60" viewBox="0 0 44 60">' +
      '<rect x="2" y="2" width="40" height="56" rx="5" fill="#ffffff" stroke="#111" stroke-width="3"/>' +
      '<g transform="translate(8 16)"><path d="' + SUIT_PATHS[suit] + '" fill="' + color + '" stroke="#111" stroke-width="1.5"/></g>' +
      '</svg>';
  }

  function backSVG() {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="60" viewBox="0 0 44 60">' +
      '<rect x="2" y="2" width="40" height="56" rx="5" fill="#1f8a5b" stroke="#111" stroke-width="3"/>' +
      '<rect x="7" y="7" width="30" height="46" rx="3" fill="none" stroke="#ffe600" stroke-width="2"/>' +
      '<path d="M22 16 L30 30 L22 44 L14 30 Z" fill="#ffe600" stroke="#111" stroke-width="1.5"/>' +
      '</svg>';
  }

  var FLOATS = [
    { type: 'card', suit: 'heart', color: '#e8103a', left: '8%', top: '18%', anim: 'sol-float-a 16s ease-in-out infinite', rot: '-10deg', opacity: 0.5 },
    { type: 'card', suit: 'spade', color: '#111111', left: '78%', top: '12%', anim: 'sol-float-b 18s 2s ease-in-out infinite', rot: '8deg', opacity: 0.45 },
    { type: 'card', suit: 'diamond', color: '#e8103a', left: '62%', top: '66%', anim: 'sol-float-a 20s 4s ease-in-out infinite', rot: '12deg', opacity: 0.4 },
    { type: 'back', left: '16%', top: '70%', anim: 'sol-float-b 17s 1s ease-in-out infinite', rot: '-6deg', opacity: 0.45 },
    { type: 'card', suit: 'club', color: '#111111', left: '86%', top: '74%', anim: 'sol-float-a 19s 3s ease-in-out infinite', rot: '-4deg', opacity: 0.45 }
  ];

  var floatInners = [];

  FLOATS.forEach(function (def) {
    var wrap = document.createElement('div');
    wrap.className = 'sol-float';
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

    inner.innerHTML = def.type === 'back' ? backSVG() : cardSVG(def.suit, def.color);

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
    if (REDUCED || window._solNoMotion) return;
    var hw = window.innerWidth * 0.5;
    var hh = window.innerHeight * 0.5;
    var ox = mouseX - hw;
    var oy = mouseY - hh;
    floatInners.forEach(function (inner, i) {
      var fx = FACTORS[i] || 0.01;
      inner.style.transform = 'translate(' + (-ox * fx).toFixed(2) + 'px,' + (-oy * fx * 0.5).toFixed(2) + 'px)';
    });
  }());

  window.solAmbient = {
    setTheme: function (lock) {
      window._solThemeLock = lock || null;
      tickSky();
    },
    setMotion: function (enabled) {
      window._solNoMotion = !enabled;
    },
    destroy: function () {
      rafRunning = false;
      clearInterval(skyInterval);
      layer.remove();
      styleEl.remove();
    }
  };

}());
