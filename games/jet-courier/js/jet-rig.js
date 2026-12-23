// The courier, the scooter rider and the pavement commuters, drawn as jointed pixel figures.
// Each frame is a set of limb angles; most come from jet-poses.js (KayKit motion, CC0), the
// flying, pushing and tumbling frames are posed by hand on top of them. Frames are built once
// at start-up, so animating costs one texture swap.

import { canvasTex, R, disc, outline } from './jet-pixels.js';
import { POSES } from './jet-poses.js';

const PX = 2;
const INK = '#14112b';
const C = {
    jeans: '#2f6fdb', jeansDark: '#1f4fa8', boot: '#5a2d1a', bootDark: '#3f1f12',
    jacket: '#ffa300', jacketDark: '#c8640a', white: '#fff1e8',
    belt: '#ab5236', buckle: '#ffec27', skin: '#ffccaa', skinDark: '#e8a07c', mouth: '#b04a3a',
    cap: '#ff004d', capDark: '#b00030', armEdge: '#5a2d1a', ink: INK, pack: '#c2c3c7', packDark: '#5f574f',
    parcel: '#e0a860', parcelDark: '#a87038', ribbon: '#ff004d', blue: '#29adff', blueDark: '#1f6fb5',
    metal: '#c2c3c7', yellow: '#ffec27', tyre: '#3a3e5c'
};

/* ---------- canvas sizes and anchors (art pixels) ---------- */

// (GX, GY) is the point on the ground under the courier's hips.
const W = 46;
const H = 40;
const GX = 21;
const GY = 37;
export const COURIER = { w: W, h: H, ox: GX / W, oy: GY / H };
export const SCOOTER = { w: 44, h: 42, ox: 17.5 / 44, oy: 38 / 42 };
export const WALKER = { w: 18, h: 23, ox: 0.5, oy: 21 / 23 };

// Jetpack nozzle of every courier frame, in game units from the anchor.
export const NOZZLE = {};

const THIGH = 4.6;
const SHIN = 4.6;
const TORSO = 8;
const UPPER = 4.2;
const FORE = 4;

/* ---------- geometry ---------- */

const rad = (d) => d * Math.PI / 180;
// A bone hanging from `from`: 0 degrees points down, positive swings forward (right).
const end = (from, ang, len) => ({ x: from.x + Math.sin(rad(ang)) * len, y: from.y + Math.cos(rad(ang)) * len });
const at = (p, dx, dy) => ({ x: p.x + dx, y: p.y + dy });

function bar(c, col, a, b, w) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))));
    for (let i = 0; i <= n; i++) {
        const x = a.x + (b.x - a.x) * i / n;
        const y = a.y + (b.y - a.y) * i / n;
        R(c, col, Math.round(x - w / 2), Math.round(y - w / 2), w, w);
    }
}

// Draw a part on its own layer with an ink edge, so it reads in front of the body.
let layer = null;
function edged(c, edge, draw) {
    const { width, height } = c.canvas;
    if (!layer) layer = document.createElement('canvas');
    layer.width = width;
    layer.height = height;
    const l = layer.getContext('2d', { willReadFrequently: true });
    draw(l);
    outline(l, width, height, edge);
    c.drawImage(layer, 0, 0);
}

/* ---------- body parts ---------- */

function boot(c, ankle, shin, flat, col) {
    const x = Math.round(ankle.x);
    const y = Math.round(ankle.y);
    if (flat) { R(c, col, x - 2, y, 5, 2); return; }
    // in the air the boot turns with the shin
    const dir = 90 + shin * 0.75;
    bar(c, col, at(ankle, 0, 0.5), end(at(ankle, 0, 0.5), dir, 2.5), 2);
}

function legPoints(hip, leg) {
    const knee = end(hip, leg[0], THIGH);
    return { hip, knee, ankle: end(knee, leg[1], SHIN) };
}

function drawLeg(c, pts, leg, flat, near) {
    const col = near ? C.jeans : C.jeansDark;
    bar(c, col, pts.hip, pts.knee, 3);
    bar(c, col, pts.knee, pts.ankle, 3);
    if (near) bar(c, C.jeansDark, at(pts.hip, -1, 0), at(pts.knee, -1, 0), 1);
    boot(c, pts.ankle, leg[1], flat, near ? C.boot : C.bootDark);
}

