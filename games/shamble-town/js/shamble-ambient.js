(function () {
  'use strict';

  if (window.matchMedia('(hover: none)').matches) {
    window.shambleAmbient = { setTheme: function () {}, setMotion: function () {}, destroy: function () {} };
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
    if (REDUCED || window._shambleNoMotion) {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._shambleThemeLock === 'day') {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._shambleThemeLock === 'night') {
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
  layer.id = 'shamble-ambient-layer';
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden';
  document.body.prepend(layer);

  var styleEl = document.createElement('style');
  styleEl.textContent = [
    '@keyframes shamble-float-a {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  35% { transform: translate(14px,-12px) rotate(calc(var(--fr,0deg) + 6deg)); }',
    '  70% { transform: translate(-10px,10px) rotate(calc(var(--fr,0deg) - 4deg)); }',
    '}',
    '@keyframes shamble-float-b {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  40% { transform: translate(-16px,12px) rotate(calc(var(--fr,0deg) - 8deg)); }',
    '  75% { transform: translate(12px,-10px) rotate(calc(var(--fr,0deg) + 5deg)); }',
    '}',
    '@keyframes shamble-star {',
    '  0%,100% { opacity: var(--so,0.8); transform: scale(1); }',
    '  50% { opacity: 0.2; transform: scale(0.5); }',
    '}',
    '#shamble-star-layer { transition: opacity 3s ease; opacity:0; position:absolute; inset:0; }',
    '.shamble-star { position:absolute; border-radius:50%; background:#fff; }',
    '.shamble-float { position:absolute; pointer-events:none; user-select:none; }',
  ].join('\n');
  document.head.appendChild(styleEl);

  starLayer = document.createElement('div');
  starLayer.id = 'shamble-star-layer';
  var starHTML = '';
  for (var si = 0; si < 20; si++) {
    var sx = (Math.random() * 92 + 2).toFixed(1);
    var sy = (Math.random() * 55 + 2).toFixed(1);
    var sr = (Math.random() * 2.5 + 1).toFixed(1);
    var sd = (Math.random() * 3 + 1.5).toFixed(2);
    var sdelay = (Math.random() * sd).toFixed(2);
    var sop = (Math.random() * 0.4 + 0.5).toFixed(2);
    starHTML += '<div class="shamble-star" style="left:' + sx + '%;top:' + sy + '%;' +
      'width:' + sr * 2 + 'px;height:' + sr * 2 + 'px;' +
      '--so:' + sop + ';opacity:' + sop + ';' +
      (REDUCED ? '' : 'animation:shamble-star ' + sd + 's ' + sdelay + 's ease-in-out infinite') +
      '"></div>';
  }
  starLayer.innerHTML = starHTML;
  layer.appendChild(starLayer);

  function graveSVG(color) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="46" viewBox="0 0 40 46">' +
      '<path d="M5,43 L5,18 A15,15 0 0 1 35,18 L35,43 Z" fill="' + color + '" stroke="#111" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M14,20 L26,20 M20,13 L20,32" stroke="#111" stroke-width="3" stroke-linecap="round"/>' +
      '</svg>';
  }

  function batSVG() {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="30" viewBox="0 0 64 30">' +
      '<path d="M32,10 C26,2 14,2 3,8 C9,10 11,16 10,22 C16,18 22,20 26,24 C28,18 30,16 32,16 C34,16 36,18 38,24 C42,20 48,18 54,22 C53,16 55,10 61,8 C50,2 38,2 32,10 Z" fill="#475569" stroke="#111" stroke-width="3" stroke-linejoin="round"/>' +
      '<circle cx="29" cy="12" r="1.8" fill="#ffe600"/><circle cx="35" cy="12" r="1.8" fill="#ffe600"/>' +
      '</svg>';
  }

  function zombieSVG() {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">' +
      '<circle cx="20" cy="21" r="16" fill="#86c26a" stroke="#111" stroke-width="3"/>' +
      '<circle cx="14" cy="18" r="5" fill="#fff" stroke="#111" stroke-width="2"/>' +
      '<circle cx="27" cy="18" r="6" fill="#fff" stroke="#111" stroke-width="2"/>' +
      '<circle cx="15" cy="19" r="2" fill="#111"/><circle cx="28" cy="19" r="2.4" fill="#111"/>' +
      '<path d="M13,29 Q20,25 27,29" stroke="#111" stroke-width="2.5" fill="none" stroke-linecap="round"/>' +
      '</svg>';
  }

  var FLOATS = [
    { type: 'grave', color: '#cbd5e1', left: '8%', top: '18%', anim: 'shamble-float-a 16s ease-in-out infinite', rot: '-8deg', opacity: 0.5 },
    { type: 'bat', left: '76%', top: '12%', anim: 'shamble-float-b 18s 2s ease-in-out infinite', rot: '6deg', opacity: 0.45 },
    { type: 'zombie', left: '60%', top: '64%', anim: 'shamble-float-a 20s 4s ease-in-out infinite', rot: '10deg', opacity: 0.4 },
    { type: 'bat', left: '18%', top: '70%', anim: 'shamble-float-b 17s 1s ease-in-out infinite', rot: '-12deg', opacity: 0.45 },
    { type: 'grave', color: '#a8b0bd', left: '84%', top: '72%', anim: 'shamble-float-a 19s 3s ease-in-out infinite', rot: '-4deg', opacity: 0.45 }
  ];

  var floatInners = [];

  FLOATS.forEach(function (def) {
    var wrap = document.createElement('div');
    wrap.className = 'shamble-float';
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

    if (def.type === 'grave') inner.innerHTML = graveSVG(def.color);
    if (def.type === 'bat') inner.innerHTML = batSVG();
    if (def.type === 'zombie') inner.innerHTML = zombieSVG();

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
    if (REDUCED || window._shambleNoMotion) return;
    var hw = window.innerWidth * 0.5;
    var hh = window.innerHeight * 0.5;
    var ox = mouseX - hw;
    var oy = mouseY - hh;
    floatInners.forEach(function (inner, i) {
      var fx = FACTORS[i] || 0.01;
      inner.style.transform = 'translate(' + (-ox * fx).toFixed(2) + 'px,' + (-oy * fx * 0.5).toFixed(2) + 'px)';
    });
  }());

  window.shambleAmbient = {
    setTheme: function (lock) {
      window._shambleThemeLock = lock || null;
      tickSky();
    },
    setMotion: function (enabled) {
      window._shambleNoMotion = !enabled;
    },
    destroy: function () {
      rafRunning = false;
      clearInterval(skyInterval);
      layer.remove();
      styleEl.remove();
    }
  };

}());
