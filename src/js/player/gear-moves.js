/*
 * The G moves of ice, Gloomroot and Thornbloom armor: trap one player or creature, then spare or kill them.
 *
 * What: look at somebody within REACH blocks and press G. The target can't move from that moment on. After the look
 *   (entities/gear-trap-look.js) has reached them, whoever did it has CHOOSE seconds for K (kill) or N (spare). No answer
 *   spares them. Then the suit has to wait WAIT seconds.
 * How: the host (or single player) decides and holds. gripForPlayer() checks the request and tells everybody with
 *   receiveGrip(), stepGrips() keeps a creature in its place, and judgeForPlayer() ends it. A trapped player is
 *   held by their own game (`held`), and killed there with hurtPlayer().
 *     too strong    bosses, guardians and servants
 *     safe          players in creative mode. The headmaster in survival is not, as the owner decided
 *     let go        when either of them leaves, changes to a mode without health, or is suddenly somewhere else
 * Exports: KINDS, isGearMove, startGearMove, gripForPlayer, judgeForPlayer, receiveGrip, endGrip, isJudging, answerJudge,
 *   isGripped, stepGearMoves, clearGearMoves.
 * Careful: messages are in net/gear-messages.js. Whoever is in somebody else's domain can't do this (domain-rule.js), and
 *   nobody is reached in somebody else's private space.
 */
import { E, G, NET, P } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { tone } from '../core/audio.js';
import { SUITS } from '../data/suits.js';
import { everyone, netSend, nickname } from '../net/link.js';
import { mayReach } from '../world/private-space.js';
import { hurtCreature } from '../entities/creatures.js';
import { clearGearTraps, endGearTrap, showGearTrap, travelTime } from '../entities/gear-trap-look.js';
import { tellPlayer } from '../entities/guardians.js';
import { say } from '../ui/log.js';
import { hideJudge, showJudge } from '../ui/judge-card.js';
import { bodyHeight, wornSuitKey } from './body.js';
import { hurtPlayer } from './status.js';
import { aimCreature, aimPlayer, raycastBlock } from './tools.js';

/** `pw` of a suit -> what it looks like. */
const MOVES = { icecage: 'ice', rootcage: 'root', thorncage: 'thorn' };
export const KINDS = Object.values(MOVES);
export const isGearMove = (power) => Object.hasOwn(MOVES, power);

const REACH = 30;
/** Aiming is easy: you may miss by this much more for each block of distance. */
const LOOSE = 0.05;
/** The host sees friends a little late. */
const SLACK = 8;
const WAIT = 30;
const CHOOSE = 12;
/** Somebody who is this far from where they are held was taken away by something else. */
const TORN = 5;
/** How much of its height a target of Gloomroot sinks. */
const SINK = 0.45;
/** No armour is enough for this. */
const DEADLY = 100000;
const CAUGHT = {
  ice: 'ice closes around you',
  root: 'Gloomroot pulls you into the ground',
  thorn: 'thorns grow into a cage around you',
};

/** Host: number -> { by peer id, name, kind, creature or player (a peer id), m name, home, high, closes, age }. */
const grips = new Map();
/** Host: player id -> when they may do it again. */
const waits = new Map();
let lastNumber = 0;
/** What the local player has to decide: { i, name, left, closes }. */
let judging = null;
/** What holds the local player: { i, by, kind, home, age, closes }. */
let held = null;

const heightOf = ({ t, s }) =>
  (['biped', 'tickler'].includes(t.look) ? 1.7 : t.look === 'quad' ? 1.1 : 1.3) * t.s * s;
/** How far down somebody of this kind of trap is. */
const sinkOf = ({ kind, closes, high }, age) =>
  kind === 'root' ? Math.min(1, Math.max(0, age - closes + 0.3) * 1.5) * SINK * high : 0;

export const isGripped = () => !!held;

