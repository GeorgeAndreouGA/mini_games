// Breakout's Locker: missions, perks, donut flavours and paddle styles.
// The shared machinery is in arcade-meta.js.
import { createMeta } from './arcade-meta.js';

// The ball is a donut. base is the dough and glaze the icing; sprinkles are drawn on top.
export const BALLS = {
    pink:      { base: '#f9a8d4', glaze: '#f472b6', hole: '#fff7e6' },
    chocolate: { base: '#d9a066', glaze: '#6b3e26', hole: '#fff7e6' },
    mint:      { base: '#fde68a', glaze: '#5eead4', hole: '#fff7e6' },
    berry:     { base: '#f5d0fe', glaze: '#6366f1', hole: '#fff7e6' },
    lemon:     { base: '#fde68a', glaze: '#fde047', hole: '#fff7e6' },
    galaxy:    { base: '#a5b4fc', glaze: '#1e1b4b', hole: '#fff7e6', stars: true }
};

// The paddle. fill is the body, hi the lighter top half, stripe an optional second colour.
export const PADDLES = {
    steel: { fill: '#a0a0b0', hi: '#d4d4e0' },
    candy: { fill: '#ef4444', hi: '#fca5a5', stripe: '#ffffff' },
    ocean: { fill: '#0ea5e9', hi: '#7dd3fc' },
    gold:  { fill: '#f59e0b', hi: '#fde68a' },
    neon:  { fill: '#7c3aed', hi: '#c4b5fd', glow: '#22d3ee' }
};

export const hooks = { sfx: null, onOpen: null, onClose: null, onChange: null };

function drawDonut(ctx, x, y, r, b) {
    ctx.fillStyle = b.base;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = b.glaze;
    ctx.beginPath(); ctx.arc(x, y, r * 0.9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = b.hole;
    ctx.beginPath(); ctx.arc(x, y, r * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(x, y, r * 0.34, 0, Math.PI * 2); ctx.stroke();
    const sp = ['#22d3ee', '#fbbf24', '#a78bfa', '#4ade80', '#f97316', '#38bdf8'];
    for (let i = 0; i < 6; i++) {
        const a = 0.2 + i * 1.05;
        ctx.strokeStyle = b.stars ? '#ffffff' : sp[i];
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r * 0.65 - 1.6, y + Math.sin(a) * r * 0.65 - 1);
        ctx.lineTo(x + Math.cos(a) * r * 0.65 + 1.6, y + Math.sin(a) * r * 0.65 + 1);
        ctx.stroke();
    }
}

function drawPaddle(ctx, x, y, w, h, p) {
    ctx.save();
    if (p.glow) { ctx.shadowColor = p.glow; ctx.shadowBlur = 8; }
    ctx.fillStyle = p.fill;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, 4) : ctx.rect(x, y, w, h); ctx.fill();
    ctx.restore();
    if (p.stripe) {
        ctx.save();
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, 4) : ctx.rect(x, y, w, h); ctx.clip();
        ctx.fillStyle = p.stripe;
        for (let sx = x + 4; sx < x + w; sx += 12) ctx.fillRect(sx, y, 5, h);
        ctx.restore();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(x + 2, y + 1.5, w - 4, h / 2 - 1);
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, 4) : ctx.rect(x, y, w, h); ctx.stroke();
}

function preview(ctx, w, h, item, kind) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fff7e6';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(17,17,17,0.12)';
    for (let x = 4; x < w; x += 8) for (let y = 4; y < h; y += 8) ctx.fillRect(x, y, 1.5, 1.5);
    if (kind === 'ball') {
        drawDonut(ctx, w / 2, h / 2, 12, BALLS[item.id] || BALLS.pink);
    } else {
        drawDonut(ctx, w / 2, 9, 5, BALLS.pink);
        drawPaddle(ctx, w / 2 - 24, h - 14, 48, 9, PADDLES[item.id] || PADDLES.steel);
    }
}

