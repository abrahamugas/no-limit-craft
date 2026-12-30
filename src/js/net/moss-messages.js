/*
 * The messages about players in Gloomroot's moss.
 *
 * What: how a friend is trapped, turns into a servant and gets free again (entities/servants.js).
 * How: from the host to one player:
 *     mossed { c cell, t trap, p pin, n name }   it did, and you are held here
 *     body { i creature id, n name }          you are a servant and look through this creature
 *     free { w 1 let go, 0 broken }           you are yourself again
 *   from a client to the host:
 *     turned {}    my time is over
 *     snared {}    only for a host with an older copy of the game, who asks with snare { n } before the cage grows
 *   Asking for it is `grow { p peer id }`, with the other Gloomroot messages (net/messages.js).
 * Exports: handleMossAnswer, handleMossReport.
 * Careful: a report names nobody. The host knows itself whose moss it is, and checks that it really holds them.
 */
import { NET } from '../core/state.js';
import { netSend } from './link.js';
import { turnPlayer } from '../entities/servants.js';
import { beFree, beMossed, beTurned } from '../player/corruption.js';

export function handleMossAnswer(message) {
  if (message.to !== NET.me) {
    return;
  }
  const name = String(message.n || 'Somebody').slice(0, 16);
  if (message.k === 'snare') {
    netSend({ k: 'snared' });
  }
  const pin = Array.isArray(message.p) && message.p.length === 3 && message.p.every(Number.isFinite);
  if (message.k === 'mossed' && pin && Number.isSafeInteger(message.c) && Number.isSafeInteger(message.t)) {
    beMossed({ cell: message.c, trap: message.t, pin: new THREE.Vector3(...message.p), name });
  }
  if (message.k === 'body' && Number.isSafeInteger(message.i)) {
    beTurned(message.i, name);
  }
  if (message.k === 'free') {
    beFree(message.w ? 1 : 0);
  }
}

/** Host: also visitors report, because anybody can be trapped. */
export function handleMossReport(from, message) {
  const sender = NET.others.get(from);
  if (!sender) {
    return;
  }
  if (message.k === 'turned') {
    turnPlayer(from, sender.to.clone(), sender.yaw);
  }
}
