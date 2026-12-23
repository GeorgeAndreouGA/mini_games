// Short-lived things in the world: tracers, bullet holes, dust, blood, smoke,
// explosions, thrown grenades and the bomb.
import * as THREE from 'three';
import { loadModel } from './assets.js';
import { probeLit } from './lighting.js';

function canvasTexture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const radial = (context, size, stops) => {
  const g = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, colour] of stops) g.addColorStop(at, colour);
  context.fillStyle = g;
  context.fillRect(0, 0, size, size);
};

/** A lumpy round puff, the shape dust and smoke are made of. */
const puffTexture = () => canvasTexture(128, (context) => {
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    const angle = random() * Math.PI * 2;
    const r = Math.sqrt(random()) * 34;
    const x = 64 + Math.cos(angle) * r;
    const y = 64 + Math.sin(angle) * r;
    const size = 14 + random() * 16;
    const shade = 215 + Math.floor(random() * 40);
    const g = context.createRadialGradient(x, y, 0, x, y, size);
    g.addColorStop(0, `rgba(${shade},${shade},${shade},0.5)`);
    g.addColorStop(1, `rgba(${shade},${shade},${shade},0)`);
    context.fillStyle = g;
    context.fillRect(x - size, y - size, size * 2, size * 2);
  }
});

const holeTexture = () => canvasTexture(64, (context, size) => {
  radial(context, size, [[0, 'rgba(8,6,4,1)'], [0.2, 'rgba(20,14,10,0.95)'], [0.34, 'rgba(70,55,40,0.6)'], [0.62, 'rgba(60,48,36,0.18)'], [1, 'rgba(0,0,0,0)']]);
});

const scorchTexture = () => canvasTexture(128, (context, size) => {
  radial(context, size, [[0, 'rgba(10,8,6,0.85)'], [0.45, 'rgba(20,15,10,0.55)'], [1, 'rgba(0,0,0,0)']]);
});