function armPoints(shoulder, arm) {
    const elbow = end(shoulder, arm[0], UPPER);
    return { shoulder, elbow, hand: end(elbow, arm[1], FORE) };
}

function drawArm(c, pts, near) {
    const col = near ? C.jacket : C.jacketDark;
    bar(c, col, pts.shoulder, pts.elbow, near ? 3 : 2);
    bar(c, col, pts.elbow, pts.hand, 2);
    R(c, near ? C.skin : C.skinDark, Math.round(pts.hand.x - 1), Math.round(pts.hand.y - 1), 2, 2);
}

// Torso from hip to neck, sheared a row at a time to lean.
function drawTorso(c, hip, lean) {
    if (Math.abs(lean) > 40) {
        const neck = { x: hip.x + Math.sin(rad(lean)) * TORSO, y: hip.y - Math.cos(rad(lean)) * TORSO };
        bar(c, C.jacket, hip, neck, 7);
        bar(c, C.belt, hip, at(hip, 0, 0), 7);
        bar(c, C.white, at(hip, Math.sin(rad(lean)) * 4, -Math.cos(rad(lean)) * 4), at(hip, Math.sin(rad(lean)) * 4.5, -Math.cos(rad(lean)) * 4.5), 3);
        return;
    }
    const rows = TORSO + 1;
    const colors = [C.jacket, C.jacket, C.jacket, C.white, C.jacket, C.jacket, C.jacketDark, C.belt, C.belt];
    for (let i = 0; i < rows; i++) {
        const up = TORSO - i;
        const x = Math.round(hip.x + Math.sin(rad(lean)) * up - 4.5);
        const y = Math.round(hip.y - TORSO + i);
        const inset = i === 0 ? 1 : 0;
        R(c, colors[i], x + inset, y, 9 - inset * 2, 1);
        if (i >= 7) R(c, C.buckle, x + 4, y, 2, 1);
    }
}

function drawPack(c, key, torsoX, top) {
    const x = Math.round(torsoX - 8);
    const y = Math.round(top);
    R(c, C.pack, x, y, 5, 10);
    R(c, C.white, x + 1, y + 1, 1, 7);
    R(c, C.packDark, x + 4, y + 1, 1, 8);
    R(c, C.cap, x, y, 5, 1);
    R(c, C.packDark, x, y + 10, 5, 2);
    R(c, C.jacket, x + 1, y + 12, 3, 1);
    R(c, C.belt, x + 5, y + 2, 2, 1);
    if (key) NOZZLE[key] = { x: (x + 2.5 - GX) * PX, y: (y + 12 - GY) * PX };
}

// Head, anchored at the neck. `face`: open, blink, happy, wow or x.
function drawHead(c, neck, face, capLift) {
    const x = Math.round(neck.x);
    const y = Math.round(neck.y);
    const r = (col, dx, dy, w, h) => R(c, col, x + dx, y + dy, w, h);
    r(C.skin, -1, -6, 7, 7);
    r(C.skinDark, -1, -1, 7, 2);
    r(C.skin, 6, -4, 1, 2);
    if (face === 'wow') r(C.ink, 4, -1, 2, 2);
    else if (face === 'happy') r(C.white, 3, -1, 2, 1);
    else r(C.mouth, 3, -1, 2, 1);
    if (face === 'x') {
        r(C.ink, 2, -5, 1, 1); r(C.ink, 4, -5, 1, 1); r(C.ink, 3, -4, 1, 1);
        r(C.ink, 2, -3, 1, 1); r(C.ink, 4, -3, 1, 1);
    } else if (face === 'blink') r(C.ink, 2, -3, 3, 1);
    else if (face === 'happy') { r(C.ink, 2, -3, 1, 1); r(C.ink, 3, -4, 1, 1); r(C.ink, 4, -3, 1, 1); }
    else r(C.ink, 3, -4, 1, face === 'wow' ? 3 : 2);
    const up = -(capLift || 0);
    r(C.cap, -2, -10 + up, 8, 4);
    r(C.cap, 5, -7 + up, 3, 1);
    r(C.capDark, -2, -7 + up, 2, 1);
    r(C.white, 1, -9 + up, 2, 1);
}

