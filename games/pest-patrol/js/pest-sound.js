(function () {
  'use strict';

  var actx = null;
  var masterGain = null;
  var MASTER_VOL = 0.4;

  var _muted = false;
  try { _muted = localStorage.getItem('pest:muted') === '1'; } catch (_) {}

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

  function noise(dur, gain, delay, hp) {
    if (!actx) return;
    delay = delay || 0;
    var t = actx.currentTime + delay;
    var len = Math.max(1, Math.floor(actx.sampleRate * dur));
    var buf = actx.createBuffer(1, len, actx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = actx.createBufferSource();
    src.buffer = buf;
    var env = actx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var node = src;
    if (hp) {
      var f = actx.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = hp;
      src.connect(f); node = f;
    }
    node.connect(env); env.connect(masterGain);
    src.start(t);
  }

  var sounds = {
    click: function () {
      beep(800, 0.05, 'square', 0.16);
    },
    select: function () {
      beep(620, 0.05, 'triangle', 0.18);
      beep(820, 0.06, 'triangle', 0.16, 0.04);
    },
    place: function () {
      beep(180, 0.09, 'triangle', 0.30);
      beep(120, 0.12, 'sine', 0.26);
      beep(660, 0.08, 'triangle', 0.14, 0.06);
      beep(880, 0.10, 'triangle', 0.14, 0.12);
    },
    upgrade: function () {
      beep(523, 0.08, 'triangle', 0.22);
      beep(659, 0.08, 'triangle', 0.22, 0.07);
      beep(784, 0.08, 'triangle', 0.22, 0.14);
      beep(1047, 0.16, 'triangle', 0.24, 0.21);
    },
    sell: function () {
      beep(988, 0.07, 'square', 0.12);
      beep(740, 0.07, 'square', 0.12, 0.07);
      beep(494, 0.12, 'square', 0.12, 0.14);
    },
    error: function () {
      beep(150, 0.14, 'square', 0.16);
      beep(120, 0.16, 'square', 0.14, 0.08);
    },
    sling: function () {
      sweep(760, 320, 0.08, 'triangle', 0.13);
    },
    cannon: function () {
      sweep(240, 60, 0.18, 'sawtooth', 0.20);
      noise(0.10, 0.12, 0, 600);
    },
    hawk: function () {
      sweep(1900, 520, 0.12, 'square', 0.10);
      beep(260, 0.10, 'triangle', 0.14, 0.02);
    },
    honey: function () {
      sweep(260, 480, 0.14, 'sine', 0.16);
      sweep(380, 220, 0.14, 'sine', 0.10, 0.10);
    },
    splash: function () {
      sweep(180, 40, 0.28, 'sawtooth', 0.22);
      noise(0.22, 0.20, 0, 300);
    },
    hit: function () {
      beep(380, 0.03, 'square', 0.07);
    },
    kill: function () {
      sweep(420, 900, 0.07, 'triangle', 0.16);
      beep(1200, 0.05, 'sine', 0.08, 0.05);
    },
    coin: function () {
      beep(1318, 0.05, 'square', 0.07);
      beep(1760, 0.09, 'square', 0.07, 0.05);
    },
    leak: function () {
      sweep(420, 90, 0.35, 'sawtooth', 0.22);
      beep(110, 0.25, 'square', 0.12, 0.10);
    },
    waveStart: function () {
      beep(392, 0.10, 'square', 0.14);
      beep(523, 0.10, 'square', 0.14, 0.11);
      beep(659, 0.20, 'square', 0.16, 0.22);
    },
    waveClear: function () {
      beep(523, 0.09, 'triangle', 0.20);
      beep(659, 0.09, 'triangle', 0.20, 0.09);
      beep(784, 0.16, 'triangle', 0.22, 0.18);
    },
    boss: function () {
      sweep(110, 55, 0.7, 'sawtooth', 0.26);
      sweep(165, 82, 0.7, 'square', 0.12, 0.05);
      noise(0.5, 0.12, 0.05, 200);
    },
    win: function () {
      var seq = [523, 659, 784, 1047, 784, 1047, 1319];
      for (var i = 0; i < seq.length; i++) beep(seq[i], 0.18, 'triangle', 0.22, i * 0.12);
    },
    lose: function () {
      sweep(380, 70, 0.7, 'sine', 0.30);
      beep(140, 0.35, 'square', 0.10, 0.16);
      beep(98, 0.45, 'square', 0.10, 0.4);
    },
    best: function () {
      beep(523, 0.12, 'triangle', 0.22);
      beep(659, 0.12, 'triangle', 0.22, 0.1);
      beep(784, 0.22, 'triangle', 0.24, 0.2);
    }
  };

  // Frequent sounds are rate-limited so a swarm never turns into a buzz.
  var MIN_GAP = { hit: 0.05, coin: 0.06, kill: 0.04, sling: 0.05, cannon: 0.1, hawk: 0.1, honey: 0.12, splash: 0.08 };
  var lastAt = {};

  var musicGain = null;
  var musicPlaying = false;
  var musicTimer = null;
  var MUSIC_VOL = 0.32;
  var BPM = 98;
  var BEAT = 60 / BPM;
  var nextBeat = 0;
  var beatIdx = 0;

  var _musicEnabled = true;
  try { _musicEnabled = localStorage.getItem('pest:music') !== '0'; } catch (_) {}

  var CHORDS = [
    { bass: 65, pad: [131, 165, 196] },
    { bass: 55, pad: [110, 131, 165] },
    { bass: 87, pad: [175, 220, 262] },
    { bass: 98, pad: [196, 247, 294] }
  ];

  var MEL_POOLS = [
    [392, 440, 523, 659],
    [330, 392, 440, 523],
    [349, 440, 523, 698],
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

  window.pestSound = {
    play: function (name, arg) {
      if (_muted) return;
      if (!initAudio()) return;
      var gap = MIN_GAP[name];
      if (gap) {
        var now = actx.currentTime;
        if (lastAt[name] !== undefined && now - lastAt[name] < gap) return;
        lastAt[name] = now;
      }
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
