// Ninth Bell: boots the game, keeps the screen crisp and moves between screens.
import { createInput, createTouchPad } from './input.js';
import { createAudio } from './audio.js';
import { createUI } from './ui/ui.js';
import { createFight } from './screens/fight.js';
import { createTitle } from './screens/title.js';
import { createSelect, LEVEL_IDS, roster } from './screens/select.js';
import { createStoryMap, createScene } from './screens/story.js';
import { createVersus, createMoves, createOptions, createEnding } from './screens/extra.js';
import { createOnlineScreen } from './screens/online.js';
import { CHAPTERS, PROLOGUE, ENDINGS, ARCADE_LAST } from './story.js';
import { LOOKS } from './art/looks.js';
import { STAGE_IDS } from './art/stages.js';
import { edges } from './view.js';
import { STAGE_W } from './sim/consts.js';

const H = 270;
const view = document.getElementById('view');
const screenG = view.getContext('2d');
const buffer = document.createElement('canvas');
const g = buffer.getContext('2d');

function load(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v && typeof v === 'object' ? { ...fallback, ...v } : { ...fallback };
  } catch (_) { return { ...fallback }; }
}
const put = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch (_) {} };

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const prefs = load('ninthbell:prefs', { sound: true, music: true, blood: true, shake: !reduced, level: 'normal' });
const save = load('ninthbell:save', { chapter: 0, fight: 0, done: false, morvath: false, fighter: 'kael', wins: 0, prologue: false });
save.chapter = Math.max(0, Math.min(CHAPTERS.length - 1, save.chapter | 0));
save.fight = Math.max(0, Math.min(CHAPTERS[save.chapter].fights.length - 1, save.fight | 0));
if (!LEVEL_IDS.includes(prefs.level)) prefs.level = 'normal';
if (!LOOKS[save.fighter]) save.fighter = 'kael';

const input = createInput();
const audio = createAudio(prefs);
const ui = createUI();
input.onGesture = () => audio.unlock();

const app = {
  W: 480, H, prefs, save, input, audio, ui,
  screen: null,
  online: null,
  onlineEvent: null,
  touchMode: window.matchMedia('(pointer: coarse)').matches,
  touch: null,
  go, store: () => put('ninthbell:save', save), storePrefs: () => put('ninthbell:prefs', prefs),
  toggle(key) {
    prefs[key] = !prefs[key];
    put('ninthbell:prefs', prefs);
    audio.refresh();
  },
  addWin() {
    save.wins = (save.wins | 0) + 1;
    app.store();
    if (window.HubScores) window.HubScores.add('ninth-bell', 1, { unit: 'wins' });
  },
  resetStory() {
    Object.assign(save, { chapter: 0, fight: 0, done: false, morvath: false, prologue: false });
    app.store();
  },
  showBack(on) { document.getElementById('backHub').hidden = !on; },
  dropOnline() {
    if (app.online) app.online.leave();
    app.online = null;
    app.onlineEvent = null;
  },
  startMatch, startArcade, startStory, startOnline
};
app.touch = createTouchPad(input, document.getElementById('pad'));

function setScreen(next) {
  if (app.screen && app.screen.leave) app.screen.leave();
  app.screen = next;
  ui.reset();
  input.menu.length = 0;
  app.touch.show(false);
  document.body.classList.toggle('in-fight', Boolean(next.fight));
  if (next.enter) next.enter();
}

function go(name, args = {}) {
  const make = {
    title: createTitle, select: createSelect, storymap: createStoryMap,
    moves: createMoves, options: createOptions, online: createOnlineScreen
  }[name];
  setScreen(make(app, args));
}

/* ── fights ────────────────────────────────────────────────────────────── */
const KEYS = { kind: 'keys', layout: 'solo' };
const cpu = (level) => ({ kind: 'ai', level });

// Shows a fight. The same config can be run again for a rematch.
function fight(cfg) {
  const screen = createFight(app, {
    ...cfg,
    onRestart: cfg.net ? null : () => fight(cfg),
    onMoves: () => setScreen(createMoves(app, { onBack: () => { app.screen = screen; ui.reset(); app.audio.music(cfg.stage); } }))
  });
  setScreen(screen);
}

function versus(cfg, heading) {
  const names = cfg.names || cfg.chars.map((c) => LOOKS[c].name);
  setScreen(createVersus(app, { chars: cfg.chars, names, stage: cfg.stage, heading, variants: cfg.variants, onDone: () => fight(cfg) }));
}

