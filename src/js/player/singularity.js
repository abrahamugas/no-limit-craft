/*
 * Singularity: potions, marks, seeing hits before they land, and Demons.
 *
 * What: the headmaster's power over every player in the world.
 *     Z  Potion Table        any potion you can put into words. Your own you drink at once. One for somebody else is
 *                            brewed while they are within BREW_REACH, and then you have to touch or punch them
 *     X  Marked Teleporter   name a spot, and send anyone to any of your spots
 *     C  Future Sight        player/future-sight.js
 *     H  Demon               player/demon.js
 * How: Z, X and H open a box (ui/singularity-boxes.js), which calls brew(), sendTo() or makeDemon() here with a player
 *   from findPlayer(). In your own world, or as the host, that is done at once by the ...ForPlayer() functions. A friend's
 *   game asks the host (net/singularity-messages.js), who checks that they have the power and runs the same functions.
 *   The one it is for hears from the host and does it in their own game: bePotioned(), beSent().
 *   A potion for somebody else waits in P.vial, { potion, id, name }, for VIAL_SECONDS (P.fx.vial). stepVial() gives it
 *   to them when you walk into them, and splash() when you punch them (player/tools.js). The host checks that you are
 *   next to them (GIVE_REACH, which leaves room for a slow connection).
 *   P.marks is the list of spots, { n name, p [x, y, z], d dimension }. It is saved like your powers.
 * Exports: MOST_MARKS, findPlayer, playersHere, brew, tooFar, stepVial, splash, vialText, sendTo, makeDemon,
 *   brewForPlayer, sendForPlayer, demonForPlayer,
 *   bePotioned, beSent, marksHere, addMark, removeMark, findMark, cleanMarks, singularityLevel.
 *   Sending somebody else needs a contract that they sign for each time (player/contracts.js).
 *   A domain stops every teleport: from, to and inside it, also for its maker (world/domain-rule.js).
 * Careful: nobody can refuse a potion or a Demon, not even the headmaster or somebody with the energy eye. The owner of
 *   the game chose that. So it doesn't go through player/eye.js. Only ghosts (spectators) are left alone.
 */
import { G, NET, P, W } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { DIMENSIONS } from '../data/dimensions.js';
import { EFFECTS, limitPotion } from '../data/effects.js';
import { MAX_LEVEL } from '../data/powers.js';
import { everyone, netSend, nickname, otherPlayers } from '../net/link.js';
import { burst } from '../entities/particles.js';
import { tellPlayer } from '../entities/guardians.js';
import { CANCELED, NO_TELEPORT, inDomain, isCanceled } from '../world/domain-rule.js';
import { say } from '../ui/log.js';
import { findPower, gainXp, startWait } from './abilities.js';
import { hasStandingContract, offerContract } from './contracts.js';
import { isDemon, setDemon } from './demon.js';
import { POTION_SECONDS, giveEffects } from './effects.js';
import { unstickPlayer } from './status.js';
import { endRide } from './storm.js';

export const MOST_MARKS = 12;
/** How near somebody has to be when you brew a potion for them. */
export const BREW_REACH = 30;
export const VIAL_SECONDS = 30;
/** Walking into somebody: this near sideways, and this much higher or lower. */
const TOUCH = 1.4;
const TOUCH_HEIGHT = 2.2;
const GIVE_REACH = 10;
/** The huge move only exists at level 10, where waits are 0.6 of this: 36 seconds. */
const DEMON_WAIT = 60;
const COLORS = ['#e9dcff', '#8a6bff', '#1b1030'];
const POINTS = 3;

const ownPower = () => findPower({ key: 'singularity' });
export const singularityLevel = () => ownPower()?.level || 0;

// ---- who and where ----

/** Everybody it can be used on: { id, uid, name, mode }, yourself first. */
export const playersHere = () => [
  { id: NET.me, uid: playerId(), name: nickname(), mode: G.mode },
  ...otherPlayers().map(({ id, uid, name, mode }) => ({ id, uid, name, mode })),
];

