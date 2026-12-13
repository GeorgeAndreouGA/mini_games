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
// All map-space drawing is written for the landscape frame. In portrait the
// board is transposed (x and y swap), which this wrapper does for us.
export function makeCtx(g, portrait) {
    const X = (x, y) => (portrait ? y : x);
    const Y = (x, y) => (portrait ? x : y);
    return {
        g, portrait,
        pt: (x, y) => ({ x: X(x, y), y: Y(x, y) }),
        fillRect: (x, y, w, h) => (portrait ? g.fillRect(y, x, h, w) : g.fillRect(x, y, w, h)),
        strokeRect: (x, y, w, h) => (portrait ? g.strokeRect(y, x, h, w) : g.strokeRect(x, y, w, h)),
        fillRounded: (x, y, w, h, r) => (portrait ? g.fillRoundedRect(y, x, h, w, r) : g.fillRoundedRect(x, y, w, h, r)),
        strokeRounded: (x, y, w, h, r) => (portrait ? g.strokeRoundedRect(y, x, h, w, r) : g.strokeRoundedRect(x, y, w, h, r)),
        fillCircle: (x, y, r) => g.fillCircle(X(x, y), Y(x, y), r),
        strokeCircle: (x, y, r) => g.strokeCircle(X(x, y), Y(x, y), r),
        fillEllipse: (x, y, w, h) => (portrait ? g.fillEllipse(y, x, h, w) : g.fillEllipse(x, y, w, h)),
        strokeEllipse: (x, y, w, h) => (portrait ? g.strokeEllipse(y, x, h, w) : g.strokeEllipse(x, y, w, h)),
        line: (x1, y1, x2, y2) => g.lineBetween(X(x1, y1), Y(x1, y1), X(x2, y2), Y(x2, y2)),
        fillPoly: (pts) => g.fillPoints(pts.map(([x, y]) => ({ x: X(x, y), y: Y(x, y) })), true),
        strokePoly: (pts) => g.strokePoints(pts.map(([x, y]) => ({ x: X(x, y), y: Y(x, y) })), true)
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
function drawAphid(g, ph) {
    ink(g);
    for (let i = 0; i < 3; i++) {
        const x = 26 + i * 9;
        const o = (i + ph) % 2 ? 5 : -5;
        g.lineBetween(x, 40, x + o, 24);
        g.lineBetween(x, 40, x + o, 56);
    }
    g.lineBetween(60, 35, 72, 26);
    g.lineBetween(60, 45, 72, 54);
    g.fillStyle(0x8ee05c, 1);
    g.fillEllipse(36, 40, 44, 32);
    g.strokeEllipse(36, 40, 44, 32);
    g.fillStyle(0x6cc13f, 1);
    g.fillCircle(26, 44, 4);
    g.fillCircle(38, 49, 3);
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
    g.fillEllipse(30, 32, 16, 6);
}

function drawAnt(g, ph) {
    ink(g, 2.6);
    for (let i = 0; i < 3; i++) {
        const x = 32 + i * 4;
        const o = (i + ph) % 2 ? 6 : -6;
        g.lineBetween(x, 40, x + o, 25);
        g.lineBetween(x, 40, x + o, 55);
    }
    g.lineBetween(55, 36, 66, 28);
    g.lineBetween(66, 28, 72, 31);
    g.lineBetween(55, 44, 66, 52);
    g.lineBetween(66, 52, 72, 49);
    ink(g, 3);
    g.fillStyle(0xc9552b, 1);
    g.fillEllipse(19, 40, 24, 20);
    g.strokeEllipse(19, 40, 24, 20);
    g.fillCircle(35, 40, 7);
    g.strokeCircle(35, 40, 7);
    g.fillEllipse(50, 40, 18, 16);
    g.strokeEllipse(50, 40, 18, 16);
    g.fillStyle(WHITE, 1);
    g.fillCircle(53, 35, 3.2);
    g.fillCircle(53, 45, 3.2);
    g.fillStyle(INK, 1);
    g.fillCircle(54, 35, 1.5);
    g.fillCircle(54, 45, 1.5);
    g.fillStyle(WHITE, 0.4);
    g.fillEllipse(16, 34, 10, 4);
}

function drawBeetle(g, ph) {
    ink(g);
    for (let i = 0; i < 3; i++) {
        const x = 22 + i * 12;
        const o = (i + ph) % 2 ? 5 : -5;
        g.lineBetween(x, 40, x + o, 18);
        g.lineBetween(x, 40, x + o, 62);
    }
    g.fillStyle(0x3f6fe0, 1);
    g.fillEllipse(34, 40, 54, 46);
    g.strokeEllipse(34, 40, 54, 46);
    g.lineBetween(10, 40, 58, 40);
    g.lineStyle(2, INK, 0.7);
    g.lineBetween(22, 22, 22, 58);
    g.lineBetween(40, 20, 40, 60);
    g.fillStyle(0x86a8ff, 0.55);
    g.fillEllipse(32, 28, 26, 8);
    g.fillEllipse(32, 52, 26, 6);
    ink(g);
    g.fillStyle(0x223d8f, 1);
    g.fillCircle(62, 40, 9);
    g.strokeCircle(62, 40, 9);
    g.fillStyle(WHITE, 1);
    g.fillCircle(65, 35, 3);
    g.fillCircle(65, 45, 3);
    g.fillStyle(INK, 1);
    g.fillCircle(66, 35, 1.4);
    g.fillCircle(66, 45, 1.4);
}

function drawWasp(g, ph) {
    ink(g, 2.6);
    for (let i = 0; i < 2; i++) {
        const x = 36 + i * 6;
        g.lineBetween(x, 40, x + (ph ? 4 : -4), 24);
        g.lineBetween(x, 40, x + (ph ? -4 : 4), 56);
    }
    // wings (flap)
    const wh = ph ? 10 : 15;
    g.fillStyle(0xdff6ff, 0.75);
    g.fillEllipse(36, 40 - 16, 26, wh);
    g.fillEllipse(36, 40 + 16, 26, wh);
    g.lineStyle(2, INK, 0.8);
    g.strokeEllipse(36, 40 - 16, 26, wh);
    g.strokeEllipse(36, 40 + 16, 26, wh);
    ink(g);
    g.fillStyle(0xffd23f, 1);
    g.fillEllipse(24, 40, 34, 24);
    g.strokeEllipse(24, 40, 34, 24);
    g.fillStyle(INK, 1);
    g.fillRect(14, 31, 5, 18);
    g.fillRect(24, 29, 5, 22);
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
    g.fillTriangle(7, 40, 14, 36, 14, 44);
}

function drawSnail(g, ph) {
    ink(g);
    g.fillStyle(0xcfe69a, 1);
    const sq = ph ? 3 : 0;
    g.fillEllipse(34, 42, 58 + sq, 22);
    g.strokeEllipse(34, 42, 58 + sq, 22);
    g.fillCircle(60, 40, 10);
    g.strokeCircle(60, 40, 10);
    g.lineBetween(62, 33, 72, 24);
    g.lineBetween(62, 47, 72, 56);
    g.fillStyle(WHITE, 1);
    g.fillCircle(72, 24, 4);
    g.fillCircle(72, 56, 4);
    g.strokeCircle(72, 24, 4);
    g.strokeCircle(72, 56, 4);
    g.fillStyle(INK, 1);
    g.fillCircle(73, 24, 1.8);
    g.fillCircle(73, 56, 1.8);
    // shell
    g.fillStyle(0xff9a4a, 1);
    g.fillCircle(30, 40, 19);
    g.strokeCircle(30, 40, 19);
    g.lineStyle(2.5, INK, 0.85);
    g.strokeCircle(30, 40, 12);
    g.strokeCircle(30, 40, 5.5);
    g.fillStyle(WHITE, 0.4);
    g.fillEllipse(23, 30, 12, 6);
}

function drawStag(g, ph) {
    ink(g, 4);
    for (let i = 0; i < 3; i++) {
        const x = 30 + i * 16;
        const o = (i + ph) % 2 ? 7 : -7;
        g.lineBetween(x, 56, x + o, 24);
        g.lineBetween(x, 56, x + o, 88);
    }
    g.fillStyle(0x8a2424, 1);
    g.fillEllipse(48, 56, 78, 66);
    g.strokeEllipse(48, 56, 78, 66);
    g.lineBetween(12, 56, 82, 56);
    g.lineStyle(3, INK, 0.7);
    g.lineBetween(30, 28, 30, 84);
    g.lineBetween(54, 26, 54, 86);
    g.fillStyle(0xd35a52, 0.6);
    g.fillEllipse(44, 38, 40, 10);
    g.fillEllipse(44, 74, 40, 8);
    ink(g, 4);
    g.fillStyle(0x4a1414, 1);
    g.fillCircle(88, 56, 15);
    g.strokeCircle(88, 56, 15);
    // mandibles
    g.fillStyle(0x6b1c1c, 1);
    g.fillPoints([{ x: 96, y: 46 }, { x: 112, y: 36 }, { x: 108, y: 48 }, { x: 98, y: 54 }], true);
    g.strokePoints([{ x: 96, y: 46 }, { x: 112, y: 36 }, { x: 108, y: 48 }, { x: 98, y: 54 }], true);
    g.fillPoints([{ x: 96, y: 66 }, { x: 112, y: 76 }, { x: 108, y: 64 }, { x: 98, y: 58 }], true);
    g.strokePoints([{ x: 96, y: 66 }, { x: 112, y: 76 }, { x: 108, y: 64 }, { x: 98, y: 58 }], true);
    g.fillStyle(0xffe14d, 1);
    g.fillCircle(92, 49, 4.2);
    g.fillCircle(92, 63, 4.2);
    g.fillStyle(INK, 1);
    g.fillCircle(93.5, 49, 2);
    g.fillCircle(93.5, 63, 2);
    // crown
    const crown = [{ x: 74, y: 44 }, { x: 80, y: 30 }, { x: 85, y: 40 }, { x: 91, y: 26 }, { x: 96, y: 40 }, { x: 101, y: 30 }, { x: 102, y: 46 }];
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

function drawSlingHead(g) {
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
    g.lineBetween(54, 17, 30, 32);
    g.lineBetween(54, 47, 30, 32);
    g.fillStyle(0x9aa3ad, 1);
    g.fillCircle(30, 32, 6);
    ink(g, 2.5);
    g.strokeCircle(30, 32, 6);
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
    // a little bee
    g.fillStyle(0xffe14d, 1);
    g.fillEllipse(44, 18, 9, 7);
    g.fillStyle(INK, 1);
    g.fillRect(43, 15, 1.6, 7);
    g.fillRect(46, 15, 1.6, 7);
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

const TOWER_ART = {
    sling: [drawSlingBase, drawSlingHead],
    honey: [drawHoneyBase, drawHoneyHead],
    pepper: [drawPepperBase, drawPepperHead],
    hawk: [drawHawkBase, drawHawkHead]
};

// ── Prize pumpkin (the thing being defended) ──────────────────────────────
function drawPumpkin(g, mood) {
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
    g.fillStyle(0xffe14d, 1);
    g.fillTriangle(40, 40, 49, 40, 44, 49);
    g.fillTriangle(59, 40, 68, 40, 64, 49);
    g.lineStyle(2.5, INK, 1);
    g.strokeTriangle(40, 40, 49, 40, 44, 49);
    g.strokeTriangle(59, 40, 68, 40, 64, 49);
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
        for (let ph = 0; ph < 2; ph++) tex(scene, 'bug_' + type + ph, w, h, (g) => fn(g, ph));
    }
    for (const [type, [base, head]] of Object.entries(TOWER_ART)) {
        tex(scene, 'tb_' + type, 80, 80, base);
        tex(scene, 'th_' + type, 64, 64, head);
    }
    for (let m = 0; m < 3; m++) tex(scene, 'pumpkin' + m, 108, 90, (g) => drawPumpkin(g, m));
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

export function drawGarden(g, sim, portrait, mapSeed) {
    g.clear();
    const ctx = makeCtx(g, portrait);
    const rnd = mulberry32(mapSeed * 977 + 31);
    const path = pathSet(sim);
    const W = COLS * TILE;
    const H = ROWS * TILE;

    // grass
    g.fillStyle(COLORS.grass, 1);
    ctx.fillRect(0, 0, W, H);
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
