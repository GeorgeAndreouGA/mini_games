import { Mini } from './base.js';
import { view, PLAYERS, INK, WHITE, clamp, lerp, drawMascot, skyBands, playSound, motionOff } from '../common.js';

const STEP = 0.045;   // how far one press moves the knot (the knot wins at +/-1)
const SPAN = 200;     // how far the knot travels either way, in board pixels
const GAP = 230;      // distance of each mascot from the middle at the start
const MUD = 0x7c4a21;

export class Tug extends Mini {
    constructor(s) {
        super(s);
        this.k = 0;
        this.kShown = 0;
        this.lean = [0, 0, 0];
        this.fall = 0;
        this.loser = 0;
        this.splashed = false;
        this.cx = view.W / 2;
        this.gy = 410;
        this.drawBg();
    }

    drawBg() {
        const { W, H } = view;
        const g = this.s.bgG;
        const cx = this.cx;
        skyBands(g, 0, 0, W, 330, 0x7dd3fc, 0xe0f2fe, 12);
        // sun
        g.fillStyle(0xfde047, 1);
        g.fillCircle(W * 0.14, 150, 44);
        g.lineStyle(4, INK, 1);
        g.strokeCircle(W * 0.14, 150, 44);
        // clouds
        for (const c of [[W * 0.32, 130, 1], [W * 0.78, 175, 0.8], [W * 0.58, 118, 0.6]]) {
            g.fillStyle(WHITE, 1);
            g.fillEllipse(c[0], c[1], 130 * c[2], 38 * c[2]);
            g.fillEllipse(c[0] - 30 * c[2], c[1] - 14 * c[2], 70 * c[2], 40 * c[2]);
            g.fillEllipse(c[0] + 26 * c[2], c[1] - 10 * c[2], 60 * c[2], 34 * c[2]);
        }
        // hills
        g.fillStyle(0x86efac, 1);
        g.fillEllipse(W * 0.22, 352, 560, 150);
        g.fillEllipse(W * 0.82, 360, 640, 170);
        g.fillStyle(0x4ade80, 1);
        g.fillEllipse(W * 0.52, 372, 700, 120);
        // grass
        g.fillStyle(0x65a30d, 1);
        g.fillRect(0, 394, W, H - 394);
        g.fillStyle(0x84cc16, 1);
        g.fillRect(0, 394, W, 12);
        g.lineStyle(4, INK, 1);
        g.lineBetween(0, 394, W, 394);
        // mud pit
        g.fillStyle(MUD, 1);
        g.fillRect(cx - 66, 394, 132, H - 394);
        g.fillStyle(0x5a3416, 1);
        g.fillRect(cx - 66, 394, 132, 22);
        g.lineStyle(4, INK, 1);
        g.lineBetween(cx - 66, 394, cx - 66, H);
        g.lineBetween(cx + 66, 394, cx + 66, H);
        // goal lines + flags
        for (const p of [1, 2]) {
            const gx = cx + (p === 1 ? -SPAN : SPAN);
            g.lineStyle(5, INK, 1);
            g.lineBetween(gx, 306, gx, 394);
            g.fillStyle(PLAYERS[p].main, 1);
            const dir = p === 1 ? 1 : -1;
            g.fillTriangle(gx, 306, gx, 336, gx + dir * 38, 321);
            g.lineStyle(3, INK, 1);
            g.strokeTriangle(gx, 306, gx, 336, gx + dir * 38, 321);
            g.fillStyle(WHITE, 0.55);
            for (let i = 0; i < 5; i++) g.fillRect(gx - 3, 398 + i * 14, 6, 8);
        }
    }

    press(p) {
        if (this.ended || this.s.state !== 'play') return;
        this.k = clamp(this.k + (p === 2 ? STEP : -STEP), -1, 1);
        this.lean[p] = Math.min(1, this.lean[p] + 0.55);
        const { cx, gy } = this;
        const hx = cx + (p === 1 ? -GAP : GAP) + this.kShown * SPAN;
        this.s.fx.drops(hx + (p === 1 ? -20 : 20), gy - 110, 2, 0xbae6fd, p === 1 ? -120 : 120, -160);
        playSound('pull', p);
        if (Math.abs(this.k) >= 1) {
            const winner = this.k > 0 ? 2 : 1;
            this.loser = winner === 1 ? 2 : 1;
            this.s.endRound(winner, PLAYERS[winner].name + ' wins the tug!');
        }
    }

    update(dt) {
        this.t += dt;
        this.kShown += (this.k - this.kShown) * Math.min(1, dt * 16);
        this.lean[1] = Math.max(0, this.lean[1] - dt * 3);
        this.lean[2] = Math.max(0, this.lean[2] - dt * 3);
        if (this.ended) this.fall += dt;
    }

