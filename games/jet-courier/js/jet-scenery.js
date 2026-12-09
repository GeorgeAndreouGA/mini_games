// Jet Courier retro art: every texture here is pixel art made once at start-up.
//
// The game renders to a 400x225 canvas (half of the 800x450 game space) that the browser
// scales up with nearest-neighbour. So one art pixel below is `PX` (2) game-space units:
// textures are authored 1:1 in art pixels and shown at scale PX.

export const PX = 2;

// A small, fixed palette (PICO-8 flavoured) shared by every sprite.
export const P = {
    ink: '#14112b', navy: '#1d2b53', plum: '#7e2553', green: '#00a152', brown: '#ab5236',
    wood: '#5a2d1a', dgray: '#5f574f', lgray: '#c2c3c7', white: '#fff1e8', red: '#ff004d',
    orange: '#ffa300', yellow: '#ffec27', lime: '#00e436', blue: '#29adff', lav: '#83769c',
    pink: '#ff77a8', peach: '#ffccaa', tan: '#e0a860', cyan: '#7df9ff'
};
export const NUM = {};
for (const k in P) NUM[k] = parseInt(P[k].slice(1), 16);

// Sky stages of a run: day, sunset, dusk, night. Colours are listed top to bottom.
export const STAGES = [
    { id: 'day', name: 'DAY', sky: ['#3d8fe5', '#559fee', '#70b3f3', '#8cc5f7', '#aed8fa', '#d2ecfd'],
      far: '#9dbbe6', mid: '#6f8fc8', near: '#46598f', lit: '#dff0ff', litChance: 0, cloud: 0xffffff,
      road: 0xffffff, sun: { fill: '#fff6c8', ring: '#ffec27', r: 11 }, stars: false },
    { id: 'sunset', name: 'SUNSET', sky: ['#b8430a', '#dd5a0e', '#f77c1d', '#ff9d3f', '#ffc067', '#ffe0a0'],
      far: '#e0925f', mid: '#b5604a', near: '#6b3040', lit: '#ffe08a', litChance: 0.12, cloud: 0xffd2a0,
      road: 0xd9b0a0, sun: { fill: '#ffe9a0', ring: '#ff7a1a', r: 13 }, stars: false },
    { id: 'dusk', name: 'DUSK', sky: ['#2c1260', '#4a1d7c', '#7a2a8c', '#b23d86', '#e4607a', '#ff9a78'],
      far: '#8a4a86', mid: '#5d2f70', near: '#34194d', lit: '#ffd75e', litChance: 0.4, cloud: 0xd98ab8,
      road: 0x9c88b8, sun: { fill: '#ffc0d0', ring: '#ff5c8a', r: 12 }, stars: true },
    { id: 'night', name: 'NIGHT', sky: ['#05061a', '#090e2e', '#0f1848', '#162360', '#1e3078', '#2a3f8c'],
      far: '#1d2a5e', mid: '#131c47', near: '#0b1030', lit: '#ffec27', litChance: 0.55, cloud: 0x3a4a8c,
      road: 0x6c78b8, sun: { fill: '#eef3ff', ring: '#b9c6ee', r: 10, moon: true }, stars: true }
];

/* ---------- helpers ---------- */

function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16;
    let g = (n >> 8) & 255;
    let b = n & 255;
    if (f < 1) { r *= f; g *= f; b *= f; } else { const t = f - 1; r += (255 - r) * t; g += (255 - g) * t; b += (255 - b) * t; }
    const h = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return '#' + h(r) + h(g) + h(b);
}

function canvasTex(scene, key, w, h, draw) {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const tex = scene.textures.createCanvas(key, w, h);
    const c = tex.context;
    c.imageSmoothingEnabled = false;
    draw(c, w, h);
    tex.refresh();
    return tex;
}

function R(c, col, x, y, w, h) { c.fillStyle = col; c.fillRect(x, y, w, h); }

