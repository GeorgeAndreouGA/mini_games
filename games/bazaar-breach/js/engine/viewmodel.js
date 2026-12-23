// What you see of yourself: arms and weapon, drawn over the world with their
// own field of view so they never poke through walls.
import * as THREE from 'three';
import { loadModel } from './assets.js';
import { LIGHT, addLights, probeLit } from './lighting.js';
import { WEAPONS } from '../sim/weapons.js';

// Where each model sits in front of the eye (metres), and its scale.
const SETUP = {
  ak: { at: [0.07, -0.472, -0.158] },
  m4: { at: [0.051, -1.539, -0.101] },
  pistol: { at: [0.025, -0.022, -0.05] },
  smg: { at: [0, -0.469, 0.002] },
  sniper: { at: [0.03, -0.241, -0.093] },
  knife: { at: [0.055, -0.115, -0.13], scale: 0.01 }
};
const KICK = { ak: 1, m4: 0.8, smg: 0.6, pistol: 0.9, sniper: 2.2 };
// The one long knife animation, cut into parts (seconds).
const KNIFE = { idle: [0, 1.25], fire: [1.25, 2.1], inspect: [2.1, 3.4], draw: [3.6, 4.83] };
const ARMS = /arm|sleeve|hand|glove/i;
// Only cloth takes the team colour; skin and gloves keep their own.
const CLOTH = /arm|sleeve/i;

function flashTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  context.translate(64, 64);
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, 60);
  glow.addColorStop(0, 'rgba(255,246,210,1)');
  glow.addColorStop(0.25, 'rgba(255,196,90,0.85)');
  glow.addColorStop(1, 'rgba(255,120,20,0)');
  context.fillStyle = glow;
  context.beginPath();
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2;
    const r = i % 2 ? 16 : 40 + ((i * 37) % 23);
    context.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  context.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** The mean position of the vertices that pass `keep`, after skinning. */
function measure(root, pick) {
  const point = new THREE.Vector3();
  const points = [];
  root.updateMatrixWorld(true);
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    if (mesh.isSkinnedMesh) mesh.skeleton.update();
    const position = mesh.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 3) {
      mesh.getVertexPosition(i, point);
      point.applyMatrix4(mesh.matrixWorld);
      if (pick(mesh, point)) points.push(point.clone());
    }
  });
  return points;
}

const mean = (points) => points.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(points.length || 1);

