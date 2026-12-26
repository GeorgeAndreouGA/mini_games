import { Mini } from './base.js';
import { view, PLAYERS, INK, WHITE, clamp, lerp, rand, drawMascot, fullSky, skyBands, playSound, motionOff } from '../common.js';
import { Spring, hands } from '../anim.js';

function drawHat(g, x, y, r, rot, color) {
    g.save();
    g.translateCanvas(x, y);
    g.rotateCanvas(rot);
    g.fillStyle(0x92400e, 1);
    g.fillEllipse(0, 0, r * 1.9, r * 0.36);
    g.lineStyle(3.5, INK, 1);
    g.strokeEllipse(0, 0, r * 1.9, r * 0.36);
    g.fillStyle(0xb45309, 1);
    g.fillRoundedRect(-r * 0.46, -r * 0.62, r * 0.92, r * 0.7, r * 0.2);
    g.strokeRoundedRect(-r * 0.46, -r * 0.62, r * 0.92, r * 0.7, r * 0.2);
    g.fillStyle(color, 1);
    g.fillRect(-r * 0.45, -r * 0.16, r * 0.9, r * 0.12);
    g.restore();
}

// A water pistol: body, tank and nozzle, pointing along +x. (0,0) is the grip.
function drawSquirter(g, x, y, rot, dir, p) {
    g.save();
    g.translateCanvas(x, y);
    g.scaleCanvas(dir, 1);
    g.rotateCanvas(rot);
    g.fillStyle(0xfacc15, 1);
    g.fillRoundedRect(-4, -10, 44, 18, 6);
    g.lineStyle(3.5, INK, 1);
    g.strokeRoundedRect(-4, -10, 44, 18, 6);
    g.fillStyle(0x38bdf8, 1);
    g.fillRoundedRect(8, -22, 20, 14, 5);
    g.strokeRoundedRect(8, -22, 20, 14, 5);
    g.fillStyle(p.main, 1);
    g.fillRoundedRect(-6, 4, 14, 22, 4);
    g.strokeRoundedRect(-6, 4, 14, 22, 4);
    g.fillStyle(0xe5e7eb, 1);
    g.fillRect(38, -6, 12, 9);
    g.strokeRect(38, -6, 12, 9);
    g.restore();
}

export class SplashDraw extends Mini {
    constructor(s) {
        super(s);
        this.ownCountdown = true;
        this.phase = 'idle';       // idle -> steady -> draw -> squirt
        this.wait = 0;
        this.delay = rand(1.7, 4.4);
        this.drawStamp = 0;
        this.times = [0, null, null];
        this.winner = 0;
        this.early = 0;
        this.squirtT = 0;
        this.hat = null;
        this.popT = 0;
        this.overT = 0;
        this.jelly = [null, new Spring(), new Spring()];
        this.landed = false;
        this.cx = view.W / 2;
        this.gy = 412;
        this.drawBg();
        const { cx } = this;
        this.mainText = this.txt(cx, 150, 'GET READY', 64, '#ffffff', { stroke: 9 });
        this.timeText = [null,
            this.txt(cx - 240, this.gy + 58, '', 36, PLAYERS[1].css, { stroke: 7 }),
            this.txt(cx + 240, this.gy + 58, '', 36, PLAYERS[2].css, { stroke: 7 })];
    }

    drawBg() {
        const { W } = view;
        const g = this.s.bgG;
        const cx = this.cx;
        const { left, right, bottom } = view;
        fullSky(g, 0, 190, 0x5b21b6, 0xdb2777, 10);
        skyBands(g, left, 190, right - left, 160, 0xdb2777, 0xfdba74, 8);
        // sun
        g.fillStyle(0xfef08a, 1);
        g.fillCircle(cx, 356, 96);
        g.fillStyle(0xfde047, 1);
        g.fillCircle(cx, 356, 70);
        g.lineStyle(4, INK, 1);
        g.strokeCircle(cx, 356, 96);
        // mesas
        g.fillStyle(0x7c2d12, 1);
        g.fillPoints([
            { x: left, y: 372 }, { x: left, y: 300 }, { x: 90, y: 300 }, { x: 120, y: 270 }, { x: 230, y: 270 },
            { x: 262, y: 310 }, { x: 330, y: 312 }, { x: 360, y: 372 }
        ], true, true);
        g.fillPoints([
            { x: W - 380, y: 372 }, { x: W - 350, y: 326 }, { x: W - 270, y: 326 }, { x: W - 240, y: 290 },
            { x: W - 120, y: 290 }, { x: W - 92, y: 330 }, { x: right, y: 330 }, { x: right, y: 372 }
        ], true, true);
        g.fillStyle(0x9a3412, 1);
        g.fillRect(left, 352, right - left, 30);
        // sand
        g.fillStyle(0xf8cf7c, 1);
        g.fillRect(left, 392, right - left, bottom - 392);
        g.fillStyle(0xeab65a, 1);
        for (let i = 0; i < 9; i++) g.fillRect(left + ((i * 163) % (right - left)), 432 + (i % 3) * 30, 70 + (i % 4) * 14, 6);
        g.lineStyle(4, INK, 1);
        g.lineBetween(left, 392, right, 392);
        // cacti
        for (const cxp of [W * 0.07, W * 0.93]) {
            g.fillStyle(0x16a34a, 1);
            g.fillRoundedRect(cxp - 14, 300, 28, 96, 14);
            g.fillRoundedRect(cxp - 44, 326, 20, 46, 10);
            g.fillRoundedRect(cxp - 44, 360, 38, 14, 7);
            g.fillRoundedRect(cxp + 24, 316, 20, 40, 10);
            g.fillRoundedRect(cxp + 8, 346, 36, 14, 7);
            g.lineStyle(3.5, INK, 1);
            g.strokeRoundedRect(cxp - 14, 300, 28, 96, 14);
            g.strokeRoundedRect(cxp - 44, 326, 20, 46, 10);
            g.strokeRoundedRect(cxp + 24, 316, 20, 40, 10);
        }
    }

