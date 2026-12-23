// Small pixel-drawing helpers shared by the scenery and the character rig.

export function canvasTex(scene, key, w, h, draw) {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const tex = scene.textures.createCanvas(key, w, h);
    const c = tex.context;
    c.imageSmoothingEnabled = false;
    draw(c, w, h);
    tex.refresh();
    return tex;
}

export function R(c, col, x, y, w, h) { c.fillStyle = col; c.fillRect(x, y, w, h); }

// Filled disc, one row at a time so the edge stays on the pixel grid.
export function disc(c, col, cx, cy, r) {
    c.fillStyle = col;
    for (let dy = -r; dy <= r; dy++) {
        const dx = Math.floor(Math.sqrt(r * r - dy * dy + r * 0.45));
        c.fillRect(cx - dx, cy + dy, dx * 2 + 1, 1);
    }
}

// Give every sprite the classic 1px dark outline (4-neighbour dilation).
export function outline(c, w, h, col) {
    const src = c.getImageData(0, 0, w, h);
    const out = c.createImageData(w, h);
    out.data.set(src.data);
    const n = parseInt(col.slice(1), 16);
    const or = n >> 16;
    const og = (n >> 8) & 255;
    const ob = n & 255;
    const a = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : src.data[(y * w + x) * 4 + 3]);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (a(x, y) > 0) continue;
            if (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1)) {
                const i = (y * w + x) * 4;
                out.data[i] = or; out.data[i + 1] = og; out.data[i + 2] = ob; out.data[i + 3] = 255;
            }
        }
    }
    c.putImageData(out, 0, 0);
}
