// Where everything sits inside a case. Units are decimetres. The open side of
// the case faces +Z, the rear ports are at -X, the front fans at +X.

import { Vector3 } from 'three';
import { part } from '../sim/catalog.js';

const BOARD_SIZE = { ATX: [2.44, 3.05], mATX: [2.44, 2.44], ITX: [1.7, 1.7] };

// Positions on the board, measured from its top-left corner: [x, down].
const BOARD_MAP = {
  ATX: {
    cpu: [1.05, 0.82], ramX: [1.62, 1.77, 1.92, 2.07], ramY: 0.88, m2a: [0.95, 1.52], m2b: [0.95, 2.55],
    gpu: [0.35, 1.82], pcie1: [0.55, 2.3], chipset: [1.9, 2.25], sata: [2.32, 2.05], battery: [1.45, 2.2],
    atx24: [2.34, 0.95], eps: [0.55, 0.09], front: [2.05, 2.94], cpufan: [1.45, 0.1], pumpcable: [1.28, 0.1], casefans: [0.7, 2.96]
  },
  mATX: {
    cpu: [1.05, 0.82], ramX: [1.62, 1.77, 1.92, 2.07], ramY: 0.88, m2a: [0.95, 1.5], m2b: [0.95, 2.2],
    gpu: [0.35, 1.78], pcie1: [0.55, 2.0], chipset: [1.9, 1.95], sata: [2.32, 1.8], battery: [1.45, 2.05],
    atx24: [2.34, 0.95], eps: [0.55, 0.09], front: [2.05, 2.33], cpufan: [1.45, 0.1], pumpcable: [1.28, 0.1], casefans: [0.7, 2.35]
  },
  ITX: {
    cpu: [0.66, 0.66], ramX: [1.2, 1.3, 1.36, 1.5], ramY: 0.72, m2a: [0.6, 1.24], m2b: [0.62, 0.1],
    gpu: [0.25, 1.54], pcie1: [0.5, 1.6], chipset: [1.35, 1.52], sata: [1.62, 1.3], battery: [0.14, 1.32],
    atx24: [1.63, 0.6], eps: [0.18, 0.08], front: [1.3, 1.64], cpufan: [1.05, 0.06], pumpcable: [0.9, 0.06], casefans: [0.45, 1.64]
  }
};

export function layoutFor(pc) {
  const box = part(pc.caseId);
  const board = pc.slots.board ? part(pc.slots.board.id) : null;
  const form = board ? board.form : box.forms.includes('ATX') ? 'ATX' : box.forms.includes('mATX') ? 'mATX' : 'ITX';
  const [bw, bh] = BOARD_SIZE[form];
  const map = BOARD_MAP[form];
  const { w, h, d } = box;
  const left = -w / 2 + 0.14;
  const top = h - (box.rad ? 0.55 : 0.3);
  const z = -d / 2 + 0.22;
  const trayZ = -d / 2 + 0.1;

  /** A point on the board: x from the left edge, y down from the top, z above it. */
  const on = (bx, by, bz = 0) => new Vector3(left + bx, top - by, z + bz);
  const psuSize = box.psuForm === 'SFX' ? new Vector3(1.25, 0.64, 1.05) : new Vector3(1.55, 0.86, Math.min(1.5, d - 0.4));
  const psu = new Vector3(-w / 2 + 0.12 + psuSize.x / 2, 0.1 + psuSize.y / 2, -d / 2 + 0.16 + psuSize.z / 2);
  const shroudY = 0.14 + psuSize.y + 0.03;
  const cooler = pc.slots.cooler ? part(pc.slots.cooler.id) : null;
  const gpuSpec = pc.slots.gpu ? part(pc.slots.gpu.id) : null;
  const gpuLength = gpuSpec ? gpuSpec.length : Math.min(2.6, box.maxGpu);

  return { box, board, form, bw, bh, map, w, h, d, left, top, z, trayZ, on, psu, psuSize, shroudY, cooler, gpuSpec, gpuLength };
}

