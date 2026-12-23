// Everything Snowbell Cove is made of: critters, places, things to buy, neighbours, tasks and stamps.
// Plain data only, so the build check can read it under Node.

export const W = 1600;
export const H = 900;

export const SPECIES = {
  fox: { name: 'Fox', fur: ['#f08a3c', '#d9632b', '#f6b26b', '#8f8f9e'], muzzle: '#fff4e2' },
  hare: { name: 'Hare', fur: ['#c9a27e', '#f1ebe2', '#9d8b7c', '#7c6a9c'], muzzle: '#fff6ea' },
  bear: { name: 'Bear', fur: ['#9b6a44', '#6f4a34', '#d9b38c', '#e9e4dc'], muzzle: '#f4ddc0' },
  otter: { name: 'Otter', fur: ['#8a5b42', '#5f4436', '#b08160', '#6f8296'], muzzle: '#f0dcc2' },
  cat: { name: 'Cat', fur: ['#f2b45a', '#7d7f8c', '#2f2b38', '#f3efe6'], muzzle: '#fffaf0' },
  panda: { name: 'Red panda', fur: ['#c8522a', '#a8421f', '#e0743b', '#6d4c6b'], muzzle: '#fff2e0' }
};

export const PALS = {
  hedgehog: { name: 'Pip-squeak the hedgehog', price: 260 },
  mouse: { name: 'Thimble the snow mouse', price: 200 },
  snail: { name: 'Toddle the scarfed snail', price: 150 }
};

// Clothes: slot is hat, face, neck, body or back.
export const CLOTHES = [
  { id: 'hat_bobble', slot: 'hat', name: 'Bobble hat', price: 40, c: '#e0455a' },
  { id: 'hat_muffs', slot: 'hat', name: 'Earmuffs', price: 60, c: '#5ab6e8' },
  { id: 'hat_flower', slot: 'hat', name: 'Winter wreath', price: 90, c: '#63b37a' },
  { id: 'hat_cowboy', slot: 'hat', name: 'Trail hat', price: 110, c: '#a5713f' },
  { id: 'hat_chef', slot: 'hat', name: 'Baker hat', price: 80, c: '#ffffff' },
  { id: 'hat_ushanka', slot: 'hat', name: 'Fur-flap cap', price: 130, c: '#7b5a46' },
  { id: 'hat_top', slot: 'hat', name: 'Top hat', price: 180, c: '#2f2a44' },
  { id: 'hat_wizard', slot: 'hat', name: 'Star wizard hat', price: 240, c: '#4b3fb0' },
  { id: 'hat_crown', slot: 'hat', name: 'Icicle crown', price: 700, c: '#9fe3ff' },
  { id: 'hat_leaf', slot: 'hat', name: 'Holly cap', price: 0, c: '#2f9e5b', gift: true },

  { id: 'face_round', slot: 'face', name: 'Round glasses', price: 50, c: '#3a3155' },
  { id: 'face_shades', slot: 'face', name: 'Cool shades', price: 70, c: '#1c1a2b' },
  { id: 'face_goggles', slot: 'face', name: 'Snow goggles', price: 90, c: '#ff9f43' },
  { id: 'face_stars', slot: 'face', name: 'Star specs', price: 120, c: '#ffcc33' },
  { id: 'face_mono', slot: 'face', name: 'Monocle', price: 0, c: '#d9a441', gift: true },

  { id: 'neck_red', slot: 'neck', name: 'Red scarf', price: 0, c: '#e24b4b' },
  { id: 'neck_teal', slot: 'neck', name: 'Teal scarf', price: 30, c: '#1fa8a0' },
  { id: 'neck_stripe', slot: 'neck', name: 'Candy scarf', price: 60, c: '#f56fa1' },
  { id: 'neck_bow', slot: 'neck', name: 'Bow tie', price: 45, c: '#7a4bd1' },
  { id: 'neck_bell', slot: 'neck', name: 'Bell collar', price: 75, c: '#3355aa' },

  { id: 'body_knit', slot: 'body', name: 'Knit jumper', price: 85, c: '#3f7ad9' },
  { id: 'body_puffy', slot: 'body', name: 'Puffy jacket', price: 120, c: '#ffb02e' },
  { id: 'body_rain', slot: 'body', name: 'Raincoat', price: 100, c: '#ffd93b' },
  { id: 'body_apron', slot: 'body', name: 'Café apron', price: 70, c: '#8fce9b' },
  { id: 'body_hoodie', slot: 'body', name: 'Snuggle hoodie', price: 95, c: '#8e6bd6' },
  { id: 'body_cape', slot: 'body', name: 'Hero cape', price: 220, c: '#d9345b' },

  { id: 'back_pack', slot: 'back', name: 'Backpack', price: 60, c: '#d9702e' },
  { id: 'back_balloon', slot: 'back', name: 'Balloon', price: 80, c: '#ff5e7a' },
  { id: 'back_lantern', slot: 'back', name: 'Lantern pole', price: 110, c: '#ffcc55' },
  { id: 'back_wings', slot: 'back', name: 'Frost wings', price: 320, c: '#bfeaff' },
  { id: 'back_kite', slot: 'back', name: 'Snow kite', price: 0, c: '#66c7ff', gift: true }
];

