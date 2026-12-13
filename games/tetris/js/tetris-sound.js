(function () {
  'use strict';

  var actx = null;
  var masterGain = null;
  var MASTER_VOL = 0.4;

  var _muted = false;
  try { _muted = localStorage.getItem('tetris:muted') === '1'; } catch (_) {}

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
    osc.type = type || 'triangle';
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

  function arp(notes, step, type, gain, dur) {
    for (var i = 0; i < notes.length; i++) beep(notes[i], dur || step * 1.6, type || 'square', gain, i * step);
  }

  var sounds = {
    click: function () {
      beep(800, 0.05, 'square', 0.20);
    },
    rotate: function () {
      sweep(440, 820, 0.12, 'square', 0.16);
    },
    move: function () {
      beep(300, 0.03, 'square', 0.05);
    },
    lock: function () {
      beep(120, 0.08, 'triangle', 0.22);
      noise(0.05, 0.06);
    },
    hardDrop: function () {
      sweep(320, 70, 0.14, 'square', 0.2);
      noise(0.1, 0.16);
    },
    hold: function () {
      sweep(520, 300, 0.09, 'triangle', 0.16);
      beep(660, 0.05, 'square', 0.1, 0.07);
    },
    // n is the number of lines: more lines, a longer rising run
    line: function (n) {
      n = Math.max(1, Math.min(4, n || 1));
      var run = [392, 523, 659, 784, 1047];
      arp(run.slice(0, n + 1), 0.055, 'square', 0.12);
      sweep(220, 660, 0.2, 'triangle', 0.2);
      if (n === 4) {
        noise(0.28, 0.14, 0.05);
        arp([1319, 1568, 2093], 0.07, 'triangle', 0.1);
      }
    },
    tspin: function () {
      sweep(260, 1200, 0.24, 'sawtooth', 0.14);
      beep(1320, 0.12, 'square', 0.12, 0.16);
      beep(1760, 0.14, 'square', 0.1, 0.24);
    },
    combo: function (n) {
      var f = 440 * Math.pow(1.0595, Math.min(12, (n || 1) * 2));
      beep(f, 0.07, 'square', 0.1, 0.12);
      beep(f * 1.5, 0.09, 'square', 0.1, 0.18);
    },
    perfect: function () {
      arp([523, 659, 784, 1047, 1319, 1568], 0.07, 'triangle', 0.16, 0.2);
      sweep(300, 1800, 0.5, 'sine', 0.12);
    },
    level: function () {
      arp([440, 554, 659, 880], 0.08, 'square', 0.1, 0.12);
    },
    rescue: function () {
      sweep(900, 180, 0.4, 'sawtooth', 0.14);
      noise(0.3, 0.12);
      arp([392, 494, 587, 784], 0.09, 'triangle', 0.14, 0.2);
    },
    over: function () {
      arp([392, 330, 262, 196], 0.17, 'triangle', 0.2, 0.3);
      noise(0.5, 0.14);
    },
    deny: function () {
      beep(150, 0.1, 'square', 0.14);
    },
    mission: function () {
      arp([523, 659, 784, 1047], 0.08, 'square', 0.12, 0.14);
    },
    rank: function () {
      arp([392, 523, 659, 784, 1047], 0.09, 'triangle', 0.16, 0.2);
    },
    buy: function () {
      beep(880, 0.06, 'square', 0.12);
      beep(1175, 0.1, 'square', 0.12, 0.07);
    },
    equip: function () {
      beep(660, 0.05, 'square', 0.1);
      beep(880, 0.06, 'square', 0.1, 0.05);
    }
  };

  var musicGain = null;
  var musicPlaying = false;
  var musicTimer = null;
  var MUSIC_VOL = 0.4;
  var BPM = 118;
  var BEAT = 60 / BPM;
  var nextBeat = 0;
  var beatIdx = 0;

  var _musicEnabled = true;
  try { _musicEnabled = localStorage.getItem('tetris:music') !== '0'; } catch (_) {}

  var CHORDS = [
    { bass: 110, arp: [440, 554, 659] },
    { bass: 98, arp: [392, 494, 587] },
    { bass: 123, arp: [493, 622, 740] },
    { bass: 92, arp: [370, 466, 554] }
  ];

  var LEAD = [
    [659, 622, 587, 554],
    [523, 587, 659, 784],
    [740, 698, 659, 622],
    [587, 554, 523, 494]
  ];

  function musicNote(freq, dur, type, gain, t) {
    if (!actx) return;
    var osc = actx.createOscillator();
    var env = actx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.01);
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
      var leadSeq = LEAD[chordIdx];

      if (beatInBar === 0) {
        musicNote(ch.bass, BEAT * 2.8, 'sine', 0.14, nextBeat);
      }

      var leadNote = leadSeq[beatInBar];
      if (Math.random() < 0.15) leadNote *= 2;
      musicNote(leadNote, BEAT * 0.7, 'square', 0.08, nextBeat);

      if (beatInBar === 1 || beatInBar === 3) {
        ch.arp.forEach(function (f) {
          musicNote(f, BEAT * 0.45, 'triangle', 0.04, nextBeat + 0.02);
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

  window.tetrisSound = {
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
