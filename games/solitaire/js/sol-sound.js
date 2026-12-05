(function () {
  'use strict';

  var actx = null;
  var masterGain = null;
  var MASTER_VOL = 0.4;

  var _muted = false;
  try { _muted = localStorage.getItem('sol:muted') === '1'; } catch (_) {}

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
    var t = actx.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(actx.sampleRate * dur));
    var buf = actx.createBuffer(1, len, actx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = actx.createBufferSource();
    src.buffer = buf;
    var filt = actx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = freq || 2400;
    filt.Q.value = 0.9;
    var env = actx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt); filt.connect(env); env.connect(masterGain);
    src.start(t); src.stop(t + dur + 0.02);
  }

  var sounds = {
    click: function () {
      beep(800, 0.05, 'square', 0.20);
    },
    flip: function () {
      noise(0.06, 0.35, 0, 3200);
      beep(1100, 0.04, 'triangle', 0.08);
    },
    place: function () {
      noise(0.05, 0.3, 0, 1600);
      beep(320, 0.06, 'triangle', 0.14);
    },
    draw: function () {
      noise(0.05, 0.28, 0, 2800);
      noise(0.05, 0.22, 0.05, 2600);
    },
    shuffle: function () {
      for (var i = 0; i < 8; i++) noise(0.04, 0.22, i * 0.035, 2200 + i * 120);
    },
    foundation: function (step) {
      var base = 523 * Math.pow(2, ((step || 0) % 13) / 12);
      beep(base, 0.12, 'triangle', 0.22);
      beep(base * 1.5, 0.10, 'sine', 0.10, 0.04);
    },
    invalid: function () {
      beep(180, 0.12, 'square', 0.16);
      beep(140, 0.12, 'square', 0.12, 0.06);
    },
    undo: function () {
      sweep(700, 400, 0.12, 'triangle', 0.18);
    },
    bounce: function () {
      beep(240 + Math.random() * 120, 0.05, 'triangle', 0.10);
    },
    win: function () {
      [523, 659, 784, 1047].forEach(function (f, i) { beep(f, 0.22, 'triangle', 0.24, i * 0.11); });
      sweep(523, 1047, 0.5, 'sine', 0.12, 0.45);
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
  try { _musicEnabled = localStorage.getItem('sol:music') !== '0'; } catch (_) {}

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

  window.solSound = {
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
