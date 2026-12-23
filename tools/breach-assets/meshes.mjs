// Mesh merging, texture atlasing and simplification.
import sharp from 'sharp';
import { MeshoptSimplifier } from 'meshoptimizer';
import { Matrix3, Vector3 } from 'three';
import { solid, textureBuffer, tiled } from './lib.mjs';

/**
 * Pull the data out of a list of { prim, matrix } pairs. `matrix` (optional)
 * bakes a node transform into static geometry; skinned geometry passes none.
 * `joint` pins a static piece to one bone of a skinned mesh.
 */
export function collect(items) {
  return items.map(({ prim, matrix, joint }) => {
    const pos = prim.getAttribute('POSITION');
    const nor = prim.getAttribute('NORMAL');
    const uv = prim.getAttribute('TEXCOORD_0');
    const joints = prim.getAttribute('JOINTS_0');
    const weights = prim.getAttribute('WEIGHTS_0');
    const n = pos.getCount();
    const out = {
      material: prim.getMaterial(),
      positions: new Float32Array(n * 3),
      normals: new Float32Array(n * 3),
      uvs: new Float32Array(n * 2),
      joints: joints || joint !== undefined ? new Uint16Array(n * 4) : null,
      weights: weights || joint !== undefined ? new Float32Array(n * 4) : null,
      indices: prim.getIndices() ? Uint32Array.from(prim.getIndices().getArray()) : Uint32Array.from({ length: n }, (_, i) => i)
    };
    const normalMatrix = matrix ? new Matrix3().getNormalMatrix(matrix) : null;
    const v = new Vector3();
    const e = [];
    for (let i = 0; i < n; i++) {
      v.fromArray(pos.getElement(i, e));
      if (matrix) v.applyMatrix4(matrix);
      v.toArray(out.positions, i * 3);
      if (nor) {
        v.fromArray(nor.getElement(i, e));
        if (normalMatrix) v.applyMatrix3(normalMatrix).normalize();
        v.toArray(out.normals, i * 3);
      }
      if (uv) {
        uv.getElement(i, e);
        out.uvs[i * 2] = e[0];
        out.uvs[i * 2 + 1] = e[1];
      }
      if (joints) out.joints.set(joints.getElement(i, e), i * 4);
      if (weights) out.weights.set(weights.getElement(i, e), i * 4);
      if (joint !== undefined) {
        out.joints.set([joint, 0, 0, 0], i * 4);
        out.weights.set([1, 0, 0, 0], i * 4);
      }
    }
    // A mirrored node transform flips the triangle winding.
    if (matrix && matrix.determinant() < 0) {
      for (let i = 0; i < out.indices.length; i += 3) {
        const t = out.indices[i + 1];
        out.indices[i + 1] = out.indices[i + 2];
        out.indices[i + 2] = t;
      }
    }
    return out;
  });
}

function shelfPack(items, width) {
  const sorted = [...items].sort((a, b) => b.size - a.size);
  const shelves = [];
  let height = 0;
  for (const item of sorted) {
    let shelf = shelves.find((s) => s.h >= item.size && s.x + item.size <= width);
    if (!shelf) {
      shelf = { y: height, h: item.size, x: 0 };
      height += item.size;
      shelves.push(shelf);
    }
    item.x = shelf.x;
    item.y = shelf.y;
    shelf.x += item.size;
  }
  return height;
}

/**
 * Pack the base colour (and optionally normal) maps of every material used by
 * `parts` into one atlas and rewrite the UVs in place.
 */
