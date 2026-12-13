/* ttt-sound.js — Web Audio synth SFX + background music for Tic-Tac-Toe
   Self-contained IIFE. No audio files — pure Web Audio API synthesis.
   Lazy-init AudioContext on first user gesture.
   API: window.tttSound = { play(name), setMute(bool), isMuted(),
          startMusic(), stopMusic(), toggleMusic(), isMusicEnabled() }
   localStorage keys: ttt:muted, ttt:music */

(function () {
  'use strict';

  var actx       = null;
  var masterGain = null;
  var MASTER_VOL = 0.24;

  var _muted = false;
  try { _muted = localStorage.getItem('ttt:muted') === '1'; } catch (_) {}

  /* ── Lazy init ────────────────────────────────────────────────────────── */
  function initAudio() {
    if (actx) {
      if (actx.state === 'suspended') actx.resume();
      return true;
    }
    try {
      actx       = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = actx.createGain();
      masterGain.gain.value = _muted ? 0 : MASTER_VOL;
      masterGain.connect(actx.destination);
      return true;
    } catch (_) { return false; }
  }

  /* ── Primitives ───────────────────────────────────────────────────────── */
  function beep(freq, dur, type, gain, delay) {
    if (!actx) return;
    delay = delay || 0;
    var t   = actx.currentTime + delay;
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
    var t   = actx.currentTime + delay;
    var osc = actx.createOscillator();
    var env = actx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env); env.connect(masterGain);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  function noiseLP(cutoff, dur, gain, delay) {
    if (!actx) return;
    delay = delay || 0;
    var t   = actx.currentTime + delay;
    var len = Math.ceil(actx.sampleRate * (dur + 0.02));
    var buf = actx.createBuffer(1, len, actx.sampleRate);
    var dat = buf.getChannelData(0);
    for (var i = 0; i < len; i++) dat[i] = Math.random() * 2 - 1;
    var src  = actx.createBufferSource();
    var filt = actx.createBiquadFilter();
    var env  = actx.createGain();
    src.buffer = buf;
    filt.type  = 'lowpass';
    filt.frequency.value = cutoff;
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt); filt.connect(env); env.connect(masterGain);
    src.start(t); src.stop(t + dur + 0.02);
  }

  function impact(f0, f1, dur, gain, delay) {
    if (!actx) return;
    delay = delay || 0;
    var t   = actx.currentTime + delay;
    var osc = actx.createOscillator();
    var env = actx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.35);
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env); env.connect(masterGain);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  /* ── Sound cues ───────────────────────────────────────────────────────── */
  var sounds = {
    /* WHAM! — sharp ninja-star impact */
    placeX: function () {
      impact(380, 58, 0.18, 0.7);
      noiseLP(2200, 0.07, 0.28);
      beep(1500, 0.15, 'triangle', 0.12);
      beep(2800, 0.09, 'triangle', 0.05, 0.04);
    },

    /* SPLAT! — soft donut drop */
    placeO: function () {
      sweep(220, 80, 0.22, 'sine', 0.55);
      noiseLP(900, 0.12, 0.20);
      beep(440, 0.10, 'triangle', 0.10, 0.05);
    },

    /* Win fanfare — ascending 3-note major chord */
    win: function () {
      beep(523,  0.30, 'triangle', 0.32, 0);      /* C5 */
      beep(659,  0.30, 'triangle', 0.28, 0.12);   /* E5 */
      beep(784,  0.40, 'triangle', 0.26, 0.24);   /* G5 */
      beep(1047, 0.50, 'triangle', 0.22, 0.38);   /* C6 */
      noiseLP(600, 0.06, 0.10);
    },

    /* Draw — descending wah-wah */
    draw: function () {
      sweep(523, 330, 0.35, 'sawtooth', 0.28);
      sweep(330, 220, 0.35, 'sawtooth', 0.22, 0.30);
      sweep(220, 165, 0.35, 'sawtooth', 0.16, 0.55);
    },

    /* UI click — short blip */
    click: function () {
      beep(800, 0.05, 'square', 0.20);
    },

    /* AI thinking — quiet tick-tock */
    aiThink: function () {
      beep(880, 0.06, 'square', 0.08);
      beep(660, 0.06, 'square', 0.08, 0.15);
    }
  };

  /* ── Background music — chill comic-book, rolling scheduler ────────────
     Am → F → C → G → Am → Dm → G → C (32 beats, 8 bars).
     Rolling beat-ahead scheduler for seamless looping.
     Melody picks randomly from chord-tone pools so each pass varies.   */

  var musicGain    = null;
  var musicPlaying = false;
  var musicTimer   = null;
  var MUSIC_VOL    = 0.25;
  var BPM          = 110;
  var BEAT         = 60 / BPM;
  var nextBeat     = 0;
  var beatIdx      = 0;

  var _musicEnabled = true;
  try { _musicEnabled = localStorage.getItem('ttt:music') !== '0'; } catch (_) {}

  /* 8-bar chord cycle (each chord = 4 beats) */
  var CHORDS = [
    { bass: 110, pad: [220,262,330] },   /* Am — A3 C4 E4 */
    { bass: 87,  pad: [175,220,262] },   /* F  — F3 A3 C4 */
    { bass: 131, pad: [262,330,392] },   /* C  — C4 E4 G4 */
    { bass: 98,  pad: [196,247,294] },   /* G  — G3 B3 D4 */
    { bass: 110, pad: [220,262,330] },   /* Am */
    { bass: 147, pad: [294,349,440] },   /* Dm — D4 F4 A4 */
    { bass: 98,  pad: [196,247,392] },   /* G  */
    { bass: 131, pad: [262,330,392] },   /* C  */
  ];

  /* Melody note pools per chord — random pick for variation */
  var MEL_POOLS = [
    [440, 523, 659, 440, 523],           /* Am tones */
    [349, 440, 523, 349, 440],           /* F tones  */
    [523, 659, 784, 523, 659],           /* C tones  */
    [392, 494, 392, 330, 494],           /* G tones  */
    [440, 659, 523, 440, 330],           /* Am varied */
    [294, 349, 440, 523, 349],           /* Dm tones */
    [392, 494, 587, 392, 494],           /* G upper  */
    [523, 659, 784, 523, 659],           /* C resolve */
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
      var chordIdx   = Math.floor((beatIdx % 32) / 4);
      var beatInBar  = beatIdx % 4;
      var ch         = CHORDS[chordIdx];
      var pool       = MEL_POOLS[chordIdx];

      /* Melody — every beat, pick from chord-tone pool */
      var melNote = pool[Math.floor(Math.random() * pool.length)];
      if (Math.random() < 0.10) melNote *= 2;  /* occasional octave sparkle */
      musicNote(melNote, BEAT * 0.55, 'triangle', 0.09, nextBeat);

      /* Bass — on beat 0 of each bar */
      if (beatInBar === 0) {
        musicNote(ch.bass, BEAT * 3.6, 'sine', 0.15, nextBeat);
      }

      /* Chord pads — on beats 0 and 2 */
      if (beatInBar === 0 || beatInBar === 2) {
        ch.pad.forEach(function (f) {
          musicNote(f, BEAT * 1.8, 'triangle', 0.025, nextBeat);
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
    beatIdx  = 0;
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

  /* ── Init audio on first gesture ─────────────────────────────────────── */
  var gestureInit = false;
  function onGesture() {
    if (gestureInit) return;
    if (initAudio()) {
      gestureInit = true;
      if (_musicEnabled && !_muted) startMusic();
      document.removeEventListener('click',      onGesture);
      document.removeEventListener('keydown',    onGesture);
      document.removeEventListener('pointerdown', onGesture);
      document.removeEventListener('touchstart',  onGesture);
      document.removeEventListener('mousemove',   onGesture);
    }
  }
  document.addEventListener('click',      onGesture, { passive: true });
  document.addEventListener('keydown',    onGesture, { passive: true });
  document.addEventListener('pointerdown', onGesture, { passive: true });
  document.addEventListener('touchstart',  onGesture, { passive: true });
  document.addEventListener('mousemove',   onGesture, { passive: true, once: true });

  /* Try immediately — only if the user has already interacted with the page, so we don't
     create a suspended AudioContext (and a console warning) at load */
  setTimeout(function () {
    if (!navigator.userActivation || navigator.userActivation.hasBeenActive) onGesture();
  }, 0);

  /* ── Public API ───────────────────────────────────────────────────────── */
  window.tttSound = {
    play: function (name) {
      if (_muted) return;
      if (!actx) { initAudio(); }
      var fn = sounds[name];
      if (fn) fn();
    },
    setMute: function (val) {
      _muted = !!val;
      try { localStorage.setItem('ttt:muted', _muted ? '1' : '0'); } catch (_) {}
      if (masterGain && actx) {
        masterGain.gain.setTargetAtTime(_muted ? 0 : MASTER_VOL, actx.currentTime, 0.05);
      }
      if (_muted) stopMusic();
      else if (_musicEnabled) startMusic();
    },
    isMuted: function () { return _muted; },
    startMusic: startMusic,
    stopMusic: stopMusic,
    toggleMusic: function () {
      _musicEnabled = !_musicEnabled;
      try { localStorage.setItem('ttt:music', _musicEnabled ? '1' : '0'); } catch (_) {}
      if (_musicEnabled && !_muted) startMusic();
      else stopMusic();
      return _musicEnabled;
    },
    isMusicEnabled: function () { return _musicEnabled; }
  };

}());
