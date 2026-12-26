// The pop-up windows: inbox, jobs, shop, storage, upgrades, the parts book,
// the end-of-job report, settings and help.

import { h, button, money, avatar, fill, stars } from './dom.js';
import { specLine } from './side.js';
import { PARTS, CATEGORIES, HANDBOOK, part, fullName } from '../sim/catalog.js';
import * as C from '../sim/career.js';
import * as P from '../sim/pc.js';
import { STORY } from '../sim/jobs.js';

const tabs = (current, list, onPick) => h('div', { class: 'tabs', role: 'tablist' }, list.map(([id, name]) => button(name, () => onPick(id), { role: 'tab', 'aria-selected': String(current === id), class: current === id ? 'on' : '' })));

/* ── inbox ────────────────────────────────────────────────────────────── */
function inbox(app, state) {
  const { s } = app;
  if (!s.inbox.length) return h('p', { class: 'empty' }, 'No new email. End the day and see who writes.');
  const picked = s.inbox.find((o) => o.id === state.mail) || (window.innerWidth > 760 ? s.inbox[0] : null);
  const list = h('ul', { class: 'mails' }, s.inbox.map((o) => h('li', null, button([avatar(o.from), h('span', null, h('b', null, o.subject), h('small', null, o.from.name + (o.story ? ', story mission' : '')))], () => app.redraw({ mail: o.id }), { class: (picked && picked.id === o.id ? 'on' : '') + (o.story ? ' story' : '') }))));
  let read = null;
  if (picked) {
    const scam = picked.type === 'scam';
    read = h('article', { class: 'mail ticket' },
      button('Back to the list', () => app.redraw({ mail: null }), { class: 'back-mail' }),
      h('header', null, avatar(picked.from), h('div', null, h('b', null, picked.from.name), h('small', null, picked.from.role))),
      h('h3', null, picked.subject),
      picked.body.map((p) => h('p', null, p)),
      picked.tip ? h('p', { class: 'tip' }, h('b', null, 'Gus: '), picked.tip) : null,
      scam ? null : h('ul', { class: 'wishes' }, C.progress({ ...picked, pc: null }).map((r) => h('li', null, h('i', null), h('span', null, r.label, r.bonus ? h('em', null, ' (bonus)') : null)))),
      scam ? null : h('p', { class: 'meta' }, h('span', null, `${picked.days} days to finish${picked.kind === 'build' ? ', built from scratch' : ''}`), h('b', null, `Pays ${money(picked.pay)}`)),
      picked.deposit ? h('p', { class: 'meta' }, h('span', null, `${money(picked.deposit)} paid up front`)) : null,
      picked.gives ? h('p', { class: 'meta' }, h('span', null, 'The parts are provided.')) : null,
      h('div', { class: 'row' }, button(scam ? 'Pay the fee' : 'Accept job', () => app.accept(picked.id), { class: 'primary' }), picked.story ? null : button(scam ? 'Delete it' : 'Decline', () => app.decline(picked.id))));
  }
  return h('div', { class: 'split' + (picked ? ' reading' : '') }, list, read);
}

function jobs(app) {
  const { s } = app;
  if (!s.active.length) return h('p', { class: 'empty' }, 'No jobs on the go. Accept one from your inbox.');
  return h('div', null, h('p', { class: 'note' }, `${s.active.length} of ${C.jobSlots(s)} job spaces used.`), h('ul', { class: 'cards' }, s.active.map((j) => {
    const results = C.progress(j);
    const met = results.filter((r) => !r.bonus && r.met).length;
    const all = results.filter((r) => !r.bonus).length;
    return h('li', null, avatar(j.from), h('div', null, h('b', null, j.subject), h('small', null, `${j.from.name}. ${met} of ${all} done. ${j.kind === 'flip' ? 'No deadline' : 'Due day ' + j.due}.`)), button(app.jobId === j.id ? 'On the bench' : 'Put on bench', () => { app.bench(j.id); app.close(); }, { class: app.jobId === j.id ? '' : 'primary' }));
  })));
}

