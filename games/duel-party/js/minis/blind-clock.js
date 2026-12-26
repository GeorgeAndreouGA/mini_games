import { Mini } from './base.js';
import { view, PLAYERS, INK, WHITE, clamp, lerp, rand, drawMascot, fullSky, playSound, motionOff } from '../common.js';
import { Spring, hands } from '../anim.js';

const SHOW_FOR = 1.0;    // the clock goes dark after this many seconds
const TARGETS = [3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7];

export class BlindClock extends Mini {
    constructor(s) {
        super(s);
        this.target = TARGETS[Math.floor(Math.random() * TARGETS.length)];
        this.time = 0;
        this.lock = [0, null, null];
        this.phase = 'run';      // run -> reveal
        this.revealT = 0;
        this.shown = [false, false, false];
        this.decided = false;
        this.winner = 0;
        this.running = false;
        this.hidden = false;
        this.jelly = [null, new Spring(), new Spring()];
        this.cheerT = 0;
        this.cx = view.W / 2;
        this.cy = 306;
        this.drawBg();
        const { cx } = this;
        this.targetText = this.txt(cx, 112, 'STOP AT ' + this.target.toFixed(2) + ' s', 50, '#fde047', { stroke: 8 });
        this.clockText = this.txt(cx, this.cy + 4, '0.00', 62, '#111111', { stroke: 0 });
        this.subText = this.txt(cx, this.cy + 52, 'seconds', 22, '#4b5563', { stroke: 0 });
        this.status = [null];
        this.result = [null];
        this.delta = [null];
        const px = [0, cx - this.sideX(), cx + this.sideX()];
        for (const p of [1, 2]) {
            this.status[p] = this.txt(px[p], 398, 'READY', 32, PLAYERS[p].css, { stroke: 7 });
            this.result[p] = this.txt(px[p], 438, '', 44, '#ffffff', { stroke: 8 });
            this.delta[p] = this.txt(px[p], 472, '', 26, '#ffffff', { stroke: 6 });
        }
    }

    sideX() { return Math.min(300, view.W * 0.32); }

    drawBg() {
        const { W, H } = view;
        const g = this.s.bgG;
        const cx = this.cx;
        fullSky(g, 0, H, 0x312e81, 0x701a75, 18);
        const { left, top, right, bottom } = view;
        // spotlights
        g.fillStyle(0xffffff, 0.06);
        for (const sx of [W * 0.12, W * 0.88, cx]) {
            g.fillTriangle(sx, top, sx - 150, bottom, sx + 150, bottom);
        }
        // stage floor
        g.fillStyle(0x1e1b4b, 1);
        g.fillRect(left, 380, right - left, bottom - 380);
        g.fillStyle(0x3730a3, 1);
        for (let i = Math.floor(left / 180) * 2 - 2; i * 90 < right + 90; i += 2) {
            g.fillTriangle(i * 90 + 40, 380, i * 90 + 130, 380, i * 90 + 40 - 40, bottom);
        }
        g.lineStyle(4, INK, 1);
        g.lineBetween(left, 380, right, 380);
        // player pedestals
        for (const p of [1, 2]) {
            const x = cx + (p === 1 ? -this.sideX() : this.sideX());
            g.fillStyle(PLAYERS[p].dark, 1);
            g.fillRoundedRect(x - 92, 362, 184, 22, 6);
            g.lineStyle(4, INK, 1);
            g.strokeRoundedRect(x - 92, 362, 184, 22, 6);
            g.fillStyle(PLAYERS[p].main, 0.16);
            g.fillRoundedRect(x - 112, 122, 224, 236, 14);
            g.lineStyle(4, PLAYERS[p].main, 0.7);
            g.strokeRoundedRect(x - 112, 122, 224, 236, 14);
        }
    }

    begin() {
        this.running = true;
    }

    nowTime() {
        return this.time + (performance.now() - this.s.frameStamp) / 1000;
    }

