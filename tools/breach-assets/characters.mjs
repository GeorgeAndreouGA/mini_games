// Soldiers: one atlased, simplified skinned body per team, the rifle they
// carry as a separate mesh, and animation clips retargeted onto their rig.
import { mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { resolve } from 'node:path';
import { Document } from '@gltf-transform/core';
import { quantize } from '@gltf-transform/functions';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { io, localMatrix, mat4Of, parentNode, skinPrimitive, worldMatrix , writeGltf } from './lib.mjs';
import { atlas, collect, createMaterial, createPrimitive, merge, simplify } from './meshes.mjs';

const FPS = 30;
// Source clip name -> name used by the game. `loco` clips are kept in place.
const CLIPS = {
  aim: { from: 'simple shoot' },
  idle: { from: 'idle simple', max: 4 },
  walk: { from: 'simple walk', loco: true },
  run: { from: 'run', loco: true },
  crouch: { from: 'crouch idle', max: 3 },
  crouchWalk: { from: 'walk crouch', loco: true },
  reload: { from: 'reload idle' },
  death: { from: 'simple death', hold: true },
  crouchDeath: { from: 'crouch death', hold: true }
};
// Moves from Kay Lousberg's CC0 KayKit set (the `kit` source), fitted over the
// soldier's own poses. `legs` covers the hips and legs, `top` everything from the
// waist up; `timing` says which of the two sets the clip's length. The set's
// figures are short and round, so their leg swings are toned down (`swing`) and
// `ground` keeps the grown man's feet (or back) on the floor.
const AIM = ['soldier', 'simple shoot'];
const STAND = ['soldier', 'idle simple'];
const kit = (name) => ['kit', name];
const MIXED = {
  strafeLeft: { legs: kit('Running_Strafe_Left'), top: AIM, loco: true, bob: 0.3, swing: 0.6, ground: 'cycle' },
  strafeRight: { legs: kit('Running_Strafe_Right'), top: AIM, loco: true, bob: 0.3, swing: 0.6, ground: 'cycle' },
  jump: { legs: kit('Jump_Idle'), top: AIM, loco: true, bob: 0 },
  land: { legs: kit('Jump_Land'), top: AIM, loco: true, swing: 0.75, ground: 'frame', hold: true },
  flinchHead: { legs: STAND, top: kit('Hit_A'), timing: 'top', hold: true },
  flinchBody: { legs: STAND, top: kit('Hit_B'), timing: 'top', hold: true },
  cheer: { legs: STAND, top: kit('Cheer'), timing: 'top' },
  // Its last pose leans on a big round head: lay it the rest of the way down.
  deathBack: { legs: kit('Death_A'), top: kit('Death_A'), ground: 'frame', flat: true, hold: true },
  deathTwist: { legs: kit('Death_B'), top: kit('Death_B'), ground: 'frame', hold: true }
};
// A throw and a knife slash, posed by hand: where each upper arm and forearm
// points (x = the soldier's left, y up, z ahead) and how the chest turns and
// leans, in degrees. Keys are [time 0..1, pose].
const GUARD = { LeftArm: [0.35, -0.75, 0.45], LeftForeArm: [-0.45, 0.15, 0.88] };
const READY = { ...GUARD, RightArm: [-0.45, -0.8, 0.35], RightForeArm: [0.1, -0.05, 1], turn: 0, lean: 4 };
const KEYED = {
  throw: {
    seconds: 1.2,
    keys: [
      [0, READY],
      [0.34, { LeftArm: [0.3, -0.1, 0.95], LeftForeArm: [-0.15, 0.15, 0.98], RightArm: [-0.75, 0.3, -0.6], RightForeArm: [-0.15, 0.95, -0.25], turn: -32, lean: -6 }],
      [0.52, { ...GUARD, RightArm: [-0.4, 0.55, 0.72], RightForeArm: [-0.1, 0.45, 0.9], turn: 14, lean: 12 }],
      [0.72, { ...GUARD, RightArm: [0.05, -0.45, 0.9], RightForeArm: [0.55, -0.65, 0.5], turn: 24, lean: 18 }],
      [1, READY]
    ]
  },
  knife: {
    seconds: 1,
    keys: [
      [0, READY],
      [0.26, { ...GUARD, RightArm: [-0.8, 0.15, 0.1], RightForeArm: [-0.15, 0.85, 0.5], turn: -28, lean: 2 }],
      [0.48, { ...GUARD, RightArm: [-0.15, -0.2, 0.97], RightForeArm: [0.45, -0.25, 0.86], turn: 16, lean: 12 }],
      [0.66, { ...GUARD, RightArm: [0.2, -0.6, 0.78], RightForeArm: [0.75, -0.5, 0.42], turn: 30, lean: 14 }],
      [1, READY]
    ]
  }
};
const LEGS = /^(Hips|(Left|Right)(UpLeg|Leg|Foot|ToeBase))$/;
// KayKit bone names -> the Mixamo names the soldiers use.
const KIT_BONES = {
  hips: 'Hips', spine: 'Spine', chest: 'Spine1', head: 'Head',
  'upperarm.l': 'LeftArm', 'lowerarm.l': 'LeftForeArm', 'hand.l': 'LeftHand',
  'upperarm.r': 'RightArm', 'lowerarm.r': 'RightForeArm', 'hand.r': 'RightHand',
  'upperleg.l': 'LeftUpLeg', 'lowerleg.l': 'LeftLeg', 'foot.l': 'LeftFoot', 'toes.l': 'LeftToeBase',
  'upperleg.r': 'RightUpLeg', 'lowerleg.r': 'RightLeg', 'foot.r': 'RightFoot', 'toes.r': 'RightToeBase'
};
const BODY_SLOTS = { uniform: 1024, helmet: 512, boots: 512, pouch: 512, 'pouch.002': 512, 'lambert1.003': 512, face: 256, mask: 256, night_vis_goggles: 256, gloves: 256, eyes: 128 };

const bare = (name) => name.replace(/^mixamorig[:]?/, '').replace(/_\d+$/, '');

/** Bind pose world matrices of a skin's joints, keyed by bare bone name. */
function rig(doc) {
  const skin = doc.getRoot().listSkins()[0];
  const joints = skin.listJoints();
  const ibm = skin.getInverseBindMatrices();
  const inverse = joints.map((_, i) => mat4Of(ibm.getElement(i, [])));
  // Mesh space is already upright in these exports and differs from the world
  // only by a uniform scale, which the (barely posed) hips reveal.
  const hipsIndex = joints.findIndex((j) => bare(j.getName()) === 'Hips');
  const atHips = worldMatrix(joints[hipsIndex]).multiply(inverse[hipsIndex]);
  const scale = new Vector3().setFromMatrixColumn(atHips, 0).length();
  const toWorld = new Matrix4().makeScale(scale, scale, scale);
  const bones = joints.map((node, i) => {
    const bind = toWorld.clone().multiply(inverse[i].clone().invert());
    const position = new Vector3();
    const rotation = new Quaternion();
    bind.decompose(position, rotation, new Vector3());
    return { node, name: bare(node.getName()), bind, position, rotation, index: i };
  });
  const byNode = new Map(bones.map((b) => [b.node, b]));
  for (const b of bones) b.parent = byNode.get(parentNode(b.node)) || null;
  return { skin, bones, byName: new Map(bones.map((b) => [b.name, b])), toWorld };
}

/* ---------------- animation sampling ---------------- */

function sampleAnimation(anim, time) {
  const values = new Map();
  for (const channel of anim.listChannels()) {
    const sampler = channel.getSampler();
    const times = sampler.getInput().getArray();
    const output = sampler.getOutput();
    let i = 0;
    while (i < times.length - 2 && times[i + 1] < time) i++;
    const t0 = times[i];
    const t1 = times[Math.min(i + 1, times.length - 1)];
    const k = t1 > t0 ? Math.min(1, Math.max(0, (time - t0) / (t1 - t0))) : 0;
    const cubic = sampler.getInterpolation() === 'CUBICSPLINE';
    const at = (n) => output.getElement(cubic ? n * 3 + 1 : n, []);
    const a = at(i);
    const b = at(Math.min(i + 1, times.length - 1));
    const path = channel.getTargetPath();
    let value;
    if (path === 'rotation') value = new Quaternion().fromArray(a).slerp(new Quaternion().fromArray(b), k).toArray();
    else value = a.map((v, j) => v + (b[j] - v) * k);
    const node = channel.getTargetNode();
    if (!values.has(node)) values.set(node, {});
    values.get(node)[path] = value;
  }
  const locals = new Map();
  for (const [node, v] of values) {
    locals.set(node, new Matrix4().compose(
      new Vector3().fromArray(v.translation || node.getTranslation()),
      new Quaternion().fromArray(v.rotation || node.getRotation()),
      new Vector3().fromArray(v.scale || node.getScale())
    ));
  }
  return locals;
}

function duration(anim) {
  return Math.max(...anim.listSamplers().map((s) => {
    const a = s.getInput().getArray();
    return a[a.length - 1];
  }));
}

function startTime(anim) {
  return Math.min(...anim.listSamplers().map((s) => s.getInput().getArray()[0]));
}

/* ---------------- retargeting ---------------- */

// The bone each one points at, used to line the two rest poses up.
function aimChild(name) {
  const side = /^(Left|Right)/.exec(name)?.[1];
  if (side) {
    const chain = { Shoulder: 'Arm', Arm: 'ForeArm', ForeArm: 'Hand', Hand: 'HandMiddle1', UpLeg: 'Leg', Leg: 'Foot', Foot: 'ToeBase' };
    const rest = name.slice(side.length);
    if (chain[rest]) return side + chain[rest];
    const finger = /^Hand(Thumb|Index|Middle)([123])$/.exec(rest);
    return finger ? `${side}Hand${finger[1]}${Number(finger[2]) + 1}` : null;
  }
  return { Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head', Head: 'HeadTop_End' }[name] || null;
}

/**
 * The target's rest pose (arms hanging, an "A" pose) differs from the source's
 * T pose, so rotate its bones until both point the same way. Returns the world
 * rotation of every target bone in that matched pose.
 */
function matchedRest(source, target) {
  const rest = new Map();
  const toward = (rig, from, to) => rig.byName.get(to).position.clone().sub(rig.byName.get(from).position).normalize();
  const frame = (a, b) => {
    const x = a.clone().normalize();
    const z = new Vector3().crossVectors(x, b).normalize();
    const y = new Vector3().crossVectors(z, x);
    return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
  };
  for (const b of target.bones) {
    const parentDelta = b.parent ? rest.get(b.parent.name).clone().multiply(b.parent.rotation.clone().invert()) : new Quaternion();
    let q = parentDelta.clone().multiply(b.rotation);
    const child = aimChild(b.name);
    const hand = /^(Left|Right)Hand$/.exec(b.name)?.[1];
    if (source.byName.has(b.name) && child && source.byName.has(child) && target.byName.has(child)) {
      let align;
      if (hand) {
        // Hands need their roll matched as well: fingers and thumb.
        const t = frame(toward(target, b.name, child).applyQuaternion(parentDelta), toward(target, b.name, hand + 'HandThumb1').applyQuaternion(parentDelta));
        const s = frame(toward(source, b.name, child), toward(source, b.name, hand + 'HandThumb1'));
        align = s.multiply(t.invert());
      } else {
        const from = toward(target, b.name, child).applyQuaternion(parentDelta);
        align = new Quaternion().setFromUnitVectors(from, toward(source, b.name, child));
      }
      q = align.multiply(q);
    }
    rest.set(b.name, q);
  }
  return rest;
}

/** A source skeleton with its clips, ready to drive `target`. */
function driver(rig, animations, target) {
  return { rig, animations, matched: matchedRest(rig, target), hips: rig.byName.get('Hips') };
}

function track(from, name, max) {
  const anim = from.animations.find((a) => a.getName() === name);
  if (!anim) throw new Error('missing clip ' + name);
  const start = startTime(anim);
  return { from, anim, start, length: Math.min(duration(anim) - start, max || Infinity) };
}

/** World rotation of every source bone, and where the hips are, `at` seconds in. */
function sample(t, at) {
  const locals = sampleAnimation(t.anim, t.start + (t.length ? at % (t.length + 1e-6) : 0));
  const rotation = new Map();
  let hips = null;
  for (const b of t.from.rig.bones) {
    const m = worldMatrix(b.node, locals);
    const p = new Vector3();
    const q = new Quaternion();
    m.decompose(p, q, new Vector3());
    rotation.set(b.name, q);
    if (b.name === 'Hips') hips = p;
  }
  return { rotation, hips };
}

/** The hand-posed upper body at `k` (0..1) as world rotations per bone. */
function keyed(target, spec, k) {
  const { keys } = spec;
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1][0] <= k) i++;
  const [t0, a] = keys[i];
  const [t1, b] = keys[i + 1];
  let u = Math.min(1, Math.max(0, (k - t0) / (t1 - t0)));
  u = u * u * (3 - 2 * u);
  const mix = (name) => new Vector3().fromArray(a[name]).normalize().lerp(new Vector3().fromArray(b[name]).normalize(), u).normalize();
  const rad = (name) => ((a[name] + (b[name] - a[name]) * u) * Math.PI) / 180;
  const out = new Map();
  for (const name of ['LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm']) {
    const bone = target.byName.get(name);
    const bind = target.byName.get(aimChild(name)).position.clone().sub(bone.position).normalize();
    out.set(name, new Quaternion().setFromUnitVectors(bind, mix(name)).multiply(bone.rotation));
  }
  // The turn is split between the two lower spine joints.
  const half = new Quaternion().setFromEuler(new Euler(rad('lean') / 2, rad('turn') / 2, 0, 'YXZ'));
  out.set('Spine', half.clone().multiply(target.byName.get('Spine').rotation));
  out.set('Spine1', half.clone().multiply(half).multiply(target.byName.get('Spine1').rotation));
  return out;
}