function drawParcel(c, x, y) {
    x = Math.round(x);
    y = Math.round(y);
    R(c, C.parcel, x, y, 7, 7);
    R(c, C.parcelDark, x, y + 6, 7, 1);
    R(c, C.ribbon, x + 3, y, 1, 7);
    R(c, C.ribbon, x, y + 3, 7, 1);
}

/* ---------- the courier ---------- */

// pose: { lean, nod, legN: [thigh, shin], legF, arm: [upper, fore], face, lift, capLift,
//         parcel: [dx, dy], ground: 'feet' | 'body', airborne }
function skeleton(pose) {
    const hip = { x: 0, y: 0 };
    const lean = pose.lean || 0;
    const neck = { x: Math.sin(rad(lean)) * TORSO, y: -Math.cos(rad(lean)) * TORSO };
    const legN = legPoints(at(hip, 1.2, 0), pose.legN);
    const legF = legPoints(at(hip, -1.2, 0), pose.legF);
    const arm = armPoints({ x: neck.x * 0.75 - 0.5, y: neck.y * 0.75 }, pose.arm);
    return { hip, neck, legN, legF, arm };
}

function drawCourierPose(c, key, pose) {
    const s = skeleton(pose);
    const lean = pose.lean || 0;
    // stand the figure on the ground: its lowest foot, or for a fall its lowest point
    let low = Math.max(s.legN.ankle.y + 2, s.legF.ankle.y + 2, pose.minHip || 0);
    if (pose.ground === 'body') low = Math.max(low, s.legN.knee.y + 2, s.legF.knee.y + 2, s.neck.y + 2, s.arm.hand.y + 2, s.arm.elbow.y + 2);
    const ox = GX + (pose.dx || 0);
    const oy = GY - low - (pose.lift || 0);
    const move = (p) => ({ x: p.x + ox, y: p.y + oy });
    const pts = (o) => Object.fromEntries(Object.entries(o).map(([k, p]) => [k, move(p)]));
    const hip = move(s.hip);
    const neck = move(s.neck);
    const legN = pts(s.legN);
    const legF = pts(s.legF);
    const arm = pts(s.arm);
    const flat = (leg) => !pose.airborne && leg.ankle.y >= GY - 3;
    const sink = pose.sink || 0;
    const lying = Math.abs(lean) > 40;
    neck.y += sink;
    for (const p of Object.values(arm)) p.y += sink;
    const mid = hip.x + Math.sin(rad(lean)) * TORSO / 2;
    const chest = hip.x + Math.sin(rad(lean)) * TORSO * 0.6;
    const parcel = pose.parcel || [0, 0];
    // a dropped parcel sits on the pavement in front
    const px = pose.dropped ? hip.x + 13 : chest + 2.5 + parcel[0];
    const py = pose.dropped ? GY - 7 : neck.y + 1.5 + parcel[1];

    drawLeg(c, legF, pose.legF, flat(legF), false);
    if (!lying) drawPack(c, key, mid, neck.y - 1);
    drawTorso(c, at(hip, 0, sink), lean);
    edged(c, C.jeansDark, (l) => drawLeg(l, legN, pose.legN, flat(legN), true));
    if (lying) {
        // the jetpack ends up on the courier's back
        R(c, C.pack, Math.round(mid - 6), Math.round(neck.y - 3), 10, 5);
        R(c, C.white, Math.round(mid - 5), Math.round(neck.y - 2), 7, 1);
        R(c, C.cap, Math.round(mid - 6), Math.round(neck.y - 3), 1, 5);
        R(c, C.packDark, Math.round(mid - 8), Math.round(neck.y - 2), 2, 4);
    }
    drawHead(c, { x: neck.x + Math.sin(rad(pose.nod || 0)) * 1.2 - 0.5, y: neck.y }, pose.face || 'open', pose.capLift);
    if (pose.parcel !== null) {
        drawParcel(c, px, py);
        // the far arm wraps round the parcel
        if (!pose.dropped) {
            bar(c, C.jacketDark, { x: chest, y: neck.y + 3 }, { x: px + 1, y: py + 5 }, 2);
            R(c, C.skin, Math.round(px), Math.round(py + 4), 2, 2);
        }
    }
    edged(c, C.armEdge, (l) => drawArm(l, arm, true));
}

