// Bakes side-view pose data for the pixel courier from KayKit Character Animations
// (CC0, Kay Lousberg). Only joint angles are kept, so no 3D files ship with the game.
//
//   curl -sSfL -o /tmp/Knight.glb https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0/672074b73ba276876a19e8816ecdc5241817ab47/addons/kaykit_character_pack_adventures/Characters/gltf/Knight.glb
//   node scripts/bake-poses.mjs /tmp/Knight.glb
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// clip name in the pack -> [key in the game, frames, loops?]
const CLIPS = {
    Running_A: ['run', 8, true],
    Walking_A: ['walk', 6, true],
    Idle: ['idle', 4, true],
    Jump_Start: ['jumpStart', 4, false],
    Jump_Idle: ['jumpIdle', 4, true],
    Jump_Land: ['jumpLand', 4, false],
    Hit_A: ['hit', 4, false],
    Cheer: ['cheer', 6, true],
    Use_Item: ['useItem', 8, false],
    Death_B: ['crash', 8, false],
    Sit_Floor_Idle: ['sit', 4, true]
};

const file = process.argv[2];
if (!file) throw new Error('usage: node scripts/bake-poses.mjs <Knight.glb>');
const bytes = readFileSync(file);
const jsonLen = bytes.readUInt32LE(12);
const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLen).toString('utf8'));
const bin = bytes.subarray(20 + jsonLen + 8);

function accessor(i) {
    const a = gltf.accessors[i];
    const view = gltf.bufferViews[a.bufferView];
    const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
    if (a.componentType !== 5126) throw new Error('expected float animation data');
    const start = (view.byteOffset || 0) + (a.byteOffset || 0);
    const stride = view.byteStride || n * 4;
    return Array.from({ length: a.count }, (_, k) => Array.from({ length: n }, (_, c) => bin.readFloatLE(start + k * stride + c * 4)));
}

const nodes = gltf.nodes;
const parent = [];
nodes.forEach((node, i) => (node.children || []).forEach((c) => { parent[c] = i; }));
const byName = Object.fromEntries(nodes.map((node, i) => [node.name, i]));

function rotate([x, y, z, w], [vx, vy, vz]) {
    const tx = 2 * (y * vz - z * vy);
    const ty = 2 * (z * vx - x * vz);
    const tz = 2 * (x * vy - y * vx);
    return [vx + w * tx + y * tz - z * ty, vy + w * ty + z * tx - x * tz, vz + w * tz + x * ty - y * tx];
}

// World position of a node's origin, with `pose` overriding local transforms.
function worldPos(i, pose) {
    let p = [0, 0, 0];
    for (let n = i; n !== undefined; n = parent[n]) {
        const local = { ...nodes[n], ...pose[n] };
        const s = local.scale || [1, 1, 1];
        p = rotate(local.rotation || [0, 0, 0, 1], [p[0] * s[0], p[1] * s[1], p[2] * s[2]]);
        const t = local.translation || [0, 0, 0];
        p = [p[0] + t[0], p[1] + t[1], p[2] + t[2]];
    }
    return p;
}

function sample(times, values, t, isQuat) {
    let k = 0;
    while (k < times.length - 1 && times[k + 1][0] <= t) k++;
    if (k === times.length - 1) return values[k];
    const f = Math.max(0, (t - times[k][0]) / (times[k + 1][0] - times[k][0]));
    const a = values[k];
    let b = values[k + 1];
    if (isQuat && a.reduce((sum, v, c) => sum + v * b[c], 0) < 0) b = b.map((v) => -v);
    const out = a.map((v, c) => v + (b[c] - v) * f);
    if (!isQuat) return out;
    const len = Math.hypot(...out);
    return out.map((v) => v / len);
}

const joints = {};
for (const name of ['hips', 'chest', 'head', 'upperleg', 'lowerleg', 'foot', 'toes', 'upperarm', 'lowerarm', 'wrist']) {
    if (byName[name] !== undefined) joints[name] = byName[name];
    else for (const side of ['l', 'r']) joints[name + '.' + side] = byName[name + '.' + side];
}

// The figure faces +Z, so a side view facing right is (z, y). Its right side is the near one.
const rest = Object.fromEntries(Object.entries(joints).map(([k, i]) => [k, worldPos(i, {})]));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const LEG = dist(rest['upperleg.r'], rest['lowerleg.r']) + dist(rest['lowerleg.r'], rest['foot.r']);
const REST_FOOT = rest['foot.r'][1];
const deg = (r) => Math.round(r * 180 / Math.PI);
const round = (v) => Math.round(v * 100) / 100;

// Angle of a bone: 0 = hanging straight down, positive = swung forward. The second number is
// how much of its length is seen from the side.
function bone(a, b) {
    const seen = Math.hypot(b[2] - a[2], b[1] - a[1]) / (dist(a, b) || 1);
    return [deg(Math.atan2(b[2] - a[2], a[1] - b[1])), round(seen)];
}

function frame(pos) {
    const side = (s) => ({
        leg: [...bone(pos['upperleg.' + s], pos['lowerleg.' + s]), ...bone(pos['lowerleg.' + s], pos['foot.' + s])],
        arm: [...bone(pos['upperarm.' + s], pos['lowerarm.' + s]), ...bone(pos['lowerarm.' + s], pos['wrist.' + s])],
        foot: bone(pos['foot.' + s], pos['toes.' + s])[0]
    });
    const up = (a, b) => deg(Math.atan2(b[2] - a[2], b[1] - a[1])); // 0 = upright, + = leaning forward
    return {
        lean: up(pos.hips, pos.chest),
        nod: up(pos.chest, pos.head),
        hip: round((pos.hips[1] - rest.hips[1]) / LEG),
        lift: round((Math.min(pos['foot.l'][1], pos['foot.r'][1]) - REST_FOOT) / LEG),
        near: side('r'),
        far: side('l')
    };
}

const out = {};
for (const [clip, [key, count, loops]] of Object.entries(CLIPS)) {
    const anim = gltf.animations.find((a) => a.name === clip);
    if (!anim) throw new Error('missing clip ' + clip);
    const channels = anim.channels.map((c) => ({
        node: c.target.node, path: c.target.path,
        times: accessor(anim.samplers[c.sampler].input), values: accessor(anim.samplers[c.sampler].output)
    }));
    const end = Math.max(...channels.map((c) => c.times[c.times.length - 1][0]));
    out[key] = Array.from({ length: count }, (_, f) => {
        const t = end * f / (loops ? count : count - 1);
        const pose = {};
        for (const c of channels) (pose[c.node] ||= {})[c.path] = sample(c.times, c.values, t, c.path === 'rotation');
        return frame(Object.fromEntries(Object.entries(joints).map(([k, i]) => [k, worldPos(i, pose)])));
    });
}

const target = resolve(dirname(fileURLToPath(import.meta.url)), '../js/jet-poses.js');
const body = Object.entries(out).map(([key, frames]) => `    ${key}: [\n${frames.map((f) => '        ' + JSON.stringify(f)).join(',\n')}\n    ]`).join(',\n');
writeFileSync(target, `// Generated by scripts/bake-poses.mjs from KayKit Character Animations (CC0, Kay Lousberg).
// Side-view angles in degrees (0 = straight down, + = forward) with the share of each bone
// seen from the side; lean/nod are torso and head tilt, hip/lift are in leg lengths.
export const POSES = {
${body}
};
`);
console.log('wrote', target);