export async function createViewmodel(probes, renderer) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(54, 1, 0.02, 8);
  const lights = addLights(scene, new THREE.Vector3(0, 1, 0));
  lights.hemi.intensity *= 0.8;
  // A soft light from over the left shoulder keeps the gun readable anywhere.
  const fill = new THREE.DirectionalLight(0xfff1dc, 0.9);
  scene.add(fill, fill.target);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const reflections = new Map(); // one per sky
  scene.environmentIntensity = 1.25;

  // `rig` follows the eye; `hand` moves with bob, sway and recoil.
  const rig = new THREE.Group();
  const hand = new THREE.Group();
  rig.add(hand);
  scene.add(rig);

  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTexture(), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, toneMapped: false }));
  flash.visible = false;
  flash.renderOrder = 5;
  hand.add(flash);
  const glow = new THREE.PointLight(0xffb45a, 0, 3, 1.5);
  hand.add(glow);

  // Reduced motion: the gun stays put while walking.
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const uniforms = [];
  const armMaterials = [];
  const prepare = (root) => root.traverse((node) => {
    if (!node.isMesh) return;
    node.frustumCulled = false;
    const material = node.material;
    if (material.userData.probe) return;
    // One rig's bare forearm is very pale next to the sunlit walls.
    if (material.name === 'Hand_D') material.color.multiply(new THREE.Color(0.74, 0.55, 0.43));
    if (CLOTH.test(material.name)) armMaterials.push({ material, base: material.color.clone() });
    probeLit(material);
    uniforms.push(material.userData.probe);
  });

  const models = {};
  await Promise.all(Object.entries(SETUP).map(async ([name, setup]) => {
    const gltf = await loadModel('assets/vm/', name);
    const holder = new THREE.Group();
    const model = gltf.scene;
    model.scale.setScalar(setup.scale || 1);
    model.rotation.y = Math.PI;
    model.position.set(...setup.at);
    holder.add(model);
    prepare(model);

    const mixer = new THREE.AnimationMixer(model);
    const clips = {};
    for (const clip of gltf.animations) clips[clip.name] = clip;
    if (name === 'knife') {
      for (const [part, [from, to]] of Object.entries(KNIFE)) {
        clips[part] = THREE.AnimationUtils.subclip(clips.all, part, Math.round(from * 30), Math.round(to * 30), 30);
      }
    }
    const actions = {};
    for (const part of ['idle', 'draw', 'fire', 'reload', 'reloadEmpty']) {
      if (!clips[part]) continue;
      const action = mixer.clipAction(clips[part]);
      if (part !== 'idle') action.setLoop(THREE.LoopOnce, 1);
      actions[part] = action;
    }
    // A model with no idle rests on the first frame of its shot.
    const rest = actions.idle || actions.fire;
    rest.play();
    if (!actions.idle) rest.paused = true;
    mixer.update(0);

    // Find the tip of the barrel: the furthest points away from the eye.
    const all = measure(holder, () => true);
    let far = 0;
    for (const p of all) far = Math.min(far, p.z);
    const muzzle = mean(all.filter((p) => p.z < far + 0.015));
    models[name] = { holder, model, mixer, actions, muzzle, current: null };
  }));

  // Grenades and the bomb are held in the pistol's arms, without the pistol.
  {
    const gltf = await loadModel('assets/vm/', 'pistol');
    const model = gltf.scene;
    model.position.set(...SETUP.pistol.at);
    model.rotation.y = Math.PI;
    const holder = new THREE.Group();
    holder.add(model);
    const mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(gltf.animations.find((c) => c.name === 'idle')).play();
    mixer.update(0);
    const gun = [];
    model.traverse((node) => node.isMesh && !ARMS.test(node.material.name) && gun.push(node));
    const grip = mean(measure(holder, (mesh) => gun.includes(mesh)));
    for (const mesh of gun) mesh.visible = false;
    prepare(model);
    const items = {};
    for (const [name, file, scale, turn] of [['grenade', 'grenade', 1.15, 0.3], ['bomb', 'bomb', 0.62, -0.25]]) {
      const prop = (await loadModel('assets/props/', file)).scene;
      prepare(prop);
      const item = new THREE.Group();
      prop.scale.multiplyScalar(scale);
      item.add(prop);
      item.position.copy(grip);
      item.position.y -= name === 'bomb' ? 0.05 : 0.02;
      item.rotation.set(0.3, turn, 0);
      holder.add(item);
      items[name] = item;
    }
    models.held = { holder, model, mixer, actions: {}, muzzle: grip.clone(), items };
  }

  for (const entry of Object.values(models)) {
    entry.holder.visible = false;
    hand.add(entry.holder);
  }

  let active = null;
  let slot = null;
  let team = null;
  let drawing = 0;
  let drawTime = 1;
  let kick = 0;
  let flashTime = 0;
  let bob = 0;
  let bobSize = 0;
  let dip = 0;
  let lastYaw = 0;
  let lastPitch = 0;
  let swayX = 0;
  let swayY = 0;
  const sample = { x: 1, y: 1, z: 0 };

  const restart = (entry, part, seconds) => {
    const action = entry.actions[part];
    if (!action) return false;
    for (const other of Object.values(entry.actions)) other.stop();
    action.reset();
    action.paused = false;
    action.timeScale = seconds ? action.getClip().duration / seconds : 1;
    action.play();
    entry.current = action;
    return true;
  };

  const settle = (entry) => {
    for (const other of Object.values(entry.actions)) other.stop();
    const rest = entry.actions.idle || entry.actions.fire;
    if (!rest) return;
    rest.reset().play();
    rest.timeScale = 1;
    rest.paused = !entry.actions.idle;
    entry.current = null;
  };

  /** Show the model for an inventory slot and play it being drawn. */
  function equip(player, match) {
    slot = player.active;
    const weapon = match.weaponOf(player);
    const id = weapon ? WEAPONS[weapon.id].vm : null;
    const next = id ? models[id] : models.held;
    for (const entry of Object.values(models)) entry.holder.visible = entry === next;
    active = next;
    if (!id) {
      active.items.grenade.visible = slot !== 'bomb';
      active.items.bomb.visible = slot === 'bomb';
    }
    drawTime = weapon ? WEAPONS[weapon.id].draw : 0.45;
    if (!restart(active, 'draw', drawTime)) {
      settle(active);
      drawing = drawTime;
    } else drawing = 0;
  }

  return {
    scene,
    camera,

    /** Match the gun to the sky and light outside. */
    setSky({ sky, skyTurn, sun, fill: strength }) {
      if (!reflections.has(sky)) reflections.set(sky, pmrem.fromEquirectangular(sky).texture);
      scene.environment = reflections.get(sky);
      scene.environmentRotation.set(0, skyTurn, 0);
      lights.sun.color.copy(LIGHT.sun);
      lights.sun.position.copy(sun).multiplyScalar(50);
      lights.hemi.color.copy(LIGHT.sky);
      lights.hemi.groundColor.copy(LIGHT.ground);
      fill.intensity = strength;
    },

    resize(aspect) {
      camera.aspect = aspect;
      // Keep the gun the same size on very narrow screens.
      camera.fov = aspect < 1.5 ? 54 * Math.min(1.35, 1.5 / aspect) : 54;
      camera.updateProjectionMatrix();
    },

    /** Forget the current weapon, so the next update draws it again. */
    reset() {
      slot = null;
      kick = flashTime = dip = 0;
    },

    onEvent(event, player, match) {
      if (event.actor !== player || !active) return;
      if (event.type === 'shot') {
        restart(active, 'fire', Math.min(active.actions.fire?.getClip().duration || 1, event.weapon === 'awp' ? 1.4 : 0.45));
        kick = Math.min(1.6, kick + (KICK[WEAPONS[event.weapon].vm] || 1));
        flashTime = 0.045;
        flash.position.copy(active.muzzle);
        flash.material.rotation = Math.random() * Math.PI * 2;
        flash.scale.setScalar((event.weapon === 'p9' ? 0.13 : 0.19) * (0.85 + Math.random() * 0.4));
        glow.position.copy(active.muzzle);
      } else if (event.type === 'reload') {
        const seconds = WEAPONS[event.weapon].reload;
        if (!(event.empty && restart(active, 'reloadEmpty', seconds))) restart(active, 'reload', seconds);
      } else if (event.type === 'swing') {
        restart(active, 'fire', event.heavy ? 0.85 : 0.55);
      } else if (event.type === 'switch') {
        equip(player, match);
      } else if (event.type === 'land') {
        dip = Math.min(1, event.speed / 9);
      }
    },

    update(match, player, camera3d, dt) {
      const show = !!player && player.alive && !player.scoped;
      rig.visible = show;
      if (!player || !player.alive) {
        slot = null;
        return;
      }
      if (player.team !== team) {
        team = player.team;
        for (const { material, base } of armMaterials) {
          material.color.copy(base);
          if (team === 'sentinel') material.color.multiply(new THREE.Color(0.66, 0.72, 0.86));
        }
      }
      if (player.active !== slot) equip(player, match);

      rig.position.copy(camera3d.position);
      rig.quaternion.copy(camera3d.quaternion);
      camera.position.copy(camera3d.position);
      camera.quaternion.copy(camera3d.quaternion);

      probes(player.pos.x, player.pos.z, sample);
      sample.x = Math.max(sample.x, 0.3);
      sample.y = Math.max(sample.y, 0.75);
      for (const uniform of uniforms) uniform.copy(sample);
      // The fill follows the eye.
      fill.position.set(-0.5, 0.8, 0.6).applyQuaternion(camera3d.quaternion).add(camera3d.position);
      fill.target.position.copy(camera3d.position);

      active.mixer.update(dt);
      const running = active.current;
      if (running && !running.isRunning() && player.reloadTimer <= 0) settle(active);

      // Bob with the step, lag behind the view, jump back when firing.
      const speed = Math.hypot(player.vel.x, player.vel.z);
      bobSize += ((player.onGround && !calm ? Math.min(1, speed / 4.5) : 0) - bobSize) * Math.min(1, dt * 8);
      bob += dt * (4 + speed * 1.5);
      const turn = Math.atan2(Math.sin(player.yaw - lastYaw), Math.cos(player.yaw - lastYaw));
      const tilt = player.pitch - lastPitch;
      lastYaw = player.yaw;
      lastPitch = player.pitch;
      swayX += (Math.max(-0.05, Math.min(0.05, turn * 0.35)) - swayX) * Math.min(1, dt * 9);
      swayY += (Math.max(-0.05, Math.min(0.05, -tilt * 0.35)) - swayY) * Math.min(1, dt * 9);
      kick *= Math.exp(-dt * 11);
      dip *= Math.exp(-dt * 7);
      let raise = 0;
      if (drawing > 0) {
        drawing -= dt;
        raise = Math.max(0, drawing / drawTime);
      }
      const knife = player.active === 'knife';
      const amount = knife ? 0.3 : 1;
      hand.position.set(
        Math.cos(bob) * 0.008 * bobSize + swayX,
        -Math.abs(Math.sin(bob)) * 0.009 * bobSize + swayY * 0.6 - dip * 0.05 - raise * raise * 0.28 + Math.sin(bob * 0.22) * 0.0016,
        kick * 0.022 * amount
      );
      hand.rotation.set(kick * 0.028 * amount - raise * 0.6, swayX * 0.6, -swayX * 0.5);

      flashTime -= dt;
      flash.visible = flashTime > 0;
      glow.intensity = flashTime > 0 ? 2.2 : 0;
    }
  };
}