/** Centre and size of the space a slot occupies; used for ghosts and taps. */
export function slotBox(L, slot) {
  const v = (x, y, z) => new Vector3(x, y, z);
  const { map, on, w, h, d, box } = L;
  const at = (center, size) => ({ center, size });
  if (slot === 'board') return at(on(L.bw / 2, L.bh / 2, 0.02), v(L.bw, L.bh, 0.08));
  if (slot === 'cpu') return at(on(map.cpu[0], map.cpu[1], 0.08), v(0.55, 0.55, 0.1));
  if (slot === 'cooler') {
    const height = L.cooler?.height || (L.cooler ? 0.4 : Math.min(1.3, box.maxCooler));
    return at(on(map.cpu[0], map.cpu[1], height / 2 + 0.1), v(0.95, 0.95, height));
  }
  if (slot.startsWith('ram')) {
    const i = Number(slot[3]) - 1;
    return at(on(map.ramX[i], map.ramY, 0.2), v(0.12, L.form === 'ITX' ? 1.25 : 1.33, 0.36));
  }
  if (slot === 'm2a' || slot === 'm2b') return at(on(map[slot][0], map[slot][1], 0.05), v(0.82, 0.2, 0.07));
  if (slot === 'gpu') {
    const y = L.top - map.gpu[1];
    return at(v(-w / 2 + 0.08 + L.gpuLength / 2, y - 0.14, L.z + 0.62), v(L.gpuLength, 0.42, 1.15));
  }
  if (slot === 'pcie1') return at(on(map.pcie1[0] + 0.15, map.pcie1[1] + (L.gpuSpec ? 0.12 : 0), 0.3), v(0.95, 0.09, 0.55));
  if (slot === 'psu') return at(L.psu.clone(), L.psuSize.clone());
  if (slot.startsWith('ssd')) {
    const i = Number(slot[3]) - 1;
    const x = L.left + L.bw + 0.55;
    return at(v(Math.min(x, w / 2 - 0.75), L.top - 0.6 - i * 1.1, L.trayZ + 0.09), v(0.72, 0.98, 0.12));
  }
  if (slot.startsWith('hdd')) {
    const i = Number(slot[3]) - 1;
    const col = i > 1 ? 1 : 0;
    return at(v(w / 2 - 0.92 - col * 1.55, 0.26 + (i % 2) * 0.34, L.trayZ + 0.66), v(1.42, 0.26, 1.02));
  }
  if (slot.startsWith('fan')) {
    const pos = slot[3];
    const i = Number(slot.slice(4)) - 1;
    const size = Math.min(1.2, d - 0.55);
    if (pos === 'F') return at(v(w / 2 - 0.17, h - 0.82 - i * 1.27, 0.02), v(0.25, size, size));
    if (pos === 'R') return at(v(-w / 2 + 0.17, L.top - 0.72, 0.1), v(0.25, size, size));
    return at(v(-w / 2 + 0.85 + i * 1.27 + 0.2, h - 0.17, 0.05), v(size, 0.25, size));
  }
  const radLength = Math.min(w - 0.5, box.rad === 360 ? 3.9 : 2.75);
  if (slot === 'rad') return at(v(-w / 2 + 0.35 + radLength / 2, h - 0.2, 0.05), v(radLength, 0.28, Math.min(1.2, d - 0.6)));
  if (slot === 'pump') return at(v(w / 2 - 0.72, h / 2 + 0.15, 0.25), v(0.55, 1.6, 0.55));
  if (slot === 'tubes') return at(on(map.cpu[0] + 0.55, map.cpu[1] - 0.2, 0.75), v(0.5, 0.5, 0.5));
  return at(v(0, h / 2, 0), v(0.3, 0.3, 0.3));
}

/** Screw head positions for a fitted part. */
export function screwPoints(L, slot) {
  const v = (x, y, z) => new Vector3(x, y, z);
  const { center: c, size: s } = slotBox(L, slot);
  const { on, bw, bh, map, w } = L;
  if (slot === 'board') return [[0.1, 0.1], [bw - 0.1, 0.1], [0.1, bh / 2], [bw - 0.1, bh / 2], [0.1, bh - 0.1], [bw - 0.1, bh - 0.1]].map(([x, y]) => on(x, y, 0.06));
  if (slot === 'cooler') return [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]].map(([x, y]) => on(map.cpu[0] + x, map.cpu[1] + y, 0.14));
  if (slot === 'gpu') return [v(-w / 2 + 0.1, c.y + 0.12, c.z + 0.6), v(-w / 2 + 0.1, c.y - 0.14, c.z + 0.6)];
  if (slot === 'pcie1') return [v(-w / 2 + 0.12, c.y, c.z + 0.2)];
  if (slot.startsWith('m2')) return [on(map[slot][0] + 0.38, map[slot][1], 0.1)];
  const front = c.z + s.z / 2 + 0.02;
  if (slot === 'psu') return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => v(c.x + x * (s.x / 2 - 0.1), c.y + y * (s.y / 2 - 0.1), front));
  if (slot.startsWith('ssd')) return [v(c.x, c.y + s.y / 2 - 0.08, front), v(c.x, c.y - s.y / 2 + 0.08, front)];
  if (slot.startsWith('hdd')) return [v(c.x - s.x / 2 + 0.1, c.y, front), v(c.x + s.x / 2 - 0.1, c.y, front)];
  if (slot === 'rad') return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => v(c.x + x * (s.x / 2 - 0.1), c.y - s.y / 2, c.z + y * (s.z / 2 - 0.1)));
  if (slot === 'pump') return [v(c.x, c.y + s.y / 2 - 0.1, c.z + 0.3), v(c.x, c.y - s.y / 2 + 0.1, c.z + 0.3)];
  return [];
}