/* ── shop ─────────────────────────────────────────────────────────────── */
function shopNew(app, state) {
  const { s } = app;
  const lv = C.level(s);
  const cat = state.cat || 'ram';
  const job = app.job;
  const fitsBench = state.fit && job?.pc;
  let list = PARTS.filter((p) => p.cat === cat);
  if (fitsBench) {
    const probe = { ...job.pc, panel: 'open', latched: false, slots: { ...job.pc.slots } };
    list = list.filter((p) => P.availableSlots(job.pc).some((slot) => app.fits(p, slot) && !P.whyNot({ ...probe, slots: { ...probe.slots, [slot]: undefined, ...(p.cat === 'cpu' ? { cooler: undefined } : {}) }, latched: p.cat === 'cooler' ? true : false }, slot, p.id)) || ['paste', 'misc', 'case'].includes(p.cat));
  }
  const have = (id) => s.inventory.filter((x) => x.id === id).length;
  const basket = app.basket;
  const delivery = app.delivery;
  const total = C.cartTotal(s, basket, delivery);
  return h('div', { class: 'shop' },
    h('div', { class: 'chips' }, CATEGORIES.map((c) => button(c.name, () => app.redraw({ cat: c.id }), { class: cat === c.id ? 'on' : '' }))),
    job?.pc ? h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: Boolean(state.fit), onchange: (e) => app.redraw({ fit: e.target.checked }) }), ' Only what fits the PC on the bench') : null,
    h('ul', { class: 'goods' }, list.map((p) => {
      const locked = p.lvl > lv;
      const n = have(p.id);
      return h('li', { class: locked ? 'locked' : '', 'data-part': p.id }, h('div', null, h('small', null, p.brand), h('b', null, p.name), h('small', null, specLine(p)), n ? h('small', { class: 'own' }, `You have ${n}`) : null),
        h('div', { class: 'buy' }, h('strong', null, money(p.price)), locked ? h('small', null, `Level ${p.lvl}`) : button('Add', () => app.addToBasket(p.id), { 'aria-label': `Add ${p.brand} ${p.name}` })));
    })),
    list.length ? null : h('p', { class: 'empty' }, 'Nothing here fits the PC on the bench.'),
    h('div', { class: 'basket' },
      h('h3', null, `Basket (${basket.length})`),
      basket.length ? h('ul', null, basket.map((id, i) => h('li', null, h('span', null, fullName(id)), h('span', null, money(part(id).price)), button('×', () => app.removeFromBasket(i), { class: 'x', 'aria-label': 'Remove ' + fullName(id) })))) : h('p', { class: 'note' }, 'Add parts, then pick how fast you want them.'),
      h('label', null, 'Delivery ', h('select', { onchange: (e) => { app.delivery = e.target.value; app.redraw({}); } }, Object.entries(C.DELIVERY).map(([id, d]) => h('option', { value: id, selected: id === delivery }, `${d.name} (${C.deliveryFee(s, id) ? money(C.deliveryFee(s, id)) : 'free'})`)))),
      button(basket.length ? `Order for ${money(total)}` : 'Order', () => app.order(), { class: 'primary wide', id: 'order', disabled: !basket.length })));
}

function shopUsed(app) {
  const { s } = app;
  return h('div', null, h('p', { class: 'note' }, 'Cheaper, arrives in two days, and now and then somebody has sold you a dud. New listings every morning.'),
    h('ul', { class: 'cards' }, s.market.map((m) => {
      const p = part(m.partId);
      return h('li', null, h('div', null, h('b', null, p.brand + ' ' + p.name), h('small', null, specLine(p) + `. New price ${money(p.price)}.`)), h('strong', null, money(m.price)), button('Buy', () => app.buyUsed(m.id), { class: 'primary' }));
    })),
    s.market.length ? null : h('p', { class: 'empty' }, 'Sold out. Come back tomorrow.'));
}

function shopScrap(app) {
  const { s } = app;
  return h('div', null, h('p', { class: 'note' }, 'Broken PCs, sold as seen. Fix one, then sell it from its ticket for a profit.'),
    h('ul', { class: 'cards' }, s.scrap.map((l) => h('li', null, h('div', null, h('b', null, l.title), h('small', null, `${part(l.recipe.case).name}, ${part(l.recipe.cpu).name}${l.recipe.gpu ? ', ' + part(l.recipe.gpu).name : ''}. ${l.clue}`)), h('strong', null, money(l.price)), button('Buy', () => app.buyScrap(l.id), { class: 'primary' })))),
    s.scrap.length ? null : h('p', { class: 'empty' }, 'Nothing in the yard. Check back in a few days.'));
}

function shop(app, state) {
  const tab = state.tab || 'new';
  return h('div', null, tabs(tab, [['new', 'New parts'], ['used', 'Used'], ['scrap', 'Scrapyard']], (id) => app.redraw({ tab: id })),
    tab === 'new' ? shopNew(app, state) : tab === 'used' ? shopUsed(app) : shopScrap(app));
}

