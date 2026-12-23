// The astronaut: a small jointed figure posed by the clips in astro-poses.js.
import { CLIPS } from './astro-poses.js';

const INK = 0x111111;
const WHITE = 0xffffff;
const FAR = 0xc7ced9;          // the arm and leg on the far side sit in shade
const PACK = 0x9ca3af;
const VISOR = 0x22d3ee;

const UNIT = 29;               // pixels from the ground to the middle of the helmet
const WIDE = 1.5;              // the motion-capture figure is narrow at this size
const REACH = 1.45;            // and its arms short, so they are drawn longer

// joint order in a frame (see astro-poses.js)
const HIPS = 0, CHEST = 1, HEAD = 2, ARM_L = 3, ARM_R = 6, LEG_L = 9, LEG_R = 12;

function sample(clip, t, out) {
    const n = clip.frames.length;
    let at = (t / clip.seconds) * (clip.loop ? n : n - 1);
    at = clip.loop ? ((at % n) + n) % n : Math.max(0, Math.min(n - 1, at));
    const i = Math.floor(at), u = at - i;
    const a = clip.frames[i], b = clip.frames[clip.loop ? (i + 1) % n : Math.min(n - 1, i + 1)];
    for (let k = 0; k < a.length; k++) out[k] = a[k] + (b[k] - a[k]) * u;
    return out;
}

export class Astronaut {
    constructor() {
        this.clip = 'idle';
        this.t = 0;
        this.speed = 1;
        this.next = 'idle';
        this.pose = sample(CLIPS.idle, 0, []);
        this.target = [];
    }

    /** Start a clip; when a one-off clip ends it carries on with `next` (null holds the last pose). */
    play(name, next, speed) {
        this.clip = name;
        this.next = next === undefined ? 'idle' : next;
        this.speed = speed || 1;
        this.t = 0;
    }

    update(dt) {
        this.t += dt * this.speed;
        const clip = CLIPS[this.clip];
        if (!clip.loop && this.t >= clip.seconds && this.next) this.play(this.next);
        sample(CLIPS[this.clip], this.t, this.target);
        // a short cross-fade stops clips from snapping into one another
        const k = Math.min(1, dt * 22);
        for (let i = 0; i < this.pose.length; i++) this.pose[i] += (this.target[i] - this.pose[i]) * k;
    }

    /**
     * Draw with the feet at (x, y). `angle` points from the ground to the head and
     * `facing` (+1 or -1) turns the figure round.
     */
    draw(g, x, y, angle, facing, still) {
        const f = still ? CLIPS.idle.frames[0] : this.pose;
        const ux = Math.cos(angle), uy = Math.sin(angle);
        const vx = -uy * facing, vy = ux * facing;
        const at = (lx, ly) => ({ x: x + ux * ly + vx * lx, y: y + uy * ly + vy * lx });
        const joint = (j) => ({ lx: f[j * 2] * UNIT * WIDE, ly: 1 + f[j * 2 + 1] * UNIT });
        const point = (j) => { const q = joint(j); return at(q.lx, q.ly); };

        const limb = (pts, width, fill, endFill, endR) => {
            g.lineStyle(width + 4, INK, 1);
            g.strokePoints(pts, false, false);
            g.fillStyle(INK, 1);
            g.fillCircle(pts[1].x, pts[1].y, width / 2 + 2);
            g.lineStyle(width, fill, 1);
            g.strokePoints(pts, false, false);
            g.fillStyle(fill, 1);
            g.fillCircle(pts[1].x, pts[1].y, width / 2);
            const end = pts[2];
            g.fillStyle(endFill, 1);
            g.fillCircle(end.x, end.y, endR);
            g.lineStyle(2, INK, 1);
            g.strokeCircle(end.x, end.y, endR);
        };
        const arm = (j, fill) => {
            const s = joint(j), e = joint(j + 1), h = joint(j + 2);
            const stretch = (q) => at(s.lx + (q.lx - s.lx) * REACH, s.ly + (q.ly - s.ly) * REACH);
            limb([at(s.lx, s.ly), stretch(e), stretch(h)], 5, fill, PACK, 3.6);
        };
        const leg = (j, fill) => limb([point(j), point(j + 1), point(j + 2)], 6, fill, fill, 4.4);

        const chest = joint(CHEST), hips = joint(HIPS), head = joint(HEAD);
        const pack = at(chest.lx - 8, chest.ly - 1);
        g.fillStyle(PACK, 1);
        g.fillCircle(pack.x, pack.y, 7.6);
        g.lineStyle(2.5, INK, 1);
        g.strokeCircle(pack.x, pack.y, 7.6);

        leg(LEG_L, FAR);
        arm(ARM_L, FAR);

        const lo = at(hips.lx, hips.ly), hi = at(chest.lx, chest.ly - 1);
        for (const [r, color] of [[8.6, INK], [6.4, WHITE]]) {
            g.fillStyle(color, 1);
            g.fillCircle(lo.x, lo.y, r);
            g.fillCircle(hi.x, hi.y, r + 1);
            g.lineStyle(r * 2, color, 1);
            g.lineBetween(lo.x, lo.y, hi.x, hi.y);
        }

        leg(LEG_R, WHITE);

        const helmet = at(head.lx, head.ly);
        g.fillStyle(WHITE, 1);
        g.fillCircle(helmet.x, helmet.y, 11);
        g.lineStyle(2.5, INK, 1);
        g.strokeCircle(helmet.x, helmet.y, 11);
        const visor = at(head.lx + 3.8, head.ly + 1);
        g.fillStyle(VISOR, 1);
        g.fillCircle(visor.x, visor.y, 6.4);
        g.lineStyle(2, INK, 1);
        g.strokeCircle(visor.x, visor.y, 6.4);
        const glint = at(head.lx + 5.8, head.ly + 3.6);
        g.fillStyle(WHITE, 0.85);
        g.fillCircle(glint.x, glint.y, 2);

        arm(ARM_R, WHITE);
    }
}
