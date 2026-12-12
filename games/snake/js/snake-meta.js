// Snake's Locker: missions, perks and skins. The shared machinery is in arcade-meta.js.
import { createMeta } from "./arcade-meta.js";

// Looks for the snake. c0 is the head end and c1 the tail end of the body gradient.
export const SKINS = {
  meadow:  { c0: "hsl(130,68%,42%)", c1: "hsl(105,50%,26%)" },
  lava:    { c0: "#ff8a50", c1: "#b71c1c" },
  ocean:   { c0: "#4dd0e1", c1: "#01579b" },
  candy:   { c0: "#f8a5c8", c1: "#e91e8c", stripe: "rgba(255,255,255,0.85)" },
  neon:    { c0: "#00f5ff", c1: "#c026d3", glow: "#00f5ff" },
  gold:    { c0: "#ffe57f", c1: "#f57f17", glow: "#ffd54f" },
  rainbow: { c0: "#ff5252", c1: "#7c4dff", rainbow: true },
};

// What drifts off the tail. vy is the starting vertical push and g the pull on it (in cells).
export const TRAILS = {
  none:   null,
  sparkle: { colors: ["#fff59d", "#ffffff", "#ffd740"], vy: -0.02, g: 0.0, size: 0.9, decay: 0.035 },
  ember:   { colors: ["#ff6f00", "#ffb300", "#ff3d00"], vy: -0.06, g: -0.004, size: 1.0, decay: 0.03 },
  bubble:  { colors: ["#b3e5fc", "#81d4fa", "#e1f5fe"], vy: -0.05, g: -0.003, size: 1.25, decay: 0.026 },
  petal:   { colors: ["#f8bbd0", "#f48fb1", "#fce4ec"], vy: 0.0,  g: 0.004, size: 1.0, decay: 0.028 },
};

export const hooks = { sfx: null, onOpen: null, onClose: null, onChange: null };