    press(p) {
        if (this.ended || this.phase !== 'run' || this.lock[p] !== null || !this.running) return;
        this.lock[p] = this.nowTime();
        this.status[p].setText('LOCKED!');
        this.jelly[p].kick(-3.2);
        playSound('lock', p);
        this.s.fx.ring(this.cx + (p === 1 ? -this.sideX() : this.sideX()), 306, PLAYERS[p].main, 10, 90, 0.4);
        if (this.lock[1] !== null && this.lock[2] !== null) this.startReveal();
    }

    startReveal() {
        this.phase = 'reveal';
        this.revealT = 0;
        this.clockText.setText(this.target.toFixed(2)).setColor('#16a34a');
        this.subText.setText('target').setColor('#4b5563');
        playSound('drum');
    }

    update(dt) {
        this.t += dt;
        this.jelly[1].update(dt);
        this.jelly[2].update(dt);
        if (this.decided) this.cheerT += dt;
        if (this.running && this.phase === 'run' && this.s.state === 'play') {
            this.time += dt;
            const vis = this.time < SHOW_FOR;
            if (!vis && !this.hidden) {
                this.hidden = true;
                this.clockText.setText('?.??').setColor('#fde047');
                this.subText.setText('count it yourself!').setColor('#c7d2fe');
                playSound('tick');
                this.s.flash(0x000000, 0.25);
            } else if (vis) {
                this.clockText.setText(Math.min(this.time, 99).toFixed(2));
            }
            // somebody never pressed
            if (this.time > this.target + 4) {
                for (const p of [1, 2]) if (this.lock[p] === null) this.lock[p] = this.time;
                this.startReveal();
            }
        } else if (this.phase === 'reveal') {
            this.revealT += dt;
            for (const p of [1, 2]) {
                const at = p === 1 ? 0.55 : 1.25;
                if (!this.shown[p] && this.revealT > at) {
                    this.shown[p] = true;
                    const t = this.lock[p];
                    const d = Math.abs(t - this.target);
                    this.result[p].setText(t.toFixed(2) + ' s');
                    this.delta[p].setText(d < 0.005 ? 'PERFECT!' : (t > this.target ? '+' : '-') + d.toFixed(2) + ' s');
                    playSound('reveal', p);
                    this.s.fx.sparks(this.cx + (p === 1 ? -this.sideX() : this.sideX()), 430, 8, PLAYERS[p].main, 240);
                }
            }
            if (!this.decided && this.revealT > 2.0) {
                this.decided = true;
                const d1 = Math.abs(this.lock[1] - this.target);
                const d2 = Math.abs(this.lock[2] - this.target);
                if (Math.abs(d1 - d2) < 0.003) {
                    this.winner = 0;
                    this.s.endRound(0, 'Dead heat! Nobody scores.');
                } else {
                    this.winner = d1 < d2 ? 1 : 2;
                    this.result[this.winner].setColor('#fde047');
                    this.s.endRound(this.winner, PLAYERS[this.winner].name + ' is closest!');
                }
            }
        }
    }

