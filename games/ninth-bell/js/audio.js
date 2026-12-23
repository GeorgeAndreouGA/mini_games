// All sound is made on the spot with WebAudio: hits, spells, bells and the music.

export function createAudio(prefs) {
  let ctx = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
  let track = '', timer = 0, step = 0, nextAt = 0;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createDynamicsCompressor();
    master.connect(ctx.destination);
    sfxBus = ctx.createGain();
    musicBus = ctx.createGain();
    sfxBus.connect(master);
    musicBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    volumes();
    if (track) start();
    return ctx;
  }

  function volumes() {
    if (!ctx) return;
    sfxBus.gain.value = prefs.sound ? 0.9 : 0;
    musicBus.gain.value = prefs.music ? 0.42 : 0;
  }

  function tone(freq, dur, { type = 'square', vol = 0.2, to = 0, when = 0, bus = sfxBus, attack = 0.004 } = {}) {
    const t = when || ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function noise(dur, { vol = 0.2, type = 'lowpass', freq = 1200, to = 0, q = 0.8, when = 0, bus = sfxBus } = {}) {
    const t = when || ctx.currentTime;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }

  const bell = (f, dur, vol, when = 0) => {
    [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.9, 0.12]].forEach(([m, v]) => tone(f * m, dur / (0.6 + m * 0.4), { type: 'sine', vol: vol * v, when }));
  };

  const SFX = {
    hit() { noise(0.09, { vol: 0.5, freq: 2600, to: 400 }); tone(170, 0.11, { type: 'sine', vol: 0.55, to: 60 }); },
    heavy() { noise(0.2, { vol: 0.75, freq: 1800, to: 160 }); tone(120, 0.24, { type: 'sine', vol: 0.8, to: 36 }); tone(70, 0.18, { type: 'triangle', vol: 0.4, to: 30 }); },
    block() { tone(520, 0.07, { vol: 0.16, to: 300 }); noise(0.06, { vol: 0.25, type: 'highpass', freq: 3000 }); },
    whiff() { noise(0.1, { vol: 0.12, type: 'bandpass', freq: 500, to: 1800, q: 2 }); },
    swing() { noise(0.17, { vol: 0.2, type: 'bandpass', freq: 300, to: 1500, q: 2 }); },
    jump() { tone(190, 0.12, { type: 'triangle', vol: 0.16, to: 420 }); },
    dash() { noise(0.14, { vol: 0.14, type: 'bandpass', freq: 900, to: 300 }); },
    thud() { tone(90, 0.16, { type: 'sine', vol: 0.55, to: 40 }); noise(0.14, { vol: 0.3, freq: 500 }); },
    fire() { noise(0.5, { vol: 0.35, type: 'bandpass', freq: 700, to: 2400, q: 0.7 }); tone(140, 0.4, { type: 'sawtooth', vol: 0.14, to: 320 }); },
    ice() { [1760, 2350, 2960].forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.1, when: ctx.currentTime + i * 0.035 })); noise(0.25, { vol: 0.16, type: 'highpass', freq: 4000 }); },
    knife() { tone(2400, 0.09, { type: 'triangle', vol: 0.12, to: 900 }); noise(0.1, { vol: 0.2, type: 'highpass', freq: 3500 }); },
    ring() { bell(392, 1.0, 0.22); },
    crescent() { noise(0.35, { vol: 0.35, type: 'bandpass', freq: 2200, to: 400, q: 1.5 }); tone(330, 0.3, { type: 'sawtooth', vol: 0.1, to: 90 }); },
    water() { noise(0.4, { vol: 0.35, freq: 900, to: 220, q: 4 }); tone(300, 0.3, { type: 'sine', vol: 0.18, to: 700 }); },
    orb() { tone(80, 0.5, { type: 'sawtooth', vol: 0.2, to: 200 }); noise(0.5, { vol: 0.2, freq: 400 }); },
    quake() { tone(60, 0.5, { type: 'sine', vol: 0.7, to: 28 }); noise(0.45, { vol: 0.45, freq: 300, to: 60 }); },
    vanish() { tone(900, 0.2, { type: 'sine', vol: 0.18, to: 120 }); noise(0.2, { vol: 0.14, type: 'bandpass', freq: 1800, to: 200 }); },
    counter() { bell(1046, 0.5, 0.22); noise(0.1, { vol: 0.3, type: 'highpass', freq: 2500 }); },
    super() { tone(110, 0.7, { type: 'sawtooth', vol: 0.3, to: 880 }); noise(0.7, { vol: 0.3, type: 'bandpass', freq: 300, to: 3000 }); bell(523, 0.9, 0.2); },
    round() { bell(294, 1.2, 0.34); },
    fight() { bell(440, 0.8, 0.34); noise(0.25, { vol: 0.3, freq: 2000, to: 200 }); },
    ko() { bell(147, 2.2, 0.5); tone(70, 0.9, { type: 'sine', vol: 0.6, to: 30 }); noise(0.5, { vol: 0.4, freq: 700, to: 80 }); },
    finish() { [196, 185, 175].forEach((f, i) => bell(f, 1.4, 0.3, ctx.currentTime + i * 0.3)); },
    rite() { tone(40, 2.2, { type: 'sawtooth', vol: 0.25, to: 160 }); noise(2.0, { vol: 0.25, type: 'bandpass', freq: 150, to: 2500 }); },
    ui() { tone(660, 0.05, { vol: 0.08 }); },
    ok() { tone(660, 0.06, { vol: 0.1 }); tone(990, 0.09, { vol: 0.1, when: ctx.currentTime + 0.05 }); },
    back() { tone(440, 0.08, { vol: 0.1, to: 260 }); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, { vol: 0.12, when: ctx.currentTime + i * 0.12 })); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, { type: 'triangle', vol: 0.18, when: ctx.currentTime + i * 0.16 })); },
    type() { tone(880, 0.018, { vol: 0.03 }); }
  };

  /* ── music: a small step sequencer with a different song per place ── */
  const SONGS = {
    menu: { bpm: 92, root: 45, scale: [0, 2, 3, 5, 7, 8, 10], prog: [0, 5, 3, 4], seed: 3, drums: 1, lead: 'triangle' },
    story: { bpm: 74, root: 43, scale: [0, 2, 3, 5, 7, 8, 11], prog: [0, 3, 5, 4], seed: 11, drums: 0, lead: 'sine' },
    keep: { bpm: 128, root: 45, scale: [0, 1, 5, 7, 8], prog: [0, 0, 3, 2], seed: 21, drums: 2, lead: 'square' },
    pass: { bpm: 112, root: 40, scale: [0, 2, 3, 7, 8], prog: [0, 3, 1, 4], seed: 33, drums: 1, lead: 'triangle' },
    forge: { bpm: 140, root: 38, scale: [0, 1, 3, 5, 6, 8, 10], prog: [0, 0, 1, 0], seed: 41, drums: 3, lead: 'sawtooth' },
    market: { bpm: 124, root: 47, scale: [0, 3, 5, 6, 7, 10], prog: [0, 3, 0, 4], seed: 57, drums: 2, lead: 'square' },
    bells: { bpm: 108, root: 48, scale: [0, 2, 4, 7, 9], prog: [0, 3, 4, 2], seed: 63, drums: 1, lead: 'triangle' },
    shrine: { bpm: 96, root: 42, scale: [0, 2, 3, 7, 9], prog: [0, 4, 3, 1], seed: 77, drums: 1, lead: 'sine' },
    throne: { bpm: 150, root: 36, scale: [0, 1, 4, 5, 7, 8, 11], prog: [0, 1, 0, 6], seed: 91, drums: 3, lead: 'sawtooth' }
  };
  const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
  const melodies = {};
  function melodyFor(name) {
    if (melodies[name]) return melodies[name];
    let s = SONGS[name].seed;
    const r = () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 4294967296; };
    const motif = () => {
      const out = [];
      let n = 4 + Math.floor(r() * 3);
      for (let i = 0; i < 16; i++) {
        if (i % 2 === 0 && r() < 0.6) { n = Math.max(0, Math.min(11, n + Math.floor(r() * 5) - 2)); out.push(n); }
        else out.push(-1);
      }
      return out;
    };
    const a = motif(), b = motif(), c = motif();
    return (melodies[name] = [...a, ...b, ...a, ...c]);
  }

  function note(song, degree, octave) {
    const n = song.scale.length;
    return song.root + song.scale[((degree % n) + n) % n] + 12 * (Math.floor(degree / n) + octave);
  }

  function play(at) {
    const song = SONGS[track];
    const beat = 60 / song.bpm / 4;
    const bar = Math.floor(step / 16) % 4, i = step % 16;
    const chord = song.prog[bar];
    if (i % 4 === 0 || (song.drums >= 2 && i % 8 === 6)) tone(hz(note(song, chord, 0)), beat * 2.2, { type: 'triangle', vol: 0.3, when: at, bus: musicBus });
    if (i === 0) for (const d of [0, 2, 4]) tone(hz(note(song, chord + d, 1)), beat * 15, { type: 'sine', vol: 0.055, when: at, bus: musicBus, attack: 0.2 });
    const m = melodyFor(track)[step % 64];
    const phrase = Math.floor(step / 64) % 4;
    if (m >= 0 && phrase !== 0) tone(hz(note(song, m + (phrase === 3 ? chord : 0), 2)), beat * 1.8, { type: song.lead, vol: song.lead === 'sine' || song.lead === 'triangle' ? 0.11 : 0.045, when: at, bus: musicBus });
    if (song.drums) {
      if (i % 8 === 0 || (song.drums >= 3 && i % 8 === 3)) tone(110, 0.13, { type: 'sine', vol: 0.42, to: 38, when: at, bus: musicBus });
      if (song.drums >= 2 && i % 8 === 4) noise(0.12, { vol: 0.2, type: 'bandpass', freq: 1800, when: at, bus: musicBus });
      if (i % (song.drums >= 2 ? 2 : 4) === (song.drums >= 2 ? 0 : 2)) noise(0.035, { vol: 0.07, type: 'highpass', freq: 6000, when: at, bus: musicBus });
    }
    step++;
  }

  function start() {
    clearInterval(timer);
    if (!ctx || !track) return;
    step = 0;
    nextAt = ctx.currentTime + 0.1;
    timer = setInterval(() => {
      if (!ctx || ctx.state !== 'running') return;
      if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
      while (nextAt < ctx.currentTime + 0.3) {
        if (prefs.music && !document.hidden) play(nextAt);
        else step++;
        nextAt += 60 / SONGS[track].bpm / 4;
      }
    }, 80);
  }

  return {
    unlock() { ensure(); },
    sfx(name) {
      if (!ctx || !prefs.sound || ctx.state !== 'running' || !SFX[name]) return;
      SFX[name]();
    },
    music(name) {
      if (name === track) return;
      track = SONGS[name] ? name : '';
      clearInterval(timer);
      if (ctx) start();
    },
    refresh: volumes
  };
}