/** Where every bone ends up, given the hips' place and each bone's turn. */
function jointPlaces(target, desired, hips) {
  const at = new Map();
  for (const b of target.bones) {
    if (b.name === 'Hips') at.set(b.name, hips.clone());
    else if (b.parent && at.has(b.parent.name)) {
      const offset = b.position.clone().sub(b.parent.position).applyQuaternion(b.parent.rotation.clone().invert());
      at.set(b.name, offset.applyQuaternion(desired.get(b.parent.name)).add(at.get(b.parent.name)));
    }
  }
  return at;
}

// How far each of these bones sits from the floor when the body rests on it.
const REST_ON = { Hips: 0.14, Spine1: 0.15, Head: 0.14, LeftHand: 0.04, RightHand: 0.04, LeftLeg: 0.07, RightLeg: 0.07 };

/** How far the pose's lowest part is above (+) or below (-) the floor. */
function clearance(target, at) {
  let low = Infinity;
  for (const name of ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase']) {
    if (at.has(name)) low = Math.min(low, at.get(name).y - target.byName.get(name).position.y);
  }
  for (const [name, gap] of Object.entries(REST_ON)) {
    if (name !== 'Hips' && at.has(name)) low = Math.min(low, at.get(name).y - gap);
  }
  return Math.min(low, at.get('Hips').y - REST_ON.Hips);
}

