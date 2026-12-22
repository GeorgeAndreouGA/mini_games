// Static game data: actions, object types, the three maps and their stories.
// Pure data, shared by the browser game and scripts/check-story.mjs.

export const NEEDS = ['food', 'energy', 'hygiene', 'fun', 'social'];
export const NEED_INFO = {
  food: { label: 'Food', icon: '🍎' },
  energy: { label: 'Energy', icon: '⚡' },
  hygiene: { label: 'Clean', icon: '🫧' },
  fun: { label: 'Fun', icon: '🎈' },
  social: { label: 'Social', icon: '💬' }
};
// Points lost per game hour while awake.
export const DECAY = { food: 4.2, energy: 4, hygiene: 2.8, fun: 3.4, social: 2.6 };

export const SKILLS = {
  cooking: { label: 'Cooking', icon: '🍳' },
  charm: { label: 'Charm', icon: '✨' },
  handy: { label: 'Handy', icon: '🔨' },
  fishing: { label: 'Fishing', icon: '🎣' },
  gardening: { label: 'Gardening', icon: '🌱' }
};
export const LEVEL_XP = [0, 60, 150, 270, 420, 600];

export const ITEMS = {
  meal: { label: 'Party dish', icon: '🥘' },
  fish: { label: 'Fish', icon: '🐟' },
  veg: { label: 'Veggies', icon: '🥕' },
  wood: { label: 'Wood', icon: '🪵' },
  soup: { label: 'Soup', icon: '🍲' },
  lantern: { label: 'Lantern', icon: '🏮' }
};

export const TRAITS = {
  cook: { label: 'Home Cook', icon: '🍳', blurb: 'Learns cooking faster and meals fill you up more.' },
  chatty: { label: 'Chatterbox', icon: '💬', blurb: 'Makes friends much faster.' },
  early: { label: 'Early Bird', icon: '🌅', blurb: 'Gets tired more slowly.' },
  hustle: { label: 'Hustler', icon: '💰', blurb: 'Earns a quarter more from work and sales.' }
};

/* Actions. mins = game minutes. need = total change over the action.
   take/give = items. cost/pay = money. xp = skill experience. */