// Furniture for the cabin. zone: floor or wall.
export const FURNITURE = [
  { id: 'bed', name: 'Patchwork bed', price: 120, zone: 'floor', w: 190, h: 90 },
  { id: 'rug_round', name: 'Round rug', price: 55, zone: 'floor', w: 220, h: 80, flat: true },
  { id: 'rug_stripe', name: 'Stripy rug', price: 55, zone: 'floor', w: 230, h: 80, flat: true },
  { id: 'armchair', name: 'Armchair', price: 90, zone: 'floor', w: 110, h: 70 },
  { id: 'sofa', name: 'Sofa', price: 150, zone: 'floor', w: 200, h: 70 },
  { id: 'table', name: 'Round table', price: 70, zone: 'floor', w: 120, h: 60 },
  { id: 'stool', name: 'Stool', price: 25, zone: 'floor', w: 56, h: 40 },
  { id: 'cushion', name: 'Floor cushion', price: 30, zone: 'floor', w: 70, h: 30 },
  { id: 'fireplace', name: 'Fireplace', price: 220, zone: 'floor', w: 180, h: 60 },
  { id: 'lamp', name: 'Table lamp', price: 45, zone: 'floor', w: 56, h: 40 },
  { id: 'floorlamp', name: 'Tall lamp', price: 70, zone: 'floor', w: 56, h: 40 },
  { id: 'plant', name: 'Pot plant', price: 40, zone: 'floor', w: 60, h: 40 },
  { id: 'fir', name: 'Little fir tree', price: 80, zone: 'floor', w: 90, h: 50 },
  { id: 'shelf', name: 'Bookshelf', price: 130, zone: 'floor', w: 130, h: 50 },
  { id: 'phono', name: 'Music box', price: 160, zone: 'floor', w: 90, h: 46 },
  { id: 'fishtank', name: 'Fish tank', price: 240, zone: 'floor', w: 140, h: 50 },
  { id: 'globe', name: 'Snow globe', price: 90, zone: 'floor', w: 60, h: 40 },
  { id: 'scope', name: 'Telescope', price: 200, zone: 'floor', w: 80, h: 50 },
  { id: 'window', name: 'Window', price: 80, zone: 'wall', w: 150, h: 130 },
  { id: 'painting', name: 'Painting', price: 65, zone: 'wall', w: 120, h: 100 },
  { id: 'clock', name: 'Wall clock', price: 55, zone: 'wall', w: 80, h: 80 },
  { id: 'garland', name: 'Garland', price: 50, zone: 'wall', w: 260, h: 70 },
  { id: 'trophy', name: 'Trophy shelf', price: 100, zone: 'wall', w: 150, h: 70 }
];

