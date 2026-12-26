// The workshop: renderer, camera you can orbit, bench, lights and tapping.

import {
  ACESFilmicToneMapping, AmbientLight, CanvasTexture, Color, CylinderGeometry, DirectionalLight, Group,
  HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, PointLight, Raycaster, RepeatWrapping, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { box, cyl, mat, metal, plastic, ring, round, canvasTexture } from './materials.js';
import { buildRig, disposeRig, ghostMat, markMat } from './rig.js';
import { rainbow } from './parts.js';
import { part } from '../sim/catalog.js';

const VIEWS = { side: [-0.08, 0.2], front: [0.95, 0.22], back: [-1.3, 0.18], top: [-0.15, 1.0] };

export function createStage(canvas, opts = {}) {
  const low = opts.quality === 'low';
  const renderer = new WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
  renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const scene = new Scene();
  scene.background = new Color('#1b2433');
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;

  const camera = new PerspectiveCamera(34, 1, 0.1, 90);
  const hemi = new HemisphereLight('#e8f1ff', '#4a3a2c', 0.9);
  const sun = new DirectionalLight('#fff1dc', 1.9);
  sun.position.set(-4, 10, 8);
  sun.castShadow = !low;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 8, bottom: -4, near: 1, far: 30 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  const fillLight = new DirectionalLight('#9fc4ff', 0.6);
  fillLight.position.set(6, 3, 6);
  const rgbLight = new PointLight('#31d7ff', 0, 7, 1.6);
  const lamp = new PointLight('#ffc983', 14, 14, 1.8);
  lamp.position.set(4.6, 5.4, 0.6);
  // A work light just outside the open side, so dark cases are still readable.
  const workLight = new PointLight('#eef4ff', 0, 9, 1.4);
  scene.add(hemi, sun, fillLight, rgbLight, lamp, workLight, new AmbientLight('#ffffff', 0.18));

  const room = buildRoom(low);
  scene.add(room.group);

  /* camera: orbit around a target with easing */
  const view = { az: VIEWS.side[0], el: VIEWS.side[1], dist: 10, target: new Vector3(0, 2.4, 0) };
  const goal = { az: view.az, el: view.el, dist: 10, target: view.target.clone() };
  // The canvas covers the window; `free` is the part not under the top bar or the side
  // column, and the bench is framed in the middle of that.
  let size = { w: 1, h: 1 };
  let free = { w: 1, h: 1 };
  let rig = null;
  let lastPc = null;
  let caseKey = '';
  const anims = [];
  let dirty = true;
  let idle = false;

  function fitDistance() {
    const c = lastPc ? part(lastPc.caseId) : { w: 4.7, h: 4.9, d: 2.2 };
    const t = Math.tan(MathUtils.degToRad(camera.fov / 2));
    return Math.max((c.h * 1.1 * size.h) / (2 * t * free.h), (c.w * 1.16 * size.h) / (2 * t * free.w)) + c.d / 2;
  }
  function home() {
    const c = lastPc ? part(lastPc.caseId) : { h: 4.9, d: 2.2 };
    // Aim a little towards the near side, so the angled case sits in the middle.
    goal.target.set(0, c.h / 2 - 0.05, c.d * 0.3 * Math.max(0, Math.cos(goal.az)));
    goal.dist = fitDistance();
  }
  function setView(name) {
    [goal.az, goal.el] = VIEWS[name] || VIEWS.side;
    home();
  }
  function focus(point, dist) {
    goal.target.copy(point);
    goal.dist = dist * (size.h / free.h);
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const open = canvas.parentElement.getBoundingClientRect();
    if (!r.width || !r.height || !open.width || !open.height) return;
    size = { w: r.width, h: r.height };
    free = { w: open.width, h: open.height };
    renderer.setSize(r.width, r.height, false);
    // Shift the picture so the camera's centre lands in the middle of the free part.
    camera.setViewOffset(r.width, r.height,
      r.width / 2 - (open.left - r.left + open.width / 2),
      r.height / 2 - (open.top - r.top + open.height / 2),
      r.width, r.height);
    home();
    dirty = true;
  }

  function placeCamera() {
    const c = Math.cos(view.el);
    camera.position.set(view.target.x + view.dist * Math.sin(view.az) * c, view.target.y + view.dist * Math.sin(view.el), view.target.z + view.dist * Math.cos(view.az) * c);
    camera.lookAt(view.target);
  }

  /** Rebuild the computer on the bench. anim = { slot, type: 'in' } slides a part home. */
  function show(pc, state = {}) {
    const old = rig;
    lastPc = pc;
    let leaving = null;
    if (old && state.anim?.type === 'out' && old.groups[state.anim.slot]) leaving = old.groups[state.anim.slot];
    if (old) scene.remove(old.root);
    rig = null;
    if (pc) {
      rig = buildRig(pc, state);
      scene.add(rig.root);
      if (state.anim?.type === 'in') {
        const g = rig.groups[state.anim.slot];
        if (g) anims.push({ obj: g, t: 0, from: new Vector3(0, 0.15, 1.7), to: new Vector3() });
      }
      if (leaving) {
        scene.add(leaving);
        anims.push({ obj: leaving, t: 0, from: new Vector3(), to: new Vector3(0, 0.4, 2.2), done: () => scene.remove(leaving) });
      }
      rgbLight.position.set(0.4, rig.L.h * 0.62, 0.6);
      rgbLight.color.set(pc.rgb === 'rainbow' ? '#ff66cc' : pc.rgb);
      rgbLight.intensity = rig.lit ? 5 : 0;
    } else rgbLight.intensity = 0;
    if (rig) workLight.position.set(0.2, rig.L.h * 0.72, rig.L.d / 2 + 1.3);
    workLight.intensity = rig && pc.panel === 'open' ? 7 : 0;
    if (old) disposeRig(old);
    room.fit(pc ? part(pc.caseId) : null);
    const key = pc ? pc.caseId : '';
    if (key !== caseKey) { caseKey = key; home(); }
    dirty = true;
  }

  /* pointer: drag to orbit, pinch or wheel to zoom, tap to pick */
  const pointers = new Map();
  let moved = 0;
  let downAt = 0;
  let pinch = 0;
  const ray = new Raycaster();
  const ndc = new Vector2();

  function pick(x, y) {
    if (!rig) return null;
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(rig.hits, false);
    hits.sort((a, b) => a.object.userData.priority - b.object.userData.priority || a.distance - b.distance);
    const boxed = hits[0]?.object.userData || null;
    // Screws, cables, the power button and ghosts keep their generous targets.
    if (boxed && boxed.priority <= 2) return boxed;
    if (rig.hits.some((h) => h.userData.kind === 'panel')) return boxed;
    // Otherwise the part you can actually see under the finger wins: a big
    // cooler's box must not swallow the memory sticks beside it.
    const parts = Object.entries(rig.groups).filter(([slot]) => slot !== 'board');
    let seen = ray.intersectObjects(parts.map(([, group]) => group), true)[0]?.object;
    while (seen) {
      const found = parts.find(([, group]) => group === seen);
      if (found) return { kind: 'slot', slot: found[0] === 'paste' ? 'cpu' : found[0] };
      seen = seen.parent;
    }
    return boxed;
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) { moved = 0; downAt = performance.now(); opts.onDragStart?.(e); }
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); moved = 99; }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 1) {
      if (opts.isSweeping?.()) { opts.onSweep?.(e.clientX, e.clientY); return; }
      goal.az = MathUtils.clamp(goal.az - dx * 0.0065, -1.4, 1.1);
      goal.el = MathUtils.clamp(goal.el + dy * 0.005, -0.08, 1.15);
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const now = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) goal.dist = MathUtils.clamp(goal.dist * (pinch / now), 2.6, 26);
      pinch = now;
    }
  });
  const lift = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (e.type === 'pointerup' && !pointers.size && moved < 9 && performance.now() - downAt < 600) {
      if (opts.isSweeping?.()) opts.onSweep?.(e.clientX, e.clientY);
      else opts.onTap?.(pick(e.clientX, e.clientY));
    }
    pinch = 0;
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    goal.dist = MathUtils.clamp(goal.dist * (1 + Math.sign(e.deltaY) * 0.1), 2.6, 26);
  }, { passive: false });

  /** Blow away the dust near a point on screen; returns the particles removed. */
  function sweep(x, y) {
    if (!rig?.dust) return null;
    const r = canvas.getBoundingClientRect();
    const attr = rig.dust.geometry.attributes.position;
    const v = new Vector3();
    const removed = [];
    let alive = 0;
    const reach = Math.max(46, r.height * 0.11);
    for (let i = 0; i < attr.count; i++) {
      if (attr.getY(i) < -50) continue;
      alive++;
      v.fromBufferAttribute(attr, i).project(camera);
      const sx = r.left + ((v.x + 1) / 2) * r.width;
      const sy = r.top + ((1 - v.y) / 2) * r.height;
      if (Math.hypot(sx - x, sy - y) < reach) { attr.setY(i, -99); removed.push(i); }
    }
    attr.needsUpdate = true;
    dirty = true;
    return { removed, total: attr.count, left: alive - removed.length };
  }

  /** Where a slot sits, in page coordinates (used by tests and tooltips). */
  function screenOf(point) {
    const r = canvas.getBoundingClientRect();
    const v = point.clone().project(camera);
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  let last = performance.now();
  let t = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    if (idle && !opts.reducedMotion?.()) goal.az = -0.34 + Math.sin(t * 0.22) * 0.42;
    const k = opts.reducedMotion?.() ? 1 : 1 - Math.exp(-dt * 11);
    const before = view.az + view.el * 3 + view.dist * 7 + view.target.y;
    view.az += (goal.az - view.az) * k;
    view.el += (goal.el - view.el) * k;
    view.dist += (goal.dist - view.dist) * k;
    view.target.lerp(goal.target, k);
    if (Math.abs(before - (view.az + view.el * 3 + view.dist * 7 + view.target.y)) > 0.0005) dirty = true;
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i];
      a.t = Math.min(1, a.t + dt / (opts.reducedMotion?.() ? 0.01 : 0.34));
      a.obj.position.lerpVectors(a.from, a.to, 1 - (1 - a.t) ** 3);
      if (a.t >= 1) { a.done?.(); anims.splice(i, 1); }
      dirty = true;
    }
    if (rig) {
      for (const r of rig.rotors) { r.mesh.rotation[r.axis] += r.speed * dt * (opts.reducedMotion?.() ? 0.12 : 1); dirty = true; }
      if (rig.markers.length || rig.hits.some((h) => h.userData.kind === 'ghost')) {
        const pulse = opts.reducedMotion?.() ? 1 : 0.5 + 0.5 * Math.sin(t * 5);
        markMat.opacity = 0.5 + 0.5 * pulse;
        ghostMat.opacity = 0.16 + 0.24 * pulse;
        dirty = true;
      }
      if (rig.lit) {
        rainbow.forEach((m, i) => m.emissive.setHSL((t * 0.12 + i / 6) % 1, 0.9, 0.55));
        if (lastPc?.rgb === 'rainbow') { rgbLight.color.setHSL((t * 0.12) % 1, 0.9, 0.6); dirty = true; }
      }
    }
    if (dirty) {
      placeCamera();
      renderer.render(scene, camera);
      dirty = false;
    }
  }
  renderer.setAnimationLoop(frame);

  function setNight(night) {
    scene.background.set(night ? '#0e1420' : '#1b2433');
    hemi.intensity = night ? 0.35 : 0.9;
    sun.intensity = night ? 0.7 : 1.9;
    fillLight.intensity = night ? 0.25 : 0.6;
    scene.environmentIntensity = night ? 0.2 : 0.45;
    lamp.intensity = night ? 24 : 14;
    room.night(night);
    dirty = true;
  }

  return {
    show, resize, setView, focus, sweep, setNight, pick,
    home: () => { home(); },
    zoom: (f) => { goal.dist = MathUtils.clamp(goal.dist * f, 2.6, 26); },
    redraw: () => { dirty = true; },
    monitor: (lines, bg, fg) => { room.draw(lines, bg, fg); dirty = true; },
    screenOf,
    setIdle: (on) => { idle = on; },
    get rig() { return rig; }
  };
}

