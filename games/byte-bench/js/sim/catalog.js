// Every part Byte Bench sells. All brands and models are made up.
// Pure data: no DOM, no three.js, so the rules can run under node.

export const CATEGORIES = [
  { id: 'case', name: 'Cases' },
  { id: 'board', name: 'Motherboards' },
  { id: 'cpu', name: 'Processors' },
  { id: 'cooler', name: 'CPU coolers' },
  { id: 'paste', name: 'Thermal paste' },
  { id: 'ram', name: 'Memory' },
  { id: 'gpu', name: 'Graphics cards' },
  { id: 'storage', name: 'Drives' },
  { id: 'psu', name: 'Power supplies' },
  { id: 'fan', name: 'Case fans' },
  { id: 'card', name: 'Add-in cards' },
  { id: 'loop', name: 'Water cooling' },
  { id: 'misc', name: 'Spares' }
];

const list = [];
const add = (p) => { list.push(p); return p; };

/* ── cases ─ dimensions are in decimetres: w front-to-back, h height, d width ── */
const caseBase = (o) => add({ cat: 'case', psuForm: 'ATX', panel: 'glass', ...o });
caseBase({ id: 'case-office', brand: 'Tinplate', name: 'Office Beige', price: 35, lvl: 1, forms: ['ITX', 'mATX'], w: 4.3, h: 4.3, d: 2.1, color: '#d9cfb4', panel: 'metal', maxGpu: 2.6, maxCooler: 1.5, rad: 0, fans: { F: 1, T: 0, R: 1 }, bays35: 1, bays25: 1, blurb: 'The box under a million desks.' });
caseBase({ id: 'case-mini', brand: 'Tinplate', name: 'Compact 40', price: 55, lvl: 2, forms: ['ITX', 'mATX'], w: 4.3, h: 4.4, d: 2.1, color: '#20262e', maxGpu: 3.0, maxCooler: 1.6, rad: 240, fans: { F: 2, T: 2, R: 1 }, bays35: 2, bays25: 2, blurb: 'Small footprint, sensible airflow.' });
caseBase({ id: 'case-mesh', brand: 'Halyard', name: 'Mesh 500', price: 75, lvl: 1, forms: ['ITX', 'mATX', 'ATX'], w: 4.7, h: 4.9, d: 2.2, color: '#1b1f27', maxGpu: 3.2, maxCooler: 1.7, rad: 240, fans: { F: 3, T: 2, R: 1 }, bays35: 2, bays25: 2, blurb: 'A mesh front that breathes.' });
caseBase({ id: 'case-glass', brand: 'Halyard', name: 'Aurora Glass', price: 120, lvl: 4, forms: ['ITX', 'mATX', 'ATX'], w: 4.8, h: 5.0, d: 2.25, color: '#eef1f4', maxGpu: 3.35, maxCooler: 1.75, rad: 360, fans: { F: 3, T: 3, R: 1 }, bays35: 2, bays25: 2, blurb: 'White steel and a big window.' });
caseBase({ id: 'case-cube', brand: 'Halyard', name: 'Shoebox ITX', price: 95, lvl: 7, forms: ['ITX'], w: 3.7, h: 3.4, d: 2.2, color: '#2c3440', psuForm: 'SFX', maxGpu: 3.05, maxCooler: 1.25, rad: 240, fans: { F: 0, T: 2, R: 1 }, bays35: 0, bays25: 2, blurb: 'A whole gaming PC in a shoebox.' });
caseBase({ id: 'case-tower', brand: 'Halyard', name: 'Monument Full Tower', price: 190, lvl: 9, forms: ['ITX', 'mATX', 'ATX'], w: 5.4, h: 5.6, d: 2.4, color: '#11141a', maxGpu: 3.8, maxCooler: 1.9, rad: 360, fans: { F: 3, T: 3, R: 1 }, bays35: 4, bays25: 2, blurb: 'Room for anything, including a loop.' });

