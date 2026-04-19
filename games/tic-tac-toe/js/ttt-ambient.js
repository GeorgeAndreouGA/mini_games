/* ttt-ambient.js — Ambient layer for Tic-Tac-Toe comic-book theme
   Day/night sky cycle, twinkling stars, floating cartoon X/O characters,
   speech bubbles with comic words, mousemove parallax.
   Skips on touch-only and reduced-motion devices.
   API: window.tttAmbient = { setTheme(lock), setMotion(bool), destroy() } */

(function () {
  'use strict';

  if (window.matchMedia('(hover: none)').matches) {
    window.tttAmbient = { setTheme: function(){}, setMotion: function(){}, destroy: function(){} };
    return;
  }

  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── Day/night cycle ─────────────────────────────────────────────────── */
  var SKY_STAGES = [
    { sky: '#d4eaf7' },   /* clear blue day  */
    { sky: '#f4c08a' },   /* amber dusk      */
    { sky: '#0d1b3e' },   /* deep night      */
    { sky: '#8b4fa8' },   /* purple dawn     */
    { sky: '#d4eaf7' },   /* back to day     */
  ];
  var STAGE_DUR  = REDUCED ? 0 : 24000;
  var cycleStart = Date.now();
  var totalCycle = STAGE_DUR * (SKY_STAGES.length - 1);

  function hexToRGB(hex) {
    var r = parseInt(hex.slice(1,3), 16);
    var g = parseInt(hex.slice(3,5), 16);
    var b = parseInt(hex.slice(5,7), 16);
    return [r, g, b];
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerpColor(hexA, hexB, t) {
    var ca = hexToRGB(hexA), cb = hexToRGB(hexB);
    return 'rgb(' + Math.round(lerp(ca[0],cb[0],t)) + ',' +
                    Math.round(lerp(ca[1],cb[1],t)) + ',' +
                    Math.round(lerp(ca[2],cb[2],t)) + ')';
  }

  var starLayer = null;

  function tickSky() {
    if (REDUCED) {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      return;
    }
    if (window._tttThemeLock === 'day') {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._tttThemeLock === 'night') {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[2].sky);
      if (starLayer) starLayer.style.opacity = '1';
      return;
    }
    var elapsed  = (Date.now() - cycleStart) % totalCycle;
    var stageIdx = Math.floor(elapsed / STAGE_DUR);
    var t        = (elapsed % STAGE_DUR) / STAGE_DUR;
    var stA = SKY_STAGES[stageIdx], stB = SKY_STAGES[stageIdx + 1];
    document.documentElement.style.setProperty('--sky-now', lerpColor(stA.sky, stB.sky, t));
    var night = (stageIdx === 1 && t > 0.5) || stageIdx === 2 || (stageIdx === 3 && t < 0.4);
    if (starLayer) starLayer.style.opacity = night ? '1' : '0';
  }

  var skyInterval = setInterval(tickSky, 120);
  tickSky();

  /* ── Ambient container ───────────────────────────────────────────────── */
  var layer = document.createElement('div');
  layer.id = 'ttt-ambient-layer';
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden';
  document.body.prepend(layer);

  /* ── Inject CSS ──────────────────────────────────────────────────────── */
  var styleEl = document.createElement('style');
  styleEl.textContent = [
    '@keyframes ttt-float-a {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  33%     { transform: translate(12px,-18px) rotate(calc(var(--fr,0deg) + 8deg)); }',
    '  66%     { transform: translate(-8px,10px) rotate(calc(var(--fr,0deg) - 5deg)); }',
    '}',
    '@keyframes ttt-float-b {',
    '  0%,100% { transform: translate(0,0) rotate(var(--fr,0deg)); }',
    '  40%     { transform: translate(-16px,-14px) rotate(calc(var(--fr,0deg) - 10deg)); }',
    '  70%     { transform: translate(10px,8px) rotate(calc(var(--fr,0deg) + 6deg)); }',
    '}',
    '@keyframes ttt-bubble-bob {',
    '  0%,100% { transform: translateY(0) rotate(var(--br,0deg)); }',
    '  50%     { transform: translateY(-14px) rotate(var(--br,0deg)); }',
    '}',
    '@keyframes ttt-star-twinkle {',
    '  0%,100% { opacity:var(--so,0.7); transform:scale(1); }',
    '  50%     { opacity:0.1; transform:scale(0.4); }',
    '}',
    '#ttt-star-layer { transition: opacity 3s ease; opacity: 0; position:absolute; inset:0; pointer-events:none; }',
    '.ttt-star { position:absolute; border-radius:50%; background:#fff; }',
    '.ambient-float { position:absolute; pointer-events:none; user-select:none; }',
    '.ttt-speech-bubble {',
    '  position:absolute; pointer-events:none;',
    '  font-family:"Bangers","Inter",cursive;',
    '  font-size:1.2rem; letter-spacing:0.06em;',
    '  background:#ffe600; color:#111;',
    '  border:3px solid #111; border-radius:1rem;',
    '  padding:0.2rem 0.7rem; box-shadow:3px 3px 0 #111;',
    '  white-space:nowrap; opacity:0.80;',
    '}',
  ].join('\n');
  document.head.appendChild(styleEl);

  /* ── Stars ───────────────────────────────────────────────────────────── */
  starLayer = document.createElement('div');
  starLayer.id = 'ttt-star-layer';
  var starHTML = '';
  for (var si = 0; si < 22; si++) {
    var sx = (Math.random() * 92 + 2).toFixed(1);
    var sy = (Math.random() * 55 + 2).toFixed(1);
    var sr = (Math.random() * 2.5 + 1).toFixed(1);
    var sd = (Math.random() * 3 + 1.5).toFixed(2);
    var sdelay = (Math.random() * sd).toFixed(2);
    var sop = (Math.random() * 0.4 + 0.5).toFixed(2);
    starHTML += '<div class="ttt-star" style="left:' + sx + '%;top:' + sy + '%;' +
      'width:' + sr * 2 + 'px;height:' + sr * 2 + 'px;' +
      '--so:' + sop + ';opacity:' + sop + ';' +
      (REDUCED ? '' : 'animation:ttt-star-twinkle ' + sd + 's ' + sdelay + 's ease-in-out infinite') +
      '"></div>';
  }
  starLayer.innerHTML = starHTML;
  layer.appendChild(starLayer);

  /* ── Floating X / O SVG characters ──────────────────────────────────── */
  function makeNinjaStarSVG(size) {
    var s = size || 40;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 60 60">' +
      '<path d="M30,2 L38,22 L58,30 L38,38 L30,58 L22,38 L2,30 L22,22 Z" fill="#22d3ee" stroke="#111" stroke-width="3" stroke-linejoin="round"/>' +
      '<circle cx="24" cy="27" r="5" fill="white" stroke="#111" stroke-width="1.5"/>' +
      '<circle cx="36" cy="27" r="5" fill="white" stroke="#111" stroke-width="1.5"/>' +
      '<circle cx="25" cy="27" r="2.5" fill="#111"/>' +
      '<circle cx="37" cy="27" r="2.5" fill="#111"/>' +
      '<path d="M24,34 Q30,37 36,34" fill="none" stroke="#111" stroke-width="2" stroke-linecap="round"/>' +
      '</svg>';
  }

  function makeDonutSVG(size) {
    var s = size || 40;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 60 60">' +
      '<circle cx="30" cy="30" r="26" fill="#e8103a" stroke="#111" stroke-width="3"/>' +
      '<rect x="22" y="18" width="4" height="3" rx="1" fill="#ffe600" transform="rotate(-20,24,19.5)"/>' +
      '<rect x="32" y="15" width="4" height="3" rx="1" fill="#22d3ee" transform="rotate(15,34,16.5)"/>' +
      '<rect x="38" y="22" width="3" height="4" rx="1" fill="#ffe600" transform="rotate(35,39.5,24)"/>' +
      '<circle cx="30" cy="30" r="11" fill="#f5f0e8" stroke="#111" stroke-width="2"/>' +
      '<circle cx="25" cy="26" r="4" fill="white" stroke="#111" stroke-width="1.5"/>' +
      '<circle cx="35" cy="26" r="4" fill="white" stroke="#111" stroke-width="1.5"/>' +
      '<circle cx="26" cy="26" r="2" fill="#111"/>' +
      '<circle cx="36" cy="26" r="2" fill="#111"/>' +
      '<path d="M24,33 Q30,37 36,33" fill="none" stroke="#111" stroke-width="2" stroke-linecap="round"/>' +
      '</svg>';
  }

  var FLOATS = [
    { type: 'x',  left: '5%',  top: '15%', size: 38, anim: 'ttt-float-a 14s ease-in-out infinite',         rot: '-8deg',  opacity: 0.45 },
    { type: 'o',  left: '88%', top: '10%', size: 42, anim: 'ttt-float-b 18s 2s ease-in-out infinite',      rot: '6deg',   opacity: 0.40 },
    { type: 'x',  left: '75%', top: '65%', size: 32, anim: 'ttt-float-a 16s 5s ease-in-out infinite',      rot: '12deg',  opacity: 0.35 },
    { type: 'o',  left: '3%',  top: '70%', size: 36, anim: 'ttt-float-b 20s 8s ease-in-out infinite',      rot: '-15deg', opacity: 0.38 },
    { type: 'x',  left: '50%', top: '5%',  size: 30, anim: 'ttt-float-a 12s 3s ease-in-out infinite',      rot: '5deg',   opacity: 0.30 },
  ];

  var floatEls = [];
  var floatInners = [];

  FLOATS.forEach(function (def, i) {
    var wrap = document.createElement('div');
    wrap.className = 'ambient-float';
    wrap.style.cssText = [
      'left:' + def.left,
      'top:' + def.top,
      'opacity:' + def.opacity,
      '--fr:' + def.rot,
      'transform:rotate(' + def.rot + ')',
      REDUCED ? '' : 'animation:' + def.anim,
    ].join(';');

    var inner = document.createElement('div');
    inner.style.cssText = 'will-change:transform';
    inner.innerHTML = def.type === 'x' ? makeNinjaStarSVG(def.size) : makeDonutSVG(def.size);
    wrap.appendChild(inner);
    layer.appendChild(wrap);
    floatEls.push(wrap);
    floatInners.push(inner);
  });

  /* ── Speech bubbles ──────────────────────────────────────────────────── */
  var BUBBLES = [
    { text: 'POW!',  left: '12%', top: '22%', rotate: '-8deg',  delay: '0s',   dur: '5.5s' },
    { text: 'ZAP!',  left: '68%', top: '18%', rotate: '6deg',   delay: '2s',   dur: '6.2s' },
    { text: 'BAM!',  left: '82%', top: '55%', rotate: '-5deg',  delay: '4s',   dur: '4.8s' },
    { text: 'WHAM!', left: '2%',  top: '42%', rotate: '10deg',  delay: '1.2s', dur: '7s'   },
  ];

  BUBBLES.forEach(function (b) {
    var el = document.createElement('div');
    el.className = 'ttt-speech-bubble';
    el.style.cssText = [
      'left:' + b.left,
      'top:' + b.top,
      '--br:' + b.rotate,
      'transform:rotate(' + b.rotate + ')',
      REDUCED ? '' : 'animation:ttt-bubble-bob ' + b.dur + ' ' + b.delay + ' ease-in-out infinite',
    ].join(';');
    el.textContent = b.text;
    layer.appendChild(el);
  });

  /* ── Parallax ────────────────────────────────────────────────────────── */
  var mouseX = window.innerWidth  * 0.5;
  var mouseY = window.innerHeight * 0.5;

  document.addEventListener('mousemove', function (e) {
    mouseX = e.clientX;
    mouseY = e.clientY;
  }, { passive: true });

  var FACTORS = [0.010, 0.016, 0.008, 0.012, 0.006];
  var rafRunning = true;

  (function raf() {
    if (!rafRunning) return;
    requestAnimationFrame(raf);
    if (REDUCED || window._tttNoMotion) return;
    var hw = window.innerWidth  * 0.5;
    var hh = window.innerHeight * 0.5;
    var ox = mouseX - hw;
    var oy = mouseY - hh;
    floatInners.forEach(function (inner, i) {
      var fx = FACTORS[i] || 0.01;
      inner.style.transform = 'translate(' + (-ox * fx).toFixed(2) + 'px,' + (-oy * fx * 0.5).toFixed(2) + 'px)';
    });
  }());

  /* ── Public API ───────────────────────────────────────────────────────── */
  window.tttAmbient = {
    setTheme: function (lock) {
      window._tttThemeLock = lock || null;
      tickSky();
    },
    setMotion: function (enabled) {
      window._tttNoMotion = !enabled;
    },
    destroy: function () {
      rafRunning = false;
      clearInterval(skyInterval);
      layer.remove();
      styleEl.remove();
    }
  };

}());
