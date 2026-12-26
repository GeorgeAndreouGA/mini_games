// The party stage behind the menu and the end-of-match screen.
import { view, PLAYERS, INK, WHITE, fullSky, rand, clamp, drawMascot, motionOff } from './common.js';
import { hands } from './anim.js';

const BUNTING = [0xf472b6, 0xfde047, 0x38bdf8, 0x4ade80, 0xfb923c, 0xa78bfa];

export class Stage {
    // winner: 0 for the menu (both dance), 1 or 2 for the end of a match
    constructor(scene, winner) {
        this.s = scene;
        this.winner = winner || 0;
        this.t = 0;
        this.nextPop = 0.2;
        this.drawBg();
    }

    drawBg() {
        const { W, H, left, top, right, bottom } = view;
        const full = right - left;
        const g = this.s.bgG;
        fullSky(g, 0, H, 0x4c1d95, 0xbe185d, 20);
        // spotlights
        g.fillStyle(WHITE, 0.07);
        g.fillTriangle(W * 0.2, top, W * 0.2 - 190, bottom, W * 0.2 + 190, bottom);
        g.fillTriangle(W * 0.8, top, W * 0.8 - 190, bottom, W * 0.8 + 190, bottom);
        g.fillStyle(WHITE, 0.05);
        g.fillTriangle(W * 0.5, top, W * 0.5 - 260, bottom, W * 0.5 + 260, bottom);
        // bunting along the top of the screen
        g.lineStyle(4, INK, 1);
        const n = Math.floor(full / 64);
        for (let i = 0; i < n; i++) {
            const x0 = left + (i / n) * full;
            const x1 = left + ((i + 1) / n) * full;
            const sag = (u) => top + 22 * Math.sin(Math.PI * u);
            const xm = (x0 + x1) / 2;
            g.fillStyle(BUNTING[i % BUNTING.length], 1);
            g.fillTriangle(x0 + 6, 8 + sag(i / n), x1 - 6, 8 + sag((i + 1) / n), xm, 50 + sag((i + 0.5) / n));
            g.strokeTriangle(x0 + 6, 8 + sag(i / n), x1 - 6, 8 + sag((i + 1) / n), xm, 50 + sag((i + 0.5) / n));
        }
        // stage floor
        g.fillStyle(0x1e1b4b, 1);
        g.fillRect(left, 410, full, bottom - 410);
        g.fillStyle(0x4338ca, 1);
        g.fillRect(left, 410, full, 14);
        g.lineStyle(4, INK, 1);
        g.lineBetween(left, 410, right, 410);
        g.fillStyle(0x6366f1, 0.5);
        for (let x = left - 20; x < right; x += W / 11) g.fillRect(x, 440, 60, 8);
    }

