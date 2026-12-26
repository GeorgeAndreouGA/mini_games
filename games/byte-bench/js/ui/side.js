// The column beside the bench: what you have selected, the job ticket and the
// build list. Everything the 3D view can do can also be done from here.

import { h, button, money, avatar, fill } from './dom.js';
import { part, fullName, COOLANTS } from '../sim/catalog.js';
import * as P from '../sim/pc.js';
import * as C from '../sim/career.js';
import { benchmark, powerDraw, stats } from '../sim/checks.js';

export function specLine(p) {
  switch (p.cat) {
    case 'case': return `Takes ${p.forms.join(', ')}. Cards to ${Math.round(p.maxGpu * 100)}mm, coolers to ${Math.round(p.maxCooler * 100)}mm${p.rad ? `, ${p.rad}mm radiator` : ''}${p.psuForm === 'SFX' ? ', SFX supply' : ''}`;
    case 'board': return `${p.form}, socket ${p.socket}, ${p.ramType} x${p.ramSlots}, M.2 x${p.m2}${p.wifi ? ', Wi-Fi built in' : ''}`;
    case 'cpu': return `Socket ${p.socket}, ${p.clock.toFixed(1)}GHz, ${p.tdp}W${p.oc ? ', unlocked' : ''}${p.igpu ? '' : ', no built-in graphics'}`;
    case 'cooler': return `${p.type === 'air' ? `Air, ${Math.round(p.height * 100)}mm tall` : `Liquid, ${p.rad}mm radiator`}, handles ${p.rating}W`;
    case 'ram': return `${p.type}, ${p.gb}GB, ${p.speed}MHz`;
    case 'gpu': return `${Math.round(p.length * 100)}mm, ${p.power}W, ${p.conn ? p.conn + ' power plug' + (p.conn > 1 ? 's' : '') : 'no extra power'}`;
    case 'storage': return `${p.gb >= 1000 ? p.gb / 1000 + 'TB' : p.gb + 'GB'} ${p.kind === 'm2' ? 'NVMe' : p.kind === 'ssd25' ? 'SATA SSD' : 'hard drive'}, ${p.speed}MB/s`;
    case 'psu': return `${p.form}, ${p.watts}W, ${p.conn} graphics plug${p.conn === 1 ? '' : 's'}`;
    case 'fan': return p.rgb ? 'Lights up' : 'Plain and quiet';
    case 'card': return `${p.kind === 'wifi' ? 'Wireless networking' : p.kind === 'sound' ? 'Better audio' : 'Records video'}`;
    case 'paste': return 'Four applications';
    case 'loop': return p.part === 'cooler' ? `Water block, handles ${p.rating}W` : p.part === 'rad' ? `${p.rad}mm` : 'Water loop part';
    default: return 'Spare';
  }
}

/** Compatible parts on the shelf for a slot, then the ones that will not fit. */
function choices(app, slot) {
  const { s, job } = app;
  const list = s.free
    ? app.catalogFor(slot).map((p) => ({ ref: p.id, p }))
    : C.usable(s, job).map((it) => ({ ref: it.uid, p: part(it.id), it }));
  const relevant = list.filter(({ p }) => app.fits(p, slot));
  return {
    ok: relevant.filter(({ p }) => !P.whyNot(job.pc, slot, p.id)),
    no: relevant.filter(({ p }) => P.whyNot(job.pc, slot, p.id)).map((x) => ({ ...x, why: P.whyNot(job.pc, slot, x.p.id) }))
  };
}

const partButton = (app, c, onclick) => button([h('b', null, `${c.p.brand} ${c.p.name}`), h('small', null, c.it?.used || c.it?.owned ? 'Used. ' : '', specLine(c.p))], onclick, { class: 'choice' });

