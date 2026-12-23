// The three towns and their stories. Pure data plus a few layout helpers,
// shared by the browser game and scripts/check-story.mjs.
import { TYPES } from './porch-data.js';

export const MAP_W = 36;
export const MAP_H = 28;

function layout() {
  const m = { floors: [], walls: [], objects: [] };
  m.floor = (kind, x, y, w, h) => m.floors.push([kind, x, y, w, h]);
  m.o = (type, x, y, extra) => m.objects.push(Object.assign({ type, x, y }, extra || {}));
  m.many = (type, list, extra) => list.forEach(([x, y]) => m.o(type, x, y, extra));
  /* A wall run with optional door gaps given as [offset, length]. */
  m.wall = (dir, x, y, len, kind, gaps = []) => {
    let from = 0;
    for (const [at, n] of gaps.concat([[len, 0]])) {
      if (at > from) m.walls.push(dir === 'h' ? ['h', x + from, y, at - from, kind] : ['v', x, y + from, at - from, kind]);
      from = at + n;
    }
  };
  /* A roofless building you can walk into. */
  m.room = (x, y, w, h, floor, doors = {}, far = 'back') => {
    m.floor(floor, x, y, w, h);
    m.wall('h', x, y, w, far, doors.n);
    m.wall('v', x, y, h, far, doors.w);
    m.wall('h', x, y + h, w, 'front', doors.s);
    m.wall('v', x + w, y, h, 'front', doors.e);
  };
  /* Fill a patch with greenery, keeping clear of floors, objects and people. */
  m.scatter = (types, x, y, w, h, count, seed, keep = []) => {
    let s = seed;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const taken = (i, j) => m.floors.some(([k, fx, fy, fw, fh]) => k !== 'grass' && k !== 'lawn' && i >= fx && i < fx + fw && j >= fy && j < fy + fh) ||
      m.objects.some(o => { const t = TYPES[o.type]; return i >= o.x - 1 && i <= o.x + t.w && j >= o.y - 1 && j <= o.y + t.d; }) ||
      keep.some(([kx, ky, kw, kh]) => i >= kx && i < kx + kw && j >= ky && j < ky + kh);
    for (let n = 0, tries = 0; n < count && tries < count * 25; tries++) {
      const i = x + Math.floor(rnd() * w), j = y + Math.floor(rnd() * h);
      if (i < 0 || j < 0 || i >= MAP_W || j >= MAP_H || taken(i, j)) continue;
      m.o(types[Math.floor(rnd() * types.length)], i, j);
      n++;
    }
  };
  return m;
}

const person = (id, name, role, look, likes, plan, lines) => ({ id, name, role, look, likes, plan, lines });
const L = (skin, hair, hairColor, top, bottom) => ({ skin, hair, hairColor, top, bottom });
const planAreas = npcs => npcs.flatMap(n => n.plan.map(p => p[1]));