/** G. */
export function startGearMove() {
  const wall = raycastBlock(REACH)?.t ?? Infinity;
  const creature = aimCreature(REACH, LOOSE);
  const friend = aimPlayer(REACH, LOOSE);
  const best = friend && !(creature?.t < friend.t) ? friend : creature;
  if (!best || best.t > wall + 1) {
    say(`Look at a player or a creature within ${REACH} blocks, then press G.`);
    return;
  }
  if (best.m.foe) {
    say('A teacher is too quick for that.');
    return;
  }
  P.fx.pw = 1;
  const target = best === friend ? { player: friend.m.id } : { creature: creature.m.id };
  if (NET.client) {
    netSend({ k: 'gear', c: target.creature, p: target.player });
  } else {
    gripForPlayer({ id: NET.me, uid: playerId(), p: P.p, name: nickname(), suit: wornSuitKey() }, target);
  }
}

// ---- on the host ----

const isTaken = (id) => [...grips.values()].some(({ creature, player }) => (creature?.id ?? player) === id);

/** { creature or player, p, m name, high } of what a request is about, or a text that says why not. */
function findTarget(who, { creature: creatureId, player: peerId }) {
  if (peerId) {
    const player = everyone().find(({ id }) => id === peerId);
    if (!player || peerId === who.id) {
      return '';
    }
    const m = peerId === NET.me ? nickname() : NET.others.get(peerId).name;
    const isGold = peerId === NET.me ? P.gold : NET.others.get(peerId).gold;
    if (!player.target || isGold) {
      return `${m} can\u2019t be trapped now.`;
    }
    return { player: peerId, p: player.p, m, high: peerId === NET.me ? bodyHeight() : 1.7 };
  }
  const creature = E.mobs.find(({ id }) => id === creatureId);
  if (!creature) {
    return '';
  }
  const isSafe = creature.k === 'tickler' && G.set.tickSafe;
  if (isSafe || creature.t.part === 'boss' || creature.owner || creature.gold > 0 || creature.trap) {
    return `The ${creature.t.n} is too strong for that.`;
  }
  return { creature, p: creature.p, m: `the ${creature.t.n}`, high: heightOf(creature) };
}

/** Host: who is { id, uid, p, name, suit }. */
export function gripForPlayer(who, wanted) {
  const kind = MOVES[SUITS[who.suit]?.pw];
  const now = performance.now();
  if (!kind || now < (waits.get(who.uid) ?? 0) || [...grips.values()].some(({ by }) => by === who.id)) {
    return;
  }
  const target = findTarget(who, wanted);
  if (typeof target === 'string') {
    if (target) {
      tellPlayer(who.id, target);
    }
    return;
  }
  const distance = target.p.distanceTo(who.p);
  if (
    distance > REACH + SLACK ||
    !mayReach(who.uid, target.p) ||
    isTaken(target.creature?.id ?? target.player)
  ) {
    return;
  }
  // A little less than what the player sees, for a slow connection.
  waits.set(who.uid, now + (WAIT - 1) * 1000);
  const i = ++lastNumber;
  const closes = travelTime(distance);
  const home = target.p.clone();
  grips.set(i, { ...target, by: who.id, name: who.name, kind, home, closes, age: 0 });
  const rounded = (p) => p.toArray().map((value) => +value.toFixed(2));
  const message = {
    k: 'gearcage',
    i,
    s: kind,
    w: who.id,
    n: who.name,
    t: target.player ?? '',
    m: target.m,
    f: rounded(who.p),
    p: rounded(home),
    d: +closes.toFixed(2),
    h: +target.high.toFixed(1),
  };
  netSend(message);
  receiveGrip(message);
}

/** Host: the player with this peer id kills or spares whoever they trapped. */
export function judgeForPlayer(peerId, i, kills) {
  const grip = grips.get(i);
  if (grip?.by === peerId && (!kills || grip.age > grip.closes - 0.5)) {
    finish(i, kills);
  }
}

function finish(i, kills) {
  const { creature, by } = grips.get(i);
  grips.delete(i);
  netSend({ k: 'gearfree', i, v: kills ? 1 : 0 });
  if (creature && !creature.gone) {
    creature.st.grip = 0;
    creature.p.copy(creature.home0);
    if (kills) {
      creature.hitBy = by;
      hurtCreature(creature, DEADLY, null, null, 1);
    }
  }
  endGrip(i, kills);
}

const isHere = (id) => id === NET.me || NET.others.has(id);

