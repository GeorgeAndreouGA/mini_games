// Sharp rendering for a game that fills the window.
//
// A fixed pixel size looks soft once stretched over a large screen. This renders the game
// at a higher resolution while its code keeps using the same coordinates: cameras zoom
// from the top-left corner (so scroll values mean the same) and Phaser's own pointer
// positions are scaled back down. The hub's js/stage.js picks the scale.
//
// Several games carry a copy of this file; keep the copies identical.

function renderScale(width, height) {
    const stage = window.hubStage;
    return stage ? stage.renderScale(width, height) : 1;
}

/** Returns { k, config }: the scale in use and the Phaser config to start the game with. */
export function crisp(Phaser, config) {
    const k = renderScale(config.width, config.height);
    if (k === 1) return { k, config };

    // Text is drawn to its own texture, so it needs the extra resolution as well.
    const text = Phaser.GameObjects.Text.prototype;
    const updateText = text.updateText;
    text.updateText = function () {
        if (this.style.resolution < k) this.style.resolution = k;
        return updateText.call(this);
    };

    // Phaser applies a camera shake through the zoom twice, which would make the same
    // shake k times k stronger on screen. Scale it back to what the game asked for.
    const shake = Phaser.Cameras.Scene2D.Effects.Shake.prototype;
    const startShake = shake.start;
    shake.start = function (duration, intensity, ...rest) {
        return startShake.call(this, duration, typeof intensity === 'number' ? intensity / (k * k) : intensity, ...rest);
    };

    return {
        k,
        config: {
            ...config,
            width: config.width * k,
            height: config.height * k,
            callbacks: {
                postBoot(game) {
                    const scale = game.scale;
                    const transformX = scale.transformX;
                    const transformY = scale.transformY;
                    scale.transformX = (pageX) => transformX.call(scale, pageX) / k;
                    scale.transformY = (pageY) => transformY.call(scale, pageY) / k;
                    game.events.on('prerender', () => {
                        for (const scene of game.scene.getScenes(true)) {
                            const camera = scene.cameras.main;
                            if (camera.zoom !== k) camera.setOrigin(0, 0).setZoom(k);
                        }
                    });
                }
            }
        }
    };
}