/* ══════════════════════════════ Maple Court ══════════════════════════════ */
function buildMaple() {
  const m = layout();
  const npcs = [
    person('rosa', 'Rosa', 'runs the bakery', L(2, 3, 1, 5, 1), ['flower', 'berries'],
      [[7, [22, 3, 6, 1]], [13, [22, 10, 5, 1]], [18, [1, 10, 4, 1]]],
      ['Flour gets everywhere. I found some in my sock drawer.', 'The secret is butter. The other secret is more butter.', 'Your lawn has improved. Slightly.']),
    person('theo', 'Theo', 'high-score holder', L(0, 4, 0, 1, 0), ['meal', 'painting'],
      [[7, [2, 11, 8, 1]], [12, [11, 17, 4, 4]], [17, [23, 24, 4, 1]]],
      ['I was up till four. Worth it.', 'That arcade cabinet in my den? Undefeated.', 'Bikes are just walking for people with plans.']),
    person('mabel', 'Mabel', 'librarian, sharp-eyed', L(1, 3, 5, 4, 2), ['painting', 'flower'],
      [[8, [23, 18, 4, 1]], [16, [30, 8, 4, 1]], [19, [23, 18, 4, 1]]],
      ['Shh. Just kidding, we gave up on that.', 'A returned book is a kept promise.', 'I read three mysteries a week. Nothing surprises me.']),
    person('dex', 'Dex', 'grows prize marrows', L(3, 5, 0, 2, 1), ['veg', 'mushroom'],
      [[7, [31, 18, 4, 1]], [14, [6, 20, 4, 1]], [19, [31, 24, 4, 2]]],
      ['My marrow is the size of a small dog.', 'Talk to the plants. They gossip less than Rosa.', 'Water early, weed often, brag later.']),
    person('priya', 'Priya', 'keeps the corner store', L(3, 1, 0, 6, 0), ['berries', 'mushroom'],
      [[8, [30, 5, 5, 2]], [19, [31, 10, 4, 1]]],
      ['Everything is half price if you squint.', 'I can order anything that fits through the door.', 'A fern makes any room look like it has a plan.']),
    person('otis', 'Otis', 'delivers the post', L(4, 0, 0, 3, 0), ['meal', 'berries'],
      [[7, [12, 11, 5, 1]], [12, [23, 10, 4, 1]], [17, [12, 25, 4, 1]]],
      ['Twelve years and only two dogs have got me.', 'You have post. Mostly pizza leaflets.', 'I know every gate on this street.'])
  ];

  m.floor('lawn', 0, 9, 17, 2);
  m.floor('grass', 0, 15, 17, 13);
  m.floor('path', 10, 15, 1, 13);
  m.floor('path', 0, 21, 17, 1);
  m.floor('water', 2, 23, 5, 4);
  m.floor('path', 6, 9, 1, 2);
  m.floor('path', 8, 10, 6, 1);
  m.floor('pave', 21, 8, 15, 3);
  m.floor('pave', 0, 11, 36, 1);
  m.floor('pave', 0, 14, 36, 1);
  m.floor('pave', 17, 0, 1, 28);
  m.floor('pave', 20, 0, 1, 28);
  m.floor('road', 0, 12, 36, 2);
  m.floor('road', 18, 0, 2, 28);

  // Your house, with a spare studio on the right for new furniture.
  m.floor('wood', 1, 1, 4, 4);
  m.floor('tile', 5, 1, 2, 4);
  m.floor('check', 7, 1, 4, 4);
  m.floor('plank', 1, 5, 10, 4);
  m.floor('plank', 11, 1, 4, 8);
  m.wall('h', 1, 1, 14, 'back');
  m.wall('v', 1, 1, 8, 'back');
  m.wall('v', 5, 1, 4, 'mid');
  m.wall('v', 7, 1, 4, 'mid');
  m.wall('h', 1, 5, 10, 'mid', [[2, 1], [5, 1], [7, 2]]);
  m.wall('v', 11, 1, 8, 'mid', [[5, 2]]);
  m.wall('v', 15, 1, 8, 'front');
  m.wall('h', 1, 9, 14, 'front', [[5, 1]]);
  m.o('bed', 1, 1); m.o('lamp', 3, 1); m.o('wardrobe', 4, 1);
  m.o('shower', 5, 1); m.o('sink', 6, 1); m.o('toilet', 6, 3);
  m.o('fridge', 7, 1); m.o('stove', 8, 1); m.many('counter', [[9, 1], [10, 1]]);
  m.o('table', 8, 3); m.many('chair', [[7, 3], [10, 3]]);
  m.o('bookshelf', 1, 6);
  m.o('tv', 4, 5); m.o('rug', 3, 6, { color: '#f08a7e' }); m.o('sofa', 4, 7);
  m.o('desk', 9, 6); m.o('plant', 10, 5);
  m.o('box', 2, 8, { id: 'box1' }); m.o('box', 8, 7, { id: 'box2' }); m.o('box', 13, 3, { id: 'box3' });
  m.o('mailbox', 8, 9);
  m.o('busstop', 14, 10); m.o('bench', 2, 10); m.o('lamppost', 11, 10);

  // Town square: bakery, corner store, fountain and the errand board.
  m.room(22, 2, 6, 5, 'check', { s: [[2, 2]] });
  m.o('oven', 23, 2, { job: 'baker' }); m.many('counter', [[25, 2], [26, 2], [27, 2]]);
  m.o('table', 23, 4); m.o('chair', 25, 4); m.o('plant', 27, 6);
  m.room(30, 2, 5, 5, 'tile', { s: [[1, 2]] });
  m.o('shopcounter', 31, 3); m.many('shelf', [[30, 2], [30, 3], [33, 2], [34, 2], [34, 3], [34, 4]]);
  m.o('fountain', 27, 8); m.o('board', 30, 9);
  m.o('bench', 23, 8); m.o('bench', 32, 8); m.many('lamppost', [[21, 10], [35, 10]]);

  // The park, with a duck pond and swings.
  m.o('swing', 13, 17); m.o('picnic', 12, 23); m.o('bench', 7, 19); m.o('statue', 8, 15);
  m.many('lakeshore', [[3, 22], [5, 22]]);
  m.many('bush', [[2, 17], [3, 16], [15, 26]]);
  m.many('wildflower', [[7, 24], [14, 19], [1, 20], [8, 26]]);
  m.many('lamppost', [[9, 20], [11, 22]]);

  // Library, community garden and Theo's games den.
  m.room(22, 16, 7, 5, 'wood', { n: [[3, 1]], s: [[3, 1]] }, 'mid');
  m.many('bookshelf', [[22, 16], [22, 18], [28, 16], [28, 18]]);
  m.o('workdesk', 23, 16, { job: 'librarian' }); m.o('rug', 24, 17, { color: '#6f9e9b' }); m.o('sofa', 26, 19);
  m.floor('soil', 31, 17, 4, 1); m.floor('soil', 31, 19, 4, 1);
  [17, 19].forEach(y => [31, 32, 33, 34].forEach(x => m.o('plot', x, y, { id: 'g' + x + '-' + y })));
  m.o('shed', 32, 21, { job: 'gardener' }); m.o('cart', 30, 23);
  m.o('fence', 31, 15); m.o('fence', 33, 15);
  m.room(22, 23, 6, 4, 'plank', { n: [[2, 2]], e: [[1, 2]] }, 'mid');
  m.many('arcade', [[22, 23], [22, 25]]); m.o('tv', 26, 23); m.o('sofa', 24, 25);
  m.many('wildflower', [[30, 25], [33, 26], [35, 24]]);
  m.many('bush', [[35, 26], [29, 27]]);

  const keep = planAreas(npcs).concat([[5, 9, 4, 2]]);
  m.scatter(['tree'], 0, 0, 36, 1, 16, 11, keep);
  m.scatter(['tree'], 0, 15, 17, 13, 26, 23, keep);
  m.scatter(['tree'], 21, 0, 15, 8, 10, 37, keep);
  m.scatter(['tree', 'flowers'], 21, 14, 15, 14, 16, 41, keep);
  m.scatter(['flowers'], 0, 9, 17, 19, 22, 53, keep);
  m.o('tree', 0, 0); m.o('tree', 16, 2); m.o('tree', 16, 6);

  return {
    id: 'maple',
    name: 'Maple Court',
    chapter: 'Moving Day',
    tagline: 'A leafy town with a bakery, a library, a park and a street that wants to meet you.',
    level: 'Easy',
    money: 70,
    par: 9,
    w: MAP_W, h: MAP_H,
    music: 0,
    palette: { ground: '#8fd06a', ground2: '#86c862', sky: '#cdeeff', wall: '#ffe3b8', wallSide: '#e9bd85', roof: '#e2604f' },
    floors: m.floors, walls: m.walls, objects: m.objects,
    home: { x: 6, y: 7 },
    house: { x: 1, y: 1, w: 14, h: 8 },
    off: ['soup', 'eatsoup'],
    npcs,
    acts: ['Settling in', 'Making a living', 'The block party'],
    intro: [
      ['rosa', 'Welcome to Maple Court, {name}! I run the bakery across the road. I brought the gossip, you bring the kettle.'],
      ['theo', 'And I’m Theo. Tap anything to use it, watch those bars, and use the little map to get around. It is a bigger town than it looks.']
    ],
    steps: [
      { title: 'Unpack your life', act: 0, objectives: [{ type: 'do', action: 'unpack', n: 3, label: 'Unpack the moving boxes' }], reward: { money: 20 },
        intro: [['rosa', 'Those boxes won’t unpack themselves. One ended up in the spare room.']] },
      { title: 'Freshen up', act: 0, objectives: [
        { type: 'do', action: 'shower', n: 1, label: 'Take a shower' },
        { type: 'do', action: ['snack', 'cook'], n: 1, label: 'Eat something' }
      ], reward: { money: 10 }, intro: [['theo', 'No offence, but you smell like a moving van. Shower, then snack.']] },
      { title: 'Meet the street', act: 0, objectives: [
        { type: 'talk', npc: 'rosa', label: 'Talk to Rosa', lines: [['rosa', 'I bake before dawn and judge lawns after lunch. Yours is fine. For now.'], ['me', 'I’ll take that as a compliment.']] },
        { type: 'talk', npc: 'priya', label: 'Say hello to Priya at the corner store', lines: [['priya', 'New face! I sell furniture, bicycles and presents. I buy berries, mushrooms and paintings.'], ['me', 'Good to know.']] }
      ], reward: { money: 15 } },
      { title: 'Get a job', act: 0, objectives: [{ type: 'job', label: 'Get hired: bakery, library or garden' }], reward: { money: 15 },
        intro: [['rosa', 'Bills don’t pay themselves. I need help at the ovens, Mabel needs a shelver and Dex needs a weeder. Ask at the workplace.']] },
      { title: 'First payday', act: 0, objectives: [
        { type: 'do', action: 'workshift', n: 1, label: 'Work a shift' },
        { type: 'earn', v: 50, label: 'Earn $50' }
      ], reward: { money: 20 }, intro: [['otis', 'Shifts run once a day, during opening hours. The errand board in the square pays too.']] },
      { title: 'Make it yours', act: 1, objectives: [{ type: 'comfort', v: 5, label: 'Furnish your house to comfort 5' }], reward: { money: 25 },
        intro: [['priya', 'Bare walls, bare floor. Come to my counter, pick something nice and set it down in your spare room.']] },
      { title: 'Lend a hand', act: 1, objectives: [{ type: 'errands', v: 1, label: 'Finish an errand from the board' }], reward: { money: 20 },
        intro: [['mabel', 'The errand board by the fountain is how this town asks for help without admitting it.']] },
      { title: 'Know your craft', act: 1, objectives: [{ type: 'rank', v: 2, label: 'Get promoted at work' }], reward: { money: 30 },
        intro: [['dex', 'Turn up, do the shifts, build the skill for your job. They notice. Practise at home on your days off.']] },
      { title: 'A real friend', act: 1, objectives: [
        { type: 'friend', npc: 'rosa', v: 45, label: 'Become friends with Rosa' },
        { type: 'friend', npc: 'theo', v: 30, label: 'Get to know Theo' }
      ], reward: { money: 20 }, intro: [['theo', 'People here have soft spots. Rosa likes flowers. Me, I like a hot meal.']] },
      { title: 'Make some noise', act: 1, objectives: [
        { type: 'own', id: 'record', label: 'Buy a record player and set it down at home' },
        { type: 'do', action: 'dance', n: 1, label: 'Have a living-room dance' }
      ], reward: { money: 20 }, intro: [['theo', 'Your house is too quiet. Fix that before anyone suggests a party.']] },
      { title: 'Old stories', act: 2, objectives: [
        { type: 'talk', npc: 'mabel', label: 'Ask Mabel about the old block party', lines: [['mabel', 'We held it by the fountain every summer. Then the organiser moved away and nobody picked it up.'], ['me', 'What would it take?'], ['mabel', 'Food, flowers and a neighbour stubborn enough to try.']] },
        { type: 'friend', npc: 'dex', v: 30, label: 'Win over Dex' }
      ], reward: { money: 20 } },
      { title: 'Flowers for the square', act: 2, objectives: [{ type: 'have', item: 'flower', n: 4, label: 'Gather 4 bunches of flowers' }], reward: { money: 20 },
        intro: [['mabel', 'Wildflowers grow in the park and past the garden. Each patch gives one bunch a day.']] },
      { title: 'Feed the street', act: 2, objectives: [{ type: 'have', item: 'meal', n: 3, label: 'Prepare 3 party dishes' }], reward: { money: 25 },
        intro: [['rosa', 'Three dishes at the stove, and try not to eat them yourself.']] },
      { title: 'Spread the word', act: 2, objectives: [
        { type: 'talk', npc: 'otis', label: 'Ask Otis to deliver invitations', lines: [['otis', 'Every letterbox by tonight. I might even hand-deliver yours back to you.']] },
        { type: 'friend', npc: 'priya', v: 30, label: 'Get Priya to sponsor the snacks' }
      ], reward: { money: 25 } },
      { title: 'The block party', act: 2, party: true, objectives: [{ type: 'do', action: 'party', n: 1, at: 'fountain', label: 'Start the party at the fountain' }],
        intro: [['rosa', 'Everyone’s at the fountain. Tap it and let’s get this party started!']] }
    ],
    outro: [
      ['theo', 'Okay. Best block party on the street. Possibly the only one.'],
      ['mabel', 'First in six summers. I have written it down.'],
      ['rosa', 'You’re one of us now, {name}. Lawn inspection is at eight.']
    ]
  };
}

