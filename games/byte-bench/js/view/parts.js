// Procedural models for every part. Nothing is loaded from disk: each piece is
// boxes, cylinders and tubes placed with the numbers in layout.js.

import { CatmullRomCurve3, CurvePath, Group, LineCurve3, Mesh, MeshStandardMaterial, TubeGeometry, Vector3 } from 'three';
import { box, cyl, label, mat, metal, pcbTexture, plastic, ring, round } from './materials.js';
import { slotBox } from './layout.js';
import { COOLANTS } from '../sim/catalog.js';

/* ── light-up materials ───────────────────────────────────────────────── */
export const rainbow = Array.from({ length: 6 }, () => new MeshStandardMaterial({ color: '#ffffff', emissive: '#ff0000', roughness: 0.4 }));
export function glow(color, on, phase = 0) {
  if (color === 'rainbow') {
    const m = rainbow[phase % 6];
    m.emissiveIntensity = on ? 1.5 : 0.25;
    m.color.set(on ? '#222222' : '#9aa3b0');
    return m;
  }
  return on ? mat('#1c1f25', { glow: color, power: 1.7, rough: 0.4 }) : mat('#8b95a3', { glow: color, power: 0.08, rough: 0.5 });
}

export const tube = (points, radius, material, segments = 40) => {
  const m = new Mesh(new TubeGeometry(new CatmullRomCurve3(points, false, 'catmullrom', 0.4), segments, radius, 7, false), material);
  m.castShadow = true;
  m.userData.disposable = true;
  return m;
};

/* ── case ─────────────────────────────────────────────────────────────── */
export function caseModel(L, pc) {
  const g = new Group();
  const { w, h, d, box: c } = L;
  const skin = mat(c.color, { metal: 0.35, rough: 0.5 });
  const inner = mat(c.id === 'case-glass' ? '#cfd5dc' : c.id === 'case-office' ? '#8f9296' : '#252a33', { metal: 0.5, rough: 0.55 });
  const t = 0.07;
  g.add(box(w, t, d, skin, 0, t / 2, 0));
  g.add(box(w, t, d, skin, 0, h - t / 2, 0));
  g.add(box(w, h, t, inner, 0, h / 2, -d / 2 + t / 2));
  // rear wall with the port and slot openings left as gaps
  g.add(box(t, h - L.top + 0.02, d, skin, -w / 2 + t / 2, (h + L.top) / 2, 0));
  g.add(box(t, L.top - 0.1, 0.3, skin, -w / 2 + t / 2, L.top / 2, -d / 2 + 0.15));
  g.add(box(t, L.top - 0.1, 0.25, skin, -w / 2 + t / 2, L.top / 2, d / 2 - 0.125));
  g.add(box(t, 0.2, d, skin, -w / 2 + t / 2, 0.1, 0));
  for (let i = 0; i < 5; i++) g.add(box(t * 0.6, 0.05, d - 0.5, inner, -w / 2 + t / 2, L.top - 1.9 - i * 0.2, -0.02));
  // front: posts and a mesh of slats so the fans show through
  const fx = w / 2 - t / 2;
  g.add(box(t, h, 0.16, skin, fx, h / 2, -d / 2 + 0.08));
  g.add(box(t, h, 0.16, skin, fx, h / 2, d / 2 - 0.08));
  for (let y = 0.25; y < h - 0.1; y += 0.22) g.add(box(t * 0.5, 0.05, d - 0.3, skin, fx, y, 0));
  g.add(box(0.1, 0.34, d, plastic('#14171c'), fx + 0.03, h - 0.17, 0));
  const power = cyl(0.09, 0.05, metal('#dfe4ea'), fx + 0.1, h - 0.17, d / 2 - 0.45, 'x');
  power.userData = { kind: 'power' };
  g.add(power);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(0.16, 0.16, plastic('#14171c'), sx * (w / 2 - 0.4), -0.08, sz * (d / 2 - 0.3)));
  // standoffs and cable pass-throughs on the motherboard tray
  for (let i = 0; i < 3; i++) g.add(round(0.16, 0.55, 0.03, plastic('#0d0f13'), Math.min(L.left + L.bw + 0.16, w / 2 - 0.3), L.top - 0.55 - i * 0.85, L.trayZ, 0.06));
  if (c.id !== 'case-office') g.add(box(w - 0.14 - 1.0, 0.05, d - 0.1, inner, -0.5 - 0.0, L.shroudY, 0));
  // glass or steel side panel
  if (pc.panel === 'closed') {
    const side = c.panel === 'metal'
      ? box(w - 0.02, h - 0.02, 0.05, skin, 0, h / 2, d / 2 - 0.02)
      : box(w - 0.04, h - 0.04, 0.035, mat('#a8d8ff', { opacity: 0.13, rough: 0.05, metal: 0.6 }), 0, h / 2, d / 2 - 0.01);
    side.userData = { kind: 'panel' };
    g.add(side);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.add(cyl(0.07, 0.06, metal(), sx * (w / 2 - 0.18), h / 2 + sy * (h / 2 - 0.18), d / 2 + 0.02, 'z'));
  }
  if (c.id !== 'case-office') g.add(label('case:' + c.id, 1.2, 0.2, [c.brand.toUpperCase()], { fg: c.id === 'case-glass' ? '#39414d' : '#8f9bab' }).translateX(w / 2 - 1.1).translateY(h - 0.035).translateZ(d / 2 + 0.005));
  return g;
}

