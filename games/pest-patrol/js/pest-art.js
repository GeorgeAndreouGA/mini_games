// Pest Patrol art: every sprite is drawn with Phaser Graphics (no image files).
// Bugs and tower heads face +x; the scene rotates them.

import { TILE, COLS, ROWS, mulberry32 } from './pest-logic.js';

export const INK = 0x111111;
const WHITE = 0xffffff;

export const COLORS = {
    grass: 0x82d457,
    grassDark: 0x62b83e,
    dirt: 0xe6bb80,
    dirtDark: 0xcf9f63,
    dirtEdge: 0xa87a42,
    stone: 0xa8b0bb,
    water: 0x6cc4f2
};

// ── Orientation-aware drawing ─────────────────────────────────────────────
// Shorthand for the shapes the garden and the towers are drawn with.
export function makeCtx(g) {
    return {
        g,
        pt: (x, y) => ({ x, y }),
        fillRect: (x, y, w, h) => g.fillRect(x, y, w, h),
        strokeRect: (x, y, w, h) => g.strokeRect(x, y, w, h),
        fillRounded: (x, y, w, h, r) => g.fillRoundedRect(x, y, w, h, r),
        strokeRounded: (x, y, w, h, r) => g.strokeRoundedRect(x, y, w, h, r),
        fillCircle: (x, y, r) => g.fillCircle(x, y, r),
        strokeCircle: (x, y, r) => g.strokeCircle(x, y, r),
        fillEllipse: (x, y, w, h) => g.fillEllipse(x, y, w, h),
        strokeEllipse: (x, y, w, h) => g.strokeEllipse(x, y, w, h),
        line: (x1, y1, x2, y2) => g.lineBetween(x1, y1, x2, y2),
        fillPoly: (pts) => g.fillPoints(pts.map(([x, y]) => ({ x, y })), true),
        strokePoly: (pts) => g.strokePoints(pts.map(([x, y]) => ({ x, y })), true)
    };
}

function tex(scene, key, w, h, draw) {
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({ x: 0, y: 0, add: false });
    draw(g);
    g.generateTexture(key, w, h);
    g.destroy();
}

function ink(g, w) { g.lineStyle(w || 3, INK, 1); }

// ── Bugs (80 x 80, centre 40,40, facing right) ────────────────────────────
// Every bug is a loop of FRAMES pictures; `ph` is how far round the loop it is (radians).
export const FRAMES = 8;
export const BUG_COLOR = { aphid: 0x8ee05c, ant: 0xc9552b, beetle: 0x3f6fe0, wasp: 0xffd23f, snail: 0xff9a4a, stag: 0x8a2424 };

// Jointed legs seen from above, walking in the alternating tripod that real insects use:
// three feet push back on the ground while the other three swing forward.
function walkLegs(g, ph, cy, hips, reach, amp, width) {
    g.lineStyle(width, INK, 1);
    hips.forEach(([x, splay], i) => {
        for (const side of [-1, 1]) {
            const p = ph + ((i + (side > 0 ? 1 : 0)) % 2) * Math.PI;
            const swing = -Math.cos(p) * amp;
            const lift = Math.max(0, Math.sin(p));
            const fx = x + splay + swing;
            const fy = cy + side * reach * (1 - lift * 0.2);
            const kx = x + splay * 0.3 + swing * 0.3 + (splay < 0 ? -3 : 3);
            const ky = cy + side * reach * (0.68 + lift * 0.06);
            g.lineBetween(x, cy, kx, ky);
            g.lineBetween(kx, ky, fx, fy);
            g.fillStyle(INK, 1);
            g.fillCircle(fx, fy, width * 0.62);
        }
    });
}

function drawAphid(g, ph) {
    const s = Math.sin(ph);
    walkLegs(g, ph, 40, [[28, -6], [37, 0], [46, 6]], 18, 5, 3);
    ink(g);
    // long feelers that sway
    g.lineBetween(60, 35, 68, 27 + s * 3);
    g.lineBetween(68, 27 + s * 3, 74, 26 + s * 5);
    g.lineBetween(60, 45, 68, 53 + s * 3);
    g.lineBetween(68, 53 + s * 3, 74, 54 + s * 5);
    const w = 44 + Math.sin(ph * 2) * 3, h = 32 - Math.sin(ph * 2) * 2;
    g.fillStyle(0x8ee05c, 1);
    g.fillEllipse(36, 40 + s, w, h);
    g.strokeEllipse(36, 40 + s, w, h);
    g.fillStyle(0x6cc13f, 1);
    g.fillCircle(26, 44 + s, 4);
    g.fillCircle(38, 49 + s, 3);
    g.fillStyle(0x8ee05c, 1);
    g.fillCircle(56, 40, 10);
    g.strokeCircle(56, 40, 10);
    g.fillStyle(WHITE, 1);
    g.fillCircle(60, 35, 4);
    g.fillCircle(60, 45, 4);
    g.strokeCircle(60, 35, 4);
    g.strokeCircle(60, 45, 4);
    g.fillStyle(INK, 1);
    g.fillCircle(61.5, 35, 1.8);
    g.fillCircle(61.5, 45, 1.8);
    g.fillStyle(WHITE, 0.5);
    g.fillEllipse(30, 32 + s, 16, 6);
}

