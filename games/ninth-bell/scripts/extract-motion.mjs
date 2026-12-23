// Turns the KayKit character clips (CC0, Kay Lousberg) into the side-view joint
// angles the fighters are posed with, and writes js/art/motion.js.
//
//   node scripts/extract-motion.mjs [path/to/Knight.glb]
//
// With no path the model is downloaded from the author's own repository. Only
// needed when a clip is added or changed; the output is committed.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const URL = 'https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0/672074b73ba276876a19e8816ecdc5241817ab47/addons/kaykit_character_pack_adventures/Characters/gltf/Knight.glb';
const SHA256 = '60428e3abc09ba83e595d256e3af8c5c976b46cdae599f0802fc82b4a3445168';
const SAMPLES = 24;

// name used by the game -> [clip in the file, loops]
const CLIPS = {
  idle: ['Unarmed_Idle', true],
  walk: ['Walking_A', true],
  walkBack: ['Walking_Backwards', true],
  run: ['Running_A', true],
  punch: ['Unarmed_Melee_Attack_Punch_A'],
  punchUp: ['Unarmed_Melee_Attack_Punch_B'],
  kick: ['Unarmed_Melee_Attack_Kick'],
  cast: ['Spellcast_Shoot'],
  raise: ['Spellcast_Raise'],
  slice: ['1H_Melee_Attack_Slice_Horizontal'],
  chop: ['1H_Melee_Attack_Chop'],
  throw: ['Throw'],
  blockHit: ['Block_Hit'],
  hitLight: ['Hit_A'],
  hitHeavy: ['Hit_B'],
  cheer: ['Cheer']
};

const data = process.argv[2]
  ? readFileSync(process.argv[2])
  : execFileSync('curl', ['-sSfL', URL], { maxBuffer: 64 * 1024 * 1024 });
const sha = createHash('sha256').update(data).digest('hex');
if (sha !== SHA256) throw new Error(`unexpected model file (sha256 ${sha})`);

/* ── reading the file ──────────────────────────────────────────────────── */
const jsonLength = data.readUInt32LE(12);
const gltf = JSON.parse(data.subarray(20, 20 + jsonLength).toString('utf8'));
const bin = data.subarray(20 + jsonLength + 8);

function accessor(index) {
  const a = gltf.accessors[index];
  const view = gltf.bufferViews[a.bufferView];
  const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
  if (a.componentType !== 5126) throw new Error('only float animation data is expected');
  const stride = view.byteStride || n * 4;
  return Array.from({ length: a.count }, (_, k) => {
    const at = (view.byteOffset || 0) + (a.byteOffset || 0) + k * stride;
    const v = Array.from({ length: n }, (_, c) => bin.readFloatLE(at + c * 4));
    return n === 1 ? v[0] : v;
  });
}

const parents = new Array(gltf.nodes.length).fill(-1);
gltf.nodes.forEach((node, i) => (node.children || []).forEach((c) => (parents[c] = i)));

function readClip(name) {
  const anim = gltf.animations.find((a) => a.name === name);
  if (!anim) throw new Error('no clip ' + name);
  const channels = anim.channels.map((ch) => {
    const s = anim.samplers[ch.sampler];
    return { node: ch.target.node, path: ch.target.path, times: accessor(s.input), values: accessor(s.output), step: s.interpolation === 'STEP', cubic: s.interpolation === 'CUBICSPLINE' };
  });
  return { channels, duration: Math.max(...channels.map((c) => c.times[c.times.length - 1])) };
}

function slerp(a, b, t) {
  let cos = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = cos < 0 ? -1 : 1;
  cos *= sign;
  let s0 = 1 - t, s1 = t;
  if (cos < 0.9995) {
    const th = Math.acos(cos), sin = Math.sin(th);
    s0 = Math.sin((1 - t) * th) / sin;
    s1 = Math.sin(t * th) / sin;
  }
  const out = a.map((v, i) => v * s0 + b[i] * sign * s1);
  const len = Math.hypot(...out);
  return out.map((v) => v / len);
}

function sample(ch, time) {
  let i = 0;
  while (i < ch.times.length - 2 && ch.times[i + 1] < time) i++;
  const j = Math.min(i + 1, ch.times.length - 1);
  const span = ch.times[j] - ch.times[i];
  const k = ch.step || span <= 0 ? 0 : Math.min(1, Math.max(0, (time - ch.times[i]) / span));
  const at = (n) => ch.values[ch.cubic ? n * 3 + 1 : n];
  return ch.path === 'rotation' ? slerp(at(i), at(j), k) : at(i).map((v, c) => v + (at(j)[c] - v) * k);
}