export const WALLS = [
  { id: 'wall_pine', name: 'Pine boards', price: 0, a: '#d69a62', b: '#c2854f' },
  { id: 'wall_berry', name: 'Berry paper', price: 80, a: '#f0a8b8', b: '#e88ea3' },
  { id: 'wall_sky', name: 'Sky paper', price: 80, a: '#a9d8f5', b: '#93c8ec' },
  { id: 'wall_aurora', name: 'Aurora paper', price: 220, a: '#3f4c82', b: '#36416f' }
];
export const FLOORS = [
  { id: 'floor_plank', name: 'Plank floor', price: 0, a: '#b9855a', b: '#a6754d' },
  { id: 'floor_check', name: 'Check tiles', price: 70, a: '#f2e6d0', b: '#c9a27e' },
  { id: 'floor_red', name: 'Red carpet', price: 90, a: '#c85a5a', b: '#b64b4e' },
  { id: 'floor_moss', name: 'Moss carpet', price: 90, a: '#7fa86b', b: '#72995f' }
];

export const TREATS = [
  { id: 'cocoa', name: 'Cocoa', price: 10, icon: '☕' },
  { id: 'bun', name: 'Cinnamon bun', price: 12, icon: '🥐' },
  { id: 'pie', name: 'Berry pie', price: 18, icon: '🥧' },
  { id: 'nuts', name: 'Warm chestnuts', price: 8, icon: '🌰' }
];

/* ── Places ──────────────────────────────────────────────────────────────
   walk: polygon the feet may stand in (logical 1600x900).
   block: rectangles [x, y, w, h] and circles [cx, cy, r] inside it.
   exits: click zone {x,y,w,h}, the walk-to point, where you arrive in the next place.
   spots: things to use; `at` is where you stand.                              */
