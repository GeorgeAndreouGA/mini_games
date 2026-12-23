// Old Citadel: an original stone fortress town. A ring road runs around the
// central keep; site A is the cistern court in the west, site B the armoury
// court with its terrace in the east.

export default {
  id: 'citadel',
  name: 'Old Citadel',
  sunAzimuth: 2.7,

  carve: [
    // Sentinel spawn, north centre, with a gallery to each court.
    [',', 10, 1, 17, 5],
    [',', 6, 3, 9, 4],
    [',', 6, 5, 8, 5],
    [',', 18, 3, 21, 4],
    [',', 19, 5, 21, 5],
    // The two courts.
    ['i', 1, 6, 8, 13],
    ['i', 19, 6, 26, 13],
    // North gate, the ring around the keep, south gate.
    [',', 13, 6, 14, 8],
    [',', 9, 9, 18, 10],
    [',', 9, 11, 10, 17],
    [',', 17, 11, 18, 17],
    [',', 9, 18, 18, 19],
    [',', 13, 20, 14, 21],
    // A dark passage straight through the keep.
    ['t', 11, 14, 16, 14],
    // Raider spawn, south, with a way out to each side.
    [',', 11, 22, 16, 26],
    ['.', 6, 23, 10, 25],
    ['.', 17, 23, 21, 25],
    // Outer lanes through the gatehouses.
    ['.', 3, 18, 6, 25],
    ['t', 3, 16, 5, 17],
    ['.', 3, 14, 6, 15],
    ['.', 21, 18, 24, 25],
    ['t', 22, 16, 24, 17],
    ['.', 21, 14, 24, 15]
  ],

  edgeHeight: 11,
  heights: [6.4, 7.6, 9],
  finishes: [
    { mat: 'sandstone', tint: [0.9, 0.88, 0.86], base: null, trim: [0.82, 0.78, 0.7] },
    { mat: 'blocks', tint: [0.96, 0.92, 0.86], base: null, trim: [0.72, 0.68, 0.62] },
    { mat: 'whitewash', tint: [1.1, 1.08, 1.02], base: 'sandstone', trim: [0.62, 0.7, 0.82] },
    { mat: 'sandstone', tint: [0.8, 0.82, 0.86], base: 'blocks', trim: [0.66, 0.66, 0.68] },
    { mat: 'plaster', tint: [1.1, 0.96, 0.84], base: 'sandstone', trim: [0.8, 0.7, 0.56] }
  ],
  walls: [{ c0: 11, r0: 11, c1: 16, r1: 17, finish: { mat: 'sandstone', tint: [0.86, 0.84, 0.8], base: null, trim: [0.7, 0.66, 0.6] } }],
  roof: { mat: 'sand', tint: [0.7, 0.66, 0.6] },

  platforms: [{ c0: 24.4, r0: 6, c1: 27, r1: 10, height: 1.2 }],
  stairs: [{ c0: 23, r0: 7.2, c1: 24.4, r1: 8.8, height: 1.2, steps: 4 }],
  arches: [
    { col: 14, row: 7, axis: 'x', span: 5, gap: 3.4, material: 'sandstone' },
    { col: 14, row: 20.8, axis: 'x', span: 5, gap: 3.4, material: 'sandstone' },
    { col: 10, row: 12.6, axis: 'x', span: 5, gap: 3.6, material: 'blocks' },
    { col: 18, row: 15.4, axis: 'x', span: 5, gap: 3.6, material: 'blocks' },
    { col: 5, row: 19.5, axis: 'x', span: 10, gap: 5, material: 'sandstone' },
    { col: 23, row: 19.5, axis: 'x', span: 10, gap: 5, material: 'sandstone' }
  ],
  doors: [],
  stalls: [[2.6, 11.8, 1], [21, 12.2, 3]],
  lamps: [[12, 14.5], [15, 14.5], [4.5, 16.9], [23.5, 16.9]],

  props: [
    // Cistern court (A).
    ['crate', 3.0, 8.2, 0], ['crate', 3.4, 8.2, 0], ['crate', 3.2, 8.2, 0, 1], ['boxTall', 6.6, 10.8, 0],
    ['sandbags', 5.6, 12.2, 0], ['barrelBlue', 1.4, 6.5, 0], ['barrelRed', 1.4, 7.0, 0], ['palm', 1.8, 12.6, 1],
    ['crateTarp', 5.6, 7.2, 0], ['drum', 8.5, 13.4, 0],
    // Armoury court (B).
    ['crate', 22.2, 10.4, 0], ['crate', 22.6, 10.4, 0], ['crate', 22.4, 10.4, 0, 1], ['crateTarp', 21.0, 7.4, 0],
    ['barrelYellow', 26.3, 11.4, 1], ['sandbags', 23.8, 12.4, 0], ['boxTall', 19.5, 12.4, 0],
    ['palm', 26.0, 12.4, 3], ['crate', 26.0, 6.6, 0], ['drum', 19.4, 6.5, 0],
    // The ring.
    ['jersey', 12.2, 9.4, 0], ['crate', 15.8, 10.4, 0], ['crate', 9.4, 16.2, 0], ['barrelRed', 18.5, 11.6, 0],
    ['boxFlat', 10.6, 18.6, 0], ['crate', 17.0, 19.4, 0], ['boxTall', 12.4, 18.4, 0], ['barrelBlue', 18.5, 17.6, 0],
    // Outer lanes.
    ['truck', 3.8, 22.6, 0], ['crate', 5.8, 14.6, 0], ['barrelYellow', 3.4, 18.6, 0],
    ['crateTarp', 23.6, 22.6, 0], ['crate', 21.5, 14.6, 0], ['boxTall', 24.5, 18.6, 0],
    // Spawns.
    ['palm', 11.6, 22.6, 0], ['palm', 16.4, 26.2, 2], ['crate', 16.4, 22.6, 0],
    ['palm', 10.6, 1.6, 0], ['palm', 17.3, 1.5, 3], ['crate', 17.4, 4.4, 0], ['jersey', 11.8, 4.6, 0]
  ],

  spawns: {
    raider: [[13.5, 25.2], [12.0, 24.4], [15.2, 24.4], [11.8, 25.8], [15.6, 25.6]],
    sentinel: [[13.5, 2.4], [11.8, 3.0], [15.6, 3.0], [12.6, 1.6], [15.0, 1.6]]
  },
  spawnYaw: { raider: 0, sentinel: Math.PI },
  sites: {
    A: { c0: 2.4, r0: 7.6, c1: 6.6, r1: 11.6 },
    B: { c0: 20.4, r0: 7.8, c1: 23.8, r1: 12 }
  },

  routes: { A: ['west', 'ringWest'], B: ['east', 'ringEast'] },
  lurk: 'ringWest',
  points: {
    holdA: [[1.8, 8.8], [7.8, 6.6], [2.6, 10.2], [7.6, 12.6], [4.6, 6.6], [4.4, 14.6]],
    holdB: [[25.4, 7.4], [19.8, 7.2], [25.6, 9.2], [20.2, 11.0], [25.0, 12.9], [22.4, 14.6]],
    holdMid: [[13.6, 8.2], [10.2, 10.2], [17.4, 10.2], [13.6, 9.6]],
    west: [[8.0, 24.0], [5.0, 21.4], [4.6, 15.0], [4.8, 12.4]],
    ringWest: [[13.6, 20.6], [10.0, 18.6], [10.0, 11.6], [8.4, 10.0]],
    east: [[19.6, 24.0], [23.0, 21.4], [22.8, 15.0], [22.6, 12.4]],
    ringEast: [[13.6, 20.6], [17.8, 18.6], [18.0, 12.6], [19.8, 10.0]]
  },
  callouts: [
    ['A', 4.5, 9.6], ['B', 22.4, 10], ['Keep', 14, 14.5], ['West', 4.8, 21], ['East', 23, 21],
    ['Raiders', 14, 24.5], ['Sentinels', 14, 2.8]
  ],
  tour: [
    [[14, 25.6], [13.8, 22.6], 2.6, [13.8, 8], 2.4],
    [[8.4, 6.6], [7.6, 6.9], 3.6, [2.5, 12.5], 0.8],
    [[23, 24.6], [23, 21.4], 2.4, [23, 10], 2.2],
    [[19.6, 13.2], [20.4, 13.4], 3.8, [25.5, 7], 1.0]
  ]
};