/* ── motherboards ─────────────────────────────────────────────────────── */
const board = (o) => add({ cat: 'board', pcie1: o.form !== 'ITX', ...o });
board({ id: 'mb-h5', brand: 'Gridline', name: 'H5 Office', price: 70, lvl: 1, form: 'mATX', socket: 'C5', ramType: 'DDR4', ramSlots: 2, m2: 1, sata: 4, color: '#1f5a46' });
board({ id: 'mb-b5', brand: 'Gridline', name: 'B5 Plus', price: 105, lvl: 1, form: 'ATX', socket: 'C5', ramType: 'DDR4', ramSlots: 4, m2: 1, sata: 4, color: '#1d2b3a' });
board({ id: 'mb-a3', brand: 'Ferrite', name: 'A3 Value', price: 65, lvl: 1, form: 'mATX', socket: 'N3', ramType: 'DDR4', ramSlots: 2, m2: 1, sata: 4, color: '#5a3b1f' });
board({ id: 'mb-b7m', brand: 'Gridline', name: 'B7 Mortar', price: 130, lvl: 3, form: 'mATX', socket: 'C7', ramType: 'DDR5', ramSlots: 4, m2: 2, sata: 4, color: '#22262d' });
board({ id: 'mb-z7', brand: 'Gridline', name: 'Z7 Apex', price: 230, lvl: 6, form: 'ATX', socket: 'C7', ramType: 'DDR5', ramSlots: 4, m2: 2, sata: 4, color: '#14171d', wifi: true });
board({ id: 'mb-b5n', brand: 'Ferrite', name: 'B650 Steel', price: 150, lvl: 3, form: 'ATX', socket: 'N5', ramType: 'DDR5', ramSlots: 4, m2: 2, sata: 4, color: '#1e2329' });
board({ id: 'mb-x5', brand: 'Ferrite', name: 'X870 Forge', price: 270, lvl: 8, form: 'ATX', socket: 'N5', ramType: 'DDR5', ramSlots: 4, m2: 2, sata: 4, color: '#2a1f33', wifi: true });
board({ id: 'mb-i5', brand: 'Ferrite', name: 'B650 Tile ITX', price: 190, lvl: 7, form: 'ITX', socket: 'N5', ramType: 'DDR5', ramSlots: 2, m2: 2, sata: 2, color: '#181c22', wifi: true });
board({ id: 'mb-i7', brand: 'Gridline', name: 'Z7 Tile ITX', price: 210, lvl: 7, form: 'ITX', socket: 'C7', ramType: 'DDR5', ramSlots: 2, m2: 2, sata: 2, color: '#101a26', wifi: true });

/* ── processors ───────────────────────────────────────────────────────── */
const cpu = (o) => add({ cat: 'cpu', ...o });
cpu({ id: 'cpu-c3-500', brand: 'Cobalt', name: 'Core 3 500', price: 75, lvl: 1, socket: 'C5', tdp: 65, score: 4300, igpu: true, clock: 3.6, oc: false });
cpu({ id: 'cpu-c5-560', brand: 'Cobalt', name: 'Core 5 560K', price: 135, lvl: 1, socket: 'C5', tdp: 95, score: 6800, igpu: true, clock: 3.8, oc: true });
cpu({ id: 'cpu-n3-300', brand: 'Nimbus', name: 'Vortex 3 300', price: 70, lvl: 1, socket: 'N3', tdp: 65, score: 4500, igpu: false, clock: 3.7, oc: false });
cpu({ id: 'cpu-n5-360', brand: 'Nimbus', name: 'Vortex 5 360X', price: 120, lvl: 1, socket: 'N3', tdp: 95, score: 6600, igpu: false, clock: 3.9, oc: true });
cpu({ id: 'cpu-c5-700', brand: 'Cobalt', name: 'Core 5 700', price: 185, lvl: 3, socket: 'C7', tdp: 65, score: 10000, igpu: true, clock: 4.0, oc: false });
cpu({ id: 'cpu-c7-760', brand: 'Cobalt', name: 'Core 7 760K', price: 320, lvl: 5, socket: 'C7', tdp: 125, score: 14600, igpu: true, clock: 4.4, oc: true });
cpu({ id: 'cpu-c9-790', brand: 'Cobalt', name: 'Core 9 790K', price: 520, lvl: 9, socket: 'C7', tdp: 180, score: 20600, igpu: true, clock: 4.7, oc: true });
cpu({ id: 'cpu-n5-500', brand: 'Nimbus', name: 'Vortex 5 500X', price: 180, lvl: 3, socket: 'N5', tdp: 65, score: 10300, igpu: true, clock: 4.1, oc: true });
cpu({ id: 'cpu-n7-580', brand: 'Nimbus', name: 'Vortex 7 580X', price: 330, lvl: 5, socket: 'N5', tdp: 105, score: 15600, igpu: true, clock: 4.5, oc: true });
cpu({ id: 'cpu-n9-590', brand: 'Nimbus', name: 'Vortex 9 590X', price: 560, lvl: 10, socket: 'N5', tdp: 170, score: 21800, igpu: true, clock: 4.6, oc: true });