export const PLACES = {
  square: {
    name: 'Bell Square', kind: 'out', music: 'square',
    spawn: [800, 700],
    walk: [[30, 520], [330, 500], [700, 505], [900, 505], [1280, 500], [1570, 525], [1570, 870], [30, 870]],
    block: [[640, 470, 320, 110], [470, 520, 30], [1130, 520, 30], [350, 735, 26], [1260, 745, 26], [1010, 588, 116, 40], [1400, 800, 56]],
    lights: [[470, 400, 190], [1130, 400, 190], [350, 620, 170], [1260, 630, 170], [800, 260, 230], [300, 380, 150], [1310, 380, 150]],
    exits: [
      { id: 'shop', to: 'shop', label: 'The Thimble', x: 215, y: 300, w: 170, h: 215, walkTo: [300, 520], at: [800, 790] },
      { id: 'cafe', to: 'cafe', label: 'Warm Kettle café', x: 1220, y: 300, w: 180, h: 215, walkTo: [1310, 520], at: [800, 790] },
      { id: 'cabin', to: 'cabin', label: 'Your cabin', x: 505, y: 320, w: 130, h: 190, walkTo: [575, 525], at: [800, 790] },
      { id: 'ridge', to: 'ridge', label: 'Up to Aurora Ridge', x: 985, y: 340, w: 130, h: 170, walkTo: [1050, 525], at: [800, 780] },
      { id: 'pond', to: 'pond', label: 'Frozen Pond', x: 0, y: 560, w: 75, h: 270, walkTo: [45, 700], at: [1520, 700] },
      { id: 'woods', to: 'woods', label: 'Pine Woods', x: 1525, y: 560, w: 75, h: 270, walkTo: [1555, 700], at: [80, 700] },
      { id: 'harbor', to: 'harbor', label: 'Lantern Harbor', x: 640, y: 840, w: 320, h: 60, walkTo: [800, 860], at: [800, 470] }
    ],
    spots: [
      { id: 'board', label: 'Notice board', x: 1010, y: 505, w: 120, h: 120, at: [1068, 660] },
      { id: 'snowman', label: 'Add snow', x: 1340, y: 640, w: 130, h: 180, at: [1300, 815] }
    ]
  },
  pond: {
    name: 'Frozen Pond', kind: 'out', music: 'pond',
    spawn: [1450, 700],
    walk: [[30, 470], [500, 450], [1100, 450], [1570, 480], [1570, 870], [30, 870]],
    block: [[235, 520, 40], [1340, 505, 45], [1240, 780, 30], [190, 790, 30], [440, 470, 150, 40]],
    lights: [[250, 420, 150], [1340, 400, 150], [520, 400, 140]],
    exits: [
      { id: 'square', to: 'square', label: 'Bell Square', x: 1525, y: 560, w: 75, h: 270, walkTo: [1555, 700], at: [80, 700] }
    ],
    spots: [
      { id: 'skate', label: 'Loop Skate', x: 420, y: 370, w: 190, h: 140, at: [515, 545] }
    ]
  },
  woods: {
    name: 'Pine Woods', kind: 'out', music: 'woods',
    spawn: [160, 700],
    walk: [[30, 505], [500, 480], [1000, 480], [1570, 520], [1570, 870], [30, 870]],
    block: [[900, 480, 370, 80], [330, 560, 42], [1410, 640, 44], [520, 800, 30]],
    lights: [[1085, 390, 220], [330, 450, 130]],
    exits: [
      { id: 'square', to: 'square', label: 'Bell Square', x: 0, y: 560, w: 75, h: 270, walkTo: [45, 700], at: [1520, 700] },
      { id: 'ridge', to: 'ridge', label: 'Ridge path', x: 1525, y: 560, w: 75, h: 270, walkTo: [1555, 700], at: [1520, 720] }
    ],
    spots: [
      { id: 'toss', label: 'Snow Toss', x: 900, y: 270, w: 370, h: 290, at: [1085, 600] }
    ]
  },
  harbor: {
    name: 'Lantern Harbor', kind: 'out', music: 'harbor',
    spawn: [800, 480],
    walk: [[30, 440], [1010, 440], [1040, 510], [1040, 560], [1300, 560], [1300, 640], [1040, 640], [960, 700], [30, 700]],
    block: [[120, 440, 250, 70], [590, 535, 30], [255, 680, 28]],
    lights: [[240, 340, 180], [590, 450, 160], [1280, 210, 260], [700, 400, 120]],
    exits: [
      { id: 'square', to: 'square', label: 'Bell Square', x: 660, y: 380, w: 260, h: 70, walkTo: [800, 455], at: [800, 830] }
    ],
    spots: [
      { id: 'post', label: 'Parcel Run', x: 130, y: 300, w: 250, h: 200, at: [245, 545] }
    ]
  },
  ridge: {
    name: 'Aurora Ridge', kind: 'out', music: 'ridge',
    spawn: [800, 760],
    walk: [[30, 560], [420, 520], [1180, 520], [1570, 580], [1570, 870], [30, 870]],
    block: [[1050, 500, 250, 80], [400, 600, 34], [1220, 760, 30]],
    lights: [[400, 500, 120], [1175, 430, 180], [400, 500, 100]],
    exits: [
      { id: 'square', to: 'square', label: 'Bell Square', x: 660, y: 840, w: 280, h: 60, walkTo: [800, 862], at: [1050, 545] },
      { id: 'woods', to: 'woods', label: 'Pine Woods', x: 1525, y: 580, w: 75, h: 250, walkTo: [1555, 720], at: [1520, 700] }
    ],
    spots: [
      { id: 'chimes', label: 'Icicle Chimes', x: 1045, y: 300, w: 260, h: 260, at: [1170, 620] },
      { id: 'scope', label: 'Telescope', x: 350, y: 440, w: 110, h: 170, at: [460, 630] }
    ]
  },
  shop: {
    name: 'The Thimble', kind: 'in', music: 'shop',
    spawn: [800, 790],
    walk: [[70, 540], [1530, 540], [1530, 870], [70, 870]],
    block: [[120, 540, 270, 70], [1100, 540, 330, 80], [690, 540, 220, 76]],
    lights: [[400, 180, 260], [1200, 180, 260], [800, 140, 220]],
    exits: [
      { id: 'square', to: 'square', label: 'Outside', x: 690, y: 842, w: 220, h: 58, walkTo: [800, 862], at: [300, 535] }
    ],
    spots: [
      { id: 'clothes', label: 'Clothes rail', x: 110, y: 300, w: 290, h: 300, at: [265, 660] },
      { id: 'furniture', label: 'Home things', x: 1090, y: 300, w: 350, h: 300, at: [1260, 670] },
      { id: 'mirror', label: 'Mirror', x: 500, y: 270, w: 120, h: 270, at: [560, 600] },
      { id: 'pals', label: 'Pal basket', x: 960, y: 650, w: 130, h: 90, at: [1025, 780] }
    ]
  },
  cafe: {
    name: 'The Warm Kettle', kind: 'in', music: 'cafe',
    spawn: [800, 790],
    walk: [[70, 540], [1530, 540], [1530, 870], [70, 870]],
    block: [[960, 540, 500, 88], [220, 540, 200, 60], [330, 710, 62], [620, 690, 62], [1310, 750, 62]],
    lights: [[300, 420, 260], [1200, 200, 280], [700, 150, 220]],
    exits: [
      { id: 'square', to: 'square', label: 'Outside', x: 690, y: 842, w: 220, h: 58, walkTo: [800, 862], at: [1310, 535] }
    ],
    spots: [
      { id: 'treats', label: 'Order a treat', x: 1000, y: 360, w: 440, h: 250, at: [1150, 665] }
    ]
  },
  cabin: {
    name: 'Your cabin', kind: 'in', music: 'cabin',
    spawn: [800, 790],
    walk: [[60, 540], [1540, 540], [1540, 870], [60, 870]],
    block: [],
    lights: [[800, 200, 300]],
    exits: [
      { id: 'square', to: 'square', label: 'Outside', x: 690, y: 842, w: 220, h: 58, walkTo: [800, 862], at: [575, 540] }
    ],
    spots: [
      { id: 'chest', label: 'Decorate', x: 1265, y: 500, w: 140, h: 130, at: [1225, 660] }
    ]
  }
};

