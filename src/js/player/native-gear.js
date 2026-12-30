/*
 * Ice, Gloomroot and Thornbloom gear: getting it, and what it does to players.
 *
 * What: the weapons and suits that the creatures of the private dimensions drop (data/natives.js).
 *     ice         the sword freezes whoever you hit, the armor whoever hits you
 *     Gloomroot   the sword infects: slower, and losing health for a while. The armor traps whoever hits you in Gloomroot
 *     Thornbloom  every hit with the sword heals you, and holding it pricks whoever hits you. The armor pricks them too and
 *                 wraps them in vines
 *   The pickaxes break the blocks of their own kind at once (`melts` in data/weapons.js), and G is player/gear-moves.js.
 * How: what a weapon does to a creature is its `fx`, like that of any weapon. This file does the rest:
 *     receiveTreasure()  one piece goes into the bag, first one that this player doesn't have yet, and the boss's own prize
 *     biteBack()         a creature hurt you, so your suit or sword does something to it
 *     pokeFriend()       you hit a friend. The host passes "poke" on to them, and their suit bites you in your own game
 * Exports: POKES, receiveTreasure, biteBack, pokeFriend, pokeForPlayer, bePoked, sipLife, boundBy, stepNativeGear.
 * Careful: the headmaster is only safe from this in creative mode. A hit on a friend still takes none of their health, as always, but the
 *   infection does, down to INFECT_LEAST. Whoever was held or infected is safe from it for
 *   SAFE seconds, or nobody could ever get away.
 */
import { pick } from '../core/utils.js';
import { G, P, NET, playerIsTarget } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { CREATURES } from '../data/creatures.js';
import { NATIVES, PRIZES } from '../data/natives.js';
import { SUITS } from '../data/suits.js';
import { WEAPONS } from '../data/weapons.js';
import { everyone, netSend, nickname } from '../net/link.js';
import { mayReach } from '../world/private-space.js';
import { hitCreature } from '../entities/creatures.js';
import { burst } from '../entities/particles.js';
import { say } from '../ui/log.js';
import { heal, wornSuit } from './body.js';
import { prizeNote } from './boss-prizes.js';
import { stowItem } from './inventory.js';
import { drainPlayer, hurtPlayer } from './status.js';

const PRICK_CREATURE = 6;
const PRICK_PLAYER = 4;
const FREEZE_SECONDS = 2;
const HOLD_SECONDS = 2.5;
const INFECT_SECONDS = 5;
/** Health a second, and what it always leaves. */
const INFECT_DRAIN = 0.8;
const INFECT_LEAST = 3;
const SAFE = 6;
const POKE_REACH = 14;
/** What a weapon can do to a player. */
export const POKES = ['freeze', 'infect'];
const COLORS = {
  freeze: ['#e9fbff', '#8fdcf5'],
  infect: ['#8a9a35', '#ffb84a'],
  snare: ['#8a9a35', '#5a3f2c'],
  wrap: ['#4c7a34', '#d63a68'],
  prick: ['#d63a68', '#4c7a34'],
};

const nameOf = (key) => (key[0] === 'w' ? WEAPONS : SUITS)[key.slice(2)].n;

/** A creature of this kind dropped something for the local player. */
export function receiveTreasure(creatureKey) {
  const { native, n, part } = CREATURES[creatureKey];
  const { gear } = NATIVES[native];
  const prize = PRIZES[creatureKey];
  // Once, as long as you have it.
  if (part === 'boss' && !P.inv[prize]) {
    stowItem(prize);
    say(`Only the ${n} has this: the ${nameOf(prize)}! ${prizeNote(prize)} It is in your bag.`);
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

/** Thorns hurt. */
const isSharp = (bite) => bite === 'prick' || bite === 'wrap';

/** What happens to whoever hits the local player: 'freeze', 'snare', 'wrap', 'prick' or nothing. */
function ownBite() {
  const held = P.bar[P.sel];
  return wornSuit()?.bites || (held?.[0] === 'w' && WEAPONS[held.slice(2)]?.bites) || '';
}

/** This creature hurt the local player. A shot from far away counts too. */
export function biteBack(creature) {
  const bite = creature && !creature.gone && ownBite();
  if (bite) {
    burst(creature.p, COLORS[bite], 10, 3);
    hitCreature(creature, isSharp(bite) ? PRICK_CREATURE : 1, bite === 'prick' ? null : bite, null, true);
  }
}

/** Something freezes, infects, traps, wraps or pricks the local player. `cause` is a player's name. */
export function bePoked(bite, cause) {
  const isSafe = G.role === 'headmaster' && !playerIsTarget();
  if (G.mode === 'spectator' || isSafe || P.gold || P.turned) {
    return;
  }
  if (isSharp(bite)) {
    burst(P.p, COLORS.prick, 10, 3);
    hurtPlayer(PRICK_PLAYER, `${cause}\u2019s thorns`, 'player');
  }
  if (bite === 'prick' || P.fx.pokeSafe > 0) {
    return;
  }
  P.fx.pokeSafe = SAFE;
  burst(P.p, COLORS[bite], 14, 3);
  if (bite === 'freeze') {
    P.fx.freeze = Math.max(P.fx.freeze || 0, FREEZE_SECONDS);
    tone(1100, 0.3, 'sine', 300);
    say(`${cause}\u2019s ice froze you.`);
  } else if (bite === 'infect') {
    P.fx.infect = INFECT_SECONDS;
    P.fx.slowed = INFECT_SECONDS;
    tone(140, 0.4, 'triangle', 80);
    say(`${cause}\u2019s Gloomroot infects you.`);
  } else {
    P.fx[bite] = HOLD_SECONDS;
    P.fx.freeze = Math.max(P.fx.freeze || 0, HOLD_SECONDS);
    tone(140, 0.4, 'triangle', 80);
    say(
      bite === 'wrap'
        ? `${cause}\u2019s vines wrap around you.`
        : `You are trapped in ${cause}\u2019s Gloomroot.`,
    );
  }
}

/** What friends should see on the local player: 'wrap', 'snare', 'infect' or nothing. */
export const boundBy = () => ['wrap', 'snare', 'infect'].find((name) => P.fx[name] > 0) || '';

/** Every frame: the infection. */
export function stepNativeGear(dt) {
  if (P.fx.infect > 0 && (P.form || P).hp > INFECT_LEAST) {
    drainPlayer(INFECT_DRAIN * dt, 'Gloomroot');
  }
}

/** The local player hit somebody with this weapon. The Thornbloom sword gives them a little health. */
export function sipLife(weapon) {
  if (weapon?.sips) {
    heal(weapon.sips);
    burst(P.p, ['#d63a68', '#ffe28a'], 3, 2);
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
