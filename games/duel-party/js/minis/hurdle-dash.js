import { Mini } from './base.js';
import { view, PLAYERS, INK, WHITE, clamp, lerp, rand, drawMascot, skyBands, rectClip, playSound, motionOff } from '../common.js';
import { Spring, hands, runFeet } from '../anim.js';

const TRACK = 3000;        // race length (world pixels)
const BASE = 250;          // running speed
const JUMP_V = 760;
const GRAVITY = 2400;
const LAND_LOCK = 0.2;     // can't jump again straight away (stops button mashing)
const HURDLE_H = 56;
const HIT_W = 28;
const STUMBLE = 0.6;
const R = 30;

export class HurdleDash extends Mini {
    constructor(s) {
        super(s);
        const { W } = view;
        this.cx = W / 2;
        this.gy = 424;
        this.hs = [];
        let pos = 560;
        while (pos < TRACK - 420) {
            this.hs.push(pos);
            pos += rand(290, 420);
        }
        this.lanes = [null, this.newLane(1), this.newLane(2)];
        this.winner = 0;
        this.running = false;
        this.dust = [];
        this.drawBg();
    }

    newLane(p) {
        const half = view.W / 2;
        const x0 = p === 1 ? 14 : half + 5;
        const x1 = p === 1 ? half - 5 : view.W - 14;
        return {
            p, x0, x1, rx: x0 + (x1 - x0) * 0.25,
            d: 0, speed: 0, streak: 0, h: 0, vy: 0, grounded: true, lock: 0, stumble: 0,
            next: 0, hit: {}, done: false, spin: 0,
            jelly: new Spring(380, 13), endT: 0, hop: 0
        };
    }

    drawBg() {
        const { H } = view;
        const g = this.s.bgG;
        const gy = this.gy;
        g.fillStyle(0x0f172a, 1);
        g.fillRect(0, 0, view.W, H);
        for (const p of [1, 2]) {
            const L = this.lanes[p];
            const w = L.x1 - L.x0;
            const top = 82;
            skyBands(g, L.x0, top, w, gy - top, p === 1 ? 0x38bdf8 : 0xfdba74, p === 1 ? 0xe0f2fe : 0xfef3c7, 12);
            // far hills
            g.fillStyle(p === 1 ? 0x93c5fd : 0xfcd34d, 1);
            for (let i = 0; i < 3; i++) {
                const hx = L.x0 + w * (0.15 + i * 0.4);
                const hw = w * 0.5;
                g.fillEllipse(hx, gy - 8, hw, 120);
            }
            g.fillStyle(WHITE, 0.9);
            g.fillEllipse(L.x0 + w * 0.3, top + 90, 90, 26);
            g.fillEllipse(L.x0 + w * 0.7, top + 60, 70, 22);
            // track
            g.fillStyle(0xb45309, 1);
            g.fillRect(L.x0, gy, w, 498 - gy);
            g.fillStyle(0xd97706, 1);
            g.fillRect(L.x0, gy, w, 12);
            g.lineStyle(4, INK, 1);
            g.lineBetween(L.x0, gy, L.x1, gy);
        }
        // cover hills that spill over the lane edges, then frame each lane
        g.fillStyle(0x0f172a, 1);
        g.fillRect(0, 0, this.lanes[1].x0, H);
        g.fillRect(this.lanes[1].x1, 0, this.lanes[2].x0 - this.lanes[1].x1, H);
        g.fillRect(this.lanes[2].x1, 0, view.W - this.lanes[2].x1, H);
        for (const p of [1, 2]) {
            const L = this.lanes[p];
            g.lineStyle(5, PLAYERS[p].main, 1);
            g.strokeRoundedRect(L.x0, 82, L.x1 - L.x0, 498 - 82, 10);
        }
    }

    begin() {
        this.running = true;
        for (const p of [1, 2]) this.lanes[p].speed = BASE;
    }

