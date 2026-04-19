/* hub/js/ambient.js — Phase 5 ambient layer
   Day/night sky cycle, parallax halftone clouds, floating speech bubbles,
   city skyline silhouette, star field, mascot character with eye tracking.
   Skipped entirely on (hover:none) touch devices. */

(function () {
  'use strict';

  /* ── Touch bail-out ──────────────────────────────────────────────────── */
  if (window.matchMedia('(hover: none)').matches) return;

  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── Day/night cycle ─────────────────────────────────────────────────
     5 stages over ~120 s, cycling forever.
     Sky colours only; body data-hover overrides when card is hovered
     (higher specificity rule wins, ambient var is the fallback).        */
  var SKY_STAGES = [
    { label: 'day',   sky: '#d4eaf7', dot: 'rgba(0,0,0,0.10)' },   /* clear blue day */
    { label: 'dusk',  sky: '#f4c08a', dot: 'rgba(80,20,0,0.12)' },  /* amber dusk     */
    { label: 'night', sky: '#0d1b3e', dot: 'rgba(255,255,255,0.06)' }, /* deep night  */
    { label: 'dawn',  sky: '#8b4fa8', dot: 'rgba(255,200,255,0.10)' }, /* purple dawn */
    { label: 'day',   sky: '#d4eaf7', dot: 'rgba(0,0,0,0.10)' },   /* back to day    */
  ];
  var STAGE_DUR  = REDUCED ? 0 : 24000;  /* ms per stage */
  var cycleStart = Date.now();
  var totalCycle = STAGE_DUR * (SKY_STAGES.length - 1); /* 4 transitions */

  function hexToRGB(hex) {
    var r = parseInt(hex.slice(1,3), 16);
    var g = parseInt(hex.slice(3,5), 16);
    var b = parseInt(hex.slice(5,7), 16);
    return [r, g, b];
  }

  function lerp(a, b, t) { return a + (b - a) * t; }

  function lerpColor(hexA, hexB, t) {
    var ca = hexToRGB(hexA), cb = hexToRGB(hexB);
    var r = Math.round(lerp(ca[0], cb[0], t));
    var g = Math.round(lerp(ca[1], cb[1], t));
    var b = Math.round(lerp(ca[2], cb[2], t));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function tickSky() {
    if (REDUCED) {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      return;
    }
    /* Theme lock from settings panel */
    if (window._hubThemeLock === 'day') {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._hubThemeLock === 'night') {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[2].sky);
      if (starLayer) starLayer.style.opacity = '1';
      return;
    }
    var elapsed = (Date.now() - cycleStart) % totalCycle;
    var stageIdx = Math.floor(elapsed / STAGE_DUR);
    var t        = (elapsed % STAGE_DUR) / STAGE_DUR;
    var stA = SKY_STAGES[stageIdx];
    var stB = SKY_STAGES[stageIdx + 1];
    var sky = lerpColor(stA.sky, stB.sky, t);
    document.documentElement.style.setProperty('--sky-now', sky);
    /* also reveal stars at night */
    var night = (stageIdx === 1 && t > 0.5) || stageIdx === 2 || (stageIdx === 3 && t < 0.4);
    if (starLayer) starLayer.style.opacity = night ? '1' : '0';
  }
  setInterval(tickSky, 120);
  tickSky();

  /* ── Ambient layer (behind cards, above body bg) ─────────────────────── */
  var layer = document.createElement('div');
  layer.id = 'ambient-layer';
  layer.style.cssText = [
    'position:fixed', 'inset:0', 'pointer-events:none', 'z-index:0',
    'overflow:hidden'
  ].join(';');
  document.body.prepend(layer);

  /* ── Inject ambient CSS ────────────────────────────────────────────── */
  var styleEl = document.createElement('style');
  styleEl.textContent = [

    /* Cloud float animations */
    '@keyframes cloud-float-a {',
    '  0%   { transform: translateX(0)   translateY(0);   }',
    '  35%  { transform: translateX(18px) translateY(-8px); }',
    '  65%  { transform: translateX(-10px) translateY(6px); }',
    '  100% { transform: translateX(0)   translateY(0);   }',
    '}',
    '@keyframes cloud-float-b {',
    '  0%   { transform: translateX(0)   translateY(0);   }',
    '  40%  { transform: translateX(-22px) translateY(10px); }',
    '  70%  { transform: translateX(12px) translateY(-6px); }',
    '  100% { transform: translateX(0)   translateY(0);   }',
    '}',
    '@keyframes cloud-float-c {',
    '  0%   { transform: translateX(0)    translateY(0);   }',
    '  45%  { transform: translateX(14px) translateY(12px); }',
    '  80%  { transform: translateX(-8px) translateY(-4px); }',
    '  100% { transform: translateX(0)    translateY(0);   }',
    '}',

    /* Speech bubble bob */
    '@keyframes bubble-bob {',
    '  0%,100% { transform: translateY(0)    rotate(var(--br,0deg)); }',
    '  50%     { transform: translateY(-12px) rotate(var(--br,0deg)); }',
    '}',

    /* Star twinkle */
    '@keyframes star-twinkle {',
    '  0%,100% { opacity: var(--so,0.7); transform: scale(1);    }',
    '  50%     { opacity: 0.2;           transform: scale(0.55); }',
    '}',

    /* Mascot wave */
    '@keyframes mascot-wave {',
    '  0%,100% { transform: rotate(0deg)   translateY(0);    }',
    '  20%     { transform: rotate(-8deg)  translateY(-3px); }',
    '  50%     { transform: rotate(12deg)  translateY(-6px); }',
    '  75%     { transform: rotate(-5deg)  translateY(-2px); }',
    '}',

    /* Star layer fade */
    '#star-layer { transition: opacity 3s ease; opacity: 0; }',

    /* Mascot */
    '#mascot-wrap {',
    '  position: fixed;',
    '  bottom: 5.5rem;',
    '  right:  2rem;',
    '  z-index: 50;',
    '  pointer-events: none;',
    '  user-select: none;',
    '}',
    '#mascot-wrap svg { overflow: visible; }',

    '@media (max-width:560px) { #mascot-wrap { display:none; } }',

    '@media (prefers-reduced-motion:reduce) {',
    '  .ambient-cloud, .speech-bubble, .mascot-arm { animation: none !important; }',
    '}',

  ].join('\n');
  document.head.appendChild(styleEl);

  /* ── City skyline SVG ───────────────────────────────────────────────── */
  var skylineWrap = document.createElement('div');
  skylineWrap.style.cssText = [
    'position:absolute', 'bottom:0', 'left:0', 'right:0',
    'height:120px', 'pointer-events:none'
  ].join(';');
  skylineWrap.innerHTML = (function () {
    /* Simple silhouette: series of rectangles at varying heights */
    var W = 1200, H = 120;
    var cols = [
      /* [x, w, h, hasWindow] */
      [0,   60, 70,  true],
      [55,  30, 45,  false],
      [80,  50, 90,  true],
      [125, 25, 55,  false],
      [145, 70, 110, true],
      [210, 35, 60,  false],
      [240, 55, 80,  true],
      [290, 20, 40,  false],
      [305, 80, 100, true],
      [380, 40, 65,  false],
      [415, 60, 85,  true],
      [470, 25, 50,  false],
      [490, 75, 105, true],
      [560, 35, 70,  false],
      [590, 50, 80,  true],
      [635, 20, 42,  false],
      [650, 90, 95,  true],
      [735, 30, 55,  false],
      [760, 65, 88,  true],
      [820, 40, 62,  false],
      [855, 55, 75,  true],
      [905, 25, 48,  false],
      [925, 80, 98,  true],
      [1000,35, 60,  false],
      [1030,70, 82,  true],
      [1095,45, 58,  false],
      [1135,65, 92,  true],
    ];
    var rects = cols.map(function (c) {
      var x = c[0], w = c[1], h = c[2], hasWin = c[3];
      var y = H - h;
      var wins = '';
      if (hasWin && h > 55) {
        /* small yellow window dots */
        for (var wy = y + 10; wy < H - 8; wy += 16) {
          for (var wx = x + 8; wx < x + w - 6; wx += 14) {
            wins += '<rect x="' + wx + '" y="' + wy + '" width="5" height="6" fill="#ffe600" opacity="0.5"/>';
          }
        }
      }
      return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="#111"/>' + wins;
    }).join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMax slice" style="width:100%;height:100%;display:block">' + rects + '</svg>';
  }());
  layer.appendChild(skylineWrap);

  /* ── Stars ──────────────────────────────────────────────────────────── */
  var starLayer = document.createElement('div');
  starLayer.id = 'star-layer';
  starLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none';
  var starHTML = '';
  var STAR_COUNT = 22;
  for (var si = 0; si < STAR_COUNT; si++) {
    var sx = (Math.random() * 90 + 2).toFixed(1);
    var sy = (Math.random() * 55 + 2).toFixed(1);
    var sr = (Math.random() * 2.5 + 1).toFixed(1);
    var sd = (Math.random() * 3 + 1.5).toFixed(2);
    var sdelay = (Math.random() * sd).toFixed(2);
    var sop = (Math.random() * 0.4 + 0.5).toFixed(2);
    starHTML += '<div style="position:absolute;left:' + sx + '%;top:' + sy + '%;' +
      'width:' + sr * 2 + 'px;height:' + sr * 2 + 'px;border-radius:50%;' +
      'background:#fff;--so:' + sop + ';opacity:' + sop + ';' +
      (REDUCED ? '' : 'animation:star-twinkle ' + sd + 's ' + sdelay + 's ease-in-out infinite') +
      '"></div>';
  }
  starLayer.innerHTML = starHTML;
  layer.appendChild(starLayer);

  /* ── Halftone clouds (SVG) ──────────────────────────────────────────── */
  var CLOUD_DEFS = [
    { left: '5%',  top: '8%',  scale: 1.1, anim: 'cloud-float-a 18s ease-in-out infinite',          opacity: 0.55 },
    { left: '52%', top: '4%',  scale: 0.8, anim: 'cloud-float-b 23s 4s ease-in-out infinite',       opacity: 0.45 },
    { left: '78%', top: '11%', scale: 0.95,anim: 'cloud-float-c 20s 8s ease-in-out infinite',       opacity: 0.50 },
  ];

  /* Comic halftone cloud: overlapping circles with dot-fill SVG pattern */
  function makeCloudSVG(id) {
    var pid = 'cp' + id;
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="90" viewBox="0 0 200 90" overflow="visible">',
      '  <defs>',
      '    <pattern id="' + pid + '" x="0" y="0" width="8" height="8" patternUnits="userSpaceOnUse">',
      '      <circle cx="4" cy="4" r="2.2" fill="rgba(0,0,0,0.13)"/>',
      '    </pattern>',
      '    <clipPath id="cc' + id + '">',
      '      <ellipse cx="100" cy="55" rx="95" ry="32"/>',
      '      <circle  cx="55"  cy="42" r="28"/>',
      '      <circle  cx="90"  cy="30" r="34"/>',
      '      <circle  cx="135" cy="35" r="30"/>',
      '      <circle  cx="165" cy="48" r="22"/>',
      '    </clipPath>',
      '  </defs>',
      '  <g clip-path="url(#cc' + id + ')">',
      '    <rect x="-10" y="-10" width="220" height="110" fill="#fff"/>',
      '    <rect x="-10" y="-10" width="220" height="110" fill="url(#' + pid + ')"/>',
      '  </g>',
      '  <ellipse cx="100" cy="55" rx="95" ry="32" fill="none" stroke="#111" stroke-width="3"/>',
      '  <circle  cx="55"  cy="42" r="28" fill="none" stroke="#111" stroke-width="3"/>',
      '  <circle  cx="90"  cy="30" r="34" fill="none" stroke="#111" stroke-width="3"/>',
      '  <circle  cx="135" cy="35" r="30" fill="none" stroke="#111" stroke-width="3"/>',
      '  <circle  cx="165" cy="48" r="22" fill="none" stroke="#111" stroke-width="3"/>',
      '</svg>',
    ].join('');
  }

  var clouds = [];
  var cloudInners = []; /* inner div receives parallax shift so CSS animation on outer isn't overwritten */
  CLOUD_DEFS.forEach(function (def, i) {
    var wrap = document.createElement('div');
    wrap.className = 'ambient-cloud';
    wrap.dataset.idx = i;
    wrap.style.cssText = [
      'position:absolute',
      'left:' + def.left,
      'top:'  + def.top,
      'opacity:' + def.opacity,
      'pointer-events:none',
      REDUCED ? '' : 'animation:' + def.anim,
    ].join(';');
    var inner = document.createElement('div');
    inner.style.cssText = 'transform:scale(' + def.scale + ');transform-origin:center center;will-change:transform';
    inner.innerHTML = makeCloudSVG(i);
    wrap.appendChild(inner);
    layer.appendChild(wrap);
    clouds.push(wrap);
    cloudInners.push(inner);
  });

  /* ── Floating speech bubbles ─────────────────────────────────────────── */
  var BUBBLES = [
    { text: 'BAM!',    left: '14%', top: '20%', rotate: '-8deg',  delay: '0s',    dur: '5.5s'  },
    { text: 'POW!',    left: '62%', top: '16%', rotate: '6deg',   delay: '1.8s',  dur: '6.2s'  },
    { text: 'ZAP!',    left: '38%', top: '28%', rotate: '-4deg',  delay: '3.5s',  dur: '4.8s'  },
    { text: 'KA-POW!', left: '82%', top: '24%', rotate: '10deg',  delay: '0.9s',  dur: '7.0s'  },
  ];

  BUBBLES.forEach(function (b) {
    var el = document.createElement('div');
    el.className = 'speech-bubble';
    el.style.cssText = [
      'position:absolute',
      'left:' + b.left,
      'top:' + b.top,
      '--br:' + b.rotate,
      'transform:rotate(' + b.rotate + ')',
      'font-family:"Bangers","Inter",cursive',
      'font-size:1.3rem',
      'letter-spacing:0.06em',
      'background:#ffe600',
      'color:#111',
      'border:3px solid #111',
      'border-radius:1rem',
      'padding:0.25rem 0.75rem',
      'box-shadow:3px 3px 0 #111',
      'white-space:nowrap',
      'pointer-events:none',
      'opacity:0.82',
      REDUCED ? '' : 'animation:bubble-bob ' + b.dur + ' ' + b.delay + ' ease-in-out infinite',
    ].join(';');
    el.textContent = b.text;
    layer.appendChild(el);
  });

  /* ── Mascot ──────────────────────────────────────────────────────────── */
  /* A small joystick-headed robot SVG. Eye pupils (#mascot-pl, #mascot-pr)
     are tracked to the cursor via RAF. Arm waves on load. */
  var mascotWrap = document.createElement('div');
  mascotWrap.id = 'mascot-wrap';
  mascotWrap.setAttribute('aria-hidden', 'true');
  mascotWrap.innerHTML = [
    '<svg id="mascot-svg" xmlns="http://www.w3.org/2000/svg"',
    '     width="90" height="130" viewBox="0 0 90 130">',

    /* body */
    '  <rect x="20" y="60" width="50" height="55" rx="8" fill="#ffd700" stroke="#111" stroke-width="3"/>',

    /* chest panel */
    '  <rect x="29" y="72" width="32" height="20" rx="3" fill="#111"/>',
    '  <circle cx="37" cy="82" r="4" fill="#22d3ee"/>',
    '  <circle cx="53" cy="82" r="4" fill="#e8103a"/>',

    /* legs */
    '  <rect x="27" y="112" width="14" height="14" rx="3" fill="#ffd700" stroke="#111" stroke-width="2.5"/>',
    '  <rect x="49" y="112" width="14" height="14" rx="3" fill="#ffd700" stroke="#111" stroke-width="2.5"/>',

    /* left arm (waving) */
    '  <g class="mascot-arm" style="transform-origin:20px 70px;',
    (REDUCED ? '' : 'animation:mascot-wave 1.6s 0.3s ease-in-out 4;') + '">',
    '    <rect x="5" y="65" width="16" height="10" rx="4" fill="#ffd700" stroke="#111" stroke-width="2.5"/>',
    '    <rect x="0" y="72" width="10" height="10" rx="3" fill="#ffd700" stroke="#111" stroke-width="2"/>',
    '  </g>',

    /* right arm */
    '  <rect x="69" y="65" width="16" height="10" rx="4" fill="#ffd700" stroke="#111" stroke-width="2.5"/>',
    '  <rect x="75" y="72" width="10" height="10" rx="3" fill="#ffd700" stroke="#111" stroke-width="2"/>',

    /* neck */
    '  <rect x="38" y="50" width="14" height="12" rx="3" fill="#ffd700" stroke="#111" stroke-width="2.5"/>',

    /* head */
    '  <rect x="14" y="14" width="62" height="40" rx="10" fill="#ffd700" stroke="#111" stroke-width="3"/>',

    /* eye whites */
    '  <ellipse cx="33" cy="34" rx="10" ry="10" fill="#fff" stroke="#111" stroke-width="2.5"/>',
    '  <ellipse cx="57" cy="34" rx="10" ry="10" fill="#fff" stroke="#111" stroke-width="2.5"/>',

    /* pupils (tracked) */
    '  <circle id="mascot-pl" cx="33" cy="34" r="5" fill="#111"/>',
    '  <circle id="mascot-pr" cx="57" cy="34" r="5" fill="#111"/>',

    /* antenna */
    '  <line x1="45" y1="14" x2="45" y2="4" stroke="#111" stroke-width="2.5"/>',
    '  <circle cx="45" cy="3" r="4" fill="#e8103a" stroke="#111" stroke-width="2"/>',

    /* joystick on head */
    '  <rect x="30" y="8"  width="30" height="8" rx="3" fill="#ffd700" stroke="#111" stroke-width="2"/>',

    /* mouth */
    '  <path d="M30 46 Q45 52 60 46" fill="none" stroke="#111" stroke-width="2.5" stroke-linecap="round"/>',

    '</svg>',
  ].join('\n');
  document.body.appendChild(mascotWrap);

  /* Eye tracking */
  var mascotPL = document.getElementById('mascot-pl');
  var mascotPR = document.getElementById('mascot-pr');

  function trackEyes(mx, my) {
    if (!mascotPL || !mascotPR) return;
    var svgEl = document.getElementById('mascot-svg');
    if (!svgEl) return;
    var rect = svgEl.getBoundingClientRect();
    var cx   = rect.left + rect.width  * 0.5;
    var cy   = rect.top  + rect.height * 0.5;
    var dx   = mx - cx;
    var dy   = my - cy;
    var dist = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx   = dx / dist;
    var ny   = dy / dist;
    /* max 4px pupil travel inside the 10-radius eye circle */
    var MAX = 4;
    mascotPL.setAttribute('cx', 33 + nx * MAX);
    mascotPL.setAttribute('cy', 34 + ny * MAX);
    mascotPR.setAttribute('cx', 57 + nx * MAX);
    mascotPR.setAttribute('cy', 34 + ny * MAX);
  }

  /* ── Parallax RAF loop ───────────────────────────────────────────────── */
  var mouseX = window.innerWidth  * 0.5;
  var mouseY = window.innerHeight * 0.5;

  document.addEventListener('mousemove', function (e) {
    mouseX = e.clientX;
    mouseY = e.clientY;
  }, { passive: true });

  var PARALLAX_FACTORS = [0.012, 0.020, 0.008]; /* cloud 0/1/2 shift factors */
  var BASE_LEFT = []; /* store initial left% as numbers */
  CLOUD_DEFS.forEach(function (def) {
    BASE_LEFT.push(parseFloat(def.left));
  });

  var rafRunning = true;
  (function raf() {
    if (!rafRunning) return;
    requestAnimationFrame(raf);

    if (!REDUCED && !window._hubNoMotion) {
      var hw = window.innerWidth  * 0.5;
      var hh = window.innerHeight * 0.5;
      var ox = mouseX - hw;
      var oy = mouseY - hh;

      cloudInners.forEach(function (inner, i) {
        var fx = PARALLAX_FACTORS[i];
        var dx = -(ox * fx);
        var dy = -(oy * fx * 0.5);
        inner.style.transform = 'scale(' + CLOUD_DEFS[i].scale + ') translate(' + dx + 'px,' + dy + 'px)';
      });
    }

    trackEyes(mouseX, mouseY);
  }());

  /* ── Public API (used by settings.js) ───────────────────────────────── */
  window.ambientLayer = {
    destroy: function () {
      rafRunning = false;
      layer.remove();
      mascotWrap.remove();
      styleEl.remove();
    },
    setTheme: function (lock) {
      /* lock: 'day' | 'night' | null (auto) */
      window._hubThemeLock = lock || null;
      tickSky();
    },
    setMotion: function (enabled) {
      window._hubNoMotion = !enabled;
    }
  };

}());
