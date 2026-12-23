// Character motion for the two Duel Party blobs: springs for jelly squash, blink timing
// and the hand poses used by drawMascot. Hand positions are in body radii from the
// body's centre, as [left hand, right hand] with +x to the right and +y down.

export class Spring {
    constructor(stiffness, damping) {
        this.k = stiffness || 420;
        this.c = damping || 14;
        this.x = 0;
        this.v = 0;
    }

    kick(v) { this.v += v; }

    update(dt) {
        // two half steps keep the stiff spring stable on slow frames
        for (let i = 0; i < 2; i++) {
            this.v += (-this.k * this.x - this.c * this.v) * (dt / 2);
            this.x += this.v * (dt / 2);
        }
        return this.x;
    }
}

// A short blink every few seconds, out of step for the two players.
export function blinking(t, seed) {
    const period = 3.1 + seed * 0.45;
    return (t + seed * 1.37) % period < 0.11;
}

const sin = Math.sin;

export const hands = {
    rest(t) {
        const b = sin(t * 2.4) * 0.04;
        return [[-1.12, 0.38 + b], [1.12, 0.38 + b]];
    },
    // both arms up, shaking with joy
    cheer(t) {
        const w = sin(t * 14) * 0.14;
        return [[-1.12 + w, -0.98], [1.12 + w, -0.98]];
    },
    // windmilling to keep balance
    flail(t) {
        const a = t * 17;
        return [
            [-1.22 + Math.cos(a) * 0.22, -0.3 + sin(a) * 0.62],
            [1.22 + Math.cos(a + 2) * 0.22, -0.3 + sin(a + 2) * 0.62]
        ];
    },
    // running: the arms swing opposite to each other
    pump(phase) {
        const s = sin(phase);
        return [[-0.85 - s * 0.5, 0.3 - Math.abs(s) * 0.34], [0.95 - s * 0.5, 0.3 - Math.abs(s) * 0.34]];
    },
    // hands over the eyes, sobbing
    cry(t) {
        const s = sin(t * 9) * 0.04;
        return [[-0.52, 0.06 + s], [0.52, 0.06 - s]];
    },
    hips() { return [[-0.98, 0.3], [0.98, 0.3]]; },
    // fingers crossed in front of the tummy
    wish(t) {
        const s = sin(t * 23) * 0.025;
        return [[-0.2 + s, 0.52], [0.2 + s, 0.52]];
    },
    shrug() { return [[-1.34, -0.14], [1.34, -0.14]]; },
    clap(t) {
        const g = Math.abs(sin(t * 8)) * 0.55 + 0.14;
        return [[-g, 0.34], [g, 0.34]];
    },
    // one arm up and one down, swapping on the beat
    disco(t) {
        const up = Math.floor(t * 2.6) % 2;
        return up ? [[-1.3, -0.86], [1.06, 0.5]] : [[-1.06, 0.5], [1.3, -0.86]];
    }
};

// Feet for a run cycle, as offsets from where they rest (in body radii).
export function runFeet(phase) {
    const foot = (p) => [Math.cos(p) * 0.46, -Math.max(0, sin(p)) * 0.46];
    return [foot(phase), foot(phase + Math.PI)];
}