/* ── motherboard, chip, paste ─────────────────────────────────────────── */
export function boardModel(L, spec, item, rgb, on) {
  const g = new Group();
  const { map, on: at, bw, bh } = L;
  const P = (bx, by, bz) => at(bx, by, bz);
  const put = (mesh, p) => { mesh.position.copy(p); g.add(mesh); return mesh; };
  const surface = new MeshStandardMaterial({ map: pcbTexture(spec.color), roughness: 0.6, metalness: 0.25 });
  const edge = mat(spec.color, { rough: 0.7 });
  const pcb = box(bw, bh, 0.05, edge);
  pcb.material = [edge, edge, edge, edge, surface, edge];
  put(pcb, P(bw / 2, bh / 2, 0));
  const sink = metal(spec.id === 'mb-z7' || spec.id === 'mb-x5' ? '#4a515e' : '#8d95a3');
  if (L.form !== 'ITX') {
    put(round(0.4, 1.25, 0.34, plastic('#161a21')), P(0.22, 0.78, 0.19));
    put(box(0.36, 0.07, 0.02, glow(rgb, on && Boolean(spec.wifi), 2)), P(0.22, 0.3, 0.37));
    for (let i = 0; i < 8; i++) put(box(0.1, 0.2, 0.24, sink), P(0.62 + i * 0.12, 0.3, 0.14));
    for (let i = 0; i < 6; i++) put(box(0.18, 0.08, 0.24, sink), P(0.52, 0.56 + i * 0.11, 0.14));
  } else {
    put(round(0.22, 0.9, 0.3, plastic('#161a21')), P(0.13, 0.62, 0.17));
    for (let i = 0; i < 6; i++) put(box(0.1, 0.12, 0.22, sink), P(0.38 + i * 0.12, 0.16, 0.13));
  }
  // socket
  put(box(0.56, 0.56, 0.04, metal('#c7ccd3')), P(map.cpu[0], map.cpu[1], 0.045));
  put(box(0.44, 0.44, 0.02, plastic('#20242b')), P(map.cpu[0], map.cpu[1], 0.07));
  // memory slots with their clips
  const ramSlots = spec.ramSlots === 4 ? [0, 1, 2, 3] : [1, 3];
  const len = L.form === 'ITX' ? 1.25 : 1.33;
  for (const i of ramSlots) {
    put(box(0.085, len + 0.08, 0.07, plastic(i % 2 ? '#3d4450' : '#171b22')), P(map.ramX[i], map.ramY, 0.06));
    put(box(0.1, 0.09, 0.14, plastic('#d8dde4')), P(map.ramX[i], map.ramY - len / 2 - 0.06, 0.09));
  }
  // expansion slots, M.2, chipset, battery, headers
  put(box(0.95, 0.1, 0.1, metal('#c9ced6')), P(map.gpu[0] + 0.48, map.gpu[1], 0.08));
  if (spec.pcie1) put(box(0.28, 0.08, 0.09, plastic('#14171c')), P(map.pcie1[0], map.pcie1[1], 0.07));
  put(box(0.86, 0.17, 0.02, plastic('#10131a')), P(map.m2a[0], map.m2a[1], 0.035));
  if (spec.m2 > 1) put(box(0.86, 0.17, 0.02, plastic('#10131a')), P(map.m2b[0], map.m2b[1], 0.035));
  put(round(0.5, 0.42, 0.14, sink), P(map.chipset[0], map.chipset[1], 0.09));
  put(label('mb:' + spec.id, 0.9, 0.2, [spec.brand.toUpperCase() + ' ' + spec.name], { fg: '#d5dbe4' }), P(Math.min(bw - 0.55, map.chipset[0] - 0.55), bh - 0.33, 0.034));
  const coin = cyl(0.11, 0.05, metal(item.battery === 'flat' ? '#9b8f6a' : '#e1e5ea'), 0, 0, 0, 'z');
  coin.userData = { kind: 'battery' };
  put(coin, P(map.battery[0], map.battery[1], 0.055));
  const header = (key, wdt, hgt, color) => put(box(wdt, hgt, 0.12, plastic(color)), P(map[key][0], map[key][1], 0.085));
  header('atx24', 0.13, 0.55, '#e6e1d3');
  header('eps', 0.3, 0.11, '#1a1d23');
  header('front', 0.3, 0.09, '#1a1d23');
  header('casefans', 0.18, 0.07, '#e6e1d3');
  header('cpufan', 0.14, 0.07, '#e6e1d3');
  for (let i = 0; i < Math.min(3, spec.sata); i++) put(box(0.16, 0.09, 0.14, plastic('#a3333b')), P(map.sata[0], map.sata[1] + i * 0.11, 0.09));
  // rear port cluster
  for (let i = 0; i < 6; i++) put(box(0.12, 0.13, 0.16, metal('#d3d8df')), P(-0.02, 0.22 + i * 0.19, 0.13));
  return g;
}

