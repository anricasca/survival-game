// Keyboard + mouse state for Ember Vale. Keys held down give a movement vector;
// action keys set one-shot flags that the world consumes once per press, so a held
// key does not repeat an action. The pointer gives a world position for click-to
// gather and click-to-swing, mapped through the renderer's scale by main.js.

export const ACTION_GATHER = 'gather';
export const ACTION_SWING = 'swing';
export const ACTION_BUILD_CAMPFIRE = 'buildCampfire';
export const ACTION_BUILD_SHELTER = 'buildShelter';
export const ACTION_EAT = 'eat';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';
export const ACTION_CONFIRM = 'confirm';
export const ACTION_RESTART = 'restart';

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

const ACTION_KEYS = {
  KeyE: ACTION_GATHER,
  Space: ACTION_SWING,
  Digit1: ACTION_BUILD_CAMPFIRE,
  Digit2: ACTION_BUILD_SHELTER,
  Digit3: ACTION_EAT,
  KeyB: ACTION_BUILD_CAMPFIRE,
  KeyP: ACTION_PAUSE,
  KeyM: ACTION_MUTE,
  Enter: ACTION_CONFIRM,
  KeyR: ACTION_RESTART,
};

/** Create the input state; attach(canvas) wires the DOM listeners. */
export function createInput() {
  const held = new Set();
  const pressed = new Set();
  const pointer = { x: 0, y: 0, down: false, clicked: false };
  let attached = false;

  function onKeyDown(event) {
    if (event.repeat) return;
    held.add(event.code);
    const action = ACTION_KEYS[event.code];
    if (action) {
      pressed.add(action);
      event.preventDefault();
    }
    if (MOVE_KEYS[event.code]) event.preventDefault();
  }
  function onKeyUp(event) {
    held.delete(event.code);
  }
  function onPointerDown(event) {
    pointer.down = true;
    pointer.clicked = true;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  }
  function onPointerUp() {
    pointer.down = false;
  }
  function onPointerMove(event) {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  }

  return {
    pointer,
    attach(canvas) {
      if (attached) return;
      attached = true;
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      canvas.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointermove', onPointerMove);
    },
    /** The movement vector for this frame, normalised, plus whether sprint is held. */
    move() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const dir = MOVE_KEYS[code];
        if (dir) {
          x += dir[0];
          y += dir[1];
        }
      }
      const len = Math.hypot(x, y);
      if (len > 0) {
        x /= len;
        y /= len;
      }
      return { x, y, sprint: held.has('ShiftLeft') || held.has('ShiftRight') };
    },
    /** True once for the frame after the action key was pressed. */
    consume(action) {
      if (pressed.has(action)) {
        pressed.delete(action);
        return true;
      }
      return false;
    },
    /** True once for the frame after the pointer was pressed. */
    consumeClick() {
      if (pointer.clicked) {
        pointer.clicked = false;
        return true;
      }
      return false;
    },
    /** Test-only helper: press an action key without a DOM event. */
    press(action) {
      pressed.add(action);
    },
    /** Test-only helper: hold a movement key without a DOM event. */
    hold(code) {
      held.add(code);
    },
    release(code) {
      held.delete(code);
    },
    /** Test-only helper: set the pointer position in client pixels. */
    setPointer(x, y) {
      pointer.x = x;
      pointer.y = y;
    },
    /** Clear one-shot flags at the end of a frame. */
    endFrame() {
      pressed.clear();
      pointer.clicked = false;
    },
  };
}