/* ══════════════════════════════ Gull Harbor ══════════════════════════════ */
function buildHarbor() {
  const m = layout();
  const npcs = [
    person('nell', 'Captain Nell', 'retired skipper', L(1, 1, 5, 0, 2), ['meal', 'shell'],
      [[6, [24, 21, 2, 4]], [12, [17, 8, 8, 2]], [18, [32, 5, 3, 2]]],
      ['The sea is never in a hurry. Neither is my knee.', 'I once caught a boot with a fish in it.', 'Red sky at night, somebody light the grill.']),
    person('juno', 'Juno', 'surfer and volleyball fiend', L(3, 2, 3, 3, 3), ['berries', 'shell'],
      [[8, [2, 18, 7, 2]], [13, [9, 20, 6, 2]], [18, [8, 15, 6, 1]]],
      ['Sand in everything. Love it.', 'Serve like you mean it!', 'The water is lovely if you don’t think about it.']),
    person('bram', 'Bram', 'food blogger', L(0, 5, 0, 6, 0), ['meal', 'painting'],
      [[9, [18, 8, 6, 2]], [13, [6, 15, 8, 1]], [19, [18, 8, 6, 2]]],
      ['My readers want crispy edges. Both of them.', 'I rated a sandcastle yesterday. Three stars.', 'Smoke is a flavour. Too much smoke is a fire.']),
    person('sadie', 'Sadie', 'runs the chandlery', L(2, 3, 2, 2, 2), ['shell', 'flower'],
      [[8, [19, 4, 3, 2]], [19, [9, 8, 6, 2]]],
      ['Rope, rods, ribbons. If it ties or floats, I stock it.', 'I pay fair for shells. Fairer if they’re pretty.', 'A lamp by the window and it feels like home.']),
    person('koa', 'Koa', 'boat builder', L(4, 3, 0, 1, 1), ['veg', 'meal'],
      [[8, [21, 15, 6, 2]], [17, [21, 19, 6, 1]]],
      ['Sand with the grain. Always the grain.', 'This hull has been nearly finished since spring.', 'Measure twice, then measure the other boat.']),
    person('marlo', 'Marlo', 'paints the coast', L(1, 2, 4, 4, 0), ['flower', 'painting'],
      [[9, [28, 10, 3, 4]], [16, [2, 12, 4, 4]]],
      ['The light is wrong. It is always wrong until five.', 'I have painted that gull eleven times. Same gull.', 'Buy an easel. Ruin a canvas. Feel wonderful.'])
  ];

  m.floor('grass', 13, 0, 19, 1);
  m.floor('grass', 29, 0, 7, 8);
  m.floor('dirt', 19, 12, 10, 9);
  m.floor('water', 0, 23, 36, 5);
  m.floor('water', 32, 8, 4, 20);
  m.floor('plank', 0, 8, 32, 2);
  m.floor('plank', 15, 0, 2, 23);
  m.floor('plank', 31, 4, 2, 4);
  m.floor('dock', 18, 21, 2, 6);
  m.floor('dock', 24, 20, 2, 7);

  // The old boathouse, now with a spare room.
  m.floor('wood', 1, 1, 12, 5);
  m.floor('tile', 6, 1, 2, 2);
  m.wall('h', 1, 1, 12, 'back');
  m.wall('v', 1, 1, 5, 'back');
  m.wall('v', 6, 1, 2, 'mid');
  m.wall('h', 7, 3, 1, 'mid');
  m.wall('h', 1, 6, 12, 'front', [[3, 2]]);
  m.wall('v', 8, 1, 5, 'mid', [[3, 1]]);
  m.wall('v', 13, 1, 5, 'front', [[2, 1]]);
  m.o('bed', 1, 1); m.o('lamp', 3, 1); m.o('fridge', 4, 1); m.o('stove', 5, 1);
  m.o('shower', 6, 1); m.o('sink', 7, 1);
  m.o('radio', 1, 3); m.o('bookshelf', 1, 4);
  m.o('table', 3, 4); m.many('chair', [[5, 4], [2, 4]]);

  // Harbour front: chandlery, net loft, errand board and fish stall.
  m.room(18, 2, 5, 5, 'plank', { s: [[2, 1]], w: [[3, 1]] });
  m.o('shopcounter', 19, 3); m.many('shelf', [[18, 2], [18, 3], [22, 2], [22, 3], [22, 4]]);
  m.room(24, 2, 6, 5, 'wood', { s: [[2, 2]] });
  m.o('netrack', 25, 2, { job: 'deckhand' }); m.many('shelf', [[24, 2], [29, 2]]); m.o('radio', 28, 2);
  m.o('board', 23, 7); m.o('stall', 11, 10);
  m.many('lamppost', [[8, 7], [17, 10], [29, 7], [13, 10]]);
  m.o('lighthouse', 33, 1); m.many('rock', [[35, 0], [35, 5], [30, 2], [35, 7]]);

  // The beach: your shack, the grill, volleyball, swimming and tide pools.
  m.o('shack', 10, 12, { job: 'cafe' });
  m.o('picnic', 6, 12); m.o('picnic', 12, 15); m.many('umbrella', [[5, 12], [13, 14]]);
  m.o('grill', 8, 13); m.o('bench', 7, 16);
  m.o('net', 3, 17);
  m.o('swimspot', 10, 22); m.o('swimspot', 13, 22);
  m.many('shellspot', [[1, 21], [4, 22], [7, 20]]);
  m.many('rock', [[0, 20], [3, 20], [6, 22], [0, 22]]);

  // Boatyard and marina.
  m.o('hull', 21, 13, { job: 'boatwright' }); m.o('hull', 25, 18);
  m.o('chopblock', 27, 13); m.o('woodpile', 26, 15); m.o('workbench', 20, 17);
  m.many('fishspot', [[18, 26], [19, 26], [24, 26], [25, 26]]);
  m.o('boat', 21, 24); m.o('boat', 27, 24, { color: '#e2604f' }); m.o('boat', 29, 26); m.o('boat', 33, 12, { color: '#f4b740' });
  m.o('bench', 22, 22);

  const keep = planAreas(npcs).concat([[3, 6, 5, 2]]);
  m.scatter(['palm'], 0, 6, 15, 2, 6, 5, keep);
  m.scatter(['palm'], 0, 10, 15, 11, 14, 17, keep);
  m.scatter(['palm'], 17, 10, 15, 12, 10, 29, keep);
  m.scatter(['palm', 'flowers'], 13, 0, 19, 2, 10, 31, keep);
  m.scatter(['flowers'], 29, 0, 7, 8, 8, 43, keep);
  m.many('wildflower', [[14, 3], [31, 1], [23, 1], [30, 21]]);
  m.many('bush', [[13, 7], [30, 10], [31, 17]]);

  return {
    id: 'harbor',
    name: 'Gull Harbor',
    chapter: 'The Little Fish Shack',
    tagline: 'Fish off the marina, work the boatyard and turn a wrecked shack into the best café on the coast.',
    level: 'Medium',
    money: 60,
    par: 11,
    w: MAP_W, h: MAP_H,
    music: 1,
    palette: { ground: '#f6dc9a', ground2: '#f0d28a', sky: '#bfe9ff', wall: '#bfe3ea', wallSide: '#8fc1cc', roof: '#3b7ea1' },
    floors: m.floors, walls: m.walls, objects: m.objects,
    home: { x: 4, y: 3 },
    house: { x: 1, y: 1, w: 12, h: 5 },
    off: ['soup', 'eatsoup'],
    npcs,
    acts: ['Finding your sea legs', 'Raising the shack', 'Opening night'],
    intro: [
      ['nell', 'Ahoy, {name}. The old boathouse is yours. So is that sorry shack on the beach, if you want it.'],
      ['me', 'I want it. I’m opening a fish shack.'],
      ['nell', 'Then you’d better learn which end of a rod to hold. It’s a long harbour, so keep an eye on your little map.']
    ],
    steps: [
      { title: 'Drop anchor', act: 0, objectives: [{ type: 'talk', npc: 'nell', label: 'Talk to Captain Nell', lines: [['nell', 'Fish bite off the ends of the docks. Sell them at the stall, or grill them yourself.'], ['me', 'Catch, sell, grill. Got it.']] }], reward: { money: 10 } },
      { title: 'Catch of the day', act: 0, objectives: [{ type: 'have', item: 'fish', n: 3, label: 'Catch 3 fish off the marina' }], reward: { money: 10 },
        intro: [['nell', 'Three fish. Off you go. The dock isn’t going to fish itself.']] },
      { title: 'Market morning', act: 0, objectives: [{ type: 'earn', v: 40, label: 'Earn $40' }], reward: { money: 20 },
        intro: [['nell', 'Take that haul to the stall by the boardwalk. Cash now, café later.']] },
      { title: 'Beachcomber', act: 0, objectives: [
        { type: 'have', item: 'shell', n: 4, label: 'Comb the tide pools for 4 shells' },
        { type: 'talk', npc: 'sadie', label: 'Show Sadie at the chandlery', lines: [['sadie', 'Lovely. I’ll buy any you don’t want. I sell rods, bicycles and things for your house, too.']] }
      ], reward: { money: 20 }, intro: [['juno', 'The tide pools on the west beach are stuffed with shells every morning.']] },
      { title: 'Steady work', act: 0, objectives: [
        { type: 'job', label: 'Get hired: net loft or boatyard' },
        { type: 'do', action: 'workshift', n: 1, label: 'Work a shift' }
      ], reward: { money: 25 }, intro: [['koa', 'A shack costs money. I need a sander, the net loft needs a deckhand. Ask at either.']] },
      { title: 'Grill master', act: 1, objectives: [{ type: 'skill', skill: 'cooking', v: 2, label: 'Reach Cooking level 2' }], reward: { money: 20 },
        intro: [['bram', 'I review beach food for eleven loyal readers. Practise on the grill or the stove, then we talk.']] },
      { title: 'Beach buddy', act: 1, objectives: [
        { type: 'do', action: 'volley', n: 2, label: 'Play 2 games of volleyball' },
        { type: 'friend', npc: 'juno', v: 40, label: 'Befriend Juno' }
      ], reward: { money: 25 }, intro: [['juno', 'You’ve been working all day. Come hit a ball over a net with me!']] },
      { title: 'Patch it up', act: 1, objectives: [{ type: 'flag', flag: 'shack', action: 'repair', label: 'Repair the beach shack ($150)' }], reward: { money: 25 },
        intro: [['nell', 'Timber and paint cost money. Sell fish, work shifts, then get hammering.']] },
      { title: 'Behind the counter', act: 1, objectives: [
        { type: 'job', id: 'cafe', label: 'Take on the job at your café' },
        { type: 'do', action: 'workshift', n: 2, label: 'Work 2 more shifts' }
      ], reward: { money: 30 }, intro: [['bram', 'A shack! With a counter! It’s yours, so go and run it. Ask at the door.']] },
      { title: 'Kit yourself out', act: 1, objectives: [
        { type: 'own', id: 'chefstove', label: 'Buy the chef’s stove kit' },
        { type: 'comfort', v: 5, label: 'Furnish your house to comfort 5' }
      ], reward: { money: 30 }, intro: [['sadie', 'A café boss needs a proper stove and somewhere soft to fall over at night.']] },
      { title: 'Neighbourly', act: 2, objectives: [{ type: 'errands', v: 2, label: 'Finish 2 errands from the board' }], reward: { money: 25 },
        intro: [['nell', 'People come to cafés run by people they like. Check the errand board.']] },
      { title: 'Keeper of the light', act: 2, objectives: [
        { type: 'do', action: 'climb', n: 1, label: 'Climb the lighthouse' },
        { type: 'friend', npc: 'nell', v: 40, label: 'Befriend Captain Nell' }
      ], reward: { money: 20 }, intro: [['nell', 'Go up the lighthouse and look at your harbour. Then come and tell me what you saw.']] },
      { title: 'Word of mouth', act: 2, objectives: [
        { type: 'friend', npc: 'bram', v: 40, label: 'Win over Bram' },
        { type: 'friend', npc: 'marlo', v: 30, label: 'Ask Marlo to paint the sign (get to know them)' }
      ], reward: { money: 30 } },
      { title: 'Stock the kitchen', act: 2, objectives: [{ type: 'have', item: 'meal', n: 4, label: 'Have 4 fish dishes ready' }], reward: { money: 30 },
        intro: [['juno', 'Opening night needs food. Four grilled dishes, minimum!']] },
      { title: 'Opening night', act: 2, party: true, objectives: [{ type: 'do', action: 'party', n: 1, at: 'shack', label: 'Open the doors at the shack' }],
        intro: [['nell', 'Lights are strung and there’s a queue. Tap the shack, skipper.']] }
    ],
    outro: [
      ['bram', 'Five stars. I only have a five-star scale, so that is every star I own.'],
      ['marlo', 'I painted the sign. The gull is in it. Sorry.'],
      ['nell', 'The harbour’s got a proper café again. Good work, {name}.']
    ]
  };
}

