import Phaser from 'phaser';
import { view, clamp } from './common.js';
import { DuelScene, MINIS, loadSeries, saveSeries } from './scene.js';

(() => {
    'use strict';

    const stageEl = document.getElementById('game-stage');
    const board = document.getElementById('board');
    const overlay = document.getElementById('overlay');
    const panels = {
        menu: document.getElementById('panelMenu'),
        pause: document.getElementById('panelPause'),
        over: document.getElementById('panelOver')
    };
    const startBtn = document.getElementById('startBtn');
    const resumeBtn = document.getElementById('resumeBtn');
    const pauseMenuBtn = document.getElementById('pauseMenuBtn');
    const rematchBtn = document.getElementById('rematchBtn');
    const overMenuBtn = document.getElementById('overMenuBtn');
    const modeChips = document.getElementById('modeChips');
    const targetChips = document.getElementById('targetChips');
    const modeInfo = document.getElementById('modeInfo');
    const seriesEl = document.getElementById('series');
    const seriesReset = document.getElementById('seriesReset');
    const overMessage = document.getElementById('overMessage');
    const overSub = document.getElementById('overSub');
    const overSeries = document.getElementById('overSeries');

    const LS_CFG = 'duel:cfg';
    const H = 540;

    /* ---------- device + board size ---------- */

    const TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    const FINE = window.matchMedia('(pointer: fine)').matches;
    const PHONE = TOUCH && Math.min(window.innerWidth, window.innerHeight) <= 500;

    let W = 960;
    if (PHONE) {
        // Make the board the same shape as the screen (minus the margin and frame that
        // css/style.css leaves) so it fills the whole phone with no bars.
        // The first tap goes full screen, so take the whole screen's shape where it can.
        const full = window.hubFullscreen && window.hubFullscreen.expected();
        const size = full ? window.screen : { width: window.innerWidth, height: window.innerHeight };
        const long = Math.max(size.width, size.height);
        const short = Math.min(size.width, size.height);
        const ar = (long - 18) / Math.max(1, short - 18);
        W = clamp(Math.round((H * ar) / 4) * 4, 960, 1300);
    }
    let RES = clamp(Math.round(window.devicePixelRatio || 1), 1, 2);
    const baseRES = RES;
    // The desktop layout (css/desktop-fit.css in the hub) shows the board much bigger
    // than its own size, so render more pixels there.
    if (window.matchMedia('(min-width: 900px) and (min-height: 560px) and (min-aspect-ratio: 5/4)').matches) {
        const needed = (document.getElementById('board').clientWidth * (window.devicePixelRatio || 1)) / W;
        RES = clamp(Math.ceil((needed - 0.1) * 2) / 2, RES, 2);
    }
    view.W = W;
    view.H = H;
    view.RES = RES;
    // Camera shake grows with the square of the zoom; keep the extra desktop zoom out of it.
    view.shakeScale = (baseRES / RES) ** 2;
    view.phone = PHONE;
    view.touch = TOUCH;
    view.finePointer = FINE;
    document.documentElement.style.setProperty('--board-ar', (W / H).toFixed(4));
    if (TOUCH) document.body.classList.add('has-touch');
    if (PHONE) document.body.classList.add('phone');

    /* ---------- menu state ---------- */

    function loadCfg() {
        try {
            const v = JSON.parse(localStorage.getItem(LS_CFG));
            if (v) return { mode: String(v.mode || 'mix'), target: [3, 5, 7].includes(v.target) ? v.target : 3 };
        } catch (_) { /* ignore */ }
        return { mode: 'mix', target: 3 };
    }
    const cfg = loadCfg();
    if (cfg.mode !== 'mix' && !MINIS.some((m) => m.meta.id === cfg.mode)) cfg.mode = 'mix';

    function saveCfg() {
        try { localStorage.setItem(LS_CFG, JSON.stringify(cfg)); } catch (_) { /* ignore */ }
    }

    function addChip(parent, label, attr, value) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.textContent = label;
        b.dataset[attr] = value;
        parent.appendChild(b);
        return b;
    }

    addChip(modeChips, 'Party Mix', 'mode', 'mix');
    MINIS.forEach((m) => { addChip(modeChips, m.meta.short, 'mode', m.meta.id).title = m.meta.title; });

    function syncChips() {
        modeChips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.dataset.mode === cfg.mode));
        targetChips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', Number(c.dataset.target) === cfg.target));
        if (cfg.mode === 'mix') {
            modeInfo.textContent = 'All five duels in a random order. Win a duel, score a point.';
        } else {
            const m = MINIS.find((x) => x.meta.id === cfg.mode);
            modeInfo.textContent = m ? (TOUCH && !FINE ? m.meta.tipTouch : m.meta.tipKey) : '';
        }
    }

    modeChips.addEventListener('click', (e) => {
        const c = e.target.closest('.chip');
        if (!c) return;
        cfg.mode = c.dataset.mode;
        saveCfg();
        syncChips();
        sfx('click');
    });
    targetChips.addEventListener('click', (e) => {
        const c = e.target.closest('.chip');
        if (!c) return;
        cfg.target = Number(c.dataset.target);
        saveCfg();
        syncChips();
        sfx('click');
    });

    function seriesHtml(s) {
        return '<b class="p1c">P1</b> ' + s[1] + ' &ndash; ' + s[2] + ' <b class="p2c">P2</b>';
    }

    function refreshSeries() {
        const s = loadSeries();
        seriesEl.innerHTML = 'Rivalry ' + seriesHtml(s);
    }

    seriesReset.addEventListener('click', () => {
        saveSeries({ 1: 0, 2: 0 });
        refreshSeries();
        sfx('click');
    });

    function sfx(name) {
        if (window.duelSound) window.duelSound.play(name);
    }

    /* ---------- overlay panels ---------- */

    let overlayPanel = 'menu';
    let overlayOpen = true;

    function showPanel(name) {
        overlayPanel = name;
        overlayOpen = true;
        overlay.classList.remove('hidden');
        overlay.classList.toggle('side', name === 'over');
        Object.keys(panels).forEach((k) => panels[k].classList.toggle('hidden', k !== name));
    }

    function hideOverlay() {
        overlayOpen = false;
        overlay.classList.add('hidden');
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    }

    function primaryAction() {
        if (overlayPanel === 'menu') startBtn.click();
        else if (overlayPanel === 'pause') resumeBtn.click();
        else if (overlayPanel === 'over') rematchBtn.click();
    }

    /* ---------- the Phaser game ---------- */

    let scene = null;

    class Scene extends DuelScene {
        create() {
            super.create();
            scene = this;
            this.cb.onMenu = () => {
                document.body.classList.remove('in-match');
                refreshSeries();
                syncChips();
                showPanel('menu');
            };
            this.cb.onMatchEnd = (info) => {
                document.body.classList.remove('in-match');
                const w = info.winner;
                // shows up as "N matches" on the hub's score board
                if (window.HubScores) window.HubScores.add('duel-party', 1, { unit: 'matches' });
                overMessage.textContent = 'P' + w + ' wins!';
                overMessage.style.color = w === 1 ? '#1d4ed8' : '#c2410c';
                overSub.textContent = 'Final score ' + info.scores[1] + ' – ' + info.scores[2];
                overSeries.innerHTML = 'Rivalry ' + seriesHtml(info.series);
                showPanel('over');
            };
            // the first menu was requested before the callbacks existed
            this.cb.onMenu();
        }
    }

    function startGame() {
        const game = new Phaser.Game({
            type: Phaser.AUTO,
            parent: stageEl,
            width: W * RES,
            height: H * RES,
            backgroundColor: '#4c1d95',
            render: { powerPreference: 'high-performance' },
            audio: { noAudio: true },
            scene: [Scene]
        });
        window.__duel = { game, getScene: () => scene };
    }

    // Draw the first frame with the real font: wait (briefly) for it to load.
    const fontReady = document.fonts && document.fonts.load
        ? Promise.race([document.fonts.load("32px Bangers"), new Promise((r) => setTimeout(r, 1200))])
        : Promise.resolve();
    fontReady.catch(() => {}).then(startGame);

    /* ---------- buttons ---------- */

    function startMatch() {
        if (!scene) return;
        hideOverlay();
        document.body.classList.add('in-match');
        scene.startMatch({ mode: cfg.mode, target: cfg.target });
        if (window.duelSound) window.duelSound.startMusic();
    }

    function setPaused(v) {
        if (!scene) return;
        if (v) {
            if (overlayOpen) return;
            if (scene.setPaused(true)) showPanel('pause');
        } else {
            scene.setPaused(false);
            hideOverlay();
        }
    }

    function togglePause() {
        setPaused(!(overlayOpen && overlayPanel === 'pause'));
    }

    function toMenu() {
        if (!scene) return;
        scene.setPaused(false);
        scene.openMenu();
    }

    startBtn.addEventListener('click', () => { sfx('click'); startMatch(); });
    resumeBtn.addEventListener('click', () => { sfx('click'); setPaused(false); });
    pauseMenuBtn.addEventListener('click', () => { sfx('click'); toMenu(); });
    rematchBtn.addEventListener('click', () => { sfx('click'); startMatch(); });
    overMenuBtn.addEventListener('click', () => { sfx('click'); toMenu(); });

    const pauseBtn = document.getElementById('btn-pause');
    pauseBtn.addEventListener('click', () => togglePause());
    pauseBtn.addEventListener('pointerdown', (e) => e.stopPropagation());

    /* ---------- keyboard: P1 = A W S D, P2 = arrow keys ---------- */

    const P1_KEYS = ['KeyA', 'KeyW', 'KeyS', 'KeyD'];
    const P2_KEYS = ['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'];

    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const p = P1_KEYS.includes(e.code) ? 1 : (P2_KEYS.includes(e.code) ? 2 : 0);
        if (p && !overlayOpen) {
            e.preventDefault();
            if (!e.repeat && scene) scene.press(p);
            return;
        }
        if (e.repeat) {
            if (e.code === 'Space' || p) e.preventDefault();
            return;
        }
        if (e.code === 'KeyP' || e.code === 'Escape') {
            if (overlayOpen && overlayPanel !== 'pause') return;
            e.preventDefault();
            togglePause();
            return;
        }
        if (e.code === 'Space' || e.code === 'Enter') {
            const el = document.activeElement;
            const onControl = el && (el.tagName === 'BUTTON' || el.tagName === 'SUMMARY' || el.tagName === 'A');
            if (onControl) return;
            e.preventDefault();
            if (overlayOpen) primaryAction();
        }
    });

    /* ---------- touch / mouse: left half = P1, right half = P2 ---------- */

    board.addEventListener('pointerdown', (e) => {
        if (overlayOpen || !scene) return;
        if (e.target.closest && e.target.closest('button, a, summary')) return;
        const r = board.getBoundingClientRect();
        const fx = (e.clientX - r.left) / r.width;
        const fy = (e.clientY - r.top) / r.height;
        e.preventDefault();
        scene.press(fx < 0.5 ? 1 : 2, fx * W, fy * H);
    });
    board.addEventListener('contextmenu', (e) => e.preventDefault());

    /* ---------- pause automatically when the page is hidden or the phone is upright ---------- */

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            setPaused(true);
            if (window.duelSound && window.duelSound.stopMusic) window.duelSound.stopMusic();
        } else if (window.duelSound && window.duelSound.isMusicEnabled && window.duelSound.isMusicEnabled()) {
            window.duelSound.startMusic();
        }
    });

    window.addEventListener('landscape-guard', (e) => {
        if (e.detail && e.detail.blocked) setPaused(true);
    });
    if (window.__landscapeBlocked) setTimeout(() => setPaused(true), 0);
})();
