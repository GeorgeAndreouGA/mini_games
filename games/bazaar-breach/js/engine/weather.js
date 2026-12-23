// Turns a weather into light, sky, fog, wet or snowy surfaces, and things
// falling out of the air around the camera.
import * as THREE from 'three';
import { SIZE, HALF } from '../map/layout.js';
import { loadJson, loadTexture } from './assets.js';
import { LIGHT } from './lighting.js';

/* sun, sky and ground are linear light colours; `fog` (sRGB) replaces the
   colour read from the sky's horizon; `veil` hides the sky behind the fog. */
const LOOKS = {
  clear: { sky: 'clear', sun: [2.55, 2.18, 1.66], light: [0.5, 0.64, 0.92], ground: [0.5, 0.4, 0.28], density: 0.0052 },
  sunset: { sky: 'sunset', sun: [2.9, 1.45, 0.62], light: [0.46, 0.46, 0.74], ground: [0.46, 0.3, 0.22], density: 0.0065 },
  night: { sky: 'night', sun: [0.34, 0.46, 0.8], light: [0.2, 0.27, 0.46], ground: [0.13, 0.13, 0.18], lamp: [2.6, 1.7, 0.9], density: 0.008, exposure: 1.15, fill: 0.35, dim: 0.2 },
  rain: { sky: 'overcast', sun: [0.42, 0.46, 0.52], light: [0.68, 0.74, 0.84], ground: [0.32, 0.31, 0.3], density: 0.012, wet: 1, falling: 'rain', dim: 0.62 },
  fog: { sky: 'overcast', sun: [0.7, 0.7, 0.72], light: [0.82, 0.85, 0.9], ground: [0.45, 0.43, 0.4], density: 0.05, fog: '#aeb6bd', veil: true },
  sandstorm: { sky: 'overcast', sun: [1.25, 0.9, 0.52], light: [0.92, 0.72, 0.48], ground: [0.55, 0.4, 0.24], density: 0.042, fog: '#b3895a', veil: true, falling: 'dust' },
  snow: { sky: 'overcast', sun: [0.85, 0.88, 0.98], light: [0.74, 0.8, 0.95], ground: [0.56, 0.6, 0.68], density: 0.015, snow: 1, falling: 'snow', dim: 1.05 }
};

const FALLING = {
  rain: { count: 2200, box: [34, 16, 34], speed: [1.6, -21, 0.6], streak: 0.55, colour: 0xc6d4e4, opacity: 0.42 },
  snow: { count: 2600, box: [34, 14, 34], speed: [0.5, -1.5, 0.3], size: 0.055, sway: 0.5, colour: 0xffffff, opacity: 0.92 },
  dust: { count: 1600, box: [30, 7, 30], speed: [9, -0.25, 3.5], size: 0.07, sway: 0.35, colour: 0xd9b17c, opacity: 0.6 }
};

const common = /* glsl */`
  uniform float time;
  uniform vec3 box;
  uniform vec3 speed;
  uniform sampler2D roofs;
  uniform float half_;
  uniform float cells;
  vec3 place(vec3 seed) {
    vec3 corner = cameraPosition - box * 0.5;
    return mod(seed * box + speed * time - corner, box) + corner;
  }
  // Nothing falls inside the roofed passages.
  bool sheltered(vec3 p) {
    return p.y < 3.2 && texture2D(roofs, (p.xz + half_) / (2.0 * half_)).r > 0.5;
  }
`;

function roofTexture(grid) {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) data[(r * SIZE + c) * 4] = grid[r][c] === 't' ? 255 : 0;
  const texture = new THREE.DataTexture(data, SIZE, SIZE);
  texture.needsUpdate = true;
  return texture;
}

