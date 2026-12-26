// The business around the bench: money, days, the inbox, orders, storage,
// reviews, levels, upgrades and saving. Everything here is plain data so it can
// be saved as JSON and played through by a bot under node.

import { part, PARTS } from './catalog.js';
import * as P from './pc.js';
import { evaluate, boot, stress, benchmark } from './checks.js';
import { STORY, storyById, storyOffer, generate, machineFor, JOB_TYPES, jobTypeLevel } from './jobs.js';
import { rng, int, pick } from './rng.js';

export const LEVELS = [0, 80, 200, 360, 560, 820, 1140, 1520, 1960, 2480, 3080, 3760, 4520, 5360, 6300];
export const level = (s) => LEVELS.filter((x) => s.xp >= x).length;
export function xpInfo(s) {
  const lv = level(s);
  const from = LEVELS[lv - 1];
  const to = LEVELS[lv];
  return { level: lv, max: !to, into: s.xp - from, need: to ? to - from : 1 };
}

export const DELIVERY = {
  express: { name: 'Courier, right now', fee: 35, days: 0 },
  next: { name: 'Tomorrow morning', fee: 8, days: 1 },
  economy: { name: 'Slow post, 3 days', fee: 0, days: 3 }
};
export const deliveryFee = (s, id) => (id === 'express' && s.upgrades.courier ? 8 : DELIVERY[id].fee);

export const UPGRADES = [
  { id: 'driver', name: 'Electric screwdriver', price: 220, lvl: 2, blurb: 'One tap drives or removes every screw on a part.' },
  { id: 'duster', name: 'Air compressor', price: 150, lvl: 2, blurb: 'Blasts all the dust out in one go.' },
  { id: 'postcard', name: 'Diagnostic card', price: 120, lvl: 2, blurb: 'Shows what a dead PC is complaining about, and why.' },
  { id: 'paste', name: 'Paste stencil', price: 160, lvl: 3, blurb: 'A perfect blob every time.' },
  { id: 'cables', name: 'Cable kit', price: 180, lvl: 3, blurb: 'Plug or unplug every lead at once.' },
  { id: 'shelf1', name: 'Back-room shelving', price: 320, lvl: 3, blurb: 'Hold two more jobs at once.' },
  { id: 'courier', name: 'Courier account', price: 300, lvl: 4, blurb: 'Same-day delivery for the price of next-day.' },
  { id: 'sign', name: 'Neon shop sign', price: 420, lvl: 5, blurb: 'More people write in, and they pay 10% more.' },
  { id: 'shelf2', name: 'Storeroom', price: 900, lvl: 7, blurb: 'Two more job spaces again.' }
];
export const jobSlots = (s) => 2 + (s.upgrades.shelf1 ? 2 : 0) + (s.upgrades.shelf2 ? 2 : 0);
export const CREDIT = 300;

export const MILESTONES = [
  { id: 'first', name: 'Open for business', text: 'Finish your first job', reward: 25, test: (s) => s.stats.jobs >= 1 },
  { id: 'ten', name: 'Word gets around', text: 'Finish 10 jobs', reward: 150, test: (s) => s.stats.jobs >= 10 },
  { id: 'fifty', name: 'Harbour institution', text: 'Finish 50 jobs', reward: 600, test: (s) => s.stats.jobs >= 50 },
  { id: 'build', name: 'From a bare case', text: 'Deliver a PC you built from scratch', reward: 100, test: (s) => s.stats.builds >= 1 },
  { id: 'builds5', name: 'Assembly line', text: 'Deliver 5 scratch builds', reward: 350, test: (s) => s.stats.builds >= 5 },
  { id: 'stars', name: 'Five star service', text: 'Earn 10 five star reviews', reward: 200, test: (s) => s.stats.fiveStar >= 10 },
  { id: 'loop', name: 'Plumber', text: 'Deliver a water-cooled PC', reward: 250, test: (s) => s.stats.loops >= 1 },
  { id: 'flip', name: 'One person\'s junk', text: 'Sell a PC you fixed up from the scrapyard', reward: 100, test: (s) => s.stats.flips >= 1 },
  { id: 'rich', name: 'Comfortable', text: 'Earn $10,000 in total', reward: 500, test: (s) => s.stats.earned >= 10000 },
  { id: 'lv10', name: 'Master technician', text: 'Reach level 10', reward: 500, test: (s) => level(s) >= 10 },
  { id: 'story', name: 'The Harbour Expo', text: 'Finish the whole story', reward: 1500, test: (s) => Boolean(s.done.s18) }
];