export const meta = createMeta({
    key: 'breakout:meta',
    title: 'Breakout Locker',
    coinName: 'coins',
    tiers: 5,
    ranks: [[0, 'BENCH WARMER'], [3, 'PADDLE PUSHER'], [8, 'BRICK BREAKER'], [15, 'DEMOLISHER'], [25, 'WRECKING BALL'], [40, 'BREAKOUT KING']],
    reward: (tier, target) => 40 + 30 * tier + (target > 200 ? 15 : 0),
    missions: [
        { id: 'bricks', stat: 'bricks', scope: 'run', text: (n) => 'BREAK ' + n + ' BRICKS IN ONE RUN', targets: [30, 60, 100, 150, 220] },
        { id: 'score', stat: 'score', scope: 'run', set: true, text: (n) => 'SCORE ' + n + ' IN ONE RUN', targets: [1500, 3500, 6000, 9000, 13000] },
        { id: 'level', stat: 'level', scope: 'run', set: true, text: (n) => 'REACH LEVEL ' + n, targets: [2, 3, 4, 6, 8] },
        { id: 'streak', stat: 'streak', scope: 'run', set: true, text: (n) => 'BREAK ' + n + ' BRICKS WITHOUT THE PADDLE', targets: [6, 9, 13, 18, 25] },
        { id: 'allbricks', stat: 'bricks', scope: 'total', text: (n) => 'BREAK ' + n + ' BRICKS', targets: [100, 250, 500, 900, 1500] },
        { id: 'power', stat: 'powerups', scope: 'total', text: (n) => 'CATCH ' + n + ' POWER-UPS', targets: [2, 5, 9, 14, 20] },
        { id: 'blast', stat: 'blasts', scope: 'total', text: (n) => 'SET OFF ' + n + ' BOMB BRICKS', targets: [2, 5, 9, 14, 20] },
        { id: 'tough', stat: 'tough', scope: 'total', text: (n) => 'BREAK ' + n + ' TOUGH BRICKS', targets: [3, 8, 15, 25, 40] },
        { id: 'laser', stat: 'laserBricks', scope: 'total', text: (n) => 'ZAP ' + n + ' BRICKS WITH THE LASER', targets: [4, 10, 18, 30, 45] },
        { id: 'levels', stat: 'levels', scope: 'total', text: (n) => 'CLEAR ' + n + ' LEVELS', targets: [1, 2, 4, 6, 9] }
    ],
    perks: [
        { id: 'life', name: 'SPARE BALL', desc: 'Start every run with one extra life', price: 300 },
        { id: 'widepad', name: 'BIG PADDLE', desc: 'Your paddle is 18% wider', price: 350 },
        { id: 'lucky', name: 'LUCKY BRICKS', desc: 'Power-ups drop 60% more often', price: 300 },
        { id: 'magnet', name: 'PADDLE MAGNET', desc: 'Falling power-ups drift toward your paddle', price: 350 },
        { id: 'sack', name: 'COIN SACK', desc: 'Earn 50% more coins every run', price: 450 }
    ],
    cosmetics: [
        {
            kind: 'ball', label: 'Donut flavours',
            items: [
                { id: 'pink', name: 'PINK GLAZE', desc: 'The original', price: 0 },
                { id: 'chocolate', name: 'CHOCOLATE', desc: 'Rich and dark', price: 120 },
                { id: 'mint', name: 'MINT', desc: 'Cool and fresh', price: 150 },
                { id: 'berry', name: 'BLUEBERRY', desc: 'Purple-blue icing', price: 150 },
                { id: 'lemon', name: 'LEMON', desc: 'Sunny and sharp', price: 200 },
                { id: 'galaxy', name: 'GALAXY', desc: 'Night-sky icing with stars', price: 300 }
            ]
        },
        {
            kind: 'paddle', label: 'Paddle styles',
            items: [
                { id: 'steel', name: 'STEEL', desc: 'Plain and reliable', price: 0 },
                { id: 'candy', name: 'CANDY', desc: 'Red and white stripes', price: 150 },
                { id: 'ocean', name: 'OCEAN', desc: 'Surf-blue', price: 150 },
                { id: 'gold', name: 'GOLD', desc: 'Shiny and heavy', price: 300 },
                { id: 'neon', name: 'NEON', desc: 'Purple with a cyan glow', price: 300 }
            ]
        }
    ],
    preview,
    sfx: (name) => { if (hooks.sfx) hooks.sfx(name); },
    onOpen: () => { if (hooks.onOpen) hooks.onOpen(); },
    onClose: () => { if (hooks.onClose) hooks.onClose(); },
    onChange: () => { if (hooks.onChange) hooks.onChange(); }
});
