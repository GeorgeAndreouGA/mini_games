// Turns the state of a computer into a 3D group, plus the things you can tap:
// slots, screws, cable sockets, ghosts for the part you are holding, and dust.

import { BoxGeometry, BufferAttribute, BufferGeometry, EdgesGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, Points, PointsMaterial, Vector3 } from 'three';
import { part } from '../sim/catalog.js';
import * as P from '../sim/pc.js';
import { loopComplete } from '../sim/checks.js';
import { layoutFor, slotBox, screwPoints, cableRoute } from './layout.js';
import { canvasTexture, cyl, metal, round, mat, ring } from './materials.js';
import * as M from './parts.js';

const hitMat = new MeshBasicMaterial({ visible: false });
export const ghostMat = new MeshBasicMaterial({ color: '#4bffa5', transparent: true, opacity: 0.28, depthWrite: false, depthTest: false });
export const markMat = new MeshBasicMaterial({ color: '#ffc043', transparent: true, opacity: 0.9, depthTest: false });
const selectMat = new LineBasicMaterial({ color: '#ffc043', depthTest: false, transparent: true });
const geoCache = new Map();
const boxGeo = (s) => {
  const k = `${s.x.toFixed(2)},${s.y.toFixed(2)},${s.z.toFixed(2)}`;
  if (!geoCache.has(k)) geoCache.set(k, new BoxGeometry(s.x, s.y, s.z));
  return geoCache.get(k);
};

function target(size, center, data, priority) {
  const m = new Mesh(boxGeo(size), hitMat);
  m.position.copy(center);
  m.userData = { ...data, priority };
  return m;
}

