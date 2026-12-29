/*
 * A suit that is a player: somebody whom Mimic turned into a suit, worn by somebody else.
 *
 * What: the wearer gets everything the suit does. The suit goes along with them, unseen and out of harm.
 *   If the suit got onto the wearer (right click on them), the wearer stays their own master. If the wearer put it on
 *   (right click on the suit), the suit controls them: it walks, looks, jumps, hits, uses, flies and uses the
 *   power on G. The wearer can take it off with L, a controlling one only after CONTROL_SECONDS. The suit lets go
 *   with L or by changing back.
 * How: P.worn = { id, n, suit, control, time } belongs to the wearer, P.wearer = { id, n, suit, control } to the suit.
 *   They agree with "wear" messages (net/mimic-messages.js):
 *     take   "I put you on", to the suit        on    "I am on you", to the wearer, who alone decides
 *     yes    { c 1 if it controls } and no, the answer   off   it is over, from either
 *   What the suit's keys say travels in its presence (field j), what happens once in "steer" messages.
 *   relay(action) stands at the start of hit(), use(), usePower() and toggleFly(): the suit's own go to the wearer,
 *   and those of a controlled wearer do nothing.
 * Exports: relay, isControlled, steering, wearPresence, useFriend, leaveSuit, handleWear, handleSteer,
 *   stepLivingSuit, asSuit.
 * Careful: everything the wearer does happens in their own browser with their own rank and permissions, so a suit
 *   can't do anything through them that they may not do. Commands, moves of powers and the hotbar stay theirs.
 *   Either side also ends it by itself when the other is gone or no longer says so in their presence.
 */
import { G, NET, P, S } from '../core/state.js';
import { tone } from '../core/audio.js';
import { SUITS } from '../data/suits.js';
import { netSend } from '../net/link.js';
import { burst } from '../entities/particles.js';
import { say } from '../ui/log.js';
import { drawHud } from '../ui/hud.js';
import { refreshBody } from './inventory.js';
import { canMimic } from './form.js';
import { buttonsDown, isSprinting, isTyping, keysDown, releaseInput } from './input.js';
import { usePower } from './powers.js';
import { toggleFly, unstickPlayer } from './status.js';
import { hit, use } from './tools.js';

const CONTROL_SECONDS = 10;
/** So long a suit can't get onto somebody again who took one off. */
const PAUSE_SECONDS = 10;
const REACH = 16;
/** So long the other one's presence may disagree. */
const PATIENCE = 6;
const ASK_SECONDS = 6;
const COLORS = ['#c08ae0', '#f2d5ff', '#ffffff'];

/** Bits of what the suit's keys say. */
const UP = 1;
const DOWN = 2;
const RUN = 4;
const HIT = 8;
const USE = 16;

/** Whom I asked: { id, left seconds }. A suit answers what I put on, a wearer what I got onto. */
let asked = null;
/** The wearer's buttons are pressed by the suit just now. */
let acting = false;

export const isControlled = () => !!P.worn?.control;

/** Run something of a controlled wearer on behalf of the suit. */
export function asSuit(action) {
  acting = true;
  try {
    action();
  } finally {
    acting = false;
  }
}

/** True when `action` is not for this player to do now. */
export function relay(action) {
  if (P.wearer) {
    if (P.wearer.control) {
      netSend({ k: 'steer', to: P.wearer.id, a: action });
    }
    return true;
  }
  return isControlled() && !acting;
}

// ---- presence ----

/** Fields j (whom I am on, and my keys) and k (which suit I wear). */
export function wearPresence() {
  if (!P.wearer) {
    return { j: 0, k: P.worn?.id || '' };
  }
  const row = [P.wearer.id];
  if (P.wearer.control) {
    const held = (...codes) => (!isTyping() && codes.some((code) => keysDown[code]) ? 1 : 0);
    const bits =
      (held('Space') && UP) |
      (held('ShiftLeft', 'ShiftRight') && DOWN) |
      (!isTyping() && isSprinting(false) && RUN) |
      ((held('KeyQ') || buttonsDown[0]) && HIT) |
      (buttonsDown[2] && USE);
    row.push(
      held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'),
      held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'),
      bits,
      +P.yaw.toFixed(2),
      +P.pitch.toFixed(2),
    );
  }
  return { j: row, k: '' };
}

