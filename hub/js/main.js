/* ===== Mini Games Hub — main.js ===== */

(function () {
  'use strict';

  /* --- Staggered fade-in for game cards on load --- */
  function animateCards() {
    var cards = document.querySelectorAll('.game-card');
    cards.forEach(function (card, i) {
      card.style.opacity = '0';
      card.style.transform = 'translateY(24px)';
      card.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
      setTimeout(function () {
        card.style.opacity = '1';
        card.style.transform = 'translateY(0)';
      }, 80 * i);
    });
  }

  /* --- Subtle tilt effect on pointer move (desktop only) --- */
  function enableTilt() {
    if (window.matchMedia('(hover: none)').matches) return;

    var cards = document.querySelectorAll('.game-card');
    cards.forEach(function (card) {
      card.addEventListener('mousemove', function (e) {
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

  /* --- Init on DOM ready --- */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  function init() {
    animateCards();
    enableTilt();
  }
})();
