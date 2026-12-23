// Every window over the village: map, wardrobe, shops, neighbours and players.
// Names and words from other people are only ever set as text.
import { PLACES, PLACE_IDS, MAP_PINS, NEIGHBOURS, CLOTHES, FURNITURE, WALLS, FLOORS, TREATS, PALS, TASKS, STAMPS, PHRASES, EMOTES } from './data.js';
import * as sim from './sim.js';
import { drawCritter, drawPal } from './art-critter.js';
import { furnitureIcon } from './art-items.js';

const $ = (id) => document.getElementById(id);
const GAMES = { toss: 'Snow Toss', skate: 'Loop Skate', chime: 'Icicle Chimes' };

function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'text') node.textContent = value;
    else if (key === 'onClick') node.addEventListener('click', value);
    else if (key === 'class') node.className = value;
    else if (value !== false && value !== undefined) node.setAttribute(key, value === true ? '' : value);
  }
  for (const kid of kids) if (kid) node.append(kid);
  return node;
}

export function createPanels(app) {
  const panel = $('panel');
  const body = $('panelBody');
  const pop = $('popmenu');
  let current = '';
  let opener = null;
  let renaming = false;
  let onDismiss = null;

  // A window that asked something answers "no" if it goes away unanswered.
  function dismiss() {
    const fn = onDismiss;
    onDismiss = null;
    if (fn) fn();
  }

  function open(key, title, build) {
    closePop();
    dismiss();
    if (panel.hidden) opener = document.activeElement;
    current = key;
    $('panelTitle').textContent = title;
    body.textContent = '';
    build(body);
    panel.hidden = false;
    app.setBallMode(false);
    const first = body.querySelector('button:not([disabled]), input') || $('panelClose');
    first.focus({ preventScroll: true });
  }
  function close() {
    closePop();
    if (panel.hidden) return;
    dismiss();
    panel.hidden = true;
    current = '';
    renaming = false;
    if (opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true });
    else $('view').focus({ preventScroll: true });
  }
  function closePop() { pop.hidden = true; pop.textContent = ''; pop.dataset.kind = ''; }
  const button = (text, fn, cls = 'btn', disabled = false) => el('button', { type: 'button', class: cls, text, onClick: () => { app.sound('click'); fn(); }, disabled });
  const row = (...kids) => el('div', { class: 'row' }, ...kids);
  const note = (text) => el('p', { class: 'note', text });
  const coins = () => note('You have 🪙 ' + app.S.coins);

  function portrait(look, size = 110) {
    const canvas = el('canvas', { width: size * 2, height: size * 2, class: 'portrait', 'aria-hidden': 'true' });
    drawCritter(canvas.getContext('2d'), { x: size, y: size * 1.9, s: size / 100, ...look, facing: 1, t: 1 });
    return canvas;
  }

  /* ── Wardrobe, bag and shops ───────────────────────────────────────── */
  function clothesCard(item, shop) {
    const S = app.S;
    const canvas = el('canvas', { width: 180, height: 190, 'aria-hidden': 'true' });
    drawCritter(canvas.getContext('2d'), { x: 92, y: 180, s: 0.98, species: S.species, fur: S.fur, wear: { [item.slot]: item.id }, facing: 1, t: 1 });
    const owned = !!S.owned[item.id];
    const worn = S.wear[item.slot] === item.id;
    const action = owned
      ? button(worn ? 'Take off' : 'Wear', () => { sim.toggleWear(S, item.id); app.publish(); app.changed(); shop ? clothesShop() : bag(); }, worn ? 'btn alt' : 'btn')
      : button('🪙 ' + item.price, () => {
        const got = sim.buyClothes(S, item.id);
        if (!got.ok) app.toast(got.why);
        else { app.sound('cash'); app.publish(); app.changed(); }
        clothesShop();
      }, 'btn buy', S.coins < item.price);
    return el('div', { class: 'card' + (worn ? ' on' : '') }, canvas, el('strong', { text: item.name }), action);
  }

  function clothesShop() {
    const scroll = body.scrollTop;
    open('clothes', 'Clothes rail', (b) => {
      b.append(coins(), el('div', { class: 'grid' }, ...CLOTHES.filter((c) => !c.gift && c.price > 0).map((c) => clothesCard(c, true))));
    });
    body.scrollTop = scroll;
  }

  function furnitureCard(item, extra) {
    const canvas = el('canvas', { width: 180, height: 140, 'aria-hidden': 'true' });
    furnitureIcon(canvas, item);
    return el('div', { class: 'card' }, canvas, el('strong', { text: item.name }), extra);
  }

  function surfaceCard(item, kind) {
    const S = app.S;
    const swatch = el('div', { class: 'swatch-big' });
    swatch.style.background = 'repeating-linear-gradient(90deg,' + item.a + ' 0 18px,' + item.b + ' 18px 24px)';
    const owned = (kind === 'wall' ? S.walls : S.floors)[item.id];
    const using = S[kind] === item.id;
    const action = button(using ? 'In use' : owned ? 'Use' : '🪙 ' + item.price, () => {
      const got = sim.buySurface(S, item.id);
      if (!got.ok) app.toast(got.why);
      else { app.sound(owned ? 'pick' : 'cash'); app.publish(); app.rebuild(); app.changed(); }
      current === 'furniture' ? furnitureShop() : decorate();
    }, owned ? 'btn alt' : 'btn buy', using || (!owned && S.coins < item.price));
    return el('div', { class: 'card' }, swatch, el('strong', { text: item.name }), action);
  }

  function furnitureShop() {
    const scroll = body.scrollTop;
    open('furniture', 'Home things', (b) => {
      const S = app.S;
      b.append(coins(), el('div', { class: 'grid' }, ...FURNITURE.map((item) => furnitureCard(item, el('div', { class: 'stack' },
        el('span', { class: 'small', text: S.furn[item.id] ? 'You have ' + S.furn[item.id] : ' ' }),
        button('🪙 ' + item.price, () => {
          const got = sim.buyFurniture(S, item.id);
          if (!got.ok) app.toast(got.why);
          else { app.sound('cash'); app.toast('Sent to your cabin'); app.changed(); }
          furnitureShop();
        }, 'btn buy', S.coins < item.price))))),
      el('h3', { text: 'Walls and floors' }),
      el('div', { class: 'grid' }, ...WALLS.map((w) => surfaceCard(w, 'wall')), ...FLOORS.map((f) => surfaceCard(f, 'floor'))));
    });
    body.scrollTop = scroll;
  }

  function bag() {
    const scroll = current === 'bag' ? body.scrollTop : 0;
    open('bag', 'Your bag', (b) => {
      const S = app.S;
      const owned = CLOTHES.filter((c) => S.owned[c.id]);
      const treats = TREATS.filter((t) => S.treats[t.id]);
      b.append(el('div', { class: 'row center' }, portrait(app.myLook()), el('div', { class: 'stack' },
        el('strong', { class: 'big', text: S.name }), el('span', { text: '🪙 ' + S.coins }),
        el('span', { class: 'small', text: treats.length ? 'Snacks: ' + treats.map((t) => t.icon + ' ' + S.treats[t.id]).join('  ') : 'No snacks in your bag' }))),
      el('div', { class: 'grid' }, ...owned.map((c) => clothesCard(c, false))),
      note('New things wait at The Thimble. Your cabin has a chest for decorating.'));
    });
    body.scrollTop = scroll;
  }

  function treats() {
    open('treats', 'The Warm Kettle', (b) => {
      const S = app.S;
      b.append(coins(), el('div', { class: 'grid' }, ...TREATS.map((t) => el('div', { class: 'card' },
        el('span', { class: 'icon', text: t.icon }), el('strong', { text: t.name }),
        el('span', { class: 'small', text: 'In your bag: ' + (S.treats[t.id] || 0) }),
        button('🪙 ' + t.price, () => {
          const got = sim.buyTreat(S, t.id);
          if (!got.ok) app.toast(got.why); else { app.sound('cash'); app.changed(); }
          treats();
        }, 'btn buy', S.coins < t.price),
        button('Enjoy now', () => {
          if (sim.useTreat(S, t.id)) { app.emote('love'); app.toast('Mmm, ' + t.name.toLowerCase() + '.'); app.changed(); close(); }
        }, 'btn alt', !S.treats[t.id])))),
      note('Snacks make good presents for neighbours and friends.'));
    });
  }

  function pals() {
    open('pals', 'The pal basket', (b) => {
      const S = app.S;
      b.append(coins(), el('div', { class: 'grid' }, ...Object.entries(PALS).map(([id, p]) => {
        const canvas = el('canvas', { width: 180, height: 120, 'aria-hidden': 'true' });
        drawPal(canvas.getContext('2d'), id, 90, 100, 2, 1, 1, false);
        const mine = S.pals[id];
        return el('div', { class: 'card' + (S.pal === id ? ' on' : '') }, canvas, el('strong', { text: p.name }),
          button(S.pal === id ? 'Stay home' : mine ? 'Come along' : '🪙 ' + p.price, () => {
            const got = sim.adoptPal(S, id);
            if (!got.ok) app.toast(got.why); else { app.sound('level'); app.publish(); app.changed(); }
            pals();
          }, mine ? 'btn alt' : 'btn buy', !mine && S.coins < p.price));
      })));
    });
  }

  /* ── Cabin ─────────────────────────────────────────────────────────── */
  function decorate() {
    const scroll = current === 'decorate' ? body.scrollTop : 0;
    open('decorate', 'Decorate', (b) => {
      const S = app.S;
      const spare = FURNITURE.filter((f) => sim.spare(S, f.id) > 0);
      b.append(note('Pick something, then tap the floor or wall. Tap anything in the room to move it or put it away.'),
        spare.length
          ? el('div', { class: 'grid' }, ...spare.map((item) => furnitureCard(item, button('Set down ×' + sim.spare(S, item.id), () => { close(); app.placing = item.id; app.toast('Tap where the ' + item.name.toLowerCase() + ' should go'); }))))
          : note('Everything you own is out. The Thimble sells more.'),
        el('h3', { text: 'Walls and floors' }),
        el('div', { class: 'grid' }, ...WALLS.filter((w) => S.walls[w.id]).map((w) => surfaceCard(w, 'wall')), ...FLOORS.filter((f) => S.floors[f.id]).map((f) => surfaceCard(f, 'floor'))));
    });
    body.scrollTop = scroll;
  }

  function relaid() {
    app.rebuild();
    app.publish();
    app.changed();
  }

  function placeAt(x, y) {
    const id = app.placing;
    const got = sim.place(app.S, id, x, y);
    app.placing = null;
    if (!got.ok) { app.toast(got.why); return; }
    app.sound('pick');
    // Do not leave the player boxed in by what they just set down.
    const free = sim.nearestOpen(sim.buildGrid('cabin', sim.furnitureBlocks(app.S.placed)), app.me.x, app.me.y);
    app.me.x = free.x;
    app.me.y = free.y;
    relaid();
  }

  function pickFurniture(x, y) {
    const S = app.S;
    for (let i = S.placed.length - 1; i >= 0; i--) {
      const [id, fx, fy] = S.placed[i];
      const item = sim.FURN_BY[id];
      const tall = item.flat ? item.h : Math.max(item.h, item.zone === 'wall' ? item.h : 100);
      if (Math.abs(x - fx) > item.w / 2 || y > fy + 6 || y < fy - tall) continue;
      open('item', item.name, (b) => b.append(furnitureCard(item, row(
        button('Move', () => { sim.pickUp(S, i); close(); app.placing = id; relaid(); }),
        button('Put away', () => { sim.pickUp(S, i); close(); app.sound('pick'); relaid(); }, 'btn alt')))));
      return true;
    }
    return false;
  }

  /* ── Map, tasks, stamps ────────────────────────────────────────────── */
  function map() {
    open('map', 'Map of the cove', (b) => {
      const wrap = el('div', { class: 'map' });
      const target = app.parcelFor() ? sim.npcPose(app.parcelFor(), app.net && app.net.online ? app.net.now() / 1000 : Date.now() / 1000).place : '';
      for (const id of PLACE_IDS) {
        const [x, y, icon] = MAP_PINS[id];
        const pin = button('', () => { if (id === 'cabin') app.goHome(); else app.goTo(id); }, 'pin' + (app.place === id && !app.home ? ' here' : '') + (target === id ? ' want' : ''));
        pin.style.left = x / 10 + '%';
        pin.style.top = y / 6.2 + '%';
        pin.append(el('span', { class: 'pin-icon', text: target === id ? '📦' : icon }), el('span', { class: 'pin-name', text: PLACES[id].name }));
        wrap.append(pin);
      }
      b.append(wrap, note('Tap a place to hop straight there.'));
    });
  }

  function tasks() {
    open('tasks', 'Notice board', (b) => {
      sim.ensureTasks(app.S);
      b.append(note('Three jobs a day. Coins land as soon as each is done.'), ...app.S.tasks.list.map((t) => {
        const def = TASKS.find((d) => d.id === t.id);
        const bar = el('i');
        bar.style.width = Math.round((t.n / def.goal) * 100) + '%';
        return el('div', { class: 'task' + (t.done ? ' done' : '') },
          el('strong', { text: (t.done ? '✔ ' : '') + def.text }),
          el('span', { class: 'small', text: t.n + ' / ' + def.goal + '  ·  🪙 ' + def.reward }),
          el('div', { class: 'bar' }, bar));
      }), note('The snowman by the square is built by everyone there together: ' + sim.SNOWMAN_GOAL + ' handfuls, 25 coins each.'));
    });
  }

  function stamps() {
    open('stamps', 'Stamp book', (b) => {
      const have = STAMPS.filter((s) => app.S.stamps[s.id]).length;
      b.append(note(have + ' of ' + STAMPS.length + ' stamps'), el('div', { class: 'grid' }, ...STAMPS.map((s) =>
        el('div', { class: 'card stamp' + (app.S.stamps[s.id] ? ' on' : ' off') }, el('span', { class: 'icon', text: s.icon }), el('strong', { text: s.name }), el('span', { class: 'small', text: s.text })))));
    });
  }

  /* ── Neighbours ────────────────────────────────────────────────────── */
  const heartsText = (n) => '❤'.repeat(n) + '♡'.repeat(5 - n);

  function warmed(npc, result) {
    if (result.levelUp) app.toast('💞 ' + npc.name + ': ' + result.levelUp + (result.levelUp > 1 ? ' hearts!' : ' heart!'));
    if (result.gift) app.toast('🎁 ' + npc.name + ' made you a ' + sim.CLOTHES_BY[result.gift].name.toLowerCase() + '!');
    app.sound(result.levelUp ? 'level' : 'talk');
  }

  function neighbour(id, said) {
    const npc = sim.NPC_BY[id];
    const S = app.S;
    if (app.parcelFor() === id) { app.deliver(); return; }
    open('npc:' + id, npc.name, (b) => {
      const line = said || npc.hello[Math.floor(Math.random() * npc.hello.length)];
      b.append(el('div', { class: 'row center' }, portrait(npc), el('div', { class: 'stack' },
        el('span', { class: 'hearts', text: heartsText(sim.hearts(S, id)), 'aria-label': sim.hearts(S, id) + ' of 5 hearts' }),
        el('p', { class: 'speech', text: line }))));
      const actions = row(button('Chat', () => chat(id)), button('Give a treat', () => giveNpc(id), 'btn alt'));
      const q = S.quest;
      if (q && q.npc === id) {
        actions.append(button(sim.favourReady(S) ? 'Hand it over' : 'About that favour…', () => {
          const done = sim.finishFavour(S);
          if (!done) { neighbour(id, askLine(q)); return; }
          warmed(npc, done);
          app.toast('🤝 Favour done · +' + done.coins + ' coins');
          app.npcEmote(id, 'cheer');
          app.changed();
          neighbour(id, 'You are a star. Thank you!');
        }, 'btn buy'));
      } else if (sim.canAskFavour(S, id)) {
        actions.append(button('Need a hand?', () => {
          S.quest = sim.favourFor(id);
          app.changed();
          neighbour(id, askLine(S.quest));
        }, 'btn alt'));
      }
      if (id === 'pip') actions.append(button('Clothes', clothesShop, 'btn buy'), button('Home things', furnitureShop, 'btn buy'));
      if (id === 'moss') actions.append(button('Menu', treats, 'btn buy'));
      if (id === 'barnaby') actions.append(button('Parcel Run', parcels, 'btn buy'));
      actions.append(button('Snowball!', () => {
        const pose = sim.npcPose(id, app.net && app.net.online ? app.net.now() / 1000 : Date.now() / 1000);
        close();
        app.throwAt(pose.x, pose.y - 40);
      }, 'btn alt'));
      b.append(actions);
    });
  }

  function askLine(q) {
    if (q.type === 'treat') return 'I am dreaming of a ' + sim.TREAT_BY[q.treat].name.toLowerCase() + '. Could you bring me one?';
    if (q.type === 'score') return 'I bet you cannot score ' + q.goal + ' at ' + GAMES[q.game] + '. Show me!';
    return 'I dropped a mitten somewhere around ' + PLACES[q.place].name + '. Could you find it?';
  }

  function chat(id) {
    const npc = sim.NPC_BY[id];
    const topic = npc.chats[Math.floor(Math.random() * npc.chats.length)];
    open('npc:' + id, npc.name, (b) => {
      b.append(el('div', { class: 'row center' }, portrait(npc), el('p', { class: 'speech', text: topic.q })),
        el('div', { class: 'stack wide' }, ...topic.a.map(([mine, reply, joy]) => button(mine, () => {
          const first = sim.chatWith(app.S, id, joy || 1);
          if (first.first) app.task('chat');
          warmed(npc, first);
          if (joy > 1) app.npcEmote(id, 'cheer');
          app.changed();
          neighbour(id, reply);
        }, 'btn answer'))));
    });
  }

  function giveNpc(id) {
    const npc = sim.NPC_BY[id];
    const S = app.S;
    const have = TREATS.filter((t) => S.treats[t.id]);
    open('npc:' + id, 'A treat for ' + npc.name, (b) => {
      if (!have.length) { b.append(note('Your bag has no snacks. The Warm Kettle café sells them.'), button('Back', () => neighbour(id))); return; }
      b.append(el('div', { class: 'row' }, ...have.map((t) => button(t.icon + ' ' + t.name + ' ×' + S.treats[t.id], () => {
        const got = sim.giveTreat(S, id, t.id);
        if (!got.ok) { app.toast(got.why); neighbour(id); return; }
        app.task('gift');
        warmed(npc, got);
        app.npcEmote(id, got.loved ? 'love' : 'cheer');
        app.changed();
        neighbour(id, got.loved ? 'My favourite! How did you know?' : 'For me? Thank you!');
      }))));
    });
  }

  /* ── Parcel post ───────────────────────────────────────────────────── */
  function parcels() {
    open('parcels', 'Parcel Run', (b) => {
      b.append(note('Five parcels for five neighbours, three minutes. They wander, so follow the 📦 on the map. 14 coins a parcel, plus a bonus for speed.'),
        app.parcel
          ? row(button('Give up this round', () => { app.parcel = null; close(); app.hud(); }, 'btn alt'))
          : row(button('Load the sack', () => app.startParcels(), 'btn buy')));
    });
  }

  /* ── Other players ─────────────────────────────────────────────────── */
  const mutedKey = (name) => String(name).toLowerCase();

  function giveOptions(id, name) {
    open('give', 'A treat for ' + name, (b) => {
      const S = app.S;
      const have = TREATS.filter((t) => S.treats[t.id]);
      if (!have.length) { b.append(note('Your bag has no snacks. The Warm Kettle café sells them.')); return; }
      b.append(row(...have.map((t) => button(t.icon + ' ' + t.name + ' ×' + S.treats[t.id], () => {
        if (sim.useTreat(S, t.id) && app.net.send('gift', { treat: t.id }, id)) {
          S.stats.gifts += 1;
          app.task('gift');
          app.toast('🎁 Sent to ' + name);
          app.changed();
        }
        close();
      }))));
    });
  }

  function challengeOptions(id, name) {
    open('challenge', 'Challenge ' + name, (b) => b.append(note('You both play the same round. Higher score wins.'),
      row(...Object.entries(GAMES).map(([g, title]) => button(title, () => {
        const seed = Math.floor(Math.random() * 1e9);
        app.challenge = { id, name, game: g, seed, theirs: 0, asked: Date.now() };
        app.net.send('chal', { g, seed }, id);
        app.toast('Waiting for ' + name + ' to say yes…');
        close();
      })))));
  }

  function playerActions(id, name, here) {
    const muted = app.muted.has(mutedKey(name));
    return row(
      here ? button('Wave', () => { close(); app.emote('wave'); }) : null,
      button('Give a treat', () => giveOptions(id, name), 'btn alt'),
      button('Challenge', () => challengeOptions(id, name), 'btn buy'),
      button('Visit cabin', () => { close(); app.visit(id, name); }, 'btn alt'),
      here ? button('Snowball!', () => { const o = app.others.get(id); close(); if (o) app.throwAt(o.x, o.y - 40); }, 'btn alt') : null,
      button(muted ? 'Unmute' : 'Mute', () => {
        if (muted) app.muted.delete(mutedKey(name));
        else { app.muted.add(mutedKey(name)); app.bubbles.delete('p' + id); }
        app.toast((muted ? 'Unmuted ' : 'Muted ') + name);
        close();
      }, 'btn plain'));
  }

  function player(id) {
    const o = app.others.get(id);
    if (!o) return;
    open('player:' + id, o.name, (b) => b.append(el('div', { class: 'row center' }, portrait(o.look), el('p', { class: 'speech', text: o.mini ? 'Busy playing ' + GAMES[o.mini] + '.' : 'A fellow visitor to the cove.' })), playerActions(id, o.name, true)));
  }

  function online() {
    open('online', 'Who is about', (b) => {
      if (!app.net || !app.net.online) { b.append(note('You are playing on your own: the village server cannot be reached. It keeps trying in the background.')); return; }
      const list = el('div', { class: 'stack wide' }, note('Looking…'));
      b.append(note('You are ' + app.net.name + '.'), list);
      app.net.who((players) => {
        if (current !== 'online') return;
        list.textContent = '';
        if (!players.length) { list.append(note('Nobody else is in the cove right now. Ask a friend to open this page!')); return; }
        for (const p of players) {
          const base = String(p.room).split('~')[0];
          // The room name comes from another browser, so only our own places count.
          const place = PLACE_IDS.includes(base) && base !== 'cabin' ? base : '';
          const where = place ? PLACES[place].name : 'at a cabin';
          list.append(el('div', { class: 'person' }, el('strong', { text: p.name }), el('span', { class: 'small', text: where }),
            row(place ? button('Go there', () => app.goTo(place)) : null), playerActions(p.id, p.name, app.others.has(p.id))));
        }
      });
    });
  }

  function challenged(from, name, game, seed) {
    if (app.mini || app.challenge || !panel.hidden) { app.net.send('chalno', {}, from); return; }
    app.sound('level');
    const typing = document.activeElement === $('chatInput');
    open('challenged', 'A challenge!', (b) => b.append(el('p', { class: 'speech', text: name + ' challenges you to ' + GAMES[game] + '.' }), row(
      button('Play!', () => {
        onDismiss = null;
        app.net.send('chalyes', {}, from);
        app.startMini(game, seed, { id: from, name, game, seed, theirs: 0 });
      }, 'btn buy'),
      button('Not now', close, 'btn alt'))));
    onDismiss = () => app.net.send('chalno', {}, from);
    // Someone mid-sentence keeps the keyboard, so Enter cannot accept by accident.
    if (typing) $('chatInput').focus();
  }

  /* ── Results ───────────────────────────────────────────────────────── */
  function result(id, title, score, got, isBest, favoured) {
    open('result', title, (b) => b.append(
      el('p', { class: 'score', text: String(score) }),
      note((isBest && score > 0 ? 'Your best yet! ' : '') + '+' + got + ' coins' + (favoured ? ' · favour complete, go and tell them!' : '')),
      row(button('Play again', () => app.startMini(id), 'btn buy'), button('Done', close, 'btn alt'))));
  }

  function versus(c) {
    const mine = c.mine, theirs = c.theirs || 0;
    open('versus', mine > theirs ? 'You win!' : mine < theirs ? c.name + ' wins!' : 'A draw!', (b) => {
      b.append(el('p', { class: 'score', text: mine + ' : ' + theirs }), note('You against ' + c.name + ' at ' + GAMES[c.game]), row(button('Done', close, 'btn buy')));
    });
    if (mine > theirs) { sim.addCoins(app.S, 15); app.toast('+15 coins for winning'); app.changed(); }
  }

  function rename(why) {
    renaming = true;
    open('rename', 'Pick another name', (b) => {
      const input = el('input', { class: 'name-input', maxlength: 16, value: app.S.name, 'aria-label': 'New name', autocomplete: 'off' });
      b.append(note(why), row(input, button('Use this name', () => { const name = input.value.trim(); if (name && app.net) { app.S.name = name; app.net.join(name); } }, 'btn buy')));
    });
  }

  /* ── Little pop-up menus over the chat bar ─────────────────────────── */
  function popmenu(kind, items) {
    const again = !pop.hidden && pop.dataset.kind === kind;
    closePop();
    if (again) return;
    pop.dataset.kind = kind;
    pop.className = 'popmenu ' + kind;
    for (const item of items) pop.append(item);
    pop.hidden = false;
    pop.firstChild.focus({ preventScroll: true });
  }
  const phrases = () => popmenu('phrases', PHRASES.map((text, i) => button(text, () => { closePop(); app.say(i); }, 'chip')));
  const emotes = () => popmenu('emotes', EMOTES.map((e, i) => {
    const b = button(e.icon, () => { closePop(); app.emote(e.id); }, 'chip emoji');
    b.setAttribute('aria-label', e.name + ' (key ' + (i + 1) + ')');
    b.title = e.name;
    return b;
  }));

  $('panelClose').addEventListener('click', () => { app.sound('click'); close(); });
  panel.addEventListener('pointerdown', (e) => { if (e.target === panel) close(); });

  return {
    close,
    closePop,
    closeRename() { if (renaming) close(); },
    isOpen: () => !panel.hidden,
    current: () => current,
    map, bag, tasks, stamps, online, neighbour, player, challenged, result, versus, rename, phrases, emotes,
    placeAt, pickFurniture,
    spot(id) {
      const open_ = {
        board: tasks, clothes: clothesShop, mirror: () => bag(), furniture: furnitureShop, pals, treats, chest: decorate, post: parcels,
        snowman: () => app.addSnow(),
        skate: () => playCard('skate'), toss: () => playCard('toss'), chimes: () => playCard('chime'),
        scope: () => {
          const night = app.isNight();
          open('scope', 'Telescope', (b) => b.append(el('p', { class: 'speech', text: night ? 'Green and violet ribbons roll across the whole sky. You watch for a long while.' : 'Blue sky and one sleepy cloud. The aurora comes out after dark.' })));
          if (night && !app.S.stamps.stars) { app.S.stamps.stars = 1; app.toast('🔭 New stamp: Star gazer'); app.sound('level'); app.changed(); }
        }
      }[id];
      if (open_) open_();
    }
  };

  function playCard(game) {
    const S = app.S;
    const best = S.stats[{ toss: 'tossBest', skate: 'skateBest', chime: 'chimeBest' }[game]];
    const help = {
      toss: 'Sling snowballs at cans, lanterns and bells. Twelve throws, and hits in a row count extra.',
      skate: 'Skate loops around snowflakes to scoop them up. Bigger catches score far more. One minute.',
      chime: 'The icicles play a tune. Ring it back. Each round is one note longer.'
    }[game];
    open('play', GAMES[game], (b) => b.append(note(help), note('Your best: ' + best), row(button('Play', () => app.startMini(game), 'btn buy'))));
  }
}
