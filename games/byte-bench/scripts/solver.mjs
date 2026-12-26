// A bot technician. It plays jobs using only what a player can do, so the build
// fails if any mission or random job cannot be finished, or loses money.

import * as C from '../js/sim/career.js';
import * as P from '../js/sim/pc.js';
import * as S from '../js/sim/software.js';
import { part, PARTS } from '../js/sim/catalog.js';
import { benchmark, temps, evaluate, powerDraw } from '../js/sim/checks.js';
import { STORY, generate, machineFor, JOB_TYPES, jobTypeLevel } from '../js/sim/jobs.js';
import { rng } from '../js/sim/rng.js';

const must = (r, what) => { if (!r.ok) throw new Error(what + ': ' + r.reason); return r; };

function acquire(s, id, job) {
  const spare = s.inventory.find((x) => x.id === id && !x.fault && (!x.job || x.job === job?.id));
  if (spare) return spare.uid;
  const r = must(C.order(s, [id], 'next'), 'order ' + id);
  s.orders.pop();
  s.inventory.push(...r.items);
  s.spent = (s.spent || 0) + r.total;
  return r.items[0].uid;
}
const unlocked = (s, cat) => PARTS.filter((p) => p.cat === cat && p.lvl <= C.level(s)).sort((a, b) => a.price - b.price);

function unplugFor(pc, slot) {
  for (const c of P.requiredCables(pc)) if (pc.cables[c.id] && c.touches.includes(slot) && c.id !== 'casefans') must(P.unplug(pc, c.id), 'unplug');
}

/** Take a part out, along with whatever is stacked on it. */
function pull(s, job, slot) {
  const pc = job.pc;
  if (!pc.slots[slot]) return;
  if (['rad', 'pump', 'cooler'].includes(slot) && pc.coolant && (slot !== 'cooler' || part(pc.slots.cooler.id).type === 'block')) must(P.drain(pc), 'drain');
  if (slot === 'gpu' && pc.slots.gpu.block && pc.coolant) must(P.drain(pc), 'drain');
  if (pc.slots.tubes && (slot === 'rad' || slot === 'pump' || (slot === 'cooler' && part(pc.slots.cooler.id).type === 'block') || (slot === 'gpu' && pc.slots.gpu.block))) pull(s, job, 'tubes');
  if (slot === 'cpu') { pull(s, job, 'cooler'); if (pc.latched) must(P.latch(pc, false), 'lever'); }
  unplugFor(pc, slot);
  while (pc.screws[slot]) must(P.unscrew(pc, slot), 'unscrew');
  must(C.removeToStorage(s, job, slot), 'remove ' + slot);
}

function put(s, job, slot, id) {
  const pc = job.pc;
  const p = part(id);
  if (slot === 'cpu' && pc.latched) must(P.latch(pc, false), 'lever');
  if (slot === 'cooler') {
    if (!pc.latched) must(P.latch(pc, true), 'lever');
    if (!pc.paste || pc.paste.dried || pc.paste.spent) must(C.pasteFromStorage(s, job, acquire(s, 'paste-std'), 0.55), 'paste');
  }
  if (p.type === 'aio' || slot === 'rad') for (const f of P.FAN_SLOTS) if (f[3] === 'T') pull(s, job, f);
  must(C.installFromStorage(s, job, slot, acquire(s, id, job)), 'install ' + id);
}

function swap(s, job, slot, id) {
  if (slot === 'cpu') { const cooler = job.pc.slots.cooler?.id; pull(s, job, 'cpu'); put(s, job, 'cpu', id); if (cooler) put(s, job, 'cooler', cooler); return; }
  pull(s, job, slot);
  put(s, job, slot, id);
}

function finishUp(job) {
  const pc = job.pc;
  for (const slot of P.ALL_SLOTS) if (pc.slots[slot] && P.screwTotal(slot)) P.screwAll(pc, slot);
  for (const c of P.requiredCables(pc)) P.plug(pc, c.id);
}