    draw(g, dt) {
        this.t += dt;
        const { W } = view;
        const cx = W / 2;
        const still = motionOff();
        const gy = 410;

        if (!still) {
            this.nextPop -= dt;
            if (this.nextPop <= 0) {
                this.nextPop = this.winner ? rand(0.25, 0.6) : rand(1.2, 2.2);
                const x = rand(W * 0.1, W * 0.9);
                this.s.fx.confetti(x, rand(60, 160), this.winner ? 26 : 10, [0xf472b6, 0xfde047, 0x38bdf8, 0x4ade80, WHITE], 3);
            }
        }

        const clock = still ? 0 : this.t;
        if (this.winner) {
            // the winner stands on the podium on the left; the end-of-match card sits on the right
            const w = this.winner;
            const l = w === 1 ? 2 : 1;
            const px = W * 0.27;
            const beat = this.t * 4.5;
            const hop = still ? 0 : Math.abs(Math.sin(beat)) * 34;
            const land = still ? 0 : Math.max(0, 1 - hop / 9);          // squash as the feet touch down
            const rw = 90;
            // every third hop is a spin, and the arms change with the beat
            const spinning = !still && Math.floor(beat / Math.PI) % 3 === 2;
            const spin = spinning ? Math.cos((beat % Math.PI) * 2) : 1;
            const air = hop / 34;
            g.fillStyle(0x000000, 0.25);
            g.fillEllipse(px, gy + 4, rw * 1.8, 18);
            g.fillStyle(0xfacc15, 1);
            g.fillRoundedRect(px - 76, gy - 6, 152, 90, 8);
            g.lineStyle(4, INK, 1);
            g.strokeRoundedRect(px - 76, gy - 6, 152, 90, 8);
            drawMascot(g, px, gy - 6 - rw * 0.95 - hop, rw, PLAYERS[w], {
                face: hop > 16 ? 'joy' : 'cheer', crown: true, lookY: -0.3,
                sx: (1 + land * 0.1) * (spinning ? Math.sign(spin || 1) * Math.max(0.2, Math.abs(spin)) : 1),
                sy: 1 - land * 0.12 + air * 0.04, grounded: true,
                hands: Math.floor(beat / (Math.PI * 3)) % 2 ? hands.disco(clock) : hands.cheer(clock),
                step: [[0.06 * air, -0.2 * air], [-0.06 * air, -0.2 * air]], t: clock
            });
            // the loser has a good cry, and peeks up at the winner now and then
            const peek = !still && this.t % 4.2 > 3.2;
            const lx = px + 190 + (still || peek ? 0 : Math.sin(this.t * 18) * 1.5);
            drawMascot(g, lx, gy - 44 * 0.95, 44, PLAYERS[l], {
                face: 'sad', lookY: peek ? -0.6 : 0.5, lookX: peek ? -0.8 : 0, grounded: true,
                sy: 0.93 + (still ? 0 : Math.sin(this.t * 7) * 0.02),
                hands: peek ? hands.rest(0) : hands.cry(clock), tears: !still && !peek, t: clock
            });
        } else {
            for (const p of [1, 2]) {
                const dir = p === 1 ? 1 : -1;
                const x = cx + (p === 1 ? -W * 0.405 : W * 0.405);
                const r = 54;
                // a little dance routine: bounce, sway, clap, spin
                const move = still ? -1 : Math.floor(this.t / 3.2) % 4;
                const ph = this.t * 3.2 + (p === 2 ? Math.PI : 0);
                let hop = still ? 0 : Math.abs(Math.sin(ph)) * 22;
                let rot = still ? 0 : Math.sin(ph) * 0.12;
                let sx = 1, shift = 0;
                let arms = hands.disco(clock + (p === 2 ? 0.38 : 0));
                let step = null;
                let face = 'happy';
                if (move === 1) {
                    hop *= 0.25;
                    shift = Math.sin(ph) * 14;
                    rot = Math.sin(ph) * 0.22;
                    arms = [[-1.1 + Math.sin(ph) * 0.3, -0.9], [1.1 + Math.sin(ph) * 0.3, -0.9]];
                    step = [[0, -Math.max(0, Math.sin(ph)) * 0.3], [0, -Math.max(0, -Math.sin(ph)) * 0.3]];
                } else if (move === 2) {
                    hop *= 0.5;
                    arms = hands.clap(clock);
                    face = 'joy';
                } else if (move === 3) {
                    const turn = Math.cos(ph * 1.5);
                    sx = (turn < 0 ? -1 : 1) * Math.max(0.25, Math.abs(turn));
                    rot = 0;
                    arms = [[-1.34, -0.1], [1.34, -0.1]];
                } else if (still) {
                    arms = hands.rest(0);
                }
                const land = still ? 0 : Math.max(0, 1 - hop / 7);
                g.fillStyle(0x000000, 0.25);
                g.fillEllipse(x + shift, gy + 4, r * 1.6 * (1 - hop / 90), 14);
                drawMascot(g, x + shift, gy - r * 0.95 - hop, r, PLAYERS[p], {
                    face, lookX: dir, rot, sx: sx * (1 + land * 0.07), sy: 1 - land * 0.08, grounded: true,
                    hands: arms, step, t: clock
                });
            }
        }
    }
}