function drawAnt(g, ph) {
    const s = Math.sin(ph);
    walkLegs(g, ph, 40, [[34, -9], [38, -1], [42, 9]], 19, 7, 2.6);
    ink(g, 2.6);
    g.lineBetween(55, 36, 66, 28 + s * 3);
    g.lineBetween(66, 28 + s * 3, 73, 31 + s * 4);
    g.lineBetween(55, 44, 66, 52 - s * 3);
    g.lineBetween(66, 52 - s * 3, 73, 49 - s * 4);
    ink(g, 3);
    g.fillStyle(0xc9552b, 1);
    g.fillEllipse(19, 40 + s * 2.6, 24, 20);
    g.strokeEllipse(19, 40 + s * 2.6, 24, 20);
    g.fillCircle(35, 40, 7);
    g.strokeCircle(35, 40, 7);
    g.fillEllipse(50, 40 - s, 18, 16);
    g.strokeEllipse(50, 40 - s, 18, 16);
    g.fillStyle(WHITE, 1);
    g.fillCircle(53, 35 - s, 3.2);
    g.fillCircle(53, 45 - s, 3.2);
    g.fillStyle(INK, 1);
    g.fillCircle(54, 35 - s, 1.5);
    g.fillCircle(54, 45 - s, 1.5);
    g.fillStyle(WHITE, 0.4);
    g.fillEllipse(16, 34 + s * 2.6, 10, 4);
}

function drawBeetle(g, ph) {
    const s = Math.sin(ph);
    walkLegs(g, ph, 40, [[22, -9], [34, 0], [46, 9]], 27, 6, 3.4);
    ink(g);
    // the shell rocks from side to side over the legs
    const y = 40 + s * 1.8;
    g.fillStyle(0x3f6fe0, 1);
    g.fillEllipse(34, y, 54, 46);
    g.strokeEllipse(34, y, 54, 46);
    g.lineBetween(10, y, 58, y);
    g.lineStyle(2, INK, 0.7);
    g.lineBetween(22, y - 18, 22, y + 18);
    g.lineBetween(40, y - 20, 40, y + 20);
    g.fillStyle(0x86a8ff, 0.55);
    g.fillEllipse(32, y - 12 - s * 2, 26, 8);
    g.fillEllipse(32, y + 12 - s * 2, 26, 6);
    ink(g);
    g.fillStyle(0x223d8f, 1);
    g.fillCircle(62, 40 - s, 9);
    g.strokeCircle(62, 40 - s, 9);
    g.fillStyle(WHITE, 1);
    g.fillCircle(65, 35 - s, 3);
    g.fillCircle(65, 45 - s, 3);
    g.fillStyle(INK, 1);
    g.fillCircle(66, 35 - s, 1.4);
    g.fillCircle(66, 45 - s, 1.4);
}

function drawWasp(g, ph) {
    const s = Math.sin(ph);
    ink(g, 2.6);
    // legs trail underneath and swing
    for (let i = 0; i < 2; i++) {
        const x = 36 + i * 7;
        g.lineBetween(x, 40, x - 6 + s * 2, 25 + i * 2);
        g.lineBetween(x, 40, x - 6 + s * 2, 55 - i * 2);
    }
    // wings beat out and in, with a faint blur where they have just been
    const wing = (beat, alpha, edge) => {
        const span = 17 + beat * 13;
        for (const side of [-1, 1]) {
            const y = 40 + side * (8 + span / 2);
            g.fillStyle(0xdff6ff, alpha);
            g.fillEllipse(34 - beat * 3, y, 17 - beat * 3, span);
            if (edge) {
                g.lineStyle(2, INK, 0.8);
                g.strokeEllipse(34 - beat * 3, y, 17 - beat * 3, span);
            }
        }
    };
    wing(Math.cos(ph + 1.6), 0.28, false);
    wing(Math.cos(ph), 0.78, true);
    ink(g);
    // the striped tail curls as it flies
    const ty = 40 + s * 1.6;
    g.fillStyle(0xffd23f, 1);
    g.fillEllipse(24, ty, 34, 24);
    g.strokeEllipse(24, ty, 34, 24);
    g.fillStyle(INK, 1);
    g.fillRect(14, ty - 9, 5, 18);
    g.fillRect(24, ty - 11, 5, 22);
    g.fillStyle(0xffd23f, 1);
    g.fillCircle(42, 40, 8);
    g.strokeCircle(42, 40, 8);
    g.fillStyle(0xff9e2c, 1);
    g.fillCircle(54, 40, 9);
    g.strokeCircle(54, 40, 9);
    g.fillStyle(0xe5352b, 1);
    g.fillCircle(57, 35, 3.2);
    g.fillCircle(57, 45, 3.2);
    g.fillStyle(INK, 1);
    g.fillTriangle(7 - Math.max(0, s) * 3, ty, 14, ty - 4, 14, ty + 4);
}

