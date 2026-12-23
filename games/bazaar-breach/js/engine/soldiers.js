// The people on the street: two rigged soldiers, their clips, the gun in their
// hands, a soft shadow and a name over team mates.
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { forwardOf } from '../sim/match.js';
import { loadBuffer, loadModel } from './assets.js';
import { probeLit } from './lighting.js';
import { holdWeapon, parseClips } from './soldier-anim.js';

const PISTOL_LENGTH = 0.22;
// How firmly each pose keeps the barrel on the aim rather than between the hands.
const STEADY = { aim: 0.75, idle: 0.35, walk: 0.6, run: 0.2, crouch: 0.6, crouchWalk: 0.55 };
const FADE = 0.16;

export async function loadSoldierKit() {
  const teams = {};
  await Promise.all(['sentinel', 'raider'].map(async (team) => {
    const [gltf, anim] = await Promise.all([loadModel('assets/chars/', team), loadBuffer(`assets/chars/${team}.anim`)]);
    teams[team] = { scene: gltf.scene, clips: parseClips(anim) };
  }));
  const pistol = (await loadModel('assets/chars/', 'pistol')).scene;
  const size = new THREE.Box3().setFromObject(pistol).getSize(new THREE.Vector3());
  return { teams, pistol, pistolScale: PISTOL_LENGTH / Math.max(size.x, size.y, size.z) };
}

function blobTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(32, 32, 2, 32, 32, 31);
  gradient.addColorStop(0, 'rgba(0,0,0,0.75)');
  gradient.addColorStop(0.55, 'rgba(0,0,0,0.35)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function nameTag(name, colour) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  context.font = '600 30px system-ui, sans-serif';
  context.textAlign = 'center';
  context.lineWidth = 5;
  context.strokeStyle = 'rgba(0,0,0,0.65)';
  context.strokeText(name, 128, 30);
  context.fillStyle = colour;
  context.fillText(name, 128, 30);
  context.beginPath();
  context.moveTo(118, 42);
  context.lineTo(138, 42);
  context.lineTo(128, 56);
  context.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true, sizeAttenuation: false, fog: false, toneMapped: false }));
  sprite.scale.set(0.16, 0.04, 1);
  sprite.renderOrder = 10;
  return sprite;
}

export const TEAM_COLOURS = { sentinel: '#7fb4ff', raider: '#f2b84b' };

