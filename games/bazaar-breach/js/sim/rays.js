// Ray casting and overlap queries against the map's boxes, accelerated by a
// uniform grid over x/z. Shared by the game, the bots and the lightmap baker.

const CELL = 2.5;

export function createRayGrid(boxes, half) {
  const n = Math.ceil((half * 2) / CELL);
  const cells = Array.from({ length: n * n }, () => []);
  const clamp = (v) => Math.min(n - 1, Math.max(0, v));
  const index = (v) => clamp(Math.floor((v + half) / CELL));
  const data = new Float64Array(boxes.length * 6);
  boxes.forEach((b, i) => {
    data.set([b.min[0], b.min[1], b.min[2], b.max[0], b.max[1], b.max[2]], i * 6);
    for (let z = index(b.min[2]); z <= index(b.max[2]); z++) {
      for (let x = index(b.min[0]); x <= index(b.max[0]); x++) cells[z * n + x].push(i);
    }
  });
  const stamp = new Int32Array(boxes.length);
  const top = boxes.reduce((m, b) => Math.max(m, b.max[1]), 0) + 0.1;
  let ray = 0;

  const grid = {
    boxes,
    /** Box hit by the last cast (-1 = the ground plane), and its face normal. */
    hitIndex: -1,
    normal: [0, 1, 0],

    /**
     * Distance along the (unit) direction to the first surface, or `max`.
     * `any` returns as soon as something is found; `skip(box)` ignores boxes.
     */
    cast(ox, oy, oz, dx, dy, dz, max, any, skip) {
      ray++;
      let best = max;
      let found = -2;
      if (dy < 0 && -oy / dy < best) {
        best = -oy / dy;
        found = -1;
        if (any) {
          this.hitIndex = -1;
          return best;
        }
      }
      const idx = 1 / (dx || 1e-9);
      const idy = 1 / (dy || 1e-9);
      const idz = 1 / (dz || 1e-9);
      let cx = Math.floor((ox + half) / CELL);
      let cz = Math.floor((oz + half) / CELL);
      let tx = Math.abs(dx) < 1e-9 ? Infinity : ((cx + (dx > 0 ? 1 : 0)) * CELL - half - ox) * idx;
      let tz = Math.abs(dz) < 1e-9 ? Infinity : ((cz + (dz > 0 ? 1 : 0)) * CELL - half - oz) * idz;
      const stepX = Math.abs(CELL * idx);
      const stepZ = Math.abs(CELL * idz);
      const sx = dx > 0 ? 1 : -1;
      const sz = dz > 0 ? 1 : -1;
      let entered = 0;
      let axis = 1;
      while (cx >= 0 && cz >= 0 && cx < n && cz < n && entered < best) {
        if (dy > 0 && oy + dy * entered > top) break;
        const list = cells[cz * n + cx];
        for (let li = 0; li < list.length; li++) {
          const i = list[li];
          if (stamp[i] === ray) continue;
          stamp[i] = ray;
          if (skip && skip(boxes[i])) continue;
          const k = i * 6;
          let a = (data[k] - ox) * idx;
          let b = (data[k + 3] - ox) * idx;
          let near = a < b ? a : b;
          let far = a < b ? b : a;
          let hitAxis = 0;
          a = (data[k + 1] - oy) * idy;
          b = (data[k + 4] - oy) * idy;
          let lo = a < b ? a : b;
          if (lo > near) {
            near = lo;
            hitAxis = 1;
          }
          far = Math.min(far, a < b ? b : a);
          a = (data[k + 2] - oz) * idz;
          b = (data[k + 5] - oz) * idz;
          lo = a < b ? a : b;
          if (lo > near) {
            near = lo;
            hitAxis = 2;
          }
          far = Math.min(far, a < b ? b : a);
          if (far >= near && far > 0) {
            const hit = near > 0 ? near : 0;
            if (hit < best) {
              best = hit;
              found = i;
              axis = hitAxis;
              if (any) {
                this.hitIndex = i;
                return best;
              }
            }
          }
        }
        if (tx < tz) {
          entered = tx;
          tx += stepX;
          cx += sx;
        } else {
          entered = tz;
          tz += stepZ;
          cz += sz;
        }
      }
      this.hitIndex = found;
      const nrm = this.normal;
      nrm[0] = 0;
      nrm[1] = 0;
      nrm[2] = 0;
      if (found === -1) nrm[1] = 1;
      else if (found >= 0) nrm[axis] = [dx, dy, dz][axis] > 0 ? -1 : 1;
      return best;
    },

    /** Is the straight line between two points free of solid geometry? */
    clear(a, b, skip) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dy, dz);
      if (len < 1e-4) return true;
      return this.cast(a.x, a.y, a.z, dx / len, dy / len, dz / len, len, true, skip) >= len;
    },

    /** Calls `fn(box)` for boxes overlapping the region (each once). */
    query(x0, z0, x1, z1, fn) {
      ray++;
      for (let z = index(z0); z <= index(z1); z++) {
        for (let x = index(x0); x <= index(x1); x++) {
          const list = cells[z * n + x];
          for (let li = 0; li < list.length; li++) {
            const i = list[li];
            if (stamp[i] === ray) continue;
            stamp[i] = ray;
            fn(boxes[i]);
          }
        }
      }
    },

    inside(x, y, z) {
      const list = cells[index(z) * n + index(x)];
      return list.some((i) => {
        const b = boxes[i];
        return x > b.min[0] + 0.001 && x < b.max[0] - 0.001 && y > b.min[1] + 0.001 && y < b.max[1] - 0.001 && z > b.min[2] + 0.001 && z < b.max[2] - 0.001;
      });
    }
  };
  return grid;
}