function drawSnail(g, ph) {
    ink(g);
    const s = Math.sin(ph);
    // the foot stretches forward, then drags the shell up behind it
    const stretch = s * 4.5;
    const head = 60 + stretch * 0.8;
    g.fillStyle(0xcfe69a, 1);
    g.fillEllipse(34 + stretch * 0.4, 42, 56 + stretch, 22 - s * 2);
    g.strokeEllipse(34 + stretch * 0.4, 42, 56 + stretch, 22 - s * 2);
    g.fillCircle(head, 40, 10);
    g.strokeCircle(head, 40, 10);
    const sway = Math.sin(ph * 2) * 2.5;
    const ex = Math.min(75, head + 12);
    g.lineBetween(head + 2, 33, ex, 24 + sway);
    g.lineBetween(head + 2, 47, ex, 56 + sway);
    g.fillStyle(WHITE, 1);
    g.fillCircle(ex, 24 + sway, 4);
    g.fillCircle(ex, 56 + sway, 4);
    g.strokeCircle(ex, 24 + sway, 4);
    g.strokeCircle(ex, 56 + sway, 4);
    g.fillStyle(INK, 1);
    g.fillCircle(ex + 1, 24 + sway, 1.8);
    g.fillCircle(ex + 1, 56 + sway, 1.8);
    // shell
    const sx = 30 - Math.cos(ph) * 2.5;
    g.fillStyle(0xff9a4a, 1);
    g.fillCircle(sx, 40, 19 + s);
    g.strokeCircle(sx, 40, 19 + s);
    g.lineStyle(2.5, INK, 0.85);
    g.strokeCircle(sx, 40, 12);
    g.strokeCircle(sx, 40, 5.5);
    g.fillStyle(WHITE, 0.4);
    g.fillEllipse(sx - 7, 30, 12, 6);
}

function drawStag(g, ph) {
    const s = Math.sin(ph);
    walkLegs(g, ph, 56, [[30, -10], [46, 0], [62, 10]], 38, 8, 4.6);
    ink(g, 4);
    const y = 56 + s * 2;
    g.fillStyle(0x8a2424, 1);
    g.fillEllipse(48, y, 78, 66);
    g.strokeEllipse(48, y, 78, 66);
    g.lineBetween(12, y, 82, y);
    g.lineStyle(3, INK, 0.7);
    g.lineBetween(30, y - 28, 30, y + 28);
    g.lineBetween(54, y - 30, 54, y + 30);
    g.fillStyle(0xd35a52, 0.6);
    g.fillEllipse(44, y - 18 - s * 2, 40, 10);
    g.fillEllipse(44, y + 18 - s * 2, 40, 8);
    ink(g, 4);
    g.fillStyle(0x4a1414, 1);
    g.fillCircle(88, 56, 15);
    g.strokeCircle(88, 56, 15);
    // the pincers snap open and shut
    const gape = Math.max(0, Math.sin(ph * 2)) * 7;
    for (const side of [-1, 1]) {
        const pts = [[96, 10], [112, 20 + gape], [108, 8 + gape * 0.6], [98, 2]]
            .map(([x, dy]) => ({ x, y: 56 + side * dy }));
        g.fillStyle(0x6b1c1c, 1);
        g.fillPoints(pts, true);
        g.strokePoints(pts, true);
    }
    g.fillStyle(0xffe14d, 1);
    g.fillCircle(92, 49, 4.2);
    g.fillCircle(92, 63, 4.2);
    g.fillStyle(INK, 1);
    g.fillCircle(93.5, 49, 2);
    g.fillCircle(93.5, 63, 2);
    // crown
    const b = -s * 2.5;
    const crown = [[74, 44], [80, 30], [85, 40], [91, 26], [96, 40], [101, 30], [102, 46]]
        .map(([x, cy]) => ({ x, y: cy + b }));
    g.fillStyle(0xffd23f, 1);
    g.fillPoints(crown, true);
    g.lineStyle(3, INK, 1);
    g.strokePoints(crown, true);
}

const BUG_ART = {
    aphid: [drawAphid, 80, 80],
    ant: [drawAnt, 80, 80],
    beetle: [drawBeetle, 80, 80],
    wasp: [drawWasp, 80, 80],
    snail: [drawSnail, 80, 80],
    stag: [drawStag, 120, 112]
};

// A beaten bug rolls onto its back, kicking, with crosses for eyes.
function drawBelly(g, type, ph) {
    const big = type === 'stag';
    const cx = big ? 56 : 38, cy = big ? 56 : 40;
    const k = big ? 1.75 : 1;
    const w = (type === 'ant' ? 40 : 46) * k, h = (type === 'ant' ? 22 : 34) * k;
    const c = lighten(BUG_COLOR[type]);
    ink(g, 3 * (big ? 1.4 : 1));
    for (let i = -1; i <= 1; i++) {
        for (const side of [-1, 1]) {
            const kick = Math.sin(ph + i * 2 + side) * 5 * k;
            const hx = cx + i * 10 * k;
            const kx = hx + i * 6 * k + kick, ky = cy + side * (h / 2 + 9 * k);
            g.lineBetween(hx, cy + side * 6, kx, ky);
            g.lineBetween(kx, ky, kx - kick * 1.6, ky - side * 7 * k);
        }
    }
    g.fillStyle(c, 1);
    g.fillEllipse(cx, cy, w, h);
    g.strokeEllipse(cx, cy, w, h);
    g.lineStyle(2, INK, 0.45);
    for (let i = -1; i <= 1; i++) g.lineBetween(cx + i * 9 * k, cy - h * 0.36, cx + i * 9 * k, cy + h * 0.36);
    const hx = cx + w / 2 + 4 * k;
    ink(g, 3);
    g.fillStyle(BUG_COLOR[type], 1);
    g.fillCircle(hx, cy, 10 * k);
    g.strokeCircle(hx, cy, 10 * k);
    g.lineStyle(2.2 * k, INK, 1);
    for (const side of [-1, 1]) {
        const ex = hx + 2 * k, ey = cy + side * 4.6 * k, r = 2.6 * k;
        g.lineBetween(ex - r, ey - r, ex + r, ey + r);
        g.lineBetween(ex - r, ey + r, ex + r, ey - r);
    }
}