/* ══════════════════════════════ Pine Hollow ══════════════════════════════ */
function buildPine() {
  const m = layout();
  const npcs = [
    person('sol', 'Ranger Sol', 'keeper of the trails', L(3, 0, 0, 2, 2), ['mushroom', 'berries'],
      [[6, [17, 9, 8, 1]], [10, [25, 15, 4, 1]], [18, [17, 22, 6, 1]]],
      ['Heard an owl at noon. It was confused too.', 'Stick to the trails. The trails are nice.', 'Weather’s turning. It usually is.']),
    person('ivy', 'Ivy', 'grows everything', L(1, 3, 4, 7, 1), ['flower', 'veg'],
      [[7, [2, 13, 6, 1]], [12, [25, 23, 6, 1]], [18, [17, 24, 5, 1]]],
      ['Beans don’t care about your plans.', 'I name my pumpkins. It makes soup harder.', 'Smell that? Rain by supper.']),
    person('fenwick', 'Fenwick', 'old woodcarver', L(0, 5, 5, 4, 4), ['veg', 'painting'],
      [[9, [8, 14, 5, 2]], [17, [9, 10, 5, 1]]],
      ['Hm.', 'Knots tell you where the tree had a bad year.', 'Young people rush corners.']),
    person('hazel', 'Hazel', 'runs the general store', L(2, 1, 3, 0, 0), ['berries', 'mushroom'],
      [[8, [18, 4, 4, 2]], [19, [21, 24, 3, 2]]],
      ['Nails, noodles and nightlights, aisle one. There is one aisle.', 'I can get an aquarium up the mountain. Don’t ask how.', 'Buy a basket, pick more berries. Maths.']),
    person('birch', 'Birch', 'runs the sawmill', L(4, 5, 0, 3, 1), ['meal', 'soup'],
      [[7, [4, 24, 6, 1]], [16, [30, 12, 4, 1]]],
      ['Ten fingers. Still ten. Good day.', 'Pine smells better than it splits.', 'The hot spring fixes most things.']),
    person('wren', 'Wren', 'night-sky watcher', L(1, 2, 4, 5, 2), ['painting', 'flower'],
      [[11, [25, 8, 3, 1]], [19, [32, 19, 3, 2]]],
      ['I saw three shooting stars and wished for a fourth.', 'The lake holds the whole sky if you stay still.', 'Sleep is for cloudy nights.'])
  ];

  m.floor('dirt', 3, 9, 31, 1);
  m.floor('dirt', 15, 2, 1, 26);
  m.floor('dirt', 3, 19, 31, 1);
  m.floor('dirt', 4, 7, 1, 2);
  m.floor('dirt', 3, 21, 8, 6);
  m.floor('soil', 2, 11, 4, 2);
  m.floor('water', 25, 0, 11, 7);
  m.floor('water', 28, 7, 8, 2);

  // Your cabin, with a new room on the side.
  m.floor('wood', 1, 1, 12, 6);
  m.floor('tile', 6, 1, 2, 2);
  m.wall('h', 1, 1, 12, 'back');
  m.wall('v', 1, 1, 6, 'back');
  m.wall('v', 6, 1, 2, 'mid');
  m.wall('h', 6, 3, 1, 'mid');
  m.wall('h', 1, 7, 12, 'front', [[3, 1], [9, 1]]);
  m.wall('v', 8, 1, 6, 'mid', [[4, 1]]);
  m.wall('v', 13, 1, 6, 'front', [[3, 1]]);
  m.o('bed', 1, 1); m.o('fireplace', 3, 1); m.o('fridge', 5, 1); m.o('bathtub', 6, 1);
  m.o('stove', 1, 3); m.o('bookshelf', 1, 4); m.o('radio', 1, 6);
  m.o('table', 3, 4); m.many('chair', [[5, 4], [2, 4]]); m.o('rug', 3, 2, { color: '#b9533f' }); m.o('lamp', 7, 6);

  // Garden and Fenwick's workshop.
  [11, 12].forEach(y => [2, 3, 4, 5].forEach(x => m.o('plot', x, y, { id: 'p' + x + '-' + y })));
  m.o('workbench', 9, 12); m.o('woodpile', 11, 16); m.o('chopblock', 12, 12);

  // Village: general store, errand board, ranger station, green.
  m.room(17, 2, 6, 5, 'plank', { s: [[2, 2]], w: [[2, 1]] });
  m.o('shopcounter', 18, 3); m.many('shelf', [[17, 2], [17, 5], [22, 2], [22, 3], [22, 4]]);
  m.o('board', 17, 8);
  m.room(24, 12, 6, 5, 'wood', { n: [[2, 2]], w: [[3, 1]] }, 'mid');
  m.o('workdesk', 24, 13, { job: 'warden' }); m.o('bookshelf', 29, 14); m.o('radio', 28, 12);
  m.o('campfire', 19, 23); m.o('bench', 18, 25); m.o('bench', 20, 21); m.o('picnic', 22, 23);
  m.o('statue', 17, 21);
  m.many('post', [[13, 8]], { id: 'post1' }); m.o('post', 16, 13, { id: 'post2' }); m.o('post', 14, 18, { id: 'post3' });
  m.o('post', 23, 18, { id: 'post4' }); m.o('post', 17, 20, { id: 'post5' });

  // Sawmill, orchard, mushroom grove, hot spring, lake and lookout.
  m.o('sawmill', 5, 22, { job: 'sawyer' }); m.o('woodpile', 8, 26); m.o('chopblock', 3, 26);
  m.many('bush', [[26, 22], [28, 22], [30, 22], [26, 25], [28, 25], [30, 25]]);
  m.o('shed', 32, 23, { job: 'grower' }); m.o('cart', 22, 20);
  m.many('shroom', [[2, 16], [5, 17], [7, 15], [3, 18]]);
  m.o('hotspring', 30, 13); m.many('rock', [[29, 13], [33, 12], [33, 15], [24, 7]]);
  m.o('telescope', 34, 17);
  m.many('lakeshore', [[24, 3], [24, 5], [27, 7]]);

  m.many('wildflower', [[13, 14], [21, 14], [12, 25], [34, 21]]);
  const keep = planAreas(npcs).concat([[3, 7, 3, 2], [9, 7, 3, 2]]);
  m.scatter(['pine'], 0, 0, 36, 1, 16, 7, keep);
  m.scatter(['pine'], 0, 0, 1, 28, 14, 13, keep);
  m.scatter(['pine'], 35, 9, 1, 19, 10, 19, keep);
  m.scatter(['pine'], 0, 27, 36, 1, 18, 23, keep);
  m.scatter(['pine', 'pine', 'rock'], 1, 14, 13, 5, 10, 29, keep);
  m.scatter(['pine', 'pine', 'rock'], 16, 10, 8, 8, 9, 31, keep);
  m.scatter(['pine'], 11, 20, 4, 7, 7, 37, keep);
  m.scatter(['pine', 'pine', 'rock'], 24, 10, 11, 2, 7, 41, keep);
  m.scatter(['flowers'], 0, 7, 36, 21, 30, 43, keep);

  return {
    id: 'pine',
    name: 'Pine Hollow',
    chapter: 'The Lantern Festival',
    tagline: 'Chop wood, grow a garden, forage the grove and light up a whole mountain village.',
    level: 'Hard',
    money: 40,
    par: 12,
    w: MAP_W, h: MAP_H,
    music: 2,
    palette: { ground: '#6faf6a', ground2: '#68a764', sky: '#dbe7f5', wall: '#c98d5a', wallSide: '#a66d3f', roof: '#6d4a32' },
    floors: m.floors, walls: m.walls, objects: m.objects,
    home: { x: 4, y: 5 },
    house: { x: 1, y: 1, w: 12, h: 6 },
    off: ['eatmeal', 'dish'],
    npcs,
    acts: ['A cold cabin', 'Roots in the Hollow', 'The Lantern Festival'],
    intro: [
      ['sol', 'So you took the old cabin, {name}. It hasn’t been warm in years.'],
      ['me', 'Then that’s job one.'],
      ['sol', 'Good. The whole village turns out for the Lantern Festival. We haven’t held one since the old carver stopped. The Hollow is wide, so watch your little map.']
    ],
    steps: [
      { title: 'Warm the cabin', act: 0, objectives: [{ type: 'do', action: 'warm', n: 1, label: 'Chop wood and light the fireplace' }], reward: { money: 10 },
        intro: [['sol', 'There’s a chopping block east of your garden. Bring wood to the fireplace.']] },
      { title: 'Meet the ranger', act: 0, objectives: [{ type: 'talk', npc: 'sol', label: 'Talk to Ranger Sol', lines: [['sol', 'Plant something. Sell spare wood at the trading cart. And say hello to Fenwick, gently.'], ['me', 'Gently. Right.']] }], reward: { money: 10 } },
      { title: 'Green thumbs', act: 0, objectives: [
        { type: 'do', action: 'plant', n: 4, label: 'Plant 4 garden plots' },
        { type: 'do', action: 'water', n: 4, label: 'Water them' }
      ], reward: { money: 10 }, intro: [['ivy', 'Soil’s good here. Seeds cost a little, water makes them grow twice as keen. Rain does the watering for you.']] },
      { title: 'Forager', act: 0, objectives: [
        { type: 'have', item: 'berries', n: 6, label: 'Pick 6 berries in the orchard' },
        { type: 'talk', npc: 'hazel', label: 'Visit Hazel’s general store', lines: [['hazel', 'Berries! I buy those. I sell baskets, lamps, easels and one bicycle at a time.']] }
      ], reward: { money: 15 }, intro: [['ivy', 'The orchard’s down the south-east trail. Every bush gives once a day.']] },
      { title: 'Honest work', act: 0, objectives: [
        { type: 'job', label: 'Get hired: sawmill, ranger station or orchard' },
        { type: 'do', action: 'workshift', n: 1, label: 'Work a shift' }
      ], reward: { money: 20 }, intro: [['birch', 'Need coin? I need stackers. Sol needs volunteers. The orchard needs pickers.']] },
      { title: 'Harvest time', act: 1, objectives: [{ type: 'have', item: 'veg', n: 4, label: 'Harvest 4 veggies' }], reward: { money: 15 },
        intro: [['ivy', 'Give it some hours. Sleep, explore, come back when the leaves are big.']] },
      { title: 'Soup for Fenwick', act: 1, objectives: [
        { type: 'talk', npc: 'fenwick', label: 'Bring Fenwick some veggie soup', take: { soup: 1 }, lines: [['fenwick', 'Soup? For me? …Hm. Needs salt. Sit down.'], ['fenwick', 'Fine. I’ll teach you lanterns. Two pieces of wood each, at the workbench.']] }
      ], reward: { money: 20 }, intro: [['ivy', 'Fenwick used to carve every festival lantern. Start with soup: two veggies on the stove.']] },
      { title: 'Somewhere to come home to', act: 1, objectives: [{ type: 'comfort', v: 7, label: 'Furnish your cabin to comfort 7' }], reward: { money: 25 },
        intro: [['hazel', 'That new room of yours is echoing. Come and see what I can haul up the mountain.']] },
      { title: 'Move up in the world', act: 1, objectives: [{ type: 'rank', v: 2, label: 'Get promoted at work' }], reward: { money: 30 },
        intro: [['sol', 'Folk here trust people who stick at things. Keep your shifts and practise your job’s skill.']] },
      { title: 'Lantern workshop', act: 1, objectives: [{ type: 'have', item: 'lantern', n: 5, label: 'Carve 5 lanterns' }], reward: { money: 25 },
        intro: [['fenwick', 'Ten bits of wood, five lanterns. Don’t rush the corners.']] },
      { title: 'Hang them high', act: 2, objectives: [{ type: 'do', action: 'hang', n: 5, label: 'Hang lanterns on the 5 posts' }], reward: { money: 25 },
        intro: [['sol', 'Five posts along the trails. Light the way from your door to the green.']] },
      { title: 'Friends of the Hollow', act: 2, objectives: [
        { type: 'friend', npc: 'sol', v: 40, label: 'Befriend Ranger Sol' },
        { type: 'friend', npc: 'ivy', v: 40, label: 'Befriend Ivy' },
        { type: 'errands', v: 2, label: 'Finish 2 errands from the board' }
      ], reward: { money: 25 }, intro: [['fenwick', 'Lanterns are no good without people under them.']] },
      { title: 'Steam and starlight', act: 2, objectives: [
        { type: 'do', action: 'soak', n: 1, label: 'Soak in the hot spring' },
        { type: 'friend', npc: 'wren', v: 30, label: 'Get to know Wren' }
      ], reward: { money: 20 }, intro: [['birch', 'You look done in. Hot spring, north-east. Wren watches the sky from near there.']] },
      { title: 'Feed the village', act: 2, objectives: [
        { type: 'have', item: 'soup', n: 3, label: 'Make 3 pots of soup' },
        { type: 'have', item: 'mushroom', n: 6, label: 'Gather 6 mushrooms' }
      ], reward: { money: 30 }, intro: [['ivy', 'A festival runs on soup. Mushrooms grow in the grove, west of the trail.']] },
      { title: 'The Lantern Festival', act: 2, party: true, evening: true, objectives: [{ type: 'do', action: 'party', n: 1, at: 'campfire', label: 'Open the festival at the campfire' }],
        intro: [['sol', 'Everyone’s gathering on the green. Light the campfire when you’re ready.']] }
    ],
    outro: [
      ['fenwick', 'Haven’t seen it this bright in years. Corners are still rushed.'],
      ['wren', 'You can see it from the stars. Probably.'],
      ['ivy', 'That’s the nicest thing they’ve said all decade. Welcome home, {name}.']
    ]
  };
}

export const MAPS = [buildMaple(), buildHarbor(), buildPine()];
export const MAP_BY_ID = Object.fromEntries(MAPS.map(m => [m.id, m]));