function retarget(source, target, animations, kitRig, kitAnimations) {
  const sources = {
    soldier: driver(source, animations, target),
    kit: driver(kitRig, kitAnimations, target)
  };
  const tHips = target.byName.get('Hips');
  const bones = target.bones.filter((b) => b.parent);
  const specs = [
    ...Object.entries(CLIPS).map(([name, c]) => [name, { legs: ['soldier', c.from], top: ['soldier', c.from], max: c.max, loco: c.loco, hold: c.hold }]),
    ...Object.entries(MIXED)
  ];
  for (const [name, move] of Object.entries(KEYED)) specs.push([name, { legs: STAND, top: STAND, keyed: move, timing: 'keyed', hold: true }]);
  const stand = track(sources.soldier, STAND[1]);
  const standing = sample(stand, 0);
  const clips = [];
  for (const [name, spec] of specs) {
    const legs = track(sources[spec.legs[0]], spec.legs[1], spec.max);
    const top = track(sources[spec.top[0]], spec.top[1], spec.max);
    const length = spec.keyed ? spec.keyed.seconds : (spec.timing === 'top' ? top : legs).length;
    const lows = [];
    const frames = Math.max(2, Math.round(length * FPS) + 1);
    const rotations = new Int16Array(frames * bones.length * 4);
    const hips = [];
    /** The pose of frame `f`, the whole body tipped by `tip`. */
    const solve = (f, tip) => {
      const at = (length * f) / (frames - 1);
      // The last frame of the leading track must not wrap back to the first.
      const low = sample(legs, spec.timing === 'top' ? at : Math.min(at, legs.length));
      const high = sample(top, spec.timing === 'top' ? Math.min(at, top.length) : at);
      const posed = spec.keyed ? keyed(target, spec.keyed, f / (frames - 1)) : null;
      const desired = new Map();
      const local = new Map();
      // Joints are listed parents first.
      for (const b of target.bones) {
        const under = LEGS.test(b.name);
        const from = (under ? legs : top).from;
        const s = from.rig.byName.get(b.name);
        const parentRotation = b.parent ? desired.get(b.parent.name) : new Quaternion();
        let q;
        const finger = /^(Left|Right)Hand(Ring|Pinky)(\d)$/.exec(b.name);
        if (posed?.has(b.name)) {
          q = posed.get(b.name).premultiply(tip);
        } else if (s && b.parent && !(posed && !under && /Shoulder|Hand/.test(b.name))) {
          q = (under ? low : high).rotation.get(b.name).clone().multiply(s.rotation.clone().invert()).multiply(from.matched.get(b.name));
          if (under && spec.swing !== undefined) {
            // Part of the way from standing to the kit's pose.
            const still = standing.rotation.has(b.name)
              ? standing.rotation.get(b.name).clone().multiply(source.byName.get(b.name).rotation.clone().invert()).multiply(sources.soldier.matched.get(b.name))
              : q;
            q = still.slerp(q, spec.swing);
          }
          q.premultiply(tip);
        } else if (finger && local.has(`${finger[1]}HandMiddle${finger[3]}`)) {
          // The source rig has no ring or little finger: curl them like the middle one.
          const middle = target.byName.get(`${finger[1]}HandMiddle${finger[3]}`);
          const bindLocal = (x) => x.parent.rotation.clone().invert().multiply(x.rotation);
          const delta = bindLocal(middle).invert().multiply(local.get(middle.name));
          q = parentRotation.clone().multiply(bindLocal(b).multiply(delta));
        } else {
          const bindLocal = b.parent ? b.parent.rotation.clone().invert().multiply(b.rotation) : b.rotation.clone();
          q = parentRotation.clone().multiply(bindLocal);
        }
        desired.set(b.name, q);
        local.set(b.name, parentRotation.clone().invert().multiply(q).normalize());
      }
      const ratio = tHips.position.y / legs.from.hips.position.y;
      const p = low.hips.clone().sub(legs.from.hips.position).multiplyScalar(ratio).add(tHips.position);
      // The kit's short legs bounce more than a grown man's should.
      if (spec.bob !== undefined) p.y = tHips.position.y + (p.y - tHips.position.y) * spec.bob;
      return { desired, local, p };
    };

    // For a fall that ends propped up: the turn that lays it flat, and where the feet are.
    let flatten = new Quaternion();
    const pivot = new Vector3();
    if (spec.flat) {
      const end = solve(frames - 1, new Quaternion());
      const at = jointPlaces(target, end.desired, end.p);
      pivot.addVectors(at.get('LeftFoot'), at.get('RightFoot')).multiplyScalar(0.5);
      const up = at.get('Head').clone().sub(pivot).normalize();
      const rise = 0.05;
      const along = new Vector3(up.x, 0, up.z).normalize().multiplyScalar(Math.sqrt(1 - rise * rise)).setY(rise);
      flatten = new Quaternion().setFromUnitVectors(up, along);
    }
    for (let f = 0; f < frames; f++) {
      let u = Math.min(1, Math.max(0, (f / (frames - 1) - 0.3) / 0.6));
      u = u * u * (3 - 2 * u);
      const tip = new Quaternion().slerp(flatten, u);
      const { desired, local, p } = solve(f, tip);
      if (spec.flat) p.sub(pivot).applyQuaternion(tip).add(pivot);
      bones.forEach((b, i) => {
        const q = local.get(b.name).toArray();
        for (let k = 0; k < 4; k++) rotations[(f * bones.length + i) * 4 + k] = Math.round(q[k] * 32767);
      });
      if (spec.ground) lows.push(clearance(target, jointPlaces(target, desired, p)));
      hips.push(p);
    }
    if (spec.ground === 'frame') hips.forEach((p, f) => { p.y -= lows[f]; });
    else if (spec.ground === 'cycle') {
      const lowest = Math.min(...lows);
      hips.forEach((p) => { p.y -= lowest; });
    }
    if (spec.loco) {
      // Remove forward travel; the game moves the soldier itself.
      const first = hips[0].clone();
      const last = hips[hips.length - 1].clone();
      hips.forEach((p, f) => {
        const k = f / (hips.length - 1);
        p.x = tHips.position.x + (p.x - (first.x + (last.x - first.x) * k));
        p.z = tHips.position.z + (p.z - (first.z + (last.z - first.z) * k));
      });
    }
    // Express the hips position in its parent's space.
    const parentInverse = tHips.parent.bind.clone().invert();
    const positions = new Float32Array(frames * 3);
    hips.forEach((p, f) => p.applyMatrix4(parentInverse).toArray(positions, f * 3));
    clips.push({ name, frames, hold: !!spec.hold, rotations, positions });
  }
  return { bones: bones.map((b) => b.name), clips };
}