// halfway to white
function lighten(c) {
    const mix = (v) => Math.round(v + (255 - v) * 0.45);
    return (mix((c >> 16) & 255) << 16) | (mix((c >> 8) & 255) << 8) | mix(c & 255);
}

// ── Towers ────────────────────────────────────────────────────────────────
function drawBase(g, fill, rim, ringCount) {
    g.fillStyle(INK, 0.2);
    g.fillEllipse(42, 48, 62, 54);
    g.fillStyle(rim, 1);
    g.fillCircle(40, 42, 29);
    ink(g, 3.5);
    g.strokeCircle(40, 42, 29);
    g.fillStyle(fill, 1);
    g.fillCircle(40, 39, 25);
    g.lineStyle(2, INK, 0.25);
    for (let i = 1; i <= ringCount; i++) g.strokeCircle(40, 39, 25 - i * 7);
}

function drawSlingBase(g) { drawBase(g, 0xc99a5b, 0x9c6b3a, 2); }
function drawHoneyBase(g) { drawBase(g, 0xd7b378, 0xa77b3c, 1); }
function drawPepperBase(g) { drawBase(g, 0xb4bcc6, 0x7e8794, 1); }
function drawHawkBase(g) { drawBase(g, 0x9a6a3b, 0x6d4624, 3); }

// pull: 0 = just let fly (bands snapped forward), 1 = drawn right back
function drawSlingHead(g, pull) {
    const px = 52 - pull * 30;
    ink(g, 3);
    g.lineStyle(9, INK, 1);
    g.lineBetween(10, 32, 38, 32);
    g.lineBetween(38, 32, 54, 17);
    g.lineBetween(38, 32, 54, 47);
    g.lineStyle(5, 0x8b5a2b, 1);
    g.lineBetween(10, 32, 38, 32);
    g.lineBetween(38, 32, 54, 17);
    g.lineBetween(38, 32, 54, 47);
    g.lineStyle(2.5, 0xc0392b, 1);
    g.lineBetween(54, 17, px, 32);
    g.lineBetween(54, 47, px, 32);
    if (pull > 0.2) {
        g.fillStyle(0x9aa3ad, 1);
        g.fillCircle(px, 32, 6);
        ink(g, 2.5);
        g.strokeCircle(px, 32, 6);
    }
}

function drawHoneyHead(g) {
    ink(g, 3);
    g.fillStyle(0xe0a11b, 1);
    g.fillCircle(32, 32, 20);
    g.strokeCircle(32, 32, 20);
    g.fillStyle(0xffc933, 1);
    g.fillCircle(32, 32, 14);
    g.lineStyle(2.5, INK, 0.9);
    g.strokeCircle(32, 32, 14);
    // dripping honey blobs
    g.fillStyle(0xffd75e, 1);
    g.fillCircle(30, 28, 6);
    g.fillCircle(38, 35, 4.5);
    g.fillCircle(27, 38, 3.5);
    g.fillStyle(WHITE, 0.55);
    g.fillEllipse(27, 25, 7, 4);
}

function drawPepperHead(g) {
    ink(g, 3);
    g.fillStyle(0xe8372f, 1);
    const body = [
        { x: 10, y: 32 }, { x: 14, y: 19 }, { x: 28, y: 14 }, { x: 44, y: 21 },
        { x: 58, y: 29 }, { x: 61, y: 33 }, { x: 58, y: 37 }, { x: 44, y: 45 },
        { x: 28, y: 50 }, { x: 14, y: 45 }
    ];
    g.fillPoints(body, true);
    g.strokePoints(body, true);
    g.fillStyle(0xff8a80, 0.6);
    g.fillEllipse(28, 23, 22, 6);
    g.fillStyle(0x3a9d3a, 1);
    g.fillRoundedRect(1, 27, 12, 10, 4);
    ink(g, 2.5);
    g.strokeRoundedRect(1, 27, 12, 10, 4);
    g.fillStyle(INK, 1);
    g.fillCircle(60, 33, 3.4);
}

function drawHawkHead(g) {
    ink(g, 3);
    // wings
    g.fillStyle(0x6b4423, 1);
    g.fillEllipse(30, 12, 38, 15);
    g.fillEllipse(30, 52, 38, 15);
    g.strokeEllipse(30, 12, 38, 15);
    g.strokeEllipse(30, 52, 38, 15);
    g.lineStyle(2, INK, 0.45);
    g.lineBetween(18, 12, 38, 12);
    g.lineBetween(18, 52, 38, 52);
    ink(g, 3);
    // tail
    g.fillStyle(0xa8794a, 1);
    const tail = [{ x: 18, y: 26 }, { x: 3, y: 22 }, { x: 3, y: 42 }, { x: 18, y: 38 }];
    g.fillPoints(tail, true);
    g.strokePoints(tail, true);
    // body + head
    g.fillStyle(0x8a5a2b, 1);
    g.fillEllipse(32, 32, 30, 22);
    g.strokeEllipse(32, 32, 30, 22);
    g.fillStyle(0xf3e9d2, 1);
    g.fillCircle(46, 32, 8);
    g.strokeCircle(46, 32, 8);
    g.fillStyle(0xffc83d, 1);
    g.fillTriangle(51, 28, 61, 32, 51, 36);
    g.lineStyle(2.5, INK, 1);
    g.strokeTriangle(51, 28, 61, 32, 51, 36);
    g.fillStyle(INK, 1);
    g.fillCircle(47, 28.5, 1.6);
    g.fillCircle(47, 35.5, 1.6);
}

