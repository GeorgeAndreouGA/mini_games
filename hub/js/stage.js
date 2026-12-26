/*
 * Frameless, one-way-up layout shared by the games. Each game loads it after
 * fullscreen.js and says which way it is played:
 *
 *   <script src="../../js/stage.js?v=1" data-orient="portrait"></script>   (or "landscape")
 *
 * - Phones and tablets cannot play the other way round. Android locks the screen once
 *   the game is full screen; everywhere else a "turn your device" card covers the game
 *   and the game is paused. PCs are never blocked.
 * - The page's How to Play moves behind a "?" button, and the back link becomes an arrow.
 * - window.hubStage lets canvas games fill the whole window (see layout()).
 *
 * Pausing: while the card or the help sheet is up the page reports itself as hidden, so
 * games pause exactly as they do when the player switches tabs. The older
 * `landscape-guard` event and window.__landscapeBlocked are sent as well.
 */
(function () {
    'use strict';

    var script = document.currentScript;
    var want = script && script.getAttribute('data-orient') === 'landscape' ? 'landscape' : 'portrait';
    var coarse = window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
    var orientation = window.screen && window.screen.orientation;
    var canLock = Boolean(orientation && typeof orientation.lock === 'function');

    function handheld() {
        return navigator.maxTouchPoints > 0 && Boolean(coarse && coarse.matches);
    }

    function current() {
        // The screen's own orientation does not change when a keyboard shrinks the window.
        if (orientation && orientation.type) return orientation.type.indexOf('portrait') === 0 ? 'portrait' : 'landscape';
        return window.innerHeight >= window.innerWidth ? 'portrait' : 'landscape';
    }

    /* ── Pause ──────────────────────────────────────────────────────── */
    var reasons = {};
    var paused = false;
    function pause(reason, on) {
        reasons[reason] = on;
        var next = Boolean(reasons.rotate || reasons.help);
        if (next === paused) return;
        paused = next;
        try {
            if (next) {
                Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return true; } });
                Object.defineProperty(document, 'visibilityState', { configurable: true, get: function () { return 'hidden'; } });
            } else {
                delete document.hidden;
                delete document.visibilityState;
            }
        } catch (_) { return; }
        document.dispatchEvent(new Event('visibilitychange'));
    }

    /* ── Turn your device ───────────────────────────────────────────── */
    var card = null;
    var blocked = false;

    function buildCard() {
        var device = Math.min(window.screen.width, window.screen.height) >= 600 ? 'tablet' : 'phone';
        var turn = want === 'portrait' ? 'Turn your ' + device + ' upright' : 'Turn your ' + device + ' sideways';
        card = document.createElement('div');
        card.id = 'hub-rotate';
        card.setAttribute('role', 'alertdialog');
        card.setAttribute('aria-modal', 'true');
        card.setAttribute('aria-labelledby', 'hub-rotate-title');
        card.style.cssText = 'position:fixed;inset:0;z-index:100000;display:none;flex-direction:column;align-items:center;' +
            'justify-content:center;gap:14px;padding:20px;box-sizing:border-box;background:#0f1324;color:#fff;' +
            'text-align:center;font-family:Inter,system-ui,sans-serif;touch-action:manipulation;';
        var frame = want === 'portrait' ? 'width:54px;height:92px' : 'width:92px;height:54px';
        card.innerHTML =
            '<div aria-hidden="true" style="' + frame + ';border:5px solid #ffe600;border-radius:12px"></div>' +
            '<p id="hub-rotate-title" style="margin:0;font:400 2rem/1.15 Bangers,Inter,sans-serif;letter-spacing:.04em">' + turn + '</p>' +
            '<p style="margin:0;font-size:.95rem;opacity:.85">This game is played ' + (want === 'portrait' ? 'vertically' : 'horizontally') + ' only.</p>' +
            '<button type="button" hidden style="font:700 1rem Inter,system-ui,sans-serif;padding:10px 22px;border-radius:10px;' +
            'border:3px solid #111;background:#ffe600;color:#111;cursor:pointer">Rotate for me</button>' +
            '<a href="../../" style="color:#fff;font-weight:700">Back to Hub</a>';
        var button = card.querySelector('button');
        if (canLock && window.hubFullscreen) {
            button.hidden = false;
            button.addEventListener('click', function () {
                window.hubFullscreen.enter().then(lock).catch(function () { button.hidden = true; });
            });
        }
        // Nothing under the card should react to a press or a key.
        ['pointerdown', 'mousedown', 'touchstart', 'click'].forEach(function (type) {
            card.addEventListener(type, function (e) { e.stopPropagation(); }, { passive: true });
        });
        document.body.appendChild(card);
    }

    function lock() {
        if (!canLock || !handheld()) return Promise.resolve();
        return orientation.lock(want).catch(function () { /* iOS, or not in full screen */ });
    }

    function check() {
        var next = handheld() && current() !== want;
        if (next && !card) buildCard();
        if (card) card.style.display = next ? 'flex' : 'none';
        if (next === blocked) return;
        blocked = next;
        window.__landscapeBlocked = next;
        document.body.classList.toggle('rotate-needed', next);
        window.dispatchEvent(new CustomEvent('landscape-guard', { detail: { blocked: next } }));
        pause('rotate', next);
    }

    /* ── Filling the window ─────────────────────────────────────────── */
    function viewport() {
        return { w: Math.max(1, document.documentElement.clientWidth), h: Math.max(1, window.innerHeight) };
    }

    // Window space covered by the floating score row (top) and touch buttons (bottom).
    function insets() {
        var vh = viewport().h;
        var out = { top: 0, bottom: 0 };
        var each = function (selector, fn) {
            var list = document.querySelectorAll(selector);
            for (var i = 0; i < list.length; i++) {
                var r = list[i].getBoundingClientRect();
                if (r.width && r.height) fn(r);
            }
        };
        each('.stage-hud', function (r) { out.top = Math.max(out.top, r.bottom); });
        each('.stage-controls', function (r) { out.bottom = Math.max(out.bottom, vh - r.top); });
        return out;
    }

    /*
     * A game drawn for a width x height field: returns the larger world that covers the
     * whole window with that field inside it, clear of the score row and buttons.
     *   width, height  size of the world in game units
     *   x, y           where the field's top-left corner sits in the world
     *   scale          CSS pixels per game unit
     * options.alignY   0 keeps the field at the top of the free space, 1 at the bottom
     */
    function layout(width, height, options) {
        var alignY = options && options.alignY !== undefined ? options.alignY : 0.5;
        var view = viewport();
        var safe = insets();
        var free = Math.max(view.h * 0.5, view.h - safe.top - safe.bottom);
        var scale = Math.min(view.w / width, free / height);
        var w = Math.round(view.w / scale);
        var h = Math.round(view.h / scale);
        return {
            width: w,
            height: h,
            x: Math.round((w - width) / 2),
            y: Math.round(Math.min(h - height, safe.top / scale + Math.max(0, free / scale - height) * alignY)),
            scale: scale
        };
    }

    // Extra drawing resolution for a canvas of width x height game units, in halves.
    function renderScale(width, height) {
        var needed = viewport().w / width * Math.min(window.devicePixelRatio || 1, 3);
        var k = Math.min(2, Math.max(1, Math.ceil((needed - 0.1) * 2) / 2));
        while (k > 1 && width * height * k * k > 3.2e6) k -= 0.5;
        return k;
    }

    var listeners = [];
    var queued = false;
    function changed() {
        if (queued) return;
        queued = true;
        window.requestAnimationFrame(function () {
            queued = false;
            listeners.forEach(function (fn) { fn(); });
        });
    }

    window.hubStage = {
        orient: want,
        layout: layout,
        insets: insets,
        renderScale: renderScale,
        // Called after the window, the score row or the buttons change size.
        onResize: function (fn) { listeners.push(fn); }
    };

    /* ── Corner buttons ─────────────────────────────────────────────── */
    function addHelp() {
        var help = document.querySelector('details.how-to-play');
        if (!help) return;
        var button = document.createElement('button');
        button.type = 'button';
        button.id = 'hub-help-btn';
        button.textContent = '?';
        button.setAttribute('aria-label', 'How to play');
        button.title = 'How to play';

        var close = document.createElement('button');
        close.type = 'button';
        close.className = 'hub-help-close';
        close.textContent = '✕';
        close.setAttribute('aria-label', 'Close');
        help.appendChild(close);
        // Out of the game's column, so nothing clips or covers it.
        document.body.appendChild(help);

        function set(open) {
            help.open = open;
            document.body.classList.toggle('hub-help-open', open);
            pause('help', open);
            if (open) close.focus();
        }
        button.addEventListener('click', function (e) {
            set(!document.body.classList.contains('hub-help-open'));
            if (e.detail) button.blur();
        });
        close.addEventListener('click', function () { set(false); });
        help.addEventListener('toggle', function () {
            if (!help.open && document.body.classList.contains('hub-help-open')) set(false);
        });
        // A press outside closes the sheet without also playing a move. The game must not
        // see any part of the press: one that cancels a touch also cancels its click.
        ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click'].forEach(function (type) {
            window.addEventListener(type, function (e) {
                if (!document.body.classList.contains('hub-help-open')) return;
                if (help.contains(e.target) || button.contains(e.target)) return;
                e.stopPropagation();
                // A greyed-out button under the finger never gets a click.
                var dead = type === 'pointerup' && e.target.closest && e.target.closest('button:disabled');
                if (type === 'click') e.preventDefault();
                else if (!dead) return;
                set(false);
            }, { capture: true, passive: type !== 'click' });
        });
        window.addEventListener('keydown', function (e) {
            if (!document.body.classList.contains('hub-help-open')) return;
            if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); set(false); }
        }, true);
        ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'touchend'].forEach(function (type) {
            button.addEventListener(type, function (e) { e.stopPropagation(); }, { passive: true });
        });
        document.body.appendChild(button);
    }

    function compactBackLink() {
        var link = document.querySelector('.back-link');
        if (!link) return;
        link.textContent = '←';
        link.setAttribute('aria-label', 'Back to Hub');
        link.title = 'Back to Hub';
    }

    /* ── Wire up ────────────────────────────────────────────────────── */
    window.__landscapeBlocked = false;

    function start() {
        compactBackLink();
        addHelp();
        check();
        window.addEventListener('resize', function () { check(); changed(); });
        window.addEventListener('orientationchange', function () {
            window.setTimeout(function () { check(); changed(); }, 250);
        });
        if (orientation && orientation.addEventListener) orientation.addEventListener('change', check);
        document.addEventListener('fullscreenchange', function () {
            if (document.fullscreenElement) lock();
            changed();
        });
        window.addEventListener('pagehide', function () {
            try { orientation.unlock(); } catch (_) {}
        });
        if (window.ResizeObserver) {
            var observer = new ResizeObserver(changed);
            var list = document.querySelectorAll('.stage-hud, .stage-controls');
            for (var i = 0; i < list.length; i++) observer.observe(list[i]);
        }
        changed();
    }

    // After the page's other scripts, so games are listening.
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start);
})();
