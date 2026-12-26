// The state of one computer and every physical thing you can do to it.
// Each action returns { ok: true, ... } or { ok: false, reason } so the UI can
// explain itself. Pure JavaScript: no DOM, no three.js.

import { part } from './catalog.js';

let uidSeq = 1;
export function setUidSeq(n) { uidSeq = Math.max(uidSeq, n); }

export function makeItem(id, extra) {
  const p = part(id);
  const item = { uid: uidSeq++, id, fault: null, used: false, ...extra };
  if (p.cat === 'storage') Object.assign(item, { os: false, data: false, virus: 0, corrupt: false, ...extra });
  if (p.cat === 'paste') item.uses = (extra && extra.uses) ?? p.uses;
  if (p.cat === 'board') item.battery = (extra && extra.battery) || 'ok';
  return item;
}

export const RAM_SLOTS = ['ram1', 'ram2', 'ram3', 'ram4']; // A1 A2 B1 B2
export const RAM_NAMES = { ram1: 'A1', ram2: 'A2', ram3: 'B1', ram4: 'B2' };
export const M2_SLOTS = ['m2a', 'm2b'];
export const SSD_SLOTS = ['ssd1', 'ssd2'];
export const HDD_SLOTS = ['hdd1', 'hdd2', 'hdd3', 'hdd4'];
export const FAN_SLOTS = ['fanF1', 'fanF2', 'fanF3', 'fanT1', 'fanT2', 'fanT3', 'fanR1'];
export const DRIVE_SLOTS = [...M2_SLOTS, ...SSD_SLOTS, ...HDD_SLOTS];
export const ALL_SLOTS = ['board', 'cpu', 'cooler', ...RAM_SLOTS, ...M2_SLOTS, 'gpu', 'pcie1', 'psu', ...SSD_SLOTS, ...HDD_SLOTS, ...FAN_SLOTS, 'rad', 'pump', 'tubes'];

export function slotKind(slot) {
  if (slot.startsWith('ram')) return 'ram';
  if (slot.startsWith('m2')) return 'm2';
  if (slot.startsWith('ssd')) return 'ssd25';
  if (slot.startsWith('hdd')) return 'hdd35';
  if (slot.startsWith('fan')) return 'fan';
  return slot;
}

export function slotName(slot) {
  if (slot.startsWith('ram')) return 'Memory slot ' + RAM_NAMES[slot];
  if (slot.startsWith('m2')) return 'M.2 slot ' + (slot === 'm2a' ? '1' : '2');
  if (slot.startsWith('ssd')) return '2.5" bay ' + slot.slice(3);
  if (slot.startsWith('hdd')) return '3.5" bay ' + slot.slice(3);
  if (slot.startsWith('fan')) return ({ F: 'Front', T: 'Top', R: 'Rear' }[slot[3]]) + ' fan' + (slot[3] === 'R' ? '' : ' ' + slot.slice(4));
  return { board: 'Motherboard', cpu: 'Processor', cooler: 'CPU cooler', gpu: 'Graphics card', pcie1: 'Add-in card', psu: 'Power supply', rad: 'Radiator', pump: 'Pump and reservoir', tubes: 'Loop tubing' }[slot] || slot;
}

const SCREWS = { board: 6, cooler: 4, m2: 1, ssd25: 2, hdd35: 2, gpu: 2, pcie1: 1, psu: 4, rad: 4, pump: 2 };
export const screwTotal = (slot) => SCREWS[slotKind(slot)] || 0;

export function createPC(caseId) {
  part(caseId);
  return {
    caseId, panel: 'closed', slots: {}, screws: {}, cables: {}, latched: true, paste: null,
    dust: 0, tidy: false, coolant: null, rgb: '#31d7ff', clockSet: true,
    bios: { clock: null, volt: 1.2, gpu: 0 }
  };
}

export const item = (pc, slot) => pc.slots[slot];
export const spec = (pc, slot) => (pc.slots[slot] ? part(pc.slots[slot].id) : null);
export const caseSpec = (pc) => part(pc.caseId);
export const installed = (pc) => ALL_SLOTS.filter((s) => pc.slots[s]).map((s) => ({ slot: s, item: pc.slots[s], spec: part(pc.slots[s].id) }));

const no = (reason) => ({ ok: false, reason });
const yes = (extra) => ({ ok: true, ...extra });

