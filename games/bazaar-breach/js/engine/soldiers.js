// The people on the street: two rigged soldiers, their clips, the gun in their
// hands, a soft shadow and a name over team mates.
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { forwardOf } from '../sim/match.js';
import { loadBuffer, loadModel } from './assets.js';
import { probeLit } from './lighting.js';
import { holdBlade, holdWeapon, parseClips, splitClip } from './soldier-anim.js';

const PISTOL_LENGTH = 0.22;
// How firmly each pose keeps the barrel on the aim rather than between the hands.
const STEADY = { aim: 0.75, idle: 0.35, walk: 0.6, run: 0.2, crouch: 0.6, crouchWalk: 0.55, strafeLeft: 0.7, strafeRight: 0.7, jump: 0.6, land: 0.6 };
const FADE = 0.16;
// One-off moves of the upper body: playback speed and how long they hold the arms.
const MOVES = { throw: { speed: 1.7, time: 0.72 }, knife: { speed: 2.3, time: 0.6 } };
const FALLS = ['death', 'deathBack', 'deathTwist'];
const FLINCHES = ['flinchHead', 'flinchBody'];

export async function loadSoldierKit() {
  const teams = {};
  await Promise.all(['sentinel', 'raider'].map(async (team) => {
    const [gltf, anim] = await Promise.all([loadModel('assets/chars/', team), loadBuffer(`assets/chars/${team}.anim`)]);
    const clips = parseClips(anim);
    const legs = {};
    const top = {};
    const flinch = {};
    for (const [name, clip] of Object.entries(clips)) ({ legs: legs[name], top: top[name] } = splitClip(clip));
    // Flinches are added on top of whatever the body is doing.
    for (const name of FLINCHES) flinch[name] = THREE.AnimationUtils.makeClipAdditive(top[name].clone());
    teams[team] = { scene: gltf.scene, legs, top, flinch };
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

/** A plain combat knife: grip at the origin, blade along +Z. */
function knifeModel() {
  const knife = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.034, 0.17), new THREE.MeshStandardMaterial({ color: 0xc7ced6, metalness: 0.7, roughness: 0.3 }));
  blade.position.z = 0.14;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.032, 0.11), new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.8 }));
  grip.position.z = 0.005;
  knife.add(blade, grip);
  return knife;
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
  const blade = knifeModel();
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
    const knife = blade.clone(true);
    knife.traverse((node) => node.isMesh && lit(node));
    root.add(knife);

    const mixer = new THREE.AnimationMixer(body);
    const moves = kit.teams[actor.team];
    const actionsFor = (clips) => Object.fromEntries(Object.entries(clips).map(([name, data]) => {
      const action = mixer.clipAction(data);
      if (data.userData.hold) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      return [name, action];
    }));
    const flinches = {};
    for (const name of FLINCHES) {
      flinches[name] = mixer.clipAction(moves.flinch[name]);
      flinches[name].setLoop(THREE.LoopOnce, 1);
    }
    const shadow = new THREE.Mesh(shadowGeometry, new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }));
    const tag = nameTag(actor.name, TEAM_COLOURS[actor.team]);
    scene.add(root, shadow, tag);
    const soldier = {
      team: actor.team, name: actor.name, root, mixer, uniforms, rifle, pistol, knife, shadow, tag,
      legs: { actions: actionsFor(moves.legs), state: null }, top: { actions: actionsFor(moves.top), state: null }, flinches,
      move: null, airborne: false, landing: 0, cheering: false, fall: 'death', wasAlive: true,
      spine: body.getObjectByName('Spine1'), spineBase: new THREE.Quaternion(), bent: false,
      right: body.getObjectByName('RightHand'), left: body.getObjectByName('LeftHand'), elbow: body.getObjectByName('RightForeArm'),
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

  function play(soldier, part, name, speed) {
    const action = part.actions[name];
    action.timeScale = speed;
    if (part.state === name) return;
    const previous = part.actions[part.state];
    action.reset().setEffectiveWeight(1).play();
    if (previous) previous.crossFadeTo(action, FADE, false);
    part.state = name;
  }

  /** What the legs are doing: [clip, playback speed]. */
  function gait(soldier, actor, speed) {
    if (!actor.onGround) return ['jump', 1];
    const f = forwardOf(actor.yaw);
    const ahead = actor.vel.x * f.x + actor.vel.z * f.z;
    const left = actor.vel.x * f.z - actor.vel.z * f.x;
    const backwards = ahead < -0.6 * speed ? -1 : 1;
    if (actor.crouching) return speed > 0.4 ? ['crouchWalk', backwards * speed / 1.5] : ['crouch', 1];
    if (speed > 0.4 && Math.abs(left) > Math.abs(ahead) * 1.2) {
      return [left > 0 ? 'strafeLeft' : 'strafeRight', Math.min(1.6, Math.max(0.6, speed / 3))];
    }
    if (speed > 2.9) return ['run', backwards * speed / 4.4];
    if (soldier.landing > 0) return ['land', 2.2];
    if (speed > 0.4) return ['walk', backwards * speed / 1.7];
    return [actor.sinceShot < 4 || actor.action ? 'aim' : 'idle', 1];
  }

  function choose(soldier, actor, dt) {
    if (!actor.alive) {
      if (soldier.wasAlive) {
        // A different fall from one death to the next.
        soldier.fall = actor.crouching ? 'crouchDeath' : FALLS[(actor.id + (actor.deaths || 0)) % FALLS.length];
        soldier.wasAlive = false;
        soldier.move = null;
        for (const action of Object.values(soldier.flinches)) action.stop();
      }
      play(soldier, soldier.legs, soldier.fall, 1.25);
      play(soldier, soldier.top, soldier.fall, 1.25);
      return;
    }
    soldier.wasAlive = true;
    if (soldier.airborne && actor.onGround) soldier.landing = 0.3;
    soldier.airborne = !actor.onGround;
    soldier.landing -= dt;
    const speed = Math.hypot(actor.vel.x, actor.vel.z);
    const [legs, pace] = gait(soldier, actor, speed);
    play(soldier, soldier.legs, legs, pace);

    if (soldier.move && (soldier.move.left -= dt) <= 0) soldier.move = null;
    if (soldier.move) play(soldier, soldier.top, soldier.move.name, MOVES[soldier.move.name].speed);
    else if (actor.reloadTimer > 0) play(soldier, soldier.top, 'reload', 1.3);
    else if (soldier.cheering && speed < 0.4 && actor.sinceShot > 1) play(soldier, soldier.top, 'cheer', 1);
    else {
      play(soldier, soldier.top, legs, pace);
      // Arms and legs of one clip stay in step.
      soldier.top.actions[legs].time = soldier.legs.actions[legs].time;
    }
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

    /** Moves set off by something that happened: a shot taken, a throw, a stab. */
    react(event) {
      if (event.type === 'round-start') {
        for (const soldier of soldiers.values()) soldier.cheering = false;
      } else if (event.type === 'round-end') {
        for (const soldier of soldiers.values()) soldier.cheering = soldier.team === event.winner;
      } else if (event.type === 'hit') {
        const soldier = event.victim && soldiers.get(event.victim.id);
        if (!soldier || !event.victim.alive) return;
        soldier.flinches[event.zone === 'head' ? 'flinchHead' : 'flinchBody'].reset().setEffectiveWeight(0.9).play();
      } else if (event.type === 'throw' || event.type === 'swing') {
        const soldier = event.actor && soldiers.get(event.actor.id);
        if (!soldier) return;
        const name = event.type === 'throw' ? 'throw' : 'knife';
        soldier.move = { name, left: MOVES[name].time };
        // Start it over, even if the last one has not finished.
        if (soldier.top.state === name) soldier.top.actions[name].reset().play();
      }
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
        choose(soldier, actor, dt);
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

        const busy = soldier.move?.name;
        const usesPistol = actor.active === 'secondary' && !busy;
        const usesRifle = actor.active === 'primary' && !busy;
        soldier.rifle.visible = actor.alive ? usesRifle : !!actor.inventory.primary;
        soldier.pistol.visible = actor.alive && usesPistol;
        soldier.knife.visible = actor.alive && (busy === 'knife' || (!busy && actor.active === 'knife'));
        aimAt.set(0, Math.sin(actor.pitch), Math.cos(actor.pitch));
        if (soldier.rifle.visible) holdWeapon(soldier.root, soldier.rifle, soldier.right, soldier.left, soldier.support, aimAt, STEADY[soldier.top.state] || 0);
        if (soldier.pistol.visible) holdWeapon(soldier.root, soldier.pistol, soldier.right, soldier.left, null, aimAt);
        // The blade carries on the line of the forearm.
        if (soldier.knife.visible) holdBlade(soldier.root, soldier.knife, soldier.elbow, soldier.right);
      }
    }
  };
}
