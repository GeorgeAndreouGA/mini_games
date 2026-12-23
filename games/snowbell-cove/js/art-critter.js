// The critters of the cove, drawn from the feet up. About 140 units tall at scale 1.
import { SPECIES } from './data.js';
import { CLOTHES_BY } from './sim.js';
import { poseOf, still } from './anim.js';

export const INK = '#2b2140';
const TAU = Math.PI * 2;

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return 'rgb(' + f(n >> 16) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')';
}

function blob(g, x, y, rx, ry, fill, rot = 0, line = 3.5) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, TAU);
  g.fillStyle = fill;
  g.fill();
  if (line) { g.lineWidth = line; g.strokeStyle = INK; g.stroke(); }
}

function shape(g, fill, draw, line = 3.5) {
  g.beginPath();
  draw();
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (line) { g.lineWidth = line; g.strokeStyle = INK; g.stroke(); }
}

function star(g, x, y, r, fill, line = 2) {
  shape(g, fill, () => {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const k = i % 2 ? r * 0.45 : r;
      g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * k, y + Math.sin(a) * k);
    }
  }, line);
}

// A wave that changes its beat as a critter goes from standing (w 0) to walking (w 1).
const sway = (t, w, idleRate, idleSize, walkRate, walkSize) =>
  Math.sin(t * idleRate) * idleSize * (1 - w) + Math.sin(t * walkRate) * walkSize * w;

function limb(g, x1, y1, x2, y2, width, fill, bendX = 0, bendY = 0) {
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x1, y1);
  if (bendX || bendY) g.quadraticCurveTo((x1 + x2) / 2 + bendX, (y1 + y2) / 2 + bendY, x2, y2);
  else g.lineTo(x2, y2);
  g.strokeStyle = INK;
  g.lineWidth = width + 7;
  g.stroke();
  g.strokeStyle = fill;
  g.lineWidth = width;
  g.stroke();
}

/* ── Tails ───────────────────────────────────────────────────────────── */
function tail(g, sp, fur, wag) {
  g.save();
  g.translate(-22, -26);
  g.rotate(wag);
  if (sp === 'fox') {
    shape(g, fur, () => { g.moveTo(4, 4); g.bezierCurveTo(-40, 20, -60, -20, -36, -48); g.bezierCurveTo(-26, -24, -6, -28, 2, -12); });
    shape(g, '#fff6ea', () => { g.moveTo(-36, -48); g.bezierCurveTo(-48, -36, -52, -22, -47, -14); g.bezierCurveTo(-40, -22, -36, -18, -30, -26); g.bezierCurveTo(-32, -34, -34, -40, -36, -48); });
  } else if (sp === 'panda') {
    shape(g, fur, () => { g.moveTo(4, 4); g.bezierCurveTo(-40, 22, -62, -16, -40, -46); g.bezierCurveTo(-24, -52, -14, -28, 2, -12); });
    g.save();
    g.clip();
    g.fillStyle = '#fff0dc';
    for (let i = 0; i < 3; i++) g.fillRect(-64, -40 + i * 18, 62, 8);
    g.restore();
  } else if (sp === 'otter') {
    shape(g, fur, () => { g.moveTo(4, -10); g.bezierCurveTo(-22, -2, -30, 14, -56, 24); g.bezierCurveTo(-40, 34, -12, 22, 4, 6); });
  } else if (sp === 'cat') {
    g.lineCap = 'round';
    for (const [w, c] of [[18, INK], [11, fur]]) {
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-34, 8, -36, -18, -26, -40);
      g.strokeStyle = c;
      g.lineWidth = w;
      g.stroke();
    }
  } else {
    blob(g, -5, -2, sp === 'hare' ? 13 : 11, sp === 'hare' ? 12 : 10, sp === 'hare' ? '#fff8ef' : fur);
  }
  g.restore();
}

/* ── Ears ────────────────────────────────────────────────────────────── */
function ears(g, sp, fur, twitch, flop = 0) {
  for (const side of [-1, 1]) {
    g.save();
    g.translate(side * 21, -116);
    g.rotate(side * (0.22 + flop) + (side > 0 ? twitch : 0));
    if (sp === 'hare') {
      blob(g, 0, -24, 10, 30, fur);
      blob(g, 0, -23, 5, 22, '#f6b8c0', 0, 0);
    } else if (sp === 'fox' || sp === 'cat') {
      const tall = sp === 'fox' ? 30 : 22;
      shape(g, fur, () => { g.moveTo(-15, 8); g.quadraticCurveTo(-8, -tall * 0.7, side * 4, -tall); g.quadraticCurveTo(12, -tall * 0.55, 15, 8); });
      shape(g, sp === 'fox' ? '#4a2f3a' : '#f6b8c0', () => { g.moveTo(-6, 2); g.lineTo(side * 3, -tall * 0.62); g.lineTo(7, 2); }, 0);
    } else if (sp === 'panda') {
      blob(g, 0, -4, 16, 16, '#fff3e2');
      blob(g, 0, -2, 8, 8, fur, 0, 0);
    } else if (sp === 'bear') {
      blob(g, 0, -4, 15, 15, fur);
      blob(g, 0, -3, 7, 7, shade(fur, 0.35), 0, 0);
    } else {
      blob(g, side * 2, 2, 10, 10, fur);
      blob(g, side * 2, 3, 4, 4, shade(fur, -0.3), 0, 0);
    }
    g.restore();
  }
}