/** Slots this particular case and board physically have. */
export function availableSlots(pc) {
  const c = caseSpec(pc);
  const b = spec(pc, 'board');
  const out = ['board', 'psu'];
  if (b) {
    out.push('cpu', 'cooler', 'gpu');
    out.push(...(b.ramSlots === 4 ? RAM_SLOTS : ['ram2', 'ram4']));
    out.push(...M2_SLOTS.slice(0, b.m2));
    if (b.pcie1) out.push('pcie1');
  }
  out.push(...SSD_SLOTS.slice(0, c.bays25), ...HDD_SLOTS.slice(0, c.bays35));
  const radTop = radInstalled(pc);
  for (const pos of ['F', 'T', 'R']) {
    if (pos === 'T' && radTop) continue;
    for (let i = 1; i <= c.fans[pos]; i++) out.push('fan' + pos + i);
  }
  const cooler = spec(pc, 'cooler');
  if (c.rad && (!cooler || cooler.type === 'block')) out.push('rad', 'pump', 'tubes');
  return out;
}

export function radInstalled(pc) {
  const cooler = spec(pc, 'cooler');
  return Boolean(pc.slots.rad || (cooler && cooler.type === 'aio'));
}

export function fitsSlot(p, slot) {
  const kind = slotKind(slot);
  if (kind === 'cooler') return p.cat === 'cooler' || (p.cat === 'loop' && p.part === 'cooler');
  if (kind === 'm2' || kind === 'ssd25' || kind === 'hdd35') return p.cat === 'storage' && p.kind === kind;
  if (kind === 'pcie1') return p.cat === 'card';
  if (kind === 'rad' || kind === 'pump' || kind === 'tubes') return p.cat === 'loop' && p.part === kind;
  return p.cat === kind;
}

/** Why this part cannot go in that slot right now, or null if it can. */
export function whyNot(pc, slot, partId) {
  const p = part(partId);
  const c = caseSpec(pc);
  const b = spec(pc, 'board');
  const kind = slotKind(slot);
  if (!fitsSlot(p, slot)) return 'That part does not go in this spot.';
  if (pc.slots[slot]) return 'Something is already there. Take it out first.';
  if (kind === 'board') return c.forms.includes(p.form) ? null : `An ${p.form} board will not fit in the ${c.name} case.`;
  if (kind === 'psu') return p.form === c.psuForm ? null : `This case needs an ${c.psuForm} power supply.`;
  if (['cpu', 'cooler', 'ram', 'm2', 'gpu', 'pcie1'].includes(kind) && !b) return 'Fit a motherboard first.';
  if (kind === 'cpu') {
    if (p.socket !== b.socket) return `Wrong socket: this chip is ${p.socket}, the board takes ${b.socket}.`;
    if (pc.slots.cooler) return 'Take the cooler off first.';
    if (pc.latched) return 'Open the socket lever first.';
  }
  if (kind === 'cooler') {
    if (!pc.slots.cpu) return 'There is no processor to cool yet.';
    if (!pc.latched) return 'Close the socket lever first.';
    if (p.type === 'air' && p.height > c.maxCooler) return `Too tall for the ${c.name} case.`;
    if (p.type === 'aio') {
      if (c.rad < p.rad) return `The ${c.name} case has no room for a ${p.rad}mm radiator.`;
      if (FAN_SLOTS.some((s) => s[3] === 'T' && pc.slots[s])) return 'The radiator goes on top. Remove the top fans first.';
      if (pc.slots.rad || pc.slots.pump || pc.slots.tubes) return 'Remove the custom loop parts first.';
    }
    if (p.type === 'block' && !c.rad) return `The ${c.name} case cannot hold a water loop.`;
  }
  if (kind === 'ram') {
    if (p.type !== b.ramType) return `This board takes ${b.ramType}, not ${p.type}.`;
    if (b.ramSlots === 2 && slot !== 'ram2' && slot !== 'ram4') return 'This board only has two memory slots.';
  }
  if (kind === 'm2' && M2_SLOTS.indexOf(slot) >= b.m2) return 'This board has no such M.2 slot.';
  if (kind === 'ssd25' && SSD_SLOTS.indexOf(slot) >= c.bays25) return 'This case has no such 2.5" bay.';
  if (kind === 'hdd35' && HDD_SLOTS.indexOf(slot) >= c.bays35) return 'This case has no such 3.5" bay.';
  if (kind === 'gpu' && p.length > c.maxGpu) return `Too long: the ${c.name} case takes cards up to ${Math.round(c.maxGpu * 100)}mm.`;
  if (kind === 'pcie1' && !b.pcie1) return 'This board has no spare slot.';
  if (kind === 'fan') {
    const pos = slot[3];
    if (Number(slot.slice(4)) > c.fans[pos]) return 'This case has no fan mount there.';
    if (pos === 'T' && radInstalled(pc)) return 'The radiator fills the top of the case.';
  }
  if (kind === 'rad') {
    if (c.rad < p.rad) return `The ${c.name} case has no room for a ${p.rad}mm radiator.`;
    if (FAN_SLOTS.some((s) => s[3] === 'T' && pc.slots[s])) return 'The radiator goes on top. Remove the top fans first.';
    const cooler = spec(pc, 'cooler');
    if (cooler && cooler.type === 'aio') return 'The liquid cooler already has a radiator up there.';
  }
  if ((kind === 'pump' || kind === 'tubes') && !c.rad) return `The ${c.name} case cannot hold a water loop.`;
  if (kind === 'tubes') {
    const cooler = spec(pc, 'cooler');
    if (!pc.slots.pump || !pc.slots.rad || !cooler || cooler.type !== 'block') return 'Fit the CPU water block, radiator and pump before the tubing.';
  }
  return null;
}