/* ── CPU coolers ─ rating is the watts a cooler handles comfortably ───── */
const cooler = (o) => add({ cat: 'cooler', ...o });
cooler({ id: 'cool-stock', brand: 'Frostline', name: 'Stock 65', price: 15, lvl: 1, type: 'air', rating: 85, height: 0.65 });
cooler({ id: 'cool-slim', brand: 'Frostline', name: 'Slim Low-Profile', price: 32, lvl: 1, type: 'air', rating: 115, height: 0.8 });
cooler({ id: 'cool-tower', brand: 'Frostline', name: 'Tower 120', price: 45, lvl: 2, type: 'air', rating: 165, height: 1.45, rgb: false });
cooler({ id: 'cool-twin', brand: 'Frostline', name: 'Twin Peak', price: 90, lvl: 6, type: 'air', rating: 225, height: 1.65 });
cooler({ id: 'cool-aio240', brand: 'Frostline', name: 'Hydro 240 Liquid', price: 125, lvl: 6, type: 'aio', rating: 250, rad: 240, rgb: true });
cooler({ id: 'cool-aio360', brand: 'Frostline', name: 'Hydro 360 Liquid', price: 180, lvl: 9, type: 'aio', rating: 310, rad: 360, rgb: true });

/* ── thermal paste (one tube does four jobs) ──────────────────────────── */
add({ cat: 'paste', id: 'paste-std', brand: 'Silverdab', name: 'Paste (4 uses)', price: 8, lvl: 1, uses: 4, factor: 1.0 });
add({ cat: 'paste', id: 'paste-pro', brand: 'Silverdab', name: 'Diamond Paste (4 uses)', price: 18, lvl: 4, uses: 4, factor: 0.93 });

/* ── memory ───────────────────────────────────────────────────────────── */
const ram = (o) => add({ cat: 'ram', ...o });
ram({ id: 'ram-4', brand: 'Memora', name: 'Basic 4GB DDR4', price: 12, lvl: 1, type: 'DDR4', gb: 4, speed: 2400, color: '#2f6b4f' });
ram({ id: 'ram-8', brand: 'Memora', name: 'Basic 8GB DDR4', price: 22, lvl: 1, type: 'DDR4', gb: 8, speed: 3000, color: '#8b95a6' });
ram({ id: 'ram-16', brand: 'Memora', name: 'Basic 16GB DDR4', price: 40, lvl: 2, type: 'DDR4', gb: 16, speed: 3200, color: '#b4713c' });
ram({ id: 'ram-8rgb', brand: 'Stratum', name: 'Glow 8GB DDR4 RGB', price: 36, lvl: 4, type: 'DDR4', gb: 8, speed: 3600, color: '#cfd5dc', rgb: true });
ram({ id: 'ram5-8', brand: 'Memora', name: 'Basic 8GB DDR5', price: 32, lvl: 3, type: 'DDR5', gb: 8, speed: 4800, color: '#6c87ad' });
ram({ id: 'ram5-16', brand: 'Memora', name: 'Basic 16GB DDR5', price: 58, lvl: 3, type: 'DDR5', gb: 16, speed: 5200, color: '#4f8f86' });
ram({ id: 'ram5-16rgb', brand: 'Stratum', name: 'Prism 16GB DDR5 RGB', price: 82, lvl: 5, type: 'DDR5', gb: 16, speed: 6000, color: '#e6e9ee', rgb: true });
ram({ id: 'ram5-32rgb', brand: 'Stratum', name: 'Titan 32GB DDR5 RGB', price: 155, lvl: 8, type: 'DDR5', gb: 32, speed: 6400, color: '#161a20', rgb: true });

/* ── graphics cards ─ conn = 8-pin power plugs needed ─────────────────── */
const gpu = (o) => add({ cat: 'gpu', ...o });
gpu({ id: 'gpu-210', brand: 'Prism', name: 'PX 210', price: 55, lvl: 1, length: 1.7, power: 35, score: 2500, conn: 0, fans: 1, color: '#2a2f37' });
gpu({ id: 'gpu-k4', brand: 'Kestrel', name: 'K4', price: 115, lvl: 1, length: 2.0, power: 75, score: 4900, conn: 0, fans: 1, color: '#3b1d22' });
gpu({ id: 'gpu-550', brand: 'Prism', name: 'PX 550', price: 200, lvl: 2, length: 2.45, power: 125, score: 8600, conn: 1, fans: 2, color: '#1b2533' });
gpu({ id: 'gpu-k6', brand: 'Kestrel', name: 'K6', price: 280, lvl: 3, length: 2.6, power: 165, score: 11800, conn: 1, fans: 2, color: '#2b1c1c' });
gpu({ id: 'gpu-750', brand: 'Prism', name: 'PX 750', price: 420, lvl: 5, length: 2.95, power: 220, score: 16000, conn: 1, fans: 3, color: '#1d232b', rgb: true });
gpu({ id: 'gpu-k7', brand: 'Kestrel', name: 'K7 Talon', price: 560, lvl: 7, length: 3.0, power: 285, score: 20000, conn: 2, fans: 3, color: '#e4e7ec', rgb: true });
gpu({ id: 'gpu-870', brand: 'Prism', name: 'PX 870', price: 720, lvl: 9, length: 3.2, power: 320, score: 24500, conn: 2, fans: 3, color: '#14181f', rgb: true });
gpu({ id: 'gpu-k9', brand: 'Kestrel', name: 'K9 Condor', price: 1150, lvl: 11, length: 3.35, power: 430, score: 32000, conn: 3, fans: 3, color: '#101215', rgb: true });

