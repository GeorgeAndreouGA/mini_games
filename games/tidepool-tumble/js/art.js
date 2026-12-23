// Tidepool Tumble: all art is drawn here with the 2D canvas API (no image
// files). Every creature is drawn once into a texture; the scene reuses them.

export const CELL = 84;          // one square on the 720px board
export const TEX = CELL * 2;     // textures are drawn at 2x so they stay crisp
export const FRAMES = 8;         // steps in each creature's little routine
const INK = '#111111';

export const KIND_COLORS = [0xfb923c, 0xef4444, 0xa78bfa, 0xfacc15, 0xf472b6, 0x38bdf8];

// 100 x 100 design space for everything below.
function canvas(size) {
    const cv = document.createElement('canvas');
    cv.width = size;
    cv.height = size;
    const ctx = cv.getContext('2d');
    ctx.scale(size / 100, size / 100);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.4;
    return { cv, ctx };
}

function outline(ctx, fill, width) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    ctx.lineWidth = width || 3.4;
    ctx.strokeStyle = INK;
    ctx.stroke();
}

function shine(ctx, x, y, rx, ry, rot) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

// A pose is {a, blink, happy}: `a` runs 0..1 through the creature's routine
// (0 is standing still), and the other two change the face.
function eye(ctx, x, y, r, look, pose, lid) {
    ctx.save();
    if (pose.blink || pose.happy) {
        // eyes that stick out on stalks need a lid behind the closed line
        if (lid) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); outline(ctx, lid, 2.2); }
        ctx.lineWidth = Math.max(3, r * 0.55);
        ctx.beginPath();
        if (pose.happy) {
            ctx.moveTo(x - r * 0.85, y + r * 0.35);
            ctx.quadraticCurveTo(x, y - r * 0.95, x + r * 0.85, y + r * 0.35);
        } else {
            ctx.moveTo(x - r * 0.85, y);
            ctx.quadraticCurveTo(x, y + r * 0.7, x + r * 0.85, y);
        }
        ctx.stroke();
        ctx.restore();
        return;
    }
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); outline(ctx, '#fff', 2.2);
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(x + (look || 0) * r * 0.25, y + r * 0.1, r * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x + (look || 0) * r * 0.25 - r * 0.18, y - r * 0.15, r * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
}

function smile(ctx, x, y, w, pose) {
    ctx.save();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    if (pose.happy) {
        ctx.quadraticCurveTo(x, y + w * 2.1, x + w, y);
        ctx.closePath();
        ctx.fillStyle = '#7f1d1d';
        ctx.fill();
    } else {
        ctx.quadraticCurveTo(x, y + w * 0.95, x + w, y);
    }
    ctx.stroke();
    ctx.restore();
}

// ── The six reef creatures ──

const REST = { a: 0 };

