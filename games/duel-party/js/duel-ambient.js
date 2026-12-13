(function () {
  'use strict';

  if (window.matchMedia('(hover: none)').matches) {
    window.duelAmbient = { setTheme: function () {}, setMotion: function () {}, destroy: function () {} };
    return;
  }

  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var SKY_STAGES = [
    { sky: '#fbe4f6' },
    { sky: '#f4c08a' },
    { sky: '#1e1b4b' },
    { sky: '#8b4fa8' },
    { sky: '#fbe4f6' }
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
    if (REDUCED || window._duelNoMotion) {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._duelThemeLock === 'day') {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._duelThemeLock === 'night') {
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
  layer.id = 'duel-ambient-layer';
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden';
  document.body.prepend(layer);

  var styleEl = document.createElement('style');
  styleEl.textContent = [
    '@keyframes duel-float-a {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  35% { transform: translate(14px,-12px) rotate(calc(var(--fr,0deg) + 6deg)); }',
    '  70% { transform: translate(-10px,10px) rotate(calc(var(--fr,0deg) - 4deg)); }',
    '}',
    '@keyframes duel-float-b {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  40% { transform: translate(-16px,12px) rotate(calc(var(--fr,0deg) - 8deg)); }',
    '  75% { transform: translate(12px,-10px) rotate(calc(var(--fr,0deg) + 5deg)); }',
    '}',
    '@keyframes duel-star {',
    '  0%,100% { opacity: var(--so,0.8); transform: scale(1); }',
    '  50% { opacity: 0.2; transform: scale(0.5); }',
    '}',
    '#duel-star-layer { transition: opacity 3s ease; opacity:0; position:absolute; inset:0; }',
    '.duel-star { position:absolute; border-radius:50%; background:#fff; }',
    '.duel-float { position:absolute; pointer-events:none; user-select:none; }',
  ].join('\n');
  document.head.appendChild(styleEl);

  starLayer = document.createElement('div');
  starLayer.id = 'duel-star-layer';
  var starHTML = '';
  for (var si = 0; si < 20; si++) {
    var sx = (Math.random() * 92 + 2).toFixed(1);
    var sy = (Math.random() * 55 + 2).toFixed(1);
    var sr = (Math.random() * 2.5 + 1).toFixed(1);
    var sd = (Math.random() * 3 + 1.5).toFixed(2);
    var sdelay = (Math.random() * sd).toFixed(2);
    var sop = (Math.random() * 0.4 + 0.5).toFixed(2);
    starHTML += '<div class="duel-star" style="left:' + sx + '%;top:' + sy + '%;' +
      'width:' + sr * 2 + 'px;height:' + sr * 2 + 'px;' +
      '--so:' + sop + ';opacity:' + sop + ';' +
      (REDUCED ? '' : 'animation:duel-star ' + sd + 's ' + sdelay + 's ease-in-out infinite') +
      '"></div>';
  }
  starLayer.innerHTML = starHTML;
  layer.appendChild(starLayer);

  function balloonSVG(color) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="52" height="86" viewBox="0 0 52 86">' +
      '<path d="M26 74 Q22 80 26 84" fill="none" stroke="#111" stroke-width="2.5"/>' +
      '<ellipse cx="26" cy="29" rx="22" ry="27" fill="' + color + '" stroke="#111" stroke-width="3"/>' +
      '<path d="M22 56 L26 62 L30 56 Z" fill="' + color + '" stroke="#111" stroke-width="3" stroke-linejoin="round"/>' +
      '<ellipse cx="17" cy="19" rx="5" ry="8" fill="#fff" opacity="0.5" transform="rotate(24 17 19)"/>' +
      '</svg>';
  }

  function starSVG(color) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="38" height="38" viewBox="0 0 34 34">' +
      '<path d="M17 3 L21 13 L31 14 L23 21 L26 31 L17 25 L8 31 L11 21 L3 14 L13 13 Z" fill="' + color + '" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>' +
      '</svg>';
  }

  function hatSVG(color) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="58" viewBox="0 0 48 58">' +
      '<path d="M24 4 L42 52 L6 52 Z" fill="' + color + '" stroke="#111" stroke-width="3" stroke-linejoin="round"/>' +
      '<circle cx="24" cy="6" r="5" fill="#ffe600" stroke="#111" stroke-width="2.5"/>' +
      '<circle cx="19" cy="30" r="3" fill="#fff" opacity="0.8"/><circle cx="29" cy="40" r="3" fill="#fff" opacity="0.8"/>' +
      '<path d="M8 50 L40 50" stroke="#111" stroke-width="3" stroke-linecap="round"/>' +
      '</svg>';
  }

  function giftSVG(color) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">' +
      '<rect x="6" y="18" width="36" height="26" rx="3" fill="' + color + '" stroke="#111" stroke-width="3"/>' +
      '<rect x="3" y="12" width="42" height="9" rx="3" fill="' + color + '" stroke="#111" stroke-width="3"/>' +
      '<rect x="21" y="12" width="6" height="32" fill="#ffe600" stroke="#111" stroke-width="2.5"/>' +
      '<path d="M24 12 Q14 0 12 8 Q12 13 24 12 Q36 13 36 8 Q34 0 24 12 Z" fill="none" stroke="#111" stroke-width="3" stroke-linejoin="round"/>' +
      '</svg>';
  }

  var FLOATS = [
    { type: 'balloon', color: '#3b82f6', left: '6%', top: '14%', anim: 'duel-float-a 16s ease-in-out infinite', rot: '-8deg', opacity: 0.6 },
    { type: 'balloon', color: '#f97316', left: '86%', top: '12%', anim: 'duel-float-b 18s 2s ease-in-out infinite', rot: '7deg', opacity: 0.6 },
    { type: 'star', color: '#ffe600', left: '64%', top: '70%', anim: 'duel-float-a 20s 4s ease-in-out infinite', rot: '10deg', opacity: 0.55 },
    { type: 'hat', color: '#e879f9', left: '12%', top: '70%', anim: 'duel-float-b 17s 1s ease-in-out infinite', rot: '-14deg', opacity: 0.55 },
    { type: 'gift', color: '#4ade80', left: '88%', top: '72%', anim: 'duel-float-a 19s 3s ease-in-out infinite', rot: '-6deg', opacity: 0.5 }
  ];

  var floatInners = [];

  FLOATS.forEach(function (def) {
    var wrap = document.createElement('div');
    wrap.className = 'duel-float';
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

    if (def.type === 'balloon') inner.innerHTML = balloonSVG(def.color);
    if (def.type === 'star') inner.innerHTML = starSVG(def.color);
    if (def.type === 'hat') inner.innerHTML = hatSVG(def.color);
    if (def.type === 'gift') inner.innerHTML = giftSVG(def.color);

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
    if (REDUCED || window._duelNoMotion) return;
    var hw = window.innerWidth * 0.5;
    var hh = window.innerHeight * 0.5;
    var ox = mouseX - hw;
    var oy = mouseY - hh;
    floatInners.forEach(function (inner, i) {
      var fx = FACTORS[i] || 0.01;
      inner.style.transform = 'translate(' + (-ox * fx).toFixed(2) + 'px,' + (-oy * fx * 0.5).toFixed(2) + 'px)';
    });
  }());

  window.duelAmbient = {
    setTheme: function (lock) {
      window._duelThemeLock = lock || null;
      tickSky();
    },
    setMotion: function (enabled) {
      window._duelNoMotion = !enabled;
    },
    destroy: function () {
      rafRunning = false;
      clearInterval(skyInterval);
      layer.remove();
      styleEl.remove();
    }
  };

}());
