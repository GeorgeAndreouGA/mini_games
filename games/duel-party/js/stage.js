// The party stage behind the menu and the end-of-match screen.
import { view, PLAYERS, INK, WHITE, skyBands, rand, clamp, drawMascot, motionOff } from './common.js';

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
        const { W, H } = view;
        const g = this.s.bgG;
        skyBands(g, 0, 0, W, H, 0x4c1d95, 0xbe185d, 20);
        // spotlights
        g.fillStyle(WHITE, 0.07);
        g.fillTriangle(W * 0.2, 0, W * 0.2 - 190, H, W * 0.2 + 190, H);
        g.fillTriangle(W * 0.8, 0, W * 0.8 - 190, H, W * 0.8 + 190, H);
        g.fillStyle(WHITE, 0.05);
        g.fillTriangle(W * 0.5, 0, W * 0.5 - 260, H, W * 0.5 + 260, H);
        // bunting
        g.lineStyle(4, INK, 1);
        const n = Math.floor(W / 64);
        for (let i = 0; i < n; i++) {
            const x0 = (i / n) * W;
            const x1 = ((i + 1) / n) * W;
            const sag = (u) => 22 * Math.sin(Math.PI * u);
            const xm = (x0 + x1) / 2;
            g.fillStyle(BUNTING[i % BUNTING.length], 1);
            g.fillTriangle(x0 + 6, 8 + sag(i / n), x1 - 6, 8 + sag((i + 1) / n), xm, 50 + sag((i + 0.5) / n));
            g.strokeTriangle(x0 + 6, 8 + sag(i / n), x1 - 6, 8 + sag((i + 1) / n), xm, 50 + sag((i + 0.5) / n));
        }
        // stage floor
        g.fillStyle(0x1e1b4b, 1);
        g.fillRect(0, 410, W, H - 410);
        g.fillStyle(0x4338ca, 1);
        g.fillRect(0, 410, W, 14);
        g.lineStyle(4, INK, 1);
        g.lineBetween(0, 410, W, 410);
        g.fillStyle(0x6366f1, 0.5);
        for (let i = 0; i < 12; i++) g.fillRect(i * (W / 11) - 20, 440, 60, 8);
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

        if (this.winner) {
            // the winner stands on the podium on the left; the end-of-match card sits on the right
            const w = this.winner;
            const l = w === 1 ? 2 : 1;
            const px = W * 0.27;
            const hop = still ? 0 : Math.abs(Math.sin(this.t * 4.5)) * 26;
            const rw = 90;
            g.fillStyle(0x000000, 0.25);
            g.fillEllipse(px, gy + 4, rw * 1.8, 18);
            g.fillStyle(0xfacc15, 1);
            g.fillRoundedRect(px - 76, gy - 6, 152, 90, 8);
            g.lineStyle(4, INK, 1);
            g.strokeRoundedRect(px - 76, gy - 6, 152, 90, 8);
            drawMascot(g, px, gy - 6 - rw * 0.95 - hop, rw, PLAYERS[w], { face: 'cheer', crown: true, lookY: -0.3 });
            drawMascot(g, px + 178, gy - 44 * 0.95, 44, PLAYERS[l], { face: 'sad', lookY: 0.5 });
        } else {
            for (const p of [1, 2]) {
                const dir = p === 1 ? 1 : -1;
                const x = cx + (p === 1 ? -W * 0.405 : W * 0.405);
                const ph = this.t * 3.2 + (p === 2 ? Math.PI : 0);
                const hop = still ? 0 : Math.abs(Math.sin(ph)) * 22;
                const r = 54;
                g.fillStyle(0x000000, 0.25);
                g.fillEllipse(x, gy + 4, r * 1.6 * (1 - hop / 90), 14);
                drawMascot(g, x, gy - r * 0.95 - hop, r, PLAYERS[p], {
                    face: 'happy', lookX: dir, rot: still ? 0 : Math.sin(ph) * 0.12,
                    sy: 1 + (still ? 0 : Math.cos(ph * 2) * 0.03)
                });
            }
        }
    }
}