/* ---------- poses ---------- */

const legsOf = (src) => ({
    legN: [src.near.leg[0], src.near.leg[2]],
    legF: [src.far.leg[0], src.far.leg[2]]
});

// The clip's legs stay mostly in front of the body: spread them into a longer stride,
// keeping each knee as bent as the motion has it.
function stride(leg) {
    const thigh = (leg[0] - 26) * 1.25 + 12;
    return [thigh, thigh + (leg[2] - leg[0])];
}

// Running arms pump against the near leg.
function pumpArm(thigh) {
    const upper = -(thigh - 10) * 1.5;
    return [upper, upper + 62 + Math.max(0, upper * 0.6)];
}

const runPose = (i) => {
    const n = POSES.run.length;
    const f = POSES.run[i];
    const before = POSES.run[(i + n - 1) % n];
    const legN = stride(f.near.leg);
    const lift = Math.round(Math.max(0, f.lift - 0.1) * 4);
    return {
        legN, legF: stride(f.far.leg), lean: f.lean * 0.8, nod: f.nod, arm: pumpArm(legN[0]),
        lift, minHip: 9.4, capLift: lift > 0 ? 1 : 0,
        parcel: [0, Math.round((f.lift - before.lift) * 4)]
    };
};

const flyPose = (i) => {
    const f = POSES.jumpIdle[i];
    const flutter = [0, 7, 12, 5][i];
    return {
        lean: 11, nod: 6, airborne: true, lift: 3,
        legN: [f.near.leg[0] - 58 + flutter, f.near.leg[2] + 14 - flutter * 1.5],
        legF: [f.far.leg[0] - 66 - flutter, f.far.leg[2] - 30 + flutter],
        arm: [-58 - flutter, -40 + flutter], parcel: [0, i === 2 ? 1 : 0], capLift: i === 2 ? 1 : 0
    };
};

const fallPose = (i) => {
    const f = POSES.jumpIdle[i];
    const s = Math.sin(i * Math.PI / 2);
    const co = Math.cos(i * Math.PI / 2);
    return {
        lean: -7, nod: -10, airborne: true, lift: 3, face: 'wow', capLift: [2, 3, 2, 1][i],
        legN: [f.near.leg[0] - 15 + 24 * s, f.near.leg[2] + 22 * co],
        legF: [f.far.leg[0] - 25 - 24 * s, f.far.leg[2] - 22 * co],
        arm: [-122 - 28 * co, -158 - 30 * s], parcel: [0, -2]
    };
};

// Fist raised high and pumping, from the Cheer clip, swung behind the head so the face shows.
const cheerArm = (i) => {
    const a = POSES.cheer[1 + (i % 4)].near.arm;
    return [-a[0] + (i % 2 ? 14 : -6), -(a[2] + (i % 2 ? 22 : 46))];
};

const jumpSrc = (name, i, extra) => {
    const f = POSES[name][i];
    return {
        ...legsOf(f), lean: f.lean, nod: f.nod,
        arm: [f.near.arm[0] * 0.8, f.near.arm[2]], ...extra
    };
};

const idlePose = (i, extra) => {
    const f = POSES.idle[i % POSES.idle.length];
    return {
        legN: [f.near.leg[0] + 4, f.near.leg[2] + 8], legF: [f.far.leg[0] - 8, f.far.leg[2] + 8], minHip: 10.6,
        arm: [f.near.arm[0] * 0.3, f.near.arm[2] * 0.6], ...extra
    };
};

// A hand up to the cap, from the Use_Item clip.
const adjustPose = (i) => {
    const f = POSES.useItem[i];
    const a = f.near.arm;
    const t = Math.max(0, Math.min(1, (a[2] - 39) / 70));
    return idlePose(i, {
        arm: [a[0] * 0.4 + 55 * t, a[2] + 62 * t], nod: -f.nod * 0.5,
        face: t > 0.8 ? 'blink' : 'open'
    });
};

