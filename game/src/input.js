// Keyboard and pointer input. Held keys give a movement direction and a held attack; one-shot
// presses (gather, eat, build, start, pause) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GATHER = 4;
export const ACTION_EAT_BERRY = 8;
export const ACTION_EAT_MEAT = 16;
export const ACTION_BUILD_FIRE = 32;
export const ACTION_BUILD_SHELTER = 64;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const GATHER = new Set(['KeyE']);
const EAT_BERRY = new Set(['KeyQ']);
const EAT_MEAT = new Set(['KeyF']);
const BUILD_FIRE = new Set(['Digit1']);
const BUILD_SHELTER = new Set(['Digit2']);

export function createInput(target) {
  let up = false; let down = false; let left = false; let right = false;
  let attackHeld = false;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (event.code === 'Space') {
      attackHeld = true;
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (GATHER.has(event.code)) {
      if (!event.repeat) actions |= ACTION_GATHER;
    } else if (EAT_BERRY.has(event.code)) {
      if (!event.repeat) actions |= ACTION_EAT_BERRY;
    } else if (EAT_MEAT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_EAT_MEAT;
    } else if (BUILD_FIRE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_BUILD_FIRE;
    } else if (BUILD_SHELTER.has(event.code)) {
      if (!event.repeat) actions |= ACTION_BUILD_SHELTER;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (event.code === 'Space') attackHeld = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    up = false; down = false; left = false; right = false; attackHeld = false;
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** { dx, dy }: -1, 0 or 1 each way (diagonals are normalised by the world). */
    move() {
      return { dx: (right ? 1 : 0) - (left ? 1 : 0), dy: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    attackHeld() {
      return attackHeld;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
