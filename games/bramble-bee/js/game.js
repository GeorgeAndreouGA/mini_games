// Bramble Bee: screens, input and drawing. The rules live in bee-sim.js.
import { Flight, H, GROUND, JAR, centreAt } from './bee-sim.js';
import {
    environment, phaseName, setView, drawSky, drawHills, drawGround, drawGate, drawPollen,
    drawBee, drawBubble, drawDizzy, INK
} from './bee-art.js';

(() => {
    'use strict';

    const $ = id => document.getElementById(id);
    const canvas = $('view');
    const ctx = canvas.getContext('2d');
    const wrapper = $('board');
    const overlay = $('overlay');
    const overlayMsg = $('overlayMessage');
    const overlaySub = $('overlaySubtext');
    const overlayRank = $('overlayRank');
    const overlayBtn = $('overlayBtn');
    const pauseBtn = $('pauseBtn');
    const scoreEl = $('score');
    const bestEl = $('best');
    const jarEl = $('jar');
    const jarText = $('jarText');
    const sr = $('sr');

    const TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    const OS_REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const BEST_KEY = 'bee:best';
    const MIN_W = 400;              // least width of meadow shown, to see flowers coming
    const DT = 1 / 120;
    const RANKS = [[0, 'Sleepy bee'], [5, 'Busy bee'], [15, 'Forager'], [30, 'Scout'], [50, 'Queen’s favourite']];

    const noMotion = () => OS_REDUCED || Boolean(window._beeNoMotion);
    const sound = name => { if (window.beeSound) window.beeSound.play(name); };

    function loadBest() {
        try { return parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (_) { return 0; }
    }

    let best = loadBest();
    let bestBefore = best;
    let state = 'ready';            // ready → playing ⇄ paused → over
    let flight = new Flight(seed());
    let W = 480;                    // world width that fits the window
    let oy = 0;                     // world units of sky above the meadow
    let ceiling = 0;                // highest the bee may climb: just under the score row
    let tall = H;                   // world units the window is high
    let beeX = 130;
    let scale = 1;
    let time = 0;                   // seconds of animation
    let scroll = 0;                 // distance flown, drives the parallax
    let phase = 0;                  // shown time of day (eases towards the score)
    let musicPhase = 0;
    let wing = 0;
    let flapKick = 0;
    let squash = 0;                 // jelly spring: + stretches the bee tall, - flattens it
    let squashV = 0;
    let drag = 0;                   // which way the feelers and legs trail (-1..1)
    let dragV = 0;
    let joy = 0;                    // seconds left of a happy face
    let landed = false;
    let shake = 0;
    let flash = 0;
    let scorePop = 0;
    let trailClock = 0;
    let overShownAt = 0;
    let overTimer = 0;
    let particles = [];
    let texts = [];
    let raf = 0;
    let last = 0;
    let acc = 0;

    function seed() {
        return (Math.random() * 0xFFFFFFFF) >>> 0;
    }

    /* ── Sizing ─────────────────────────────────────────────────────── */
    function resize() {
        const cw = wrapper.clientWidth, ch = wrapper.clientHeight;
        if (!cw || !ch) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
        // The meadow down to the grass fits between the score row and the buttons;
        // sky and soil carry on to the edges of the window.
        const stage = window.hubStage;
        const fit = stage ? stage.layout(MIN_W, GROUND + 6, { alignY: 0.7 }) : null;
        const unit = fit ? fit.scale : ch / H;      // CSS pixels per world unit
        scale = unit * dpr;
        W = canvas.width / scale;
        tall = canvas.height / scale;
        oy = fit ? fit.y : 0;
        // the drawn bee reaches a little above its hit circle
        ceiling = fit ? Math.min(0, stage.insets().top / unit - oy + 8) : 0;
        setView(-oy, tall - oy);
        beeX = Math.max(96, Math.min(240, W * 0.28));
        fitFlight();
        render();
    }

    function fitFlight() {
        flight.ceiling = ceiling;
        flight.ahead = Math.max(flight.ahead, W);
        flight.spawn();
    }

    /* ── Screens ────────────────────────────────────────────────────── */
    function showOverlay(msg, sub, rank, button) {
        overlayMsg.textContent = msg;
        overlaySub.textContent = sub;
        overlayRank.textContent = rank || '';
        overlayRank.hidden = !rank;
        overlayBtn.hidden = !button;
        overlay.dataset.kind = state;
        overlay.classList.remove('hidden');
    }

    function hideOverlay() {
        overlay.classList.add('hidden');
        if (document.activeElement === overlayBtn) overlayBtn.blur();
    }

    function toReady() {
        clearTimeout(overTimer);
        state = 'ready';
        flight = new Flight(seed());
        fitFlight();
        particles = [];
        texts = [];
        squash = squashV = drag = dragV = joy = 0;
        landed = false;
        shake = flash = 0;
        phase = 0;
        setMusicPhase(0);
        bestBefore = best;
        pauseBtn.hidden = true;
        updateHud();
        showOverlay(TOUCH ? 'Tap to fly' : 'Click or press SPACE to fly',
            'Slip between the flowers. Five pollen makes a honey bubble that saves you once.', '', false);
        wake();
    }

    function start() {
        state = 'playing';
        hideOverlay();
        pauseBtn.hidden = false;
        sound('start');
        flight.flap();
        acc = 0;
        wake();
    }

    function pause() {
        if (state !== 'playing') return;
        state = 'paused';
        pauseBtn.hidden = true;
        showOverlay('Paused', TOUCH ? 'Tap to carry on' : 'Press SPACE, P or click to carry on', '', false);
        render();
    }

    function resume() {
        if (state !== 'paused') return;
        state = 'playing';
        hideOverlay();
        pauseBtn.hidden = false;
        acc = 0;
        wake();
    }

    function rankLine(score) {
        let i = 0;
        while (i + 1 < RANKS.length && score >= RANKS[i + 1][0]) i++;
        const next = RANKS[i + 1];
        return 'Rank: ' + RANKS[i][1] + (next ? ' · ' + (next[0] - score) + ' more to ' + next[1] : '');
    }

    function showResult() {
        const n = flight.score;
        const record = n > bestBefore;
        state = 'over';
        overShownAt = performance.now();
        showOverlay(record ? 'New best!' : 'Bumped!',
            n + (n === 1 ? ' flower' : ' flowers') + ' passed · Best ' + best, rankLine(n), true);
        sr.textContent = 'Flight over. ' + n + ' flowers passed. Best ' + best + '.';
        if (record) sound('best');
    }

    function action() {
        if (state === 'ready') start();
        else if (state === 'playing') flight.flap();
        else if (state === 'paused') { resume(); flight.flap(); }
        else if (state === 'over' && overShownAt && performance.now() - overShownAt > 350) toReady();
    }

    /* ── HUD ────────────────────────────────────────────────────────── */
    function updateHud() {
        scoreEl.textContent = String(flight.score);
        bestEl.textContent = String(best);
        const pips = jarEl.children;
        for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('full', i < flight.jar);
        jarEl.classList.toggle('ready', flight.shield);
        jarText.textContent = flight.shield ? 'Honey bubble ready' : flight.jar + ' of ' + JAR + ' pollen';
    }

    function saveScore() {
        if (flight.score > best) {
            best = flight.score;
            try { localStorage.setItem(BEST_KEY, String(best)); } catch (_) {}
        }
        if (window.HubScores) window.HubScores.report('bramble-bee', flight.score, { unit: 'flowers' });
    }

    /* ── Effects ────────────────────────────────────────────────────── */
    function burst(x, y, n, colours, power) {
        if (noMotion()) return;
        for (let i = 0; i < n && particles.length < 140; i++) {
            const a = Math.random() * Math.PI * 2;
            const v = power * (0.35 + Math.random() * 0.65);
            particles.push({
                x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.3,
                life: 0.5 + Math.random() * 0.45, age: 0, size: 2 + Math.random() * 3.5,
                colour: colours[i % colours.length], g: 520
            });
        }
    }

    function say(x, y, text, colour, size) {
        texts.push({ x, y, text, colour, size: size || 24, age: 0, life: 1.1 });
    }

    function setMusicPhase(i) {
        musicPhase = i;
        if (window.beeSound) window.beeSound.setTheme(((i % 4) + 4) % 4);
    }

    function handle(e) {
        switch (e.type) {
            case 'flap':
                sound('flap');
                flapKick = 1;
                squashV += 3.4;
                if (!noMotion()) {
                    for (let i = 0; i < 3; i++) {
                        particles.push({
                            x: beeX - 12 + Math.random() * 10, y: flight.y + 14, vx: -40 - Math.random() * 40,
                            vy: 50 + Math.random() * 50, life: 0.3, age: 0, size: 2.5, colour: 'rgba(255,255,255,0.85)', g: 0
                        });
                    }
                }
                break;
            case 'pass':
                scorePop = 1;
                joy = Math.max(joy, 0.45);
                // the flowers it has just cleared give a little bounce
                for (const g of flight.gates) if (g.passed && g.nodAt === undefined) g.nodAt = time;
                saveScore();
                sound('score');
                sr.textContent = String(e.score);
                if (e.score % 10 === 0) {
                    const i = e.score / 10;
                    setMusicPhase(i);
                    say(W / 2, 140, phaseName(i) + '!', '#ffe14d', 38);
                    sound('phase');
                }
                updateHud();
                break;
            case 'pollen':
                sound('pollen');
                joy = 0.8;
                burst(beeX + e.x, e.y, 10, ['#ffd83d', '#fff6b0', '#ffb000'], 170);
                updateHud();
                break;
            case 'shield':
                sound('shield');
                say(beeX + 30, flight.y - 36, 'Honey bubble!', '#ffc21a', 26);
                updateHud();
                break;
            case 'pop':
                sound('pop');
                shake = 6;
                burst(beeX, flight.y, 26, ['#ffc21a', '#fff1a8', '#ffffff'], 260);
                say(beeX + 30, flight.y - 36, 'Saved!', '#ffffff', 28);
                updateHud();
                break;
            case 'hit':
                sound('hit');
                shake = 10;
                flash = 0.7;
                burst(beeX, flight.y, 20, ['#ffcf24', '#33261f', '#ffffff'], 240);
                saveScore();
                updateHud();
                state = 'over';
                overShownAt = 0;
                pauseBtn.hidden = true;
                break;
            case 'ground':
                sound('thud');
                landed = true;
                squash = -0.3;
                burst(beeX, flight.y + 10, 10, ['#8ed077', '#b0764a'], 140);
                clearTimeout(overTimer);
                overTimer = setTimeout(showResult, 420);
                break;
            default:
                break;
        }
    }

    /* ── Simulation ─────────────────────────────────────────────────── */
    function update(dt) {
        time += dt;
        const still = noMotion();

        if (state === 'playing' || state === 'over') {
            acc += dt;
            while (acc >= DT) {
                acc -= DT;
                if (flight.phase === 'flying') scroll += flight.speed * DT;
                flight.step(DT);
                const events = flight.drain();
                for (const e of events) handle(e);
            }
        }

        flapKick = Math.max(0, flapKick - dt * 4);
        joy = Math.max(0, joy - dt);
        // springs, stepped finely enough to stay calm on a slow frame
        for (let i = 0; i < 3; i++) {
            const h = dt / 3;
            squashV += (-300 * squash - 13 * squashV) * h;
            squash += squashV * h;
            const pull = state === 'ready' ? Math.sin(time * 3 - 1) * 0.3 : Math.max(-1, Math.min(1, -flight.vy / 450));
            dragV += (90 * (pull - drag) - 9 * dragV) * h;
            drag += dragV * h;
        }
        wing += dt * (flight.phase === 'flying' ? 38 + flapKick * 30 : 4);
        shake = Math.max(0, shake - dt * 30);
        flash = Math.max(0, flash - dt * 2.6);
        scorePop = Math.max(0, scorePop - dt * 4);
        const target = Math.floor(flight.score / 10);
        phase += (target - phase) * Math.min(1, dt * 1.6);
        if (Math.abs(target - phase) < 0.002) phase = target;

        for (const p of particles) {
            p.age += dt;
            p.vy += p.g * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
        }
        particles = particles.filter(p => p.age < p.life);
        for (const t of texts) {
            t.age += dt;
            if (!still) t.y -= 30 * dt;
        }
        texts = texts.filter(t => t.age < t.life);

        trailClock += dt;
        if (state === 'playing' && !still && trailClock > 0.055) {
            trailClock = 0;
            particles.push({
                x: beeX - 26, y: flight.y + 2, vx: -flight.speed, vy: 0, life: 0.45, age: 0,
                size: 2.2, colour: 'rgba(255,255,255,0.75)', g: 0
            });
        }
    }

    /* ── Drawing ────────────────────────────────────────────────────── */
    function outlined(text, x, y, size, fill) {
        ctx.font = size + 'px Bangers, Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(4, size * 0.16);
        ctx.strokeStyle = INK;
        ctx.strokeText(text, x, y);
        ctx.fillStyle = fill;
        ctx.fillText(text, x, y);
    }

    function render() {
        const still = noMotion();
        const env = environment(phase);
        ctx.setTransform(scale, 0, 0, scale, 0, oy * scale);
        if (shake > 0 && !still) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

        drawSky(ctx, W, env, scroll, time, still);
        drawHills(ctx, W, env, scroll, time, still);

        for (const g of flight.gates) {
            const x = beeX + g.x;
            if (x < -60 || x > W + 60) continue;
            drawGate(ctx, x, centreAt(g, flight.t), g.gap, g, env, still ? 0 : time,
                g.nodAt === undefined || still ? undefined : time - g.nodAt);
        }
        for (const g of flight.gates) {
            const p = flight.pollenPos(g);
            if (!p) continue;
            const x = beeX + p.x;
            if (x > -30 && x < W + 30) drawPollen(ctx, x, p.y, time, still);
        }

        drawGround(ctx, W, env, scroll);

        for (const p of particles) {
            ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
            ctx.fillStyle = p.colour;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        const waiting = state === 'ready';
        const by = waiting && !still ? flight.y + Math.sin(time * 3) * 8 : flight.y;
        const dazed = flight.phase !== 'flying';
        let tilt = waiting ? 0 : Math.max(-0.35, Math.min(0.85, flight.vy / 800));
        if (flight.phase === 'done') tilt = 1.3;
        // Blink while the popped bubble's grace period runs.
        const blink = flight.grace > 0 && Math.floor(flight.grace * 12) % 2 === 0;
        ctx.globalAlpha = blink ? 0.45 : 1;
        const face = expression(by);
        // flying home on the ready screen it looks about and now and then loops the loop
        let bx = beeX;
        if (waiting && !still) {
            const u = (time % 7) - 5.6;
            if (u > 0 && u < 0.9) {
                const a = (u / 0.9) * Math.PI * 2;
                tilt = -a;
                bx += Math.sin(a) * 30;
                face.mood = 'happy';
            }
        }
        const loop = bx - beeX;
        drawBee(ctx, bx, by - (loop ? (1 - Math.cos(tilt)) * 22 : 0), {
            tilt, wing, dazed, time, still,
            squash: still ? 0 : Math.max(-0.3, Math.min(0.28, squash)),
            drag: still ? 0 : Math.max(-1.2, Math.min(1.2, drag)),
            kick: still || flight.phase === 'flying' ? 0 : (landed ? 0.5 + 0.5 * Math.sin(time * 5) : 1),
            look: face.look, mood: face.mood, blink: face.blink
        });
        ctx.globalAlpha = 1;
        if (flight.phase === 'done' && !still) drawDizzy(ctx, beeX, by - 28, time);
        if (flight.shield) drawBubble(ctx, beeX, by, time, 1, still);
        else if (flight.grace > 0) drawBubble(ctx, beeX, by, time, flight.grace / 2.4, still);

        for (const t of texts) {
            ctx.globalAlpha = Math.max(0, Math.min(1, (t.life - t.age) * 3));
            outlined(t.text, Math.max(70, Math.min(W - 70, t.x)), t.y, t.size, t.colour);
        }
        ctx.globalAlpha = 1;

        if (state === 'playing' || state === 'paused') {
            outlined(String(flight.score), W / 2, 62, 58 + (still ? 0 : scorePop * 14), '#ffffff');
        }
        if (flash > 0 && !still) {
            ctx.fillStyle = 'rgba(255,255,255,' + flash + ')';
            ctx.fillRect(-20, -oy - 20, W + 40, tall + 40);
        }
    }

    /* What the bee is feeling, and where it is looking. */
    function expression(by) {
        const out = { mood: '', blink: time % 3.4 < 0.12, look: { x: 0, y: 0 } };
        if (flight.phase !== 'flying') return out;
        if (state === 'ready') {
            out.look.x = Math.sin(time * 0.9);
            out.look.y = Math.sin(time * 1.7) * 0.5;
            return out;
        }
        // worried when about to clip a flower, otherwise eyes on the nearest pollen
        let pollen = null;
        for (const g of flight.gates) {
            const c = centreAt(g, flight.t);
            if (Math.abs(g.x) < 62) {
                const room = Math.min(flight.y - (c - g.gap / 2), c + g.gap / 2 - flight.y);
                if (room < 30) out.mood = 'worried';
            }
            const p = flight.pollenPos(g);
            if (p && p.x > 0 && p.x < 240 && (!pollen || p.x < pollen.x)) pollen = p;
        }
        if (flight.y > 500) out.mood = 'worried';
        if (pollen) {
            const dx = pollen.x, dy = pollen.y - by, d = Math.hypot(dx, dy) || 1;
            out.look.x = dx / d;
            out.look.y = dy / d;
        } else {
            out.look.y = Math.max(-1, Math.min(1, flight.vy / 450));
        }
        if (!out.mood && joy > 0) out.mood = 'happy';
        return out;
    }

    /* ── Loop: sleeps while nothing on the board can change ─────────── */
    function busy() {
        if (state === 'ready' || state === 'playing') return true;
        if (state === 'paused') return false;
        // a dazed bee keeps its stars going for a few seconds, then the board can rest
        const stars = !noMotion() && overShownAt && performance.now() - overShownAt < 4000;
        return flight.phase !== 'done' || stars || particles.length > 0 || texts.length > 0 || shake > 0 || flash > 0;
    }

    function frame(now) {
        raf = 0;
        const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
        last = now;
        update(dt);
        render();
        if (busy()) raf = requestAnimationFrame(frame);
        else last = 0;
    }

    function wake() {
        if (!raf) raf = requestAnimationFrame(frame);
    }

    /* ── Input ──────────────────────────────────────────────────────── */
    // SPACE must keep flapping even after a settings or menu button was clicked.
    function dropFocus() {
        const el = document.activeElement;
        if (el && el !== document.body && el !== canvas && el.blur) el.blur();
    }
    wrapper.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target.closest('button')) return;
        e.preventDefault();
        dropFocus();
        action();
    });
    wrapper.addEventListener('contextmenu', e => e.preventDefault());

    document.addEventListener('keydown', e => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const target = e.target instanceof Element ? e.target : null;
        if (e.code === 'KeyP' || e.key === 'Escape') {
            if (state === 'playing') pause();
            else if (state === 'paused') resume();
            return;
        }
        const flapKey = e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW' || e.key === 'Enter';
        if (!flapKey) return;
        // Let Enter/Space work normally on buttons, links and the help panel.
        if (target && target.closest('button, a, summary, input, select, textarea')) return;
        e.preventDefault();
        if (!e.repeat) action();
    });

    overlayBtn.addEventListener('click', e => {
        e.stopPropagation();
        overlayBtn.blur();
        if (state === 'over') toReady();
    });

    pauseBtn.addEventListener('click', e => {
        e.stopPropagation();
        pauseBtn.blur();
        pause();
    });

    // Opening the settings or the help mid-flight must not cost the flight.
    document.addEventListener('click', e => {
        if (e.target instanceof Element && e.target.closest('#bee-settings-btn, .how-to-play summary')) pause();
    }, true);
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
    window.addEventListener('blur', pause);

    if (TOUCH) document.body.classList.add('has-touch');
    if (window.ResizeObserver) new ResizeObserver(resize).observe(wrapper);
    else window.addEventListener('resize', resize);
    // the score row or buttons changing size moves the meadow too
    if (window.hubStage) window.hubStage.onResize(resize);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(render);

    resize();
    toReady();

    // Hook for automated browser tests.
    window.__bee = {
        get state() { return state; },
        get flight() { return flight; },
        get view() { return { W, beeX, oy, ceiling, tall }; },
        action,
        pause,
        /** Jump to a later time of day (used for screenshots). */
        setScore(n) { flight.score = n; phase = Math.floor(n / 10); updateHud(); render(); }
    };
})();