export const ACTIONS = {
  snack: { label: 'Grab a snack', icon: '🍪', mins: 20, cost: 4, need: { food: 26 }, pose: 'work' },
  cook: { label: 'Cook a meal', icon: '🍳', mins: 50, cost: 7, need: { food: 58, fun: 4 }, xp: { cooking: 40 }, pose: 'work', fx: 'steam' },
  dish: { label: 'Prepare a party dish', icon: '🥘', mins: 60, cost: 10, give: { meal: 1 }, xp: { cooking: 40 }, skill: { cooking: 1 }, pose: 'work', fx: 'steam' },
  eatmeal: { label: 'Eat a party dish', icon: '🍲', mins: 25, take: { meal: 1 }, need: { food: 65, fun: 8 }, pose: 'work' },

  sleep: { label: 'Sleep', icon: '🛏️', mins: 540, need: { energy: 110 }, until: 'energy', pose: 'lie', fast: true, fx: 'zzz' },
  nap: { label: 'Take a nap', icon: '😴', mins: 120, need: { energy: 32 }, pose: 'lie', fast: true, fx: 'zzz' },
  shower: { label: 'Shower', icon: '🚿', mins: 30, need: { hygiene: 80 }, pose: 'work', fx: 'bubbles' },
  bath: { label: 'Bubble bath', icon: '🛁', mins: 50, need: { hygiene: 95, fun: 18, energy: 6 }, pose: 'sit', fx: 'bubbles' },
  wash: { label: 'Freshen up', icon: '🧼', mins: 12, need: { hygiene: 22 }, pose: 'work', fx: 'bubbles' },

  relax: { label: 'Put your feet up', icon: '🛋️', mins: 60, need: { energy: 18, fun: 14 }, pose: 'sit' },
  tv: { label: 'Watch TV', icon: '📺', mins: 60, need: { fun: 36 }, pose: 'sit', from: 'sofa' },
  game: { label: 'Play video games', icon: '🎮', mins: 75, need: { fun: 50, energy: -4 }, pose: 'sit', from: 'sofa' },
  read: { label: 'Read a book', icon: '📖', mins: 60, need: { fun: 18 }, xp: { charm: 25 }, pose: 'work' },
  mirror: { label: 'Practise small talk', icon: '🪞', mins: 40, need: { fun: 6 }, xp: { charm: 35 }, pose: 'work' },
  freelance: { label: 'Do a freelance gig', icon: '💻', mins: 120, need: { fun: -6 }, pay: 34, pose: 'work' },
  videocall: { label: 'Video-call a friend', icon: '📞', mins: 30, need: { social: 32 }, pose: 'work' },
  radio: { label: 'Chat on the radio', icon: '📻', mins: 30, need: { social: 30, fun: 8 }, pose: 'work' },
  dance: { label: 'Dance', icon: '💃', mins: 40, need: { fun: 34, energy: -6, social: 4 }, flag: 'record', pose: 'dance', fx: 'notes' },
  buy: { label: 'Order a record player', icon: '🛒', mins: 10, cost: 90, setFlag: 'record', once: true, pose: 'work' },

  work: { label: 'Go to work', icon: '🚌', mins: 300, fast: true, pay: 75, need: { fun: -14, energy: -12, social: 20, food: -4 }, hours: [7, 14], daily: true, pose: 'away' },
  unpack: { label: 'Unpack', icon: '📦', mins: 40, need: { fun: 8 }, consume: true, pose: 'work', fx: 'spark' },
  mail: { label: 'Check the mail', icon: '✉️', mins: 10, need: { fun: 8, social: 6 }, daily: true, pose: 'work' },

  fish: { label: 'Go fishing', icon: '🎣', mins: 60, give: { fish: 1 }, xp: { fishing: 40 }, need: { fun: 14 }, bonus: 'fishing', pose: 'fish' },
  grill: { label: 'Grill a fish dish', icon: '🍢', mins: 40, take: { fish: 1 }, give: { meal: 1 }, xp: { cooking: 45 }, pose: 'work', fx: 'steam' },
  grilleat: { label: 'Grill and eat', icon: '🐟', mins: 40, take: { fish: 1 }, need: { food: 62, fun: 8 }, xp: { cooking: 30 }, pose: 'work', fx: 'steam' },
  sellfish: { label: 'Sell your fish', icon: '💰', mins: 20, sell: { fish: 16 }, need: { social: 8 }, pose: 'work' },
  volley: { label: 'Play beach volleyball', icon: '🏐', mins: 60, need: { fun: 38, social: 16, energy: -8, hygiene: -8 }, pose: 'dance', fx: 'spark' },
  swim: { label: 'Go for a swim', icon: '🏊', mins: 40, need: { fun: 26, hygiene: 24, energy: -6 }, pose: 'work', fx: 'bubbles' },
  shells: { label: 'Hunt for shells', icon: '🐚', mins: 40, need: { fun: 16 }, pay: 9, pose: 'work', fx: 'spark' },
  repair: { label: 'Repair the shack', icon: '🔨', mins: 150, cost: 110, setFlag: 'shack', once: true, xp: { handy: 60 }, need: { energy: -10, hygiene: -10 }, pose: 'work', fx: 'spark' },
  shift: { label: 'Work a café shift', icon: '☕', mins: 180, pay: 48, need: { social: 24, fun: -4, energy: -10 }, flag: 'shack', pose: 'work' },

  chop: { label: 'Chop wood', icon: '🪓', mins: 60, give: { wood: 2 }, xp: { handy: 30 }, need: { energy: -7, hygiene: -6 }, pose: 'work', fx: 'spark' },
  warm: { label: 'Light the fire', icon: '🔥', mins: 40, take: { wood: 1 }, need: { fun: 24, energy: 10 }, pose: 'work', fx: 'spark' },
  plant: { label: 'Plant seeds', icon: '🌱', mins: 20, cost: 3, plot: 'plant', xp: { gardening: 15 }, pose: 'work' },
  water: { label: 'Water the plot', icon: '💧', mins: 10, plot: 'water', xp: { gardening: 12 }, pose: 'work', fx: 'bubbles' },
  harvest: { label: 'Harvest', icon: '🥕', mins: 20, plot: 'harvest', give: { veg: 1 }, xp: { gardening: 30 }, bonus: 'gardening', pose: 'work', fx: 'spark' },
  soup: { label: 'Cook veggie soup', icon: '🍲', mins: 45, take: { veg: 2 }, give: { soup: 1 }, xp: { cooking: 45 }, need: { fun: 6 }, pose: 'work', fx: 'steam' },
  eatsoup: { label: 'Eat soup', icon: '🥣', mins: 25, take: { soup: 1 }, need: { food: 70, fun: 6 }, pose: 'work' },
  carve: { label: 'Carve a lantern', icon: '🏮', mins: 80, take: { wood: 2 }, give: { lantern: 1 }, xp: { handy: 40 }, need: { fun: 10 }, pose: 'work', fx: 'spark' },
  hang: { label: 'Hang a lantern', icon: '🏮', mins: 20, take: { lantern: 1 }, lantern: true, once: true, need: { fun: 6 }, pose: 'work', fx: 'spark' },
  stargaze: { label: 'Stargaze', icon: '🔭', mins: 40, need: { fun: 40, energy: 4 }, hours: [19, 5], pose: 'work', fx: 'spark' },
  skip: { label: 'Skip stones', icon: '🪨', mins: 30, need: { fun: 22 }, pose: 'work' },
  marshmallow: { label: 'Toast marshmallows', icon: '🔥', mins: 45, need: { food: 14, fun: 26, social: 10 }, pose: 'sit', fx: 'steam' },
  sellveg: { label: 'Sell spare veggies', icon: '💰', mins: 20, sell: { veg: 12 }, pose: 'work' },
  sellwood: { label: 'Sell spare wood', icon: '💰', mins: 20, sell: { wood: 8 }, need: { social: 8 }, pose: 'work' },

  party: { label: 'Start the party!', icon: '🎉', mins: 60, need: { fun: 60, social: 60 }, party: true, pose: 'dance', fx: 'confetti' }
};