const no = (reason) => ({ ok: false, reason });
const yes = (extra) => ({ ok: true, ...extra });
const roll = (s) => rng((s.seed + Math.imul(++s.serial, 2654435761)) >>> 0);

export function newCareer(seed) {
  const s = {
    v: 1, seed: seed >>> 0, serial: 0, day: 1, cash: 600, xp: 0,
    inbox: [], active: [], done: {}, inventory: [], orders: [], market: [], scrap: [],
    upgrades: {}, milestones: {}, reviews: [],
    stats: { jobs: 0, builds: 0, fiveStar: 0, earned: 0, flips: 0, loops: 0, bestBench: 0 }
  };
  unlockStory(s);
  refreshMarket(s);
  refreshScrap(s);
  return s;
}

/** Free build: endless parts, no money, no clock. */
export function newSandbox() {
  return { free: true, seed: 1, serial: 0, inventory: [], upgrades: { driver: true, duster: true, postcard: true, cables: true }, stats: { bestBench: 0 }, active: [] };
}

export function rating(s) {
  const last = s.reviews.slice(-15);
  return last.length ? last.reduce((n, r) => n + r.stars, 0) / last.length : 0;
}

/* ── shop, storage, market ────────────────────────────────────────────── */
export function cartTotal(s, ids, delivery) { return ids.reduce((n, id) => n + part(id).price, 0) + (ids.length ? deliveryFee(s, delivery) : 0); }

export function order(s, ids, delivery = 'next') {
  if (!ids.length) return no('The basket is empty.');
  const lv = level(s);
  const locked = ids.map(part).find((p) => p.lvl > lv);
  if (locked) return no(`${locked.brand} ${locked.name} unlocks at level ${locked.lvl}.`);
  const total = cartTotal(s, ids, delivery);
  if (s.cash - total < -CREDIT) return no(`You cannot afford that: the supplier only lends you $${CREDIT}.`);
  s.cash -= total;
  const items = ids.map((id) => P.makeItem(id));
  const days = DELIVERY[delivery].days;
  if (!days) s.inventory.push(...items);
  else s.orders.push({ items, due: s.day + days });
  return yes({ total, items });
}

export function buyUsed(s, listingId) {
  const i = s.market.findIndex((m) => m.id === listingId);
  if (i < 0) return no('Somebody else bought it.');
  const m = s.market[i];
  if (s.cash - m.price < -CREDIT) return no('You cannot afford that.');
  s.cash -= m.price;
  s.market.splice(i, 1);
  s.orders.push({ items: [P.makeItem(m.partId, { used: true, fault: m.fault })], due: s.day + 2 });
  return yes({ total: m.price });
}

export function sellValue(it) {
  const p = part(it.id);
  if (it.fault) return Math.max(1, Math.round(p.price * 0.05));
  return Math.max(1, Math.round(p.price * (it.used || it.owned ? 0.45 : 0.6)));
}

export function sell(s, uid) {
  const i = s.inventory.findIndex((x) => x.uid === uid);
  if (i < 0) return no('That is not on the shelf.');
  const it = s.inventory[i];
  if (it.job) return no('That belongs to a job you are still working on.');
  const value = sellValue(it);
  s.inventory.splice(i, 1);
  s.cash += value;
  return yes({ value });
}

/** Parts on the shelf that may be used on this job. */
export const usable = (s, job) => s.inventory.filter((x) => !x.job || x.job === job?.id);

// In free build the "shelf" is the whole catalogue: refs are part ids.
function take(s, job, ref) {
  if (s.free) return { item: P.makeItem(ref) };
  const i = s.inventory.findIndex((x) => x.uid === ref);
  if (i < 0) return { reason: 'That is not on the shelf.' };
  const it = s.inventory[i];
  if (it.job && it.job !== job?.id) return { reason: 'That belongs to another job.' };
  return { item: it, commit: () => s.inventory.splice(i, 1) };
}

function store(s, job, it) {
  if (s.free) return;
  if (it.owned === 'customer') it.job = job.id;
  s.inventory.push(it);
}

export function chooseCase(s, job, ref) {
  if (job.pc) return no('This job already has a case.');
  const t = take(s, job, ref);
  if (!t.item) return no(t.reason);
  if (part(t.item.id).cat !== 'case') return no('That is not a case.');
  t.commit?.();
  job.pc = P.createPC(t.item.id);
  job.caseItem = t.item;
  return yes();
}

