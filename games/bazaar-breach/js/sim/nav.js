// A 0.5 m walk grid over the map and A* across it, for the bots.
import { STAND, STEP, blocking, floorBelow } from './physics.js';

const SIZE = 0.5;
const BODY = 0.36;

export function createNav(grid, half) {
  const n = Math.round((half * 2) / SIZE);
  const height = new Float32Array(n * n).fill(-1);
  const cost = new Float32Array(n * n).fill(1);
  const centre = (i) => -half + (i + 0.5) * SIZE;

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = centre(i);
      const z = centre(j);
      // Terrace and stairs count as floor; crates and tables are obstacles.
      let floor = 0;
      grid.query(x, z, x, z, (b) => {
        if (b.walk && b.min[0] <= x && b.max[0] >= x && b.min[2] <= z && b.max[2] >= z && b.max[1] > floor) floor = b.max[1];
      });
      // Anything a step up cannot clear is in the way. (Half a step here would
      // cut every staircase where the next tread is within a body's width.)
      if (blocking(grid, x, floor + STEP, z, STAND - STEP, BODY) === null) height[j * n + i] = floor;
    }
  }
  // Prefer the middle of streets over scraping along walls.
  for (let j = 1; j < n - 1; j++) {
    for (let i = 1; i < n - 1; i++) {
      const k = j * n + i;
      if (height[k] < 0) continue;
      if (height[k - 1] < 0 || height[k + 1] < 0 || height[k - n] < 0 || height[k + n] < 0) cost[k] = 2.2;
      else if (height[k - 2] < 0 || height[k + 2] < 0 || height[k - 2 * n] < 0 || height[k + 2 * n] < 0) cost[k] = 1.3;
    }
  }

  const toIndex = (x, z) => {
    const i = Math.min(n - 1, Math.max(0, Math.floor((x + half) / SIZE)));
    const j = Math.min(n - 1, Math.max(0, Math.floor((z + half) / SIZE)));
    return j * n + i;
  };

  function nearest(x, z) {
    const start = toIndex(x, z);
    if (height[start] >= 0) return start;
    const si = start % n;
    const sj = Math.floor(start / n);
    for (let r = 1; r < 12; r++) {
      let best = -1;
      let bestD = Infinity;
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          const i = si + di;
          const j = sj + dj;
          if (i < 0 || j < 0 || i >= n || j >= n || height[j * n + i] < 0) continue;
          const d = (centre(i) - x) ** 2 + (centre(j) - z) ** 2;
          if (d < bestD) {
            bestD = d;
            best = j * n + i;
          }
        }
      }
      if (best >= 0) return best;
    }
    return start;
  }

  const g = new Float32Array(n * n);
  const from = new Int32Array(n * n);
  const seen = new Int32Array(n * n);
  const closed = new Int32Array(n * n);
  let search = 0;
  const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  const passable = (a, b) => height[b] >= 0 && Math.abs(height[a] - height[b]) <= STEP;

  /** Can someone walk in a straight line between two nodes? */
  function straight(a, b) {
    const ax = a % n;
    const az = Math.floor(a / n);
    const bx = b % n;
    const bz = Math.floor(b / n);
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) * 3);
    let prev = a;
    for (let s = 1; s <= steps; s++) {
      const x = ax + 0.5 + ((bx - ax) * s) / steps;
      const z = az + 0.5 + ((bz - az) * s) / steps;
      // Check both sides of the line so shoulders clear corners.
      for (const [ox, oz] of [[0.3, 0.3], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3]]) {
        const k = Math.floor(z + oz) * n + Math.floor(x + ox);
        if (!passable(prev, k)) return false;
      }
      prev = Math.floor(z) * n + Math.floor(x);
    }
    return true;
  }

  function findPath(fx, fz, tx, tz) {
    const start = nearest(fx, fz);
    const goal = nearest(tx, tz);
    if (start === goal) return [{ x: centre(goal % n), z: centre(Math.floor(goal / n)) }];
    search++;
    const heap = [];
    const push = (k, f) => {
      heap.push([f, k]);
      let i = heap.length - 1;
      while (i > 0) {
        const up = (i - 1) >> 1;
        if (heap[up][0] <= heap[i][0]) break;
        [heap[up], heap[i]] = [heap[i], heap[up]];
        i = up;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          let c = i * 2 + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[i][0] <= heap[c][0]) break;
          [heap[i], heap[c]] = [heap[c], heap[i]];
          i = c;
        }
      }
      return top[1];
    };
    const gi = goal % n;
    const gj = Math.floor(goal / n);
    const guess = (k) => {
      const dx = Math.abs((k % n) - gi);
      const dz = Math.abs(Math.floor(k / n) - gj);
      return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
    };
    seen[start] = search;
    g[start] = 0;
    from[start] = -1;
    push(start, guess(start));
    while (heap.length) {
      const k = pop();
      if (k === goal) break;
      if (closed[k] === search) continue;
      closed[k] = search;
      const i = k % n;
      const j = Math.floor(k / n);
      for (const [di, dj] of STEPS) {
        const a = i + di;
        const b = j + dj;
        if (a < 0 || b < 0 || a >= n || b >= n) continue;
        const next = b * n + a;
        if (!passable(k, next) || closed[next] === search) continue;
        if (di && dj && (!passable(k, j * n + a) || !passable(k, b * n + i))) continue;
        const score = g[k] + (di && dj ? 1.414 : 1) * cost[next];
        if (seen[next] === search && score >= g[next]) continue;
        seen[next] = search;
        g[next] = score;
        from[next] = k;
        push(next, score + guess(next));
      }
    }
    if (seen[goal] !== search) return null;
    const raw = [];
    for (let k = goal; k !== -1; k = from[k]) raw.push(k);
    raw.reverse();
    // Pull the path taut.
    const path = [];
    let at = 0;
    while (at < raw.length - 1) {
      let next = Math.min(raw.length - 1, at + 24);
      while (next > at + 1 && !straight(raw[at], raw[next])) next--;
      path.push({ x: centre(raw[next] % n), z: centre(Math.floor(raw[next] / n)) });
      at = next;
    }
    return path;
  }

  return {
    findPath,
    walkable: (x, z) => height[toIndex(x, z)] >= 0,
    nearestPoint(x, z) {
      const k = nearest(x, z);
      const px = centre(k % n);
      const pz = centre(Math.floor(k / n));
      return { x: px, y: floorBelow(grid, px, Math.max(0, height[k]) + 0.01, pz), z: pz };
    }
  };
}