function startMatch({ mode, chars, stage }) {
  const variants = [0, chars[0] === chars[1] ? 1 : 0];
  const cfg = {
    mode, chars, stage, variants,
    control: mode === 'versus' ? [{ kind: 'keys', layout: 'p1' }, { kind: 'keys', layout: 'p2' }] : mode === 'training' ? [KEYS, { kind: 'none' }] : [KEYS, cpu(prefs.level)],
    training: mode === 'training',
    finisher: mode !== 'training',
    onQuit: () => go('title'),
    onEnd: (winner) => { if (mode === 'cpu' && winner === 0) app.addWin(); },
    results: () => [
      { label: 'REMATCH', run: () => fight(cfg) },
      { label: 'CHANGE FIGHTERS', run: () => go('select', { mode }) },
      { label: 'MAIN MENU', run: () => go('title') }
    ]
  };
  if (mode === 'training') fight(cfg);
  else versus(cfg);
}

function level(base, shift) {
  return LEVEL_IDS[Math.max(0, Math.min(LEVEL_IDS.length - 1, LEVEL_IDS.indexOf(base) + shift))];
}

function startArcade(char) {
  const others = roster({ morvath: true }).filter((c) => c !== char && !ARCADE_LAST.includes(c));
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const ladder = [...others.slice(0, 5), ...ARCADE_LAST.filter((c) => c !== char)];
  const step = (i) => {
    const foe = ladder[i];
    const boss = foe === 'morvath';
    const cfg = {
      mode: 'arcade', chars: [char, foe],
      stage: boss ? 'throne' : STAGE_IDS[(i + foe.length) % 6],
      variants: [0, 0],
      control: [KEYS, cpu(level(prefs.level, i < 2 ? -1 : i >= ladder.length - 2 ? 1 : 0))],
      hp: boss ? [1, 0.86] : [1, 1],
      onQuit: () => go('title'),
      onEnd: (winner) => { if (winner === 0 && i + 1 >= ladder.length) app.addWin(); },
      results: (winner) => winner === 0
        ? [{ label: i + 1 < ladder.length ? 'NEXT FIGHT' : 'YOUR ENDING', run: () => (i + 1 < ladder.length ? step(i + 1) : setScreen(createEnding(app, { char, heading: 'CHAMPION', body: ENDINGS[char] }))) }, { label: 'QUIT', run: () => go('title') }]
        : [{ label: 'CONTINUE', run: () => fight(cfg) }, { label: 'QUIT', run: () => go('title') }]
    };
    versus(cfg, `FIGHT ${i + 1} OF ${ladder.length}`);
  };
  step(0);
}

function startStory(c, i) {
  const chapter = CHAPTERS[c], bout = chapter.fights[i];
  const shift = { easy: -1, normal: 0, hard: 1, master: 2 }[prefs.level];
  const chars = [chapter.hero, bout.vs];
  const variants = [0, bout.variant || (bout.vs === chapter.hero ? 1 : 0)];
  const heading = `CHAPTER ${c + 1}: ${chapter.title}`;
  const scene = (lines, onDone) => setScreen(createScene(app, { lines, stage: bout.stage, left: chapter.hero, right: bout.vs, variants, heading, onDone }));

  // Where the story goes once this fight is won and talked through.
  const after = () => {
    const last = i + 1 >= chapter.fights.length;
    const nc = last ? c + 1 : c, ni = last ? 0 : i + 1;
    if (nc >= CHAPTERS.length) {
      const first = !save.done;
      save.done = true;
      save.morvath = true;
      save.chapter = CHAPTERS.length - 1;
      save.fight = 0;
      app.store();
      if (first) app.addWin();
      setScreen(createEnding(app, { char: chapter.hero, heading: 'THE NINTH BELL RINGS', body: ENDINGS[chapter.hero] }));
      return;
    }
    if (!save.done && (nc > save.chapter || (nc === save.chapter && ni > save.fight))) {
      save.chapter = nc;
      save.fight = ni;
      app.store();
    }
    startStory(nc, ni);
  };

  const cfg = {
    mode: 'story', chars, stage: bout.stage, variants,
    control: [KEYS, cpu(level(bout.level, shift))],
    hp: [1, bout.hp || 1],
    // The beaten live to talk about it: only the very last fight may end in a Last Rite.
    finisher: c === CHAPTERS.length - 1 && i === chapter.fights.length - 1,
    onQuit: () => go('storymap'),
    results: (winner) => winner === 0
      ? [{ label: 'CONTINUE', run: () => scene(bout.outro, after) }]
      : [{ label: 'TRY AGAIN', run: () => fight(cfg) }, { label: 'STORY MAP', run: () => go('storymap') }]
  };
  const play = () => scene(bout.intro, () => versus(cfg, heading));
  if (c === 0 && i === 0 && !save.prologue) {
    save.prologue = true;
    app.store();
    scene(PROLOGUE, play);
  } else play();
}

