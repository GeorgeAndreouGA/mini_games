// Static game data: needs, items, actions, object types, shop goods and jobs.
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
  gardening: { label: 'Gardening', icon: '🌱' },
  art: { label: 'Creativity', icon: '🎨' }
};
export const LEVEL_XP = [0, 60, 150, 270, 420, 600];

export const ITEMS = {
  meal: { label: 'Party dish', icon: '🥘' },
  fish: { label: 'Fish', icon: '🐟' },
  veg: { label: 'Veggies', icon: '🥕' },
  wood: { label: 'Wood', icon: '🪵' },
  soup: { label: 'Soup', icon: '🍲' },
  lantern: { label: 'Lantern', icon: '🏮' },
  berries: { label: 'Berries', icon: '🫐' },
  flower: { label: 'Flowers', icon: '💐' },
  shell: { label: 'Shells', icon: '🐚' },
  mushroom: { label: 'Mushrooms', icon: '🍄' },
  painting: { label: 'Painting', icon: '🖼️' }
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
  shower: { label: 'Shower', icon: '🚿', mins: 30, need: { hygiene: 80 }, perk: 'fresh', pose: 'work', fx: 'bubbles' },
  bath: { label: 'Bubble bath', icon: '🛁', mins: 50, need: { hygiene: 95, fun: 18, energy: 6 }, perk: 'fresh', pose: 'sit', fx: 'bubbles' },
  wash: { label: 'Freshen up', icon: '🧼', mins: 12, need: { hygiene: 22 }, pose: 'work', fx: 'bubbles' },

  relax: { label: 'Put your feet up', icon: '🛋️', mins: 60, need: { energy: 18, fun: 14 }, pose: 'sit' },
  tv: { label: 'Watch TV', icon: '📺', mins: 60, need: { fun: 36 }, pose: 'sit', from: 'sofa' },
  game: { label: 'Play video games', icon: '🎮', mins: 75, need: { fun: 50, energy: -4 }, pose: 'sit', from: 'sofa' },
  read: { label: 'Read a book', icon: '📖', mins: 60, need: { fun: 18 }, xp: { charm: 25 }, pose: 'work' },
  mirror: { label: 'Practise small talk', icon: '🪞', mins: 40, need: { fun: 6 }, xp: { charm: 35 }, pose: 'work' },
  freelance: { label: 'Do a freelance gig', icon: '💻', mins: 120, need: { fun: -6 }, pay: 34, pose: 'work' },
  videocall: { label: 'Video-call a friend', icon: '📞', mins: 30, need: { social: 32 }, pose: 'work' },
  radio: { label: 'Chat on the radio', icon: '📻', mins: 30, need: { social: 30, fun: 8 }, pose: 'work' },
  dance: { label: 'Dance', icon: '💃', mins: 40, need: { fun: 34, energy: -6, social: 4 }, pose: 'dance', fx: 'notes' },

  unpack: { label: 'Unpack', icon: '📦', mins: 40, need: { fun: 8 }, consume: true, pose: 'work', fx: 'spark' },
  mail: { label: 'Check the mail', icon: '✉️', mins: 10, need: { fun: 8, social: 6 }, daily: true, pose: 'work' },

  fish: { label: 'Go fishing', icon: '🎣', mins: 60, give: { fish: 1 }, xp: { fishing: 40 }, need: { fun: 14 }, bonus: 'fishing', pose: 'fish' },
  grill: { label: 'Grill a fish dish', icon: '🍢', mins: 40, take: { fish: 1 }, give: { meal: 1 }, xp: { cooking: 45 }, pose: 'work', fx: 'steam' },
  grilleat: { label: 'Grill and eat', icon: '🐟', mins: 40, take: { fish: 1 }, need: { food: 62, fun: 8 }, xp: { cooking: 30 }, pose: 'work', fx: 'steam' },
  sellfish: { label: 'Sell your fish', icon: '💰', mins: 20, sell: { fish: 16 }, need: { social: 8 }, pose: 'work' },
  volley: { label: 'Play beach volleyball', icon: '🏐', mins: 60, need: { fun: 38, social: 16, energy: -8, hygiene: -8 }, pose: 'dance', fx: 'spark' },
  swim: { label: 'Go for a swim', icon: '🏊', mins: 40, need: { fun: 26, hygiene: 24, energy: -6 }, perk: 'fresh', pose: 'work', fx: 'bubbles' },
  shells: { label: 'Comb for shells', icon: '🐚', mins: 40, need: { fun: 16 }, give: { shell: 2 }, daily: true, pose: 'work', fx: 'spark' },
  repair: { label: 'Repair the shack', icon: '🔨', mins: 150, cost: 150, setFlag: 'shack', once: true, xp: { handy: 60 }, need: { energy: -10, hygiene: -10 }, pose: 'work', fx: 'spark' },

  chop: { label: 'Chop wood', icon: '🪓', mins: 60, give: { wood: 2 }, xp: { handy: 30 }, need: { energy: -7, hygiene: -6 }, pose: 'work', fx: 'spark' },
  warm: { label: 'Light the fire', icon: '🔥', mins: 40, take: { wood: 1 }, need: { fun: 24, energy: 10 }, pose: 'work', fx: 'spark' },
  plant: { label: 'Plant seeds', icon: '🌱', mins: 20, cost: 3, plot: 'plant', xp: { gardening: 15 }, pose: 'work' },
  water: { label: 'Water the plot', icon: '💧', mins: 10, plot: 'water', xp: { gardening: 12 }, pose: 'work', fx: 'bubbles' },
  harvest: { label: 'Harvest', icon: '🥕', mins: 20, plot: 'harvest', give: { veg: 1 }, xp: { gardening: 30 }, bonus: 'gardening', pose: 'work', fx: 'spark' },
  soup: { label: 'Cook veggie soup', icon: '🍲', mins: 45, take: { veg: 2 }, give: { soup: 1 }, xp: { cooking: 45 }, need: { fun: 6 }, pose: 'work', fx: 'steam' },
  eatsoup: { label: 'Eat soup', icon: '🥣', mins: 25, take: { soup: 1 }, need: { food: 70, fun: 6 }, pose: 'work' },
  carve: { label: 'Carve a lantern', icon: '🏮', mins: 80, take: { wood: 2 }, give: { lantern: 1 }, xp: { handy: 40 }, need: { fun: 10 }, pose: 'work', fx: 'spark' },
  hang: { label: 'Hang a lantern', icon: '🏮', mins: 20, take: { lantern: 1 }, lantern: true, once: true, need: { fun: 6 }, pose: 'work', fx: 'spark' },
  stargaze: { label: 'Stargaze', icon: '🔭', mins: 40, need: { fun: 40, energy: 4 }, hours: [19, 5], perk: 'inspired', pose: 'work', fx: 'spark' },
  skip: { label: 'Skip stones', icon: '🪨', mins: 30, need: { fun: 22 }, pose: 'work' },
  marshmallow: { label: 'Toast marshmallows', icon: '🔥', mins: 45, need: { food: 14, fun: 26, social: 10 }, pose: 'sit', fx: 'steam' },
  sellveg: { label: 'Sell spare veggies', icon: '💰', mins: 20, sell: { veg: 12 }, pose: 'work' },
  sellwood: { label: 'Sell spare wood', icon: '💰', mins: 20, sell: { wood: 8 }, need: { social: 8 }, pose: 'work' },

  eatberries: { label: 'Snack on berries', icon: '🫐', mins: 10, take: { berries: 1 }, need: { food: 14, fun: 4 }, pose: 'work' },
  fry: { label: 'Fry up mushrooms', icon: '🍄', mins: 30, take: { mushroom: 2 }, need: { food: 52, fun: 6 }, xp: { cooking: 30 }, pose: 'work', fx: 'steam' },

  pickberry: { label: 'Pick berries', icon: '🫐', mins: 25, give: { berries: 2 }, daily: true, xp: { gardening: 10 }, need: { fun: 8 }, pose: 'work', fx: 'spark' },
  pickflower: { label: 'Pick flowers', icon: '💐', mins: 20, give: { flower: 1 }, daily: true, xp: { gardening: 8 }, need: { fun: 10 }, pose: 'work', fx: 'spark' },
  pickshroom: { label: 'Gather mushrooms', icon: '🍄', mins: 30, give: { mushroom: 2 }, daily: true, need: { fun: 10 }, pose: 'work', fx: 'spark' },

  apply: { label: 'Ask for a job', icon: '📝', mins: 15, apply: true, pose: 'work' },
  workshift: { label: 'Work a shift', icon: '💼', mins: 240, fast: true, shift: true, need: { energy: -16, fun: -12, hygiene: -10, social: 14, food: -6 }, pose: 'work', fx: 'spark' },

  shop: { label: 'Browse the shop', icon: '🛍️', mins: 4, shop: true, pose: 'work' },
  sellfinds: { label: 'Sell finds and art', icon: '💰', mins: 20, sell: { berries: 4, flower: 3, shell: 5, mushroom: 6, painting: 34 }, need: { social: 8 }, pose: 'work' },
  errands: { label: 'Read the errand board', icon: '📌', mins: 4, errands: true, pose: 'work' },

  wish: { label: 'Toss a coin and wish', icon: '🪙', mins: 10, cost: 2, need: { fun: 14 }, lucky: 14, daily: true, pose: 'work', fx: 'spark' },
  swing: { label: 'Swing as high as you can', icon: '🛝', mins: 30, need: { fun: 26, energy: -3 }, pose: 'dance' },
  trip: { label: 'Day trip to the city', icon: '🚌', mins: 240, fast: true, cost: 15, daily: true, need: { fun: 60, social: 35, energy: -12, food: -6 }, perk: 'inspired', pose: 'away' },
  climb: { label: 'Climb to the lamp room', icon: '🗼', mins: 50, need: { fun: 34, energy: -6 }, perk: 'inspired', pose: 'away', fx: 'spark' },
  soak: { label: 'Soak in the hot spring', icon: '♨️', mins: 60, need: { hygiene: 75, energy: 24, fun: 24 }, perk: 'fresh', pose: 'sit', fx: 'steam' },

  paint: { label: 'Paint a picture', icon: '🎨', mins: 90, cost: 6, give: { painting: 1 }, xp: { art: 50 }, need: { fun: 18 }, perk: 'inspired', pose: 'work', fx: 'spark' },
  strum: { label: 'Play the guitar', icon: '🎸', mins: 40, need: { fun: 32, social: 8 }, xp: { art: 30 }, pose: 'work', fx: 'notes' },
  arcade: { label: 'Play the arcade cabinet', icon: '🕹️', mins: 45, need: { fun: 46, energy: -3 }, pose: 'work', fx: 'notes' },
  watch: { label: 'Watch the fish', icon: '🐠', mins: 20, need: { fun: 16, energy: 3 }, pose: 'work' },
  coffee: { label: 'Make a coffee', icon: '☕', mins: 8, cost: 2, need: { energy: 16 }, perk: 'wired', pose: 'work', fx: 'steam' },

  party: { label: 'Start the party!', icon: '🎉', mins: 60, need: { fun: 60, social: 60 }, party: true, pose: 'dance', fx: 'confetti' }
};

