// Sharp rendering for the big desktop board (css/desktop-fit.css in the hub).
//
// The game has a fixed pixel size, which looks soft once the board fills a PC screen.
// This renders it at a higher resolution while the game code keeps using its original
// coordinates: cameras zoom from the top-left corner (so scroll values mean the same)
// and Phaser's own pointer positions are scaled back down. Phones and tablets are
// left as they are.
//
// Several games carry a copy of this file; keep the copies identical.

const FIT_QUERY = '(min-width: 900px) and (min-height: 560px) and (min-aspect-ratio: 5/4)';

function renderScale(board, width, height) {
    // Frameless games (css/stage.css) fill the window on every device.
    const stage = window.hubStage;
    if (stage && document.body.classList.contains('stage')) return stage.renderScale(width, height);
    if (!board || !window.matchMedia(FIT_QUERY).matches) return 1;
    const needed = (board.clientWidth * (window.devicePixelRatio || 1)) / width;
    // Whole halves, rounding up once the board is more than a tenth over a step.
    return Math.min(2, Math.max(1, Math.ceil((needed - 0.1) * 2) / 2));
}

/** Returns { k, config }: the scale in use and the Phaser config to start the game with. */
export function crisp(Phaser, config) {
    const k = renderScale(document.querySelector('.fit-board'), config.width, config.height);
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