// The honey pot's bee, two wing positions.
function drawBee(g, up) {
    g.fillStyle(0xdff6ff, 0.9);
    g.fillEllipse(9, up ? 4 : 8, 8, up ? 9 : 5);
    g.fillStyle(0xffe14d, 1);
    g.fillEllipse(11, 11, 13, 10);
    g.lineStyle(1.6, INK, 1);
    g.strokeEllipse(11, 11, 13, 10);
    g.fillStyle(INK, 1);
    g.fillRect(8, 7, 2, 8);
    g.fillRect(12, 7, 2, 8);
    g.fillCircle(17, 10, 1.6);
}

// The Hawk Perch's hawk in the air, facing right. beat: -1 wings swept forward, 1 swept back.
function drawHawkFlying(g, beat) {
    ink(g, 3);
    for (const side of [-1, 1]) {
        const tipX = 44 - beat * 22;
        const tipY = 48 + side * (44 - Math.abs(beat) * 9 - (beat > 0.8 ? 12 : 0));
        const pts = [
            { x: 58, y: 48 + side * 8 }, { x: tipX + 14, y: tipY - side * 6 }, { x: tipX, y: tipY },
            { x: tipX + 2, y: tipY - side * 9 }, { x: tipX - 4, y: tipY - side * 14 }, { x: 38, y: 48 + side * 8 }
        ];
        g.fillStyle(0x6b4423, 1);
        g.fillPoints(pts, true);
        g.strokePoints(pts, true);
    }
    g.fillStyle(0xa8794a, 1);
    const tail = [{ x: 34, y: 42 }, { x: 16, y: 36 }, { x: 16, y: 60 }, { x: 34, y: 54 }];
    g.fillPoints(tail, true);
    g.strokePoints(tail, true);
    g.fillStyle(0x8a5a2b, 1);
    g.fillEllipse(48, 48, 34, 22);
    g.strokeEllipse(48, 48, 34, 22);
    g.fillStyle(0xf3e9d2, 1);
    g.fillCircle(66, 48, 9);
    g.strokeCircle(66, 48, 9);
    g.fillStyle(0xffc83d, 1);
    g.fillTriangle(72, 43, 84, 48, 72, 53);
    g.lineStyle(2.5, INK, 1);
    g.strokeTriangle(72, 43, 84, 48, 72, 53);
    g.fillStyle(INK, 1);
    g.fillCircle(68, 44, 1.8);
    g.fillCircle(68, 52, 1.8);
}

const TOWER_ART = {
    sling: [drawSlingBase, drawSlingHead],
    honey: [drawHoneyBase, drawHoneyHead],
    pepper: [drawPepperBase, drawPepperHead],
    hawk: [drawHawkBase, drawHawkHead]
};

// ── Prize pumpkin (the thing being defended) ──────────────────────────────
function drawPumpkin(g, mood, eyes) {
    ink(g, 4);
    g.fillStyle(INK, 0.22);
    g.fillEllipse(54, 70, 78, 40);
    g.fillStyle(0xff8a1f, 1);
    g.fillEllipse(30, 50, 40, 52);
    g.fillEllipse(78, 50, 40, 52);
    g.fillEllipse(54, 50, 52, 58);
    g.strokeEllipse(30, 50, 40, 52);
    g.strokeEllipse(78, 50, 40, 52);
    g.fillStyle(0xff8a1f, 1);
    g.fillEllipse(54, 50, 50, 56);
    g.lineStyle(2.5, INK, 0.55);
    g.strokeEllipse(54, 50, 24, 56);
    g.strokeEllipse(54, 50, 50, 56);
    // stem + leaf
    g.fillStyle(0x4f9a2f, 1);
    g.fillRoundedRect(49, 14, 11, 14, 3);
    ink(g, 3);
    g.strokeRoundedRect(49, 14, 11, 14, 3);
    g.fillStyle(0x6cc13f, 1);
    g.fillEllipse(70, 22, 22, 10);
    g.strokeEllipse(70, 22, 22, 10);
    // face
    if (eyes === 'open') {
        g.fillStyle(0xffe14d, 1);
        g.fillTriangle(40, 40, 49, 40, 44, 49);
        g.fillTriangle(59, 40, 68, 40, 64, 49);
        g.lineStyle(2.5, INK, 1);
        g.strokeTriangle(40, 40, 49, 40, 44, 49);
        g.strokeTriangle(59, 40, 68, 40, 64, 49);
    } else if (eyes === 'blink') {
        g.lineStyle(3, INK, 1);
        g.lineBetween(39, 44, 50, 44);
        g.lineBetween(58, 44, 69, 44);
    } else {
        // screwed shut: > <
        g.lineStyle(3.5, INK, 1);
        g.lineBetween(40, 39, 49, 44);
        g.lineBetween(49, 44, 40, 49);
        g.lineBetween(68, 39, 59, 44);
        g.lineBetween(59, 44, 68, 49);
        g.fillStyle(INK, 1);
        g.fillEllipse(54, 61, 14, 13);
        return;
    }
    g.lineStyle(3, INK, 1);
    if (mood === 0) {
        g.beginPath();
        g.arc(54, 56, 13, 0.25, Math.PI - 0.25, false);
        g.strokePath();
    } else if (mood === 1) {
        g.lineBetween(45, 66, 63, 66);
        g.fillStyle(0x7ed3ff, 1);
        g.fillEllipse(74, 38, 6, 9);
    } else {
        g.beginPath();
        g.arc(54, 72, 12, Math.PI + 0.3, -0.3, false);
        g.strokePath();
        g.fillStyle(0x7ed3ff, 1);
        g.fillEllipse(32, 40, 6, 9);
        g.fillEllipse(76, 40, 6, 9);
    }
}