// Filled disc, one row at a time so the edge stays on the pixel grid.
function disc(c, col, cx, cy, r) {
    c.fillStyle = col;
    for (let dy = -r; dy <= r; dy++) {
        const dx = Math.floor(Math.sqrt(r * r - dy * dy + r * 0.45));
        c.fillRect(cx - dx, cy + dy, dx * 2 + 1, 1);
    }
}

function ellipse(c, col, cx, cy, rx, ry) {
    c.fillStyle = col;
    for (let dy = -ry; dy <= ry; dy++) {
        const dx = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry + 0.3))) + 0.3);
        c.fillRect(cx - dx, cy + dy, dx * 2 + 1, 1);
    }
}

// Give every sprite the classic 1px dark outline (4-neighbour dilation).
function outline(c, w, h, col) {
    const src = c.getImageData(0, 0, w, h);
    const out = c.createImageData(w, h);
    out.data.set(src.data);
    const n = parseInt(col.slice(1), 16);
    const or = n >> 16;
    const og = (n >> 8) & 255;
    const ob = n & 255;
    const a = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : src.data[(y * w + x) * 4 + 3]);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (a(x, y) > 0) continue;
            if (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1)) {
                const i = (y * w + x) * 4;
                out.data[i] = or; out.data[i + 1] = og; out.data[i + 2] = ob; out.data[i + 3] = 255;
            }
        }
    }
    c.putImageData(out, 0, 0);
}

function sprite(scene, key, w, h, draw) {
    return canvasTex(scene, key, w, h, (c) => { draw(c); outline(c, w, h, P.ink); });
}

/* ---------- sprites ---------- */

// Courier, facing right. Local box ~19x28, drawn with a 4/3 px margin for the outline.
const COURIER_W = 28;
const COURIER_H = 34;
export const COURIER = { w: COURIER_W, h: COURIER_H, ox: 13.5 / COURIER_W, oy: 30 / COURIER_H, nozzle: { x: -14, y: -10 } };

function leg(c, tx, len) {
    R(c, '#2f6fdb', tx, 19, 3, len);
    R(c, '#1f4fa8', tx, 19, 1, len);
    R(c, P.wood, tx, 19 + len, 5, 2);
}

function courierBody(c, face) {
    // jetpack
    R(c, P.lgray, 0, 8, 5, 11);
    R(c, P.white, 1, 9, 1, 8);
    R(c, P.dgray, 4, 9, 1, 9);
    R(c, P.red, 0, 8, 5, 1);
    R(c, P.dgray, 0, 19, 5, 2);
    R(c, P.orange, 1, 21, 3, 1);
    R(c, P.brown, 5, 10, 2, 1);
    // torso
    R(c, P.orange, 5, 10, 9, 9);
    R(c, '#c8640a', 5, 16, 9, 1);
    R(c, P.white, 5, 13, 9, 1);
    R(c, P.brown, 5, 17, 9, 2);
    R(c, P.yellow, 9, 17, 2, 2);
    // head
    R(c, P.peach, 8, 4, 7, 7);
    R(c, '#e8a07c', 8, 9, 7, 2);
    R(c, '#b04a3a', 12, 9, 2, 1);
    R(c, P.peach, 15, 6, 1, 2);
    if (face === 'x') {
        R(c, P.ink, 11, 5, 1, 1); R(c, P.ink, 13, 5, 1, 1);
        R(c, P.ink, 12, 6, 1, 1);
        R(c, P.ink, 11, 7, 1, 1); R(c, P.ink, 13, 7, 1, 1);
    } else {
        R(c, P.ink, 12, 6, 1, 2);
    }
    // cap
    R(c, P.red, 7, 0, 8, 4);
    R(c, P.red, 14, 3, 3, 1);
    R(c, '#b00030', 7, 3, 2, 1);
    R(c, P.white, 10, 1, 2, 1);
    // arm + parcel held in front
    R(c, P.orange, 9, 11, 4, 3);
    R(c, P.tan, 12, 11, 7, 7);
    R(c, '#a87038', 12, 17, 7, 1);
    R(c, P.red, 15, 11, 1, 7);
    R(c, P.red, 12, 14, 7, 1);
    R(c, P.peach, 12, 12, 2, 2);
}