/** What the suit wants a controlled wearer to do: { forward, strafe, up, down, run }, or null. */
export function steering() {
  if (!isControlled()) {
    return null;
  }
  const [forward, strafe, bits] = NET.others.get(P.worn.id)?.steer || [0, 0, 0];
  return { forward, strafe, up: !!(bits & UP), down: !!(bits & DOWN), run: !!(bits & RUN) };
}

// ---- getting on and off ----

const isSuit = () => P.form?.kind === 'a' && canMimic();

/** Right click on a friend. Returns true if it meant something. */
export function useFriend(friend) {
  const kind = friend.look[0];
  if (kind === 'w') {
    say(`That one won\u2019t come along. You found ${friend.name}!`);
    netSend({ k: 'wear', to: friend.id, a: 'found' });
    return true;
  }
  if (kind === 'a') {
    if (P.form) {
      say('Change back first. Say \u201cchange back\u201d.');
    } else if (P.worn) {
      say('You are wearing a living suit already.');
    } else {
      asked = { id: friend.id, left: ASK_SECONDS };
      netSend({ k: 'wear', to: friend.id, a: 'take' });
    }
    return true;
  }
  if (isSuit()) {
    getOnto(friend);
    return true;
  }
  return false;
}

function getOnto(friend) {
  asked = { id: friend.id, left: ASK_SECONDS };
  netSend({ k: 'wear', to: friend.id, a: 'on' });
}

/** Why a suit can't go onto me now, or false. */
const refuses = (friend) =>
  !G.on ||
  G.mode === 'spectator' ||
  !!(P.form || P.worn || P.wearer || P.turned || P.gold) ||
  friend.look[0] !== 'a' ||
  friend.p.distanceTo(P.p) > REACH;

function putOn(friend, control) {
  const suit = friend.look.slice(2);
  P.worn = { id: friend.id, n: friend.name, suit, control, time: 0, quiet: 0 };
  refreshBody();
  if (control) {
    releaseInput();
  }
  burst(P.p, COLORS, 40, 5);
  tone(320, 0.35, 'sine', 900);
  const power = SUITS[suit].pw && !control ? ' Press G to use the power.' : '';
  say(
    control
      ? `This suit is alive! ${friend.name} is in it and controls you. After ${CONTROL_SECONDS} seconds, press L to take it off.`
      : `${friend.name} is your ${SUITS[suit].n} now and gives you what it can do.${power} Press L to take it off.`,
  );
}

function endWorn(message) {
  if (isControlled()) {
    releaseInput();
  }
  P.worn = null;
  P.fx.unworn = PAUSE_SECONDS;
  refreshBody();
  burst(P.p, COLORS, 30, 4);
  say(message);
}

function endWearer(message) {
  P.wearer = null;
  P.v.set(0, 0, 0);
  unstickPlayer();
  P.fx.safe = 1.5;
  drawHud();
  say(message);
}

/** L: take the suit off, or let go of whoever wears you. Nothing for anybody else. */
export function leaveSuit() {
  if (P.wearer) {
    netSend({ k: 'wear', to: P.wearer.id, a: 'off' });
    endWearer(`You let go of ${P.wearer.n}.`);
  } else if (P.worn) {
    const wait = P.worn.control ? Math.ceil(CONTROL_SECONDS - P.worn.time) : 0;
    if (wait > 0) {
      say(`It holds on tight. You can take it off in ${wait} seconds.`);
      return;
    }
    netSend({ k: 'wear', to: P.worn.id, a: 'off' });
    endWorn('You took the living suit off.');
  }
}

