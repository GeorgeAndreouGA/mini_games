(function () {
  'use strict';

  if (window.matchMedia('(hover: none)').matches) {
    window.dotsAmbient = { setTheme: function () {}, setMotion: function () {}, destroy: function () {} };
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
    if (REDUCED || window._dotsNoMotion) {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._dotsThemeLock === 'day') {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._dotsThemeLock === 'night') {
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
  layer.id = 'dots-ambient-layer';
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden';
  document.body.prepend(layer);

  var styleEl = document.createElement('style');
  styleEl.textContent = [
    '@keyframes dots-float-a {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  35% { transform: translate(14px,-12px) rotate(calc(var(--fr,0deg) + 6deg)); }',
    '  70% { transform: translate(-10px,10px) rotate(calc(var(--fr,0deg) - 4deg)); }',
    '}',
    '@keyframes dots-float-b {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  40% { transform: translate(-16px,12px) rotate(calc(var(--fr,0deg) - 8deg)); }',
    '  75% { transform: translate(12px,-10px) rotate(calc(var(--fr,0deg) + 5deg)); }',
    '}',
    '@keyframes dots-star {',
    '  0%,100% { opacity: var(--so,0.8); transform: scale(1); }',
    '  50% { opacity: 0.2; transform: scale(0.5); }',
    '}',
    '#dots-star-layer { transition: opacity 3s ease; opacity:0; position:absolute; inset:0; }',
    '.dots-star { position:absolute; border-radius:50%; background:#fff; }',
    '.dots-float { position:absolute; pointer-events:none; user-select:none; }',
  ].join('\n');
  document.head.appendChild(styleEl);

  starLayer = document.createElement('div');
  starLayer.id = 'dots-star-layer';
  var starHTML = '';
  for (var si = 0; si < 20; si++) {
    var sx = (Math.random() * 92 + 2).toFixed(1);
    var sy = (Math.random() * 55 + 2).toFixed(1);
    var sr = (Math.random() * 2.5 + 1).toFixed(1);
    var sd = (Math.random() * 3 + 1.5).toFixed(2);
    var sdelay = (Math.random() * sd).toFixed(2);
    var sop = (Math.random() * 0.4 + 0.5).toFixed(2);
    starHTML += '<div class="dots-star" style="left:' + sx + '%;top:' + sy + '%;' +
      'width:' + sr * 2 + 'px;height:' + sr * 2 + 'px;' +
      '--so:' + sop + ';opacity:' + sop + ';' +
      (REDUCED ? '' : 'animation:dots-star ' + sd + 's ' + sdelay + 's ease-in-out infinite') +
      '"></div>';
  }
  starLayer.innerHTML = starHTML;
  layer.appendChild(starLayer);

  function boxSVG(color) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44">' +
      '<rect x="8" y="8" width="28" height="28" fill="' + color + '" opacity="0.75"/>' +
      '<path d="M8 8H36V36H8Z" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round"/>' +
      '<circle cx="8" cy="8" r="5" fill="#111"/><circle cx="36" cy="8" r="5" fill="#111"/>' +
      '<circle cx="8" cy="36" r="5" fill="#111"/><circle cx="36" cy="36" r="5" fill="#111"/>' +
      '</svg>';
  }

  function gridSVG() {
    var d = '';
    for (var y = 0; y < 3; y++) for (var x = 0; x < 3; x++) {
      d += '<circle cx="' + (8 + x * 18) + '" cy="' + (8 + y * 18) + '" r="4" fill="#111"/>';
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60" viewBox="0 0 60 60">' +
      '<path d="M8 8H26M26 26V44" stroke="#e8103a" stroke-width="4" stroke-linecap="round"/>' + d + '</svg>';
  }

  function lineSVG(color) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="16" viewBox="0 0 60 16">' +
      '<path d="M8 8H52" stroke="' + color + '" stroke-width="5" stroke-linecap="round"/>' +
      '<circle cx="8" cy="8" r="5" fill="#111"/><circle cx="52" cy="8" r="5" fill="#111"/>' +
      '</svg>';
  }

  var FLOATS = [
    { type: 'box', color: '#e8103a', left: '8%', top: '18%', anim: 'dots-float-a 16s ease-in-out infinite', rot: '-8deg', opacity: 0.5 },
    { type: 'box', color: '#2563eb', left: '78%', top: '12%', anim: 'dots-float-b 18s 2s ease-in-out infinite', rot: '6deg', opacity: 0.45 },
    { type: 'grid', left: '62%', top: '64%', anim: 'dots-float-a 20s 4s ease-in-out infinite', rot: '10deg', opacity: 0.4 },
    { type: 'line', color: '#84cc16', left: '16%', top: '70%', anim: 'dots-float-b 17s 1s ease-in-out infinite', rot: '-20deg', opacity: 0.5 },
    { type: 'line', color: '#2563eb', left: '84%', top: '74%', anim: 'dots-float-a 19s 3s ease-in-out infinite', rot: '30deg', opacity: 0.45 }
  ];

  var floatInners = [];

  FLOATS.forEach(function (def) {
    var wrap = document.createElement('div');
    wrap.className = 'dots-float';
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

    if (def.type === 'box') inner.innerHTML = boxSVG(def.color);
    if (def.type === 'grid') inner.innerHTML = gridSVG();
    if (def.type === 'line') inner.innerHTML = lineSVG(def.color);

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
    if (REDUCED || window._dotsNoMotion) return;
    var hw = window.innerWidth * 0.5;
    var hh = window.innerHeight * 0.5;
    var ox = mouseX - hw;
    var oy = mouseY - hh;
    floatInners.forEach(function (inner, i) {
      var fx = FACTORS[i] || 0.01;
      inner.style.transform = 'translate(' + (-ox * fx).toFixed(2) + 'px,' + (-oy * fx * 0.5).toFixed(2) + 'px)';
    });
  }());

  window.dotsAmbient = {
    setTheme: function (lock) {
      window._dotsThemeLock = lock || null;
      tickSky();
    },
    setMotion: function (enabled) {
      window._dotsNoMotion = !enabled;
    },
    destroy: function () {
      rafRunning = false;
      clearInterval(skyInterval);
      layer.remove();
      styleEl.remove();
    }
  };

}());