// Scooter with the courier riding it: origin is the midpoint between the wheels, on the ground.
export const SCOOTER = { w: 40, h: 38, ox: 17.5 / 40, oy: 34 / 38 };

const RUN_LEGS = [
    [[5, 3], [10, 6]],
    [[7, 6], [9, 4]],
    [[10, 3], [5, 6]],
    [[9, 6], [7, 4]]
];

function buildCourier(scene) {
    const mk = (key, draw) => sprite(scene, key, COURIER_W, COURIER_H, (c) => { c.translate(4, 3); draw(c); });
    RUN_LEGS.forEach((legs, i) => mk('jc-c-run' + i, (c) => {
        // back leg first, so the front leg overlaps it
        leg(c, legs[0][0], legs[0][1]); leg(c, legs[1][0], legs[1][1]);
        courierBody(c);
    }));
    [0, 1].forEach((i) => mk('jc-c-fly' + i, (c) => {
        R(c, '#2f6fdb', 5, 19, 4, 3 + i); R(c, P.wood, 2, 21 + i, 5, 2);
        R(c, '#2f6fdb', 9, 19, 3, 3); R(c, P.wood, 7, 22 - i, 5, 2);
        courierBody(c);
    }));
    mk('jc-c-fall', (c) => {
        leg(c, 6, 5); leg(c, 10, 4);
        courierBody(c);
        R(c, P.orange, 9, 7, 3, 4); R(c, P.peach, 9, 5, 3, 2);
    });
    [0, 1].forEach((i) => mk('jc-c-hit' + i, (c) => {
        R(c, '#2f6fdb', 3, 19, 3, 4); R(c, P.wood, 1, 22 + i, 4, 2);
        R(c, '#2f6fdb', 12, 19, 3, 4); R(c, P.wood, 14, 22 - i, 4, 2);
        courierBody(c, 'x');
    }));

    // jetpack flame, three flicker frames (tip points down)
    [10, 14, 8].forEach((len, i) => canvasTex(scene, 'jc-flame' + i, 9, 16, (c) => {
        for (let y = 0; y < len; y++) {
            const t = y / len;
            const w = Math.max(1, Math.round(7 * (1 - t * 0.9)));
            R(c, t > 0.7 ? P.red : P.orange, 4 - (w >> 1), y, w, 1);
            const w2 = Math.max(1, Math.round(4 * (1 - t * 1.1)));
            if (t < 0.85) R(c, P.yellow, 4 - (w2 >> 1), y, w2, 1);
            if (y < 3) R(c, P.white, 3, y, 3, 1);
        }
    }));
}