/* ── Faces ───────────────────────────────────────────────────────────── */
function face(g, sp, fur, o) {
  const muzzle = SPECIES[sp].muzzle;
  const look = o.look || 0;
  g.save();
  g.beginPath();
  g.ellipse(0, -90, 37, 33, 0, 0, TAU);
  g.clip();
  g.translate(look * 0.6, 0);
  if (sp === 'fox') {
    blob(g, -26, -72, 24, 18, muzzle, 0.4, 0);
    blob(g, 30, -72, 24, 18, muzzle, -0.4, 0);
    blob(g, 4, -70, 20, 14, muzzle, 0, 0);
  } else if (sp === 'panda') {
    blob(g, -20, -104, 9, 6, muzzle, -0.3, 0);
    blob(g, 26, -104, 9, 6, muzzle, 0.3, 0);
    blob(g, -30, -76, 14, 16, muzzle, 0.5, 0);
    blob(g, 34, -76, 14, 16, muzzle, -0.5, 0);
    blob(g, -13, -84, 7, 13, shade(fur, -0.35), 0.5, 0);
    blob(g, 21, -84, 7, 13, shade(fur, -0.35), -0.5, 0);
  } else if (sp === 'cat') {
    g.strokeStyle = shade(fur, -0.3);
    g.lineWidth = 4;
    g.lineCap = 'round';
    for (const x of [-9, 3, 15]) { g.beginPath(); g.moveTo(x, -122); g.lineTo(x + 1, -112); g.stroke(); }
  } else if (sp === 'otter') {
    blob(g, 4, -68, 34, 22, muzzle, 0, 0);
  }
  g.translate(-look * 0.6, 0);
  blob(g, -30, -104, 20, 12, 'rgba(255,255,255,0.16)', -0.5, 0);
  g.restore();
  g.save();
  g.translate(look, 0);

  // Muzzle
  if (sp === 'bear' || sp === 'otter' || sp === 'hare') blob(g, 5, -74, sp === 'bear' ? 17 : 14, sp === 'bear' ? 13 : 10, muzzle, 0, 2.5);
  else if (sp !== 'fox') blob(g, 5, -73, 14, 9, muzzle, 0, 0);

  // Eyes
  for (const x of [-10, 20]) {
    if (o.blink || o.happy || o.squeeze) {
      g.strokeStyle = INK;
      g.lineWidth = 3.5;
      g.lineCap = 'round';
      g.beginPath();
      if (o.squeeze) {
        const d = x < 0 ? 5 : -5;
        g.moveTo(x - d, -94); g.lineTo(x + d, -89); g.lineTo(x - d, -84);
      } else if (o.happy) g.arc(x, -87, 5.5, Math.PI * 1.1, Math.PI * 1.9);
      else { g.moveTo(x - 5, -90); g.lineTo(x + 5, -90); }
      g.stroke();
    } else {
      blob(g, x, -89, 5, 6.6, INK, 0, 0);
      blob(g, x + 1.6, -91.6, 2, 2.3, '#fff', 0, 0);
    }
  }
  blob(g, -22, -76, 7, 4.5, 'rgba(255,110,140,0.45)', 0, 0);
  blob(g, 31, -76, 7, 4.5, 'rgba(255,110,140,0.45)', 0, 0);

  // Nose and mouth
  blob(g, 5, -79, 5, 3.8, sp === 'cat' || sp === 'hare' ? '#e5728c' : INK, 0, 0);
  g.strokeStyle = INK;
  g.lineWidth = 2.4;
  g.lineCap = 'round';
  if (o.mouth === 'laugh') {
    shape(g, '#8c2f45', () => { g.moveTo(-3, -73); g.quadraticCurveTo(5, -58, 13, -73); }, 2.4);
  } else if (o.mouth === 'grin') {
    shape(g, '#8c2f45', () => { g.moveTo(-2, -72); g.quadraticCurveTo(5, -64, 12, -72); }, 2.2);
  } else if (o.mouth === 'o') {
    blob(g, 5, -68, 5, 6, '#8c2f45', 0, 2.2);
  } else {
    g.beginPath();
    g.moveTo(-2, -71);
    g.quadraticCurveTo(2, -67, 5, -72);
    g.quadraticCurveTo(8, -67, 12, -71);
    g.stroke();
  }
  if (sp === 'hare') { g.fillStyle = '#fff'; g.fillRect(2, -69.5, 6, 5); g.lineWidth = 1.4; g.strokeRect(2, -69.5, 6, 5); }
  if (sp === 'cat') {
    g.lineWidth = 1.6;
    for (const side of [-1, 1]) {
      for (const dy of [-3, 3]) {
        g.beginPath();
        g.moveTo(5 + side * 16, -75 + dy);
        g.lineTo(5 + side * 34, -76 + dy * 2);
        g.stroke();
      }
    }
  }
  g.restore();
}