    begin() {
        this.phase = 'steady';
        this.wait = 0;
        this.mainText.setText('STEADY').setColor('#ffffff');
    }

    press(p) {
        if (this.phase === 'steady') {
            // false start
            this.phase = 'over';
            this.early = p;
            const other = p === 1 ? 2 : 1;
            this.timeText[p].setText('TOO EARLY!');
            this.mainText.setText('TOO EARLY!').setColor('#fecaca');
            playSound('buzz');
            this.s.shake(0.004, 140);
            this.mainText.setVisible(false);
            this.s.endRound(other, PLAYERS[p].name + ' jumped the gun!');
            return;
        }
        if (this.phase !== 'draw' && this.phase !== 'squirt') return;
        if (this.times[p] !== null) return;
        const ms = Math.max(1, Math.round(performance.now() - this.drawStamp));
        this.times[p] = ms;
        this.timeText[p].setText(ms + ' ms');
        if (this.phase === 'draw') {
            this.phase = 'squirt';
            this.winner = p;
            this.squirtT = 0;
            this.s.flash(0xffffff, 0.35);
            playSound('squirt');
            this.s.shake(0.006, 160);
            this.mainText.setVisible(false);
            this.s.endRound(p, PLAYERS[p].name + ' is quickest: ' + ms + ' ms!');
        } else {
            playSound('click');
        }
    }

    update(dt) {
        this.t += dt;
        this.popT += dt;
        this.jelly[1].update(dt);
        this.jelly[2].update(dt);
        if (this.phase === 'over') this.overT += dt;
        if (this.phase === 'squirt' && !this.landed && this.squirtT > 0.36) {
            // the soaked duellist lands on their bottom
            this.landed = true;
            const loser = this.winner === 1 ? 2 : 1;
            this.jelly[loser].kick(-3.4);
            this.s.fx.drops(this.cx + (loser === 1 ? -286 : 286), this.gy - 4, 6, 0xe9c46a, 0, -90);
        }
        if (this.phase === 'steady') {
            this.wait += dt;
            const dots = '.'.repeat(Math.floor(this.t * 2.5) % 4);
            this.mainText.setText('STEADY' + dots);
            if (this.wait >= this.delay) {
                this.phase = 'draw';
                this.drawStamp = this.s.frameStamp;
                this.popT = 0;
                this.mainText.setText('DRAW!').setColor('#fde047');
                this.s.flash(0xfff7ae, 0.8);
                this.jelly[1].kick(2.4);
                this.jelly[2].kick(2.4);
                playSound('bell');
            }
        } else if (this.phase === 'draw') {
            // nobody pressed for a long time: call it a draw
            if (this.popT > 3.2 && !this.ended) {
                this.phase = 'over';
                this.mainText.setVisible(false);
                this.s.endRound(0, 'Nobody drew in time!');
            }
        } else if (this.phase === 'squirt') {
            this.squirtT += dt;
            const loser = this.winner === 1 ? 2 : 1;
            if (!this.hat && this.squirtT > 0.14) {
                const dir = loser === 1 ? -1 : 1;
                this.hat = { x: this.cx + (loser === 1 ? -240 : 240), y: this.gy - 130, vx: dir * 220, vy: -480, rot: 0 };
                this.s.fx.drops(this.hat.x, this.gy - 70, 14, 0x7dd3fc, dir * 160, -200);
                playSound('splash');
            }
            if (this.hat) {
                this.hat.vy += 1500 * dt;
                this.hat.x = clamp(this.hat.x + this.hat.vx * dt, 30, view.W - 30);
                this.hat.y = Math.min(this.gy - 4, this.hat.y + this.hat.vy * dt);
                this.hat.rot += dt * 9 * (this.hat.vx > 0 ? 1 : -1);
                if (this.hat.y >= this.gy - 4) { this.hat.vx *= 0.9; this.hat.rot *= 0.9; }
            }
            if (this.squirtT < 0.7 && !motionOff()) {
                const lx = this.cx + (loser === 1 ? -240 : 240);
                this.s.fx.drops(lx, this.gy - 70, 1, 0x7dd3fc, 0, -60);
            }
        }
        // pop-in scale for the big word
        const pop = clamp(this.popT / 0.18, 0, 1);
        const sc = this.phase === 'draw' || this.phase === 'squirt' ? 1 + (1 - pop) * 0.9 : 1;
        this.mainText.setScale(sc);
        const big = this.phase === 'draw' || this.phase === 'squirt';
        if (big !== this.bigText) {
            this.bigText = big;
            this.mainText.setFontSize((big ? 118 : 64) + 'px');
        }
    }

