// Shared helpers for the Bazaar Breach asset pipeline.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { Matrix4, Quaternion, Vector3 } from 'three';

export const ROOT = dirname(fileURLToPath(import.meta.url));
export const REPO = resolve(ROOT, '../..');
export const GAME = resolve(REPO, 'games/bazaar-breach');
export const CACHE = resolve(ROOT, '.cache');

export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

/* curl is used on purpose: it honours HTTPS_PROXY, Node's https module does not. */
function curl(args) {
  const headers = ['-A', 'bazaar-breach-asset-pipeline'];
  return execFileSync('curl', ['-sS', '-L', '--fail', '-m', '600', ...headers, ...args], { maxBuffer: 1 << 29 });
}

export function fetchJson(url, extra = []) {
  return JSON.parse(curl([...extra, url]).toString());
}

export function download(url, file) {
  if (existsSync(file)) return file;
  mkdirSync(dirname(file), { recursive: true });
  curl(['-o', file + '.part', url]);
  renameSync(file + '.part', file);
  return file;
}

/** Download a Sketchfab model as GLB, after checking it is still CC Attribution. */
export function sketchfab(id, model) {
  const file = resolve(CACHE, id + '.glb');
  if (existsSync(file)) return file;
  const info = fetchJson('https://api.sketchfab.com/v3/models/' + model.uid);
  const license = info.license && info.license.label;
  if (license !== 'CC Attribution') throw new Error(`${id}: licence is "${license}", expected CC Attribution`);
  const auth = process.env.SKETCHFAB_TOKEN ? ['-H', 'Authorization: Token ' + process.env.SKETCHFAB_TOKEN] : [];
  const dl = fetchJson('https://api.sketchfab.com/v3/models/' + model.uid + '/download', auth);
  if (!dl.glb) throw new Error(id + ': no GLB download offered');
  download(dl.glb.url, file);
  console.log('downloaded', id);
  return file;
}

export function readManifest(name) {
  return JSON.parse(readFileSync(resolve(ROOT, name), 'utf8'));
}

/* ---------------- node graph maths ---------------- */

export function localMatrix(node) {
  return new Matrix4().compose(
    new Vector3().fromArray(node.getTranslation()),
    new Quaternion().fromArray(node.getRotation()),
    new Vector3().fromArray(node.getScale())
  );
}

export function parentNode(node) {
  return node.listParents().find((p) => p.propertyType === 'Node') || null;
}

export function worldMatrix(node, locals) {
  const m = (locals && locals.get(node)) || localMatrix(node);
  const parent = parentNode(node);
  return parent ? worldMatrix(parent, locals).clone().multiply(m) : m.clone();
}

export function mat4Of(array) {
  return new Matrix4().fromArray(array);
}

/** World-space positions/normals of a skinned primitive at the given joint pose. */
export function skinPrimitive(prim, skin, locals) {
  const joints = skin.listJoints();
  const ibm = skin.getInverseBindMatrices();
  const mats = joints.map((j, i) => worldMatrix(j, locals).multiply(mat4Of(ibm.getElement(i, []))));
  const pos = prim.getAttribute('POSITION');
  const nor = prim.getAttribute('NORMAL');
  const jnt = prim.getAttribute('JOINTS_0');
  const wgt = prim.getAttribute('WEIGHTS_0');
  const P = new Float32Array(pos.getCount() * 3);
  const N = new Float32Array(pos.getCount() * 3);
  const v = new Vector3();
  const tmp = new Vector3();
  const sum = new Vector3();
  const nsum = new Vector3();
  const j = [];
  const w = [];
  const e = [];
  for (let i = 0; i < pos.getCount(); i++) {
    jnt.getElement(i, j);
    wgt.getElement(i, w);
    sum.set(0, 0, 0);
    nsum.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      if (!w[k]) continue;
      v.fromArray(pos.getElement(i, e)).applyMatrix4(mats[j[k]]);
      sum.addScaledVector(v, w[k]);
      if (nor) {
        tmp.fromArray(nor.getElement(i, e)).transformDirection(mats[j[k]]);
        nsum.addScaledVector(tmp, w[k]);
      }
    }
    sum.toArray(P, i * 3);
    nsum.normalize().toArray(N, i * 3);
  }
  return { positions: P, normals: N };
}

/* ---------------- images ---------------- */

export function textureBuffer(texture) {
  return texture ? Buffer.from(texture.getImage()) : null;
}

export async function solid(rgb, size = 8) {
  return sharp({ create: { width: size, height: size, channels: 4, background: { r: rgb[0], g: rgb[1], b: rgb[2], alpha: 1 } } }).png().toBuffer();
}

/** Repeat an image nx by ny times (for UVs that tile). */
export async function tiled(buffer, nx, ny) {
  if (nx === 1 && ny === 1) return buffer;
  const meta = await sharp(buffer).metadata();
  const tiles = [];
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) tiles.push({ input: buffer, left: x * meta.width, top: y * meta.height });
  }
  return sharp({ create: { width: meta.width * nx, height: meta.height * ny, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(tiles).png().toBuffer();
}

/* ---------------- output ---------------- */

export async function writeGltf(doc, dir, name) {
  mkdirSync(dir, { recursive: true });
  doc.getRoot().listBuffers().forEach((b) => b.setURI(name + '.bin'));
  doc.getRoot().listTextures().forEach((t, i) => {
    const ext = t.getMimeType() === 'image/webp' ? 'webp' : t.getMimeType() === 'image/png' ? 'png' : 'jpg';
    t.setURI(`${name}_${i}.${ext}`);
  });
  await io.write(resolve(dir, name + '.gltf'), doc);
}

export async function dropExtensions(doc) {
  for (const ext of doc.getRoot().listExtensionsUsed()) {
    if (/specular|transmission|ior|clearcoat|emissive_strength|volume|sheen/.test(ext.extensionName)) ext.dispose();
  }
}