    draw(g) {
        const { cx, cy } = this;
        const still = motionOff();
        const R = 120;

        // clock face
        g.fillStyle(0x000000, 0.25);
        g.fillCircle(cx + 6, cy + 10, R);
        const dark = this.hidden && this.phase === 'run';
        g.fillStyle(dark ? 0x1e1b4b : WHITE, 1);
        g.fillCircle(cx, cy, R);
        g.lineStyle(7, INK, 1);
        g.strokeCircle(cx, cy, R);
        for (let i = 0; i < 40; i++) {
            const a = (i / 40) * Math.PI * 2;
            const major = i % 4 === 0;
            g.lineStyle(major ? 4 : 2, dark ? 0x818cf8 : 0x6b7280, 1);
            const r0 = R - (major ? 18 : 11);
            g.lineBetween(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * (R - 5), cy + Math.sin(a) * (R - 5));
        }
        // sweeping hand while the clock is visible
        if (this.phase === 'run' && !this.hidden) {
            const a = (this.time / 10) * Math.PI * 2 - Math.PI / 2;
            g.lineStyle(10, INK, 1);
            g.lineBetween(cx, cy, cx + Math.cos(a) * (R - 26), cy + Math.sin(a) * (R - 26));
            g.lineStyle(5, 0xef4444, 1);
            g.lineBetween(cx, cy, cx + Math.cos(a) * (R - 26), cy + Math.sin(a) * (R - 26));
            g.fillStyle(INK, 1);
            g.fillCircle(cx, cy, 8);
        }
        // bell on top
        g.fillStyle(0xfacc15, 1);
        g.fillCircle(cx - 70, cy - R + 8, 16);
        g.fillCircle(cx + 70, cy - R + 8, 16);
        g.lineStyle(4, INK, 1);
        g.strokeCircle(cx - 70, cy - R + 8, 16);
        g.strokeCircle(cx + 70, cy - R + 8, 16);

        // mascots
        for (const p of [1, 2]) {
            const dir = p === 1 ? 1 : -1;
            const x = cx + (p === 1 ? -this.sideX() : this.sideX());
            const locked = this.lock[p] !== null;
            const clock = still ? 0 : this.t;
            const jelly = still ? 0 : this.jelly[p].x;
            let face = locked ? 'smirk' : 'determined';
            let sx = 1 - jelly * 0.7, sy = 1 + jelly + (still ? 0 : Math.sin(this.t * 2.6 + p) * 0.025);
            let y = 290;
            let lookX = dir * 0.4, lookY = 0.2;
            let arms = hands.rest(clock);
            let sweat = false, tears = false;
            if (this.decided) {
                if (this.winner === p) {
                    const air = still ? 0 : Math.abs(Math.sin(this.cheerT * 8));
                    y -= air * 30;
                    face = 'joy';
                    arms = hands.cheer(clock);
                } else if (this.winner) {
                    face = 'sad';
                    sy -= 0.08;
                    sx += 0.06;
                    y += 5;
                    arms = hands.cry(clock);
                    tears = !still;
                } else {
                    face = 'shock';
                    arms = hands.shrug();
                }
            } else if (this.phase === 'reveal') {
                // drum roll: both hold their breath
                face = 'shock';
                arms = hands.wish(clock);
                sweat = !still;
                lookX = 0;
            } else if (locked) {
                arms = hands.wish(clock);
                if (!still) y += Math.sin(this.t * 5.3 + p) * 1.5;
            } else if (this.running && !still) {
                // fidget on an uneven rhythm, so it can't be used to count the seconds
                const n = Math.sin(this.t * 1.7 + p * 2) + Math.sin(this.t * 2.93 + p);
                lookX = dir * 0.4 + Math.sin(this.t * 1.31 + p) * 0.6;
                lookY = 0.2 + Math.sin(this.t * 2.17) * 0.4;
                if (n > 1.1) arms = [[-1.12, 0.38], [0.3, 0.6]];          // hand on chin
                else if (n < -1.2) arms = [[-0.3, 0.6], [1.12, 0.38]];
            }
            drawMascot(g, x, y, 64, PLAYERS[p], {
                face, lookX, lookY, sx, sy, hands: arms, sweat, tears, t: clock, grounded: true,
                crown: this.decided && this.winner === p
            });
            if (locked) {
                // padlock badge
                g.fillStyle(0xfacc15, 1);
                g.fillRoundedRect(x + 36, 242, 34, 28, 6);
                g.lineStyle(4, INK, 1);
                g.strokeRoundedRect(x + 36, 242, 34, 28, 6);
                g.beginPath();
                g.arc(x + 53, 242, 11, Math.PI, 0, false);
                g.strokePath();
            }
        }
    }
}

BlindClock.meta = {
    id: 'clock',
    title: 'Blind Clock',
    short: 'Clock',
    tipKey: 'The clock goes dark! Hit your key at the target time.',
    tipTouch: 'The clock goes dark! Tap your side at the target time.'
};