function writeClips(file, data) {
  const header = { fps: FPS, bones: data.bones, clips: [] };
  const chunks = [];
  let offset = 0;
  const push = (array) => {
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    const padded = Math.ceil(bytes.length / 4) * 4;
    const chunk = Buffer.alloc(padded);
    bytes.copy(chunk);
    chunks.push(chunk);
    const at = offset;
    offset += padded;
    return at;
  };
  for (const c of data.clips) header.clips.push({ name: c.name, frames: c.frames, hold: c.hold, q: push(c.rotations), p: push(c.positions) });
  let json = JSON.stringify(header);
  while ((4 + json.length) % 4) json += ' ';
  const length = Buffer.alloc(4);
  length.writeUInt32LE(json.length);
  writeFileSync(file, Buffer.concat([length, Buffer.from(json), ...chunks]));
}

/* ---------------- rifle ---------------- */

function principalAxis(positions) {
  const n = positions.length / 3;
  const mean = new Vector3();
  const p = new Vector3();
  for (let i = 0; i < n; i++) mean.add(p.fromArray(positions, i * 3));
  mean.divideScalar(n);
  const c = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    p.fromArray(positions, i * 3).sub(mean);
    c[0] += p.x * p.x; c[1] += p.x * p.y; c[2] += p.x * p.z;
    c[3] += p.y * p.y; c[4] += p.y * p.z; c[5] += p.z * p.z;
  }
  const axis = new Vector3(1, 1, 1).normalize();
  for (let i = 0; i < 60; i++) {
    axis.set(
      c[0] * axis.x + c[1] * axis.y + c[2] * axis.z,
      c[1] * axis.x + c[3] * axis.y + c[4] * axis.z,
      c[2] * axis.x + c[4] * axis.y + c[5] * axis.z
    ).normalize();
  }
  return axis;
}