export function installFromStorage(s, job, slot, ref) {
  const t = take(s, job, ref);
  if (!t.item) return no(t.reason);
  const r = P.install(job.pc, slot, t.item);
  if (r.ok) { t.commit?.(); delete t.item.job; }
  return r;
}

export function removeToStorage(s, job, slot) {
  const r = P.remove(job.pc, slot);
  if (r.ok) {
    const it = r.item;
    if (it.block) { it.block = false; store(s, job, P.makeItem('loop-gpublock', it.owned ? { owned: it.owned } : {})); }
    store(s, job, it);
  }
  return r;
}

export function pasteFromStorage(s, job, ref, amount) {
  const t = take(s, job, ref);
  if (!t.item) return no(t.reason);
  if (part(t.item.id).cat !== 'paste') return no('That is not thermal paste.');
  const r = P.applyPaste(job.pc, amount, t.item.id);
  if (r.ok && !s.free) {
    t.item.uses -= 1;
    if (t.item.uses <= 0) t.commit();
  }
  return r;
}

export function batteryFromStorage(s, job, ref) {
  const t = take(s, job, ref);
  if (!t.item) return no(t.reason);
  const r = P.swapBattery(job.pc, t.item);
  if (r.ok) { t.commit?.(); r.item.owned = job.pc.slots.board.owned; store(s, job, r.item); }
  return r;
}

export function gpuBlockFromStorage(s, job, ref) {
  const t = take(s, job, ref);
  if (!t.item) return no(t.reason);
  const r = P.fitGpuBlock(job.pc, t.item);
  if (r.ok) t.commit?.();
  return r;
}

export const unplug = (s, job, id) => P.unplug(job.pc, id);
export const unscrew = (s, job, slot) => P.unscrew(job.pc, slot);

/* ── jobs ─────────────────────────────────────────────────────────────── */
export function accept(s, offerId) {
  const i = s.inbox.findIndex((o) => o.id === offerId);
  if (i < 0) return no('That email has gone.');
  const offer = s.inbox[i];
  if (offer.type === 'scam') {
    s.inbox.splice(i, 1);
    const lost = Math.min(Math.max(s.cash, 0), 60);
    s.cash -= lost;
    return no(`It was a scam. The "activation fee" of $${lost} is gone, and so are they.`);
  }
  if (s.active.length >= jobSlots(s)) return no('No room: finish a job first, or buy shelving.');
  s.inbox.splice(i, 1);
  const job = { ...offer, pc: machineFor(offer), due: s.day + offer.days, accepted: s.day };
  if (s.upgrades.sign && !job.story) job.pay = Math.round(job.pay * 1.1 / 5) * 5;
  s.active.push(job);
  s.cash += job.deposit;
  if (offer.gives) for (const id of offer.gives) s.inventory.push(P.makeItem(id, { job: job.id, owned: 'customer' }));
  return yes({ job });
}

export function decline(s, offerId) {
  const i = s.inbox.findIndex((o) => o.id === offerId);
  if (i < 0) return no('That email has gone.');
  if (s.inbox[i].story) return no('This one can wait in your inbox until you are ready.');
  s.inbox.splice(i, 1);
  return yes();
}

/** Where the job stands, wish by wish. */
export function progress(job) {
  if (!job.pc) return job.objectives.map((o) => ({ label: evaluate(P.createPC('case-mesh'), o).label, met: false }))
    .concat((job.bonus || []).map((o) => ({ label: evaluate(P.createPC('case-mesh'), o).label, met: false, bonus: true })));
  return [
    ...job.objectives.map((o) => evaluate(job.pc, o)),
    evaluate(job.pc, { type: 'screws' }),
    ...(job.bonus || []).map((o) => ({ ...evaluate(job.pc, o), bonus: true }))
  ];
}

const REVIEWS = {
  5: ['Perfect. Better than the day I bought it.', 'Fast, tidy, fair. I am telling everyone.', 'Wizardry. Actual wizardry.'],
  4: ['Very good work, just one small thing I noticed.', 'Does the job. Happy.'],
  3: ['It works. I expected a bit more.', 'Fine, eventually.'],
  2: ['Took ages and I am not sure about it.'],
  1: ['It is no better than when I brought it in.', 'I want my afternoon back.']
};