/* ── storage ──────────────────────────────────────────────────────────── */
function storage(app) {
  const { s } = app;
  const coming = s.orders.map((o) => h('p', { class: 'note' }, `Arriving day ${o.due}: ${o.items.map((i) => part(i.id).name).join(', ')}`));
  if (!s.inventory.length) return h('div', null, coming, h('p', { class: 'empty' }, 'Your shelf is empty. Order parts from the shop.'));
  const sorted = [...s.inventory].sort((a, b) => CATEGORIES.findIndex((c) => c.id === part(a.id).cat) - CATEGORIES.findIndex((c) => c.id === part(b.id).cat));
  return h('div', null, coming, h('ul', { class: 'cards' }, sorted.map((it) => {
    const p = part(it.id);
    const owner = it.job ? s.active.find((j) => j.id === it.job) : null;
    return h('li', null, h('div', null, h('b', null, p.brand + ' ' + p.name), h('small', null, specLine(p), it.used ? '. Used' : '', p.cat === 'paste' ? `, ${it.uses} left` : '', owner ? `. For ${owner.from.name}` : '')),
      app.job && !['paste', 'misc'].includes(p.cat) ? button('Pick up', () => { app.hold({ ref: it.uid, id: it.id }); app.close(); }, { class: 'primary' }) : null,
      it.job ? null : button(`Sell ${money(C.sellValue(it))}`, () => app.sellPart(it.uid)));
  })));
}

/* ── upgrades, milestones, reviews ────────────────────────────────────── */
function upgrades(app, state) {
  const { s } = app;
  const tab = state.tab || 'gear';
  let body;
  if (tab === 'gear') {
    body = h('ul', { class: 'cards' }, C.UPGRADES.map((u) => h('li', null, h('div', null, h('b', null, u.name), h('small', null, u.blurb)), s.upgrades[u.id] ? h('strong', { class: 'got' }, 'Owned') : h('strong', null, money(u.price)),
      s.upgrades[u.id] ? null : C.level(s) < u.lvl ? h('small', null, `Level ${u.lvl}`) : button('Buy', () => app.buyUpgrade(u.id), { class: 'primary', disabled: s.cash < u.price }))));
  } else if (tab === 'goals') {
    const done = STORY.filter((m) => s.done[m.id]).length;
    body = h('div', null, h('p', { class: 'note' }, `Story missions finished: ${done} of ${STORY.length}. Scratch builds: ${s.stats.builds}. PCs flipped: ${s.stats.flips}. Best Framestorm: ${s.stats.bestBench.toLocaleString('en-US')}.`),
      h('ul', { class: 'cards' }, C.MILESTONES.map((m) => h('li', { class: s.milestones[m.id] ? 'met' : '' }, h('div', null, h('b', null, m.name), h('small', null, m.text)), h('strong', { class: s.milestones[m.id] ? 'got' : '' }, s.milestones[m.id] ? 'Done' : money(m.reward))))));
  } else {
    body = s.reviews.length ? h('ul', { class: 'cards' }, [...s.reviews].reverse().slice(0, 30).map((r) => h('li', null, h('div', null, h('b', { class: 'gold', 'aria-label': r.stars + ' stars' }, stars(r.stars)), h('small', null, `"${r.text}" ${r.from}, day ${r.day}`))))) : h('p', { class: 'empty' }, 'No reviews yet.');
  }
  return h('div', null, tabs(tab, [['gear', 'Upgrades'], ['goals', 'Milestones'], ['reviews', 'Reviews']], (id) => app.redraw({ tab: id })), body);
}

function book(app, state) {
  const cat = state.cat || 'cpu';
  return h('div', null, h('div', { class: 'chips' }, CATEGORIES.map((c) => button(c.name, () => app.redraw({ cat: c.id }), { class: cat === c.id ? 'on' : '' }))),
    h('p', { class: 'handbook' }, HANDBOOK[cat]),
    h('table', null, h('tbody', null, PARTS.filter((p) => p.cat === cat).map((p) => h('tr', null, h('th', { scope: 'row' }, p.brand + ' ' + p.name), h('td', null, specLine(p)), h('td', null, money(p.price)))))));
}