export function cpuModel(L, spec) {
  const g = new Group();
  const [x, y] = L.map.cpu;
  const chip = box(0.42, 0.42, 0.035, mat('#2f6b4f', { rough: 0.6 }));
  chip.position.copy(L.on(x, y, 0.095));
  const lid = round(0.33, 0.33, 0.035, metal('#d5d9df'), 0, 0, 0, 0.012);
  lid.position.copy(L.on(x, y, 0.128));
  const text = label('cpu:' + spec.id, 0.3, 0.24, [spec.brand, spec.name.replace('Core ', 'C').replace('Vortex ', 'V')], { fg: '#3a414c' });
  text.position.copy(L.on(x, y, 0.149));
  const tri = box(0.045, 0.045, 0.012, metal('#e8b23c'));
  tri.position.copy(L.on(x - 0.17, y + 0.17, 0.118));
  g.add(chip, lid, text, tri);
  return g;
}

export function leverModel(L, latched) {
  const g = new Group();
  const [x, y] = L.map.cpu;
  const arm = new Group();
  arm.position.copy(L.on(x + 0.33, y + 0.27, 0.07));
  arm.add(box(0.03, 0.55, 0.03, metal('#dfe4ea'), 0, 0.27, 0), box(0.12, 0.03, 0.03, metal('#dfe4ea'), -0.045, 0.55, 0));
  if (!latched) arm.rotation.x = 1.2;
  g.add(arm);
  return g;
}

export function pasteModel(L, paste) {
  const g = new Group();
  const [x, y] = L.map.cpu;
  const old = paste.dried || paste.spent;
  const r = 0.045 + paste.amount * 0.12;
  const blob = cyl(r, 0.025, mat(old ? '#8a8577' : '#c9ced6', { rough: old ? 0.95 : 0.35, metal: old ? 0.05 : 0.6 }), 0, 0, 0, 'z', 18);
  blob.position.copy(L.on(x, y, 0.166));
  if (old) blob.scale.set(1.25, 1, 0.9);
  g.add(blob);
  return g;
}