/* ── planning a machine from scratch ──────────────────────────────────── */
export function planBuild(s, objectives) {
  const want = (type) => objectives.find((o) => o.type === type);
  const needLoop = want('loop');
  const needRgb = want('rgbparts')?.n || (want('rgb') ? 1 : 0);
  const ssd = objectives.find((o) => o.type === 'storage')?.gb || 0;
  const cases = unlocked(s, 'case').filter((c) => !want('case') || c.id === want('case').id);
  const gpus = unlocked(s, 'gpu');
  const cpus = unlocked(s, 'cpu').filter((c) => c.lvl >= 1);
  let best = null;
  for (const cpu of cpus) {
    for (const gpu of gpus) {
      for (const box of cases) {
        if (gpu.length > box.maxGpu) continue;
        const board = unlocked(s, 'board').find((b) => b.socket === cpu.socket && box.forms.includes(b.form));
        if (!board) continue;
        const ramList = unlocked(s, 'ram').filter((r) => r.type === board.ramType && r.gb >= 8 && (!needRgb || needRgb < 2 || r.rgb || r.gb >= 8));
        const rams = [ramList.find((r) => !r.rgb), ramList.find((r) => r.rgb)].filter(Boolean);
        if (!rams.length) continue;
        const coolers = needLoop ? [part('loop-cpublock')] : unlocked(s, 'cooler').filter((c) => (c.type === 'air' ? c.height <= box.maxCooler : box.rad >= c.rad));
        for (const ram of rams) {
          for (const cooler of coolers) {
            const rec = { case: box.id, board: board.id, cpu: cpu.id, cooler: cooler.id, ram: [ram.id, ram.id], gpu: gpu.id, m2: ssd > 1000 ? ['m2-2t'] : ['m2-1t'] };
            if (rec.m2.some((id) => part(id).lvl > C.level(s))) rec.m2 = ['m2-1t', 'm2-1t'].slice(0, board.m2);
            if (needLoop) Object.assign(rec, { rad: box.rad === 360 ? 'loop-rad360' : 'loop-rad240', pump: 'loop-pump', tubes: 'loop-tubes', coolant: 'cyan', gblock: true });
            const mounts = box.fans.F + box.fans.R + (needLoop || cooler.type === 'aio' ? 0 : box.fans.T);
            const lights = [ram.rgb ? 2 : 0, gpu.rgb ? 1 : 0, cooler.rgb ? 1 : 0].reduce((a, b) => a + b, 0);
            const rgbFans = Math.max(0, needRgb - lights);
            if (rgbFans > mounts) continue;
            rec.fans = Array.from({ length: Math.min(mounts, Math.max(3, rgbFans)) }, (_, i) => (i < rgbFans ? 'fan-rgb' : 'fan-120'));
            const watts = 35 + cpu.tdp + gpu.power + 70;
            const psu = unlocked(s, 'psu').find((p) => p.form === box.psuForm && p.watts >= watts * 1.2 && p.conn >= gpu.conn);
            if (!psu) continue;
            rec.psu = psu.id;
            const price = C.cartTotal(s, [rec.case, rec.board, rec.cpu, rec.cooler, ...rec.ram, rec.gpu, rec.psu, ...rec.m2, ...rec.fans], 'next');
            if (best && price >= best.price) continue;
            let pc;
            try { pc = P.buildPC(rec); } catch { continue; }
            const rgbGoal = want('rgb');
            if (rgbGoal) pc.rgb = rgbGoal.color;
            const colour = want('coolant');
            if (colour) pc.coolant = colour.color;
            if (objectives.every((o) => evaluate(pc, o).met)) best = { recipe: rec, price };
          }
        }
      }
    }
  }
  return best;
}