function drawBurrow(g) {
    g.fillStyle(INK, 0.2);
    g.fillEllipse(44, 44, 80, 90);
    g.fillStyle(0x8a6035, 1);
    g.fillEllipse(40, 40, 70, 80);
    ink(g, 4);
    g.strokeEllipse(40, 40, 70, 80);
    g.fillStyle(0x2b1a0c, 1);
    g.fillEllipse(44, 40, 44, 56);
    g.fillStyle(WHITE, 0.2);
    g.fillEllipse(22, 22, 20, 8);
}

export function makeTextures(scene) {
    for (const [type, [fn, w, h]] of Object.entries(BUG_ART)) {
        for (let f = 0; f < FRAMES; f++) tex(scene, 'bug_' + type + f, w, h, (g) => fn(g, (f / FRAMES) * Math.PI * 2));
        for (let f = 0; f < 2; f++) tex(scene, 'belly_' + type + f, w, h, (g) => drawBelly(g, type, f * Math.PI));
    }
    for (const [type, [base, head]] of Object.entries(TOWER_ART)) {
        tex(scene, 'tb_' + type, 80, 80, base);
        tex(scene, 'th_' + type, 64, 64, type === 'sling' ? (g) => head(g, 0.75) : head);
    }
    for (let i = 0; i <= 4; i++) tex(scene, 'sling' + i, 64, 64, (g) => drawSlingHead(g, i / 4));
    for (let i = 0; i < 2; i++) tex(scene, 'bee' + i, 22, 20, (g) => drawBee(g, i === 0));
    [-0.8, 0.1, 0.8, 1].forEach((beat, i) => tex(scene, 'hawk' + i, 96, 96, (g) => drawHawkFlying(g, beat)));
    for (let m = 0; m < 3; m++) {
        tex(scene, 'pumpkin' + m, 108, 90, (g) => drawPumpkin(g, m, 'open'));
        tex(scene, 'pumpkin' + m + 'b', 108, 90, (g) => drawPumpkin(g, m, 'blink'));
    }
    tex(scene, 'pumpkin_ouch', 108, 90, (g) => drawPumpkin(g, 2, 'ouch'));
    tex(scene, 'burrow', 80, 80, drawBurrow);
    tex(scene, 'dot', 16, 16, (g) => { g.fillStyle(WHITE, 1); g.fillCircle(8, 8, 8); });
}

// ── The garden (static background) ────────────────────────────────────────
function pathSet(sim) {
    const set = new Set();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (sim.grid[r][c] === 1) set.add(c + r * COLS);
    return set;
}

function drawTree(cx, ctx, rnd) {
    const g = ctx.g;
    ctx.fillCircleShadow = null;
    g.fillStyle(INK, 0.2);
    ctx.fillEllipse(cx.x + 3, cx.y + 8, 62, 52);
    g.fillStyle(0x2f8a34, 1);
    ctx.fillCircle(cx.x - 11, cx.y + 4, 21);
    ctx.fillCircle(cx.x + 12, cx.y + 4, 21);
    ctx.fillCircle(cx.x, cx.y - 10, 23);
    g.lineStyle(3, INK, 1);
    ctx.strokeCircle(cx.x - 11, cx.y + 4, 21);
    ctx.strokeCircle(cx.x + 12, cx.y + 4, 21);
    ctx.strokeCircle(cx.x, cx.y - 10, 23);
    g.fillStyle(0x2f8a34, 1);
    ctx.fillCircle(cx.x - 11, cx.y + 4, 19);
    ctx.fillCircle(cx.x + 12, cx.y + 4, 19);
    ctx.fillCircle(cx.x, cx.y - 10, 21);
    g.fillStyle(0x58b94a, 1);
    ctx.fillCircle(cx.x - 6, cx.y - 14, 11);
    ctx.fillCircle(cx.x - 14, cx.y + 1, 7);
    g.fillStyle(0xe8372f, 1);
    ctx.fillCircle(cx.x + 8, cx.y - 4, 3.4);
    ctx.fillCircle(cx.x - 2, cx.y + 10, 3.4);
    ctx.fillCircle(cx.x + 18, cx.y + 8, 3.4);
}

function drawRock(cx, ctx) {
    const g = ctx.g;
    g.fillStyle(INK, 0.2);
    ctx.fillEllipse(cx.x + 3, cx.y + 14, 56, 28);
    const pts = [[-24, 10], [-20, -8], [-6, -20], [12, -17], [24, -2], [20, 14], [0, 18]].map(([x, y]) => [cx.x + x, cx.y + y]);
    g.fillStyle(0xaab2bd, 1);
    ctx.fillPoly(pts);
    g.lineStyle(3.5, INK, 1);
    ctx.strokePoly(pts);
    g.fillStyle(0xd3d9e0, 1);
    ctx.fillPoly([[cx.x - 14, cx.y - 6], [cx.x - 4, cx.y - 14], [cx.x + 8, cx.y - 11], [cx.x, cx.y - 2]]);
    g.fillStyle(0x7f8895, 1);
    ctx.fillPoly([[cx.x + 6, cx.y + 4], [cx.x + 20, cx.y + 2], [cx.x + 16, cx.y + 13], [cx.x + 2, cx.y + 15]]);
}

