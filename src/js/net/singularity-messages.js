/*
 * The messages of Singularity.
 *
 * What: what a friend's game may ask the host for, and what the host answers.
 * How: from a client to the host:
 *     brew { t peer id, l effect keys, n name }   a potion for this player, whom I am touching
 *     send { t peer id, p [x, y, z], n name }     send this player to one of my marks, if they sign for it
 *     signed { i number, v 1 or 0 }               I sign the contract you showed me, or refuse (anybody may send this)
 *     demon { t player id, v 1 or 0 }             make this player a Demon, or end it (the headmaster may end it too)
 *     foresaw { t peer id }                       this player tried to hit me, and I am behind them
 *     undemon {}                                  I was knocked out, or gave up being a Demon (anybody may send this)
 *   from the host:
 *     potion { to, l, n, b who from }   sent { to, p, n, b who from }   held { to, n who }
 *     demons { l: [[player id, name, seconds left], ...] }      all Demons, see player/demon.js
 *     contract { to, i number, n, b who from }     will you let them send you there? (player/contracts.js)
 *     demon { to, n who, v 1 or 0 }               you are one now, or not any more
 *     shaken { to, l peer ids }                   as for the storm power: your hits hurt these for a moment
 * Exports: SINGULARITY_REQUESTS, handleSingularityRequest, handleSingularityAnswer.
 * Careful: all but potions reach any player anywhere, and only a teleport can be refused, so the sender's claim on the power is all that protects
 *   them. It is checked against the host's own list (ownsPower), which only a headmaster's command can fill for this power. messages.js
 *   has already checked that the sender is at least a member, and that answers come from the host.
 */
import { WORLD_BOTTOM, WORLD_TOP } from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { G, NET } from '../core/state.js';
import { limitPotion } from '../data/effects.js';
import { MAX_LEVEL } from '../data/powers.js';
import { ownsPower } from '../player/claims.js';
import { receiveContract, settleContract } from '../player/contracts.js';
import { beDemon, readDemons, setDemon } from '../player/demon.js';
import { holdForPlayer, holdPlayer } from '../player/future-sight.js';
import { bePotioned, beSent, brewForPlayer, demonForPlayer, sendForPlayer } from '../player/singularity.js';

export const SINGULARITY_REQUESTS = ['brew', 'send', 'demon', 'foresaw', 'undemon', 'signed'];
/** Shortest time between two requests of one friend, in milliseconds. */
const PAUSE = { brew: 1500, send: 1000, demon: 300, foresaw: 250 };

const isPoint = (value) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
const text = (value, length) => String(value ?? '').slice(0, length);
/** How far away a place can be. player/movement.js keeps everybody inside the world, however big it is. */
const FURTHEST = 1e6;
const inside = ([x, y, z]) => [
  clamp(x, -FURTHEST, FURTHEST),
  clamp(y, WORLD_BOTTOM + 0.1, WORLD_TOP + 20),
  clamp(z, -FURTHEST, FURTHEST),
];

function tooSoon(sender, what) {
  const now = performance.now();
  sender.asked = sender.asked || {};
  if (now - (sender.asked[what] ?? -1e9) < PAUSE[what]) {
    return true;
  }
  sender.asked[what] = now;
  return false;
}

export function handleSingularityRequest(from, message, role) {
  const sender = NET.others.get(from);
  if (!sender?.uid) {
    return;
  }
  if (message.k === 'undemon') {
    setDemon(sender.uid, '', false, '', false);
    return;
  }
  if (message.k === 'signed') {
    settleContract(from, message.i, !!message.v);
    return;
  }
  if (message.k === 'demon' && !message.v) {
    if (role === 'headmaster' || ownsPower(sender, 'singularity')) {
      setDemon(message.t, '', false, sender.name);
    }
    return;
  }
  if (!ownsPower(sender, 'singularity') || sender.mode === 'spectator' || tooSoon(sender, message.k)) {
    return;
  }
  const who = { id: from, uid: sender.uid, name: sender.name };
  if (message.k === 'brew') {
    brewForPlayer(who, message.t, message.l, text(message.n, 40));
  }
  if (message.k === 'send' && isPoint(message.p)) {
    sendForPlayer(who, message.t, inside(message.p), text(message.n, 20));
  }
  if (message.k === 'demon' && sender.singular >= MAX_LEVEL) {
    demonForPlayer(who, message.t);
  }
  if (message.k === 'foresaw') {
    holdForPlayer(who, message.t);
  }
}

export function handleSingularityAnswer(message) {
  if (message.k === 'demons') {
    readDemons(message.l);
  }
  if (message.to !== NET.me || !G.on) {
    return;
  }
  const by = text(message.b, 16);
  if (message.k === 'potion' && limitPotion(message.l).length) {
    bePotioned(by, limitPotion(message.l), text(message.n, 40));
  }
  if (message.k === 'contract' && Number.isSafeInteger(message.i)) {
    receiveContract(message.i, by, text(message.n, 20));
  }
  if (message.k === 'sent' && isPoint(message.p)) {
    beSent(by, inside(message.p), text(message.n, 20));
  }
  if (message.k === 'held') {
    holdPlayer(text(message.n, 16));
  }
  if (message.k === 'demon') {
    beDemon(text(message.n, 16), !!message.v);
  }
}
