(function () {
  'use strict';

  if (window.matchMedia('(hover: none)').matches) {
    window.porchAmbient = { setTheme: function () {}, setMotion: function () {}, destroy: function () {} };
    return;
  }

  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var SKY_STAGES = [
    { sky: '#ffe9d2' },
    { sky: '#ffc9a3' },
    { sky: '#2a2350' },
    { sky: '#b98ac4' },
    { sky: '#ffe9d2' }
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
    if (REDUCED || window._porchNoMotion) {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._porchThemeLock === 'day') {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._porchThemeLock === 'night') {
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
  layer.id = 'porch-ambient-layer';
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden';
  document.body.prepend(layer);

  var styleEl = document.createElement('style');
  styleEl.textContent = [
    '@keyframes porch-float-a {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  35% { transform: translate(14px,-12px) rotate(calc(var(--fr,0deg) + 6deg)); }',
    '  70% { transform: translate(-10px,10px) rotate(calc(var(--fr,0deg) - 4deg)); }',
    '}',
    '@keyframes porch-float-b {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  40% { transform: translate(-16px,12px) rotate(calc(var(--fr,0deg) - 8deg)); }',
    '  75% { transform: translate(12px,-10px) rotate(calc(var(--fr,0deg) + 5deg)); }',
    '}',
    '@keyframes porch-star {',
    '  0%,100% { opacity: var(--so,0.8); transform: scale(1); }',
    '  50% { opacity: 0.2; transform: scale(0.5); }',
    '}',
    '#porch-star-layer { transition: opacity 3s ease; opacity:0; position:absolute; inset:0; }',
    '.porch-star { position:absolute; border-radius:50%; background:#fff; }',
    '.porch-float { position:absolute; pointer-events:none; user-select:none; }',
  ].join('\n');
  document.head.appendChild(styleEl);

  starLayer = document.createElement('div');
  starLayer.id = 'porch-star-layer';
  var starHTML = '';
  for (var si = 0; si < 20; si++) {
    var sx = (Math.random() * 92 + 2).toFixed(1);
    var sy = (Math.random() * 55 + 2).toFixed(1);
    var sr = (Math.random() * 2.5 + 1).toFixed(1);
    var sd = (Math.random() * 3 + 1.5).toFixed(2);
    var sdelay = (Math.random() * sd).toFixed(2);
    var sop = (Math.random() * 0.4 + 0.5).toFixed(2);
    starHTML += '<div class="porch-star" style="left:' + sx + '%;top:' + sy + '%;' +
      'width:' + sr * 2 + 'px;height:' + sr * 2 + 'px;' +
      '--so:' + sop + ';opacity:' + sop + ';' +
      (REDUCED ? '' : 'animation:porch-star ' + sd + 's ' + sdelay + 's ease-in-out infinite') +
      '"></div>';
  }
  starLayer.innerHTML = starHTML;
  layer.appendChild(starLayer);

  function flowerSVG(color) {
    var out = '<svg xmlns="http://www.w3.org/2000/svg" width="46" height="46" viewBox="0 0 46 46">';
    for (var i = 0; i < 5; i++) {
      var a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      out += '<circle cx="' + (23 + Math.cos(a) * 11).toFixed(1) + '" cy="' + (23 + Math.sin(a) * 11).toFixed(1) +
        '" r="8" fill="' + color + '" stroke="#111" stroke-width="2.5"/>';
    }
    return out + '<circle cx="23" cy="23" r="6.5" fill="#ffe600" stroke="#111" stroke-width="2.5"/></svg>';
  }

  function leafSVG() {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="58" height="34" viewBox="0 0 58 34">' +
      '<path d="M4 20 Q16 2 54 6 Q50 30 18 30 Q10 28 4 20 Z" fill="#78d64b" stroke="#111" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M8 22 Q28 16 48 9" fill="none" stroke="#111" stroke-width="2.2" stroke-linecap="round"/>' +
      '</svg>';
  }

  function sproutSVG() {
    // A paper lantern drifting by.
    return '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="56" viewBox="0 0 40 56">' +
      '<path d="M20 2 V10" stroke="#111" stroke-width="3" stroke-linecap="round"/>' +
      '<rect x="11" y="9" width="18" height="6" rx="2" fill="#7a3b1d" stroke="#111" stroke-width="2.4"/>' +
      '<ellipse cx="20" cy="30" rx="16" ry="17" fill="#ff8a4c" stroke="#111" stroke-width="2.8"/>' +
      '<ellipse cx="20" cy="30" rx="8" ry="16" fill="#ffd166" stroke="#111" stroke-width="1.6"/>' +
      '<rect x="11" y="45" width="18" height="6" rx="2" fill="#7a3b1d" stroke="#111" stroke-width="2.4"/>' +
      '</svg>';
  }

  var FLOATS = [
    { type: 'flower', color: '#ff9f7a', left: '8%', top: '18%', anim: 'porch-float-a 16s ease-in-out infinite', rot: '-8deg', opacity: 0.5 },
    { type: 'leaf', left: '74%', top: '10%', anim: 'porch-float-b 18s 2s ease-in-out infinite', rot: '0deg', opacity: 0.55 },
    { type: 'flower', color: '#ffb347', left: '62%', top: '64%', anim: 'porch-float-a 20s 4s ease-in-out infinite', rot: '10deg', opacity: 0.4 },
    { type: 'leaf', left: '14%', top: '66%', anim: 'porch-float-b 17s 1s ease-in-out infinite', rot: '0deg', opacity: 0.5 },
    { type: 'sprout', left: '84%', top: '70%', anim: 'porch-float-a 19s 3s ease-in-out infinite', rot: '-4deg', opacity: 0.45 }
  ];

  var floatInners = [];

  FLOATS.forEach(function (def) {
    var wrap = document.createElement('div');
    wrap.className = 'porch-float';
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

    if (def.type === 'flower') inner.innerHTML = flowerSVG(def.color);
    if (def.type === 'leaf') inner.innerHTML = leafSVG();
    if (def.type === 'sprout') inner.innerHTML = sproutSVG();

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
    if (REDUCED || window._porchNoMotion) return;
    var hw = window.innerWidth * 0.5;
    var hh = window.innerHeight * 0.5;
    var ox = mouseX - hw;
    var oy = mouseY - hh;
    floatInners.forEach(function (inner, i) {
      var fx = FACTORS[i] || 0.01;
      inner.style.transform = 'translate(' + (-ox * fx).toFixed(2) + 'px,' + (-oy * fx * 0.5).toFixed(2) + 'px)';
    });
  }());

  window.porchAmbient = {
    setTheme: function (lock) {
      window._porchThemeLock = lock || null;
      tickSky();
    },
    setMotion: function (enabled) {
      window._porchNoMotion = !enabled;
    },
    destroy: function () {
      rafRunning = false;
      clearInterval(skyInterval);
      layer.remove();
      styleEl.remove();
    }
  };

}());
