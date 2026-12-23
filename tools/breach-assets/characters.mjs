// Soldiers: one atlased, simplified skinned body per team, the rifle they
// carry as a separate mesh, and animation clips retargeted onto their rig.
import { mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { resolve } from 'node:path';
import { Document } from '@gltf-transform/core';
import { quantize } from '@gltf-transform/functions';
import { Matrix4, Quaternion, Vector3 } from 'three';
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

function retarget(source, target, animations) {
  const matched = matchedRest(source, target);
  const sHips = source.byName.get('Hips');
  const tHips = target.byName.get('Hips');
  const ratio = tHips.position.y / sHips.position.y;
  const bones = target.bones.filter((b) => b.parent);
  const clips = [];
  for (const [name, spec] of Object.entries(CLIPS)) {
    const anim = animations.find((a) => a.getName() === spec.from);
    if (!anim) throw new Error('missing clip ' + spec.from);
    const start = startTime(anim);
    const length = Math.min(duration(anim) - start, spec.max || Infinity);
    const frames = Math.max(2, Math.round(length * FPS) + 1);
    const rotations = new Int16Array(frames * bones.length * 4);
    const hips = [];
    for (let f = 0; f < frames; f++) {
      const locals = sampleAnimation(anim, start + (length * f) / (frames - 1));
      const world = new Map();
      const srcRotation = new Map();
      for (const b of source.bones) {
        const m = worldMatrix(b.node, locals);
        const p = new Vector3();
        const q = new Quaternion();
        m.decompose(p, q, new Vector3());
        srcRotation.set(b.name, q);
        if (b.name === 'Hips') world.set('HipsPosition', p);
      }
      const desired = new Map();
      const local = new Map();
      // Joints are listed parents first.
      for (const b of target.bones) {
        const s = source.byName.get(b.name);
        const parentRotation = b.parent ? desired.get(b.parent.name) : new Quaternion();
        let q;
        const finger = /^(Left|Right)Hand(Ring|Pinky)(\d)$/.exec(b.name);
        if (s && b.parent) {
          q = srcRotation.get(b.name).clone().multiply(s.rotation.clone().invert()).multiply(matched.get(b.name));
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
      bones.forEach((b, i) => {
        const q = local.get(b.name).toArray();
        for (let k = 0; k < 4; k++) rotations[(f * bones.length + i) * 4 + k] = Math.round(q[k] * 32767);
      });
      hips.push(world.get('HipsPosition').clone().sub(sHips.position).multiplyScalar(ratio).add(tHips.position));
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

export async function buildCharacter(id, file, soldierDoc, dir, gain) {
  mkdirSync(dir, { recursive: true });
  const src = await io.read(file);
  const target = rig(src);
  const source = rig(soldierDoc);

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

  const clips = retarget(source, target, soldierDoc.getRoot().listAnimations());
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