export function finish(s, jobId) {
  const i = s.active.findIndex((j) => j.id === jobId);
  if (i < 0) return no('No such job.');
  const job = s.active[i];
  if (job.kind === 'flip') return no('This one is yours: sell it instead.');
  if (job.pc) job.pc.panel = 'closed';
  const results = progress(job);
  const success = Boolean(job.pc) && results.every((r) => r.bonus || r.met);
  const late = s.day > job.due;
  const before = level(s);
  let stars = 1;
  let pay = 0;
  let tip = 0;
  let refund = 0;
  let xp = 0;
  if (success) {
    stars = Math.max(1, 5 - results.filter((r) => r.bonus && !r.met).length - (late ? 2 : 0));
    pay = Math.round(job.pay * (late ? 0.75 : 1)) - job.deposit;
    if (stars === 5 && !job.story) tip = Math.round(job.pay * 0.08);
    xp = Math.round(job.xp * (stars >= 4 ? 1 : 0.7));
    s.cash += pay + tip;
    s.stats.earned += pay + tip + job.deposit;
    s.stats.jobs += 1;
    if (job.kind === 'build') s.stats.builds += 1;
    if (stars === 5) s.stats.fiveStar += 1;
    if (job.pc.slots.tubes) s.stats.loops += 1;
    if (job.story) s.done[job.story] = true;
  } else {
    refund = job.deposit;
    s.cash -= refund;
  }
  s.xp += xp;
  const r = roll(s);
  const review = { stars, text: pick(r, REVIEWS[stars]), from: job.from.name, day: s.day };
  s.reviews.push(review);
  const returned = closeJob(s, job, success);
  s.active.splice(i, 1);
  if (success) unlockStory(s);
  const milestones = checkMilestones(s);
  return yes({ success, stars, pay, tip, refund, xp, late, results, review, returned, milestones, levelUp: level(s) > before ? level(s) : 0, deposit: job.deposit });
}

// Who keeps what when the customer leaves.
function closeJob(s, job, success) {
  const returned = [];
  const inPc = job.pc ? P.installed(job.pc) : [];
  if (!success && job.pc) {
    // Your own parts come back off their machine.
    for (const x of inPc) if (!x.item.owned) s.inventory.push(x.item);
    if (job.caseItem && !job.caseItem.owned) s.inventory.push(job.caseItem);
  }
  s.inventory = s.inventory.filter((it) => {
    if (it.job !== job.id) return true;
    const p = part(it.id);
    if (p.cat === 'paste' && success) { delete it.job; delete it.owned; return true; }
    // Leftovers from a gift box go home; old parts stay if you replaced them
    // with something better or they are broken.
    const upgraded = success && (it.fault || inPc.some((x) => x.spec.cat === p.cat && !x.item.owned && x.spec.price > p.price));
    if (upgraded) { delete it.job; delete it.owned; it.used = true; return true; }
    returned.push(it.id);
    return false;
  });
  return returned;
}

/* ── scrapyard flips ──────────────────────────────────────────────────── */
export function buyScrap(s, id) {
  const i = s.scrap.findIndex((x) => x.id === id);
  if (i < 0) return no('That one has gone.');
  if (s.active.length >= jobSlots(s)) return no('No room: finish a job first, or buy shelving.');
  const l = s.scrap[i];
  if (s.cash - l.price < 0) return no('The scrapyard only takes cash.');
  s.cash -= l.price;
  s.scrap.splice(i, 1);
  const pc = machineFor(l);
  for (const x of P.installed(pc)) { delete x.item.owned; x.item.used = true; }
  const job = {
    id: l.id, type: 'flip', kind: 'flip', pc, paid: l.price,
    from: { name: 'Scrapyard find', role: 'Yours now', hue: 90 }, subject: l.title,
    body: ['Sold as seen. Make it start, survive the stress test and close it up, then sell it from this ticket.'],
    objectives: [{ type: 'boots' }, { type: 'stable' }], bonus: [{ type: 'clean', max: 5 }, { type: 'tidy' }], due: Infinity, deposit: 0
  };
  s.active.push(job);
  return yes({ job });
}

export function resaleValue(job) {
  const parts = P.installed(job.pc).filter((x) => !x.item.fault).reduce((n, x) => n + x.spec.price, part(job.pc.caseId).price);
  const good = progress(job).filter((r) => r.bonus && r.met).length;
  return Math.round((parts * 0.8 + 30) * (1 + good * 0.05) / 5) * 5;
}