/* ── Clothes ─────────────────────────────────────────────────────────── */
function bodyPath(g) {
  g.beginPath();
  g.moveTo(-18, -66);
  g.bezierCurveTo(-32, -56, -34, -26, -28, -16);
  g.bezierCurveTo(-18, -4, 20, -4, 29, -16);
  g.bezierCurveTo(35, -28, 33, -56, 19, -66);
  g.closePath();
}

function outfit(g, id) {
  const item = CLOTHES_BY[id];
  if (!item) return;
  const c = item.c;
  g.save();
  bodyPath(g);
  g.clip();
  if (id === 'body_apron') {
    shape(g, c, () => { g.moveTo(-10, -62); g.lineTo(18, -62); g.lineTo(24, -8); g.lineTo(-18, -8); }, 2.5);
    blob(g, 4, -30, 11, 8, shade(c, -0.18), 0, 2);
  } else if (id === 'body_cape') {
    shape(g, c, () => { g.moveTo(-40, -70); g.lineTo(44, -70); g.lineTo(22, -48); g.lineTo(2, -56); g.lineTo(-20, -48); }, 2.5);
    blob(g, 3, -55, 6, 6, '#ffd34d', 0, 2);
  } else {
    g.fillStyle = c;
    g.fillRect(-40, -70, 80, 54);
    g.lineWidth = 2.5;
    g.strokeStyle = INK;
    g.beginPath();
    g.moveTo(-36, -16);
    g.lineTo(38, -16);
    g.stroke();
    if (id === 'body_knit') {
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.beginPath();
      for (let x = -36; x <= 36; x += 8) g.lineTo(x, x % 16 ? -38 : -31);
      g.stroke();
    } else if (id === 'body_puffy') {
      g.strokeStyle = shade(c, -0.25);
      for (const y of [-48, -32]) { g.beginPath(); g.moveTo(-36, y); g.quadraticCurveTo(0, y + 7, 38, y); g.stroke(); }
      g.strokeStyle = INK;
      g.beginPath(); g.moveTo(4, -66); g.lineTo(4, -16); g.stroke();
    } else if (id === 'body_rain') {
      g.beginPath(); g.moveTo(4, -66); g.lineTo(4, -16); g.stroke();
      for (const y of [-52, -40, -28]) blob(g, 10, y, 3, 3, INK, 0, 0);
    } else if (id === 'body_hoodie') {
      blob(g, 3, -28, 18, 10, shade(c, -0.18), 0, 2.5);
      g.strokeStyle = '#fff';
      for (const x of [-3, 10]) { g.beginPath(); g.moveTo(x, -62); g.lineTo(x, -46); g.stroke(); }
    }
  }
  g.restore();
  bodyPath(g);
  g.strokeStyle = INK;
  g.lineWidth = 3.5;
  g.stroke();
}

function neckwear(g, id, t, w) {
  const item = CLOTHES_BY[id];
  if (!item) return;
  const c = item.c;
  if (id === 'neck_bow') {
    for (const s of [-1, 1]) shape(g, c, () => { g.moveTo(3, -60); g.lineTo(3 + s * 17, -68); g.lineTo(3 + s * 17, -52); });
    blob(g, 3, -60, 5, 5, shade(c, 0.3));
    return;
  }
  if (id === 'neck_bell') {
    shape(g, c, () => { g.moveTo(-20, -68); g.quadraticCurveTo(3, -54, 24, -68); g.quadraticCurveTo(3, -46, -20, -68); });
    blob(g, 4 + sway(t, w, 2, 1.5, 12, 2.5), -54, 7, 7, '#ffcf3d');
    blob(g, 4, -51, 1.8, 1.8, INK, 0, 0);
    return;
  }
  const flap = sway(t, w, 2.4, 2, 11, 6) + w * 7;
  shape(g, c, () => { g.moveTo(-15, -60); g.quadraticCurveTo(-30, -44, -30 - flap, -28); g.lineTo(-16 - flap, -26); g.quadraticCurveTo(-13, -42, -4, -54); });
  shape(g, c, () => { g.moveTo(-23, -68); g.quadraticCurveTo(3, -52, 27, -68); g.lineTo(26, -57); g.quadraticCurveTo(3, -40, -22, -57); });
  if (id === 'neck_stripe') {
    g.strokeStyle = '#fff';
    g.lineWidth = 4;
    for (const x of [-12, 2, 16]) { g.beginPath(); g.moveTo(x, -60); g.lineTo(x - 3, -50); g.stroke(); }
  }
}