/* ── fans ─────────────────────────────────────────────────────────────── */
/** A fan of the given size whose axle points along +Z before rotation. */
export function fanModel(size, lit, rgb, on, phase, broken) {
  const g = new Group();
  const r = size / 2;
  const frame = plastic('#161a21');
  for (const s of [-1, 1]) {
    g.add(box(size, size * 0.07, size * 0.2, frame, 0, s * (r - size * 0.035), 0));
    g.add(box(size * 0.07, size, size * 0.2, frame, s * (r - size * 0.035), 0, 0));
  }
  g.add(ring(r * 0.88, size * 0.028, lit ? glow(rgb, on, phase) : plastic('#2a2f38'), 0, 0, size * 0.09));
  const rotor = new Group();
  const blade = mat(lit ? '#e7ecf3' : '#3b424e', { opacity: lit ? 0.75 : undefined, rough: 0.4 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const b = box(r * 0.62, r * 0.3, 0.02, blade);
    b.position.set(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, 0);
    b.rotation.z = a + 0.35;
    b.rotation.x = 0.45;
    rotor.add(b);
  }
  rotor.add(cyl(r * 0.24, size * 0.14, broken ? mat('#8d3b32') : plastic('#20252e'), 0, 0, 0, 'z'));
  g.add(rotor);
  g.userData.rotor = broken ? null : rotor;
  return g;
}

export function caseFan(L, slot, spec, item, rgb, on) {
  const { center, size } = slotBox(L, slot);
  const s = Math.max(size.x, size.y, size.z);
  const f = fanModel(s, Boolean(spec.rgb), rgb, on, Number(slot.slice(4)), item.fault === 'dead');
  f.position.copy(center);
  if (slot[3] === 'F') f.rotation.y = -Math.PI / 2;
  if (slot[3] === 'R') f.rotation.y = Math.PI / 2;
  if (slot[3] === 'T') f.rotation.x = Math.PI / 2;
  return f;
}

/* ── coolers ──────────────────────────────────────────────────────────── */
export function airCooler(L, spec, item, rgb, on) {
  const g = new Group();
  const [x, y] = L.map.cpu;
  const at = (dx, dy, z) => L.on(x + dx, y + dy, z);
  const alu = metal('#c3c9d2');
  const put = (m, p) => { m.position.copy(p); g.add(m); return m; };
  put(box(0.5, 0.5, 0.09, metal('#c98a55')), at(0, 0, 0.21));
  let fan;
  if (spec.height < 1) {
    const r = spec.height > 0.7 ? 0.55 : 0.46;
    put(cyl(r * 0.4, spec.height - 0.28, alu, 0, 0, 0, 'z'), at(0, 0, 0.1 + spec.height / 2));
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const fin = put(box(r * 0.66, 0.022, spec.height - 0.34, alu), at(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 0.08 + spec.height / 2));
      fin.rotation.z = -a;
    }
    fan = fanModel(r * 2.05, false, rgb, on, 1, item.fault === 'dead');
    fan.position.copy(at(0, 0, spec.height));
  } else {
    const twin = spec.id === 'cool-twin';
    const stacks = twin ? [-0.36, 0.3] : [-0.04];
    for (const off of stacks) {
      for (let i = 0; i < 15; i++) put(box(0.36, 1.05, 0.025, alu), at(off, 0, 0.42 + i * (spec.height - 0.45) / 14));
      put(round(0.4, 1.09, 0.07, plastic('#171b22')), at(off, 0, spec.height + 0.04));
    }
    for (const px of [-0.14, 0.02, 0.16]) for (const py of [-0.16, 0.16]) put(cyl(0.04, spec.height - 0.2, metal('#c98a55'), 0, 0, 0, 'z'), at(px, py, spec.height / 2 + 0.14));
    fan = fanModel(1.08, false, rgb, on, 1, item.fault === 'dead');
    fan.rotation.y = Math.PI / 2;
    fan.position.copy(at(twin ? -0.02 : 0.32, 0, spec.height / 2 + 0.28));
  }
  g.add(fan);
  g.userData.rotor = fan.userData.rotor;
  put(label('cool:' + spec.id, 0.36, 0.2, [spec.brand.toUpperCase()], { fg: '#cfd6e0' }), at(spec.height < 1 ? 0 : -0.04, 0.42, spec.height < 1 ? spec.height + 0.16 : spec.height + 0.085));
  return g;
}

