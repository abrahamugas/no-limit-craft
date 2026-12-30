/*
 * Servants: creatures and players that Gloomroot has corrupted.
 *
 * What: whoever is held by somebody's moss for ROT_SECONDS, in a trap from C or in a Gloom Domain, turns into a
 *   servant of the player who grew it. Servants take orders like Cairnroots and are just as tough.
 * How: host only. A servant is a creature with an owner that is not a Cairnroot, shadow hand or Snapling (isServant), so
 *   entities/guardians.js moves it and nothing but the Sparkstone pickaxe hurts it (creatures.js).
 *   A creature counts the seconds in `rot` and keeps its own kind when it turns.
 *   A player counts in their own game (player/corruption.js) and then asks. They get a creature of the kind
 *   "mossbody" with `soul`, their name, and look through its eyes. `bodies` remembers which body is whose:
 *   when that creature is gone, for any reason, the player is free.
 *   Trapping a player: snarePlayer() grows the cage at once, where the host sees them, and tells their game. It doesn't
 *   ask them first: an answer that was slow or got lost let them walk on. stepHeld() tells them again while they are
 *   not where the cage is.
 *   Messages, all in net/moss-messages.js: mossed, body and free to the player; turned back.
 * Exports: ROT_SECONDS, isServant, servantsOf, golemsOf, rot, turnCreature, corruptCreature, snarePlayer, turnPlayer,
 *   letGo, letOneGo, stepServants, isTurned, isTrapped, forgetServants, rotShare.
 * Careful: a headmaster in creative mode is held by a trap but never turns. Every other player does, whatever helps them otherwise
 *   (player/corruption.js). Don't ask everyone().target here: it is false for a Demon and anybody else unseen.
 *   A Tickler that can't be hurt and straw dummies don't turn either, and nobody has more than MOST_SERVANTS
 *   creatures, because wild animals keep coming into a domain. Players always turn.
 */
import { clamp } from '../core/utils.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { E, G, P, W, NET } from '../core/state.js';
import { netSend, everyone, nickname } from '../net/link.js';
import { isSafeHeadmaster } from '../ranks.js';
import { isSheltered } from '../world/private-space.js';
import { isSpared } from '../world/immunity.js';
import { flushMoss, openTrap, sendTrapTo } from '../world/moss.js';
import { beFree, beMossed, beTurned } from '../player/corruption.js';
import { spawnCreature, removeCreatures } from './creatures.js';
import { tellPlayer } from './guardians.js';
import { growCage } from './moss-trap.js';
import { burst } from './particles.js';

export const ROT_SECONDS = 10;
const MOST_SERVANTS = 100;
/** Whoever is not in their cage by now is told again, and after that every so often. */
const TELL_AGAIN_MS = 2000;
/** Further than this from the middle of their cage, they are not in it. */
const OUT_OF_CAGE = 1.5;
const COLORS = ['#7f8f35', '#a9b53c', '#ffb84a'];

/** Host: peer id -> id of the creature they look through. */
const bodies = new Map();
/** Host: peer id -> { uid who grew it, trap, cell, pin, again when to look next } of the moss that holds a player. */
const held = new Map();

export const isServant = (creature) =>
  !!creature.owner && !['cairnroot', 'shadowhand', 'snapling'].includes(creature.k);
export const servantsOf = (owner) =>
  E.mobs.filter((creature) => creature.owner === owner && isServant(creature));
export const golemsOf = (owner) =>
  E.mobs.filter((creature) => creature.owner === owner && creature.k === 'cairnroot');

const friendOf = (peerId) => (peerId === NET.me ? null : NET.others.get(peerId));
const nameOf = (uid) =>
  uid === playerId()
    ? nickname()
    : [...NET.others.values()].find((friend) => friend.uid === uid)?.name || 'Somebody';

/** Do something in one player's own game: `here` when that is this one, otherwise send the message. */
function toPlayer(peerId, message, here) {
  if (peerId === NET.me) {
    here();
  } else {
    netSend({ ...message, to: peerId });
  }
}

// ---- creatures ----

const canTurn = (creature) =>
  !creature.owner &&
  !creature.spared &&
  !(creature.gold > 0) &&
  creature.k !== 'dummy' &&
  !(creature.k === 'tickler' && G.set.tickSafe);

