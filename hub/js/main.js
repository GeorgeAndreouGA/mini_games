/* ===== Mini Games Hub — main.js ===== */

(function () {
  'use strict';

  var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var isTouchDevice = window.matchMedia('(hover: none), (pointer: coarse)').matches;

  function lsGetMotion() {
    try { return localStorage.getItem('hub-no-motion'); } catch (_) { return null; }
  }

  function touchMotionEnabled() {
    var stored = lsGetMotion();
    if (stored === '1') return false;
    if (stored === '0') return true;
    return true;
  }

  /* --- Staggered fade-in for game cards on load --- */
  function animateCards() {
    if (prefersReducedMotion) return; /* skip stagger; cards are already visible */
    var startOffset = isTouchDevice ? 16 : 24;
    var stagger = isTouchDevice ? 60 : 80;
    var cards = document.querySelectorAll('.game-card');
    cards.forEach(function (card, i) {
      card.style.opacity = '0';
      card.style.transform = 'translateY(' + startOffset + 'px)';
      card.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
      setTimeout(function () {
        card.style.opacity = '1';
        card.style.transform = 'translateY(0)';
      }, stagger * i);
    });
  }

  /* --- Subtle tilt effect on pointer move (desktop only) --- */
  function enableTilt() {
    if (window.matchMedia('(hover: none)').matches) return;

    var cards = document.querySelectorAll('.game-card');
    cards.forEach(function (card) {
      card.addEventListener('mousemove', function (e) {
        if (prefersReducedMotion || window._hubNoMotion) return;
        var rect = card.getBoundingClientRect();
        var x = e.clientX - rect.left;
        var y = e.clientY - rect.top;
        var midX = rect.width / 2;
        var midY = rect.height / 2;
        var rotateY = ((x - midX) / midX) * 6;   // max 6deg
        var rotateX = ((midY - y) / midY) * 6;
        card.style.transform = 'translateY(-6px) perspective(600px) rotateX(' + rotateX + 'deg) rotateY(' + rotateY + 'deg)';
      });

      card.addEventListener('mouseleave', function () {
        card.style.transform = '';
      });
    });
  }

  /* --- Sky morph: body background shifts to match hovered card's game theme --- */
  function enableHoverTheme() {
    if (window.matchMedia('(hover: none)').matches) return;

    var cards = document.querySelectorAll('.game-card');
    cards.forEach(function (card) {
      card.addEventListener('mouseenter', function () {
        document.body.dataset.hover = card.dataset.color;
        if (typeof window.playHoverSound === 'function') {
          window.playHoverSound(card.dataset.color);
        }
      });
      card.addEventListener('mouseleave', function () {
        delete document.body.dataset.hover;
      });
    });
  }

  function enableTouchCardFeedback() {
    if (!isTouchDevice) return;

    if (touchMotionEnabled() && !window._hubNoMotion) {
      document.body.classList.add('mobile-animate');
    } else {
      document.body.classList.remove('mobile-animate');
    }

    var cards = document.querySelectorAll('.game-card');

    function clearTouchState(card) {
      card.classList.remove('is-touch-active');
      card.classList.add('is-touch-release');
      window.setTimeout(function () {
        card.classList.remove('is-touch-release');
      }, 180);

      if (document.body.dataset.hover === card.dataset.color) {
        delete document.body.dataset.hover;
      }
    }

    cards.forEach(function (card) {
      card.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse') return;

        card.classList.remove('is-touch-release');
        card.classList.add('is-touch-active');
        document.body.dataset.hover = card.dataset.color;

        if (typeof window.playHoverSound === 'function') {
          window.playHoverSound(card.dataset.color);
        }
      }, { passive: true });

      card.addEventListener('pointerup', function () {
        clearTouchState(card);
      }, { passive: true });

      card.addEventListener('pointercancel', function () {
        clearTouchState(card);
      }, { passive: true });

      card.addEventListener('pointerleave', function () {
        card.classList.remove('is-touch-active');
        if (document.body.dataset.hover === card.dataset.color) {
          delete document.body.dataset.hover;
        }
      }, { passive: true });
    });
  }

  /* --- Init on DOM ready --- */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  function init() {
    animateCards();
    enableTilt();
    enableHoverTheme();
    enableTouchCardFeedback();
  }
})();