// Neighbour interactions (chat/joke/gift/talk).
export const SOCIAL = {
  talk: { label: 'Talk', icon: '❗', mins: 15, need: { social: 16, fun: 4 } },
  chat: { label: 'Chat', icon: '💬', mins: 20, need: { social: 26, fun: 6 }, friend: 11 },
  joke: { label: 'Tell a joke', icon: '😂', mins: 15, need: { social: 16, fun: 16 }, friend: 15 },
  gift: { label: 'Give a present', icon: '🎁', mins: 10, need: { social: 10 }, friend: 20 }
};

/* Object types. w/d = footprint in tiles, h = rough height (for clicks),
   walk = can be walked over, actions = what you can do with it. */
export const TYPES = {
  bed: { name: 'Bed', w: 2, d: 2, h: 26, actions: ['sleep', 'nap'], seat: { x: 1, y: 1.1, z: 17 } },
  sofa: { name: 'Sofa', w: 2, d: 1, h: 30, actions: ['relax', 'nap', 'tv', 'game'], seat: { x: 1, y: 0.55, z: 8 } },
  tv: { name: 'TV', w: 2, d: 1, h: 46, actions: ['tv', 'game'] },
  wardrobe: { name: 'Mirror', w: 1, d: 1, h: 52, actions: ['mirror'] },
  lamp: { name: 'Lamp', w: 1, d: 1, h: 48, actions: [], light: true },
  shower: { name: 'Shower', w: 1, d: 1, h: 58, actions: ['shower'], seat: { x: 0.5, y: 0.5, z: 2 } },
  bathtub: { name: 'Bathtub', w: 2, d: 1, h: 22, actions: ['bath', 'wash'], seat: { x: 0.9, y: 0.5, z: 2 } },
  sink: { name: 'Sink', w: 1, d: 1, h: 34, actions: ['wash'] },
  toilet: { name: 'Toilet', w: 1, d: 1, h: 26, actions: [] },
  fridge: { name: 'Fridge', w: 1, d: 1, h: 54, actions: ['snack'] },
  stove: { name: 'Stove', w: 1, d: 1, h: 32, actions: ['cook', 'dish', 'soup'] },
  counter: { name: 'Counter', w: 1, d: 1, h: 28, actions: [] },
  table: { name: 'Table', w: 2, d: 1, h: 26, actions: ['eatmeal', 'eatsoup'] },
  chair: { name: 'Chair', w: 1, d: 1, h: 24, actions: [], walk: true },
  bookshelf: { name: 'Bookshelf', w: 1, d: 2, h: 52, actions: ['read'] },
  desk: { name: 'Desk', w: 2, d: 1, h: 38, actions: ['freelance', 'videocall', 'buy'] },
  record: { name: 'Record player', w: 1, d: 1, h: 30, actions: ['dance'], showFlag: 'record' },
  radio: { name: 'Radio', w: 1, d: 1, h: 30, actions: ['radio'] },
  box: { name: 'Moving box', w: 1, d: 1, h: 24, actions: ['unpack'] },
  plant: { name: 'Plant', w: 1, d: 1, h: 34, actions: [] },
  rug: { name: 'Rug', w: 3, d: 2, h: 0, actions: [], walk: true, flat: true },
  mailbox: { name: 'Mailbox', w: 1, d: 1, h: 34, actions: ['mail'] },
  busstop: { name: 'Bus stop', w: 2, d: 1, h: 58, actions: ['work'] },
  bench: { name: 'Bench', w: 2, d: 1, h: 24, actions: ['relax'], seat: { x: 1, y: 0.55, z: 6 } },
  picnic: { name: 'Picnic table', w: 2, d: 1, h: 26, actions: ['relax', 'eatmeal'] },
  tree: { name: 'Tree', w: 1, d: 1, h: 74, actions: [] },
  pine: { name: 'Pine', w: 1, d: 1, h: 84, actions: [] },
  palm: { name: 'Palm', w: 1, d: 1, h: 80, actions: [] },
  flowers: { name: 'Flowers', w: 1, d: 1, h: 10, actions: [], walk: true },
  rock: { name: 'Rock', w: 1, d: 1, h: 18, actions: [] },
  house: { name: 'House', w: 3, d: 2, h: 90, actions: [] },
  fence: { name: 'Fence', w: 2, d: 1, h: 18, actions: [] },
  lamppost: { name: 'Street lamp', w: 1, d: 1, h: 66, actions: [], light: true },
  stall: { name: 'Market stall', w: 2, d: 1, h: 60, actions: ['sellfish'] },
  fishspot: { name: 'Fishing spot', w: 1, d: 1, h: 16, actions: ['fish'], walk: true, stand: true },
  swimspot: { name: 'Shallows', w: 2, d: 1, h: 10, actions: ['swim'], walk: true, flat: true },
  shellspot: { name: 'Shell beach', w: 2, d: 1, h: 10, actions: ['shells'], walk: true, flat: true },
  net: { name: 'Volleyball net', w: 3, d: 1, h: 44, actions: ['volley'] },
  grill: { name: 'Grill', w: 1, d: 1, h: 34, actions: ['grill', 'grilleat'] },
  shack: { name: 'Beach shack', w: 2, d: 2, h: 66, actions: ['repair', 'shift'] },
  umbrella: { name: 'Parasol', w: 1, d: 1, h: 46, actions: [] },
  boat: { name: 'Boat', w: 2, d: 1, h: 30, actions: [] },
  chopblock: { name: 'Chopping block', w: 1, d: 1, h: 24, actions: ['chop'] },
  woodpile: { name: 'Woodpile', w: 2, d: 1, h: 22, actions: ['chop'] },
  fireplace: { name: 'Fireplace', w: 2, d: 1, h: 56, actions: ['warm'], light: true },
  plot: { name: 'Garden plot', w: 1, d: 1, h: 12, actions: ['plant', 'water', 'harvest'], walk: true, flat: true },
  workbench: { name: 'Workbench', w: 2, d: 1, h: 30, actions: ['carve'] },
  post: { name: 'Lantern post', w: 1, d: 1, h: 58, actions: ['hang'] },
  telescope: { name: 'Telescope', w: 1, d: 1, h: 40, actions: ['stargaze'] },
  campfire: { name: 'Campfire', w: 1, d: 1, h: 24, actions: ['marshmallow'], light: true },
  cart: { name: 'Trading cart', w: 2, d: 1, h: 44, actions: ['sellveg', 'sellwood'] },
  lakeshore: { name: 'Lake shore', w: 1, d: 1, h: 10, actions: ['skip'], walk: true, flat: true }
};

