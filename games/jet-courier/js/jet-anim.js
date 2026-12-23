// Which courier frame to show. Looping moves follow the run, the clock or the idle timer;
// one-off moves (take-off, landing, flinch, cheer, flip) are started by the game with play().

const LENGTH = { takeoff: 0.14, land: 0.17, flinch: 0.42, cheer: 0.95, flip: 0.26 };
// how long a crashed courier lies face down before sitting up
const FACE_DOWN = 0.7;

export class CourierAnim {
    constructor() { this.reset(); }

    reset() {
        this.t = {};
        for (const name in LENGTH) this.t[name] = 0;
        this.clock = 0;
        this.idle = 0;
        this.down = 0; // time since a crashed courier came to rest
    }

    play(name) { this.t[name] = LENGTH[name]; }

    // 0..1 through a move that is playing, otherwise -1.
    progress(name) { return this.t[name] > 0 ? 1 - this.t[name] / LENGTH[name] : -1; }

    step(dt, state, resting) {
        this.clock += dt;
        for (const name in this.t) this.t[name] = Math.max(0, this.t[name] - dt);
        this.idle = state === 'ready' ? this.idle + dt : 0;
        this.down = resting ? this.down + dt : 0;
    }

    // s: { state, crashed, resting, onFloor, vy, run, thrusting, ride, still }
    frame(s) {
        const loop = (count, at) => (s.still ? 0 : Math.floor(at) % count);
        const once = (name, count) => Math.min(count - 1, Math.floor(this.progress(name) * count));
        const playing = (name) => !s.still && this.t[name] > 0;

        if (s.crashed) {
            if (!s.resting) return 'jc-c-tumble' + loop(4, this.clock * 11);
            if (!s.still && this.down < FACE_DOWN) return 'jc-c-crash' + Math.min(2, Math.floor(this.down / 0.09));
            return 'jc-c-daze' + loop(4, this.clock * 3);
        }

        if (s.ride === 'scooter') {
            if (!s.onFloor) return 'jc-sc-air';
            if (playing('land')) return 'jc-sc-crouch';
            // a kick along the road every few seconds
            const beat = this.clock % 2.4;
            if (!s.still && beat < 0.56) return 'jc-sc-push' + Math.floor(beat / 0.14);
            return 'jc-sc-ride' + loop(2, s.run * 0.8);
        }

        if (playing('flinch')) return 'jc-c-flinch' + once('flinch', 3);
        if (s.ride === 'belt' && playing('flip')) return 'jc-c-tuck0';
        if (s.state === 'ready') return this.idleFrame(s.still);

        const cheer = playing('cheer') ? 'cheer' : '';
        if (s.onFloor) {
            if (playing('land')) return 'jc-c-land' + once('land', 3);
            return 'jc-c-run' + cheer + loop(8, s.run * 1.05);
        }
        if (s.ride === 'belt') return 'jc-c-fall' + loop(4, this.clock * 9);
        if (playing('takeoff')) return 'jc-c-takeoff' + once('takeoff', 2);
        if (cheer) return 'jc-c-flycheer' + loop(4, this.clock * 10);
        if (s.thrusting || s.vy < 0) return 'jc-c-fly' + loop(4, this.clock * 10);
        return 'jc-c-fall' + loop(4, this.clock * 9);
    }

    // Waiting for the first tap: breathe and blink, toss the parcel, wipe a brow.
    idleFrame(still) {
        if (still) return 'jc-c-idle0';
        const beat = this.idle % 8;
        if (beat >= 2.6 && beat < 3.56) return 'jc-c-toss' + Math.floor((beat - 2.6) / 0.12);
        if (beat >= 6 && beat < 7.12) return 'jc-c-adjust' + Math.floor((beat - 6) / 0.14);
        if ((beat >= 1.4 && beat < 1.52) || (beat >= 4.8 && beat < 4.92)) return 'jc-c-blink0';
        return 'jc-c-idle' + (Math.floor(this.idle * 3.2) % 4);
    }
}
