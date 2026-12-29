/*
 * Slow motion, shared by everybody in a world.
 *
 * What: while somebody's energy eye sees an attack coming, or they slowed down time with J, everything within SLOW_REACH blocks of them runs at
 *   SLOW_FACTOR, except players who have the eye themselves. Those move, build and use powers at full
 *   speed, but what they shoot hangs in the air like every other shot.
 * How: player/eye.js calls setOwnSlow() while the local player is in danger or slows down time by hand. net/sync.js publishes that as `e`
 *   in the presence, and net/peers.js sets `slows` on the friend's entry in NET.others. Every game then slows
 *   down the part that it runs itself:
 *     the host        creatures, each by where it stands: sharedSpeedAt(creature.p)
 *     every player    their own body, power moves and waiting times (ownSpeed), and all shots (shotSpeed)
 *   stepSlowTime() works out once per frame who is slowing time, so that speedAt() is cheap.
 *   A battle with a teacher only exists in one player's game. Its slow motion is private: setOwnSlow(true, true).
 * Exports: setOwnSlow, isSlowing, stepSlowTime, speedAt, sharedSpeedAt, ownSpeed, isHeld,
 *   shotSpeed.
 * Careful: a friend's slow motion only counts if they really have the eye (ownsPower in player/claims.js).
 *   Network timers are never slowed.
 */
import { P, NET } from '../core/state.js';
import { say } from '../ui/log.js';
import { hasWorkingPower } from './abilities.js';
import { ownsPower } from './claims.js';

/** A thousand times slower: things hang nearly still. */
const SLOW_FACTOR = 0.001;
/** How far from the eye's owner time slows down, in blocks. */
const SLOW_REACH = 30;
const NEWS_SECONDS = 30;

let own = false;
let ownPrivate = false;
let sources = [];
let sharedSources = [];
let newsLeft = 0;

export function setOwnSlow(slow, isPrivate = false) {
  own = slow;
  ownPrivate = isPrivate;
}

/** Is this point held nearly still while the local player is not? Then nothing there can touch them. */
export const isHeld = (point) => speedAt(point) < ownSpeed();

/** What friends are told: the local player is slowing down the world they share. */
export const isSlowing = () => own && !ownPrivate;

const speedFrom = (list, point) =>
  list.some((source) => source.distanceTo(point) <= SLOW_REACH) ? SLOW_FACTOR : 1;

/** 1, or less when a point is in somebody's slow motion. */
export const speedAt = (point) => speedFrom(sources, point);

/** The same for what the host runs for everybody: its own private slow motion doesn't count with friends. */
export const sharedSpeedAt = (point) => speedFrom(sharedSources, point);

/** How fast the local player's own time goes. */
export const ownSpeed = () => (sources.length && !hasWorkingPower('eye') ? speedAt(P.p) : 1);

/** Every shot slows down, also those of whoever has the eye. They fly on when slow motion is over. */
export const shotSpeed = (shot) => speedAt(shot.p);

export function stepSlowTime(dt) {
  newsLeft -= dt;
  const friends = [...NET.others.values()].filter((friend) => friend.slows && ownsPower(friend, 'eye'));
  const others = friends.map((friend) => friend.p);
  sources = own ? [P.p, ...others] : others;
  sharedSources = ownPrivate && NET.room ? others : sources;
  if (friends.length && ownSpeed() < 1) {
    if (newsLeft <= 0) {
      say(`${friends[0].name}\u2019s energy eye slows down time.`);
    }
    // Counts from the last time it was slow, so that a long fight gives one message.
    newsLeft = NEWS_SECONDS;
  }
}