function startOnline(session, variants, opts) {
  const names = session.names.map((n) => String(n).toUpperCase().slice(0, 16));
  const cfg = {
    mode: 'online', chars: session.chars, names, stage: session.stage, variants,
    control: [{ kind: 'net' }, { kind: 'net' }],
    net: session,
    ...opts
  };
  const wait = Math.max(400, Math.min(3200, session.startAt - session.now()));
  setScreen(createVersus(app, { chars: cfg.chars, names, stage: cfg.stage, variants, ms: wait, heading: 'ONLINE FIGHT', onDone: () => fight(cfg) }));
}

/* ── the screen ────────────────────────────────────────────────────────── */
let scale = 1;
function resize() {
  const vw = window.innerWidth, vh = Math.max(1, window.innerHeight);
  // The picture is as wide as the window; a narrow window gets more sky and floor instead.
  let W = Math.round(H * vw / vh), BH = H;
  if (W < 440) { W = 440; BH = Math.round(W * vh / vw); }
  // Only a very wide window is left with bars at its sides.
  const wide = W > STAGE_W;
  app.W = Math.min(W, STAGE_W);
  edges.top = -Math.floor((BH - H) / 2);
  edges.bottom = BH + edges.top;
  scale = Math.min(vw / app.W, vh / BH);
  const m = Math.max(1, Math.min(6, Math.ceil(scale * (window.devicePixelRatio || 1) - 0.01)));
  buffer.width = app.W;
  buffer.height = BH;
  view.width = app.W * m;
  view.height = BH * m;
  view.style.width = (wide ? Math.floor(app.W * scale) : vw) + 'px';
  view.style.height = (wide ? Math.floor(BH * scale) : vh) + 'px';
  g.imageSmoothingEnabled = false;
  screenG.imageSmoothingEnabled = false;
  document.documentElement.style.setProperty('--px', scale + 'px');
  // The lobby's name box sits 108 units down the drawing.
  document.documentElement.style.setProperty('--form-top', Math.round((108 - edges.top) * scale) + 'px');
}
window.addEventListener('resize', resize);
if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
resize();

const point = (e) => {
  const r = view.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * app.W, ((e.clientY - r.top) / r.height) * buffer.height + edges.top];
};
view.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  if (e.pointerType === 'touch') app.touchMode = true;
  input.lastDevice = e.pointerType === 'touch' ? 'touch' : 'mouse';
  ui.press(...point(e));
});
view.addEventListener('pointermove', (e) => ui.pointerMove(...point(e)));
view.addEventListener('contextmenu', (e) => e.preventDefault());

let wasLive = false, quiet = 0;
function menus() {
  input.poll();
  const s = app.screen;
  const live = !!(s.fight && s.isLive());
  // A button still held from the fight must not press whatever pops up.
  if (wasLive && !live) quiet = 30;
  wasLive = live;
  if (quiet > 0) quiet--;
  for (const k of input.menu.splice(0)) {
    if (live) { if (k === 'back' || k === 'pause') s.pause(); }
    else if (k === 'back') { if (s.back) s.back(); }
    else if (k === 'pause') { if (s.fight && !s.over) s.pause(); }
    else if (!(k === 'ok' && quiet > 0)) ui.key(k);
    if (app.screen !== s) break;
  }
}

function frame() {
  g.save();
  g.translate(0, -edges.top);
  ui.begin();
  app.screen.draw(g);
  ui.end();
  g.restore();
  screenG.drawImage(buffer, 0, 0, view.width, view.height);
  app.touch.show(app.touchMode && !!(app.screen.fight && app.screen.isLive()));
}

let last = performance.now(), owed = 0, held = false;
const STEP = 1000 / 60;
function loop(now) {
  requestAnimationFrame(loop);
  owed += Math.min(200, now - last);
  last = now;
  if (held) return;
  let n = 0;
  while (owed >= STEP - 0.5 && n < 4) {
    menus();
    app.screen.update();
    owed -= STEP;
    n++;
  }
  if (n === 4) owed = 0;
  if (n) frame();
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && app.screen.fight && app.screen.isLive() && app.screen.match && !app.online) app.screen.pause();
  input.clear();
});
window.addEventListener('landscape-guard', (e) => {
  if (e.detail.blocked && app.screen.fight && app.screen.isLive() && !app.online) app.screen.pause();
  input.clear();
});

// For tests and for looking around from the console.
window.__nb = {
  app,
  get screen() { return app.screen; },
  hold(on) { held = on; },
  step(n = 1) { for (let i = 0; i < n; i++) { menus(); app.screen.update(); } frame(); },
  fight, startMatch, startStory, startArcade
};

go('title');
requestAnimationFrame(loop);
