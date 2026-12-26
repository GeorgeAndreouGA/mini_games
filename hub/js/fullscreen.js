/*
 * Full screen for every game (loaded from each game as ../../js/fullscreen.js).
 *
 * The first tap or click takes the game full screen, and a small button beside the
 * settings button leaves or returns. Leaving on purpose (the button, Esc, the back
 * gesture) is remembered for the visit, so nobody is pushed back in.
 *
 * iPhone Safari has no full screen for web pages. There the button explains Add to
 * Home Screen: the hub then opens without browser bars (manifest.json and the meta
 * tags added below).
 *
 * The hub page loads it with data-button="off": it only needs the Home Screen tags.
 *
 * window.hubFullscreen.enter()     ask for full screen (used by landscape-guard.js)
 * window.hubFullscreen.optedOut()  the player left full screen during this visit
 * window.hubFullscreen.expected()  the game is, or is about to be, full screen
 */
(function () {
    'use strict';

    var script = document.currentScript;
    var base = script ? script.src.replace(/js\/fullscreen\.js.*$/, '') : '';
    var wantsButton = !script || script.getAttribute('data-button') !== 'off';

    var KEY = 'hub-fullscreen';
    var BUTTON_ID = 'hub-fullscreen-btn';
    var root = document.documentElement;
    var request = root.requestFullscreen || root.webkitRequestFullscreen;
    var exit = document.exitFullscreen || document.webkitExitFullscreen;
    var supported = Boolean(request && exit) &&
        document.fullscreenEnabled !== false && document.webkitFullscreenEnabled !== false;
    var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    // Already without browser bars: opened from the Home Screen, installed, or F11.
    var appLike = navigator.standalone === true || Boolean(window.matchMedia &&
        window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);

    var memory = false;
    function optedOut() {
        try { return window.sessionStorage.getItem(KEY) === 'off'; } catch (_) { return memory; }
    }
    function setOptedOut(off) {
        memory = off;
        try {
            if (off) window.sessionStorage.setItem(KEY, 'off');
            else window.sessionStorage.removeItem(KEY);
        } catch (_) { /* private mode */ }
    }

    function isFull() {
        return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    }

    var pending = null;
    function enter() {
        if (isFull() || appLike) return Promise.resolve();
        if (!supported) return Promise.reject(new Error('Full screen is not available'));
        if (pending) return pending;
        var result;
        try {
            result = request.call(root, { navigationUI: 'hide' });
        } catch (err) {
            return Promise.reject(err);
        }
        // Old WebKit returns nothing; give it a moment to switch.
        if (!result || !result.then) {
            result = new Promise(function (resolve) { window.setTimeout(resolve, 600); });
        }
        var done = function () { pending = null; };
        result.then(done, done);
        pending = result;
        return result;
    }

    window.hubFullscreen = {
        enter: enter,
        optedOut: optedOut,
        expected: function () { return supported && !appLike && !optedOut(); }
    };

    /* ── Add to Home Screen ─────────────────────────────────────────── */
    function addHead(tag, attrs) {
        var el = document.createElement(tag);
        Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
        document.head.appendChild(el);
        return el;
    }
    if (base) {
        addHead('link', { rel: 'manifest', href: base + 'manifest.json' });
        addHead('link', { rel: 'apple-touch-icon', href: base + 'icons/apple-touch-icon.png' });
    }
    addHead('meta', { name: 'mobile-web-app-capable', content: 'yes' });
    addHead('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
    addHead('meta', { name: 'apple-mobile-web-app-title', content: 'Mini Games' });

    if (!wantsButton || appLike || (!supported && !ios)) return;

    /* ── First tap or click ─────────────────────────────────────────── */
    if (supported) {
        window.addEventListener('pointerup', function (e) {
            if (e.button > 0 || isFull() || optedOut()) return;
            var t = e.target;
            // Links leave the page, and text fields bring up the keyboard.
            if (t && t.closest && t.closest('a[href], input, textarea, select, label, #' + BUTTON_ID)) return;
            enter().catch(function () { /* refused: the button is still there */ });
        }, true);
    }

    /* ── Remember a deliberate exit ─────────────────────────────────── */
    var wasFull = false;
    var leaving = false;
    window.addEventListener('pagehide', function () { leaving = true; });
    window.addEventListener('pageshow', function () { leaving = false; });

    function onChange() {
        var full = isFull();
        if (wasFull && !full) {
            // Changing page or switching apps also drops full screen. Only remember an
            // exit made while the game stays in front of the player.
            window.setTimeout(function () {
                if (!leaving && document.visibilityState === 'visible' && !isFull()) setOptedOut(true);
            }, 400);
        }
        wasFull = full;
        paint();
        schedule();
    }
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);

    /* ── The button ─────────────────────────────────────────────────── */
    var ICON_ENTER = 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5';
    var ICON_EXIT = 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5';
    var button = null;
    var path = null;
    var tip = null;
    var spot = null;

    function paint() {
        if (!button) return;
        var full = isFull();
        var label = full ? 'Leave full screen' : 'Full screen';
        button.setAttribute('aria-label', label);
        button.title = label;
        path.setAttribute('d', full ? ICON_EXIT : ICON_ENTER);
    }

    function showTip() {
        if (tip) { tip.remove(); tip = null; return; }
        tip = document.createElement('div');
        tip.id = 'hub-fullscreen-tip';
        tip.setAttribute('role', 'status');
        tip.textContent = 'For full screen here, tap Share, then “Add to Home Screen”, and open the games from that icon.';
        tip.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9000;' +
            'box-sizing:border-box;width:min(340px,calc(100vw - 24px));padding:12px 14px;border-radius:12px;' +
            'background:#111;color:#fff;border:2px solid #fff;font:600 14px/1.4 system-ui,sans-serif;text-align:center;';
        document.body.appendChild(tip);
        window.setTimeout(function () { if (tip) { tip.remove(); tip = null; } }, 7000);
    }

    function onButton() {
        if (!supported) { showTip(); return; }
        if (isFull()) {
            setOptedOut(true);
            var out = exit.call(document);
            if (out && out.catch) out.catch(function () {});
        } else {
            setOptedOut(false);
            enter().catch(function () {});
        }
    }

    function settingsButton() {
        var el = document.querySelector('[id$="-settings-btn"]');
        return el && visible(el) ? el : null;
    }

    function visible(el) {
        var r = el.getBoundingClientRect();
        if (!r.width || !r.height) return false;
        var s = window.getComputedStyle(el);
        return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
    }

    // Take the settings button's look, so the pair matches each game.
    function dress(anchor) {
        var s = button.style;
        if (anchor) {
            var a = window.getComputedStyle(anchor);
            s.width = anchor.offsetWidth + 'px';
            s.height = anchor.offsetHeight + 'px';
            s.background = a.backgroundColor;
            s.border = a.borderTopWidth + ' ' + a.borderTopStyle + ' ' + a.borderTopColor;
            s.borderRadius = a.borderTopLeftRadius;
            s.boxShadow = a.boxShadow;
            var line = anchor.querySelector('svg path, svg circle');
            var stroke = line ? window.getComputedStyle(line).stroke : '';
            s.color = stroke && stroke !== 'none' ? stroke : '#111';
        } else {
            s.width = '40px';
            s.height = '40px';
            s.background = 'rgba(12,14,24,0.72)';
            s.border = '2px solid rgba(255,255,255,0.65)';
            s.borderRadius = '10px';
            s.boxShadow = 'none';
            s.color = '#fff';
        }
    }

    var probe = null;
    function safeArea() {
        if (!probe) {
            probe = document.createElement('div');
            probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;top:0;left:0;width:0;height:0;' +
                'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);';
            document.body.appendChild(probe);
        }
        var s = window.getComputedStyle(probe);
        return {
            top: parseFloat(s.paddingTop) || 0, right: parseFloat(s.paddingRight) || 0,
            bottom: parseFloat(s.paddingBottom) || 0, left: parseFloat(s.paddingLeft) || 0
        };
    }

    var CONTROLS = 'a[href], button, input, select, textarea, summary, [role="button"], .hud, .hud-item';
    var SURFACES = CONTROLS + ', canvas, .fit-board, h1, [class*="score"]';

    function rects(selector, vw, vh) {
        var out = [];
        var list = document.querySelectorAll(selector);
        for (var i = 0; i < list.length; i++) {
            var el = list[i];
            if (el === button || !visible(el)) continue;
            var r = el.getBoundingClientRect();
            // Full-window backgrounds (weather, stars) are not in the way.
            if (r.width >= vw - 2 && r.height >= vh - 2 && window.getComputedStyle(el).pointerEvents === 'none') continue;
            out.push(r);
        }
        return out;
    }

    function clear(box, blocks, vw, vh) {
        if (box.x < 0 || box.y < 0 || box.x + box.w > vw || box.y + box.h > vh) return false;
        for (var i = 0; i < blocks.length; i++) {
            var r = blocks[i];
            if (box.x < r.right + 4 && box.x + box.w > r.left - 4 && box.y < r.bottom + 4 && box.y + box.h > r.top - 4) return false;
        }
        return true;
    }

    function place() {
        if (!button) return;
        var anchor = settingsButton();
        dress(anchor);
        var vw = root.clientWidth, vh = window.innerHeight;
        var w = button.offsetWidth || 40, h = button.offsetHeight || 40;
        var safe = safeArea();
        var spots = [];
        var at = function (x, y) { spots.push({ x: Math.round(x), y: Math.round(y), w: w, h: h }); };
        if (anchor) {
            var a = anchor.getBoundingClientRect();
            var inward = a.left + a.width / 2 > vw / 2 ? -1 : 1;
            var away = a.top + a.height / 2 > vh / 2 ? -1 : 1;
            var midY = a.top + (a.height - h) / 2;
            at(inward < 0 ? a.left - w - 10 : a.right + 10, midY);
            at(a.left + (a.width - w) / 2, away < 0 ? a.top - h - 10 : a.bottom + 10);
            at(inward < 0 ? a.left - 2 * w - 20 : a.right + w + 20, midY);
        }
        var left = 10 + safe.left, right = vw - w - 10 - safe.right;
        var top = 10 + safe.top, bottom = vh - h - 10 - safe.bottom;
        at(right, top);
        at(right, bottom);
        at(left, bottom);
        at(left, top);
        // Below and beside whatever usually sits in the top corners.
        at(right, top + 52);
        at(right - 140, top);
        at(left + 90, top);
        at(vw / 2 - w / 2, top);

        var surfaces = rects(SURFACES, vw, vh);
        var controls = rects(CONTROLS, vw, vh);
        var free = function (blocks, list) {
            for (var i = 0; i < list.length; i++) if (clear(list[i], blocks, vw, vh)) return list[i];
            return null;
        };
        // Stay put while the current place is still free, so the button does not wander.
        var keep = spot && spot.w === w && spots.some(function (s) { return s.x === spot.x && s.y === spot.y; }) &&
            clear(spot, spot.onSurface ? controls : surfaces, vw, vh);
        if (!keep) {
            var next = free(surfaces, spots);
            if (next) next.onSurface = false;
            else {
                next = free(controls, spots) || spots[0];
                next.onSurface = true;
            }
            spot = next;
        }
        button.style.left = spot.x + 'px';
        button.style.top = spot.y + 'px';
    }

    var queued = false;
    function schedule() {
        if (queued) return;
        queued = true;
        window.requestAnimationFrame(function () {
            queued = false;
            place();
        });
    }

    function build() {
        button = document.createElement('button');
        button.type = 'button';
        button.id = BUTTON_ID;
        button.style.cssText = 'position:fixed;top:-100px;left:0;z-index:7900;box-sizing:border-box;padding:0;margin:0;' +
            'display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;';
        var ns = 'http://www.w3.org/2000/svg';
        var svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('width', '58%');
        svg.setAttribute('height', '58%');
        svg.setAttribute('aria-hidden', 'true');
        svg.style.cssText = 'fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;pointer-events:none;';
        path = document.createElementNS(ns, 'path');
        svg.appendChild(path);
        button.appendChild(svg);
        // Keep the press from also playing the game underneath.
        ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'keydown', 'keyup'].forEach(function (type) {
            button.addEventListener(type, function (e) {
                if (type.indexOf('key') === 0 && e.key !== 'Enter' && e.key !== ' ') return;
                e.stopPropagation();
            }, { passive: true });
        });
        button.addEventListener('click', function (e) {
            e.stopPropagation();
            onButton();
            // Space would press it again instead of reaching the game.
            if (e.detail) button.blur();
        });
        document.body.appendChild(button);
        // Nothing to press while a phone game is asking to be turned sideways.
        addHead('style', {}).textContent = 'body.rotate-needed #' + BUTTON_ID + '{display:none !important}';
        paint();
        schedule();
    }

    function start() {
        build();
        window.addEventListener('resize', schedule);
        window.addEventListener('orientationchange', function () { window.setTimeout(schedule, 250); });
        // Games build and hide their own controls as play starts and ends.
        window.setInterval(function () { if (document.visibilityState === 'visible') place(); }, 700);
    }

    // After the other scripts, so the settings button exists.
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start);
})();