/** Radiator with its fans, along the top of the case. */
export function radiator(L, size, rgb, on, lit) {
  const g = new Group();
  const { center, size: s } = slotBox(L, 'rad');
  const length = size === 360 ? Math.min(s.x, 3.9) : Math.min(s.x, 2.75);
  const count = size === 360 ? 3 : 2;
  const x0 = -L.w / 2 + 0.35;
  g.add(round(length, 0.16, s.z, plastic('#1a1e26'), x0 + length / 2, center.y + 0.05, center.z));
  for (let i = 0; i < length / 0.09 - 2; i++) g.add(box(0.03, 0.14, s.z * 0.8, metal('#5c6573'), x0 + 0.12 + i * 0.09, center.y + 0.051, center.z + 0.02));
  g.userData.rotors = [];
  const fanSize = Math.min((length - 0.1) / count, s.z, 1.15);
  for (let i = 0; i < count; i++) {
    const f = fanModel(fanSize, lit, rgb, on, i, false);
    f.rotation.x = Math.PI / 2;
    f.position.set(x0 + (length / count) * (i + 0.5), center.y - 0.17, center.z);
    g.add(f);
    g.userData.rotors.push(f.userData.rotor);
  }
  return g;
}

export function aioCooler(L, spec, item, rgb, on) {
  const g = new Group();
  const [x, y] = L.map.cpu;
  const head = L.on(x, y, 0.33);
  g.add(cyl(0.34, 0.26, plastic('#14171d'), head.x, head.y, head.z, 'z'));
  g.add(ring(0.27, 0.028, glow(rgb, on, 3), head.x, head.y, head.z + 0.14));
  const badge = label('aio', 0.34, 0.16, ['HYDRO'], { fg: '#e8eef7' });
  badge.position.set(head.x, head.y, head.z + 0.14);
  g.add(badge);
  const rad = radiator(L, spec.rad, rgb, on, true);
  g.add(rad);
  g.userData.rotors = item.fault === 'dead' ? [] : rad.userData.rotors;
  const rc = slotBox(L, 'rad').center;
  const radX = -L.w / 2 + (spec.rad === 360 ? 3.9 : 2.75);
  for (const [i, off] of [-0.09, 0.09].entries()) {
    g.add(tube([
      new Vector3(head.x + 0.3, head.y + off, head.z + 0.02),
      new Vector3(head.x + 0.75 + i * 0.16, head.y + off + 0.1, head.z + 0.42 + i * 0.1),
      new Vector3(Math.min(radX + 0.1, head.x + 1.15 + i * 0.16), (head.y + rc.y) / 2 + 0.15, head.z + 0.5 + i * 0.1),
      new Vector3(radX - 0.05 - i * 0.2, rc.y - 0.06, rc.z + 0.34)
    ], 0.07, mat('#111318', { rough: 0.8 })));
  }
  return g;
}

export function cpuBlock(L, coolant) {
  const g = new Group();
  const [x, y] = L.map.cpu;
  const c = L.on(x, y, 0.3);
  const liquid = coolant ? mat(coolant, { glow: coolant, power: 0.5 }) : mat('#2b313b');
  g.add(box(0.66, 0.66, 0.05, metal('#c98a55'), c.x, c.y, c.z - 0.13));
  g.add(round(0.66, 0.66, 0.24, mat('#dbeeff', { opacity: 0.32, rough: 0.05, metal: 0.3 }), c.x, c.y, c.z));
  g.add(box(0.5, 0.12, 0.1, liquid, c.x, c.y + 0.12, c.z - 0.03), box(0.5, 0.12, 0.1, liquid, c.x, c.y - 0.12, c.z - 0.03), box(0.12, 0.36, 0.1, liquid, c.x, c.y, c.z - 0.03));
  for (const s of [-1, 1]) g.add(cyl(0.09, 0.14, metal('#d9dee5'), c.x + s * 0.18, c.y + s * 0.16, c.z + 0.18, 'z'));
  return g;
}

