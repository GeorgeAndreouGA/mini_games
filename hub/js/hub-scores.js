/* ===== Mini Games Hub — hub-scores.js =====
   Shared data layer for the hub's "Recently played", favourites and high-score
   board. Everything lives in localStorage under the `hub:` prefix.

   The hub and every game are served from the SAME origin (one nginx in front of
   all the containers), so a game can load this file straight from the hub:

       <script src="../../js/hub-scores.js"></script>   (before the game bundle)

   and then report a result with one line, guarded so the game still runs on its
   own if the script is missing:

       window.HubScores && HubScores.report('snake', score);                  // higher is better
       window.HubScores && HubScores.report('sudoku', secs, {                 // lower is better
         lower: true, fmt: 'time', variant: 'hard', label: 'Hard' });

   Loading the script on a game page also marks the game as "played" (slug is read
   from the /games/<slug>/ part of the URL), so Recently played works even when a
   game is opened through a bookmark.

   Public API (window.HubScores):
     report(slug, value, opts)   keep the best value; opts: lower, fmt ('num'|'time'),
                                 unit, variant, label, order. `slug` may be omitted.
                                 Zero and negative values are ignored.
     add(slug, n, opts)          add n to a running total (e.g. wins); same opts
     played(slug)                move a game to the front of Recently played
     recent()                    slugs, most recent first
     favorites() / isFavorite(slug) / setFavorite(slug, on) / toggleFavorite(slug)
     scores()                    { slug: [entry, ...] } — hub store + the best scores
                                 older games already keep under their own keys
     headline(slug)              the entry to show on a card (or null)
     format(entry)               "1,240", "3:07", "12 solved" ...
     onChange(fn)                fn() on same-tab changes and changes from other tabs
*/
(function (root) {
  'use strict';
  if (root.HubScores) return;

  var K_SCORES = 'hub:scores';
  var K_FAVS = 'hub:favorites';
  var K_RECENT = 'hub:recent';
  var MAX_RECENT = 12;
  var MAX_FAVS = 200;
  var SLUG_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;

  /* ── storage helpers (storage may be blocked or full) ──────────────────── */
  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      var v = JSON.parse(raw);
      return v === null || v === undefined ? fallback : v;
    } catch (_) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; }
  }
  function rawNum(key) {
    try {
      var n = parseFloat(localStorage.getItem(key));
      return isFinite(n) && n > 0 ? n : 0;
    } catch (_) { return 0; }
  }
  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

  /* ── change notification ───────────────────────────────────────────────── */
  var listeners = [];
  function notify() {
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](); } catch (_) {}
    }
  }
  function onChange(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }
  /* Other tabs (a game open in a second tab) */
  try {
    root.addEventListener('storage', function (e) {
      if (!e.key || e.key.indexOf('hub:') === 0 || /:(best|bestScore|progress|record)/.test(e.key)) notify();
    });
  } catch (_) {}

  /* ── slugs ─────────────────────────────────────────────────────────────── */
  function cleanSlug(s) {
    s = typeof s === 'string' ? s.toLowerCase() : '';
    return SLUG_RE.test(s) ? s : '';
  }
  function slugFromPath() {
    var m = /\/games\/([^\/]+)\//.exec((root.location && root.location.pathname || '') + '/');
    return m ? cleanSlug(m[1]) : '';
  }

  /* ── recently played ───────────────────────────────────────────────────── */
  function recentList() {
    var list = read(K_RECENT, []);
    if (!Array.isArray(list)) return [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var s = cleanSlug(list[i] && list[i].s);
      if (s && out.indexOf(s) === -1) out.push(s);
    }
    return out;
  }
  function played(slug) {
    slug = cleanSlug(slug || slugFromPath());
    if (!slug) return false;
    var list = read(K_RECENT, []);
    if (!Array.isArray(list)) list = [];
    list = list.filter(function (r) { return r && r.s !== slug; });
    list.unshift({ s: slug, t: Date.now() });
    write(K_RECENT, list.slice(0, MAX_RECENT));
    notify();
    return true;
  }

  /* ── favourites ────────────────────────────────────────────────────────── */
  function favList() {
    var list = read(K_FAVS, []);
    if (!Array.isArray(list)) return [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var s = cleanSlug(list[i]);
      if (s && out.indexOf(s) === -1) out.push(s);
    }
    return out;
  }
  function isFavorite(slug) { return favList().indexOf(slug) !== -1; }
  function setFavorite(slug, on) {
    slug = cleanSlug(slug);
    if (!slug) return false;
    var list = favList().filter(function (s) { return s !== slug; });
    if (on) list.push(slug);
    write(K_FAVS, list.slice(-MAX_FAVS));
    notify();
    return !!on;
  }
  function toggleFavorite(slug) { return setFavorite(slug, !isFavorite(slug)); }

  /* ── high scores ───────────────────────────────────────────────────────── */
  function parseOpts(opts) {
    opts = opts || {};
    return {
      variant: String(opts.variant || 'main').slice(0, 24),
      lower: !!opts.lower,
      fmt: opts.fmt === 'time' ? 'time' : 'num',
      unit: String(opts.unit || '').slice(0, 12),
      label: String(opts.label || '').slice(0, 24),
      order: typeof opts.order === 'number' && isFinite(opts.order) ? opts.order : 99
    };
  }

  /* Read-modify-write one entry. `next(prev)` returns the new value or null to keep. */
  function update(slug, o, next) {
    var all = read(K_SCORES, {});
    if (!isObj(all)) all = {};
    var game = isObj(all[slug]) ? all[slug] : (all[slug] = {});
    var prev = isObj(game[o.variant]) && typeof game[o.variant].v === 'number' ? game[o.variant] : null;
    var value = next(prev);
    if (value === null) return false;
    game[o.variant] = { v: value, at: Date.now(), lower: o.lower ? 1 : 0, fmt: o.fmt, unit: o.unit, label: o.label, o: o.order };
    if (!write(K_SCORES, all)) return false;
    notify();
    return true;
  }

  function report(slug, value, opts) {
    if (typeof slug === 'number') { opts = value; value = slug; slug = ''; } /* report(value, opts) */
    slug = cleanSlug(slug || slugFromPath());
    value = Number(value);
    if (!slug || !isFinite(value) || value <= 0) return false;
    var o = parseOpts(opts);
    return update(slug, o, function (prev) {
      if (!prev) return value;
      return (o.lower ? value < prev.v : value > prev.v) ? value : null;
    });
  }

  function add(slug, n, opts) {
    slug = cleanSlug(slug || slugFromPath());
    n = Number(n);
    if (!slug || !isFinite(n) || n <= 0) return false;
    var o = parseOpts(opts);
    return update(slug, o, function (prev) { return (prev ? prev.v : 0) + n; });
  }

  /* Best scores that older games already keep under their own keys. The hub reads
     them directly, so the board is useful before a game is touched. Entries from
     the hub store win only when they are better. */
  function legacyEntries(slug) {
    var out = [];
    function add(variant, label, v, extra) {
      if (!v) return;
      var e = { variant: variant, label: label || '', v: v, at: 0, lower: 0, fmt: 'num', unit: '', o: out.length + 1 };
      for (var k in extra) e[k] = extra[k];
      out.push(e);
    }
    function single(key, unit) { add('main', '', rawNum(key), { unit: unit || '' }); }

    switch (slug) {
      case 'snake': {
        var best = 0;
        try {
          for (var i = 0; i < localStorage.length; i++) {
            var k = localStorage.key(i);
            if (k && k.indexOf('snake:bestScore:') === 0) best = Math.max(best, rawNum(k));
          }
        } catch (_) {}
        add('main', '', best);
        break;
      }
      case 'debris-drift': single('debris:best'); break;
      case 'sky-stacker': single('stack:best'); break;
      case 'orbit-hop': single('orbit:best'); break;
      case 'jet-courier': single('jet:best'); break;
      case 'shamble-town': single('shamble:best'); break;
      case 'flow-works': single('flow:best'); break;
      case 'sudoku':
        ['hard', 'medium', 'easy'].forEach(function (d) {
          add(d, d.charAt(0).toUpperCase() + d.slice(1), rawNum('sudoku:best:' + d), { lower: 1, fmt: 'time' });
        });
        break;
      case 'dots-boxes': {
        var rec = read('dots:record', {});
        if (isObj(rec)) {
          [['hard', 'Hard'], ['easy', 'Easy']].forEach(function (m) {
            var r = rec[m[0]];
            if (isObj(r) && r.w > 0) add(m[0], m[1], r.w, { unit: 'wins' });
          });
        }
        break;
      }
      case 'solitaire':
        [['d1', 'Draw 1'], ['d3', 'Draw 3']].forEach(function (m) {
          var rec = read('sol:best:' + m[0], null);
          if (isObj(rec) && rec.time > 0) add(m[0], m[1], rec.time, { lower: 1, fmt: 'time' });
        });
        break;
      case 'pixel-logic': {
        var progress = read('pixel:progress', {});
        var solved = 0;
        if (isObj(progress)) for (var id in progress) if (isObj(progress[id]) && progress[id].solved) solved++;
        add('main', '', solved, { unit: 'solved' });
        break;
      }
    }
    return out;
  }
  var LEGACY_SLUGS = ['snake', 'debris-drift', 'sky-stacker', 'orbit-hop', 'jet-courier',
    'shamble-town', 'flow-works', 'sudoku', 'solitaire', 'pixel-logic', 'dots-boxes'];

  function scores() {
    var stored = read(K_SCORES, {});
    if (!isObj(stored)) stored = {};
    var result = {};
    var slugs = Object.keys(stored);
    LEGACY_SLUGS.forEach(function (s) { if (slugs.indexOf(s) === -1) slugs.push(s); });

    slugs.forEach(function (slug) {
      if (!cleanSlug(slug)) return;
      var byVariant = {};
      var order = [];
      function put(e) {
        var cur = byVariant[e.variant];
        if (!cur) { byVariant[e.variant] = e; order.push(e.variant); return; }
        if (e.lower ? e.v < cur.v : e.v > cur.v) {
          e.label = e.label || cur.label;
          byVariant[e.variant] = e;
        }
      }
      legacyEntries(slug).forEach(put);
      var game = isObj(stored[slug]) ? stored[slug] : {};
      Object.keys(game).forEach(function (variant) {
        var g = game[variant];
        if (!isObj(g) || typeof g.v !== 'number' || !isFinite(g.v)) return;
        put({
          variant: variant,
          label: typeof g.label === 'string' ? g.label : '',
          v: g.v,
          at: g.at || 0,
          lower: g.lower ? 1 : 0,
          fmt: g.fmt === 'time' ? 'time' : 'num',
          unit: typeof g.unit === 'string' ? g.unit : '',
          o: typeof g.o === 'number' ? g.o : 99
        });
      });
      if (order.length) {
        /* "main" first, then the game's own ordering (hardest mode first), then first-seen */
        result[slug] = order.map(function (v, i) { return { e: byVariant[v], i: i }; })
          .sort(function (a, b) {
            var am = a.e.variant === 'main' ? 0 : 1, bm = b.e.variant === 'main' ? 0 : 1;
            return am - bm || (a.e.o - b.e.o) || (a.i - b.i);
          })
          .map(function (x) { return x.e; });
      }
    });
    return result;
  }

  function headline(slug, all) {
    var list = (all || scores())[slug];
    if (!list || !list.length) return null;
    return list[0]; /* scores() already puts "main", then the game's preferred variant, first */
  }

  function format(e) {
    if (!e) return '';
    var v = e.v, text;
    if (e.fmt === 'time') {
      var s = Math.round(v), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
      text = h ? h + ':' + (m < 10 ? '0' : '') + m + ':' + (sec < 10 ? '0' : '') + sec
               : m + ':' + (sec < 10 ? '0' : '') + sec;
    } else {
      text = Math.round(v) === v ? v.toLocaleString('en-US') : String(Math.round(v * 100) / 100);
    }
    return e.unit ? text + ' ' + e.unit : text;
  }

  root.HubScores = {
    report: report,
    add: add,
    played: played,
    recent: recentList,
    favorites: favList,
    isFavorite: isFavorite,
    setFavorite: setFavorite,
    toggleFavorite: toggleFavorite,
    scores: scores,
    headline: headline,
    format: format,
    onChange: onChange
  };

  /* On a game page (URL contains /games/<slug>/) loading this file counts as a visit. */
  if (slugFromPath()) played(slugFromPath());
})(window);
