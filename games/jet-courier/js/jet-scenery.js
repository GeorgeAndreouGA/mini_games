// Jet Courier scenery: builds the painted city layers, glow and particle textures once
// (as canvas textures) so the game only scrolls and tints them every frame.

function rnd(a, b) { return a + Math.random() * (b - a); }
function rint(a, b) { return Math.floor(rnd(a, b + 1)); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

function canvasTex(scene, key, w, h, draw) {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const tex = scene.textures.createCanvas(key, w, h);
    draw(tex.context, w, h);
    tex.refresh();
    return tex;
}

function radial(ctx, x, y, r, stops) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    for (const [o, c] of stops) g.addColorStop(o, c);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
}

// Made-up brands for rooftop billboards and neon signs.
const SIGNS = [
    { text: 'PARCEL PRO', bg: '#1d4ed8', fg: '#fde047', neon: '#60a5fa' },
    { text: 'ZAP COLA', bg: '#b91c1c', fg: '#ffffff', neon: '#f87171' },
    { text: 'SKY NOODLES', bg: '#f59e0b', fg: '#1f2937', neon: '#fbbf24' },
    { text: 'VOLT', bg: '#111827', fg: '#22d3ee', neon: '#22d3ee' },
    { text: 'OPEN 24H', bg: '#14532d', fg: '#86efac', neon: '#4ade80' },
    { text: 'HOTEL', bg: '#4c1d95', fg: '#f0abfc', neon: '#e879f9' }
];

function windowGrid(ctx, lit, x, top, w, bottom, opts) {
    const { cw, ch, gx, gy, glass, litChance } = opts;
    for (let wy = top + gy; wy < bottom - ch - 4; wy += ch + gy) {
        for (let wx = x + gx; wx < x + w - cw - gx + 1; wx += cw + gx) {
            ctx.fillStyle = glass;
            ctx.fillRect(wx, wy, cw, ch);
            // sky reflection on the upper half
            ctx.fillStyle = 'rgba(255,255,255,0.10)';
            ctx.fillRect(wx, wy, cw, ch * 0.45);
            if (Math.random() < litChance) {
                lit.fillStyle = pick(['#ffd27a', '#ffe8a3', '#fff3c4', '#ffc46b', '#bfe3ff']);
                lit.globalAlpha = rnd(0.65, 1);
                lit.fillRect(wx, wy, cw, ch);
                lit.globalAlpha = 1;
            }
        }
    }
}

