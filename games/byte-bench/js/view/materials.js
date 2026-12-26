// Shared materials, geometries and canvas-drawn textures. Cached so that
// rebuilding the PC after every click costs almost nothing.

import {
  BoxGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  SRGBColorSpace, TorusGeometry
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const mats = new Map();
export function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!mats.has(key)) {
    const m = o.basic
      ? new MeshBasicMaterial({ color, transparent: o.opacity !== undefined, opacity: o.opacity ?? 1, depthWrite: o.opacity === undefined, side: o.both ? DoubleSide : undefined })
      : new MeshStandardMaterial({
        color, roughness: o.rough ?? 0.55, metalness: o.metal ?? 0.15, transparent: o.opacity !== undefined, opacity: o.opacity ?? 1,
        depthWrite: o.opacity === undefined, emissive: o.glow ?? '#000000', emissiveIntensity: o.power ?? 1
      });
    mats.set(key, m);
  }
  return mats.get(key);
}
export const metal = (color = '#b9c0ca') => mat(color, { metal: 0.85, rough: 0.32 });
export const plastic = (color) => mat(color, { metal: 0.05, rough: 0.6 });

const geos = new Map();
const cached = (key, make) => { if (!geos.has(key)) geos.set(key, make()); return geos.get(key); };
const r3 = (n) => Math.round(n * 1000) / 1000;

export function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new Mesh(cached(`b${r3(w)},${r3(h)},${r3(d)}`, () => new BoxGeometry(w, h, d)), material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = !material.transparent;
  return m;
}
export function round(w, h, d, material, x = 0, y = 0, z = 0, radius = 0.04) {
  const rad = Math.min(radius, w / 2.1, h / 2.1, d / 2.1);
  const m = new Mesh(cached(`r${r3(w)},${r3(h)},${r3(d)},${r3(rad)}`, () => new RoundedBoxGeometry(w, h, d, 2, rad)), material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = !material.transparent;
  return m;
}
export function cyl(radius, length, material, x = 0, y = 0, z = 0, axis = 'y', segments = 24) {
  const m = new Mesh(cached(`c${r3(radius)},${r3(length)},${segments}`, () => new CylinderGeometry(radius, radius, length, segments)), material);
  m.position.set(x, y, z);
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  m.castShadow = m.receiveShadow = !material.transparent;
  return m;
}
export function ring(radius, tube, material, x = 0, y = 0, z = 0) {
  const m = new Mesh(cached(`t${r3(radius)},${r3(tube)}`, () => new TorusGeometry(radius, tube, 8, 40)), material);
  m.position.set(x, y, z);
  return m;
}

const textures = new Map();
export function canvasTexture(key, width, height, draw) {
  if (!textures.has(key)) {
    const c = document.createElement('canvas');
    c.width = width; c.height = height;
    draw(c.getContext('2d'), width, height);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    textures.set(key, t);
  }
  return textures.get(key);
}

/** A flat printed sticker: brand lettering on drives, supplies and chips. */
export function label(key, width, height, lines, o = {}) {
  const scale = 190;
  const tex = canvasTexture('label:' + key, Math.round(width * scale), Math.round(height * scale), (g, w, h) => {
    if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, w, h); }
    g.fillStyle = o.fg || '#e8eef7';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const size = Math.min(h / (lines.length + 0.6), w / Math.max(...lines.map((l) => l.length)) * 1.8);
    lines.forEach((line, i) => {
      g.font = `700 ${Math.round(size * (i ? 0.72 : 1))}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      g.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.05);
    });
  });
  const key2 = 'sticker:' + key;
  if (!mats.has(key2)) mats.set(key2, new MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6, metalness: 0.1 }));
  const geo = cached(`p${r3(width)},${r3(height)}`, () => new BoxGeometry(width, height, 0.004));
  const sideless = mats.get(key2);
  const m = new Mesh(geo, [mat('#000000', { opacity: 0 }), mat('#000000', { opacity: 0 }), mat('#000000', { opacity: 0 }), mat('#000000', { opacity: 0 }), sideless, mat('#000000', { opacity: 0 })]);
  return m;
}

/** Circuit traces and solder pads for a motherboard. */
export function pcbTexture(color) {
  return canvasTexture('pcb:' + color, 512, 512, (g, w, h) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    let n = 7;
    const rnd = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
    g.lineWidth = 2;
    for (let i = 0; i < 230; i++) {
      let x = rnd() * w;
      let y = rnd() * h;
      g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.2)';
      g.beginPath();
      g.moveTo(x, y);
      for (let s = 0; s < 3; s++) {
        const len = 12 + rnd() * 60;
        const dir = Math.floor(rnd() * 3);
        x += dir === 1 ? 0 : len; y += dir === 0 ? 0 : len * (rnd() < 0.5 ? -1 : 1);
        g.lineTo(x, y);
      }
      g.stroke();
      g.fillStyle = 'rgba(232,190,110,0.55)';
      g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.14)';
    for (let i = 0; i < 260; i++) g.fillRect(rnd() * w, rnd() * h, 4 + rnd() * 7, 3 + rnd() * 3);
  });
}
