// Upright box movement against the map: slide along walls, walk up steps.

export const RADIUS = 0.34;
export const STAND = 1.8;
export const CROUCH = 1.3;
export const STEP = 0.45;
export const GRAVITY = 14;
export const JUMP_SPEED = 5.1;

/** Highest top among solid boxes overlapping an upright box, or null. */
export function blocking(grid, x, y, z, height, radius = RADIUS) {
  let top = null;
  grid.query(x - radius, z - radius, x + radius, z + radius, (b) => {
    if (b.ground || !b.solid) return;
    if (b.max[0] <= x - radius || b.min[0] >= x + radius || b.max[2] <= z - radius || b.min[2] >= z + radius) return;
    if (b.max[1] <= y + 0.002 || b.min[1] >= y + height) return;
    if (top === null || b.max[1] > top) top = b.max[1];
  });
  return top;
}

/** The floor under a point: the highest surface at or below `y`. */
export function floorBelow(grid, x, y, z, radius = RADIUS) {
  let floor = 0;
  grid.query(x - radius, z - radius, x + radius, z + radius, (b) => {
    if (b.ground || !b.solid) return;
    if (b.max[0] <= x - radius || b.min[0] >= x + radius || b.max[2] <= z - radius || b.min[2] >= z + radius) return;
    if (b.max[1] <= y + 0.01 && b.max[1] > floor) floor = b.max[1];
  });
  return floor;
}

export function move(grid, actor, dt) {
  const p = actor.pos;
  const v = actor.vel;
  const height = actor.crouching ? CROUCH : STAND;
  const wasOnGround = actor.onGround;
  v.y -= GRAVITY * dt;

  for (const axis of ['x', 'z']) {
    if (!v[axis]) continue;
    const next = p[axis] + v[axis] * dt;
    const nx = axis === 'x' ? next : p.x;
    const nz = axis === 'z' ? next : p.z;
    const top = blocking(grid, nx, p.y, nz, height);
    if (top === null) {
      p[axis] = next;
      continue;
    }
    // A low enough obstacle is a step: climb it.
    if (wasOnGround && top - p.y <= STEP && blocking(grid, nx, top, nz, height) === null) {
      p[axis] = next;
      p.y = top;
      continue;
    }
    // Otherwise close the remaining gap and stop on this axis.
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 6; i++) {
      const mid = (lo + hi) / 2;
      const m = p[axis] + v[axis] * dt * mid;
      if (blocking(grid, axis === 'x' ? m : p.x, p.y, axis === 'z' ? m : p.z, height) === null) lo = mid;
      else hi = mid;
    }
    p[axis] += v[axis] * dt * lo;
    v[axis] = 0;
  }

  let ny = p.y + v.y * dt;
  actor.onGround = false;
  if (v.y <= 0) {
    let floor = floorBelow(grid, p.x, p.y + 0.001, p.z);
    // Stay glued to stairs when walking down them.
    if (wasOnGround && p.y - floor <= STEP) ny = Math.min(ny, floor);
    if (ny <= floor) {
      ny = floor;
      actor.landSpeed = -v.y;
      v.y = 0;
      actor.onGround = true;
    }
  } else if (blocking(grid, p.x, ny, p.z, height) !== null) {
    ny = p.y;
    v.y = 0;
  }
  p.y = ny;
}

/** Keep people from standing inside one another. */
export function separate(grid, actors) {
  for (let i = 0; i < actors.length; i++) {
    const a = actors[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < actors.length; j++) {
      const b = actors[j];
      if (!b.alive) continue;
      const dx = b.pos.x - a.pos.x;
      const dz = b.pos.z - a.pos.z;
      const d = Math.hypot(dx, dz);
      const min = RADIUS * 1.8;
      if (d >= min || Math.abs(a.pos.y - b.pos.y) > 1.2) continue;
      const push = (min - d) / 2;
      const ux = d > 1e-4 ? dx / d : 1;
      const uz = d > 1e-4 ? dz / d : 0;
      for (const [actor, s] of [[a, -1], [b, 1]]) {
        const x = actor.pos.x + ux * push * s;
        const z = actor.pos.z + uz * push * s;
        if (blocking(grid, x, actor.pos.y, actor.pos.z, STAND) === null) actor.pos.x = x;
        if (blocking(grid, actor.pos.x, actor.pos.y, z, STAND) === null) actor.pos.z = z;
      }
    }
  }
}
