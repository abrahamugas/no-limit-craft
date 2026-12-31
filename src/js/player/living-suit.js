/*
 * Items that are players: somebody whom Mimic turned into a suit or a weapon, worn or carried by somebody else.
 *
 * What: the living item goes along with its wearer, unseen and out of harm, and can put any effect of
 *   data/effects.js on them (O, ui/effect-box.js). There are three ways:
 *     the suit gets onto somebody (right click on them)   they get what the suit does and stay their own master.
 *                                                         They can take it off with L at any time
 *     somebody puts the suit on (right click on it)       the suit controls them: it walks, looks, jumps, hits, uses,
 *                                                         flies and uses the power on G
 *     somebody picks the weapon up (right click on it)    it is in their things and stays there, like any other
 *   The last two hold for ever ("bound"). They end when the wearer is knocked out, or when the item breaks: it is the
 *   only thing in the game with durability, DURABILITY hits. Only hits of other players on the wearer count,
 *   not those of creatures or of the wearer. Until a suit breaks it takes every hit, so its wearer can't be hurt by
 *   one. Lava, fire, poison, cold and falling out of the world still do what they always do. Once broken, the wearer
 *   is free for FREE_SECONDS and can press L. If they don't, it is whole again and holds them as before.
 *   The living item lets go with L or by changing back.
 *   A suit in control can give the wearer control back with T and stay on them, and take it again with T. All else
 *   stays as it is meanwhile: it takes their hits, gives effects, and can't be taken off.
 * How: P.worn = { id, n, key form key, suit, control, lent, hits left, free seconds, known } belongs to the wearer, P.wearer =
 *   { id, n, key, control, lent } to the item. lent: control is with the wearer for now.
 *   They agree with "wear" messages (net/mimic-messages.js):
 *     take   "I put you on", to the suit        on    "I am on you", to the wearer, who alone decides
 *     yes    { c 1 if it controls } and no, the answer   off   it is over, from either
 *     fx     { e effect key }, from the item             bash  "I hit you", from any player to the wearer
 *     broke  the item is broken, to the item             lend  { c 1 or 0 } the wearer has control for now, or no longer
 *   What the suit's keys say travels in its presence (field j), what happens once in "steer" messages.
 *   relay(action) stands at the start of hit(), use(), usePower() and toggleFly(): the suit's own go to the wearer,
 *   and those of a controlled wearer do nothing.
 * Exports: relay, isControlled, steering, isBound, wearPresence, useFriend, leaveSuit, lendControl, handleWear, handleSteer,
 *   stepLivingSuit, asSuit, bash, suitTakes, knockedOut, sendEffect, livingText.
 * Careful: everything the wearer does happens in their own browser with their own rank and permissions, so a suit
 *   can't do anything through them that they may not do. Commands, moves of powers and the hotbar stay theirs.
 *   Either side also ends it by itself when the other is gone or no longer says so in their presence.
 */
import { G, NET, P, S } from '../core/state.js';
import { tone } from '../core/audio.js';
import { EFFECTS, cleanEffects } from '../data/effects.js';
import { SUITS } from '../data/suits.js';
import { netSend } from '../net/link.js';
import { burst } from '../entities/particles.js';
import { say } from '../ui/log.js';
import { drawHud } from '../ui/hud.js';
import { POTION_SECONDS, giveEffects } from './effects.js';
import { gainItem, itemName, refreshBody } from './inventory.js';
import { canMimic } from './form.js';
import { buttonsDown, isSprinting, isTyping, keysDown, releaseInput } from './input.js';
import { usePower } from './powers.js';
import { toggleFly, unstickPlayer } from './status.js';
import { hit, use } from './tools.js';

export const DURABILITY = 200;
const FREE_SECONDS = 10;
/** Shortest time between two hits that count, and between two effects. */
const HIT_PAUSE = 0.15;
const EFFECT_PAUSE = 1.5;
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

/** Held by a living item that can't be taken off now. */
export const isBound = () => !!P.worn?.bound && !(P.worn.free > 0);
export const isControlled = () => isBound() && P.worn.control && !P.worn.lent;
/** I am a suit that moves its wearer just now. */
const isDriving = () => !!P.wearer?.control && !P.wearer.lent;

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
    if (isDriving()) {
      netSend({ k: 'steer', to: P.wearer.id, a: action });
    }
    return true;
  }
  return isControlled() && !acting;
}

// ---- presence ----

