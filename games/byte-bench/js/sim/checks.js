// What a computer does when you press the button: power-on checks, heat,
// benchmarks, the stress test, and whether a customer's wishes are met.

import { part } from './catalog.js';
import {
  ALL_SLOTS, DRIVE_SLOTS, FAN_SLOTS, M2_SLOTS, RAM_SLOTS, installed, spec, screwTotal,
  requiredCables, slotName
} from './pc.js';

const cpuClock = (pc) => {
  const c = spec(pc, 'cpu');
  if (!c) return 0;
  return c.oc && pc.bios.clock ? pc.bios.clock : c.clock;
};
const cpuVolt = (pc) => (spec(pc, 'cpu')?.oc ? pc.bios.volt : 1.2);
const gpuOffset = (pc) => (spec(pc, 'gpu') ? pc.bios.gpu : 0);
// A little "silicon lottery" so no two chips top out at the same clock.
const lottery = (it) => ((it.uid * 37) % 11) / 400;

export function cpuPower(pc) {
  const c = spec(pc, 'cpu');
  if (!c) return 0;
  return c.tdp * (cpuClock(pc) / c.clock) ** 2 * (cpuVolt(pc) / 1.2) ** 2;
}

export function powerDraw(pc) {
  let w = pc.slots.board ? 35 : 0;
  w += cpuPower(pc);
  const g = spec(pc, 'gpu');
  if (g) w += g.power * (1 + gpuOffset(pc) / 100);
  for (const s of RAM_SLOTS) if (pc.slots[s]) w += 4;
  for (const s of DRIVE_SLOTS) if (pc.slots[s]) w += 7;
  for (const s of FAN_SLOTS) if (pc.slots[s]) w += spec(pc, s).power;
  const cooler = spec(pc, 'cooler');
  if (cooler) w += cooler.type === 'aio' ? 12 : 3;
  if (pc.slots.pump) w += 15;
  if (pc.slots.pcie1) w += spec(pc, 'pcie1').power;
  return Math.round(w);
}

export function loopComplete(pc) {
  const cooler = spec(pc, 'cooler');
  return Boolean(cooler && cooler.type === 'block' && pc.slots.rad && pc.slots.pump && pc.slots.tubes && pc.coolant && pc.cables.pumpcable);
}

export function workingFans(pc) {
  if (!pc.cables.casefans) return 0;
  return FAN_SLOTS.filter((s) => pc.slots[s] && !pc.slots[s].fault).length;
}

function airPenalty(pc) {
  const radFans = pc.slots.rad || spec(pc, 'cooler')?.type === 'aio' ? 2 : 0;
  return Math.max(0, 3 - workingFans(pc) - radFans) * 4 + (pc.tidy ? 0 : 2) + pc.dust * 0.12;
}

/** Temperatures in °C at a given load from 0 (idle) to 1 (flat out). */
export function temps(pc, load = 0) {
  const c = spec(pc, 'cpu');
  const air = airPenalty(pc) * (0.5 + load / 2);
  let cpu = 24;
  if (c) {
    const cooler = spec(pc, 'cooler');
    let rating = 30;
    if (cooler) {
      rating = cooler.rating;
      if (pc.slots.cooler.fault) rating *= 0.35;
      if (cooler.type !== 'block' && !pc.cables.cpufan) rating *= 0.45;
      if (cooler.type === 'aio' && !pc.cables.pumpcable) rating *= 0.3;
      if (cooler.type === 'block') rating *= loopComplete(pc) ? (part(pc.slots.rad.id).rad === 360 ? 1 : 0.85) : 0.15;
    }
    let paste = 1;
    if (pc.paste) {
      if (pc.paste.amount < 0.3) paste = 1.35;
      else if (pc.paste.amount > 0.8) paste = 1.12;
      paste *= part(pc.paste.id).factor;
      if (pc.paste.dried || pc.paste.spent) paste = Math.max(paste, 1.55);
    }
    cpu = 30 + (cpuPower(pc) * (0.2 + 0.8 * load)) / rating * 55 * paste + air + (pc.paste ? 0 : 25 + 35 * load);
  }
  const g = spec(pc, 'gpu');
  let gpu = 24;
  if (g) {
    let rise = 12 + 30 * load + gpuOffset(pc) * 0.5 * load;
    if (pc.slots.gpu.block && loopComplete(pc)) rise = 8 + 16 * load;
    if (pc.slots.gpu.fault === 'deadfan') rise += 16 + 34 * load;
    gpu = 30 + rise + air;
  }
  return { cpu: Math.round(Math.min(118, cpu)), gpu: Math.round(Math.min(118, gpu)) };
}

