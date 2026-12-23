// Short one-off performances: a beaten bug rolling over, a bug hopping at the pumpkin and
// the hawk's dive. They only move pictures; the rules in pest-logic.js never see them.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

export class Stunts {
    constructor(scene) {
        this.scene = scene;
        this.list = [];
    }

    add(dur, step, done) {
        const stunt = { t: 0, dur, step, done };
        this.list.push(stunt);
        step(0);
        return stunt;
    }

    update(dt) {
        for (let i = this.list.length - 1; i >= 0; i--) {
            const s = this.list[i];
            s.t += dt;
            if (s.t >= s.dur) {
                this.list.splice(i, 1);
                s.done();
            } else {
                s.step(s.t);
            }
        }
    }

    clear() {
        const list = this.list;
        this.list = [];
        for (const s of list) s.done(true);
    }

    /** A beaten bug: pops into the air, flips onto its back, kicks and fades. */
    corpse(img, type, scale, boss) {
        const y0 = img.y;
        const rot = img.rotation;
        const spin = (Math.random() < 0.5 ? -1 : 1) * (boss ? 0.8 : 2.4);
        const dur = boss ? 1.3 : 0.7;
        img.clearTint();
        img.setDepth(19);
        this.add(dur, (t) => {
            const k = t / dur;
            const hop = Math.sin(clamp(t / 0.3, 0, 1) * Math.PI) * (boss ? 30 : 18);
            let sy = 1;
            if (t < 0.07) sy = 1 - t / 0.07;
            else {
                img.setTexture('belly_' + type + (Math.floor(t * 13) % 2));
                sy = clamp((t - 0.07) / 0.08, 0, 1);
            }
            img.y = y0 - hop;
            img.setRotation(rot + spin * (1 - (1 - k) * (1 - k)));
            img.setScale(scale, scale * Math.max(0.05, sy));
            img.setAlpha(k < 0.65 ? 1 : (1 - k) / 0.35);
        }, () => img.destroy());
    }

    /** A bug that got through hops onto the pumpkin for a bite. */
    leap(img, tx, ty, scale, arrive) {
        const x0 = img.x, y0 = img.y, dur = 0.34;
        img.clearTint();
        img.setDepth(25).setRotation(Math.atan2(ty - y0, tx - x0));
        this.add(dur, (t) => {
            const k = t / dur;
            img.setPosition(lerp(x0, tx, k), lerp(y0, ty, k) - Math.sin(k * Math.PI) * 40);
            img.setScale(scale * lerp(1.15, 0.45, k));
        }, (cancelled) => {
            img.destroy();
            if (!cancelled) arrive();
        });
    }

    /** The hawk leaves its perch, strikes and flaps home. */
    swoop(x0, y0, x1, y1, scale, strike, done) {
        const img = this.scene.add.image(x0, y0, 'hawk3').setDepth(45);
        const shadow = this.scene.add.image(x0, y0, 'dot').setTint(0x000000).setAlpha(0.2).setDepth(16);
        const out = Math.atan2(y1 - y0, x1 - x0);
        const dive = 0.13, hold = 0.09, home = 0.4;
        let struck = false;
        this.add(dive + hold + home, (t) => {
            let x, y, rot, size, frame, height;
            if (t < dive) {
                const k = t / dive;
                x = lerp(x0, x1, k * k);
                y = lerp(y0, y1, k * k);
                rot = out;
                size = lerp(0.8, 1.15, k);
                frame = 3;
                height = 24 * Math.sin(k * Math.PI);
            } else if (t < dive + hold) {
                if (!struck) { struck = true; strike(); }
                x = x1; y = y1; rot = out; size = 1.2; frame = 0; height = 0;
            } else {
                const k = (t - dive - hold) / home;
                const e = k * k * (3 - 2 * k);
                x = lerp(x1, x0, e);
                y = lerp(y1, y0, e);
                rot = out + Math.PI;
                size = lerp(1.2, 0.8, k);
                frame = [0, 1, 2, 1][Math.floor(t * 18) % 4];
                height = 30 * Math.sin(k * Math.PI);
            }
            img.setTexture('hawk' + frame).setPosition(x, y - height).setRotation(rot).setScale(scale * size);
            shadow.setPosition(x + 4, y + 10).setScale(2.6 * size, 1.4 * size);
        }, () => {
            img.destroy();
            shadow.destroy();
            done();
        });
    }
}
