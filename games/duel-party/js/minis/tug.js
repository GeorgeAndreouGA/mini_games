import { Mini } from './base.js';
import { view, PLAYERS, INK, WHITE, clamp, lerp, drawMascot, fullSky, playSound, motionOff } from '../common.js';
import { Spring, hands } from '../anim.js';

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
        this.jelly = [null, new Spring(), new Spring()];
        this.pulls = [0, 0, 0];     // presses so far: the feet take turns stepping back
        this.skid = [0, 0, 0];
        this.hop = 0;
        this.cx = view.W / 2;
        this.gy = 410;
        this.drawBg();
    }

    drawBg() {
        const { W } = view;
        const g = this.s.bgG;
        const cx = this.cx;
        const { left, right, bottom } = view;
        fullSky(g, 0, 330, 0x7dd3fc, 0xe0f2fe, 12);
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
        g.fillRect(left, 394, right - left, bottom - 394);
        g.fillStyle(0x84cc16, 1);
        g.fillRect(left, 394, right - left, 12);
        g.lineStyle(4, INK, 1);
        g.lineBetween(left, 394, right, 394);
        // mud pit
        g.fillStyle(MUD, 1);
        g.fillRect(cx - 66, 394, 132, bottom - 394);
        g.fillStyle(0x5a3416, 1);
        g.fillRect(cx - 66, 394, 132, 22);
        g.lineStyle(4, INK, 1);
        g.lineBetween(cx - 66, 394, cx - 66, bottom);
        g.lineBetween(cx + 66, 394, cx + 66, bottom);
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
        this.jelly[p].kick(-1.6);
        this.jelly[3 - p].kick(0.7);
        this.pulls[p]++;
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
        this.jelly[1].update(dt);
        this.jelly[2].update(dt);
        if (this.ended) {
            this.fall += dt;
            // the winner jumps for joy and squashes on every landing
            const hop = Math.floor(this.fall * 9 / Math.PI);
            if (hop !== this.hop) {
                this.hop = hop;
                this.jelly[3 - this.loser].kick(-2);
            }
        } else if (this.s.state === 'play' && !motionOff()) {
            // whoever is being dragged kicks up dirt from their heels
            for (const p of [1, 2]) {
                const dir = p === 1 ? 1 : -1;
                if (this.kShown * dir > -0.2) continue;
                this.skid[p] += dt;
                if (this.skid[p] < 0.13) continue;
                this.skid[p] = 0;
                const x = this.cx - dir * GAP + this.kShown * SPAN + dir * 34;
                this.s.fx.drops(x, this.gy - 4, 1, 0x84cc16, dir * 90, -90);
            }
        }
    }

    draw(g) {
        const { cx, gy } = this;
        const ks = this.kShown;
        const r = 44;
        const ry = gy - 70;                        // rope height
        const pos = [0, cx - GAP + ks * SPAN, cx + GAP + ks * SPAN];
        const baseY = gy - r * 0.95;

        const still = motionOff();
        const clock = still ? 0 : this.t;
        const poses = [null, null, null];
        for (const p of [1, 2]) {
            const dir = p === 1 ? 1 : -1;               // direction towards the opponent
            const pulse = this.lean[p];
            const dragged = ks * dir < -0.2;
            const jelly = still ? 0 : this.jelly[p].x;
            let x = pos[p];
            let y = baseY;
            let rot = -dir * (0.12 + pulse * 0.3);
            let face = pulse > 0.2 ? 'shout' : 'determined';
            let alpha = 1;
            let sx = 1 - jelly * 0.7, sy = 1 + jelly + (still ? 0 : Math.sin(this.t * 3.4 + p * 2) * 0.018);
            // heels dug in towards the pit; each pull lifts one foot and plants it further back
            const step = [[dir * 0.22, 0], [dir * 0.22, 0]];
            const foot = (this.pulls[p] + (dir > 0 ? 0 : 1)) % 2;
            if (!still) {
                step[foot][0] -= dir * pulse * 0.34;
                step[foot][1] -= Math.sin(Math.min(1, pulse) * Math.PI) * 0.42;
            }
            let grip = true;
            let arms = null;
            let feet = step;
            let tears = false;
            if (this.ended) {
                grip = false;
                const f = this.fall;
                if (p === this.loser) {
                    x = lerp(x, cx, clamp(f * 3, 0, 1));
                    face = 'dizzy';
                    rot = dir * f * 6;
                    arms = hands.flail(clock);
                    feet = [[Math.sin(f * 22) * 0.3, -0.2], [-Math.sin(f * 22) * 0.3, -0.2]];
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
                    // let go, stagger back, then jump for joy
                    const air = still ? 0 : Math.abs(Math.sin(f * 9));
                    x -= dir * 18 * clamp(f * 4, 0, 1);
                    face = 'joy';
                    rot = still ? 0 : Math.sin(f * 4.5) * 0.14;
                    y -= air * 30;
                    arms = hands.cheer(clock);
                    feet = [[0.08 * air, -0.22 * air], [-0.08 * air, -0.22 * air]];
                }
            } else if (Math.abs(ks) > 0.5 && ks * dir < 0) {
                face = 'shock';                          // being dragged towards the pit
                if (!still) x += Math.sin(this.t * 34) * 1.5;
            }
            poses[p] = { x, y, rot, face, alpha, sx, sy, grip, arms, feet, tears, sweat: !still && !this.ended && dragged };
        }

        // rope
        const gripX1 = pos[1] + 66;
        const gripX2 = pos[2] - 66;
        const taut = 1 - Math.min(1, Math.abs(ks)) * 0.5;
        const wob = still ? 0 : Math.sin(this.t * 40) * 1.5 * Math.max(this.lean[1], this.lean[2]);
        // once somebody lets go the rope drops to the grass
        const drop = this.ended ? clamp(this.fall * 2.4, 0, 1) : 0;
        const pts = [];
        for (let i = 0; i <= 24; i++) {
            const u = i / 24;
            const hang = ry + Math.sin(Math.PI * u) * (16 * taut + wob);
            pts.push({ x: lerp(gripX1, gripX2, u), y: lerp(hang, gy - 6, drop * drop) });
        }
        g.lineStyle(13, INK, 1);
        g.strokePoints(pts, false, false);
        g.lineStyle(7, 0xe9b872, 1);
        g.strokePoints(pts, false, false);
        // knot + ribbon in the middle
        const kx = (gripX1 + gripX2) / 2;
        const ky = lerp(ry + 16 * taut + wob, gy - 6, drop * drop);
        g.fillStyle(0xef4444, 1);
        g.fillTriangle(kx - 14, ky + 6, kx + 14, ky + 6, kx, ky + 54 - drop * 30);
        g.lineStyle(3.5, INK, 1);
        g.strokeTriangle(kx - 14, ky + 6, kx + 14, ky + 6, kx, ky + 54 - drop * 30);
        g.fillStyle(0xfacc15, 1);
        g.fillCircle(kx, ky, 12);
        g.strokeCircle(kx, ky, 12);

        // shadows
        for (const p of [1, 2]) {
            const q = poses[p];
            const air = clamp((baseY - q.y) / 60, 0, 1);
            g.fillStyle(0x000000, 0.18 * q.alpha);
            g.fillEllipse(q.x, gy + 2, r * (1.7 - air * 0.6), 16 - air * 5);
        }

        // mascots, both hands on the rope while the pull is on
        for (const p of [1, 2]) {
            const q = poses[p];
            const dir = p === 1 ? 1 : -1;
            let arms = q.arms;
            if (q.grip) {
                const gx = p === 1 ? gripX1 : gripX2;
                const local = (wx, wy) => {
                    const dx = wx - q.x, dy = wy - q.y;
                    const c = Math.cos(-q.rot), s = Math.sin(-q.rot);
                    return [(dx * c - dy * s) / r / q.sx, (dx * s + dy * c) / r / q.sy];
                };
                const front = local(gx, ry + 3);
                const back = local(gx - dir * 24, ry + 5);
                arms = dir > 0 ? [back, front] : [front, back];
            }
            drawMascot(g, q.x, q.y, r, PLAYERS[p], {
                face: q.face, rot: q.rot, alpha: q.alpha, sx: q.sx, sy: q.sy, lookX: dir,
                hands: arms, step: q.feet, sweat: q.sweat, t: clock
            });
        }

        // the loser bobs back up in the mud
        if (this.ended && this.splashed && this.fall > 1.1) {
            const u = clamp((this.fall - 1.1) * 3, 0, 1);
            const bob = still ? 0 : Math.sin(this.t * 3) * 3;
            const y = gy + lerp(60, 14, u) + bob;
            drawMascot(g, cx, y, r * 0.9, PLAYERS[this.loser], {
                face: 'sad', feet: false, lookY: -0.2, t: clock, tears: !still && this.fall > 1.5
            });
            g.fillStyle(MUD, 1);
            g.fillRect(cx - 62, gy + 22, 124, view.bottom - gy - 58);
            g.lineStyle(4, 0x5a3416, 1);
            g.strokeEllipse(cx, gy + 22, 100 + (still ? 0 : Math.sin(this.t * 3) * 8), 14);
            g.fillStyle(0x92602f, 1);
            g.fillEllipse(cx + 2, gy - 16 + bob, 26, 10);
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