function slotCard(app, slot) {
  const { s, job } = app;
  const pc = job.pc;
  const it = pc.slots[slot];
  const open = pc.panel === 'open';
  const out = [h('header', null, h('h3', null, P.slotName(slot)), button('×', () => app.select(null), { class: 'x', 'aria-label': 'Clear selection' }))];
  if (!open) return out.concat(h('p', { class: 'note' }, 'Open the side panel to work inside.'), button('Open side panel', () => app.togglePanel(), { class: 'primary' }));

  if (it) {
    const p = part(it.id);
    out.push(h('p', { class: 'partname' }, fullName(it.id)), h('p', { class: 'note' }, specLine(p)));
    const total = P.screwTotal(slot);
    const done = pc.screws[slot] || 0;
    const acts = [];
    if (total) {
      out.push(h('p', { class: done < total ? 'warn' : 'note' }, `Screws: ${done} of ${total}`));
      if (done < total) acts.push(button(s.upgrades.driver ? 'Screw it in' : 'Drive a screw', () => app.screw(slot), { class: 'primary' }));
      if (done > 0) acts.push(button(s.upgrades.driver ? 'Unscrew' : 'Take out a screw', () => app.unscrew(slot)));
    }
    acts.push(button('Remove', () => app.removePart(slot)));
    for (const c of P.requiredCables(pc).filter((c) => c.id !== 'casefans' && c.touches[0] === slot)) {
      acts.push(button((pc.cables[c.id] ? 'Unplug ' : 'Plug in ') + c.label, () => app.toggleCable(c.id), pc.cables[c.id] ? {} : { class: 'primary' }));
    }
    out.push(h('div', { class: 'row' }, acts));
  }

  if (slot === 'cpu' || (slot === 'board' && pc.slots.board)) {
    const acts = [];
    if (!pc.slots.cooler) acts.push(button(pc.latched ? 'Open socket lever' : 'Close socket lever', () => app.toggleLatch()));
    if (pc.slots.cpu) {
      const paste = pc.paste;
      out.push(h('p', { class: paste && !paste.dried && !paste.spent ? 'note' : 'warn' }, 'Thermal paste: ' + (!paste ? 'none yet' : paste.dried || paste.spent ? 'old and crusty, wipe it off' : 'fresh')));
      if (!pc.slots.cooler) {
        if (paste) acts.push(button('Wipe paste off', () => app.wipe()));
        if (!paste) acts.push(button('Apply paste', () => app.startPaste(), { class: 'primary' }));
      }
    }
    out.push(h('div', { class: 'row' }, acts));
  }
  if (slot === 'board' && pc.slots.board) out.push(h('div', { class: 'row' }, button('Replace coin cell', () => app.battery()), button('Fit CPU', () => app.select('cpu'))));
  if (slot === 'gpu' && it && !it.block && (s.free || s.inventory.some((x) => x.id === 'loop-gpublock'))) out.push(button('Fit water block', () => app.gpuBlock()));
  if (slot === 'tubes' && it) {
    out.push(h('p', { class: 'note' }, pc.coolant ? 'Loop is filled.' : 'Loop is dry. Pick a coolant to fill it.'));
    out.push(h('div', { class: 'row' }, pc.coolant ? button('Drain the loop', () => app.drain()) : COOLANTS.map((c) => button(c.name, () => app.fill(c.id), { class: 'swatch', style: `--c:${c.color}` }))));
  }

  if (!it) {
    const { ok, no } = choices(app, slot);
    if (slot === 'cpu' && pc.latched && pc.slots.board) out.push(h('p', { class: 'warn' }, 'Open the socket lever first.'));
    if (ok.length) out.push(h('h4', null, s.free ? 'Choose a part' : 'On your shelf'), h('div', { class: 'choices' }, ok.map((c) => partButton(app, c, () => app.installPart(slot, c.ref)))));
    else out.push(h('p', { class: 'note' }, 'Nothing on your shelf fits here.'));
    if (no.length) out.push(h('details', null, h('summary', null, `${no.length} that will not fit`), no.slice(0, 12).map((c) => h('p', { class: 'note' }, h('b', null, c.p.name + ': '), c.why))));
    if (!s.free) out.push(button('Buy one', () => app.shopFor(slot), { class: 'primary' }));
  }
  return out;
}

