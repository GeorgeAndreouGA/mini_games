// Clip files written by tools/breach-assets, and the rifle hold.
import * as THREE from 'three';

/** Turn a `.anim` file into three.js clips keyed by name. */
export function parseClips(buffer) {
  const length = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  const base = 4 + length;
  const bones = header.bones;
  const clips = {};
  for (const clip of header.clips) {
    const times = Float32Array.from({ length: clip.frames }, (_, i) => i / header.fps);
    const rotations = new Int16Array(buffer, base + clip.q, clip.frames * bones.length * 4);
    const tracks = bones.map((name, b) => {
      const values = new Float32Array(clip.frames * 4);
      for (let f = 0; f < clip.frames; f++) {
        for (let k = 0; k < 4; k++) values[f * 4 + k] = rotations[(f * bones.length + b) * 4 + k] / 32767;
      }
      return new THREE.QuaternionKeyframeTrack(name + '.quaternion', times, values);
    });
    tracks.push(new THREE.VectorKeyframeTrack('Hips.position', times, new Float32Array(buffer, base + clip.p, clip.frames * 3)));
    clips[clip.name] = new THREE.AnimationClip(clip.name, -1, tracks);
    clips[clip.name].userData = { hold: clip.hold };
  }
  return clips;
}

const UP = new THREE.Vector3(0, 1, 0);
const right = new THREE.Vector3();
const left = new THREE.Vector3();
const forward = new THREE.Vector3();
const side = new THREE.Vector3();
const up = new THREE.Vector3();
const target = new THREE.Matrix4();
const local = new THREE.Matrix4();

function basis(matrix, f) {
  side.crossVectors(UP, f);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize();
  up.crossVectors(f, side);
  return matrix.makeBasis(side, up, f);
}

/**
 * Lay `weapon` (origin at the grip, +Z down the barrel) in the soldier's
 * hands: grip in the right one, `support` (the left hand's spot, in weapon
 * space) pointing at the left one. `steady` pulls the barrel toward
 * `aimFallback` (0 follows the hands, 1 ignores them). `weapon` must be a
 * child of `root`.
 */
export function holdWeapon(root, weapon, rightHand, leftHand, support, aimFallback, steady = 0) {
  rightHand.getWorldPosition(right);
  leftHand.getWorldPosition(left);
  root.worldToLocal(right);
  root.worldToLocal(left);
  forward.subVectors(left, right);
  // One-handed poses (and pistols) simply point the way the soldier faces.
  if (!support || forward.lengthSq() < 0.01) forward.copy(aimFallback || forward.set(0, 0, 1));
  forward.normalize();
  if (aimFallback && steady) forward.lerp(aimFallback, steady).normalize();
  basis(target, forward);
  if (support) {
    basis(local, forward.copy(support).normalize()).transpose();
    target.multiply(local);
  }
  weapon.quaternion.setFromRotationMatrix(target);
  weapon.position.copy(right);
}