export async function atlas(parts, { width, sizes = {}, defaultSize, normals = true }) {
  const byMaterial = new Map();
  for (const part of parts) {
    if (!byMaterial.has(part.material)) byMaterial.set(part.material, []);
    byMaterial.get(part.material).push(part);
  }
  const cells = Math.ceil(Math.sqrt(byMaterial.size));
  const items = [...byMaterial.entries()].map(([material, list]) => {
    let u0 = Infinity;
    let v0 = Infinity;
    let u1 = -Infinity;
    let v1 = -Infinity;
    for (const p of list) {
      for (let i = 0; i < p.uvs.length; i += 2) {
        u0 = Math.min(u0, p.uvs[i]);
        u1 = Math.max(u1, p.uvs[i]);
        v0 = Math.min(v0, p.uvs[i + 1]);
        v1 = Math.max(v1, p.uvs[i + 1]);
      }
    }
    // Snap the used UV window to whole tiles (with a little tolerance).
    u0 = Math.floor(u0 + 0.02);
    v0 = Math.floor(v0 + 0.02);
    u1 = Math.max(u0 + 1, Math.ceil(u1 - 0.02));
    v1 = Math.max(v0 + 1, Math.ceil(v1 - 0.02));
    if (u1 - u0 > 4 || v1 - v0 > 4) console.warn('  wide UV range on', material.getName(), u1 - u0, v1 - v0);
    const size = sizes[material.getName()] || defaultSize || Math.floor(width / cells / 16) * 16;
    return { material, list, u0, v0, u1: Math.min(u1, u0 + 8), v1: Math.min(v1, v0 + 8), size };
  });
  const height = Math.ceil(shelfPack(items, width) / 4) * 4;
  const pad = 4;
  const colorLayers = [];
  const normalLayers = [];
  let masked = false;
  for (const item of items) {
    const m = item.material;
    const factor = m.getBaseColorFactor();
    const inner = item.size - pad * 2;
    let color = textureBuffer(m.getBaseColorTexture());
    if (!color) color = await solid(factor.slice(0, 3).map((c) => Math.round(Math.pow(c, 1 / 2.2) * 255)));
    color = await tiled(await sharp(color).ensureAlpha().png().toBuffer(), item.u1 - item.u0, item.v1 - item.v0);
    let pipeline = sharp(color).resize(inner, inner, { fit: 'fill' });
    if (m.getBaseColorTexture() && factor.slice(0, 3).some((c) => c < 0.99)) {
      pipeline = sharp(await pipeline.png().toBuffer()).linear([...factor.slice(0, 3), 1], [0, 0, 0, 0]);
    }
    if (m.getAlphaMode() !== 'OPAQUE') masked = true;
    else pipeline = pipeline.removeAlpha().ensureAlpha(1);
    const colorOut = await pipeline.png().toBuffer();
    colorLayers.push({ input: await sharp(colorOut).extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: 'copy' }).png().toBuffer(), left: item.x, top: item.y });
    if (normals) {
      const half = item.size / 2;
      let normal = textureBuffer(m.getNormalTexture());
      if (normal) normal = await tiled(await sharp(normal).ensureAlpha().png().toBuffer(), item.u1 - item.u0, item.v1 - item.v0);
      else normal = await solid([128, 128, 255]);
      normalLayers.push({ input: await sharp(normal).resize(half, half, { fit: 'fill' }).removeAlpha().png().toBuffer(), left: item.x / 2, top: item.y / 2 });
    }
    for (const p of item.list) {
      for (let i = 0; i < p.uvs.length; i += 2) {
        const u = Math.min(1, Math.max(0, (p.uvs[i] - item.u0) / (item.u1 - item.u0)));
        const v = Math.min(1, Math.max(0, (p.uvs[i + 1] - item.v0) / (item.v1 - item.v0)));
        p.uvs[i] = (item.x + pad + u * inner) / width;
        p.uvs[i + 1] = (item.y + pad + v * inner) / height;
      }
    }
  }
  const color = await sharp({ create: { width, height, channels: 4, background: { r: 128, g: 128, b: 128, alpha: masked ? 0 : 1 } } })
    .composite(colorLayers).webp({ quality: 84, alphaQuality: 90 }).toBuffer();
  let normal = null;
  if (normals) {
    normal = await sharp({ create: { width: width / 2, height: height / 2, channels: 3, background: { r: 128, g: 128, b: 255 } } })
      .composite(normalLayers).webp({ quality: 90 }).toBuffer();
  }
  return { color, normal, masked };
}