// Neighbour interactions (chat/joke/gift/talk).
export const SOCIAL = {
  talk: { label: 'Talk', icon: '❗', mins: 15, need: { social: 16, fun: 4 } },
  chat: { label: 'Chat', icon: '💬', mins: 20, need: { social: 26, fun: 6 }, friend: 11 },
  joke: { label: 'Tell a joke', icon: '😂', mins: 15, need: { social: 16, fun: 16 }, friend: 15 },
  gift: { label: 'Give a shop present', icon: '🎁', mins: 10, need: { social: 10 }, friend: 16 },
  errand: { label: 'Hand over (errand)', icon: '📦', mins: 10, need: { social: 16, fun: 4 } }
};
// Giving something from your bag: "give:berries" and so on.
for (const [id, item] of Object.entries(ITEMS)) {
  SOCIAL['give:' + id] = { label: 'Give ' + item.label.toLowerCase(), icon: item.icon, mins: 10, need: { social: 12 }, item: id };
}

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
  stove: { name: 'Stove', w: 1, d: 1, h: 32, actions: ['cook', 'dish', 'soup', 'fry'] },
  counter: { name: 'Counter', w: 1, d: 1, h: 28, actions: [] },
  table: { name: 'Table', w: 2, d: 1, h: 26, actions: ['eatmeal', 'eatsoup', 'eatberries'] },
  chair: { name: 'Chair', w: 1, d: 1, h: 24, actions: [], walk: true },
  bookshelf: { name: 'Bookshelf', w: 1, d: 2, h: 52, actions: ['read'] },
  desk: { name: 'Desk', w: 2, d: 1, h: 38, actions: ['freelance', 'videocall'] },
  record: { name: 'Record player', w: 1, d: 1, h: 30, actions: ['dance'] },
  radio: { name: 'Radio', w: 1, d: 1, h: 30, actions: ['radio'] },
  box: { name: 'Moving box', w: 1, d: 1, h: 24, actions: ['unpack'] },
  plant: { name: 'Plant', w: 1, d: 1, h: 34, actions: [] },
  rug: { name: 'Rug', w: 3, d: 2, h: 0, actions: [], walk: true, flat: true },
  mailbox: { name: 'Mailbox', w: 1, d: 1, h: 34, actions: ['mail'] },
  busstop: { name: 'Bus stop', w: 2, d: 1, h: 58, actions: ['trip'] },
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
  shack: { name: 'Beach shack', w: 2, d: 2, h: 66, actions: ['repair'] },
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
  lakeshore: { name: 'Lake shore', w: 1, d: 1, h: 10, actions: ['skip'], walk: true, flat: true },
  shopcounter: { name: 'Shop counter', w: 2, d: 1, h: 34, actions: ['shop', 'sellfinds'] },
  shelf: { name: 'Shelves', w: 1, d: 1, h: 52, actions: [] },
  board: { name: 'Errand board', w: 1, d: 1, h: 52, actions: ['errands'] },
  oven: { name: 'Bakery oven', w: 2, d: 1, h: 50, actions: [] },
  workdesk: { name: 'Work desk', w: 2, d: 1, h: 36, actions: [] },
  shed: { name: 'Garden shed', w: 2, d: 2, h: 60, actions: [] },
  netrack: { name: 'Net rack', w: 2, d: 1, h: 44, actions: [] },
  hull: { name: 'Boat hull', w: 3, d: 1, h: 34, actions: [] },
  sawmill: { name: 'Sawmill', w: 3, d: 2, h: 44, actions: [] },
  fountain: { name: 'Fountain', w: 2, d: 2, h: 40, actions: ['wish'] },
  swing: { name: 'Swings', w: 2, d: 1, h: 52, actions: ['swing'], seat: { x: 0.68, y: 0.5, z: 4 } },
  bush: { name: 'Berry bush', w: 1, d: 1, h: 26, actions: ['pickberry'] },
  wildflower: { name: 'Wildflowers', w: 1, d: 1, h: 16, actions: ['pickflower'], walk: true, flat: true },
  shroom: { name: 'Mushroom patch', w: 1, d: 1, h: 14, actions: ['pickshroom'], walk: true, flat: true },
  lighthouse: { name: 'Lighthouse', w: 2, d: 2, h: 170, actions: ['climb'] },
  hotspring: { name: 'Hot spring', w: 3, d: 2, h: 14, actions: ['soak'], seat: { x: 1.5, y: 1.1, z: 2 } },
  statue: { name: 'Statue', w: 1, d: 1, h: 58, actions: [] },
  easel: { name: 'Easel', w: 1, d: 1, h: 44, actions: ['paint'] },
  guitar: { name: 'Guitar', w: 1, d: 1, h: 36, actions: ['strum'] },
  arcade: { name: 'Arcade cabinet', w: 1, d: 1, h: 52, actions: ['arcade'] },
  aquarium: { name: 'Aquarium', w: 2, d: 1, h: 40, actions: ['watch'] },
  coffee: { name: 'Coffee machine', w: 1, d: 1, h: 38, actions: ['coffee'] },
  fern: { name: 'Potted fern', w: 1, d: 1, h: 34, actions: [] },
  floorlamp: { name: 'Floor lamp', w: 1, d: 1, h: 52, actions: [], light: true },
  softrug: { name: 'Soft rug', w: 2, d: 2, h: 0, actions: [], walk: true, flat: true }
};