/** Rain as short streaks, snow and dust as round flecks. */
function precipitation(kind, roofs) {
  const look = FALLING[kind];
  const lines = kind === 'rain';
  const per = lines ? 2 : 1;
  const seeds = new Float32Array(look.count * per * 3);
  const ends = new Float32Array(look.count * per);
  for (let i = 0; i < look.count; i++) {
    const seed = [Math.random(), Math.random(), Math.random()];
    for (let k = 0; k < per; k++) {
      seeds.set(seed, (i * per + k) * 3);
      ends[i * per + k] = k;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  geometry.setAttribute('end', new THREE.BufferAttribute(ends, 1));
  const uniforms = {
    time: { value: 0 },
    box: { value: new THREE.Vector3(...look.box) },
    speed: { value: new THREE.Vector3(...look.speed) },
    roofs: { value: roofs },
    half_: { value: HALF },
    cells: { value: SIZE },
    colour: { value: new THREE.Color(look.colour) },
    opacity: { value: look.opacity },
    size: { value: look.size || 0 },
    sway: { value: look.sway || 0 },
    streak: { value: look.streak || 0 },
    height: { value: 720 }
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: lines ? common + /* glsl */`
      attribute float end;
      uniform float streak;
      void main() {
        vec3 p = place(position);
        if (sheltered(p)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        p -= normalize(speed) * streak * end;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    ` : common + /* glsl */`
      uniform float size;
      uniform float sway;
      uniform float height;
      void main() {
        vec3 p = place(position);
        p.x += sin(time * 1.3 + position.x * 40.0) * sway;
        p.z += cos(time * 1.1 + position.z * 40.0) * sway;
        if (sheltered(p)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec4 view = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(size * height * projectionMatrix[1][1] * 0.5 / max(0.1, -view.z), 1.0, 9.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 colour;
      uniform float opacity;
      void main() {
        ${lines ? '' : 'vec2 d = gl_PointCoord - 0.5; if (dot(d, d) > 0.25) discard;'}
        gl_FragColor = vec4(colour, opacity);
        #include <colorspace_fragment>
      }
    `
  });
  const object = lines ? new THREE.LineSegments(geometry, material) : new THREE.Points(geometry, material);
  object.frustumCulled = false;
  object.renderOrder = 5;
  return object;
}

/** The colour just above the horizon, so distant walls fade into the sky. */
function horizonColor(image) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 32;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, 64, 32);
  const data = context.getImageData(0, 14, 64, 2).data;
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += data[i + k];
  const n = data.length / 4;
  return new THREE.Color().setRGB(sum[0] / n / 255, sum[1] / n / 255, sum[2] / n / 255, THREE.SRGBColorSpace);
}

export function createWeather(scene, lights, renderer) {
  const skies = new Map();
  let suns = null;
  let falling = null;
  let time = 0;
  let wanted = 0;

  async function skyFor(name) {
    if (!skies.has(name)) {
      skies.set(name, loadTexture(`assets/tex/sky-${name}.webp`, { srgb: true }).then((texture) => {
        texture.mapping = THREE.EquirectangularReflectionMapping;
        return { texture, horizon: horizonColor(texture.image) };
      }));
    }
    return skies.get(name);
  }

  return {
    /** Dress `world` for `kind`; resolves to what the view model needs. */
    async apply(kind, world) {
      const look = LOOKS[kind] || LOOKS.clear;
      const turnOf = ++wanted;
      suns = suns || loadJson('assets/tex/skies.json');
      const [sky, directions] = await Promise.all([skyFor(look.sky), suns]);
      // A newer choice was made while this one was loading.
      if (turnOf !== wanted) return null;

      LIGHT.sun.setRGB(...look.sun);
      LIGHT.sky.setRGB(...look.light);
      LIGHT.ground.setRGB(...look.ground);
      LIGHT.lamp.setRGB(...(look.lamp || [1.5, 0.95, 0.5]));
      if (look.fog) LIGHT.fog.set(look.fog);
      else LIGHT.fog.copy(sky.horizon);
      LIGHT.density.value = look.density;
      LIGHT.wet.value = look.wet || 0;
      LIGHT.snow.value = look.snow || 0;

      const sun = directions[look.sky];
      const turn = sun ? Math.atan2(sun[2], sun[0]) - world.map.def.sunAzimuth : 0;
      scene.background = look.veil ? LIGHT.fog : sky.texture;
      scene.backgroundRotation.set(0, turn, 0);
      scene.backgroundIntensity = look.dim || 1;
      scene.fog.color = LIGHT.fog;
      scene.fog.density = look.density;
      renderer.toneMappingExposure = look.exposure || 1;

      lights.sun.color.copy(LIGHT.sun);
      lights.sun.position.copy(world.sun).multiplyScalar(50);
      lights.hemi.color.copy(LIGHT.sky);
      lights.hemi.groundColor.copy(LIGHT.ground);

      if (falling) {
        scene.remove(falling);
        falling.geometry.dispose();
        falling.material.dispose();
        falling = null;
      }
      if (look.falling) {
        falling = precipitation(look.falling, roofTexture(world.map.grid));
        scene.add(falling);
      }
      return { sky: sky.texture, skyTurn: turn, fill: look.fill ?? 0.9 };
    },

    update(dt) {
      if (!falling) return;
      time += dt;
      falling.material.uniforms.time.value = time % 600;
      falling.material.uniforms.height.value = renderer.domElement.height;
    }
  };
}
