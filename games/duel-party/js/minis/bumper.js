import { Mini } from './base.js';
import { view, PLAYERS, INK, WHITE, clamp, lerp, rand, drawMascot, skyBands, playSound, motionOff } from '../common.js';
import { Spring, hands } from '../anim.js';

const BR = 31;          // bumper radius
const R0 = 186;         // starting radius of the ice floe
const DASH = 560;       // dash speed
const COOLDOWN = 0.75;  // seconds between dashes
const FRICTION = 1.55;
const SPIN = 3.1;       // aim arrow speed, radians per second
const SHRINK_AFTER = 3.5;

export class Bumper extends Mini {
    constructor(s) {
        super(s);
        const { W, H } = view;
        this.cx = W / 2;
        this.cy = H * 0.585;
        this.R = R0;
        this.pt = 0;       // seconds of actual play (the floe starts melting after a few)
        this.cracks = [];
        for (let i = 0; i < 16; i++) this.cracks.push({ a: rand(0, Math.PI * 2), l: rand(0.5, 1), b: rand(-0.25, 0.25) });
        this.b = [null,
            { x: this.cx - 112, y: this.cy, vx: 0, vy: 0, a: 0, w: SPIN, cd: 0, out: false, fall: 0, squash: 0, shout: 0 },
            { x: this.cx + 112, y: this.cy, vx: 0, vy: 0, a: Math.PI, w: -SPIN, cd: 0, out: false, fall: 0, squash: 0, shout: 0 }
        ];
        for (const p of [1, 2]) {
            const b = this.b[p];
            b.jelly = new Spring(520, 15);
            b.hitA = 0;
        }
        this.winT = 0;
        this.drawBg();
    }

    drawBg() {
        const { W, H } = view;
        const g = this.s.bgG;
        skyBands(g, 0, 0, W, H, 0x0e7490, 0x1e3a8a, 18);
        g.lineStyle(4, 0xffffff, 0.12);
        for (let i = 0; i < 26; i++) {
            const x = (i * 197) % W;
            const y = 90 + ((i * 131) % (H - 100));
            g.beginPath();
            g.arc(x, y, 22 + (i % 4) * 8, 1.15 * Math.PI, 1.85 * Math.PI, false);
            g.strokePath();
        }
    }

    press(p) {
        const b = this.b[p];
        if (this.ended || b.out || this.s.state !== 'play') return;
        if (b.cd > 0) {
            playSound('nope');
            return;
        }
        b.vx += Math.cos(b.a) * DASH;
        b.vy += Math.sin(b.a) * DASH;
        b.cd = COOLDOWN;
        b.squash = 0.18;
        b.shout = 0.3;
        b.hitA = b.a;
        b.jelly.kick(5);
        this.s.fx.sparks(b.x, b.y, 8, 0xffffff, 260);
        playSound('dash', p);
    }