/**
 * Find "up" for a gun lying along `axis`, and turn `axis` to point out of the
 * barrel: the magazine reaches further than the sights, and the stock end is
 * wider than the muzzle end.
 */
function shapeFrame(positions, axis) {
  const mean = new Vector3();
  const p = new Vector3();
  const count = positions.length / 3;
  for (let i = 0; i < count; i++) mean.add(p.fromArray(positions, i * 3));
  mean.divideScalar(count);
  const flat = new Float32Array(positions.length);
  for (let i = 0; i < count; i++) {
    p.fromArray(positions, i * 3).sub(mean);
    p.addScaledVector(axis, -p.dot(axis)).toArray(flat, i * 3);
  }
  const y = principalAxis(flat);
  y.addScaledVector(axis, -y.dot(axis)).normalize();
  const along = [];
  const up = [];
  for (let i = 0; i < count; i++) {
    p.fromArray(positions, i * 3).sub(mean);
    along.push(p.dot(axis));
    up.push(p.dot(y));
  }
  const least = (list) => list.reduce((a, b) => Math.min(a, b), Infinity);
  const most = (list) => list.reduce((a, b) => Math.max(a, b), -Infinity);
  if (most(up) > -least(up)) y.negate();
  const [start, end] = [least(along), most(along)];
  const height = (from, to) => {
    const slice = up.filter((_, i) => along[i] >= from && along[i] <= to);
    return most(slice) - least(slice);
  };
  const reach = (end - start) * 0.2;
  if (height(end - reach, end) > height(start, start + reach)) axis.negate();
  return { y };
}

