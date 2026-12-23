// The page behind the game: a winter sky that turns to night, with snow drifting down.
(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var touch = window.matchMedia('(hover: none)').matches;
  var DAY = [207, 232, 255];
  var NIGHT = [31, 36, 88];
  var motion = true;

  function paint() {
    var lock = window._coveThemeLock;
    var k = 0;
    if (lock) k = lock === 'night' ? 1 : 0;
    else {
      // The same 12 minute day as the village.
      var t = (Date.now() / 1000) % 720;
      k = t < 450 ? 0 : t < 510 ? (t - 450) / 60 : t < 660 ? 1 : 1 - (t - 660) / 60;
    }
    var mix = DAY.map(function (v, i) { return Math.round(v + (NIGHT[i] - v) * k); });
    document.documentElement.style.setProperty('--sky-now', 'rgb(' + mix.join(',') + ')');
  }
  paint();
  setInterval(paint, 1000);

  var layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden';
  document.body.prepend(layer);

  var style = document.createElement('style');
  style.textContent = [
    '.cove-flake { position:absolute; top:-12px; border-radius:50%; background:#fff; box-shadow:0 0 0 1px rgba(43,33,64,0.14); animation:cove-fall linear infinite; }',
    '@keyframes cove-fall { from { transform:translate3d(0,0,0); } 50% { transform:translate3d(24px,52vh,0); } to { transform:translate3d(-8px,104vh,0); } }'
  ].join('\n');
  document.head.appendChild(style);

  function flakes(on) {
    layer.textContent = '';
    if (!on || reduced) return;
    var count = touch ? 14 : 34;
    for (var i = 0; i < count; i++) {
      var f = document.createElement('i');
      var size = 4 + Math.random() * 7;
      var time = 11 + Math.random() * 14;
      f.className = 'cove-flake';
      f.style.cssText = 'left:' + (Math.random() * 100).toFixed(1) + '%;width:' + size.toFixed(1) + 'px;height:' + size.toFixed(1) +
        'px;animation-duration:' + time.toFixed(1) + 's;animation-delay:-' + (Math.random() * time).toFixed(1) + 's';
      layer.appendChild(f);
    }
  }
  flakes(motion && !window._coveNoMotion);

  window.coveAmbient = {
    setTheme: paint,
    setMotion: function (on) { motion = !!on; flakes(motion); }
  };
}());
