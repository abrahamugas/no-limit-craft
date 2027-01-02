/*
 * Keyboard, mouse and looking around by touch. The on-screen buttons are in ui/touch-controls.js.
 *
 * What: turns browser events into held-key state, camera turning and calls to game actions.
 * How: keysDown holds every pressed key by its `code` (the on-screen touch buttons write into it too, so
 *   movement code does not care where input came from). buttonsDown holds pressed mouse buttons by
 *   number, plus `t`, the countdown to the next repeated "use". The mouse is captured with pointer lock;
 *   where the page is not allowed to lock it (some embedded views) the game falls back to
 *   drag-to-look and click-to-act. initInput() attaches every listener once.
 *   Browsers refuse the lock when the last click or key is seconds ago (a world that opened slowly), and Chrome also
 *   for about a second after Esc. lockPointer() then asks again by itself, or at the next key or click.
 *   Esc is the one key that doesn't count, so leaving a dialog with it is often refused. Until the lock is there the
 *   view follows the visible mouse, and the class "unlocked" on body shows the hint #catch.
 * Exports: keysDown, buttonsDown, isTyping, isSprinting, lockPointer, releaseInput, startLooking, onForwardPressed,
 *   onSpacePressed, initInput.
 * Careful: nearly every handler first checks isTyping(), which is true while the command bar or a
 *   dialog is open or the menu is showing, so typed letters do not move the player. Escape is handled
 *   before that check because it has to close those very things. A device whose main pointer is a
 *   finger starts in the touch layout (class "touch" on body). Elsewhere the first press on the world decides:
 *   a finger switches to it, a mouse back.
 */
import { $, clamp } from '../core/utils.js';
import { G, P, S } from '../core/state.js';
import { resumeAudio } from '../core/audio.js';
import { canvas } from '../core/renderer.js';
import { drawHud } from '../ui/hud.js';
import { openChat, openCommandBar, openLastCommand, closeCommandBar, closeModal } from '../ui/modal.js';
import { openChestOfThings } from '../ui/inventory-screen.js';
import { openEffectBox } from '../ui/effect-box.js';
import { openFinder } from '../ui/finder.js';
import { openDomainBox, openIceBox } from '../ui/ice-box.js';
import { openPause } from '../ui/pause.js';
import { drawPowerHud } from '../ui/power-hud.js';
import { openSpaceBox } from '../ui/space-box.js';
import { isTouch } from '../ui/touch-words.js';
import { hit, use } from './tools.js';
import { toggleMic } from '../net/voice.js';
import { answerContract } from './contracts.js';
import { answerJudge } from './gear-moves.js';
import { usePower } from './powers.js';
import { useMove } from './moves.js';
import { letInOrSpare } from './immunity.js';
import { canCopySelf, copySelf } from './copies.js';
import { dropOne } from './dropping.js';
import { isControlled, leaveSuit, lendControl } from './living-suit.js';
import { cyclePower, hasPower } from './abilities.js';
import { toggleDomainBody } from './domain-body.js';
import { toggleSlowTime } from './eye.js';
import { ownPlace } from '../world/order-place.js';
import { toggleFly } from './status.js';

export const keysDown = {};
export const buttonsDown = {};

const DOUBLE_TAP_MS = 320;

/** Chrome refuses for 1.25 seconds after Esc. Together these tries last longer. */
const LOCK_TRIES = 5;
const LOCK_RETRY_MS = 350;

/** Refused again and again right after a click: this page may not lock the mouse. */
let pointerLockRefused = false;
let pointerLocked = false;
/** The game wants the mouse but doesn't have it yet. */
let lockWanted = false;
let lockRetryTimer = 0;
/** A press that may turn into a drag-to-look: { id, x, y, m distance moved, b mouse button, slack }. */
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
  if (isControlled()) {
    return;
  }
  const sensitivity = 0.0024 * G.set.sens;
  P.yaw -= dx * sensitivity;
  P.pitch = clamp(P.pitch - dy * sensitivity, -1.54, 1.54);
}

/** Switch between the layout for touch and the one for keyboard and mouse. */
function setTouch(on) {
  if (isTouch() !== on) {
    document.body.classList.toggle('touch', on);
    drawPowerHud();
  }
}

/**
 * This finger turns the view when it moves, unless another one already does. `slack` is how far it has to go first,
 * so that tapping a button doesn't spoil the aim.
 */
export function startLooking(event, slack = 10) {
  drag ||= { id: event.pointerId, x: event.clientX, y: event.clientY, m: 0, slack };
}

/** Catch the mouse, now or as soon as the browser allows it. */
export function lockPointer() {
  lockWanted = true;
  document.body.classList.remove('unlocked');
  askForLock(LOCK_TRIES);
}

/** Ask the browser once. Rejects when it refuses. Older browsers give no promise, only events. */
async function requestLock() {
  if (!canvas.requestPointerLock) {
    throw new Error('no pointer lock');
  }
  await (canvas.requestPointerLock() ||
    new Promise((resolve, reject) => {
      document.addEventListener('pointerlockchange', resolve, { once: true });
      document.addEventListener('pointerlockerror', reject, { once: true });
    }));
}