export function pumpModel(L, coolant) {
  const g = new Group();
  const { center: c } = slotBox(L, 'pump');
  g.add(cyl(0.25, 1.15, mat('#dbeeff', { opacity: 0.28, rough: 0.05 }), c.x, c.y + 0.2, c.z));
  if (coolant) g.add(cyl(0.2, 0.95, mat(coolant, { glow: coolant, power: 0.55 }), c.x, c.y + 0.11, c.z));
  g.add(cyl(0.29, 0.12, plastic('#14171d'), c.x, c.y + 0.83, c.z), cyl(0.3, 0.42, plastic('#14171d'), c.x, c.y - 0.57, c.z));
  g.add(ring(0.3, 0.02, mat('#6a7280', { metal: 0.8 }), c.x, c.y - 0.34, c.z).rotateX(Math.PI / 2));
  return g;
}

const hard = (points, radius, material) => {
  const path = new CurvePath();
  for (let i = 1; i < points.length; i++) path.add(new LineCurve3(points[i - 1], points[i]));
  const m = new Mesh(new TubeGeometry(path, 90, radius, 8, false), material);
  m.userData.disposable = true;
  return m;
};

export function loopTubes(L, pc, coolant, gpuHasBlock) {
  const g = new Group();
  const colour = coolant || '#aab4c2';
  const liquid = mat(colour, coolant ? { glow: colour, power: 0.35, rough: 0.15 } : { opacity: 0.4, rough: 0.1 });
  const [x, y] = L.map.cpu;
  const block = L.on(x, y, 0.48);
  const pump = slotBox(L, 'pump').center;
  const rad = slotBox(L, 'rad').center;
  const v = (a, b, c) => new Vector3(a, b, c);
  const radEnd = -L.w / 2 + (L.box.rad === 360 ? 3.75 : 2.65);
  const inlet = v(block.x + 0.18, block.y - 0.16, block.z);
  const outlet = v(block.x - 0.18, block.y + 0.16, block.z);
  if (gpuHasBlock && L.gpuSpec) {
    const gpu = slotBox(L, 'gpu');
    const gz = gpu.center.z + 0.55;
    const gx = gpu.center.x + 0.3;
    g.add(hard([v(pump.x, pump.y - 0.55, pump.z + 0.25), v(pump.x, pump.y - 0.55, gz + 0.1), v(gx, pump.y - 0.55, gz + 0.1), v(gx, gpu.center.y + 0.12, gz + 0.1), v(gx, gpu.center.y + 0.12, gz - 0.15)], 0.065, liquid));
    g.add(hard([v(gx - 0.45, gpu.center.y + 0.2, gz - 0.15), v(gx - 0.45, gpu.center.y + 0.2, gz + 0.02), v(inlet.x, gpu.center.y + 0.2, gz + 0.02), v(inlet.x, inlet.y, gz + 0.02), inlet], 0.065, liquid));
  } else {
    g.add(hard([v(pump.x, pump.y - 0.55, pump.z + 0.25), v(pump.x, pump.y - 0.55, block.z + 0.3), v(inlet.x, pump.y - 0.55, block.z + 0.3), v(inlet.x, inlet.y, block.z + 0.3), inlet], 0.065, liquid));
  }
  g.add(hard([outlet, v(outlet.x, outlet.y, block.z + 0.24), v(outlet.x, rad.y - 0.35, block.z + 0.24), v(rad.x - 0.4, rad.y - 0.35, rad.z + 0.55), v(rad.x - 0.4, rad.y, rad.z + 0.55)], 0.065, liquid));
  g.add(hard([v(radEnd, rad.y - 0.02, rad.z + 0.55), v(radEnd, rad.y - 0.38, rad.z + 0.55), v(pump.x, rad.y - 0.38, pump.z), v(pump.x, pump.y + 0.88, pump.z)], 0.065, liquid));
  return g;
}

