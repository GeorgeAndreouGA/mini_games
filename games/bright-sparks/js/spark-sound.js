(function () {
  'use strict';

  var actx = null;
  var masterGain = null;
  var musicGain = null;
  var MASTER_VOL = 0.4;

  var _muted = false;
  var _musicEnabled = true;
  try {
    _muted = localStorage.getItem('spark:muted') === '1';
    _musicEnabled = localStorage.getItem('spark:music') !== '0';
  } catch (_) {}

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
      musicGain = actx.createGain();
      musicGain.gain.value = 0;
      musicGain.connect(masterGain);
      return true;
    } catch (_) { return false; }
  }

  function note(out, freq, at, dur, type, gain) {
    var osc = actx.createOscillator();
    var env = actx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(gain, at + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(env); env.connect(out);
    osc.start(at); osc.stop(at + dur + 0.02);
  }

  /* [frequency, delay, length, wave, loudness] */
  var sounds = {
    click: [[800, 0, 0.05, 'square', 0.18]],
    join: [[523, 0, 0.08, 'triangle', 0.22], [784, 0.06, 0.12, 'triangle', 0.2]],
    go: [[392, 0, 0.12, 'square', 0.12], [523, 0.1, 0.12, 'square', 0.12], [784, 0.2, 0.22, 'square', 0.12]],
    lock: [[330, 0, 0.06, 'square', 0.16], [660, 0.05, 0.08, 'square', 0.14]],
    tick: [[1175, 0, 0.05, 'square', 0.12]],
    reveal: [[262, 0, 0.1, 'sawtooth', 0.1], [330, 0.08, 0.1, 'sawtooth', 0.1], [523, 0.16, 0.3, 'triangle', 0.22]],
    right: [[659, 0, 0.1, 'triangle', 0.22], [880, 0.08, 0.1, 'triangle', 0.2], [1319, 0.16, 0.24, 'triangle', 0.18]],
    wrong: [[220, 0, 0.16, 'square', 0.14], [165, 0.14, 0.26, 'square', 0.14]],
    fanfare: [[523, 0, 0.16, 'triangle', 0.2], [523, 0.14, 0.12, 'triangle', 0.18], [523, 0.26, 0.12, 'triangle', 0.18],
      [659, 0.4, 0.3, 'triangle', 0.2], [587, 0.62, 0.16, 'triangle', 0.18], [784, 0.78, 0.6, 'triangle', 0.22],
      [392, 0.4, 0.9, 'sine', 0.14]],
    power: [[440, 0, 0.08, 'sawtooth', 0.1], [880, 0.07, 0.1, 'sawtooth', 0.09], [1760, 0.14, 0.14, 'triangle', 0.14]],
    pop: [[988, 0, 0.05, 'sine', 0.12]],
    drum: []
  };
  // A roll that swells until the winner is shown.
  for (var d = 0; d < 30; d++) sounds.drum.push([d % 2 ? 98 : 110, d * 0.1, 0.08, 'square', 0.04 + d * 0.004]);

  /* Two loops, both our own: a bouncy one for the lobby and a taut one while the
     fuse burns. A step is [lead, bass]; 0 is a rest. */
  var TRACKS = {
    lobby: {
      step: 60 / 112 / 2,
      lead: [523, 0, 659, 784, 0, 659, 880, 784, 698, 0, 587, 698, 0, 880, 784, 0,
             659, 0, 784, 1046, 0, 880, 784, 659, 587, 659, 698, 587, 523, 0, 0, 0],
      bass: [131, 0, 196, 0, 131, 0, 196, 0, 175, 0, 262, 0, 175, 0, 262, 0,
             165, 0, 247, 0, 165, 0, 247, 0, 147, 0, 196, 0, 131, 196, 131, 0]
    },
    think: {
      step: 60 / 120 / 2,
      lead: [0, 0, 440, 0, 0, 0, 523, 0, 0, 0, 440, 0, 0, 415, 0, 0],
      bass: [110, 110, 0, 110, 110, 0, 110, 0, 104, 104, 0, 104, 104, 0, 123, 0]
    }
  };

  var track = '';
  var playing = '';
  var timer = 0;
  var nextAt = 0;
  var step = 0;

  function schedule() {
    var t = TRACKS[playing];
    if (!t) return;
    // A tab that slept would otherwise play every missed note at once.
    if (nextAt < actx.currentTime) nextAt = actx.currentTime + 0.05;
    while (nextAt < actx.currentTime + 0.3) {
      var i = step % t.lead.length;
      if (t.lead[i]) note(musicGain, t.lead[i], nextAt, t.step * 1.4, 'triangle', 0.09);
      if (t.bass[i]) note(musicGain, t.bass[i], nextAt, t.step * 1.1, 'sine', 0.16);
      nextAt += t.step;
      step++;
    }
    timer = setTimeout(schedule, 80);
  }

  function halt() {
    clearTimeout(timer);
    playing = '';
    if (musicGain) {
      musicGain.gain.cancelScheduledValues(actx.currentTime);
      musicGain.gain.setTargetAtTime(0, actx.currentTime, 0.03);
    }
  }

  function refresh() {
    var want = _muted || !_musicEnabled ? '' : track;
    if (want === playing) return;
    halt();
    // Browsers only start sound after a tap or key press.
    if (!want || !actx) return;
    playing = want;
    step = 0;
    nextAt = actx.currentTime + 0.08;
    musicGain.gain.cancelScheduledValues(actx.currentTime);
    musicGain.gain.setTargetAtTime(0.55, actx.currentTime, 0.08);
    schedule();
  }

  function onGesture() {
    if (initAudio()) refresh();
  }
  window.addEventListener('pointerdown', onGesture, { passive: true });
  window.addEventListener('keydown', onGesture, { passive: true });

  window.sparkSound = {
    play: function (name) {
      if (_muted || !sounds[name] || !initAudio()) return;
      sounds[name].forEach(function (n) {
        note(masterGain, n[0], actx.currentTime + n[1], n[2], n[3], n[4]);
      });
    },
    setTrack: function (name) { track = name || ''; refresh(); },
    setMute: function (mute) {
      _muted = !!mute;
      if (masterGain) masterGain.gain.value = _muted ? 0 : MASTER_VOL;
      refresh();
    },
    isMuted: function () { return _muted; },
    setMusicEnabled: function (enabled) { _musicEnabled = !!enabled; refresh(); },
    isMusicEnabled: function () { return _musicEnabled; },
    startMusic: function () { initAudio(); refresh(); },
    stopMusic: function () { halt(); }
  };

}());
