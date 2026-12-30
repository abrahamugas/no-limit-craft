/*
 * Ice, Gloomroot and Thornbloom gear: getting it, and what it does to players.
 *
 * What: the weapons and suits that the creatures of the private dimensions drop (data/natives.js).
 *     ice         freezes whoever you hit, and whoever hits you while you wear it
 *     Gloomroot   slows them down
 *     Thornbloom  hurts whoever hits you, also while you only hold the sword
 * How: what a weapon does to a creature is its `fx`, like that of any weapon. This file does the rest:
 *     receiveTreasure()  one piece goes into the bag, first one that this player doesn't have yet, and the boss's own prize
 *     biteBack()         a creature hurt you, so your suit or sword does something to it
 *     pokeFriend()       you hit a friend. The host passes "poke" on to them, and their suit bites you in your own game
 * Exports: receiveTreasure, biteBack, pokeFriend, pokeForPlayer, bePoked.
 * Careful: a hit on a friend still takes none of their health, as always. Whoever was frozen or slowed is safe from it for
 *   SAFE seconds, or nobody could ever get away.
 */
import { pick } from '../core/utils.js';
import { G, P, NET } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { CREATURES } from '../data/creatures.js';
import { NATIVES } from '../data/natives.js';
import { SUITS } from '../data/suits.js';
import { WEAPONS } from '../data/weapons.js';
import { everyone, netSend, nickname } from '../net/link.js';
import { mayReach } from '../world/private-space.js';
import { hitCreature } from '../entities/creatures.js';
import { burst } from '../entities/particles.js';
import { say } from '../ui/log.js';
import { wornSuit } from './body.js';
import { stowItem } from './inventory.js';
import { hurtPlayer } from './status.js';

const PRICK_CREATURE = 6;
const PRICK_PLAYER = 4;
const FREEZE_SECONDS = 2;
const SLOW_SECONDS = 3;
const SAFE = 6;
const POKE_REACH = 14;
const POKES = ['freeze', 'slow'];
const COLORS = {
  freeze: ['#e9fbff', '#8fdcf5'],
  slow: ['#8a9a35', '#5a3f2c'],
  prick: ['#d63a68', '#4c7a34'],
};

/** What only a boss drops, once, as long as you have it: player/boss-prizes.js. */
const PRIZE_NOTES = {
  'w:apemaul': 'the Avalanche maul! A hit throws every monster around it into the air.',
  'w:knightshield': 'the Knight\u2019s shield! Hold it, and most of every hit is stopped.',
  'w:snapjaw': 'the Snapjaw! It bites far away, drags monsters to you and heals you.',
};

const nameOf = (key) => (key[0] === 'w' ? WEAPONS : SUITS)[key.slice(2)].n;

/** A creature of this kind dropped something for the local player. */
export function receiveTreasure(creatureKey) {
  const { native, n, part } = CREATURES[creatureKey];
  const { gear, prize } = NATIVES[native];
  if (part === 'boss' && !P.inv[prize]) {
    stowItem(prize);
    say(`Only the ${n} has this: ${PRIZE_NOTES[prize]} It is in your bag.`);
  }
  const missing = gear.filter((key) => !P.inv[key]);
  const key = pick(missing.length ? missing : gear);
  stowItem(key);
  const isSuit = key[0] === 'a';
  const article = isSuit ? '' : /^[aeiou]/i.test(nameOf(key)) ? 'an ' : 'a ';
  say(
    `The ${n} dropped ${article}${nameOf(key)}! It is in your bag.${isSuit ? ' Put it on: it ' + SUITS[key.slice(2)].note + '.' : ''}`,
  );
  burst(P.p, ['#ffe28a', ...COLORS.freeze], 24, 4);
  tone(520, 0.35, 'triangle', 1040);
}

/** What happens to whoever hits the local player: 'freeze', 'slow', 'prick' or nothing. */
function ownBite() {
  const held = P.bar[P.sel];
  return wornSuit()?.bites || (held?.[0] === 'w' && WEAPONS[held.slice(2)]?.bites) || '';
}

/** This creature hurt the local player. A shot from far away counts too. */
export function biteBack(creature) {
  const bite = creature && !creature.gone && ownBite();
  if (bite) {
    burst(creature.p, COLORS[bite], 10, 3);
    hitCreature(creature, bite === 'prick' ? PRICK_CREATURE : 1, bite === 'prick' ? null : bite, null, true);
  }
}

/** Something freezes, slows or pricks the local player. `cause` is a player's name. */
export function bePoked(bite, cause) {
  if (G.mode === 'spectator' || P.gold || P.turned) {
    return;
  }
  if (bite === 'prick') {
    burst(P.p, COLORS.prick, 10, 3);
    hurtPlayer(PRICK_PLAYER, `${cause}\u2019s thorns`, 'player');
    return;
  }
  if (P.fx.pokeSafe > 0) {
    return;
  }
  P.fx.pokeSafe = SAFE;
  burst(P.p, COLORS[bite], 14, 3);
  if (bite === 'freeze') {
    P.fx.freeze = Math.max(P.fx.freeze || 0, FREEZE_SECONDS);
    tone(1100, 0.3, 'sine', 300);
    say(`${cause}\u2019s ice froze you.`);
  } else {
    P.fx.slowed = SLOW_SECONDS;
    tone(140, 0.4, 'triangle', 80);
    say(`${cause}\u2019s Gloomroot slows you down.`);
  }
}

/** Host: who { id, uid, p, name } hits this player with ice or Gloomroot. */
export function pokeForPlayer(who, peerId, bite) {
  const target = everyone().find(({ id }) => id === peerId);
  const isClose = target && target.p.distanceTo(who.p) < POKE_REACH;
  if (
    !isClose ||
    !target.target ||
    peerId === who.id ||
    !POKES.includes(bite) ||
    !mayReach(who.uid, target.p)
  ) {
    return;
  }
  if (peerId === NET.me) {
    bePoked(bite, who.name);
  } else {
    netSend({ k: 'poked', to: peerId, f: bite, n: who.name });
  }
}

/** The local player hits a friend, an entry of NET.others, with something that has this effect. */
export function pokeFriend(friend, effect) {
  if (POKES.includes(effect)) {
    if (NET.client) {
      netSend({ k: 'poke', p: friend.id, f: effect });
    } else {
      pokeForPlayer({ id: NET.me, uid: playerId(), p: P.p, name: nickname() }, friend.id, effect);
    }
  }
  const bite = SUITS[friend.a]?.bites;
  if (bite) {
    bePoked(bite, friend.name);
  }
}