/* Things you can buy and put anywhere in your house. comfort adds up to a cosy home. */
export const FURNITURE = {
  fern: { price: 14, comfort: 2 },
  floorlamp: { price: 22, comfort: 2 },
  softrug: { price: 30, comfort: 3 },
  coffee: { price: 40, comfort: 1 },
  easel: { price: 45, comfort: 1 },
  guitar: { price: 55, comfort: 1 },
  aquarium: { price: 65, comfort: 4 },
  record: { price: 80, comfort: 3 },
  arcade: { price: 110, comfort: 3 }
};

/* Better versions of furniture you already own, and gear for getting about. */
export const UPGRADES = {
  cloudbed: { label: 'Cloud bed', icon: '🛏️', price: 90, comfort: 3, blurb: 'Sleep and naps rest you a third faster.' },
  rainshower: { label: 'Rain shower and soaps', icon: '🚿', price: 55, comfort: 2, blurb: 'Washing at home is quicker and more fun.' },
  chefstove: { label: 'Chef’s stove kit', icon: '🍳', price: 80, comfort: 1, blurb: 'Meals fill you up more and teach you more.' },
  bike: { label: 'Bicycle', icon: '🚲', price: 100, blurb: 'Get around town much faster.' },
  rod: { label: 'Carbon fishing rod', icon: '🎣', price: 70, blurb: 'Every catch has a chance of a second fish.' },
  can: { label: 'Big watering can', icon: '🚿', price: 45, blurb: 'Watered crops ripen sooner.' },
  basket: { label: 'Forager’s basket', icon: '🧺', price: 35, blurb: 'Pick one extra of whatever you gather.' }
};