/* ── drives ───────────────────────────────────────────────────────────── */
const drive = (o) => add({ cat: 'storage', ...o });
drive({ id: 'hdd-1', brand: 'Vaultic', name: 'Barrel 1TB HDD', price: 34, lvl: 1, kind: 'hdd35', gb: 1000, speed: 160 });
drive({ id: 'hdd-4', brand: 'Vaultic', name: 'Barrel 4TB HDD', price: 75, lvl: 3, kind: 'hdd35', gb: 4000, speed: 190 });
drive({ id: 'ssd-256', brand: 'Vaultic', name: 'Slate 256GB SATA SSD', price: 24, lvl: 1, kind: 'ssd25', gb: 256, speed: 520 });
drive({ id: 'ssd-1t', brand: 'Vaultic', name: 'Slate 1TB SATA SSD', price: 58, lvl: 2, kind: 'ssd25', gb: 1000, speed: 550 });
drive({ id: 'm2-500', brand: 'Vaultic', name: 'Stick 500GB NVMe', price: 40, lvl: 2, kind: 'm2', gb: 500, speed: 3500 });
drive({ id: 'm2-1t', brand: 'Vaultic', name: 'Stick 1TB NVMe', price: 68, lvl: 3, kind: 'm2', gb: 1000, speed: 5000 });
drive({ id: 'm2-2t', brand: 'Vaultic', name: 'Stick 2TB Gen5 NVMe', price: 150, lvl: 8, kind: 'm2', gb: 2000, speed: 12000 });

/* ── power supplies ─ conn = 8-pin graphics plugs on offer ────────────── */
const psu = (o) => add({ cat: 'psu', form: 'ATX', ...o });
psu({ id: 'psu-300', brand: 'Voltcore', name: 'Office 300W', price: 28, lvl: 1, watts: 300, conn: 0 });
psu({ id: 'psu-500', brand: 'Voltcore', name: 'Core 500W', price: 45, lvl: 1, watts: 500, conn: 1 });
psu({ id: 'psu-650', brand: 'Voltcore', name: 'Core 650W', price: 70, lvl: 2, watts: 650, conn: 2 });
psu({ id: 'psu-850', brand: 'Voltcore', name: 'Gold 850W', price: 120, lvl: 6, watts: 850, conn: 3 });
psu({ id: 'psu-1000', brand: 'Voltcore', name: 'Platinum 1000W', price: 180, lvl: 10, watts: 1000, conn: 4 });
psu({ id: 'psu-sfx600', brand: 'Voltcore', name: 'SFX 600W', price: 95, lvl: 7, watts: 600, conn: 2, form: 'SFX' });
psu({ id: 'psu-sfx850', brand: 'Voltcore', name: 'SFX 850W Gold', price: 145, lvl: 9, watts: 850, conn: 3, form: 'SFX' });

/* ── fans, cards, spares ──────────────────────────────────────────────── */
add({ cat: 'fan', id: 'fan-120', brand: 'Gale', name: '120mm Fan', price: 8, lvl: 1, power: 3 });
add({ cat: 'fan', id: 'fan-rgb', brand: 'Gale', name: 'Halo 120mm RGB Fan', price: 16, lvl: 3, power: 4, rgb: true });
add({ cat: 'card', id: 'card-wifi', brand: 'Signet', name: 'Wi-Fi 6E Card', price: 28, lvl: 1, kind: 'wifi', power: 6 });
add({ cat: 'card', id: 'card-sound', brand: 'Signet', name: 'SoundWave Card', price: 45, lvl: 4, kind: 'sound', power: 8 });
add({ cat: 'card', id: 'card-capture', brand: 'Signet', name: 'CaptureX Card', price: 90, lvl: 4, kind: 'capture', power: 12 });
add({ cat: 'misc', id: 'battery', brand: 'Gridline', name: 'CR2032 Coin Cell', price: 4, lvl: 1 });

