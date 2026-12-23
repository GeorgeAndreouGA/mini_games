// Turns the grid in layout.js into collision boxes, textured quads (with their
// lightmap rectangles), prop placements and lamps. Pure and deterministic: the
// game and tools/breach-assets/bake.mjs must get identical rectangles.
import {
  ARCHES, CELL, DOORS, FLOORS, LAMPS, PLATFORMS, PROPS, SIZE, STAIRS,
  buildGrid, wx, wz
} from './layout.js';
import PROP_SIZES from './prop-sizes.json' with { type: 'json' };

export const TUNNEL_HEIGHT = 3.2;
export const LIGHTMAP_WIDTH = 1024;
const TEXELS_PER_METRE = 8;

// Metres covered by one repeat of each surface texture.
export const UV_SCALE = {
  sand: 4, cobble: 3.2, concrete: 4, tiles: 3, sandstone: 3, blocks: 3,
  plaster: 4, whitewash: 4, wood: 2, planks: 2, iron: 2.6
};

const PROP_KIND = {
  crate: 'wood', crateTarp: 'wood', boxTall: 'wood', boxFlat: 'wood', drum: 'metal',
  barrelBlue: 'metal', barrelRed: 'metal', barrelYellow: 'metal', container: 'metal',
  truck: 'metal', sandbags: 'stone', jersey: 'stone'
};

