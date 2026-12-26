// The controller: holds the game, turns taps and clicks into rule actions, and
// redraws the bench and the screens.

import { h, $, fill, button, money, toast } from './dom.js';
import { renderSide } from './side.js';
import { renderWindow } from './windows.js';
import { createMonitor } from './monitor.js';
import { createStage } from '../view/stage.js';
import { slotBox } from '../view/layout.js';
import { PARTS, part, fullName } from '../sim/catalog.js';
import * as P from '../sim/pc.js';
import * as C from '../sim/career.js';
import { boot, temps, powerDraw, workingFans } from '../sim/checks.js';
import { sfx, fans, setVolume, unlock } from '../sound.js';

const SAVE = 'byte-bench:save';
const FREE = 'byte-bench:free';
const BUILDS = 'byte-bench:builds';
const SETTINGS = 'byte-bench:settings';

const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode or full */ } };

const SLOT_CAT = { board: 'board', cpu: 'cpu', cooler: 'cooler', ram: 'ram', m2: 'storage', ssd25: 'storage', hdd35: 'storage', gpu: 'gpu', pcie1: 'card', psu: 'psu', fan: 'fan', rad: 'loop', pump: 'loop', tubes: 'loop', case: 'case' };

const SHOWCASE = () => P.buildPC({ case: 'case-glass', board: 'mb-x5', cpu: 'cpu-n9-590', cooler: 'cool-aio360', ram: ['ram5-32rgb', 'ram5-32rgb'], gpu: 'gpu-870', psu: 'psu-1000', m2: ['m2-2t'], ssd: ['ssd-1t'], fans: ['fan-rgb', 'fan-rgb', 'fan-rgb', 'fan-rgb'], rgb: 'rainbow' });

