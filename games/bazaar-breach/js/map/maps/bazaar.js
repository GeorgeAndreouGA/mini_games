// Bazaar: an original desert market town.

export default {
  id: 'bazaar',
  name: 'Bazaar',
  // Where the sun stands, in radians from +x towards +z: south-west, so the
  // streets get long diagonal shadows. (Its height comes from the sky.)
  sunAzimuth: 2.25,

  // [floor, col0, row0, col1, row1], inclusive, applied in order.
  carve: [
    // Sentinel (defender) spawn, north centre.
    ['.', 10, 1, 17, 4],
    // Site B: the north-west depot yard.
    ['c', 1, 1, 8, 9],
    ['.', 9, 2, 9, 4],
    // Site A: the north-east market court.
    ['i', 19, 1, 26, 9],
    ['.', 18, 2, 18, 3],
    // Long street on the east.
    ['.', 22, 10, 25, 22],
    ['.', 19, 20, 21, 23],
    ['.', 17, 22, 18, 24],
    ['.', 26, 14, 26, 17],
    // Middle street.
    [',', 12, 8, 15, 20],
    ['.', 13, 5, 14, 7],
    ['.', 12, 21, 15, 21],
    // Short cut from the middle to site A.
    ['.', 16, 9, 20, 10],
    // Middle to site B.
    ['.', 8, 12, 11, 13],
    ['.', 6, 10, 7, 13],
    // Raider (attacker) spawn, south.
    ['.', 9, 22, 18, 26],
    // West passage: spawn -> tunnel -> site B.
    ['.', 5, 23, 8, 25],
    ['t', 2, 16, 4, 24],
    ['.', 2, 10, 4, 15],
    // Underpass from the tunnel into the middle.
    ['t', 5, 17, 11, 18]
  ],

  // Building heights: the outer wall, then the choices inside.
  edgeHeight: 9.5,
  heights: [6, 7, 8.2],

  // Wall finishes, picked per block of 3 x 3 cells.
  finishes: [
    { mat: 'plaster', tint: [1.18, 1.05, 0.86], base: 'blocks', trim: [0.95, 0.86, 0.72] },
    { mat: 'whitewash', tint: [1.12, 0.98, 0.78], base: 'blocks', trim: [0.82, 0.62, 0.45] },
    { mat: 'sandstone', tint: [1.0, 0.94, 0.82], base: null, trim: [0.9, 0.82, 0.68] },
    { mat: 'plaster', tint: [1.3, 1.0, 0.72], base: 'sandstone', trim: [0.92, 0.8, 0.6] },
    { mat: 'blocks', tint: [1.08, 0.98, 0.82], base: null, trim: [0.85, 0.76, 0.62] },
    { mat: 'whitewash', tint: [1.0, 0.74, 0.55], base: 'sandstone', trim: [0.9, 0.8, 0.66] }
  ],
  // Cells whose walls take a finish of their own: the depot's metal sheets.
  walls: [{ c0: 0, r0: 1, c1: 0, r1: 9, finish: { mat: 'iron', tint: [1.1, 1.05, 1], base: 'blocks', trim: [0.6, 0.5, 0.45] } }],
  roof: { mat: 'sand', tint: [0.8, 0.72, 0.6] },

  // Raised stone terrace at the back of site A, with its steps (rising east).
  platforms: [{ c0: 23, r0: 1, c1: 27, r1: 4, height: 1.2 }],
  stairs: [{ c0: 21.6, r0: 2, c1: 23, r1: 3.6, height: 1.2, steps: 4 }],
  // Archways across a street: centre (cells), axis of the opening's width.
  arches: [
    { col: 14, row: 12.5, axis: 'x', span: 10, gap: 4.6, material: 'sandstone' },
    { col: 24, row: 10.5, axis: 'x', span: 10, gap: 5.2, material: 'sandstone' },
    { col: 3.5, row: 15.8, axis: 'x', span: 7.5, gap: 4.4, material: 'blocks' },
    { col: 18, row: 10, axis: 'z', span: 5, gap: 3.4, material: 'blocks' }
  ],
  // Half-open double doors in the narrow lane north of the middle.
  doors: [{ col: 14, row: 7, width: 5, opening: 1.9 }],
  // Market stalls: [col, row, awning colour].
  stalls: [[24.3, 8.6, 0], [20.6, 2.4, 2]],
  // Ceiling lamps in the passages (cells).
  lamps: [[3.5, 17.6], [3.5, 20.6], [3.5, 23.4], [6.4, 18], [9.6, 18]],

  /* Props: [type, col, row, quarter turns, y offset]. Positions are fractional
     cells; turns are multiples of 90 degrees so their colliders stay boxes. */
  props: [
    // Site A: cover around the plant zone and on the terrace.
    ['crate', 21.2, 5.6, 0], ['crate', 21.6, 5.6, 0], ['crate', 21.4, 5.6, 0, 1],
    ['crate', 24.9, 6.6, 0], ['boxTall', 25.3, 6.6, 0], ['sandbags', 22.2, 7.8, 0],
    ['barrelRed', 26.6, 9.6, 0], ['barrelBlue', 26.6, 9.2, 0], ['crate', 24.2, 2.6, 0],
    ['crate', 24.2, 3.0, 0], ['barrelYellow', 26.4, 4.5, 1], ['palm', 19.8, 1.8, 0], ['palm', 26.2, 7.2, 1],
    ['jersey', 20.2, 8.2, 1],
    // Site B: the depot.
    ['container', 3.0, 2.4, 0], ['container', 6.9, 6.8, 1], ['crateTarp', 5.0, 4.6, 0],
    ['crate', 2.2, 5.6, 0], ['crate', 2.6, 5.6, 0], ['crate', 2.2, 6.0, 0], ['crate', 2.3, 5.7, 0, 1],
    ['drum', 1.3, 9.3, 0], ['drum', 1.65, 9.5, 0], ['drum', 1.3, 8.9, 0], ['boxTall', 8.6, 1.4, 0],
    ['sandbags', 4.2, 8.0, 0], ['crate', 8.5, 3.6, 0],
    // Long street.
    ['truck', 23.0, 16.4, 0], ['jersey', 24.6, 12.6, 0], ['crate', 25.5, 19.4, 0], ['crate', 25.5, 19.8, 0],
    ['barrelBlue', 22.3, 21.6, 0], ['crateTarp', 26.3, 15.3, 1], ['boxTall', 19.3, 20.4, 0],
    // Middle.
    ['crate', 12.4, 15.6, 0], ['crate', 12.4, 16.0, 0], ['boxTall', 15.6, 10.2, 0], ['barrelRed', 15.6, 18.2, 0],
    ['barrelYellow', 12.5, 9.0, 0], ['sandbags', 14.4, 9.0, 0],
    // Short, lanes and passages.
    ['boxFlat', 17.0, 9.3, 0], ['crate', 8.4, 13.5, 0], ['drum', 6.3, 10.4, 0], ['crate', 2.25, 20.4, 0],
    ['barrelBlue', 4.7, 12.4, 0], ['boxFlat', 11.6, 18.7, 0],
    // Spawns.
    ['palm', 9.7, 22.7, 0], ['palm', 18.2, 25.8, 2], ['crateTarp', 17.8, 22.8, 0], ['barrelRed', 9.4, 26.5, 0],
    ['palm', 10.6, 1.6, 0], ['palm', 17.3, 1.5, 3], ['crate', 17.4, 4.4, 0], ['jersey', 12.0, 4.6, 0],
    ['sandbags', 6.6, 24.2, 1]
  ],

  spawns: {
    raider: [[13.5, 25.3], [11.8, 24.6], [15.4, 24.8], [10.4, 25.6], [16.8, 25.4]],
    sentinel: [[13.5, 2.2], [11.6, 2.8], [15.6, 2.6], [12.4, 1.5], [15.0, 1.5]]
  },
  // Facing (radians, 0 looks toward -z / north).
  spawnYaw: { raider: 0, sentinel: Math.PI },
  sites: {
    A: { c0: 20.6, r0: 3.8, c1: 24.6, r1: 7.6 },
    B: { c0: 2.6, r0: 3.0, c1: 7.0, r1: 7.6 }
  },

  // The attackers' ways to each site, and the one a lurker prefers.
  routes: { A: ['long', 'short'], B: ['tunnel', 'midToB'] },
  lurk: 'short',
  // Positions bots hold or pass through, in cells.
  points: {
    holdA: [[24.6, 2.4], [25.6, 7.4], [20.0, 5.0], [23.6, 8.6], [19.6, 9.8], [23.9, 11.6]],
    holdB: [[1.8, 3.8], [7.6, 2.4], [3.4, 8.8], [8.4, 4.4], [5.0, 2.2], [3.0, 11.6]],
    holdMid: [[13.6, 6.2], [15.2, 9.4], [12.6, 9.8], [9.4, 12.6]],
    long: [[19.6, 22.0], [23.5, 21.0], [23.8, 14.0], [23.9, 11.4]],
    short: [[13.8, 21.2], [13.8, 15.0], [14.2, 10.0], [18.0, 9.9]],
    tunnel: [[7.0, 24.2], [3.4, 22.0], [3.2, 16.6], [3.0, 11.4]],
    midToB: [[13.8, 21.2], [13.8, 13.4], [9.6, 12.9], [6.8, 11.0]]
  },

  // Names on the radar; the two sites come first.
  callouts: [
    ['A', 22.6, 5.6], ['B', 4.8, 5.2], ['Mid', 14, 14], ['Long', 24, 17], ['Tunnel', 3.5, 20],
    ['Raiders', 14, 24.5], ['Sentinels', 14, 2.8]
  ],

  // Slow looks around behind the menu: [from, to, height, look at, look height].
  tour: [
    [[14, 25.6], [13.4, 22.4], 2.4, [13.8, 8], 1.6],
    [[19.6, 8.8], [21.5, 9.2], 3.4, [24, 3], 1.2],
    [[23.6, 22], [23.4, 18.4], 2.1, [23.6, 9], 2],
    [[8.4, 9.4], [7.4, 8.4], 3.2, [2.5, 2.5], 0.8]
  ]
};