export function driveConnected(pc, slot) {
  if (!pc.slots[slot]) return false;
  if (M2_SLOTS.includes(slot)) return Boolean(pc.slots.board);
  return Boolean(pc.cables['pwr-' + slot] && pc.cables['data-' + slot]);
}

/** The drive BenchOS starts from, fastest first. */
export function bootDrive(pc) {
  return DRIVE_SLOTS.find((s) => pc.slots[s] && pc.slots[s].os && pc.slots[s].fault !== 'dead' && driveConnected(pc, s)) || null;
}

const fail = (stage, title, detail, code, extra) => ({ ok: false, stage, title, detail, code, beeps: '', warnings: [], ...extra });

/** Press the power button. */
export function boot(pc) {
  const s = pc.slots;
  if (!s.psu || s.psu.fault === 'dead' || !s.board || !pc.cables.atx24) return fail('power', 'Nothing happens', 'No lights and no spinning fans.', '--');
  if (!pc.cables.front) return fail('button', 'The power button does nothing', 'The front of the case is not talking to the board.', '--');
  if (!pc.cables.eps) return fail('cpupower', 'Fans spin, screen stays black', 'The processor gets no power.', '00');
  if (!s.cpu || s.cpu.fault === 'dead') return fail('cpu', 'Fans spin, screen stays black', 'The board cannot find a working processor.', '00');
  const sticks = RAM_SLOTS.filter((x) => s[x]);
  if (!sticks.length || sticks.some((x) => s[x].fault === 'dead')) return fail('ram', 'Beeping and a black screen', 'One long beep and two short ones: a memory problem.', '55', { beeps: 'lss' });
  const cooler = spec(pc, 'cooler');
  if (!cooler) return fail('heat', 'Shuts off after a few seconds', 'The processor is overheating instantly.', 'A2');
  if (cooler.type === 'block' && !loopComplete(pc)) return fail('heat', 'Shuts off after a few seconds', 'The water loop is not pumping, so the processor overheats.', 'A2');
  if (cooler.type === 'aio' && !pc.cables.pumpcable) return fail('heat', 'Shuts off after a minute', 'The pump of the liquid cooler is not running.', 'A2');
  if (cooler.type !== 'block' && !pc.cables.cpufan) return fail('fan', 'CPU fan error', 'The board stops because the CPU fan is not plugged in.', 'FA', { display: true });
  const g = spec(pc, 'gpu');
  if (g && g.conn > 0 && !pc.cables.pcie) return fail('gpupower', 'No picture', 'The graphics card says: please connect the power plugs.', 'D4', { beeps: 'sss' });
  if (g && s.gpu.fault === 'dead') return fail('gpu', 'No signal', 'The fans run but the graphics card never wakes up.', 'D6', { beeps: 'lsss' });
  if (!g && !spec(pc, 'cpu').igpu) return fail('display', 'No signal', 'This processor has no built-in graphics and there is no card.', 'D6', { beeps: 'lsss' });
  if (powerDraw(pc) > spec(pc, 'psu').watts) return fail('overload', 'Cuts out right after starting', 'The parts need more power than the supply can give.', '--');
  const drive = bootDrive(pc);
  if (!drive) return fail('noboot', 'No boot device', 'The board finds no drive with BenchOS on it.', 'B2', { display: true });
  if (s[drive].corrupt) return fail('os', 'BenchOS failed to start', 'The system files are damaged. Reinstall BenchOS.', 'B9', { display: true });
  const warnings = [];
  if (s.board.battery === 'flat') warnings.push({ id: 'cmos', text: 'CMOS checksum error: the clock has reset to 2003.' });
  if (s[drive].virus) warnings.push({ id: 'virus', text: 'Pop-ups everywhere: "YOU WIN A FREE CRUISE".' });
  if (s.gpu && s.gpu.fault === 'artifact') warnings.push({ id: 'artifact', text: 'Coloured squares flicker across the screen.' });
  if (DRIVE_SLOTS.some((d) => s[d] && s[d].fault === 'failing')) warnings.push({ id: 'drive', text: 'Something clicks and files take forever to open.' });
  return { ok: true, stage: 'os', title: 'BenchOS is ready', detail: 'The desktop loads.', code: 'A0', beeps: 's', warnings, drive };
}