/* ── memory, graphics, drives, supply, cards ──────────────────────────── */
export function ramStick(L, slot, spec, item, rgb, on) {
  const g = new Group();
  const { center, size } = slotBox(L, slot);
  const len = size.y - 0.06;
  g.add(box(0.035, len, 0.3, mat('#1f4d38'), center.x, center.y, center.z - 0.04));
  g.add(round(0.085, len * 0.93, 0.25, metal(spec.color), center.x, center.y, center.z + 0.01, 0.02));
  if (spec.rgb) g.add(round(0.08, len * 0.9, 0.07, glow(rgb, on, Number(slot[3])), center.x, center.y, center.z + 0.17, 0.025));
  else for (let i = 0; i < 6; i++) g.add(box(0.09, len * 0.07, 0.06, metal(spec.color), center.x, center.y - len * 0.36 + i * len * 0.145, center.z + 0.16));
  const text = label('ram:' + spec.id, len * 0.7, 0.16, [`${spec.brand.toUpperCase()} ${spec.gb}GB`], { fg: spec.rgb && spec.color !== '#161a20' ? '#3a414c' : '#e8eef7' });
  text.position.set(center.x + 0.045, center.y, center.z + 0.02);
  text.rotation.set(Math.PI / 2, Math.PI / 2, 0);
  g.add(text);
  if (item.fault) g.userData.faulty = true;
  return g;
}

export function gpuModel(L, spec, item, rgb, on) {
  const g = new Group();
  const { center: c, size: s } = slotBox(L, 'gpu');
  const len = spec.length;
  const x = -L.w / 2 + 0.09 + len / 2;
  const depth = 1.12;
  const y = c.y;
  g.add(box(len, 0.035, depth, mat('#163c2c'), x, y + 0.1, c.z));
  g.add(round(len - 0.05, 0.05, depth, metal(spec.color), x, y + 0.155, c.z, 0.02));
  if (item.block) {
    g.add(round(len - 0.12, 0.24, depth, mat('#dbeeff', { opacity: 0.3, rough: 0.05 }), x, y - 0.045, c.z, 0.05));
    g.add(box(len * 0.75, 0.05, 0.16, metal('#c98a55'), x, y - 0.02, c.z + 0.2), box(len * 0.75, 0.05, 0.16, metal('#c98a55'), x, y - 0.02, c.z - 0.2));
    g.userData.rotors = [];
  } else {
    g.add(round(len - 0.06, 0.26, depth, metal(spec.color), x, y - 0.06, c.z, 0.08));
    g.userData.rotors = [];
    for (let i = 0; i < spec.fans; i++) {
      const size = Math.min(0.95, (len - 0.15) / spec.fans);
      const f = fanModel(size, false, rgb, on, i, item.fault === 'deadfan' || item.fault === 'dead');
      f.rotation.x = Math.PI / 2;
      f.position.set(x - len / 2 + (len / spec.fans) * (i + 0.5), y - 0.2, c.z);
      g.add(f);
      g.userData.rotors.push(f.userData.rotor);
    }
  }
  g.add(box(len * 0.55, 0.05, 0.03, glow(rgb, on && Boolean(spec.rgb), 4), x + len * 0.12, y - 0.1, c.z + depth / 2 + 0.01));
  const name = label('gpu:' + spec.id, Math.min(1.4, len * 0.7), 0.22, [`${spec.brand.toUpperCase()} ${spec.name}`], { fg: spec.color === '#e4e7ec' ? '#1b222d' : '#eef2f8' });
  name.position.set(x - len * 0.08, y + 0.04, c.z + depth / 2 + 0.012);
  g.add(name);
  g.add(box(0.05, s.y + 0.22, depth + 0.02, metal('#c9ced6'), -L.w / 2 + 0.07, y, c.z));
  for (let i = 0; i < spec.conn; i++) g.add(box(0.24, 0.09, 0.14, plastic('#0d0f13'), x + len / 2 - 0.3 - i * 0.27, y + 0.22, c.z + 0.4));
  return g;
}