function cableCard(app, id) {
  const pc = app.job.pc;
  const c = P.requiredCables(pc).find((x) => x.id === id);
  if (!c) return null;
  return [
    h('header', null, h('h3', null, c.label[0].toUpperCase() + c.label.slice(1)), button('×', () => app.select(null), { class: 'x', 'aria-label': 'Clear selection' })),
    h('p', { class: 'note' }, pc.cables[id] ? 'Plugged in.' : 'Loose. It needs plugging in.'),
    button(pc.cables[id] ? 'Unplug' : 'Plug in', () => app.toggleCable(id), { class: 'primary' })
  ];
}

const GROUPS = [
  ['Board and processor', ['board', 'cpu', 'cooler']],
  ['Memory', P.RAM_SLOTS],
  ['Graphics and cards', ['gpu', 'pcie1']],
  ['Power', ['psu']],
  ['Drives', P.DRIVE_SLOTS],
  ['Cooling', [...P.FAN_SLOTS, 'rad', 'pump', 'tubes']]
];

function buildList(app) {
  const pc = app.job.pc;
  const have = P.availableSlots(pc);
  const rows = [];
  for (const [title, slots] of GROUPS) {
    const mine = slots.filter((x) => have.includes(x));
    if (!mine.length) continue;
    rows.push(h('h4', null, title));
    for (const slot of mine) {
      const it = pc.slots[slot];
      const state = !it ? 'empty' : (pc.screws[slot] || 0) < P.screwTotal(slot) ? 'loose' : 'done';
      rows.push(button([h('i', { class: 'dot ' + state }), h('span', null, P.slotName(slot)), h('small', null, it ? part(it.id).name : 'empty')], () => app.select(slot, true), { class: 'line' + (app.selected === slot ? ' on' : ''), 'data-slot': slot, 'aria-label': `${P.slotName(slot)}: ${it ? part(it.id).name + (state === 'loose' ? ', screws missing' : '') : 'empty'}` }));
    }
  }
  const cables = P.requiredCables(pc);
  if (cables.length) {
    rows.push(h('h4', null, 'Cables'));
    for (const c of cables) rows.push(button([h('i', { class: 'dot ' + (pc.cables[c.id] ? 'done' : 'loose') }), h('span', null, c.label), h('small', null, pc.cables[c.id] ? 'in' : 'loose')], () => app.select('cable:' + c.id, true), { class: 'line' + (app.selected === 'cable:' + c.id ? ' on' : ''), 'data-cable': c.id }));
  }
  return rows;
}

function ticket(app) {
  const { s, job } = app;
  const results = C.progress(job);
  const flip = job.kind === 'flip';
  const left = job.due - s.day;
  const due = flip ? 'No deadline' : left > 0 ? `Due day ${job.due}, ${left} ${left === 1 ? 'day' : 'days'} left` : left === 0 ? 'Due today' : `Late by ${-left} ${left === -1 ? 'day' : 'days'}`;
  const ready = results.every((r) => r.bonus || r.met);
  return h('section', { class: 'ticket', 'aria-label': 'Job ticket' },
    h('header', null, avatar(job.from), h('div', null, h('b', null, job.from.name), h('small', null, job.from.role))),
    h('h3', null, job.subject),
    h('details', { open: app.mailOpen, ontoggle: (e) => { app.mailOpen = e.target.open; } }, h('summary', null, 'Read the email'), job.body.map((p) => h('p', null, p))),
    job.tip ? h('p', { class: 'tip' }, h('b', null, 'Gus: '), job.tip) : null,
    h('ul', { class: 'wishes' }, results.map((r) => h('li', { class: r.met ? 'met' : '' }, h('i', { 'aria-hidden': 'true' }, r.met ? '✓' : ''), h('span', null, r.label, r.bonus ? h('em', null, ' (bonus)') : null), h('span', { class: 'sr' }, r.met ? ' done' : ' not yet')))),
    h('p', { class: 'meta' }, h('span', { class: !flip && left < 0 ? 'late' : '' }, due), h('b', null, flip ? `Worth about ${money(C.resaleValue(job))}` : `Pays ${money(job.pay)}`)),
    job.deposit ? h('p', { class: 'meta' }, h('span', null, `${money(job.deposit)} paid up front`)) : null,
    flip
      ? h('div', { class: 'row' }, button('Sell it', () => app.sell(), { class: ready ? 'primary' : '' }), button('Strip for parts', () => app.strip()))
      : button(ready ? 'Hand it back and get paid' : 'Hand it back', () => app.finish(), { class: ready ? 'primary wide' : 'wide', id: 'finish' })
  );
}

