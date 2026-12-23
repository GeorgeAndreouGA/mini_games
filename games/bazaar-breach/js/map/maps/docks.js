// Rusty Docks: an original container port. Site A is the open quay in the
// north-east, site B a warehouse in the north-west, with a yard full of
// containers in the middle.

export default {
  id: 'docks',
  name: 'Rusty Docks',
  sunAzimuth: 0.85,

  carve: [
    // Sentinel spawn, north centre.
    ['c', 10, 1, 17, 4],
    // Site A: the quay.
    ['c', 19, 1, 26, 10],
    ['c', 18, 2, 18, 3],
    // Site B: a yard in front of a roofed hall.
    ['c', 1, 5, 8, 10],
    ['t', 1, 1, 6, 4],
    ['c', 7, 1, 8, 4],
    ['c', 9, 2, 9, 3],
    // The container yard, and the alleys into it.
    ['c', 10, 10, 17, 17],
    ['c', 13, 5, 14, 9],
    ['c', 12, 18, 15, 21],
    ['c', 18, 10, 18, 11],
    ['c', 9, 9, 9, 10],
    // Planks along the water on the east.
    ['w', 22, 11, 25, 22],
    ['w', 18, 22, 22, 23],
    ['c', 18, 15, 21, 16],
    // The rail side on the west, with its shed.
    ['c', 2, 11, 5, 21],
    ['t', 2, 15, 5, 17],
    ['c', 5, 22, 9, 24],
    ['c', 6, 13, 9, 14],
    // Raider spawn, south.
    ['c', 10, 22, 17, 26]
  ],

  edgeHeight: 9.5,
  heights: [5.6, 6.8, 8],
  finishes: [
    { mat: 'brick', tint: [1.12, 1.0, 0.94], base: 'blocks', trim: [0.75, 0.68, 0.62] },
    { mat: 'iron', tint: [1.15, 1.1, 1.05], base: 'blocks', trim: [0.6, 0.5, 0.45] },
    { mat: 'whitewash', tint: [0.72, 0.84, 0.9], base: 'brick', trim: [0.6, 0.62, 0.66] },
    { mat: 'brick', tint: [0.95, 0.85, 0.8], base: null, trim: [0.72, 0.66, 0.6] },
    { mat: 'iron', tint: [0.68, 0.92, 1.1], base: null, trim: [0.45, 0.5, 0.56] },
    { mat: 'blocks', tint: [0.88, 0.9, 0.94], base: null, trim: [0.6, 0.6, 0.62] }
  ],
  walls: [],
  roof: { mat: 'concrete', tint: [0.6, 0.62, 0.66] },

  platforms: [{ c0: 24.6, r0: 6, c1: 27, r1: 10, height: 1.2 }],
  stairs: [{ c0: 23.2, r0: 7.2, c1: 24.6, r1: 8.8, height: 1.2, steps: 4 }],
  arches: [
    { col: 14, row: 7.5, axis: 'x', span: 5, gap: 3.4, material: 'brick' },
    { col: 24, row: 10.8, axis: 'x', span: 10, gap: 5.4, material: 'blocks' },
    { col: 4, row: 11.2, axis: 'x', span: 10, gap: 4.8, material: 'brick' }
  ],
  doors: [],
  stalls: [],
  lamps: [[2.4, 2.4], [5.2, 2.4], [3.8, 4.2], [3.9, 16]],

  props: [
    // The container yard.
    ['container', 11.7, 11.9, 0], ['container', 16.2, 13.1, 1], ['container', 12.3, 15.5, 1],
    ['container', 15.4, 16.3, 0], ['crate', 14.1, 12.6, 0], ['crate', 14.1, 13.0, 0], ['barrelBlue', 10.4, 17.4, 0],
    ['barrelRed', 17.5, 10.6, 0], ['boxTall', 10.4, 13.6, 0], ['drum', 17.4, 17.5, 0],
    // Site A: the quay.
    ['container', 23.9, 2.6, 0], ['crate', 20.6, 7.0, 0], ['crate', 21.0, 7.0, 0], ['crate', 20.8, 7.0, 0, 1],
    ['crateTarp', 22.6, 4.8, 0], ['jersey', 20.4, 3.0, 1], ['barrelYellow', 26.4, 4.8, 1], ['boxTall', 26.5, 1.5, 0],
    ['crate', 25.8, 7.0, 0], ['drum', 26.4, 9.4, 0], ['sandbags', 22.0, 9.0, 0], ['barrelRed', 19.5, 1.5, 0],
    // Site B: yard and hall.
    ['crateTarp', 2.4, 2.2, 0], ['crate', 5.4, 3.4, 0], ['crate', 5.8, 3.4, 0], ['crate', 5.6, 3.4, 0, 1],
    ['container', 2.8, 8.9, 0], ['boxTall', 6.4, 6.0, 0], ['sandbags', 4.0, 6.2, 0],
    ['drum', 8.4, 1.5, 0], ['drum', 8.4, 1.95, 0], ['barrelBlue', 1.4, 6.0, 0], ['crate', 7.6, 8.2, 0],
    // The quay walk.
    ['truck', 23.2, 17.4, 0], ['crate', 25.4, 13.6, 0], ['crate', 25.4, 14.0, 0], ['jersey', 23.0, 13.2, 0],
    ['barrelBlue', 25.5, 21.4, 0], ['boxFlat', 22.4, 21.8, 0],
    // The rail side.
    ['crate', 2.4, 19.4, 0], ['boxTall', 5.5, 13.8, 0], ['barrelRed', 2.4, 12.4, 0], ['crate', 4.9, 19.8, 0],
    ['sandbags', 7.4, 22.6, 0],
    // Alleys and spawns.
    ['barrelYellow', 12.4, 19.6, 0], ['boxFlat', 14.6, 5.6, 0],
    ['crateTarp', 10.8, 22.8, 0], ['barrelRed', 17.4, 26.4, 0], ['crate', 17.4, 23.0, 0], ['jersey', 15.6, 4.6, 0],
    ['crate', 10.5, 1.5, 0], ['drum', 17.5, 4.5, 0]
  ],

  spawns: {
    raider: [[13.5, 25.3], [11.8, 24.6], [15.4, 24.8], [10.8, 25.6], [16.6, 25.4]],
    sentinel: [[13.5, 2.2], [11.6, 2.8], [15.6, 2.6], [12.4, 1.5], [15.0, 1.5]]
  },
  spawnYaw: { raider: 0, sentinel: Math.PI },
  sites: {
    A: { c0: 20.6, r0: 3.4, c1: 24.4, r1: 8.2 },
    B: { c0: 2.4, r0: 3.6, c1: 6.8, r1: 8.2 }
  },

  routes: { A: ['quay', 'yardA'], B: ['rail', 'yardB'] },
  lurk: 'yardA',
  points: {
    holdA: [[25.8, 1.8], [25.6, 7.6], [19.8, 4.6], [23.4, 9.7], [19.6, 9.6], [23.8, 12.0]],
    holdB: [[1.8, 3.6], [7.6, 3.0], [1.8, 7.4], [8.2, 6.0], [4.4, 1.8], [3.6, 12.4]],
    holdMid: [[13.6, 6.0], [13.6, 9.6], [15.2, 10.8], [10.8, 10.6]],
    quay: [[19.6, 22.8], [23.6, 20.4], [23.8, 14.6], [23.8, 9.8]],
    yardA: [[13.6, 20.6], [13.5, 17.0], [14.6, 11.4], [18.6, 10.4]],
    rail: [[7.6, 23.2], [3.6, 20.8], [3.8, 14.0], [3.6, 10.2]],
    yardB: [[13.6, 20.6], [11.0, 17.2], [10.6, 12.8], [8.4, 9.8]]
  },
  callouts: [
    ['A', 22.5, 5.8], ['B', 4.6, 6.0], ['Yard', 14, 14], ['Quay', 24, 17], ['Rail', 3.8, 18.5],
    ['Raiders', 14, 24.5], ['Sentinels', 14, 2.8]
  ],
  tour: [
    [[14, 25.4], [13.6, 21.6], 2.6, [13.6, 10], 1.6],
    [[19.6, 9.6], [20.8, 9.4], 3.8, [25, 2.5], 1.0],
    [[24.6, 21.8], [24.2, 18.6], 2.4, [23, 9], 2],
    [[8.2, 9.8], [7.4, 8.6], 3.2, [2.6, 2.6], 1.0]
  ]
};
