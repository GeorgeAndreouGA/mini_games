/* hub/js/splash.js — Phase 6 intro splash
  sessionStorage gate — shows once per browser session.
  Sequence: logo draws in → subtitle pops → mascot waves.
  Requires explicit user input (tap/click/key) to continue.
  Respects prefers-reduced-motion (shows static intro, still waits for input). */

(function () {
  'use strict';

  /* ── Gate: skip if already seen this session ─────────────────────────── */
  try {
    if (sessionStorage.getItem('hub-splash-seen') === '1') return;
  } catch (_) {}

  var TOUCH = window.matchMedia('(hover: none), (pointer: coarse)').matches || ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  var OS_REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function prefersReducedMotion() {
    try {
      if (localStorage.getItem('hub-no-motion') === '1') return true;
    } catch (_) {}
    return OS_REDUCED && !TOUCH;
  }

  var REDUCED = prefersReducedMotion();

  /* ── Inject CSS ──────────────────────────────────────────────────────── */
  var styleEl = document.createElement('style');
  styleEl.textContent = [

    /* Overlay */
    '#splash {',
    '  position: fixed;',
    '  inset: 0;',
    '  z-index: 9000;',
    '  display: flex;',
    '  align-items: center;',
    '  justify-content: center;',
    '  overflow: hidden;',
    '  pointer-events: all;',
    '  cursor: pointer;',
    '}',

    /* Left and right curtain panels */
    '#splash-left, #splash-right {',
    '  position: absolute;',
    '  top: 0; bottom: 0;',
    '  width: 50%;',
    '  background-color: #f5f0e8;',
    '  background-image: radial-gradient(circle, rgba(0,0,0,0.13) 28%, transparent 28%);',
    '  background-size: 14px 14px;',
    '  border: none;',
    '  will-change: transform;',
    '  transition: transform 0.45s cubic-bezier(.7,0,.3,1);',
    '}',
    '#splash-left  { left: 0;   border-right: 4px solid #111; }',
    '#splash-right { right: 0;  border-left:  4px solid #111; }',
    '#splash.wiping #splash-left  { transform: translateX(-101%); }',
    '#splash.wiping #splash-right { transform: translateX(101%);  }',

    /* Content sits above panels */
    '#splash-content {',
    '  position: relative;',
    '  z-index: 1;',
    '  text-align: center;',
    '  display: flex;',
    '  flex-direction: column;',
    '  align-items: center;',
    '  gap: 0.6rem;',
    '  pointer-events: none;',
    '  user-select: none;',
    '  will-change: transform, opacity;',
    '}',

    '#splash.exiting #splash-content {',
    '  animation: splash-exit 0.26s ease forwards;',
    '}',

    '#splash.tap-dismiss {',
    '  animation: splash-tap-flash 0.16s ease-out forwards;',
    '}',

    '#splash.tap-dismiss #splash-left  { transform: translateX(-5%); }',
    '#splash.tap-dismiss #splash-right { transform: translateX(5%); }',

    '#splash.tap-dismiss #splash-content {',
    '  animation: splash-tap-dismiss 0.24s cubic-bezier(.22,.85,.22,1) forwards;',
    '}',

    '@keyframes splash-tap-dismiss {',
    '  0%   { transform: scale(1); opacity: 1; }',
    '  55%  { transform: scale(1.015) translateY(-2px); opacity: 1; }',
    '  100% { transform: scale(0.9) translateY(8px); opacity: 0; }',
    '}',

    '@keyframes splash-tap-flash {',
    '  0%   { opacity: 1; }',
    '  45%  { opacity: 0.96; }',
    '  100% { opacity: 1; }',
    '}',

    '@keyframes splash-exit {',
    '  0%   { transform: translateY(0) scale(1);    opacity: 1; }',
    '  40%  { transform: translateY(-8px) scale(1.03); opacity: 1; }',
    '  100% { transform: translateY(18px) scale(0.92); opacity: 0; }',
    '}',

    /* Logo box (yellow comic cover) */
    '#splash-logo {',
    '  background: #ffe600;',
    '  border: 5px solid #111;',
    '  box-shadow: 7px 7px 0 #111;',
    '  border-radius: 0.5rem;',
    '  padding: 1.4rem 2.6rem 1.2rem;',
    '  position: relative;',
    '  overflow: hidden;',
    '}',

    /* Ink draw wipe — a dark overlay that retracts left→right */
    '#splash-logo::after {',
    '  content: "";',
    '  position: absolute;',
    '  inset: 0;',
    '  background: #111;',
    '  transform-origin: left center;',
    '  transform: scaleX(1);',
    '  transition: transform 0.7s cubic-bezier(.4,0,.2,1);',
    '}',
    '#splash.logo-in #splash-logo::after {',
    '  transform: scaleX(0);',
    '}',

    /* Logo title */
    '#splash-title {',
    '  font-family: "Bangers","Inter",cursive;',
    '  font-size: clamp(2.4rem, 6vw, 4.4rem);',
    '  font-weight: 400;',
    '  letter-spacing: 0.07em;',
    '  color: #111;',
    '  line-height: 1.1;',
    '  text-shadow: 3px 4px 0 rgba(0,0,0,0.18);',
    '  position: relative;',
    '  z-index: 1;',
    '}',

    /* Subtitle badge */
    '#splash-sub {',
    '  display: inline-block;',
    '  margin-top: 0.5rem;',
    '  font-family: "Inter",system-ui,sans-serif;',
    '  font-size: 1rem;',
    '  font-weight: 700;',
    '  letter-spacing: 0.05em;',
    '  color: #111;',
    '  background: #fff;',
    '  border: 3px solid #111;',
    '  border-radius: 2rem;',
    '  padding: 0.3rem 1.3rem;',
    '  box-shadow: 3px 3px 0 #111;',
    '  position: relative;',
    '  z-index: 1;',
    '  transform: scale(0);',
    '  transition: transform 0.35s cubic-bezier(.5,1.8,.5,1);',
    '}',
    '#splash.sub-in #splash-sub {',
    '  transform: scale(1);',
    '}',

    /* Mascot */
    '#splash-mascot {',
    '  transform: translateY(60px);',
    '  opacity: 0;',
    '  transition: transform 0.5s cubic-bezier(.5,1.4,.5,1), opacity 0.4s ease;',
    '}',
    '#splash.mascot-in #splash-mascot {',
    '  transform: translateY(0);',
    '  opacity: 1;',
    '}',

    /* Mascot arm wave on appearance */
    '@keyframes splash-wave {',
    '  0%,100% { transform: rotate(0deg)   translateY(0);    }',
    '  20%     { transform: rotate(-12deg) translateY(-4px); }',
    '  50%     { transform: rotate(18deg)  translateY(-8px); }',
    '  75%     { transform: rotate(-6deg)  translateY(-3px); }',
    '}',
    '#splash.mascot-in .splash-arm {',
    '  animation: splash-wave 0.9s 0.1s ease-in-out 3;',
    '}',

    /* Skip hint */
    '#splash-skip {',
    '  position: absolute;',
    '  bottom: 1.5rem;',
    '  left: 50%;',
    '  transform: translateX(-50%);',
    '  font-family: "Inter",system-ui,sans-serif;',
    '  font-size: 0.8rem;',
    '  font-weight: 700;',
    '  letter-spacing: 0.08em;',
    '  color: rgba(0,0,0,0.45);',
    '  text-transform: uppercase;',
    '  pointer-events: none;',
    '  user-select: none;',
    '  white-space: nowrap;',
    '  max-width: calc(100vw - 2rem);',
    '}',

    '#splash.touch-like #splash-skip {',
    '  color: #111;',
    '  background: #fff;',
    '  border: 3px solid #111;',
    '  border-radius: 999px;',
    '  padding: 0.34rem 1rem;',
    '  box-shadow: 3px 3px 0 #111;',
    '  letter-spacing: 0.06em;',
    '  animation: splash-tap-hint 1.15s ease-in-out infinite;',
    '}',

    '@keyframes splash-tap-hint {',
    '  0%,100% { transform: translateX(-50%) translateY(0); opacity: 0.76; }',
    '  50%     { transform: translateX(-50%) translateY(-5px); opacity: 1; }',
    '}',

    '@media (prefers-reduced-motion:reduce) {',
    '  #splash-left, #splash-right { transition: none !important; }',
    '  #splash-logo::after        { transition: none !important; }',
    '  #splash-sub                { transition: none !important; }',
    '  #splash-mascot             { transition: none !important; }',
    '  #splash.exiting #splash-content { animation: none !important; opacity: 1 !important; }',
    '  #splash.mascot-in .splash-arm { animation: none !important; }',
    '  #splash.touch-like #splash-skip { animation: none !important; }',
    '}',

  ].join('\n');
  document.head.appendChild(styleEl);

  /* ── Build splash DOM ────────────────────────────────────────────────── */
  var splash = document.createElement('div');
  splash.id = 'splash';
  if (TOUCH) splash.classList.add('touch-like');
  splash.setAttribute('role', 'dialog');
  splash.setAttribute('aria-label', 'Intro splash - tap or click to continue, or press any key');

  /* Curtain panels */
  var panelL = document.createElement('div');
  panelL.id = 'splash-left';
  var panelR = document.createElement('div');
  panelR.id = 'splash-right';

  /* Logo box */
  var logoBox = document.createElement('div');
  logoBox.id = 'splash-logo';

  var title = document.createElement('div');
  title.id = 'splash-title';
  title.innerHTML = '<span style="font-size:0.85em;margin-right:0.1em">&#x1F3AE;</span> MINI GAMES HUB';

  var sub = document.createElement('div');
  sub.id = 'splash-sub';
  sub.textContent = 'Pick a game and play!';

  logoBox.appendChild(title);
  logoBox.appendChild(sub);

  /* Mascot SVG (same robot as ambient layer, self-contained) */
  var mascotDiv = document.createElement('div');
  mascotDiv.id = 'splash-mascot';
  mascotDiv.setAttribute('aria-hidden', 'true');
  mascotDiv.innerHTML = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="144" viewBox="0 0 90 130">',

    /* body */
    '<rect x="20" y="60" width="50" height="55" rx="8" fill="#ffd700" stroke="#111" stroke-width="3"/>',

    /* chest panel */
    '<rect x="29" y="72" width="32" height="20" rx="3" fill="#111"/>',
    '<circle cx="37" cy="82" r="4" fill="#22d3ee"/>',
    '<circle cx="53" cy="82" r="4" fill="#e8103a"/>',

    /* legs */
    '<rect x="27" y="112" width="14" height="14" rx="3" fill="#ffd700" stroke="#111" stroke-width="2.5"/>',
    '<rect x="49" y="112" width="14" height="14" rx="3" fill="#ffd700" stroke="#111" stroke-width="2.5"/>',

    /* left arm (waving) */
    '<g class="splash-arm" style="transform-origin:20px 70px">',
    '  <rect x="5" y="65" width="16" height="10" rx="4" fill="#ffd700" stroke="#111" stroke-width="2.5"/>',
    '  <rect x="0" y="72" width="10" height="10" rx="3" fill="#ffd700" stroke="#111" stroke-width="2"/>',
    '</g>',

    /* right arm */
    '<rect x="69" y="65" width="16" height="10" rx="4" fill="#ffd700" stroke="#111" stroke-width="2.5"/>',
    '<rect x="75" y="72" width="10" height="10" rx="3" fill="#ffd700" stroke="#111" stroke-width="2"/>',

    /* neck */
    '<rect x="38" y="50" width="14" height="12" rx="3" fill="#ffd700" stroke="#111" stroke-width="2.5"/>',

    /* head */
    '<rect x="14" y="14" width="62" height="40" rx="10" fill="#ffd700" stroke="#111" stroke-width="3"/>',

    /* eye whites */
    '<ellipse cx="33" cy="34" rx="10" ry="10" fill="#fff" stroke="#111" stroke-width="2.5"/>',
    '<ellipse cx="57" cy="34" rx="10" ry="10" fill="#fff" stroke="#111" stroke-width="2.5"/>',

    /* pupils — cursor-following */
    '<circle class="splash-pupil" data-base-x="33" data-base-y="35" data-range="2.6" cx="33" cy="35" r="5" fill="#111"/>',
    '<circle class="splash-pupil" data-base-x="57" data-base-y="35" data-range="2.6" cx="57" cy="35" r="5" fill="#111"/>',

    /* eye shine */
    '<circle cx="35" cy="32" r="2" fill="#fff"/>',
    '<circle cx="59" cy="32" r="2" fill="#fff"/>',

    /* antenna */
    '<line x1="45" y1="14" x2="45" y2="4" stroke="#111" stroke-width="2.5"/>',
    '<circle cx="45" cy="3" r="4" fill="#e8103a" stroke="#111" stroke-width="2"/>',

    /* mouth — big smile */
    '<path d="M28 47 Q45 56 62 47" fill="none" stroke="#111" stroke-width="2.5" stroke-linecap="round"/>',

    '</svg>',
  ].join('');

  /* Skip hint */
  var skipHint = document.createElement('div');
  skipHint.id = 'splash-skip';
  skipHint.textContent = TOUCH ? 'Tap anywhere to start' : 'Tap, click, or press any key to start';

  /* Assemble content layer */
  var content = document.createElement('div');
  content.id = 'splash-content';
  content.appendChild(logoBox);
  content.appendChild(mascotDiv);

  /* Assemble splash */
  splash.appendChild(panelL);
  splash.appendChild(panelR);
  splash.appendChild(content);
  splash.appendChild(skipHint);

  document.body.appendChild(splash);

  /* ── Animation sequencer ─────────────────────────────────────────────── */
  var done = false;
  var skipStarted = false;
  var mascotSvg = mascotDiv.querySelector('svg');
  var pupils = mascotDiv.querySelectorAll('.splash-pupil');

  function resetPupils() {
    trackClientX = null;
    trackClientY = null;
    pupils.forEach(function (pupil) {
      pupil.setAttribute('cx', pupil.getAttribute('data-base-x'));
      pupil.setAttribute('cy', pupil.getAttribute('data-base-y'));
    });
  }

  var trackClientX = null;
  var trackClientY = null;
  var trackRaf = 0;

  function movePupils(clientX, clientY) {
    if (!mascotSvg || !pupils.length) return;
    var ctm = mascotSvg.getScreenCTM();
    if (!ctm) return;

    var point = mascotSvg.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    var local = point.matrixTransform(ctm.inverse());

    pupils.forEach(function (pupil) {
      var baseX = parseFloat(pupil.getAttribute('data-base-x'));
      var baseY = parseFloat(pupil.getAttribute('data-base-y'));
      var range = parseFloat(pupil.getAttribute('data-range')) || 2.6;

      var dx = local.x - baseX;
      var dy = local.y - baseY;
      var len = Math.sqrt(dx * dx + dy * dy);
      if (len > range && len > 0) {
        var scale = range / len;
        dx *= scale;
        dy *= scale;
      }

      pupil.setAttribute('cx', (baseX + dx).toFixed(2));
      pupil.setAttribute('cy', (baseY + dy).toFixed(2));
    });
  }

  function onTrack(ev) {
    trackClientX = ev.clientX;
    trackClientY = ev.clientY;

    if (trackRaf) return;
    trackRaf = requestAnimationFrame(function () {
      trackRaf = 0;
      if (trackClientX === null || trackClientY === null) return;
      movePupils(trackClientX, trackClientY);
    });
  }

  function markSeen() {
    try { sessionStorage.setItem('hub-splash-seen', '1'); } catch (_) {}
  }

  function wipeSplash(fromTap) {
    if (done) return;
    done = true;
    markSeen();
    if (trackRaf) {
      cancelAnimationFrame(trackRaf);
      trackRaf = 0;
    }
    splash.removeEventListener('pointermove', onTrack);
    splash.removeEventListener('pointerdown', onTrack);
    splash.removeEventListener('pointerleave', resetPupils);
    splash.removeEventListener('pointerdown', onSkip);
    splash.removeEventListener('pointerup', onSkip);
    splash.removeEventListener('click', onSkip);
    document.removeEventListener('keydown', onSkip);

    if (REDUCED) {
      splash.classList.add('wiping');
      setTimeout(function () {
        splash.remove();
        styleEl.remove();
      }, 500);
      return;
    }

    if (fromTap) {
      setTimeout(function () {
        if (!splash.parentNode) return;
        splash.classList.add('wiping');
      }, 180);
      setTimeout(function () {
        splash.remove();
        styleEl.remove();
      }, 760);
      return;
    }

    splash.classList.add('exiting');
    setTimeout(function () {
      splash.classList.add('wiping');
    }, 180);

    /* Remove from DOM after exit + wipe transitions finish */
    setTimeout(function () {
      splash.remove();
      styleEl.remove();
    }, 760);
  }

  if (REDUCED) {
    /* No animation — show full intro and wait for explicit input */
    splash.classList.add('logo-in', 'sub-in', 'mascot-in');
  } else {
    /* Sequenced animation */
    /* t=0   : logo ink mask retracts (reveal) */
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        splash.classList.add('logo-in');
      });
    });

    /* t=600 : subtitle badge pops in */
    setTimeout(function () {
      splash.classList.add('sub-in');
    }, 600);

    /* t=900 : mascot slides up + wave starts */
    setTimeout(function () {
      splash.classList.add('mascot-in');
    }, 900);
  }

  if (!TOUCH) {
    splash.addEventListener('pointermove', onTrack, { passive: true });
    splash.addEventListener('pointerdown', onTrack, { passive: true });
    splash.addEventListener('pointerleave', resetPupils);
  }

  /* ── Continue on explicit interaction ────────────────────────────────── */
  function onSkip() {
    if (skipStarted || done) return;
    skipStarted = true;

    /* First call: jump all classes in immediately so wipe sees them */
    splash.classList.add('logo-in', 'sub-in', 'mascot-in');
    if (TOUCH && !REDUCED) {
      splash.classList.add('tap-dismiss');
      setTimeout(function () { wipeSplash(true); }, 140);
      return;
    }
    wipeSplash(false);
  }

  if (TOUCH) {
    splash.addEventListener('touchstart', onSkip, { once: true, passive: true });
    splash.addEventListener('pointerdown', onSkip, { once: true });
  } else {
    splash.addEventListener('pointerup', onSkip, { once: true });
  }
  splash.addEventListener('click',   onSkip, { once: true });
  document.addEventListener('keydown', onSkip, { once: true });

}());
