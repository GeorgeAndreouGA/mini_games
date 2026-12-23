// Every sound is synthesised here; the game ships no audio files.

const GUNS = {
  p9: { body: 1700, tail: 0.16, thump: 180, gain: 0.55 },
  smg: { body: 2400, tail: 0.12, thump: 150, gain: 0.5 },
  ak: { body: 1100, tail: 0.3, thump: 120, gain: 0.85 },
  m4: { body: 1900, tail: 0.22, thump: 140, gain: 0.7 },
  awp: { body: 800, tail: 0.75, thump: 75, gain: 1 }
};

export function createSound() {
  let context = null;
  let master = null;
  let noise = null;
  let volume = 0.7;
  const ear = { x: 0, z: 0, yaw: 0 };
  let weather = null;
  let bed = []; // the running ambience

  /** Looping rain or wind, chosen by the weather. */
  function ambience(kind) {
    weather = kind;
    for (const node of bed) node.stop();
    bed = [];
    const spec = {
      rain: { type: 'bandpass', freq: 2600, q: 0.4, gain: 0.16 },
      sandstorm: { type: 'bandpass', freq: 520, q: 0.9, gain: 0.34, sway: 280 },
      snow: { type: 'lowpass', freq: 360, q: 0.8, gain: 0.13, sway: 130 },
      fog: { type: 'lowpass', freq: 240, q: 0.5, gain: 0.08, sway: 60 }
    }[kind];
    if (!context || !spec) return;
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = spec.type;
    filter.frequency.value = spec.freq;
    filter.Q.value = spec.q;
    const level = context.createGain();
    level.gain.value = spec.gain;
    source.connect(filter);
    filter.connect(level);
    level.connect(master);
    source.start();
    bed.push(source);
    if (!spec.sway) return;
    // Gusts: the filter wanders up and down.
    const gust = context.createOscillator();
    gust.frequency.value = 0.13;
    const depth = context.createGain();
    depth.gain.value = spec.sway;
    gust.connect(depth);
    depth.connect(filter.frequency);
    gust.start();
    bed.push(gust);
  }

  function start() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return;
    }
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    context = new Context();
    const squash = context.createDynamicsCompressor();
    squash.threshold.value = -14;
    squash.ratio.value = 5;
    master = context.createGain();
    master.gain.value = volume;
    master.connect(squash);
    squash.connect(context.destination);
    noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    ambience(weather);
  }

  /** Where a sound at `pos` lands: { out, level, far }, or null when out of earshot. */
  function place(pos, range) {
    if (!context || !volume) return null;
    let level = 1;
    let pan = 0;
    let far = 0;
    if (pos) {
      const dx = pos.x - ear.x;
      const dz = pos.z - ear.z;
      const distance = Math.hypot(dx, dz);
      if (distance > range) return null;
      level = Math.min(1, 1 / (1 + distance * 0.11)) * (1 - distance / range);
      far = distance / range;
      if (distance > 0.5) pan = Math.max(-0.85, Math.min(0.85, (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / distance));
    }
    const out = context.createGain();
    out.gain.value = level;
    if (context.createStereoPanner) {
      const panner = context.createStereoPanner();
      panner.pan.value = pan;
      out.connect(panner);
      panner.connect(master);
    } else out.connect(master);
    return { out, far };
  }

  function hiss(out, { at = 0, length, type = 'lowpass', from, to = from, q = 0.8, gain, attack = 0.002 }) {
    const t = context.currentTime + at;
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + length);
    const level = context.createGain();
    level.gain.setValueAtTime(0.0001, t);
    level.gain.exponentialRampToValueAtTime(gain, t + attack);
    level.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.connect(filter);
    filter.connect(level);
    level.connect(out);
    source.start(t, Math.random() * 1.2);
    source.stop(t + length + 0.05);
  }

  function tone(out, { at = 0, length, type = 'sine', from, to = from, gain, attack = 0.004 }) {
    const t = context.currentTime + at;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + length);
    const level = context.createGain();
    level.gain.setValueAtTime(0.0001, t);
    level.gain.exponentialRampToValueAtTime(gain, t + attack);
    level.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(level);
    level.connect(out);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  const play = (pos, range, build) => {
    const spot = place(pos, range);
    if (spot) build(spot.out, spot.far);
  };

  return {
    start,
    ambience,

    setVolume(value) {
      volume = value;
      if (master) master.gain.value = value;
    },

    listen(pos, yaw) {
      ear.x = pos.x;
      ear.z = pos.z;
      ear.yaw = yaw;
    },

    gun(weapon, pos) {
      const g = GUNS[weapon] || GUNS.p9;
      play(pos, 90, (out, far) => {
        const muffle = 1 - far * 0.75;
        hiss(out, { length: 0.05, type: 'highpass', from: 2500, gain: g.gain * 0.5 * muffle });
        hiss(out, { length: g.tail, from: g.body * 3 * muffle, to: 200, gain: g.gain });
        tone(out, { length: 0.12, type: 'triangle', from: g.thump, to: 45, gain: g.gain });
        // The slap coming back off the walls.
        hiss(out, { at: 0.07, length: g.tail * 1.8, from: 900 * muffle, to: 150, gain: g.gain * 0.16, attack: 0.03 });
      });
    },

    step(pos, mine) {
      play(pos, 22, (out) => hiss(out, { length: 0.09, from: 620 + Math.random() * 200, to: 120, gain: mine ? 0.11 : 0.42 }));
    },

    land(pos) {
      play(pos, 25, (out) => hiss(out, { length: 0.16, from: 500, to: 90, gain: 0.5 }));
    },

    reload(pos, seconds) {
      play(pos, 14, (out) => {
        for (const [at, pitch] of [[0.15, 2200], [seconds * 0.55, 1500], [seconds * 0.82, 3000]]) {
          hiss(out, { at, length: 0.06, type: 'bandpass', from: pitch, q: 4, gain: 0.5 });
        }
      });
    },

    draw() {
      play(null, 0, (out) => hiss(out, { length: 0.12, type: 'bandpass', from: 1300, to: 2400, q: 3, gain: 0.2 }));
    },

    dry() {
      play(null, 0, (out) => hiss(out, { length: 0.04, type: 'bandpass', from: 3200, q: 6, gain: 0.45 }));
    },

    swing(pos, hit) {
      play(pos, 14, (out) => {
        hiss(out, { length: 0.16, type: 'bandpass', from: 700, to: 2600, q: 2, gain: 0.3, attack: 0.05 });
        if (hit) hiss(out, { at: 0.1, length: 0.12, from: 900, to: 150, gain: 0.6 });
      });
    },

    impact(pos, kind) {
      play(pos, 24, (out) => {
        if (kind === 'metal') tone(out, { length: 0.25, type: 'triangle', from: 1800 + Math.random() * 900, to: 900, gain: 0.18 });
        hiss(out, { length: 0.07, type: 'bandpass', from: kind === 'wood' ? 700 : 2100, q: 1.5, gain: 0.3 });
      });
    },

    hitMarker(head) {
      play(null, 0, (out) => {
        if (head) {
          tone(out, { length: 0.22, from: 2400, to: 2100, gain: 0.3 });
          tone(out, { length: 0.16, from: 3600, gain: 0.14 });
        } else tone(out, { length: 0.06, type: 'square', from: 1100, to: 800, gain: 0.09 });
      });
    },

    hurt() {
      play(null, 0, (out) => {
        hiss(out, { length: 0.14, from: 800, to: 100, gain: 0.55 });
        tone(out, { length: 0.14, type: 'sawtooth', from: 160, to: 80, gain: 0.14 });
      });
    },

    bounce(pos) {
      play(pos, 25, (out) => tone(out, { length: 0.07, type: 'triangle', from: 900, to: 500, gain: 0.22 }));
    },

    explosion(pos, big) {
      play(pos, big ? 200 : 90, (out) => {
        tone(out, { length: big ? 1.4 : 0.6, from: big ? 70 : 100, to: 24, gain: 1.2 });
        hiss(out, { length: big ? 2.2 : 0.9, from: 2600, to: 60, gain: 1.1 });
      });
    },

    smokePop(pos) {
      play(pos, 40, (out) => hiss(out, { length: 1.6, type: 'bandpass', from: 2600, to: 900, q: 0.6, gain: 0.3, attack: 0.08 }));
    },

    flashBang(pos, deafness) {
      play(pos, 70, (out) => {
        hiss(out, { length: 0.2, type: 'highpass', from: 1500, gain: 0.9 });
        tone(out, { length: 0.15, from: 220, to: 60, gain: 0.8 });
      });
      if (deafness > 0.4) play(null, 0, (out) => tone(out, { length: deafness, from: 3700, to: 3500, gain: 0.12 }));
    },

    beep(pos, urgent) {
      play(pos, 45, (out) => tone(out, { length: 0.09, type: 'square', from: urgent ? 2500 : 1900, gain: 0.2 }));
    },

    planting(pos) {
      play(pos, 30, (out) => {
        for (let i = 0; i < 7; i++) tone(out, { at: i * 0.4, length: 0.05, type: 'square', from: 1200 + i * 90, gain: 0.12 });
      });
    },

    defusing(pos) {
      play(pos, 30, (out) => {
        for (let i = 0; i < 4; i++) hiss(out, { at: i * 0.25, length: 0.08, type: 'bandpass', from: 2600, q: 5, gain: 0.4 });
      });
    },

    buy() {
      play(null, 0, (out) => {
        tone(out, { length: 0.07, type: 'triangle', from: 660, gain: 0.2 });
        tone(out, { at: 0.07, length: 0.1, type: 'triangle', from: 990, gain: 0.2 });
      });
    },

    deny() {
      play(null, 0, (out) => tone(out, { length: 0.14, type: 'square', from: 180, to: 150, gain: 0.14 }));
    },

    /** A short sting: rising when your side takes the round, falling if not. */
    sting(won) {
      play(null, 0, (out) => {
        const notes = won ? [392, 523, 659, 784] : [392, 330, 262, 196];
        notes.forEach((f, i) => tone(out, { at: i * 0.13, length: i === 3 ? 0.7 : 0.22, type: 'triangle', from: f, gain: 0.22 }));
      });
    },

    bombPlanted() {
      play(null, 0, (out) => {
        tone(out, { length: 0.3, type: 'sawtooth', from: 320, gain: 0.14 });
        tone(out, { at: 0.34, length: 0.3, type: 'sawtooth', from: 320, gain: 0.14 });
      });
    }
  };
}