function eyewear(g, id) {
  const item = CLOTHES_BY[id];
  if (!item) return;
  const c = item.c;
  g.strokeStyle = c;
  g.lineWidth = 3;
  if (id === 'face_round') {
    for (const x of [-10, 20]) { g.beginPath(); g.arc(x, -89, 11, 0, TAU); g.stroke(); }
  } else if (id === 'face_mono') {
    g.beginPath(); g.arc(20, -89, 11, 0, TAU); g.stroke();
    g.lineWidth = 1.6; g.beginPath(); g.moveTo(30, -84); g.quadraticCurveTo(36, -64, 28, -50); g.stroke();
    return;
  } else if (id === 'face_shades') {
    for (const x of [-10, 20]) shape(g, c, () => g.roundRect(x - 12, -97, 24, 15, 6), 2);
    g.fillStyle = 'rgba(255,255,255,0.45)';
    for (const x of [-10, 20]) g.fillRect(x - 7, -94, 7, 3);
  } else if (id === 'face_goggles') {
    shape(g, c, () => g.roundRect(-28, -103, 66, 26, 13));
    shape(g, '#a7e6ff', () => g.roundRect(-22, -98, 54, 16, 8), 2);
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.fillRect(-15, -95, 12, 4);
    return;
  } else if (id === 'face_stars') {
    for (const x of [-10, 20]) {
      star(g, x, -89, 15, 'rgba(255,204,51,0.55)', 2.4);
    }
  }
  g.strokeStyle = c;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(1, -90);
  g.quadraticCurveTo(5, -93, 9, -90);
  g.stroke();
}