const dustTexture = () => canvasTexture('dust', 64, 64, (g) => {
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(190,170,140,0.95)');
  grad.addColorStop(1, 'rgba(160,140,115,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
});

function dustCloud(L, pc, seed) {
  const amount = pc.dust0 ?? pc.dust;
  let n = seed || 17;
  const rnd = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
  const count = Math.min(600, Math.round(amount * 6));
  const pos = new Float32Array(count * 3);
  const { w, h, d } = L;
  for (let i = 0; i < count; i++) {
    const where = rnd();
    let p;
    if (where < 0.3) p = [(rnd() - 0.5) * (w - 0.3), 0.12 + rnd() * 0.25, (rnd() - 0.5) * (d - 0.3)];
    else if (where < 0.45) p = [(rnd() - 0.5) * (w - 0.3), L.shroudY + 0.05 + rnd() * 0.12, rnd() * (d / 2 - 0.2)];
    else if (where < 0.6) p = [w / 2 - 0.25 - rnd() * 0.4, rnd() * (h - 0.4) + 0.2, (rnd() - 0.5) * (d - 0.5)];
    else p = [L.left + rnd() * L.bw, L.top - rnd() * L.bh, L.z + 0.06 + rnd() * rnd() * 0.7];
    pos.set(p, i * 3);
  }
  for (const i of pc.swept || []) if (i < count) pos[i * 3 + 1] = -99;
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  const pts = new Points(geo, new PointsMaterial({ map: dustTexture(), size: 0.16, transparent: true, opacity: 0.85, depthWrite: false }));
  pts.userData.disposable = true;
  return pts;
}

/**
 * opts: { on, selected (slot id or 'cable:x'), ghosts: [slot], seed, markers }
 */
export function buildRig(pc, opts = {}) {
  const L = layoutFor(pc);
  const root = new Group();
  const rig = { root, L, groups: {}, hits: [], rotors: [], dust: null, markers: [] };
  const open = pc.panel === 'open';
  const boot = opts.on;
  const rgb = pc.rgb;
  const coolant = M.coolantColor(pc.coolant);
  const slotGroup = (slot, obj) => {
    const g = new Group();
    g.add(obj);
    rig.groups[slot] = g;
    root.add(g);
    return g;
  };
  const spin = (rotor, speed, axis = 'z') => { if (rotor && boot) rig.rotors.push({ mesh: rotor, speed, axis }); };

  root.add(M.caseModel(L, pc));
  const s = pc.slots;
  if (s.board) {
    slotGroup('board', M.boardModel(L, part(s.board.id), s.board, rgb, boot));
    rig.groups.board.add(M.leverModel(L, pc.latched));
  }
  if (s.cpu) slotGroup('cpu', M.cpuModel(L, part(s.cpu.id)));
  if (pc.paste && s.cpu && !s.cooler) slotGroup('paste', M.pasteModel(L, pc.paste));
  if (s.cooler) {
    const spec = part(s.cooler.id);
    const fanOn = pc.cables.cpufan && !s.cooler.fault;
    if (spec.type === 'air') {
      const g = M.airCooler(L, spec, s.cooler, rgb, boot);
      slotGroup('cooler', g);
      if (fanOn) spin(g.userData.rotor, 22);
    } else if (spec.type === 'aio') {
      const g = M.aioCooler(L, spec, s.cooler, rgb, boot);
      slotGroup('cooler', g);
      if (fanOn) g.userData.rotors.forEach((r) => spin(r, 18));
    } else slotGroup('cooler', M.cpuBlock(L, coolant));
  }
  for (const slot of P.RAM_SLOTS) if (s[slot]) slotGroup(slot, M.ramStick(L, slot, part(s[slot].id), s[slot], rgb, boot));
  for (const slot of P.DRIVE_SLOTS) if (s[slot]) slotGroup(slot, M.driveModel(L, slot, part(s[slot].id)));
  if (s.gpu) {
    const spec = part(s.gpu.id);
    const g = M.gpuModel(L, spec, s.gpu, rgb, boot);
    slotGroup('gpu', g);
    if (pc.cables.pcie || !spec.conn) g.userData.rotors.forEach((r) => spin(r, 20));
  }
  if (s.pcie1) slotGroup('pcie1', M.cardModel(L, part(s.pcie1.id)));
  if (s.psu) slotGroup('psu', M.psuModel(L, part(s.psu.id)));
  for (const slot of P.FAN_SLOTS) {
    if (!s[slot]) continue;
    const g = M.caseFan(L, slot, part(s[slot].id), s[slot], rgb, boot);
    slotGroup(slot, g);
    if (pc.cables.casefans) spin(g.userData.rotor, 16);
  }
  if (s.rad) {
    const g = M.radiator(L, part(s.rad.id).rad, rgb, boot, true);
    slotGroup('rad', g);
    g.userData.rotors.forEach((r) => spin(r, 17));
  }
  if (s.pump) slotGroup('pump', M.pumpModel(L, coolant));
  if (s.tubes) slotGroup('tubes', M.loopTubes(L, pc, coolant, Boolean(s.gpu && s.gpu.block)));

  /* cables */
  const seed = opts.seed || 5;
  let i = 0;
  for (const cable of P.requiredCables(pc)) {
    const route = cableRoute(L, cable.id, pc.tidy, seed + 31 * i++);
    const plugged = pc.cables[cable.id];
    if (plugged) {
      root.add(M.tube(route.points, route.radius, mat(route.color, { rough: 0.75 })));
      const plug = round(route.radius * 2.6, route.radius * 2.6, route.radius * 2.2, mat('#e6e1d3'), route.end.x, route.end.y, route.end.z, 0.01);
      root.add(plug);
      if (open) rig.hits.push(target(new Vector3(0.2, 0.2, 0.2), route.end, { kind: 'cable', id: cable.id }, 2));
    } else if (open && opts.markers !== false) {
      const marker = ring(0.09, 0.022, markMat, route.end.x, route.end.y, route.end.z + 0.08);
      marker.renderOrder = 5;
      root.add(marker);
      rig.markers.push(marker);
      // the loose end dangles toward its socket
      const loose = route.points.slice(0, -1);
      loose.push(route.end.clone().add(new Vector3(0.18, -0.28, 0.38)));
      root.add(M.tube(loose, route.radius, mat(route.color, { rough: 0.75 })));
      rig.hits.push(target(new Vector3(0.28, 0.28, 0.28), marker.position, { kind: 'cable', id: cable.id }, 1));
    }
    if (opts.selected === 'cable:' + cable.id) {
      const marker = ring(0.13, 0.02, markMat, route.end.x, route.end.y, route.end.z + 0.08);
      marker.renderOrder = 6;
      root.add(marker);
      rig.markers.push(marker);
    }
  }

  /* what can be tapped */
  if (!open) {
    rig.hits.push(target(new Vector3(L.w, L.h, 0.1), new Vector3(0, L.h / 2, L.d / 2), { kind: 'panel' }, 6));
  } else {
    for (const slot of P.availableSlots(pc)) {
      const filled = Boolean(s[slot]);
      if (!filled && slot === 'cooler' && s.cpu) continue;
      if (!filled && slot === 'tubes') continue;
      if (slot === 'cpu' && s.cooler) continue;
      const b = slotBox(L, slot);
      const pad = slot.startsWith('ram') ? new Vector3(0.02, 0.04, 0.1) : new Vector3(0.08, 0.08, 0.1);
      rig.hits.push(target(b.size.clone().add(pad), b.center, { kind: 'slot', slot }, slot === 'board' ? 5 : filled ? 3 : 4));
    }
    if (s.board) {
      const [bx, by] = L.map.battery;
      rig.hits.push(target(new Vector3(0.28, 0.28, 0.2), L.on(bx, by, 0.1), { kind: 'slot', slot: 'board', part: 'battery' }, 2));
    }
    /* screws */
    for (const slot of P.ALL_SLOTS) {
      if (!s[slot] || !P.screwTotal(slot)) continue;
      const done = pc.screws[slot] || 0;
      screwPoints(L, slot).forEach((p, n) => {
        if (n < done) {
          const head = cyl(0.045, 0.04, metal('#e3e7ee'), p.x, p.y, p.z, 'z', 12);
          root.add(head);
        } else if (opts.markers !== false) {
          const hole = ring(0.07, 0.018, markMat, p.x, p.y, p.z + 0.02);
          hole.renderOrder = 4;
          root.add(hole);
          rig.markers.push(hole);
          rig.hits.push(target(new Vector3(0.2, 0.2, 0.2), p, { kind: 'screw', slot }, 0));
        }
      });
    }
  }
  const power = new Vector3(L.w / 2 + 0.06, L.h - 0.17, L.d / 2 - 0.45);
  rig.hits.push(target(new Vector3(0.3, 0.3, 0.4), power, { kind: 'power' }, 0));

  /* ghosts for the part in hand */
  for (const slot of opts.ghosts || []) {
    const b = slotBox(L, slot);
    const size = b.size.clone().add(new Vector3(0.04, 0.04, 0.04));
    const g = new Mesh(boxGeo(size), ghostMat);
    g.position.copy(b.center);
    g.renderOrder = 7;
    root.add(g);
    rig.hits.push(target(size, b.center, { kind: 'ghost', slot }, -1));
  }
  if (opts.selected && !opts.selected.startsWith('cable:') && P.ALL_SLOTS.includes(opts.selected)) {
    const b = slotBox(L, opts.selected);
    const outline = new LineSegments(new EdgesGeometry(boxGeo(b.size.clone().add(new Vector3(0.07, 0.07, 0.07)))), selectMat);
    outline.position.copy(b.center);
    outline.renderOrder = 8;
    outline.userData.disposable = true;
    root.add(outline);
  }
  if (pc.dust > 0) {
    rig.dust = dustCloud(L, pc, opts.seed);
    root.add(rig.dust);
  }
  rig.hits.forEach((h) => root.add(h));
  rig.lit = boot && (P.installed(pc).some((x) => x.spec.rgb) || loopComplete(pc));
  return rig;
}

export function disposeRig(rig) {
  rig.root.traverse((o) => { if (o.userData.disposable) o.geometry.dispose(); });
}