/** A "wear" message for me. */
export function handleWear(from, { a: action, c: control }) {
  const friend = NET.others.get(from);
  if (!friend) {
    return;
  }
  const isAnswer = asked?.id === from;
  if (action === 'found' && P.form?.kind === 'w') {
    say(`${friend.name} tried to pick you up, so they know it is you!`);
  }
  if (action === 'take') {
    if (isSuit() && !P.wearer) {
      getOnto(friend);
    } else {
      netSend({ k: 'wear', to: from, a: 'no' });
    }
  }
  if (action === 'on') {
    if (refuses(friend) || (!isAnswer && P.fx.unworn > 0)) {
      netSend({ k: 'wear', to: from, a: 'no' });
      return;
    }
    asked = null;
    putOn(friend, isAnswer);
    netSend({ k: 'wear', to: from, a: 'yes', c: isAnswer ? 1 : 0 });
  }
  if (action === 'no' && isAnswer) {
    asked = null;
    say(`That doesn\u2019t work with ${friend.name} right now.`);
  }
  if (action === 'yes' && isAnswer) {
    asked = null;
    if (!isSuit() || P.wearer) {
      netSend({ k: 'wear', to: from, a: 'off' });
      return;
    }
    P.wearer = { id: from, n: friend.name, suit: P.form.id, control: !!control, quiet: 0 };
    releaseInput();
    tone(320, 0.35, 'sine', 900);
    say(
      control
        ? `${friend.name} put you on, and now you control them! Walk, look, jump, hit and use things as always. Press L to let go.`
        : `${friend.name} is wearing you and can do what you can. Press L to let go.`,
    );
  }
  if (action === 'off') {
    if (P.worn?.id === from) {
      endWorn('The living suit let go of you.');
    } else if (P.wearer?.id === from) {
      endWearer(`${friend.name} took you off.`);
    }
  }
}

const ACTIONS = { hit, use, power: usePower, fly: toggleFly };

/** The suit that controls me did something. */
export function handleSteer(from, { a: action }) {
  if (isControlled() && P.worn.id === from && Object.hasOwn(ACTIONS, action)) {
    asSuit(ACTIONS[action]);
  }
}

// ---- every frame ----

/** Has the other one stopped saying that we belong together? */
function isOver(link, agrees, dt) {
  link.quiet = agrees ? 0 : link.quiet + dt;
  return link.quiet > PATIENCE;
}

function stepWearer(dt) {
  const friend = NET.others.get(P.wearer.id);
  const stillSuit = isSuit() && P.form.id === P.wearer.suit && G.mode !== 'spectator';
  if (!stillSuit || !friend || isOver(P.wearer, friend.wears === NET.me, dt)) {
    if (friend) {
      netSend({ k: 'wear', to: friend.id, a: 'off' });
    }
    endWearer(`You are no longer on ${P.wearer.n}.`);
    return;
  }
  // From behind, or the wearer would be in the way.
  S.third = true;
  P.p.copy(friend.p);
  P.v.set(0, 0, 0);
}

function stepWorn(dt) {
  const { worn } = P;
  const friend = NET.others.get(worn.id);
  const isGone = !friend || friend.look !== 'a:' + worn.suit;
  if (isGone || P.form || P.turned || G.mode === 'spectator' || isOver(worn, friend.on === NET.me, dt)) {
    if (friend) {
      netSend({ k: 'wear', to: worn.id, a: 'off' });
    }
    endWorn('The living suit is gone.');
    return;
  }
  worn.time += dt;
  if (!worn.control || !friend.steer) {
    return;
  }
  const [, , bits, yaw, pitch] = friend.steer;
  const turn = Math.min(1, dt * 14);
  P.yaw += Math.atan2(Math.sin(yaw - P.yaw), Math.cos(yaw - P.yaw)) * turn;
  P.pitch += (pitch - P.pitch) * turn;
  for (const [button, bit] of [
    [0, HIT],
    [2, USE],
  ]) {
    if (!(bits & bit)) {
      delete buttonsDown[button];
    } else if (!buttonsDown[button]) {
      buttonsDown[button] = 1;
      // use() itself came as a message, this only repeats it.
      buttonsDown.t = 0.3;
    }
  }
}

export function stepLivingSuit(dt) {
  if (asked) {
    asked.left -= dt;
    if (asked.left < 0) {
      asked = null;
    }
  }
  if (P.wearer) {
    stepWearer(dt);
  }
  if (P.worn) {
    stepWorn(dt);
  }
}
