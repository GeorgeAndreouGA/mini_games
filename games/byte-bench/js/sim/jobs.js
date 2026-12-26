// Customers. Story missions are written by hand; everyday jobs are generated
// for the player's level. A job offer is plain data; the machine is only built
// when the offer is accepted.

import { part } from './catalog.js';
import { buildPC, createPC, makeItem, DRIVE_SLOTS } from './pc.js';
import { benchmark } from './checks.js';
import { pick, int } from './rng.js';

/* ── customers ────────────────────────────────────────────────────────── */
export const PEOPLE = {
  gus: { name: 'Gus Harlow', role: 'Retired, still nosy', hue: 32 },
  okafor: { name: 'Adaeze Okafor', role: 'Next door', hue: 330 },
  ravi: { name: 'Ravi Menon', role: 'Freelance designer', hue: 190 },
  jules: { name: 'Jules Kovac', role: 'Student', hue: 265 },
  dana: { name: 'Dana Whitlock', role: 'Runs the bakery', hue: 12 },
  kiki: { name: 'Kiki Sunbeam', role: 'Streams on weeknights', hue: 300 },
  hal: { name: 'Hal Brenner', role: 'Retired ferry pilot', hue: 210 },
  hartley: { name: 'Rosa Hartley', role: 'Head of Harbour Primary', hue: 140 },
  tito: { name: 'Tito Alvarez', role: 'Coach, Harbour Hawks esports', hue: 0 },
  kwan: { name: 'Dr. Ilse Kwan', role: 'Marine researcher', hue: 175 },
  aldous: { name: 'Aldous Penn', role: 'Antiques and curiosities', hue: 45 },
  mayor: { name: 'Mayor Beatrix Loom', role: 'Harbour Town Hall', hue: 225 }
};

const office = (over) => ({ case: 'case-office', board: 'mb-h5', cpu: 'cpu-c3-500', cooler: 'cool-stock', ram: ['ram-8'], psu: 'psu-300', ssd: ['ssd-256'], fans: ['fan-120', 'fan-120'], ...over });
const home = (over) => ({ case: 'case-mesh', board: 'mb-b5', cpu: 'cpu-c5-560', cooler: 'cool-tower', ram: ['ram-8', 'ram-8'], psu: 'psu-500', ssd: ['ssd-1t'], gpu: 'gpu-k4', fans: ['fan-120', 'fan-120', 'fan-120'], ...over });
const mid = (over) => ({ case: 'case-mesh', board: 'mb-b5n', cpu: 'cpu-n5-500', cooler: 'cool-tower', ram: ['ram5-16', 'ram5-16'], psu: 'psu-650', m2: ['m2-1t'], gpu: 'gpu-550', fans: ['fan-120', 'fan-120', 'fan-120', 'fan-120'], ...over });
const high = (over) => ({ case: 'case-glass', board: 'mb-x5', cpu: 'cpu-n7-580', cooler: 'cool-aio240', ram: ['ram5-16rgb', 'ram5-16rgb'], psu: 'psu-850', m2: ['m2-1t'], gpu: 'gpu-750', fans: ['fan-rgb', 'fan-rgb', 'fan-rgb', 'fan-rgb'], ...over });