export function psuModel(L, spec) {
  const g = new Group();
  const { center: c, size: s } = slotBox(L, 'psu');
  g.add(round(s.x, s.y, s.z, metal('#262b34'), c.x, c.y, c.z, 0.05));
  const front = c.z + s.z / 2;
  g.add(label('psu:' + spec.id, s.x * 0.75, s.y * 0.6, ['VOLTCORE', `${spec.watts}W`], { bg: spec.watts >= 850 ? '#c8992f' : '#d8dde4', fg: '#151a22' }).translateX(c.x).translateY(c.y).translateZ(front + 0.004));
  for (let i = 0; i < 4; i++) g.add(box(0.14, 0.07, 0.05, plastic('#0d0f13'), c.x - s.x * 0.28 + i * s.x * 0.19, c.y + s.y / 2 + 0.01, c.z + s.z * 0.25));
  return g;
}

export function driveModel(L, slot, spec) {
  const g = new Group();
  const { center: c, size: s } = slotBox(L, slot);
  if (slot.startsWith('m2')) {
    g.add(box(0.8, 0.16, 0.025, mat('#14351f'), c.x, c.y, c.z));
    for (let i = 0; i < 3; i++) g.add(box(0.17, 0.12, 0.025, plastic('#101318'), c.x - 0.22 + i * 0.22, c.y, c.z + 0.022));
    const t = label('m2:' + spec.id, 0.55, 0.11, [`${spec.gb >= 1000 ? spec.gb / 1000 + 'TB' : spec.gb + 'GB'} NVMe`], { bg: '#e8ecf2', fg: '#1b222d' });
    t.position.set(c.x - 0.02, c.y, c.z + 0.04);
    g.add(t);
    return g;
  }
  const hdd = slot.startsWith('hdd');
  g.add(round(s.x, s.y, s.z, metal(hdd ? '#aeb5c0' : '#232831'), c.x, c.y, c.z, 0.03));
  const t = label('drive:' + spec.id, s.x * 0.86, s.y * (hdd ? 0.8 : 0.55), hdd ? [`VAULTIC ${spec.gb / 1000}TB HDD`] : ['VAULTIC', `${spec.gb >= 1000 ? spec.gb / 1000 + 'TB' : spec.gb + 'GB'} SSD`], { bg: hdd ? '#e8ecf2' : '#2f6fd0', fg: hdd ? '#1b222d' : '#ffffff' });
  t.position.set(c.x, c.y, c.z + s.z / 2 + 0.004);
  g.add(t);
  return g;
}

export function cardModel(L, spec) {
  const g = new Group();
  const { center: c, size: s } = slotBox(L, 'pcie1');
  g.add(box(s.x, 0.04, s.z, mat('#1d3b63'), c.x, c.y, c.z));
  g.add(box(s.x * 0.55, 0.07, s.z * 0.6, metal(spec.kind === 'capture' ? '#8a2f3a' : spec.kind === 'sound' ? '#9a7a2c' : '#8d95a3'), c.x + 0.1, c.y + 0.05, c.z));
  g.add(box(0.04, 0.32, s.z + 0.05, metal('#c9ced6'), -L.w / 2 + 0.07, c.y, c.z));
  if (spec.kind === 'wifi') for (const dz of [-0.14, 0.14]) g.add(cyl(0.035, 0.6, plastic('#14171d'), -L.w / 2 - 0.05, c.y + 0.28, c.z + dz));
  const t = label('card:' + spec.id, 0.6, 0.12, [spec.name.replace(' Card', '').toUpperCase()], { fg: '#eef2f8' });
  t.position.set(c.x, c.y, c.z + s.z / 2 + 0.006);
  g.add(t);
  return g;
}

export const coolantColor = (id) => (id ? COOLANTS.find((c) => c.id === id)?.color || null : null);