    press(p) {
        const L = this.lanes[p];
        if (!this.running || this.ended || this.s.state !== 'play') return;
        if (!L.grounded || L.lock > 0 || L.stumble > 0) return;
        L.grounded = false;
        L.vy = JUMP_V;
        L.h = 0.01;
        L.jelly.kick(3.2);
        playSound('jump', p);
        for (let i = 0; i < 4; i++) this.dust.push({ x: L.rx - 10, y: this.gy - 2, vx: rand(-90, -20), vy: rand(-90, -20), age: 0, life: 0.35 });
    }

    update(dt) {
        this.t += dt;
        for (let i = this.dust.length - 1; i >= 0; i--) {
            const d = this.dust[i];
            d.age += dt; d.x += d.vx * dt; d.y += d.vy * dt;
            if (d.age > d.life) this.dust.splice(i, 1);
        }
        if (!this.running) return;
        const racing = !this.ended && this.s.state === 'play';

        for (const p of [1, 2]) {
            const L = this.lanes[p];
            L.jelly.update(dt);
            if (this.ended) {
                L.endT += dt;
                if (this.winner === p) {
                    const hop = Math.floor(L.endT * 9 / Math.PI);
                    if (hop !== L.hop) { L.hop = hop; L.jelly.kick(-2.2); }
                }
                // the loser coasts to a stop; nothing else matters
                if (!L.grounded) {
                    L.vy -= GRAVITY * dt;
                    L.h = Math.max(0, L.h + L.vy * dt);
                    if (L.h === 0) { L.grounded = true; L.jelly.kick(-2.6); }
                }
                L.speed *= Math.exp(-2 * dt);
                L.d += L.speed * dt;
                if (L.stumble > 0) L.stumble -= dt;
                continue;
            }
            if (!racing) continue;
            const target = L.stumble > 0 ? 36 : BASE + Math.min(L.streak, 6) * 12;
            L.speed += (target - L.speed) * Math.min(1, dt * 9);
            L.d += L.speed * dt;
            L.lock = Math.max(0, L.lock - dt);
            if (L.stumble > 0) { L.stumble -= dt; L.spin += dt * 12; }

            if (!L.grounded) {
                L.vy -= GRAVITY * dt;
                L.h += L.vy * dt;
                if (L.h <= 0) {
                    L.h = 0; L.vy = 0; L.grounded = true; L.lock = LAND_LOCK;
                    L.jelly.kick(-2.8);
                    playSound('land');
                    for (let i = 0; i < 3; i++) this.dust.push({ x: L.rx, y: this.gy - 2, vx: rand(-110, 30), vy: rand(-70, -10), age: 0, life: 0.3 });
                }
            }

            // hurdles
            while (L.next < this.hs.length) {
                const dx = this.hs[L.next] - L.d;
                if (dx < -HIT_W - 6) {
                    if (!L.hit[L.next]) {
                        L.streak++;
                        playSound('clear', Math.min(L.streak, 6));
                        if (L.streak >= 2) this.s.fx.sparks(L.rx, this.gy - L.h - 70, 6, PLAYERS[p].main, 200);
                    }
                    L.next++;
                    continue;
                }
                if (Math.abs(dx) < HIT_W && L.h < HURDLE_H && !L.hit[L.next]) {
                    L.hit[L.next] = true;
                    L.streak = 0;
                    L.stumble = STUMBLE;
                    L.spin = 0;
                    playSound('thud');
                    this.s.shake(0.004, 110);
                    this.s.fx.sparks(L.rx + 20, this.gy - 40, 10, 0xfde047, 300);
                }
                break;
            }

            if (L.d >= TRACK && !L.done) L.done = true;
        }

        if (racing) {
            const a = this.lanes[1], b = this.lanes[2];
            if (a.done || b.done) {
                const w = a.done && b.done ? (a.d >= b.d ? 1 : 2) : (a.done ? 1 : 2);
                this.winner = w;
                this.s.fx.confetti(this.lanes[w].rx + 60, this.gy - 80, 40, [PLAYERS[w].main, 0xfde047, WHITE], 1.4);
                this.s.endRound(w, PLAYERS[w].name + ' wins the race!');
            }
        }
    }