function buildEnemies(scene) {
    // drone: red eye, whirring rotor (two frames)
    [0, 1].forEach((i) => sprite(scene, 'jc-drone' + i, 28, 22, (c) => {
        c.translate(3, 2);
        R(c, P.dgray, i ? 8 : 2, 0, i ? 8 : 20, 1);
        R(c, P.dgray, 10, 1, 2, 2);
        R(c, P.lgray, 3, 3, 16, 7);
        R(c, P.white, 4, 3, 13, 1);
        R(c, P.dgray, 3, 8, 16, 2);
        R(c, P.red, 1, 5, 2, 3); R(c, P.red, 19, 5, 2, 3);
        R(c, P.ink, 5, 4, 6, 4);
        R(c, P.red, 6, 5, 4, 2);
        R(c, P.white, 6, 5, 1, 1);
        R(c, P.dgray, 2, 11, 18, 1); R(c, P.dgray, 5, 10, 1, 1); R(c, P.dgray, 16, 10, 1, 1);
    }));

    // rocket, nose to the left; two flame frames behind it
    sprite(scene, 'jc-rocket', 34, 13, (c) => {
        c.translate(2, 2);
        R(c, P.white, 5, 2, 18, 5);
        R(c, P.lgray, 5, 5, 18, 2);
        R(c, P.red, 12, 2, 3, 5);
        R(c, P.red, 2, 3, 3, 3); R(c, P.red, 4, 2, 1, 5); R(c, P.red, 1, 4, 1, 1);
        R(c, P.dgray, 21, 0, 5, 2); R(c, P.dgray, 21, 7, 5, 2);
        R(c, P.dgray, 23, 2, 2, 5);
    });
    [12, 8].forEach((len, i) => canvasTex(scene, 'jc-rflame' + i, 16, 7, (c) => {
        for (let x = 0; x < len; x++) {
            const t = x / len;
            const h = Math.max(1, Math.round(5 * (1 - t * 0.85)));
            R(c, t > 0.7 ? P.red : P.orange, x, 3 - (h >> 1), 1, h);
            const h2 = Math.max(1, Math.round(3 * (1 - t * 1.1)));
            if (t < 0.8) R(c, P.yellow, x, 3 - (h2 >> 1), 1, h2);
        }
    }));

    // electric barrier heads
    [0, 1].forEach((i) => sprite(scene, 'jc-emit' + i, 15, 15, (c) => {
        c.translate(1, 1);
        disc(c, '#8a8fa6', 6, 6, 5);
        disc(c, '#6b6f86', 7, 7, 4);
        disc(c, '#8a8fa6', 5, 5, 3);
        R(c, '#e6e9f5', 3, 3, 2, 1);
        R(c, i ? P.white : P.cyan, 5, 5, 3, 3);
        R(c, P.white, 6, 6, 1, 1);
    }));
}

function buildPickups(scene) {
    // coin: four spin frames (the third is edge-on)
    [10, 8, 3, 8].forEach((w, i) => sprite(scene, 'jc-coin' + i, 12, 12, (c) => {
        c.translate(1, 1);
        if (w === 3) {
            R(c, P.orange, 4, 1, 3, 8);
            R(c, P.yellow, 5, 1, 1, 8);
            R(c, P.orange, 5, 0, 1, 1); R(c, P.orange, 5, 9, 1, 1);
            return;
        }
        ellipse(c, P.orange, 5, 5, w / 2, 5);
        ellipse(c, P.yellow, 4, 4, Math.max(1, w / 2 - 1), 4);
        R(c, P.white, 2, 2, 1, 2);
        R(c, P.orange, 4, 4, 2, 2);
    }));

    const tile = (key, col, icon) => sprite(scene, key, 22, 22, (c) => {
        c.translate(2, 2);
        R(c, P.white, 1, 0, 16, 18); R(c, P.white, 0, 1, 18, 16);
        c.strokeStyle = col; c.lineWidth = 1;
        c.strokeRect(1.5, 1.5, 15, 15);
        icon(c);
    });
    tile('jc-pu-shield', P.blue, (c) => {
        R(c, P.blue, 5, 4, 8, 5); R(c, P.blue, 5, 9, 8, 2); R(c, P.blue, 6, 11, 6, 2);
        R(c, P.blue, 7, 13, 4, 1); R(c, P.blue, 8, 14, 2, 1);
        R(c, P.white, 6, 5, 2, 3);
        R(c, P.navy, 5, 4, 8, 1);
    });
    tile('jc-pu-magnet', P.pink, (c) => {
        R(c, P.red, 6, 4, 6, 2); R(c, P.red, 4, 5, 3, 2); R(c, P.red, 11, 5, 3, 2);
        R(c, P.red, 4, 7, 3, 4); R(c, P.red, 11, 7, 3, 4);
        R(c, P.lgray, 4, 11, 3, 3); R(c, P.lgray, 11, 11, 3, 3);
        R(c, P.white, 5, 6, 1, 4);
    });

    // rocket warning sign (yellow, then red once locked on)
    [[P.yellow, P.ink], [P.red, P.white]].forEach(([col, mark], i) => sprite(scene, 'jc-warn' + i, 22, 22, (c) => {
        c.translate(2, 2);
        disc(c, col, 9, 9, 8);
        R(c, mark, 8, 4, 2, 7);
        R(c, mark, 8, 13, 2, 2);
    }));
}


