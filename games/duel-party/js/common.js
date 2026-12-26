// Shared helpers for Duel Party: palette, the two mascots, particles and small maths.

import { blinking } from './anim.js';

export const INK = 0x111111;
export const WHITE = 0xffffff;
export const FONT = "Bangers, 'Arial Black', Impact, 'Inter', sans-serif";

// The arena is a W x H field; the canvas covers the whole window around it, from (left, top) to
// (right, bottom), so backgrounds are drawn out to those edges. scale is CSS pixels per unit.
export const view = {
    W: 960, H: 540, RES: 1, shakeScale: 1, touch: false, finePointer: true,
    left: 0, top: 0, right: 960, bottom: 540, scale: 1
};

// Fits the field into the window. With pickWidth the field also takes the window's shape
// (between 16:9 and very wide); only do that between rounds, as minis place things by W.
export function fitView(pickWidth) {
    const vw = Math.max(1, document.documentElement.clientWidth);
    const vh = Math.max(1, window.innerHeight);
    if (pickWidth) view.W = clamp(Math.round((view.H * vw) / vh / 4) * 4, 960, 1300);
    view.scale = Math.min(vw / view.W, vh / view.H);
    const w = Math.round(vw / view.scale);
    const h = Math.round(vh / view.scale);
    view.left = Math.round((view.W - w) / 2);
    view.top = Math.round((view.H - h) / 2);
    view.right = view.left + w;
    view.bottom = view.top + h;
}

export const PLAYERS = [
    null,
    { id: 1, name: 'P1', main: 0x3b82f6, light: 0xbfdbfe, dark: 0x1d4ed8, css: '#3b82f6', cssDark: '#1d4ed8' },
    { id: 2, name: 'P2', main: 0xf97316, light: 0xfed7aa, dark: 0xc2410c, css: '#f97316', cssDark: '#c2410c' }
];

export function rand(lo, hi) { return lo + Math.random() * (hi - lo); }
export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export function mixColor(a, b, t) {
    const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
    const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    return (Math.round(lerp(ar, br, t)) << 16) | (Math.round(lerp(ag, bg, t)) << 8) | Math.round(lerp(ab, bb, t));
}

export function playSound(name, arg) {
    if (window.duelSound && window.duelSound.play) window.duelSound.play(name, arg);
}