function hat(g, id, t) {
  const item = CLOTHES_BY[id];
  if (!item) return;
  const c = item.c;
  g.save();
  g.translate(2, -116);
  switch (id) {
    case 'hat_bobble':
      shape(g, c, () => { g.moveTo(-30, 6); g.bezierCurveTo(-30, -34, 30, -34, 32, 6); });
      shape(g, '#fff4e8', () => g.roundRect(-34, 0, 68, 13, 6));
      blob(g, 0, -28 + Math.sin(t * 3) * 1, 11, 11, '#fff4e8');
      break;
    case 'hat_muffs':
      g.lineWidth = 9; g.strokeStyle = INK; g.beginPath(); g.arc(0, 24, 38, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
      g.lineWidth = 4; g.strokeStyle = c; g.stroke();
      blob(g, -37, 22, 11, 16, c, 0.2);
      blob(g, 37, 22, 11, 16, c, -0.2);
      break;
    case 'hat_flower':
      for (let i = 0; i < 7; i++) {
        const x = -30 + i * 10;
        const y = 4 - Math.sin((i / 6) * Math.PI) * 10;
        blob(g, x, y + 2, 9, 6, c, i * 0.7, 2);
        if (i % 2 === 0) blob(g, x, y - 2, 5, 5, ['#ff6f91', '#ffd34d', '#ffffff', '#ff8f5a'][i / 2], 0, 2);
      }
      break;
    case 'hat_cowboy':
      shape(g, c, () => { g.moveTo(-46, 2); g.quadraticCurveTo(0, 22, 46, 2); g.quadraticCurveTo(30, 0, 22, -2); g.bezierCurveTo(24, -36, 8, -22, 0, -28); g.bezierCurveTo(-10, -22, -26, -36, -22, -2); g.quadraticCurveTo(-30, 0, -46, 2); });
      g.fillStyle = '#5d3a22'; g.fillRect(-21, -8, 42, 6);
      break;
    case 'hat_chef':
      for (const [x, y, r] of [[-18, -18, 15], [18, -18, 15], [0, -26, 18]]) blob(g, x, y, r, r, c);
      shape(g, c, () => g.roundRect(-24, -14, 48, 22, 5));
      break;
    case 'hat_ushanka':
      blob(g, -32, 14, 11, 20, c, 0.25);
      blob(g, 32, 14, 11, 20, c, -0.25);
      shape(g, c, () => { g.moveTo(-32, 8); g.bezierCurveTo(-34, -30, 34, -30, 32, 8); });
      shape(g, '#efe0cc', () => g.roundRect(-33, -6, 66, 17, 8));
      star(g, 0, 2, 7, '#e0455a');
      break;
    case 'hat_top':
      shape(g, c, () => g.roundRect(-22, -42, 44, 46, 5));
      shape(g, c, () => g.ellipse(0, 4, 38, 8, 0, 0, TAU));
      g.fillStyle = '#e0455a'; g.fillRect(-20, -10, 40, 9);
      break;
    case 'hat_wizard':
      shape(g, c, () => { g.moveTo(-32, 4); g.quadraticCurveTo(-8, -30, 4, -62); g.quadraticCurveTo(14, -52, 24, -54); g.quadraticCurveTo(10, -34, 32, 4); });
      shape(g, shade(c, 0.15), () => g.ellipse(0, 5, 42, 9, 0, 0, TAU));
      star(g, -4, -16, 8, '#ffe066');
      star(g, 9, -36, 5, '#ffe066', 1.5);
      break;
    case 'hat_crown':
      shape(g, c, () => { g.moveTo(-28, 8); g.lineTo(-32, -26); g.lineTo(-16, -10); g.lineTo(-6, -36); g.lineTo(4, -10); g.lineTo(16, -34); g.lineTo(20, -10); g.lineTo(32, -24); g.lineTo(28, 8); });
      for (const x of [-16, 0, 16]) blob(g, x, 0, 4, 4, '#fff', 0, 2);
      break;
    case 'hat_leaf':
      shape(g, c, () => { g.moveTo(-30, 6); g.bezierCurveTo(-28, -28, 26, -28, 30, 6); });
      for (const [x, a] of [[-8, -0.7], [10, 0.7]]) blob(g, x, -20, 14, 7, shade(c, 0.2), a, 2.5);
      for (const [x, y] of [[0, -20], [-7, -14], [7, -14]]) blob(g, x, y, 5, 5, '#e0455a', 0, 2);
      break;
  }
  g.restore();
}

function backItem(g, id, t, w) {
  const item = CLOTHES_BY[id];
  if (!item) {
    return;
  }
  const c = item.c;
  if (id === 'back_wings') {
    const flap = sway(t, w, 3, 0.14, 10, 0.2);
    for (const s of [-1, 1]) {
      g.save();
      g.translate(s * 18, -54);
      g.rotate(s * (-0.35 + flap));
      g.globalAlpha = 0.85;
      blob(g, s * 28, -12, 30, 15, c, s * -0.3, 3);
      blob(g, s * 24, 10, 22, 11, shade(c, 0.3), s * 0.3, 3);
      g.restore();
    }
  } else if (id === 'back_pack') {
    shape(g, c, () => g.roundRect(-46, -66, 28, 44, 10));
    shape(g, shade(c, 0.2), () => g.roundRect(-43, -44, 22, 16, 6), 2.5);
  } else if (id === 'back_balloon') {
    const drift = Math.sin(t * 1.6) * 6 - w * 9;
    g.strokeStyle = INK; g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(-28, -36); g.quadraticCurveTo(-52, -86, -48 + drift, -134); g.stroke();
    blob(g, -48 + drift, -156, 20, 24, c);
    blob(g, -56 + drift, -166, 5, 8, 'rgba(255,255,255,0.7)', 0.5, 0);
  } else if (id === 'back_lantern') {
    limb(g, -24, -30, -46, -132, 4, '#8a5a3b');
    const swing = sway(t, w, 2, 3, 7, 5);
    const glow = g.createRadialGradient(-52 + swing, -116, 2, -52 + swing, -116, 36);
    glow.addColorStop(0, 'rgba(255,214,90,0.75)');
    glow.addColorStop(1, 'rgba(255,214,90,0)');
    g.fillStyle = glow;
    g.fillRect(-90, -154, 76, 76);
    shape(g, c, () => g.roundRect(-61 + swing, -127, 18, 22, 6));
  } else if (id === 'back_kite') {
    const lift = Math.sin(t * 1.3) * 5;
    g.strokeStyle = INK; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(-26, -40); g.quadraticCurveTo(-64, -80, -66, -140 + lift); g.stroke();
    shape(g, c, () => { g.moveTo(-66, -186 + lift); g.lineTo(-48, -158 + lift); g.lineTo(-66, -136 + lift); g.lineTo(-84, -158 + lift); });
    g.strokeStyle = '#fff'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-66, -182 + lift); g.lineTo(-66, -140 + lift); g.moveTo(-80, -158 + lift); g.lineTo(-52, -158 + lift); g.stroke();
  }
}

/* ── The whole critter ───────────────────────────────────────────────── */
function foot(g, x, y, rot, rx, ry, dark, sole) {
  blob(g, x, y, rx, ry, dark, rot);
  if (sole) blob(g, x + 2, y + 1, rx * 0.45, ry * 0.45, sole, rot, 0);
}