function buildIt(s, job) {
  const gifts = s.inventory.filter((x) => x.job === job.id);
  let rec;
  if (gifts.length) {
    const g = (cat) => gifts.filter((x) => part(x.id).cat === cat).map((x) => x.id);
    rec = { case: g('case')[0], board: g('board')[0], cpu: g('cpu')[0], cooler: g('cooler')[0], ram: g('ram'), psu: g('psu')[0], ssd: g('storage'), fans: g('fan') };
  } else {
    const plan = planBuild(s, job.objectives);
    if (!plan) throw new Error('no parts at level ' + C.level(s) + ' can satisfy this build');
    rec = plan.recipe;
  }
  const from = (id) => gifts.find((x) => x.id === id && s.inventory.includes(x))?.uid ?? acquire(s, id);
  must(C.chooseCase(s, job, from(rec.case)), 'case');
  const pc = job.pc;
  pc.panel = 'open';
  const fit = (slot, id) => must(C.installFromStorage(s, job, slot, from(id)), 'install ' + id);
  fit('board', rec.board);
  must(P.latch(pc, false), 'lever');
  fit('cpu', rec.cpu);
  must(P.latch(pc, true), 'lever');
  must(C.pasteFromStorage(s, job, from('paste-std'), 0.55), 'paste');
  fit('cooler', rec.cooler);
  (rec.ram || []).forEach((id, i) => fit(['ram2', 'ram4'][i], id));
  (rec.m2 || []).forEach((id, i) => fit(P.M2_SLOTS[i], id));
  (rec.ssd || []).forEach((id, i) => fit(P.SSD_SLOTS[i], id));
  fit('psu', rec.psu);
  if (rec.gpu) fit('gpu', rec.gpu);
  if (rec.gblock) must(C.gpuBlockFromStorage(s, job, acquire(s, 'loop-gpublock')), 'gpu block');
  if (rec.rad) { fit('rad', rec.rad); fit('pump', rec.pump); fit('tubes', rec.tubes); }
  const mounts = P.availableSlots(pc).filter((x) => x.startsWith('fan'));
  (rec.fans || []).forEach((id, i) => fit(mounts[i], id));
  finishUp(job);
  const colour = job.objectives.find((o) => o.type === 'coolant');
  if (rec.rad) must(P.fill(pc, colour ? colour.color : 'cyan'), 'fill');
  const drive = S.connectedDrives(pc)[0];
  must(S.installOS(pc, drive), 'install OS');
}

/* ── repairing and upgrading ──────────────────────────────────────────── */
function fixRam(s, job, gb) {
  const pc = job.pc;
  const board = part(pc.slots.board.id);
  const have = () => P.RAM_SLOTS.reduce((n, x) => n + (pc.slots[x] ? part(pc.slots[x].id).gb : 0), 0);
  if (have() >= gb && (P.RAM_SLOTS.filter((x) => pc.slots[x]).length > 1)) return;
  const slots = board.ramSlots === 4 ? ['ram2', 'ram4', 'ram1', 'ram3'] : ['ram2', 'ram4'];
  for (const slot of slots) {
    const filled = P.RAM_SLOTS.filter((x) => pc.slots[x]).length;
    if (have() >= gb && filled >= 2) return;
    if (pc.slots[slot] && have() >= gb) continue;
    const need = Math.max(gb - have(), 0) || 8;
    const options = unlocked(s, 'ram').filter((r) => r.type === board.ramType);
    const stick = options.find((r) => r.gb >= Math.ceil(gb / 2)) || options.find((r) => r.gb >= need);
    if (pc.slots[slot]) { if (part(pc.slots[slot].id).gb >= gb / 2) continue; swap(s, job, slot, stick.id); } else put(s, job, slot, stick.id);
  }
}

function tryBench(s, job, score) {
  const pc = job.pc;
  if (benchmark(pc).score >= score) return;
  const box = part(pc.caseId);
  const options = unlocked(s, 'gpu').filter((g) => g.length <= box.maxGpu);
  for (const g of options) {
    const copy = structuredClone(pc);
    copy.slots.gpu = P.makeItem(g.id);
    copy.cables.pcie = true;
    copy.slots.psu = P.makeItem('psu-1000');
    if (benchmark(copy).score < score) continue;
    const watts = powerDraw(copy);
    const psu = part(pc.slots.psu.id);
    if (psu.watts < watts * 1.15 || psu.conn < g.conn) {
      const better = unlocked(s, 'psu').find((p) => p.form === box.psuForm && p.watts >= watts * 1.2 && p.conn >= g.conn);
      if (!better) continue;
      swap(s, job, 'psu', better.id);
    }
    if (pc.slots.gpu) swap(s, job, 'gpu', g.id); else put(s, job, 'gpu', g.id);
    return;
  }
  throw new Error('no graphics card reaches ' + score);
}

