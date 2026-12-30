/*
 * The messages of the G moves of ice, Gloomroot and Thornbloom armor (player/gear-moves.js).
 *
 * What: what a friend's game asks the host for, and what the host tells everybody.
 * How: from a client to the host:
 *     gear { c creature id } or { p peer id }     trap this creature or player
 *     gearend { i number, v 1 to kill }           what happens to whoever I trapped
 *   From the host, to everybody:
 *     gearcage { i number, s kind, w who did it, n their name, t trapped peer or '', m name of the trapped one,
 *                f from, p to, d seconds until it closes, h height of the trapped one }
 *     gearfree { i number, v 1 when they are killed }
 * Exports: GEAR_REQUESTS, handleGearRequest, handleGearAnswer.
 * Careful: messages.js has checked that the sender is at least a member, and that an answer is from the host. Which suit
 *   the sender wears comes from their presence, not from the message.
 */
import { clamp } from '../core/utils.js';
import { NET } from '../core/state.js';
import { endGrip, gripForPlayer, judgeForPlayer, KINDS, receiveGrip } from '../player/gear-moves.js';

export const GEAR_REQUESTS = ['gear', 'gearend'];

export function handleGearRequest(from, message) {
  const sender = NET.others.get(from);
  if (message.k === 'gearend') {
    judgeForPlayer(from, message.i, !!message.v);
    return;
  }
  if (!sender?.uid || sender.mode === 'spectator') {
    return;
  }
  const who = { id: from, uid: sender.uid, p: sender.p.clone(), name: sender.name, suit: sender.a };
  gripForPlayer(who, { creature: message.c, player: message.p });
}

const isSpot = (value) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);

export function handleGearAnswer(message) {
  if (message.k === 'gearfree' && Number.isInteger(message.i)) {
    endGrip(message.i, !!message.v);
  }
  const { k, i, s, f, p, d, h } = message;
  if (
    k === 'gearcage' &&
    Number.isInteger(i) &&
    KINDS.includes(s) &&
    isSpot(f) &&
    isSpot(p) &&
    [d, h].every(Number.isFinite)
  ) {
    receiveGrip({
      ...message,
      n: String(message.n ?? '').slice(0, 24),
      m: String(message.m ?? '').slice(0, 24),
      d: clamp(d, 0, 4),
      h: clamp(h, 0.3, 8),
    });
  }
}
