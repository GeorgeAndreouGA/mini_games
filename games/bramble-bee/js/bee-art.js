// Every picture in Bramble Bee is drawn here with Canvas 2D: no image files.
import { H, GROUND, STEM_W, BLOOM_W, BLOOM_H, POLLEN_R } from './bee-sim.js';

const INK = '#1d1a2f';
const TAU = Math.PI * 2;

// The top and bottom of the screen in world units: beyond 0 and H when the
// window is taller than the meadow.
let TOP = 0;
let BOTTOM = H;
export function setView(top, bottom) {
    TOP = top;
    BOTTOM = bottom;
}

/* ── Time of day ──────────────────────────────────────────────────────────
   The sky moves on every ten gates: morning, noon, sunset, night, repeat. */
const PHASES = [
    { name: 'Morning', top: '#8fd0ff', bottom: '#ffe8c2', far: '#c4e5a6', mid: '#9bd67f', grass: '#6cc455', soil: '#b0764a', stem: '#48b04f', stemDark: '#2f8a3c', cloud: '#ffffff', stars: 0 },
    { name: 'Noon', top: '#55b4ff', bottom: '#d3f1ff', far: '#b0dd8e', mid: '#7fca66', grass: '#58b846', soil: '#a46a3e', stem: '#3fa646', stemDark: '#277c34', cloud: '#ffffff', stars: 0 },
    { name: 'Sunset', top: '#7868c9', bottom: '#ffb27c', far: '#c58bab', mid: '#8f7596', grass: '#7a9c56', soil: '#8a5540', stem: '#4c9655', stemDark: '#2f6e40', cloud: '#ffd9c2', stars: 0.1 },
    { name: 'Night', top: '#0b1238', bottom: '#3b4680', far: '#31516f', mid: '#27485a', grass: '#2f6e4a', soil: '#53393a', stem: '#35875a', stemDark: '#215e44', cloud: '#6e7bb4', stars: 1 }
];

export const phaseName = i => PHASES[((i % 4) + 4) % 4].name;

const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => {
    const x = hex(a), y = hex(b);
    return 'rgb(' + x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',') + ')';
};

/** Blend of two phases for a fractional phase value such as 2.4. */
export function environment(p) {
    const i = Math.floor(p), t = p - i;
    const a = PHASES[((i % 4) + 4) % 4], b = PHASES[(((i + 1) % 4) + 4) % 4];
    const env = {};
    for (const k of Object.keys(a)) {
        if (k === 'name') continue;
        env[k] = typeof a[k] === 'number' ? a[k] + (b[k] - a[k]) * t : mix(a[k], b[k], t);
    }
    env.night = env.stars;
    return env;
}

/* Fixed scatter so scenery stays put between frames and games. */
function scatter(n, seed) {
    let a = seed;
    const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
    return Array.from({ length: n }, () => ({ a: rnd(), b: rnd(), c: rnd() }));
}
const STARS = scatter(70, 11);
const CLOUDS = scatter(7, 23);
const FIREFLIES = scatter(14, 41);
const TUFTS = scatter(30, 57);

const wrap = (v, span) => ((v % span) + span) % span;

function ellipse(ctx, x, y, rx, ry, rot = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
}

