// Shared helpers for Duel Party: palette, the two mascots, particles and small maths.

export const INK = 0x111111;
export const WHITE = 0xffffff;
export const FONT = "Bangers, 'Arial Black', Impact, 'Inter', sans-serif";

// Logical board size. W is wider on phones so the board fills the whole screen (set in game.js).
export const view = { W: 960, H: 540, RES: 1, shakeScale: 1, phone: false, touch: false, finePointer: true };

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

// Rectangle clipped to the horizontal range [x0, x1].
export function rectClip(g, x, y, w, h, x0, x1) {
    const l = Math.max(x, x0);
    const r = Math.min(x + w, x1);
    if (r <= l) return;
    g.fillRect(l, y, r - l, h);
}

/*
 * Draws one of the two blob mascots, centred on (x, y) with body radius r.
 * o: face ('happy','sad','shout','smirk','cheer','shock','determined','dizzy','blink'),
 *    lookX/lookY (-1..1), sx/sy (squash), rot (radians), feet, hat ('cowboy'), crown, alpha
 */
export function drawMascot(g, x, y, r, p, o) {
    o = o || {};
    const face = o.face || 'happy';
    const sx = o.sx === undefined ? 1 : o.sx;
    const sy = o.sy === undefined ? 1 : o.sy;
    const lookX = o.lookX || 0;
    const lookY = o.lookY || 0;
    const alpha = o.alpha === undefined ? 1 : o.alpha;

    g.save();
    g.translateCanvas(x, y);
    g.rotateCanvas(o.rot || 0);
    g.scaleCanvas(sx, sy);

    if (o.feet !== false) {
        for (const fx of [-0.42, 0.42]) {
            g.fillStyle(p.dark, alpha);
            g.fillEllipse(fx * r, r * 0.92, r * 0.62, r * 0.36);
            g.lineStyle(3, INK, alpha);
            g.strokeEllipse(fx * r, r * 0.92, r * 0.62, r * 0.36);
        }
    }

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
    if (face === 'happy' || face === 'determined' || face === 'blink') {
        g.beginPath();
        g.arc(0, my - r * 0.14, r * 0.24, 0.2 * Math.PI, 0.8 * Math.PI, false);
        g.strokePath();
    } else if (face === 'sad' || face === 'dizzy') {
        g.beginPath();
        g.arc(0, my + r * 0.22, r * 0.2, 1.2 * Math.PI, 1.8 * Math.PI, false);
        g.strokePath();
    } else if (face === 'shout' || face === 'shock') {
        g.fillStyle(0x7f1d1d, alpha);
        g.fillEllipse(0, my + r * 0.04, r * 0.34, face === 'shock' ? r * 0.4 : r * 0.3);
        g.strokeEllipse(0, my + r * 0.04, r * 0.34, face === 'shock' ? r * 0.4 : r * 0.3);
    } else if (face === 'smirk') {
        g.lineBetween(-r * 0.16, my, r * 0.2, my - r * 0.08);
    } else if (face === 'cheer') {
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
    g.restore();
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