export function createApp() {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let settings = { volume: 0.7, motion: !reduce, night: false, quality: 'auto' };
  try { settings = { ...settings, ...JSON.parse(read(SETTINGS) || '{}') }; } catch { /* keep defaults */ }
  setVolume(settings.volume);

  const lowPower = (navigator.deviceMemory && navigator.deviceMemory <= 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4 && window.matchMedia?.('(pointer: coarse)').matches);
  const quality = settings.quality === 'auto' ? (lowPower ? 'low' : 'high') : settings.quality;

  const app = {
    mode: 'title', s: null, jobId: null, selected: null, holding: null, powered: false, sweeping: false, pasting: false,
    basket: [], delivery: 'next', mailOpen: false, settings, confirmReset: false, confirmFinish: false,
    get job() { return this.s?.active.find((j) => j.id === this.jobId) || null; }
  };

  const side = $('#side');
  const windowEl = $('#window');
  const titleEl = $('#title');
  const windowState = {};
  let windowName = null;
  let lastFocus = null;

  const stage = createStage($('#view'), {
    quality,
    reducedMotion: () => !app.settings.motion,
    onTap: (hit) => tap(hit),
    isSweeping: () => app.sweeping,
    onSweep: (x, y) => sweep(x, y)
  });
  app.stage = stage;
  const monitor = createMonitor($('#monitor'), app);

  /* ── saving ───────────────────────────────────────────────────────────── */
  function persist() {
    if (!app.s) return;
    if (app.s.free) write(FREE, app.job?.pc ? JSON.stringify(app.job.pc) : null);
    else write(SAVE, C.save(app.s));
  }
  app.hasCareer = () => Boolean(read(SAVE));

  /* ── drawing ──────────────────────────────────────────────────────────── */
  const seedOf = (id) => [...String(id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);

  app.ghostSlots = () => {
    const pc = app.job?.pc;
    if (!pc || !app.holding || pc.panel !== 'open') return [];
    return P.availableSlots(pc).filter((slot) => !P.whyNot(pc, slot, app.holding.id));
  };

  function showBench(anim) {
    const job = app.job;
    if (app.mode === 'title') return;
    stage.show(job?.pc || null, { on: app.powered, selected: app.selected, ghosts: app.ghostSlots(), seed: job ? seedOf(job.id) : 1, anim });
    const pc = job?.pc;
    fans(app.powered && Boolean(pc), pc && app.powered ? Math.min(1, (temps(pc, 0.3).cpu - 30) / 50 + workingFans(pc) * 0.06) : 0);
  }

  function hud() {
    const { s } = app;
    const free = Boolean(s?.free);
    $('#app').classList.toggle('free', free);
    if (!s || free) return;
    const x = C.xpInfo(s);
    $('#s-day').textContent = 'Day ' + s.day;
    $('#s-cash').textContent = money(s.cash);
    $('#s-cash').classList.toggle('red', s.cash < 0);
    $('#s-level').textContent = 'Lv ' + x.level;
    $('#s-xp').style.width = (x.max ? 100 : Math.min(100, (x.into / x.need) * 100)) + '%';
    const rating = C.rating(s);
    $('#s-stars').textContent = '★ ' + (rating ? rating.toFixed(1) : 'new');
    const badge = (id, n) => { const b = $(`[data-window="${id}"] .badge`); b.textContent = n; b.hidden = !n; };
    badge('inbox', s.inbox.length);
    badge('jobs', s.active.length);
    badge('storage', s.inventory.length);
  }

  function toolbar() {
    const pc = app.job?.pc;
    const box = $('#tools');
    if (!pc) return fill(box, app.s && !app.s.free ? button('Open inbox', () => app.open('inbox'), { class: 'tool' }) : null);
    const open = pc.panel === 'open';
    const out = [
      button(open ? 'Close panel' : 'Open panel', () => app.togglePanel(), { class: 'tool' + (open ? ' on' : ''), id: 'tool-panel' }),
      button(app.powered ? 'Screen' : 'Power', () => app.power(), { class: 'tool power' + (app.powered ? ' on' : ''), id: 'tool-power' })
    ];
    if (app.powered) out.push(button('Shut down', () => app.shutDown(), { class: 'tool', id: 'tool-off' }));
    if (pc.dust > 0) out.push(button(app.s.upgrades.duster ? 'Blast dust' : app.sweeping ? 'Stop dusting' : `Air duster (${Math.round(pc.dust)}%)`, () => app.duster(), { class: 'tool' + (app.sweeping ? ' on' : ''), id: 'tool-dust' }));
    const cables = P.requiredCables(pc);
    if (open && app.s.upgrades.cables && cables.length) out.push(button(cables.every((c) => pc.cables[c.id]) ? 'Unplug all' : 'Plug all', () => app.allCables(), { class: 'tool', id: 'tool-plugs' }));
    if (open && cables.length && !pc.tidy && cables.every((c) => pc.cables[c.id])) out.push(button('Tidy cables', () => app.tidy(), { class: 'tool', id: 'tool-tidy' }));
    return fill(box, out);
  }

  /** What to do next, for builds (no spoilers on repairs). */
  function hint() {
    const job = app.job;
    if (app.sweeping) return 'Drag over the PC to blow the dust away.';
    if (app.holding) return 'Tap a glowing space to fit it.';
    if (!job || job.kind !== 'build') return '';
    const pc = job.pc;
    if (!pc) return 'Choose a case to start the build.';
    const s = pc.slots;
    const need = (slot) => (pc.screws[slot] || 0) < P.screwTotal(slot);
    const missingHardware = !s.board || !s.cpu || !s.cooler || !s.psu || !P.RAM_SLOTS.some((x) => s[x]) || !P.DRIVE_SLOTS.some((x) => s[x]);
    if (pc.panel !== 'open' && (missingHardware || !P.allPlugged(pc))) return 'Open the side panel.';
    if (!s.board) return 'Fit the motherboard.';
    if (need('board')) return 'Screw the motherboard down.';
    if (!s.cpu) return pc.latched ? 'Open the socket lever.' : 'Seat the processor.';
    if (!pc.latched) return 'Close the socket lever.';
    if (!s.cooler) return pc.paste ? 'Fit the CPU cooler.' : 'Put thermal paste on the processor.';
    if (need('cooler')) return 'Screw the cooler down.';
    if (!P.RAM_SLOTS.some((x) => s[x])) return 'Fit the memory: slots A2 and B2.';
    if (!P.DRIVE_SLOTS.some((x) => s[x])) return 'Fit a drive.';
    if (!s.psu) return 'Fit the power supply.';
    if (!s.gpu && !part(s.cpu.id).igpu) return 'This processor needs a graphics card.';
    const loose = P.ALL_SLOTS.find((x) => s[x] && need(x));
    if (loose) return `Screw in the ${P.slotName(loose).toLowerCase()}.`;
    if (!P.allPlugged(pc)) return 'Plug in the loose cables (yellow rings).';
    const b = boot(pc);
    if (!b.ok) return b.stage === 'noboot' ? 'Press Power, then install BenchOS.' : `It will not start: ${b.title.toLowerCase()}.`;
    if (C.progress(job).every((r) => r.bonus || r.met)) return 'Everything on the ticket is done. Hand it back.';
    return 'Press Power and check it, then run what the ticket asks for.';
  }

  function render(anim) {
    if (app.mode === 'title') return;
    hud();
    renderSide(app, side);
    toolbar();
    const tip = hint();
    $('#hint').textContent = tip;
    $('#hint').hidden = !tip;
    showBench(anim);
    if (windowName) renderWindow(app, windowEl, windowName, windowState);
  }
  app.render = render;

  /* ── windows ──────────────────────────────────────────────────────────── */
  app.open = (name, state = {}) => {
    for (const k of Object.keys(windowState)) delete windowState[k];
    Object.assign(windowState, state);
    if (!windowName) lastFocus = document.activeElement;
    windowName = name;
    app.confirmReset = false;
    windowEl.hidden = false;
    renderWindow(app, windowEl, name, windowState);
    windowEl.querySelector('.window-body').scrollTop = 0;
    windowEl.querySelector('.window-close').focus({ preventScroll: true });
    sfx('click');
  };
  app.redraw = (patch = {}) => { Object.assign(windowState, patch); if (windowName) renderWindow(app, windowEl, windowName, windowState); };
  app.close = () => { windowName = null; windowEl.hidden = true; lastFocus?.focus?.({ preventScroll: true }); render(); };

  /* ── helpers for actions ──────────────────────────────────────────────── */
  function say(r, sound, anim) {
    if (!r.ok) { toast(r.reason, 'bad'); sfx('error'); render(); return false; }
    if (sound) sfx(sound);
    persist();
    render(anim);
    return true;
  }
  // Hands off a running computer.
  function powerOffFirst() {
    if (!app.powered) return;
    app.powered = false;
    monitor.hide();
    fans(false);
    stage.monitor(['BYTE BENCH', 'Harbour Street']);
    toast('Powered off before touching anything.');
  }
  const hardware = (fn) => { powerOffFirst(); app.confirmFinish = false; return fn(app.job.pc); };

  app.changed = (message, kind) => {
    if (message) toast(message, kind);
    persist();
    render();
  };
  app.mirror = (lines, bg, fg) => stage.monitor(lines, bg, fg);
  app.scored = (score) => {
    window.HubScores?.report('byte-bench', score, { variant: 'bench', label: 'Framestorm', unit: 'pts', order: 2 });
  };

  app.fits = (p, slot) => P.fitsSlot(p, slot);
  app.catalogFor = (slot) => (slot === 'case' ? PARTS.filter((p) => p.cat === 'case') : PARTS.filter((p) => P.fitsSlot(p, slot)));

  app.select = (what, look) => {
    app.selected = what;
    app.pasting = false;
    if (look && app.job?.pc && what) {
      const L = stage.rig?.L;
      if (L && !what.startsWith('cable:')) {
        const b = slotBox(L, what);
        stage.focus(b.center.clone().multiplyScalar(0.75).setY((b.center.y + L.h / 2) / 2), Math.max(6.2, Math.max(b.size.x, b.size.y) * 3.4) * (window.innerWidth < 700 ? 1.25 : 1));
      }
    } else if (!what) stage.home();
    render();
    if (what) side.scrollTop = 0;
  };

  function tap(hit) {
    if (app.mode === 'title') return;
    if (!hit) { if (app.selected) app.select(null); return; }
    if (hit.kind === 'power') { app.power(); return; }
    if (hit.kind === 'panel') { app.togglePanel(); return; }
    if (hit.kind === 'screw') { app.screw(hit.slot); return; }
    if (hit.kind === 'ghost') { app.installPart(hit.slot, app.holding.ref); return; }
    if (hit.kind === 'cable') {
      const id = hit.id;
      if (!app.job.pc.cables[id]) app.toggleCable(id); else app.select('cable:' + id);
      return;
    }
    sfx('click');
    app.select(hit.slot);
  }

  /* ── bench actions ────────────────────────────────────────────────────── */
  app.togglePanel = () => {
    const pc = app.job?.pc;
    if (!pc) return;
    pc.panel = pc.panel === 'open' ? 'closed' : 'open';
    if (pc.panel === 'closed') { app.selected = null; app.pasting = false; stage.home(); }
    say({ ok: true }, 'place');
  };
  app.screw = (slot) => {
    const r = hardware((pc) => (app.s.upgrades.driver ? P.screwAll(pc, slot) : P.screw(pc, slot)));
    say(r, 'screw');
  };
  app.unscrew = (slot) => say(hardware((pc) => (app.s.upgrades.driver ? P.unscrewAll(pc, slot) : P.unscrew(pc, slot))), 'screw');
  app.removePart = (slot) => {
    const r = hardware(() => C.removeToStorage(app.s, app.job, slot));
    if (r.ok) app.selected = slot;
    say(r, 'pull', { slot, type: 'out' });
  };
  app.installPart = (slot, ref) => {
    const r = hardware(() => C.installFromStorage(app.s, app.job, slot, ref));
    if (r.ok) { app.holding = null; app.selected = slot; }
    say(r, slot.startsWith('ram') ? 'snap' : 'place', { slot, type: 'in' });
  };
  app.chooseCase = (ref) => {
    const r = C.chooseCase(app.s, app.job, ref);
    if (r.ok) { app.job.pc.panel = 'open'; stage.setView('side'); }
    say(r, 'place');
  };
  app.toggleCable = (id) => {
    const r = hardware((pc) => (pc.cables[id] ? P.unplug(pc, id) : P.plug(pc, id)));
    say(r, app.job.pc.cables[id] ? 'plug' : 'pull');
  };
  app.allCables = () => {
    const r = hardware((pc) => {
      const all = P.requiredCables(pc);
      const off = all.every((c) => pc.cables[c.id]);
      let last = { ok: true };
      for (const c of all) if (Boolean(pc.cables[c.id]) === off) last = off ? P.unplug(pc, c.id) : P.plug(pc, c.id);
      return last;
    });
    say(r, 'plug');
  };
  app.tidy = () => { if (say(hardware((pc) => P.tidyCables(pc)), 'pull')) toast('Cables tidied.', 'good'); };
  app.toggleLatch = () => say(hardware((pc) => P.latch(pc, !pc.latched)), 'snap');
  app.wipe = () => say(hardware((pc) => P.wipePaste(pc)), 'pull');
  app.battery = () => {
    const spare = app.s.free ? 'battery' : C.usable(app.s, app.job).find((x) => x.id === 'battery' && !x.fault && !x.used)?.uid;
    if (!spare) { toast('You need a new coin cell. The shop has them under Spares.', 'bad'); return; }
    if (say(hardware(() => C.batteryFromStorage(app.s, app.job, spare)), 'snap')) toast('New coin cell fitted. Set the clock in BIOS.', 'good');
  };
  app.gpuBlock = () => {
    const ref = app.s.free ? 'loop-gpublock' : app.s.inventory.find((x) => x.id === 'loop-gpublock')?.uid;
    say(hardware(() => C.gpuBlockFromStorage(app.s, app.job, ref)), 'place', { slot: 'gpu', type: 'in' });
  };
  app.fill = (color) => say(hardware((pc) => P.fill(pc, color)), 'squish');
  app.drain = () => say(hardware((pc) => P.drain(pc)), 'squish');

  app.hold = (what) => {
    app.holding = what;
    if (what && app.job?.pc) {
      powerOffFirst();
      app.job.pc.panel = 'open';
      app.selected = null;
      if (!app.ghostSlots().length) {
        const slot = P.availableSlots(app.job.pc).find((s) => P.fitsSlot(part(what.id), s));
        if (slot) toast(P.whyNot(app.job.pc, slot, what.id) || 'No space for that right now.', 'bad');
      }
    }
    render();
  };

  /* paste: press and hold to squeeze */
  let squeeze = null;
  let amount = 0;
  function pasteRef() {
    return app.s.free ? 'paste-std' : (C.usable(app.s, app.job).find((x) => x.id === 'paste-pro') || C.usable(app.s, app.job).find((x) => x.id === 'paste-std'))?.uid;
  }
  function lay(value) {
    const ref = pasteRef();
    app.pasting = false;
    if (say(hardware(() => C.pasteFromStorage(app.s, app.job, ref, value)), 'squish')) {
      toast(value < 0.3 ? 'That was stingy.' : value > 0.8 ? 'Far too much paste.' : 'A perfect pea of paste.', value < 0.3 || value > 0.8 ? 'bad' : 'good');
    }
  }
  app.startPaste = () => {
    if (!pasteRef()) { toast('No thermal paste on the shelf. Buy a tube.', 'bad'); return; }
    if (app.s.upgrades.paste) { lay(0.55); return; }
    app.pasting = true;
    amount = 0;
    render();
  };
  app.cancelPaste = () => { clearInterval(squeeze); squeeze = null; app.pasting = false; render(); };
  app.pasteButton = () => {
    const start = (e) => {
      e.preventDefault();
      if (squeeze) return;
      sfx('squish');
      squeeze = setInterval(() => {
        amount = Math.min(1, amount + 0.022);
        const bar = $('#paste-level');
        if (bar) bar.style.width = amount * 100 + '%';
      }, 40);
    };
    const stop = () => {
      if (!squeeze) return;
      clearInterval(squeeze);
      squeeze = null;
      lay(amount);
    };
    return button('Hold to squeeze', null, {
      class: 'primary wide squeeze', id: 'squeeze',
      onpointerdown: start, onpointerup: stop, onpointerleave: stop, onpointercancel: stop,
      onkeydown: (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) start(e); },
      onkeyup: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); stop(); } }
    });
  };

  /* dust */
  app.duster = () => {
    const pc = app.job?.pc;
    if (!pc) return;
    powerOffFirst();
    if (pc.panel !== 'open') { pc.panel = 'open'; toast('Panel opened for dusting.'); }
    if (app.s.upgrades.duster) { P.cleanDust(pc, 100); toast('Spotless.', 'good'); say({ ok: true }, 'air'); return; }
    app.sweeping = !app.sweeping;
    say({ ok: true }, 'click');
  };
  let lastAir = 0;
  function sweep(x, y) {
    const pc = app.job?.pc;
    if (!pc) return;
    const r = stage.sweep(x, y);
    if (performance.now() - lastAir > 350) { sfx('air'); lastAir = performance.now(); }
    if (!r) return;
    pc.dust0 = pc.dust0 ?? pc.dust;
    pc.swept = [...(pc.swept || []), ...r.removed];
    pc.dust = r.total ? Math.round((pc.dust0 * r.left) / r.total) : 0;
    if (r.left < r.total * 0.05) {
      pc.dust = 0;
      delete pc.swept;
      delete pc.dust0;
      app.sweeping = false;
      toast('All the dust is gone.', 'good');
      say({ ok: true });
      return;
    }
    if (r.removed.length) { persist(); toolbar(); renderSide(app, side); }
  }

  /* power and the screen */
  app.power = () => {
    const pc = app.job?.pc;
    if (!pc) return;
    app.sweeping = false;
    if (app.powered) { monitor.resume(); return; }
    const b = boot(pc);
    app.powered = !['power', 'button'].includes(b.stage);
    render();
    monitor.start();
    if (['heat', 'overload'].includes(b.stage)) setTimeout(() => { if (app.powered && app.job?.pc === pc && !boot(pc).ok) { app.powered = false; fans(false); sfx('zap'); render(); } }, 2400);
  };
  app.shutDown = () => {
    app.powered = false;
    monitor.hide();
    stage.monitor(['BYTE BENCH', 'Harbour Street']);
    say({ ok: true }, 'click');
  };
  $('#monitor-back').addEventListener('click', () => { monitor.hide(); render(); });
  $('#monitor-off').addEventListener('click', () => app.shutDown());

  /* ── jobs, money, shop ────────────────────────────────────────────────── */
  app.bench = (id) => {
    if (app.jobId !== id) {
      app.powered = false;
      monitor.hide();
      stage.monitor(['BYTE BENCH', 'Harbour Street']);
    }
    app.jobId = id;
    Object.assign(app, { selected: null, holding: null, sweeping: false, pasting: false, mailOpen: false, confirmFinish: false });
    stage.setView('side');
    render();
  };
  app.accept = (id) => {
    const r = C.accept(app.s, id);
    if (!r.ok) { toast(r.reason, 'bad'); sfx('error'); persist(); app.redraw({ mail: null }); hud(); return; }
    sfx('place');
    persist();
    app.close();
    app.bench(r.job.id);
    app.mailOpen = false;
    toast(r.job.pc ? 'On the bench.' : r.job.gives ? 'The parts are on your shelf.' : 'Deposit received. Order the parts.', 'good');
  };
  app.decline = (id) => { say(C.decline(app.s, id), 'click'); app.redraw({ mail: null }); };

  app.addToBasket = (id) => { app.basket.push(id); sfx('click'); app.redraw(); };
  app.removeFromBasket = (i) => { app.basket.splice(i, 1); app.redraw(); };
  app.order = () => {
    const r = C.order(app.s, app.basket, app.delivery);
    if (!r.ok) { toast(r.reason, 'bad'); sfx('error'); return; }
    app.basket = [];
    toast(C.DELIVERY[app.delivery].days ? `Ordered. Arrives day ${app.s.day + C.DELIVERY[app.delivery].days}: press End day.` : 'The courier just dropped it off.', 'good');
    say(r, 'cash');
  };
  app.shopFor = (slot) => {
    const cat = slot === 'case' ? 'case' : SLOT_CAT[P.slotKind(slot)];
    app.open('shop', { tab: 'new', cat, fit: true });
  };
  app.buyUsed = (id) => { const r = C.buyUsed(app.s, id); if (say(r, 'cash')) toast('Bought. It arrives in two days.', 'good'); };
  app.buyScrap = (id) => {
    const r = C.buyScrap(app.s, id);
    if (!r.ok) { toast(r.reason, 'bad'); sfx('error'); return; }
    sfx('cash');
    persist();
    app.close();
    app.bench(r.job.id);
    toast('Hauled onto the bench.', 'good');
  };
  app.sellPart = (uid) => { const r = C.sell(app.s, uid); if (say(r, 'cash')) toast('Sold for ' + money(r.value), 'good'); };
  app.buyUpgrade = (id) => say(C.buyUpgrade(app.s, id), 'cash');

  function afterClose(r) {
    app.powered = false;
    app.confirmFinish = false;
    monitor.hide();
    fans(false);
    stage.monitor(['BYTE BENCH', 'Harbour Street']);
    app.jobId = app.s.active[0]?.id || null;
    Object.assign(app, { selected: null, holding: null, sweeping: false, pasting: false });
    persist();
    window.HubScores?.report('byte-bench', app.s.stats.jobs + app.s.stats.flips, { variant: 'jobs', label: 'Career', unit: 'jobs', order: 1 });
    render();
    sfx(r.success === false ? 'error' : r.levelUp ? 'win' : 'cash');
    app.open('report', { report: r });
  }
  app.finish = () => {
    const ready = C.progress(app.job).every((x) => x.bonus || x.met);
    if (!ready && !app.confirmFinish) {
      app.confirmFinish = true;
      toast('Not finished: they will not pay. Press again to hand it back anyway.', 'bad');
      return;
    }
    const r = C.finish(app.s, app.jobId);
    if (!r.ok) { toast(r.reason, 'bad'); return; }
    afterClose(r);
  };
  app.sell = () => {
    const r = C.sellPC(app.s, app.jobId);
    if (!r.ok) { toast(r.reason, 'bad'); sfx('error'); return; }
    afterClose(r);
  };
  app.strip = () => { if (say(C.scrapJob(app.s, app.jobId), 'pull')) { app.jobId = app.s.active[0]?.id || null; toast('Parts are on your shelf.'); render(); } };

  $('#end-day').addEventListener('click', () => {
    if (!app.s || app.s.free) return;
    const events = C.endDay(app.s);
    if (app.jobId && !app.job) app.jobId = app.s.active[0]?.id || null;
    sfx('mail');
    toast(`Day ${app.s.day}.`);
    for (const e of events) toast(e.text, e.type === 'lost' || e.type === 'rent' ? 'bad' : 'good');
    persist();
    render();
  });

  /* ── free build ───────────────────────────────────────────────────────── */
  app.saveBuild = () => {
    let list = [];
    try { list = JSON.parse(read(BUILDS) || '[]'); } catch { list = []; }
    const pc = app.job.pc;
    const name = `${part(pc.caseId).name}, ${pc.slots.cpu ? fullName(pc.slots.cpu.id) : 'no processor'}`;
    list = [{ name, pc }, ...list].slice(0, 6);
    write(BUILDS, JSON.stringify(list));
    toast('Build saved.', 'good');
    render();
  };
  app.savedBuilds = () => { try { return JSON.parse(read(BUILDS) || '[]'); } catch { return []; } };
  app.loadBuild = (pc) => {
    const copy = structuredClone(pc);
    let top = 0;
    Object.values(copy.slots).forEach((it) => { if (it && it.uid > top) top = it.uid; });
    P.setUidSeq(top + 1);
    app.job.pc = copy;
    app.powered = false;
    stage.setView('side');
    persist();
    render();
  };
  app.newBuild = () => {
    powerOffFirst();
    app.job.pc = null;
    Object.assign(app, { selected: null, holding: null });
    persist();
    render();
  };

  /* ── title, modes, settings ───────────────────────────────────────────── */
  function applySettings() {
    setVolume(app.settings.volume);
    document.body.classList.toggle('still', !app.settings.motion);
    document.body.classList.toggle('night', app.settings.night);
    stage.setNight(app.settings.night);
  }
  app.setSetting = (k, v) => {
    app.settings[k] = v;
    write(SETTINGS, JSON.stringify(app.settings));
    applySettings();
    showBench();
  };

  app.toTitle = () => {
    persist();
    app.mode = 'title';
    windowName = null;
    windowEl.hidden = true;
    monitor.hide();
    fans(false);
    Object.assign(app, { powered: false, selected: null, holding: null, sweeping: false, pasting: false });
    titleEl.hidden = false;
    document.body.classList.add('at-title');
    $('#continue').hidden = !app.hasCareer();
    $('#new-career').classList.toggle('primary', !app.hasCareer());
    stage.setIdle(true);
    stage.show(SHOWCASE(), { on: true, markers: false });
    stage.resize();
    stage.setView('side');
  };

  function enter(mode) {
    unlock();
    app.mode = mode;
    titleEl.hidden = true;
    document.body.classList.remove('at-title');
    stage.setIdle(false);
    Object.assign(app, { powered: false, selected: null, holding: null, sweeping: false, pasting: false, basket: [] });
    stage.monitor(['BYTE BENCH', 'Harbour Street']);
    requestAnimationFrame(() => { stage.resize(); stage.setView('side'); });
  }

  app.newCareer = () => {
    enter('career');
    app.s = C.newCareer((Date.now() % 1e9) >>> 0);
    app.jobId = null;
    persist();
    render();
    app.open('inbox');
    toast('Gus left you the shop. Your first email is waiting.', 'good');
  };
  app.continueCareer = () => {
    let s = null;
    try { s = C.load(read(SAVE)); } catch { s = null; }
    if (!s) { toast('That save could not be read.', 'bad'); return; }
    enter('career');
    app.s = s;
    app.jobId = s.active[0]?.id || null;
    render();
  };
  app.freeBuild = () => {
    enter('free');
    app.s = C.newSandbox();
    let pc = null;
    try { pc = JSON.parse(read(FREE) || 'null'); } catch { pc = null; }
    app.s.active = [{ id: 'free', kind: 'free', pc: null, objectives: [] }];
    app.jobId = 'free';
    if (pc && pc.caseId) app.loadBuild(pc);
    render();
  };
  app.resetCareer = () => {
    write(SAVE, null);
    app.confirmReset = false;
    app.s = null;
    app.toTitle();
    toast('Career erased.');
  };

  $('#continue').addEventListener('click', () => app.continueCareer());
  $('#new-career').addEventListener('click', () => {
    const b = $('#new-career');
    if (app.hasCareer() && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Erase the old career and start?'; return; }
    delete b.dataset.sure;
    b.textContent = 'New career';
    app.newCareer();
  });
  $('#free-build').addEventListener('click', () => app.freeBuild());
  $('#title-help').addEventListener('click', () => app.open('help'));
  $('#title-settings').addEventListener('click', () => app.open('settings'));
  $('#gear').addEventListener('click', () => app.open('settings'));
  for (const b of document.querySelectorAll('[data-window]')) b.addEventListener('click', () => app.open(b.dataset.window, b.dataset.window === 'shop' && app.job?.pc ? { cat: 'ram' } : {}));
  $('#saved-btn').addEventListener('click', () => {
    const list = app.savedBuilds();
    if (!list.length) { toast('No saved builds yet.'); return; }
    app.selected = null;
    render();
    side.prepend(h('section', { class: 'card' }, h('h3', null, 'Saved builds'), h('div', { class: 'choices' }, list.map((x) => button([h('b', null, x.name), h('small', null, powerDraw(x.pc) + 'W')], () => app.loadBuild(x.pc), { class: 'choice' })))));
    side.scrollTop = 0;
  });
  windowEl.querySelector('.window-close').addEventListener('click', () => app.close());
  windowEl.addEventListener('pointerdown', (e) => { if (e.target === windowEl) app.close(); });
  for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => stage.setView(b.dataset.view));
  for (const b of document.querySelectorAll('[data-zoom]')) b.addEventListener('click', () => stage.zoom(Number(b.dataset.zoom)));

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (windowName) app.close();
    else if (monitor.visible) { monitor.hide(); render(); }
    else if (app.pasting) app.cancelPaste();
    else if (app.holding) app.hold(null);
    else if (app.selected) app.select(null);
  });
  const resize = () => stage.resize();
  new ResizeObserver(resize).observe($('#stage-wrap'));
  window.addEventListener('resize', resize);
  window.addEventListener('pointerdown', unlock, { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) fans(false); else if (app.powered) showBench(); });

  applySettings();
  app.toTitle();
  return app;
}