export const PERKS = {
  rested: { label: 'Well rested', icon: '🌤️', blurb: 'Skills grow faster.' },
  fresh: { label: 'Fresh', icon: '✨', blurb: 'Friendships grow faster.' },
  inspired: { label: 'Inspired', icon: '💡', blurb: 'Better pay and art.' },
  wired: { label: 'Wired', icon: '⚡', blurb: 'You walk faster.' }
};

/* Jobs. Three ranks each; promotion needs shifts worked and skill. */
const job = (name, place, skill, titles, pay, hours) => ({ name, place, skill, titles, pay, hours, shifts: [0, 2, 5], req: [0, 1, 2] });
export const JOBS = {
  baker: job('Rosa’s Bakery', 'oven', 'cooking', ['Dough hand', 'Baker', 'Head baker'], [55, 80, 115], [6, 13]),
  librarian: job('Maple Library', 'workdesk', 'charm', ['Page shelver', 'Librarian', 'Head librarian'], [52, 78, 112], [9, 17]),
  gardener: job('Community garden', 'shed', 'gardening', ['Weeder', 'Gardener', 'Head gardener'], [50, 76, 110], [7, 15]),
  cafe: job('Your beach café', 'shack', 'cooking', ['Counter hand', 'Café cook', 'Café boss'], [60, 90, 130], [9, 20]),
  deckhand: job('Harbor boats', 'netrack', 'fishing', ['Deckhand', 'Net mender', 'First mate'], [50, 76, 110], [5, 13]),
  boatwright: job('Koa’s boatyard', 'hull', 'handy', ['Sander', 'Boat builder', 'Master builder'], [54, 82, 118], [8, 17]),
  sawyer: job('Birch sawmill', 'sawmill', 'handy', ['Stacker', 'Sawyer', 'Mill foreman'], [52, 80, 116], [7, 16]),
  warden: job('Ranger station', 'workdesk', 'charm', ['Trail volunteer', 'Trail warden', 'Head warden'], [50, 78, 112], [9, 18]),
  grower: job('Hollow orchard', 'shed', 'gardening', ['Fruit picker', 'Orchard hand', 'Orchard keeper'], [50, 76, 108], [7, 16])
};