export const PLACE_IDS = Object.keys(PLACES);

// Where the map pins go (on a 1000x620 drawing).
export const MAP_PINS = {
  square: [500, 345, '🔔'], shop: [340, 260, '🧵'], cafe: [660, 260, '☕'], cabin: [430, 150, '🏡'],
  pond: [190, 350, '⛸️'], woods: [810, 340, '🌲'], harbor: [500, 520, '⚓'], ridge: [690, 110, '✨']
};

/* ── Neighbours ────────────────────────────────────────────────────────── */
const C = (id, name, species, fur, wear, places, fav, extra) => ({ id, name, species, fur, wear, places, fav, ...extra });

export const NEIGHBOURS = [
  C('pip', 'Pip', 'hare', 1, { neck: 'neck_teal', face: 'face_round' }, ['shop'], 'nuts', {
    keeper: true, at: [800, 570],
    hello: ['Welcome to The Thimble!', 'Mind the ribbon, it has plans.', 'Try the mirror, it likes you.'],
    idle: ['Stitch, stitch…', 'New buttons today!'],
    chats: [
      { q: 'I sew every coat by hand. What would you wear to a snowball fight?', a: [['A puffy jacket!', 'Sensible. Very squishy.'], ['A hero cape!', 'Ooh, dramatic. I approve.', 2], ['Just my fur.', 'Brave! Chilly, but brave.']] },
      { q: 'My ears keep slipping out of hats. Any ideas?', a: [['Earmuffs!', 'Genius. Where have they been all my life?', 2], ['Cut ear holes.', 'I will think about the drafts…'], ['Go bare-headed.', 'Bold, like a winter hare.']] }
    ],
    gift: 'face_mono'
  }),
  C('moss', 'Moss', 'bear', 1, { body: 'body_apron' }, ['cafe'], 'pie', {
    keeper: true, at: [1210, 575],
    hello: ['Kettle is on!', 'Sit anywhere warm.', 'You look like a cocoa sort.'],
    idle: ['Humming…', 'Buns in the oven.'],
    chats: [
      { q: 'What goes on top of a perfect cocoa?', a: [['Marshmallows.', 'The classic. Ten out of ten.', 2], ['Cinnamon.', 'A grown-up choice.'], ['A whole bun.', 'You are a visionary. A messy one.']] },
      { q: 'Long nights or short ones: which do you like?', a: [['Long, for stories.', 'Then come by after dark.', 2], ['Short, for skating.', 'Then the pond is waiting.'], ['Both!', 'Greedy. I like it.']] }
    ],
    gift: 'hat_leaf'
  }),
  C('juniper', 'Juniper', 'fox', 0, { neck: 'neck_stripe', hat: 'hat_bobble' }, ['square', 'woods', 'pond'], 'bun', {
    hello: ['Hiya!', 'Race you to the tree!', 'Good snow today.'],
    idle: ['Crunch crunch!', 'I found a perfect snowball.'],
    chats: [
      { q: 'I can never hit the lanterns at Snow Toss. Secret?', a: [['Aim a bit higher.', 'Higher! Why did nobody say?', 2], ['Wait for a calm wind.', 'Patience. Ugh. Fine.'], ['Close your eyes.', 'I tried. I hit a tree.']] },
      { q: 'If we built a snow fort, what goes first?', a: [['A lookout.', 'Yes! For spotting cocoa deliveries.', 2], ['Walls.', 'Very practical of you.'], ['A flag.', 'With my face on it. Agreed.']] }
    ],
    gift: 'back_kite'
  }),
  C('sorrel', 'Sorrel', 'otter', 0, { neck: 'neck_red', hat: 'hat_muffs' }, ['pond', 'harbor', 'square'], 'cocoa', {
    hello: ['Ahoy!', 'The ice is lovely today.', 'Watch me slide!'],
    idle: ['Wheee!', 'Belly slides are the best.'],
    chats: [
      { q: 'On the pond, do you go fast or fancy?', a: [['Fancy loops.', 'A skater with taste!', 2], ['Fast!', 'Wheee, me too.'], ['Carefully.', 'No shame. Ice is slippy.']] },
      { q: 'What is your favourite sound?', a: [['Skates on ice.', 'Shhhk, shhhk. Perfect.', 2], ['Icicle chimes.', 'Go ring them on the ridge!'], ['Snacks.', 'Not a sound, but I allow it.']] }
    ]
  }),
  C('tansy', 'Tansy', 'cat', 1, { face: 'face_round', neck: 'neck_bow' }, ['cafe', 'square', 'harbor'], 'cocoa', {
    hello: ['Mrrp. Hello.', 'I was napping. Sort of.', 'Lovely scarf.'],
    idle: ['*stretches*', 'Is it lunch yet?'],
    chats: [
      { q: 'I am writing a poem about snow. It needs one word.', a: [['Hush.', 'Oh. That is the whole poem now.', 2], ['Sparkly.', 'A bit much, but I will use it.'], ['Cold.', 'Accurate. Painfully.']] },
      { q: 'Where is the best napping spot?', a: [['By the fireplace.', 'You understand me.', 2], ['In the hare’s wool basket.', 'Pip would never forgive us.'], ['On a sofa at home.', 'Invite me over, then.']] }
    ]
  }),
  C('fennel', 'Fennel', 'panda', 0, { body: 'body_knit' }, ['ridge', 'woods', 'square'], 'nuts', {
    hello: ['Shh, listen to the trees.', 'Oh, a visitor!', 'Hello, sky friend.'],
    idle: ['The stars are early.', 'Snip, snip, holly.'],
    chats: [
      { q: 'Have you looked through the telescope after dark?', a: [['I love the aurora.', 'Green ribbons, all night.', 2], ['Not yet.', 'Go! Bring a blanket.'], ['I counted stars.', 'What did you get up to? Lots?']] },
      { q: 'I grow holly. What should I make with it?', a: [['A hat.', 'A holly hat! Come back when we are close.', 2], ['A garland.', 'Cosy. I like it.'], ['Soup.', 'Please do not.']] }
    ],
    gift: 'hat_leaf'
  }),
  C('hazel', 'Hazel', 'bear', 2, { hat: 'hat_cowboy', back: 'back_pack' }, ['square', 'harbor', 'woods'], 'pie', {
    hello: ['Howdy!', 'Off exploring?', 'Found anything good?'],
    idle: ['Map says… this way.', 'Boots on!'],
    chats: [
      { q: 'I am mapping the whole cove. What is the best part?', a: [['The ridge.', 'High up and quiet. Marked.', 2], ['The harbor.', 'Salty and bright. Marked.'], ['The café.', 'Good answer. Also marked.']] },
      { q: 'You find a mystery key in the snow. What next?', a: [['Ask around.', 'A team player!', 2], ['Try every door.', 'Including the post hut? Bold.'], ['Keep it shiny.', 'A collector. I respect it.']] }
    ]
  }),
  C('clover', 'Clover', 'hare', 0, { hat: 'hat_flower', neck: 'neck_bell' }, ['woods', 'square', 'pond'], 'bun', {
    hello: ['Hop hop, hi!', 'You again! Good.', 'Ready to play?'],
    idle: ['Boing!', 'Ring ring goes my collar.'],
    chats: [
      { q: 'Best game in the cove?', a: [['Icicle Chimes.', 'You have ears like me!', 2], ['Snow Toss.', 'Bring a good throwing arm.'], ['Loop Skate.', 'Whoosh! Yes.']] },
      { q: 'Do you dance when nobody watches?', a: [['Always.', 'Same. Let us dance right now!', 2], ['Sometimes.', 'Practice makes wiggly.'], ['Never.', 'We will fix that.']] }
    ]
  }),
  C('barnaby', 'Barnaby', 'otter', 3, { hat: 'hat_ushanka', face: 'face_mono' }, ['harbor'], 'nuts', {
    keeper: true, at: [420, 565],
    hello: ['Post is in!', 'Calm seas, good mail.', 'Got time for a round?'],
    idle: ['Lick, stick, stamp.', 'That parcel is ticking. Oh, a clock.'],
    chats: [
      { q: 'I have carried post for forty winters. What makes a good postie?', a: [['Quick feet.', 'And warm ones.'], ['A kind hello.', 'You have the job. Unpaid, but yours.', 2], ['A big bag.', 'Very true. Mine squeaks.']] },
      { q: 'What would you send in a parcel to the moon?', a: [['Cocoa.', 'It would freeze, but what a gesture.', 2], ['A scarf.', 'The moon does look cold.'], ['A snail.', 'Slow delivery indeed.']] }
    ]
  }),
  C('nettle', 'Nettle', 'cat', 0, { body: 'body_hoodie' }, ['square', 'cafe', 'ridge'], 'pie', {
    hello: ['Yo!', 'Nice moves.', 'Snowball? No? Later then.'],
    idle: ['Beep boop beat.', 'Practising my spin.'],
    chats: [
      { q: 'I am starting a band. What do you play?', a: [['The icicles.', 'Lead chimes! You are in.', 2], ['A spoon.', 'Essential rhythm section.'], ['I just sing.', 'Frontcritter energy.']] },
      { q: 'What should our first song be about?', a: [['Snow days.', 'Instant classic.', 2], ['Pie.', 'Moss will sponsor us.'], ['Missing a mitten.', 'So sad. So true.']] }
    ]
  })
];

