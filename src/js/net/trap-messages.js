/*
 * The messages of typed traps (player/order-traps.js).
 *
 * What: what a friend's game asks the host for, and what the host answers.
 * How: from a client to the host:
 *     settrap { p [x, y, z], l [[step, seconds], ...] } or { a 'clear' }   put a trap down, or take all of mine away
 *   from the host:
 *     mytraps { to, l [[x, y, z], ...] }      where your own traps are. Nobody else is told
 *     sprung { to, n name, m kind of place, o 1 in a private dimension, p, l steps }   you stepped into somebody's trap
 * Exports: TRAP_REQUESTS, handleTrapRequest, handleTrapAnswer.
 * Careful: messages.js has checked that the sender is at least a member, and that an answer is from the host. Whether they have
 *   the power of the place they stand in is checked here.
 */
import { NET } from '../core/state.js';
import { cleanSteps } from '../data/trap-steps.js';
import { showOwnTraps } from '../entities/order-trap-look.js';
import { KIND_CODES } from '../player/ice-actions.js';
import { beSprung, clearTrapsOf, trapForPlayer } from '../player/order-traps.js';
import { orderPlaceOf } from '../world/order-place.js';
import { netSend } from './link.js';
import { mayOrderIn } from './snow-messages.js';

export const TRAP_REQUESTS = ['settrap'];
/** Shortest time between two traps of one friend, in milliseconds. */
const PAUSE = 400;
const MOST_SHOWN = 20;

const isSpot = (value) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
const toSpot = (value) => new THREE.Vector3(...value);

export function handleTrapRequest(from, message) {
  const sender = NET.others.get(from);
  if (!sender?.uid) {
    return;
  }
  const tell = (text) => netSend({ k: 'tell', to: from, t: text });
  if (message.a === 'clear') {
    tell(clearTrapsOf(sender.uid));
    return;
  }
  const place = orderPlaceOf(sender.uid, sender.p);
  const now = performance.now();
  if (
    !isSpot(message.p) ||
    !place ||
    sender.mode === 'spectator' ||
    !mayOrderIn(place.kind, sender) ||
    now - (sender.trapped ?? -1e9) < PAUSE
  ) {
    return;
  }
  sender.trapped = now;
  const who = { id: from, uid: sender.uid, p: sender.p, name: sender.name };
  tell(trapForPlayer(who, toSpot(message.p), message.l));
}

export function handleTrapAnswer(message) {
  if (message.to !== NET.me) {
    return;
  }
  if (message.k === 'mytraps' && Array.isArray(message.l)) {
    showOwnTraps(message.l.slice(0, MOST_SHOWN).filter(isSpot).map(toSpot));
  }
  const steps = message.k === 'sprung' ? cleanSteps(message.l) : [];
  if (steps.length && isSpot(message.p)) {
    beSprung({
      name: String(message.n || 'Somebody').slice(0, 16),
      kind: KIND_CODES[message.m] || 'frost',
      isPocket: !!message.o,
      p: toSpot(message.p),
      steps,
    });
  }
}