function o(type, x, y, extra) { return Object.assign({ type, x, y }, extra || {}); }

/* Walls: ['h', x, y, len, kind] runs along the north edge of tiles,
   ['v', x, y, len, kind] along the west edge. kind: back | mid | front. */

const maple = {
  id: 'maple',
  name: 'Maple Court',
  chapter: 'Moving Day',
  tagline: 'A leafy cul-de-sac, a half-unpacked house and two nosy neighbours.',
  level: 'Easy',
  par: 3,
  money: 60,
  w: 18, h: 14,
  music: 0,
  palette: { ground: '#8fd06a', ground2: '#86c862', sky: '#cdeeff', wall: '#ffe3b8', wallSide: '#e9bd85', roof: '#e2604f' },
  floors: [
    ['lawn', 12, 1, 5, 6],
    ['path', 6, 9, 1, 2],
    ['path', 8, 10, 6, 1],
    ['path', 12, 5, 1, 5],
    ['pave', 0, 11, 18, 1],
    ['road', 0, 12, 18, 2],
    ['wood', 1, 1, 4, 4],
    ['tile', 5, 1, 2, 4],
    ['check', 7, 1, 4, 4],
    ['plank', 1, 5, 10, 4]
  ],
  walls: [
    ['h', 1, 1, 10, 'back'], ['v', 1, 1, 8, 'back'],
    ['v', 5, 1, 4, 'mid'], ['v', 7, 1, 4, 'mid'],
    ['h', 1, 5, 2, 'mid'], ['h', 4, 5, 2, 'mid'], ['h', 7, 5, 1, 'mid'], ['h', 10, 5, 1, 'mid'],
    ['v', 11, 1, 8, 'front'],
    ['h', 1, 9, 5, 'front'], ['h', 7, 9, 4, 'front']
  ],
  objects: [
    o('bed', 1, 1), o('lamp', 3, 1), o('wardrobe', 4, 1),
    o('shower', 5, 1), o('sink', 6, 1), o('toilet', 6, 3),
    o('fridge', 7, 1), o('stove', 8, 1), o('counter', 9, 1), o('counter', 10, 1),
    o('table', 8, 3), o('chair', 7, 3), o('chair', 10, 3),
    o('bookshelf', 1, 6),
    o('tv', 4, 5), o('rug', 3, 6, { color: '#f08a7e' }), o('sofa', 4, 7),
    o('desk', 9, 6), o('plant', 10, 5),
    o('box', 2, 8, { id: 'box1' }), o('box', 8, 7, { id: 'box2' }),
    o('record', 10, 8),
    o('mailbox', 8, 9),
    o('busstop', 14, 10),
    o('bench', 2, 10), o('lamppost', 11, 10),
    o('house', 13, 0, { color: '#8fb7ff', roof: '#4a63b8' }),
    o('picnic', 14, 6), o('fence', 15, 7), o('flowers', 12, 1), o('flowers', 16, 3), o('flowers', 15, 3),
    o('flowers', 2, 9), o('flowers', 4, 9), o('flowers', 9, 9), o('flowers', 0, 4),
    o('tree', 0, 0), o('tree', 12, 0), o('tree', 17, 0), o('tree', 17, 5), o('tree', 0, 9), o('tree', 16, 9), o('tree', 17, 2)
  ],
  home: { x: 6, y: 7 },
  npcs: [
    { id: 'rosa', name: 'Rosa', role: 'the baker next door', area: [12, 3, 5, 3], look: { skin: 2, hair: 3, hairColor: 1, top: 5, bottom: 1 } },
    { id: 'theo', name: 'Theo', role: 'the gamer down the street', area: [2, 9, 8, 2], look: { skin: 0, hair: 4, hairColor: 0, top: 1, bottom: 0 } }
  ],
  intro: [
    ['rosa', 'Welcome to Maple Court, {name}! I live next door. I brought the gossip, you bring the kettle.'],
    ['theo', 'And I’m Theo. Tap anything to use it, and watch those bars at the bottom. Tapping one gets you to the right spot.']
  ],
  steps: [
    { title: 'Unpack your life', objectives: [{ type: 'do', action: 'unpack', n: 2, label: 'Unpack the moving boxes' }], reward: { money: 20 },
      intro: [['rosa', 'Those boxes won’t unpack themselves. Tap one and choose Unpack!']] },
    { title: 'Freshen up', objectives: [
      { type: 'do', action: 'shower', n: 1, label: 'Take a shower' },
      { type: 'do', action: ['snack', 'cook'], n: 1, label: 'Eat something' }
    ], reward: { money: 10 }, intro: [['theo', 'No offence, but you smell like a moving van. Shower, then snack.']] },
    { title: 'Meet the neighbours', objectives: [
      { type: 'talk', npc: 'rosa', label: 'Talk to Rosa', lines: [['rosa', 'I bake on Sundays and judge lawns every other day. Yours is fine. For now.'], ['me', 'I’ll take that as a compliment.']] },
      { type: 'talk', npc: 'theo', label: 'Talk to Theo', lines: [['theo', 'Bus stop by the road runs to town. Jobs pay cash, and cash buys things that make noise.'], ['me', 'Noted.']] }
    ], reward: { money: 10 } },
    { title: 'Earn your keep', objectives: [{ type: 'earn', v: 60, label: 'Earn $60 (bus stop job or desk gig)' }], reward: { money: 10 },
      intro: [['rosa', 'The town bus leaves between 7am and 2pm. Or do freelance gigs at your desk, any time.']] },
    { title: 'Kitchen confidence', objectives: [{ type: 'skill', skill: 'cooking', v: 1, label: 'Reach Cooking level 1' }], reward: { money: 15 },
      intro: [['rosa', 'A home isn’t a home until something burns. Cook a couple of meals at the stove.']] },
    { title: 'A real friend', objectives: [{ type: 'friend', npc: 'rosa', v: 45, label: 'Become friends with Rosa' }], reward: { money: 20 },
      intro: [['theo', 'Rosa likes you. Chat, joke around, maybe bring a present.']] },
    { title: 'Make some noise', objectives: [
      { type: 'flag', flag: 'record', action: 'buy', label: 'Order a record player at your desk ($90)' },
      { type: 'do', action: 'dance', n: 1, label: 'Have a living-room dance' }
    ], reward: { money: 15 }, intro: [['theo', 'Your house is too quiet. Fix that before the party.']] },
    { title: 'Party prep', objectives: [
      { type: 'have', item: 'meal', n: 2, label: 'Prepare 2 party dishes' },
      { type: 'friend', npc: 'theo', v: 30, label: 'Get to know Theo' }
    ], reward: { money: 20 }, intro: [['rosa', 'Housewarming time! Two dishes at the stove, and make sure Theo actually wants to come.']] },
    { title: 'Housewarming!', objectives: [{ type: 'do', action: 'party', n: 1, at: 'table', label: 'Start the party at the kitchen table' }], party: true,
      intro: [['rosa', 'Everyone’s here. Tap the table and let’s get this party started!']] }
  ],
  outro: [
    ['theo', 'Okay. Best housewarming on the street. Possibly the only one.'],
    ['rosa', 'You’re one of us now, {name}. Lawn inspection is at eight.']
  ]
};