/* ── story missions ───────────────────────────────────────────────────── */
export const STORY = [
  {
    id: 's1', who: 'okafor', lvl: 1, needs: [], pay: 60, xp: 60, days: 3,
    subject: 'Cruises I did not book',
    body: ['Good morning! Gus said you have taken over the bench, welcome.', 'My computer keeps telling me I have won a cruise. I have not. Please make it stop.'],
    tip: 'Accept the job, open it on the bench and press Power. When the desktop loads, run Sweep.',
    recipe: office({ dust: 20 }), virus: 2,
    objectives: [{ type: 'novirus' }, { type: 'boots' }]
  },
  {
    id: 's2', who: 'ravi', lvl: 1, needs: ['s1'], pay: 55, xp: 60, days: 3,
    subject: 'My tower sounds like a hair dryer',
    body: ['I think there is a small animal living in there. The fans never stop.', 'Could you clean it out and sort the spaghetti while you are at it?'],
    tip: 'Open the side panel, pick up the air duster and sweep it over the dust. Then press Tidy cables.',
    recipe: home({ gpu: 'gpu-210', tidy: false, dust: 85 }),
    objectives: [{ type: 'clean', max: 5 }, { type: 'tidy' }, { type: 'boots' }]
  },
  {
    id: 's3', who: 'jules', lvl: 1, needs: ['s2'], pay: 78, xp: 80, days: 4,
    subject: 'Forty tabs and crying',
    body: ['Exam week. My laptop died and I am on my old tower with 8 GIGS of memory.', 'Can you get me to 16? Cheap, please. I eat noodles.'],
    tip: 'Order one more 8GB DDR4 stick from the shop. Dual channel means using slots A2 and B2.',
    recipe: home({ ram: ['ram-8'], gpu: undefined, psu: 'psu-300', ssd: ['ssd-256'] }),
    objectives: [{ type: 'ram', gb: 16 }, { type: 'dual' }, { type: 'stable' }]
  },
  {
    id: 's4', who: 'gus', lvl: 2, needs: ['s3'], pay: 90, xp: 150, days: 6, kind: 'build',
    subject: 'Build the shop its own PC',
    body: ['Kid, the till computer is a fossil. I have left a box of parts on your shelf.', 'Put it together properly: case first, board, processor, paste, cooler, memory, drive, power, fans, cables. Then install BenchOS.', 'Take your time. Nobody is billing you by the hour except me.'],
    tip: 'Open the job, place the case on the bench, then work down the build list on the right.',
    gives: ['case-mesh', 'mb-b5', 'cpu-c5-560', 'cool-stock', 'ram-8', 'ram-8', 'ssd-256', 'psu-500', 'fan-120', 'fan-120', 'fan-120', 'paste-std'],
    objectives: [{ type: 'boots' }, { type: 'stable' }, { type: 'dual' }],
    bonus: [{ type: 'tidy' }]
  },
  {
    id: 's5', who: 'dana', lvl: 2, needs: ['s4'], pay: 85, xp: 100, days: 3,
    subject: 'The till will not turn on',
    body: ['The ovens work, the till does not. I pressed the button eleven times.', 'There was a little pop yesterday. Does that matter?'],
    tip: 'Nothing at all on the power button usually means the power supply.',
    recipe: office({ ssd: undefined, hdd: ['hdd-1'], dust: 30 }), faults: [['psu', 'dead']],
    objectives: [{ type: 'boots' }, { type: 'stable' }, { type: 'nofaults' }]
  },
  {
    id: 's7', who: 'hal', lvl: 2, needs: ['s3'], pay: 90, xp: 90, days: 4,
    subject: 'Getting the computer on the wireless',
    body: ['Dear shop. My grandson moved to Norway. I wish to email him from the back bedroom, where there is no cable.', 'Also it has started showing me advertisements for hair.'],
    recipe: office({ ram: ['ram-8'] }), virus: 1,
    objectives: [{ type: 'wifi' }, { type: 'novirus' }, { type: 'boots' }]
  },
  {
    id: 's6', who: 'kiki', lvl: 3, needs: ['s5'], pay: 290, xp: 160, days: 4,
    subject: 'My stream is a slideshow',
    body: ['CHAT CAN SEE EVERY FRAME INDIVIDUALLY.', 'I need Framestorm to say 7,500 or more. Money is not no object but it is a small object.'],
    tip: 'A bigger graphics card does most of the work in Framestorm. Check it has the power plugs it needs.',
    recipe: home({ gpu: 'gpu-210', dust: 30 }),
    objectives: [{ type: 'bench', score: 7500 }, { type: 'stable' }]
  },
  {
    id: 's11', who: 'aldous', lvl: 3, needs: ['s7'], pay: 75, xp: 110, days: 4,
    subject: 'It believes the year is 2003',
    body: ['My cataloguing machine greets me each morning from the past. Charming, but the receipts disagree.', 'It may also have caught something from a website about porcelain.'],
    tip: 'A flat coin cell on the motherboard loses the clock. Swap it, then set the clock in BIOS.',
    recipe: office({ hdd: ['hdd-1'], ssd: undefined, dust: 55 }), virus: 1, battery: 'flat',
    objectives: [{ type: 'clock' }, { type: 'novirus' }, { type: 'clean', max: 10 }]
  },
  {
    id: 's8', who: 'hartley', lvl: 4, needs: ['s5'], pay: 100, xp: 130, days: 4,
    subject: 'Blue screens in the library',
    body: ['The library computer turns blue and apologises to the children several times a day.', 'It must keep its 16GB. The accounts were very clear.'],
    tip: 'Run MemCheck to find which stick is bad.',
    recipe: home({ gpu: undefined }), faults: [['ram4', 'flaky']],
    objectives: [{ type: 'nofaults' }, { type: 'stable' }, { type: 'ram', gb: 16 }]
  },
  {
    id: 's9', who: 'tito', lvl: 4, needs: ['s6'], pay: 110, xp: 150, days: 3,
    subject: 'Practice rig keeps cooking itself',
    body: ['Twenty minutes into a match, black screen. The lads blame me. I blame heat.', 'Keep it under 80 degrees flat out and clean the thing.'],
    tip: 'Watch HeatMap. Old dry paste and a dead fan both show up as heat.',
    recipe: mid({ cooler: 'cool-stock', dust: 60 }), faults: [['fanF2', 'dead']], driedPaste: true,
    objectives: [{ type: 'temps', max: 80 }, { type: 'nofaults' }, { type: 'clean', max: 10 }, { type: 'stable' }]
  },
  {
    id: 's10', who: 'kwan', lvl: 5, needs: ['s8'], pay: 130, xp: 180, days: 3,
    subject: 'Three years of tide data',
    body: ['The drive has begun to click. Everything I know about barnacles is on it, and nowhere else.', 'Please move it all to something that does not click.'],
    tip: 'Fit a new SSD, run Mirror to copy the old drive across, then take the old drive out.',
    recipe: home({ ssd: undefined, hdd: ['hdd-1'], gpu: undefined }), faults: [['hdd1', 'failing']],
    objectives: [{ type: 'data' }, { type: 'nofaults' }, { type: 'stable' }]
  },
  {
    id: 's12', who: 'kiki', lvl: 5, needs: ['s6', 's9'], pay: 1550, deposit: 1150, xp: 300, days: 8, kind: 'build',
    subject: 'Build me the dream machine',
    body: ['The subs have spoken and the subs have PAID. New PC. From nothing.', 'Framestorm 13,000, a terabyte of fast storage, and at least three things that light up. Deposit attached!'],
    tip: 'Order every part: case, board, processor, cooler, paste, memory, drive, graphics card, power supply and fans.',
    objectives: [{ type: 'bench', score: 13000 }, { type: 'storage', gb: 1000, ssd: true }, { type: 'ram', gb: 16 }, { type: 'rgbparts', n: 3 }, { type: 'stable' }],
    bonus: [{ type: 'tidy' }, { type: 'dual' }]
  },
  {
    id: 's13', who: 'kiki', lvl: 6, needs: ['s12'], pay: 150, xp: 160, days: 4,
    subject: 'Purple arc',
    body: ['We are entering our purple era. Everything that glows, glows purple. At least four glowing things.'],
    tip: 'Fit RGB parts, then pick the colour in Glow.',
    recipe: mid({ case: 'case-glass', gpu: 'gpu-750' }),
    objectives: [{ type: 'rgb', color: '#8b5cf6', name: 'purple' }, { type: 'rgbparts', n: 4 }, { type: 'tidy' }]
  },
  {
    id: 's14', who: 'tito', lvl: 7, needs: ['s9'], pay: 130, xp: 200, days: 3,
    subject: 'Free frames please',
    body: ['No budget. Heard the chip in this thing can go faster if you ask nicely.', 'Get it to 4.5GHz and do not let it fall over mid-match.'],
    tip: 'Open TuneUp, raise the clock, add a little voltage if the stress test crashes.',
    recipe: mid({ gpu: 'gpu-k6' }),
    objectives: [{ type: 'oc', clock: 4.5 }, { type: 'temps', max: 90 }]
  },
  {
    id: 's15', who: 'jules', lvl: 8, needs: ['s10'], pay: 1980, deposit: 1500, xp: 350, days: 8, kind: 'build',
    subject: 'I have a job and a very small desk',
    body: ['They hired me! My desk is the size of a cereal box.', 'Build it in the Shoebox ITX case. Framestorm 15,000, and it must not melt.'],
    objectives: [{ type: 'case', id: 'case-cube' }, { type: 'bench', score: 15000 }, { type: 'temps', max: 85 }, { type: 'stable' }],
    bonus: [{ type: 'tidy' }, { type: 'storage', gb: 1000, ssd: true }]
  },
  {
    id: 's16', who: 'tito', lvl: 9, needs: ['s14'], pay: 1150, deposit: 700, xp: 350, days: 4,
    subject: 'Regional final on Saturday',
    body: ['We made the final. The captain\'s PC did not get the memo.', 'Framestorm 21,500, stable, under 82 degrees. Four days. No pressure. All the pressure.'],
    recipe: high({ rgb: '#ff3b6b' }),
    objectives: [{ type: 'bench', score: 21500 }, { type: 'temps', max: 82 }, { type: 'stable' }],
    bonus: [{ type: 'tidy' }]
  },
  {
    id: 's17', who: 'kwan', lvl: 10, needs: ['s10', 's14'], pay: 480, xp: 350, days: 6,
    subject: 'Silent and cold',
    body: ['My models run all night and the fans keep the seals awake. I am told water is the answer.', 'A proper loop, please. Cyan, because of the sea.'],
    tip: 'Out with the old cooler. CPU block, radiator, pump, tubing, then fill it.',
    recipe: high({ case: 'case-tower', cpu: 'cpu-n9-590', cooler: 'cool-aio360', ram: ['ram5-32rgb', 'ram5-32rgb'] }),
    objectives: [{ type: 'loop' }, { type: 'coolant', color: 'cyan', name: 'Glacier cyan' }, { type: 'temps', max: 75 }, { type: 'stable' }]
  },
  {
    id: 's18', who: 'mayor', lvl: 11, needs: ['s15', 's16', 's17'], pay: 4600, deposit: 3300, xp: 600, days: 12, kind: 'build',
    subject: 'The Harbour Tech Expo centrepiece',
    body: ['The town wants one machine on a plinth, and several people have given me your name.', 'A water loop, rainbow light, Framestorm 28,000, two terabytes of fast storage, and not a cable out of place. Do us proud.'],
    objectives: [{ type: 'loop' }, { type: 'bench', score: 28000 }, { type: 'rgb', color: 'rainbow', name: 'rainbow' }, { type: 'rgbparts', n: 5 }, { type: 'storage', gb: 2000, ssd: true }, { type: 'temps', max: 78 }, { type: 'tidy' }, { type: 'stable' }]
  }
];
export const storyById = (id) => STORY.find((s) => s.id === id);

