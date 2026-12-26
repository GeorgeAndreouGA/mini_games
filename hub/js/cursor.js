/* hub/js/cursor.js — Custom cartoon cursor + particle trail
   Phase 2 of the Mini Games Hub comic-book overhaul.

   Architecture:
   - Skips entirely on touch / pointer-coarse devices (hover: none).
   - Injects its own CSS so it is fully self-contained.
   - RAF loop drives cursor position; pointermove only stores coords.
   - Particle pool (28 spans) reused via circular index.
   - Exposes window.cursorSystem.{enable,disable} for Phase 7 settings.
*/

(function () {
  'use strict';

  /* ── Skip on touch-only devices ──────────────────────────────────────── */
  if (window.matchMedia('(hover: none)').matches) return;

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── Inject CSS ───────────────────────────────────────────────────────── */
  var style = document.createElement('style');
  style.textContent = [
    'body.cursor-custom,',
    'body.cursor-custom * { cursor: none !important; }',

    '#cursor-layer {',
    '  position: fixed; top: 0; left: 0;',
    '  pointer-events: none; z-index: 9999;',
    '}',

    '#cursor-el {',
    '  position: fixed; top: 0; left: 0;',
    '  will-change: transform;',
    '  pointer-events: none;',
    '}',

    '#cursor-inner {',
    '  display: block; line-height: 0;',
    '  transition: transform 0.12s cubic-bezier(.5,1.8,.5,1), opacity 0.12s ease;',
    '  transform-origin: 50% 50%;',
    '}',

    '#cursor-inner.morphing {',
    '  transform: scale(0.6) rotate(-12deg);',
    '  opacity: 0.4;',
    '}',

    'body.cursor-pressed #cursor-inner {',
    '  transform: scale(0.8) translateY(3px);',
    '}',

    '.cursor-particle {',
    '  position: fixed; top: 0; left: 0;',
    '  pointer-events: none;',
    '  font-size: 10px; line-height: 1;',
    '  user-select: none;',
    '  z-index: 9998;',
    '  opacity: 0;',
    '}'
  ].join('\n');
  document.head.appendChild(style);

  /* ── SVG Cursor Definitions ───────────────────────────────────────────
     hx / hy = hotspot offset (the pixel in the SVG that aligns to the pointer)  */
  var CURSORS = {

    /* ---- Default: white cartoon pointing glove (Mickey-style) ---- */
    'default': {
      w: 42, h: 54, hx: 12, hy: 2,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 54" width="42" height="54">' +
        /* index finger pointing up */
        '<path d="M10,23 L8,8 Q8,2 12,2 Q16,2 16,8 L16,23" fill="white" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>' +
        /* middle finger */
        '<path d="M16,21 L16,11 Q16,7 19.5,7 Q23,7 23,11 L23,22" fill="white" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>' +
        /* ring finger */
        '<path d="M23,22 L23,15 Q23,12 26,12 Q29,12 29,15 L29,24" fill="white" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>' +
        /* pinky */
        '<path d="M29,24 L29,18 Q29,15 31.5,15 Q34,15 34,18 L34,26" fill="white" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>' +
        /* palm */
        '<path d="M8,23 Q6,31 8,39 Q10,47 22,47 Q34,47 36,39 L36,26 L34,26 L29,24 L23,22 L16,21 L10,23 Z" fill="white" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>' +
        /* thumb */
        '<path d="M8,23 Q3,20 2,27 Q1,33 6,36 L9,35 Z" fill="white" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>' +
        /* cuff band */
        '<rect x="7" y="43" width="28" height="10" rx="5" fill="white" stroke="#111" stroke-width="2.5"/>' +
        '<line x1="7" y1="48" x2="35" y2="48" stroke="#ddd" stroke-width="1.5"/>' +
        '</svg>'
    },

    /* ---- Snake: head with red glowing eyes and forked tongue ---- */
    'green': {
      w: 42, h: 50, hx: 21, hy: 48,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 50" width="42" height="50">' +
        '<ellipse cx="21" cy="20" rx="16" ry="14" fill="#4ade80" stroke="#111" stroke-width="2.5"/>' +
        /* eyes white */
        '<circle cx="13" cy="15" r="5" fill="white" stroke="#111" stroke-width="1.5"/>' +
        '<circle cx="29" cy="15" r="5" fill="white" stroke="#111" stroke-width="1.5"/>' +
        /* pupils */
        '<ellipse cx="14" cy="15" rx="2.5" ry="3.5" fill="#111"/>' +
        '<ellipse cx="30" cy="15" rx="2.5" ry="3.5" fill="#111"/>' +
        /* red iris glow */
        '<circle cx="13.5" cy="14" r="1.5" fill="#ef4444"/>' +
        '<circle cx="29.5" cy="14" r="1.5" fill="#ef4444"/>' +
        /* jaw */
        '<path d="M12,27 Q21,33 30,27" fill="none" stroke="#111" stroke-width="2"/>' +
        /* forked tongue — hotspot is the very tip */
        '<line x1="21" y1="32" x2="21" y2="42" stroke="#dc2626" stroke-width="2.5" stroke-linecap="round"/>' +
        '<line x1="21" y1="42" x2="17" y2="48" stroke="#dc2626" stroke-width="2.5" stroke-linecap="round"/>' +
        '<line x1="21" y1="42" x2="25" y2="48" stroke="#dc2626" stroke-width="2.5" stroke-linecap="round"/>' +
        '</svg>'
    },

    /* ---- Tic-Tac-Toe: bold inked X ---- */
    'red': {
      w: 44, h: 44, hx: 22, hy: 22,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44" width="44" height="44">' +
        '<line x1="5" y1="5" x2="39" y2="39" stroke="#e8103a" stroke-width="10" stroke-linecap="round"/>' +
        '<line x1="39" y1="5" x2="5" y2="39" stroke="#e8103a" stroke-width="10" stroke-linecap="round"/>' +
        '<line x1="5" y1="5" x2="39" y2="39" stroke="white" stroke-width="4" stroke-linecap="round" opacity="0.3"/>' +
        '<line x1="39" y1="5" x2="5" y2="39" stroke="white" stroke-width="4" stroke-linecap="round" opacity="0.3"/>' +
        '</svg>'
    },

    /* ---- Minesweeper: classic cartoon bomb with lit fuse ---- */
    'orange': {
      w: 44, h: 46, hx: 22, hy: 26,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 46" width="44" height="46">' +
        /* spikes */
        '<line x1="22" y1="12" x2="22" y2="7" stroke="#444" stroke-width="3" stroke-linecap="round"/>' +
        '<line x1="7"  y1="26" x2="2"  y2="26" stroke="#444" stroke-width="3" stroke-linecap="round"/>' +
        '<line x1="37" y1="26" x2="42" y2="26" stroke="#444" stroke-width="3" stroke-linecap="round"/>' +
        '<line x1="22" y1="40" x2="22" y2="45" stroke="#444" stroke-width="3" stroke-linecap="round"/>' +
        '<line x1="11" y1="15" x2="7"  y2="11" stroke="#444" stroke-width="3" stroke-linecap="round"/>' +
        '<line x1="33" y1="15" x2="37" y2="11" stroke="#444" stroke-width="3" stroke-linecap="round"/>' +
        '<line x1="11" y1="37" x2="7"  y2="41" stroke="#444" stroke-width="3" stroke-linecap="round"/>' +
        '<line x1="33" y1="37" x2="37" y2="41" stroke="#444" stroke-width="3" stroke-linecap="round"/>' +
        /* body */
        '<circle cx="22" cy="26" r="14" fill="#222" stroke="#111" stroke-width="2.5"/>' +
        /* shine */
        '<ellipse cx="15" cy="19" rx="5" ry="3" fill="white" opacity="0.28" transform="rotate(-30 15 19)"/>' +
        /* stem */
        '<rect x="20" y="11" width="4" height="4" rx="1" fill="#666"/>' +
        /* fuse wire */
        '<path d="M22,11 Q29,5 34,8" fill="none" stroke="#999" stroke-width="2.5" stroke-linecap="round"/>' +
        /* fuse flame */
        '<ellipse cx="35" cy="7" rx="4" ry="5" fill="#ffe600"/>' +
        '<ellipse cx="35" cy="8" rx="2.5" ry="3" fill="#f97316"/>' +
        '</svg>'
    },

    /* ---- Memory Cards: fan of three playing cards ---- */
    'purple': {
      w: 52, h: 52, hx: 26, hy: 30,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 52 52" width="52" height="52">' +
        /* left card, tilted -24deg */
        '<g transform="rotate(-24,26,30)">' +
          '<rect x="8" y="12" width="18" height="26" rx="2" fill="#ede9fe" stroke="#111" stroke-width="2"/>' +
          '<text x="12" y="30" font-size="12" fill="#7e22ce" font-family="serif">♠</text>' +
        '</g>' +
        /* right card, tilted +24deg */
        '<g transform="rotate(24,26,30)">' +
          '<rect x="26" y="12" width="18" height="26" rx="2" fill="#ddd6fe" stroke="#111" stroke-width="2"/>' +
          '<text x="30" y="30" font-size="12" fill="#7e22ce" font-family="serif">♦</text>' +
        '</g>' +
        /* centre card (on top) */
        '<rect x="17" y="10" width="18" height="26" rx="2" fill="white" stroke="#111" stroke-width="2.5"/>' +
        '<rect x="18" y="11" width="16" height="24" rx="1" fill="#f5f3ff"/>' +
        '<text x="21" y="27" font-size="13" fill="#9333ea" font-family="serif">♥</text>' +
        '</svg>'
    },

    /* ---- 2048: shiny gold coin ---- */
    'gold': {
      w: 44, h: 44, hx: 22, hy: 22,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44" width="44" height="44">' +
        '<circle cx="22" cy="22" r="19" fill="#fbbf24" stroke="#111" stroke-width="3"/>' +
        '<circle cx="22" cy="22" r="14" fill="none" stroke="#92400e" stroke-width="2"/>' +
        '<text x="22" y="27" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="9" font-weight="900" fill="#78350f" letter-spacing="-0.5">2048</text>' +
        '<ellipse cx="15" cy="13" rx="5" ry="2.5" fill="white" opacity="0.45" transform="rotate(-30 15 13)"/>' +
        '</svg>'
    },

    /* ---- Breakout: cyan paddle ---- */
    'cyan': {
      w: 54, h: 20, hx: 27, hy: 10,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 54 20" width="54" height="20">' +
        '<rect x="2" y="3" width="50" height="14" rx="7" fill="#22d3ee" stroke="#111" stroke-width="3"/>' +
        '<rect x="5" y="5" width="20" height="5" rx="2.5" fill="white" opacity="0.3"/>' +
        '</svg>'
    },

    /* ---- Tetris: T-tetromino ---- */
    'blue': {
      w: 42, h: 30, hx: 21, hy: 15,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 30" width="42" height="30">' +
        '<rect x="2"  y="2"  width="12" height="12" rx="2" fill="#60a5fa" stroke="#111" stroke-width="2.5"/>' +
        '<rect x="15" y="2"  width="12" height="12" rx="2" fill="#3b82f6" stroke="#111" stroke-width="2.5"/>' +
        '<rect x="28" y="2"  width="12" height="12" rx="2" fill="#60a5fa" stroke="#111" stroke-width="2.5"/>' +
        '<rect x="15" y="16" width="12" height="12" rx="2" fill="#2563eb" stroke="#111" stroke-width="2.5"/>' +
        '</svg>'
    },

    /* ---- Dots & Boxes: pencil ---- */
    'lime': {
      w: 40, h: 40, hx: 6, hy: 34,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="40" height="40">' +
        '<path d="M6 34 L10 24 L30 4 L36 10 L16 30 Z" fill="#fde047" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<path d="M30 4 L36 10 L33 13 L27 7 Z" fill="#f472b6" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<path d="M6 34 L10 24 L16 30 Z" fill="#fde7c4" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<path d="M6 34 L7.6 30 L10 32.4 Z" fill="#111"/>' +
        '</svg>'
    },

    /* ---- Shamble Town: goo-blaster crosshair ---- */
    'ash': {
      w: 36, h: 36, hx: 18, hy: 18,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="36" height="36">' +
        '<circle cx="18" cy="18" r="11" fill="none" stroke="#111" stroke-width="5"/>' +
        '<circle cx="18" cy="18" r="11" fill="none" stroke="#86c26a" stroke-width="2.5"/>' +
        '<path d="M18 2 L18 10 M18 26 L18 34 M2 18 L10 18 M26 18 L34 18" stroke="#111" stroke-width="3.5" stroke-linecap="round"/>' +
        '<circle cx="18" cy="18" r="2.6" fill="#ff6b81" stroke="#111" stroke-width="1.2"/>' +
        '</svg>'
    },

    /* ---- Tidepool Tumble: starfish ---- */
    'fuchsia': {
      w: 40, h: 40, hx: 20, hy: 5,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44" width="40" height="40">' +
        '<path d="M22,3 L27,16 L41,17 L30,26 L34,40 L22,32 L10,40 L14,26 L3,17 L17,16 Z" fill="#fdba74" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<circle cx="22" cy="23" r="1.8" fill="#111"/><circle cx="17" cy="21" r="1.3" fill="#111"/><circle cx="27" cy="21" r="1.3" fill="#111"/>' +
        '</svg>'
    },

    /* ---- Pest Patrol: garden trowel ---- */
    'clay': {
      w: 34, h: 34, hx: 3, hy: 3,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 34" width="34" height="34">' +
        '<path d="M3 3 L19 8 L24 13 L13 24 L8 19 Z" fill="#d6dde6" stroke="#111" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<path d="M19 18 L28 27" stroke="#111" stroke-width="9" stroke-linecap="round"/>' +
        '<path d="M19 18 L28 27" stroke="#c98a4b" stroke-width="5" stroke-linecap="round"/>' +
        '<path d="M6 6 L15 9" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.8"/>' +
        '</svg>'
    },

    /* ---- Porchlight Stories: little house ---- */
    'porch': {
      w: 38, h: 38, hx: 19, hy: 4,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 38 38" width="38" height="38">' +
        '<path d="M7 18 L19 7 L31 18 V34 H7 Z" fill="#fff3d6" stroke="#111" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<path d="M3 19 L19 4 L35 19" fill="none" stroke="#e2604f" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<rect x="15" y="23" width="8" height="11" fill="#8a5a3b" stroke="#111" stroke-width="2"/>' +
        '<circle cx="27" cy="25" r="3" fill="#ffe14d" stroke="#111" stroke-width="1.6"/>' +
        '</svg>'
    },

    /* ---- Bramble Bee: a little bee, stinger up and left ---- */
    'honey': {
      w: 38, h: 38, hx: 4, hy: 6,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 38 38" width="38" height="38">' +
        '<ellipse cx="22" cy="11" rx="6" ry="8" fill="#eaf7ff" stroke="#111" stroke-width="2.2"/>' +
        '<path d="M3 5 L11 12 L7 15 Z" fill="#111" stroke="#111" stroke-width="2" stroke-linejoin="round"/>' +
        '<ellipse cx="20" cy="23" rx="14" ry="11" transform="rotate(25 20 23)" fill="#ffcf24" stroke="#111" stroke-width="2.6"/>' +
        '<path d="M18 13 L13 29 M25 16 L20 33" stroke="#33261f" stroke-width="4"/>' +
        '<circle cx="29" cy="28" r="3.4" fill="#fff" stroke="#111" stroke-width="1.6"/>' +
        '<circle cx="30" cy="28.6" r="1.5" fill="#111"/>' +
        '</svg>'
    },

    /* ---- Bazaar Breach: a green crosshair ---- */
    'breach': {
      w: 38, h: 38, hx: 19, hy: 19,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 38 38" width="38" height="38">' +
        '<path d="M19 3 V13 M19 25 V35 M3 19 H13 M25 19 H35" stroke="#111" stroke-width="6" stroke-linecap="round"/>' +
        '<path d="M19 3 V13 M19 25 V35 M3 19 H13 M25 19 H35" stroke="#7dfa8b" stroke-width="2.6" stroke-linecap="round"/>' +
        '<circle cx="19" cy="19" r="2.2" fill="#7dfa8b" stroke="#111" stroke-width="1.4"/>' +
        '</svg>'
    },

    /* ---- Snowbell Cove: a red mitten ---- */
    'frost': {
      w: 36, h: 36, hx: 5, hy: 4,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="36" height="36">' +
        '<path d="M4 9 C2 3 9 1 13 6 L22 15 C22 10 29 10 29 15 C29 19 27 21 27 23 L19 31 C11 29 6 22 4 9 Z" fill="#e0455a" stroke="#111" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<path d="M16.5 28.5 L27 18.5 L34 26 L24 35 Z" fill="#fff" stroke="#111" stroke-width="2.4" stroke-linejoin="round"/>' +
        '</svg>'
    },

    /* ---- Duel Party: boxing glove ---- */
    'duel': {
      w: 38, h: 38, hx: 6, hy: 6,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 38 38" width="38" height="38">' +
        '<path d="M8 8 C8 3 20 2 27 6 C34 10 35 20 30 26 L22 33 L12 27 C8 22 8 14 8 8 Z" fill="#fb923c" stroke="#111" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<path d="M12 27 L22 33 L20 37 L9 31 Z" fill="#60a5fa" stroke="#111" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M14 10 C18 8 24 9 27 12" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>' +
        '</svg>'
    },

    /* ---- Ninth Bell: a golden hand bell ---- */
    'crimson': {
      w: 36, h: 36, hx: 4, hy: 4,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="36" height="36">' +
        '<path d="M3 3 L12 12" stroke="#111" stroke-width="6" stroke-linecap="round"/>' +
        '<path d="M3 3 L12 12" stroke="#c8242a" stroke-width="2.6" stroke-linecap="round"/>' +
        '<path d="M9 16 C11 9 17 8 22 13 C26 17 26 23 32 26 L26 32 C23 26 17 26 13 22 C10 20 9 18 9 16 Z" fill="#ffcf4a" stroke="#111" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<circle cx="30" cy="31" r="3" fill="#ff5a2a" stroke="#111" stroke-width="2"/>' +
        '</svg>'
    },

    /* ---- Bright Sparks: a lightning bolt ---- */
    'spark': {
      w: 36, h: 36, hx: 4, hy: 3,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="36" height="36">' +
        '<path d="M4 3 L23 12 L17 16 L32 33 L10 22 L17 18 Z" fill="#ffd23f" stroke="#111" stroke-width="2.6" stroke-linejoin="round"/>' +
        '</svg>'
    },

    /* ---- Byte Bench: a screwdriver ---- */
    'circuit': {
      w: 36, h: 36, hx: 3, hy: 3,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="36" height="36">' +
        '<path d="M4 4 L18 18" stroke="#111" stroke-width="6" stroke-linecap="round"/>' +
        '<path d="M4 4 L18 18" stroke="#cfd6de" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M14 20 L20 14 L32 26 C34 29 29 34 26 32 Z" fill="#f08c3d" stroke="#111" stroke-width="2.4" stroke-linejoin="round"/>' +
        '</svg>'
    }
  };

  /* ── Particle Themes ──────────────────────────────────────────────────── */
  var PARTICLES = {
    'default': { chars: ['\u00B7', '\u2022', '\u25E6'],            color: 'rgba(0,0,0,0.32)' },
    'green':   { chars: ['\u25C6', '\u25B2', '\u2605'],            color: '#16a34a'           },
    'red':     { chars: ['\u2715', '\u25CB', '\u2715', '\u25CB'],  color: '#e8103a'           },
    'orange':  { chars: ['\u2605', '\u2736', '\u00B7'],            color: '#f97316'           },
    'purple':  { chars: ['\u2660', '\u2665', '\u2666', '\u2663'],  color: '#9333ea'           },
    'gold':    { chars: ['\u2736', '\u2605', '\u25CB'],            color: '#b45309'           },
    'cyan':    { chars: ['\u25AA', '\u25AC', '\u25FC'],            color: '#0e7490'           },
    'blue':    { chars: ['\u25A0', '\u25AA', '\u25AA'],            color: '#2563eb'           },
    'lime':    { chars: ['\u2022', '\u2014', '|'],                 color: '#4d7c0f'           },
    'ash':     { chars: ['\u2022', '\u25CF', '\u00B7'],            color: '#4d7c0f'           },
    'fuchsia': { chars: ['\u25CB', '\u2022', '\u25EF'],            color: '#a21caf'           },
    'clay':    { chars: ['*', '\u00B7', '\u2022', '+'],             color: '#7c4a1e'           },
    'porch':   { chars: ['\u2665', '\u2022', '\u2736'],            color: '#c2410c'           },
    'honey':   { chars: ['\u2022', '\u2736', '\u25CB'],            color: '#b45309'           },
    'breach':  { chars: ['+', '\u2022', '\u00B7'],                 color: '#5a4526'           },
    'frost':   { chars: ['\u2744', '\u2022', '*'],                 color: '#1f6fb2'           },
    'crimson': { chars: ['\u2736', '\u2022', '\u2605'],            color: '#b3132b'           },
    'duel':    { chars: ['\u2605', '\u2022', '\u2736'],            color: '#c2410c'           },
    'spark':   { chars: ['\u2736', '\u2605', '\u2022'],            color: '#b45309'           },
    'circuit': { chars: ['\u25AA', '\u25CF', '\u2014'],            color: '#0f7a4d'           }
  };

  /* ── Module State ─────────────────────────────────────────────────────── */
  var mouseX = -300, mouseY = -300;
  var hotspotX = 12, hotspotY = 2;       // updated by setCursor()
  var currentColor  = null;
  var activeCursor  = null;
  var morphTimer    = null;
  var disabled      = false;

  var lastParticleX = -999, lastParticleY = -999;
  var POOL_SIZE     = 28;
  var particlePool  = [];
  var poolIdx       = 0;

  /* ── Build DOM ────────────────────────────────────────────────────────── */
  var layer = document.createElement('div');
  layer.id = 'cursor-layer';
  layer.setAttribute('aria-hidden', 'true');

  var cursorEl = document.createElement('div');
  cursorEl.id = 'cursor-el';

  var cursorInner = document.createElement('div');
  cursorInner.id = 'cursor-inner';

  cursorEl.appendChild(cursorInner);
  layer.appendChild(cursorEl);

  for (var i = 0; i < POOL_SIZE; i++) {
    var p = document.createElement('span');
    p.className = 'cursor-particle';
    layer.appendChild(p);
    particlePool.push(p);
  }

  document.body.appendChild(layer);
  document.body.classList.add('cursor-custom');

  /* ── setCursor ────────────────────────────────────────────────────────── */
  function setCursor(key) {
    if (activeCursor === key) return;
    activeCursor = key;

    var def = CURSORS[key] || CURSORS['default'];

    if (reducedMotion || window._hubNoMotion) {
      /* instant swap, no animation */
      cursorInner.innerHTML = def.svg;
      hotspotX = def.hx;
      hotspotY = def.hy;
      return;
    }

    /* scale down → swap SVG → scale back up */
    cursorInner.classList.add('morphing');
    clearTimeout(morphTimer);
    morphTimer = setTimeout(function () {
      cursorInner.innerHTML = def.svg;
      hotspotX = def.hx;
      hotspotY = def.hy;
      cursorInner.classList.remove('morphing');
    }, 90);
  }

  /* ── spawnParticle ────────────────────────────────────────────────────── */
  function spawnParticle(x, y) {
    if (reducedMotion || disabled || window._hubNoMotion) return;

    var dx = x - lastParticleX;
    var dy = y - lastParticleY;
    if (dx * dx + dy * dy < 64) return;   /* skip if < 8 px from last spawn */
    lastParticleX = x;
    lastParticleY = y;

    var p = particlePool[poolIdx % POOL_SIZE];
    poolIdx++;

    /* cancel any in-flight animation */
    if (p.getAnimations) {
      p.getAnimations().forEach(function (a) { a.cancel(); });
    }

    var theme = PARTICLES[currentColor] || PARTICLES['default'];
    var char  = theme.chars[Math.floor(Math.random() * theme.chars.length)];
    var angle = Math.random() * Math.PI * 2;
    var dist  = 20 + Math.random() * 26;
    var sx    = x - 5;
    var sy    = y - 5;
    var ex    = x + Math.cos(angle) * dist - 5;
    var ey    = y + Math.sin(angle) * dist - 14 - 5; /* slight upward drift */

    p.textContent     = char;
    p.style.color     = theme.color;
    p.style.fontSize  = (9 + Math.random() * 5) + 'px';
    p.style.fontWeight = '700';

    p.animate([
      { transform: 'translate(' + sx + 'px,' + sy + 'px) scale(1.3)', opacity: 0.9 },
      { transform: 'translate(' + ex + 'px,' + ey + 'px) scale(0.2)', opacity: 0   }
    ], { duration: 460 + Math.random() * 200, easing: 'ease-out', fill: 'forwards' });
  }

  /* ── RAF Tick ─────────────────────────────────────────────────────────── */
  function tick() {
    if (!disabled) {
      cursorEl.style.transform =
        'translate(' + (mouseX - hotspotX) + 'px,' + (mouseY - hotspotY) + 'px)';
    }
    requestAnimationFrame(tick);
  }

  /* ── Event Listeners ──────────────────────────────────────────────────── */
  document.addEventListener('pointermove', function (e) {
    mouseX = e.clientX;
    mouseY = e.clientY;
    spawnParticle(e.clientX, e.clientY);
  }, { passive: true });

  document.addEventListener('pointerdown', function () {
    document.body.classList.add('cursor-pressed');
  }, { passive: true });

  document.addEventListener('pointerup', function () {
    document.body.classList.remove('cursor-pressed');
  }, { passive: true });

  /* ── Card hover: morph cursor + change particle theme ────────────────── */
  document.querySelectorAll('.game-card').forEach(function (card) {
    card.addEventListener('mouseenter', function () {
      currentColor = card.dataset.color;
      setCursor(currentColor);
    });
    card.addEventListener('mouseleave', function () {
      currentColor = null;
      setCursor('default');
    });
  });

  /* ── Public API (Phase 7 settings will use this) ──────────────────────── */
  window.cursorSystem = {
    disable: function () {
      disabled = true;
      document.body.classList.remove('cursor-custom');
      layer.style.display = 'none';
    },
    enable: function () {
      disabled = false;
      layer.style.display = '';
      document.body.classList.add('cursor-custom');
    }
  };

  /* ── Init ─────────────────────────────────────────────────────────────── */
  setCursor('default');
  requestAnimationFrame(tick);

})();