function stepGrips(dt) {
  for (const [i, grip] of grips) {
    grip.age += dt;
    const { creature, player, home, closes } = grip;
    const victim = player && everyone().find(({ id }) => id === player);
    const mode = player === NET.me ? G.mode : NET.others.get(player)?.mode;
    const isGone = creature ? creature.gone : !victim || !['survival', 'adventure'].includes(mode);
    const isTorn = victim && grip.age > closes + 1 && victim.p.distanceTo(home) > TORN;
    if (isGone || isTorn || !isHere(grip.by) || grip.age > closes + CHOOSE) {
      finish(i, false);
      continue;
    }
    if (creature) {
      creature.home0 = home;
      creature.st.grip = 0.5;
      creature.v.set(0, 0, 0);
      creature.p.copy(home);
      creature.p.y -= sinkOf(grip, grip.age);
    }
  }
}

// ---- in everybody's game ----

/** Somebody was trapped. See net/gear-messages.js for the fields. */
export function receiveGrip({ i, s: kind, w, n, t, m, f, p, d: closes, h: high }) {
  const home = new THREE.Vector3(...p);
  showGearTrap(i, kind, new THREE.Vector3(...f), home, closes, high);
  if (home.distanceTo(P.p) < 50) {
    tone(
      kind === 'ice' ? 900 : 120,
      0.6,
      kind === 'ice' ? 'triangle' : 'sawtooth',
      kind === 'ice' ? 300 : 60,
    );
  }
  if (w === NET.me) {
    P.fx.pw = WAIT;
    judging = { i, name: m, closes, left: closes + CHOOSE };
  }
  if (t && t === NET.me) {
    held = { i, by: n, kind, home, age: 0, closes, high };
    say(`${n}\u2019s ${CAUGHT[kind]}. You can\u2019t escape!`);
  }
}

/** It is over, for everybody. */
export function endGrip(i, kills) {
  endGearTrap(i, kills);
  if (judging?.i === i) {
    say(kills ? `You killed ${judging.name}.` : `You let ${judging.name} go.`);
    judging = null;
    hideJudge();
  }
  if (held?.i !== i) {
    return;
  }
  const { by, home } = held;
  held = null;
  P.fx.freeze = 0;
  if (P.p.distanceTo(home) < TORN) {
    P.p.copy(home);
  }
  if (kills) {
    P.fx.safe = 0;
    hurtPlayer(DEADLY, by, 'player');
  } else {
    P.fx.safe = 1;
    say(`${by} let you go.`);
  }
}

/** Has the local player trapped somebody who is not killed or spared yet? */
export const isJudging = () => !!judging;

/** Kill or spare. False when there is nobody to decide about, or they are not trapped yet. */
export function answerJudge(kills) {
  if (!judging || judging.left > CHOOSE) {
    return false;
  }
  const { i } = judging;
  if (NET.client) {
    netSend({ k: 'gearend', i, v: kills ? 1 : 0 });
    hideJudge();
    judging.answered = true;
  } else {
    judgeForPlayer(NET.me, i, kills);
  }
  return true;
}

/** Every frame, before the creatures move. */
export function stepGearMoves(dt) {
  if (!NET.client) {
    stepGrips(dt);
  }
  if (judging) {
    judging.left -= dt;
    if (judging.left < -5) {
      // The host's answer got lost.
      judging = null;
      hideJudge();
    } else if (judging.left <= CHOOSE && !judging.answered) {
      showJudge(judging, Math.max(0, Math.ceil(judging.left)), answerJudge);
    }
  }
  if (!held) {
    return;
  }
  held.age += dt;
  if (P.p.distanceTo(held.home) > TORN || held.age > held.closes + CHOOSE + 5) {
    held = null;
    return;
  }
  P.fx.freeze = Math.max(P.fx.freeze || 0, 0.3);
  P.v.set(0, 0, 0);
  P.p.copy(held.home);
  P.p.y -= sinkOf(held, held.age);
}

/** When another place or world starts. */
export function clearGearMoves() {
  grips.clear();
  waits.clear();
  judging = null;
  held = null;
  hideJudge();
  clearGearTraps();
}