/* ── everyday jobs ────────────────────────────────────────────────────── */
const NAMES = ['Priya Nair', 'Tom Vella', 'Marta Ruiz', 'Ken Adachi', 'Bo Lindqvist', 'Sam Oyelaran', 'Ines Duarte', 'Nikos Pavlou', 'Fay Romero', 'Ollie Grant', 'Zed Hamid', 'Lena Vogt', 'Carl Mbeki', 'Yuki Tanabe', 'Gwen Price', 'Pavel Orlov', 'Mina Sato', 'Rui Costa'];
const ROLES = ['Walk-in', 'Teacher', 'Night nurse', 'Accountant', 'Dad of three', 'Choir director', 'Florist', 'Dog groomer', 'Architect', 'Beekeeper', 'Taxi driver', 'Chess club'];

// Which machines walk through the door at each level.
function machine(r, level) {
  const pool = [() => office(), () => office({ ssd: undefined, hdd: ['hdd-1'] })];
  if (level >= 2) pool.push(() => home(), () => home({ gpu: 'gpu-210' }), () => ({ case: 'case-mini', board: 'mb-a3', cpu: 'cpu-n3-300', cooler: 'cool-stock', ram: ['ram-8'], psu: 'psu-500', ssd: ['ssd-256'], gpu: 'gpu-210', fans: ['fan-120', 'fan-120'] }));
  if (level >= 4) pool.push(() => mid(), () => mid({ gpu: 'gpu-k6', board: 'mb-b7m', cpu: 'cpu-c5-700' }));
  if (level >= 7) pool.push(() => high(), () => high({ board: 'mb-z7', cpu: 'cpu-c7-760', gpu: 'gpu-k7' }));
  if (level >= 10) pool.push(() => high({ case: 'case-tower', cpu: 'cpu-n9-590', cooler: 'cool-aio360', gpu: 'gpu-870', psu: 'psu-1000', ram: ['ram5-32rgb', 'ram5-32rgb'], m2: ['m2-2t'] }));
  // newer machines turn up more often as you grow
  const i = Math.max(int(r, 0, pool.length - 1), int(r, 0, pool.length - 1));
  const m = pool[i]();
  m.dust = int(r, 5, 35);
  return m;
}