async function askForLock(tries) {
  clearTimeout(lockRetryTimer);
  lockRetryTimer = 0;
  if (!lockWanted || pointerLocked || isTouch() || isTyping()) {
    return;
  }
  // Without a recent click or key the browser always says no. That says nothing about the next click.
  const isAllowedToAsk = navigator.userActivation?.isActive ?? true;
  try {
    await requestLock();
  } catch (error) {
    if (pointerLocked) {
      return;
    }
    if (!isAllowedToAsk) {
      document.body.classList.toggle('unlocked', lockWanted);
      return;
    }
    if (tries > 1 && !pointerLockRefused) {
      lockRetryTimer = setTimeout(askForLock, LOCK_RETRY_MS, tries - 1);
    } else {
      pointerLockRefused = true;
    }
  }
}

function onCanvasPointerDown(event) {
  if (!G.on || isTyping()) {
    return;
  }
  resumeAudio();
  if (event.pointerType !== 'mouse') {
    setTouch(true);
    startLooking(event, 0);
    return;
  }
  setTouch(false);
  if (!pointerLocked) {
    lockPointer();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, m: 0, b: event.button };
    return;
  }
  if (isControlled()) {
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
    if (drag.slack && Math.hypot(dx, dy) < drag.slack) {
      return;
    }
    if (drag.slack) {
      // Start turning from here, without a jump.
      drag.slack = 0;
      drag.x = event.clientX;
      drag.y = event.clientY;
      return;
    }
    drag.m += Math.abs(dx) + Math.abs(dy);
    look(dx * 2, dy * 2);
    drag.x = event.clientX;
    drag.y = event.clientY;
  } else if (!drag && lockWanted && !pointerLockRefused && !isTouch() && event.pointerType === 'mouse') {
    // The browser still shows the mouse. Look around with it anyway, as far as the screen goes.
    look(event.movementX, event.movementY);
  }
}

function onPointerUp(event) {
  if (event.pointerType === 'mouse') {
    // Every finger has button 0. Lifting one must not end what another one holds.
    delete buttonsDown[event.button];
  }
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

export function onSpacePressed(doubleTapMs) {
  const now = performance.now();
  if (now - lastSpacePress < doubleTapMs) {
    toggleFly();
  }
  lastSpacePress = now;
}

export function onForwardPressed() {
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

/** J: the energy eye slows down time or ends that. In your own Frost Realm or Frost Dimension it is for the ice, and Shift + J for the eye. */
function pressEyeOrIce(shift) {
  if (hasPower('eye') && (shift || !(hasPower('snowcrown') && ownPlace('frost')))) {
    toggleSlowTime();
  } else {
    openIceBox();
  }
}

/** What somebody still can press while a living suit controls them. */
const FREE_KEYS = ['KeyL', 'KeyM', 'KeyY', 'KeyU', 'KeyK', 'Digit0', 'KeyV', 'Slash', 'Enter'];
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
  if (P.turned && !['KeyM', 'KeyY', 'KeyU', 'KeyK', 'Digit0', 'Slash', 'Enter'].includes(code)) {
    // A servant of the moss can only look around.
    return;
  }
  if (isControlled() && !FREE_KEYS.includes(code)) {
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
    openDomainBox();
  }
  if (code === 'KeyI') {
    event.preventDefault();
    openFinder();
  }
  if (code === 'Slash' || code === 'Enter') {
    event.preventDefault();
    openCommandBar();
  }
  if (code === 'KeyY') {
    event.preventDefault();
    openChat();
  }
  if (code === 'KeyU') {
    toggleMic();
  }
  if (code === 'KeyN') {
    dropOne();
  }
  if (code === 'KeyK' || code === 'Digit0') {
    // The cards on the screen go first.
    const isYes = code === 'KeyK';
    if (!answerJudge(isYes) && !answerContract(isYes) && isYes) {
      letInOrSpare();
    }
  }
  if (code === 'KeyQ') {
    // Punching a guardian opens a text box, which should not start with this letter.
    event.preventDefault();
    if (toggleDomainBody()) {
      // Holding it must not mine as well.
      delete keysDown.KeyQ;
    } else {
      hit();
    }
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
    if (canCopySelf()) {
      copySelf();
    } else {
      openPause();
    }
  }
  if (code === 'KeyT') {
    lendControl();
  }
  if (code === 'KeyL') {
    leaveSuit();
  }
  if (code === 'KeyO') {
    event.preventDefault();
    if (P.wearer) {
      openEffectBox();
    } else {
      openSpaceBox();
    }
  }
  if (code === 'KeyF') {
    toggleFly();
  }
  if (code === 'Space') {
    onSpacePressed(280);
  }
}

export function initInput() {
  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === canvas;
    // Once it is caught, letting it go is the player's choice.
    lockWanted = false;
    document.body.classList.remove('unlocked');
    if (!pointerLocked) {
      clear(buttonsDown);
    } else if (isTyping()) {
      // The browser took so long that a text box or the menu is open by now.
      document.exitPointerLock();
    } else {
      pointerLockRefused = false;
    }
  });
  canvas.onpointerdown = onCanvasPointerDown;
  addEventListener('pointermove', onPointerMove);
  addEventListener('pointerup', onPointerUp);
  addEventListener('pointercancel', onPointerUp);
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
  addEventListener('keydown', (event) => {
    onKeyDown(event);
    if (lockWanted && !lockRetryTimer && !pointerLockRefused && !event.repeat && event.code !== 'Escape') {
      lockPointer();
    }
  });
  addEventListener('keyup', (event) => delete keysDown[event.code]);
  addEventListener('blur', releaseInput);
  if (matchMedia('(pointer:coarse)').matches) {
    document.body.classList.add('touch');
  }
}