function cool(s, job, max) {
  P.cleanDust(job.pc, 100);
  const pc = job.pc;
  if (!pc.paste || pc.paste.dried || pc.paste.spent) {
    const id = pc.slots.cooler.id;
    pull(s, job, 'cooler');
    must(P.wipePaste(pc), 'wipe');
    put(s, job, 'cooler', id);
  }
  finishUp(job);
  pc.tidy = true;
  const hot = () => temps(pc, 1).cpu > max;
  for (const slot of P.availableSlots(pc).filter((x) => x.startsWith('fan'))) if (hot() && !pc.slots[slot]) put(s, job, slot, 'fan-120');
  if (!hot()) return;
  const box = part(pc.caseId);
  for (const c of unlocked(s, 'cooler').filter((x) => (x.type === 'air' ? x.height <= box.maxCooler : box.rad >= x.rad))) {
    const copy = structuredClone(pc);
    copy.slots.cooler = P.makeItem(c.id);
    copy.cables.cpufan = true; copy.cables.pumpcable = true;
    if (temps(copy, 1).cpu <= max) { swap(s, job, 'cooler', c.id); return; }
  }
  throw new Error('nothing cools it below ' + max);
}

function fitLoop(s, job) {
  const pc = job.pc;
  const box = part(pc.caseId);
  pull(s, job, 'cooler');
  if (pc.paste) must(P.wipePaste(pc), 'wipe');
  put(s, job, 'cooler', 'loop-cpublock');
  put(s, job, 'rad', box.rad === 360 ? 'loop-rad360' : 'loop-rad240');
  put(s, job, 'pump', 'loop-pump');
  put(s, job, 'tubes', 'loop-tubes');
  finishUp(job);
}

export function solve(s, job) {
  if (job.kind === 'build') { buildIt(s, job); }
  const pc = job.pc;
  pc.panel = 'open';
  const goals = [...job.objectives, ...(job.bonus || [])];
  const want = (type) => goals.find((o) => o.type === type);

  // Broken parts first.
  if (pc.slots.board.battery === 'flat') must(C.batteryFromStorage(s, job, acquire(s, 'battery')), 'battery');
  if (want('data') && P.HDD_SLOTS.some((x) => pc.slots[x])) {
    const from = P.HDD_SLOTS.find((x) => pc.slots[x]);
    put(s, job, 'ssd1', unlocked(s, 'storage').find((d) => d.kind === 'ssd25').id);
    finishUp(job);
    must(S.cloneDrive(pc, from, 'ssd1'), 'clone');
    pull(s, job, from);
  }
  for (const slot of P.ALL_SLOTS) {
    const it = pc.slots[slot];
    if (!it || !it.fault) continue;
    swap(s, job, slot, it.id);
  }
  const ram = want('ram');
  if (ram) fixRam(s, job, ram.gb);
  else if (want('dual')) fixRam(s, job, 16);
  const store = want('storage');
  if (store && job.kind !== 'build') {
    if (!evaluate(pc, store).met) {
      const free = P.availableSlots(pc).filter((x) => (x.startsWith('ssd') || x.startsWith('m2')) && !pc.slots[x]);
      const drive = unlocked(s, 'storage').find((d) => d.gb >= 1000 && free.some((x) => P.slotKind(x) === d.kind));
      put(s, job, free.find((x) => P.slotKind(x) === drive.kind), drive.id);
    }
    finishUp(job);
    if (!evaluate(pc, store).met) throw new Error('storage short');
  }
  if (want('wifi') && !evaluate(pc, want('wifi')).met) put(s, job, 'pcie1', 'card-wifi');
  if (want('card')) put(s, job, 'pcie1', 'card-' + want('card').kind);
  finishUp(job);
  if (want('loop') && !evaluate(pc, want('loop')).met) fitLoop(s, job);
  const coolant = want('coolant');
  if (coolant && pc.coolant !== coolant.color) { if (pc.coolant) must(P.drain(pc), 'drain'); must(P.fill(pc, coolant.color), 'fill'); }
  else if (want('loop') && !pc.coolant) must(P.fill(pc, 'cyan'), 'fill');
  if (want('bench') && job.kind !== 'build') { tryBench(s, job, want('bench').score); finishUp(job); }
  const rgbParts = want('rgbparts');
  if (rgbParts && !evaluate(pc, rgbParts).met) {
    for (const slot of P.availableSlots(pc).filter((x) => x.startsWith('fan'))) {
      if (evaluate(pc, rgbParts).met) break;
      if (pc.slots[slot] && part(pc.slots[slot].id).rgb) continue;
      if (pc.slots[slot]) swap(s, job, slot, 'fan-rgb'); else put(s, job, slot, 'fan-rgb');
    }
    finishUp(job);
  }
  const t = want('temps');
  if (t && job.kind !== 'build') cool(s, job, t.max);
  const clean = want('clean');
  if (clean) P.cleanDust(pc, 100);
  finishUp(job);
  if (S.canReachSetup(pc) && !S.connectedDrives(pc).some((d) => pc.slots[d].os)) must(S.installOS(pc, S.connectedDrives(pc)[0]), 'OS');
  if (want('novirus')) must(S.removeViruses(pc), 'antivirus');
  if (want('clock')) must(S.setClock(pc), 'clock');
  if (want('rgb')) must(S.setRgb(pc, want('rgb').color), 'rgb');
  const oc = want('oc');
  if (oc) for (const volt of [1.2, 1.25, 1.3, 1.35]) { must(S.tune(pc, { clock: oc.clock, volt }), 'tune'); if (evaluate(pc, oc).met) break; }
  if (want('tidy')) must(P.tidyCables(pc), 'tidy');
  pc.panel = 'closed';
}