// Tossing the parcel up and catching it again.
const tossPose = (i) => idlePose(i, {
    parcel: [[0, 1], [0, -4], [1, -9], [1, -11], [0, -8], [0, -3], [0, 2], [0, 0]][i],
    arm: [[10, 40], [55, 105], [70, 130], [70, 135], [55, 115], [45, 100], [25, 70], [5, 45]][i],
    nod: [0, -8, -18, -20, -14, -6, 4, 0][i],
    face: i >= 6 ? 'happy' : 'open'
});

const flinchPose = (i) => ({
    lean: [-24, -15, -6][i], nod: [-20, -12, -4][i], face: i < 2 ? 'x' : 'blink',
    legN: [[48, -8], [30, -26], [14, -30]][i], legF: [[-18, -52], [-10, -34], [-4, -26]][i],
    arm: [[-125, -168], [-100, -138], [-55, -30]][i], parcel: [[1, -4], [1, -2], [0, -1]][i], capLift: [3, 2, 1][i]
});

const tumblePose = (i) => {
    const s = Math.sin(i * Math.PI / 2);
    const co = Math.cos(i * Math.PI / 2);
    return {
        lean: 6 * s, airborne: true, lift: 4, face: 'x', capLift: 3,
        legN: [45 + 25 * s, 5 + 25 * co], legF: [-45 - 25 * co, -70 - 20 * s],
        arm: [-132 - 36 * co, -165 - 40 * s], parcel: [5 + Math.round(2 * co), -4 + Math.round(3 * s)]
    };
};

// The end of the Death_B clip: knees buckle, then face down on the pavement.
const crashPose = (i) => {
    const f = POSES.crash[[2, 4, 5][i]];
    return {
        ...legsOf(f), lean: f.lean, nod: f.nod * 0.5, face: 'x', ground: 'body', dx: -i * 2,
        arm: [f.near.arm[0] * [0.6, -0.4, -0.8][i] + [0, 20, 40][i], f.near.arm[2] + [20, 80, 90][i]],
        parcel: [[1, 0], [7, -1], [9, 1]][i], capLift: [1, 2, 0][i]
    };
};

// Sitting up dazed, from Sit_Floor_Idle.
const dazePose = (i) => {
    const f = POSES.sit[i];
    return {
        legN: [88, 78 + i], legF: [104, 56], lean: -10 + [0, 4, 6, 2][i], nod: f.nod + [-8, 0, 8, 0][i],
        arm: [-28, 8], face: i === 2 ? 'blink' : 'x', ground: 'body', airborne: true,
        dropped: true, capLift: i === 1 ? 1 : 0
    };
};

const tuckPose = () => ({
    lean: 34, nod: 40, airborne: true, lift: 4, legN: [108, -18], legF: [92, -32], arm: [38, 96], parcel: [-1, 2]
});

function courierFrames() {
    const out = {};
    const add = (name, count, make) => { for (let i = 0; i < count; i++) out['jc-c-' + name + i] = make(i); };
    add('run', 8, runPose);
    add('runcheer', 8, (i) => ({ ...runPose(i), arm: cheerArm(i), face: 'happy' }));
    add('fly', 4, flyPose);
    add('flycheer', 4, (i) => ({ ...flyPose(i), arm: cheerArm(i), face: 'happy' }));
    add('fall', 4, fallPose);
    add('takeoff', 2, (i) => (i === 0
        ? jumpSrc('jumpStart', 1, { lift: 0 })
        : { lean: 6, legN: [-4, -12], legF: [-22, -40], arm: [-42, -22], airborne: true, lift: 2, face: 'happy', capLift: 1 }));
    add('land', 3, (i) => jumpSrc('jumpLand', i + 1, {
        arm: [[-72, -35], [-46, -8], [-14, 22]][i], parcel: [0, [2, 1, 0][i]], face: i === 0 ? 'blink' : 'open'
    }));
    add('idle', 4, (i) => idlePose(i, { sink: i > 1 ? 1 : 0 }));
    add('blink', 1, () => idlePose(0, { face: 'blink' }));
    add('adjust', 8, adjustPose);
    add('toss', 8, tossPose);
    add('flinch', 3, flinchPose);
    add('tumble', 4, tumblePose);
    add('crash', 3, crashPose);
    add('daze', 4, dazePose);
    add('tuck', 1, tuckPose);
    return out;
}