const CREATURES = [
    // 0 starfish: waves an arm while the others stretch
    (ctx, pose) => {
        const t = pose.a * Math.PI * 2, lift = Math.sin(pose.a * Math.PI);
        const bend = [0, 0.32 * Math.sin(t * 2), 0.07 * Math.sin(t), 0, -0.14 * Math.sin(t)];
        const grow = [2.5 * Math.sin(t), 3 * lift, -2.5 * Math.sin(t), 2.5 * Math.sin(t), -2 * Math.sin(t)];
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const tip = i % 2 === 0;
            const a = -Math.PI / 2 + (i * Math.PI) / 5 + (tip ? bend[i / 2] : 0);
            const rad = tip ? 45 + grow[i / 2] : 22;
            const x = 50 + Math.cos(a) * rad, y = 54 + Math.sin(a) * rad;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.lineWidth = 3.6;
        outline(ctx, '#fb923c', 3.6);
        ctx.fillStyle = '#c2410c';
        for (let i = 0; i < 5; i++) {
            const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5 + bend[i] * 0.8;
            ctx.beginPath(); ctx.arc(50 + Math.cos(a) * 31, 54 + Math.sin(a) * 31, 2.6, 0, Math.PI * 2); ctx.fill();
        }
        shine(ctx, 40, 38, 8, 4.5);
        eye(ctx, 43, 52, 4.8, 0, pose); eye(ctx, 57, 52, 4.8, 0, pose);
        smile(ctx, 50, 62, 5, pose);
    },
    // 1 crab: lifts both claws, snips them and shuffles its feet
    (ctx, pose) => {
        const lift = Math.sin(pose.a * Math.PI), step = Math.sin(pose.a * Math.PI * 4);
        const open = Math.abs(step);
        // legs
        ctx.strokeStyle = INK; ctx.lineWidth = 3.4;
        [[-1, 0], [-1, 1], [1, 0], [1, 1]].forEach(([s, i]) => {
            const x0 = 50 + s * 27, y0 = 62 + i * 8;
            const tap = ((i + (s > 0 ? 1 : 0)) % 2 ? 4.5 : -4.5) * step;
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(50 + s * 41, y0 + 9 + tap); ctx.stroke();
        });
        // arms + claws
        [-1, 1].forEach((s) => {
            const up = 7 * lift * (s < 0 ? 1 : 0.55);
            const x = 50 + s * (37 + lift), y = 29 - up;
            ctx.beginPath(); ctx.moveTo(50 + s * 26, 54); ctx.lineTo(50 + s * 35, 38 - up);
            ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.stroke();
            ctx.lineWidth = 3; ctx.strokeStyle = '#ef4444'; ctx.stroke();
            const notch = -Math.PI / 2 - s * 0.21, gap = open * 1.25;
            ctx.beginPath();
            if (gap > 0.05) {
                ctx.moveTo(x, y);
                ctx.arc(x, y, 12, notch + gap / 2, notch - gap / 2 + Math.PI * 2);
                ctx.closePath();
                outline(ctx, '#ef4444', 3.4);
            } else {
                ctx.arc(x, y, 12, 0, Math.PI * 2);
                outline(ctx, '#ef4444', 3.4);
                ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - s * 3, y - 14);
                ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
            }
        });
        // body
        ctx.beginPath(); ctx.ellipse(50, 62, 32, 23, 0, 0, Math.PI * 2);
        outline(ctx, '#ef4444', 3.6);
        // eye stalks
        [-1, 1].forEach((s) => {
            ctx.beginPath(); ctx.moveTo(50 + s * 9, 46); ctx.lineTo(50 + s * 9, 36);
            ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
            eye(ctx, 50 + s * 9, 31, 6.4, -s * 0.3, pose, '#ef4444');
        });
        shine(ctx, 36, 56, 8, 4);
        smile(ctx, 50, 66, 6, pose);
    },
    // 2 jellyfish: pumps its bell and ripples its tentacles
    (ctx, pose) => {
        const t = pose.a * Math.PI * 2, lift = Math.sin(pose.a * Math.PI);
        const beat = Math.sin(pose.a * Math.PI * 4) * lift;
        ctx.translate(0, -5 * lift);
        [30, 43, 57, 70].forEach((x, i) => {
            const sway = 9 * Math.sin(t * 2 + i * 1.4) * lift;
            ctx.beginPath(); ctx.moveTo(x, 48);
            ctx.bezierCurveTo(x - 7 - sway * 0.6, 62, x + 7 + sway, 74, x - 2 + (i % 2) * 4 - sway * 0.7, 90 - 4 * beat);
            ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke();
            ctx.lineWidth = 3.4; ctx.strokeStyle = '#c4b5fd'; ctx.stroke();
        });
        ctx.translate(50, 52); ctx.scale(1 + 0.11 * beat, 1 - 0.13 * beat); ctx.translate(-50, -52);
        ctx.beginPath();
        ctx.moveTo(16, 52); ctx.arc(50, 52, 34, Math.PI, 0);
        ctx.quadraticCurveTo(80, 60, 66, 54); ctx.quadraticCurveTo(58, 62, 50, 54);
        ctx.quadraticCurveTo(42, 62, 34, 54); ctx.quadraticCurveTo(20, 60, 16, 52);
        ctx.closePath();
        outline(ctx, '#a78bfa', 3.6);
        ctx.fillStyle = '#7c3aed';
        [[32, 30, 3.2], [66, 28, 3.6], [52, 22, 2.6], [77, 42, 2.4]].forEach(([x, y, r]) => {
            ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        });
        shine(ctx, 33, 34, 9, 4.5);
        eye(ctx, 41, 46, 5, 0, pose); eye(ctx, 59, 46, 5, 0, pose);
        smile(ctx, 50, 53, 4.6, pose);
    },
    // 3 pufferfish: puffs up, bristles and wags its tail
    (ctx, pose) => {
        const puff = Math.sin(pose.a * Math.PI), wag = Math.sin(pose.a * Math.PI * 4);
        const R = 31 + 4.5 * puff;
        // tail
        ctx.beginPath(); ctx.moveTo(72, 52); ctx.lineTo(95, 34 + 7 * wag); ctx.lineTo(90, 52 + 5 * wag); ctx.lineTo(95, 70 + 7 * wag); ctx.closePath();
        outline(ctx, '#eab308', 3.4);
        // spikes
        ctx.fillStyle = '#eab308';
        for (let i = 0; i < 12; i++) {
            const a = (i * Math.PI * 2) / 12 + 0.2;
            if (Math.cos(a) > 0.55) continue;
            ctx.beginPath();
            ctx.moveTo(46 + Math.cos(a - 0.2) * (R - 4), 52 + Math.sin(a - 0.2) * (R - 4));
            ctx.lineTo(46 + Math.cos(a) * (41 + 4.5 * puff), 52 + Math.sin(a) * (41 + 4.5 * puff));
            ctx.lineTo(46 + Math.cos(a + 0.2) * (R - 4), 52 + Math.sin(a + 0.2) * (R - 4));
            ctx.closePath();
            outline(ctx, '#eab308', 3);
        }
        ctx.beginPath(); ctx.arc(46, 52, R, 0, Math.PI * 2);
        outline(ctx, '#facc15', 3.6);
        ctx.beginPath(); ctx.ellipse(44, 63, 17, 10, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#fef08a'; ctx.fill();
        // side fin
        ctx.beginPath(); ctx.ellipse(58, 58, 8, 5, 0.6 + 0.6 * wag, 0, Math.PI * 2); outline(ctx, '#eab308', 2.8);
        shine(ctx, 34, 36, 8, 4.5);
        ctx.fillStyle = 'rgba(244,114,182,0.55)';
        ctx.beginPath(); ctx.arc(32, 60, 4.5, 0, Math.PI * 2); ctx.fill();
        eye(ctx, 38, 46, 7 + 1.6 * puff, -0.6, pose);
        if (pose.happy) smile(ctx, 25, 56, 5, pose);
        else { ctx.beginPath(); ctx.ellipse(22 - 2 * puff, 56, 3.6 + puff, 3 + 1.6 * puff, 0, 0, Math.PI * 2); outline(ctx, '#fb7185', 2.4); }
    },
    // 4 seashell: hops and rocks, stretching its fan
    (ctx, pose) => {
        const t = pose.a * Math.PI * 2;
        const hop = Math.max(0, Math.sin(t)), dip = Math.max(0, -Math.sin(t));
        ctx.translate(50, 86 - 8 * hop);
        ctx.rotate(0.14 * Math.sin(t * 2) * Math.sin(pose.a * Math.PI));
        ctx.scale(1 - 0.07 * hop + 0.09 * dip, 1 + 0.1 * hop - 0.14 * dip);
        ctx.translate(-50, -86);
        const cx = 50, cy = 84, lobes = 6;
        const a0 = Math.PI * 1.08, a1 = Math.PI * 1.92;
        ctx.beginPath(); ctx.moveTo(cx, cy);
        for (let i = 0; i <= lobes; i++) {
            const a = a0 + ((a1 - a0) * i) / lobes;
            const x = cx + Math.cos(a) * 44, y = cy + Math.sin(a) * 44;
            if (i === 0) { ctx.lineTo(x, y); continue; }
            const am = a0 + ((a1 - a0) * (i - 0.5)) / lobes;
            ctx.quadraticCurveTo(cx + Math.cos(am) * 54, cy + Math.sin(am) * 54, x, y);
        }
        ctx.closePath();
        outline(ctx, '#f472b6', 3.6);
        ctx.strokeStyle = '#be185d'; ctx.lineWidth = 2.4;
        for (let i = 1; i < lobes; i++) {
            const a = a0 + ((a1 - a0) * i) / lobes;
            ctx.beginPath(); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40); ctx.stroke();
        }
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(39, 78, 22, 12, 4) : ctx.rect(39, 78, 22, 12);
        outline(ctx, '#fbcfe8', 3);
        shine(ctx, 34, 46, 7, 4, -0.9);
        eye(ctx, 42, 62, 4.6, 0, pose); eye(ctx, 58, 62, 4.6, 0, pose);
        smile(ctx, 50, 70, 4.6, pose);
    },
    // 5 fish: swims on the spot and blows a bubble
    (ctx, pose) => {
        const wag = Math.sin(pose.a * Math.PI * 4), lift = Math.sin(pose.a * Math.PI);
        if (pose.a > 0.2) {
            ctx.save();
            ctx.beginPath(); ctx.arc(15 - 4 * pose.a, 46 - 32 * pose.a, 2 + 4 * pose.a, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff'; ctx.fill();
            ctx.lineWidth = 2; ctx.strokeStyle = '#0284c7'; ctx.stroke();
            ctx.restore();
        }
        ctx.translate(46, 52); ctx.rotate(0.09 * wag * lift); ctx.translate(-46, -52);
        ctx.beginPath(); ctx.moveTo(66, 52); ctx.lineTo(95 - 3 * Math.abs(wag), 30 + 10 * wag); ctx.quadraticCurveTo(87, 52 + 7 * wag, 95 - 3 * Math.abs(wag), 74 + 10 * wag); ctx.closePath();
        outline(ctx, '#0ea5e9', 3.4);
        ctx.beginPath(); ctx.moveTo(26, 34); ctx.lineTo(42 + 7 * wag, 14); ctx.lineTo(58, 32); ctx.closePath();
        outline(ctx, '#0ea5e9', 3.2);
        ctx.beginPath(); ctx.ellipse(44, 52, 33, 24, 0, 0, Math.PI * 2);
        outline(ctx, '#38bdf8', 3.6);
        ctx.beginPath(); ctx.ellipse(42, 62, 22, 9, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#bae6fd'; ctx.fill();
        ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 3;
        [52, 62].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, 32); ctx.quadraticCurveTo(x + 6, 52, x, 72); ctx.stroke(); });
        ctx.beginPath(); ctx.arc(33, 54, 10, -1.1, 1.1); ctx.lineWidth = 2.4; ctx.stroke();
        shine(ctx, 38, 38, 9, 4.2, -0.3);
        eye(ctx, 27, 46, 6.6, -0.6, pose);
        smile(ctx, 18, 56, pose.happy ? 4.5 : 3, pose);
    }
];