/** A creature is held by the moss of `owner` for another dt seconds. */
export function rot(creature, owner, dt) {
  if (!owner || !canTurn(creature)) {
    return;
  }
  creature.rot = (creature.rot || 0) + dt;
  creature.st.rot = 0.5;
  if (creature.rot >= ROT_SECONDS) {
    // Counting them is only worth it now, and not every frame.
    creature.rot -= 0.5;
    if (hasRoom(owner)) {
      turnCreature(creature, owner);
    }
  }
}

const hasRoom = (owner) => servantsOf(owner).filter((servant) => !servant.soul).length < MOST_SERVANTS;

/** An order of the moss: at once. Returns whether it worked. */
export function corruptCreature(creature, owner) {
  if (!canTurn(creature) || !hasRoom(owner)) {
    return false;
  }
  turnCreature(creature, owner);
  return true;
}

export function turnCreature(creature, owner) {
  if (creature.trap) {
    openTrap(creature.trap);
  }
  // Mimic's Bunny burst wears off here, or it would later change a servant.
  creature.st = { rise: 0.8 };
  Object.assign(creature, {
    owner,
    born: 1,
    rot: 0,
    hp: creature.t.hp,
    order: null,
    jobs: [],
    mad: 0,
    wild: 0,
    home: null,
    gp: null,
    caught: 0,
  });
  burst(creature.p, COLORS, 24, 3);
}

/** It is itself again, and moss that only holds it in a domain leaves it alone from now on. */
function turnBack(creature) {
  Object.assign(creature, {
    owner: 0,
    born: 0,
    rot: 0,
    spared: 1,
    jobs: null,
    tasked: false,
    post: null,
    slot: undefined,
    group: undefined,
    wild: 1,
  });
  burst(creature.p, COLORS, 16, 3);
}

// ---- players ----

/** Moss can hold them, and works on them: anybody but ghosts. */
const canHold = (peerId) =>
  (peerId === NET.me ? G.mode : (friendOf(peerId)?.mode ?? 'spectator')) !== 'spectator';

/** `who` { uid } grows moss around the player with this peer id. Returns false when that can't be. */
export function snarePlayer(who, peerId) {
  if (isTrapped(peerId) || bodies.has(peerId) || !canHold(peerId) || friendOf(peerId)?.uid === who.uid) {
    return false;
  }
  const cage = growCage(peerId === NET.me ? P.p : friendOf(peerId).to, who.uid, everyone());
  if (!cage) {
    return false;
  }
  held.set(peerId, { uid: who.uid, ...cage, again: performance.now() + TELL_AGAIN_MS });
  tellTrapped(peerId);
  return true;
}

const isHolding = ({ trap, cell }) => W.moss.get(cell)?.t === trap;
/** Host: does a trap hold this player right now? */
export const isTrapped = (peerId) => held.has(peerId) && isHolding(held.get(peerId));

function tellTrapped(peerId) {
  const { uid, trap, cell, pin } = held.get(peerId);
  // The cage has to arrive before the news about it, or a slow connection would let them walk away.
  flushMoss();
  const name = nameOf(uid);
  const at = pin.toArray().map((value) => +value.toFixed(2));
  toPlayer(peerId, { k: 'mossed', c: cell, t: trap, p: at, n: name }, () =>
    beMossed({ cell, trap, pin, name }),
  );
}

/** Host: a friend who isn't in their cage never got the news, or lost it. */
function stepHeld(peerId, snare) {
  const friend = friendOf(peerId);
  if (!friend || performance.now() < snare.again) {
    return;
  }
  snare.again = performance.now() + TELL_AGAIN_MS;
  const isOut = friend.to.distanceTo(snare.pin) > OUT_OF_CAGE;
  if (isOut && !canHold(peerId)) {
    // They became a ghost just before it closed.
    openTrap(snare.trap);
  } else if (isOut || (!friend.moss && !isSafeHeadmaster(peerId))) {
    flushMoss();
    sendTrapTo(peerId, snare.trap);
    tellTrapped(peerId);
  }
}

/** The player id whose moss holds them, or 0. */
function holderOf(peerId, position) {
  const snare = held.get(peerId);
  if (snare && isHolding(snare)) {
    return snare.uid;
  }
  const uid = friendOf(peerId)?.uid ?? playerId();
  if (isSheltered(position)) {
    return 0;
  }
  const domain = W.realms.find(
    (realm) =>
      realm.kind === 'gloom' &&
      realm.uid !== uid &&
      !isSpared(realm, uid) &&
      realm.p.distanceTo(position) < realm.r + 5,
  );
  return domain?.uid || 0;
}

