// Every sound is made here with Web Audio: no files.

let ctx = null;
let master = null;
let hum = null;
let volume = 0.7;

function ready() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return true;
}

export function unlock() { if (volume > 0) ready(); }
export function setVolume(v) {
  volume = v;
  if (master) master.gain.value = v;
  if (!v) fans(false);
}

function tone(freq, dur, { type = 'sine', gain = 0.2, at = 0, to } = {}) {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

let noiseBuffer = null;
function noiseSource() {
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource();
  s.buffer = noiseBuffer;
  s.loop = true;
  return s;
}
function noise(dur, { freq = 1200, q = 1, gain = 0.2, type = 'bandpass', at = 0, to } = {}) {
  const t = ctx.currentTime + at;
  const s = noiseSource();
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t);
  s.stop(t + dur + 0.02);
}

const SOUNDS = {
  click: () => tone(720, 0.05, { type: 'triangle', gain: 0.1 }),
  screw: () => { tone(150, 0.2, { type: 'sawtooth', gain: 0.07, to: 260 }); noise(0.2, { freq: 2600, q: 4, gain: 0.06 }); },
  place: () => { noise(0.07, { freq: 500, gain: 0.3 }); tone(180, 0.1, { gain: 0.18, to: 90 }); },
  snap: () => { noise(0.04, { freq: 3200, q: 2, gain: 0.35 }); noise(0.05, { freq: 1800, q: 2, gain: 0.3, at: 0.07 }); },
  plug: () => { noise(0.05, { freq: 1500, q: 3, gain: 0.3 }); tone(330, 0.06, { type: 'square', gain: 0.05 }); },
  pull: () => noise(0.14, { freq: 900, to: 300, gain: 0.2 }),
  squish: () => noise(0.25, { freq: 380, to: 140, q: 6, gain: 0.35, type: 'lowpass' }),
  air: () => noise(0.45, { freq: 3500, to: 1200, q: 0.6, gain: 0.25 }),
  beep: () => tone(1040, 0.14, { type: 'square', gain: 0.08 }),
  longbeep: () => tone(820, 0.55, { type: 'square', gain: 0.08 }),
  boot: () => [392, 523, 659, 784].forEach((f, i) => tone(f, 0.35, { at: i * 0.09, gain: 0.12, type: 'triangle' })),
  error: () => { tone(200, 0.18, { type: 'square', gain: 0.09 }); tone(150, 0.25, { type: 'square', gain: 0.09, at: 0.14 }); },
  cash: () => { [1320, 1760].forEach((f, i) => tone(f, 0.2, { at: i * 0.08, gain: 0.14, type: 'triangle' })); noise(0.12, { freq: 6000, gain: 0.1, at: 0.02 }); },
  mail: () => [880, 1175].forEach((f, i) => tone(f, 0.16, { at: i * 0.1, gain: 0.1 })),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.4, { at: i * 0.08, gain: 0.13, type: 'triangle' })),
  zap: () => noise(0.3, { freq: 5000, to: 80, gain: 0.3 })
};

export function sfx(name) {
  if (!volume || !ready()) return;
  SOUNDS[name]?.();
}

/** The whoosh of a running computer. */
export function fans(on, level = 0.5) {
  if (!on || !volume || !ready()) {
    if (hum) { const h = hum; hum = null; h.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2); h.s.stop(ctx.currentTime + 1); }
    return;
  }
  if (!hum) {
    const s = noiseSource();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    s.connect(f).connect(g).connect(master);
    s.start();
    hum = { s, f, g };
  }
  hum.f.frequency.setTargetAtTime(220 + level * 700, ctx.currentTime, 0.4);
  hum.g.gain.setTargetAtTime(0.025 + level * 0.06, ctx.currentTime, 0.4);
}
