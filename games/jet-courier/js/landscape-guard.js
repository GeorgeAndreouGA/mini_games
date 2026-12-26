/*
 * Landscape guard: this game is made for a phone held sideways.
 *
 * - CSS (see .rotate-prompt in css/style.css) shows a full-screen "turn your phone" card
 *   whenever a phone is held upright, so it works even before this script runs.
 * - This script pauses the game while that card is up, and where the browser allows it
 *   (Chrome on Android: fullscreen + Screen Orientation API) it locks the screen to
 *   landscape on the first tap so the phone rotates by itself. iOS has no such API, so
 *   there the card simply waits for the player to turn the phone.
 *
 * The game listens for the `landscape-guard` event (detail.blocked) and for
 * window.__landscapeBlocked.
 */
(function () {
    'use strict';

    var PORTRAIT_PHONE = '(orientation: portrait) and (pointer: coarse) and (max-width: 500px)';
    var mq = window.matchMedia ? window.matchMedia(PORTRAIT_PHONE) : null;
    var prompt = document.getElementById('rotate-prompt');
    var rotateBtn = document.getElementById('rotate-btn');

    var orientation = window.screen && window.screen.orientation;
    var canLock = Boolean(orientation && typeof orientation.lock === 'function');
    var canFullscreen = Boolean(document.documentElement.requestFullscreen);
    var tries = 0;
    var locked = false;

    function isBlocked() {
        return Boolean(mq && mq.matches);
    }

    function announce() {
        var blocked = isBlocked();
        window.__landscapeBlocked = blocked;
        document.body.classList.toggle('rotate-needed', blocked);
        if (prompt) prompt.setAttribute('aria-hidden', blocked ? 'false' : 'true');
        window.dispatchEvent(new CustomEvent('landscape-guard', { detail: { blocked: blocked } }));
    }

    // Ask for landscape. Needs a user gesture, and browsers only allow the lock in fullscreen.
    function lockLandscape() {
        if (!canLock || locked) return Promise.resolve(false);
        var lock = function () {
            return orientation.lock('landscape').then(function () {
                locked = true;
                return true;
            });
        };
        var go;
        if (document.fullscreenElement || !canFullscreen) {
            go = lock();
        } else {
            var full = window.hubFullscreen
                ? window.hubFullscreen.enter()
                : document.documentElement.requestFullscreen({ navigationUI: 'hide' });
            go = full.then(lock);
        }
        return go.catch(function () { return false; });
    }

    // Any phone, either orientation, gets one try per tap (max 3) until the lock sticks.
    function onTap(e) {
        if (!canLock || locked || tries >= 3) return;
        // The player left full screen: do not push them back in.
        if (window.hubFullscreen && window.hubFullscreen.optedOut()) return;
        if (!window.matchMedia('(pointer: coarse)').matches) return;
        if (Math.min(window.innerWidth, window.innerHeight) > 500) return;
        if (e.target instanceof Element && e.target.closest('a[href]')) return;
        tries += 1;
        lockLandscape();
    }

    if (canLock) {
        document.addEventListener('touchend', onTap, { capture: true, passive: true });
        document.addEventListener('click', onTap, { capture: true, passive: true });
        if (rotateBtn) {
            rotateBtn.hidden = false;
            rotateBtn.addEventListener('click', function () {
                // If the browser refuses (e.g. iOS), drop the button and leave the tip to the player.
                lockLandscape().then(function (ok) { if (!ok) rotateBtn.hidden = true; });
            });
        }
        // Let go of the lock when leaving, so the hub is free to rotate again.
        window.addEventListener('pagehide', function () {
            try { orientation.unlock(); } catch (_) {}
        });
    }

    if (mq) {
        if (mq.addEventListener) mq.addEventListener('change', announce);
        else if (mq.addListener) mq.addListener(announce);
    }
    announce();
})();