/* ── Sky, hills, ground ──────────────────────────────────────────────── */
export function drawSky(ctx, W, env, scroll, time, still) {
    const sky = ctx.createLinearGradient(0, TOP, 0, GROUND);
    sky.addColorStop(0, env.top);
    sky.addColorStop(1, env.bottom);
    ctx.fillStyle = sky;
    ctx.fillRect(-20, TOP - 20, W + 40, BOTTOM - TOP + 40);

    if (env.stars > 0.02) {
        ctx.fillStyle = '#ffffff';
        for (const s of STARS) {
            const tw = still ? 0.8 : 0.55 + 0.45 * Math.sin(time * 2 + s.c * TAU);
            ctx.globalAlpha = env.stars * tw;
            ellipse(ctx, wrap(s.a * 1400 - scroll * 0.02, W + 20) - 10, TOP + s.b * (360 - TOP) + 8, 1 + s.c * 1.4, 1 + s.c * 1.4);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    // Sun by day, moon by night, riding the same corner of the sky.
    const sx = W * 0.78, sy = 110 + TOP / 2;
    if (env.night < 0.99) {
        ctx.globalAlpha = 1 - env.night;
        ctx.fillStyle = 'rgba(255,238,150,0.35)';
        ellipse(ctx, sx, sy, 52, 52); ctx.fill();
        ctx.fillStyle = '#ffe36b';
        ellipse(ctx, sx, sy, 30, 30); ctx.fill();
        ctx.globalAlpha = 1;
    }
    if (env.night > 0.05) {
        ctx.globalAlpha = env.night;
        ctx.fillStyle = 'rgba(220,230,255,0.18)';
        ellipse(ctx, sx, sy, 48, 48); ctx.fill();
        ctx.fillStyle = '#f4f1d8';
        ellipse(ctx, sx, sy, 27, 27); ctx.fill();
        ctx.fillStyle = 'rgba(150,150,130,0.35)';
        ellipse(ctx, sx - 8, sy - 6, 6, 6); ctx.fill();
        ellipse(ctx, sx + 9, sy + 8, 4, 4); ctx.fill();
        ellipse(ctx, sx + 6, sy - 11, 3, 3); ctx.fill();
        ctx.globalAlpha = 1;
    }

    ctx.fillStyle = env.cloud;
    ctx.globalAlpha = 0.8;
    for (const c of CLOUDS) {
        const span = W + 220;
        const x = wrap(c.a * 1500 - scroll * 0.12 - (still ? 0 : time * 6 * (0.5 + c.c)), span) - 110;
        const y = TOP + 50 + c.b * (200 - TOP);
        const s = 0.6 + c.c * 0.6;
        ctx.beginPath();
        ctx.ellipse(x, y, 46 * s, 17 * s, 0, 0, TAU);
        ctx.ellipse(x - 26 * s, y + 5 * s, 26 * s, 13 * s, 0, 0, TAU);
        ctx.ellipse(x + 22 * s, y - 8 * s, 28 * s, 18 * s, 0, 0, TAU);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
}

function ridge(ctx, W, offset, base, amp, len, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, GROUND);
    for (let x = 0; x <= W + 8; x += 8) {
        const u = (x + offset) / len;
        ctx.lineTo(x, base - amp * (0.6 * Math.sin(u) + 0.4 * Math.sin(u * 2.3 + 1.7)));
    }
    ctx.lineTo(W + 8, GROUND);
    ctx.closePath();
    ctx.fill();
}

export function drawHills(ctx, W, env, scroll, time, still) {
    ridge(ctx, W, scroll * 0.18, GROUND - 110, 46, 92, env.far);
    ridge(ctx, W, scroll * 0.4 + 300, GROUND - 46, 28, 57, env.mid);
    if (env.night > 0.05) {
        for (const f of FIREFLIES) {
            const x = wrap(f.a * 1300 - scroll * 0.55, W + 40) - 20 + (still ? 0 : Math.sin(time * 1.3 + f.c * 9) * 12);
            const y = GROUND - 30 - f.b * 190 + (still ? 0 : Math.cos(time * 1.7 + f.c * 7) * 9);
            const glow = env.night * (still ? 0.8 : 0.5 + 0.5 * Math.sin(time * 3 + f.c * TAU));
            ctx.globalAlpha = Math.max(0, glow) * 0.35;
            ctx.fillStyle = '#e9ff7a';
            ellipse(ctx, x, y, 8, 8); ctx.fill();
            ctx.globalAlpha = Math.max(0, glow);
            ellipse(ctx, x, y, 2.4, 2.4); ctx.fill();
        }
        ctx.globalAlpha = 1;
    }
}

export function drawGround(ctx, W, env, scroll) {
    ctx.fillStyle = env.soil;
    ctx.fillRect(-20, GROUND + 18, W + 40, BOTTOM - GROUND + 2);
    // Grass lip with scalloped edge.
    ctx.fillStyle = env.grass;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    const step = 24, off = wrap(scroll, step);
    ctx.moveTo(-step, GROUND + 4);
    for (let x = -off - step; x < W + step; x += step) ctx.quadraticCurveTo(x + step / 2, GROUND - 8, x + step, GROUND + 4);
    ctx.lineTo(W + step, GROUND + 26);
    ctx.lineTo(-step, GROUND + 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Little flowers and soil pebbles scrolling with the meadow.
    const span = W + 80;
    TUFTS.forEach((t, i) => {
        const x = wrap(t.a * 1600 - scroll, span) - 40;
        if (i % 3 === 0) {
            const y = GROUND + 10 + t.b * 6;
            ctx.fillStyle = ['#ffffff', '#ff8fb3', '#ffe14d'][i % 9 / 3 | 0];
            for (let k = 0; k < 5; k++) {
                ellipse(ctx, x + Math.cos(k / 5 * TAU) * 4, y + Math.sin(k / 5 * TAU) * 4, 2.6, 2.6);
                ctx.fill();
            }
            ctx.fillStyle = '#ffb000';
            ellipse(ctx, x, y, 2, 2); ctx.fill();
        } else {
            ctx.fillStyle = 'rgba(0,0,0,0.18)';
            // more rows of pebbles when the soil runs deep
            for (let y = GROUND + 34 + t.b * 28; y < Math.max(H, BOTTOM); y += 62) {
                ellipse(ctx, x + (y - GROUND) % 37, y, 3 + t.c * 5, 2 + t.c * 3);
                ctx.fill();
            }
        }
    });
}

/* ── Flower gates ────────────────────────────────────────────────────── */
const PETALS = [
    { main: '#ff7fae', light: '#ffc2d8', heart: '#ffd93d' },
    { main: '#ffa03d', light: '#ffd08a', heart: '#8a4a1e' },
    { main: '#ab8bff', light: '#d8c8ff', heart: '#ffe566' },
    { main: '#ff6a62', light: '#ffb0a8', heart: '#ffe14d' },
    { main: '#fff4df', light: '#ffffff', heart: '#ffbe0b' }
];

function leaf(ctx, x, y, dir, env, sway) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.rotate(-0.35 + (sway || 0));
    ctx.fillStyle = env.stem;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(9, -12, 24, -4);
    ctx.quadraticCurveTo(13, 9, 0, 0);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(2, -1);
    ctx.lineTo(17, -4);
    ctx.stroke();
    ctx.restore();
}

/* A thorny stem from y0 to y1 (y0 < y1). */
function stem(ctx, x, y0, y1, seed, env, breeze) {
    const h = y1 - y0;
    if (h <= 0) return;
    const half = STEM_W / 2 - 4;
    for (let y = y0 + 22 + (seed % 17), i = 0; y < y1 - 12; y += 46, i++) {
        const dir = (i + seed) % 2 ? 1 : -1;
        leaf(ctx, x + dir * half, y, dir, env, Math.sin(breeze * 2.3 + seed + i * 1.7) * 0.13);
        ctx.fillStyle = env.stemDark;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - dir * half, y + 14);
        ctx.lineTo(x - dir * (half + 9), y + 22);
        ctx.lineTo(x - dir * half, y + 26);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }
    ctx.fillStyle = env.stem;
    ctx.fillRect(x - half, y0, half * 2, h);
    ctx.fillStyle = env.stemDark;
    ctx.fillRect(x + half - 10, y0, 10, h);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x - half + 5, y0, 5, h);
    // Twisting vine lines.
    ctx.strokeStyle = env.stemDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let y = y0 - (seed % 30); y < y1; y += 30) {
        ctx.moveTo(x - half, Math.max(y0, y));
        ctx.quadraticCurveTo(x, y + 8, x + half, Math.min(y1, y + 20));
    }
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - half, y0);
    ctx.lineTo(x - half, y1);
    ctx.moveTo(x + half, y0);
    ctx.lineTo(x + half, y1);
    ctx.stroke();
}