    box(g, x, y, w, h, color, x0, x1) {
        g.fillStyle(INK, 1);
        rectClip(g, x - 3, y - 3, w + 6, h + 6, x0, x1);
        g.fillStyle(color, 1);
        rectClip(g, x, y, w, h, x0, x1);
    }

    draw(g) {
        const gy = this.gy;
        const still = motionOff();

        for (const p of [1, 2]) {
            const L = this.lanes[p];
            const { x0, x1, rx } = L;

            // scrolling ground marks
            g.fillStyle(0x92400e, 1);
            const gap = 70;
            const off = L.d % gap;
            for (let x = x0 - gap + (gap - off); x < x1 + gap; x += gap) rectClip(g, x, gy + 26, 36, 6, x0, x1);
            for (let x = x0 - gap + (gap - ((L.d * 0.8) % gap)) + 30; x < x1 + gap; x += gap) rectClip(g, x, gy + 52, 24, 5, x0, x1);

            // distant flag poles (slow parallax)
            const pg = 220;
            const po = (L.d * 0.35) % pg;
            for (let x = x0 - pg + (pg - po) + 60; x < x1 + pg; x += pg) {
                this.box(g, x, gy - 96, 6, 96, 0xe5e7eb, x0, x1);
                this.box(g, x + 6, gy - 96, 26, 16, PLAYERS[p].main, x0, x1);
            }

            // finish line
            const fx = rx + (TRACK - L.d);
            if (fx > x0 - 60 && fx < x1 + 60) {
                for (let row = 0; row < 8; row++) {
                    for (let col = 0; col < 2; col++) {
                        g.fillStyle((row + col) % 2 ? INK : WHITE, 1);
                        rectClip(g, fx + col * 14, gy - 112 + row * 14, 14, 14, x0, x1);
                    }
                }
                this.box(g, fx - 6, gy - 130, 8, 130, 0xe5e7eb, x0, x1);
                this.box(g, fx + 26, gy - 130, 8, 130, 0xe5e7eb, x0, x1);
                this.box(g, fx - 6, gy - 142, 40, 18, 0xfacc15, x0, x1);
            }

            // hurdles
            for (let i = L.next - 1; i < this.hs.length; i++) {
                if (i < 0) continue;
                const sx = rx + (this.hs[i] - L.d);
                if (sx > x1 + 40) break;
                if (sx < x0 - 40) continue;
                if (L.hit[i]) {
                    this.box(g, sx - 24, gy - 14, 54, 12, 0x9ca3af, x0, x1);
                } else {
                    this.box(g, sx - 20, gy - HURDLE_H, 9, HURDLE_H, 0xe5e7eb, x0, x1);
                    this.box(g, sx + 12, gy - HURDLE_H, 9, HURDLE_H, 0xe5e7eb, x0, x1);
                    for (let s = 0; s < 4; s++) {
                        this.box(g, sx - 22 + s * 11.5, gy - HURDLE_H - 2, 11.5, 15, s % 2 ? WHITE : 0xef4444, x0, x1);
                    }
                }
            }

            // dust puffs
            g.fillStyle(0xfde68a, 0.8);
            for (const d of this.dust) {
                if (d.x < x0 || d.x > x1) continue;
                if (p === 1 ? d.x > view.W / 2 : d.x < view.W / 2) continue;
                g.fillCircle(d.x, d.y, 7 * (1 - d.age / d.life) + 2);
            }

            // runner
            const clock = still ? 0 : this.t;
            const jelly = still ? 0 : L.jelly.x;
            const running = this.running && !this.ended && L.grounded && L.stumble <= 0;
            const phase = L.d * 0.062 + p;
            const bob = running && !still ? Math.abs(Math.sin(phase)) * 6 : 0;
            let sx2 = 1 - jelly * 0.7, sy2 = 1 + jelly;
            let face = 'determined';
            let rot = 0;
            let ry = gy - R * 0.95 - L.h - bob;
            let step = null;
            let arms = hands.rest(clock);
            let sweat = false;
            if (L.stumble > 0 && !this.ended) {
                // trip over the hurdle: one full tumble, legs kicking
                const u = clamp(1 - L.stumble / STUMBLE, 0, 1);
                face = 'dizzy';
                rot = still ? 0.25 : u * Math.PI * 2;
                ry -= still ? 0 : Math.sin(u * Math.PI) * 22;
                arms = hands.flail(clock);
                if (!still) step = [[Math.sin(L.spin * 2) * 0.35, -0.2], [-Math.sin(L.spin * 2) * 0.35, -0.2]];
            } else if (!L.grounded) {
                face = 'shout';
                rot = clamp(L.vy / 4000, -0.2, 0.2);
                if (L.vy > 0) {
                    // on the way up: knees tucked, arms thrown up
                    step = [[0.08, -0.34], [0.26, -0.44]];
                    arms = [[-1.02, -0.72], [1.16, -0.72]];
                } else {
                    // coming down: legs reach for the ground, arms out to balance
                    step = [[-0.14, 0.04], [0.16, 0.08]];
                    arms = [[-1.3, -0.24], [1.3, -0.24]];
                }
            } else if (running) {
                rot = 0.1 + Math.min(L.streak, 6) * 0.012;
                if (!still) {
                    step = runFeet(phase);
                    arms = hands.pump(phase);
                }
            } else if (this.ended) {
                if (this.winner === p) {
                    const air = still ? 0 : Math.abs(Math.sin(L.endT * 9));
                    face = 'joy';
                    ry -= air * 34;
                    arms = hands.cheer(clock);
                    step = [[0.1 * air, -0.22 * air], [-0.1 * air, -0.22 * air]];
                } else {
                    face = 'sad';
                    sweat = !still;
                    sy2 += still ? 0 : Math.sin(this.t * 9) * 0.035;   // out of breath
                    rot = 0.12;
                    arms = [[-0.82, 0.74], [1.02, 0.74]];
                }
            } else {
                sy2 += still ? 0 : Math.sin(this.t * 3 + p) * 0.02;
            }
            g.fillStyle(0x000000, 0.2);
            const shw = clamp(1 - L.h / 220, 0.3, 1);
            g.fillEllipse(rx, gy + 4, R * 1.6 * shw, 10);
            drawMascot(g, rx, ry, R, PLAYERS[p], {
                face, sx: sx2, sy: sy2, rot, lookX: 1, grounded: L.grounded, hands: arms, step, sweat, t: clock,
                crown: this.ended && this.winner === p
            });
            if (L.stumble > 0 && !this.ended) {
                for (let i = 0; i < 3; i++) {
                    const a = L.spin * 1.3 + i * 2.1;
                    g.fillStyle(0xfde047, 1);
                    g.fillCircle(rx + Math.cos(a) * 30, gy - R * 2 - 16 + Math.sin(a) * 8, 5);
                }
            }

            // progress bar with both runners
            const bx0 = x0 + 26, bx1 = x1 - 30, by = 106;
            g.fillStyle(INK, 1);
            g.fillRoundedRect(bx0 - 4, by - 7, bx1 - bx0 + 8, 14, 7);
            g.fillStyle(0xe5e7eb, 1);
            g.fillRoundedRect(bx0, by - 3, bx1 - bx0, 6, 3);
            g.fillStyle(0xfacc15, 1);
            g.fillRect(bx1 + 2, by - 11, 4, 22);
            for (const q of [3 - p, p]) {
                const u = clamp(this.lanes[q].d / TRACK, 0, 1);
                g.fillStyle(PLAYERS[q].main, 1);
                g.lineStyle(3, INK, 1);
                const rr = q === p ? 9 : 6;
                g.fillCircle(lerp(bx0, bx1, u), by, rr);
                g.strokeCircle(lerp(bx0, bx1, u), by, rr);
            }
        }
    }
}

HurdleDash.meta = {
    id: 'hurdle',
    title: 'Hurdle Dash',
    short: 'Hurdle',
    tipKey: 'Hit your key to jump the hurdles. Don’t mash!',
    tipTouch: 'Tap your side to jump the hurdles. Don’t mash!'
};