const plain = (text) =>
  String(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');

/** The entry that the words mean: the same name, or the only one that starts with them. */
function byName(list, words, nameOf) {
  const wanted = plain(words);
  const exact = list.find((entry) => plain(nameOf(entry)) === wanted);
  const starting = list.filter((entry) => wanted && plain(nameOf(entry)).startsWith(wanted));
  return exact || (starting.length === 1 ? starting[0] : null);
}

/** A player by name. Nothing typed, "me" and "myself" mean yourself. Null when nobody fits. */
export function findPlayer(words) {
  const players = playersHere();
  return /^(me|myself|i|self)?$/.test(plain(words)) ? players[0] : byName(players, words, ({ name }) => name);
}

export const marksHere = () => P.marks.filter((mark) => mark.d === W.dimension);
export const findMark = (words) => byName(marksHere(), words, ({ n }) => n);

/** Marking a second spot with the same name moves it. Returns the message to show. */
export function addMark(name, p) {
  const n = String(name).replace(/\s+/g, ' ').trim().slice(0, 20) || `Spot ${P.marks.length + 1}`;
  const others = P.marks.filter((mark) => mark.d !== W.dimension || plain(mark.n) !== plain(n));
  if (others.length >= MOST_MARKS) {
    return `You have ${MOST_MARKS} spots. Forget one first.`;
  }
  P.marks = [...others, { n, p: p.toArray().map((value) => +value.toFixed(2)), d: W.dimension }];
  burst(p, COLORS, 30, 4);
  tone(500, 0.4, 'triangle', 1000);
  return `\u201c${n}\u201d is marked. Press X to send somebody there.`;
}

export const removeMark = (mark) => (P.marks = P.marks.filter((other) => other !== mark));

/** Check a saved list. */
export const cleanMarks = (list) =>
  (Array.isArray(list) ? list : [])
    .filter(
      (mark) =>
        mark &&
        Array.isArray(mark.p) &&
        mark.p.length === 3 &&
        mark.p.every(Number.isFinite) &&
        (mark.d === 'home' || Object.hasOwn(DIMENSIONS, mark.d)),
    )
    .slice(0, MOST_MARKS)
    .map(({ n, p, d }) => ({ n: String(n).slice(0, 20), p, d }));

// ---- using it ----

/** After something was really done: the waiting time and points. */
function used(slot, wait) {
  const owned = ownPower();
  if (owned) {
    startWait(owned, slot, wait * (1.1 - owned.level * 0.05));
    gainXp(owned, POINTS);
  }
}

const me = () => ({ id: NET.me, uid: playerId(), name: nickname() });

function give(potion, peerId) {
  if (NET.client) {
    netSend({ k: 'brew', t: peerId, l: potion.effects, n: potion.n.slice(0, 40) });
  } else {
    brewForPlayer(me(), peerId, potion.effects, potion.n);
  }
}

/** Somebody else who is too far away to brew a potion for. */
export const tooFar = ({ id }) => id !== NET.me && !(NET.others.get(id)?.p.distanceTo(P.p) <= BREW_REACH);

/** Z: potion { n, effects } for a player of playersHere(). For somebody else it waits in your hand. */
export function brew(potion, player) {
  if (isCanceled()) {
    say(CANCELED);
    return;
  }
  if (player.id === NET.me) {
    give(potion, player.id);
  } else {
    P.vial = { potion, id: player.id, name: player.name };
    P.fx.vial = VIAL_SECONDS;
    say(`The potion of ${potion.n} is in your hand. Touch or punch ${player.name} to give it to them.`);
  }
  used(0, 4);
}

function emptyHand() {
  P.vial = null;
  P.fx.vial = 0;
}

/** You punched this friend. True when that gave them the potion. */
export function splash(friend) {
  if (!(P.fx.vial > 0) || isCanceled() || P.vial?.id !== friend.id) {
    return false;
  }
  const { potion } = P.vial;
  emptyHand();
  burst(friend.p.clone().setY(friend.p.y + 1), COLORS, 20, 4);
  give(potion, friend.id);
  return true;
}

/** Every frame: walking into them is enough. */
export function stepVial() {
  if (!P.vial) {
    return;
  }
  const { potion, id, name } = P.vial;
  const friend = NET.others.get(id);
  if (!friend || !(P.fx.vial > 0)) {
    emptyHand();
    say(
      friend ? `The potion of ${potion.n} has gone flat.` : `${name} has left, so you pour the potion away.`,
    );
    return;
  }
  const near = Math.hypot(friend.p.x - P.p.x, friend.p.z - P.p.z) < TOUCH;
  if (near && Math.abs(friend.p.y - P.p.y) < TOUCH_HEIGHT && G.mode !== 'spectator') {
    splash(friend);
  }
}

export const vialText = () =>
  P.vial && P.fx.vial > 0
    ? `Potion of ${P.vial.potion.n}: touch or punch ${P.vial.name}, ${Math.ceil(P.fx.vial)} s`
    : '';

/** Is whoever sends, whoever is sent or the spot in a domain? Then there is no teleport, also not in your own domain. */
const domainStops = (whoId, peerId, p) =>
  inDomain(new THREE.Vector3(...p)) ||
  everyone().some((player) => [whoId, peerId].includes(player.id) && inDomain(player.p));

/** X: send a player to one of marksHere(). Somebody else may have to sign a contract first. */
export function sendTo(mark, player) {
  if (domainStops(NET.me, player.id, mark.p)) {
    say(NO_TELEPORT);
    return;
  }
  if (NET.client) {
    netSend({ k: 'send', t: player.id, p: mark.p, n: mark.n });
  } else {
    sendForPlayer(me(), player.id, mark.p, mark.n);
  }
  used(1, 3);
}

/** H: make a player a Demon. player/demon.js ends it. */
export function makeDemon(player) {
  if (isCanceled()) {
    say(CANCELED);
    return;
  }
  if (singularityLevel() < MAX_LEVEL) {
    return;
  }
  if (NET.client) {
    netSend({ k: 'demon', t: player.uid, v: 1 });
  } else {
    demonForPlayer(me(), player.uid);
  }
  used(3, DEMON_WAIT);
}

// ---- on the host, for whoever used it: { id, uid, name } ----

/** The player this is for, unless they are gone or a ghost: then `who` hears why not. */
function reach(who, test) {
  const player = playersHere().find(test);
  if (!player || player.mode === 'spectator') {
    tellPlayer(who.id, player ? `${player.name} is a ghost now. Nothing reaches them.` : 'They have left.');
    return null;
  }
  return player;
}

export function brewForPlayer(who, peerId, list, name) {
  const player = reach(who, ({ id }) => id === peerId);
  const effects = limitPotion(list);
  if (!player || !effects.length) {
    return;
  }
  const spot = (id) => everyone().find((other) => other.id === id)?.p;
  if (player.id !== who.id && !(spot(who.id)?.distanceTo(spot(player.id)) <= GIVE_REACH)) {
    tellPlayer(who.id, `${player.name} is too far away. You have to touch or punch them.`);
    return;
  }
  const by = player.id === who.id ? '' : who.name;
  if (player.id === NET.me) {
    bePotioned(by, effects, name);
  } else {
    netSend({ k: 'potion', to: player.id, l: effects, n: name, b: by });
  }
  if (by) {
    tellPlayer(who.id, `${player.name} got the potion of ${name}: ${listEffects(effects)}.`);
  }
}

export function sendForPlayer(who, peerId, p, name) {
  const player = reach(who, ({ id }) => id === peerId);
  if (!player) {
    return;
  }
  if (domainStops(who.id, peerId, p)) {
    tellPlayer(who.id, NO_TELEPORT);
    return;
  }
  if (player.id === who.id || hasStandingContract(who, player)) {
    moveForPlayer(who, peerId, p, name);
  } else {
    offerContract(who, player, name, () => moveForPlayer(who, peerId, p, name));
  }
}

/** The contract is signed. Since it was offered they may have become a ghost, or a domain may have opened. */
function moveForPlayer(who, peerId, p, name) {
  const player = reach(who, ({ id }) => id === peerId);
  if (!player) {
    return;
  }
  if (domainStops(who.id, peerId, p)) {
    tellPlayer(who.id, NO_TELEPORT);
    return;
  }
  const by = player.id === who.id ? '' : who.name;
  if (player.id === NET.me) {
    beSent(by, p, name);
  } else {
    netSend({ k: 'sent', to: player.id, p, n: name, b: by });
  }
  if (by) {
    tellPlayer(who.id, `${player.name} is at \u201c${name}\u201d now.`);
  }
}

export function demonForPlayer(who, uid) {
  const player = reach(who, (other) => other.uid === uid);
  if (!player) {
    return;
  }
  if (isDemon(uid)) {
    tellPlayer(who.id, `${player.id === who.id ? 'You are' : `${player.name} is`} a Demon already.`);
    return;
  }
  setDemon(uid, player.name, true, who.name);
  if (player.id !== who.id) {
    tellPlayer(who.id, `${player.name} is a Demon until they are knocked out.`);
  }
}

// ---- being on the other end ----

const listEffects = (effects) => effects.map((key) => EFFECTS[key].n.toLowerCase()).join(', ');

export function bePotioned(by, effects, name) {
  if (G.mode === 'spectator') {
    return;
  }
  say(
    `${by ? `${by} gave you a potion of ${name}` : `You drink the potion of ${name}`}: ${listEffects(effects)}.`,
  );
  giveEffects(effects, POTION_SECONDS, by ? `${by}\u2019s potion of ${name}` : 'your own potion');
}

export function beSent(by, p, name) {
  if (G.mode === 'spectator') {
    return;
  }
  endRide();
  burst(P.p.clone().setY(P.p.y + 1), COLORS, 40, 5);
  P.p.set(...p);
  P.v.set(0, 0, 0);
  P.fx.safe = Math.max(P.fx.safe || 0, 1);
  unstickPlayer();
  burst(P.p.clone().setY(P.p.y + 1), COLORS, 40, 5);
  tone(300, 0.5, 'triangle', 1100);
  say(by ? `${by} sent you to \u201c${name}\u201d.` : `Whoosh! This is \u201c${name}\u201d.`);
}
