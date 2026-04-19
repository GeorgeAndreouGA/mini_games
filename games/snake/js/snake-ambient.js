/* snake-ambient.js — Phase 7 ambient layer
   Day/night sky cycle, stars, jungle decorations, reactive speech bubble,
   parallax. Self-contained IIFE. Skipped on touch-only devices. */

(function () {
  'use strict';

  /* ── Touch bail-out ───────────────────────────────────────────────────── */
  if (window.matchMedia('(hover: none)').matches) return;

  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── Day/night sky cycle ──────────────────────────────────────────────
     5 stages, ~24 s each, cycling forever.
     Drives --sky-now on :root which body background-color reads.          */
  var SKY_STAGES = [
    { label: 'day',   sky: '#d4eaf7' },
    { label: 'dusk',  sky: '#f4c08a' },
    { label: 'night', sky: '#0d1b3e' },
    { label: 'dawn',  sky: '#8b4fa8' },
    { label: 'day',   sky: '#d4eaf7' },
  ];
  var STAGE_DUR  = 24000; /* ms per stage */
  var cycleStart = Date.now();
  var totalCycle = STAGE_DUR * (SKY_STAGES.length - 1); /* 4 transitions */

  function hexToRGB(hex) {
    return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerpColor(hexA, hexB, t) {
    var a = hexToRGB(hexA), b = hexToRGB(hexB);
    return 'rgb(' + Math.round(lerp(a[0], b[0], t)) + ',' + Math.round(lerp(a[1], b[1], t)) + ',' + Math.round(lerp(a[2], b[2], t)) + ')';
  }

  var starLayer = null;

  function tickSky() {
    /* Theme lock takes priority — user explicitly chose day/night */
    if (window._snakeThemeLock === 'day') {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    if (window._snakeThemeLock === 'night') {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[2].sky);
      if (starLayer) starLayer.style.opacity = '1';
      return;
    }
    /* Reduced motion (auto theme only): freeze on day */
    var noMotion = REDUCED || !!window._snakeNoMotion;
    if (noMotion) {
      document.documentElement.style.setProperty('--sky-now', SKY_STAGES[0].sky);
      if (starLayer) starLayer.style.opacity = '0';
      return;
    }
    var elapsed  = (Date.now() - cycleStart) % totalCycle;
    var stageIdx = Math.floor(elapsed / STAGE_DUR);
    var t        = (elapsed % STAGE_DUR) / STAGE_DUR;
    var sky      = lerpColor(SKY_STAGES[stageIdx].sky, SKY_STAGES[stageIdx + 1].sky, t);
    document.documentElement.style.setProperty('--sky-now', sky);
    var night = (stageIdx === 1 && t > 0.5) || stageIdx === 2 || (stageIdx === 3 && t < 0.4);
    if (starLayer) starLayer.style.opacity = night ? '1' : '0';
  }
  var skyInterval = setInterval(tickSky, 120);
  tickSky();

  /* ── Stars ────────────────────────────────────────────────────────────── */
  starLayer = document.createElement('div');
  starLayer.id = 'snake-star-layer';
  starLayer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:0;transition:opacity 3s ease;opacity:0';
  var starHTML = '';
  for (var si = 0; si < 20; si++) {
    var sx     = (Math.random() * 92 + 2).toFixed(1);
    var sy     = (Math.random() * 50 + 2).toFixed(1);
    var sr     = (Math.random() * 2 + 1).toFixed(1);
    var sd     = (Math.random() * 3 + 1.5).toFixed(2);
    var sdelay = (Math.random() * parseFloat(sd)).toFixed(2);
    var sop    = (Math.random() * 0.4 + 0.5).toFixed(2);
    starHTML += '<div style="position:absolute;left:' + sx + '%;top:' + sy + '%;'
      + 'width:' + (sr * 2) + 'px;height:' + (sr * 2) + 'px;border-radius:50%;'
      + 'background:#fff;--so:' + sop + ';opacity:' + sop + ';'
      + (REDUCED ? '' : 'animation:snake-star-twinkle ' + sd + 's ' + sdelay + 's ease-in-out infinite')
      + '"></div>';
  }
  starLayer.innerHTML = starHTML;
  document.body.appendChild(starLayer);

  /* ── Fixed deco layer (behind everything, above body bg) ─────────────── */
  var decoLayer = document.createElement('div');
  decoLayer.className = 'snake-ambient-layer';
  document.body.appendChild(decoLayer);

  /* ── SVG helpers ─────────────────────────────────────────────────────── */
  function makeVineSVG(side) {
    var w = 70, h = 160;
    var pathD, leafData;
    if (side === 'left') {
      pathD = 'M8,0 C30,45 0,85 22,120 C42,148 18,155 28,162';
      leafData = [
        { cx: 24, cy: 50, rx: 17, ry: 8, rot: -35 },
        { cx: 14, cy: 97, rx: 17, ry: 8, rot:  20 },
        { cx: 26, cy: 138, rx: 15, ry: 7, rot: -18 },
      ];
    } else {
      pathD = 'M' + (w - 8) + ',0 C' + (w - 30) + ',45 ' + (w) + ',85 ' + (w - 22) + ',120 C' + (w - 42) + ',148 ' + (w - 18) + ',155 ' + (w - 28) + ',162';
      leafData = [
        { cx: w - 24, cy: 50,  rx: 17, ry: 8, rot: 35  },
        { cx: w - 14, cy: 97,  rx: 17, ry: 8, rot: -20 },
        { cx: w - 26, cy: 138, rx: 15, ry: 7, rot: 18  },
      ];
    }
    var leaves = leafData.map(function (l) {
      return '<ellipse cx="' + l.cx + '" cy="' + l.cy + '" rx="' + l.rx + '" ry="' + l.ry
        + '" fill="#78d64b" stroke="#111" stroke-width="2"'
        + ' transform="rotate(' + l.rot + ' ' + l.cx + ' ' + l.cy + ')"/>';
    }).join('');
    var delay  = side === 'left' ? '0s' : '1.5s';
    var animSt = REDUCED ? '' : 'animation:snake-vine-sway 4s ' + delay + ' ease-in-out infinite;transform-origin:top center';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h
      + '" viewBox="0 0 ' + w + ' ' + h + '" style="' + animSt + ';overflow:visible;display:block">'
      + '<path d="' + pathD + '" fill="none" stroke="#111"    stroke-width="7" stroke-linecap="round"/>'
      + '<path d="' + pathD + '" fill="none" stroke="#15803d" stroke-width="5" stroke-linecap="round"/>'
      + '<path d="' + pathD + '" fill="none" stroke="#78d64b" stroke-width="2" stroke-linecap="round" stroke-dasharray="8 14"/>'
      + leaves
      + '</svg>';
  }

  function makeTailSVG(flip) {
    var delay  = flip ? '0.9s' : '0s';
    var animSt = REDUCED ? '' : 'animation:snake-tail-sway 3s ' + delay + ' ease-in-out infinite';
    var flipSt = flip ? 'transform:scaleX(-1);transform-origin:center center;' : '';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="55" height="95"'
      + ' viewBox="0 0 55 95" style="' + flipSt + animSt + ';overflow:visible;display:block">'
      /* outline (drawn behind) */
      + '<path d="M55,48 C40,10 5,22 12,48 C19,72 50,74 44,90" fill="none" stroke="#111" stroke-width="22" stroke-linecap="round"/>'
      /* body fill */
      + '<path d="M55,48 C40,10 5,22 12,48 C19,72 50,74 44,90" fill="none" stroke="#78d64b" stroke-width="18" stroke-linecap="round"/>'
      /* highlight stripe */
      + '<path d="M55,48 C40,10 5,22 12,48 C19,72 50,74 44,90" fill="none" stroke="#a0dd70" stroke-width="6" stroke-linecap="round" stroke-dasharray="1 22" stroke-dashoffset="5"/>'
      /* scale marks */
      + '<path d="M36,18 Q41,14 46,18" fill="none" stroke="#15803d" stroke-width="2" stroke-linecap="round"/>'
      + '<path d="M18,42 Q23,38 28,42" fill="none" stroke="#15803d" stroke-width="2" stroke-linecap="round"/>'
      + '<path d="M30,66 Q35,62 40,66" fill="none" stroke="#15803d" stroke-width="2" stroke-linecap="round"/>'
      /* tip */
      + '<ellipse cx="44" cy="92" rx="5" ry="3.5" fill="#a0dd70" stroke="#111" stroke-width="2"/>'
      + '</svg>';
  }

  function makeGrassSVG() {
    var blades = '';
    var positions = [8, 30, 52, 75, 100, 122, 145, 168, 190];
    positions.forEach(function (bx, i) {
      var h = 18 + (i % 3) * 8;
      var lean = (i % 2 === 0) ? -6 : 6;
      blades += '<path d="M' + bx + ',42 Q' + (bx + lean) + ',' + (42 - h) + ' ' + (bx + lean / 2) + ',' + (42 - h - 6) + '"'
        + ' fill="none" stroke="#111" stroke-width="4" stroke-linecap="round"/>';
      blades += '<path d="M' + bx + ',42 Q' + (bx + lean) + ',' + (42 - h) + ' ' + (bx + lean / 2) + ',' + (42 - h - 6) + '"'
        + ' fill="none" stroke="' + (i % 2 === 0 ? '#78d64b' : '#15803d') + '" stroke-width="3" stroke-linecap="round"/>';
    });
    return '<svg xmlns="http://www.w3.org/2000/svg" width="210" height="48" viewBox="0 0 210 48" style="display:block">'
      + blades + '</svg>';
  }

  /* ── Create decoration elements ──────────────────────────────────────── */
  var vineLeft  = document.createElement('div');
  var vineRight = document.createElement('div');
  var tailLeft  = document.createElement('div');
  var tailRight = document.createElement('div');
  var grassBot  = document.createElement('div');

  var baseCSS = 'position:fixed;pointer-events:none;z-index:1;will-change:transform';
  vineLeft.className  = 'snake-vine';   vineLeft.style.cssText  = baseCSS;
  vineRight.className = 'snake-vine';   vineRight.style.cssText = baseCSS;
  tailLeft.className  = 'snake-peek-tail'; tailLeft.style.cssText  = baseCSS;
  tailRight.className = 'snake-peek-tail'; tailRight.style.cssText = baseCSS;
  grassBot.style.cssText = 'position:fixed;pointer-events:none;z-index:1';

  vineLeft.innerHTML  = makeVineSVG('left');
  vineRight.innerHTML = makeVineSVG('right');
  tailLeft.innerHTML  = makeTailSVG(false);
  tailRight.innerHTML = makeTailSVG(true);
  grassBot.innerHTML  = makeGrassSVG();

  decoLayer.appendChild(vineLeft);
  decoLayer.appendChild(vineRight);
  decoLayer.appendChild(tailLeft);
  decoLayer.appendChild(tailRight);
  decoLayer.appendChild(grassBot);

  /* ── Position decorations relative to canvas-wrapper ─────────────────── */
  function positionDecos() {
    var cw = document.querySelector('.canvas-wrapper');
    if (!cw) return;
    var r = cw.getBoundingClientRect();

    /* Vines hang from the top corners */
    vineLeft.style.left  = (r.left  - 38) + 'px';
    vineLeft.style.top   = r.top + 'px';
    vineRight.style.left = (r.right - 32) + 'px';
    vineRight.style.top  = r.top + 'px';

    /* Tails peek from mid-height left/right edges */
    var midY = r.top + r.height * 0.45 - 47;
    tailLeft.style.left  = (r.left  - 28) + 'px';
    tailLeft.style.top   = midY + 'px';
    tailRight.style.left = (r.right - 27) + 'px';
    tailRight.style.top  = midY + 'px';

    /* Grass tufts along the bottom edge */
    grassBot.style.left = (r.left + r.width / 2 - 105) + 'px';
    grassBot.style.top  = (r.bottom - 18) + 'px';
  }

  positionDecos();
  window.addEventListener('resize', positionDecos, { passive: true });
  if (window.ResizeObserver) {
    new ResizeObserver(positionDecos).observe(document.querySelector('.canvas-wrapper') || document.body);
  }

  /* ── Reactive speech bubble ──────────────────────────────────────────── */
  var speechBubble = document.createElement('div');
  speechBubble.className = 'snake-speech-bubble';
  speechBubble.setAttribute('aria-hidden', 'true');
  document.body.appendChild(speechBubble);

  var bubbleTimer = null;

  function showBubble(text, bg, color) {
    if (REDUCED || window._snakeNoMotion) return;
    clearTimeout(bubbleTimer);
    speechBubble.textContent = text;
    speechBubble.style.background = bg  || '#ffe600';
    speechBubble.style.color      = color || '#111111';
    /* Re-trigger CSS animation */
    speechBubble.style.animation = 'none';
    void speechBubble.offsetWidth; /* force reflow */
    speechBubble.style.animation = '';
    speechBubble.style.display   = 'block';
    speechBubble.style.opacity   = '1';
    positionBubble();
    bubbleTimer = setTimeout(function () {
      speechBubble.style.opacity = '0';
      setTimeout(function () { speechBubble.style.display = 'none'; }, 250);
    }, 1200);
  }

  function positionBubble() {
    var cw = document.querySelector('.canvas-wrapper');
    if (!cw) return;
    var r  = cw.getBoundingClientRect();
    var bw = speechBubble.offsetWidth || 110;
    speechBubble.style.left = (r.left + r.width / 2 - bw / 2) + 'px';
    speechBubble.style.top  = Math.max(8, r.top - 62) + 'px';
  }

  /* ── MutationObservers ───────────────────────────────────────────────── */
  var scoreEl   = document.getElementById('score');
  var lastScore = 0;
  if (scoreEl) {
    new MutationObserver(function () {
      var s = parseInt(scoreEl.textContent, 10) || 0;
      if (s > lastScore) showBubble(Math.random() < 0.5 ? 'CHOMP!' : 'NOM!', '#ffe600', '#111111');
      lastScore = s;
    }).observe(scoreEl, { childList: true, characterData: true, subtree: true });
  }

  var comboLabel = document.getElementById('combo-label');
  if (comboLabel) {
    new MutationObserver(function () {
      var m = (comboLabel.textContent || '').match(/x(\d+)/);
      if (m && parseInt(m[1], 10) >= 3) {
        showBubble(Math.random() < 0.5 ? 'NICE!' : 'COMBO!', '#ffe600', '#111111');
      }
    }).observe(comboLabel, { childList: true, characterData: true, subtree: true });
  }

  var overlayGameover = document.getElementById('overlay-gameover');
  if (overlayGameover) {
    new MutationObserver(function () {
      if (!overlayGameover.classList.contains('hidden')) {
        showBubble(Math.random() < 0.5 ? 'OUCH!' : 'SPLAT!', '#e8103a', '#ffffff');
      }
    }).observe(overlayGameover, { attributes: true, attributeFilter: ['class'] });
  }

  /* ── Parallax RAF loop ───────────────────────────────────────────────── */
  var mouseX = window.innerWidth  * 0.5;
  var mouseY = window.innerHeight * 0.5;

  document.addEventListener('mousemove', function (e) {
    mouseX = e.clientX;
    mouseY = e.clientY;
  }, { passive: true });

  var parallaxEls     = [vineLeft, vineRight, tailLeft, tailRight];
  var PARALLAX_FACTORS = [0.010, 0.010, 0.007, 0.007];
  var rafRunning = true;

  (function raf() {
    if (!rafRunning) return;
    requestAnimationFrame(raf);
    if (!REDUCED && !window._snakeNoMotion) {
      var hw = window.innerWidth  * 0.5;
      var hh = window.innerHeight * 0.5;
      var ox = mouseX - hw;
      var oy = mouseY - hh;
      parallaxEls.forEach(function (el, i) {
        var f  = PARALLAX_FACTORS[i];
        var tx = (-ox * f).toFixed(2);
        var ty = (-oy * f * 0.5).toFixed(2);
        el.style.transform = 'translate(' + tx + 'px,' + ty + 'px)';
      });
    }
  }());

  /* ── Public API ──────────────────────────────────────────────────────── */
  window.snakeAmbient = {
    destroy: function () {
      rafRunning = false;
      clearInterval(skyInterval);
      decoLayer.remove();
      starLayer.remove();
      speechBubble.remove();
      document.documentElement.style.removeProperty('--sky-now');
    },
    setTheme: function (lock) {
      window._snakeThemeLock = lock || null;
      cycleStart = Date.now(); /* restart cycle from current stage */
      tickSky();
    },
    setMotion: function (enabled) {
      window._snakeNoMotion = !enabled;
      REDUCED = !enabled;
      tickSky();
    },
  };

}());
