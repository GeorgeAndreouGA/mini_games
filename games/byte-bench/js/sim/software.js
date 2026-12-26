// Things you do from the computer's own screen (BIOS and BenchOS apps).

import { part, RGB_COLORS } from './catalog.js';
import { DRIVE_SLOTS, spec } from './pc.js';
import { boot, driveConnected, bootDrive } from './checks.js';

const no = (reason) => ({ ok: false, reason });
const yes = (extra) => ({ ok: true, ...extra });
const running = (pc) => boot(pc).ok;

/** Does the machine get far enough to run a USB installer? */
export function canReachSetup(pc) {
  const b = boot(pc);
  return b.ok || b.stage === 'noboot' || b.stage === 'os';
}

export function connectedDrives(pc) { return DRIVE_SLOTS.filter((d) => driveConnected(pc, d)); }

export function installOS(pc, slot) {
  if (!canReachSetup(pc)) return no('The PC has to get through its start-up checks first.');
  if (!driveConnected(pc, slot)) return no('That drive is not connected.');
  const d = pc.slots[slot];
  if (d.fault === 'dead') return no('The installer cannot see that drive.');
  for (const s of DRIVE_SLOTS) if (pc.slots[s]) pc.slots[s].os = false;
  Object.assign(d, { os: true, corrupt: false, virus: 0 });
  return yes();
}

export function removeViruses(pc) {
  if (!running(pc)) return no('The PC has to be running.');
  let found = 0;
  for (const s of connectedDrives(pc)) { found += pc.slots[s].virus; pc.slots[s].virus = 0; }
  return yes({ found });
}

/** Mirror: copy system and files to another drive and start from that one. */
export function cloneDrive(pc, from, to) {
  if (!running(pc)) return no('The PC has to be running.');
  if (from === to) return no('Pick two different drives.');
  if (!driveConnected(pc, from) || !driveConnected(pc, to)) return no('Both drives need to be fitted and cabled.');
  const a = pc.slots[from];
  const b = pc.slots[to];
  if (!a.os && !a.data) return no('There is nothing on the source drive.');
  if (b.fault === 'dead') return no('The target drive does not respond.');
  Object.assign(b, { os: a.os || b.os, data: a.data || b.data, virus: a.virus, corrupt: a.corrupt });
  a.os = false;
  return yes();
}

export function setClock(pc) {
  if (!running(pc)) return no('The PC has to be running.');
  if (pc.slots.board.battery === 'flat') return no('It will forget again at once: the coin cell is flat.');
  pc.clockSet = true;
  return yes();
}

export function tune(pc, { clock, volt, gpu }) {
  if (!running(pc)) return no('The PC has to be running.');
  const c = spec(pc, 'cpu');
  if (clock !== undefined) {
    if (!c.oc) return no('This processor is locked. Only K and X chips can be overclocked.');
    pc.bios.clock = Math.max(c.clock, Math.min(c.clock + 1.4, Math.round(clock * 10) / 10));
  }
  if (volt !== undefined) pc.bios.volt = Math.max(1.15, Math.min(1.45, Math.round(volt * 100) / 100));
  if (gpu !== undefined) pc.bios.gpu = Math.max(0, Math.min(18, Math.round(gpu)));
  return yes();
}

export function setRgb(pc, color) {
  if (!running(pc)) return no('The PC has to be running.');
  if (!RGB_COLORS.some((c) => c.id === color)) return no('That colour is not on the list.');
  pc.rgb = color;
  return yes();
}

export function driveReport(pc) {
  return DRIVE_SLOTS.filter((d) => pc.slots[d]).map((d) => {
    const it = pc.slots[d];
    const p = part(it.id);
    return { slot: d, name: p.name, gb: p.gb, connected: driveConnected(pc, d), health: it.fault === 'failing' ? 'Failing' : it.fault === 'dead' ? 'Dead' : 'Good', os: it.os, data: it.data, boot: bootDrive(pc) === d };
  });
}