export function merge(parts) {
  const count = parts.reduce((a, p) => a + p.positions.length / 3, 0);
  const tris = parts.reduce((a, p) => a + p.indices.length, 0);
  const skinned = !!parts[0].joints;
  const out = {
    positions: new Float32Array(count * 3),
    normals: new Float32Array(count * 3),
    uvs: new Float32Array(count * 2),
    joints: skinned ? new Uint16Array(count * 4) : null,
    weights: skinned ? new Float32Array(count * 4) : null,
    indices: new Uint32Array(tris)
  };
  let v = 0;
  let t = 0;
  for (const p of parts) {
    out.positions.set(p.positions, v * 3);
    out.normals.set(p.normals, v * 3);
    out.uvs.set(p.uvs, v * 2);
    if (skinned) {
      out.joints.set(p.joints, v * 4);
      out.weights.set(p.weights, v * 4);
    }
    for (let i = 0; i < p.indices.length; i++) out.indices[t++] = p.indices[i] + v;
    v += p.positions.length / 3;
  }
  return out;
}

/** Reduce to about `target` triangles, then drop unused vertices. */
export function simplify(mesh, target, maxError = 0.02) {
  let indices = mesh.indices;
  if (indices.length / 3 > target) {
    const n = mesh.positions.length / 3;
    const attributes = new Float32Array(n * 5);
    for (let i = 0; i < n; i++) {
      attributes.set(mesh.normals.subarray(i * 3, i * 3 + 3), i * 5);
      attributes.set(mesh.uvs.subarray(i * 2, i * 2 + 2), i * 5 + 3);
    }
    [indices] = MeshoptSimplifier.simplifyWithAttributes(
      indices, mesh.positions, 3, attributes, 5, [0.4, 0.4, 0.4, 1, 1], null, target * 3, maxError
    );
    // Leaves and other disjoint cards only shrink further with the sloppy pass.
    if (indices.length / 3 > target * 1.8) [indices] = MeshoptSimplifier.simplifySloppy(indices, mesh.positions, 3, null, target * 3, maxError * 2);
  }
  const remap = new Int32Array(mesh.positions.length / 3).fill(-1);
  const order = [];
  const out = new Uint32Array(indices.length);
  for (let i = 0; i < indices.length; i++) {
    const old = indices[i];
    if (remap[old] < 0) {
      remap[old] = order.length;
      order.push(old);
    }
    out[i] = remap[old];
  }
  const take = (src, size) => {
    if (!src) return null;
    const dst = new src.constructor(order.length * size);
    order.forEach((old, i) => dst.set(src.subarray(old * size, old * size + size), i * size));
    return dst;
  };
  return {
    positions: take(mesh.positions, 3),
    normals: take(mesh.normals, 3),
    uvs: take(mesh.uvs, 2),
    joints: take(mesh.joints, 4),
    weights: take(mesh.weights, 4),
    indices: out
  };
}

export function createMaterial(doc, name, maps, { roughness = 0.8, metalness = 0.05 } = {}) {
  const material = doc.createMaterial(name).setRoughnessFactor(roughness).setMetallicFactor(metalness);
  material.setBaseColorTexture(doc.createTexture(name + '_c').setImage(maps.color).setMimeType('image/webp'));
  if (maps.normal) material.setNormalTexture(doc.createTexture(name + '_n').setImage(maps.normal).setMimeType('image/webp'));
  if (maps.masked) material.setAlphaMode('MASK').setAlphaCutoff(0.45).setDoubleSided(true);
  return material;
}

export function createPrimitive(doc, buffer, mesh, material) {
  const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const count = mesh.positions.length / 3;
  const prim = doc.createPrimitive()
    .setMaterial(material)
    .setIndices(accessor('SCALAR', count < 65535 ? Uint16Array.from(mesh.indices) : mesh.indices))
    .setAttribute('POSITION', accessor('VEC3', mesh.positions))
    .setAttribute('NORMAL', accessor('VEC3', mesh.normals))
    .setAttribute('TEXCOORD_0', accessor('VEC2', mesh.uvs));
  if (mesh.joints) {
    prim.setAttribute('JOINTS_0', accessor('VEC4', mesh.joints));
    prim.setAttribute('WEIGHTS_0', accessor('VEC4', mesh.weights));
  }
  return prim;
}
