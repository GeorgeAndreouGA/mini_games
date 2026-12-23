// How the snake is drawn: a smooth slithering body with a tapering tail, and a
// head with its own eyes, mouth and tongue. Pure drawing; the rules stay in game.js.

const STEPS = 5;                 // samples per grid cell

/**
 * Turn the segment centres (head first) into a smooth line. Each sample carries
 * `d`, its distance from the head, and `gap` where the line must lift (wrapping
 * round the board). `amp` is how far the body swings from side to side.
 */
export function samplePath(pts, cell, now, amp) {
  const out = [];
  let d = 0;
  const push = (x, y, gap) => {
    const last = out[out.length - 1];
    if (last && !gap) d += Math.hypot(x - last.x, y - last.y);
    out.push({ x, y, d, gap });
  };
  const far = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > cell * 1.6;
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  push(pts[0].x, pts[0].y, true);
  let from = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (far(pts[i - 1], p)) { push(p.x, p.y, true); from = p; continue; }
    const next = pts[i + 1];
    // curve round each corner, ending half way to the next segment
    const to = next && !far(p, next) ? mid(p, next) : p;
    for (let s = 1; s <= STEPS; s++) {
      const u = s / STEPS, a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
      push(a * from.x + b * p.x + c * to.x, a * from.y + b * p.y + c * to.y, false);
    }
    from = to;
  }

  if (!amp) return out;
  return out.map((p, i) => {
    const prev = out[i - 1] && !p.gap ? out[i - 1] : p;
    const next = out[i + 1] && !out[i + 1].gap ? out[i + 1] : p;
    const tx = next.x - prev.x, ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    const cells = p.d / cell;
    const ramp = Math.max(0, Math.min(1, (cells - 0.3) / 1.6));
    const swing = Math.sin(cells * 1.9 - now * 0.011) * amp * ramp;
    return { x: p.x - (ty / len) * swing, y: p.y + (tx / len) * swing, d: p.d, gap: p.gap };
  });
}

/** Index where the tail starts to narrow. */
function tailIndex(path, cell) {
  const end = path[path.length - 1].d;
  const start = Math.max(end * 0.45, end - cell * 3.2);
  let i = path.length - 1;
  while (i > 1 && path[i - 1].d >= start) i--;
  return i;
}

