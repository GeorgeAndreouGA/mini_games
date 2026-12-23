// The grid every map is drawn on. Pure data (no DOM, no three), shared by the
// game, the server, the lightmap baker and the tests.
//
// A map is 28 x 28 cells of 2.5 m. North is -z. Each one lives in maps/ and
// says which cells are carved out of the solid block, and what stands in them.

export const CELL = 2.5;
export const SIZE = 28;
export const HALF = (SIZE * CELL) / 2;

// Floor codes. Anything not carved out stays a building ('#').
export const FLOORS = {
  '.': 'sand',
  ',': 'cobble',
  c: 'concrete',
  i: 'tiles',
  w: 'planks',
  t: 'concrete' // roofed passage
};

export function buildGrid(def) {
  const grid = [];
  for (let r = 0; r < SIZE; r++) grid.push(new Array(SIZE).fill('#'));
  for (const [floor, c0, r0, c1, r1] of def.carve) {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) grid[r][c] = floor;
  }
  return grid;
}

/** World x/z of a (fractional) cell coordinate; whole numbers are cell corners. */
export const wx = (col) => col * CELL - HALF;
export const wz = (row) => row * CELL - HALF;

export function cellAt(x, z) {
  return { col: Math.floor((x + HALF) / CELL), row: Math.floor((z + HALF) / CELL) };
}
