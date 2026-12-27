/*
 * Keyboard, mouse and touch.
 *
 * What: turns browser events into held-key state, camera turning and calls to game actions.
 * How: keysDown holds every pressed key by its `code` (the on-screen touch buttons write into it too, so
 *   movement code does not care where input came from). buttonsDown holds pressed mouse buttons by
 *   number, plus `t`, the countdown to the next repeated "use". The mouse is captured with pointer lock;
 *   where the page is not allowed to lock it (some embedded views) the game falls back to
 *   drag-to-look and click-to-act. initInput() attaches every listener once.
 * Exports: keysDown, buttonsDown, isTyping, lockPointer, releaseInput, initInput.
 * Careful: nearly every handler first checks isTyping(), which is true while the command bar or a
 *   dialog is open or the menu is showing, so typed letters do not move the player. Escape is handled
 *   before that check because it has to close those very things. The first non-mouse pointer press
 *   switches the page to touch layout (class "touch" on body).
 */
import { $, clamp } from '../core/utils.js';
import { G, P, S } from '../core/state.js';
import { resumeAudio } from '../core/audio.js';
import { canvas } from '../core/renderer.js';
import { drawHud } from '../ui/hud.js';
import { openChat, openCommandBar, openLastCommand, closeCommandBar, closeModal } from '../ui/modal.js';
import { openChestOfThings } from '../ui/inventory-screen.js';
import { openFinder } from '../ui/finder.js';
import { openIceBox, openMossBox } from '../ui/ice-box.js';
import { openPause } from '../ui/pause.js';
import { hit, use } from './tools.js';
import { answerContract } from './contracts.js';
import { usePower } from './powers.js';
import { useMove } from './moves.js';
import { cyclePower, activePower, hasPower } from './abilities.js';
import { toggleSlowTime } from './eye.js';
import { ownRealm } from './snowcrown.js';
import { toggleFly } from './status.js';

export const keysDown = {};
export const buttonsDown = {};

const DOUBLE_TAP_MS = 320;

let pointerLockRefused = false;
let pointerLocked = false;
/** A press that may turn into a drag-to-look: { id, x, y, m distance moved, b mouse button }. */
let drag = null;
let lastSpacePress = 0;
let lastControlPress = 0;
let lastForwardPress = 0;
/** True from the second quick press of W until W is let go. */
let sprinting = false;

export const isTyping = () => !$('say').hidden || !$('modal').hidden || !G.on;

const clear = (object) => {
  for (const key in object) {
    delete object[key];
  }
};

/** Forget every held key and button (used when a dialog opens or the window loses focus). */
export function releaseInput() {
  clear(keysDown);
  clear(buttonsDown);
  sprinting = false;
}

/** Double-tap W and hold. On the ground Shift works too; while flying Shift means down. */
export const isSprinting = (flying) =>
  (sprinting && !!(keysDown.KeyW || keysDown.ArrowUp)) || (!flying && !!keysDown.ShiftLeft);

function look(dx, dy) {
  const sensitivity = 0.0024 * G.set.sens;
  P.yaw -= dx * sensitivity;
  P.pitch = clamp(P.pitch - dy * sensitivity, -1.54, 1.54);
}

export function lockPointer() {
  if (document.body.classList.contains('touch')) {
    return;
  }
  try {
    canvas.requestPointerLock?.()?.catch?.(() => {
      pointerLockRefused = true;
    });
  } catch (error) {
    pointerLockRefused = true;
  }
}

function onCanvasPointerDown(event) {
  if (!G.on || isTyping()) {
    return;
  }
  resumeAudio();
  if (event.pointerType !== 'mouse') {
    document.body.classList.add('touch');
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, m: 0 };
    return;
  }
  if (!pointerLocked) {
    lockPointer();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, m: 0, b: event.button };
    return;
  }
  buttonsDown[event.button] = 1;
  if (event.button === 2) {
    use();
    buttonsDown.t = 0.3;
  } else if (event.button === 0) {
    hit();
  }
}

function onPointerMove(event) {
  if (!G.on || isTyping()) {
    return;
  }
  if (pointerLocked) {
    look(event.movementX, event.movementY);
  } else if (drag && event.pointerId === drag.id) {
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.m += Math.abs(dx) + Math.abs(dy);
    look(dx * 2, dy * 2);
    drag.x = event.clientX;
    drag.y = event.clientY;
  }
}

function onPointerUp(event) {
  delete buttonsDown[event.button];
  if (drag && drag.id === event.pointerId) {
    // Without pointer lock, a mouse click that did not turn into a drag counts as a button press.
    const wasClick = !pointerLocked && drag.m < 8 && event.pointerType === 'mouse' && drag.b !== undefined;
    if (wasClick && pointerLockRefused) {
      if (drag.b === 2) {
        use();
      } else {
        hit();
      }
    }
    drag = null;
  }
}

function onSpacePressed(doubleTapMs) {
  const now = performance.now();
  if (now - lastSpacePress < doubleTapMs) {
    toggleFly();
  }
  lastSpacePress = now;
}