/* ── the room around the bench ────────────────────────────────────────── */
function buildRoom(low) {
  const group = new Group();
  const matTex = canvasTexture('bench-mat', 512, 512, (g, w, h) => {
    g.fillStyle = '#2d5570';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.13)';
    for (let i = 0; i <= 8; i++) {
      g.lineWidth = i % 4 ? 1 : 2.5;
      g.beginPath(); g.moveTo((i * w) / 8, 0); g.lineTo((i * w) / 8, h); g.stroke();
      g.beginPath(); g.moveTo(0, (i * h) / 8); g.lineTo(w, (i * h) / 8); g.stroke();
    }
  });
  matTex.wrapS = matTex.wrapT = RepeatWrapping;
  matTex.repeat.set(2.4, 1.2);
  const top = new Mesh(new PlaneGeometry(17, 8), new MeshStandardMaterial({ map: matTex, roughness: 0.95 }));
  top.rotation.x = -Math.PI / 2;
  top.position.set(0, -0.16, 0.4);
  top.receiveShadow = !low;
  group.add(top);
  group.add(box(17.8, 0.34, 0.45, mat('#a9713f', { rough: 0.7 }), 0, -0.3, 4.6));
  group.add(box(17.8, 0.3, 8.8, mat('#8a5a31', { rough: 0.8 }), 0, -0.35, 0.2));

  const pegs = canvasTexture('pegboard', 256, 256, (g, w, h) => {
    g.fillStyle = '#c79a63';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(60,38,18,0.6)';
    for (let x = 16; x < w; x += 32) for (let y = 16; y < h; y += 32) { g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill(); }
  });
  pegs.wrapS = pegs.wrapT = RepeatWrapping;
  pegs.repeat.set(8, 4);
  const wall = new Mesh(new PlaneGeometry(26, 14), new MeshStandardMaterial({ color: '#2b3a52', roughness: 1 }));
  wall.position.set(0, 5, -4);
  const board = new Mesh(new PlaneGeometry(11, 4.4), new MeshStandardMaterial({ map: pegs, roughness: 0.9 }));
  board.position.set(-0.5, 4.2, -3.95);
  group.add(wall, board);
  // tools hanging on the pegboard
  const tools = new Group();
  const driver = (x, y, color) => { tools.add(cyl(0.16, 0.8, plastic(color), x, y, -3.75), cyl(0.05, 0.9, metal(), x, y - 0.8, -3.75)); };
  driver(-5.0, 5.3, '#e2623a'); driver(-4.45, 5.3, '#e8b23c'); driver(-3.9, 5.3, '#3a8fd6');
  tools.add(ring(0.45, 0.07, mat('#20242c'), 3.6, 5.2, -3.8), ring(0.32, 0.07, mat('#c94545'), 4.4, 4.6, -3.8));
  tools.add(box(1.6, 0.14, 0.2, metal(), -3.4, 3.2, -3.8), box(0.12, 1.3, 0.14, metal(), 3.2, 3.3, -3.82), box(0.12, 1.3, 0.14, metal(), 3.45, 3.3, -3.82));
  // shelf with cartons
  tools.add(box(5.2, 0.12, 0.9, mat('#8a5a31'), 3.4, 6.7, -3.55));
  [['#c99b66', 1.2, 0.9, 1.7], ['#b9875a', 0.8, 1.2, 2.9], ['#d2aa77', 1.4, 0.65, 4.3], ['#8fa3c0', 0.6, 0.9, 5.45]].forEach(([c, w, h, x]) => {
    tools.add(box(w, h, 0.75, mat(c, { rough: 0.9 }), x, 6.76 + h / 2, -3.55), box(w * 0.55, 0.14, 0.02, mat('#ece6d6'), x, 6.76 + h / 2, -3.16));
  });
  group.add(tools);

  /* bits on the bench */
  const bits = new Group();
  const tray = new Group();
  tray.add(round(1.5, 0.12, 1.0, mat('#1d232e'), 0, 0, 0));
  for (let i = 0; i < 9; i++) tray.add(cyl(0.05, 0.07, metal(), -0.45 + (i % 3) * 0.45 + (i % 2) * 0.05, 0.09, -0.25 + Math.floor(i / 3) * 0.25));
  const tube = new Group();
  tube.add(cyl(0.11, 0.85, metal('#d5d9e0'), 0, 0, 0, 'x'), cyl(0.05, 0.25, plastic('#e2623a'), 0.52, 0, 0, 'x'));
  const lampArm = new Group();
  lampArm.add(cyl(0.55, 0.14, plastic('#e2623a'), 0, 0, 0), cyl(0.07, 3.3, metal(), 0.25, 1.6, 0).rotateZ(-0.16), cyl(0.07, 2.2, metal(), -0.3, 3.95, 0.1).rotateZ(0.75));
  const shade = new Mesh(new CylinderGeometry(0.25, 0.62, 0.7, 20, 1, true), new MeshStandardMaterial({ color: '#e2623a', side: 2, roughness: 0.5 }));
  shade.position.set(-1.2, 4.55, 0.3);
  shade.rotation.z = -0.55;
  const bulb = cyl(0.2, 0.2, mat('#fff2d0', { glow: '#ffd99a', power: 1.6 }), -1.33, 4.32, 0.3);
  lampArm.add(shade, bulb);
  bits.add(tray, tube, lampArm);
  group.add(bits);

  /* the shop monitor, mirroring what the PC on the bench says */
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 320; screenCanvas.height = 200;
  const screenTex = new CanvasTexture(screenCanvas);
  screenTex.colorSpace = SRGBColorSpace;
  const monitor = new Group();
  monitor.add(round(2.9, 1.9, 0.14, plastic('#14181f'), 0, 1.55, 0), box(0.18, 0.7, 0.14, metal(), 0, 0.35, -0.08), round(1.2, 0.08, 0.7, metal(), 0, -0.1, 0));
  const screen = new Mesh(new PlaneGeometry(2.7, 1.7), new MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  screen.position.set(0, 1.55, 0.08);
  monitor.add(screen);
  const keyboard = new Group();
  keyboard.add(round(2.2, 0.1, 0.75, plastic('#1d222c'), 0, -0.1, 1.4));
  for (let r = 0; r < 4; r++) for (let c = 0; c < 12; c++) keyboard.add(box(0.14, 0.05, 0.13, plastic('#3b4352'), -0.93 + c * 0.17, -0.03, 1.16 + r * 0.16));
  monitor.add(keyboard);
  group.add(monitor);

  function draw(lines, bg = '#0b1220', fg = '#7fe3a7') {
    const g = screenCanvas.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 320, 200);
    g.fillStyle = fg;
    g.textAlign = 'center';
    lines.forEach((l, i) => {
      g.font = `700 ${i ? 20 : 34}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      g.fillText(l, 160, 100 + (i - (lines.length - 1) / 2) * 34);
    });
    screenTex.needsUpdate = true;
  }
  draw(['BYTE BENCH', 'Harbour Street']);

  function fit(c) {
    const half = c ? c.w / 2 : 2.4;
    monitor.position.set(half + 2.25, 0, -1.2);
    monitor.rotation.y = -0.45;
    tray.position.set(-half - 1.3, -0.08, 1.2);
    tube.position.set(-half - 1.0, -0.04, 2.3);
    tube.rotation.y = 0.5;
    lampArm.position.set(half + 4.6, -0.08, -1.6);
  }
  fit(null);
  return { group, fit, draw, night: (n) => { wall.material.color.set(n ? '#161e2e' : '#2b3a52'); } };
}