function puffs(g, k) {
  if (!(k > 0 && k < 1)) return;
  g.save();
  g.globalAlpha = (1 - k) * 0.95;
  for (const side of [-1, 1]) {
    for (const [far, high, r] of [[30, 3, 9], [42, 9, 6]]) {
      blob(g, side * (far + k * 18), -high - k * 7, r * (1 - k * 0.5), r * 0.75 * (1 - k * 0.5), '#fff', 0, 1.6);
    }
  }
  g.restore();
}

// o: x, y, s, species, fur, wear, facing, t, moving, emote, sit, snowed, seed,
// cold (out in the snow) and anim (a running state from anim.js; without one
// the critter is drawn as it stands at time t).
export function drawCritter(g, o) {
  const sp = SPECIES[o.species] ? o.species : 'fox';
  const fur = SPECIES[sp].fur[o.fur] || SPECIES[sp].fur[0];
  const wear = o.wear || {};
  const t = o.t + (o.seed || 0);
  const emote = o.sit ? 'sit' : o.emote || '';
  const a = o.anim || still({ ...o, emote }, o.t);
  const p = poseOf(a, o.t, o.seed || 0, !!o.cold);
  const w = a.w;
  const s = o.s || 1;
  const side = o.facing < 0 ? -1 : 1;

  g.save();
  g.translate(o.x, o.y);
  g.scale(s, s);
  const height = Math.max(0, -p.air);
  g.fillStyle = 'rgba(40,50,110,0.22)';
  g.beginPath();
  g.ellipse(0, 1, 34 * (1 - Math.min(0.4, height / 70)) + p.sit * 5, 10 * (1 - Math.min(0.4, height / 70)), 0, 0, TAU);
  g.fill();

  g.scale(side * p.spin, 1);
  g.translate(0, p.air);
  g.lineJoin = 'round';

  // Everything above the feet leans, squashes and bounces together.
  const upper = (draw) => {
    g.save();
    g.translate(0, -6 + p.dy + p.sit * 12);
    g.rotate(p.rot);
    g.scale(p.sx, p.sy);
    g.translate(0, 6);
    draw();
    g.restore();
  };
  const dark = shade(fur, sp === 'panda' ? -0.45 : -0.18);
  const feet = () => {
    const k = p.sit;
    const mixed = (stand, seat) => stand + (seat - stand) * k;
    const sole = k > 0.6 ? shade(SPECIES[sp].muzzle, -0.08) : '';
    foot(g, mixed(-13 + p.lfx, -22), mixed(-6 + p.lfy, -3 + p.lfy), p.lfr - k * 0.25, 13 + k * 2, 9 + k * 2, dark, sole);
    foot(g, mixed(14 + p.rfx, 25), mixed(-6 + p.rfy, -3 + p.rfy), p.rfr + k * 0.25, 13 + k * 2, 9 + k * 2, dark, sole);
  };

  upper(() => {
    if (wear.back && wear.back !== 'back_pack') backItem(g, wear.back, t, w);
    if (wear.body === 'body_cape') {
      const flow = sway(t, w, 2, 3, 9, 9) + w * 8;
      shape(g, shade(CLOTHES_BY.body_cape.c, -0.15), () => { g.moveTo(-18, -62); g.quadraticCurveTo(-48, -30, -42 - flow, -4 - w * 8); g.lineTo(34 - flow * 0.4, -6); g.quadraticCurveTo(40, -34, 20, -62); });
    }
    tail(g, sp, fur, p.tail);
    if (wear.back === 'back_pack') backItem(g, wear.back, t, w);
  });

  if (p.sit < 0.5) feet();

  upper(() => {
    // Body
    bodyPath(g);
    g.fillStyle = fur;
    g.fill();
    g.save();
    g.clip();
    blob(g, 6, -28, 20, 25, SPECIES[sp].muzzle, 0, 0);
    blob(g, -24, -40, 12, 34, 'rgba(30,20,60,0.12)', 0.1, 0);
    g.restore();
    bodyPath(g);
    g.strokeStyle = INK;
    g.lineWidth = 3.5;
    g.stroke();
    outfit(g, wear.body);
    if (p.sit >= 0.5) feet();

    // Arms
    const sleeve = wear.body && wear.body !== 'body_apron' && wear.body !== 'body_cape' && CLOTHES_BY[wear.body] ? CLOTHES_BY[wear.body].c : fur;
    const arm = (which) => {
      const left = which === 'l';
      const x = left ? p.lhx : p.rhx;
      const y = left ? p.lhy : p.rhy;
      limb(g, left ? -23 : 25, -48, x, y, 11, sleeve, left ? -6 : 6, 4);
      blob(g, x, y, 7, 7, dark);
      if (!left && p.ball) blob(g, x, y - 7, 9, 9, '#fff', 0, 2.5);
    };
    for (const which of ['l', 'r']) if (!p.front.includes(which)) arm(which);

    neckwear(g, wear.neck, t, w);

    // Head, tipping about the neck.
    g.save();
    g.translate(p.hx, p.hy);
    g.translate(0, -62);
    g.rotate(p.hr);
    g.translate(0, 62);
    ears(g, sp, fur, Math.max(0, Math.sin(t * 0.9) - 0.94) * 3, p.ear);
    blob(g, 0, -90, 37, 33, fur);
    face(g, sp, fur, {
      look: p.look,
      blink: p.eyes === 'shut' || (!p.eyes && (t % 3.7) < 0.13),
      happy: p.eyes === 'happy',
      squeeze: p.eyes === 'squeeze',
      mouth: p.mouth
    });
    g.save();
    g.translate(p.look, 0);
    eyewear(g, wear.face);
    g.restore();
    hat(g, wear.hat, t);
    g.restore();

    for (const which of p.front) arm(which);

    if (o.snowed) {
      for (let i = 0; i < 9; i++) blob(g, ((i * 37) % 56) - 26, -108 + ((i * 53) % 74), 7 - (i % 3), 6 - (i % 2), '#fff', 0, 1.5);
    }
  });

  if (p.breath > 0) {
    g.save();
    g.globalAlpha = (1 - p.breath) * 0.85;
    // Breath on the cold air: a soft cloud, so no outline.
    blob(g, 29 + p.breath * 16, -70 - p.breath * 7, 4 + p.breath * 7, 3 + p.breath * 5, '#fff', 0, 0);
    blob(g, 36 + p.breath * 22, -73 - p.breath * 11, 2 + p.breath * 5, 2 + p.breath * 4, '#fff', 0, 0);
    g.restore();
  }
  if (p.shake > 0 && p.shake < 1) {
    g.save();
    g.globalAlpha = 1 - p.shake;
    for (let i = 0; i < 8; i++) {
      const dir = (i / 8) * TAU + 0.4;
      const far = 40 + (i % 3) * 7 + p.shake * 34;
      blob(g, Math.cos(dir) * far, -72 + Math.sin(dir) * far * 0.8 + p.shake * p.shake * 40, 5.5, 5, '#fff', 0, 1.5);
    }
    g.restore();
  }
  if (p.dizzy) {
    for (let i = 0; i < 3; i++) {
      const dir = o.t * 6 + (i * TAU) / 3;
      star(g, Math.cos(dir) * 36, -140 + Math.sin(dir) * 10, 8, '#ffe066');
    }
  }
  g.restore();

  g.save();
  g.translate(o.x, o.y);
  g.scale(s, s);
  puffs(g, p.puff);
  if ((a.emote || emote) === 'love') {
    for (let i = 0; i < 3; i++) {
      const k = (o.t * 0.7 + i / 3) % 1;
      heart(g, -34 + i * 32 + Math.sin(k * 6) * 6, -130 - k * 46, 9 * (1 - k * 0.4), 1 - k);
    }
  }
  g.restore();
}