const harbor = {
  id: 'harbor',
  name: 'Gull Harbor',
  chapter: 'The Little Fish Shack',
  tagline: 'Fish off the dock, patch up a wreck of a shack and open a beach café.',
  level: 'Medium',
  par: 4,
  money: 45,
  w: 18, h: 14,
  music: 1,
  palette: { ground: '#f6dc9a', ground2: '#f0d28a', sky: '#bfe9ff', wall: '#bfe3ea', wallSide: '#8fc1cc', roof: '#3b7ea1' },
  floors: [
    ['grass', 0, 0, 18, 2],
    ['grass', 0, 2, 1, 5],
    ['water', 0, 11, 18, 3],
    ['water', 15, 0, 3, 11],
    ['plank', 8, 6, 7, 1],
    ['plank', 10, 1, 5, 3],
    ['wood', 1, 1, 7, 5],
    ['tile', 6, 1, 2, 2],
    ['dock', 9, 9, 2, 4]
  ],
  walls: [
    ['h', 1, 1, 7, 'back'], ['v', 1, 1, 5, 'back'],
    ['v', 6, 1, 2, 'mid'], ['h', 7, 3, 1, 'mid'],
    ['h', 1, 6, 3, 'front'], ['h', 6, 6, 2, 'front'],
    ['v', 8, 1, 3, 'front'], ['v', 8, 5, 1, 'front']
  ],
  objects: [
    o('bed', 1, 1), o('lamp', 3, 1), o('fridge', 4, 1), o('stove', 5, 1),
    o('shower', 6, 1), o('sink', 7, 1),
    o('radio', 1, 3), o('bookshelf', 1, 4),
    o('table', 3, 4), o('chair', 5, 4), o('chair', 2, 4),
    o('stall', 11, 2),
    o('shack', 11, 7),
    o('grill', 8, 8), o('umbrella', 6, 9), o('bench', 12, 9),
    o('net', 3, 8),
    o('fishspot', 9, 12), o('fishspot', 10, 12),
    o('swimspot', 3, 10), o('shellspot', 13, 10),
    o('boat', 12, 12), o('boat', 16, 5, { color: '#e2604f' }),
    o('palm', 0, 7), o('palm', 9, 1), o('palm', 14, 4), o('palm', 14, 8), o('palm', 0, 0),
    o('rock', 0, 10), o('rock', 14, 10), o('rock', 6, 0), o('flowers', 3, 0), o('flowers', 12, 0),
    o('lamppost', 8, 7)
  ],
  home: { x: 4, y: 3 },
  npcs: [
    { id: 'nell', name: 'Captain Nell', role: 'retired skipper', area: [10, 3, 4, 3], look: { skin: 1, hair: 1, hairColor: 5, top: 0, bottom: 2 } },
    { id: 'juno', name: 'Juno', role: 'surfer and volleyball fiend', area: [1, 7, 7, 1], look: { skin: 3, hair: 2, hairColor: 3, top: 3, bottom: 3 } },
    { id: 'bram', name: 'Bram', role: 'food blogger', area: [13, 5, 2, 4], look: { skin: 0, hair: 5, hairColor: 0, top: 6, bottom: 0 } }
  ],
  intro: [
    ['nell', 'Ahoy, {name}. The old boathouse is yours. So is that sorry shack on the beach, if you want it.'],
    ['me', 'I want it. I’m opening a fish shack.'],
    ['nell', 'Then you’d better learn which end of a rod to hold.']
  ],
  steps: [
    { title: 'Drop anchor', objectives: [{ type: 'talk', npc: 'nell', label: 'Talk to Captain Nell', lines: [['nell', 'Fish bite off the end of the dock. Sell them at the stall, or grill them yourself.'], ['me', 'Catch, sell, grill. Got it.']] }], reward: { money: 10 } },
    { title: 'Catch of the day', objectives: [{ type: 'have', item: 'fish', n: 3, label: 'Catch 3 fish off the dock' }], reward: { money: 10 },
      intro: [['nell', 'Three fish. Off you go. The dock isn’t going to fish itself.']] },
    { title: 'Market morning', objectives: [{ type: 'earn', v: 40, label: 'Earn $40 (sell fish at the stall)' }], reward: { money: 20 },
      intro: [['nell', 'Take that haul to the market stall. Cash now, café later.']] },
    { title: 'Grill master', objectives: [{ type: 'skill', skill: 'cooking', v: 2, label: 'Reach Cooking level 2' }], reward: { money: 20 },
      intro: [['bram', 'I review beach food for eleven loyal readers. Practise on the grill or the stove, then we talk.']] },
    { title: 'Beach buddy', objectives: [
      { type: 'do', action: 'volley', n: 1, label: 'Play a game of volleyball' },
      { type: 'friend', npc: 'juno', v: 35, label: 'Befriend Juno' }
    ], reward: { money: 20 }, intro: [['juno', 'You’ve been working all day. Come hit a ball over a net with me!']] },
    { title: 'Patch it up', objectives: [{ type: 'flag', flag: 'shack', action: 'repair', label: 'Repair the beach shack ($110)' }], reward: { money: 15 },
      intro: [['nell', 'Timber and paint cost money. Sell fish, hunt shells, then get hammering.']] },
    { title: 'Soft opening', objectives: [
      { type: 'do', action: 'shift', n: 1, label: 'Work a café shift at your shack' },
      { type: 'friend', npc: 'bram', v: 30, label: 'Win over Bram' }
    ], reward: { money: 25 }, intro: [['bram', 'A shack! With a counter! Serve a shift and keep me company. I’m very reviewable.']] },
    { title: 'Stock the kitchen', objectives: [{ type: 'have', item: 'meal', n: 3, label: 'Have 3 fish dishes ready' }], reward: { money: 20 },
      intro: [['juno', 'Opening night needs food. Three grilled dishes, minimum!']] },
    { title: 'Opening night', objectives: [{ type: 'do', action: 'party', n: 1, at: 'shack', label: 'Open the doors at the shack' }], party: true,
      intro: [['nell', 'Lights are strung and there’s a queue. Tap the shack, skipper.']] }
  ],
  outro: [
    ['bram', 'Five stars. I only have five-star scale, so that is every star I own.'],
    ['nell', 'The harbour’s got a proper café again. Good work, {name}.']
  ]
};

