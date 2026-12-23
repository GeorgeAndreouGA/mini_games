// Every sound and tune is synthesised with Web Audio (no audio files). The tunes are our own.
(function () {
  'use strict';

  var actx = null;
  var master = null;
  var musicGain = null;
  var MASTER_VOL = 0.4;
  var muted = false;
  var musicOn = true;
  var armed = false;
  try { muted = localStorage.getItem('cove:muted') === '1'; } catch (_) {}
  try { musicOn = localStorage.getItem('cove:music') !== '0'; } catch (_) {}

  function init() {
    if (actx) {
      if (actx.state === 'suspended') actx.resume();
      return true;
    }
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      master = actx.createGain();
      master.gain.value = muted ? 0 : MASTER_VOL;
      master.connect(actx.destination);
      musicGain = actx.createGain();
      musicGain.gain.value = 0.32;
      musicGain.connect(master);
      return true;
    } catch (_) { return false; }
  }

  function tone(freq, dur, type, gain, when, to, dest) {
    var t = actx.currentTime + (when || 0);
    var osc = actx.createOscillator();
    var env = actx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env); env.connect(dest || master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  function run(notes, step, dur, type, gain) {
    for (var i = 0; i < notes.length; i++) tone(notes[i], dur, type, gain, i * step);
  }

  var sounds = {
    click: function () { tone(820, 0.05, 'triangle', 0.14); },
    pick: function () { tone(560, 0.07, 'triangle', 0.18); tone(840, 0.08, 'triangle', 0.14, 0.05); },
    throw: function () { tone(520, 0.14, 'sine', 0.16, 0, 240); },
    puff: function () { tone(180, 0.09, 'sine', 0.24, 0, 80); tone(1500, 0.04, 'triangle', 0.05, 0, 600); },
    talk: function () { tone(400 + Math.random() * 140, 0.06, 'triangle', 0.12); tone(520 + Math.random() * 140, 0.06, 'triangle', 0.1, 0.07); },
    hit: function () { tone(880, 0.1, 'square', 0.07); tone(1320, 0.12, 'triangle', 0.14, 0.04); },
    bell: function () { tone(1245, 0.5, 'sine', 0.2); tone(1866, 0.35, 'sine', 0.08, 0.01); },
    done: function () { run([698, 932], 0.08, 0.16, 'triangle', 0.18); },
    cash: function () { run([988, 1319], 0.06, 0.12, 'square', 0.07); },
    level: function () { run([587, 740, 880, 1175], 0.07, 0.2, 'triangle', 0.18); },
    start: function () { run([392, 494, 587], 0.07, 0.14, 'triangle', 0.16); },
    no: function () { tone(180, 0.12, 'square', 0.08); tone(140, 0.16, 'square', 0.07, 0.08); }
  };

  // The eight icicles of the chime game, low to high (a pentatonic run).
  var CHIMES = [523, 587, 659, 784, 880, 1047, 1175, 1319];

  /* One quiet loop per place, built from a chord walk and a bell melody. */
  var THEMES = {
    square: { bpm: 96, roots: [147, 110, 123, 98], scale: [0, 4, 7, 9, 12, 16], lead: 'triangle', busy: 0.55 },
    pond: { bpm: 88, roots: [165, 123, 147, 110], scale: [0, 2, 7, 9, 14, 16], lead: 'sine', busy: 0.5 },
    woods: { bpm: 76, roots: [110, 98, 87, 98], scale: [0, 3, 7, 10, 12, 15], lead: 'sine', busy: 0.35 },
    harbor: { bpm: 100, roots: [131, 175, 165, 196], scale: [0, 4, 5, 7, 11, 12], lead: 'triangle', busy: 0.5 },
    ridge: { bpm: 68, roots: [123, 92, 110, 82], scale: [0, 7, 11, 14, 18, 19], lead: 'sine', busy: 0.3 },
    shop: { bpm: 112, roots: [175, 147, 196, 131], scale: [0, 4, 7, 9, 12, 14], lead: 'triangle', busy: 0.6 },
    cafe: { bpm: 90, roots: [131, 110, 147, 98], scale: [0, 4, 7, 10, 14, 16], lead: 'triangle', busy: 0.45 },
    cabin: { bpm: 72, roots: [98, 131, 110, 87], scale: [0, 4, 7, 11, 12, 16], lead: 'sine', busy: 0.35 },
    game: { bpm: 128, roots: [147, 196, 165, 220], scale: [0, 2, 4, 7, 9, 12], lead: 'triangle', busy: 0.6 }
  };
  var theme = 'square';
  var timer = null;
  var next = 0;
  var beat = 0;
  var seed = 11;

  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }

  function schedule() {
    if (!actx) return;
    var th = THEMES[theme];
    var len = 60 / th.bpm / 2;
    if (next < actx.currentTime) next = actx.currentTime + 0.05;
    while (next < actx.currentTime + 0.3) {
      var root = th.roots[Math.floor(beat / 8) % th.roots.length];
      var when = next - actx.currentTime;
      if (beat % 8 === 0) tone(root, len * 7, 'sine', 0.24, when, 0, musicGain);
      if (beat % 4 === 2) {
        tone(root * 1.5, len * 1.6, 'triangle', 0.05, when, 0, musicGain);
        tone(root * 2, len * 1.6, 'triangle', 0.04, when, 0, musicGain);
      }
      // Sleigh-bell tick on the off beat.
      if (beat % 2 && theme !== 'ridge' && theme !== 'woods') tone(3900, 0.03, 'triangle', 0.012, when, 0, musicGain);
      if (rnd() < (beat % 2 ? th.busy * 0.5 : th.busy)) {
        var semi = th.scale[Math.floor(rnd() * th.scale.length)];
        tone(root * 4 * Math.pow(2, semi / 12), len * 2.2, th.lead, 0.07, when, 0, musicGain);
      }
      next += len;
      beat++;
    }
  }

  function play() {
    if (timer || muted || !musicOn || !armed || !init()) return;
    next = actx.currentTime + 0.05;
    beat = 0;
    timer = setInterval(schedule, 90);
    schedule();
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  function arm() {
    if (armed || !init()) return;
    armed = true;
    play();
  }
  window.addEventListener('pointerdown', arm, { passive: true });
  window.addEventListener('keydown', arm, { passive: true });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop();
    else play();
  });

  window.coveSound = {
    init: arm,
    play: function (name) {
      if (muted || !armed || !sounds[name]) return;
      if (init()) sounds[name]();
    },
    chime: function (i) {
      if (muted || !armed || !CHIMES[i] || !init()) return;
      tone(CHIMES[i], 0.7, 'sine', 0.26);
      tone(CHIMES[i] * 2.76, 0.25, 'sine', 0.05);
    },
    startMusic: function (name) {
      if (name && THEMES[name]) theme = name;
      play();
    },
    stopMusic: stop,
    setMute: function (m) {
      muted = !!m;
      if (master) master.gain.value = muted ? 0 : MASTER_VOL;
      if (muted) stop(); else play();
    },
    setMusicEnabled: function (on) {
      musicOn = !!on;
      if (musicOn) play(); else stop();
    }
  };
}());