/* ── custom water cooling (Rivulet) ───────────────────────────────────── */
const loop = (o) => add({ cat: 'loop', brand: 'Rivulet', ...o });
loop({ id: 'loop-cpublock', name: 'CPU Water Block', price: 85, lvl: 10, part: 'cooler', type: 'block', rating: 340 });
loop({ id: 'loop-rad240', name: 'Radiator 240', price: 55, lvl: 10, part: 'rad', rad: 240 });
loop({ id: 'loop-rad360', name: 'Radiator 360', price: 75, lvl: 10, part: 'rad', rad: 360 });
loop({ id: 'loop-pump', name: 'Pump and Reservoir', price: 90, lvl: 10, part: 'pump', power: 15 });
loop({ id: 'loop-tubes', name: 'Hard Tubing and Fittings', price: 40, lvl: 10, part: 'tubes' });
loop({ id: 'loop-gpublock', name: 'GPU Water Block', price: 110, lvl: 10, part: 'gblock' });

export const PARTS = list;
const byId = new Map(list.map((p) => [p.id, p]));
export function part(id) {
  const p = byId.get(id);
  if (!p) throw new Error('unknown part ' + id);
  return p;
}
export const hasPart = (id) => byId.has(id);
export const fullName = (id) => { const p = part(id); return p.brand + ' ' + p.name; };
export const partsIn = (cat) => list.filter((p) => p.cat === cat);

export const COOLANTS = [
  { id: 'clear', name: 'Clear', color: '#cfe9ff' },
  { id: 'cyan', name: 'Glacier cyan', color: '#25d7e8' },
  { id: 'crimson', name: 'Crimson', color: '#ff3b56' },
  { id: 'violet', name: 'Violet', color: '#9b6bff' },
  { id: 'lime', name: 'Lime', color: '#8ee83a' }
];

export const RGB_COLORS = [
  { id: '#31d7ff', name: 'Cyan' }, { id: '#8b5cf6', name: 'Purple' }, { id: '#ff3b6b', name: 'Red' },
  { id: '#35e07a', name: 'Green' }, { id: '#ffb02e', name: 'Amber' }, { id: '#ff6ad5', name: 'Pink' },
  { id: '#f2f6ff', name: 'White' }, { id: '#3b6bff', name: 'Blue' }, { id: 'rainbow', name: 'Rainbow' }
];

// Plain-language notes for the Parts Book.
export const HANDBOOK = {
  case: 'Holds everything. Check which board sizes fit, how long a graphics card can be, how tall a cooler can be and whether there is room for a radiator. A Shoebox needs a small SFX power supply.',
  board: 'Everything plugs into the motherboard. Its socket decides which processors fit, and it takes either DDR4 or DDR5 memory, never both. Sizes from large to small: ATX, mATX, ITX.',
  cpu: 'The processor does the thinking. Seat it with the lever open, matching the gold triangle, then close the lever. Unlocked (K or X) chips can be overclocked.',
  cooler: 'Pulls heat off the processor. A cooler rated well above the processor keeps it quiet and fast. Big towers may not fit slim cases; liquid coolers need radiator space.',
  paste: 'A pea-sized blob fills the tiny gaps between processor and cooler. Too little and it overheats, too much and it smears. Never fit a cooler without it.',
  ram: 'Short-term memory. Two sticks in slots A2 and B2 run in dual channel, which is noticeably faster than one stick. Push until both clips click.',
  gpu: 'Draws the picture. Bigger cards need more power, more plugs from the power supply and more room in the case. No card? Only processors with built-in graphics give a picture.',
  storage: 'Where files live. NVMe sticks screw straight onto the board and are far faster than SATA SSDs, which are far faster than spinning hard drives.',
  psu: 'Feeds everything. Leave headroom: pick a supply at least 20% above what the parts draw, with enough 8-pin plugs for the graphics card.',
  fan: 'Fans in front pull cool air in, fans at the back and top push hot air out. Three working fans is a happy case.',
  card: 'Extras that go in the small slot: Wi-Fi, a better sound card, or a capture card for streaming.',
  loop: 'A custom loop needs a CPU block, radiator, pump with reservoir and tubing, then coolant. A GPU block is optional. It is the coolest and the fussiest option.',
  misc: 'A coin cell keeps the clock and BIOS settings while the PC is off. A flat one causes clock errors.'
};
