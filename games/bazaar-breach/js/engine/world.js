// One map: textured quads with a baked lightmap, and the props.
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
  uniform float wet;
  uniform float snow;
  varying vec2 vUv;
  varying vec2 vLm;
  varying vec3 vTint;
  varying vec3 vN;
  varying vec3 vT;
  varying vec3 vB;
  varying vec3 vWorld;
  float speckle(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec4 h = fract(sin(vec4(dot(i, vec2(12.9898, 78.233)), dot(i + vec2(1.0, 0.0), vec2(12.9898, 78.233)),
      dot(i + vec2(0.0, 1.0), vec2(12.9898, 78.233)), dot(i + 1.0, vec2(12.9898, 78.233)))) * 43758.5453);
    return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
  }
  void main() {
    vec3 albedo = texture2D(map, vUv).rgb * vTint;
    float up = smoothstep(0.55, 0.9, vN.y);
    if (snow > 0.0) {
      // Drifts on anything flat, thinner where boots would wear them.
      float drift = speckle(vWorld.xz * 0.9) * 0.65 + speckle(vWorld.xz * 3.7) * 0.35;
      albedo = mix(albedo, vec3(0.78, 0.82, 0.9), snow * up * smoothstep(0.12, 0.62, drift + vWorld.y * 0.1));
    }
    float pool = 0.0;
    if (wet > 0.0) {
      pool = up * smoothstep(0.48, 0.66, speckle(vWorld.xz * 0.45) * 0.7 + speckle(vWorld.xz * 1.9) * 0.3);
      albedo *= 1.0 - wet * (0.3 + 0.25 * pool);
    }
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
    if (wet > 0.0) {
      // Wet ground mirrors the sky at a glancing angle, puddles most of all.
      vec3 view = normalize(cameraPosition - vWorld);
      float glance = pow(1.0 - clamp(view.y, 0.0, 1.0), 4.0);
      colour += skyColor * wet * up * (0.006 + glance * (0.04 + 0.2 * pool));
    }
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // Fog goes on last, as three.js does for the props, so both meet the sky.
    float depth = length(vWorld - cameraPosition) * fogDensity;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(fogColor, 1.0)).rgb, 1.0 - exp(-depth * depth));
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

// Surfaces and prop models are the same on every map; load each once.
const surfaces = new Map();
const surface = (url, options) => {
  if (!surfaces.has(url)) surfaces.set(url, loadTexture(url, options));
  return surfaces.get(url);
};
let propModels = null;

async function buildProps(map, probes, anisotropy) {
  propModels = propModels || Promise.all(PROP_FILES.map((name) => loadModel('assets/props/', name)));
  const models = await propModels;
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
    if (!material.userData.probe) probeLit(material, { attribute: true });
    const mesh = new THREE.Mesh(mergeGeometries(geometries, false), material);
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }
  return group;
}

export async function createWorld(map, { anisotropy = 4, normalMaps = true } = {}) {
  const dir = `assets/map/${map.id}/`;
  const [lightTexture, probeBuffer, sunInfo] = await Promise.all([
    loadTexture(dir + 'lightmap.webp', { flipY: false, anisotropy: 1 }),
    loadBuffer(dir + 'probes.bin'),
    loadJson(dir + 'sun.json')
  ]);
  lightTexture.generateMipmaps = false;
  lightTexture.minFilter = THREE.LinearFilter;

  const sun = new THREE.Vector3(...sunInfo.sun).normalize();
  const probes = createProbes(probeBuffer);
  const group = new THREE.Group();

  const byMaterial = new Map();
  for (const quad of map.quads) {
    if (!byMaterial.has(quad.mat)) byMaterial.set(quad.mat, []);
    byMaterial.get(quad.mat).push(quad);
  }

  await Promise.all([...byMaterial].map(async ([name, quads]) => {
    const [color, normal] = await Promise.all([
      surface(`assets/tex/${name}.webp`, { srgb: true, repeat: true, anisotropy }),
      normalMaps ? surface(`assets/tex/${name}_n.webp`, { repeat: true, anisotropy }) : Promise.resolve(null)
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
        fogDensity: LIGHT.density,
        wet: LIGHT.wet,
        snow: LIGHT.snow
      },
      // Awnings are seen from below as well.
      side: THREE.FrontSide
    });
    const mesh = new THREE.Mesh(buildGeometry(quads, map.lightmap), material);
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }));

  group.add(await buildProps(map, probes, anisotropy));
  return { map, group, sun, probes };
}
