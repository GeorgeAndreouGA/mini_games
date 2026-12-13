(function () {
  'use strict';

  var actx = null;
  var masterGain = null;
  var MASTER_VOL = 0.4;

  var _muted = false;
  try { _muted = localStorage.getItem('weave:muted') === '1'; } catch (_) {}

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

  var sounds = {
    click: function () {
      beep(800, 0.05, 'square', 0.20);
    },
    select: function () {
      beep(660, 0.03, 'triangle', 0.10);
    },
    // rose bead: warm, lower pop
    rose: function () {
      beep(494, 0.07, 'triangle', 0.22);
      beep(740, 0.06, 'triangle', 0.14, 0.04);
    },
    // sea bead: brighter, higher pop
    sea: function () {
      beep(659, 0.07, 'sine', 0.22);
      beep(988, 0.06, 'sine', 0.14, 0.04);
    },
    erase: function () {
      beep(392, 0.05, 'triangle', 0.16);
      beep(294, 0.06, 'triangle', 0.12, 0.04);
    },
    hint: function () {
      beep(659, 0.08, 'sine', 0.18);
      beep(880, 0.08, 'sine', 0.16, 0.07);
      beep(1175, 0.10, 'sine', 0.14, 0.14);
    },
    check: function () {
      beep(587, 0.07, 'triangle', 0.16);
      beep(784, 0.09, 'triangle', 0.14, 0.07);
    },
    unit: function () {
      beep(784, 0.06, 'triangle', 0.16);
      beep(988, 0.06, 'triangle', 0.14, 0.05);
      beep(1318, 0.10, 'triangle', 0.12, 0.10);
    },
    win: function () {
      [523, 659, 784, 1046, 784, 1046, 1318].forEach(function (f, i) {
        beep(f, 0.14, 'triangle', 0.2, i * 0.11);
      });
    },
    alert: function () {
      beep(220, 0.08, 'square', 0.2);
      beep(180, 0.08, 'square', 0.15, 0.06);
    }
  };

  var musicGain = null;
  var musicPlaying = false;
  var musicTimer = null;
  var MUSIC_VOL = 0.4;
  var BPM = 76;
  var BEAT = 60 / BPM;
  var nextBeat = 0;
  var beatIdx = 0;

  var _musicEnabled = true;
  try { _musicEnabled = localStorage.getItem('weave:music') !== '0'; } catch (_) {}

  var CHORDS = [
    { bass: 110, pad: [220, 262, 330] },
    { bass: 87, pad: [175, 220, 262] },
    { bass: 98, pad: [196, 247, 294] },
    { bass: 82, pad: [164, 196, 247] }
  ];

  var MEL_POOLS = [
    [440, 523, 659, 523],
    [349, 440, 523, 440],
    [392, 494, 587, 494],
    [330, 392, 494, 392]
  ];

  function musicNote(freq, dur, type, gain, t) {
    if (!actx) return;
    var osc = actx.createOscillator();
    var env = actx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.02);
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
      if (Math.random() < 0.08) melNote *= 2;
      musicNote(melNote, BEAT * 0.6, 'triangle', 0.05, nextBeat);

      if (beatInBar === 0) {
        musicNote(ch.bass, BEAT * 3.4, 'sine', 0.11, nextBeat);
      }

      if (beatInBar === 0 || beatInBar === 2) {
        ch.pad.forEach(function (f) {
          musicNote(f, BEAT * 2.0, 'triangle', 0.02, nextBeat);
        });
      }

      nextBeat += BEAT;
      beatIdx++;
    }

    musicTimer = setTimeout(scheduleBeat, 80);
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

  window.weaveSound = {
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