/** Where a cable ends (the socket you tap) and the path it takes to get there. */
export function cableRoute(L, id, tidy, seed) {
  const v = (x, y, z) => new Vector3(x, y, z);
  const { on, map, w, z, trayZ, psu, psuSize } = L;
  const psuTop = psu.y + psuSize.y / 2;
  const boardRight = L.left + L.bw;
  let k = seed;
  const wob = () => { k = (k * 9301 + 49297) % 233280; return k / 233280 - 0.5; };
  const loose = (p, amount = 1) => (tidy ? p : p.add(v(wob() * 0.45 * amount, wob() * 0.55 * amount, Math.abs(wob()) * 0.9 * amount)));
  const styles = { atx24: [0.085, '#1b1e24'], eps: [0.06, '#1b1e24'], pcie: [0.065, '#22262e'], front: [0.025, '#d7dbe2'], cpufan: [0.022, '#101216'], pumpcable: [0.022, '#101216'], casefans: [0.025, '#101216'] };
  let points;
  let radius;
  let color;
  [radius, color] = styles[id] || [0.03, '#c0353f'];

  if (id === 'atx24') {
    const end = on(map.atx24[0], map.atx24[1], 0.14);
    points = [v(psu.x + 0.35, psuTop - 0.05, z + 0.12), loose(v(boardRight + 0.3, psuTop + 0.15, trayZ + 0.15)), loose(v(boardRight + 0.34, end.y - 0.3, z + 0.14)), end.clone().add(v(0.2, 0, 0.08)), end];
  } else if (id === 'eps') {
    const end = on(map.eps[0], map.eps[1], 0.14);
    points = [v(psu.x - 0.45, psuTop - 0.05, z + 0.1), loose(v(-w / 2 + 0.07, psuTop + 0.6, trayZ + 0.1)), loose(v(-w / 2 + 0.08, L.top - 0.3, trayZ + 0.12), 0.5), end.clone().add(v(-0.05, 0.16, 0.06)), end];
  } else if (id === 'pcie') {
    const gpu = slotBox(L, 'gpu');
    const end = v(gpu.center.x + gpu.size.x / 2 - 0.45, gpu.center.y + 0.2, gpu.center.z + 0.45);
    points = [v(psu.x + 0.55, psuTop - 0.05, psu.z), loose(v(end.x + 0.45, psuTop + 0.2, z + 1.2)), loose(v(end.x + 0.3, end.y + 0.28, z + 1.25), 0.5), end.clone().add(v(0, 0.16, 0.02)), end];
  } else if (id.startsWith('pwr-') || id.startsWith('data-')) {
    const slot = id.slice(id.indexOf('-') + 1);
    const b = slotBox(L, slot);
    const data = id.startsWith('data-');
    const end = b.center.clone().add(v(data ? 0.14 : -0.14, -b.size.y / 2 - 0.01, b.size.z / 2 - 0.03));
    if (slot.startsWith('hdd')) end.set(b.center.x - b.size.x / 2, b.center.y, b.center.z + (data ? 0.3 : 0.08));
    const from = data ? on(map.sata[0], map.sata[1] + (slot.charCodeAt(slot.length - 1) % 3) * 0.11, 0.08) : v(psu.x + 0.6, psuTop - 0.1, z + 0.3);
    points = [from, loose(from.clone().lerp(end, 0.35).add(v(0.3, -0.1, 0.18)), 0.7), loose(from.clone().lerp(end, 0.75).add(v(-0.05, -0.25, 0.14)), 0.5), end];
    color = data ? '#d23a45' : '#262a31';
  } else if (id === 'front') {
    const end = on(map.front[0], map.front[1], 0.08);
    points = [v(w / 2 - 0.3, L.shroudY + 0.45, trayZ + 0.1), loose(v(w / 2 - 0.55, L.shroudY + 0.1, z + 0.35)), loose(v(end.x + 0.25, end.y - 0.18, z + 0.3), 0.6), end];
  } else if (id === 'cpufan') {
    const end = on(map.cpufan[0], map.cpufan[1], 0.09);
    const c = slotBox(L, 'cooler');
    points = [c.center.clone().add(v(0.3, 0.3, c.size.z * 0.2)), loose(end.clone().add(v(0.22, -0.02, 0.35)), 0.4), end];
  } else if (id === 'pumpcable') {
    const end = on(map.pumpcable[0], map.pumpcable[1], 0.09);
    const c = L.cooler?.type === 'block' ? slotBox(L, 'pump') : slotBox(L, 'cooler');
    points = [c.center.clone().add(v(0.05, 0.25, 0)), loose(end.clone().add(v(0.1, 0.2, 0.3)), 0.5), end];
  } else {
    const end = on(map.casefans[0], map.casefans[1], 0.09);
    points = [v(w / 2 - 0.35, 1.5, trayZ + 0.35), loose(v(boardRight, L.shroudY + 0.12, z + 0.2)), loose(v(end.x + 0.3, end.y - 0.12, z + 0.28), 0.4), end];
  }
  return { points, radius, color, end: points[points.length - 1] };
}
