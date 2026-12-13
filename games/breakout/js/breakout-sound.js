(function () {
  'use strict';

  var actx = null;
  var masterGain = null;
  var MASTER_VOL = 0.4;

  var _muted = false;
  try { _muted = localStorage.getItem('breakout:muted') === '1'; } catch (_) {}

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

  function noise(dur, gain, delay) {
    if (!actx) return;
    delay = delay || 0;
    var t = actx.currentTime + delay;
    var n = Math.ceil(actx.sampleRate * dur);
    var buf = actx.createBuffer(1, n, actx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    var src = actx.createBufferSource();
    var env = actx.createGain();
    src.buffer = buf;
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(env); env.connect(masterGain);
    src.start(t); src.stop(t + dur + 0.02);
  }

  // Each sound gets an optional number (arg): the brick sound rises with the streak.
  var sounds = {
    click: function () { beep(800, 0.05, 'square', 0.20); },
    launch: function () { sweep(300, 900, 0.14, 'square', 0.18); },
    wall: function () { beep(300, 0.04, 'triangle', 0.14); },
    paddle: function () {
      beep(240, 0.07, 'square', 0.22);
      beep(480, 0.05, 'triangle', 0.12, 0.02);
    },
    brick: function (n) {
      var f = 420 * Math.pow(1.06, Math.min(n || 0, 14));
      beep(f, 0.07, 'square', 0.22);
      beep(f * 2, 0.05, 'triangle', 0.1, 0.02);
    },
    tough: function () {
      beep(190, 0.08, 'sawtooth', 0.2);
      noise(0.05, 0.14);
    },
    explode: function () {
      noise(0.35, 0.3);
      sweep(220, 50, 0.4, 'sawtooth', 0.26);
    },
    capsule: function () { beep(900, 0.04, 'triangle', 0.12); },
    power: function () {
      beep(523, 0.07, 'square', 0.2);
      beep(784, 0.07, 'square', 0.2, 0.07);
      beep(1047, 0.12, 'square', 0.2, 0.14);
    },
    laser: function () { sweep(1500, 500, 0.1, 'square', 0.12); },
    multi: function () {
      beep(660, 0.05, 'triangle', 0.2);
      beep(880, 0.05, 'triangle', 0.2, 0.05);
      beep(1100, 0.08, 'triangle', 0.2, 0.1);
    },
    life: function () {
      beep(660, 0.08, 'triangle', 0.22);
      beep(990, 0.14, 'triangle', 0.22, 0.09);
    },
    coin: function () {
      beep(1320, 0.04, 'square', 0.1);
      beep(1760, 0.07, 'square', 0.1, 0.04);
    },
    'life-lost': function () {
      sweep(380, 110, 0.35, 'sine', 0.28);
      noise(0.12, 0.12);
    },
    'game-over': function () {
      sweep(420, 70, 0.7, 'sawtooth', 0.24);
      noise(0.2, 0.16);
    },
    'level-up': function () {
      [523, 659, 784, 1047].forEach(function (f, i) { beep(f, 0.12, 'triangle', 0.24, i * 0.09); });
    },
    mission: function () {
      beep(659, 0.09, 'square', 0.2);
      beep(784, 0.09, 'square', 0.2, 0.09);
      beep(988, 0.09, 'square', 0.2, 0.18);
      beep(1319, 0.2, 'square', 0.2, 0.27);
    },
    rank: function () {
      [523, 659, 784, 1047, 1319].forEach(function (f, i) { beep(f, 0.12, 'triangle', 0.22, i * 0.09); });
    },
    buy: function () {
      beep(880, 0.06, 'square', 0.2);
      beep(1320, 0.12, 'square', 0.2, 0.07);
    },
    deny: function () {
      beep(180, 0.12, 'sawtooth', 0.2);
      beep(140, 0.16, 'sawtooth', 0.2, 0.1);
    },
    equip: function () {
      beep(700, 0.05, 'triangle', 0.2);
      beep(940, 0.07, 'triangle', 0.2, 0.05);
    },
    // older names kept so nothing that still uses them goes quiet
    hit: function () {
      beep(420, 0.08, 'square', 0.26);
      beep(820, 0.05, 'triangle', 0.14, 0.02);
    },
    win: function () {
      sweep(330, 740, 0.32, 'triangle', 0.28);
      beep(660, 0.18, 'triangle', 0.18, 0.12);
    },
    lose: function () { sweep(380, 110, 0.35, 'sine', 0.28); }
  };

  var musicGain = null;
  var musicPlaying = false;
  var musicTimer = null;
  var MUSIC_VOL = 0.4;
  var BPM = 128;
  var BEAT = 60 / BPM;
  var nextBeat = 0;
  var beatIdx = 0;

  var _musicEnabled = true;
  try { _musicEnabled = localStorage.getItem('breakout:music') !== '0'; } catch (_) {}

  var CHORDS = [
    { bass: 82, pad: [164, 196, 247] },
    { bass: 65, pad: [131, 165, 196] },
    { bass: 98, pad: [196, 247, 294] },
    { bass: 73, pad: [146, 185, 220] }
  ];

  var MEL_POOLS = [
    [330, 392, 494, 523],
    [262, 330, 392, 440],
    [294, 392, 494, 587],
    [294, 370, 440, 523]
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

  window.breakoutSound = {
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