export function heart(g, x, y, r, alpha = 1, fill = '#ff5d7a') {
  g.save();
  g.globalAlpha = alpha;
  shape(g, fill, () => {
    g.moveTo(x, y + r);
    g.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.8, y - r * 1.3, x, y - r * 0.4);
    g.bezierCurveTo(x + r * 0.8, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r);
  }, 2);
  g.restore();
}

/* ── Pals ────────────────────────────────────────────────────────────── */
// a: a running state for a pal that trails along (see game.js): how far through
// its stride it is, how fast it is going (0..1) and whether it is joining in.
export function drawPal(g, id, x, y, s, facing, t, moving, a) {
  const w = a ? a.w : moving ? 1 : 0;
  const phase = a ? a.phase : (t * 2) % 1;
  const happy = !!(a && a.happy);
  const hop = happy ? Math.abs(Math.sin(t * 8)) : 0;
  const step = Math.sin(phase * TAU);
  g.save();
  g.translate(x, y);
  g.scale(s * (facing < 0 ? -1 : 1), s);
  g.fillStyle = 'rgba(40,50,110,0.2)';
  g.beginPath(); g.ellipse(0, 1, 20 * (1 - hop * 0.3), 6 * (1 - hop * 0.3), 0, 0, TAU); g.fill();
  g.translate(0, -hop * 18);
  if (id === 'hedgehog') {
    const bounce = -Math.abs(step) * 4 * w;
    for (const [fx, k] of [[-12, step], [10, -step]]) blob(g, fx + k * 6 * w, -3 - Math.max(0, k) * 5 * w, 6, 4, '#c9a488', 0, 2.5);
    g.translate(0, bounce);
    g.rotate(step * 0.09 * w);
    g.scale(1 + 0.025 * Math.sin(t * 2.4), 1 - 0.025 * Math.sin(t * 2.4));
    shape(g, '#7a5a45', () => {
      g.moveTo(-24, -4);
      for (let i = 0; i <= 8; i++) {
        const q = Math.PI + (i / 8) * Math.PI * 0.86;
        g.lineTo(Math.cos(q) * (i % 2 ? 29 : 23) - 2, Math.sin(q) * (i % 2 ? 32 : 24) - 6);
      }
      g.lineTo(12, -4);
    }, 3);
    // Now and then it stops to sniff about.
    const sniff = (1 - w) * (t % 4 < 1 ? Math.sin(t * 22) : 0);
    g.translate(0, sniff * 1.4);
    blob(g, 12, -13, 14, 11, '#f0d8bd', 0, 3);
    blob(g, 25 + sniff, -14 - sniff, 3.5, 3.5, INK, 0, 0);
    if (happy || t % 3.3 < 0.12) { g.strokeStyle = INK; g.lineWidth = 2.4; g.beginPath(); g.moveTo(11, -17); g.lineTo(17, -17); g.stroke(); }
    else blob(g, 14, -17, 2.6, 3, INK, 0, 0);
  } else if (id === 'mouse') {
    g.strokeStyle = '#d99aa6'; g.lineWidth = 3; g.lineCap = 'round';
    const whip = Math.sin(t * 3) * 4 * (1 - w) + Math.sin(phase * TAU * 2) * 9 * w;
    g.beginPath(); g.moveTo(-14, -8); g.quadraticCurveTo(-34, -2 - whip * 0.5, -32 - whip * 0.3, -24 + whip); g.stroke();
    const quick = Math.sin(phase * TAU * 2);
    for (const [fx, k] of [[-10, quick], [9, -quick]]) blob(g, fx + k * 7 * w, -3 - Math.max(0, k) * 4 * w, 5.5, 3.5, '#f6b8c0', 0, 2.2);
    g.translate(0, -Math.abs(quick) * 3 * w);
    // Sits up to look around when there is nothing to chase.
    const up = (1 - w) * Math.max(0, Math.min(1, Math.sin(t * 0.9) * 4 - 2.4));
    blob(g, -2, -13 - up * 4, 18 - up * 3, 13 + up * 4, '#eef1f8', -0.35 * up, 3);
    g.translate(up * -2, -up * 11);
    const twitch = Math.max(0, Math.sin(t * 1.7) - 0.9) * 30;
    blob(g, 6, -32 - twitch, 9, 9, '#eef1f8', 0, 3);
    blob(g, 6, -32 - twitch, 4.5, 4.5, '#f6b8c0', 0, 0);
    blob(g, 12, -20, 13, 11, '#eef1f8', 0, 3);
    if (happy) { g.strokeStyle = INK; g.lineWidth = 2.4; g.beginPath(); g.arc(16, -20, 3.5, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
    else blob(g, 16, -22, 2.4, 3, INK, 0, 0);
    blob(g, 25, -18 + Math.sin(t * 14) * 0.6, 3, 2.6, '#e5728c', 0, 0);
  } else {
    // A snail inches along: the front reaches out, then the shell catches up.
    const reach = step * w;
    const front = reach * 6;
    shape(g, '#f3c98b', () => { g.moveTo(-26 + front * 0.4, -2); g.quadraticCurveTo(10, 4, 22 + front, -4); g.quadraticCurveTo(30 + front, -30, 16 + front, -28); g.quadraticCurveTo(10 + front, -10, -26 + front * 0.4, -2); }, 3);
    g.save();
    g.translate(-6 - front * 0.3, -20 + reach * 1.5);
    g.rotate(reach * 0.1 + (happy ? Math.sin(t * 8) * 0.35 : 0));
    blob(g, 0, 0, 18 - reach * 1.2, 17 + reach * 1.2, '#e0705a', 0, 3);
    g.strokeStyle = INK; g.lineWidth = 2.4;
    g.beginPath(); g.arc(0, 0, 9, 0.4, Math.PI * 1.9); g.arc(0, 0, 3, Math.PI * 1.9, Math.PI * 3); g.stroke();
    g.restore();
    for (const [ex, k] of [[15, 0], [24, 1.9]]) {
      const lean = Math.sin(t * 1.8 + k) * 3 - reach * 2;
      g.strokeStyle = INK; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(ex + front, -26); g.quadraticCurveTo(ex + front, -33, ex + front + lean, -38); g.stroke();
      blob(g, ex + front + lean, -39, 3.4, 3.4, INK, 0, 0);
    }
    shape(g, '#3fa9d6', () => g.roundRect(10 + front, -19, 18, 6, 3), 2);
  }
  g.restore();
}
