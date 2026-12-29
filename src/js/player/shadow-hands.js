/*
 * The shadow hands of the shadow power, and what you can tell them.
 *
 * What: Z calls a crowd of dark hands out of the ground where you look. "hands, attack the zombies", "hands, come
 *   back" and "send my hands away" give them orders, and so does punching one (ui/task-box.js).
 * How: the host or single player does it at once; a friend's game asks with a message (net/shadow-messages.js). The
 *   ...ForPlayer() functions do the work for anybody. Orders are read with the patterns for golems
 *   (player/gloomroot.js) after putting "golems" for "hands", so both understand the same words.
 *   What the hands do is in entities/shadow-hands.js.
 * Exports: shadowHands, handOrder, handTask, giveHandOrder, sendHandTask, raiseHandsForPlayer, handOrderForPlayer,
 *   handTaskForPlayer.
 * Careful: a sentence only counts as a task for them while you have some, because "make hands of stone" is an
 *   ordinary command.
 */
import { E, NET } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { netSend } from '../net/link.js';
import { assignTask } from '../commands/guardian-tasks.js';
import { tellPlayer } from '../entities/guardians.js';
import { callHands, dismissHands, handsOf, isHand, raiseHands } from '../entities/shadow-hands.js';
import { CANCELED, isCanceled } from '../world/domain-rule.js';
import { say } from '../ui/log.js';
import { creaturesNear, spotAhead } from './casting.js';
import { LETS_GO, golemOrder, localWho, namedTask } from './gloomroot.js';

const REACH = 40;
const GRAB = 4.5;
const HANDS = /\b(?:shadow |dark )?hands?\b/i;
const ORDERS = { call: callHands, leave: dismissHands };

/** Z. */
export function shadowHands({ hit, look }) {
  const spot = spotAhead(REACH);
  look('field', spot, { s: 5, d: 1.5 });
  look('spikes', spot, { v: new THREE.Vector3(0, 0, 1), s: 4 });
  // Coming up, they grab whatever stands there, a teacher too.
  hit(creaturesNear(spot, GRAB), { from: spot });
  if (NET.client) {
    netSend({ k: 'hands', p: spot.toArray().map((value) => +value.toFixed(1)) });
  } else {
    raiseHandsForPlayer(localWho(), spot);
  }
}

export const raiseHandsForPlayer = (who, spot) => tellPlayer(who.id, raiseHands(who.uid, spot));

const asGolems = (text) => (HANDS.test(text) ? text.replace(HANDS, 'golems') : '');
const haveHands = () => E.mobs.some((creature) => creature.owner === playerId() && isHand(creature));

/** "hands, come back", "send my hands away": call, leave, or undefined. */
export function handOrder(text) {
  const order = haveHands() ? golemOrder(asGolems(text)) : '';
  return Object.hasOwn(ORDERS, order) ? order : undefined;
}

/** "hands, attack the zombies": the task in it, or null. */
export const handTask = (raw) => (haveHands() ? namedTask(asGolems(raw)) : null);

export function handOrderForPlayer(who, order) {
  if (Object.hasOwn(ORDERS, order)) {
    tellPlayer(who.id, ORDERS[order](who.uid, who.p));
  }
}

export function giveHandOrder(order) {
  if (isCanceled() && !LETS_GO.includes(order)) {
    say(CANCELED);
    return;
  }
  if (NET.client) {
    netSend({ k: 'handorder', c: order });
  } else {
    handOrderForPlayer(localWho(), order);
  }
}

export function handTaskForPlayer(who, creatureId, text, both) {
  const own = handsOf(who.uid);
  const told = both ? own : own.filter((hand) => hand.id === creatureId);
  const answer = told.length
    ? assignTask(told, text, who, both)
    : 'Those hands are gone. Press Z for new ones.';
  if (answer) {
    tellPlayer(who.id, answer);
  }
}

/** What the task box and "hands, ..." send. */
export function sendHandTask(creatureId, text, both) {
  if (isCanceled()) {
    say(CANCELED);
    return;
  }
  if (NET.client) {
    netSend({ k: 'handtask', i: creatureId, t: text.slice(0, 200), b: both ? 1 : 0 });
  } else {
    handTaskForPlayer(localWho(), creatureId, text, both);
  }
}