const glowTexture = () => canvasTexture(64, (context, size) => {
  radial(context, size, [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,210,120,0.8)'], [1, 'rgba(255,120,20,0)']]);
});

const DUST = { sand: 0xd9b98a, wood: 0x9a7250, stone: 0xcabfae, metal: 0x9a9a9a, wall: 0xcdb592, sandbag: 0xcbb48c };

export async function createEffects(scene) {
  const puff = puffTexture();
  const glowMap = glowTexture();
  const random = (a, b) => a + Math.random() * (b - a);

  /* ---- particles ---- */
  const particles = [];
  for (let i = 0; i < 150; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false }));
    sprite.visible = false;
    scene.add(sprite);
    particles.push({ sprite, life: 0 });
  }
  let next = 0;

  function emit({ at, colour, size, grow = 0, life, velocity = [0, 0, 0], gravity = 0, opacity = 1, drag = 0, glow = false }) {
    const p = particles[next];
    next = (next + 1) % particles.length;
    const material = p.sprite.material;
    material.map = glow ? glowMap : puff;
    material.blending = glow ? THREE.AdditiveBlending : THREE.NormalBlending;
    material.color.set(colour);
    material.opacity = opacity;
    material.rotation = Math.random() * 6.28;
    material.fog = !glow;
    material.toneMapped = !glow;
    p.sprite.visible = true;
    p.sprite.position.set(at.x, at.y, at.z);
    p.sprite.scale.setScalar(size);
    Object.assign(p, { life, age: 0, size, grow, gravity, opacity, drag, vx: velocity[0], vy: velocity[1], vz: velocity[2] });
  }

  /* ---- decals ---- */
  const decalGeometry = new THREE.PlaneGeometry(1, 1);
  const makeDecals = (map, count) => {
    const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const list = [];
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(decalGeometry, material);
      mesh.visible = false;
      scene.add(mesh);
      list.push(mesh);
    }
    let at = 0;
    return (point, normal, size) => {
      const mesh = list[at];
      at = (at + 1) % count;
      mesh.visible = true;
      mesh.scale.setScalar(size);
      mesh.position.set(point.x + normal[0] * 0.006, point.y + normal[1] * 0.006, point.z + normal[2] * 0.006);
      mesh.lookAt(point.x + normal[0], point.y + normal[1], point.z + normal[2]);
      mesh.rotateZ(Math.random() * 6.28);
    };
  };
  const hole = makeDecals(holeTexture(), 90);
  const scorch = makeDecals(scorchTexture(), 12);

  /* ---- tracers ---- */
  const tracerGeometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
  const tracerMaterial = new THREE.MeshBasicMaterial({ color: 0xffd68a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const tracers = [];
  for (let i = 0; i < 30; i++) {
    const mesh = new THREE.Mesh(tracerGeometry, tracerMaterial);
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    tracers.push({ mesh, from: new THREE.Vector3(), dir: new THREE.Vector3(), length: 0, travelled: 0 });
  }
  let tracerAt = 0;

  /* ---- smoke clouds ---- */
  const clouds = new Map();

  /* ---- grenades and the bomb ---- */
  const grenadeModel = (await loadModel('assets/props/', 'grenade')).scene;
  const bombModel = (await loadModel('assets/props/', 'bomb')).scene;
  for (const model of [grenadeModel, bombModel]) model.traverse((node) => node.isMesh && probeLit(node.material));
  const grenades = new Map();
  const bomb = new THREE.Group();
  bombModel.scale.multiplyScalar(1.45);
  bomb.add(bombModel);
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: 0xff2a1a, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  beacon.position.y = 0.2;
  bomb.add(beacon);
  bomb.visible = false;
  scene.add(bomb);
  let beaconTime = 0;

  return {
    emit,

    tracer(from, to) {
      const t = tracers[tracerAt];
      tracerAt = (tracerAt + 1) % tracers.length;
      t.from.set(from.x, from.y, from.z);
      t.dir.set(to.x - from.x, to.y - from.y, to.z - from.z);
      t.length = t.dir.length();
      t.dir.normalize();
      t.travelled = 0.5;
      t.mesh.visible = t.length > 3;
    },

    muzzle(at) {
      emit({ at, colour: 0xffc36a, size: random(0.35, 0.55), life: 0.05, glow: true });
    },

    impact(point, normal, kind) {
      hole(point, normal, kind === 'metal' ? 0.075 : 0.1);
      const colour = DUST[kind] || DUST.wall;
      for (let i = 0; i < 3; i++) {
        emit({
          at: point, colour, size: random(0.08, 0.16), grow: 0.8, life: random(0.35, 0.6), opacity: 0.7, drag: 3,
          velocity: [normal[0] * random(0.6, 1.6) + random(-0.3, 0.3), normal[1] * random(0.6, 1.6) + random(-0.1, 0.5), normal[2] * random(0.6, 1.6) + random(-0.3, 0.3)]
        });
      }
      const sparks = kind === 'metal' ? 4 : 1;
      for (let i = 0; i < sparks; i++) {
        emit({
          at: point, colour: 0xffd080, size: random(0.04, 0.08), life: 0.14, glow: true, gravity: 9,
          velocity: [normal[0] * 3 + random(-2, 2), normal[1] * 3 + random(0, 2), normal[2] * 3 + random(-2, 2)]
        });
      }
    },

    blood(point, head) {
      const count = head ? 7 : 4;
      for (let i = 0; i < count; i++) {
        emit({
          at: point, colour: 0x8c0a0a, size: random(0.09, head ? 0.3 : 0.2), grow: 0.5, life: random(0.22, 0.45), opacity: 0.85,
          gravity: 4, velocity: [random(-1, 1), random(-0.4, 1), random(-1, 1)]
        });
      }
    },

    explosion(point, big) {
      const k = big ? 2.6 : 1;
      emit({ at: point, colour: 0xffd28a, size: 2.4 * k, grow: 9 * k, life: 0.22, glow: true });
      for (let i = 0; i < (big ? 26 : 12); i++) {
        emit({
          at: point, colour: i % 3 ? 0x55483c : 0x8a7358, size: random(0.6, 1.3) * k, grow: 1.4 * k, life: random(0.9, 2) * (big ? 1.5 : 1), opacity: 0.85, drag: 2.5,
          velocity: [random(-4, 4) * k, random(0, 4) * k, random(-4, 4) * k]
        });
      }
      for (let i = 0; i < (big ? 30 : 14); i++) {
        emit({
          at: point, colour: 0xffb04a, size: random(0.08, 0.18), life: random(0.25, 0.7), glow: true, gravity: 12,
          velocity: [random(-9, 9), random(2, 9), random(-9, 9)]
        });
      }
      scorch({ x: point.x, y: 0.01, z: point.z }, [0, 1, 0], 2.4 * k);
    },

    /** Clear everything left over from the last round. */
    reset() {
      for (const p of particles) {
        p.life = 0;
        p.sprite.visible = false;
      }
      for (const t of tracers) t.mesh.visible = false;
      for (const sprites of clouds.values()) for (const s of sprites) scene.remove(s.sprite);
      clouds.clear();
      for (const mesh of grenades.values()) scene.remove(mesh);
      grenades.clear();
    },

    update(match, dt) {
      for (const p of particles) {
        if (p.life <= 0) continue;
        p.age += dt;
        if (p.age >= p.life) {
          p.life = 0;
          p.sprite.visible = false;
          continue;
        }
        const slow = Math.exp(-p.drag * dt);
        p.vx *= slow;
        p.vy = p.vy * slow - p.gravity * dt;
        p.vz *= slow;
        p.sprite.position.x += p.vx * dt;
        p.sprite.position.y += p.vy * dt;
        p.sprite.position.z += p.vz * dt;
        p.sprite.scale.setScalar(p.size + p.grow * p.age);
        p.sprite.material.opacity = p.opacity * (1 - (p.age / p.life) ** 2);
      }

      for (const t of tracers) {
        if (!t.mesh.visible) continue;
        t.travelled += dt * 190;
        const head = Math.min(t.length, t.travelled + 3.5);
        if (t.travelled >= t.length) {
          t.mesh.visible = false;
          continue;
        }
        t.mesh.position.copy(t.from).addScaledVector(t.dir, t.travelled);
        t.mesh.lookAt(t.from.x + t.dir.x * head, t.from.y + t.dir.y * head, t.from.z + t.dir.z * head);
        t.mesh.scale.set(0.014, 0.014, head - t.travelled);
      }

      for (const smoke of match.smokes) {
        let sprites = clouds.get(smoke);
        if (!sprites) {
          sprites = [];
          for (let i = 0; i < 30; i++) {
            const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xb9b4ac, transparent: true, depthWrite: false }));
            const angle = random(0, 6.28);
            const r = Math.sqrt(Math.random()) * smoke.radius * 0.8;
            const offset = new THREE.Vector3(Math.cos(angle) * r, random(-1.2, 1.1), Math.sin(angle) * r);
            sprite.material.rotation = random(0, 6.28);
            scene.add(sprite);
            sprites.push({ sprite, offset, spin: random(-0.25, 0.25), size: random(2.2, 3.4) });
          }
          clouds.set(smoke, sprites);
        }
        const grow = Math.min(1, (15 - smoke.time) / 1.1);
        const fade = Math.min(1, smoke.time / 2.5);
        for (const s of sprites) {
          s.sprite.position.set(smoke.x + s.offset.x * grow, smoke.y + s.offset.y * grow, smoke.z + s.offset.z * grow);
          s.sprite.scale.setScalar(s.size * (0.3 + 0.7 * grow));
          s.sprite.material.opacity = 0.92 * fade;
          s.sprite.material.rotation += s.spin * dt;
        }
      }
      for (const [smoke, sprites] of clouds) {
        if (match.smokes.includes(smoke)) continue;
        for (const s of sprites) {
          scene.remove(s.sprite);
          s.sprite.material.dispose();
        }
        clouds.delete(smoke);
      }

      for (const g of match.grenades) {
        let mesh = grenades.get(g);
        if (!mesh) {
          mesh = grenadeModel.clone(true);
          scene.add(mesh);
          grenades.set(g, mesh);
        }
        mesh.position.set(g.pos.x, g.pos.y, g.pos.z);
        mesh.rotation.x += dt * 9;
        mesh.rotation.z += dt * 5;
      }
      for (const [g, mesh] of grenades) {
        if (match.grenades.includes(g)) continue;
        scene.remove(mesh);
        grenades.delete(g);
      }

      const state = match.bomb.state;
      bomb.visible = state === 'planted' || state === 'dropped' || state === 'defused';
      if (bomb.visible) {
        bomb.position.set(match.bomb.pos.x, match.bomb.pos.y, match.bomb.pos.z);
        beaconTime += dt;
        const period = state === 'planted' ? Math.max(0.12, match.bomb.timer / 30) : 1.4;
        const on = state !== 'defused' && beaconTime % period < Math.min(0.12, period / 2);
        beacon.visible = on;
        beacon.scale.setScalar(state === 'planted' ? 0.55 : 0.3);
      }
    }
  };
}
