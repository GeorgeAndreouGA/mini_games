// Map props: bake node transforms, atlas, simplify, recentre and scale.
import { resolve } from 'node:path';
import sharp from 'sharp';
import { Document } from '@gltf-transform/core';
import { quantize } from '@gltf-transform/functions';
import { io, worldMatrix , writeGltf } from './lib.mjs';
import { atlas, collect, createMaterial, createPrimitive, merge, simplify } from './meshes.mjs';

export async function buildProps(id, model, file, dir, sizes) {
  const src = await io.read(file);
  const groups = Object.entries(model.parts).map(([name, patterns]) => {
    const tests = patterns.map((p) => new RegExp(p));
    const items = [];
    for (const node of src.getRoot().listNodes()) {
      const mesh = node.getMesh();
      if (!mesh || !tests.some((t) => t.test(node.getName()))) continue;
      const matrix = worldMatrix(node);
      for (const prim of mesh.listPrimitives()) items.push({ prim, matrix });
    }
    if (!items.length) throw new Error(`${id}: nothing matches ${name}`);
    return { name, parts: collect(items) };
  });

  const all = groups.flatMap((g) => g.parts);
  const materials = new Set(all.map((p) => p.material)).size;
  const width = materials === 1 ? model.tex : model.atlas || model.tex * Math.ceil(Math.sqrt(materials));
  const maps = await atlas(all, { width, defaultSize: materials === 1 ? model.tex : undefined, normals: !model.atlas });

  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene(id);
  const material = createMaterial(doc, id, maps);

  let total = 0;
  for (const group of groups) {
    let mesh = merge(group.parts);
    const tris = mesh.indices.length / 3;
    const ratio = model.ratio || 1;
    mesh = simplify(mesh, Math.round(tris * ratio), 0.03);
    total += mesh.indices.length / 3;

    // Centre on x/z, stand on y = 0 and scale to the wanted size in metres.
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < mesh.positions.length; i++) {
      min[i % 3] = Math.min(min[i % 3], mesh.positions[i]);
      max[i % 3] = Math.max(max[i % 3], mesh.positions[i]);
    }
    const [size, axis] = model.size[group.name];
    const a = 'xyz'.indexOf(axis);
    const scale = size / (max[a] - min[a]);
    const centre = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
    for (let i = 0; i < mesh.positions.length; i++) mesh.positions[i] = (mesh.positions[i] - centre[i % 3]) * scale;

    sizes[group.name] = [0, 1, 2].map((k) => +((max[k] - min[k]) * scale).toFixed(2));
    const prim = createPrimitive(doc, buffer, mesh, material);
    scene.addChild(doc.createNode(group.name).setMesh(doc.createMesh(group.name).addPrimitive(prim)));
  }
  await doc.transform(quantize());
  await writeGltf(doc, dir, id);
  console.log('prop', id, Object.keys(model.parts).join(' '), Math.round(total), 'tris');
}