function drawPond(cx, ctx) {
    const g = ctx.g;
    g.fillStyle(0x5aa8d6, 1);
    ctx.fillEllipse(cx.x, cx.y, 66, 54);
    g.lineStyle(3.5, INK, 1);
    ctx.strokeEllipse(cx.x, cx.y, 66, 54);
    g.fillStyle(COLORS.water, 1);
    ctx.fillEllipse(cx.x, cx.y, 58, 46);
    g.lineStyle(2, WHITE, 0.6);
    ctx.strokeEllipse(cx.x - 6, cx.y - 4, 26, 12);
    ctx.strokeEllipse(cx.x + 8, cx.y + 8, 18, 8);
    g.fillStyle(0x4aa83a, 1);
    ctx.fillCircle(cx.x + 12, cx.y - 6, 8);
    g.lineStyle(2.5, INK, 1);
    ctx.strokeCircle(cx.x + 12, cx.y - 6, 8);
    g.fillStyle(0xff9ec2, 1);
    ctx.fillCircle(cx.x + 12, cx.y - 6, 3);
}

function drawBush(cx, ctx) {
    const g = ctx.g;
    g.fillStyle(INK, 0.2);
    ctx.fillEllipse(cx.x + 2, cx.y + 12, 58, 30);
    g.fillStyle(0x3fa046, 1);
    ctx.fillCircle(cx.x - 14, cx.y + 4, 15);
    ctx.fillCircle(cx.x + 14, cx.y + 4, 15);
    ctx.fillCircle(cx.x, cx.y - 6, 18);
    g.lineStyle(3, INK, 1);
    ctx.strokeCircle(cx.x - 14, cx.y + 4, 15);
    ctx.strokeCircle(cx.x + 14, cx.y + 4, 15);
    ctx.strokeCircle(cx.x, cx.y - 6, 18);
    g.fillStyle(0x3fa046, 1);
    ctx.fillCircle(cx.x - 14, cx.y + 4, 13.5);
    ctx.fillCircle(cx.x + 14, cx.y + 4, 13.5);
    ctx.fillCircle(cx.x, cx.y - 6, 16.5);
    g.fillStyle(0x6fd35a, 1);
    ctx.fillCircle(cx.x - 5, cx.y - 12, 8);
    g.fillStyle(0xe83e8c, 1);
    for (const [dx, dy] of [[-10, 6], [8, 2], [16, 10], [-1, 12], [4, -8]]) ctx.fillCircle(cx.x + dx, cx.y + dy, 3.2);
}

// The garden beyond the field: the same lawn, with the odd tree and bush and no
// build slots. It has its own random numbers, so the field looks the same whatever
// the window's shape.
function drawSurrounds(g, ctx, sim, mapSeed, pad) {
    const burrows = sim.map.paths.map((wps) => wps[0]);
    const c0 = -Math.ceil(pad.left / TILE);
    const c1 = COLS + Math.ceil(pad.right / TILE);
    const r0 = -Math.ceil(pad.top / TILE);
    const r1 = ROWS + Math.ceil(pad.bottom / TILE);
    for (let r = r0; r < r1; r++) {
        for (let c = c0; c < c1; c++) {
            if (c >= 0 && c < COLS && r >= 0 && r < ROWS) continue;
            const rnd = mulberry32(mapSeed * 7919 + (c + 64) * 131 + (r + 64));
            const x = c * TILE;
            const y = r * TILE;
            if ((c + r) % 2 === 0) {
                g.fillStyle(COLORS.grassDark, 0.16);
                ctx.fillRect(x, y, TILE, TILE);
            }
            g.lineStyle(2.4, COLORS.grassDark, 0.9);
            for (let i = 0; i < 2; i++) {
                const tx = x + 10 + rnd() * (TILE - 20);
                const ty = y + 14 + rnd() * (TILE - 24);
                ctx.line(tx, ty, tx - 3, ty - 7);
                ctx.line(tx, ty, tx + 3, ty - 8);
            }
            // nothing tall where a burrow or its path is
            if (burrows.some(([bc, br]) => Math.abs(br - r) <= 1 && c >= bc - 1 && c <= 0)) continue;
            if (c >= COLS) continue; // the side rail floats over this part
            const roll = rnd();
            const at = { x: x + TILE / 2, y: y + TILE / 2 };
            if (roll < 0.14) drawTree(at, ctx, rnd);
            else if (roll < 0.24) drawBush(at, ctx);
        }
    }
}