/* ---------- scooter ---------- */

// Elbow for a hand that has to reach the handlebar, bending downwards.
function reach(shoulder, target) {
    const dx = target.x - shoulder.x;
    const dy = target.y - shoulder.y;
    const d = Math.min(Math.hypot(dx, dy), UPPER + FORE - 0.01);
    const base = Math.atan2(dy, dx);
    const bend = Math.acos(Math.max(-1, Math.min(1, (UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d))));
    const elbow = { x: shoulder.x + Math.cos(base + bend) * UPPER, y: shoulder.y + Math.sin(base + bend) * UPPER };
    const hand = { x: shoulder.x + Math.cos(base) * d, y: shoulder.y + Math.sin(base) * d };
    return { shoulder, elbow, hand };
}

const DECK = 29;
const RIDE_POSES = {
    'jc-sc-ride0': { legN: [46, -28], legF: [22, -40], lean: 20, wheel: 0 },
    'jc-sc-ride1': { legN: [52, -36], legF: [28, -46], lean: 22, wheel: 1, parcel: 1 },
    'jc-sc-push0': { legN: [8, -20], legF: [52, -38], lean: 26, wheel: 0, push: true },
    'jc-sc-push1': { legN: [-22, -44], legF: [56, -42], lean: 30, wheel: 1, push: true },
    'jc-sc-push2': { legN: [-48, -82], legF: [58, -46], lean: 32, wheel: 0, push: true, parcel: 1 },
    'jc-sc-push3': { legN: [-10, -72], legF: [46, -36], lean: 26, wheel: 1, push: true },
    'jc-sc-air': { legN: [82, -44], legF: [70, -56], lean: 14, wheel: 0, hop: 2, capLift: 2, face: 'happy', parcel: -1 },
    'jc-sc-crouch': { legN: [80, -66], legF: [66, -72], lean: 34, wheel: 1, face: 'blink', parcel: 1 }
};

function drawScooter(c, pose) {
    // body, deck and front stem
    R(c, C.blue, 7, 25 + 4, 21, 3);
    R(c, C.white, 7, 29, 21, 1);
    R(c, C.blueDark, 7, 31, 21, 1);
    R(c, C.blue, 4, 27, 5, 4);
    R(c, C.metal, 26, 19, 2, 11);
    R(c, C.packDark, 24, 18, 5, 2);
    R(c, C.yellow, 28, 27, 2, 3);

    // rider: crouched over the deck, near hand on the handlebar
    const stand = Math.max(Math.cos(rad(pose.legF[0])) * THIGH + Math.cos(rad(pose.legF[1])) * SHIN, 2.5);
    const hip = { x: 14, y: DECK - 2 - stand - (pose.hop || 0) };
    const neck = { x: hip.x + Math.sin(rad(pose.lean)) * TORSO, y: hip.y - Math.cos(rad(pose.lean)) * TORSO };
    const legN = legPoints(at(hip, 1.2, 0), pose.legN);
    const legF = legPoints(at(hip, -1.2, 0), pose.legF);
    const mid = hip.x + Math.sin(rad(pose.lean)) * TORSO / 2;
    drawLeg(c, legF, pose.legF, !pose.hop, false);
    drawPack(c, null, mid, neck.y - 1);
    drawTorso(c, hip, pose.lean);
    edged(c, C.jeansDark, (l) => drawLeg(l, legN, pose.legN, !pose.push && !pose.hop, true));
    drawHead(c, at(neck, 0, 0), pose.face || 'open', pose.capLift);
    drawParcel(c, mid + 3, neck.y + 1 + (pose.parcel || 0));
    edged(c, C.armEdge, (l) => drawArm(l, reach({ x: neck.x - 1, y: neck.y + 2 }, { x: 25, y: 19 }), true));

    // wheels in front of the deck
    for (const wx of [10, 25]) {
        disc(c, C.tyre, wx, 34, 4);
        disc(c, C.metal, wx, 34, 1);
        if (pose.wheel) R(c, C.metal, wx - 3, 34, 7, 1);
        else R(c, C.metal, wx, 31, 1, 7);
    }
}