    draw(g) {
        const { cx, gy } = this;
        const ks = this.kShown;
        const r = 44;
        const ry = gy - 104;                       // rope height
        const pos = [0, cx - GAP + ks * SPAN, cx + GAP + ks * SPAN];
        const baseY = gy - r * 0.95;

        const still = motionOff();
        const poses = [null, null, null];
        for (const p of [1, 2]) {
            const dir = p === 1 ? 1 : -1;               // direction towards the opponent
            const pulse = this.lean[p];
            let x = pos[p];
            let y = baseY;
            let rot = -dir * (0.1 + pulse * 0.3);
            let face = pulse > 0.2 ? 'shout' : 'determined';
            let alpha = 1;
            let sx = 1 + pulse * 0.04, sy = 1 - pulse * 0.04;
            if (this.ended) {
                if (p === this.loser) {
                    const f = this.fall;
                    x = lerp(x, cx, clamp(f * 3, 0, 1));
                    face = 'dizzy';
                    rot = dir * f * 6;
                    if (f > 0.3) y += Math.pow(f - 0.3, 2) * 1500;
                    if (y > gy + 20) alpha = clamp(1 - (y - gy - 20) / 70, 0, 1);
                    if (y > gy + 8 && !this.splashed) {
                        this.splashed = true;
                        this.s.fx.drops(cx, gy, 16, 0x92602f, 0, -420);
                        this.s.fx.ring(cx, gy + 4, 0xfef3c7, 10, 70, 0.5);
                        playSound('splash');
                        this.s.shake(0.006, 160);
                    }
                } else {
                    face = 'cheer';
                    rot = 0;
                    if (!still) y -= Math.abs(Math.sin(this.fall * 9)) * 16;
                }
            } else if (Math.abs(ks) > 0.5 && ks * dir < 0) {
                face = 'shock';                          // being dragged towards the pit
            }
            poses[p] = { x, y, rot, face, alpha, sx, sy };
        }

        // rope
        const gripX1 = pos[1] + 66;
        const gripX2 = pos[2] - 66;
        const taut = 1 - Math.min(1, Math.abs(ks)) * 0.5;
        const wob = still ? 0 : Math.sin(this.t * 40) * 1.5 * Math.max(this.lean[1], this.lean[2]);
        const pts = [];
        for (let i = 0; i <= 24; i++) {
            const u = i / 24;
            pts.push({ x: lerp(gripX1, gripX2, u), y: ry + Math.sin(Math.PI * u) * (16 * taut + wob) });
        }
        g.lineStyle(13, INK, 1);
        g.strokePoints(pts, false, false);
        g.lineStyle(7, 0xe9b872, 1);
        g.strokePoints(pts, false, false);
        // knot + ribbon in the middle
        const kx = (gripX1 + gripX2) / 2;
        const ky = ry + 16 * taut + wob;
        g.fillStyle(0xef4444, 1);
        g.fillTriangle(kx - 14, ky + 6, kx + 14, ky + 6, kx, ky + 54);
        g.lineStyle(3.5, INK, 1);
        g.strokeTriangle(kx - 14, ky + 6, kx + 14, ky + 6, kx, ky + 54);
        g.fillStyle(0xfacc15, 1);
        g.fillCircle(kx, ky, 12);
        g.strokeCircle(kx, ky, 12);

        // shadows
        for (const p of [1, 2]) {
            const q = poses[p];
            g.fillStyle(0x000000, 0.18 * q.alpha);
            g.fillEllipse(q.x, gy + 2, r * 1.7, 16);
        }

        // arms + mascots
        for (const p of [1, 2]) {
            const q = poses[p];
            const dir = p === 1 ? 1 : -1;
            const gx = p === 1 ? gripX1 : gripX2;
            if (!this.ended || p !== this.loser) {
                g.lineStyle(14, INK, 1);
                g.lineBetween(q.x + dir * r * 0.55, q.y - 6, gx, ry + 3);
                g.lineStyle(8, PLAYERS[p].dark, 1);
                g.lineBetween(q.x + dir * r * 0.55, q.y - 6, gx, ry + 3);
                g.fillStyle(PLAYERS[p].light, 1);
                g.fillCircle(gx, ry + 3, 9);
                g.lineStyle(3, INK, 1);
                g.strokeCircle(gx, ry + 3, 9);
            }
            drawMascot(g, q.x, q.y, r, PLAYERS[p], {
                face: q.face, rot: q.rot, alpha: q.alpha, sx: q.sx, sy: q.sy, lookX: dir
            });
        }
    }
}

Tug.meta = {
    id: 'tug',
    title: 'Tug Rope',
    short: 'Tug',
    tipKey: 'Mash your key to pull the knot your way!',
    tipTouch: 'Mash your side to pull the knot your way!'
};
