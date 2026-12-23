// A tiny software renderer for pixel art. Bodies are built from rounded solids,
// lit from the upper front, quantised to a few tones per material, then given
// dark outlines and seams, so every pose of every fighter is shaded alike.

const LX = 0.45, LY = -0.68, LZ = 0.58;   // light, in screen space (y down, z out)

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
const pack = ([r, g, b]) => (0xff000000 | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;

// Each material: tones 0..3 from shadow to highlight, 4 = back light, 5 = outline.
export function makeMaterial(hex, { shine = 0.28, shade = '#1a0f33', rim = '#8fb8ff', glow = false } = {}) {
  const base = rgb(hex);
  if (glow) {
    const c = pack(base), light = pack(mix(base, [255, 255, 255], 0.55));
    return { ramp: [c, c, c, light, c, pack(mix(base, rgb(shade), 0.45))], glow: true };
  }
  const s = rgb(shade);
  return {
    ramp: [
      pack(mix(base, s, 0.62)),
      pack(mix(base, s, 0.3)),
      pack(base),
      pack(mix(base, [255, 244, 214], shine)),
      pack(mix(base, rgb(rim), 0.42)),
      pack(mix(base, [12, 6, 20], 0.8))
    ],
    glow: false
  };
}

export class Raster {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    const n = w * h;
    this.z = new Float32Array(n);
    this.mat = new Uint8Array(n);
    this.tone = new Uint8Array(n);
    this.materials = [null];
    this.index = new Map();
    this.clear();
  }

  clear() {
    this.z.fill(-1e9);
    this.mat.fill(0);
    this.x0 = this.w; this.y0 = this.h; this.x1 = 0; this.y1 = 0;
  }

  use(material) {
    let i = this.index.get(material);
    if (i === undefined) {
      i = this.materials.push(material) - 1;
      this.index.set(material, i);
    }
    return i;
  }

  grow(x0, y0, x1, y1) {
    if (x0 < this.x0) this.x0 = x0;
    if (y0 < this.y0) this.y0 = y0;
    if (x1 > this.x1) this.x1 = x1;
    if (y1 > this.y1) this.y1 = y1;
  }

  put(i, z, mat, nx, ny, nz, flat) {
    if (z <= this.z[i]) return;
    this.z[i] = z;
    this.mat[i] = mat;
    let tone;
    if (flat !== undefined) tone = flat;
    else {
      const d = nx * LX + ny * LY + nz * LZ;
      tone = d < 0.16 ? 0 : d < 0.5 ? 1 : d < 0.9 ? 2 : 3;
      if (nx < -0.74 && nz < 0.66) tone = 4;
    }
    this.tone[i] = tone;
  }

  // A tapered capsule from a to b (screen pixels, z toward the viewer).
  capsule(ax, ay, az, bx, by, bz, ra, rb, material, flat, bias = 0) {
    const mat = this.use(material);
    const r = Math.max(ra, rb);
    const x0 = Math.max(0, Math.floor(Math.min(ax - ra, bx - rb))), x1 = Math.min(this.w - 1, Math.ceil(Math.max(ax + ra, bx + rb)));
    const y0 = Math.max(0, Math.floor(Math.min(ay - ra, by - rb))), y1 = Math.min(this.h - 1, Math.ceil(Math.max(ay + ra, by + rb)));
    if (x1 < x0 || y1 < y0 || r <= 0) return;
    this.grow(x0, y0, x1, y1);
    const dx = bx - ax, dy = by - ay;
    const len = dx * dx + dy * dy || 1e-6;
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5;
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5;
        let t = ((px - ax) * dx + (py - ay) * dy) / len;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const rr = ra + (rb - ra) * t;
        const ex = px - (ax + dx * t), ey = py - (ay + dy * t);
        const d2 = ex * ex + ey * ey;
        if (d2 > rr * rr) continue;
        const h = Math.sqrt(rr * rr - d2);
        const inv = 1 / (rr || 1);
        this.put(y * this.w + x, az + (bz - az) * t + h + bias, mat, ex * inv, ey * inv, h * inv, flat);
      }
    }
  }

  ellipsoid(cx, cy, cz, rx, ry, rz, angle, material, flat, bias = 0) {
    const mat = this.use(material);
    const r = Math.max(rx, ry);
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(this.w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(this.h - 1, Math.ceil(cy + r));
    if (x1 < x0 || y1 < y0 || rx <= 0 || ry <= 0) return;
    this.grow(x0, y0, x1, y1);
    const c = Math.cos(angle), s = Math.sin(angle);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        const u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry;
        const d = u * u + v * v;
        if (d > 1) continue;
        const h = Math.sqrt(1 - d);
        let nx = (u * c) / rx - (v * s) / ry, ny = (u * s) / rx + (v * c) / ry, nz = h / rz;
        const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        this.put(y * this.w + x, cz + h * rz + bias, mat, nx / l, ny / l, nz / l, flat);
      }
    }
  }

  // Flat polygon (cloth, blades). tone picks the shade; points are [x, y].
  poly(points, z, material, tone = 2) {
    const mat = this.use(material);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y] of points) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
    x1 = Math.min(this.w - 1, Math.ceil(x1)); y1 = Math.min(this.h - 1, Math.ceil(y1));
    if (x1 < x0 || y1 < y0) return;
    this.grow(x0, y0, x1, y1);
    const n = points.length;
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5;
      const xs = [];
      for (let i = 0; i < n; i++) {
        const [ax, ay] = points[i], [bx, by] = points[(i + 1) % n];
        if ((ay <= py && by > py) || (by <= py && ay > py)) xs.push(ax + ((py - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const from = Math.max(x0, Math.round(xs[k])), to = Math.min(x1, Math.round(xs[k + 1]) - 1);
        for (let x = from; x <= to; x++) this.put(y * this.w + x, z, mat, 0, 0, 1, tone);
      }
    }
  }

  // Seams where one part passes in front of another, then the outline.
  finish(out32, seam = 5.5, outline = true) {
    const { w, h, z, mat, tone, materials } = this;
    const x0 = Math.max(0, this.x0 - 1), y0 = Math.max(0, this.y0 - 1);
    const x1 = Math.min(w - 1, this.x1 + 1), y1 = Math.min(h - 1, this.y1 + 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * w + x;
        const m = mat[i];
        const left = x > 0 ? i - 1 : i, right = x < w - 1 ? i + 1 : i;
        const up = y > 0 ? i - w : i, down = y < h - 1 ? i + w : i;
        if (m) {
          const d = z[i] + seam;
          const material = materials[m];
          if (!material.glow && ((mat[left] && z[left] > d) || (mat[right] && z[right] > d) || (mat[up] && z[up] > d) || (mat[down] && z[down] > d))) {
            out32[i] = material.ramp[5];
          } else out32[i] = material.ramp[tone[i]];
        } else if (outline) {
          let n = 0;
          if (mat[down]) n = mat[down];
          else if (mat[left]) n = mat[left];
          else if (mat[right]) n = mat[right];
          else if (mat[up]) n = mat[up];
          out32[i] = n && !materials[n].glow ? materials[n].ramp[5] : 0;
        }
      }
    }
  }
}
