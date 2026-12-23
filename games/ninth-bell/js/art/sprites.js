// Turns a fighter and a pose into a picture, once, and keeps it.
import { Raster } from './pixel.js';
import { solve } from './rig.js';
import { LOOKS, propsFor } from './looks.js';
import { frameFor, stanceOf } from './anims.js';
import { BODY } from '../sim/moves.js';

export const FRAME_W = 230, FRAME_H = 210, ORIGIN_X = 112, ORIGIN_Y = 196;

const rasters = new Map();
function raster(w, h) {
  const key = w + 'x' + h;
  let r = rasters.get(key);
  if (!r) rasters.set(key, (r = { r: new Raster(w, h), img: null }));
  r.r.clear();
  return r;
}

const mats = new Map();
function materialsFor(char, variant) {
  const key = char + '|' + variant;
  let m = mats.get(key);
  if (!m) mats.set(key, (m = LOOKS[char].mats()));
  return m;
}

// The toolbox the costumes draw with, in rig space.
function builder(R, P, s, ox, oy, J) {
  const X = (p) => ox + p[0] * s, Y = (p) => oy - p[1] * s, Z = (p) => (p[2] || 0) * s;
  return {
    P, s,
    white: WHITE,
    cap(a, b, ra, rb, m, bias = 0) { R.capsule(X(a), Y(a), Z(a), X(b), Y(b), Z(b), ra * s, rb * s, m, undefined, bias * s); },
    ball(p, r, m) { R.capsule(X(p), Y(p), Z(p), X(p), Y(p), Z(p), r * s, r * s, m); },
    line(a, b, r, m, tone, bias = 0) { R.capsule(X(a), Y(a), Z(a), X(b), Y(b), Z(b), Math.max(0.55, r * s), Math.max(0.55, r * s), m, tone, bias * s); },
    oval(p, rx, ry, rz, angle, m, tone, bias = 0) { R.ellipsoid(X(p), Y(p), Z(p), rx * s, ry * s, rz * s, angle, m, tone, bias * s); },
    cloth(points, z, m, tone) { R.poly(points.map((p) => [X(p), Y(p)]), z * s, m, tone); },
    // A point on the head: x forward, y up from its centre, turning with it.
    on(Jt, x, y, z = 0) {
      const c = Math.cos(Jt.headAngle), n = Math.sin(Jt.headAngle);
      return [Jt.head[0] + x * c + y * n, Jt.head[1] - x * n + y * c, Jt.head[2] + z];
    }
  };
}
const WHITE = { ramp: [0xffd8c8c8, 0xffe8dede, 0xfff4f0f0, 0xffffffff, 0xfff4f0f0, 0xff1a1018], glow: true };

// Draws one pose onto a fresh canvas. ox/oy is where the floor under the hips goes.
export function renderPose(char, pose, { scale = 1, w = FRAME_W, h = FRAME_H, ox = ORIGIN_X, oy = ORIGIN_Y, t = 0, variant = 0, outline = true, crop = true } = {}) {
  const holder = raster(w, h);
  const R = holder.r;
  const s = scale * BODY[char].scale;
  const P = propsFor(char);
  const J = solve(P, pose);
  const look = LOOKS[char];
  const m = materialsFor(char, variant);
  look.draw(builder(R, P, s, ox, oy, J), J, m, t, pose);

  // Keep only the part of the frame the figure covers, to save memory.
  const x0 = crop ? Math.max(0, Math.min(w - 1, R.x0 - 1)) : 0, y0 = crop ? Math.max(0, Math.min(h - 1, R.y0 - 1)) : 0;
  const x1 = crop ? Math.max(x0, Math.min(w - 1, R.x1 + 1)) : w - 1, y1 = crop ? Math.max(y0, Math.min(h - 1, R.y1 + 1)) : h - 1;
  const canvas = document.createElement('canvas');
  canvas.width = x1 - x0 + 1;
  canvas.height = y1 - y0 + 1;
  const g = canvas.getContext('2d');
  const img = holder.img || (holder.img = g.createImageData(w, h));
  const out = new Uint32Array(img.data.buffer);
  out.fill(0);
  R.finish(out, Math.max(4.5, 5 * s), outline);
  if (variant === 1) tint(out, 0.72, 0.62, 0.9, 18, 0, 30);        // the second fighter of a mirror match
  if (variant === 2) tint(out, 0.55, 0.45, 0.5, 26, 6, 10);        // ash-touched
  g.putImageData(img, -x0, -y0);

  const at = (p) => [p[0] * s, -p[1] * s];
  const anchors = {
    neck: at([J.collar[0] - 5, J.collar[1] - 1]),
    waist: at([J.pelvis[0] - 6, J.pelvis[1] + 2]),
    hips: at(J.pelvis),
    head: at(J.head),
    chest: at(J.chest),
    handN: at(J.armN.hand),
    handF: at(J.armF.hand),
    footN: at(J.legN.toe),
    footF: at(J.legF.toe)
  };
  if (look.tip) anchors.tip = at(look.tip(J, pose));
  return { canvas, anchors, ox: ox - x0, oy: oy - y0 };
}

function tint(out, r, g, b, ar, ag, ab) {
  for (let i = 0; i < out.length; i++) {
    const c = out[i];
    if (!c) continue;
    const cr = Math.min(255, (c & 255) * r + ar) | 0;
    const cg = Math.min(255, ((c >> 8) & 255) * g + ag) | 0;
    const cb = Math.min(255, ((c >> 16) & 255) * b + ab) | 0;
    out[i] = (0xff000000 | (cb << 16) | (cg << 8) | cr) >>> 0;
  }
}

const cache = new Map();
const LIMIT = 1600;
function remember(key, make) {
  let v = cache.get(key);
  if (v) return v;
  v = make();
  cache.set(key, v);
  if (cache.size > LIMIT) cache.delete(cache.keys().next().value);
  return v;
}

export function spriteFor(f, variant = 0) {
  const [name, pose, phase] = frameFor(f);
  return remember(`${f.char}|${variant}|${name}`, () => renderPose(f.char, pose(), { t: phase, variant }));
}

// Head and shoulders, drawn larger so the face has detail.
export function portrait(char, size, variant = 0) {
  return remember(`${char}|${variant}|face${size}`, () => {
    const scale = size / 38;
    const pose = { ...stanceOf(char), l: 2, h: 0 };
    const P = propsFor(char);
    const J = solve(P, pose);
    const s = scale * BODY[char].scale;
    return renderPose(char, pose, { scale, w: size, h: size, ox: Math.round(size * 0.47 - J.head[0] * s), oy: Math.round(size * 0.46 + J.head[1] * s), variant, crop: false });
  }).canvas;
}

// A whole figure for menus and cut scenes, at any size.
export function figure(char, pose, scale, key, variant = 0) {
  return remember(`${char}|${variant}|fig${scale}|${key}`, () => renderPose(char, pose, {
    scale, variant, w: Math.ceil(FRAME_W * scale), h: Math.ceil(FRAME_H * scale), ox: Math.round(ORIGIN_X * scale), oy: Math.round(ORIGIN_Y * scale)
  }));
}
