/* ===== Mini Games Hub — library.js =====
   Search, favourites, "Recently played" and the high-score board.
   Needs hub-scores.js (data layer). Reads the game cards straight from the DOM, so a
   game added to index.html shows up here automatically; the card only needs to be an
   <a class="game-card" href="games/<slug>/"> with .card-emoji and .card-title.
   Optional: data-tags="puzzle logic ..." on a card adds search keywords. */

(function () {
  'use strict';

  var HS = window.HubScores;
  var grid = document.getElementById('games-grid');
  if (!HS || !grid) return;

  /* Search keywords for the games that shipped before `data-tags` existed. */
  var TAGS = {
    'snake': 'arcade classic reflex',
    'tic-tac-toe': 'board strategy two player 2 player versus classic noughts crosses',
    'minesweeper': 'puzzle classic logic mines',
    'memory-cards': 'puzzle memory cards matching pairs',
    '2048': 'puzzle numbers merge tiles',
    'breakout': 'arcade bricks paddle ball classic',
    'tetris': 'puzzle blocks falling classic',
    'debris-drift': 'arcade space shooter asteroids ship',
    'sky-stacker': 'arcade tower stacking timing blocks',
    'orbit-hop': 'arcade space one tap planets',
    'dots-boxes': 'board strategy two player 2 player versus cpu pencil',
    'flow-works': 'puzzle pipes water logic plumbing',
    'solitaire': 'cards klondike patience',
    'sudoku': 'puzzle numbers logic grid',
    'pixel-logic': 'puzzle nonogram picross logic picture',
    'jet-courier': 'arcade runner jetpack endless action',
    'shamble-town': 'action shooter zombie survival waves'
  };

  var els = {
    search: document.getElementById('game-search'),
    clear: document.getElementById('search-clear'),
    favFilter: document.getElementById('fav-filter'),
    scoresOpen: document.getElementById('scores-open'),
    status: document.getElementById('search-status'),
    quick: document.getElementById('quick'),
    quickRecent: document.getElementById('quick-recent'),
    quickFavs: document.getElementById('quick-favs'),
    empty: document.getElementById('empty-state'),
    emptyText: document.getElementById('empty-text')
  };

  /* The "/" shortcut only makes sense with a keyboard */
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    els.search.placeholder = 'Search games  ( / )';
  } else {
    els.search.placeholder = 'Search games\u2026';
  }

  var onlyFavs = false;
  var games = [];              /* [{ card, slug, name, emoji, href, hay, favBtn, badge }] */
  var bySlug = {};

  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9\s]+/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  /* ── collect cards + decorate them ─────────────────────────────────────── */
  var STAR = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
    '<path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5 6.1 20.6l1.2-6.5L2.5 9.5l6.6-.9z" ' +
    'stroke-linejoin="round"/></svg>';

  function slugOf(href) {
    var m = /games\/([^\/?#]+)/.exec(href || '');
    return m ? m[1] : '';
  }

  function collect() {
    games = [];
    bySlug = {};
    var cards = grid.querySelectorAll('.game-card');
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var href = card.getAttribute('href') || '';
      var slug = slugOf(href);
      if (!slug) continue;
      var titleEl = card.querySelector('.card-title');
      var emojiEl = card.querySelector('.card-emoji');
      var descEl = card.querySelector('.card-desc');
      var name = titleEl ? titleEl.textContent.trim() : slug;
      var g = {
        card: card, slug: slug, name: name, href: href,
        emoji: emojiEl ? emojiEl.textContent.trim() : '',
        hay: norm([name, descEl ? descEl.textContent : '', slug.replace(/-/g, ' '),
          TAGS[slug] || '', card.getAttribute('data-tags') || ''].join(' ')),
        nameNorm: norm(name)
      };
      decorate(g);
      games.push(g);
      bySlug[slug] = g;
    }
  }

  function decorate(g) {
    var card = g.card;
    /* Favourite star */
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fav-btn';
    btn.innerHTML = STAR;
    btn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      HS.toggleFavorite(g.slug);
    });
    card.appendChild(btn);
    g.favBtn = btn;

    /* Best-score badge */
    var badge = document.createElement('span');
    badge.className = 'score-badge';
    badge.hidden = true;
    card.appendChild(badge);
    g.badge = badge;

    /* Opening a game counts as playing it (games that load hub-scores.js also record themselves) */
    card.addEventListener('click', function () { HS.played(g.slug); });
    card.addEventListener('auxclick', function (e) { if (e.button === 1) HS.played(g.slug); });
  }

  /* Card colour for chips and board rows, read from the card's own CSS. */
  var colorCache = {};
  function colorOf(g) {
    if (colorCache[g.slug]) return colorCache[g.slug];
    var cs = getComputedStyle(g.card), c = cs.backgroundColor;
    if (!c || c === 'transparent' || /rgba\(.*,\s*0\)$/.test(c)) {
      var m = (cs.backgroundImage || '').match(/rgb\(\s*\d+,\s*\d+,\s*\d+\s*\)/g);
      c = m ? m[m.length - 1] : '#ffe600';
    }
    colorCache[g.slug] = c;
    return c;
  }

  /* ── render: card state (stars + badges) ───────────────────────────────── */
  function renderCards() {
    var favs = HS.favorites();
    var all = HS.scores();
    games.forEach(function (g) {
      var fav = favs.indexOf(g.slug) !== -1;
      g.favBtn.classList.toggle('is-on', fav);
      g.favBtn.setAttribute('aria-pressed', fav ? 'true' : 'false');
      g.favBtn.setAttribute('aria-label', (fav ? 'Remove ' : 'Add ') + g.name + (fav ? ' from favourites' : ' to favourites'));
      g.favBtn.title = fav ? 'Remove from favourites' : 'Add to favourites';
      var h = HS.headline(g.slug, all);
      if (h) {
        g.badge.textContent = '🏆 ' + HS.format(h);
        g.badge.title = 'Your best' + (h.label ? ' (' + h.label + ')' : '');
        g.badge.hidden = false;
      } else {
        g.badge.hidden = true;
      }
    });
  }

  /* ── render: quick-play chips ──────────────────────────────────────────── */
  function chip(g, all) {
    var a = document.createElement('a');
    a.className = 'quick-chip';
    a.href = g.href;
    a.style.setProperty('--chip', colorOf(g));
    var e = document.createElement('span'); e.className = 'qc-emoji'; e.textContent = g.emoji; e.setAttribute('aria-hidden', 'true');
    var n = document.createElement('span'); n.className = 'qc-name'; n.textContent = g.name;
    a.appendChild(e); a.appendChild(n);
    var h = HS.headline(g.slug, all);
    if (h) {
      var b = document.createElement('span'); b.className = 'qc-best'; b.textContent = '🏆 ' + HS.format(h);
      a.appendChild(b);
    }
    a.addEventListener('click', function () { HS.played(g.slug); });
    return a;
  }

  function fillRow(row, list, all) {
    var box = row.querySelector('.quick-chips');
    box.textContent = '';
    list.forEach(function (g) { box.appendChild(chip(g, all)); });
    row.hidden = list.length === 0;
    return list.length;
  }

  function renderQuick() {
    var searching = !!els.search.value.trim() || onlyFavs;
    var all = HS.scores();
    var recent = HS.recent().map(function (s) { return bySlug[s]; }).filter(Boolean).slice(0, 6);
    var favSet = HS.favorites();
    var favs = games.filter(function (g) { return favSet.indexOf(g.slug) !== -1; });
    var n = fillRow(els.quickRecent, recent, all) + fillRow(els.quickFavs, favs, all);
    els.quick.hidden = searching || n === 0;
  }

  /* ── search + filter ───────────────────────────────────────────────────── */
  function applyFilter() {
    var q = norm(els.search.value);
    var tokens = q ? q.split(' ') : [];
    var favSet = HS.favorites();
    var shown = 0;
    games.forEach(function (g) {
      var ok = tokens.every(function (t) { return g.hay.indexOf(t) !== -1; });
      if (ok && onlyFavs && favSet.indexOf(g.slug) === -1) ok = false;
      g.card.hidden = !ok;
      g.match = ok;
      if (ok) shown++;
    });

    els.clear.hidden = !els.search.value;
    els.favFilter.setAttribute('aria-pressed', onlyFavs ? 'true' : 'false');

    var msg = '';
    if (shown === 0) {
      if (onlyFavs && !tokens.length) msg = 'No favourites yet. Tap the star on a game to pin it here.';
      else if (onlyFavs) msg = 'No favourites match “' + els.search.value.trim() + '”.';
      else msg = 'No games match “' + els.search.value.trim() + '”.';
    }
    els.empty.hidden = shown !== 0;
    els.emptyText.textContent = msg;
    els.status.textContent = (tokens.length || onlyFavs)
      ? (shown === 0 ? 'No games found' : shown + (shown === 1 ? ' game' : ' games') + ' shown')
      : '';
    renderQuick();
  }

  function refresh() {
    renderCards();
    applyFilter();
    if (modal.isOpen) renderBoard();
  }

  /* First visible match; prefers a name that starts with the query. */
  function topMatch() {
    var q = norm(els.search.value);
    var vis = games.filter(function (g) { return g.match; });
    if (!vis.length) return null;
    for (var i = 0; i < vis.length; i++) if (q && vis[i].nameNorm.indexOf(q) === 0) return vis[i];
    return vis[0];
  }

  els.search.addEventListener('input', applyFilter);
  els.search.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (els.search.value) { els.search.value = ''; applyFilter(); e.preventDefault(); }
      else els.search.blur();
    } else if (e.key === 'Enter') {
      var g = els.search.value.trim() ? topMatch() : null;
      if (g) { e.preventDefault(); HS.played(g.slug); window.location.href = g.href; }
    }
  });
  els.clear.addEventListener('click', function () {
    els.search.value = '';
    applyFilter();
    els.search.focus();
  });
  els.favFilter.addEventListener('click', function () {
    onlyFavs = !onlyFavs;
    applyFilter();
  });
  document.getElementById('empty-clear').addEventListener('click', function () {
    els.search.value = '';
    onlyFavs = false;
    applyFilter();
  });

  /* "/" jumps to search (not while typing, not over the intro splash or a dialog) */
  document.addEventListener('keydown', function (e) {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (t && t.isContentEditable)) return;
    if (document.getElementById('splash') || modal.isOpen) return;
    e.preventDefault();
    els.search.focus();
    els.search.select();
  });

  /* ── high-score board ──────────────────────────────────────────────────── */
  var modal = { isOpen: false, opener: null, root: null, panel: null, list: null, summary: null, more: null };

  function buildModal() {
    var root = document.createElement('div');
    root.className = 'scores-modal';
    root.id = 'scores-modal';
    root.hidden = true;
    root.innerHTML =
      '<div class="scores-backdrop"></div>' +
      '<div class="scores-panel" role="dialog" aria-modal="true" aria-labelledby="scores-title" tabindex="-1">' +
        '<header class="scores-head">' +
          '<h2 id="scores-title" class="scores-title">🏆 HIGH SCORES</h2>' +
          '<button type="button" class="scores-close" aria-label="Close high scores">✕</button>' +
        '</header>' +
        '<div class="scores-body">' +
          '<p class="scores-summary"></p>' +
          '<ol class="scores-list"></ol>' +
          '<div class="scores-more" hidden>' +
            '<h3 class="scores-more-title">Not on the board yet</h3>' +
            '<div class="quick-chips"></div>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(root);
    modal.root = root;
    modal.panel = root.querySelector('.scores-panel');
    modal.list = root.querySelector('.scores-list');
    modal.summary = root.querySelector('.scores-summary');
    modal.more = root.querySelector('.scores-more');

    root.querySelector('.scores-backdrop').addEventListener('click', closeBoard);
    root.querySelector('.scores-close').addEventListener('click', closeBoard);
    root.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeBoard(); return; }
      if (e.key !== 'Tab') return;
      var f = modal.panel.querySelectorAll('a[href], button:not([disabled])');
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === modal.panel)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }

  function renderBoard() {
    var all = HS.scores();
    var withScores = games.filter(function (g) { return all[g.slug]; });
    var without = games.filter(function (g) { return !all[g.slug]; });

    modal.summary.textContent = withScores.length
      ? withScores.length + ' of ' + games.length + ' games on the board. Your best results are saved on this device.'
      : 'No scores yet. Play a game and your best result lands here.';

    modal.list.textContent = '';
    withScores.forEach(function (g) {
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.className = 'score-row';
      a.href = g.href;
      a.style.setProperty('--chip', colorOf(g));
      a.addEventListener('click', function () { HS.played(g.slug); });

      var tile = document.createElement('span'); tile.className = 'sr-emoji'; tile.textContent = g.emoji; tile.setAttribute('aria-hidden', 'true');
      var name = document.createElement('span'); name.className = 'sr-name'; name.textContent = g.name;
      var vals = document.createElement('span'); vals.className = 'sr-vals';
      all[g.slug].forEach(function (e) {
        var p = document.createElement('span'); p.className = 'sr-pill';
        if (e.label) { var l = document.createElement('span'); l.className = 'sr-label'; l.textContent = e.label; p.appendChild(l); }
        var v = document.createElement('strong'); v.textContent = HS.format(e); p.appendChild(v);
        vals.appendChild(p);
      });
      a.appendChild(tile); a.appendChild(name); a.appendChild(vals);
      li.appendChild(a);
      modal.list.appendChild(li);
    });

    var box = modal.more.querySelector('.quick-chips');
    box.textContent = '';
    without.forEach(function (g) { box.appendChild(chip(g, {})); });
    modal.more.hidden = without.length === 0;
  }

  function openBoard() {
    if (!modal.root) buildModal();
    modal.opener = document.activeElement;
    modal.isOpen = true;
    renderBoard();
    modal.root.hidden = false;
    document.body.classList.add('scores-open');
    modal.panel.scrollTop = 0;
    modal.root.querySelector('.scores-body').scrollTop = 0;
    modal.panel.focus();
  }

  function closeBoard() {
    if (!modal.isOpen) return;
    modal.isOpen = false;
    modal.root.hidden = true;
    document.body.classList.remove('scores-open');
    if (modal.opener && modal.opener.focus) modal.opener.focus();
  }

  els.scoresOpen.addEventListener('click', openBoard);

  /* ── go ────────────────────────────────────────────────────────────────── */
  collect();
  refresh();
  HS.onChange(refresh);
  /* Coming back from a game (back button / bfcache) */
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
})();
