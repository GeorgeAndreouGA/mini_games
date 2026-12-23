// The title screen, settings and the other small screens.
import { CREDITS } from './credits.js';
import { MAPS } from '../map/maps/index.js';
import { WEATHER } from '../sim/weather.js';

const $ = (id) => document.getElementById(id);
const KEY = 'bazaar:settings';
const DEFAULTS = { sensitivity: 1, volume: 0.7, quality: 'auto', autoFire: true, team: 'sentinel', difficulty: 'normal', size: '5', map: 'random', weather: 'random' };

export function loadSettings(touch) {
  const settings = { ...DEFAULTS, size: touch ? '4' : '5' };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {};
    for (const key of Object.keys(DEFAULTS)) if (typeof saved[key] === typeof settings[key]) settings[key] = saved[key];
  } catch (_) { /* storage blocked or garbled: keep the defaults */ }
  if (!MAPS[settings.map]) settings.map = 'random';
  if (!WEATHER[settings.weather]) settings.weather = 'random';
  return settings;
}

const NAME_KEY = 'bazaar:name';

export function createMenu(settings, { onVolume, onPlay, onStage, onJoin, onLeave }) {
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch (_) { /* not remembered this time */ }
  };
  let from = 'menu';

  for (const name of ['team', 'difficulty', 'size']) {
    for (const input of document.querySelectorAll(`input[name="${name}"]`)) {
      input.checked = input.value === settings[name];
      input.addEventListener('change', () => {
        settings[name] = input.value;
        save();
      });
    }
  }

  for (const [key, choices] of [['map', MAPS], ['weather', WEATHER]]) {
    const select = $('set-' + key);
    select.append(new Option('Random', 'random'), ...Object.entries(choices).map(([id, c]) => new Option(c.name, id)));
    select.value = settings[key];
    select.addEventListener('change', () => {
      settings[key] = select.value;
      save();
      onStage();
    });
  }

  let loaded = false;

  const bind = (id, key, out, format) => {
    const input = $(id);
    const toggle = input.type === 'checkbox';
    if (toggle) input.checked = settings[key];
    else input.value = settings[key];
    const show = () => {
      if (out) $(out).textContent = format(settings[key]);
    };
    show();
    input.addEventListener('input', () => {
      settings[key] = toggle ? input.checked : input.type === 'range' ? Number(input.value) : input.value;
      show();
      save();
      if (key === 'volume') onVolume(settings.volume);
    });
  };
  bind('set-sensitivity', 'sensitivity', 'out-sensitivity', (v) => v.toFixed(2));
  bind('set-volume', 'volume', 'out-volume', (v) => Math.round(v * 100) + '%');
  bind('set-quality', 'quality');
  bind('set-autofire', 'autoFire');

  for (const [name, author, uid, extra] of CREDITS) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = 'https://sketchfab.com/3d-models/' + uid;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = name;
    item.append(link, ` by ${author}${extra ? ` (${extra})` : ''}`);
    $('credit-list').appendChild(item);
  }

  const panels = ['menu-main', 'menu-online', 'menu-settings', 'menu-help', 'menu-credits'];
  const open = (id) => {
    for (const panel of panels) $(panel).hidden = panel !== id;
  };
  for (const button of document.querySelectorAll('[data-open]')) {
    button.addEventListener('click', () => open('menu-' + button.dataset.open));
  }
  for (const button of document.querySelectorAll('[data-back]')) {
    button.addEventListener('click', () => {
      if (button.closest('#menu-online')) onLeave();
      open('menu-main');
      if (from === 'pause') {
        $('menu').hidden = true;
        $('pause').hidden = false;
        from = 'menu';
      }
    });
  }
  $('play').addEventListener('click', onPlay);

  const name = $('set-name');
  try {
    name.value = localStorage.getItem(NAME_KEY) || '';
  } catch (_) { /* nothing remembered */ }
  const say = (message, busy = false) => {
    $('online-status').textContent = message;
    $('join').disabled = busy;
  };
  $('play-online').addEventListener('click', () => {
    say('');
    open('menu-online');
    if (!name.value) name.focus();
  });
  $('menu-online').addEventListener('submit', (event) => {
    event.preventDefault();
    const wanted = name.value.trim();
    if (wanted.length < 2) return say('Type a name of at least 2 letters.');
    try {
      localStorage.setItem(NAME_KEY, wanted);
    } catch (_) { /* not remembered this time */ }
    name.blur();
    onJoin(wanted);
  });

  return {
    progress(done, total) {
      $('load-bar').firstElementChild.style.width = `${Math.round((done / total) * 100)}%`;
    },
    /** Everything is in and Play may be pressed, or a new map is on its way. */
    ready(on = true) {
      loaded = loaded || on;
      if (!loaded) return;
      $('play').disabled = !on;
      $('play-online').disabled = !on;
      $('play').textContent = on ? 'Play vs bots' : 'Loading…';
      $('load-bar').style.visibility = 'hidden';
    },
    fail(message) {
      $('play').textContent = message;
      $('play').disabled = true;
    },
    show() {
      from = 'menu';
      open('menu-main');
      $('menu').hidden = false;
    },
    /** What is happening with the connection, on the online panel. */
    online(message, busy = false) {
      say(message, busy);
    },
    /** Back to the online panel, to say why and let them try again. */
    showOnline(message) {
      this.show();
      say(message);
      open('menu-online');
    },
    /** Settings reached from the pause screen. */
    settingsFromPause() {
      from = 'pause';
      $('pause').hidden = true;
      $('menu').hidden = false;
      open('menu-settings');
    }
  };
}
