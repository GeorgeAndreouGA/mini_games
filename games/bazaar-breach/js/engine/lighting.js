// One set of light values for the baked world and everything that moves in it.
import * as THREE from 'three';
import { HALF } from '../map/layout.js';

export const LIGHT = {
  sun: new THREE.Color(2.55, 2.18, 1.66),
  sky: new THREE.Color(0.5, 0.64, 0.92),
  ground: new THREE.Color(0.5, 0.4, 0.28),
  lamp: new THREE.Color(1.5, 0.95, 0.5),
  fog: new THREE.Color(0.62, 0.68, 0.74),
  // Shared by every surface, so a change of weather reaches all of them.
  density: { value: 0.0052 },
  wet: { value: 0 },
  snow: { value: 0 }
};

/**
 * The baked values on a 1 m grid: how much sun, sky and lamp light reaches a
 * spot. Bytes are sun, ambient / 1.25, lamp / 2.5.
 */
export function createProbes(buffer) {
  const data = new Uint8Array(buffer);
  const size = HALF * 2;
  const out = { x: 1, y: 1, z: 0 };
  return function sample(x, z, into = out) {
    const gx = Math.min(size - 1.001, Math.max(0, x + HALF - 0.5));
    const gz = Math.min(size - 1.001, Math.max(0, z + HALF - 0.5));
    const i = Math.floor(gx);
    const j = Math.floor(gz);
    let sun = 0;
    let amb = 0;
    let lamp = 0;
    let weight = 0;
    for (let dj = 0; dj < 2; dj++) {
      for (let di = 0; di < 2; di++) {
        const at = ((j + dj) * size + i + di) * 3;
        // Cells inside a wall hold nothing; leave them out.
        if (!data[at] && !data[at + 1]) continue;
        const w = (di ? gx - i : 1 - (gx - i)) * (dj ? gz - j : 1 - (gz - j)) + 1e-4;
        sun += data[at] * w;
        amb += data[at + 1] * w;
        lamp += data[at + 2] * w;
        weight += w;
      }
    }
    if (!weight) return Object.assign(into, { x: 0.5, y: 0.6, z: 0 });
    into.x = sun / weight / 255;
    into.y = (amb / weight / 255) * 1.25;
    into.z = (lamp / weight / 255) * 2.5;
    return into;
  };
}

/** The sun and sky lights for three's own materials, matched to the world. */
export function addLights(scene, sunDirection) {
  const sun = new THREE.DirectionalLight(LIGHT.sun, Math.PI);
  sun.position.copy(sunDirection).multiplyScalar(50);
  const hemi = new THREE.HemisphereLight(LIGHT.sky, LIGHT.ground, Math.PI * 1.15);
  scene.add(sun, sun.target, hemi);
  return { sun, hemi };
}

/**
 * Make a standard material obey the probes. With `attribute`, each vertex
 * carries its own probe values; otherwise the returned uniform does.
 */
export function probeLit(material, { attribute = false } = {}) {
  const probe = { value: new THREE.Vector3(1, 1, 0) };
  material.userData.probe = probe.value;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLamp = { value: LIGHT.lamp };
    // Snow settles on the tops of the scenery (not on people or their guns).
    if (attribute) {
      shader.uniforms.uSnow = LIGHT.snow;
      shader.uniforms.uWet = LIGHT.wet;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uSnow;\nuniform float uWet;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float upness = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.82, 0.9), uSnow * smoothstep(0.55, 0.85, upness));
          diffuseColor.rgb *= 1.0 - 0.3 * uWet;`);
    }
    if (attribute) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 probe;\nvarying vec3 vProbe;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvProbe = probe;');
    } else {
      shader.uniforms.uProbe = probe;
    }
    const source = attribute ? 'vProbe' : 'uProbe';
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uLamp;\n${attribute ? 'varying vec3 vProbe;' : 'uniform vec3 uProbe;'}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directDiffuse *= ${source}.x;
        reflectedLight.directSpecular *= ${source}.x;
        reflectedLight.indirectDiffuse *= ${source}.y;
        reflectedLight.indirectSpecular *= mix(0.55, 1.0, ${source}.x);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * uLamp * ${source}.z;`);
  };
  material.customProgramCacheKey = () => (attribute ? 'probe-attribute' : 'probe-uniform');
  return material;
}