const rgbNames = [['#31d7ff', 'cyan'], ['#8b5cf6', 'purple'], ['#ff3b6b', 'red'], ['#35e07a', 'green'], ['#ffb02e', 'amber'], ['#ff6ad5', 'pink']];
const unlocked = (ids, level) => ids.filter((id) => part(id).lvl <= level);
const gpuLadder = ['gpu-210', 'gpu-k4', 'gpu-550', 'gpu-k6', 'gpu-750', 'gpu-k7', 'gpu-870', 'gpu-k9'];
const psuFor = (watts, conn, level, form = 'ATX') => unlocked(['psu-300', 'psu-500', 'psu-650', 'psu-850', 'psu-1000', 'psu-sfx600', 'psu-sfx850'], level)
  .map(part).find((p) => p.form === form && p.watts >= watts * 1.2 && p.conn >= conn);

const T = {
  virus: {
    lvl: 1, weight: 3,
    make(r) {
      return { subject: pick(r, ['It talks to me now', 'Pop-ups, so many pop-ups', 'My homepage is a casino', 'Something is very wrong']), body: [pick(r, ['My nephew installed a "free" game and now the screen is mostly adverts.', 'It is slow and it keeps asking me to renew a product I have never heard of.', 'A window says my computer has 4,000 problems. I only have three.'])], virus: int(r, 1, 3), labour: int(r, 45, 65), parts: 0, objectives: [{ type: 'novirus' }, { type: 'boots' }], xp: 40 };
    }
  },
  clean: {
    lvl: 1, weight: 2,
    make(r, m) {
      m.dust = int(r, 60, 95); m.tidy = false;
      return { subject: pick(r, ['Spring cleaning', 'I can see the dust from here', 'Cat lives near the computer']), body: ['It is wheezing. Please give it a proper clean and tidy the cables.'], labour: int(r, 40, 60), parts: 0, objectives: [{ type: 'clean', max: 5 }, { type: 'tidy' }, { type: 'boots' }], xp: 40 };
    }
  },
  ramUp: {
    lvl: 2, weight: 2,
    make(r, m) {
      const ddr5 = part(m.board).ramType === 'DDR5';
      const stick = ddr5 ? 'ram5-16' : 'ram-8';
      m.ram = [ddr5 ? 'ram5-8' : 'ram-4'];
      const want = ddr5 ? 32 : 16;
      return { subject: 'More memory, please', body: [`It grinds to a halt when I open two things. I was told to ask for ${want}GB, in pairs.`], labour: 40, parts: part(stick).price * 2, objectives: [{ type: 'ram', gb: want }, { type: 'dual' }, { type: 'stable' }], xp: 60 };
    }
  },
  storage: {
    lvl: 2, weight: 2,
    make(r, m) {
      const have = (m.ssd || []).concat(m.m2 || []).reduce((n, id) => n + part(id).gb, 0);
      const want = have + 1000;
      return { subject: 'Out of space', body: [`Holiday videos have eaten the drive. I need at least ${want >= 2000 ? '2TB' : '1TB'} of solid-state storage in there.`], labour: 35, parts: part('ssd-1t').price, objectives: [{ type: 'storage', gb: want >= 2000 ? 2000 : 1000, ssd: true }, { type: 'boots' }], xp: 60 };
    }
  },
  wifi: {
    lvl: 2, weight: 1,
    make(r, m) {
      if (part(m.board).wifi || !part(m.board).pcie1) return null;
      return { subject: 'No cable in the bedroom', body: ['We moved the computer and now there is no internet. Can it do wireless?'], labour: 35, parts: 28, objectives: [{ type: 'wifi' }, { type: 'boots' }], xp: 45 };
    }
  },
  deadPsu: {
    lvl: 3, weight: 2,
    make(r, m) {
      return { subject: pick(r, ['Completely dead', 'Smelled something, now nothing', 'Will not wake up']), body: [pick(r, ['No lights. No noise. Nothing.', 'There was a smell like a hot iron, then silence.'])], faults: [['psu', 'dead']], labour: 55, parts: part(m.psu).price, objectives: [{ type: 'boots' }, { type: 'stable' }, { type: 'nofaults' }], xp: 70 };
    }
  },
  gpuUp: {
    lvl: 3, weight: 3,
    make(r, m, level) {
      const now = m.gpu ? gpuLadder.indexOf(m.gpu) : -1;
      const options = unlocked(gpuLadder.slice(now + 1, now + 4), level).filter((id) => part(id).length <= part(m.case).maxGpu);
      if (!options.length) return null;
      const next = pick(r, options);
      const trial = { ...m, gpu: next };
      let parts = part(next).price;
      const need = buildPC({ ...trial, psu: 'psu-1000', case: m.case === 'case-office' ? 'case-mesh' : m.case });
      const watts = need.slots.psu ? benchmarkWatts(need) : 0;
      const current = part(m.psu);
      if (current.watts < watts * 1.2 || current.conn < part(next).conn) {
        const better = psuFor(watts, part(next).conn, level);
        if (!better) return null;
        trial.psu = better.id; parts += better.price;
      }
      const result = benchmark(buildPC(trial));
      if (!result.ok) return null;
      const score = Math.floor(result.score * 0.96 / 100) * 100;
      if (benchmark(buildPC(m)).score >= score) return null;
      return { subject: pick(r, ['Games are choppy', 'I want to play the new one', 'Frames. More of them']), body: [`I want Framestorm to hit ${score.toLocaleString('en-US')}. Upgrade whatever you need to.`], labour: 70, parts, objectives: [{ type: 'bench', score }, { type: 'stable' }], xp: 100 };
    }
  },
  overheat: {
    lvl: 4, weight: 2,
    make(r, m) {
      m.dust = int(r, 40, 75);
      const faults = r() < 0.6 ? [['fanF1', 'dead']] : [];
      return { subject: 'Shuts down when busy', body: ['Fine for ten minutes, then it turns itself off. The top of the case is warm enough to dry socks.'], faults, driedPaste: true, labour: 70, parts: faults.length * 8 + 8, objectives: [{ type: 'temps', max: 82 }, { type: 'stable' }, { type: 'clean', max: 10 }, { type: 'nofaults' }], xp: 90 };
    }
  },
  ramFault: {
    lvl: 4, weight: 2,
    make(r, m) {
      const i = int(r, 0, m.ram.length - 1);
      const slot = ['ram2', 'ram4'][i];
      const flaky = r() < 0.65;
      return { subject: flaky ? 'Random blue screens' : 'Beeps at me and stops', body: [flaky ? 'It crashes whenever it feels like it, usually right before I save.' : 'It makes three beeps and sits there being black.'], faults: [[slot, flaky ? 'flaky' : 'dead']], labour: 60, parts: part(m.ram[i]).price, objectives: [{ type: 'nofaults' }, { type: 'stable' }, { type: 'ram', gb: m.ram.reduce((n, id) => n + part(id).gb, 0) }], xp: 85 };
    }
  },
  deadGpu: {
    lvl: 4, weight: 2,
    make(r, m) {
      if (!m.gpu) return null;
      const dead = r() < 0.5;
      const score = Math.floor(benchmark(buildPC(m)).score * 0.95 / 100) * 100;
      return { subject: dead ? 'Screen stays black' : 'Confetti on my screen', body: [dead ? 'The fans spin but the monitor says there is no signal.' : 'Little coloured squares everywhere and then it freezes.'], faults: [['gpu', dead ? 'dead' : 'artifact']], labour: 65, parts: part(m.gpu).price, objectives: [{ type: 'nofaults' }, { type: 'stable' }, { type: 'bench', score }], xp: 90 };
    }
  },
  clone: {
    lvl: 5, weight: 2,
    make(r, m) {
      m.ssd = undefined; m.m2 = undefined; m.hdd = ['hdd-1'];
      if (!part(m.case).bays35) return null;
      return { subject: 'Clicking noise, precious files', body: ['The drive sounds like a tiny person knocking. Everything is on there. Move it to an SSD, please.'], faults: [['hdd1', 'failing']], labour: 80, parts: part('ssd-256').price, objectives: [{ type: 'data' }, { type: 'nofaults' }, { type: 'stable' }], xp: 110 };
    }
  },
  cmos: {
    lvl: 4, weight: 1,
    make(r) {
      return { subject: 'Wrong time, every time', body: ['Every morning it asks me what year it is. I would like it to know.'], battery: 'flat', virus: r() < 0.4 ? 1 : 0, labour: 45, parts: 4, objectives: [{ type: 'clock' }, { type: 'novirus' }, { type: 'nofaults' }], xp: 60 };
    }
  },
  weakPsu: {
    lvl: 6, weight: 1,
    make(r, m) {
      return { subject: 'Dies only during games', body: ['Desktop is fine. Start a game and the whole thing drops dead, then comes back like nothing happened.'], faults: [['psu', 'weak']], labour: 85, parts: part(m.psu).price, objectives: [{ type: 'stable' }, { type: 'nofaults' }], xp: 110 };
    }
  },
  coolerUp: {
    lvl: 6, weight: 1,
    make(r, m) {
      if (m.cooler !== 'cool-stock' && m.cooler !== 'cool-tower') return null;
      if (part(m.case).maxCooler < 1.65) return null;
      m.cooler = 'cool-stock';
      return { subject: 'Cooler, literally', body: ['I render videos overnight. Get the processor under 62 degrees flat out.'], labour: 60, parts: part('cool-twin').price + 8, objectives: [{ type: 'temps', max: 62, cpuOnly: true }, { type: 'stable' }], xp: 95 };
    }
  },
  rgb: {
    lvl: 6, weight: 1,
    make(r, m) {
      if (m.case === 'case-office') return null;
      const [color, name] = pick(r, rgbNames);
      const n = 3;
      return { subject: `Make it glow ${name}`, body: [`My setup is all ${name}. The computer is the only boring thing left. Three glowing parts at least.`], labour: 55, parts: 48, objectives: [{ type: 'rgb', color, name }, { type: 'rgbparts', n }, { type: 'boots' }], xp: 80 };
    }
  },
  overclock: {
    lvl: 7, weight: 1,
    make(r, m) {
      const c = part(m.cpu);
      if (!c.oc) return null;
      const clock = Math.round((c.clock + 0.3) * 10) / 10;
      return { subject: 'Push it a little', body: [`I want the processor at ${clock.toFixed(1)}GHz and I want it to stay up.`], labour: 90, parts: 0, objectives: [{ type: 'oc', clock }, { type: 'temps', max: 92 }], xp: 100 };
    }
  },
  build: {
    lvl: 5, weight: 2,
    make(r, m, level) {
      const tier = level >= 9 ? { gpu: 'gpu-870', base: high({ cpu: 'cpu-n9-590', cooler: 'cool-aio360', psu: 'psu-1000', case: 'case-glass' }) }
        : level >= 7 ? { gpu: 'gpu-k7', base: high({}) }
          : { gpu: 'gpu-750', base: mid({ gpu: 'gpu-750', fans: ['fan-120', 'fan-120', 'fan-120'] }) };
      const base = { ...tier.base, gpu: tier.gpu };
      const result = benchmark(buildPC(base));
      const score = Math.floor(result.score * 0.9 / 500) * 500;
      const parts = recipeCost(base) + 8;
      return { kind: 'build', subject: pick(r, ['A new PC from scratch', 'Build request', 'Starting fresh']), body: [`I need a whole new machine: Framestorm ${score.toLocaleString('en-US')}, at least 16GB of memory and 1TB of solid-state storage. Half up front, the rest on delivery.`], labour: Math.round(parts * 0.16) + 80, parts, deposit: true, days: 8, objectives: [{ type: 'bench', score }, { type: 'ram', gb: 16 }, { type: 'storage', gb: 1000, ssd: true }, { type: 'stable' }], bonus: [{ type: 'tidy' }, { type: 'dual' }], xp: 220 };
    }
  },
  loop: {
    lvl: 10, weight: 1,
    make(r) {
      const m = high({ case: 'case-tower', cooler: 'cool-aio360' });
      const color = pick(r, [['cyan', 'Glacier cyan'], ['crimson', 'Crimson'], ['violet', 'Violet'], ['lime', 'Lime']]);
      return { replace: m, subject: 'I want tubes', body: [`Custom loop, ${color[1].toLowerCase()} coolant, the works.`], labour: 160, parts: 290, objectives: [{ type: 'loop' }, { type: 'coolant', color: color[0], name: color[1] }, { type: 'stable' }], xp: 200 };
    }
  }
};
export const JOB_TYPES = Object.keys(T);
export const jobTypeLevel = (t) => T[t].lvl;