/* A flower head whose lip is at y = 0 and which grows towards +y. */
function bloom(ctx, pal, env, sway) {
    const w = BLOOM_W / 2, h = BLOOM_H;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.fillStyle = pal.main;
    ctx.beginPath();
    ctx.moveTo(-w, 10);
    for (let i = 0; i < 5; i++) {
        const a = -w + i * (w * 2 / 5), b = a + w * 2 / 5;
        ctx.quadraticCurveTo((a + b) / 2, -8, b, 10);
    }
    ctx.quadraticCurveTo(w + 1, h - 4, 14, h);
    ctx.lineTo(-14, h);
    ctx.quadraticCurveTo(-w - 1, h - 4, -w, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Inner petals.
    ctx.fillStyle = pal.light;
    for (let i = 0; i < 4; i++) {
        const x = -w + 16 + i * 16;
        ellipse(ctx, x, 13, 5.5, 10, (i - 1.5) * (0.16 + sway * 0.5));
        ctx.fill();
    }
    ctx.fillStyle = pal.heart;
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
        ellipse(ctx, (i - 1) * 11 + sway * 9, 6, 4.2, 4.2);
        ctx.fill();
        ctx.stroke();
    }
    // Green cup where the stem joins.
    ctx.fillStyle = env.stemDark;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-22, h - 8);
    ctx.lineTo(-11, h - 2);
    ctx.lineTo(0, h - 9);
    ctx.lineTo(11, h - 2);
    ctx.lineTo(22, h - 8);
    ctx.quadraticCurveTo(14, h + 8, 0, h + 8);
    ctx.quadraticCurveTo(-14, h + 8, -22, h - 8);
    ctx.fill();
    ctx.stroke();
}

