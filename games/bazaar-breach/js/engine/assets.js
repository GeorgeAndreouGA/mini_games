// Loads everything through one polite queue: the hub's reverse proxy limits
// request rates, and a burst of a hundred files would be turned away.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const MAX_ACTIVE = 8;
// The proxy allows 30 requests a second with a burst of 50; stay under both.
const BURST = 36;
const PER_SECOND = 27;
const TRIES = 7;

const waiting = [];
let active = 0;
let tokens = BURST;
let filled = performance.now();
let timer = 0;
let total = 0;
let done = 0;
let listener = null;

export const onProgress = (fn) => { listener = fn; };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function retried(task) {
  for (let i = 1; ; i++) {
    try {
      return await task();
    } catch (error) {
      if (i >= TRIES) throw error;
      await sleep(200 * 1.7 ** i);
    }
  }
}

function pump() {
  if (timer || !waiting.length || active >= MAX_ACTIVE) return;
  const now = performance.now();
  tokens = Math.min(BURST, tokens + ((now - filled) / 1000) * PER_SECOND);
  filled = now;
  if (tokens < 1) {
    timer = setTimeout(() => { timer = 0; pump(); }, ((1 - tokens) / PER_SECOND) * 1000);
    return;
  }
  tokens--;
  active++;
  waiting.shift()();
  pump();
}

function queued(task) {
  total++;
  return new Promise((resolve, reject) => {
    waiting.push(() => retried(task).then(resolve, reject).finally(() => {
      active--;
      done++;
      if (listener) listener(done, total);
      pump();
    }));
    pump();
  });
}

export const loadBuffer = (url) => queued(async () => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return response.arrayBuffer();
});

export const loadJson = async (url) => JSON.parse(new TextDecoder().decode(await loadBuffer(url)));

export const loadImage = (url) => queued(() => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => {
    if (image.decode) image.decode().then(() => resolve(image), () => resolve(image));
    else resolve(image);
  };
  image.onerror = () => reject(new Error('Could not load ' + url));
  image.src = url;
}));

export async function loadTexture(url, { srgb = false, repeat = false, flipY = true, anisotropy = 4 } = {}) {
  const texture = new THREE.Texture(await loadImage(url));
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.flipY = flipY;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

const manager = new THREE.LoadingManager();
manager.addHandler(/\.webp$/i, {
  // Tells GLTFLoader to wrap what we hand back in a texture of its own.
  isImageBitmapLoader: true,
  load(url, onLoad, _onProgress, onError) {
    loadImage(url).then(onLoad, onError);
  }
});
const gltfLoader = new GLTFLoader(manager);

/** Join a .gltf and its .bin in memory, so both come through the queue. */
export async function loadModel(dir, name) {
  const json = await loadJson(`${dir}${name}.gltf`);
  const bin = await loadBuffer(dir + json.buffers[0].uri);
  delete json.buffers[0].uri;
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = (text.length + 3) & ~3;
  const binLength = (bin.byteLength + 3) & ~3;
  const glb = new ArrayBuffer(28 + jsonLength + binLength);
  const view = new DataView(glb);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, glb.byteLength, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  const bytes = new Uint8Array(glb, 20, jsonLength);
  bytes.fill(32);
  bytes.set(text);
  view.setUint32(20 + jsonLength, binLength, true);
  view.setUint32(24 + jsonLength, 0x004e4942, true);
  new Uint8Array(glb, 28 + jsonLength, bin.byteLength).set(new Uint8Array(bin));
  return gltfLoader.parseAsync(glb, dir);
}
