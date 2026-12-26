/* hub/js/hub-audio.js — Phase 4 audio overhaul
   Dramatically improved layered synth cues matching the Phase 3 mini-scenes.
   Keeps: lazy AudioContext init, debounce, window.playHoverSound().
   Adds:  noiseBand / noiseLP / impact primitives, window.playSceneSound(),
          global mute toggle (window.hubAudio), localStorage persistence. */

(function () {
  'use strict';

  var actx        = null;
  var masterGain  = null;
  var lastColor   = null;
  var lastTime    = 0;
  var DEBOUNCE    = 300;
  var MASTER_VOL  = 0.22;

  /* Read mute state early so the UI can reflect it before first gesture */
  var isMuted = false;
  try { isMuted = localStorage.getItem('hub-muted') === '1'; } catch (_) {}

  /* ── AudioContext lazy init ──────────────────────────────────────────── */
  function initAudio() {
    if (actx) {
      if (actx.state === 'suspended') actx.resume();
      return true;
    }
    /* Only create AudioContext after a confirmed user activation */
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;
    try {
      actx       = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = actx.createGain();
      masterGain.gain.value = isMuted ? 0 : MASTER_VOL;
      masterGain.connect(actx.destination);
      return true;
    } catch (_) { return false; }
  }

  /* ── Low-level primitives ────────────────────────────────────────────── */

  /* Plain oscillator with exponential decay */
  function beepAt(freq, dur, type, gain, delay) {
    if (!actx) return;
    delay = delay || 0;
    var t   = actx.currentTime + delay;
    var osc = actx.createOscillator();
    var env = actx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env); env.connect(masterGain);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  /* Oscillator with a frequency glide */
  function sweepAt(f0, f1, dur, type, gain, delay) {
    if (!actx) return;
    delay = delay || 0;
    var t   = actx.currentTime + delay;
    var osc = actx.createOscillator();
    var env = actx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env); env.connect(masterGain);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  /* Unfiltered white noise */
  function noise(dur, gain, delay) {
    if (!actx) return;
    delay = delay || 0;
    var t   = actx.currentTime + delay;
    var len = Math.ceil(actx.sampleRate * (dur + 0.02));
    var buf = actx.createBuffer(1, len, actx.sampleRate);
    var dat = buf.getChannelData(0);
    for (var i = 0; i < len; i++) dat[i] = Math.random() * 2 - 1;
    var src = actx.createBufferSource();
    var env = actx.createGain();
    src.buffer = buf;
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(env); env.connect(masterGain);
    src.start(t); src.stop(t + dur + 0.02);
  }

  /* Bandpass-filtered noise — sibilance, hiss, breath */
  function noiseBand(centerFreq, q, dur, gain, delay) {
    if (!actx) return;
    delay = delay || 0;
    var t   = actx.currentTime + delay;
    var len = Math.ceil(actx.sampleRate * (dur + 0.06));
    var buf = actx.createBuffer(1, len, actx.sampleRate);
    var dat = buf.getChannelData(0);
    for (var i = 0; i < len; i++) dat[i] = Math.random() * 2 - 1;
    var src  = actx.createBufferSource();
    var filt = actx.createBiquadFilter();
    var env  = actx.createGain();
    src.buffer          = buf;
    filt.type           = 'bandpass';
    filt.frequency.value = centerFreq;
    filt.Q.value        = q;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.07);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt); filt.connect(env); env.connect(masterGain);
    src.start(t); src.stop(t + dur + 0.06);
  }

  /* Low-pass-filtered noise — body thud, rumble, rattle burst */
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
    src.buffer           = buf;
    filt.type            = 'lowpass';
    filt.frequency.value = cutoff;
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt); filt.connect(env); env.connect(masterGain);
    src.start(t); src.stop(t + dur + 0.02);
  }

  /* Pitched impact: fast frequency drop (kick / stamp thump) */
  function impact(startFreq, endFreq, dur, gain, delay) {
    if (!actx) return;
    delay = delay || 0;
    var t   = actx.currentTime + delay;
    var osc = actx.createOscillator();
    var env = actx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur * 0.35);
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env); env.connect(masterGain);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  /* ── Per-game hover cues ─────────────────────────────────────────────── */
  var sounds = {

    /* ── SNAKE — genuinely scary ────────────────────────────────────────
       Tritone bass drone (the "devil's interval" — most dissonant pairing)
       + sibilant bandpass hiss + rattlesnake burst sequence + pitch fall  */
    green: function () {
      /* Tritone drone: E1 (41.2 Hz) and Bb1 (58.3 Hz) */
      beepAt(41.2, 2.6, 'sine',     0.38);
      beepAt(58.3, 2.6, 'sine',     0.24);

      /* Slow, dread-building pitch fall */
      sweepAt(180, 38, 2.4, 'sawtooth', 0.07);

      /* Sibilant hiss — dual bandpass layers */
      noiseBand(4500, 1.8, 2.4, 0.30);
      noiseBand(2200, 1.2, 2.0, 0.14, 0.08);

      /* Rattlesnake tail: 14 rapid low-pass noise bursts at ~90 ms intervals */
      for (var i = 0; i < 14; i++) {
        noiseLP(1100, 0.048, 0.20, i * 0.09);
      }
    },

    /* ── TIC-TAC-TOE — ink-stamp WHAM impact ────────────────────────── */
    red: function () {
      impact(340, 52, 0.20, 0.72);          /* main thump */
      noise(0.07, 0.26);                     /* noise burst on impact */
      beepAt(1400, 0.18, 'triangle', 0.13); /* metallic ring */
      beepAt(2800, 0.10, 'triangle', 0.06); /* high overtone shimmer */
    },

    /* ── MINESWEEPER — tense heartbeat lub-dub + tick ────────────────── */
    orange: function () {
      impact(120, 42, 0.18, 0.55);           /* lub */
      impact(100, 36, 0.14, 0.42, 0.18);     /* dub */
      noiseLP(600, 0.06, 0.20);              /* body thud */
      beepAt(1800, 0.018, 'square', 0.20, 0.40); /* tick */
    },

    /* ── MEMORY CARDS — card riffle + whoosh ─────────────────────────── */
    purple: function () {
      /* Rapid-fire card clicks (riffle sound) */
      for (var j = 0; j < 14; j++) {
        beepAt(1600 + j * 55, 0.013, 'square', 0.12, j * 0.017);
      }
      sweepAt(2800, 300, 0.36, 'sine', 0.11, 0.07);
      noise(0.10, 0.06, 0.04);
    },

    /* ── 2048 — bright coin-chime arpeggio ───────────────────────────── */
    gold: function () {
      beepAt(523,  0.24, 'triangle', 0.28, 0);     /* C5 */
      beepAt(659,  0.24, 'triangle', 0.26, 0.10);  /* E5 */
      beepAt(784,  0.28, 'triangle', 0.24, 0.20);  /* G5 */
      beepAt(1047, 0.32, 'triangle', 0.22, 0.31);  /* C6 */
      beepAt(2093, 0.18, 'triangle', 0.08, 0.36);  /* C7 shimmer */
      noise(0.04, 0.05);
    },

    /* ── BREAKOUT — clean crisp "pock" ──────────────────────────────── */
    cyan: function () {
      impact(560, 240, 0.08, 0.55);
      beepAt(240, 0.06, 'square',   0.28);
      noise(0.03, 0.10);
    },

    /* ── TETRIS — block-drop thunk ───────────────────────────────────── */
    blue: function () {
      impact(200, 65, 0.13, 0.48);
      beepAt(130, 0.10, 'square', 0.26);
      beepAt(390, 0.05, 'square', 0.13, 0.06);
      noise(0.04, 0.09);
    },

    /* ── DOTS & BOXES — pencil scratch + box-claim ding ──────────────── */
    lime: function () {
      noiseBand(3200, 2.5, 0.07, 0.10);
      noiseBand(2600, 2.5, 0.07, 0.08, 0.09);
      beepAt(784,  0.16, 'triangle', 0.22, 0.18);  /* G5 */
      beepAt(1175, 0.20, 'triangle', 0.16, 0.24);  /* D6 */
    },

    /* ── SHAMBLE TOWN — zombie groan + goo splat ──────────────────────── */
    ash: function () {
      beepAt(110, 0.30, 'sawtooth', 0.12);
      beepAt(98,  0.30, 'sawtooth', 0.10, 0.12);
      noiseBand(1800, 1.5, 0.08, 0.14, 0.32);
    },

    /* ── TIDEPOOL TUMBLE — rising bubble pops ─────────────────────────── */
    fuchsia: function () {
      beepAt(523, 0.09, 'sine', 0.2);
      beepAt(659, 0.09, 'sine', 0.18, 0.07);
      beepAt(784, 0.12, 'triangle', 0.18, 0.14);
      noiseBand(3000, 2, 0.05, 0.08, 0.02);
    },

    /* ── PEST PATROL — pebble pings + a happy garden chime ─────────────── */
    clay: function () {
      beepAt(330, 0.08, 'triangle', 0.18);
      beepAt(392, 0.08, 'triangle', 0.18, 0.09);
      beepAt(523, 0.16, 'triangle', 0.20, 0.18);
      noiseBand(2400, 2, 0.05, 0.08, 0.30);
    },

    /* ── PORCHLIGHT STORIES — doorbell and a warm chord ────────────────── */
    porch: function () {
      beepAt(784, 0.18, 'sine', 0.2);
      beepAt(622, 0.28, 'sine', 0.2, 0.14);
      beepAt(311, 0.3, 'triangle', 0.1, 0.14);
      beepAt(392, 0.3, 'triangle', 0.1, 0.14);
    },

    /* ── BRAMBLE BEE — two wingbeats and a sparkle ─────────────────────── */
    honey: function () {
      beepAt(196, 0.09, 'sawtooth', 0.09);
      beepAt(247, 0.09, 'sawtooth', 0.09, 0.09);
      beepAt(988, 0.12, 'triangle', 0.18, 0.2);
      beepAt(1319, 0.18, 'sine', 0.16, 0.28);
    },

    /* ── BAZAAR BREACH — a short burst and a bomb beep ─────────────────── */
    breach: function () {
      noiseBand(1400, 1.2, 0.14, 0.32, 0.0);
      noiseBand(1400, 1.2, 0.14, 0.28, 0.09);
      noiseBand(1400, 1.2, 0.14, 0.26, 0.18);
      beepAt(1760, 0.09, 'square', 0.08, 0.36);
    },

    /* ── SNOWBELL COVE — a little run of sleigh bells ──────────────────── */
    frost: function () {
      beepAt(1175, 0.14, 'sine', 0.18);
      beepAt(1480, 0.14, 'sine', 0.16, 0.09);
      beepAt(1760, 0.3, 'sine', 0.16, 0.18);
      noiseBand(5200, 3, 0.04, 0.2, 0.0);
    },

    /* ── NINTH BELL — two hits and a deep bell ────────────────────────── */
    crimson: function () {
      beepAt(130, 0.09, 'square', 0.18);
      beepAt(98, 0.11, 'square', 0.18, 0.1);
      beepAt(392, 0.6, 'sine', 0.2, 0.22);
      beepAt(587, 0.5, 'sine', 0.1, 0.22);
    },

    /* ── BYTE BENCH — the one short beep of a PC that starts ──────────── */
    circuit: function () {
      noiseBand(2400, 4, 0.05, 0.05, 0.0);
      beepAt(988, 0.14, 'square', 0.12, 0.07);
    },

    /* ── BRIGHT SPARKS — a quiz-show ta-da ────────────────────────────── */
    spark: function () {
      beepAt(523, 0.1, 'triangle', 0.18);
      beepAt(659, 0.1, 'triangle', 0.18, 0.09);
      beepAt(1046, 0.28, 'triangle', 0.2, 0.18);
      noiseBand(5000, 3, 0.03, 0.12, 0.18);
    },

    /* ── DUEL PARTY — two quick bumps and a bell ──────────────────────── */
    duel: function () {
      beepAt(160, 0.08, 'sine', 0.26);
      beepAt(220, 0.08, 'sine', 0.26, 0.1);
      beepAt(1175, 0.22, 'sine', 0.16, 0.2);
      noiseBand(1800, 2, 0.05, 0.08, 0.0);
    }
  };

  /* ── Scene-specific audio events ─────────────────────────────────────── */
  var sceneEvents = {

    /* Minesweeper BOOM! — called by scenes.js at 2.5 s */
    'orange:boom': function () {
      noiseLP(900, 0.55, 0.85);            /* main blast body */
      noise(0.38, 0.28);                   /* broadband crack */
      impact(320, 18, 0.90, 0.95);         /* deep sub-punch */
      beepAt(55, 0.55, 'sawtooth', 0.32);  /* low rumble tail */
      beepAt(820, 0.45, 'triangle', 0.09, 0.08); /* ringing aftermath */
    },

    /* Breakout brick hit — called per brick shatter */
    'cyan:hit': function () {
      impact(480, 200, 0.065, 0.44);
      noise(0.026, 0.09);
    },

    /* 2048 merge chime — called when big tile appears */
    'gold:merge': function () {
      beepAt(1047, 0.26, 'triangle', 0.30);        /* C6 */
      beepAt(1319, 0.22, 'triangle', 0.24, 0.05);  /* E6 */
      beepAt(1568, 0.20, 'triangle', 0.18, 0.11);  /* G6 */
      noise(0.03, 0.07);
    }
  };

  /* ── Public API ──────────────────────────────────────────────────────── */

  /* Called by main.js on card mouseenter — hover is NOT a user gesture,
     so never create AudioContext here; just use it if already initialised */
  window.playHoverSound = function (color) {
    if (isMuted || !actx) return;
    var now = Date.now();
    if (color === lastColor && now - lastTime < DEBOUNCE) return;
    lastColor = color;
    lastTime  = now;
    var fn = sounds[color];
    if (fn) fn();
  };

  /* Called by scenes.js at key scene moments */
  window.playSceneSound = function (color, event) {
    if (isMuted || !actx) return;
    var fn = sceneEvents[color + ':' + event];
    if (fn) fn();
  };

  /* ── Background Music — procedural chiptune, rolling scheduler ────────
     Cheerful progression: C → F → G → Am (32 beats, 8 bars).
     Rolling beat-ahead scheduler (like snake) for seamless looping.
     Melody varies each pass so there's no audible "restart".           */

  var musicGain    = null;
  var musicPlaying = false;
  var musicTimer   = null;
  var MUSIC_VOL    = 0.30;
  var BPM          = 128;
  var BEAT         = 60 / BPM;
  var nextBeat     = 0;
  var beatIdx      = 0;

  /* 8-bar chord cycle (each chord = 4 beats) */
  var CHORDS = [
    { bass: 131, pad: [262,330,392] },   /* C  — C4 E4 G4 */
    { bass: 175, pad: [349,440,523] },   /* F  — F4 A4 C5 */
    { bass: 196, pad: [392,494,587] },   /* G  — G4 B4 D5 */
    { bass: 110, pad: [220,262,330] },   /* Am — A3 C4 E4 */
    { bass: 131, pad: [262,330,392] },   /* C  */
    { bass: 175, pad: [349,440,523] },   /* F  */
    { bass: 196, pad: [392,494,587] },   /* G  */
    { bass: 131, pad: [262,330,392] },   /* C  */
  ];

  /* Melody note pools per chord — pick randomly for variation */
  var MEL_POOLS = [
    [523, 659, 784, 523, 659],           /* C chord tones */
    [698, 880, 698, 523, 880],           /* F chord tones */
    [784, 988, 784, 659, 988],           /* G chord tones */
    [440, 523, 659, 440, 523],           /* Am chord tones */
    [523, 784, 1047, 659, 784],          /* C upper */
    [698, 523, 880, 698, 440],           /* F varied */
    [784, 659, 988, 587, 784],           /* G varied */
    [523, 659, 784, 523, 659],           /* C resolve */
  ];

  function musicOsc(freq, dur, type, gain, t) {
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
      /* Occasional octave shift for sparkle */
      if (Math.random() < 0.12) melNote *= 2;
      musicOsc(melNote, BEAT * 0.6, 'triangle', 0.11, nextBeat);

      /* Bass — on beat 0 of each bar */
      if (beatInBar === 0) {
        musicOsc(ch.bass, BEAT * 3.6, 'sine', 0.17, nextBeat);
      }

      /* Chord pads — on beats 0 and 2 */
      if (beatInBar === 0 || beatInBar === 2) {
        ch.pad.forEach(function (f) {
          musicOsc(f, BEAT * 1.8, 'triangle', 0.035, nextBeat);
        });
      }

      nextBeat += BEAT;
      beatIdx++;
    }

    musicTimer = setTimeout(scheduleBeat, 60);
  }

  function startMusic() {
    if (musicPlaying || isMuted) return;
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

  /* Mute toggle */
  window.hubAudio = {
    setMute: function (val) {
      isMuted = !!val;
      try { localStorage.setItem('hub-muted', isMuted ? '1' : '0'); } catch (_) {}
      if (masterGain) {
        masterGain.gain.setTargetAtTime(
          isMuted ? 0 : MASTER_VOL,
          actx.currentTime,
          0.05
        );
      }
      if (isMuted) stopMusic();
      else startMusic();
    },
    getMute: function () { return isMuted; },
    startMusic: startMusic,
    stopMusic: stopMusic
  };

  /* Start music on first meaningful user gesture.
     Browsers require a user-activation event (click/key/touch) before
     AudioContext can be created. We listen broadly so the very first
     interaction triggers audio — including mousemove as a best-effort
     attempt (works in some browsers, harmlessly ignored in others).   */
  var musicStarted = false;
  function onGesture() {
    initAudio();
    if (!musicStarted && !isMuted && actx) {
      musicStarted = true;
      startMusic();
    }
    if (actx) {
      document.removeEventListener('click',      onGesture);
      document.removeEventListener('keydown',     onGesture);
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

  /* Try immediately — works when the user already has activation
     (e.g. navigated here via a click on a previous page)             */
  setTimeout(function () { onGesture(); }, 0);

})();
