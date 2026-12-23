// Keyboard, gamepad and touch, all turned into the same button bits.
import { B } from './sim/consts.js';

const KEYS = {
  // One player: either hand layout works.
  solo: {
    L: ['KeyA', 'ArrowLeft'], R: ['KeyD', 'ArrowRight'], U: ['KeyW', 'ArrowUp'], D: ['KeyS', 'ArrowDown'],
    LP: ['KeyJ', 'KeyF'], HP: ['KeyU', 'KeyR'], LK: ['KeyK', 'KeyG'], HK: ['KeyI', 'KeyT'],
    BL: ['KeyL', 'KeyH'], SP: ['KeyO', 'KeyY'], SU: ['Space', 'Semicolon']
  },
  p1: {
    L: ['KeyA'], R: ['KeyD'], U: ['KeyW'], D: ['KeyS'],
    LP: ['KeyF'], HP: ['KeyR'], LK: ['KeyG'], HK: ['KeyT'], BL: ['KeyH'], SP: ['KeyY'], SU: ['Space']
  },
  p2: {
    L: ['ArrowLeft'], R: ['ArrowRight'], U: ['ArrowUp'], D: ['ArrowDown'],
    LP: ['KeyK', 'Numpad1'], HP: ['KeyI', 'Numpad4'], LK: ['KeyL', 'Numpad2'], HK: ['KeyO', 'Numpad5'],
    BL: ['Semicolon', 'Numpad3'], SP: ['KeyP', 'Numpad6'], SU: ['Enter', 'Numpad0']
  }
};
const PAD = { 2: B.LP, 3: B.HP, 0: B.LK, 1: B.HK, 5: B.BL, 4: B.SP, 7: B.SU, 6: B.BL, 12: B.U, 13: B.D, 14: B.L, 15: B.R };
const MENU_KEYS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Enter: 'ok', Space: 'ok', KeyJ: 'ok', NumpadEnter: 'ok', Escape: 'back', Backspace: 'back'
};

export function createInput() {
  const held = new Set();
  const latched = new Set();
  const menu = [];
  const padPrev = [{}, {}];
  let touch = 0, touchLatch = 0;
  const api = {
    menu,
    lastDevice: 'keys',
    typing: false,
    onGesture: null,
    // Button bits for one player. layout: 'solo' | 'p1' | 'p2'
    sample(layout) {
      const map = KEYS[layout];
      let bits = 0;
      for (const name in map) if (map[name].some((c) => held.has(c) || latched.has(c))) bits |= B[name];
      for (const name in map) for (const c of map[name]) latched.delete(c);
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const list = Array.from(pads).filter(Boolean);
      const pad = layout === 'p2' ? list[1] || (list.length === 1 && api.padIsSecond ? list[0] : null) : list[0];
      if (pad) bits |= padBits(pad);
      if (layout !== 'p2') { bits |= touch | touchLatch; touchLatch = 0; }
      return bits;
    },
    setTouch(bits) {
      touchLatch |= bits & ~touch;
      touch = bits;
      if (bits) api.lastDevice = 'touch';
    },
    clear() { held.clear(); latched.clear(); touch = 0; touchLatch = 0; menu.length = 0; },
    // Called once a frame so gamepads can drive the menus too.
    poll() {
      const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
      pads.slice(0, 2).forEach((pad, i) => {
        const bits = padBits(pad);
        const now = { up: bits & B.U, down: bits & B.D, left: bits & B.L, right: bits & B.R, ok: pad.buttons[0] && pad.buttons[0].pressed, back: pad.buttons[1] && pad.buttons[1].pressed, pause: pad.buttons[9] && pad.buttons[9].pressed };
        for (const k in now) if (now[k] && !padPrev[i][k]) { menu.push(k); api.lastDevice = 'pad'; }
        padPrev[i] = now;
      });
    }
  };
  function padBits(pad) {
    let bits = 0;
    pad.buttons.forEach((b, i) => { if (b.pressed && PAD[i]) bits |= PAD[i]; });
    if (pad.axes[0] < -0.45) bits |= B.L;
    if (pad.axes[0] > 0.45) bits |= B.R;
    if (pad.axes[1] < -0.55) bits |= B.U;
    if (pad.axes[1] > 0.5) bits |= B.D;
    return bits;
  }
  window.addEventListener('keydown', (e) => {
    if (api.onGesture) api.onGesture();
    if (api.typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Backspace') e.preventDefault();
    api.lastDevice = 'keys';
    if (!e.repeat) { held.add(e.code); latched.add(e.code); }
    const m = MENU_KEYS[e.code];
    if (m && !(e.repeat && (m === 'ok' || m === 'back'))) menu.push(m);
  });
  window.addEventListener('keyup', (e) => { held.delete(e.code); });
  window.addEventListener('blur', () => { held.clear(); latched.clear(); touch = 0; });
  return api;
}

// The on-screen stick and buttons for phones and tablets.
export function createTouchPad(input, root) {
  const stick = root.querySelector('.stick');
  const nub = root.querySelector('.nub');
  let stickId = null, dirBits = 0, buttons = 0;
  const pressed = new Map();
  const push = () => input.setTouch(dirBits | buttons);

  function aim(e) {
    const r = stick.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const dist = Math.hypot(dx, dy), dead = r.width * 0.13;
    let bits = 0;
    if (dist > dead) {
      const a = Math.atan2(dy, dx);
      // Eight ways, with the straight ones a little wider than the corners.
      if (Math.cos(a) > 0.45) bits |= B.R;
      if (Math.cos(a) < -0.45) bits |= B.L;
      if (Math.sin(a) > 0.55) bits |= B.D;
      if (Math.sin(a) < -0.62) bits |= B.U;
    }
    const max = r.width * 0.3, k = dist > max ? max / dist : 1;
    nub.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    dirBits = bits;
    push();
  }
  stick.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (input.onGesture) input.onGesture();
    stickId = e.pointerId;
    try { stick.setPointerCapture(e.pointerId); } catch (_) {}
    aim(e);
  });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) aim(e); });
  const release = (e) => {
    if (e.pointerId !== stickId) return;
    stickId = null; dirBits = 0; nub.style.transform = '';
    push();
  };
  stick.addEventListener('pointerup', release);
  stick.addEventListener('pointercancel', release);

  for (const el of root.querySelectorAll('[data-btn]')) {
    const bit = B[el.dataset.btn];
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (input.onGesture) input.onGesture();
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      pressed.set(e.pointerId, bit);
      el.classList.add('on');
      buttons |= bit;
      push();
    });
    const up = (e) => {
      if (!pressed.has(e.pointerId)) return;
      pressed.delete(e.pointerId);
      el.classList.remove('on');
      buttons = 0;
      for (const b of pressed.values()) buttons |= b;
      push();
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  root.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    show(on) {
      root.hidden = !on;
      if (!on) { stickId = null; dirBits = 0; buttons = 0; pressed.clear(); nub.style.transform = ''; input.setTouch(0); }
    },
    meter(full) { root.querySelector('[data-btn="SU"]').classList.toggle('ready', full); }
  };
}