function drawBadge(ctx, x, y, rot) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot);
    ctx.beginPath(); ctx.moveTo(-8, 7); ctx.lineTo(8, 0); ctx.lineTo(-8, -7); ctx.closePath();
    ctx.fillStyle = '#ffe600'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    ctx.restore();
}

function drawSpecial(ctx, kind, sp) {
    if (sp === 'row' || sp === 'col') {
        const g = ctx.createRadialGradient(50, 50, 8, 50, 50, 48);
        g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.65, 'rgba(255,240,120,0.75)'); g.addColorStop(1, 'rgba(255,230,0,0.15)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(50, 50, 48, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(50, 50, 44, 0, Math.PI * 2);
        ctx.lineWidth = 3; ctx.strokeStyle = '#f59e0b'; ctx.stroke();
        ctx.save(); ctx.translate(50, 50); ctx.scale(0.74, 0.74); ctx.translate(-50, -50);
        CREATURES[kind](ctx, REST); ctx.restore();
        if (sp === 'row') { drawBadge(ctx, 91, 50, 0); drawBadge(ctx, 9, 50, Math.PI); }
        else { drawBadge(ctx, 50, 9, -Math.PI / 2); drawBadge(ctx, 50, 91, Math.PI / 2); }
    } else if (sp === 'bomb') {
        ctx.beginPath();
        for (let i = 0; i < 28; i++) {
            const a = (i * Math.PI) / 14;
            const rad = i % 2 === 0 ? 49 : 38;
            const x = 50 + Math.cos(a) * rad, y = 50 + Math.sin(a) * rad;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        outline(ctx, '#4c1d95', 3);
        ctx.beginPath(); ctx.arc(50, 50, 37, 0, Math.PI * 2);
        const g = ctx.createRadialGradient(40, 38, 4, 50, 50, 38);
        g.addColorStop(0, '#fff'); g.addColorStop(1, '#ddd6fe');
        ctx.fillStyle = g; ctx.fill();
        ctx.save(); ctx.translate(50, 50); ctx.scale(0.66, 0.66); ctx.translate(-50, -50);
        CREATURES[kind](ctx, REST); ctx.restore();
    }
}

function drawWhirl(ctx) {
    const g = ctx.createRadialGradient(40, 38, 4, 50, 50, 46);
    g.addColorStop(0, '#f0f9ff'); g.addColorStop(0.55, '#7dd3fc'); g.addColorStop(1, '#0284c7');
    ctx.beginPath(); ctx.arc(50, 50, 45, 0, Math.PI * 2);
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 3.6; ctx.strokeStyle = INK; ctx.stroke();
    [0, Math.PI].forEach((phase, i) => {
        ctx.beginPath();
        for (let t = 0; t <= Math.PI * 3.6; t += 0.12) {
            const rad = 5 + t * 3.55;
            const x = 50 + Math.cos(t + phase) * rad, y = 50 + Math.sin(t + phase) * rad;
            if (t === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke();
        ctx.lineWidth = 4.2; ctx.strokeStyle = i === 0 ? '#ffffff' : '#0369a1'; ctx.stroke();
    });
    // sparkle
    ctx.beginPath();
    ctx.moveTo(74, 20); ctx.lineTo(77, 28); ctx.lineTo(85, 31); ctx.lineTo(77, 34); ctx.lineTo(74, 42); ctx.lineTo(71, 34); ctx.lineTo(63, 31); ctx.lineTo(71, 28); ctx.closePath();
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.8; ctx.strokeStyle = INK; ctx.stroke();
}

function drawSand(ctx, layers) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(4, 4, 92, 92, 16); else ctx.rect(4, 4, 92, 92);
    ctx.fillStyle = layers > 1 ? 'rgba(214,170,98,0.96)' : 'rgba(247,214,141,0.93)';
    ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = layers > 1 ? '#8a5a1c' : '#b98a3e'; ctx.stroke();
    ctx.fillStyle = layers > 1 ? 'rgba(120,76,20,0.45)' : 'rgba(160,110,40,0.35)';
    [[20, 24], [44, 16], [70, 28], [28, 52], [58, 48], [80, 62], [18, 78], [48, 74], [72, 84]].forEach(([x, y], i) => {
        ctx.beginPath(); ctx.arc(x, y, i % 3 === 0 ? 2.8 : 1.8, 0, Math.PI * 2); ctx.fill();
    });
    if (layers > 1) {
        ctx.strokeStyle = 'rgba(120,76,20,0.55)'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(14, 40); ctx.quadraticCurveTo(40, 30, 62, 42); ctx.quadraticCurveTo(76, 48, 88, 40); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(12, 66); ctx.quadraticCurveTo(36, 58, 56, 68); ctx.quadraticCurveTo(72, 74, 88, 66); ctx.stroke();
    } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(14, 30); ctx.quadraticCurveTo(34, 22, 52, 30); ctx.stroke();
    }
}

function drawBoard(ctx, size, pad, cell, cols, rows) {
    // ctx here is in a 100-unit space; draw in px instead.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, '#e0f7ff'); g.addColorStop(1, '#bae6fd');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(4, 4, size - 8, size - 8, 26) : ctx.rect(4, 4, size - 8, size - 8);
    ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(pad - 6, pad - 6, cell * cols + 12, cell * rows + 12, 18) : ctx.rect(pad - 6, pad - 6, cell * cols + 12, cell * rows + 12);
    ctx.clip();
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(255,255,255,0.42)' : 'rgba(56,189,248,0.16)';
            ctx.fillRect(pad + c * cell, pad + r * cell, cell, cell);
        }
    }
    ctx.restore();
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(pad - 6, pad - 6, cell * cols + 12, cell * rows + 12, 18) : ctx.rect(pad - 6, pad - 6, cell * cols + 12, cell * rows + 12);
    ctx.lineWidth = 5; ctx.strokeStyle = '#0284c7'; ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(4, 4, size - 8, size - 8, 26) : ctx.rect(4, 4, size - 8, size - 8);
    ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
}

