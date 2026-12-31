/*
 * Dropping one of what you hold with N, and picking up what lies there.
 *
 * What: N throws one thing a little way in front of you. Whoever walks over it gets it.
 * How: this finds the place where it lands: straight ahead, up to THROW blocks, and never through a wall. The host lays
 *   it down and hands it out (net/chest-messages.js), as it does with the things in chests, so nothing is copied or lost.
 *   What it looks like and how it falls is in entities/dropped-items.js.
 * Exports: dropOne, stepDropping.
 * Careful: whoever dropped something gets it back only after WAIT seconds and once they have been out of its reach.
 *   Otherwise they would pick it up at once when they drop it while they walk or next to a wall.
 */
import { G, P } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { droppedItems } from '../entities/dropped-items.js';
import { collides } from '../entities/physics.js';
import { askDrop, askGrab } from '../net/chest-messages.js';
import { say } from '../ui/log.js';
import { mayReach } from '../world/private-space.js';
import { eyeHeight } from './body.js';
import { isDiving } from './domain-powers.js';
import { isGolden } from './golden.js';
import { isControlled } from './living-suit.js';
import { ballInHand } from './energy-ball.js';
import { rocketSlot } from './rocket-fists.js';

const THROW = 2.2;
const REACH = 1.2;
const REACH_UP = 2;
const REACH_DOWN = 1;
const WAIT = 1.5;
/** An item this young is still in the air. */
const FLIGHT = 0.4;
const ASK_AGAIN = 3;

const canCarry = () =>
  G.role !== 'visitor' &&
  G.mode !== 'spectator' &&
  P.hp > 0 &&
  !P.turned &&
  !P.wearer &&
  !isControlled() &&
  !isGolden() &&
  !isDiving() &&
  !(P.fx.dread > 0);

/** N. */
export function dropOne() {
  if (G.role === 'visitor') {
    say('Visitors can\u2019t drop things.');
    return;
  }
  // Raised Rocket Fists and an energy ball are in front of whatever that slot holds.
  if (!canCarry() || rocketSlot() >= 0 || ballInHand()) {
    return;
  }
  const from = P.p.clone();
  from.y += Math.max(0.1, eyeHeight() - 0.4);
  const isFree = (place) => !collides(place, 0.15, 0.25);
  if (!isFree(from)) {
    from.y = P.p.y + 0.05;
  }
  const place = from.clone();
  const next = from.clone();
  for (let far = 0.1; far <= THROW; far += 0.1) {
    next.set(from.x + Math.sin(P.yaw) * far, from.y, from.z + Math.cos(P.yaw) * far);
    if (!isFree(next)) {
      break;
    }
    place.copy(next);
  }
  if (askDrop(place, from)) {
    tone(300, 0.08, 'triangle', 200);
  }
}

/** Every frame: pick up what is within reach. */
export function stepDropping() {
  for (const item of droppedItems.values()) {
    const up = item.p.y - P.p.y;
    const isClose =
      Math.hypot(item.p.x - P.p.x, item.p.z - P.p.z) < REACH && up < REACH_UP && up > -REACH_DOWN;
    item.left ||= !isClose;
    if (item.held && !(item.left && item.age > WAIT)) {
      continue;
    }
    const isAsked = item.age < item.askedAt + ASK_AGAIN;
    if (isClose && item.age > FLIGHT && !isAsked && canCarry() && mayReach(playerId(), item.p)) {
      item.askedAt = item.age;
      askGrab(item.id);
    }
  }
}