function sandboxCard(app) {
  const pc = app.job.pc;
  const b = benchmark(pc);
  const price = P.installed(pc).reduce((n, x) => n + x.spec.price, part(pc.caseId).price);
  const st = stats(pc);
  return h('section', { class: 'ticket' },
    h('h3', null, 'Your build'),
    h('dl', null,
      h('dt', null, 'Parts cost'), h('dd', null, money(price)),
      h('dt', null, 'Power draw'), h('dd', null, powerDraw(pc) + 'W'),
      h('dt', null, 'Memory'), h('dd', null, st.ramGB + 'GB' + (st.dual ? ', dual channel' : '')),
      h('dt', null, 'Storage'), h('dd', null, st.storageGB >= 1000 ? st.storageGB / 1000 + 'TB' : st.storageGB + 'GB'),
      h('dt', null, 'Framestorm'), h('dd', null, b.ok ? b.score.toLocaleString('en-US') : 'not running')),
    b.ok ? null : h('p', { class: 'note' }, b.reason),
    h('div', { class: 'row' }, button('Save build', () => app.saveBuild(), { class: 'primary' }), button('New case', () => app.newBuild())));
}

export function renderSide(app, root) {
  const { s, job } = app;
  const out = [];
  if (app.pasting) out.push(h('section', { class: 'card paste' }, h('h3', null, 'Thermal paste'), h('p', { class: 'note' }, 'Hold the button to squeeze. Let go inside the green band.'), h('div', { class: 'meter' }, h('b'), h('i', { id: 'paste-level' })), app.pasteButton(), button('Cancel', () => app.cancelPaste())));
  if (app.holding) out.push(h('section', { class: 'card hold' }, h('h3', null, 'In your hand'), h('p', null, fullName(app.holding.id)), h('p', { class: 'note' }, app.ghostSlots().length ? 'Tap a glowing space on the PC, or pick one below.' : 'There is nowhere to put this right now.'), h('div', { class: 'row' }, app.ghostSlots().map((slot) => button(P.slotName(slot), () => app.installPart(slot, app.holding.ref), { class: 'primary' })), button('Put it back', () => app.hold(null)))));

  if (!job) {
    out.push(h('section', { class: 'card' }, h('h3', null, 'The bench is empty'), h('p', { class: 'note' }, s.active.length ? 'Pick a job to work on.' : 'Read your inbox and accept a job.'),
      h('div', { class: 'choices' }, s.active.map((j) => button([h('b', null, j.subject), h('small', null, j.from.name)], () => app.bench(j.id), { class: 'choice' }))),
      button(`Open inbox (${s.inbox.length})`, () => app.open('inbox'), { class: 'primary wide' })));
    return fill(root, out);
  }
  if (!job.pc) {
    const cases = s.free ? app.catalogFor('case').map((p) => ({ ref: p.id, p })) : C.usable(s, job).map((it) => ({ ref: it.uid, p: part(it.id), it })).filter((c) => c.p.cat === 'case');
    out.push(h('section', { class: 'card' }, h('h3', null, 'Start with a case'), cases.length ? h('div', { class: 'choices' }, cases.map((c) => partButton(app, c, () => app.chooseCase(c.ref)))) : h('p', { class: 'note' }, 'You have no case on the shelf.'), s.free ? null : button('Shop for parts', () => app.shopFor('case'), { class: 'primary' })));
    if (!s.free) out.push(ticket(app));
    return fill(root, out);
  }
  if (app.selected) {
    const card = app.selected.startsWith('cable:') ? cableCard(app, app.selected.slice(6)) : slotCard(app, app.selected);
    if (card) out.push(h('section', { class: 'card selection' }, card));
  }
  out.push(s.free ? sandboxCard(app) : ticket(app));
  out.push(h('section', { class: 'card list' }, h('h3', null, 'Build list'), buildList(app)));
  const scroll = root.scrollTop;
  fill(root, out);
  root.scrollTop = scroll;
}