// Draw a small pixel glyph from '#' rows.
function glyph(c, rows, x, y, col) {
    c.fillStyle = col;
    rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') c.fillRect(x + i, y + j, 1, 1); });
}
const STAR5 = ['..#..', '.###.', '#####', '.###.', '.#.#.'];
const BOLT = ['...##', '..##.', '.###.', '.####', '...#.', '..#..', '.#...'];

function buildRides(scene) {
    // ride crate: wooden box with a "?" panel; the ride inside is a surprise
    sprite(scene, 'jc-crate', 26, 26, (c) => {
        c.translate(2, 2);
        R(c, '#c8863f', 0, 0, 22, 22);
        R(c, '#e0a860', 0, 0, 22, 2);
        R(c, '#8a5a28', 0, 20, 22, 2);
        R(c, '#8a5a28', 0, 0, 2, 22); R(c, '#8a5a28', 20, 0, 2, 22);
        R(c, P.blue, 5, 4, 12, 14);
        R(c, '#1f6fb5', 5, 16, 12, 2);
        glyph(c, ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..'], 8, 6, P.white);
    });
    // lucky token: purple coin with a star, for the bonus spin
    sprite(scene, 'jc-token', 20, 20, (c) => {
        c.translate(1, 1);
        disc(c, '#7a2ee0', 8, 8, 8);
        disc(c, '#b46cff', 8, 8, 6);
        glyph(c, STAR5, 6, 6, P.white);
    });
    sprite(scene, 'jc-star', 14, 14, (c) => {
        c.translate(1, 1);
        glyph(c, STAR5, 3, 3, P.yellow);
        R(c, P.orange, 4, 7, 3, 1);
    });
    sprite(scene, 'jc-bolt', 14, 14, (c) => {
        c.translate(1, 1);
        glyph(c, BOLT, 3, 2, P.yellow);
    });

    // scooter with rider: 0/1 spin the wheels, 2 is the in-air pose
    [0, 1, 2].forEach((i) => sprite(scene, 'jc-sc' + i, SCOOTER.w, SCOOTER.h, (c) => {
        c.translate(4, 3);
        // body, deck and front stem
        R(c, P.blue, 3, 22, 21, 3);
        R(c, P.white, 3, 22, 21, 1);
        R(c, '#1f6fb5', 3, 24, 21, 1);
        R(c, P.blue, 0, 20, 5, 4);
        R(c, P.lgray, 22, 12, 2, 11);
        R(c, P.dgray, 20, 11, 5, 2);
        R(c, P.yellow, 24, 20, 2, 3);
        // wheels
        for (const wx of [6, 21]) {
            disc(c, '#3a3e5c', wx, 27, 4);
            disc(c, P.lgray, wx, 27, 1);
            if (i === 1) R(c, P.lgray, wx - 3, 27, 7, 1);
            else R(c, P.lgray, wx, 24, 1, 7);
        }
        // rider: back, head, parcel and bent legs resting on the deck
        courierBody(c);
        R(c, '#2f6fdb', 7, 19, 7, 3);
        R(c, P.wood, 12, 21, 4, 2);
    }));
}

function buildLasers(scene) {
    // wall emitters the laser beams shoot out of; the second frame is lit
    [0, 1].forEach((i) => sprite(scene, 'jc-lcap' + i, 14, 30, (c) => {
        c.translate(1, 1);
        R(c, '#5a5f7a', 0, 0, 10, 26);
        R(c, '#8a8fa6', 0, 0, 10, 2);
        R(c, '#3a3e5c', 8, 0, 2, 26);
        R(c, i ? P.red : '#7a0030', 2, 8, 6, 10);
        R(c, i ? P.white : P.red, 4, 11, 2, 4);
        R(c, P.yellow, 1, 4, 1, 1); R(c, P.yellow, 1, 21, 1, 1);
    }));
}

const WALKERS = [
    { shirt: '#ff77a8', hair: '#5a2d1a', pants: '#1d2b53' },
    { shirt: '#00a152', hair: '#14112b', pants: '#5f574f' },
    { shirt: '#8a4dff', hair: '#e0a860', pants: '#1d2b53' }
];
function buildWalkers(scene) {
    WALKERS.forEach((w, k) => [0, 1, 2].forEach((f) => sprite(scene, 'jc-w' + k + f, 14, 20, (c) => {
        c.translate(2, 2);
        R(c, P.peach, 2, 2, 4, 4);
        R(c, w.hair, 2, 1, 4, 2);
        R(c, w.shirt, 1, 6, 6, 6);
        R(c, w.pants, f === 1 ? 2 : 1, 12, 2, 5);
        R(c, w.pants, f === 1 ? 4 : 5, 12, 2, 5);
        R(c, P.wood, f === 1 ? 2 : 1, 16, 3, 1);
        R(c, P.wood, f === 1 ? 4 : 5, 16, 3, 1);
        if (f === 2) { R(c, w.shirt, 7, 2, 2, 5); R(c, P.peach, 7, 1, 2, 2); } else R(c, w.shirt, 0, 7, 1, 4);
    })));
}

/* ---------- scenery ---------- */

let SKY_W = 400; // art pixels; widened on wide phone screens (see buildScenery)
const FLOOR_ART = 200; // game FLOOR (400) in art pixels
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function buildSky(scene, st, i) {
    canvasTex(scene, 'jc-sky' + i, SKY_W, FLOOR_ART, (c) => {
        const n = st.sky.length;
        const bandH = FLOOR_ART / n;
        const Z = 7; // dither zone between two bands
        for (let y = 0; y < FLOOR_ART; y++) {
            const b = Math.min(n - 1, Math.floor(y / bandH));
            const edge = (b + 1) * bandH;
            for (let x = 0; x < SKY_W; x++) {
                let col = st.sky[b];
                if (b < n - 1 && y > edge - Z) {
                    const t = (y - (edge - Z) + 0.5) / Z;
                    if (BAYER[(y & 3) * 4 + (x & 3)] / 16 < t) col = st.sky[b + 1];
                }
                c.fillStyle = col;
                c.fillRect(x, y, 1, 1);
            }
        }
    });
    // sun / moon
    const s = st.sun;
    canvasTex(scene, 'jc-sun' + i, 34, 34, (c) => {
        disc(c, s.ring, 17, 17, s.r + 1);
        disc(c, s.fill, 17, 17, s.r - 2);
        if (s.moon) {
            R(c, '#b9c6ee', 14, 12, 3, 2); R(c, '#b9c6ee', 20, 18, 2, 2); R(c, '#b9c6ee', 13, 20, 2, 2);
        }
    });
}

function buildStars(scene) {
    const rng = mulberry(77);
    const stars = [];
    for (let k = 0, n = Math.round(70 * SKY_W / 400); k < n; k++) stars.push({ x: Math.floor(rng() * SKY_W), y: Math.floor(rng() * 150), big: rng() < 0.12, tw: rng() < 0.3 });
    ['a', 'b'].forEach((v) => canvasTex(scene, 'jc-stars-' + v, SKY_W, 160, (c) => {
        for (const s of stars) {
            if (s.tw && ((v === 'a') === (s.x % 2 === 0))) continue; // twinkling stars alternate
            R(c, s.big ? P.white : '#b9c6ee', s.x, s.y, 1, 1);
            if (s.big) { R(c, '#b9c6ee', s.x - 1, s.y, 3, 1); R(c, '#b9c6ee', s.x, s.y - 1, 1, 3); }
        }
    }));
}

function buildClouds(scene) {
    const shapes = [
        [[12, 15, 8], [24, 11, 11], [38, 13, 9], [50, 16, 7]],
        [[10, 15, 7], [21, 12, 9], [33, 15, 8]],
        [[12, 16, 9], [26, 11, 12], [42, 13, 10], [55, 16, 8], [66, 17, 6]]
    ];
    shapes.forEach((discs, k) => canvasTex(scene, 'jc-cloud' + k, 76, 30, (c) => {
        for (const [x, y, r] of discs) disc(c, '#b8c4dc', x, y + 2, r);
        for (const [x, y, r] of discs) disc(c, '#ffffff', x, y, r);
        c.clearRect(0, 22, 76, 8);
    }));
}

function genLayer(rng, W, o) {
    const list = [];
    let x = 0;
    while (x < W) {
        let w = o.minW + Math.floor(rng() * (o.maxW - o.minW + 1));
        if (W - x - w < o.minW) w = W - x;
        const roof = rng();
        list.push({
            x, w, h: o.minH + Math.floor(rng() * (o.maxH - o.minH + 1)),
            roof: roof < 0.2 ? 'ant' : roof < 0.45 ? 'step' : roof < 0.6 ? 'tank' : 'flat',
            ant: 5 + Math.floor(rng() * 8), step: 3 + Math.floor(rng() * 5),
            sign: rng(), wins: Array.from({ length: 160 }, rng)
        });
        x += w;
    }
    return list;
}

function drawBuilding(c, b, H, o, col, st) {
    const top = H - b.h;
    const hi = shade(col, 1.18);
    const lo = shade(col, 0.8);
    R(c, col, b.x, top, b.w, b.h);
    R(c, hi, b.x, top, b.w, 1);
    R(c, hi, b.x, top, 1, b.h);
    R(c, lo, b.x + b.w - 2, top, 2, b.h);
    // roof furniture
    if (b.roof === 'ant') {
        const ax = b.x + (b.w >> 1);
        R(c, lo, ax, top - b.ant, 1, b.ant);
        if (o.blink) R(c, P.red, ax, top - b.ant - 1, 1, 1);
    } else if (b.roof === 'step' && b.w > 18) {
        const sw = b.w - 10;
        R(c, col, b.x + 4, top - b.step, sw, b.step);
        R(c, hi, b.x + 4, top - b.step, sw, 1);
        R(c, lo, b.x + 4 + sw - 2, top - b.step, 2, b.step);
    } else if (b.roof === 'tank' && b.w > 16) {
        const tx = b.x + 4;
        R(c, lo, tx, top - 5, 1, 5); R(c, lo, tx + 6, top - 5, 1, 5);
        R(c, shade(col, 1.05), tx - 1, top - 9, 9, 5);
        R(c, hi, tx - 1, top - 9, 9, 1);
    }
    // windows
    const glass = st.id === 'day' || st.id === 'sunset' ? shade(col, 1.2) : shade(col, 0.72);
    let k = 0;
    const bottom = o.shops ? H - 12 : H - 3;
    for (let wy = top + o.gy; wy + o.wh <= bottom; wy += o.wh + o.gy) {
        for (let wx = b.x + o.gx; wx + o.ww <= b.x + b.w - o.gx - 1; wx += o.ww + o.gx) {
            const r = b.wins[k++ % b.wins.length];
            R(c, r < st.litChance ? st.lit : glass, wx, wy, o.ww, o.wh);
        }
    }
    if (o.shops) {
        // shopfront: awning in two colours, a lit window and a door
        const awn = [[P.red, P.white], [P.blue, P.white], [P.green, P.white], [P.orange, P.white]][Math.floor(b.sign * 4) % 4];
        for (let ax = b.x; ax < b.x + b.w - 2; ax += 3) R(c, awn[((ax - b.x) / 3) & 1], ax, H - 12, 3, 3);
        R(c, shade(col, 0.55), b.x, H - 9, b.w, 9);
        R(c, st.litChance > 0.2 ? st.lit : shade(col, 1.35), b.x + 3, H - 8, 7, 5);
        R(c, shade(col, 0.4), b.x + b.w - 9, H - 8, 5, 8);
    }
}

function buildLayers(scene) {
    const spec = {
        far: { W: 512, H: 88, minW: 16, maxW: 34, minH: 30, maxH: 80, ww: 1, wh: 2, gx: 2, gy: 2, seed: 11, base: 'far' },
        mid: { W: 512, H: 70, minW: 22, maxW: 44, minH: 26, maxH: 66, ww: 2, wh: 3, gx: 2, gy: 3, seed: 23, base: 'mid', blink: true },
        near: { W: 512, H: 48, minW: 28, maxW: 52, minH: 24, maxH: 44, ww: 3, wh: 3, gx: 3, gy: 3, seed: 37, base: 'near', shops: true }
    };
    const out = {};
    for (const key of Object.keys(spec)) {
        const o = spec[key];
        const blds = genLayer(mulberry(o.seed), o.W, o);
        out[key] = { w: o.W, h: o.H };
        // street lamps stand on the near layer
        const lamps = [];
        if (key === 'near') for (let x = 36; x < o.W; x += 128) lamps.push(x);
        STAGES.forEach((st, i) => canvasTex(scene, 'jc-' + key + i, o.W, o.H, (c) => {
            for (const b of blds) drawBuilding(c, b, o.H, o, st[o.base], st);
            for (const lx of lamps) {
                R(c, '#2a2f4a', lx, o.H - 30, 1, 30);
                R(c, '#2a2f4a', lx, o.H - 30, 5, 1);
                R(c, st.litChance > 0.2 ? P.yellow : '#9aa0b8', lx + 3, o.H - 29, 4, 2);
            }
        }));
    }
    return out;
}

function buildRoad(scene) {
    canvasTex(scene, 'jc-road', 32, 26, (c) => {
        R(c, P.lgray, 0, 0, 32, 2);
        R(c, P.white, 0, 0, 32, 1);
        R(c, P.dgray, 0, 2, 32, 2);
        R(c, '#3a3e5c', 0, 4, 32, 22);
        R(c, '#2e324e', 0, 22, 32, 4);
        R(c, P.yellow, 4, 13, 14, 2);
        R(c, '#454a6c', 3, 7, 2, 1); R(c, '#454a6c', 22, 9, 3, 1); R(c, '#454a6c', 12, 19, 2, 1); R(c, '#2e324e', 26, 17, 3, 1);
    });
}

export function buildScenery(scene, worldW) {
    if (worldW) SKY_W = Math.max(400, Math.round(worldW / PX));
    canvasTex(scene, 'jc-px', 1, 1, (c) => R(c, '#ffffff', 0, 0, 1, 1));
    buildCourier(scene);
    buildEnemies(scene);
    buildPickups(scene);
    buildRides(scene);
    buildLasers(scene);
    buildWalkers(scene);
    buildStars(scene);
    buildClouds(scene);
    STAGES.forEach((st, i) => buildSky(scene, st, i));
    const layers = buildLayers(scene);
    buildRoad(scene);
    return {
        FAR_H: layers.far.h * PX, MID_H: layers.mid.h * PX, NEAR_H: layers.near.h * PX, ROAD_H: 26 * PX,
        FAR_W: layers.far.w, MID_W: layers.mid.w, NEAR_W: layers.near.w
    };
}