const pine = {
  id: 'pine',
  name: 'Pine Hollow',
  chapter: 'The Lantern Festival',
  tagline: 'Chop wood, grow a garden and light up a mountain village after dark.',
  level: 'Medium',
  par: 5,
  money: 30,
  w: 18, h: 14,
  music: 2,
  palette: { ground: '#6faf6a', ground2: '#68a764', sky: '#dbe7f5', wall: '#c98d5a', wallSide: '#a66d3f', roof: '#6d4a32' },
  floors: [
    ['dirt', 4, 8, 11, 1],
    ['dirt', 9, 4, 1, 10],
    ['dirt', 4, 7, 1, 1],
    ['soil', 2, 10, 3, 2],
    ['water', 13, 0, 5, 4],
    ['water', 15, 4, 3, 2],
    ['wood', 1, 1, 7, 6],
    ['tile', 6, 1, 2, 2]
  ],
  walls: [
    ['h', 1, 1, 7, 'back'], ['v', 1, 1, 6, 'back'],
    ['v', 6, 1, 2, 'mid'], ['h', 6, 3, 1, 'mid'],
    ['h', 1, 7, 3, 'front'], ['h', 5, 7, 3, 'front'],
    ['v', 8, 1, 4, 'front'], ['v', 8, 6, 1, 'front']
  ],
  objects: [
    o('bed', 1, 1), o('fireplace', 3, 1), o('fridge', 5, 1), o('bathtub', 6, 1),
    o('stove', 1, 3), o('bookshelf', 1, 4), o('radio', 1, 6),
    o('table', 3, 4), o('chair', 5, 4), o('chair', 2, 4), o('rug', 3, 2, { color: '#b9533f' }), o('lamp', 7, 6),
    o('workbench', 10, 1), o('woodpile', 10, 3), o('chopblock', 11, 5),
    o('plot', 2, 10, { id: 'p1' }), o('plot', 3, 10, { id: 'p2' }), o('plot', 4, 10, { id: 'p3' }),
    o('plot', 2, 11, { id: 'p4' }), o('plot', 3, 11, { id: 'p5' }), o('plot', 4, 11, { id: 'p6' }),
    o('post', 7, 9, { id: 'post1' }), o('post', 11, 9, { id: 'post2' }), o('post', 12, 5, { id: 'post3' }),
    o('telescope', 16, 8), o('campfire', 12, 11), o('bench', 12, 12), o('cart', 14, 9),
    o('lakeshore', 13, 4), o('lakeshore', 14, 4),
    o('pine', 0, 0), o('pine', 9, 0), o('pine', 12, 0), o('pine', 12, 2), o('pine', 0, 8), o('pine', 0, 12), o('pine', 6, 12),
    o('pine', 17, 7), o('pine', 17, 10), o('pine', 15, 12), o('pine', 17, 13), o('pine', 8, 13), o('pine', 0, 4),
    o('rock', 11, 2), o('rock', 17, 6), o('rock', 1, 13), o('flowers', 6, 9), o('flowers', 11, 7), o('flowers', 13, 10), o('flowers', 0, 10)
  ],
  home: { x: 4, y: 5 },
  npcs: [
    { id: 'sol', name: 'Ranger Sol', role: 'keeper of the trails', area: [10, 6, 4, 2], look: { skin: 3, hair: 0, hairColor: 0, top: 2, bottom: 2 } },
    { id: 'ivy', name: 'Ivy', role: 'grows everything', area: [5, 9, 4, 3], look: { skin: 1, hair: 3, hairColor: 4, top: 7, bottom: 1 } },
    { id: 'fenwick', name: 'Fenwick', role: 'old woodcarver', area: [12, 6, 4, 2], look: { skin: 0, hair: 5, hairColor: 5, top: 4, bottom: 4 } }
  ],
  intro: [
    ['sol', 'So you took the old cabin, {name}. It hasn’t been warm in years.'],
    ['me', 'Then that’s job one.'],
    ['sol', 'Good. The whole village turns out for the Lantern Festival. We haven’t held one since the old carver stopped.']
  ],
  steps: [
    { title: 'Warm the cabin', objectives: [{ type: 'do', action: 'warm', n: 1, label: 'Chop wood and light the fireplace' }], reward: { money: 10 },
      intro: [['sol', 'Chopping block is up by the workbench. Bring wood to the fireplace.']] },
    { title: 'Meet the ranger', objectives: [{ type: 'talk', npc: 'sol', label: 'Talk to Ranger Sol', lines: [['sol', 'Plant something. Sell spare wood or veg at the trading cart. And say hello to Fenwick, gently.'], ['me', 'Gently. Right.']] }], reward: { money: 10 } },
    { title: 'Green thumbs', objectives: [
      { type: 'do', action: 'plant', n: 3, label: 'Plant 3 garden plots' },
      { type: 'do', action: 'water', n: 3, label: 'Water them' }
    ], reward: { money: 10 }, intro: [['ivy', 'Soil’s good here. Seeds cost a little, water makes them grow twice as keen.']] },
    { title: 'Harvest time', objectives: [{ type: 'have', item: 'veg', n: 3, label: 'Harvest 3 veggies' }], reward: { money: 15 },
      intro: [['ivy', 'Give it some hours. Sleep, explore, come back when the leaves are big.']] },
    { title: 'Soup for Fenwick', objectives: [
      { type: 'talk', npc: 'fenwick', label: 'Bring Fenwick some veggie soup', take: { soup: 1 }, lines: [['fenwick', 'Soup? For me? …Hm. Needs salt. Sit down.'], ['fenwick', 'Fine. I’ll teach you lanterns. Two pieces of wood each, at the workbench.']] }
    ], reward: { money: 15 }, intro: [['ivy', 'Fenwick used to carve every festival lantern. Start with soup: two veggies on the stove.']] },
    { title: 'Lantern workshop', objectives: [{ type: 'have', item: 'lantern', n: 3, label: 'Carve 3 lanterns' }], reward: { money: 20 },
      intro: [['fenwick', 'Six bits of wood, three lanterns. Don’t rush the corners.']] },
    { title: 'Hang them high', objectives: [{ type: 'do', action: 'hang', n: 3, label: 'Hang lanterns on the 3 posts' }], reward: { money: 20 },
      intro: [['sol', 'Three posts along the trails. Light the way to the campfire.']] },
    { title: 'Friends of the Hollow', objectives: [
      { type: 'friend', npc: 'sol', v: 35, label: 'Befriend Ranger Sol' },
      { type: 'friend', npc: 'ivy', v: 35, label: 'Befriend Ivy' }
    ], reward: { money: 20 }, intro: [['fenwick', 'Lanterns are no good without people under them.']] },
    { title: 'The Lantern Festival', objectives: [{ type: 'do', action: 'party', n: 1, at: 'campfire', label: 'Open the festival at the campfire' }], party: true, evening: true,
      intro: [['sol', 'Everyone’s gathering. Light the campfire when you’re ready.']] }
  ],
  outro: [
    ['fenwick', 'Haven’t seen it this bright in years. Corners are still rushed.'],
    ['ivy', 'That’s the nicest thing they’ve said all decade. Welcome home, {name}.']
  ]
};

export const MAPS = [maple, harbor, pine];
export const MAP_BY_ID = { maple, harbor, pine };
