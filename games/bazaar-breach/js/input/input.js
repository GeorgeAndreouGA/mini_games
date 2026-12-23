// Mouse and keyboard, or two thumbs, turned into one player command per tick.

const LOOK = 0.0022;
const TOUCH_LOOK = 0.0048;
const STICK = 52;
const NADES = ['he', 'flash', 'smoke'];

const $ = (id) => document.getElementById(id);

export function createInput(canvas, settings, actions) {
  const keys = new Set();
  const held = { fire: false, alt: false };
  const touch = { moveX: 0, moveZ: 0, crouch: false, use: false, fire: new Set() };
  const latch = { fire: false, alt: false, jump: false, reload: false, weapon: null };
  let active = false;
  let yaw = 0;
  let pitch = 0;
  let zoom = 1;
  let friction = 1;
  let player = null;
  let match = null;

  function look(dx, dy, scale) {
    const k = scale * settings.sensitivity * zoom * friction;
    yaw -= dx * k;
    pitch = Math.max(-1.5, Math.min(1.5, pitch - dy * k));
  }

  function release() {
    keys.clear();
    held.fire = held.alt = false;
    latch.fire = latch.alt = latch.jump = latch.reload = false;
    latch.weapon = null;
    touch.moveX = touch.moveZ = 0;
    touch.use = false;
    touch.fire.clear();
    for (const node of document.querySelectorAll('.tb.down')) node.classList.remove('down');
    $('stick').firstElementChild.style.transform = '';
  }

  /** The next grenade type carried, after the one in hand. */
  function nextGrenade() {
    if (!player) return null;
    const from = NADES.indexOf(player.active);
    for (let i = 1; i <= NADES.length; i++) {
      const type = NADES[(from + i) % NADES.length];
      if (player.inventory[type] > 0 && type !== player.active) return type;
    }
    return NADES.includes(player.active) ? player.active : null;
  }

  function cycle(step) {
    if (!player || !match) return;
    const slots = ['primary', 'secondary', 'knife'].filter((s) => match.has(player, s));
    const at = slots.indexOf(player.active);
    latch.weapon = slots[(Math.max(0, at) + step + slots.length) % slots.length];
  }

  /* ---------------- keyboard and mouse ---------------- */

  window.addEventListener('keydown', (event) => {
    if (!active) return;
    const code = event.code;
    if (code === 'Tab' || code === 'Space' || code.startsWith('Arrow') || code === 'Quote' || code === 'Slash') event.preventDefault();
    if (event.repeat) return;
    if (actions.buyOpen() && /^(Digit\d|Minus)$/.test(code)) {
      actions.buyKey(code === 'Minus' ? 10 : (Number(code.slice(5)) + 9) % 10);
      return;
    }
    keys.add(code);
    if (code === 'Space') latch.jump = true;
    else if (code === 'KeyR') latch.reload = true;
    else if (code === 'KeyB') actions.toggleBuy();
    else if (code === 'Tab') actions.board(true);
    else if (code === 'KeyQ') latch.weapon = 'last';
    else if (code === 'Digit1') latch.weapon = 'primary';
    else if (code === 'Digit2') latch.weapon = 'secondary';
    else if (code === 'Digit3') latch.weapon = 'knife';
    else if (code === 'Digit4' || code === 'KeyG') latch.weapon = nextGrenade();
    else if (code === 'Digit5') latch.weapon = 'bomb';
    else if (code === 'KeyP' || (code === 'Escape' && !document.pointerLockElement)) actions.pause();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    if (event.code === 'Tab') actions.board(false);
  });
  window.addEventListener('blur', release);

  canvas.addEventListener('mousedown', (event) => {
    if (!active || document.body.classList.contains('touch')) return;
    event.preventDefault();
    if (actions.buyOpen()) actions.toggleBuy();
    if (!document.pointerLockElement) lock();
    if (actions.spectating()) {
      actions.nextSpectate();
      return;
    }
    if (event.button === 0) held.fire = latch.fire = true;
    if (event.button === 2) held.alt = latch.alt = true;
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) held.fire = false;
    if (event.button === 2) held.alt = false;
  });
  window.addEventListener('contextmenu', (event) => {
    if (active) event.preventDefault();
  });
  window.addEventListener('mousemove', (event) => {
    if (!active || document.body.classList.contains('touch')) return;
    // Some browsers report one huge jump as the pointer is captured.
    if (Math.abs(event.movementX) > 500 || Math.abs(event.movementY) > 320) return;
    // Without pointer lock (it can be refused), dragging looks around.
    if (document.pointerLockElement === canvas || event.buttons) look(event.movementX, event.movementY, LOOK);
  });
  let wheelAt = 0;
  window.addEventListener('wheel', (event) => {
    if (!active || actions.buyOpen() || performance.now() - wheelAt < 90) return;
    wheelAt = performance.now();
    cycle(event.deltaY > 0 ? 1 : -1);
  }, { passive: true });

  function lock() {
    if (!canvas.requestPointerLock) return;
    try {
      const result = canvas.requestPointerLock();
      if (result && result.catch) result.catch(() => {});
    } catch (_) { /* the browser said no; drag to look still works */ }
  }

  /* ---------------- touch ---------------- */

  function track(node, { down, move, up }) {
    const pointers = new Map();
    node.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      try { node.setPointerCapture(event.pointerId); } catch (_) { /* synthetic events */ }
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (down) down(event);
    });
    node.addEventListener('pointermove', (event) => {
      const last = pointers.get(event.pointerId);
      if (!last) return;
      if (move) move(event, event.clientX - last.x, event.clientY - last.y);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    });
    const end = (event) => {
      if (!pointers.delete(event.pointerId)) return;
      if (up) up(event);
    };
    node.addEventListener('pointerup', end);
    node.addEventListener('pointercancel', end);
    node.addEventListener('lostpointercapture', end);
  }

  const stick = $('stick');
  let origin = null;
  track($('stick-zone'), {
    down(event) {
      origin = { x: event.clientX, y: event.clientY, id: event.pointerId };
      stick.style.left = `${event.clientX - 50}px`;
      stick.style.bottom = `${window.innerHeight - event.clientY - 50}px`;
    },
    move(event) {
      if (!origin || event.pointerId !== origin.id) return;
      let dx = event.clientX - origin.x;
      let dy = event.clientY - origin.y;
      const length = Math.hypot(dx, dy);
      if (length > STICK) {
        dx *= STICK / length;
        dy *= STICK / length;
      }
      stick.firstElementChild.style.transform = `translate(${dx}px, ${dy}px)`;
      touch.moveX = Math.abs(dx) < 6 ? 0 : dx / STICK;
      touch.moveZ = Math.abs(dy) < 6 ? 0 : -dy / STICK;
    },
    up(event) {
      if (!origin || event.pointerId !== origin.id) return;
      origin = null;
      touch.moveX = touch.moveZ = 0;
      stick.firstElementChild.style.transform = '';
      stick.style.left = stick.style.bottom = '';
    }
  });

  track($('look-zone'), {
    down() {
      if (actions.spectating()) actions.nextSpectate();
    },
    move(_, dx, dy) {
      look(dx, dy, TOUCH_LOOK);
    }
  });

  for (const id of ['tb-fire', 'tb-fire-left']) {
    track($(id), {
      down(event) {
        touch.fire.add(event.pointerId);
        latch.fire = true;
        $(id).classList.add('down');
      },
      // Dragging the fire button aims while shooting.
      move(_, dx, dy) {
        look(dx, dy, TOUCH_LOOK);
      },
      up(event) {
        touch.fire.delete(event.pointerId);
        $(id).classList.remove('down');
      }
    });
  }

  const tap = (id, fn) => track($(id), {
    down() {
      $(id).classList.add('down');
      fn();
    },
    up() {
      $(id).classList.remove('down');
    }
  });
  tap('tb-jump', () => { latch.jump = true; });
  tap('tb-reload', () => { latch.reload = true; });
  tap('tb-scope', () => { latch.alt = true; });
  tap('tb-weapon', () => cycle(1));
  tap('tb-nade', () => { latch.weapon = nextGrenade(); });
  tap('tb-crouch', () => {
    touch.crouch = !touch.crouch;
    $('tb-crouch').setAttribute('aria-pressed', String(touch.crouch));
  });
  track($('tb-use'), {
    down() { touch.use = true; $('tb-use').classList.add('down'); },
    up() { touch.use = false; $('tb-use').classList.remove('down'); }
  });
  // Menus open on release, so the finger does not land on what appears.
  $('tb-buy').addEventListener('click', () => actions.toggleBuy());
  $('tb-board').addEventListener('click', () => actions.board('toggle'));
  $('tb-pause').addEventListener('click', () => actions.pause());

  return {
    lock,
    release,

    setActive(value) {
      active = value;
      if (!value) release();
    },

    setView(newYaw, newPitch) {
      yaw = newYaw;
      pitch = newPitch;
    },

    /** Slow the look for a scoped view, or when the sights pass a target. */
    setFeel(scopeZoom, targetFriction) {
      zoom = scopeZoom;
      friction = targetFriction;
    },

    standUp() {
      touch.crouch = false;
      $('tb-crouch').setAttribute('aria-pressed', 'false');
    },

    get yaw() { return yaw; },
    get pitch() { return pitch; },

    command(current, currentMatch, autoFire) {
      player = current;
      match = currentMatch;
      const axis = (plus, minus) => (keys.has(plus) ? 1 : 0) - (keys.has(minus) ? 1 : 0);
      const cmd = {
        yaw,
        pitch,
        moveX: axis('KeyD', 'KeyA') + axis('ArrowRight', 'ArrowLeft') + touch.moveX,
        moveZ: axis('KeyW', 'KeyS') + axis('ArrowUp', 'ArrowDown') + touch.moveZ,
        jump: latch.jump,
        crouch: keys.has('KeyC') || keys.has('ControlLeft') || touch.crouch,
        walk: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        fire: held.fire || latch.fire || touch.fire.size > 0 || autoFire,
        alt: held.alt || latch.alt,
        reload: latch.reload,
        use: keys.has('KeyE') || touch.use,
        weapon: latch.weapon
      };
      latch.fire = latch.alt = latch.jump = latch.reload = false;
      latch.weapon = null;
      return cmd;
    }
  };
}
