// The town: textured quads with a baked lightmap, the sky, and the props.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { UV_SCALE } from '../map/build.js';
import { loadBuffer, loadJson, loadModel, loadTexture } from './assets.js';
import { LIGHT, createProbes, probeLit } from './lighting.js';

const PROP_FILES = ['crates', 'barrels', 'boxes', 'jersey', 'container', 'sandbags', 'truck', 'palm'];

const vertexShader = /* glsl */`
  attribute vec2 lmUv;
  attribute vec3 tint;
  attribute vec3 tangent3;
  attribute vec3 bitangent3;
  varying vec2 vUv;
  varying vec2 vLm;
  varying vec3 vTint;
  varying vec3 vN;
  varying vec3 vT;
  varying vec3 vB;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vLm = lmUv;
    vTint = tint;
    vN = normal;
    vT = tangent3;
    vB = bitangent3;
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const fragmentShader = /* glsl */`
  uniform sampler2D map;
  uniform sampler2D normalMap;
  uniform sampler2D lightMap;
  uniform vec3 sunDirection;
  uniform vec3 sunColor;
  uniform vec3 skyColor;
  uniform vec3 groundColor;
  uniform vec3 lampColor;
  uniform vec3 fogColor;
  uniform float fogDensity;
  uniform float useNormalMap;
  varying vec2 vUv;
  varying vec2 vLm;
  varying vec3 vTint;
  varying vec3 vN;
  varying vec3 vT;
  varying vec3 vB;
  varying vec3 vWorld;
  void main() {
    vec3 albedo = texture2D(map, vUv).rgb * vTint;
    vec3 n = normalize(vN);
    if (useNormalMap > 0.5) {
      vec3 bump = texture2D(normalMap, vUv).xyz * 2.0 - 1.0;
      n = normalize(vT * bump.x + vB * bump.y + vN * bump.z);
    }
    vec3 lm = texture2D(lightMap, vLm).rgb;
    vec3 ambient = mix(groundColor, skyColor, n.y * 0.5 + 0.5);
    // A normal facing the sun catches a little more of the bounced light too.
    ambient *= 1.0 + 0.18 * dot(n, sunDirection);
    vec3 light = sunColor * max(dot(n, sunDirection), 0.0) * lm.r + ambient * lm.g * 1.25 + lampColor * lm.b * 2.5;
    vec3 colour = albedo * light;
    float depth = length(vWorld - cameraPosition) * fogDensity;
    colour = mix(colour, fogColor, 1.0 - exp(-depth * depth));
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Texture axes for a face, chosen from the way it points. */
function frame(n) {
  if (Math.abs(n[1]) > 0.5) return { t: [1, 0, 0], b: [0, 0, -1] };
  if (Math.abs(n[0]) > 0.5) return { t: [0, 0, -Math.sign(n[0])], b: [0, 1, 0] };
  return { t: [Math.sign(n[2]), 0, 0], b: [0, 1, 0] };
}

function buildGeometry(quads, lightmap) {
  const count = quads.length * 4;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const tangent = new Float32Array(count * 3);
  const bitangent = new Float32Array(count * 3);
  const tint = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const lmUv = new Float32Array(count * 2);
  const index = [];
  const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
  quads.forEach((q, k) => {
    const { t, b } = frame(q.n);
    const scale = UV_SCALE[q.mat];
    corners.forEach(([s, v], c) => {
      const i = k * 4 + c;
      const p = [0, 1, 2].map((a) => q.o[a] + q.u[a] * s + q.v[a] * v);
      position.set(p, i * 3);
      normal.set(q.n, i * 3);
      tangent.set(t, i * 3);
      bitangent.set(b, i * 3);
      tint.set(q.tint, i * 3);
      uv.set([(p[0] * t[0] + p[1] * t[1] + p[2] * t[2]) / scale, (p[0] * b[0] + p[1] * b[1] + p[2] * b[2]) / scale], i * 2);
      lmUv.set([
        (q.lm.x + 1 + s * (q.lm.w - 2)) / lightmap.width,
        (q.lm.y + 1 + v * (q.lm.h - 2)) / lightmap.height
      ], i * 2);
    });
    const base = k * 4;
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('tangent3', new THREE.BufferAttribute(tangent, 3));
  geometry.setAttribute('bitangent3', new THREE.BufferAttribute(bitangent, 3));
  geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('lmUv', new THREE.BufferAttribute(lmUv, 2));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}

/** A plain float copy of an attribute (model files store them quantised). */
function floats(attribute) {
  const size = attribute.itemSize;
  const out = new Float32Array(attribute.count * size);
  const get = ['getX', 'getY', 'getZ', 'getW'];
  for (let i = 0; i < attribute.count; i++) {
    for (let k = 0; k < size; k++) out[i * size + k] = attribute[get[k]](i);
  }
  return new THREE.BufferAttribute(out, size);
}

/** Every mesh under `node`, with its transform baked in, ready to merge. */
export function bakedMeshes(node) {
  node.updateWorldMatrix(true, true);
  const out = [];
  node.traverse((child) => {
    if (!child.isMesh) return;
    const geometry = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const attribute = child.geometry.getAttribute(name);
      geometry.setAttribute(name, attribute ? floats(attribute) : new THREE.BufferAttribute(new Float32Array(child.geometry.getAttribute('position').count * 2), 2));
    }
    geometry.setIndex(child.geometry.index ? [...child.geometry.index.array] : [...Array(geometry.getAttribute('position').count).keys()]);
    geometry.applyMatrix4(child.matrixWorld);
    out.push({ geometry, material: child.material });
  });
  return out;
}

async function buildProps(map, probes, anisotropy) {
  const models = await Promise.all(PROP_FILES.map((name) => loadModel('assets/props/', name)));
  const parts = new Map();
  for (const model of models) {
    model.scene.updateMatrixWorld(true);
    // The loader renames a node that shares its scene's name; the original is kept.
    for (const node of model.scene.children) parts.set(node.userData.name || node.name, bakedMeshes(node));
  }
  const batches = new Map();
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const spot = new THREE.Vector3();
  const sample = { x: 0, y: 0, z: 0 };
  for (const prop of map.props) {
    rotation.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, prop.ry);
    matrix.compose(new THREE.Vector3(prop.x, prop.y, prop.z), rotation, one);
    for (const part of parts.get(prop.type) || []) {
      const geometry = part.geometry.clone().applyMatrix4(matrix);
      const position = geometry.getAttribute('position');
      const probe = new Float32Array(position.count * 3);
      for (let i = 0; i < position.count; i++) {
        spot.fromBufferAttribute(position, i);
        probes(spot.x, spot.z, sample);
        // Ground contact darkens the foot of everything that stands on it.
        const height = Math.min(1, Math.max(0, (spot.y - prop.y) / 0.45));
        const foot = prop.type === 'palm' ? 1 : 0.55 + 0.45 * height;
        probe[i * 3] = sample.x;
        probe[i * 3 + 1] = sample.y * foot;
        probe[i * 3 + 2] = sample.z;
      }
      geometry.setAttribute('probe', new THREE.BufferAttribute(probe, 3));
      if (!batches.has(part.material)) batches.set(part.material, []);
      batches.get(part.material).push(geometry);
    }
  }
  const group = new THREE.Group();
  for (const [material, geometries] of batches) {
    for (const key of ['map', 'normalMap']) if (material[key]) material[key].anisotropy = anisotropy;
    probeLit(material, { attribute: true });
    const mesh = new THREE.Mesh(mergeGeometries(geometries, false), material);
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }
  return group;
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

export async function createWorld(map, { anisotropy = 4, normalMaps = true } = {}) {
  const [lightTexture, probeBuffer, sunInfo, skyTexture] = await Promise.all([
    loadTexture('assets/map/lightmap.webp', { flipY: false, anisotropy: 1 }),
    loadBuffer('assets/map/probes.bin'),
    loadJson('assets/map/sun.json'),
    loadTexture('assets/tex/sky.webp', { srgb: true })
  ]);
  lightTexture.generateMipmaps = false;
  lightTexture.minFilter = THREE.LinearFilter;

  const sun = new THREE.Vector3(...sunInfo.sun).normalize();
  const probes = createProbes(probeBuffer);
  skyTexture.mapping = THREE.EquirectangularReflectionMapping;
  LIGHT.fog.copy(horizonColor(skyTexture.image));

  const scene = new THREE.Scene();
  scene.background = skyTexture;
  scene.backgroundRotation.set(0, sunInfo.skyTurn, 0);
  scene.fog = new THREE.FogExp2(LIGHT.fog, LIGHT.fogDensity);

  const byMaterial = new Map();
  for (const quad of map.quads) {
    if (!byMaterial.has(quad.mat)) byMaterial.set(quad.mat, []);
    byMaterial.get(quad.mat).push(quad);
  }

  await Promise.all([...byMaterial].map(async ([name, quads]) => {
    const [color, normal] = await Promise.all([
      loadTexture(`assets/tex/${name}.webp`, { srgb: true, repeat: true, anisotropy }),
      normalMaps ? loadTexture(`assets/tex/${name}_n.webp`, { repeat: true, anisotropy }) : Promise.resolve(null)
    ]);
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        map: { value: color },
        normalMap: { value: normal },
        useNormalMap: { value: normal ? 1 : 0 },
        lightMap: { value: lightTexture },
        sunDirection: { value: sun },
        sunColor: { value: LIGHT.sun },
        skyColor: { value: LIGHT.sky },
        groundColor: { value: LIGHT.ground },
        lampColor: { value: LIGHT.lamp },
        fogColor: { value: LIGHT.fog },
        fogDensity: { value: LIGHT.fogDensity }
      },
      // Awnings are seen from below as well.
      side: THREE.FrontSide
    });
    const mesh = new THREE.Mesh(buildGeometry(quads, map.lightmap), material);
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
  }));

  scene.add(await buildProps(map, probes, anisotropy));
  return { scene, sun, probes, sky: skyTexture, skyTurn: sunInfo.skyTurn };
}
