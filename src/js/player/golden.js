/*
 * Being a gold statue.
 *
 * What: what the golden circle of the alchemy power does to a player. They can't move, hit, use anything or do a
 *   power move, and nothing hurts them, until another player has hit them three times.
 * How: P.gold is null, or { left hits still needed, by who did it }. Each player's own game keeps it, like health, and
 *   tells the others with the letter x of the presence (net/sync.js), so that they see a statue (entities/gold.js).
 *   Hitting a golden friend asks the host with "chip", who passes it on (net/alchemy-messages.js).
 *   Somebody also comes free when
 *     nobody is left who could break the gold, looked at every few seconds,
 *     the headmaster or whoever has Alchemy says "free sam" or "free everyone", which wakes creatures too, or the
 *     headmaster says "free me",
 *     they leave the world, travel or start to spectate.
 * Exports: isGolden, turnMeToGold, chipMe, freeMe, chipFriend, chipForPlayer, freeForPlayer, stepGolden, isFreeCommand, runFreeCommand.
 * Careful: everything the local player can do must ask isGolden(): player/tools.js, moves.js, movement.js, status.js
 *   and powers.js do. While golden P.fx.freeze is held up as well, for the powers that only look at that.
 */
import { E, G, NET, P } from '../core/state.js';
import { tone } from '../core/audio.js';
import { netSend, nickname, otherPlayers } from '../net/link.js';
import { GOLD_COLORS, GOLD_HITS, freeCreature } from '../entities/gold.js';
import { burst, floatWord } from '../entities/particles.js';
import { say } from '../ui/log.js';
import { findPower } from './abilities.js';
import { clearStorm } from './storm.js';

const LOOK_AROUND_SECONDS = 3;
const CHIP_REACH = 14;

let nextLook = 0;

export const isGolden = () => !!P.gold;

export function turnMeToGold(by) {
  if (P.gold || G.mode === 'spectator') {
    return;
  }
  P.gold = { left: GOLD_HITS, by };
  nextLook = LOOK_AROUND_SECONDS;
  clearStorm();
  P.fly = false;
  P.v.set(0, 0, 0);
  burst(P.p, GOLD_COLORS, 40, 4);
  tone(880, 1.2, 'triangle', 220);
  say(
    `${by} turned you into gold! You can\u2019t move, and nothing can hurt you. Another player has to hit you three times to break you free.`,
  );
}

export function freeMe(message = 'You are free again!') {
  if (!P.gold) {
    return;
  }
  P.gold = null;
  P.fx.freeze = 0;
  burst(P.p, GOLD_COLORS, 60, 6);
  tone(440, 0.7, 'triangle', 1100);
  say(message);
}

/** Another player hit the statue that you are. */
export function chipMe(by) {
  if (!P.gold) {
    return;
  }
  P.gold.left--;
  tone(900, 0.12, 'triangle', 500);
  burst(P.p, GOLD_COLORS, 10, 3);
  if (P.gold.left <= 0) {
    freeMe(`${by} broke the gold. You are free!`);
  }
}

/** The local player hits a friend. True when that friend is a statue, so that the hit does nothing else. */
export function chipFriend(friend) {
  if (!friend.gold) {
    return false;
  }
  floatWord(friend.p, 'clink!');
  burst(friend.p, GOLD_COLORS, 8, 3);
  tone(900, 0.12, 'triangle', 500);
  if (NET.client) {
    netSend({ k: 'chip', p: friend.id });
  } else {
    chipForPlayer({ id: NET.me, p: P.p, name: nickname() }, friend.id);
  }
  return true;
}

/** Host: `who` { id, p, name } hit the player with this peer id. */
export function chipForPlayer(who, peerId) {
  const place = peerId === NET.me ? P.p : NET.others.get(peerId)?.p;
  if (!place || peerId === who.id || place.distanceTo(who.p) > CHIP_REACH) {
    return;
  }
  if (peerId === NET.me) {
    chipMe(who.name);
  } else {
    netSend({ k: 'chipped', to: peerId, n: who.name });
  }
}

/** Every frame. */
export function stepGolden(dt) {
  if (!P.gold) {
    return;
  }
  if (G.mode === 'spectator') {
    freeMe();
    return;
  }
  P.fx.freeze = Math.max(P.fx.freeze || 0, 0.3);
  nextLook -= dt;
  if (nextLook <= 0) {
    nextLook = LOOK_AROUND_SECONDS;
    const canHelp = (friend) =>
      !friend.gold && friend.mode !== 'spectator' && G.roles[friend.id] !== 'visitor';
    if (!otherPlayers().some(canHelp)) {
      freeMe('Nobody is left who could break you out, so the gold lets go of you.');
    }
  }
}

// ---- in words ----

const FREE = /^(?:free|release|unfreeze|ungold)\s+(.+?)[.!]*$/;
const EVERYONE =
  /^(?:everyone|everybody|all|all of them|everything|them all|(?:all )?(?:the )?(?:gold(?:en)? )?(?:statues?|players))$/;

/** Who "free ..." is about: { all }, { me } or { friend }, or null when it is some other command. */
function whoToFree(text) {
  const name = text
    .match(FREE)?.[1]
    ?.replace(/ from (the )?gold$/, '')
    .trim();
  if (!name) {
    return null;
  }
  if (EVERYONE.test(name)) {
    return { all: true };
  }
  if (name === 'me' || name === 'myself') {
    return { me: true };
  }
  const friend = otherPlayers().find((player) => player.name.toLowerCase() === name);
  return friend ? { friend } : null;
}

export const isFreeCommand = (text) => !!whoToFree(text);

/** Host: wake one player (peer id), or everybody and all creatures without one. */
export function freeForPlayer(peerId) {
  if (!peerId) {
    E.mobs.filter((creature) => creature.gold > 0).forEach(freeCreature);
  }
  if (!peerId || peerId === NET.me) {
    freeMe();
  }
  if (peerId !== NET.me) {
    netSend({ k: 'freed', ...(peerId ? { to: peerId } : {}) });
  }
}

/** Returns the message to show. */
export function runFreeCommand(text) {
  const { friend, me } = whoToFree(text);
  // Freeing yourself is only for the headmaster.
  if (G.role !== 'headmaster' && (me || !findPower({ key: 'alchemy' }))) {
    return 'Only the headmaster and whoever has Alchemy can free somebody in words. Everybody else hits the statue three times.';
  }
  const peerId = friend?.id || 0;
  if (me) {
    freeMe();
  } else if (NET.client) {
    netSend({ k: 'free', p: peerId });
  } else {
    freeForPlayer(peerId);
  }
  return me ? '' : friend ? `${friend.name} is free.` : 'Everybody is free, and so are the creatures.';
}