/* ---------- commuters ---------- */

const PEOPLE = [
    { shirt: '#ff77a8', sleeve: '#c94f80', hair: '#5a2d1a', pants: '#1d2b53', back: '#141f3d' },
    { shirt: '#00a152', sleeve: '#006b37', hair: '#14112b', pants: '#5f574f', back: '#453f39' },
    { shirt: '#8a4dff', sleeve: '#5f2fc0', hair: '#e0a860', pants: '#1d2b53', back: '#141f3d' }
];

// legs: [thigh, shin] pairs; arms: [upper, fore] pairs
function drawPerson(c, look, legN, legF, armN, armF, bob, mouth) {
    const ground = 21;
    const len = 3;
    const drop = (leg) => Math.cos(rad(leg[0])) * len + Math.cos(rad(leg[1])) * len;
    const hip = { x: 9, y: ground - 1.5 - Math.max(drop(legN), drop(legF)) - bob };
    const leg = (angles, col) => {
        const knee = end(hip, angles[0], len);
        const ankle = end(knee, angles[1], len);
        bar(c, col, hip, knee, 2);
        bar(c, col, knee, ankle, 2);
        R(c, C.boot, Math.round(ankle.x - 1), Math.round(ankle.y), 3, 1);
    };
    const top = Math.round(hip.y) - 6;
    const arm = (angles, col, skin) => {
        const shoulder = { x: 9, y: top + 1.5 };
        const elbow = end(shoulder, angles[0], 3);
        const hand = end(elbow, angles[1], 3);
        bar(c, col, shoulder, elbow, 1);
        bar(c, col, elbow, hand, 1);
        R(c, skin, Math.round(hand.x - 0.5), Math.round(hand.y - 0.5), 1, 1);
    };
    arm(armF, look.shirt, C.skinDark);
    leg(legF, look.back);
    R(c, look.shirt, 7, top, 5, 6);
    leg(legN, look.pants);
    R(c, C.skin, 8, top - 4, 4, 4);
    R(c, look.hair, 7, top - 5, 5, 2);
    R(c, look.hair, 7, top - 3, 1, 2);
    R(c, INK, 11, top - 3, 1, 1);
    if (mouth) R(c, INK, 10, top - 1, 2, 1);
    arm(armN, look.sleeve, C.skin);
}

function walkerFrames() {
    const out = {};
    PEOPLE.forEach((look, k) => {
        for (let i = 0; i < 6; i++) {
            const f = POSES.walk[i];
            const swing = (f.near.leg[0] - 24) * 0.65;
            out['jc-w' + k + 'walk' + i] = [look,
                [f.near.leg[0] * 0.55, f.near.leg[2] * 0.35], [f.far.leg[0] * 0.55, f.far.leg[2] * 0.35],
                [-swing, -swing + 22], [swing, swing + 22], i % 3 === 1 ? 0 : 1, false];
        }
        for (let i = 0; i < 3; i++) {
            const a = POSES.cheer[1 + i].near.arm;
            out['jc-w' + k + 'wave' + i] = [look, [7, -4], [-10, -8], [a[0] - 14, [158, 188, 215][i]], [-8, 10], 0, i !== 1];
        }
        out['jc-w' + k + 'gasp0'] = [look, [22, -6], [-24, -14], [112, 162], [-112, -162], 1, true];
    });
    return out;
}

export function buildCharacters(scene) {
    const sprite = (key, size, draw) => canvasTex(scene, key, size.w, size.h, (c) => {
        draw(c);
        outline(c, size.w, size.h, INK);
    });
    for (const [key, pose] of Object.entries(courierFrames())) sprite(key, COURIER, (c) => drawCourierPose(c, key, pose));
    for (const [key, pose] of Object.entries(RIDE_POSES)) sprite(key, SCOOTER, (c) => drawScooter(c, pose));
    for (const [key, args] of Object.entries(walkerFrames())) sprite(key, WALKER, (c) => drawPerson(c, ...args));
}
