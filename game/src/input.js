// Keyboard and pointer input for Neon Reef Pinball. Flippers are held keys (left flipper on
// Z or Left, right flipper on M or Right); the plunger charges while Space or Down is held and
// fires on release; one-shot presses (start, restart, pause, nudge) are queued as bit flags
// and taken once by the loop, so a press between two frames is never lost or counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_NUDGE_LEFT = 4;
export const ACTION_NUDGE_RIGHT = 8;

const LEFT_FLIPPER = new Set(['KeyZ', 'ArrowLeft']);
const RIGHT_FLIPPER = new Set(['KeyM', 'ArrowRight', 'Slash']);
const PLUNGER = new Set(['Space', 'ArrowDown']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const NUDGE_LEFT = new Set(['KeyA']);
const NUDGE_RIGHT = new Set(['KeyD']);

export function createInput(target) {
  let leftFlipper = false;
  let rightFlipper = false;
  let plunger = false;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (LEFT_FLIPPER.has(event.code)) leftFlipper = true;
    else if (RIGHT_FLIPPER.has(event.code)) rightFlipper = true;
    else if (PLUNGER.has(event.code)) plunger = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (NUDGE_LEFT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_NUDGE_LEFT;
    } else if (NUDGE_RIGHT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_NUDGE_RIGHT;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT_FLIPPER.has(event.code)) leftFlipper = false;
    else if (RIGHT_FLIPPER.has(event.code)) rightFlipper = false;
    else if (PLUNGER.has(event.code)) plunger = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    leftFlipper = false;
    rightFlipper = false;
    plunger = false;
  });
  // Clicking the table starts the game; clicking the left or right half also flips that side.
  target.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    const rect = target.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    if (x < 0.5) leftFlipper = true;
    else rightFlipper = true;
  });
  target.addEventListener('pointerup', () => {
    leftFlipper = false;
    rightFlipper = false;
  });

  return {
    leftFlipper() {
      return leftFlipper;
    },
    rightFlipper() {
      return rightFlipper;
    },
    plungerHeld() {
      return plunger;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