export const PHRASES = ['Hi there!', 'How are you?', 'Want to play?', 'Follow me!', 'Great outfit!', 'Thank you!', 'Bye for now!'];
export const EMOTES = [
  { id: 'wave', icon: '👋', name: 'Wave' },
  { id: 'dance', icon: '💃', name: 'Dance' },
  { id: 'cheer', icon: '🎉', name: 'Cheer' },
  { id: 'sit', icon: '🧘', name: 'Sit' },
  { id: 'laugh', icon: '😄', name: 'Laugh' },
  { id: 'love', icon: '❤️', name: 'Love' }
];

// Replies to free typing. First pattern that matches wins.
export const REPLIES = [
  [/\b(hi|hello|hey|hiya|yo|howdy)\b/i, ['Hello!', 'Hi hi!', 'Hey, you!']],
  [/how are|how's it|what's up/i, ['Cosy, thanks!', 'Snowy and happy.', 'Warm paws, warm heart.']],
  [/\b(bye|goodbye|see ya|night)\b/i, ['See you soon!', 'Bye bye!', 'Stay warm!']],
  [/thank/i, ['Any time!', 'My pleasure.', 'Aww.']],
  [/play|game|race|toss|skate/i, ['Yes! Meet me at the pond.', 'Snow Toss in the woods?', 'Always!']],
  [/follow|come/i, ['Lead the way!', 'Right behind you.']],
  [/cocoa|bun|pie|snack|hungry|food/i, ['Moss makes the best ones.', 'Did someone say pie?']],
  [/snow|cold|ice/i, ['Best weather there is.', 'Snow much fun.']],
  [/dance|music|song/i, ['Wiggle time!', 'I know this one!']],
  [/love|like|friend/i, ['Aww, friends!', 'You are lovely too.']],
  [/outfit|hat|scarf|coat/i, ['Pip has new things at The Thimble.', 'This old thing?']],
  [/who|name/i, ['We are all neighbours here.', 'Tap me and find out!']],
  [/\?$/, ['Hmm, good question.', 'Maybe the notice board knows.']]
];