/** Fields j (whom I am on, and my keys) and k (which living item I have, its hits left and my seconds free). */
export function wearPresence() {
  if (!P.wearer) {
    const { worn } = P;
    return { j: 0, k: worn ? [worn.id, worn.hits, Math.ceil(Math.max(0, worn.free))] : 0 };
  }
  const row = [P.wearer.id];
  if (isDriving()) {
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
  return { j: row, k: 0 };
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
const isItem = () => ['a', 'w'].includes(P.form?.kind) && canMimic();

/** Right click on a friend. Returns true if it meant something. */
export function useFriend(friend) {
  const kind = friend.look[0];
  if (kind === 'a' || kind === 'w') {
    if (P.form) {
      say('Change back first. Say \u201cchange back\u201d.');
    } else if (P.worn) {
      say('Something alive has hold of you already.');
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
  !['a', 'w'].includes(friend.look[0]) ||
  friend.p.distanceTo(P.p) > REACH;

/** bound: they put it on or picked it up themselves. */
function putOn(friend, bound) {
  const key = friend.look;
  const suit = key[0] === 'a' ? key.slice(2) : null;
  const control = bound && !!suit;
  P.worn = {
    id: friend.id,
    n: friend.name,
    key,
    suit,
    bound,
    control,
    known: !!suit,
    hits: DURABILITY,
    pause: 0,
    free: 0,
    quiet: 0,
  };
  if (!suit) {
    // Just like any other weapon: who it is shows only once it does something.
    P.worn.had = P.bar.includes(key);
    gainItem(key, 1);
    tone(520, 0.12, 'triangle', 900);
    say(`You picked up: ${itemName(key)}.`);
    return;
  }
  refreshBody();
  if (control) {
    releaseInput();
  }
  burst(P.p, COLORS, 40, 5);
  tone(320, 0.35, 'sine', 900);
  const power = SUITS[suit].pw && !control ? ' Press G to use the power.' : '';
  say(
    control
      ? `This suit is alive! ${friend.name} is in it and controls you. It takes every hit for you until other players have hit it ${DURABILITY} times.`
      : `${friend.name} is your ${SUITS[suit].n} now and gives you what it can do.${power} Press L to take it off.`,
  );
}

/** The living weapon is no longer among my things. `had`: another one was on the hotbar before. */
function dropItem(key, had) {
  if (P.inv[key] > 1) {
    P.inv[key]--;
  } else {
    delete P.inv[key];
    if (!had) {
      P.bar = P.bar.map((held) => (held === key ? null : held));
    }
  }
  drawHud();
}

function endWorn(message) {
  if (isControlled()) {
    releaseInput();
  }
  const { key, suit, had } = P.worn;
  P.worn = null;
  if (!suit) {
    dropItem(key, had);
  }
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
    if (isBound()) {
      if (P.worn.known) {
        say(`It holds on tight. ${P.worn.hits} more hits by other players break it.`);
      }
      return;
    }
    netSend({ k: 'wear', to: P.worn.id, a: 'off' });
    endWorn(`You got rid of ${P.worn.n}.`);
  }
}

/** T: as a suit in control of its wearer, give them control or take it back. Nothing for anybody else. */
export function lendControl() {
  const { wearer } = P;
  if (!wearer?.control) {
    return;
  }
  wearer.lent = !wearer.lent;
  netSend({ k: 'wear', to: wearer.id, a: 'lend', c: wearer.lent ? 1 : 0 });
  tone(wearer.lent ? 520 : 320, 0.2, 'sine', 700);
  drawHud();
  say(
    wearer.lent
      ? `${wearer.n} is in control now. You are still on them. Press T to take control back.`
      : `You control ${wearer.n} again. Press T to give control back.`,
  );
}

/** My suit gave me control, or took it back. */
function takeLoan(lent) {
  const { worn } = P;
  if (!worn.control || !!worn.lent === lent) {
    return;
  }
  worn.lent = lent;
  // Neither what the suit held nor what I held may go on by itself.
  releaseInput();
  tone(lent ? 520 : 320, 0.2, 'sine', 700);
  say(
    lent
      ? `${worn.n} lets you move: you are in control. The suit is still on you, and ${worn.n} can take control back.`
      : `${worn.n} controls you again.`,
  );
}

// ---- breaking it ----

/** Another player hit the living item that holds me. */
function wearDown() {
  const { worn } = P;
  if (!isBound() || worn.pause > 0) {
    return;
  }
  worn.pause = HIT_PAUSE;
  worn.hits--;
  if (worn.hits > 0) {
    return;
  }
  worn.free = FREE_SECONDS;
  worn.known = true;
  releaseInput();
  burst(P.p, COLORS, 60, 6);
  tone(900, 0.4, 'square', 120);
  netSend({ k: 'wear', to: worn.id, a: 'broke' });
  say(`${itemName(worn.key)} broke! Press L in the next ${FREE_SECONDS} seconds to get rid of ${worn.n}.`);
}

/** Something is about to hurt me. True when the living suit takes it instead. Another player's hit wears it down. */
export function suitTakes(from) {
  const blocks = isBound() && !!P.worn.suit && from !== 'touch';
  if (from === 'player') {
    wearDown();
  }
  return blocks;
}

/** I hit a friend: that wears down what holds them. */
export function bash(friend) {
  if (friend.wears) {
    netSend({ k: 'wear', to: friend.id, a: 'bash' });
  }
}

/** The local player was knocked out, which sets them free. */
export function knockedOut() {
  if (P.worn?.bound) {
    netSend({ k: 'wear', to: P.worn.id, a: 'off' });
    endWorn(`You were knocked out, so ${P.worn.n} has lost you. You are free!`);
  }
}

// ---- effects ----

let effectPause = 0;

/** The living item puts an effect on its wearer. */
export function sendEffect(key) {
  if (!P.wearer) {
    return;
  }
  if (effectPause > 0) {
    say('Wait a moment before the next effect.');
    return;
  }
  effectPause = EFFECT_PAUSE;
  netSend({ k: 'wear', to: P.wearer.id, a: 'fx', e: key });
  say(`You gave ${P.wearer.n}: ${EFFECTS[key].n}.`);
}

function takeEffect(key) {
  const { worn } = P;
  if (!(worn.free > 0) && !(worn.fxPause > 0) && cleanEffects([key]).length) {
    // A little less than the sender waits, because messages don't arrive evenly.
    worn.fxPause = EFFECT_PAUSE / 2;
    worn.known = true;
    say(`${worn.n} is your ${itemName(worn.key)} and gave you: ${EFFECTS[key].n}.`);
    giveEffects([key], POTION_SECONDS, worn.n);
  }
}

/** A line for the corner of the screen, or an empty text. */
export function livingText() {
  const { worn, wearer } = P;
  if (worn?.bound && worn.known) {
    return worn.free > 0
      ? `Free for ${Math.ceil(worn.free)} s`
      : `${itemName(worn.key)}: ${worn.hits} of ${DURABILITY} hits left`;
  }
  if (!wearer) {
    return '';
  }
  const [hits, free] = NET.others.get(wearer.id)?.durability || [DURABILITY, 0];
  const state = free ? `broken for ${free} s` : `${hits} of ${DURABILITY} hits left`;
  return `With ${wearer.n}${wearer.bound ? ', ' + state : ''}\nO: give an effect${wearer.control ? `\nT: ${wearer.lent ? 'take' : 'give back'} control` : ''}`;
}

/** A "wear" message for me. */
export function handleWear(from, { a: action, c: control, e: effect }) {
  const friend = NET.others.get(from);
  if (!friend) {
    return;
  }
  const isAnswer = asked?.id === from;
  if (action === 'bash') {
    wearDown();
  }
  if (action === 'fx' && P.worn?.id === from) {
    takeEffect(effect);
  }
  if (action === 'lend' && P.worn?.id === from) {
    takeLoan(!!control);
  }
  if (action === 'broke' && P.wearer?.id === from) {
    say(`You broke! ${friend.name} can get away for ${FREE_SECONDS} seconds.`);
  }
  if (action === 'take') {
    if (isItem() && !P.wearer) {
      getOnto(friend);
    } else {
      netSend({ k: 'wear', to: from, a: 'no' });
    }
  }
  if (action === 'on') {
    if (refuses(friend) || (!isAnswer && (P.fx.unworn > 0 || friend.look[0] !== 'a'))) {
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
    if (!isItem() || P.wearer) {
      netSend({ k: 'wear', to: from, a: 'off' });
      return;
    }
    const isWeapon = P.form.kind === 'w';
    P.wearer = {
      id: from,
      n: friend.name,
      key: P.form.key,
      bound: !!control,
      control: !!control && !isWeapon,
      quiet: 0,
    };
    releaseInput();
    tone(320, 0.35, 'sine', 900);
    say(
      isWeapon
        ? `${friend.name} picked you up! You are in their things now. Press O to give them an effect. Press L to let go.`
        : control
          ? `${friend.name} put you on, and now you control them! Walk, look, jump, hit and use things as always. Press T to give them control and stay on them, and T again to take it back. Press O to give them an effect. Press L to let go.`
          : `${friend.name} is wearing you and can do what you can. Press O to give them an effect. Press L to let go.`,
    );
  }
  if (action === 'off') {
    if (P.worn?.id === from) {
      endWorn(`${P.worn.n} let go of you.`);
    } else if (P.wearer?.id === from) {
      endWearer(`${friend.name} got away from you.`);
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
  const stillItem = isItem() && P.form.key === P.wearer.key && G.mode !== 'spectator';
  if (!stillItem || !friend || isOver(P.wearer, friend.wears === NET.me, dt)) {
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
  const isGone = !friend || friend.look !== worn.key;
  if (isGone || P.form || P.turned || G.mode === 'spectator' || isOver(worn, friend.on === NET.me, dt)) {
    if (friend) {
      netSend({ k: 'wear', to: worn.id, a: 'off' });
    }
    endWorn(`${worn.n} has lost hold of you.`);
    return;
  }
  worn.pause -= dt;
  worn.fxPause = (worn.fxPause || 0) - dt;
  if (worn.free > 0) {
    worn.free -= dt;
    if (worn.free <= 0) {
      worn.hits = DURABILITY;
      releaseInput();
      say(`Too late: the ${itemName(worn.key)} is whole again and has hold of you.`);
    }
    return;
  }
  if (!isControlled() || !friend.steer) {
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
  effectPause -= dt;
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