export function install(pc, slot, it) {
  if (pc.panel !== 'open') return no('Open the side panel first.');
  const why = whyNot(pc, slot, it.id);
  if (why) return no(why);
  pc.slots[slot] = it;
  pc.screws[slot] = 0;
  pc.tidy = false;
  if (slot === 'gpu' && !it.block) it.block = false;
  return yes();
}

/** Cables that the fitted parts need. `touches` lists the slots each one blocks. */
export function requiredCables(pc) {
  const out = [];
  const s = pc.slots;
  const add = (id, label, slot, touches) => out.push({ id, label, slot, touches: touches || [slot] });
  if (s.board && s.psu) {
    add('atx24', '24-pin board power', 'board', ['board', 'psu']);
    add('eps', '8-pin CPU power', 'board', ['board', 'psu']);
  }
  const g = spec(pc, 'gpu');
  if (g && g.conn > 0 && s.psu) add('pcie', g.conn > 1 ? g.conn + ' graphics power plugs' : 'graphics power plug', 'gpu', ['gpu', 'psu']);
  for (const d of [...SSD_SLOTS, ...HDD_SLOTS]) {
    if (!s[d]) continue;
    const where = slotName(d);
    if (s.psu) add('pwr-' + d, 'SATA power (' + where + ')', d, [d, 'psu']);
    if (s.board) add('data-' + d, 'SATA data (' + where + ')', d, [d, 'board']);
  }
  const cooler = spec(pc, 'cooler');
  if (s.board) {
    add('front', 'front panel leads', 'board');
    if (cooler && cooler.type !== 'block') add('cpufan', 'CPU fan plug', 'cooler', ['cooler', 'board']);
    if (cooler && cooler.type === 'aio') add('pumpcable', 'pump plug', 'cooler', ['cooler', 'board']);
    if (s.pump) add('pumpcable', 'pump plug', 'pump', ['pump', 'board']);
    if (FAN_SLOTS.some((f) => s[f])) add('casefans', 'case fan lead', 'board');
    else delete pc.cables.casefans;
  }
  return out;
}

export function plug(pc, id) {
  if (pc.panel !== 'open') return no('Open the side panel first.');
  if (!requiredCables(pc).some((c) => c.id === id)) return no('There is nothing to plug that into.');
  pc.cables[id] = true;
  pc.tidy = false;
  return yes();
}

export function unplug(pc, id) {
  if (pc.panel !== 'open') return no('Open the side panel first.');
  if (!pc.cables[id]) return no('That cable is already loose.');
  delete pc.cables[id];
  pc.tidy = false;
  return yes();
}

export function allPlugged(pc) { return requiredCables(pc).every((c) => pc.cables[c.id]); }