export const iconURL = {}; // data: URLs of each creature, for the DOM goal chips

function add(scene, key, size, draw) {
    const { cv, ctx } = canvas(size);
    draw(ctx);
    scene.textures.addCanvas(key, cv);
    return cv;
}

export const texKey = (kind, sp) => (sp === 'whirl' ? 'whirl' : sp ? 'c' + kind + '-' + sp : 'c' + kind);

export function bakeTextures(scene, kinds, boardPx, pad, rows, cols) {
    for (let k = 0; k < kinds; k++) {
        const cv = add(scene, 'c' + k, TEX, (ctx) => CREATURES[k](ctx, REST));
        for (let f = 1; f < FRAMES; f++) add(scene, 'c' + k + '-a' + f, TEX, (ctx) => CREATURES[k](ctx, { a: f / FRAMES }));
        add(scene, 'c' + k + '-blink', TEX, (ctx) => CREATURES[k](ctx, { a: 0, blink: true }));
        add(scene, 'c' + k + '-happy', TEX, (ctx) => CREATURES[k](ctx, { a: 0, happy: true }));
        // a small copy for the goal chips
        const small = document.createElement('canvas');
        small.width = 64; small.height = 64;
        small.getContext('2d').drawImage(cv, 0, 0, 64, 64);
        iconURL[k] = small.toDataURL();
        ['row', 'col', 'bomb'].forEach((sp) => add(scene, 'c' + k + '-' + sp, TEX, (ctx) => drawSpecial(ctx, k, sp)));
    }
    add(scene, 'whirl', TEX, drawWhirl);
    add(scene, 'sand1', TEX, (ctx) => drawSand(ctx, 1));
    add(scene, 'sand2', TEX, (ctx) => drawSand(ctx, 2));
    const sandSmall = document.createElement('canvas');
    sandSmall.width = 64; sandSmall.height = 64;
    sandSmall.getContext('2d').drawImage(scene.textures.get('sand1').getSourceImage(), 0, 0, 64, 64);
    iconURL.sand = sandSmall.toDataURL();

    const cv = document.createElement('canvas');
    cv.width = boardPx; cv.height = boardPx;
    drawBoard(cv.getContext('2d'), boardPx, pad, CELL, cols, rows);
    scene.textures.addCanvas('board', cv);

    add(scene, 'spark', 32, (ctx) => {
        ctx.beginPath(); ctx.arc(50, 50, 40, 0, Math.PI * 2);
        ctx.fillStyle = '#fff'; ctx.fill();
    });
    add(scene, 'bubble', 64, (ctx) => {
        ctx.beginPath(); ctx.arc(50, 50, 40, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(224,247,255,0.55)'; ctx.fill();
        ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
        ctx.beginPath(); ctx.arc(50, 50, 26, Math.PI * 1.05, Math.PI * 1.45);
        ctx.lineWidth = 8; ctx.strokeStyle = '#fff'; ctx.stroke();
    });
}