/* ── after a job ──────────────────────────────────────────────────────── */
function report(app, state) {
  const r = state.report;
  const lines = [];
  if (r.value !== undefined) {
    lines.push(['Sold for', money(r.value)], ['Profit', money(r.profit)]);
  } else if (r.success) {
    lines.push(['Payment on delivery', money(r.pay)]);
    if (r.deposit) lines.push(['Deposit, already paid', money(r.deposit)]);
    if (r.tip) lines.push(['Tip', money(r.tip)]);
  } else if (r.refund) lines.push(['Deposit refunded', money(-r.refund)]);
  lines.push(['Experience', '+' + r.xp]);
  const unlocked = r.levelUp ? PARTS.filter((p) => p.lvl === r.levelUp).map((p) => p.name).slice(0, 8) : [];
  return h('div', { class: 'report' },
    h('p', { class: 'stamp ' + (r.success === false ? 'bad' : '') }, r.value !== undefined ? 'SOLD' : r.success ? 'PAID' : 'SENT BACK'),
    r.review ? h('p', { class: 'gold big', 'aria-label': r.stars + ' stars' }, stars(r.stars)) : null,
    r.review ? h('p', { class: 'quote' }, `"${r.review.text}"`, h('small', null, ' ' + r.review.from)) : null,
    r.results ? h('ul', { class: 'wishes' }, r.results.map((x) => h('li', { class: x.met ? 'met' : '' }, h('i', null, x.met ? '✓' : ''), h('span', null, x.label)))) : null,
    r.late ? h('p', { class: 'warn' }, 'It was late, so they paid less.') : null,
    h('dl', null, lines.map(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
    r.returned && r.returned.length ? h('p', { class: 'note' }, `Returned to the customer: ${r.returned.map((id) => part(id).name).join(', ')}.`) : null,
    (r.milestones || []).map((m) => h('p', { class: 'milestone' }, h('b', null, m.name + ': '), `${m.text}. +${money(m.reward)}`)),
    r.levelUp ? h('p', { class: 'levelup' }, h('b', null, `Level ${r.levelUp}. `), unlocked.length ? 'New in the shop: ' + unlocked.join(', ') + '.' : 'Keep it up.') : null,
    button('Carry on', () => app.close(), { class: 'primary wide' }));
}

/* ── settings and help ────────────────────────────────────────────────── */
function settings(app) {
  const o = app.settings;
  const set = (k, v) => { app.setSetting(k, v); app.redraw({}); };
  const toggle = (k, label) => h('div', { class: 'setting' }, h('span', { id: 'set-' + k }, label), h('div', { role: 'group', 'aria-labelledby': 'set-' + k }, [[true, 'On'], [false, 'Off']].map(([v, name]) => button(name, () => set(k, v), { 'aria-pressed': String(o[k] === v), class: o[k] === v ? 'on' : '' }))));
  return h('div', null,
    h('label', { class: 'setting' }, h('span', null, 'Volume'), h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: String(o.volume), oninput: (e) => app.setSetting('volume', Number(e.target.value)) })),
    toggle('motion', 'Animation'),
    toggle('night', 'Night shift lighting'),
    h('label', { class: 'setting' }, h('span', null, 'Graphics'), h('select', { onchange: (e) => set('quality', e.target.value) }, [['auto', 'Auto'], ['high', 'High'], ['low', 'Low (faster)']].map(([v, n]) => h('option', { value: v, selected: o.quality === v }, n)))),
    h('p', { class: 'note' }, 'Graphics changes apply after a reload.'),
    h('div', { class: 'row' }, app.mode !== 'title' ? button('Back to title', () => app.toTitle()) : null, button('How to play', () => app.open('help')), h('a', { href: '../../', class: 'btn' }, 'Back to Hub')),
    app.hasCareer() ? h('div', { class: 'row' }, app.confirmReset ? button('Yes, erase my career', () => app.resetCareer(), { class: 'danger' }) : button('Erase career', () => { app.confirmReset = true; app.redraw({}); })) : null);
}

function help() {
  return h('div', { class: 'help' },
    h('h3', null, 'Running the shop'),
    h('ul', null, ['Read your inbox and accept a job. It lands on your bench.', 'Order parts in the Shop. Next-day parts arrive when you press End day; couriers are instant.', 'Meet every wish on the ticket, then hand the PC back to get paid and reviewed.', 'Rent is due every seventh day. Levels unlock better parts and harder jobs.', 'Short on work? Buy a broken PC from the Scrapyard, fix it and sell it.'].map((t) => h('li', null, t))),
    h('h3', null, 'Building a PC'),
    h('ul', null, ['Open the side panel before touching anything.', 'Board into the case and screw it down.', 'Lift the socket lever, seat the processor, close the lever.', 'Put a pea of thermal paste on, then fit the cooler and screw it down.', 'Memory in A2 and B2, drive, power supply, graphics card, fans.', 'Plug in every loose cable, tidy them, close up, press Power and install BenchOS.'].map((t) => h('li', null, t))),
    h('h3', null, 'Controls'),
    h('p', null, 'Drag to turn the PC, scroll or pinch to zoom, tap a part to select it. Glowing rings mark missing screws and loose plugs. Everything can also be done from the build list.'));
}

const WINDOWS = {
  inbox: ['Inbox', inbox], jobs: ['Jobs', jobs], shop: ['Parts shop', shop], storage: ['Your shelf', storage],
  upgrades: ['Your shop', upgrades], book: ['Parts book', book], report: ['Job closed', report], settings: ['Settings', settings], help: ['How to play', help]
};

export function renderWindow(app, el, name, state) {
  const [title, render] = WINDOWS[name];
  const body = el.querySelector('.window-body');
  const scroll = body.scrollTop;
  el.querySelector('h2').textContent = title;
  el.dataset.name = name;
  fill(body, render(app, state));
  body.scrollTop = scroll;
}