// Column-major 4x4 from translation, rotation and scale.
function compose(t, [x, y, z, w], s) {
  return [
    (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + w * z) * s[0], 2 * (x * z - w * y) * s[0], 0,
    2 * (x * y - w * z) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + w * x) * s[1], 0,
    2 * (x * z + w * y) * s[2], 2 * (y * z - w * x) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
    t[0], t[1], t[2], 1
  ];
}
function multiply(a, b) {
  const r = new Array(16);
  for (let c = 0; c < 4; c++) {
    for (let row = 0; row < 4; row++) r[c * 4 + row] = a[row] * b[c * 4] + a[4 + row] * b[c * 4 + 1] + a[8 + row] * b[c * 4 + 2] + a[12 + row] * b[c * 4 + 3];
  }
  return r;
}

// World matrix of every bone at one moment, by name.
function skeleton(clip, time) {
  const moved = new Map();
  for (const ch of clip.channels) {
    if (!moved.has(ch.node)) moved.set(ch.node, {});
    moved.get(ch.node)[ch.path] = sample(ch, time);
  }
  const world = new Array(gltf.nodes.length);
  const solve = (i) => {
    if (world[i]) return world[i];
    const n = gltf.nodes[i], o = moved.get(i) || {};
    const local = n.matrix || compose(o.translation || n.translation || [0, 0, 0], o.rotation || n.rotation || [0, 0, 0, 1], o.scale || n.scale || [1, 1, 1]);
    return (world[i] = parents[i] < 0 ? local : multiply(solve(parents[i]), local));
  };
  return Object.fromEntries(gltf.nodes.map((n, i) => [n.name, solve(i)]));
}

/* ── flattening to the side view ───────────────────────────────────────── */
// The model faces +z with +y up. In the game's rig a limb angle of 0 points
// down, 90 forward and 180 up. The near limbs are the model's right side.
const DEG = 180 / Math.PI;
const position = (m) => [m[12], m[13], m[14]];

// A limb that points almost straight at the camera has no useful side-view
// angle, so `trust` says how much of its length shows.
function limb(from, to) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2];
  return { angle: Math.atan2(dz, -dy) * DEG, trust: Math.hypot(dy, dz) / Math.hypot(dx, dy, dz) };
}

const near = (angle, to) => angle - 360 * Math.round((angle - to) / 360);

function channelsOf(bones, before) {
  const p = (name) => position(bones[name]);
  const spine = p('spine'), head = p('head');
  const lean = Math.atan2(head[2] - spine[2], head[1] - spine[1]) * DEG;
  const up = bones.head; // the head bone's own up axis is the matrix's second column
  const nod = Math.atan2(up[6], up[5]) * DEG;

  // Follow each limb from the frame before, so angles never jump by 360.
  const follow = (l, i, rest) => {
    const prev = before ? before.abs[i] : rest;
    const a = near(l.angle, prev);
    return before && l.trust < 0.45 ? prev + (a - prev) * (l.trust / 0.45) ** 2 : a;
  };
  const abs = [
    follow(limb(p('upperarm.r'), p('lowerarm.r')), 0, 20), follow(limb(p('lowerarm.r'), p('wrist.r')), 1, 100),
    follow(limb(p('upperarm.l'), p('lowerarm.l')), 2, 20), follow(limb(p('lowerarm.l'), p('wrist.l')), 3, 100),
    follow(limb(p('upperleg.r'), p('lowerleg.r')), 4, 0), follow(limb(p('lowerleg.r'), p('foot.r')), 5, -20),
    follow(limb(p('upperleg.l'), p('lowerleg.l')), 6, 0), follow(limb(p('lowerleg.l'), p('foot.l')), 7, -20)
  ];
  const [au, af, bu, bf, ct, cs, dt, ds] = abs;
  // l, h, near arm [shoulder, elbow], far arm, near leg [hip, knee], far leg
  return { abs, values: [lean, near(nod - lean, 0), au, near(af - au, 90), bu, near(bf - bu, 90), ct, near(ct - cs, 40), dt, near(dt - ds, 40)] };
}

const out = {};
for (const [name, [source, loop = false]] of Object.entries(CLIPS)) {
  const clip = readClip(source);
  const frames = [];
  let before = null;
  for (let i = 0; i < SAMPLES; i++) {
    before = channelsOf(skeleton(clip, clip.duration * (loop ? i / SAMPLES : i / (SAMPLES - 1))), before);
    frames.push(before.values.map(Math.round));
  }
  out[name] = { source, loop, frames };
}

const body = Object.entries(out).map(([name, c]) => `  ${name}: { loop: ${c.loop}, frames: [ // ${c.source}\n${c.frames.map((f) => `    [${f.join(',')}]`).join(',\n')}\n  ] }`).join(',\n');
writeFileSync(new globalThis.URL('../js/art/motion.js', import.meta.url), `// Generated by scripts/extract-motion.mjs from KayKit's CC0 character clips
// (Kay Lousberg, www.kaylousberg.com). Do not edit by hand.
//
// Side-view joint angles in degrees, ${SAMPLES} samples per clip, in the order
// [lean, head, a0, a1, b0, b1, c0, c1, d0, d1] (see rig.js for the meaning).
export const CLIPS = {
${body}
};
`);
console.log(`wrote js/art/motion.js (${Object.keys(out).length} clips)`);
