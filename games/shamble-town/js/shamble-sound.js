(function () {
  'use strict';

  var actx = null;
  var masterGain = null;
  var MASTER_VOL = 0.4;

  var _muted = false;
  try { _muted = localStorage.getItem('shamble:muted') === '1'; } catch (_) {}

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

  var noiseBuf = null;
  function noise(dur, gain, freq, delay) {
    if (!actx) return;
    delay = delay || 0;
    if (!noiseBuf) {
      noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var t = actx.currentTime + delay;
    var src = actx.createBufferSource();
    src.buffer = noiseBuf;
    var filt = actx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(freq || 1200, t);
    filt.frequency.exponentialRampToValueAtTime(80, t + dur);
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
    shoot: function () {
      sweep(900, 420, 0.07, 'square', 0.07);
    },
    scatter: function () {
      noise(0.16, 0.2, 2600);
      sweep(500, 160, 0.12, 'square', 0.06);
    },
    gatling: function () {
      sweep(1300, 700, 0.04, 'square', 0.045);
    },
    lob: function () {
      sweep(180, 420, 0.16, 'triangle', 0.18);
    },
    boom: function () {
      noise(0.4, 0.34, 1300);
      sweep(180, 50, 0.3, 'sine', 0.22);
    },
    splat: function () {
      noise(0.05, 0.08, 1800);
    },
    poof: function () {
      sweep(300, 900, 0.14, 'triangle', 0.12);
      noise(0.12, 0.1, 3000, 0.02);
    },
    spit: function () {
      sweep(600, 200, 0.12, 'sawtooth', 0.06);
    },
    hurt: function () {
      sweep(420, 140, 0.18, 'square', 0.16);
    },
    heal: function () {
      beep(660, 0.08, 'triangle', 0.18);
      beep(880, 0.12, 'triangle', 0.18, 0.07);
    },
    coin: function () {
      beep(988, 0.05, 'square', 0.1);
      beep(1319, 0.1, 'square', 0.1, 0.05);
    },
    swap: function () {
      beep(440, 0.04, 'square', 0.12);
      beep(660, 0.05, 'square', 0.12, 0.04);
    },
    wave: function () {
      // Low groan-y horn: here they come
      sweep(110, 160, 0.35, 'sawtooth', 0.12);
      sweep(160, 120, 0.35, 'sawtooth', 0.12, 0.35);
    },
    boss: function () {
      sweep(70, 140, 0.5, 'sawtooth', 0.2);
      sweep(140, 55, 0.6, 'sawtooth', 0.2, 0.5);
      noise(0.6, 0.15, 500, 0.2);
    },
    charge: function () {
      sweep(90, 260, 0.3, 'sawtooth', 0.14);
    },
    bossDown: function () {
      noise(0.6, 0.35, 1400);
      sweep(200, 900, 0.5, 'triangle', 0.22);
      beep(784, 0.12, 'triangle', 0.2, 0.4);
      beep(1047, 0.25, 'triangle', 0.2, 0.52);
    },
    cleared: function () {
      beep(523, 0.08, 'triangle', 0.2);
      beep(659, 0.08, 'triangle', 0.2, 0.08);
      beep(784, 0.08, 'triangle', 0.2, 0.16);
      beep(1047, 0.2, 'triangle', 0.2, 0.24);
    },
    shop: function () {
      sweep(400, 800, 0.2, 'triangle', 0.12);
    },
    upgrade: function () {
      beep(784, 0.07, 'square', 0.12);
      beep(988, 0.07, 'square', 0.12, 0.06);
      beep(1319, 0.14, 'square', 0.12, 0.12);
    },
    lose: function () {
      sweep(392, 98, 0.9, 'sawtooth', 0.18);
      noise(0.5, 0.2, 800, 0.1);
    }
  };

  var musicGain = null;
  var musicPlaying = false;
  var musicTimer = null;
  var MUSIC_VOL = 0.4;
  var BPM = 104;
  var BEAT = 60 / BPM;
  var nextBeat = 0;
  var beatIdx = 0;

  var _musicEnabled = true;
  try { _musicEnabled = localStorage.getItem('shamble:music') !== '0'; } catch (_) {}

  // Spooky-silly D minor bounce: Dm - Bb - Gm - A
  var CHORDS = [
    { bass: 73, pad: [294, 349, 440] },
    { bass: 58, pad: [233, 294, 349] },
    { bass: 49, pad: [196, 233, 294] },
    { bass: 55, pad: [220, 277, 330] }
  ];

  var MEL_POOLS = [
    [587, 698, 880, 1175],
    [466, 587, 698, 932],
    [392, 466, 587, 784],
    [440, 554, 659, 880]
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
      if (beatInBar !== 3) musicNote(melNote, BEAT * 0.4, 'triangle', 0.06, nextBeat);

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

  window.shambleSound = {
    play: function (name) {
      if (_muted) return;
      if (!initAudio()) return;
      if (sounds[name]) sounds[name]();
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