    update(dt) {
        this.t += dt;
        const play = !this.ended && this.s.state === 'play';
        const live = this.s.state === 'play' || this.s.state === 'countdown' || this.s.state === 'intro';
        const g = this.s;

        if (play) this.pt += dt;
        if (this.ended) this.winT += dt;
        if (play && this.pt > SHRINK_AFTER) {
            this.R = Math.max(54, this.R - (7 + (this.pt - SHRINK_AFTER) * 0.9) * dt);
        }

        for (const p of [1, 2]) {
            const b = this.b[p];
            b.squash = Math.max(0, b.squash - dt);
            b.shout = Math.max(0, b.shout - dt);
            b.jelly.update(dt);
            if (b.out) {
                b.fall += dt;
                b.vx *= Math.exp(-0.8 * dt);
                b.vy *= Math.exp(-0.8 * dt);
                b.x += b.vx * dt;
                b.y += b.vy * dt;
                continue;
            }
            if (!this.ended || live) b.a += b.w * dt;
            b.cd = Math.max(0, b.cd - dt);
            const f = Math.exp(-FRICTION * dt);
            b.vx *= f;
            b.vy *= f;
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            if (Math.hypot(b.vx, b.vy) > 220 && !motionOff() && Math.random() < 0.5) {
                g.fx.sparks(b.x - b.vx * 0.04, b.y - b.vy * 0.04, 1, 0xe0f2fe, 60);
            }
        }

        // bumper vs bumper
        const [, a, c] = this.b;
        if (!a.out && !c.out) {
            const dx = c.x - a.x;
            const dy = c.y - a.y;
            const dist = Math.hypot(dx, dy) || 0.001;
            const minD = BR * 2;
            if (dist < minD) {
                const nx = dx / dist, ny = dy / dist;
                const over = minD - dist;
                a.x -= nx * over / 2; a.y -= ny * over / 2;
                c.x += nx * over / 2; c.y += ny * over / 2;
                const rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
                if (rv < 0) {
                    const j = -(1 + 0.92) * rv / 2;
                    a.vx -= j * nx; a.vy -= j * ny;
                    c.vx += j * nx; c.vy += j * ny;
                    const hit = -rv;
                    if (hit > 90) {
                        const mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2;
                        g.fx.sparks(mx, my, 10, 0xfde047, 320);
                        g.fx.ring(mx, my, WHITE, 8, 44, 0.3);
                        playSound('bump', clamp(hit / 500, 0, 1));
                        g.shake(clamp(hit / 500, 0, 1) * 0.008, 130);
                        a.squash = c.squash = 0.18;
                        // flatten both blobs along the line they met on
                        a.hitA = c.hitA = Math.atan2(ny, nx);
                        const dent = -(2.5 + clamp(hit / 500, 0, 1) * 5);
                        a.jelly.kick(dent);
                        c.jelly.kick(dent);
                    }
                }
            }
        }

        // falling off the floe
        if (play) {
            const out = [];
            for (const p of [1, 2]) {
                const b = this.b[p];
                if (!b.out && Math.hypot(b.x - this.cx, b.y - this.cy) > this.R) {
                    b.out = true;
                    b.fall = 0;
                    out.push(p);
                    g.fx.drops(b.x, b.y, 18, 0xbae6fd, 0, -380);
                    g.fx.ring(b.x, b.y, 0xe0f2fe, 12, 80, 0.55);
                    playSound('splash');
                }
            }
            if (out.length === 2) {
                this.s.endRound(0, 'Both took a swim! No point.');
            } else if (out.length === 1) {
                const winner = out[0] === 1 ? 2 : 1;
                this.s.endRound(winner, PLAYERS[winner].name + ' stays on the ice!');
            }
        }
    }