/* ── Daily tasks (three a day, picked from here) ───────────────────────── */
export const TASKS = [
  { id: 'chat', text: 'Chat with 3 neighbours', goal: 3, reward: 40 },
  { id: 'toss', text: 'Score 120 in Snow Toss', goal: 120, reward: 55, best: true },
  { id: 'skate', text: 'Score 100 in Loop Skate', goal: 100, reward: 55, best: true },
  { id: 'chime', text: 'Ring a 5-note tune on the icicles', goal: 5, reward: 55, best: true },
  { id: 'parcel', text: 'Deliver 4 parcels', goal: 4, reward: 50 },
  { id: 'snowball', text: 'Land 3 snowballs on neighbours', goal: 3, reward: 30 },
  { id: 'gift', text: 'Give a neighbour a treat', goal: 1, reward: 35 },
  { id: 'emote', text: 'Wave or dance 3 times', goal: 3, reward: 25 },
  { id: 'visit', text: 'Visit 5 places', goal: 5, reward: 35 }
];

export const STAMPS = [
  { id: 'hello', name: 'First hello', text: 'Chat with a neighbour', icon: '👋' },
  { id: 'everyone', name: 'Know everyone', text: 'Chat with all 10 neighbours', icon: '🏘️' },
  { id: 'bestie', name: 'Best friends', text: 'Reach 5 hearts with anyone', icon: '💞' },
  { id: 'explorer', name: 'Explorer', text: 'Visit every place', icon: '🧭' },
  { id: 'arm', name: 'Sharp throw', text: 'Score 200 in Snow Toss', icon: '🎯' },
  { id: 'loop', name: 'Loop master', text: 'Catch 5 flakes in one loop', icon: '⛸️' },
  { id: 'maestro', name: 'Maestro', text: 'Ring an 8-note tune', icon: '🎶' },
  { id: 'postie', name: 'Postie', text: 'Deliver 10 parcels', icon: '📦' },
  { id: 'dressed', name: 'Dressed up', text: 'Wear a hat, face and body item together', icon: '🎩' },
  { id: 'closet', name: 'Big wardrobe', text: 'Own 10 clothes', icon: '👕' },
  { id: 'homey', name: 'Homemaker', text: 'Place 8 things in your cabin', icon: '🛋️' },
  { id: 'pal', name: 'New pal', text: 'Adopt a pal', icon: '🐾' },
  { id: 'stars', name: 'Star gazer', text: 'Use the telescope at night', icon: '🔭' },
  { id: 'fight', name: 'Snow scrap', text: 'Land 15 snowballs on neighbours', icon: '❄️' },
  { id: 'rich', name: 'Coin jar', text: 'Earn 1000 coins', icon: '🪙' },
  { id: 'helper', name: 'Helping paw', text: 'Finish 5 favours', icon: '🤝' },
  { id: 'daily', name: 'Full board', text: 'Finish all 3 tasks in one day', icon: '📋' },
  { id: 'kind', name: 'Warm heart', text: 'Give 5 treats', icon: '🧁' }
];