function benchmarkWatts(pc) {
  const g = pc.slots.gpu ? part(pc.slots.gpu.id).power : 0;
  return 35 + part(pc.slots.cpu.id).tdp + g + 60;
}
export const recipeCost = (m) => [m.case, m.board, m.cpu, m.cooler, m.psu, m.gpu, m.card, ...(m.ram || []), ...(m.m2 || []), ...(m.ssd || []), ...(m.hdd || []), ...(m.fans || [])]
  .filter(Boolean).reduce((n, id) => n + part(id).price, 0);

/** One random offer of the given type, or null if it does not suit this machine. */
export function generate(r, type, level, serial) {
  const t = T[type];
  if (!t || level < t.lvl) return null;
  const m = machine(r, level);
  const made = t.make(r, m, level);
  if (!made) return null;
  const name = pick(r, NAMES);
  const recipe = made.kind === 'build' ? undefined : (made.replace || m);
  const pay = Math.round((made.parts * 1.12 + made.labour) / 5) * 5;
  return {
    id: 'r' + serial, type, kind: made.kind || 'repair',
    from: { name, role: pick(r, ROLES), hue: int(r, 0, 359) },
    subject: made.subject, body: made.body,
    recipe, faults: made.faults || [], virus: made.virus || 0, battery: made.battery, driedPaste: made.driedPaste,
    objectives: made.objectives, bonus: made.bonus || [],
    pay, deposit: made.deposit ? Math.round(pay * 0.6 / 5) * 5 : 0, xp: made.xp, days: made.days || int(r, 3, 5)
  };
}

