/*
 * The buttons for playing without a keyboard, made for an iPad.
 *
 * What: four arrows to move on the left, with Run (Down while flying), Fly, View and Drop above them. On the right the three
 *   moves of the active power, the ultimate above them, and Use, Hit and Jump below. A suit with a power adds a button, and so does Mimic.
 * How: the buttons are in index.html and look as css/touch.css says. They write into keysDown and buttonsDown
 *   (player/input.js) or call the same functions as the keys, so the rest of the game doesn't know the difference.
 *   Each finger is followed by itself: you can move, look and hit at the same time.
 *   The arrows are one pad of 3 x 3 cells. A finger may slide from one arrow to another, and a corner means both
 *   arrows next to it. Touching forward twice and holding it sprints, like W.
 *   A finger on a button on the right also turns the view when it moves, so that you can aim while you hit.
 *   updateTouchControls() runs every frame and writes only what changed.
 * Exports: initTouchControls, updateTouchControls.
 * Careful: iPads open their keyboard only for a text box that gets the focus when a finger is lifted, not when it is
 *   put down. That is why wakeKeyboard() focuses the box of a move that opens one a second time.
 */
import { $ } from '../core/utils.js';
import { G, P, S } from '../core/state.js';
import { resumeAudio } from '../core/audio.js';
import { MAX_LEVEL, powerInfo } from '../data/powers.js';
import { activePower, moveWait } from '../player/abilities.js';
import { wornSuit } from '../player/body.js';
import {
  buttonsDown,
  isTyping,
  keysDown,
  onForwardPressed,
  onSpacePressed,
  startLooking,
} from '../player/input.js';
import { canCopySelf, copySelf } from '../player/copies.js';
import { dropOne } from '../player/dropping.js';
import { sinkText } from '../player/domain-powers.js';
import { leaveSuit } from '../player/living-suit.js';
import { usePower } from '../player/powers.js';
import { mayFly, toggleFly } from '../player/status.js';
import { hit, use } from '../player/tools.js';
import { pressMove, waitingPart } from './power-hud.js';
import { isTouch } from './touch-words.js';

const DOUBLE_TAP_MS = 320;

/** What a button does when a finger comes down, and when it goes up again. */
const ACTIONS = {
  hit: [
    () => {
      // Before hit(), because building a waiting design ends the press.
      buttonsDown[0] = 1;
      hit();
    },
    () => delete buttonsDown[0],
  ],
  use: [
    () => {
      // Before use(), because placing a snow design ends the press.
      buttonsDown[2] = 1;
      buttonsDown.t = 0.3;
      use();
    },
    () => delete buttonsDown[2],
  ],
  jump: [
    () => {
      keysDown.Space = 1;
      onSpacePressed(DOUBLE_TAP_MS);
    },
    () => delete keysDown.Space,
  ],
  run: [() => (keysDown.ShiftLeft = 1), () => delete keysDown.ShiftLeft],
  fly: [toggleFly],
  view: [() => (S.third = !S.third)],
  drop: [dropOne],
  suit: [usePower],
  // One button for M and L of Mimic, see updateTouchControls().
  mimic: [
    () => {
      if (P.worn || P.wearer) {
        leaveSuit();
      } else if (canCopySelf()) {
        keysDown.KeyM = 1;
        copySelf();
      }
    },
    () => delete keysDown.KeyM,
  ],
};

/** Follow one finger from the moment it comes down on `target` until it is gone. */
function followFinger(target, { down, move, up }) {
  const fingers = new Set();
  const gone = (event) => {
    if (fingers.delete(event.pointerId)) {
      up(event);
    }
  };
  target.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    // A servant of the moss can only look around.
    if (P.turned || isTyping()) {
      return;
    }
    resumeAudio();
    target.setPointerCapture(event.pointerId);
    fingers.add(event.pointerId);
    down(event);
  });
  target.addEventListener('pointermove', (event) => fingers.has(event.pointerId) && move?.(event));
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    target.addEventListener(name, gone);
  }
}

// ---- the arrows ----

const ROWS = ['KeyW', null, 'KeyS'];
const COLUMNS = ['KeyA', null, 'KeyD'];