/** Stroke the whole body at `width`, thinning out along the tail. */
export function strokeBody(ctx, path, cell, width, shadow) {
  const k = tailIndex(path, cell);
  const d0 = path[k].d, d1 = path[path.length - 1].d;
  const thin = (d) => width * (1 - 0.52 * Math.max(0, Math.min(1, (d - d0) / (d1 - d0 || 1))));
  const dashed = ctx.getLineDash().length > 0;

  ctx.save();
  ctx.shadowColor = "transparent";
  for (let i = path.length - 2; i >= k; i--) {
    const a = path[i], b = path[i + 1];
    if (b.gap) continue;
    ctx.lineWidth = thin((a.d + b.d) / 2);
    if (dashed) ctx.lineDashOffset = a.d;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.restore();

  if (shadow) shadow();
  ctx.lineWidth = width;
  trace(ctx, path, k);
  ctx.stroke();
}

/**
 * One even stroke, for see-through layers where overlapping pieces would show.
 * With `bodyOnly` it stops where the tail begins.
 */
export function strokeSoft(ctx, path, cell, width, bodyOnly) {
  ctx.lineWidth = width;
  trace(ctx, path, bodyOnly ? tailIndex(path, cell) : path.length - 1);
  ctx.stroke();
}

function trace(ctx, path, last) {
  ctx.beginPath();
  ctx.moveTo(path[0].x, path[0].y);
  for (let i = 1; i <= last; i++) {
    if (path[i].gap) ctx.moveTo(path[i].x, path[i].y);
    else ctx.lineTo(path[i].x, path[i].y);
  }
}

/** A swallowed apple on its way down: `at` is its distance from the head. */
export function drawBulge(ctx, path, at, cell, fill) {
  const end = path[path.length - 1].d;
  if (at >= end) return;
  let i = 0;
  while (i < path.length - 1 && path[i].d < at) i++;
  const room = Math.min(1, (end - at) / (cell * 2.5));
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(path[i].x, path[i].y, cell * (0.42 + 0.18 * room), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.beginPath();
  ctx.arc(path[i].x - cell * 0.12, path[i].y - cell * 0.14, cell * 0.13 * room, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * The head, facing `angle`. `open` is how wide the mouth is (0..1), `tongue` how
 * far it flicks (0..1), `look` the direction the pupils turn (head's own frame,
 * +x forward) and `mood` one of "calm", "scared" or "dizzy".
 */
export function drawHead(ctx, x, y, angle, cell, fill, { open, tongue, look, mood, blink, flash }) {
  const c = cell;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  if (tongue > 0 && open <= 0.05) {
    const base = c * 0.58, tip = base + c * 0.4 * tongue;
    const wig = Math.sin(tongue * 9) * c * 0.04;
    ctx.strokeStyle = "#e53935";
    ctx.lineWidth = Math.max(1, c * 0.085);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(base, 0); ctx.lineTo(tip, wig);
    ctx.lineTo(tip + c * 0.12, wig - c * 0.13);
    ctx.moveTo(tip, wig); ctx.lineTo(tip + c * 0.12, wig + c * 0.13);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.ellipse(c * 0.08, 0, c * 0.56, c * 0.49, 0, 0, Math.PI * 2);
  ctx.restore();             // the path keeps its place; the body's gradient must not rotate
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.28)";
  ctx.lineWidth = Math.max(1, c * 0.05);
  ctx.stroke();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  if (open > 0.05) {
    ctx.fillStyle = "#5f0f14";
    ctx.beginPath();
    ctx.moveTo(c * 0.16, 0);
    ctx.lineTo(c * 0.64, -c * 0.36 * open);
    ctx.quadraticCurveTo(c * 0.76, 0, c * 0.64, c * 0.36 * open);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ef6a6a";
    ctx.beginPath();
    ctx.ellipse(c * 0.5, 0, c * 0.1 * open, c * 0.09 * open, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.arc(c * 0.5, side * c * 0.11, c * 0.035, 0, Math.PI * 2); ctx.fill();
    }
  }

  const eyeR = c * (mood === "scared" ? 0.2 : 0.175);
  for (const side of [-1, 1]) {
    const ex = c * 0.1, ey = side * c * 0.25;
    if (mood === "dizzy") {
      ctx.fillStyle = "#f4f4f4";
      ctx.beginPath(); ctx.arc(ex, ey, eyeR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#111";
      ctx.lineWidth = Math.max(1, c * 0.06);
      ctx.lineCap = "round";
      const k = eyeR * 0.6;
      ctx.beginPath();
      ctx.moveTo(ex - k, ey - k); ctx.lineTo(ex + k, ey + k);
      ctx.moveTo(ex + k, ey - k); ctx.lineTo(ex - k, ey + k);
      ctx.stroke();
      continue;
    }
    if (blink) {
      ctx.strokeStyle = "#111";
      ctx.lineWidth = Math.max(1, c * 0.07);
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(ex, ey - eyeR * 0.85); ctx.lineTo(ex, ey + eyeR * 0.85); ctx.stroke();
      continue;
    }
    ctx.fillStyle = "#f7f7f7";
    ctx.beginPath(); ctx.arc(ex, ey, eyeR, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.lineWidth = Math.max(0.8, c * 0.035);
    ctx.stroke();
    const pr = c * (mood === "scared" ? 0.06 : 0.095);
    const reach = eyeR - pr;
    ctx.fillStyle = flash ? "#444" : "#111";
    ctx.beginPath(); ctx.arc(ex + look.x * reach, ey + look.y * reach, pr, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(ex + look.x * reach - pr * 0.3, ey + look.y * reach - pr * 0.35, pr * 0.32, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