export function motionOff() {
    if (window._duelNoMotion !== undefined) return !!window._duelNoMotion;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Vertical colour bands (cheap gradient) on a Graphics object.
export function skyBands(g, x, y, w, h, top, bottom, bands) {
    const n = bands || 14;
    const bh = h / n;
    for (let i = 0; i < n; i++) {
        g.fillStyle(mixColor(top, bottom, i / (n - 1)), 1);
        g.fillRect(x, y + i * bh, w, bh + 1);
    }
}

// A gradient sky over the whole window: the bands run from y0 to y1 and the end colours carry
// on to the top and bottom of the screen.
export function fullSky(g, y0, y1, top, bottom, bands) {
    const w = view.right - view.left;
    g.fillStyle(top, 1);
    g.fillRect(view.left, view.top, w, y0 - view.top + 1);
    skyBands(g, view.left, y0, w, y1 - y0, top, bottom, bands);
    g.fillStyle(bottom, 1);
    g.fillRect(view.left, y1, w, view.bottom - y1);
}

// Rectangle clipped to the horizontal range [x0, x1].
export function rectClip(g, x, y, w, h, x0, x1) {
    const l = Math.max(x, x0);
    const r = Math.min(x + w, x1);
    if (r <= l) return;
    g.fillRect(l, y, r - l, h);
}

/*
 * Draws one of the two blob mascots, centred on (x, y) with body radius r.
 * o: face ('happy','sad','shout','smirk','cheer','shock','determined','dizzy','blink','joy'),
 *    lookX/lookY (-1..1), sx/sy (squash), grounded (squash about the feet), rot (radians),
 *    feet (false hides them), step ([[dx,dy],[dx,dy]] foot offsets in radii),
 *    hands ([[x,y],[x,y]] in radii, see anim.js), stretch ({a, k}: squash along angle a),
 *    t + blink seed (idle blinking), sweat, tears, hat ('cowboy'), crown, alpha
 */
export function drawMascot(g, x, y, r, p, o) {
    o = o || {};
    let face = o.face || 'happy';
    if (o.t !== undefined && (face === 'happy' || face === 'determined' || face === 'smirk' || face === 'sad')
        && blinking(o.t, p.id)) face = 'blink';
    const mouth = face === 'blink' ? (o.face || 'happy') : face;
    const sx = o.sx === undefined ? 1 : o.sx;
    const sy = o.sy === undefined ? 1 : o.sy;
    const lookX = o.lookX || 0;
    const lookY = o.lookY || 0;
    const alpha = o.alpha === undefined ? 1 : o.alpha;

    g.save();
    g.translateCanvas(x, y);
    g.rotateCanvas(o.rot || 0);
    if (o.stretch && o.stretch.k) {
        const { a, k } = o.stretch;
        g.rotateCanvas(a);
        g.scaleCanvas(1 + k, 1 - k * 0.7);
        g.rotateCanvas(-a);
    }
    // squashing about the feet keeps a standing mascot on the ground
    if (o.grounded) g.translateCanvas(0, r * 0.95 * (1 - sy));
    g.scaleCanvas(sx, sy);

    if (o.feet !== false) {
        const feet = [-0.42, 0.42];
        for (let i = 0; i < 2; i++) {
            const st = o.step ? o.step[i] : null;
            const fx = feet[i] + (st ? st[0] : 0);
            const fy = 0.92 + (st ? st[1] : 0);
            g.fillStyle(p.dark, alpha);
            g.fillEllipse(fx * r, fy * r, r * 0.62, r * 0.36);
            g.lineStyle(3, INK, alpha);
            g.strokeEllipse(fx * r, fy * r, r * 0.62, r * 0.36);
        }
    }

    // arms go under the body so the shoulders are hidden; the hands go on top at the end
    if (o.hands) drawArms(g, r, p, o.hands, alpha);

    // body
    g.fillStyle(p.main, alpha);
    g.fillEllipse(0, 0, r * 2, r * 1.9);
    g.fillStyle(p.light, 0.5 * alpha);
    g.fillEllipse(0, r * 0.3, r * 1.25, r * 1.0);
    g.fillStyle(WHITE, 0.4 * alpha);
    g.fillEllipse(-r * 0.42, -r * 0.5, r * 0.5, r * 0.26);
    g.lineStyle(4, INK, alpha);
    g.strokeEllipse(0, 0, r * 2, r * 1.9);

    // eyes
    const ey = -r * 0.16;
    const ew = r * 0.5;
    const eh = face === 'shock' ? r * 0.72 : r * 0.6;
    for (const ex of [-0.3, 0.3]) {
        if (face === 'dizzy') {
            g.lineStyle(3, INK, alpha);
            const cx = ex * r, s = r * 0.14;
            g.lineBetween(cx - s, ey - s, cx + s, ey + s);
            g.lineBetween(cx - s, ey + s, cx + s, ey - s);
        } else if (face === 'blink') {
            g.lineStyle(3.5, INK, alpha);
            g.lineBetween(ex * r - r * 0.17, ey, ex * r + r * 0.17, ey);
        } else if (face === 'joy') {
            g.lineStyle(4, INK, alpha);
            g.strokePoints([
                { x: ex * r - r * 0.18, y: ey + r * 0.08 }, { x: ex * r, y: ey - r * 0.12 }, { x: ex * r + r * 0.18, y: ey + r * 0.08 }
            ], false, false);
        } else {
            g.fillStyle(WHITE, alpha);
            g.fillEllipse(ex * r, ey, ew, eh);
            g.lineStyle(3, INK, alpha);
            g.strokeEllipse(ex * r, ey, ew, eh);
            const pr = face === 'shock' ? r * 0.07 : r * 0.12;
            g.fillStyle(INK, alpha);
            g.fillCircle(ex * r + lookX * r * 0.1, ey + lookY * r * 0.12, pr);
        }
    }

    if (face === 'determined') {
        g.lineStyle(4, INK, alpha);
        g.lineBetween(-r * 0.58, ey - r * 0.38, -r * 0.12, ey - r * 0.18);
        g.lineBetween(r * 0.58, ey - r * 0.38, r * 0.12, ey - r * 0.18);
    }

    // mouth
    g.lineStyle(3.5, INK, alpha);
    const my = r * 0.3;
    if (mouth === 'happy' || mouth === 'determined' || mouth === 'blink') {
        g.beginPath();
        g.arc(0, my - r * 0.14, r * 0.24, 0.2 * Math.PI, 0.8 * Math.PI, false);
        g.strokePath();
    } else if (mouth === 'sad' || mouth === 'dizzy') {
        g.beginPath();
        g.arc(0, my + r * 0.22, r * 0.2, 1.2 * Math.PI, 1.8 * Math.PI, false);
        g.strokePath();
    } else if (mouth === 'shout' || mouth === 'shock') {
        g.fillStyle(0x7f1d1d, alpha);
        g.fillEllipse(0, my + r * 0.04, r * 0.34, face === 'shock' ? r * 0.4 : r * 0.3);
        g.strokeEllipse(0, my + r * 0.04, r * 0.34, face === 'shock' ? r * 0.4 : r * 0.3);
    } else if (mouth === 'smirk') {
        g.lineBetween(-r * 0.16, my, r * 0.2, my - r * 0.08);
    } else if (mouth === 'cheer' || mouth === 'joy') {
        g.fillStyle(0x7f1d1d, alpha);
        g.beginPath();
        g.arc(0, my - r * 0.12, r * 0.3, 0, Math.PI, false);
        g.closePath();
        g.fillPath();
        g.beginPath();
        g.arc(0, my - r * 0.12, r * 0.3, 0, Math.PI, false);
        g.closePath();
        g.strokePath();
    }

    if (o.hat === 'cowboy') {
        const hy = -r * 0.82;
        g.fillStyle(0x92400e, alpha);
        g.fillEllipse(0, hy, r * 1.9, r * 0.36);
        g.lineStyle(3.5, INK, alpha);
        g.strokeEllipse(0, hy, r * 1.9, r * 0.36);
        g.fillStyle(0xb45309, alpha);
        g.fillRoundedRect(-r * 0.46, hy - r * 0.62, r * 0.92, r * 0.7, r * 0.2);
        g.strokeRoundedRect(-r * 0.46, hy - r * 0.62, r * 0.92, r * 0.7, r * 0.2);
        g.fillStyle(p.main, alpha);
        g.fillRect(-r * 0.45, hy - r * 0.16, r * 0.9, r * 0.12);
    }
    if (o.crown) {
        const cy = -r * 0.92;
        g.fillStyle(0xfacc15, alpha);
        g.fillPoints([
            { x: -r * 0.5, y: cy }, { x: -r * 0.5, y: cy - r * 0.42 }, { x: -r * 0.25, y: cy - r * 0.2 },
            { x: 0, y: cy - r * 0.52 }, { x: r * 0.25, y: cy - r * 0.2 }, { x: r * 0.5, y: cy - r * 0.42 }, { x: r * 0.5, y: cy }
        ], true, true);
        g.lineStyle(3, INK, alpha);
        g.strokePoints([
            { x: -r * 0.5, y: cy }, { x: -r * 0.5, y: cy - r * 0.42 }, { x: -r * 0.25, y: cy - r * 0.2 },
            { x: 0, y: cy - r * 0.52 }, { x: r * 0.25, y: cy - r * 0.2 }, { x: r * 0.5, y: cy - r * 0.42 }, { x: r * 0.5, y: cy }
        ], true, true);
    }
    if (o.hands) {
        for (const h of o.hands) {
            g.fillStyle(p.light, alpha);
            g.fillCircle(h[0] * r, h[1] * r, r * 0.2);
            g.lineStyle(3, INK, alpha);
            g.strokeCircle(h[0] * r, h[1] * r, r * 0.2);
        }
    }
    const clock = o.t || 0;
    if (o.sweat) {
        for (let i = 0; i < 2; i++) {
            const u = (clock * 1.3 + i * 0.5) % 1;
            drop(g, (i ? 0.92 : -0.92) * r * (1 + u * 0.25), (-0.62 + u * 0.55) * r, r * 0.11, alpha * (1 - u * u));
        }
    }
    if (o.tears) {
        for (let i = 0; i < 4; i++) {
            const u = (clock * 1.5 + i * 0.25) % 1;
            const side = i % 2 ? 1 : -1;
            drop(g, side * r * (0.42 + u * 0.55), r * (0.02 - Math.sin(u * Math.PI) * 0.34 + u * u * 0.8), r * 0.09, alpha * (1 - u * 0.6));
        }
    }
    g.restore();
}

function drop(g, x, y, s, alpha) {
    g.fillStyle(0x7dd3fc, alpha);
    g.fillCircle(x, y, s);
    g.fillTriangle(x - s * 0.9, y - s * 0.3, x + s * 0.9, y - s * 0.3, x, y - s * 2.2);
}

function drawArms(g, r, p, hands, alpha) {
    for (let i = 0; i < 2; i++) {
        const dir = i ? 1 : -1;
        const x0 = dir * r * 0.72, y0 = r * 0.08;
        const x1 = hands[i][0] * r, y1 = hands[i][1] * r;
        // bend the elbow outwards and a little down
        const mx = (x0 + x1) / 2 + dir * r * 0.24, my = (y0 + y1) / 2 + r * 0.16;
        const pts = [];
        for (let j = 0; j <= 8; j++) {
            const u = j / 8, v = 1 - u;
            pts.push({ x: v * v * x0 + 2 * v * u * mx + u * u * x1, y: v * v * y0 + 2 * v * u * my + u * u * y1 });
        }
        g.lineStyle(Math.max(6, r * 0.24) + 5, INK, alpha);
        g.strokePoints(pts, false, false);
        g.lineStyle(Math.max(6, r * 0.24), p.dark, alpha);
        g.strokePoints(pts, false, false);
    }
}

/* Particle bursts: confetti, sparks, drops and rings. Drawn into any Graphics each frame. */
export class Fx {
    constructor() { this.items = []; }

    clear() { this.items.length = 0; }

    confetti(x, y, n, colors, spread) {
        if (motionOff()) n = Math.ceil(n / 3);
        for (let i = 0; i < n; i++) {
            const a = -Math.PI / 2 + rand(-1, 1) * (spread || 1.2);
            const sp = rand(220, 620);
            this.items.push({
                kind: 'conf', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 900,
                rot: rand(0, 6), vr: rand(-9, 9), w: rand(6, 12), h: rand(4, 8),
                life: rand(0.9, 1.7), age: 0, c: colors[i % colors.length]
            });
        }
    }

    sparks(x, y, n, color, speed) {
        if (motionOff()) n = Math.ceil(n / 2);
        for (let i = 0; i < n; i++) {
            const a = rand(0, Math.PI * 2);
            const sp = rand(0.3, 1) * (speed || 300);
            this.items.push({
                kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0,
                r: rand(2.5, 5), life: rand(0.25, 0.5), age: 0, c: color
            });
        }
    }

    drops(x, y, n, color, vx0, vy0) {
        if (motionOff()) n = Math.ceil(n / 2);
        for (let i = 0; i < n; i++) {
            this.items.push({
                kind: 'drop', x, y, vx: (vx0 || 0) + rand(-120, 120), vy: (vy0 || 0) + rand(-200, 60), g: 700,
                r: rand(2.5, 5), life: rand(0.4, 0.8), age: 0, c: color
            });
        }
    }

    ring(x, y, color, r0, r1, life) {
        this.items.push({ kind: 'ring', x, y, r0: r0 || 6, r1: r1 || 46, life: life || 0.4, age: 0, c: color, vx: 0, vy: 0, g: 0 });
    }

    update(dt) {
        for (let i = this.items.length - 1; i >= 0; i--) {
            const p = this.items[i];
            p.age += dt;
            if (p.age >= p.life) { this.items.splice(i, 1); continue; }
            p.vy += p.g * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.kind === 'conf') p.rot += p.vr * dt;
        }
    }

    draw(g) {
        for (const p of this.items) {
            const k = 1 - p.age / p.life;
            if (p.kind === 'conf') {
                g.save();
                g.translateCanvas(p.x, p.y);
                g.rotateCanvas(p.rot);
                g.fillStyle(p.c, Math.min(1, k * 2));
                g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
                g.restore();
            } else if (p.kind === 'ring') {
                g.lineStyle(4 * k + 1, p.c, k);
                g.strokeCircle(p.x, p.y, lerp(p.r0, p.r1, 1 - k));
            } else {
                g.fillStyle(p.c, Math.min(1, k * 1.6));
                g.fillCircle(p.x, p.y, p.r * (p.kind === 'spark' ? k + 0.3 : 1));
            }
        }
    }
}
