(function () {
  'use strict';

  var actx = null;
  var masterGain = null;
  var MASTER_VOL = 0.4;

  var _muted = false;
  try { _muted = localStorage.getItem('jet:muted') === '1'; } catch (_) {}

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

  var sounds = {
    click: function () {
      beep(800, 0.05, 'square', 0.20);
    },
    coin: function (n) {
      var f = 988 * Math.pow(1.0595, Math.min(n || 0, 14) % 15);
      beep(f, 0.07, 'square', 0.07);
      beep(f * 1.5, 0.06, 'sine', 0.10, 0.03);
    },
    land: function () {
      beep(140, 0.08, 'sine', 0.26);
    },
    warn: function () {
      beep(880, 0.08, 'square', 0.10);
      beep(880, 0.08, 'square', 0.10, 0.16);
      beep(880, 0.08, 'square', 0.10, 0.32);
    },
    launch: function () {
      sweep(300, 1200, 0.35, 'sawtooth', 0.08);
    },
    power: function () {
      beep(523, 0.08, 'triangle', 0.20);
      beep(784, 0.08, 'triangle', 0.20, 0.07);
      beep(1047, 0.14, 'triangle', 0.22, 0.14);
    },
    shieldPop: function () {
      sweep(900, 200, 0.3, 'triangle', 0.25);
    },
    zap: function () {
      sweep(1600, 90, 0.45, 'sawtooth', 0.18);
      beep(60, 0.3, 'square', 0.12, 0.05);
    },
    delivery: function () {
      beep(659, 0.09, 'triangle', 0.20);
      beep(784, 0.09, 'triangle', 0.20, 0.09);
      beep(988, 0.09, 'triangle', 0.20, 0.18);
      beep(1319, 0.22, 'triangle', 0.22, 0.27);
    },
    best: function () {
      beep(523, 0.10, 'triangle', 0.20);
      beep(659, 0.10, 'triangle', 0.20, 0.09);
      beep(784, 0.18, 'triangle', 0.22, 0.18);
    },
    lose: function () {
      sweep(520, 70, 0.7, 'sine', 0.30);
    },
    hop: function () {
      sweep(300, 640, 0.12, 'square', 0.10);
    },
    flip: function () {
      sweep(240, 900, 0.14, 'triangle', 0.18);
      beep(1200, 0.05, 'square', 0.06, 0.12);
    },
    crate: function () {
      beep(392, 0.07, 'square', 0.12);
      beep(523, 0.07, 'square', 0.12, 0.07);
      beep(659, 0.07, 'square', 0.12, 0.14);
      beep(784, 0.07, 'square', 0.12, 0.21);
      beep(1047, 0.18, 'square', 0.14, 0.28);
    },
    rideBreak: function () {
      sweep(700, 60, 0.4, 'sawtooth', 0.2);
      beep(90, 0.25, 'square', 0.14, 0.05);
    },
    laserWarn: function () {
      beep(1320, 0.07, 'square', 0.08);
      beep(990, 0.07, 'square', 0.08, 0.14);
    },
    laserFire: function () {
      sweep(1800, 300, 0.5, 'sawtooth', 0.12);
      beep(110, 0.4, 'square', 0.1);
    },
    token: function () {
      beep(784, 0.06, 'triangle', 0.2);
      beep(1175, 0.06, 'triangle', 0.2, 0.06);
      beep(1568, 0.06, 'triangle', 0.2, 0.12);
      beep(2349, 0.16, 'triangle', 0.22, 0.18);
    },
    tick: function () {
      beep(1500, 0.025, 'square', 0.07);
    },
    reelStop: function () {
      beep(330, 0.06, 'square', 0.14);
    },
    jackpot: function () {
      [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) { beep(f, 0.1, 'square', 0.13, i * 0.09); });
    },
    mission: function () {
      beep(659, 0.08, 'triangle', 0.2);
      beep(880, 0.08, 'triangle', 0.2, 0.08);
      beep(1319, 0.2, 'triangle', 0.22, 0.16);
    },
    buy: function () {
      beep(988, 0.05, 'square', 0.12);
      beep(1319, 0.1, 'square', 0.12, 0.05);
    },
    deny: function () {
      beep(180, 0.12, 'square', 0.14);
    }
  };

  /* Continuous jet hiss: looped noise through a low-pass filter, faded in and out. */
  var thrustSrc = null;
  var thrustGain = null;
  var thrustOn = false;
  function setThrust(on) {
    on = !!on && !_muted;
    if (on === thrustOn) return;
    thrustOn = on;
    if (!actx) { if (!on || !initAudio()) return; }
    if (!thrustSrc) {
      var len = actx.sampleRate;
      var buf = actx.createBuffer(1, len, actx.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      thrustSrc = actx.createBufferSource();
      thrustSrc.buffer = buf;
      thrustSrc.loop = true;
      var filt = actx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 900;
      thrustGain = actx.createGain();
      thrustGain.gain.value = 0;
      thrustSrc.connect(filt); filt.connect(thrustGain); thrustGain.connect(masterGain);
      thrustSrc.start();
    }
    thrustGain.gain.cancelScheduledValues(actx.currentTime);
    thrustGain.gain.setTargetAtTime(on ? 0.11 : 0, actx.currentTime, on ? 0.03 : 0.06);
  }

  var musicGain = null;
  var musicPlaying = false;
  var musicTimer = null;
  var MUSIC_VOL = 0.4;
  var BPM = 128;
  var BEAT = 60 / BPM;
  var nextBeat = 0;
  var beatIdx = 0;

  var _musicEnabled = true;
  try { _musicEnabled = localStorage.getItem('jet:music') !== '0'; } catch (_) {}

  var CHORDS = [
    { bass: 65, pad: [131, 165, 196] },
    { bass: 87, pad: [175, 220, 262] },
    { bass: 110, pad: [220, 262, 330] },
    { bass: 98, pad: [196, 247, 294] }
  ];

  var MEL_POOLS = [
    [523, 659, 784, 1047],
    [523, 698, 880, 1047],
    [440, 523, 659, 880],
    [494, 587, 784, 988]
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
      if (beatInBar !== 3 || Math.random() < 0.5) musicNote(melNote, BEAT * 0.45, 'square', 0.025, nextBeat);
      if (Math.random() < 0.35) musicNote(pool[Math.floor(Math.random() * pool.length)], BEAT * 0.3, 'square', 0.018, nextBeat + BEAT / 2);

      musicNote(ch.bass, BEAT * 0.8, 'triangle', 0.12, nextBeat);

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

  window.jetSound = {
    play: function (name, arg) {
      if (_muted) return;
      if (!initAudio()) return;
      if (sounds[name]) sounds[name](arg);
    },
    setMute: function (mute) {
      _muted = !!mute;
      if (masterGain) masterGain.gain.value = _muted ? 0 : MASTER_VOL;
      if (_muted) setThrust(false);
    },
    setThrust: function (on) { setThrust(on); },
    isMuted: function () { return _muted; },
    startMusic: function () { startMusic(); },
    stopMusic: function () { stopMusic(); },
    setMusicEnabled: function (enabled) { _musicEnabled = !!enabled; },
    toggleMusic: function () { _musicEnabled ? stopMusic() : startMusic(); },
    isMusicEnabled: function () { return _musicEnabled; }
  };

}());