export function buildScenery(scene) {
    // Soft round glow, used with ADD blending for every light in the game.
    canvasTex(scene, 'jet-glow', 64, 64, (c) => radial(c, 32, 32, 32, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]));
    canvasTex(scene, 'jet-spark', 16, 16, (c) => radial(c, 8, 8, 8, [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.8)'], [1, 'rgba(255,255,255,0)']]));
    canvasTex(scene, 'jet-smoke', 48, 48, (c) => {
        for (let i = 0; i < 5; i++) radial(c, rnd(16, 32), rnd(16, 32), rnd(10, 16), [[0, 'rgba(235,235,240,0.55)'], [1, 'rgba(235,235,240,0)']]);
    });

    // Clouds: overlapping soft blobs, shaded underneath.
    for (let k = 0; k < 3; k++) {
        canvasTex(scene, 'jet-cloud' + k, 260, 120, (c) => {
            const n = rint(6, 9);
            for (let i = 0; i < n; i++) {
                const x = 40 + (i / (n - 1)) * 180 + rnd(-10, 10);
                const y = 70 - Math.sin((i / (n - 1)) * Math.PI) * rnd(18, 34);
                const r = rnd(26, 42);
                radial(c, x, y, r, [[0, 'rgba(255,255,255,1)'], [0.6, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]);
            }
            c.globalCompositeOperation = 'source-atop';
            const g = c.createLinearGradient(0, 40, 0, 110);
            g.addColorStop(0, 'rgba(0,0,0,0)');
            g.addColorStop(1, 'rgba(60,70,100,0.35)');
            c.fillStyle = g;
            c.fillRect(0, 0, 260, 120);
        });
    }

    // Coin: gold disc with rim, bevel and a parcel-star emblem.
    canvasTex(scene, 'jet-coin', 40, 40, (c) => {
        radial(c, 20, 20, 19, [[0, '#fff3b0'], [0.55, '#fcd34d'], [0.85, '#d97706'], [1, '#92400e']]);
        c.strokeStyle = '#78350f';
        c.lineWidth = 2;
        c.beginPath(); c.arc(20, 20, 18, 0, Math.PI * 2); c.stroke();
        c.strokeStyle = 'rgba(255,247,200,0.9)';
        c.lineWidth = 2;
        c.beginPath(); c.arc(20, 20, 13, 0, Math.PI * 2); c.stroke();
        c.fillStyle = '#b45309';
        c.beginPath();
        for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
            const r = i % 2 ? 4 : 9;
            c.lineTo(20 + Math.cos(a) * r, 20 + Math.sin(a) * r);
        }
        c.closePath(); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.75)';
        c.beginPath(); c.ellipse(14, 12, 5, 3, -0.6, 0, Math.PI * 2); c.fill();
    });

    // Far skyline: hazy silhouettes (tinted toward the sky colour), plus a lit-window layer.
    const FAR_W = 1600;
    const FAR_H = 240;
    const farLit = document.createElement('canvas');
    farLit.width = FAR_W; farLit.height = FAR_H;
    const fl = farLit.getContext('2d');
    canvasTex(scene, 'jet-far', FAR_W, FAR_H, (c) => {
        let x = 0;
        while (x < FAR_W) {
            const w = Math.min(rint(40, 95), FAR_W - x);
            const bh = rint(70, FAR_H - 30);
            const top = FAR_H - bh;
            const g = c.createLinearGradient(0, top, 0, FAR_H);
            g.addColorStop(0, '#ffffff');
            g.addColorStop(1, '#d6dbe6');
            c.fillStyle = g;
            c.fillRect(x, top, w, bh);
            if (Math.random() < 0.3) c.fillRect(x + w / 2 - 1, top - rint(12, 30), 2, 30);
            if (Math.random() < 0.2) { c.beginPath(); c.moveTo(x + 6, top); c.lineTo(x + w / 2, top - rint(14, 26)); c.lineTo(x + w - 6, top); c.fill(); }
            for (let wy = top + 8; wy < FAR_H - 8; wy += 9) {
                for (let wx = x + 5; wx < x + w - 6; wx += 7) {
                    if (Math.random() < 0.28) {
                        fl.fillStyle = pick(['#ffd27a', '#ffe8a3', '#fff3c4']);
                        fl.globalAlpha = rnd(0.4, 0.9);
                        fl.fillRect(wx, wy, 3, 4);
                    }
                }
            }
            x += w + (Math.random() < 0.3 ? rint(4, 16) : 0);
        }
    });
    canvasTex(scene, 'jet-far-lit', FAR_W, FAR_H, (c) => c.drawImage(farLit, 0, 0));

    // Mid city: detailed buildings with side faces, windows, rooftop props and billboards.
    const MID_W = 2000;
    const MID_H = 250;
    const midLit = document.createElement('canvas');
    midLit.width = MID_W; midLit.height = MID_H;
    const ml = midLit.getContext('2d');
    canvasTex(scene, 'jet-mid', MID_W, MID_H, (c) => {
        let x = 10;
        const palette = [['#f1e4d3', '#c9b8a3'], ['#d9dee8', '#aab3c4'], ['#e8d2c2', '#b99a86'], ['#cfd8d0', '#9fb0a3'], ['#e6e1ef', '#b4abc8'], ['#f3ead8', '#cbbd9e']];
        while (x < MID_W - 60) {
            const w = Math.min(rint(80, 150), MID_W - x - 20);
            const bh = rint(90, MID_H - 40);
            const top = MID_H - bh;
            const [face, side] = pick(palette);
            const sideW = Math.round(w * 0.14);
            // side face (gives depth) then the front face
            c.fillStyle = side;
            c.fillRect(x + w - sideW, top + 6, sideW, bh);
            const g = c.createLinearGradient(0, top, 0, MID_H);
            g.addColorStop(0, face);
            g.addColorStop(1, side);
            c.fillStyle = g;
            c.fillRect(x, top, w - sideW, bh);
            // cornice + parapet
            c.fillStyle = 'rgba(0,0,0,0.18)';
            c.fillRect(x - 3, top, w - sideW + 6, 6);
            c.fillStyle = 'rgba(255,255,255,0.35)';
            c.fillRect(x - 3, top, w - sideW + 6, 2);
            // floor bands
            c.fillStyle = 'rgba(0,0,0,0.06)';
            for (let by = top + 26; by < MID_H; by += 26) c.fillRect(x, by, w - sideW, 3);
            windowGrid(c, ml, x, top + 8, w - sideW, MID_H, {
                cw: rint(8, 12), ch: rint(11, 15), gx: rint(6, 9), gy: rint(8, 11),
                glass: pick(['#3b4a63', '#33475b', '#41506a', '#2f3e55']), litChance: 0.42
            });
            // shop front at street level
            c.fillStyle = 'rgba(20,25,35,0.85)';
            c.fillRect(x + 6, MID_H - 22, w - sideW - 12, 22);
            ml.fillStyle = pick(['#ffd27a', '#bfe3ff', '#fde68a']);
            ml.globalAlpha = 0.8;
            ml.fillRect(x + 8, MID_H - 20, w - sideW - 16, 18);
            ml.globalAlpha = 1;
            const awning = pick(['#dc2626', '#2563eb', '#16a34a', '#f59e0b', '#7c3aed']);
            for (let ax = x + 4; ax < x + w - sideW - 4; ax += 12) {
                c.fillStyle = ((ax - x) / 12) % 2 < 1 ? awning : '#f8fafc';
                c.fillRect(ax, MID_H - 30, 12, 8);
            }

            // rooftop props
            const roll = Math.random();
            if (roll < 0.28 && w > 90) {
                // billboard with neon edge (lit at night)
                const s = pick(SIGNS);
                const bw = Math.min(w - 20, 110);
                const bx = x + (w - sideW - bw) / 2;
                const by = top - 44;
                c.fillStyle = '#374151';
                c.fillRect(bx + 10, by + 30, 4, 16);
                c.fillRect(bx + bw - 14, by + 30, 4, 16);
                c.fillStyle = s.bg;
                c.fillRect(bx, by, bw, 32);
                c.strokeStyle = '#1f2937'; c.lineWidth = 2; c.strokeRect(bx, by, bw, 32);
                c.fillStyle = s.fg;
                c.font = 'bold 15px Impact, "Arial Black", sans-serif';
                c.textAlign = 'center'; c.textBaseline = 'middle';
                c.fillText(s.text, bx + bw / 2, by + 17, bw - 8);
                ml.strokeStyle = s.neon; ml.lineWidth = 3; ml.strokeRect(bx - 1, by - 1, bw + 2, 34);
                ml.fillStyle = s.neon; ml.globalAlpha = 0.35; ml.fillRect(bx, by, bw, 32); ml.globalAlpha = 1;
                ml.fillStyle = s.fg; ml.font = c.font; ml.textAlign = 'center'; ml.textBaseline = 'middle';
                ml.fillText(s.text, bx + bw / 2, by + 17, bw - 8);
            } else if (roll < 0.5) {
                // water tank on legs
                const tx = x + rint(12, Math.max(14, w - sideW - 40));
                c.fillStyle = '#6b4f3a';
                c.fillRect(tx + 3, top - 10, 3, 10); c.fillRect(tx + 21, top - 10, 3, 10);
                c.fillStyle = '#8b6a4f';
                c.fillRect(tx, top - 34, 27, 25);
                c.beginPath(); c.moveTo(tx - 2, top - 34); c.lineTo(tx + 13.5, top - 46); c.lineTo(tx + 29, top - 34); c.fill();
                c.fillStyle = 'rgba(0,0,0,0.2)';
                for (let k = 0; k < 4; k++) c.fillRect(tx, top - 31 + k * 6, 27, 1.5);
            } else if (roll < 0.7) {
                // AC units + antenna with a red beacon
                c.fillStyle = '#9ca3af';
                c.fillRect(x + 10, top - 12, 22, 12);
                c.fillRect(x + 38, top - 9, 16, 9);
                c.fillStyle = '#4b5563';
                c.fillRect(x + w - sideW - 22, top - 46, 3, 46);
                ml.fillStyle = '#ff4d4d';
                ml.beginPath(); ml.arc(x + w - sideW - 20.5, top - 47, 3, 0, Math.PI * 2); ml.fill();
            } else if (roll < 0.82) {
                // vertical neon sign on the facade
                const s = pick(SIGNS);
                const sx = x + w - sideW - 18;
                const sy = top + 20;
                const letters = s.text.replace(/\s/g, '').slice(0, 5);
                c.fillStyle = '#1f2937';
                c.fillRect(sx, sy, 14, letters.length * 15 + 8);
                ml.fillStyle = s.neon;
                ml.font = 'bold 13px Impact, "Arial Black", sans-serif';
                ml.textAlign = 'center'; ml.textBaseline = 'middle';
                for (let i = 0; i < letters.length; i++) ml.fillText(letters[i], sx + 7, sy + 11 + i * 15);
                c.fillStyle = s.neon;
                c.globalAlpha = 0.5;
                c.font = ml.font; c.textAlign = 'center'; c.textBaseline = 'middle';
                for (let i = 0; i < letters.length; i++) c.fillText(letters[i], sx + 7, sy + 11 + i * 15);
                c.globalAlpha = 1;
            }
            x += w + rint(2, 14);
        }
    });
    canvasTex(scene, 'jet-mid-lit', MID_W, MID_H, (c) => c.drawImage(midLit, 0, 0));

    // Street furniture just behind the courier: lamp posts, trees, benches, hydrants.
    const NEAR_W = 1040;
    const NEAR_H = 150;
    const lamps = [];
    canvasTex(scene, 'jet-near', NEAR_W, NEAR_H, (c) => {
        for (let k = 0; k < 4; k++) {
            const lx = 60 + k * 260;
            // tree between lamps
            const tx = lx + 130 + rnd(-30, 30);
            c.fillStyle = '#5b4636';
            c.fillRect(tx - 4, NEAR_H - 60, 8, 60);
            for (let i = 0; i < 7; i++) {
                const bx = tx + rnd(-30, 30);
                const by = NEAR_H - 80 + rnd(-26, 14);
                radial(c, bx, by, rnd(18, 28), [[0, '#5fa35a'], [0.7, '#3f7d42'], [1, 'rgba(47,93,52,0)']]);
            }
            // bench / hydrant
            if (k % 2) {
                c.fillStyle = '#7c4a2a';
                c.fillRect(lx + 50, NEAR_H - 18, 46, 5);
                c.fillRect(lx + 50, NEAR_H - 28, 46, 4);
                c.fillStyle = '#374151';
                c.fillRect(lx + 54, NEAR_H - 14, 3, 14); c.fillRect(lx + 89, NEAR_H - 14, 3, 14);
            } else {
                c.fillStyle = '#dc2626';
                c.fillRect(lx + 70, NEAR_H - 20, 10, 20);
                c.fillRect(lx + 67, NEAR_H - 14, 16, 4);
                c.beginPath(); c.arc(lx + 75, NEAR_H - 20, 5, Math.PI, 0); c.fill();
            }
            // lamp post with a curved arm
            c.strokeStyle = '#2b3240';
            c.lineWidth = 5;
            c.beginPath();
            c.moveTo(lx, NEAR_H);
            c.lineTo(lx, 26);
            c.quadraticCurveTo(lx, 10, lx + 18, 10);
            c.stroke();
            c.fillStyle = '#2b3240';
            c.fillRect(lx - 5, NEAR_H - 10, 10, 10);
            c.fillRect(lx + 12, 8, 22, 7);
            c.fillStyle = '#fff4c2';
            c.fillRect(lx + 14, 15, 18, 3);
            lamps.push({ x: lx + 23, y: 17 });
        }
    });

    // Road tile: sidewalk, curb, asphalt with lane dashes (period 80 px matches the old dashes).
    canvasTex(scene, 'jet-road', 320, 64, (c) => {
        c.fillStyle = '#b9bec7';
        c.fillRect(0, 0, 320, 12);
        c.fillStyle = 'rgba(0,0,0,0.12)';
        for (let x = 0; x < 320; x += 40) c.fillRect(x, 0, 2, 12);
        c.fillStyle = '#e5e7eb';
        c.fillRect(0, 0, 320, 2);
        c.fillStyle = '#6b7280';
        c.fillRect(0, 12, 320, 4);
        const g = c.createLinearGradient(0, 16, 0, 64);
        g.addColorStop(0, '#2b2f38');
        g.addColorStop(1, '#3a3f4a');
        c.fillStyle = g;
        c.fillRect(0, 16, 320, 48);
        for (let i = 0; i < 500; i++) {
            c.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
            c.fillRect(rnd(0, 320), rnd(16, 64), 2, 2);
        }
        c.fillStyle = '#facc15';
        for (let x = 0; x < 320; x += 80) c.fillRect(x, 36, 40, 5);
        c.fillStyle = 'rgba(255,255,255,0.25)';
        for (let x = 0; x < 320; x += 80) c.fillRect(x, 36, 40, 1.5);
    });

    // Vignette that darkens the corners a little for a cinematic frame.
    canvasTex(scene, 'jet-vignette', 400, 225, (c, w, h) => {
        const g = c.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.62);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(0,0,20,0.55)');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
    });

    return { FAR_H, MID_H, NEAR_H, NEAR_W, lamps };
}
