(function () {
  'use strict';

  var actx = null;
  var masterGain = null;
  var MASTER_VOL = 0.4;

  var _muted = false;
  try { _muted = localStorage.getItem('duel:muted') === '1'; } catch (_) {}

  function initAudio() {
    if (actx) {
      if (actx.state === 'suspended') actx.resume();
      return true;
    }
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = actx.createGain();
      masterGain.gain.value = _muted ? 0 : MASTER_VOL;
      masterGain.connect(actx.destination);
      return true;
    } catch (_) { return false; }
  }

  function beep(freq, dur, type, gain, delay) {
    if (!actx) return;
    delay = delay || 0;
    var t = actx.currentTime + delay;
    var osc = actx.createOscillator();
    var env = actx.createGain();
    osc.type = type || 'square';
    osc.frequency.value = freq;
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env); env.connect(masterGain);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  function sweep(f0, f1, dur, type, gain, delay) {
    if (!actx) return;
    delay = delay || 0;
    var t = actx.currentTime + delay;
    var osc = actx.createOscillator();
    var env = actx.createGain();
    osc.type = type || 'sawtooth';
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env); env.connect(masterGain);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  // a short burst of filtered noise (splashes, thuds)
  var noiseBuf = null;
  function noise(dur, gain, f0, f1, delay) {
    if (!actx) return;
    if (!noiseBuf) {
      noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    delay = delay || 0;
    var t = actx.currentTime + delay;
    var src = actx.createBufferSource();
    src.buffer = noiseBuf;
    var filt = actx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(f0, t);
    filt.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var env = actx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt); filt.connect(env); env.connect(masterGain);
    src.start(t); src.stop(t + dur + 0.02);
  }

  // Player 1 sounds a little lower than player 2, so you can tell who pressed.
  function pitch(p) { return p === 2 ? 1.26 : 1; }

  var sounds = {
    click: function () { beep(820, 0.05, 'square', 0.18); },
    whoosh: function () { sweep(300, 1200, 0.22, 'triangle', 0.14); },
    count: function (n) {
      beep(n === 1 ? 700 : 520, 0.14, 'square', 0.2);
    },
    go: function () {
      beep(880, 0.1, 'square', 0.22);
      beep(1320, 0.28, 'square', 0.24, 0.08);
    },
    point: function (p) {
      var k = pitch(p);
      beep(523 * k, 0.1, 'triangle', 0.24);
      beep(659 * k, 0.1, 'triangle', 0.24, 0.09);
      beep(784 * k, 0.22, 'triangle', 0.26, 0.18);
    },
    draw: function () {
      sweep(420, 180, 0.4, 'triangle', 0.22);
    },
    win: function () {
      var notes = [523, 659, 784, 1047, 784, 1047, 1319];
      for (var i = 0; i < notes.length; i++) beep(notes[i], 0.16, 'triangle', 0.26, i * 0.11);
      beep(1568, 0.5, 'square', 0.12, 0.8);
    },
    pull: function (p) {
      beep(150 * pitch(p), 0.06, 'square', 0.14);
      noise(0.05, 0.1, 900, 400);
    },
    buzz: function () {
      sweep(190, 90, 0.5, 'sawtooth', 0.28);
    },
    bell: function () {
      beep(1175, 0.5, 'sine', 0.28);
      beep(1760, 0.45, 'sine', 0.16);
      beep(2349, 0.3, 'triangle', 0.1);
    },
    squirt: function () {
      noise(0.45, 0.32, 3200, 900);
      sweep(700, 1400, 0.18, 'sine', 0.14);
    },
    splash: function () {
      noise(0.5, 0.34, 1800, 260);
      sweep(380, 90, 0.35, 'sine', 0.18);
    },
    nope: function () { beep(160, 0.08, 'square', 0.12); },
    dash: function (p) {
      sweep(220 * pitch(p), 880 * pitch(p), 0.16, 'triangle', 0.24);
      noise(0.14, 0.16, 2400, 800);
    },
    bump: function (power) {
      var k = 0.5 + (power || 0.5);
      beep(120, 0.14, 'sine', 0.34 * k);
      beep(280, 0.08, 'square', 0.14 * k);
      noise(0.1, 0.2 * k, 1800, 500);
    },
    tick: function () {
      beep(1500, 0.05, 'square', 0.18);
      beep(900, 0.18, 'sine', 0.16, 0.06);
    },
    lock: function (p) {
      beep(440 * pitch(p), 0.07, 'square', 0.22);
      beep(660 * pitch(p), 0.12, 'square', 0.22, 0.07);
    },
    drum: function () {
      for (var i = 0; i < 6; i++) beep(110 + i * 8, 0.07, 'triangle', 0.22, i * 0.06);
    },
    reveal: function (p) {
      beep(392 * pitch(p), 0.12, 'triangle', 0.26);
      beep(587 * pitch(p), 0.22, 'triangle', 0.26, 0.1);
    },
    jump: function (p) {
      sweep(260 * pitch(p), 620 * pitch(p), 0.16, 'triangle', 0.22);
    },
    land: function () {
      beep(150, 0.06, 'sine', 0.18);
    },
    clear: function (streak) {
      beep(660 * Math.pow(1.0595, Math.min(streak || 1, 8) * 2), 0.08, 'sine', 0.16);
    },
    thud: function () {
      beep(90, 0.22, 'sine', 0.36);
      noise(0.16, 0.22, 700, 200);
    }
  };

  /* ---- party music: a bouncy four-chord loop ---- */
  var musicGain = null;
  var musicPlaying = false;
  var musicTimer = null;
  var MUSIC_VOL = 0.34;
  var BPM = 124;
  var BEAT = 60 / BPM;
  var nextBeat = 0;
  var beatIdx = 0;

  var _musicEnabled = true;
  try { _musicEnabled = localStorage.getItem('duel:music') !== '0'; } catch (_) {}

  // C  Am  F  G
  var CHORDS = [
    { bass: 65.4, notes: [262, 330, 392] },
    { bass: 55.0, notes: [220, 262, 330] },
    { bass: 87.3, notes: [262, 349, 440] },
    { bass: 98.0, notes: [247, 294, 392] }
  ];
  var MELODY = [
    [523, 0, 659, 0, 784, 659, 523, 0],
    [440, 0, 523, 0, 659, 523, 440, 0],
    [523, 0, 698, 0, 880, 698, 523, 0],
    [494, 0, 587, 0, 784, 587, 494, 392]
  ];

  function musicNote(freq, dur, type, gain, t) {
    if (!actx) return;
    var osc = actx.createOscillator();
    var env = actx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env); env.connect(musicGain);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  function scheduleBeat() {
    if (!musicPlaying || !actx) return;
    while (nextBeat < actx.currentTime + 0.25) {
      var bar = Math.floor(beatIdx / 4) % 4;
      var beat = beatIdx % 4;
      var ch = CHORDS[bar];
      // bouncy bass on every beat, octave jump on the off-beat
      musicNote(ch.bass, BEAT * 0.45, 'triangle', 0.16, nextBeat);
      musicNote(ch.bass * 2, BEAT * 0.25, 'triangle', 0.08, nextBeat + BEAT * 0.5);
      // offbeat chord stabs
      var stab = nextBeat + BEAT * 0.5;
      ch.notes.forEach(function (f) { musicNote(f, BEAT * 0.22, 'square', 0.025, stab); });
      // melody, two notes per beat
      for (var h = 0; h < 2; h++) {
        var f = MELODY[bar][beat * 2 + h];
        if (f) musicNote(f, BEAT * 0.4, 'square', 0.04, nextBeat + h * BEAT * 0.5);
      }
      // soft kick + hat
      if (beat % 2 === 0) musicNote(70, 0.12, 'sine', 0.16, nextBeat);
      noise(0.03, 0.025, 6000, 6000, (nextBeat - actx.currentTime) + BEAT * 0.5);
      nextBeat += BEAT;
      beatIdx++;
    }
    musicTimer = setTimeout(scheduleBeat, 60);
  }

  function startMusic() {
    if (musicPlaying || _muted || !_musicEnabled) return;
    if (!initAudio()) return;
    if (!musicGain) {
      musicGain = actx.createGain();
      musicGain.gain.value = 0;
      musicGain.connect(masterGain);
    }
    musicGain.gain.cancelScheduledValues(actx.currentTime);
    musicGain.gain.setTargetAtTime(MUSIC_VOL, actx.currentTime, 0.08);
    musicPlaying = true;
    beatIdx = 0;
    nextBeat = actx.currentTime + 0.05;
    scheduleBeat();
  }

  function stopMusic() {
    musicPlaying = false;
    if (musicTimer) { clearTimeout(musicTimer); musicTimer = null; }
    if (musicGain && actx) {
      musicGain.gain.cancelScheduledValues(actx.currentTime);
      musicGain.gain.setTargetAtTime(0, actx.currentTime, 0.03);
    }
  }

  var gestureInit = false;
  function onGesture() {
    if (gestureInit) return;
    if (initAudio()) {
      gestureInit = true;
      if (_musicEnabled) startMusic();
    }
  }

  window.addEventListener('pointerdown', onGesture, { passive: true });
  window.addEventListener('keydown', onGesture, { passive: true });

  window.duelSound = {
    play: function (name, arg) {
      if (_muted) return;
      if (!initAudio()) return;
      if (sounds[name]) sounds[name](arg);
    },
    setMute: function (mute) {
      _muted = !!mute;
      if (masterGain) masterGain.gain.value = _muted ? 0 : MASTER_VOL;
    },
    isMuted: function () { return _muted; },
    startMusic: function () { startMusic(); },
    stopMusic: function () { stopMusic(); },
    setMusicEnabled: function (enabled) { _musicEnabled = !!enabled; },
    toggleMusic: function () { _musicEnabled ? stopMusic() : startMusic(); },
    isMusicEnabled: function () { return _musicEnabled; }
  };

}());
