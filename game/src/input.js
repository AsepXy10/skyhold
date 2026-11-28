// Keyboard and mouse: held movement keys, one-shot block picks, queued mine/place clicks and
// pointer-locked look deltas. It only collects input; the game decides what the input means.

export function createInput(canvas) {
  const held = new Set();
  let lookX = 0;
  let lookY = 0;
  let mine = false;
  let place = false;
  let slot = -1;
  let locked = false;
  let dragging = false;

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (/^Digit[1-6]$/.test(event.code) && !event.repeat) slot = Number(event.code.slice(5)) - 1;
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    if (!locked) held.clear();
  });
  document.addEventListener('pointerlockerror', () => {
    locked = false;
  });

  document.addEventListener('mousemove', (event) => {
    if (!locked && !dragging) return;
    lookX += event.movementX || 0;
    lookY += event.movementY || 0;
  });
  window.addEventListener('mouseup', () => {
    dragging = false;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('mousedown', (event) => {
    // Pointer lock is the normal path; dragging is a graceful fallback for browsers that deny it.
    if (event.button === 0) {
      mine = true;
      dragging = true;
    }
    if (event.button === 2) place = true;
  });

  return {
    isLocked() {
      return locked;
    },
    requestLock() {
      if (document.pointerLockElement === canvas) return;
      if (!canvas.requestPointerLock) return;
      const request = canvas.requestPointerLock();
      if (request && typeof request.catch === 'function') request.catch(() => {});
    },
    exitLock() {
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    },
    move() {
      const forward = (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
      const strafe = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
      return {
        forward,
        strafe,
        jump: held.has('Space'),
        sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
      };
    },
    takeLook() {
      const delta = { x: lookX, y: lookY };
      lookX = 0;
      lookY = 0;
      return delta;
    },
    takeActions() {
      const actions = { mine, place };
      mine = false;
      place = false;
      return actions;
    },
    takeSlot() {
      const taken = slot;
      slot = -1;
      return taken;
    },
  };
}