function wirePad() {
  const pad = $('pad');
  const arrows = [...pad.querySelectorAll('[data-go]')];
  /** Finger -> the keys it holds. */
  const held = new Map();
  const press = () => {
    const wanted = new Set([...held.values()].flat());
    for (const arrow of arrows) {
      const key = arrow.dataset.go;
      arrow.classList.toggle('on', wanted.has(key));
      if (wanted.has(key)) {
        keysDown[key] = 1;
      } else {
        delete keysDown[key];
      }
    }
  };
  const third = (part) => Math.min(2, Math.max(0, Math.floor(part * 3)));
  const place = (event) => {
    const box = pad.getBoundingClientRect();
    const keys = [
      ROWS[third((event.clientY - box.top) / box.height)],
      COLUMNS[third((event.clientX - box.left) / box.width)],
    ].filter(Boolean);
    // In the middle a finger that slides across keeps what it had.
    if (keys.length || !held.has(event.pointerId)) {
      held.set(event.pointerId, keys);
    }
    press();
  };
  followFinger(pad, {
    down(event) {
      place(event);
      if (keysDown.KeyW) {
        onForwardPressed();
      }
    },
    move: place,
    up(event) {
      held.delete(event.pointerId);
      press();
    },
  });
}

// ---- the other buttons ----

function wireButton(button) {
  const slot = button.dataset.move;
  const [start, stop] = slot ? [] : ACTIONS[button.dataset.do];
  let letGo = stop;
  followFinger(button, {
    down(event) {
      button.classList.add('on');
      if (button.closest('.act')) {
        startLooking(event);
      }
      if (slot) {
        letGo = pressMove(+slot);
      } else {
        start();
      }
    },
    up() {
      button.classList.remove('on');
      letGo?.();
    },
  });
}

/** See "Careful" above. */
function wakeKeyboard() {
  const field = document.activeElement;
  if (field?.matches('input') && $('modal').contains(field)) {
    field.blur();
    field.focus();
  }
}

export function initTouchControls() {
  wirePad();
  document.querySelectorAll('#touch button:not([data-go])').forEach(wireButton);
  for (const button of document.querySelectorAll('#touch .power')) {
    button.innerHTML = '<i></i><span></span><b></b>';
  }
  $('hud').addEventListener('touchend', wakeKeyboard);
  // Safari can leave the page pushed up after its keyboard closes.
  addEventListener('focusout', () => isTouch() && scrollTo(0, 0));
}

function write(element, text) {
  if (element.textContent !== text) {
    element.textContent = text;
  }
}

function updatePower(button, owned, info) {
  const slot = +button.dataset.move;
  const move = info?.moves[slot];
  const [shade, name, seconds] = button.children;
  const locked = !!move?.big && owned.level < MAX_LEVEL;
  const waiting = move ? moveWait(owned, slot) : 0;
  const { part, loaded } = move ? waitingPart(owned, slot) : { part: 0, loaded: false };
  write(
    name,
    move
      ? locked
        ? `${move.n}, level ${MAX_LEVEL}`
        : move.n
      : slot === 3
        ? 'Ultimate'
        : `Power ${slot + 1}`,
  );
  // Short waits are over before a number can be read.
  write(seconds, waiting > 1 ? String(Math.ceil(waiting)) : '');
  shade.style.height = part * 100 + '%';
  button.classList.toggle('none', !move);
  button.classList.toggle('locked', locked);
  button.classList.toggle('loaded', loaded);
  button.classList.toggle('waiting', waiting > 1);
}

export function updateTouchControls() {
  if (!isTouch()) {
    return;
  }
  const owned = activePower();
  const info = owned && powerInfo(owned);
  const touch = $('touch');
  if (touch.dataset.color !== (info?.c || '')) {
    touch.dataset.color = info?.c || '';
    touch.style.setProperty('--power', info?.c || '#ffffff47');
  }
  touch.querySelectorAll('.power').forEach((button) => updatePower(button, owned, info));
  const flying = P.fly || G.mode === 'spectator';
  const button = (name) => touch.querySelector(`[data-do="${name}"]`);
  write(button('run'), flying ? 'Down' : sinkText() || 'Run');
  write(button('jump'), flying ? 'Up' : 'Jump');
  write(button('fly'), P.fly ? 'Land' : 'Fly');
  button('fly').style.visibility = mayFly() && G.mode !== 'spectator' ? '' : 'hidden';
  button('drop').style.visibility = P.bar[P.sel] && G.mode !== 'spectator' ? '' : 'hidden';
  button('suit').hidden = !wornSuit()?.pw;
  button('mimic').hidden = !(P.worn || P.wearer || canCopySelf());
  write(button('mimic'), P.worn ? 'Take off' : P.wearer ? 'Let go' : 'Copy');
}