export function screw(pc, slot) {
  if (pc.panel !== 'open') return no('Open the side panel first.');
  if (!pc.slots[slot]) return no('Nothing to screw in there.');
  const total = screwTotal(slot);
  if ((pc.screws[slot] || 0) >= total) return no('Every screw is already in.');
  pc.screws[slot] = (pc.screws[slot] || 0) + 1;
  return yes({ done: pc.screws[slot], total });
}

export function unscrew(pc, slot) {
  if (pc.panel !== 'open') return no('Open the side panel first.');
  if (!pc.screws[slot]) return no('No screws left to take out.');
  pc.screws[slot]--;
  return yes({ done: pc.screws[slot], total: screwTotal(slot) });
}

export function screwAll(pc, slot) { let r = screw(pc, slot); while (r.ok && r.done < r.total) r = screw(pc, slot); return r; }
export function unscrewAll(pc, slot) { let r = unscrew(pc, slot); while (r.ok && r.done > 0) r = unscrew(pc, slot); return r; }
export const secured = (pc, slot) => (pc.screws[slot] || 0) >= screwTotal(slot);

/** Why this part cannot come out right now, or null if it can. */
export function whyStuck(pc, slot) {
  const s = pc.slots;
  if (pc.panel !== 'open') return 'Open the side panel first.';
  if (!s[slot]) return 'That spot is empty.';
  if (slot === 'board') {
    const on = ['gpu', 'pcie1', 'cooler', 'cpu', ...RAM_SLOTS, ...M2_SLOTS].filter((x) => s[x]);
    if (on.length) return 'Strip the board first: ' + slotName(on[0]).toLowerCase() + ' is still on it.';
  }
  if (slot === 'cpu') {
    if (s.cooler) return 'Take the cooler off first.';
    if (pc.latched) return 'Open the socket lever first.';
  }
  if ((slot === 'rad' || slot === 'pump' || slot === 'tubes' || slot === 'cooler' || slot === 'gpu') && pc.coolant) {
    const inLoop = slot !== 'gpu' ? (slot !== 'cooler' || spec(pc, 'cooler').type === 'block') : s.gpu.block;
    if (inLoop) return 'Drain the loop first.';
  }
  if (s.tubes && (slot === 'rad' || slot === 'pump' || (slot === 'cooler' && spec(pc, 'cooler').type === 'block') || (slot === 'gpu' && s.gpu.block))) return 'Take the tubing off first.';
  const cable = requiredCables(pc).find((c) => c.id !== 'casefans' && pc.cables[c.id] && c.touches.includes(slot));
  if (cable) return 'Unplug the ' + cable.label + ' first.';
  if (pc.screws[slot] > 0) return 'Take the screws out first.';
  return null;
}

export function remove(pc, slot) {
  const why = whyStuck(pc, slot);
  if (why) return no(why);
  const it = pc.slots[slot];
  delete pc.slots[slot];
  delete pc.screws[slot];
  if (slot === 'cpu') pc.paste = null;
  if (slot === 'cooler' && pc.paste) pc.paste.spent = true;
  if (slot === 'board') pc.latched = true;
  pc.tidy = false;
  for (const id of Object.keys(pc.cables)) if (!requiredCables(pc).some((c) => c.id === id)) delete pc.cables[id];
  return yes({ item: it });
}

export function latch(pc, closed) {
  if (pc.panel !== 'open') return no('Open the side panel first.');
  if (!pc.slots.board) return no('Fit a motherboard first.');
  if (pc.slots.cooler) return no('Take the cooler off first.');
  pc.latched = closed;
  return yes();
}

export function applyPaste(pc, amount, id) {
  if (pc.panel !== 'open') return no('Open the side panel first.');
  if (!pc.slots.cpu) return no('There is no processor to put paste on.');
  if (pc.slots.cooler) return no('Take the cooler off first.');
  pc.paste = { amount: Math.max(0, Math.min(1, amount)), id: id || 'paste-std', dried: false, spent: false };
  return yes();
}

export function wipePaste(pc) {
  if (pc.panel !== 'open') return no('Open the side panel first.');
  if (pc.slots.cooler) return no('Take the cooler off first.');
  pc.paste = null;
  return yes();
}

export function fill(pc, coolant) {
  if (pc.panel !== 'open') return no('Open the side panel first.');
  if (!pc.slots.tubes) return no('Finish the loop before filling it.');
  pc.coolant = coolant;
  return yes();
}

