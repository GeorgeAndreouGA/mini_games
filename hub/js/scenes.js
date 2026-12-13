/* hub/js/scenes.js — Per-card hover mini-scenes
   Phase 3 of the Mini Games Hub comic-book overhaul.

   Architecture:
   - Each .game-card gets a .card-scene child (position:absolute; overflow:visible).
   - The card itself is already overflow:visible (Phase 3 CSS change), so
     scene elements that extend past the card's bounding box are fully visible.
   - Scenes are driven by Web Animations API (one-shot entrances) + CSS keyframes
     (looping effects such as tongue-flick, eye-pulse, mine-shake).
   - prefers-reduced-motion: elements appear at their final keyframe instantly.
  - Touch devices now trigger scenes on pointerdown for instant card feedback.
*/

(function () {
  'use strict';

  var touchLike = window.matchMedia('(hover: none), (pointer: coarse)').matches;
  var osReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function lsGetMotion() {
    try { return localStorage.getItem('hub-no-motion'); } catch (_) { return null; }
  }

  /* Settings override OS preference. Default remains animated on touch-like devices. */
  function rm() {
    var storedMotion = lsGetMotion();
    if (storedMotion === '1') return true;
    if (storedMotion === '0') return false;

    if (window._hubNoMotion === true) return true;
    if (window._hubNoMotion === false) return false;

    // Honour the OS "reduce motion" setting on touch devices too (it used to be ignored
    // there, so phones with Reduce Motion on still got the looping card animations).
    return osReduced;
  }

  /* ── CSS Injection ──────────────────────────────────────────────────── */
  var css = document.createElement('style');
  css.textContent = [
    /* scene container */
    '.card-scene{position:absolute;inset:0;overflow:visible;pointer-events:none;z-index:10;}',

    /* snake — dark vignette that fades in */
    '@keyframes sc-vignette-in{from{opacity:0}to{opacity:1}}',

    /* snake — tongue flick (CSS looping, applied to SVG <g> group) */
    '@keyframes tongue-flick{',
    '  0%,50%,100%{transform:scaleX(1) scaleY(1)}',
    '  55%{transform:scaleX(1.6) scaleY(0.5)}',
    '  62%{transform:scaleX(0.7) scaleY(1.3)}',
    '  68%{transform:scaleX(1.5) scaleY(0.6)}',
    '  74%{transform:scaleX(1) scaleY(1)}',
    '}',

    /* snake — red-eye pulse (intense glow for scare effect) */
    '@keyframes eye-pulse{',
    '  0%,100%{opacity:0.7;filter:drop-shadow(0 0 2px #ef4444)}',
    '  50%{opacity:1;filter:drop-shadow(0 0 8px #ef4444) drop-shadow(0 0 16px #dc2626)}',
    '}',

    /* minesweeper — scene layer shake */
    '@keyframes mine-shake{',
    '  0%,100%{transform:translate(0,0)}',
    '  20%{transform:translate(-3px,1px)}',
    '  40%{transform:translate(3px,-2px)}',
    '  60%{transform:translate(-2px,2px)}',
    '  80%{transform:translate(2px,-1px)}',
    '}',

    /* minesweeper — BOOM flash */
    '@keyframes boom-flash{',
    '  0%{opacity:0;transform:scale(0.4) rotate(-8deg)}',
    '  18%{opacity:1;transform:scale(1.15) rotate(4deg)}',
    '  40%{opacity:0.85;transform:scale(1) rotate(0deg)}',
    '  100%{opacity:0;transform:scale(1.3) rotate(0deg)}',
    '}',

    /* snake — card jolt on jump-scare */
    '@keyframes snake-jolt{',
    '  0%,100%{transform:translate(0,0) rotate(0)}',
    '  18%{transform:translate(-5px,3px) rotate(-2deg)}',
    '  36%{transform:translate(5px,-3px) rotate(2deg)}',
    '  54%{transform:translate(-3px,2px) rotate(-1deg)}',
    '  72%{transform:translate(3px,-1px) rotate(1deg)}',
    '}',

    /* breakout — ball bounce */
    '@keyframes sc-ball-bounce{',
    '  0%{transform:translate(-52px,58px)}',
    '  16%{transform:translate(44px,-8px)}',
    '  32%{transform:translate(-30px,-54px)}',
    '  48%{transform:translate(52px,10px)}',
    '  64%{transform:translate(-12px,64px)}',
    '  80%{transform:translate(36px,20px)}',
    '  100%{transform:translate(-52px,58px)}',
    '}',

    /* breakout — paddle glide */
    '@keyframes sc-paddle-glide{',
    '  0%,100%{transform:translateX(-30px)}',
    '  50%{transform:translateX(30px)}',
    '}',

    /* breakout — ball glow pulse */
    '@keyframes sc-ball-pulse{',
    '  0%,100%{box-shadow:2px 2px 0 #111,0 0 0 rgba(34,211,238,0)}',
    '  50%{box-shadow:2px 2px 0 #111,0 0 14px rgba(34,211,238,0.75)}',
    '}',

    /* breakout — quick ring impact */
    '@keyframes sc-breakout-impact{',
    '  0%{opacity:0.9;transform:translate(-50%,-50%) scale(0.35)}',
    '  100%{opacity:0;transform:translate(-50%,-50%) scale(1.2)}',
    '}',

    /* tetris — line clear */
    '@keyframes line-clear{',
    '  0%{opacity:0}20%{opacity:0.9}45%{opacity:0.2}65%{opacity:0.8}85%{opacity:0.1}100%{opacity:0}',
    '}',

    /* Honor app motion setting and scene rm() gate */
    'body.force-reduced-motion .card-scene *{animation:none!important;transition:none!important;}'
  ].join('\n');
  document.head.appendChild(css);

  /* ── Animation helper ─────────────────────────────────────────────────
     In reduced-motion mode: skip to last keyframe instantly.              */
  function anim(el, kf, opts) {
    if (rm()) {
      var last = kf[kf.length - 1];
      for (var k in last) {
        if (k !== 'offset' && k !== 'easing') {
          try { el.style[k] = last[k]; } catch (_) {}
        }
      }
      return null;
    }
    return el.animate(kf, opts);
  }

  /* ── DOM helpers ──────────────────────────────────────────────────────  */
  function el(tag, cssText, html) {
    var e = document.createElement(tag);
    if (cssText) e.style.cssText = cssText;
    if (html)    e.innerHTML = html;
    return e;
  }

  /* ── SVG factories ────────────────────────────────────────────────────  */

  /* Snake head only (no body). Head faces RIGHT; headLeft mirrors it.
     viewBox cropped to head + tongue region (~42 × 28 px).                */
  function snakeH(headLeft) {
    var flip = headLeft ? ' style="transform:scaleX(-1);display:block"' : ' style="display:block"';
    return (
      '<svg' + flip + ' xmlns="http://www.w3.org/2000/svg" viewBox="56 0 42 28" width="42" height="28">' +
      /* head */
      '<ellipse cx="73" cy="14" rx="13" ry="10" fill="#22c55e" stroke="#111" stroke-width="2.5"/>' +
      /* sclera */
      '<circle cx="68" cy="10" r="4"   fill="white" stroke="#111" stroke-width="1.5"/>' +
      '<circle cx="78" cy="10" r="4"   fill="white" stroke="#111" stroke-width="1.5"/>' +
      /* pupils */
      '<ellipse cx="68.5" cy="10" rx="2.2" ry="3.2" fill="#111"/>' +
      '<ellipse cx="78.5" cy="10" rx="2.2" ry="3.2" fill="#111"/>' +
      /* glowing red pupils */
      '<g style="animation:eye-pulse 0.8s ease-in-out 0.25s infinite">' +
        '<circle cx="68" cy="9" r="1.8" fill="#ef4444"/>' +
        '<circle cx="78" cy="9" r="1.8" fill="#ef4444"/>' +
      '</g>' +
      /* tongue */
      '<g style="animation:tongue-flick 1.1s ease 0.35s infinite;transform-origin:84px 14px">' +
        '<line x1="84" y1="15" x2="90" y2="15" stroke="#dc2626" stroke-width="2.2" stroke-linecap="round"/>' +
        '<line x1="90" y1="15" x2="94" y2="11" stroke="#dc2626" stroke-width="2.2" stroke-linecap="round"/>' +
        '<line x1="90" y1="15" x2="94" y2="19" stroke="#dc2626" stroke-width="2.2" stroke-linecap="round"/>' +
      '</g>' +
      '</svg>'
    );
  }

  function mineSVG() {
    return (
      '<svg style="display:block" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32">' +
      '<line x1="16" y1="6"  x2="16" y2="2"  stroke="#555" stroke-width="2.5" stroke-linecap="round"/>' +
      '<line x1="6"  y1="16" x2="2"  y2="16" stroke="#555" stroke-width="2.5" stroke-linecap="round"/>' +
      '<line x1="26" y1="16" x2="30" y2="16" stroke="#555" stroke-width="2.5" stroke-linecap="round"/>' +
      '<line x1="16" y1="26" x2="16" y2="30" stroke="#555" stroke-width="2.5" stroke-linecap="round"/>' +
      '<line x1="8"  y1="8"  x2="5"  y2="5"  stroke="#555" stroke-width="2.5" stroke-linecap="round"/>' +
      '<line x1="24" y1="8"  x2="27" y2="5"  stroke="#555" stroke-width="2.5" stroke-linecap="round"/>' +
      '<line x1="8"  y1="24" x2="5"  y2="27" stroke="#555" stroke-width="2.5" stroke-linecap="round"/>' +
      '<line x1="24" y1="24" x2="27" y2="27" stroke="#555" stroke-width="2.5" stroke-linecap="round"/>' +
      '<circle cx="16" cy="16" r="11" fill="#222" stroke="#111" stroke-width="2"/>' +
      '<ellipse cx="11" cy="11" rx="3.5" ry="2" fill="white" opacity="0.25" transform="rotate(-30 11 11)"/>' +
      '</svg>'
    );
  }

  function cardSVG(suit, fg, bg) {
    return (
      '<svg style="display:block" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 38" width="28" height="38">' +
      '<rect x="1" y="1" width="26" height="36" rx="3" fill="' + bg + '" stroke="#111" stroke-width="2"/>' +
      '<text x="14" y="25" text-anchor="middle" font-size="17" fill="' + fg + '" font-family="serif">' + suit + '</text>' +
      '</svg>'
    );
  }

  function tileSVG(num, bg, tc) {
    var fs = num.length > 2 ? '13' : '18';
    return (
      '<svg style="display:block" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44" width="44" height="44">' +
      '<rect x="2" y="2" width="40" height="40" rx="5" fill="' + bg + '" stroke="#111" stroke-width="2.5"/>' +
      '<text x="22" y="30" text-anchor="middle" font-size="' + fs + '" font-weight="900" fill="' + tc + '" font-family="Inter,Arial,sans-serif">' + num + '</text>' +
      '</svg>'
    );
  }

  function brickSVG(color) {
    return (
      '<svg style="display:block" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 18" width="42" height="18">' +
      '<rect x="1" y="1" width="40" height="16" rx="3" fill="' + color + '" stroke="#111" stroke-width="2"/>' +
      '<line x1="1" y1="9" x2="41" y2="9" stroke="#000" stroke-width="0.8" opacity="0.25"/>' +
      '</svg>'
    );
  }

  function tetrominoSVG(cells, color) {
    var s = 16;
    var mx = Math.max.apply(null, cells.map(function(c){ return c[0]; })) + 1;
    var my = Math.max.apply(null, cells.map(function(c){ return c[1]; })) + 1;
    var rects = cells.map(function(c) {
      return '<rect x="' + (c[0]*s+2) + '" y="' + (c[1]*s+2) + '" width="' + (s-3) + '" height="' + (s-3) + '" rx="2" fill="' + color + '" stroke="#111" stroke-width="2"/>';
    }).join('');
    return '<svg style="display:block" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (mx*s+4) + ' ' + (my*s+4) + '" width="' + (mx*s+4) + '" height="' + (my*s+4) + '">' + rects + '</svg>';
  }

  /* ── Scene helpers ────────────────────────────────────────────────────  */
  function makeScene(card) {
    var sc = document.createElement('div');
    sc.className = 'card-scene';
    card.appendChild(sc);
    return sc;
  }

  function clearScene(sc) {
    if (sc._sceneTimers && sc._sceneTimers.length) {
      sc._sceneTimers.forEach(function (id) { clearTimeout(id); });
      sc._sceneTimers = [];
    }
    sc.innerHTML = '';
    sc.style.animation = '';
  }

  /* ═══════════════════════════════════════════════════════════════════════
     SNAKE — Jump-scare: 4 snakes SNAP from edges, card jolts
  ═══════════════════════════════════════════════════════════════════════ */
  function mountSnake(card, sc) {
    var cw = card.offsetWidth  || 220;
    var ch = card.offsetHeight || 190;

    /* dark vignette — heavier, faster */
    var vignette = el('div',
      'position:absolute;inset:-8px;border-radius:0.375rem;pointer-events:none;' +
      'background:radial-gradient(ellipse at center,rgba(0,10,0,0) 10%,rgba(0,15,0,0.85) 100%);opacity:0;',
      '');
    if (!rm()) vignette.style.animation = 'sc-vignette-in 0.25s ease forwards';
    else       vignette.style.opacity = '1';
    sc.appendChild(vignette);

    /* card jolt (runs once on the scene layer) */
    if (!rm()) sc.style.animation = 'snake-jolt 0.22s ease 0.06s 1';

    /* 4 snakes at the 4 diagonal corners, angled ~40 ° inward.
       Non-flipped snakes (head RIGHT) use transform-origin at 100% 50% (the head).
       Flipped snakes (head LEFT via scaleX(-1) inside the SVG) use 0% 50%.
       translateX slides the snake along its body axis; rotation angles it into the corner. */
    var corners = [
      /* Top-left — head-right, rotated 40 ° CW, head peeks into card */
      { left: -42, top: -14, rot: 40,  flip: false, ox: '100% 50%', startTx: -22, endTx: 22 },
      /* Top-right — head-left, rotated 40 ° CCW */
      { left: cw,  top: -14, rot: -40, flip: true,  ox: '0% 50%',   startTx: 22,  endTx: -22 },
      /* Bottom-left — head-right, rotated 40 ° CCW */
      { left: -42, top: ch - 14, rot: -40, flip: false, ox: '100% 50%', startTx: -22, endTx: 22 },
      /* Bottom-right — head-left, rotated 40 ° CW */
      { left: cw,  top: ch - 14, rot: 40,  flip: true,  ox: '0% 50%',   startTx: 22,  endTx: -22 }
    ];

    corners.forEach(function (c, i) {
      var s = el('div',
        'position:absolute;left:' + c.left + 'px;top:' + c.top + 'px;' +
        'transform-origin:' + c.ox + ';',
        snakeH(c.flip));
      var r = 'rotate(' + c.rot + 'deg) ';
      anim(s, [
        { transform: r + 'translateX(' + c.startTx + 'px)', opacity: 0 },
        { transform: r + 'translateX(' + c.endTx   + 'px)', opacity: 1 }
      ], { duration: 200, delay: i * 30, easing: 'cubic-bezier(.12,1.6,.32,1)', fill: 'forwards' });
      sc.appendChild(s);
    });
  }

  function unmountSnake(sc) {
    sc.style.animation = '';
  }

  /* ═══════════════════════════════════════════════════════════════════════
     TIC-TAC-TOE — Floating X and O pieces orbit/bob around the card
  ═══════════════════════════════════════════════════════════════════════ */

  function xSVG(sz) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="' + sz + '" height="' + sz + '" style="display:block">' +
      '<line x1="6" y1="6" x2="34" y2="34" stroke="#e8103a" stroke-width="9" stroke-linecap="round"/>' +
      '<line x1="34" y1="6" x2="6" y2="34" stroke="#e8103a" stroke-width="9" stroke-linecap="round"/>' +
      '<line x1="6" y1="6" x2="34" y2="34" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.25"/>' +
      '<line x1="34" y1="6" x2="6" y2="34" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.25"/>' +
      '</svg>';
  }

  function oSVG(sz) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="' + sz + '" height="' + sz + '" style="display:block">' +
      '<circle cx="20" cy="20" r="14" fill="none" stroke="#2563eb" stroke-width="8"/>' +
      '<circle cx="20" cy="20" r="14" fill="none" stroke="#fff" stroke-width="3" opacity="0.2"/>' +
      '</svg>';
  }

  function mountTTT(card, sc) {
    var cw = card.offsetWidth  || 220;
    var ch = card.offsetHeight || 190;

    /* Floating X/O pieces around the card edges.
       Each piece flies in, then bobs continuously. The entrance is baked into
       the first ~15 % of an infinite animation for seamless looping. */
    var pieces = [
      /* from LEFT edge, upper */
      { svg: xSVG(36), x: -18, y: Math.round(ch * 0.06),
        fromX: -52, fromY: 0, bobY: -11, rot: -14, bobDur: 2600, delay: 0 },
      /* from RIGHT edge, upper */
      { svg: oSVG(32), x: cw - 14, y: Math.round(ch * 0.10),
        fromX: 48,  fromY: 0, bobY: -9,  rot: 10,  bobDur: 3000, delay: 70 },
      /* from TOP edge, left quarter */
      { svg: oSVG(28), x: Math.round(cw * 0.12), y: -16,
        fromX: 0, fromY: -44, bobY: -8,  rot: -8,  bobDur: 2800, delay: 140 },
      /* from TOP edge, right quarter */
      { svg: xSVG(30), x: Math.round(cw * 0.68), y: -18,
        fromX: 0, fromY: -44, bobY: -10, rot: 16,  bobDur: 2500, delay: 100 },
      /* from LEFT edge, lower */
      { svg: xSVG(26), x: -12, y: Math.round(ch * 0.60),
        fromX: -46, fromY: 0, bobY: -7,  rot: 20,  bobDur: 3200, delay: 200 },
      /* from RIGHT edge, lower */
      { svg: oSVG(34), x: cw - 16, y: Math.round(ch * 0.58),
        fromX: 50,  fromY: 0, bobY: -12, rot: -12, bobDur: 2700, delay: 170 },
    ];

    pieces.forEach(function (p) {
      var piece = el('div',
        'position:absolute;left:' + p.x + 'px;top:' + p.y + 'px;opacity:0;',
        p.svg);

      if (!rm()) {
        /* Entrance (first ~15 %) then infinite bob */
        var r0 = 'rotate(' + p.rot + 'deg)';
        piece.animate([
          { transform: 'translate(' + p.fromX + 'px,' + p.fromY + 'px) ' + r0 + ' scale(0.4)',
            opacity: 0, offset: 0 },
          { transform: 'translate(0,0) ' + r0 + ' scale(1.1)',
            opacity: 1, offset: 0.15 },
          { transform: 'translate(0,0) ' + r0 + ' scale(1)',
            opacity: 1, offset: 0.20 },
          { transform: 'translate(0,' + p.bobY + 'px) rotate(' + (p.rot + 5) + 'deg) scale(1.05)',
            opacity: 1, offset: 0.55 },
          { transform: 'translate(0,0) ' + r0 + ' scale(1)',
            opacity: 1, offset: 1 }
        ], { duration: p.bobDur, delay: p.delay, iterations: Infinity, easing: 'ease-in-out' });
      } else {
        piece.style.opacity = '1';
        piece.style.transform = 'rotate(' + p.rot + 'deg)';
      }

      sc.appendChild(piece);
    });

    /* VS! speech bubble — bobs at top-right */
    var vs = el('div',
      'position:absolute;right:-16px;top:-26px;' +
      'font-family:Bangers,cursive;font-size:2rem;letter-spacing:0.06em;' +
      'color:#2563eb;white-space:nowrap;' +
      'text-shadow:2px 2px 0 #fff,-2px -2px 0 #fff,2px -2px 0 #fff,-2px 2px 0 #fff,3px 3px 0 #111;' +
      'opacity:0;',
      'VS!');

    if (!rm()) {
      vs.animate([
        { transform: 'rotate(10deg) scale(0)', opacity: 0, offset: 0 },
        { transform: 'rotate(10deg) scale(1.2)', opacity: 1, offset: 0.12 },
        { transform: 'rotate(10deg) scale(1)', opacity: 1, offset: 0.18 },
        { transform: 'rotate(14deg) translateY(-8px) scale(1.05)', opacity: 1, offset: 0.55 },
        { transform: 'rotate(10deg) scale(1)', opacity: 1, offset: 1 }
      ], { duration: 2800, delay: 250, iterations: Infinity, easing: 'ease-in-out' });
    } else {
      vs.style.opacity = '1';
      vs.style.transform = 'rotate(10deg)';
    }
    sc.appendChild(vs);
  }

  /* ═══════════════════════════════════════════════════════════════════════
     MINESWEEPER — Mines roll in, fuse burns, BOOM! after 2.5s
  ═══════════════════════════════════════════════════════════════════════ */
  function mountMine(card, sc) {
    var cw = card.offsetWidth  || 220;
    var ch = card.offsetHeight || 190;

    /* scene-layer shake */
    if (!rm()) sc.style.animation = 'mine-shake 0.2s ease infinite';

    /* mine 1: from left */
    var m1 = el('div',
      'position:absolute;left:-38px;top:' + Math.round(ch * 0.6 - 16) + 'px;',
      mineSVG());
    anim(m1, [
      { transform: 'translateX(0) rotate(0deg)' },
      { transform: 'translateX(' + Math.round(cw * 0.3 + 38) + 'px) rotate(380deg)' }
    ], { duration: 1300, easing: 'ease-out', fill: 'forwards' });
    sc.appendChild(m1);

    /* mine 2: from right */
    var m2 = el('div',
      'position:absolute;left:' + (cw + 6) + 'px;top:' + Math.round(ch * 0.3 - 16) + 'px;',
      mineSVG());
    anim(m2, [
      { transform: 'translateX(0) rotate(0deg)' },
      { transform: 'translateX(-' + Math.round(cw * 0.28 + 38) + 'px) rotate(-360deg)' }
    ], { duration: 1400, delay: 250, easing: 'ease-out', fill: 'forwards' });
    sc.appendChild(m2);

    /* lit fuse sweeping across top border */
    var fuseWrap = el('div',
      'position:absolute;top:-7px;left:-8px;right:-8px;height:14px;overflow:visible;');
    fuseWrap.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" style="width:100%;height:14px" preserveAspectRatio="none" viewBox="0 0 200 14">' +
      '<path d="M0,7 Q25,2 50,7 Q75,12 100,7 Q125,2 150,7 Q175,12 200,7" fill="none" stroke="#555" stroke-width="2.5" stroke-linecap="round" opacity="0.5"/>' +
      '<path id="fuse-lit" d="M0,7 Q25,2 50,7 Q75,12 100,7 Q125,2 150,7 Q175,12 200,7" fill="none" stroke="#f97316" stroke-width="3" stroke-linecap="round" stroke-dasharray="240" stroke-dashoffset="240"/>' +
      '<circle id="fuse-spark" cx="0" cy="7" r="4" fill="#ffe600"/>' +
      '</svg>';
    sc.appendChild(fuseWrap);
    var fuseLit  = fuseWrap.querySelector('#fuse-lit');
    var fuseSpark = fuseWrap.querySelector('#fuse-spark');
    if (fuseLit && !rm()) {
      fuseLit.animate(
        [{ strokeDashoffset: '240' }, { strokeDashoffset: '0' }],
        { duration: 2200, easing: 'linear', fill: 'forwards' }
      );
    }
    if (fuseSpark && !rm()) {
      /* spark travels along the fuse — approximate with translate */
      fuseSpark.animate(
        [{ transform: 'translateX(0)' }, { transform: 'translateX(200px)' }],
        { duration: 2200, easing: 'linear', fill: 'forwards' }
      );
    }

    /* BOOM! overlay — appears at 2.5s */
    var boom = el('div',
      'position:absolute;inset:-4px;display:flex;align-items:center;justify-content:center;' +
      'border-radius:0.375rem;pointer-events:none;opacity:0;' +
      'background:rgba(255,140,0,0.12);',
      '<span style="font-family:Bangers,cursive;font-size:3.2rem;letter-spacing:0.05em;color:#ffe600;' +
      'text-shadow:3px 3px 0 #f97316,-3px -3px 0 #f97316,2px -2px 0 #111,-2px 2px 0 #111;">BOOM!</span>');
    if (!rm()) boom.style.animation = 'boom-flash 0.65s ease-out 2.5s forwards';
    else { boom.style.opacity = '1'; boom.style.background = 'rgba(255,140,0,0.25)'; }
    sc.appendChild(boom);

    /* Audio: BOOM fires at the same moment as the visual flash */
    if (!rm()) {
      sc._boomTimer = setTimeout(function () {
        if (!sc.parentNode) return;
        if (window.playSceneSound) window.playSceneSound('orange', 'boom');
      }, 2500);
    }
  }

  function unmountMine(sc) {
    sc.style.animation = '';
    if (sc._boomTimer) { clearTimeout(sc._boomTimer); sc._boomTimer = null; }
  }

  /* ═══════════════════════════════════════════════════════════════════════
     MEMORY CARDS — Card fan sprays out from centre
  ═══════════════════════════════════════════════════════════════════════ */
  function mountMemory(card, sc) {
    var cw = card.offsetWidth  || 220;
    var ch = card.offsetHeight || 190;
    var cx = Math.round(cw / 2 - 14); /* card element center x */
    var cy = Math.round(ch / 2 - 19); /* card element center y */

    var suits  = ['\u2660','\u2665','\u2666','\u2663','\u2660','\u2665'];
    var fgColors = ['#111','#e8103a','#e8103a','#111','#7e22ce','#e8103a'];
    var bgColors = ['#f0e8ff','white','white','#e8f0ff','#f5f0ff','#fff0f0'];

    /* fan end-positions (px from card top-left) */
    var fan = [
      { x: -30,              y: -52, r: -38 },
      { x: Math.round(cw*0.10), y: -58, r: -18 },
      { x: Math.round(cw*0.34), y: -60, r: 0   },
      { x: Math.round(cw*0.56), y: -58, r: 18  },
      { x: Math.round(cw*0.76), y: -52, r: 35  },
      { x: cw + 2,           y: -36, r: 50  }
    ];

    suits.forEach(function(suit, i) {
      var f  = fan[i];
      var dx = cx - f.x; /* offset from final position back to card centre */
      var dy = cy - f.y;

      var c = el('div',
        'position:absolute;left:' + f.x + 'px;top:' + f.y + 'px;',
        cardSVG(suit, fgColors[i], bgColors[i]));

      anim(c, [
        { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(0deg) rotateY(0deg)',   opacity: 0.85 },
        { transform: 'translate(' + Math.round(dx*0.5) + 'px,' + Math.round(dy*0.5-20) + 'px) rotate(' + Math.round(f.r*0.5) + 'deg) rotateY(90deg)',
          opacity: 1, offset: 0.42 },
        { transform: 'translate(0,0) rotate(' + f.r + 'deg) rotateY(0deg)', opacity: 1 }
      ], { duration: 520, delay: i * 55, easing: 'cubic-bezier(.2,1.4,.4,1)', fill: 'forwards' });
      sc.appendChild(c);
    });
  }

  /* ═══════════════════════════════════════════════════════════════════════
     2048 — Tiles pop in at corners, big 2048 tile merges at centre
  ═══════════════════════════════════════════════════════════════════════ */
  function mount2048(card, sc) {
    var cw = card.offsetWidth  || 220;
    var ch = card.offsetHeight || 190;

    var tiles = [
      { num: '2',  bg: '#fde68a', tc: '#92400e', sx: '6%',  sy: '8%'  },
      { num: '4',  bg: '#fbbf24', tc: '#78350f', sx: '72%', sy: '8%'  },
      { num: '8',  bg: '#f59e0b', tc: '#fff',    sx: '6%',  sy: '62%' },
      { num: '16', bg: '#d97706', tc: '#fff',    sx: '72%', sy: '62%' }
    ];

    tiles.forEach(function(t, i) {
      var tile = el('div',
        'position:absolute;left:' + t.sx + ';top:' + t.sy + ';opacity:0;',
        tileSVG(t.num, t.bg, t.tc));
      anim(tile, [
        { transform: 'scale(0) rotate(-20deg)', opacity: 0 },
        { transform: 'scale(1.15) rotate(5deg)', opacity: 1, offset: 0.5 },
        { transform: 'scale(1) rotate(0deg)',    opacity: 1 }
      ], { duration: 360, delay: i * 90, easing: 'cubic-bezier(.3,1.8,.5,1)', fill: 'forwards' });
      sc.appendChild(tile);
    });

    /* big central 2048 tile */
    var big = el('div',
      'position:absolute;' +
      'left:' + Math.round(cw/2 - 40) + 'px;top:' + Math.round(ch/2 - 40) + 'px;' +
      'width:80px;height:80px;display:flex;align-items:center;justify-content:center;' +
      'font-family:Bangers,cursive;font-size:1.9rem;letter-spacing:0.05em;' +
      'color:#78350f;background:#ffd700;border:3px solid #111;border-radius:8px;' +
      'box-shadow:4px 4px 0 #111;',
      '2048');
    anim(big, [
      { transform: 'scale(0) rotate(-15deg)', opacity: 0 },
      { transform: 'scale(1.3) rotate(5deg)',  opacity: 1, offset: 0.62 },
      { transform: 'scale(1) rotate(0deg)',    opacity: 1 }
    ], { duration: 420, delay: 680, easing: 'cubic-bezier(.3,1.8,.5,1)', fill: 'forwards' });
    sc.appendChild(big);

    /* gold sparkles around the big tile */
    if (!rm()) {
      ['\u2736','\u2605','\u2736','\u2605','\u2736'].forEach(function(s, i) {
        var angle = (i / 5) * Math.PI * 2;
        var r = 56;
        var spark = el('div',
          'position:absolute;' +
          'left:' + Math.round(cw/2 + Math.cos(angle)*r - 7) + 'px;' +
          'top:'  + Math.round(ch/2 + Math.sin(angle)*r - 7) + 'px;' +
          'font-size:14px;color:#b45309;opacity:0;');
        spark.textContent = s;
        anim(spark, [
          { transform: 'scale(0) rotate(0deg)',   opacity: 0 },
          { transform: 'scale(1.4) rotate(180deg)', opacity: 1, offset: 0.5 },
          { transform: 'scale(1) rotate(360deg)', opacity: 0.85 }
        ], { duration: 480, delay: 740 + i * 55, fill: 'forwards' });
        sc.appendChild(spark);
      });
    }

    /* Audio: merge chime fires when the big tile appears */
    if (!rm()) {
      setTimeout(function () {
        if (!sc.parentNode) return;
        if (window.playSceneSound) window.playSceneSound('gold', 'merge');
      }, 700);
    }
  }

  /* ═══════════════════════════════════════════════════════════════════════
     BREAKOUT — Brick row above card, bouncing ball shatters them
  ═══════════════════════════════════════════════════════════════════════ */
  function mountBreakout(card, sc) {
    var cw      = card.offsetWidth || 220;
    var numBricks = 5;
    var gap     = 3;
    var bw      = Math.floor((cw - 16 - gap * (numBricks - 1)) / numBricks);
    var colors  = ['#ef4444','#f97316','#eab308','#22c55e','#3b82f6'];
    var bricks  = [];
    var fastMode = touchLike;
    var sceneTimers = [];
    sc._sceneTimers = sceneTimers;

    function schedule(fn, delay) {
      var id = setTimeout(fn, delay);
      sceneTimers.push(id);
      return id;
    }

    colors.forEach(function(color, i) {
      var brick = el('div',
        'position:absolute;top:-24px;' +
        'left:' + (8 + i * (bw + gap)) + 'px;width:' + bw + 'px;',
        brickSVG(color));
      brick.querySelector('svg').setAttribute('width', bw);
      brick.querySelector('svg').setAttribute('viewBox', '0 0 ' + bw + ' 18');
      brick.querySelector('rect').setAttribute('width', bw - 2);
      anim(brick, [
        { transform: 'translateY(-100%)', opacity: 0 },
        { transform: 'translateY(0)',     opacity: 1 }
      ], { duration: 280, delay: i * 55, easing: 'ease-out', fill: 'forwards' });
      sc.appendChild(brick);
      bricks.push(brick);
    });

    var paddle = el('div',
      'position:absolute;left:' + Math.round(cw / 2 - 28) + 'px;bottom:8px;' +
      'width:56px;height:10px;border-radius:999px;background:#111;' +
      'box-shadow:0 0 0 2px #22d3ee inset;');
    if (!rm()) {
      paddle.style.animation = 'sc-paddle-glide 760ms ease-in-out infinite';
    }
    sc.appendChild(paddle);

    /* ball */
    var ball = el('div',
      'position:absolute;left:' + Math.round(cw / 2 - 8) + 'px;top:28px;' +
      'width:16px;height:16px;border-radius:50%;background:#22d3ee;' +
      'border:2px solid #111;box-shadow:2px 2px 0 #111;');
    if (!rm()) {
      var bounceMs = fastMode ? 760 : 940;
      ball.style.animation =
        'sc-ball-bounce ' + bounceMs + 'ms linear infinite,' +
        ' sc-ball-pulse 420ms ease-in-out infinite';
    }
    else      ball.style.transform = 'translate(-52px,58px)';
    sc.appendChild(ball);

    function spawnImpact(brick) {
      var b = brick.getBoundingClientRect();
      var c = card.getBoundingClientRect();
      var ring = el('div',
        'position:absolute;' +
        'left:' + Math.round(b.left - c.left + b.width / 2) + 'px;' +
        'top:' + Math.round(b.top - c.top + b.height / 2) + 'px;' +
        'width:18px;height:18px;border-radius:999px;' +
        'border:3px solid #22d3ee;pointer-events:none;opacity:0;');
      if (!rm()) ring.style.animation = 'sc-breakout-impact 280ms ease-out forwards';
      sc.appendChild(ring);
      schedule(function () {
        if (ring.parentNode) ring.remove();
      }, 320);
    }

    /* shatter bricks one by one */
    if (!rm()) {
      var shatterStart = fastMode ? 420 : 1000;
      var shatterStep = fastMode ? 200 : 340;
      var shatterDuration = fastMode ? 260 : 320;

      bricks.forEach(function(brick, i) {
        schedule(function() {
          if (!sc.parentNode || !brick.parentNode) return;
          if (window.playSceneSound) window.playSceneSound('cyan', 'hit');
          spawnImpact(brick);
          brick.animate([
            { transform: 'scale(1) rotate(0deg)',   opacity: 1 },
            { transform: 'scale(1.3) rotate(' + (Math.random() > 0.5 ? 22 : -22) + 'deg)', opacity: 0.7, offset: 0.3 },
            { transform: 'scale(0) rotate(45deg) translateY(-18px)', opacity: 0 }
          ], { duration: shatterDuration, easing: 'ease-in', fill: 'forwards' });
        }, shatterStart + i * shatterStep);
      });
    }
  }

  /* ═══════════════════════════════════════════════════════════════════════
     TETRIS — Tetrominoes rain down from top; line-clear flash
  ═══════════════════════════════════════════════════════════════════════ */
  function mountTetris(card, sc) {
    var ch = card.offsetHeight || 190;

    var pieces = [
      { cells: [[0,0],[1,0],[2,0],[1,1]], color: '#a855f7', x: '12%',  delay: 0   },
      { cells: [[0,0],[0,1],[0,2],[1,2]], color: '#f97316', x: '52%',  delay: 190 },
      { cells: [[1,0],[2,0],[0,1],[1,1]], color: '#22c55e', x: '28%',  delay: 380 },
      { cells: [[0,0],[0,1],[0,2],[0,3]], color: '#e8103a', x: '66%',  delay: 90  }
    ];

    pieces.forEach(function(p) {
      var piece = el('div',
        'position:absolute;left:' + p.x + ';top:-44px;will-change:transform;',
        tetrominoSVG(p.cells, p.color));
      anim(piece, [
        { transform: 'translateY(0) rotate(0deg)', opacity: 0 },
        { transform: 'translateY(0)',               opacity: 1, offset: 0.04 },
        { transform: 'translateY(' + (ch + 40) + 'px) rotate(12deg)', opacity: 1 }
      ], { duration: 780, delay: p.delay, easing: 'ease-in', fill: 'forwards' });
      sc.appendChild(piece);
    });

    /* line-clear flash at bottom */
    var flash = el('div',
      'position:absolute;bottom:-4px;left:0;right:0;height:18px;' +
      'background:#60a5fa;border-radius:3px;opacity:0;pointer-events:none;');
    if (!rm()) flash.style.animation = 'line-clear 0.65s ease 1.5s forwards';
    sc.appendChild(flash);
  }

  /* ═══════════════════════════════════════════════════════════════════════
     DOTS & BOXES — a 3×3 dot grid; lines draw in, closing a box fills it
  ═══════════════════════════════════════════════════════════════════════ */
  function mountDots(card, sc) {
    var cw = card.offsetWidth  || 220;
    var gap = 34;
    var x0 = cw - gap * 2 - 22;
    var y0 = 18;
    var STEP = 170;

    /* box fill (top-left box is closed by the last line) */
    var fill = el('div',
      'position:absolute;left:' + (x0 + 3) + 'px;top:' + (y0 + 3) + 'px;' +
      'width:' + (gap - 6) + 'px;height:' + (gap - 6) + 'px;border-radius:4px;' +
      'background:#e8103a;opacity:0;transform:scale(0.2);');
    sc.appendChild(fill);

    /* lines: [x, y, horizontal, colour] in grid units */
    var lines = [
      [0, 0, true,  '#2563eb'],
      [1, 1, false, '#e8103a'],
      [0, 1, true,  '#2563eb'],
      [0, 0, false, '#e8103a'],
      [1, 0, true,  '#2563eb'],
      [1, 0, false, '#e8103a']
    ];
    lines.forEach(function (ln, i) {
      var horiz = ln[2];
      var line = el('div',
        'position:absolute;border-radius:3px;background:' + ln[3] + ';' +
        'left:' + (x0 + ln[0] * gap - 2) + 'px;top:' + (y0 + ln[1] * gap - 2) + 'px;' +
        'width:' + (horiz ? gap + 4 : 5) + 'px;height:' + (horiz ? 5 : gap + 4) + 'px;' +
        'transform-origin:' + (horiz ? 'left center' : 'center top') + ';' +
        'transform:' + (horiz ? 'scaleX(0)' : 'scaleY(0)') + ';');
      anim(line, [
        { transform: horiz ? 'scaleX(0)' : 'scaleY(0)' },
        { transform: horiz ? 'scaleX(1)' : 'scaleY(1)' }
      ], { duration: 150, delay: 120 + i * STEP, easing: 'ease-out', fill: 'forwards' });
      sc.appendChild(line);
    });

    anim(fill, [
      { opacity: 0, transform: 'scale(0.2)' },
      { opacity: 0.85, transform: 'scale(1.15)', offset: 0.6 },
      { opacity: 0.85, transform: 'scale(1)' }
    ], { duration: 320, delay: 120 + (lines.length - 1) * STEP + 120, easing: 'ease-out', fill: 'forwards' });

    for (var r = 0; r < 3; r++) {
      for (var c = 0; c < 3; c++) {
        sc.appendChild(el('div',
          'position:absolute;width:9px;height:9px;border-radius:50%;background:#111;' +
          'left:' + (x0 + c * gap - 4) + 'px;top:' + (y0 + r * gap - 4) + 'px;'));
      }
    }
  }

  /* ── Wire up all cards ────────────────────────────────────────────────  */
  var controllers = [];
  var autoPauseUntil = 0;

  document.querySelectorAll('.game-card').forEach(function(card) {
    var color = card.dataset.color;
    var sc    = makeScene(card);
    var clearTimer = 0;

    function mountScene() {
      if (clearTimer) {
        clearTimeout(clearTimer);
        clearTimer = 0;
      }
      clearScene(sc);
      switch (color) {
        case 'green':  mountSnake(card, sc);    break;
        case 'red':    mountTTT(card, sc);      break;
        case 'orange': mountMine(card, sc);     break;
        case 'purple': mountMemory(card, sc);   break;
        case 'gold':   mount2048(card, sc);     break;
        case 'cyan':   mountBreakout(card, sc); break;
        case 'blue':   mountTetris(card, sc);   break;
        case 'lime':   mountDots(card, sc);     break;
      }
    }

    function unmountScene(delay) {
      if (clearTimer) clearTimeout(clearTimer);
      clearTimer = window.setTimeout(function () {
        if (color === 'green')  unmountSnake(sc);
        if (color === 'orange') unmountMine(sc);
        clearScene(sc);
        clearTimer = 0;
      }, delay);
    }

    controllers.push({ color: color, mount: mountScene, unmount: unmountScene });

    card.addEventListener('mouseenter', function () {
      autoPauseUntil = Date.now() + 1800;
      mountScene();
    });
    card.addEventListener('mouseleave', function() {
      unmountScene(0);
    });

    card.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && !touchLike) return;
      autoPauseUntil = Date.now() + 2600;
      mountScene();
    }, { passive: true });

    card.addEventListener('pointerup', function (e) {
      if (e.pointerType === 'mouse' && !touchLike) return;
      var releaseDelay = touchLike ? 950 : 260;
      if (color === 'cyan' && touchLike) releaseDelay = 1250;
      unmountScene(releaseDelay);
    }, { passive: true });

    card.addEventListener('pointercancel', function (e) {
      if (e.pointerType === 'mouse' && !touchLike) return;
      unmountScene(0);
    }, { passive: true });

    card.addEventListener('pointerleave', function (e) {
      if (e.pointerType !== 'mouse') return;
      unmountScene(0);
    }, { passive: true });
  });

  if (controllers.length) {
    var autoIndex = 0;
    var autoActive = null;
    var autoTimer = 0;
    var SHOW_MS = 1300;
    var GAP_MS = 320;
    var RETRY_MS = 700;

    function scheduleAuto(ms, fn) {
      if (autoTimer) clearTimeout(autoTimer);
      autoTimer = window.setTimeout(fn, ms);
    }

    function stopActiveScene() {
      if (!autoActive) return;
      autoActive.unmount(0);
      autoActive = null;
    }

    function runAutoStep() {
      if (document.hidden || rm()) {
        stopActiveScene();
        scheduleAuto(RETRY_MS, runAutoStep);
        return;
      }

      if (Date.now() < autoPauseUntil) {
        scheduleAuto(420, runAutoStep);
        return;
      }

      stopActiveScene();
      autoActive = controllers[autoIndex % controllers.length];
      autoIndex += 1;
      autoActive.mount();

      var showMs = SHOW_MS;
      if (autoActive.color === 'cyan') showMs = 2100;

      scheduleAuto(showMs, function () {
        if (autoActive) autoActive.unmount(220);
        scheduleAuto(GAP_MS, runAutoStep);
      });
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (autoTimer) clearTimeout(autoTimer);
        autoTimer = 0;
        stopActiveScene();
      } else {
        runAutoStep();
      }
    });

    runAutoStep();
  }

})();
