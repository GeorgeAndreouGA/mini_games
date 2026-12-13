(function () {
  'use strict';

  var actx = null;
  var masterGain = null;
  var MASTER_VOL = 0.4;

  var _muted = false;
  try { _muted = localStorage.getItem('tide:muted') === '1'; } catch (_) {}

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

  function noise(dur, gain, delay, freq) {
    if (!actx) return;
    delay = delay || 0;
    var t = actx.currentTime + delay;
    var len = Math.max(1, Math.floor(actx.sampleRate * dur));
    var buf = actx.createBuffer(1, len, actx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var src = actx.createBufferSource();
    src.buffer = buf;
    var filt = actx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = freq || 1200;
    filt.Q.value = 0.9;
    var env = actx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt); filt.connect(env); env.connect(masterGain);
    src.start(t); src.stop(t + dur + 0.02);
  }

  // Pentatonic ladder (C major) used for rising match pitches.
  var LADDER = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];

  var sounds = {
    click: function () {
      beep(800, 0.05, 'square', 0.16);
    },
    select: function () {
      beep(660, 0.05, 'triangle', 0.18);
      beep(990, 0.06, 'sine', 0.12, 0.03);
    },
    swap: function () {
      sweep(300, 560, 0.09, 'sine', 0.16);
    },
    invalid: function () {
      sweep(260, 150, 0.16, 'square', 0.12);
      sweep(240, 130, 0.16, 'square', 0.08, 0.1);
    },
    match: function (step) {
      var i = Math.min(step || 0, LADDER.length - 1);
      beep(LADDER[i], 0.14, 'triangle', 0.2);
      beep(LADDER[i] * 1.5, 0.1, 'sine', 0.08, 0.02);
      noise(0.08, 0.1, 0, 3200);
    },
    drop: function () {
      beep(220, 0.05, 'sine', 0.1);
    },
    special: function () {
      [784, 988, 1175, 1568].forEach(function (f, i) { beep(f, 0.12, 'triangle', 0.17, i * 0.05); });
    },
    line: function () {
      sweep(220, 1500, 0.28, 'sawtooth', 0.12);
      noise(0.3, 0.14, 0.02, 2600);
    },
    bomb: function () {
      sweep(180, 40, 0.45, 'sine', 0.4);
      noise(0.5, 0.3, 0, 600);
    },
    whirl: function () {
      sweep(200, 1400, 0.35, 'sine', 0.2);
      sweep(1400, 160, 0.4, 'triangle', 0.16, 0.3);
      noise(0.7, 0.12, 0.05, 1800);
    },
    shuffle: function () {
      sweep(400, 900, 0.12, 'triangle', 0.14);
      sweep(900, 400, 0.12, 'triangle', 0.14, 0.12);
      sweep(400, 900, 0.12, 'triangle', 0.14, 0.24);
    },
    hint: function () {
      beep(1175, 0.1, 'sine', 0.14);
      beep(1568, 0.14, 'sine', 0.12, 0.08);
    },
    tick: function () {
      beep(1200, 0.03, 'square', 0.10);
    },
    star: function (n) {
      beep(660 * Math.pow(1.26, n || 0), 0.14, 'triangle', 0.2);
    },
    win: function () {
      [523, 659, 784, 1047, 1319].forEach(function (f, i) { beep(f, 0.2, 'triangle', 0.2, i * 0.09); });
    },
    lose: function () {
      sweep(380, 110, 0.5, 'sine', 0.28);
      beep(150, 0.4, 'triangle', 0.12, 0.2);
    },
    bonus: function () {
      beep(1047, 0.07, 'square', 0.1);
      beep(1568, 0.1, 'square', 0.1, 0.06);
    }
  };

  var musicGain = null;
  var musicPlaying = false;
  var musicTimer = null;
  var MUSIC_VOL = 0.3;
  var BPM = 92;
  var BEAT = 60 / BPM;
  var nextBeat = 0;
  var beatIdx = 0;

  var _musicEnabled = true;
  try { _musicEnabled = localStorage.getItem('tide:music') !== '0'; } catch (_) {}

  var CHORDS = [
    { bass: 65, pad: [131, 165, 196, 247] },   // Cmaj7
    { bass: 55, pad: [110, 131, 165, 196] },   // Am7
    { bass: 87, pad: [175, 220, 262, 330] },   // Fmaj7
    { bass: 98, pad: [196, 247, 294, 349] }    // G7
  ];

  var MEL_POOLS = [
    [523, 659, 784, 988],
    [440, 523, 659, 784],
    [523, 659, 880, 1047],
    [494, 587, 698, 784]
  ];

  function musicNote(freq, dur, type, gain, t) {
    if (!actx) return;
    var osc = actx.createOscillator();
    var env = actx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.015);
    env.gain.setValueAtTime(gain * 0.7, t + dur * 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env); env.connect(musicGain);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  function scheduleBeat() {
    if (!musicPlaying || !actx) return;

    while (nextBeat < actx.currentTime + 0.25) {
      var chordIdx = Math.floor((beatIdx % 16) / 4);
      var beatInBar = beatIdx % 4;
      var ch = CHORDS[chordIdx];
      var pool = MEL_POOLS[chordIdx];

      var melNote = pool[Math.floor(Math.random() * pool.length)];
      if (Math.random() < 0.12) melNote *= 2;
      musicNote(melNote, BEAT * 0.5, 'triangle', 0.08, nextBeat);

      if (beatInBar === 0) {
        musicNote(ch.bass, BEAT * 3.2, 'sine', 0.14, nextBeat);
      }

      if (beatInBar === 0 || beatInBar === 2) {
        ch.pad.forEach(function (f) {
          musicNote(f, BEAT * 1.6, 'triangle', 0.025, nextBeat);
        });
      }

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

  window.tideSound = {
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