export function sellPC(s, jobId) {
  const i = s.active.findIndex((j) => j.id === jobId);
  if (i < 0 || s.active[i].kind !== 'flip') return no('No PC of yours to sell.');
  const job = s.active[i];
  job.pc.panel = 'closed';
  const results = progress(job);
  if (!results.every((r) => r.bonus || r.met)) return no('Nobody will buy it like this: it has to start, pass the stress test and have every screw and cable in.');
  const value = resaleValue(job);
  const before = level(s);
  s.cash += value;
  s.xp += 80;
  s.stats.flips += 1;
  s.stats.earned += value;
  s.active.splice(i, 1);
  const milestones = checkMilestones(s);
  return yes({ value, profit: value - job.paid, xp: 80, milestones, levelUp: level(s) > before ? level(s) : 0 });
}

export function scrapJob(s, jobId) {
  // Give up on a flip: strip it for parts.
  const i = s.active.findIndex((j) => j.id === jobId);
  if (i < 0 || s.active[i].kind !== 'flip') return no('No PC of yours there.');
  for (const x of P.installed(s.active[i].pc)) s.inventory.push(x.item);
  s.active.splice(i, 1);
  return yes();
}

/* ── the calendar ─────────────────────────────────────────────────────── */
export const rent = (s) => 80 + (jobSlots(s) - 2) * 15 + Math.min(level(s), 10) * 4;

export function endDay(s) {
  const events = [];
  s.day += 1;
  const arrived = s.orders.filter((o) => o.due <= s.day);
  s.orders = s.orders.filter((o) => o.due > s.day);
  for (const o of arrived) s.inventory.push(...o.items);
  const n = arrived.reduce((a, o) => a + o.items.length, 0);
  if (n) events.push({ type: 'delivery', text: `${n} ${n === 1 ? 'part' : 'parts'} delivered.` });
  for (const job of [...s.active]) {
    if (job.kind !== 'flip' && s.day > job.due + 3) {
      finishAsLost(s, job);
      events.push({ type: 'lost', text: `${job.from.name} gave up waiting and took their PC back.` });
    }
  }
  const fresh = s.inbox.filter((o) => o.story || s.day - o.sent < 3);
  s.inbox = fresh;
  unlockStory(s);
  events.push(...newOffers(s));
  if (s.day % 7 === 0) {
    const due = rent(s);
    s.cash -= due;
    events.push({ type: 'rent', text: `Rent and power: -$${due}.` });
    if (s.cash < -CREDIT) {
      s.cash += 200;
      events.push({ type: 'gus', text: 'Gus slipped $200 under the door. "Do not make me do that twice."' });
    }
  }
  refreshMarket(s);
  if (s.day % 3 === 1) refreshScrap(s);
  return events;
}

function finishAsLost(s, job) {
  const i = s.active.indexOf(job);
  s.cash -= job.deposit;
  s.reviews.push({ stars: 1, text: 'Never got it finished.', from: job.from.name, day: s.day });
  closeJob(s, job, false);
  s.active.splice(i, 1);
}

function unlockStory(s) {
  const lv = level(s);
  for (const m of STORY) {
    if (s.done[m.id] || m.lvl > lv || !m.needs.every((n) => s.done[n])) continue;
    if (s.inbox.some((o) => o.id === m.id) || s.active.some((j) => j.id === m.id)) continue;
    s.inbox.unshift({ ...storyOffer(m), sent: s.day });
  }
}

function newOffers(s) {
  const events = [];
  const lv = level(s);
  const want = (s.day < 3 ? 1 : 2) + (s.upgrades.sign ? 1 : 0) + (lv >= 6 ? 1 : 0);
  const types = JOB_TYPES.filter((t) => jobTypeLevel(t) <= lv);
  let added = 0;
  const casual = () => s.inbox.filter((o) => !o.story).length;
  // There is always at least one job that needs no parts, so an empty wallet is never a dead end.
  if (s.day > 1 && !s.inbox.some((o) => o.type === 'virus' || o.type === 'clean')) {
    const o = offerOf(s, pick(roll(s), ['virus', 'clean']), lv);
    if (o) { s.inbox.push(o); added++; }
  }
  for (let tries = 0; tries < 30 && added < want && casual() < 6; tries++) {
    const o = offerOf(s, pick(roll(s), types), lv);
    if (!o || s.inbox.some((x) => x.type === o.type) || s.active.some((x) => x.subject === o.subject)) continue;
    s.inbox.push(o);
    added++;
  }
  if (s.day % 9 === 4) s.inbox.push({ ...SCAM, id: 'scam' + s.day, sent: s.day });
  if (added) events.push({ type: 'mail', text: `${added} new ${added === 1 ? 'email' : 'emails'}.` });
  return events;
}