/** Run everything flat out. */
export function stress(pc) {
  const b = boot(pc);
  if (!b.ok) return { ok: false, reason: 'It does not start: ' + b.title.toLowerCase() + '.' };
  const t = temps(pc, 1);
  const s = pc.slots;
  const psu = spec(pc, 'psu');
  const bad = (reason) => ({ ok: false, reason, cpu: t.cpu, gpu: t.gpu });
  if (s.psu.fault === 'weak') return bad('The PC shut down under load. The power supply is failing.');
  if (powerDraw(pc) > psu.watts * 0.97) return bad('The PC shut down under load. The power supply is too small.');
  if (RAM_SLOTS.some((x) => s[x] && s[x].fault === 'flaky')) return bad('Blue screen: MEMORY_MANAGEMENT.');
  if (s.gpu && s.gpu.fault === 'artifact') return bad('The screen filled with coloured squares and the driver crashed.');
  const c = spec(pc, 'cpu');
  const stable = c.clock * (1.06 + lottery(s.cpu) + (cpuVolt(pc) - 1.2) * 0.9);
  if (cpuClock(pc) > stable) return bad('Blue screen: WHEA_UNCORRECTABLE_ERROR. The CPU overclock is too high.');
  if (s.gpu && gpuOffset(pc) > 8 + lottery(s.gpu) * 100) return bad('The graphics driver crashed. The GPU overclock is too high.');
  if (t.cpu > 100 || t.gpu > 100) return bad('It overheated and shut down.');
  return { ok: true, reason: 'Stable after a full run.', cpu: t.cpu, gpu: t.gpu };
}

export function stats(pc) {
  const s = pc.slots;
  const ramGB = RAM_SLOTS.reduce((n, x) => n + (s[x] ? part(s[x].id).gb : 0), 0);
  const channelA = Boolean(s.ram1 || s.ram2);
  const channelB = Boolean(s.ram3 || s.ram4);
  let storageGB = 0;
  let ssdGB = 0;
  for (const d of DRIVE_SLOTS) {
    if (!s[d] || s[d].fault === 'dead') continue;
    const p = part(s[d].id);
    storageGB += p.gb;
    if (p.kind !== 'hdd35') ssdGB += p.gb;
  }
  const rgbParts = installed(pc).filter((x) => x.spec.rgb).length;
  return { ramGB, dual: channelA && channelB, storageGB, ssdGB, rgbParts, watts: powerDraw(pc) };
}

/** Framestorm: a graphics-heavy score. */
export function benchmark(pc) {
  const run = stress(pc);
  if (!run.ok) return { ok: false, score: 0, reason: run.reason };
  const c = spec(pc, 'cpu');
  const g = spec(pc, 'gpu');
  const st = stats(pc);
  const speed = Math.min(...RAM_SLOTS.filter((x) => pc.slots[x]).map((x) => part(pc.slots[x].id).speed));
  const memory = (st.dual ? 1 : 0.9) * (0.93 + Math.min(speed, 6400) / 6400 * 0.1) * (st.ramGB < 8 ? 0.85 : 1);
  let cpuScore = c.score * (cpuClock(pc) / c.clock);
  let gpuScore = g ? g.score * (1 + gpuOffset(pc) * 0.008) : 1500;
  if (run.cpu > 90) cpuScore *= 0.82;
  if (g && run.gpu > 88) gpuScore *= 0.9;
  const score = Math.round(memory / (0.8 / gpuScore + 0.2 / cpuScore));
  return { ok: true, score, cpuScore: Math.round(cpuScore * memory), gpuScore: Math.round(gpuScore), cpu: run.cpu, gpu: run.gpu, fps: Math.round(score / 130) };
}