    draw(g) {
        const { W } = view;
        const { cx, gy } = this;
        const r = 50;
        const still = motionOff();

        // starburst behind DRAW!
        if (this.phase === 'draw' || this.phase === 'squirt') {
            g.fillStyle(0xdc2626, 0.9);
            const rays = 16;
            const spin = still ? 0 : this.t * 0.6;
            for (let i = 0; i < rays; i++) {
                const a0 = spin + (i / rays) * Math.PI * 2;
                const a1 = a0 + (Math.PI * 2) / rays * 0.5;
                g.fillTriangle(cx, 150, cx + Math.cos(a0) * 260, 150 + Math.sin(a0) * 120, cx + Math.cos(a1) * 260, 150 + Math.sin(a1) * 120);
            }
        }

        // tumbleweed while we wait
        if (this.phase === 'steady' || this.phase === 'idle') {
            const tx = ((this.t * 120) % (W + 160)) - 80;
            g.save();
            g.translateCanvas(tx, gy + 34);
            g.rotateCanvas(this.t * 5);
            g.lineStyle(3.5, 0x78350f, 1);
            g.strokeCircle(0, 0, 20);
            g.lineBetween(-20, 0, 20, 0);
            g.lineBetween(-14, -14, 14, 14);
            g.lineBetween(14, -14, -14, 14);
            g.restore();
        }

        const loser = this.winner ? (this.winner === 1 ? 2 : 1) : 0;
        const squirting = this.phase === 'squirt';
        for (const p of [1, 2]) {
            const dir = p === 1 ? 1 : -1;
            const clock = still ? 0 : this.t;
            const jelly = still ? 0 : this.jelly[p].x;
            let x = cx + (p === 1 ? -240 : 240);
            let y = gy - r * 0.95;
            let rot = 0;
            let face = 'determined';
            let sx = 1 - jelly * 0.7, sy = 1 + jelly;
            let hat = 'cowboy';
            let step = null;
            let lookX = dir;
            let sweat = false;
            // hand positions are given for the player facing right, then mirrored
            const gun = [0.72, 0.36];
            let back = [-1.1, 0.38];
            let front = gun;
            if (this.phase === 'idle') {
                face = 'happy';
                sy += still ? 0 : Math.sin(this.t * 2.6 + p) * 0.025;
            } else if (this.phase === 'steady') {
                // the longer the wait, the worse the nerves
                const nerves = clamp(this.wait / 3.5, 0, 1);
                sy += still ? 0 : Math.sin(this.t * 3 + p) * 0.025;
                if (!still) {
                    x += Math.sin(this.t * 41 + p * 2) * 1.6 * nerves;
                    // a quick suspicious glance away now and then
                    if ((this.t * 0.9 + p * 0.6) % 2.2 > 1.85) lookX = -dir * 0.7;
                    front = [0.8 + Math.sin(this.t * 13 + p) * 0.06, 0.34 + Math.sin(this.t * 17 + p) * 0.05];
                }
                back = [-1.22, 0.16];
                sweat = !still && this.wait > 1.7;
            } else if (this.phase === 'draw') {
                face = 'shout';
                back = [-1.22, -0.36];
            } else if (squirting) {
                if (p === this.winner) {
                    const jet = this.squirtT < 0.6;
                    face = jet ? 'smirk' : 'joy';
                    if (jet) {
                        x -= still ? 0 : dir * Math.abs(Math.sin(this.squirtT * 38)) * 4;   // recoil
                        back = [-1.18, 0.0];
                    } else {
                        const air = still ? 0 : Math.abs(Math.sin((this.squirtT - 0.6) * 8));
                        y -= air * 22;
                        step = [[0.08 * air, -0.2 * air], [-0.08 * air, -0.2 * air]];
                        back = [-1.1 + (still ? 0 : Math.sin(this.t * 14) * 0.14), -0.98];
                    }
                } else {
                    const k = clamp(this.squirtT / 0.36, 0, 1);
                    const air = still ? 0 : Math.sin(k * Math.PI);
                    x -= dir * 46 * k;
                    y -= air * 26;
                    rot = -dir * 0.3 * k;
                    face = this.squirtT > 0.6 ? 'dizzy' : 'shock';
                    hat = this.hat ? null : 'cowboy';
                    if (k < 1) {
                        const wheel = hands.flail(clock);
                        back = wheel[0];
                        front = wheel[1];
                        step = [[0.3 * air, -0.3 * air], [0.55 * air, -0.45 * air]];
                    } else {
                        // sitting in the sand, legs out in front
                        y += 8;
                        step = [[0.5, -0.04], [0.56, -0.16]];
                        back = [-1.16, 0.72];
                        front = [0.9, 0.74];
                        if (!still && this.squirtT % 0.3 < 0.018) this.s.fx.drops(x, y, 1, 0x7dd3fc, 0, 20);
                    }
                }
            } else if (this.phase === 'over') {
                if (p === this.early) {
                    face = 'shock';
                    [back, front] = hands.shrug();
                    sweat = !still;
                } else {
                    face = 'smirk';
                    [back, front] = hands.hips();
                    if (!still) rot = Math.sin(this.overT * 7) * 0.05;
                }
            }
            // back and front swap sides for the player who faces left
            const arms = dir > 0 ? [back, front] : [[-front[0], front[1]], [-back[0], back[1]]];
            g.fillStyle(0x000000, 0.2);
            g.fillEllipse(x, gy + 2, r * 1.7, 16);
            drawMascot(g, x, y, r, PLAYERS[p], { face, rot, sx, sy, hat, lookX, hands: arms, step, sweat, t: clock, grounded: !squirting });

            // squirter: held low while waiting, up when drawn
            const aimUp = this.phase === 'draw' || this.phase === 'squirt' || (this.phase === 'over' && p === this.early);
            const holster = this.phase === 'steady' || this.phase === 'idle' || (this.phase === 'over' && p !== this.early);
            let pr = holster ? 1.1 : (aimUp ? -0.05 : 0.4);
            if (squirting && p !== this.winner) pr = 1.2;
            if (squirting && p === this.winner && this.squirtT > 0.75) pr = -1.2;    // blow-the-smoke pose
            const lost = squirting && p !== this.winner;
            if (!lost) {
                drawSquirter(g, x + dir * (r * 0.72), y + 18, pr, dir, PLAYERS[p]);
                g.fillStyle(PLAYERS[p].light, 1);
                g.fillCircle(x + dir * (r * 0.72), y + 20, 9);
                g.lineStyle(3, INK, 1);
                g.strokeCircle(x + dir * (r * 0.72), y + 20, 9);
            } else {
                // knocked out of their hand
                const k = clamp(this.squirtT / 0.45, 0, 1);
                drawSquirter(g, x + dir * (r * 0.72 - k * 120), lerp(y + 18, gy - 6, k) - Math.sin(k * Math.PI) * 90,
                    pr - k * 7, dir, PLAYERS[p]);
            }

            // the winner's jet of water
            if (squirting && p === this.winner) {
                const lp = loser === 1 ? cx - 240 : cx + 240;
                const sxp = x + dir * (r * 0.72 + 50);
                const syp = y + 14;
                const u = clamp(this.squirtT / 0.16, 0, 1);
                const tail = clamp((this.squirtT - 0.45) / 0.3, 0, 1);
                const pts = [];
                const N = 14;
                for (let i = 0; i <= N; i++) {
                    const w = lerp(tail, u, i / N);
                    pts.push({ x: lerp(sxp, lp, w), y: lerp(syp, y - 6, w) - Math.sin(Math.PI * w) * 26 });
                }
                if (tail < 1) {
                    g.lineStyle(16, INK, 1);
                    g.strokePoints(pts, false, false);
                    g.lineStyle(10, 0x38bdf8, 1);
                    g.strokePoints(pts, false, false);
                    g.lineStyle(4, 0xe0f2fe, 1);
                    g.strokePoints(pts, false, false);
                }
            }
        }
        if (this.hat) drawHat(g, this.hat.x, this.hat.y, r * 0.9, this.hat.rot, PLAYERS[loser].main);
    }
}

SplashDraw.meta = {
    id: 'draw',
    title: 'Splash Draw',
    short: 'Draw',
    tipKey: 'Wait for DRAW!, then hit your key first. Too early loses!',
    tipTouch: 'Wait for DRAW!, then tap your side first. Too early loses!'
};