export function storyOffer(s) {
  return {
    id: s.id, story: s.id, type: 'story', kind: s.kind || 'repair', from: PEOPLE[s.who], subject: s.subject, body: s.body, tip: s.tip,
    recipe: s.recipe, faults: s.faults || [], virus: s.virus || 0, battery: s.battery, driedPaste: s.driedPaste,
    objectives: s.objectives, bonus: s.bonus || [], pay: s.pay, deposit: s.deposit || 0, xp: s.xp, days: s.days, gives: s.gives
  };
}

/** The customer's computer as it arrives at the shop (null for a build job). */
export function machineFor(offer) {
  if (offer.kind === 'build' || !offer.recipe) return null;
  const pc = buildPC(offer.recipe);
  for (const id of Object.keys(pc.slots)) pc.slots[id].owned = 'customer';
  for (const [slot, fault] of offer.faults || []) if (pc.slots[slot]) pc.slots[slot].fault = fault;
  if (offer.virus) {
    const d = DRIVE_SLOTS.find((s) => pc.slots[s] && pc.slots[s].os);
    if (d) pc.slots[d].virus = offer.virus;
  }
  if (offer.battery === 'flat') { pc.slots.board.battery = 'flat'; pc.clockSet = false; }
  if (offer.driedPaste && pc.paste) pc.paste.dried = true;
  return pc;
}

export { createPC, makeItem };