export function offerOf(s, type, lv) {
  const r = roll(s);
  const o = generate(r, type, lv, s.serial);
  if (o) o.sent = s.day;
  return o;
}

const SCAM = {
  type: 'scam', kind: 'scam', from: { name: 'PRlZE CENTRE', role: 'definitely.real.deals', hue: 55 },
  subject: 'CONGRATULATI0NS technician!!! Free graphics cards',
  body: ['Dear Valued Winer,', 'You are selected to recieve 12 (twelve) Kestrel K9 cards. Only pay small activation fee of $60 today. Act in next 4 minutes.'],
  objectives: [], bonus: [], pay: 0, deposit: 0, xp: 0, days: 1
};

function refreshMarket(s) {
  const r = roll(s);
  const lv = level(s);
  const pool = PARTS.filter((p) => p.lvl <= lv + 1 && !['case', 'misc', 'paste', 'loop'].includes(p.cat));
  s.market = [];
  for (let i = 0; i < 6; i++) {
    const p = pick(r, pool);
    let fault = null;
    if (r() < 0.14) fault = { psu: 'weak', ram: 'flaky', gpu: 'artifact', storage: 'failing', cooler: 'dead', fan: 'dead' }[p.cat] || 'dead';
    s.market.push({ id: 'u' + s.serial + '-' + i, partId: p.id, price: Math.max(2, Math.round(p.price * (0.45 + r() * 0.18))), fault });
  }
}

function refreshScrap(s) {
  const lv = level(s);
  s.scrap = [];
  for (let tries = 0; tries < 20 && s.scrap.length < 3; tries++) {
    const r = roll(s);
    const type = pick(r, ['deadPsu', 'ramFault', 'clean', 'overheat', 'deadGpu', 'cmos']);
    const o = generate(r, type, Math.max(lv, 4), s.serial);
    if (!o || !o.recipe) continue;
    const working = [o.recipe.case, o.recipe.board, o.recipe.cpu, o.recipe.cooler, o.recipe.psu, o.recipe.gpu, ...(o.recipe.ram || []), ...(o.recipe.ssd || []), ...(o.recipe.m2 || []), ...(o.recipe.hdd || []), ...(o.recipe.fans || [])]
      .filter(Boolean).reduce((n, id) => n + part(id).price, 0);
    s.scrap.push({
      id: 'f' + s.serial, title: pick(r, ['Skip rescue', 'Office clear-out', 'Garage sale tower', 'Untested, as is', 'Flooded flat, dried out']),
      recipe: o.recipe, faults: o.faults, driedPaste: o.driedPaste, battery: o.battery, price: Math.round(working * (0.45 + int(r, 0, 10) / 100) / 5) * 5,
      clue: { deadPsu: 'No signs of life.', ramFault: 'Seller says it "sometimes" crashes.', clean: 'Filthy.', overheat: 'Turns itself off.', deadGpu: 'Picture problems.', cmos: 'Forgets things.' }[type]
    });
  }
}

export function buyUpgrade(s, id) {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u) return no('No such thing.');
  if (s.upgrades[id]) return no('You already have it.');
  if (level(s) < u.lvl) return no(`Unlocks at level ${u.lvl}.`);
  if (s.cash < u.price) return no('Not enough cash.');
  s.cash -= u.price;
  s.upgrades[id] = true;
  return yes();
}

export function checkMilestones(s) {
  const got = [];
  for (const m of MILESTONES) {
    if (s.milestones[m.id] || !m.test(s)) continue;
    s.milestones[m.id] = s.day;
    s.cash += m.reward;
    got.push(m);
  }
  return got;
}

export function recordBench(s, job) {
  const b = benchmark(job.pc);
  if (b.ok) s.stats.bestBench = Math.max(s.stats.bestBench || 0, b.score);
  return b;
}

export const save = (s) => JSON.stringify(s, (k, v) => (v === Infinity ? 'never' : v));
export function load(text) {
  const s = JSON.parse(text, (k, v) => (k === 'due' && v === 'never' ? Infinity : v));
  if (!s || s.v !== 1) return null;
  let top = 0;
  const seen = (it) => { if (it && it.uid > top) top = it.uid; };
  s.inventory.forEach(seen);
  s.orders.forEach((o) => o.items.forEach(seen));
  for (const j of s.active) if (j.pc) Object.values(j.pc.slots).forEach(seen);
  P.setUidSeq(top + 1);
  return s;
}

export { boot, stress, storyById };