export function createSoldiers(scene, kit, probes) {
  const soldiers = new Map();
  const shadowMap = blobTexture();
  const shadowGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const axis = new THREE.Vector3();
  const spineTurn = new THREE.Quaternion();
  const parentTurn = new THREE.Quaternion();
  const aimAt = new THREE.Vector3();
  const sample = { x: 1, y: 1, z: 0 };

  function build(actor) {
    const root = new THREE.Group();
    const body = clone(kit.teams[actor.team].scene);
    root.add(body);
    const uniforms = [];
    let rifle = null;
    const lit = (mesh) => {
      mesh.material = probeLit(mesh.material.clone());
      uniforms.push(mesh.material.userData.probe);
    };
    body.traverse((node) => {
      if (node.userData.support) rifle = node;
      if (node.isMesh) {
        lit(node);
        // The pose moves well outside the bind pose's bounds.
        node.frustumCulled = false;
      }
    });
    root.add(rifle);
    const pistol = kit.pistol.clone(true);
    pistol.scale.setScalar(kit.pistolScale);
    pistol.traverse((node) => node.isMesh && lit(node));
    root.add(pistol);

    const mixer = new THREE.AnimationMixer(body);
    const actions = {};
    for (const [name, data] of Object.entries(kit.teams[actor.team].clips)) {
      const action = mixer.clipAction(data);
      if (data.userData.hold) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      actions[name] = action;
    }
    const shadow = new THREE.Mesh(shadowGeometry, new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }));
    const tag = nameTag(actor.name, TEAM_COLOURS[actor.team]);
    scene.add(root, shadow, tag);
    const soldier = {
      team: actor.team, name: actor.name, root, mixer, actions, uniforms, rifle, pistol, shadow, tag, state: null,
      spine: body.getObjectByName('Spine1'), spineBase: new THREE.Quaternion(), bent: false,
      right: body.getObjectByName('RightHand'), left: body.getObjectByName('LeftHand'),
      support: new THREE.Vector3(...rifle.userData.support)
    };
    soldiers.set(actor.id, soldier);
    return soldier;
  }

  function remove(soldier) {
    scene.remove(soldier.root, soldier.shadow, soldier.tag);
    soldier.mixer.stopAllAction();
    soldier.shadow.material.dispose();
    soldier.tag.material.map.dispose();
    soldier.tag.material.dispose();
  }

  function play(soldier, name, speed) {
    const action = soldier.actions[name];
    action.timeScale = speed;
    if (soldier.state === name) return;
    const previous = soldier.actions[soldier.state];
    action.reset().setEffectiveWeight(1).play();
    if (previous) previous.crossFadeTo(action, FADE, false);
    soldier.state = name;
  }

  function choose(soldier, actor) {
    if (!actor.alive) return play(soldier, actor.crouching ? 'crouchDeath' : 'death', 1.25);
    const speed = Math.hypot(actor.vel.x, actor.vel.z);
    const f = forwardOf(actor.yaw);
    const backwards = actor.vel.x * f.x + actor.vel.z * f.z < -0.6 * speed ? -1 : 1;
    if (actor.reloadTimer > 0 && speed < 1) return play(soldier, 'reload', 1.3);
    if (actor.crouching) return speed > 0.4 ? play(soldier, 'crouchWalk', backwards * speed / 1.5) : play(soldier, 'crouch', 1);
    if (speed > 2.9) return play(soldier, 'run', backwards * speed / 4.4);
    if (speed > 0.4) return play(soldier, 'walk', backwards * speed / 1.7);
    return play(soldier, actor.sinceShot < 4 || actor.action ? 'aim' : 'idle', 1);
  }

  return {
    /** Drop every body; the next update builds fresh ones. */
    reset() {
      for (const soldier of soldiers.values()) remove(soldier);
      soldiers.clear();
    },

    get(id) {
      return soldiers.get(id);
    },

    /** `places` holds the smoothed positions; `viewer` is whose eyes we use. */
    update(match, places, dt, viewer) {
      for (const actor of match.actors) {
        let soldier = soldiers.get(actor.id);
        // Online, a place passes between bots and people.
        if (soldier && (soldier.team !== actor.team || soldier.name !== actor.name)) {
          remove(soldier);
          soldier = null;
        }
        soldier = soldier || build(actor);
        const hidden = actor === viewer;
        soldier.root.visible = !hidden;
        soldier.shadow.visible = !hidden;
        soldier.tag.visible = !hidden && actor.alive && !!viewer && actor.team === viewer.team;
        const at = places[actor.id];
        soldier.root.position.set(at.x, at.y, at.z);
        if (actor.alive) soldier.root.rotation.y = actor.yaw + Math.PI;
        soldier.shadow.position.set(at.x, at.y + 0.025, at.z);
        soldier.shadow.scale.setScalar(actor.alive ? 1.05 : 1.6);
        soldier.tag.position.set(at.x, at.y + (actor.crouching ? 1.65 : 2.12), at.z);

        if (soldier.bent) {
          soldier.spine.quaternion.copy(soldier.spineBase);
          soldier.bent = false;
        }
        choose(soldier, actor);
        soldier.mixer.update(dt);
        if (hidden) continue;

        probes(at.x, at.z, sample);
        for (const uniform of soldier.uniforms) uniform.copy(sample);
        soldier.shadow.material.opacity = 0.55 + 0.45 * sample.x;

        // Bend at the chest to follow where they look.
        if (actor.alive && soldier.spine) {
          soldier.spineBase.copy(soldier.spine.quaternion);
          soldier.bent = true;
          soldier.root.updateMatrixWorld(true);
          axis.set(Math.cos(actor.yaw), 0, -Math.sin(actor.yaw));
          soldier.spine.parent.getWorldQuaternion(parentTurn);
          axis.applyQuaternion(parentTurn.invert());
          spineTurn.setFromAxisAngle(axis, Math.max(-0.7, Math.min(0.7, actor.pitch)));
          soldier.spine.quaternion.premultiply(spineTurn);
        }
        soldier.root.updateMatrixWorld(true);

        const usesPistol = actor.active === 'secondary';
        const usesRifle = actor.active === 'primary';
        soldier.rifle.visible = actor.alive ? usesRifle : !!actor.inventory.primary;
        soldier.pistol.visible = actor.alive && usesPistol;
        aimAt.set(0, Math.sin(actor.pitch), Math.cos(actor.pitch));
        if (soldier.rifle.visible) holdWeapon(soldier.root, soldier.rifle, soldier.right, soldier.left, soldier.support, aimAt, STEADY[soldier.state] || 0);
        if (soldier.pistol.visible) holdWeapon(soldier.root, soldier.pistol, soldier.right, soldier.left, null, aimAt);
      }
    }
  };
}