/* breeze: seconds for the swaying leaves; nod: seconds since the bee cleared this gate. */
export function drawGate(ctx, x, centre, gap, gate, env, breeze, nod) {
    const top = centre - gap / 2;
    const bottom = centre + gap / 2;
    stem(ctx, x, TOP - 6, top - BLOOM_H + 4, gate.seed, env, breeze || 0);
    stem(ctx, x, bottom + BLOOM_H - 4, GROUND + 6, gate.seed + 7, env, breeze || 0);
    const pal = PETALS[gate.petals];
    // A happy little bounce. The flower only ever shrinks away from the gap, so what
    // the bee can bump into stays exactly where it looks.
    const bounce = nod !== undefined && nod < 0.9 ? Math.abs(Math.sin(nod * 14)) * (1 - nod / 0.9) : 0;
    const sway = (breeze ? Math.sin(breeze * 1.6 + gate.seed) * 0.12 : 0) + bounce * 0.3;
    for (const [edge, flip] of [[bottom, 1], [top, -1]]) {
        ctx.save();
        ctx.translate(x, edge + flip * BLOOM_H);
        ctx.scale(1 + bounce * 0.14, flip * (1 - bounce * 0.16));
        ctx.translate(0, -BLOOM_H);
        bloom(ctx, pal, env, sway);
        ctx.restore();
    }
}

/* ── Pollen ──────────────────────────────────────────────────────────── */
export function drawPollen(ctx, x, y, time, still) {
    const bob = still ? 0 : Math.sin(time * 4 + x * 0.03) * 2.5;
    const cy = y + bob;
    ctx.fillStyle = 'rgba(255,226,70,0.35)';
    ellipse(ctx, x, cy, POLLEN_R + 7, POLLEN_R + 7);
    ctx.fill();
    ctx.fillStyle = '#ffc412';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
        const r = i % 2 ? POLLEN_R - 3 : POLLEN_R;
        const a = i / 16 * TAU + (still ? 0 : time);
        ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff6b0';
    ellipse(ctx, x - 2.5, cy - 2.5, 3, 3);
    ctx.fill();
}

