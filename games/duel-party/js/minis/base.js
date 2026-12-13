// Base class for the five mini duels. A mini owns its static background and text objects;
// the scene owns the shared Graphics layers, the HUD and the round flow.

export class Mini {
    constructor(scene) {
        this.s = scene;
        this.ended = false;
        this.t = 0;
        this.texts = [];
        // true when the mini runs its own "get ready" phase instead of the 3-2-1 countdown
        this.ownCountdown = false;
    }

    // Create (and remember) a text object, so destroy() can clean it up.
    txt(x, y, str, size, color, opts) {
        const t = this.s.makeText(x, y, str, size, color, opts);
        this.texts.push(t);
        return t;
    }

    begin() {}
    update() {}
    draw() {}
    press() {}

    destroy() {
        this.texts.forEach((t) => t.destroy());
        this.texts.length = 0;
    }
}
