(function () {
  'use strict';

  var actx = null;
  var masterGain = null;
  var MASTER_VOL = 0.4;

  var _muted = false;
  try { _muted = localStorage.getItem('debris:muted') === '1'; } catch (_) {}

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
      sweep(1400, 380, 0.09, 'square', 0.09);
    },
    thrust: function () {
      noise(0.14, 0.05, 500);
    },
    boomSmall: function () {
      noise(0.18, 0.22, 2400);
    },
    boom: function () {
      noise(0.3, 0.3, 1600);
      sweep(220, 70, 0.22, 'sine', 0.15);
    },
    boomBig: function () {
      noise(0.5, 0.38, 1100);
      sweep(160, 40, 0.42, 'sine', 0.26);
    },
    hit: function () {
      beep(520, 0.06, 'square', 0.18);
      beep(260, 0.08, 'triangle', 0.14, 0.03);
    },
    powerup: function () {
      beep(523, 0.08, 'triangle', 0.2);
      beep(659, 0.08, 'triangle', 0.2, 0.07);
      beep(784, 0.08, 'triangle', 0.2, 0.14);
      beep(1047, 0.16, 'triangle', 0.2, 0.21);
    },
    wave: function () {
      sweep(300, 900, 0.35, 'triangle', 0.2);
    },
    drone: function () {
      sweep(200, 420, 0.25, 'sawtooth', 0.12);
      sweep(420, 200, 0.25, 'sawtooth', 0.12, 0.25);
    },
    droneShot: function () {
      sweep(700, 160, 0.16, 'sawtooth', 0.1);
    },
    win: function () {
      sweep(330, 740, 0.32, 'triangle', 0.28);
      beep(660, 0.18, 'triangle', 0.18, 0.12);
    },
    lose: function () {
      noise(0.7, 0.4, 900);
      sweep(380, 60, 0.6, 'sine', 0.28);
    }
  };

  var musicGain = null;
  var musicPlaying = false;
  var musicTimer = null;
  var MUSIC_VOL = 0.4;
  var BPM = 112;
  var BEAT = 60 / BPM;
  var nextBeat = 0;
  var beatIdx = 0;

  var _musicEnabled = true;
  try { _musicEnabled = localStorage.getItem('debris:music') !== '0'; } catch (_) {}

  // A minor-ish space groove: Am - F - C - G
  var CHORDS = [
    { bass: 55, pad: [220, 262, 330] },
    { bass: 87, pad: [175, 220, 262] },
    { bass: 65, pad: [196, 262, 330] },
    { bass: 98, pad: [196, 247, 294] }
  ];

  var MEL_POOLS = [
    [440, 523, 659, 880],
    [349, 440, 523, 698],
    [392, 523, 659, 784],
    [392, 494, 587, 784]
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
      if (beatInBar !== 3) musicNote(melNote, BEAT * 0.4, 'sine', 0.07, nextBeat);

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

  window.debrisSound = {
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
