/*
 * Shadow hands: a few dark hands that stick out of the ground and go after others.
 *
 * What: raises them, sends them after players and creatures, and lets them go again. The move of the shadow power is in
 *   player/shadow-hands.js.
 * How: a hand is a creature (key "shadowhand") with an owner, like a Cairnroot, and does the same jobs
 *   (entities/guardians.js). It differs in this:
 *     players first   stepHand() runs before its job. As long as another player can be attacked within HUNT_REACH, it
 *                     goes for them, whatever it was told. One that was told to attack somebody prefers that player.
 *     then creatures  without a player or a task it goes for the nearest creature that belongs to nobody, unless it
 *                     was called back to its owner
 *     strength        HAND_DAMAGE to a creature. To a player AGAINST_PLAYERS times what a golem does to one
 *                     (HUNT_DAMAGE in guardians.js). The tenfold damage of the other shadow moves is not added.
 *     life            it sinks back after LIFE seconds (creature.life), isn't saved and doesn't travel
 *     frail           anybody else can beat it, unlike a Cairnroot (entities/creatures.js)
 * Exports: HAND_DAMAGE, isHand, handsOf, raiseHands, callHands, dismissHands, stepHand.
 * Careful: host only. Hands count as nobody's golem or servant (entities/servants.js), so orders for those leave
 *   them alone.
 */
import { rnd } from '../core/utils.js';
import { E } from '../core/state.js';
import { strike as strikePlayer } from '../player/golem-burst.js';
import { cutsOff } from '../world/private-space.js';
import { HUNT_DAMAGE, creaturesToGrab, riseAt, standingSpot, sendOff, walkTo, work } from './guardians.js';
import { spawnCreature, nearest } from './creatures.js';

export const HAND_DAMAGE = 8;
const AGAINST_PLAYERS = 40;
const HANDS = 3;
const LIFE = 600;
const SPREAD = 2.5;
const HUNT_REACH = 64;
const HUNT_PAUSE = 1.2;
/** They stretch: this near sideways, and this far up or down. */
const GRASP = 2.4;
const STRETCH = 6;
/** Creatures this close to where they come up are grabbed first. */
const GRAB_REACH = 9;

export const isHand = (creature) => creature.k === 'shadowhand';
export const handsOf = (owner) => E.mobs.filter((creature) => creature.owner === owner && isHand(creature));

/** They come up around a point, and the ones from before go. Returns the message to show. */
export function raiseHands(owner, position) {
  sendOff(handsOf(owner));
  const prey = creaturesToGrab(position, GRAB_REACH);
  for (let i = 0; i < HANDS; i++) {
    const angle = (i / HANDS) * Math.PI * 2 + rnd(-0.3, 0.3);
    const x = position.x + Math.cos(angle) * SPREAD;
    const z = position.z + Math.sin(angle) * SPREAD;
    const spot = standingSpot(x, position.y, z) || position.clone();
    const hand = spawnCreature('shadowhand', spot.x, spot.y, spot.z, { owner, born: 1, life: LIFE });
    const enemy = prey.length ? prey[i % prey.length] : null;
    Object.assign(hand, {
      slot: i,
      yaw: Math.atan2(position.x - spot.x, position.z - spot.z),
      jobs: enemy ? [{ do: 'fight', enemy, count: 0 }] : [],
      // Without anything to go after they wait where they came up.
      tasked: true,
      post: spot.clone(),
    });
    riseAt(hand, spot, 0.6);
  }
  return `${HANDS} shadow hands reach out of the ground for ${LIFE / 60} minutes. They go after players first, then creatures.`;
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
    const free = (player) => player.target && player.uid !== hand.owner && !cutsOff(hand.p, player.p);
    const near = (player) => free(player) && player.p.distanceTo(hand.p) < HUNT_REACH;
    const chosen = players.find((player) => player.id === wanted && free(player));
    hand.prey = (chosen || nearest(hand.p, players, near))?.id;
  }
  return players.find((player) => player.id === hand.prey && player.target);
}

/** Without a player or a task: the nearest creature that can be hurt is next. Called back, it stays with its owner. */
function findCreature(hand) {
  if (hand.jobs.length || !hand.tasked || hand.st.seek > 0) {
    return;
  }
  hand.st.seek = 0.4;
  const canHurt = (creature) =>
    !creature.gone && !creature.trap && !(creature.gold > 0) && !cutsOff(hand.p, creature.p);
  const enemy = nearest(hand.p, creaturesToGrab(hand.p, HUNT_REACH), canHurt);
  if (enemy) {
    hand.jobs.push({ do: 'fight', enemy, count: 0 });
  }
}

/** Before its job. Returns true while it is after a player. */
export function stepHand(context) {
  const { guardian: hand, players } = context;
  const prey = findPlayer(hand, players);
  if (!prey) {
    findCreature(hand);
    return false;
  }
  const there = walkTo(context, prey.p, GRASP);
  if (there && Math.abs(prey.p.y - hand.p.y) < STRETCH && hand.cd < 0) {
    hand.cd = HUNT_PAUSE;
    work(hand);
    strikePlayer(prey.id, HUNT_DAMAGE * AGAINST_PLAYERS, 'a shadow hand');
  }
  return true;
}