/* ---------------- character ---------------- */

export async function buildCharacter(id, file, soldierDoc, kitDoc, dir, gain) {
  mkdirSync(dir, { recursive: true });
  const src = await io.read(file);
  const target = rig(src);
  const source = rig(soldierDoc);
  for (const node of kitDoc.getRoot().listSkins()[0].listJoints()) {
    if (KIT_BONES[node.getName()]) node.setName(KIT_BONES[node.getName()]);
  }
  const kitRig = rig(kitDoc);

  const bodyItems = [];
  const rifleItems = [];
  const meshNodes = src.getRoot().listNodes().filter((node) => node.getMesh());
  const underGun = (node) => {
    for (let n = node; n; n = parentNode(n)) if (/^gun/i.test(n.getName())) return true;
    return false;
  };
  // Some exports group the gun; in the others every loose piece is the gun.
  const grouped = meshNodes.some(underGun);
  const inverse = target.toWorld.clone().invert();
  for (const node of meshNodes) {
    for (const prim of node.getMesh().listPrimitives()) {
      // Shoulder patches carry real organisations' insignia: leave them out.
      if (/patch/i.test(prim.getMaterial().getName())) continue;
      if (node.getSkin()) bodyItems.push({ prim });
      else if (!grouped || underGun(node)) rifleItems.push({ prim, matrix: worldMatrix(node) });
      else {
        // Pouches and spare magazines: pin them to the chest.
        const joint = target.bones.findIndex((bone) => bone.name === 'Spine1');
        bodyItems.push({ prim, matrix: inverse.clone().multiply(worldMatrix(node)), joint });
      }
    }
  }

  /* body */
  const bodyParts = collect(bodyItems);
  const bodyMaps = await atlas(bodyParts, { width: 2048, sizes: BODY_SLOTS, defaultSize: 256 });
  if (gain) bodyMaps.color = await sharp(bodyMaps.color).ensureAlpha().linear([...gain, 1], [6, 8, 12, 0]).webp({ quality: 84 }).toBuffer();
  let body = merge(bodyParts);
  const before = body.indices.length / 3;
  body = simplify(body, 16000, 0.02);

  /* bind-space vertices to world, so the rest pose needs no extra transform */
  const v = new Vector3();
  for (let i = 0; i < body.positions.length / 3; i++) {
    v.fromArray(body.positions, i * 3).applyMatrix4(target.toWorld).toArray(body.positions, i * 3);
    v.fromArray(body.normals, i * 3).transformDirection(target.toWorld).toArray(body.normals, i * 3);
  }

  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene(id);
  const armature = doc.createNode('armature');
  scene.addChild(armature);
  const nodes = new Map();
  for (const b of target.bones) {
    const local = b.parent ? b.parent.bind.clone().invert().multiply(b.bind) : b.bind.clone();
    const t = new Vector3();
    const r = new Quaternion();
    const s = new Vector3();
    local.decompose(t, r, s);
    const node = doc.createNode(b.parent ? b.name : 'RootJoint').setTranslation(t.toArray()).setRotation(r.toArray()).setScale(s.toArray());
    nodes.set(b, node);
    (b.parent ? nodes.get(b.parent) : armature).addChild(node);
  }
  const skin = doc.createSkin(id);
  const ibm = new Float32Array(target.bones.length * 16);
  target.bones.forEach((b, i) => {
    skin.addJoint(nodes.get(b));
    b.bind.clone().invert().toArray(ibm, i * 16);
  });
  skin.setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buffer));
  const material = createMaterial(doc, id, bodyMaps, { roughness: 0.82 });
  const bodyMesh = doc.createMesh('body').addPrimitive(createPrimitive(doc, buffer, body, material));
  scene.addChild(doc.createNode('body').setMesh(bodyMesh).setSkin(skin));

  /* rifle: re-expressed with the right wrist as origin and +Z down the barrel */
  const rifleParts = collect(rifleItems);
  const rifleMaps = await atlas(rifleParts, { width: 1024, normals: true });
  let rifle = merge(rifleParts);
  const right = new Vector3().setFromMatrixPosition(worldMatrix(target.byName.get('RightHand').node));
  const left = new Vector3().setFromMatrixPosition(worldMatrix(target.byName.get('LeftHand').node));
  const z = principalAxis(rifle.positions);
  const hands = left.clone().sub(right).normalize();
  const held = Math.abs(z.dot(hands)) > 0.5;
  let y;
  if (held) {
    if (z.dot(hands) < 0) z.negate();
    y = new Vector3(0, 1, 0).addScaledVector(z, -z.y).normalize();
  } else {
    // The pose does not hold the gun, so read its shape instead.
    ({ y } = shapeFrame(rifle.positions, z));
  }
  const x = new Vector3().crossVectors(y, z);
  const frame = new Matrix4().makeBasis(x, y, z).setPosition(right);
  const toRifle = frame.clone().invert();
  for (let i = 0; i < rifle.positions.length / 3; i++) {
    v.fromArray(rifle.positions, i * 3).applyMatrix4(toRifle).toArray(rifle.positions, i * 3);
    v.fromArray(rifle.normals, i * 3).transformDirection(toRifle).toArray(rifle.normals, i * 3);
  }
  rifle = simplify(rifle, 3500, 0.02);
  // Not every model is posed holding its gun. Bring a loose one into the hand.
  const low = [Infinity, Infinity];
  const high = [-Infinity, -Infinity];
  for (let i = 0; i < rifle.positions.length; i += 3) {
    for (let k = 0; k < 2; k++) {
      low[k] = Math.min(low[k], rifle.positions[i + k]);
      high[k] = Math.max(high[k], rifle.positions[i + k]);
    }
  }
  const support = left.clone().applyMatrix4(toRifle);
  if (!held) {
    const shift = [0.05 - (low[0] + high[0]) / 2, 0.05 - (low[1] + high[1]) / 2];
    for (let i = 0; i < rifle.positions.length; i += 3) {
      rifle.positions[i] += shift[0];
      rifle.positions[i + 1] += shift[1];
    }
  }
  // Where the other hand goes: along the handguard, if the pose does not say.
  if (support.z < 0.2 || Math.abs(support.y) > 0.15) support.set(0.05, 0.05, 0.34);
  let muzzle = 0;
  for (let i = 2; i < rifle.positions.length; i += 3) muzzle = Math.max(muzzle, rifle.positions[i]);
  const rifleMaterial = createMaterial(doc, id + '_rifle', rifleMaps, { roughness: 0.55, metalness: 0.35 });
  const rifleNode = doc.createNode('rifle')
    .setMesh(doc.createMesh('rifle').addPrimitive(createPrimitive(doc, buffer, rifle, rifleMaterial)))
    .setExtras({ support: support.toArray().map((n) => +n.toFixed(4)), muzzle: +muzzle.toFixed(4) });
  scene.addChild(rifleNode);

  await doc.transform(quantize({ pattern: /^(NORMAL|TEXCOORD|WEIGHTS|JOINTS)/ }));
  await writeGltf(doc, dir, id);

  const clips = retarget(source, target, soldierDoc.getRoot().listAnimations(), kitRig, kitDoc.getRoot().listAnimations());
  writeClips(resolve(dir, id + '.anim'), clips);
  console.log('character', id, 'tris', before, '->', body.indices.length / 3, 'rifle', rifle.indices.length / 3,
    'height', (target.byName.get('HeadTop_End') || target.byName.get('Head')).position.y.toFixed(2));
}