/* ── customer wishes ──────────────────────────────────────────────────── */

export function looseEnds(pc) {
  const out = [];
  for (const s of ALL_SLOTS) if (pc.slots[s] && (pc.screws[s] || 0) < screwTotal(s)) out.push(slotName(s) + ' screws');
  for (const c of requiredCables(pc)) if (!pc.cables[c.id]) out.push(c.label);
  return out;
}

export function evaluate(pc, o) {
  const st = () => stats(pc);
  const r = (met, label) => ({ met: Boolean(met), label: o.label || label });
  switch (o.type) {
    case 'boots': return r(boot(pc).ok, 'Starts and reaches the desktop');
    case 'stable': return r(stress(pc).ok, 'Passes the stress test');
    case 'screws': return r(!looseEnds(pc).length, 'Every screw and cable in place');
    case 'novirus': return r(DRIVE_SLOTS.every((d) => !pc.slots[d] || !pc.slots[d].virus), 'No viruses');
    case 'clean': return r(pc.dust <= (o.max ?? 5), 'Dust blown out');
    case 'tidy': return r(pc.tidy, 'Cables tidied');
    case 'ram': return r(st().ramGB >= o.gb, `At least ${o.gb}GB of memory`);
    case 'dual': return r(st().dual, 'Memory in dual channel');
    case 'storage': return r(o.ssd ? st().ssdGB >= o.gb : st().storageGB >= o.gb, `At least ${o.gb >= 1000 ? o.gb / 1000 + 'TB' : o.gb + 'GB'} of ${o.ssd ? 'solid-state ' : ''}storage`);
    case 'bench': return r(benchmark(pc).score >= o.score, `Framestorm score of ${o.score.toLocaleString('en-US')} or more`);
    case 'temps': { const t = temps(pc, 1); return r(boot(pc).ok && t.cpu <= o.max && (o.cpuOnly || t.gpu <= o.max), o.cpuOnly ? `Processor under ${o.max}°C at full load` : `Under ${o.max}°C at full load`); }
    case 'nofaults': return r(installed(pc).every((x) => !x.item.fault) && (!pc.slots.board || pc.slots.board.battery !== 'flat'), 'No faulty parts left inside');
    case 'data': { const d = bootDrive(pc); return r(d && pc.slots[d].data && !pc.slots[d].fault && spec(pc, d).kind !== 'hdd35', 'Their files moved to a healthy SSD'); }
    case 'wifi': return r(spec(pc, 'pcie1')?.kind === 'wifi' || spec(pc, 'board')?.wifi, 'Wi-Fi');
    case 'card': return r(spec(pc, 'pcie1')?.kind === o.kind, `A ${o.kind} card`);
    case 'rgbparts': return r(st().rgbParts >= o.n, `At least ${o.n} light-up parts`);
    case 'rgb': return r(pc.rgb === o.color && st().rgbParts > 0, `Lights set to ${o.name}`);
    case 'oc': return r(cpuClock(pc) >= o.clock - 0.001 && stress(pc).ok, `Processor stable at ${o.clock.toFixed(1)}GHz or more`);
    case 'loop': return r(loopComplete(pc) && boot(pc).ok, 'A filled, running water loop');
    case 'case': return r(pc.caseId === o.id, `Built in the ${part(o.id).name} case`);
    case 'clock': return r(pc.slots.board && pc.slots.board.battery === 'ok' && pc.clockSet, 'Clock keeps the right time');
    case 'coolant': return r(pc.coolant === o.color && loopComplete(pc), `${o.name} coolant`);
    default: return r(false, o.type);
  }
}
