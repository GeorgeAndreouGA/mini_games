// Every sound and tune is synthesised with Web Audio (no audio files).
(function () {
  'use strict';

  var actx = null;
  var master = null;
  var musicGain = null;
  var MASTER_VOL = 0.4;
  var muted = false;
  var musicOn = true;
  try { muted = localStorage.getItem('porch:muted') === '1'; } catch (_) {}
  try { musicOn = localStorage.getItem('porch:music') !== '0'; } catch (_) {}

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
      musicGain.gain.value = 0.34;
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
    click: function () { tone(760, 0.05, 'square', 0.1); },
    pick: function () { tone(520, 0.07, 'triangle', 0.2); tone(780, 0.08, 'triangle', 0.16, 0.05); },
    open: function () { tone(440, 0.08, 'sine', 0.18, 0, 660); },
    step: function () { tone(300, 0.05, 'sine', 0.16, 0, 220); },
    no: function () { tone(170, 0.14, 'square', 0.1); tone(130, 0.16, 'square', 0.09, 0.08); },
    start: function () { tone(330, 0.09, 'triangle', 0.14, 0, 440); },
    water: function () { for (var i = 0; i < 8; i++) tone(700 + Math.random() * 900, 0.06, 'sine', 0.07, i * 0.07); },
    done: function () { run([659, 880], 0.08, 0.14, 'triangle', 0.18); },
    cash: function () { run([988, 1319], 0.06, 0.12, 'square', 0.08); },
    talk: function () { tone(360 + Math.random() * 120, 0.07, 'triangle', 0.14); tone(460 + Math.random() * 120, 0.07, 'triangle', 0.12, 0.07); },
    level: function () { run([523, 659, 784, 1047], 0.07, 0.18, 'triangle', 0.2); },
    quest: function () { run([587, 740, 880, 1175], 0.1, 0.22, 'triangle', 0.22); },
    party: function () { run([523, 659, 784, 659, 784, 1047, 784, 1047], 0.11, 0.2, 'square', 0.09); },
    win: function () { run([523, 659, 784, 1047, 988, 1047, 1319], 0.13, 0.26, 'triangle', 0.24); }
  };

  /* One gentle loop per place: title, Maple Court, Gull Harbor, Pine Hollow. */
  var THEMES = [
    { bpm: 92, roots: [131, 175, 147, 196], scale: [0, 4, 7, 9, 12, 16], lead: 'triangle' },
    { bpm: 112, roots: [147, 196, 220, 196], scale: [0, 2, 4, 7, 9, 12], lead: 'triangle' },
    { bpm: 104, roots: [175, 131, 147, 196], scale: [0, 4, 7, 11, 12, 14], lead: 'sine' },
    { bpm: 84, roots: [110, 87, 131, 98], scale: [0, 3, 7, 10, 12, 15], lead: 'sine' }
  ];
  var theme = 0;
  var timer = null;
  var next = 0;
  var beat = 0;
  var seed = 3;

  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }

  function schedule() {
    if (!actx) return;
    var th = THEMES[theme];
    var len = 60 / th.bpm / 2;
    if (next < actx.currentTime) next = actx.currentTime + 0.05;
    while (next < actx.currentTime + 0.3) {
      var bar = Math.floor(beat / 8) % th.roots.length;
      var root = th.roots[bar];
      var when = next - actx.currentTime;
      if (beat % 8 === 0) tone(root / 2, len * 7, 'sine', 0.3, when, 0, musicGain);
      if (beat % 4 === 2) {
        tone(root * 1.5, len * 1.6, 'triangle', 0.06, when, 0, musicGain);
        tone(root * 2, len * 1.6, 'triangle', 0.05, when, 0, musicGain);
      }
      if (rnd() < (beat % 2 ? 0.35 : 0.7)) {
        var semi = th.scale[Math.floor(rnd() * th.scale.length)];
        tone(root * 2 * Math.pow(2, semi / 12), len * 1.8, th.lead, 0.11, when, 0, musicGain);
      }
      next += len;
      beat++;
    }
  }

  function startMusic() {
    if (timer || muted || !musicOn || !init()) return;
    next = actx.currentTime + 0.05;
    beat = 0;
    timer = setInterval(schedule, 90);
    schedule();
  }

  function stopMusic() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  var armed = false;
  function onGesture() {
    if (armed || !init()) return;
    armed = true;
    startMusic();
  }
  window.addEventListener('pointerdown', onGesture, { passive: true });
  window.addEventListener('keydown', onGesture, { passive: true });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stopMusic();
    else if (armed) startMusic();
  });

  window.porchSound = {
    play: function (name) {
      if (muted || !armed || !sounds[name]) return;
      if (init()) sounds[name]();
    },
    setTheme: function (i) { theme = THEMES[i] ? i : 0; },
    setMute: function (m) {
      muted = !!m;
      if (master) master.gain.value = muted ? 0 : MASTER_VOL;
      if (muted) stopMusic();
      else if (armed) startMusic();
    },
    isMuted: function () { return muted; },
    startMusic: startMusic,
    stopMusic: stopMusic,
    setMusicEnabled: function (e) { musicOn = !!e; },
    isMusicEnabled: function () { return musicOn; }
  };
}());