/** The sidearm as a static mesh, taken from the first-person pistol model. */
export async function buildPistol(file, dir) {
  const src = await io.read(file);
  const anim = src.getRoot().listAnimations().find((a) => a.getName() === 'Idle');
  const locals = sampleAnimation(anim, startTime(anim));
  const items = [];
  let wrist = null;
  for (const node of src.getRoot().listNodes()) {
    if (/^r_wrist/.test(node.getName())) wrist = new Vector3().setFromMatrixPosition(worldMatrix(node, locals));
    const mesh = node.getMesh();
    const skin = node.getSkin();
    if (!mesh || !skin) continue;
    for (const prim of mesh.listPrimitives()) {
      const name = prim.getMaterial().getName();
      if (/arm|organic|sleeve|shell|bullet|watch/i.test(name)) continue;
      items.push({ prim, skinned: skinPrimitive(prim, skin, locals) });
    }
  }
  const parts = collect(items.map(({ prim }) => ({ prim })));
  parts.forEach((part, i) => {
    part.positions = items[i].skinned.positions;
    part.normals = items[i].skinned.normals;
    part.joints = null;
    part.weights = null;
  });
  const maps = await atlas(parts, { width: 512, normals: false });
  let pistol = merge(parts);
  for (let i = 0; i < pistol.positions.length; i++) pistol.positions[i] -= wrist.getComponent(i % 3);
  pistol = simplify(pistol, 1500, 0.02);
  let muzzle = 0;
  for (let i = 2; i < pistol.positions.length; i += 3) muzzle = Math.max(muzzle, pistol.positions[i]);

  const doc = new Document();
  const buffer = doc.createBuffer();
  const material = createMaterial(doc, 'pistol', maps, { roughness: 0.45, metalness: 0.4 });
  const mesh = doc.createMesh('pistol').addPrimitive(createPrimitive(doc, buffer, pistol, material));
  doc.createScene('pistol').addChild(doc.createNode('pistol').setMesh(mesh).setExtras({ muzzle: +muzzle.toFixed(4) }));
  await doc.transform(quantize());
  await writeGltf(doc, dir, 'pistol');
  console.log('pistol tris', pistol.indices.length / 3, 'muzzle', muzzle.toFixed(3));
}
