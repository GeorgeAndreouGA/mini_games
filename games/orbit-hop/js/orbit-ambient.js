(function () {
  'use strict';

  if (window.matchMedia('(hover: none)').matches) {
    window.orbitAmbient = { setTheme: function () {}, setMotion: function () {}, destroy: function () {} };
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
    if (REDUCED || window._orbitNoMotion) {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._orbitThemeLock === 'day') {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._orbitThemeLock === 'night') {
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
  layer.id = 'orbit-ambient-layer';
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden';
  document.body.prepend(layer);

  var styleEl = document.createElement('style');
  styleEl.textContent = [
    '@keyframes orbit-float-a {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  35% { transform: translate(14px,-12px) rotate(calc(var(--fr,0deg) + 6deg)); }',
    '  70% { transform: translate(-10px,10px) rotate(calc(var(--fr,0deg) - 4deg)); }',
    '}',
    '@keyframes orbit-float-b {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  40% { transform: translate(-16px,12px) rotate(calc(var(--fr,0deg) - 8deg)); }',
    '  75% { transform: translate(12px,-10px) rotate(calc(var(--fr,0deg) + 5deg)); }',
    '}',
    '@keyframes orbit-star {',
    '  0%,100% { opacity: var(--so,0.8); transform: scale(1); }',
    '  50% { opacity: 0.2; transform: scale(0.5); }',
    '}',
    '#orbit-star-layer { transition: opacity 3s ease; opacity:0; position:absolute; inset:0; }',
    '.orbit-star { position:absolute; border-radius:50%; background:#fff; }',
    '.orbit-float { position:absolute; pointer-events:none; user-select:none; }',
  ].join('\n');
  document.head.appendChild(styleEl);

  starLayer = document.createElement('div');
  starLayer.id = 'orbit-star-layer';
  var starHTML = '';
  for (var si = 0; si < 20; si++) {
    var sx = (Math.random() * 92 + 2).toFixed(1);
    var sy = (Math.random() * 55 + 2).toFixed(1);
    var sr = (Math.random() * 2.5 + 1).toFixed(1);
    var sd = (Math.random() * 3 + 1.5).toFixed(2);
    var sdelay = (Math.random() * sd).toFixed(2);
    var sop = (Math.random() * 0.4 + 0.5).toFixed(2);
    starHTML += '<div class="orbit-star" style="left:' + sx + '%;top:' + sy + '%;' +
      'width:' + sr * 2 + 'px;height:' + sr * 2 + 'px;' +
      '--so:' + sop + ';opacity:' + sop + ';' +
      (REDUCED ? '' : 'animation:orbit-star ' + sd + 's ' + sdelay + 's ease-in-out infinite') +
      '"></div>';
  }
  starLayer.innerHTML = starHTML;
  layer.appendChild(starLayer);

  function planetSVG(color, ring) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">' +
      '<circle cx="32" cy="32" r="18" fill="' + color + '" stroke="#111" stroke-width="3"/>' +
      '<circle cx="25" cy="26" r="4" fill="#111" opacity="0.18"/>' +
      '<circle cx="38" cy="38" r="3" fill="#111" opacity="0.18"/>' +
      (ring ? '<ellipse cx="32" cy="32" rx="29" ry="8" fill="none" stroke="#111" stroke-width="3" transform="rotate(-18 32 32)"/>' : '') +
      '</svg>';
  }

  function starSVG(color) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="34" height="34" viewBox="0 0 34 34">' +
      '<path d="M17 3 L21 13 L31 14 L23 21 L26 31 L17 25 L8 31 L11 21 L3 14 L13 13 Z" fill="' + color + '" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>' +
      '</svg>';
  }

  function astroSVG() {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="44" viewBox="0 0 40 44">' +
      '<rect x="10" y="20" width="20" height="18" rx="7" fill="#fff" stroke="#111" stroke-width="3"/>' +
      '<circle cx="20" cy="15" r="11" fill="#fff" stroke="#111" stroke-width="3"/>' +
      '<rect x="13" y="10" width="14" height="9" rx="4" fill="#22d3ee" stroke="#111" stroke-width="2.5"/>' +
      '</svg>';
  }

  var FLOATS = [
    { type: 'planet', color: '#f472b6', ring: true, left: '7%', top: '16%', anim: 'orbit-float-a 16s ease-in-out infinite', rot: '-8deg', opacity: 0.55 },
    { type: 'planet', color: '#fbbf24', ring: false, left: '80%', top: '12%', anim: 'orbit-float-b 18s 2s ease-in-out infinite', rot: '6deg', opacity: 0.5 },
    { type: 'star', color: '#ffe600', left: '62%', top: '66%', anim: 'orbit-float-a 20s 4s ease-in-out infinite', rot: '10deg', opacity: 0.5 },
    { type: 'astro', left: '14%', top: '68%', anim: 'orbit-float-b 17s 1s ease-in-out infinite', rot: '-12deg', opacity: 0.5 },
    { type: 'planet', color: '#4ade80', ring: false, left: '86%', top: '74%', anim: 'orbit-float-a 19s 3s ease-in-out infinite', rot: '-4deg', opacity: 0.45 }
  ];

  var floatInners = [];

  FLOATS.forEach(function (def) {
    var wrap = document.createElement('div');
    wrap.className = 'orbit-float';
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

    if (def.type === 'planet') inner.innerHTML = planetSVG(def.color, def.ring);
    if (def.type === 'star') inner.innerHTML = starSVG(def.color);
    if (def.type === 'astro') inner.innerHTML = astroSVG();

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
    if (REDUCED || window._orbitNoMotion) return;
    var hw = window.innerWidth * 0.5;
    var hh = window.innerHeight * 0.5;
    var ox = mouseX - hw;
    var oy = mouseY - hh;
    floatInners.forEach(function (inner, i) {
      var fx = FACTORS[i] || 0.01;
      inner.style.transform = 'translate(' + (-ox * fx).toFixed(2) + 'px,' + (-oy * fx * 0.5).toFixed(2) + 'px)';
    });
  }());

  window.orbitAmbient = {
    setTheme: function (lock) {
      window._orbitThemeLock = lock || null;
      tickSky();
    },
    setMotion: function (enabled) {
      window._orbitNoMotion = !enabled;
    },
    destroy: function () {
      rafRunning = false;
      clearInterval(skyInterval);
      layer.remove();
      styleEl.remove();
    }
  };

}());