function drawSnakePreview(ctx, w, h, skin, trail) {
  ctx.clearRect(0, 0, w, h);
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, "#0f3d17");
  g.addColorStop(1, "#1b5e20");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const y = h / 2;
  const pts = [14, 26, 38, 50, 60];
  if (trail) {
    for (let i = 0; i < 7; i++) {
      ctx.globalAlpha = 0.35 + (i % 3) * 0.2;
      ctx.fillStyle = trail.colors[i % trail.colors.length];
      ctx.beginPath();
      ctx.arc(4 + i * 3.6, y + Math.sin(i * 1.7) * 8 + (trail.vy < 0 ? -3 : 3), 1.5 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  const grad = ctx.createLinearGradient(pts[pts.length - 1], y, pts[0], y);
  if (skin.rainbow) {
    ["#ff5252", "#ffb300", "#ffee58", "#66bb6a", "#29b6f6", "#7c4dff"].forEach((c, i) => grad.addColorStop(i / 5, c));
  } else {
    grad.addColorStop(0, skin.c0);
    grad.addColorStop(1, skin.c1);
  }
  ctx.save();
  if (skin.glow) { ctx.shadowColor = skin.glow; ctx.shadowBlur = 8; }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 15;
  ctx.strokeStyle = grad;
  ctx.beginPath();
  ctx.moveTo(pts[0], y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i], y + (i % 2 ? -2 : 2));
  ctx.stroke();
  ctx.restore();
  if (skin.stripe) {
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.lineCap = "butt";
    ctx.lineWidth = 15;
    ctx.strokeStyle = skin.stripe;
    ctx.beginPath();
    ctx.moveTo(pts[0], y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i], y + (i % 2 ? -2 : 2));
    ctx.stroke();
    ctx.restore();
  }
  // Head with eyes, looking right.
  const hx = pts[pts.length - 1];
  const hy = y + 2;
  ctx.fillStyle = "#f0f0f0";
  ctx.beginPath(); ctx.arc(hx - 1, hy - 4, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx - 1, hy + 4, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#111";
  ctx.beginPath(); ctx.arc(hx, hy - 4, 1.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx, hy + 4, 1.3, 0, Math.PI * 2); ctx.fill();
}

export const meta = createMeta({
  key: "snake:meta",
  title: "Snake Locker",
  coinName: "coins",
  tiers: 5,
  ranks: [[0, "HATCHLING"], [3, "SLITHERER"], [8, "HUNTER"], [15, "VIPER"], [25, "COBRA"], [40, "SERPENT KING"]],
  reward: (tier, target) => 40 + 30 * tier + (target > 100 ? 15 : 0),
  perksLabel: "Perks",
  missions: [
    { id: "apples",  stat: "apples", scope: "run", text: (n) => "EAT " + n + " APPLES IN ONE RUN", targets: [10, 20, 30, 45, 60] },
    { id: "score",   stat: "score", scope: "run", set: true, text: (n) => "SCORE " + n + " IN ONE RUN", targets: [100, 250, 450, 700, 1000] },
    { id: "length",  stat: "length", scope: "run", set: true, text: (n) => "GROW TO LENGTH " + n, targets: [8, 14, 20, 28, 36] },
    { id: "survive", stat: "secs", scope: "run", set: true, text: (n) => "SURVIVE " + n + " SECONDS", targets: [30, 60, 100, 150, 210] },
    { id: "eaten",   stat: "apples", scope: "total", text: (n) => "EAT " + n + " APPLES", targets: [25, 60, 120, 200, 320] },
    { id: "power",   stat: "powerups", scope: "total", text: (n) => "GRAB " + n + " POWER-UPS", targets: [1, 2, 3, 5, 7] },
    { id: "combo",   stat: "comboEats", scope: "total", text: (n) => "EAT " + n + " APPLES IN A COMBO", targets: [10, 25, 50, 80, 120] },
    { id: "wrap",    stat: "wraps", scope: "total", text: (n) => "WRAP THROUGH A WALL " + n + " TIMES", targets: [2, 5, 10, 15, 25] },
    { id: "close",   stat: "closeCalls", scope: "total", text: (n) => "SLIP PAST " + n + " BOMBS", targets: [3, 8, 15, 25, 40] },
  ],
  perks: [
    { id: "shield", name: "BOMB SHIELD", desc: "The first bomb you hit each run just pops", price: 300 },
    { id: "clover", name: "LUCKY CLOVER", desc: "Power-ups appear every 10 apples, not 15", price: 350 },
    { id: "coach",  name: "COMBO COACH", desc: "Combo window lasts 8 seconds, not 5", price: 250 },
    { id: "stretch", name: "POWER STRETCH", desc: "Slow-Mo and Ghost last 60% longer", price: 300 },
    { id: "sack",   name: "COIN SACK", desc: "Earn 50% more coins every run", price: 450 },
  ],
  cosmetics: [
    {
      kind: "skin", label: "Snake skins",
      items: [
        { id: "meadow", name: "MEADOW", desc: "The classic green", price: 0 },
        { id: "lava", name: "LAVA", desc: "Hot and a bit grumpy", price: 150 },
        { id: "ocean", name: "OCEAN", desc: "Cool deep-sea blues", price: 150 },
        { id: "candy", name: "CANDY", desc: "Pink with sugar stripes", price: 250 },
        { id: "neon", name: "NEON", desc: "Glows in the dark", price: 300 },
        { id: "gold", name: "GOLD", desc: "Shiny and a little smug", price: 450 },
        { id: "rainbow", name: "RAINBOW", desc: "Every colour at once", price: 600 },
      ],
    },
    {
      kind: "trail", label: "Tail trails",
      items: [
        { id: "none", name: "NO TRAIL", desc: "Clean and simple", price: 0 },
        { id: "sparkle", name: "SPARKLES", desc: "Glitter in your wake", price: 120 },
        { id: "ember", name: "EMBERS", desc: "Little flames rise up", price: 150 },
        { id: "bubble", name: "BUBBLES", desc: "Blow bubbles as you go", price: 150 },
        { id: "petal", name: "PETALS", desc: "Pink petals drift down", price: 200 },
      ],
    },
  ],
  preview: (ctx, w, h, item, kind) => {
    if (kind === "skin") drawSnakePreview(ctx, w, h, SKINS[item.id] || SKINS.meadow, null);
    else drawSnakePreview(ctx, w, h, SKINS.meadow, TRAILS[item.id]);
  },
  sfx: (name) => { if (hooks.sfx) hooks.sfx(name); },
  onOpen: () => { if (hooks.onOpen) hooks.onOpen(); },
  onClose: () => { if (hooks.onClose) hooks.onClose(); },
  onChange: () => { if (hooks.onChange) hooks.onChange(); },
});
