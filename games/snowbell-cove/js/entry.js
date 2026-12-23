// The door to the village: pick a critter and a name. The name is yours while
// you are here; if someone online has it, you are asked for another.
import { SPECIES, NEIGHBOURS, CLOTHES } from './data.js';
import * as sim from './sim.js';
import { drawCritter } from './art-critter.js';
import { createAnim, advance } from './anim.js';

const $ = (id) => document.getElementById(id);
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,14}[A-Za-z0-9]$/;
const TAKEN = new Set(NEIGHBOURS.map((n) => n.id));
const SCARVES = CLOTHES.filter((c) => c.slot === 'neck' && c.price <= 60);

export function createEntry(app) {
  const look = {
    species: app.S ? app.S.species : ['fox', 'hare', 'bear', 'otter', 'cat', 'panda'][Math.floor(Math.random() * 6)],
    fur: app.S ? app.S.fur : 0,
    neck: (app.S && app.S.wear.neck) || 'neck_red'
  };
  const input = $('nameInput');
  const msg = $('nameMsg');
  const enter = $('enterBtn');
  const alone = $('aloneBtn');
  if (app.S) input.value = app.S.name;
  let waiting = false;
  let slow = 0;

  function choices(holder, list, current, pick, swatch) {
    holder.textContent = '';
    for (const item of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = swatch ? 'opt swatch' : 'opt';
      if (swatch) { b.style.background = item.colour; b.setAttribute('aria-label', item.name); } else b.textContent = item.name;
      b.setAttribute('aria-pressed', item.id === current ? 'true' : 'false');
      b.addEventListener('click', () => { pick(item.id); app.sound('click'); render(); });
      holder.appendChild(b);
    }
  }

  function render() {
    choices($('speciesOpts'), Object.entries(SPECIES).map(([id, s]) => ({ id, name: s.name })), look.species, (id) => { look.species = id; });
    choices($('furOpts'), SPECIES[look.species].fur.map((c, i) => ({ id: i, name: 'Coat ' + (i + 1), colour: c })), look.fur, (i) => { look.fur = i; }, true);
    // Scarves already in the wardrobe are offered too, so a returning player keeps theirs.
    const scarves = CLOTHES.filter((c) => c.slot === 'neck' && (SCARVES.includes(c) || (app.S && app.S.owned[c.id])));
    const free = scarves.filter((c) => c.price === 0 || (app.S ? app.S.owned[c.id] : c.id === 'neck_teal'));
    choices($('scarfOpts'), free.map((c) => ({ id: c.id, name: c.name, colour: c.c })), look.neck, (id) => { look.neck = id; }, true);
  }

  const preview = $('preview');
  const pg = preview.getContext('2d');
  const anim = createAnim();
  function animate(now) {
    if ($('overlay').hidden) return;
    pg.clearRect(0, 0, preview.width, preview.height);
    drawCritter(pg, { x: 100, y: 214, s: 1.35, species: look.species, fur: look.fur, wear: { neck: look.neck, hat: app.S ? app.S.wear.hat : '', face: app.S ? app.S.wear.face : '', body: app.S ? app.S.wear.body : '' }, facing: 1, t: now / 1000, anim: advance(anim, { x: 100, y: 214, facing: 1, emote: (now / 1000) % 6 < 1.6 ? 'wave' : '' }, now / 1000) });
    requestAnimationFrame(animate);
  }

  function idle() {
    waiting = false;
    clearTimeout(slow);
    enter.disabled = false;
    enter.textContent = 'Come on in!';
  }

  function prepare() {
    const name = input.value.replace(/\s+/g, ' ').trim();
    if (!NAME_RE.test(name)) { msg.textContent = 'Use 2 to 16 letters, numbers, spaces, - or _.'; input.focus(); return ''; }
    if (TAKEN.has(name.toLowerCase())) { msg.textContent = 'That name belongs to someone in the village. Try another.'; input.focus(); return ''; }
    if (!app.S) app.S = sim.newState({ name, species: look.species, fur: look.fur, neck: look.neck });
    const S = app.S;
    S.name = name;
    S.species = look.species;
    S.fur = look.fur;
    S.owned[look.neck] = 1;
    S.wear.neck = look.neck;
    app.saveNow();
    msg.textContent = '';
    return name;
  }

  $('entryForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = prepare();
    if (!name) return;
    if (window.coveSound) window.coveSound.init();
    app.sound('start');
    if (app.playing) return;
    waiting = true;
    enter.disabled = true;
    enter.textContent = 'Knocking…';
    alone.hidden = true;
    const net = app.connect(name);
    if (!net) { idle(); app.enter(); return; }
    slow = setTimeout(() => {
      if (!waiting) return;
      msg.textContent = 'The village is slow to answer.';
      alone.hidden = false;
    }, 5000);
  });

  alone.addEventListener('click', () => {
    if (!prepare()) return;
    if (window.coveSound) window.coveSound.init();
    idle();
    app.enter();
  });

  render();
  requestAnimationFrame(animate);

  return {
    welcomed() {
      if (app.S && app.net) app.S.name = app.net.name;
      if (waiting) { idle(); app.enter(); return; }
      if (app.playing) { app.panels.closeRename(); app.save(); }
    },
    refused(why) {
      if (app.playing) { app.panels.rename(why); return; }
      idle();
      msg.textContent = why;
      input.focus();
      input.select();
    },
    status(status) {
      if (!waiting || status !== 'offline') return;
      idle();
      msg.textContent = 'Can’t reach the village server. You can play on your own; others appear if it comes back.';
      alone.hidden = false;
    }
  };
}