export function drain(pc) {
  if (pc.panel !== 'open') return no('Open the side panel first.');
  if (!pc.coolant) return no('The loop is already empty.');
  pc.coolant = null;
  return yes();
}

export function fitGpuBlock(pc, blockItem) {
  if (pc.panel !== 'open') return no('Open the side panel first.');
  if (!pc.slots.gpu) return no('There is no graphics card to put a block on.');
  if (blockItem.id !== 'loop-gpublock') return no('That is not a GPU water block.');
  if (pc.slots.gpu.block) return no('This card already has a block.');
  if (pc.coolant) return no('Drain the loop first.');
  pc.slots.gpu.block = true;
  return yes();
}

export function swapBattery(pc, batteryItem) {
  if (pc.panel !== 'open') return no('Open the side panel first.');
  if (!pc.slots.board) return no('There is no motherboard.');
  if (batteryItem.id !== 'battery') return no('That is not a coin cell.');
  const old = makeItem('battery', { used: true, fault: pc.slots.board.battery === 'flat' ? 'dead' : null });
  pc.slots.board.battery = 'ok';
  pc.clockSet = false;
  return yes({ item: old });
}

export function cleanDust(pc, amount) { pc.dust = Math.max(0, Math.round((pc.dust - amount) * 10) / 10); return yes(); }

export function tidyCables(pc) {
  if (pc.panel !== 'open') return no('Open the side panel first.');
  if (!allPlugged(pc)) return no('Plug everything in before tidying.');
  pc.tidy = true;
  return yes();
}

/**
 * A complete, working computer from a short recipe. Used for customers' machines,
 * free-build presets and tests. Throws if the recipe does not fit together.
 */
export function buildPC(recipe) {
  const pc = createPC(recipe.case);
  pc.panel = 'open';
  const must = (r, what) => { if (!r.ok) throw new Error(`cannot build ${recipe.case} with ${what}: ${r.reason}`); };
  const put = (slot, id, extra) => must(install(pc, slot, makeItem(id, extra)), id + ' in ' + slot);
  if (recipe.board) put('board', recipe.board);
  if (recipe.cpu) { latch(pc, false); put('cpu', recipe.cpu); latch(pc, true); }
  if (recipe.cpu && recipe.paste !== false) applyPaste(pc, 0.55, 'paste-std');
  if (recipe.cooler) put('cooler', recipe.cooler);
  (recipe.ram || []).forEach((id, i) => put(['ram2', 'ram4', 'ram1', 'ram3'][i], id));
  (recipe.m2 || []).forEach((id, i) => put(M2_SLOTS[i], id));
  if (recipe.psu) put('psu', recipe.psu);
  (recipe.ssd || []).forEach((id, i) => put(SSD_SLOTS[i], id));
  (recipe.hdd || []).forEach((id, i) => put(HDD_SLOTS[i], id));
  if (recipe.gpu) put('gpu', recipe.gpu);
  if (recipe.card) put('pcie1', recipe.card);
  if (recipe.rad) put('rad', recipe.rad);
  if (recipe.pump) put('pump', recipe.pump);
  if (recipe.tubes) put('tubes', recipe.tubes);
  if (recipe.gblock) must(fitGpuBlock(pc, makeItem('loop-gpublock')), 'gpu block');
  const c = caseSpec(pc);
  const mounts = [];
  for (const pos of ['F', 'R', 'T']) {
    if (pos === 'T' && radInstalled(pc)) continue;
    for (let i = 1; i <= c.fans[pos]; i++) mounts.push('fan' + pos + i);
  }
  (recipe.fans || []).slice(0, mounts.length).forEach((id, i) => put(mounts[i], id));
  for (const s of ALL_SLOTS) if (pc.slots[s] && screwTotal(s)) screwAll(pc, s);
  for (const cable of requiredCables(pc)) plug(pc, cable.id);
  if (recipe.coolant) must(fill(pc, recipe.coolant), 'coolant');
  const boot = DRIVE_SLOTS.find((s) => pc.slots[s]);
  if (boot && recipe.os !== false) Object.assign(pc.slots[boot], { os: true, data: true });
  pc.tidy = recipe.tidy !== false;
  pc.dust = recipe.dust || 0;
  if (recipe.rgb) pc.rgb = recipe.rgb;
  pc.panel = 'closed';
  return pc;
}
