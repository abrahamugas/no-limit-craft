/*
 * Shadow hands: a crowd of dark hands that reach out of the ground.
 *
 * What: raises them, sends them after players, and lets them go again. The move of the shadow power is in
 *   player/shadow-hands.js.
 * How: a hand is a creature (key "shadowhand") with an owner, like a Cairnroot, and does the same jobs
 *   (entities/guardians.js). It differs in this:
 *     players first   stepHand() runs before its job. As long as another player can be attacked within HUNT_REACH, it
 *                     goes for them, whatever it was told. One that was told to attack somebody prefers that player.
 *     strength        HAND_DAMAGE to a creature, and AGAINST_PLAYERS times that to a player. This is all: the
 *                     tenfold damage of the other shadow moves is not added.
 *     life            it sinks back after LIFE seconds (creature.life), isn't saved and doesn't travel
 *     frail           anybody else can beat it, unlike a Cairnroot (entities/creatures.js)
 * Exports: HAND_DAMAGE, HANDS_AT_ONCE, MOST_HANDS, isHand, handsOf, raiseHands, callHands, dismissHands, stepHand.
 * Careful: host only. Hands count as nobody's golem or servant (entities/servants.js), so orders for those leave
 *   them alone.
 */
import { rnd } from '../core/utils.js';
import { E } from '../core/state.js';
import { strike as strikePlayer } from '../player/golem-burst.js';
import { creaturesToGrab, riseAt, standingSpot, sendOff, walkTo, work } from './guardians.js';
import { spawnCreature, nearest } from './creatures.js';

export const HAND_DAMAGE = 8;
const AGAINST_PLAYERS = 40;
export const HANDS_AT_ONCE = 8;
export const MOST_HANDS = 24;
const LIFE = 60;
const SPREAD = 4;
const HUNT_REACH = 64;
const HUNT_PAUSE = 1.2;
/** They stretch: this near sideways, and this far up or down. */
const GRASP = 2.4;
const STRETCH = 6;
/** Creatures this close to where they come up are grabbed first. */
const GRAB_REACH = 9;

export const isHand = (creature) => creature.k === 'shadowhand';
export const handsOf = (owner) => E.mobs.filter((creature) => creature.owner === owner && isHand(creature));

/** They come up around a point. The oldest make room. Returns the message to show. */
export function raiseHands(owner, position) {
  const own = handsOf(owner);
  sendOff(own.slice(0, Math.max(0, own.length + HANDS_AT_ONCE - MOST_HANDS)));
  const prey = creaturesToGrab(position, GRAB_REACH);
  for (let i = 0; i < HANDS_AT_ONCE; i++) {
    const angle = (i / HANDS_AT_ONCE) * Math.PI * 2 + rnd(-0.3, 0.3);
    const away = i % 2 ? SPREAD : SPREAD * 0.5;
    const x = position.x + Math.cos(angle) * away;
    const z = position.z + Math.sin(angle) * away;
    const spot = standingSpot(x, position.y, z) || position.clone();
    const hand = spawnCreature('shadowhand', spot.x, spot.y, spot.z, { owner, born: 1, life: LIFE });
    const enemy = prey.length ? prey[i % prey.length] : null;
    Object.assign(hand, {
      slot: i,
      yaw: Math.atan2(position.x - spot.x, position.z - spot.z),
      jobs: enemy ? [{ do: 'fight', enemy, count: 0 }] : [],
      // Without anything to do they wait where they came up.
      tasked: true,
      post: spot.clone(),
    });
    riseAt(hand, spot, 0.6);
  }
  return `Dark hands reach out of the ground. They go after players first. You have ${handsOf(owner).length} for up to ${LIFE} seconds.`;
}

/** "hands, come back": they rise around their owner and stay close. */
export function callHands(owner, position) {
  const own = handsOf(owner);
  own.forEach((hand, slot) => {
    if (hand.trap) {
      return;
    }
    Object.assign(hand, { slot, jobs: [], tasked: false, post: null, order: null });
    const angle = (slot / own.length) * Math.PI * 2;
    const [x, z] = [position.x + Math.cos(angle) * 3.5, position.z + Math.sin(angle) * 3.5];
    riseAt(hand, standingSpot(x, position.y, z) || position.clone(), 0.5);
  });
  return own.length ? 'Your shadow hands are back with you.' : 'You have no shadow hands.';
}

export function dismissHands(owner) {
  const own = handsOf(owner);
  sendOff(own);
  return own.length ? 'Your shadow hands sink back into the ground.' : 'You have no shadow hands.';
}

/** Whom it goes for: the player it was told to attack, or the nearest one. Looking a few times a second is enough. */
function findPlayer(hand, players) {
  if (!(hand.st.look > 0)) {
    hand.st.look = 0.4;
    const wanted = hand.jobs?.[0]?.player;
    const free = (player) => player.target && player.uid !== hand.owner;
    const near = (player) => free(player) && player.p.distanceTo(hand.p) < HUNT_REACH;
    const chosen = players.find((player) => player.id === wanted && free(player));
    hand.prey = (chosen || nearest(hand.p, players, near))?.id;
  }
  return players.find((player) => player.id === hand.prey && player.target);
}

/** Before its job. Returns true while it is after a player. */
export function stepHand(context) {
  const { guardian: hand, players } = context;
  const prey = findPlayer(hand, players);
  if (!prey) {
    return false;
  }
  const there = walkTo(context, prey.p, GRASP);
  if (there && Math.abs(prey.p.y - hand.p.y) < STRETCH && hand.cd < 0) {
    hand.cd = HUNT_PAUSE;
    work(hand);
    strikePlayer(prey.id, HAND_DAMAGE * AGAINST_PLAYERS, 'a shadow hand', true);
  }
  return true;
}