export function drawGarden(g, sim, mapSeed, pad) {
    g.clear();
    const ctx = makeCtx(g);
    const rnd = mulberry32(mapSeed * 977 + 31);
    const path = pathSet(sim);
    const W = COLS * TILE;
    const H = ROWS * TILE;

    // grass, over the field and all around it
    g.fillStyle(COLORS.grass, 1);
    ctx.fillRect(-pad.left, -pad.top, pad.left + W + pad.right, pad.top + H + pad.bottom);
    drawSurrounds(g, ctx, sim, mapSeed, pad);
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const x = c * TILE;
            const y = r * TILE;
            const kind = sim.grid[r][c];
            if (kind === 1) continue;
            if ((c + r) % 2 === 0) {
                g.fillStyle(COLORS.grassDark, 0.16);
                ctx.fillRect(x, y, TILE, TILE);
            }
            // tufts
            g.lineStyle(2.4, COLORS.grassDark, 0.9);
            const n = 2 + Math.floor(rnd() * 2);
            for (let i = 0; i < n; i++) {
                const tx = x + 10 + rnd() * (TILE - 20);
                const ty = y + 14 + rnd() * (TILE - 24);
                ctx.line(tx, ty, tx - 3, ty - 7);
                ctx.line(tx, ty, tx + 3, ty - 8);
            }
            if (kind === 0 && rnd() < 0.2) {
                const fx = x + 12 + rnd() * (TILE - 24);
                const fy = y + 12 + rnd() * (TILE - 24);
                g.fillStyle([0xffffff, 0xffe14d, 0xff9ec2][Math.floor(rnd() * 3)], 1);
                ctx.fillCircle(fx, fy, 3.2);
                g.fillStyle(0xff8a1f, 1);
                ctx.fillCircle(fx, fy, 1.2);
            }
        }
    }

    // path
    g.fillStyle(COLORS.dirt, 1);
    for (const key of path) {
        const c = key % COLS;
        const r = Math.floor(key / COLS);
        ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
    }
    // darker wheel-ruts and pebbles
    for (const key of path) {
        const c = key % COLS;
        const r = Math.floor(key / COLS);
        const x = c * TILE;
        const y = r * TILE;
        g.fillStyle(COLORS.dirtDark, 0.55);
        for (let i = 0; i < 3; i++) ctx.fillCircle(x + 8 + rnd() * (TILE - 16), y + 8 + rnd() * (TILE - 16), 2 + rnd() * 3);
        g.fillStyle(0xf6e2bb, 0.9);
        for (let i = 0; i < 2; i++) ctx.fillCircle(x + 8 + rnd() * (TILE - 16), y + 8 + rnd() * (TILE - 16), 1.8 + rnd() * 1.6);
    }
    const isPath = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS && path.has(c + r * COLS);
    const inGrid = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS;
    for (const key of path) {
        const c = key % COLS;
        const r = Math.floor(key / COLS);
        const x = c * TILE;
        const y = r * TILE;
        const edges = [
            [0, -1, x, y, TILE, 0],
            [0, 1, x, y + TILE, TILE, 0],
            [-1, 0, x, y, 0, TILE],
            [1, 0, x + TILE, y, 0, TILE]
        ];
        for (const [dc, dr, ex, ey, ew, eh] of edges) {
            if (isPath(c + dc, r + dr) || !inGrid(c + dc, r + dr)) continue;
            g.lineStyle(10, COLORS.dirtEdge, 1);
            ctx.line(ex, ey, ex + ew, ey + eh);
        }
    }
    for (const key of path) {
        const c = key % COLS;
        const r = Math.floor(key / COLS);
        const x = c * TILE;
        const y = r * TILE;
        const edges = [
            [0, -1, x, y, TILE, 0],
            [0, 1, x, y + TILE, TILE, 0],
            [-1, 0, x, y, 0, TILE],
            [1, 0, x + TILE, y, 0, TILE]
        ];
        for (const [dc, dr, ex, ey, ew, eh] of edges) {
            if (isPath(c + dc, r + dr) || !inGrid(c + dc, r + dr)) continue;
            g.lineStyle(3.5, INK, 1);
            ctx.line(ex, ey, ex + ew, ey + eh);
        }
    }

    // the path runs on from each burrow, outside the field
    for (const wps of sim.map.paths) {
        const [sc, sr] = wps[0];
        if (sc >= 0) continue;
        const x = sc * TILE;
        const y = sr * TILE;
        g.fillStyle(COLORS.dirt, 1);
        ctx.fillRect(x, y, -x, TILE);
        g.lineStyle(10, COLORS.dirtEdge, 1);
        ctx.line(x, y, 0, y);
        ctx.line(x, y + TILE, 0, y + TILE);
        ctx.line(x, y, x, y + TILE);
        g.lineStyle(3.5, INK, 1);
        ctx.line(x, y, 0, y);
        ctx.line(x, y + TILE, 0, y + TILE);
        ctx.line(x, y, x, y + TILE);
    }

    // build slots
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (sim.grid[r][c] !== 0) continue;
            const x = c * TILE;
            const y = r * TILE;
            g.fillStyle(WHITE, 0.1);
            ctx.fillRounded(x + 6, y + 6, TILE - 12, TILE - 12, 12);
            g.lineStyle(2, 0x2f7a2a, 0.22);
            ctx.strokeRounded(x + 6, y + 6, TILE - 12, TILE - 12, 12);
        }
    }

    // scenery
    for (const [c, r, kind] of sim.map.decor) {
        if (sim.grid[r][c] !== 2) continue;
        const cx = { x: (c + 0.5) * TILE, y: (r + 0.5) * TILE };
        if (kind === 'tree') drawTree(cx, ctx, rnd);
        else if (kind === 'rock') drawRock(cx, ctx);
        else if (kind === 'pond') drawPond(cx, ctx);
        else drawBush(cx, ctx);
    }
}