/* ── The bee ─────────────────────────────────────────────────────────── */
/*
 * o: tilt, wing (beat angle), dazed, squash (+ tall, - flat), drag (-1..1: the way the
 *    feelers and legs trail), kick (0..1: legs scrabbling), look {x, y} (-1..1),
 *    mood ('happy' | 'worried' | ''), blink, time, still
 */
export function drawBee(ctx, x, y, o) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(o.tilt);
    const squash = o.squash || 0;
    const drag = o.drag || 0;
    const time = o.time || 0;
    const look = o.look || { x: 0, y: 0 };
    ctx.scale(1 - squash * 0.75, 1 + squash);
    ctx.lineCap = 'round';

    const beat = Math.sin(o.wing);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    const wing = (dx, rx, ry, rot, alpha) => {
        ctx.save();
        ctx.translate(dx, -10);
        // two faint copies where the wing has just been read as a fast buzz
        if (!o.still) {
            for (let i = 2; i >= 1; i--) {
                ctx.save();
                ctx.rotate(rot + Math.sin(o.wing - i * 1.1) * 0.95);
                ctx.fillStyle = 'rgba(232,247,255,' + alpha * (0.34 - i * 0.09) + ')';
                ellipse(ctx, 0, -ry + 2, rx, ry);
                ctx.fill();
                ctx.restore();
            }
        }
        ctx.rotate(rot + beat * 0.7);
        ctx.fillStyle = 'rgba(232,247,255,' + alpha + ')';
        ellipse(ctx, 0, -ry + 2, rx, ry * (0.86 + 0.14 * Math.abs(Math.cos(o.wing))));
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(29,26,47,0.3)';
        ctx.beginPath();
        ctx.moveTo(0, -3);
        ctx.quadraticCurveTo(2, -ry, 0, -ry * 1.6);
        ctx.stroke();
        ctx.restore();
    };
    wing(3, 7, 13, 0.25, 0.7);

    // Three little legs that dangle and swing behind the movement.
    ctx.lineWidth = 2.6;
    for (let i = 0; i < 3; i++) {
        const lx = -9 + i * 8.5;
        const scrabble = o.kick ? Math.sin(time * 34 + i * 2.1) * 5 * o.kick : 0;
        const swing = (o.still ? 0 : Math.sin(time * 6 + i * 1.3) * 1.2) - drag * 3 + scrabble;
        ctx.beginPath();
        ctx.moveTo(lx, 12);
        ctx.quadraticCurveTo(lx + swing * 0.3 - 1.5, 19, lx + swing, 21.5 - Math.abs(drag) * 2);
        ctx.stroke();
        ctx.fillStyle = INK;
        ellipse(ctx, lx + swing + 1, 21.5 - Math.abs(drag) * 2, 2, 1.6);
        ctx.fill();
    }

    // Stinger.
    const flick = o.still ? 0 : Math.sin(time * 9) * 1.2;
    ctx.lineWidth = 2;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(-17, -3);
    ctx.lineTo(-27, 2 + flick);
    ctx.lineTo(-17, 6);
    ctx.closePath();
    ctx.fill();

    // Body with stripes.
    ctx.fillStyle = '#ffcf24';
    ellipse(ctx, 0, 0, 20, 16);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#33261f';
    ctx.fillRect(-13, -20, 6, 40);
    ctx.fillRect(-1, -20, 6, 40);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ellipse(ctx, 0, -9, 16, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(170,90,0,0.25)';
    ellipse(ctx, 0, 14, 22, 7);
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = 3;
    ellipse(ctx, 0, 0, 20, 16);
    ctx.stroke();

    // Face.
    ctx.lineWidth = 2;
    const worried = o.mood === 'worried';
    if (o.mood === 'happy' && !o.dazed) {
        ctx.beginPath();
        ctx.moveTo(6, -2.5);
        ctx.quadraticCurveTo(11.5, -10, 17, -2.5);
        ctx.stroke();
    } else if (o.blink && !o.dazed) {
        ctx.beginPath();
        ctx.moveTo(6, -4);
        ctx.quadraticCurveTo(11.5, -1.5, 17, -4);
        ctx.stroke();
    } else {
        ctx.fillStyle = '#ffffff';
        ellipse(ctx, 11, -4, worried ? 7.2 : 6.5, worried ? 8.2 : 7);
        ctx.fill();
        ctx.stroke();
        if (o.dazed) {
            ctx.beginPath();
            ctx.moveTo(8, -7); ctx.lineTo(14, -1);
            ctx.moveTo(14, -7); ctx.lineTo(8, -1);
            ctx.stroke();
        } else {
            const px = 12.5 + look.x * 2.2, py = -3.5 + look.y * 2.6;
            const pr = worried ? 2 : 3;
            ctx.fillStyle = INK;
            ellipse(ctx, px, py, pr, pr * 1.2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ellipse(ctx, px + 1, py - 1.5, pr * 0.4, pr * 0.4);
            ctx.fill();
        }
    }
    ctx.fillStyle = 'rgba(255,100,110,0.55)';
    ellipse(ctx, 13, 6, 3.5, 2.4);
    ctx.fill();
    if (o.mood === 'happy' && !o.dazed) {
        ctx.fillStyle = '#8c2f39';
        ctx.beginPath();
        ctx.arc(16, 4, 4, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    } else if (worried && !o.dazed) {
        ctx.fillStyle = '#8c2f39';
        ellipse(ctx, 16.5, 6.5, 2.4, 3);
        ctx.fill();
        ctx.stroke();
    } else {
        ctx.beginPath();
        if (o.dazed) ctx.arc(17, 10, 2.5, Math.PI, 0);
        else ctx.arc(16, 4, 3.5, 0.15 * Math.PI, 0.75 * Math.PI);
        ctx.stroke();
    }

    // Antennae: springy, so they lag behind every climb and dive.
    const bend = drag * 7 + (o.still ? 0 : Math.sin(time * 5) * 1.2);
    ctx.beginPath();
    ctx.moveTo(8, -15);
    ctx.quadraticCurveTo(10, -25, 18 - Math.abs(drag) * 3, -25 + bend);
    ctx.moveTo(14, -12);
    ctx.quadraticCurveTo(21, -18, 26 - Math.abs(drag) * 3, -16 + bend);
    ctx.stroke();
    ctx.fillStyle = INK;
    ellipse(ctx, 18 - Math.abs(drag) * 3, -25 + bend, 2.6, 2.6); ctx.fill();
    ellipse(ctx, 26 - Math.abs(drag) * 3, -16 + bend, 2.6, 2.6); ctx.fill();

    wing(-5, 8, 15, -0.2, 0.9);
    ctx.restore();
}

/* Stars that circle the head of a bee that has hit the ground. */
export function drawDizzy(ctx, x, y, time) {
    ctx.fillStyle = '#ffe14d';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) {
        const a = time * 4 + i * TAU / 3;
        const sx = x + Math.cos(a) * 20, sy = y + Math.sin(a) * 6;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
            const r = k % 2 ? 2.4 : 5.4;
            const t = k * Math.PI / 5 - Math.PI / 2;
            ctx[k ? 'lineTo' : 'moveTo'](sx + Math.cos(t) * r, sy + Math.sin(t) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }
}

/* The honey bubble around a shielded bee. */
export function drawBubble(ctx, x, y, time, alpha, still) {
    const r = 29 + (still ? 0 : Math.sin(time * 5) * 1.5);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(255,190,30,0.26)';
    ellipse(ctx, x, y - 2, r, r);
    ctx.fill();
    ctx.strokeStyle = '#ffb000';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y - 2, r - 6, Math.PI * 1.1, Math.PI * 1.45);
    ctx.stroke();
    ctx.restore();
}

export { INK };