function onForwardPressed() {
  const now = performance.now();
  sprinting = now - lastForwardPress < DOUBLE_TAP_MS;
  lastForwardPress = now;
}

/** Control pressed twice in a row opens the command bar. */
function onControlPressed() {
  const now = performance.now();
  if (now - lastControlPress < 450) {
    lastControlPress = 0;
    openCommandBar();
  } else {
    lastControlPress = now;
  }
}

/** J: the energy eye slows down time or ends that. In your own Frost Realm it is for the ice, and Shift + J for the eye. */
function pressEyeOrIce(shift) {
  if (hasPower('eye') && (shift || !ownRealm())) {
    toggleSlowTime();
  } else {
    openIceBox();
  }
}

const MOVE_KEYS = ['KeyZ', 'KeyX', 'KeyC', 'KeyH'];

function onKeyDown(event) {
  if (!G.on) {
    return;
  }
  const code = event.code;
  if (code === 'Escape') {
    if (!$('say').hidden) {
      closeCommandBar();
    } else if (!$('modal').hidden) {
      closeModal();
    } else {
      openPause();
    }
    return;
  }
  if (isTyping()) {
    return;
  }
  if (P.turned && !['KeyM', 'KeyT', 'KeyY', 'KeyK', 'KeyN', 'Slash', 'Enter'].includes(code)) {
    // A servant of the moss can only look around.
    return;
  }
  if (/^(Arrow|Space|Tab)/.test(code)) {
    event.preventDefault();
  }
  if (event.repeat) {
    return;
  }
  if (/^Control/.test(code)) {
    onControlPressed();
    return;
  }
  lastControlPress = 0;
  if (event.ctrlKey || event.metaKey) {
    return;
  }
  keysDown[code] = 1;
  if (code === 'KeyW' || code === 'ArrowUp') {
    onForwardPressed();
  }
  if (MOVE_KEYS.includes(code)) {
    // A move can open a text box, which should not start with this letter.
    event.preventDefault();
    useMove(MOVE_KEYS.indexOf(code));
  }
  if (code === 'KeyB') {
    cyclePower();
  }
  if (code === 'Tab') {
    openLastCommand();
  }
  if (/^Digit[1-9]$/.test(code)) {
    P.sel = +code[5] - 1;
    drawHud();
  }
  if (code === 'KeyE') {
    event.preventDefault();
    openChestOfThings();
  }
  if (code === 'KeyJ') {
    event.preventDefault();
    pressEyeOrIce(event.shiftKey);
  }
  if (code === 'KeyP') {
    event.preventDefault();
    openMossBox();
  }
  if (code === 'KeyI') {
    event.preventDefault();
    openFinder();
  }
  if (code === 'KeyT' || code === 'Slash' || code === 'Enter') {
    event.preventDefault();
    openCommandBar();
  }
  if (code === 'KeyY') {
    event.preventDefault();
    openChat();
  }
  if (code === 'KeyK' || code === 'KeyN') {
    answerContract(code === 'KeyK');
  }
  if (code === 'KeyQ') {
    // Punching a guardian opens a text box, which should not start with this letter.
    event.preventDefault();
    hit();
  }
  if (code === 'KeyR') {
    use();
  }
  if (code === 'KeyG') {
    usePower();
  }
  if (code === 'KeyV') {
    S.third = !S.third;
  }
  if (code === 'KeyM') {
    openPause();
  }
  if (code === 'KeyF') {
    toggleFly();
  }
  if (code === 'Space') {
    onSpacePressed(280);
  }
}

function wireTouchButton(button) {
  const heldKey = button.dataset.h;
  const action = button.dataset.a;
  button.onpointerdown = (event) => {
    event.preventDefault();
    if (P.turned) {
      return;
    }
    if (heldKey) {
      keysDown[heldKey] = 1;
      if (heldKey === 'Space') {
        onSpacePressed(320);
      }
    } else if (action === 'hit') {
      hit();
      buttonsDown[0] = 1;
    } else if (action === 'pow') {
      if (activePower()) {
        useMove(0);
      } else {
        usePower();
      }
    } else {
      use();
    }
  };
  button.onpointerup =
    button.onpointercancel =
    button.onpointerleave =
      () => {
        delete keysDown[heldKey];
        if (action === 'hit') {
          delete buttonsDown[0];
        }
      };
}

export function initInput() {
  document.addEventListener('pointerlockerror', () => {
    pointerLockRefused = true;
  });
  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === canvas;
    if (!pointerLocked) {
      clear(buttonsDown);
    }
  });
  canvas.onpointerdown = onCanvasPointerDown;
  addEventListener('pointermove', onPointerMove);
  addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  addEventListener(
    'wheel',
    (event) => {
      if (isTyping()) {
        return;
      }
      P.sel = (P.sel + (event.deltaY > 0 ? 1 : 8)) % 9;
      drawHud();
    },
    { passive: true },
  );
  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', (event) => delete keysDown[event.code]);
  addEventListener('blur', releaseInput);
  document.querySelectorAll('#touch button').forEach(wireTouchButton);
  if (matchMedia('(pointer:coarse)').matches) {
    document.body.classList.add('touch');
  }
}