    draw(g) {
        const { cx, cy, R } = this;
        const still = motionOff();

        // water ripples
        g.lineStyle(3, WHITE, 0.2);
        g.strokeCircle(cx, cy, R + 16 + (still ? 0 : Math.sin(this.t * 2) * 4));
        g.lineStyle(3, WHITE, 0.1);
        g.strokeCircle(cx, cy, R + 34 + (still ? 0 : Math.sin(this.t * 2 + 1) * 6));

        // the floe
        g.fillStyle(0x000000, 0.25);
        g.fillCircle(cx + 6, cy + 10, R);
        g.fillStyle(0xbae6fd, 1);
        g.fillCircle(cx, cy, R);
        g.fillStyle(0xe0f2fe, 1);
        g.fillCircle(cx, cy, Math.max(4, R - 14));
        g.fillStyle(WHITE, 0.55);
        g.fillEllipse(cx - R * 0.35, cy - R * 0.45, R * 0.5, R * 0.18);
        g.lineStyle(5, INK, 1);
        g.strokeCircle(cx, cy, R);
        // centre mark
        g.lineStyle(3, 0x7dd3fc, 0.9);
        g.strokeCircle(cx, cy, 26);
        // cracks grow as the floe melts
        const melt = clamp((R0 - R) / (R0 - 60), 0, 1);
        if (melt > 0.02) {
            g.lineStyle(3, 0x38bdf8, 0.8);
            for (const c of this.cracks) {
                const len = (14 + 54 * c.l) * melt * 2;
                const x0 = cx + Math.cos(c.a) * (R - 3);
                const y0 = cy + Math.sin(c.a) * (R - 3);
                const x1 = cx + Math.cos(c.a + c.b) * (R - 3 - len);
                const y1 = cy + Math.sin(c.a + c.b) * (R - 3 - len);
                g.lineBetween(x0, y0, x1, y1);
            }
            // warning rim
            g.lineStyle(4, 0xef4444, 0.75);
            const n = 36;
            for (let i = 0; i < n; i += 2) {
                g.beginPath();
                g.arc(cx, cy, R - 8, (i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2, false);
                g.strokePath();
            }
        }

        const winner = this.ended ? (this.b[1].out ? 2 : (this.b[2].out ? 1 : 0)) : 0;
        // bumpers: draw the one that fell first, so the survivor is on top
        for (const p of [1, 2]) {
            const b = this.b[p];
            const pal = PLAYERS[p];
            const dir = p === 1 ? 1 : -1;
            const r = BR * 1.08;
            const clock = still ? 0 : this.t;
            let sx = 1, sy = 1, alpha = 1, rot = 0, lift = 0;
            let arms = hands.rest(clock);
            let face = 'determined';
            let sweat = false;
            const speed = Math.hypot(b.vx, b.vy);
            const fromMiddle = Math.hypot(b.x - this.cx, b.y - this.cy);
            const teeter = !b.out && !this.ended && this.s.state === 'play' && fromMiddle > this.R - BR * 1.1 && speed < 260;
            if (b.out) {
                const k = clamp(b.fall / 0.8, 0, 1);
                const sc = 1 - k;
                if (sc <= 0.02) continue;
                sx = sc; sy = sc; alpha = 1 - k * 0.5; rot = still ? 0 : b.fall * 6 * dir;
                face = 'shock';
                arms = hands.flail(clock);
            } else {
                if (this.ended && winner === p) {
                    const air = still ? 0 : Math.abs(Math.sin(this.winT * 9));
                    lift = air * 20;
                    face = 'joy';
                    arms = hands.cheer(clock);
                } else if (teeter) {
                    // about to go over: windmill the arms
                    face = 'shock';
                    arms = hands.flail(clock);
                    sweat = !still;
                    rot = still ? 0 : Math.sin(this.t * 16) * 0.22;
                } else if (b.shout > 0) {
                    face = 'shout';
                    arms = [[-1.24, 0.02], [1.24, 0.02]];
                } else if (speed > 90) {
                    arms = [[-1.25, -0.2], [1.25, -0.2]];
                }
                rot += still ? 0 : clamp(b.vx / 1500, -0.25, 0.25);
                if (!still) sy += Math.sin(this.t * 3.2 + p * 2) * 0.022;
                g.fillStyle(0x000000, 0.2);
                g.fillEllipse(b.x + 4, b.y + BR * 0.95, BR * (2 - lift / 40), 14 - lift / 5);
            }
            // squash on a knock (spring), stretch when sliding fast
            let stretch = null;
            if (!still && !b.out) {
                const j = clamp(b.jelly.x, -0.32, 0.26);
                if (Math.abs(j) > 0.015) stretch = { a: b.hitA - rot, k: j };
                else if (speed > 140) stretch = { a: Math.atan2(b.vy, b.vx) - rot, k: Math.min(0.16, (speed - 140) / 2200) };
            }
            drawMascot(g, b.x, b.y - lift, r, pal, {
                face, sx, sy, alpha, rot, stretch, hands: arms, sweat, t: clock, feet: false,
                lookX: Math.cos(b.a), lookY: Math.sin(b.a)
            });
        }

        // aim arrows + cooldown rings (on top)
        const showAim = !this.ended || this.s.state === 'result';
        for (const p of [1, 2]) {
            const b = this.b[p];
            if (b.out || !showAim) continue;
            const pal = PLAYERS[p];
            const ready = b.cd <= 0;
            const col = ready ? pal.main : 0x9ca3af;
            const ca = Math.cos(b.a), sa = Math.sin(b.a);
            // dotted guide
            g.fillStyle(col, ready ? 0.7 : 0.35);
            for (let i = 0; i < 5; i++) g.fillCircle(b.x + ca * (BR + 62 + i * 17), b.y + sa * (BR + 62 + i * 17), 3.4 - i * 0.3);
            // arrow
            const x0 = b.x + ca * (BR + 8), y0 = b.y + sa * (BR + 8);
            const x1 = b.x + ca * (BR + 52), y1 = b.y + sa * (BR + 52);
            g.lineStyle(11, INK, 1);
            g.lineBetween(x0, y0, x1, y1);
            const hx = b.x + ca * (BR + 70), hy = b.y + sa * (BR + 70);
            const nx = -sa, ny = ca;
            g.fillStyle(INK, 1);
            g.fillTriangle(x1 + nx * 15, y1 + ny * 15, x1 - nx * 15, y1 - ny * 15, hx, hy);
            g.lineStyle(6, col, 1);
            g.lineBetween(x0, y0, x1, y1);
            g.fillStyle(col, 1);
            g.fillTriangle(x1 + nx * 10, y1 + ny * 10, x1 - nx * 10, y1 - ny * 10, b.x + ca * (BR + 62), b.y + sa * (BR + 62));
            // cooldown ring
            if (!ready) {
                g.lineStyle(5, pal.main, 0.9);
                g.beginPath();
                g.arc(b.x, b.y, BR + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - b.cd / COOLDOWN), false);
                g.strokePath();
            }
        }
    }
}

Bumper.meta = {
    id: 'bump',
    title: 'Bumper Floe',
    short: 'Bump',
    tipKey: 'Hit your key to dash along your arrow. Shove your rival off!',
    tipTouch: 'Tap your side to dash along your arrow. Shove your rival off!'
};