function hash(a, b, c = 0) {
  let h = (a * 374761393 + b * 668265263 + c * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Wall finishes, picked per block of 3 x 3 cells.
const FINISHES = [
  { mat: 'plaster', tint: [1.18, 1.05, 0.86], base: 'blocks', trim: [0.95, 0.86, 0.72] },
  { mat: 'whitewash', tint: [1.12, 0.98, 0.78], base: 'blocks', trim: [0.82, 0.62, 0.45] },
  { mat: 'sandstone', tint: [1.0, 0.94, 0.82], base: null, trim: [0.9, 0.82, 0.68] },
  { mat: 'plaster', tint: [1.3, 1.0, 0.72], base: 'sandstone', trim: [0.92, 0.8, 0.6] },
  { mat: 'blocks', tint: [1.08, 0.98, 0.82], base: null, trim: [0.85, 0.76, 0.62] },
  { mat: 'whitewash', tint: [1.0, 0.74, 0.55], base: 'sandstone', trim: [0.9, 0.8, 0.66] }
];

export function buildingHeight(c, r) {
  if (c <= 0 || r <= 0 || c >= SIZE - 1 || r >= SIZE - 1) return 9.5;
  return [6, 7, 8.2][Math.floor(hash(Math.floor(c / 3), Math.floor(r / 3), 7) * 3)];
}

function finishAt(c, r) {
  // The depot yard has a metal sheet wall on its outer side.
  if (c === 0 && r >= 1 && r <= 9) return { mat: 'iron', tint: [1.1, 1.05, 1], base: 'blocks', trim: [0.6, 0.5, 0.45] };
  return FINISHES[Math.floor(hash(Math.floor((c + 1) / 3), Math.floor((r + 2) / 3), 3) * FINISHES.length)];
}

export function buildMap() {
  const grid = buildGrid();
  const boxes = [];
  const quads = [];
  const props = [];
  const lamps = [];
  const at = (c, r) => (c < 0 || r < 0 || c >= SIZE || r >= SIZE ? null : grid[r][c]);

  function quad(o, u, v, mat, tint = [1, 1, 1]) {
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(...n) || 1;
    quads.push({ o, u, v, n: [n[0] / len, n[1] / len, n[2] / len], mat, tint });
  }

  /** Solid box. kind: wall | stone | wood | metal. */
  function solid(min, max, kind = 'wall', extra) {
    const box = { min, max, kind, solid: true, ...extra };
    boxes.push(box);
    return box;
  }

  /** The faces of a box as quads; `skip` lists faces to leave out. */
  function faces(min, max, mat, tint, skip = '') {
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dz = z1 - z0;
    if (!skip.includes('+x')) quad([x1, y0, z1], [0, 0, -dz], [0, dy, 0], mat, tint);
    if (!skip.includes('-x')) quad([x0, y0, z0], [0, 0, dz], [0, dy, 0], mat, tint);
    if (!skip.includes('+z')) quad([x0, y0, z1], [dx, 0, 0], [0, dy, 0], mat, tint);
    if (!skip.includes('-z')) quad([x1, y0, z0], [-dx, 0, 0], [0, dy, 0], mat, tint);
    if (!skip.includes('+y')) quad([x0, y1, z1], [dx, 0, 0], [0, 0, -dz], mat, tint);
    if (!skip.includes('-y')) quad([x0, y0, z0], [dx, 0, 0], [0, 0, dz], mat, tint);
  }

  /** Greedy rectangles of cells sharing a key. */
  function rectangles(keyOf, visit) {
    const done = new Set();
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const key = keyOf(c, r);
        if (key === null || done.has(r * SIZE + c)) continue;
        let w = 1;
        while (w < 6 && c + w < SIZE && !done.has(r * SIZE + c + w) && keyOf(c + w, r) === key) w++;
        let h = 1;
        for (; h < 6 && r + h < SIZE; h++) {
          let row = true;
          for (let i = 0; i < w; i++) if (done.has((r + h) * SIZE + c + i) || keyOf(c + i, r + h) !== key) row = false;
          if (!row) break;
        }
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) done.add((r + j) * SIZE + c + i);
        visit(c, r, w, h, key);
      }
    }
  }

  /* ---- floors, ceilings, roofs ---- */
  const floorTint = { sand: [1.12, 1.0, 0.82], cobble: [1.0, 0.92, 0.8], concrete: [1.15, 1.1, 1.02], tiles: [1.15, 1.03, 0.86] };
  rectangles((c, r) => FLOORS[grid[r][c]] || null, (c, r, w, h, mat) => {
    quad([wx(c), 0, wz(r + h)], [w * CELL, 0, 0], [0, 0, -h * CELL], mat, floorTint[mat]);
  });
  rectangles((c, r) => (grid[r][c] === 't' ? 'ceil' : null), (c, r, w, h) => {
    quad([wx(c), TUNNEL_HEIGHT, wz(r)], [w * CELL, 0, 0], [0, 0, h * CELL], 'blocks', [0.82, 0.76, 0.66]);
  });
  rectangles((c, r) => (grid[r][c] === '#' || grid[r][c] === 't' ? String(buildingHeight(c, r)) : null), (c, r, w, h, key) => {
    quad([wx(c), Number(key), wz(r + h)], [w * CELL, 0, 0], [0, 0, -h * CELL], 'sand', [0.8, 0.72, 0.6]);
  });
  // Ground underneath everything, so shots and grenades never fall out.
  boxes.push({ min: [wx(0), -1, wz(0)], max: [wx(SIZE), 0, wz(SIZE)], kind: 'wall', solid: true, ground: true });

  /* ---- building collision: one box per horizontal run of equal cells ---- */
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE;) {
      const code = grid[r][c];
      if (code !== '#' && code !== 't') { c++; continue; }
      let w = 1;
      while (c + w < SIZE && grid[r][c + w] === code && buildingHeight(c + w, r) === buildingHeight(c, r)) w++;
      const y0 = code === 't' ? TUNNEL_HEIGHT : 0;
      solid([wx(c), y0, wz(r)], [wx(c + w), buildingHeight(c, r), wz(r + 1)], 'wall');
      c += w;
    }
  }

  /* ---- walls ---- */
  // side, neighbour offset, start corner and direction along the wall.
  const SIDES = [
    { dc: 0, dr: 1, n: [0, 0, 1] },
    { dc: 0, dr: -1, n: [0, 0, -1] },
    { dc: 1, dr: 0, n: [1, 0, 0] },
    { dc: -1, dr: 0, n: [-1, 0, 0] }
  ];

  function wallSpan(c, r, side) {
    const code = at(c, r);
    if (code !== '#' && code !== 't') return null;
    const other = at(c + side.dc, r + side.dr);
    if (other === null) return null;
    let y0 = code === 't' ? TUNNEL_HEIGHT : 0;
    let y1 = buildingHeight(c, r);
    if (other === '#') y0 = Math.max(y0, buildingHeight(c + side.dc, r + side.dr));
    else if (other === 't') y1 = Math.min(y1, TUNNEL_HEIGHT);
    if (y1 - y0 < 0.01) return null;
    const finish = finishAt(c, r);
    return { y0, y1, finish, other, key: [y0, y1, finish.mat, finish.tint[1], finish.base, other === 't'].join() };
  }

  /** A quad on the wall of cell (c, r), `along` metres from its left end. */
  function wallRect(c, r, side, along, length, y0, y1, out, mat, tint) {
    const [nx, , nz] = side.n;
    // Left end of the face as seen from outside.
    const ox = nx > 0 ? wx(c + 1) : nx < 0 ? wx(c) : nz > 0 ? wx(c) : wx(c + 1);
    const oz = nz > 0 ? wz(r + 1) : nz < 0 ? wz(r) : nx > 0 ? wz(r + 1) : wz(r);
    const tx = nz;
    const tz = -nx;
    quad([ox + tx * along + nx * out, y0, oz + tz * along + nz * out], [tx * length, 0, tz * length], [0, y1 - y0, 0], mat, tint);
  }

  /** A box sticking out of that wall (for windows, doors, beams...). */
  function wallBox(c, r, side, along, width, y0, y1, depth, mat, tint) {
    const [nx, , nz] = side.n;
    const ox = nx > 0 ? wx(c + 1) : nx < 0 ? wx(c) : nz > 0 ? wx(c) : wx(c + 1);
    const oz = nz > 0 ? wz(r + 1) : nz < 0 ? wz(r) : nx > 0 ? wz(r + 1) : wz(r);
    const tx = nz;
    const tz = -nx;
    const ax = ox + tx * along;
    const az = oz + tz * along;
    const bx = ax + tx * width + nx * depth;
    const bz = az + tz * width + nz * depth;
    const back = nx > 0 ? '-x' : nx < 0 ? '+x' : nz > 0 ? '-z' : '+z';
    faces([Math.min(ax, bx), y0, Math.min(az, bz)], [Math.max(ax, bx), y1, Math.max(az, bz)], mat, tint, back);
  }

  for (let s = 0; s < 4; s++) {
    const side = SIDES[s];
    const horizontal = side.dr !== 0;
    for (let a = 0; a < SIZE; a++) {
      for (let b = 0; b < SIZE;) {
        const c = horizontal ? b : a;
        const r = horizontal ? a : b;
        const span = wallSpan(c, r, side);
        if (!span) { b++; continue; }
        let run = 1;
        while (run < 4 && b + run < SIZE) {
          const next = wallSpan(horizontal ? b + run : a, horizontal ? a : b + run, side);
          if (!next || next.key !== span.key) break;
          run++;
        }
        // The run's left end (seen from outside) depends on the facing.
        const leftmost = s === 0 || s === 3 ? 0 : run - 1;
        const lc = horizontal ? b + leftmost : a;
        const lr = horizontal ? a : b + leftmost;
        const length = run * CELL;
        const { y0, y1, finish } = span;
        const inside = span.other === 't';
        if (inside) {
          wallRect(lc, lr, side, 0, length, y0, y1, 0, 'blocks', [0.86, 0.8, 0.7]);
        } else if (finish.base && y0 < 0.01 && y1 > 2) {
          wallRect(lc, lr, side, 0, length, 0, 1.1, 0, finish.base, [0.92, 0.84, 0.72]);
          wallRect(lc, lr, side, 0, length, 1.1, y1, 0, finish.mat, finish.tint);
        } else {
          wallRect(lc, lr, side, 0, length, y0, y1, 0, finish.mat, finish.tint);
        }
        if (!inside && y1 > 5) wallBox(lc, lr, side, 0, length, y1 - 0.22, y1 + 0.06, 0.14, 'blocks', finish.trim);
        b += run;
      }
    }
  }

  /* ---- street furniture on the walls ---- */
  const CLOTH = [[1.5, 0.42, 0.3], [0.35, 0.75, 0.95], [1.5, 1.15, 0.45], [0.55, 1.0, 0.6]];
  const GLASS = [0.1, 0.13, 0.17];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c] !== '#') continue;
      for (let s = 0; s < 4; s++) {
        const side = SIDES[s];
        const other = at(c + side.dc, r + side.dr);
        if (other === null || other === '#' || other === 't') continue;
        const h = buildingHeight(c, r);
        const roll = hash(c, r, s + 11);
        const tone = hash(c, r, s + 23);
        const depot = other === 'c';
        if (roll < 0.34) {
          const y = 3.1 + (tone > 0.7 ? 0.3 : 0);
          wallBox(c, r, side, 0.66, 1.18, y - 0.09, y + 1.39, 0.06, 'wood', [0.8, 0.62, 0.45]);
          wallRect(c, r, side, 0.76, 0.98, y, y + 1.3, 0.066, 'whitewash', GLASS);
          wallBox(c, r, side, 1.22, 0.06, y, y + 1.3, 0.09, 'wood', [0.7, 0.55, 0.4]);
          wallBox(c, r, side, 0.55, 1.4, y - 0.2, y - 0.09, 0.16, 'blocks', [1.05, 0.95, 0.8]);
          if (tone < 0.35) {
            const paint = CLOTH[Math.floor(tone * 100) % CLOTH.length].map((v) => v * 0.6);
            wallBox(c, r, side, 0.12, 0.5, y, y + 1.3, 0.05, 'planks', paint);
            wallBox(c, r, side, 1.88, 0.5, y, y + 1.3, 0.05, 'planks', paint);
          }
        } else if (roll < 0.45 && !depot) {
          wallBox(c, r, side, 0.45, 1.6, 0, 2.62, 0.07, 'blocks', [1.05, 0.95, 0.8]);
          wallBox(c, r, side, 0.6, 1.3, 0, 2.42, 0.1, 'planks', tone > 0.5 ? [0.8, 0.6, 0.45] : [0.42, 0.72, 0.8]);
          wallBox(c, r, side, 1.72, 0.07, 1.1, 1.22, 0.16, 'iron', [0.5, 0.5, 0.5]);
          if (tone > 0.45) {
            // A sloping cloth awning, seen from above and below.
            const [nx, , nz] = side.n;
            const tx = nz;
            const tz = -nx;
            const ox = nx > 0 ? wx(c + 1) : nx < 0 ? wx(c) : nz > 0 ? wx(c) : wx(c + 1);
            const oz = nz > 0 ? wz(r + 1) : nz < 0 ? wz(r) : nx > 0 ? wz(r + 1) : wz(r);
            const x = ox + tx * 0.25;
            const z = oz + tz * 0.25;
            const cloth = CLOTH[Math.floor(tone * 97) % CLOTH.length];
            quad([x + nx * 1.1, 2.7, z + nz * 1.1], [tx * 2, 0, tz * 2], [-nx * 1.1, 0.45, -nz * 1.1], 'whitewash', cloth);
            quad([x + nx * 1.1 + tx * 2, 2.69, z + nz * 1.1 + tz * 2], [-tx * 2, 0, -tz * 2], [-nx * 1.1, 0.45, -nz * 1.1], 'whitewash', cloth);
          }
        } else if (roll < 0.66 && !depot) {
          for (let i = 0; i < 4; i++) wallBox(c, r, side, 0.3 + i * 0.6, 0.16, h - 0.9, h - 0.72, 0.45, 'wood', [0.6, 0.45, 0.32]);
        } else if (roll < 0.73) {
          wallBox(c, r, side, 0.2, 0.11, 0, h - 0.3, 0.11, 'iron', [0.75, 0.75, 0.75]);
        } else if (roll < 0.79 && !depot) {
          wallBox(c, r, side, 0.7, 0.9, 2.5, 3.05, 0.34, 'whitewash', [0.8, 0.82, 0.84]);
          wallRect(c, r, side, 0.82, 0.66, 2.57, 2.98, 0.346, 'iron', [0.4, 0.4, 0.42]);
        }
      }
    }
  }

  /* ---- passage beams and lamps ---- */
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c] !== 't') continue;
      const alongX = at(c - 1, r) === 't' && at(c + 1, r) === 't' && at(c, r + 2) !== 't';
      if (alongX) {
        if (at(c, r - 1) === '#') faces([wx(c), TUNNEL_HEIGHT - 0.24, wz(r)], [wx(c) + 0.22, TUNNEL_HEIGHT, wz(r + 1)], 'wood', [0.62, 0.47, 0.33], '+y');
      } else if (at(c - 1, r) === '#') {
        faces([wx(c), TUNNEL_HEIGHT - 0.24, wz(r)], [wx(c + 3), TUNNEL_HEIGHT, wz(r) + 0.22], 'wood', [0.62, 0.47, 0.33], '+y');
      }
    }
  }
  for (const [col, row] of LAMPS) {
    const x = wx(col);
    const z = wz(row);
    faces([x - 0.18, TUNNEL_HEIGHT - 0.16, z - 0.18], [x + 0.18, TUNNEL_HEIGHT - 0.02, z + 0.18], 'whitewash', [2.6, 2.0, 1.2], '+y');
    lamps.push({ x, y: TUNNEL_HEIGHT - 0.35, z, color: [1, 0.72, 0.42], intensity: 4.2, range: 9 });
  }

  /* ---- terrace and steps ---- */
  for (const p of PLATFORMS) {
    const min = [wx(p.c0), 0, wz(p.r0)];
    const max = [wx(p.c1), p.height, wz(p.r1)];
    solid(min, max, 'stone', { walk: true });
    faces(min, max, 'sandstone', [0.98, 0.9, 0.76], '-y+y');
    quad([min[0], p.height, max[2]], [max[0] - min[0], 0, 0], [0, 0, min[2] - max[2]], 'tiles', [1.1, 0.98, 0.82]);
    faces([min[0] - 0.08, p.height - 0.14, min[2]], [min[0], p.height + 0.001, max[2]], 'blocks', [1, 0.9, 0.75], '+x');
  }
  for (const s of STAIRS) {
    const x0 = wx(s.c0);
    const step = (wx(s.c1) - x0) / s.steps;
    for (let i = 0; i < s.steps; i++) {
      const min = [x0 + i * step, 0, wz(s.r0)];
      const max = [wx(s.c1), ((i + 1) * s.height) / s.steps, wz(s.r1)];
      solid(min, [i + 1 === s.steps ? max[0] : min[0] + step, max[1], max[2]], 'stone', { walk: true });
      faces(min, [min[0] + step, max[1], max[2]], 'blocks', [1.02, 0.93, 0.78], '-y+x');
    }
  }

  /* ---- archways ---- */
  for (const a of ARCHES) {
    const cx = wx(a.col);
    const cz = wz(a.row);
    const half = a.span / 2;
    const gap = a.gap / 2;
    const thick = 0.45;
    const spring = 2.7;
    const rise = 1.15;
    const top = 5.1;
    const tint = [1.02, 0.92, 0.76];
    // Build in the arch's own frame: t across the opening, d through it.
    const block = (t0, t1, y0, y1, extraDepth = 0) => {
      const d = thick + extraDepth;
      const min = a.axis === 'x' ? [cx + t0, y0, cz - d] : [cx - d, y0, cz + t0];
      const max = a.axis === 'x' ? [cx + t1, y1, cz + d] : [cx + d, y1, cz + t1];
      solid(min, max, 'stone');
      faces(min, max, a.material, tint, y0 < 0.01 ? '-y' : '');
    };
    block(-half, -gap, 0, spring);
    block(gap, half, 0, spring);
    block(-half, -half + 0.5, 0, 0.6, 0.08);
    block(half - 0.5, half, 0, 0.6, 0.08);
    const slices = 4;
    for (let k = 0; k < slices; k++) {
      const h = (k + 0.5) / slices;
      const open = gap * Math.sqrt(1 - h * h);
      block(-half, -open, spring + (k * rise) / slices, spring + ((k + 1) * rise) / slices);
      block(open, half, spring + (k * rise) / slices, spring + ((k + 1) * rise) / slices);
    }
    block(-half, half, spring + rise, top);
    block(-half, half, top, top + 0.2, 0.12);
  }

  /* ---- double doors ---- */
  for (const d of DOORS) {
    const cx = wx(d.col);
    const cz = wz(d.row);
    const leaf = (d.width - d.opening) / 2;
    for (const [t0, t1] of [[-d.width / 2, -d.width / 2 + leaf], [d.width / 2 - leaf, d.width / 2]]) {
      const min = [cx + t0, 0, cz - 0.11];
      const max = [cx + t1, 2.9, cz + 0.11];
      solid(min, max, 'wood');
      faces(min, max, 'planks', [0.72, 0.55, 0.42], '-y');
      for (const y of [0.45, 2.3]) faces([cx + t0, y, cz - 0.14], [cx + t1, y + 0.14, cz + 0.14], 'iron', [0.45, 0.45, 0.45]);
    }
    faces([cx - d.width / 2, 2.9, cz - 0.22], [cx + d.width / 2, 3.25, cz + 0.22], 'wood', [0.55, 0.4, 0.3]);
    solid([cx - d.width / 2, 2.9, cz - 0.22], [cx + d.width / 2, 3.25, cz + 0.22], 'wood');
  }

  /* ---- market stalls ---- */
  for (const [col, row, paint] of [[24.3, 8.6, 0], [20.6, 2.4, 2]]) {
    const x = wx(col);
    const z = wz(row);
    for (const [dx, dz] of [[-1.3, -0.8], [1.2, -0.8], [-1.3, 0.7], [1.2, 0.7]]) {
      const min = [x + dx, 0, z + dz];
      const max = [x + dx + 0.1, 2.45, z + dz + 0.1];
      solid(min, max, 'wood');
      faces(min, max, 'wood', [0.7, 0.52, 0.36], '-y');
    }
    faces([x - 1.45, 2.45, z - 0.95], [x + 1.45, 2.53, z + 0.95], 'whitewash', CLOTH[paint]);
    solid([x - 1.2, 0, z - 0.55], [x + 1.2, 0.95, z + 0.55], 'wood');
    faces([x - 1.2, 0.82, z - 0.55], [x + 1.2, 0.95, z + 0.55], 'planks', [0.85, 0.66, 0.48]);
    faces([x - 1.1, 0, z - 0.45], [x + 1.1, 0.82, z + 0.45], 'wood', [0.55, 0.4, 0.28], '-y+y');
  }

  /* ---- props ---- */
  for (const [type, col, row, turns, lift = 0] of PROPS) {
    const x = wx(col);
    const z = wz(row);
    if (type === 'palm') {
      // A trunk built here, with the model's crown on top of it.
      const h = 3.6 + hash(Math.round(col * 10), Math.round(row * 10)) * 1.2;
      const ring = 7;
      for (let i = 0; i < ring; i++) {
        const a0 = (i / ring) * Math.PI * 2;
        const a1 = ((i + 1) / ring) * Math.PI * 2;
        const p0 = [x + Math.sin(a0) * 0.2, 0, z + Math.cos(a0) * 0.2];
        const p1 = [x + Math.sin(a1) * 0.2, 0, z + Math.cos(a1) * 0.2];
        quad(p0, [p1[0] - p0[0], 0, p1[2] - p0[2]], [0, h, 0], 'planks', [0.72, 0.56, 0.4]);
      }
      solid([x - 0.2, 0, z - 0.2], [x + 0.2, h, z + 0.2], 'wood');
      props.push({ type, x, y: h - 0.45, z, ry: turns * (Math.PI / 2) });
      continue;
    }
    const size = PROP_SIZES[type];
    const w = turns % 2 ? size[2] : size[0];
    const d = turns % 2 ? size[0] : size[2];
    let y = 0;
    if (PLATFORMS.some((p) => x >= wx(p.c0) && x <= wx(p.c1) && z >= wz(p.r0) && z <= wz(p.r1))) y = PLATFORMS[0].height;
    y += lift;
    // Colliders are a touch slimmer than the models, so corners don't snag.
    solid([x - w * 0.47, y, z - d * 0.47], [x + w * 0.47, y + size[1] * 0.97, z + d * 0.47], PROP_KIND[type], { prop: true });
    props.push({ type, x, y, z, ry: turns * (Math.PI / 2) });
  }

  const lightmap = packLightmap(quads);
  return { grid, boxes, quads, props, lamps, lightmap };
}

/** Give every quad a rectangle in the lightmap (with a 1 px gutter). */
function packLightmap(quads) {
  const rects = quads.map((q, i) => {
    const lu = Math.hypot(...q.u);
    const lv = Math.hypot(...q.v);
    return {
      i,
      w: Math.min(LIGHTMAP_WIDTH / 2, Math.max(2, Math.ceil(lu * TEXELS_PER_METRE))) + 2,
      h: Math.min(256, Math.max(2, Math.ceil(lv * TEXELS_PER_METRE))) + 2
    };
  });
  rects.sort((a, b) => b.h - a.h || b.w - a.w || a.i - b.i);
  let x = 0;
  let y = 0;
  let shelf = 0;
  for (const r of rects) {
    if (x + r.w > LIGHTMAP_WIDTH) {
      x = 0;
      y += shelf;
      shelf = 0;
    }
    quads[r.i].lm = { x, y, w: r.w, h: r.h };
    x += r.w;
    shelf = Math.max(shelf, r.h);
  }
  return { width: LIGHTMAP_WIDTH, height: Math.ceil((y + shelf) / 64) * 64 };
}