/* ── whole games ──────────────────────────────────────────────────────── */
function runJob(s, offerId, label, log) {
  s.spent = 0;
  const job = must(C.accept(s, offerId), 'accept').job;
  solve(s, job);
  const r = C.finish(s, job.id);
  if (!r.success) throw new Error('unmet: ' + r.results.filter((x) => !x.met).map((x) => x.label).join('; '));
  if (r.stars < 5) throw new Error('only ' + r.stars + ' stars: ' + r.results.filter((x) => !x.met).map((x) => x.label).join('; '));
  if (s.spent >= job.pay) throw new Error(`loses money: parts $${s.spent}, pay $${job.pay}`);
  log.margins.push({ label, pay: job.pay, spent: s.spent });
}

export function playStory(seed, cash = 1e6) {
  const s = C.newCareer(seed);
  s.cash = cash;
  const log = { done: 0, failed: [], margins: [], fillers: 0, levels: [], cash: [] };
  for (const mission of STORY) {
    try {
      let guard = 0;
      while (!s.inbox.some((o) => o.id === mission.id)) {
        if (guard++ > 60) throw new Error('never arrived (level ' + C.level(s) + ')');
        C.endDay(s);
        const filler = s.inbox.find((o) => !o.story && o.type !== 'scam');
        if (filler && C.level(s) < mission.lvl) { runJob(s, filler.id, filler.type, log); log.fillers++; }
      }
      log.levels.push(C.level(s));
      log.cash.push(`${mission.id} day ${s.day} lv ${C.level(s)} $${s.cash}`);
      runJob(s, mission.id, mission.id, log);
      log.done++;
    } catch (e) {
      log.failed.push(mission.id + ': ' + e.message);
      break;
    }
  }
  log.state = s;
  return log;
}

export function playRandom(seeds = 40) {
  const log = { failed: [], margins: [], made: {} };
  for (const type of JOB_TYPES) {
    for (let i = 0; i < seeds; i++) {
      const lv = Math.min(15, jobTypeLevel(type) + (i % 9));
      const s = C.newCareer(1000 + i);
      s.xp = C.LEVELS[lv - 1];
      s.cash = 1e6;
      const offer = generate(rng(i * 977 + type.length * 31 + 5), type, lv, i);
      if (!offer) continue;
      offer.sent = s.day;
      s.inbox = [offer];
      log.made[type] = (log.made[type] || 0) + 1;
      try { runJob(s, offer.id, type, log); } catch (e) { log.failed.push(`${type} level ${lv} seed ${i}: ${e.message}`); }
    }
    if (!log.made[type]) log.failed.push(type + ': never generated');
  }
  return log;
}

export { machineFor, rng };