/** Their game says that the time is over. */
export function turnPlayer(peerId, position, yaw = 0) {
  const owner = holderOf(peerId, position);
  if (!owner || bodies.has(peerId) || !canHold(peerId) || isSafeHeadmaster(peerId)) {
    return;
  }
  const snare = held.get(peerId);
  if (snare) {
    openTrap(snare.trap);
  }
  held.delete(peerId);
  const soul = friendOf(peerId)?.name ?? nickname();
  const body = spawnCreature('mossbody', position.x, position.y, position.z, { owner, born: 1 });
  body.soul = soul;
  body.yaw = yaw;
  body.jobs = [];
  bodies.set(peerId, body.id);
  burst(body.p, COLORS, 40, 4);
  tone(70, 0.9, 'triangle', 140);
  const name = nameOf(owner);
  toPlayer(peerId, { k: 'body', i: body.id, n: name }, () => beTurned(body.id, name));
  const master = everyone().find(({ uid }) => uid === owner);
  if (master) {
    tellPlayer(master.id, `${soul} is your servant now. To let them go, say: let ${soul.toLowerCase()} go`);
  }
}

/** why: 1 their master let them go, 0 the body was broken. */
function free(peerId, why) {
  const id = bodies.get(peerId);
  bodies.delete(peerId);
  removeCreatures(
    E.mobs.filter((creature) => creature.id === id),
    true,
  );
  toPlayer(peerId, { k: 'free', w: why }, () => beFree(why));
}

const peerOf = (body) => [...bodies].find(([, id]) => id === body.id)?.[0];

/** One servant goes free. */
export function letOneGo(servant) {
  const peerId = servant.soul && peerOf(servant);
  if (peerId) {
    free(peerId, 1);
  } else if (servant.soul) {
    removeCreatures([servant], true);
  } else {
    turnBack(servant);
  }
}

const EVERYBODY =
  /\b(all|every\w*|servants?|slaves?|them|him|her|it|mobs|creatures|animals|players?|friends?)\b/;

/** "let sam go", "free the zombies", "let my servants go": words is what comes after. Returns the message. */
export function letGo(owner, words = '') {
  const own = servantsOf(owner);
  if (!own.length) {
    return 'You have no servants.';
  }
  const text = words.toLowerCase();
  const called = own.filter(({ soul }) => soul && text.includes(soul.toLowerCase()));
  const kinds = own.filter(({ soul, t }) => !soul && t.re.test(text));
  const playersOnly = /\b(players?|friends?)\b/.test(text);
  const everybody = !text || EVERYBODY.test(text) ? own.filter(({ soul }) => soul || !playersOnly) : [];
  const chosen = called.length ? called : kinds.length ? kinds : everybody;
  if (!chosen.length) {
    return `You have no servant called \u201c${words}\u201d.`;
  }
  chosen.forEach(letOneGo);
  const name = chosen.length === 1 ? chosen[0].soul || `The ${chosen[0].t.n}` : `${chosen.length} servants`;
  return `${name} ${chosen.length === 1 ? 'is' : 'are'} free again.`;
}

/** Host, every frame: players whose body is gone, or whose master has left, are free. */
export function stepServants() {
  if (bodies.size) {
    const players = everyone();
    for (const [peerId, id] of [...bodies]) {
      const body = E.mobs.find((creature) => creature.id === id);
      if (!players.some((player) => player.id === peerId)) {
        bodies.delete(peerId);
        removeCreatures(body ? [body] : [], true);
      } else if (!body || !players.some(({ uid }) => uid === body.owner)) {
        free(peerId, body ? 1 : 0);
      }
    }
  }
  for (const [peerId, snare] of held) {
    if (!isHolding(snare) || !(peerId === NET.me || NET.others.has(peerId))) {
      held.delete(peerId);
    } else {
      stepHeld(peerId, snare);
    }
  }
}

/** Is this friend a servant right now? Then their game may not do anything to the world. */
export const isTurned = (peerId) => bodies.has(peerId);

/** Another world. */
export function forgetServants() {
  bodies.clear();
  held.clear();
}

/** How far the moss has got, 0 to 1. */
export const rotShare = (seconds) => clamp((seconds || 0) / ROT_SECONDS, 0, 1);
