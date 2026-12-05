(function () {
  'use strict';

  if (window.matchMedia('(hover: none)').matches) {
    window.pixelAmbient = { setTheme: function () {}, setMotion: function () {}, destroy: function () {} };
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
    if (REDUCED || window._pixelNoMotion) {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._pixelThemeLock === 'day') {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._pixelThemeLock === 'night') {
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
  layer.id = 'pixel-ambient-layer';
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden';
  document.body.prepend(layer);

  var styleEl = document.createElement('style');
  styleEl.textContent = [
    '@keyframes pixel-float-a {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  35% { transform: translate(14px,-12px) rotate(calc(var(--fr,0deg) + 6deg)); }',
    '  70% { transform: translate(-10px,10px) rotate(calc(var(--fr,0deg) - 4deg)); }',
    '}',
    '@keyframes pixel-float-b {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  40% { transform: translate(-16px,12px) rotate(calc(var(--fr,0deg) - 8deg)); }',
    '  75% { transform: translate(12px,-10px) rotate(calc(var(--fr,0deg) + 5deg)); }',
    '}',
    '@keyframes pixel-star {',
    '  0%,100% { opacity: var(--so,0.8); transform: scale(1); }',
    '  50% { opacity: 0.2; transform: scale(0.5); }',
    '}',
    '#pixel-star-layer { transition: opacity 3s ease; opacity:0; position:absolute; inset:0; }',
    '.pixel-star { position:absolute; border-radius:50%; background:#fff; }',
    '.pixel-float { position:absolute; pointer-events:none; user-select:none; }',
  ].join('\n');
  document.head.appendChild(styleEl);

  starLayer = document.createElement('div');
  starLayer.id = 'pixel-star-layer';
  var starHTML = '';
  for (var si = 0; si < 20; si++) {
    var sx = (Math.random() * 92 + 2).toFixed(1);
    var sy = (Math.random() * 55 + 2).toFixed(1);
    var sr = (Math.random() * 2.5 + 1).toFixed(1);
    var sd = (Math.random() * 3 + 1.5).toFixed(2);
    var sdelay = (Math.random() * sd).toFixed(2);
    var sop = (Math.random() * 0.4 + 0.5).toFixed(2);
    starHTML += '<div class="pixel-star" style="left:' + sx + '%;top:' + sy + '%;' +
      'width:' + sr * 2 + 'px;height:' + sr * 2 + 'px;' +
      '--so:' + sop + ';opacity:' + sop + ';' +
      (REDUCED ? '' : 'animation:pixel-star ' + sd + 's ' + sdelay + 's ease-in-out infinite') +
      '"></div>';
  }
  starLayer.innerHTML = starHTML;
  layer.appendChild(starLayer);

  function heartSVG() {
    // 7x6 pixel heart drawn as squares
    var rows = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
    var out = '<svg xmlns="http://www.w3.org/2000/svg" width="42" height="36" viewBox="0 0 42 36">';
    for (var r = 0; r < rows.length; r++) {
      for (var c = 0; c < rows[r].length; c++) {
        if (rows[r][c] === '#') {
          out += '<rect x="' + (c * 6) + '" y="' + (r * 6) + '" width="6" height="6" fill="' +
            ((r + c) % 3 === 0 ? '#f06595' : '#8b5cf6') + '" stroke="#111" stroke-width="1"/>';
        }
      }
    }
    return out + '</svg>';
  }

  function pencilSVG() {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">' +
      '<g transform="rotate(-40 20 20)">' +
      '<rect x="8" y="16" width="20" height="8" fill="#ffd43b" stroke="#111" stroke-width="2"/>' +
      '<rect x="4" y="16" width="5" height="8" fill="#f783ac" stroke="#111" stroke-width="2"/>' +
      '<path d="M28,16 L36,20 L28,24 Z" fill="#f4c27a" stroke="#111" stroke-width="2"/>' +
      '<path d="M33,18.5 L36,20 L33,21.5 Z" fill="#111"/>' +
      '</g></svg>';
  }

  var FLOATS = [
    { type: 'heart', left: '10%', top: '20%', anim: 'pixel-float-a 16s ease-in-out infinite', rot: '-8deg', opacity: 0.5 },
    { type: 'pencil', left: '72%', top: '14%', anim: 'pixel-float-b 18s 2s ease-in-out infinite', rot: '6deg', opacity: 0.45 },
    { type: 'heart', left: '60%', top: '66%', anim: 'pixel-float-a 20s 4s ease-in-out infinite', rot: '10deg', opacity: 0.4 },
    { type: 'pencil', left: '18%', top: '72%', anim: 'pixel-float-b 17s 1s ease-in-out infinite', rot: '0deg', opacity: 0.5 },
    { type: 'heart', left: '82%', top: '70%', anim: 'pixel-float-a 19s 3s ease-in-out infinite', rot: '-4deg', opacity: 0.45 }
  ];

  var floatInners = [];

  FLOATS.forEach(function (def) {
    var wrap = document.createElement('div');
    wrap.className = 'pixel-float';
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
    inner.innerHTML = def.type === 'heart' ? heartSVG() : pencilSVG();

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
    if (REDUCED || window._pixelNoMotion) return;
    var hw = window.innerWidth * 0.5;
    var hh = window.innerHeight * 0.5;
    var ox = mouseX - hw;
    var oy = mouseY - hh;
    floatInners.forEach(function (inner, i) {
      var fx = FACTORS[i] || 0.01;
      inner.style.transform = 'translate(' + (-ox * fx).toFixed(2) + 'px,' + (-oy * fx * 0.5).toFixed(2) + 'px)';
    });
  }());

  window.pixelAmbient = {
    setTheme: function (lock) {
      window._pixelThemeLock = lock || null;
      tickSky();
    },
    setMotion: function (enabled) {
      window._pixelNoMotion = !enabled;
    },
    destroy: function () {
      rafRunning = false;
      clearInterval(skyInterval);
      layer.remove();
      styleEl.remove();
    }
  };

}());
