/*
 * Cairnroots: the guardians of the Gloomroot power.
 *
 * What: raises them two at a time, calls them back, and carries out the tasks their owner types.
 * How: a guardian is a creature (key "cairnroot") with
 *     owner  the player id of whoever raised it (core/identity.js),
 *     jobs   a list of jobs, done one after the other: { do, ...details },
 *     tasked true once it was given a task, and post, the place where it finished that.
 *   commands/guardian-tasks.js turns typed words into jobs. stepGuardian() runs the first job every frame:
 *   each function in JOBS fills in the plan (goal, speed, stop) that creature-ai.js then walks, and
 *   returns true when the job is finished. A guardian without a task stays near its owner and fights
 *   angry creatures that come close. After a task it waits where it finished, until "golems come back" calls it.
 *   So that a crowd of them doesn't stand in one spot, every guardian has a slot: a place in rings around its
 *   owner, or around the spot that a whole group was sent to (spotAround). One that makes no progress sinks into the ground and rises near
 *   its goal, so walls and water never stop a task.
 *   Creatures and players that the moss has corrupted (servants.js) have an owner too and do the same jobs.
 *   Guardians with `born` climbed out of the moss by themselves (moss-golems.js).
 *   Shadow hands (shadow-hands.js) do these jobs too, but only while there is no player to go after. Snaplings
 *   (snaplings.js) stay near their owner and look for monsters by themselves.
 *   When everybody travels to another dimension, takeAlong() and arriveWith() bring them too.
 *   st.work and st.rise are short timers that only drive the animation (flag bits 64 and 128).
 *   So do the friendly creatures of the private dimensions, for whoever told them last (natives.js).
 * Exports: ENDLESS, standingSpot, riseAt, sendOff, walkTo, work, creaturesToGrab, nameFor, hasEnemy, MOST_GUARDIANS, HUNT_DAMAGE, isGuardian, guardiansOf, raiseGuardians, raiseFromMoss, callGuardians,
 *   raiseHunter, raiseGiant, isGiant, dismissGuardians, takeAlong, arriveWith, stepGuardian, tellPlayer.
 * Careful: host only. X makes at most MOST_GUARDIANS per owner, but the moss has no limit. Anything done
 *   for each guardian can run a thousand times, so keep it cheap and quiet (thud, dustFor). They never hurt players or each
 *   other, except the hunters of a Gloom Domain (raiseHunter), who go after everybody caught in it. Digging and gathering go through world/edits.js, so moss stays whole and undo works.
 */
import { WORLD_BOTTOM, WORLD_TOP } from '../core/constants.js';
import { clamp, rnd } from '../core/utils.js';
import { G, P, W, E, NET } from '../core/state.js';
import { tone } from '../core/audio.js';
import { BLOCKS } from '../data/blocks.js';
import { netSend } from '../net/link.js';
import { isSolid, onLand, middleOf, readCell } from '../world/voxels.js';
import { luckySparkstones, sparkReport, SPARK_PLACE } from '../world/sparkstone.js';
import { setBlocks, placeWithUndo } from '../world/edits.js';
import { isSheltered } from '../world/private-space.js';
import { isSpared } from '../world/immunity.js';
import { strike as strikePlayer } from '../player/golem-burst.js';
import { gainItem } from '../player/inventory.js';
import { performForGuardian, digCells, joinTask } from '../commands/guardian-tasks.js';
import { say } from '../ui/log.js';
import { burst } from './particles.js';
import { spawnCreature, removeCreatures, hurtCreature, nearest, isAngry } from './creatures.js';
import { trapCreature } from './moss-trap.js';
import { HAND_DAMAGE, isHand, stepHand } from './shadow-hands.js';
import { HELPER_STRIKE, isHelper, masterOf } from './natives.js';
import { golemsOf, isServant, letGo, letOneGo } from './servants.js';
import { SNAP_DAMAGE, isSnapling, seekEnemy } from './snaplings.js';

/** This many can be made with X. Those out of the moss don't count. */
export const MOST_GUARDIANS = 100;
const AT_ONCE = 2;
/** Enough to knock out most creatures in one or two blows. */
const STRIKE = 40;
const SERVANT_STRIKE = 15;
const TRAP_REACH = 40;
/** A short wind-up, so that you see who does it. */
const WIND_UP = 0.25;
/** What the golems of a Gloom Domain do to a player with one hit: ten times STRIKE (player/smite.js), and seconds between two hits. */
export const HUNT_DAMAGE = 400;
const HUNT_PAUSE = 1.6;
const GROUP_WIND_UP = 0.8;
/** Guardians near their owner stand on rings, this far from the owner and from each other. */
const FIRST_RING = 4.5;
const RING_GAP = 3.5;
const EARTH_COLORS = ['#6f6a5e', '#5a3524', '#7f8f35'];

export const isGuardian = (creature) => !!creature.t.owned;
/** Cairnroots and servants. Shadow hands take orders separately, and Snaplings take none. */
export const guardiansOf = (owner) =>
  E.mobs.filter((creature) => creature.owner === owner && !isHand(creature) && !isSnapling(creature));

/** Show a line to one player, wherever they are. */
export function tellPlayer(peerId, text) {
  if (peerId === NET.me) {
    say(text);
  } else {
    netSend({ k: 'tell', to: peerId, t: text });
  }
}

/** Somewhere to stand in this column, close to height y, or null. */
export function standingSpot(x, y, z) {
  [x, z] = onLand(x, z, 2);
  const free = (cy) => !isSolid(Math.floor(x), cy, Math.floor(z));
  for (let cy = Math.min(WORLD_TOP, Math.floor(y) + 3); cy > WORLD_BOTTOM; cy--) {
    if (!free(cy - 1) && free(cy) && free(cy + 1)) {
      return new THREE.Vector3(x, cy + 0.02, z);
    }
  }
  return null;
}

/** Place number `place` on rings around a point. With `inner` 0 the first place is the point itself. */
function spotAround(centre, place, inner = FIRST_RING) {
  let radius = inner;
  let left = place;
  let room = Math.max(1, Math.floor((2 * Math.PI * radius) / 3));
  while (left >= room) {
    left -= room;
    radius += RING_GAP;
    room = Math.floor((2 * Math.PI * radius) / 3);
  }
  const angle = (left / room) * Math.PI * 2 + radius;
  const [x, z] = onLand(centre.x + Math.cos(angle) * radius, centre.z + Math.sin(angle) * radius, 3);
  return new THREE.Vector3(x, centre.y, z);
}

/** A sound, but never a hundred at the same time. */
let lastThud = 0;
function thud(...sound) {
  if (performance.now() - lastThud > 70) {
    lastThud = performance.now();
    tone(...sound);
  }
}

/** Some dust: `amount` specks, on average, times how much of it (0 to 1). */
function puff(position, amount, dust, speed) {
  burst(position, EARTH_COLORS, Math.floor(amount * dust + Math.random()), speed);
}

/** Sink into the ground here and rise there. dust 1 is a lot, less for a crowd. */
export function riseAt(guardian, position, dust = 1) {
  puff(guardian.p, 14, dust, 3);
  guardian.p.copy(position);
  guardian.v.set(0, 0, 0);
  guardian.st.rise = 0.8;
  guardian.progress = null;
  puff(guardian.p, 26, dust, 4);
  if (guardian.p.distanceTo(P.p) < 50) {
    thud(70, 0.6, 'triangle', 130);
  }
}

function riseNear(guardian, goal, reach = 2.5) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const angle = rnd(0, Math.PI * 2);
    const spot = standingSpot(goal.x + Math.cos(angle) * reach, goal.y, goal.z + Math.sin(angle) * reach);
    if (spot && Math.abs(spot.y - goal.y) < 10) {
      return riseAt(guardian, spot);
    }
  }
  return riseAt(guardian, goal.clone());
}

/** A guardian can end up inside what it built. It then rises on top, or beside it. */
function getOutOfBlocks(guardian) {
  if (guardian.gone) {
    return;
  }
  const [x, y, z] = guardian.p.toArray().map((value) => Math.floor(value + 0.05));
  if (!isSolid(x, y, z) && !isSolid(x, y + 1, z)) {
    return;
  }
  for (let cy = y; cy < WORLD_TOP; cy++) {
    if (isSolid(x, cy - 1, z) && !isSolid(x, cy, z) && !isSolid(x, cy + 1, z)) {
      riseAt(guardian, new THREE.Vector3(guardian.p.x, cy + 0.02, guardian.p.z));
      return;
    }
  }
}

const dustFor = (count) => Math.min(1, 12 / count);

/** The first free place in the rings around this owner. */
function freeSlot(own) {
  const taken = new Set(own.map((guardian) => guardian.slot));
  let slot = 0;
  while (taken.has(slot)) {
    slot++;
  }
  return slot;
}

/** X: two more. Above the limit the oldest that X made leave. Returns the message to show. */
export function raiseGuardians(owner, position, yaw) {
  const own = guardiansOf(owner);
  const made = own.filter((guardian) => !guardian.born);
  const leaving = made.slice(0, Math.max(0, made.length + AT_ONCE - MOST_GUARDIANS));
  leaving.forEach((guardian) => own.splice(own.indexOf(guardian), 1));
  sendOff(leaving);
  for (let i = 0; i < AT_ONCE; i++) {
    const side = i ? 1 : -1;
    const x = position.x + Math.sin(yaw) * 3.5 + Math.cos(yaw) * 2.4 * side;
    const z = position.z + Math.cos(yaw) * 3.5 - Math.sin(yaw) * 2.4 * side;
    const guardian = spawnCreature('cairnroot', position.x, position.y, position.z, { owner });
    guardian.slot = freeSlot(own);
    guardian.yaw = yaw + Math.PI;
    own.push(guardian);
    riseAt(guardian, standingSpot(x, position.y, z) || position.clone());
  }
  if (leaving.length) {
    return `You have ${own.length} Cairnroots. X makes at most ${MOST_GUARDIANS}, so its two oldest left. Moss has no limit.`;
  }
  return own.length > AT_ONCE
    ? `Two more Cairnroots rise. You have ${own.length}.`
    : 'Your Cairnroots rise. Punch one to give it a task.';
}

const GIANT_SIZE = 2.4;
const MOST_GIANTS = 5;
export const isGiant = (guardian) => guardian.k === 'cairnroot' && guardian.s > 2;

/** The moss of an open Gloom Domain grows a giant one: twice as strong, twice as tough. Returns the message. */
export function raiseGiant(owner, position, yaw) {
  if (guardiansOf(owner).filter(isGiant).length >= MOST_GIANTS) {
    return `You have ${MOST_GIANTS} giant golems, and the moss can\u2019t feed more.`;
  }
  const spot =
    standingSpot(position.x + Math.sin(yaw) * 6, position.y, position.z + Math.cos(yaw) * 6) ||
    position.clone();
  const giant = spawnCreature('cairnroot', spot.x, spot.y, spot.z, { owner, born: 1, s: GIANT_SIZE });
  giant.hp = giant.t.hp * 2;
  giant.slot = freeSlot(guardiansOf(owner));
  giant.jobs = [];
  riseAt(giant, spot);
  return 'A giant golem rises. It hits twice as hard, and takes ten hits with the Sparkstone pickaxe.';
}

/** One climbs out of the moss at this spot and then goes to its owner, like all the others. `push` is its way out of a wall. */
export function raiseFromMoss(owner, spot, push) {
  const slot = freeSlot(guardiansOf(owner));
  const guardian = spawnCreature('cairnroot', spot.x, spot.y, spot.z, { owner, born: 1 });
  guardian.slot = slot;
  guardian.jobs = [{ do: 'climb' }];
  riseAt(guardian, spot);
  guardian.v.copy(push);
  if (push.x || push.z) {
    guardian.yaw = Math.atan2(push.x, push.z);
  }
  joinTask(guardian);
}

/** A golem of an open Gloom Domain climbs out of the ground next to its prey: { creature } or { player peer id }. */
export function raiseHunter(owner, domain, prey, position) {
  const angle = rnd(0, Math.PI * 2);
  const away = rnd(2.5, 4.5);
  const spot = standingSpot(
    position.x + Math.sin(angle) * away,
    position.y,
    position.z + Math.cos(angle) * away,
  );
  if (!spot || Math.abs(spot.y - position.y) > 8) {
    return null;
  }
  const guardian = spawnCreature('cairnroot', spot.x, spot.y, spot.z, { owner, born: 1 });
  guardian.domain = domain;
  guardian.jobs = [{ do: 'climb' }, { do: 'hunt', ...prey }];
  riseAt(guardian, spot);
  return guardian;
}

/** "golems come back": all of them drop what they do and rise around their owner. Returns the message. */
export function callGuardians(owner, position) {
  const own = guardiansOf(owner);
  own.forEach((guardian, slot) => {
    guardian.slot = slot;
    if (guardian.trap) {
      return;
    }
    guardian.jobs = [];
    guardian.tasked = false;
    guardian.post = null;
    guardian.order = null;
    const spot = spotAround(position, slot);
    riseAt(guardian, standingSpot(spot.x, spot.y, spot.z) || position.clone(), dustFor(own.length));
  });
  return own.length
    ? `Your ${own.length} Cairnroots are back.`
    : 'You have no Cairnroots. Press X to raise two.';
}

export function sendOff(leaving) {
  leaving.forEach((guardian) => puff(guardian.p, 20, dustFor(leaving.length), 3));
  removeCreatures(leaving);
}

/** Jobs that are not about a place or a creature left behind. A command being carried out right now is done. */
const TRAVELLING_JOBS = ['spark', 'guard', 'come', 'stay', 'dance', 'perform', 'dig', 'leave'];
const jobsToTake = ({ jobs = [] }) =>
  jobs
    .filter((job, i) => TRAVELLING_JOBS.includes(job.do) && !(i === 0 && job.do === 'perform'))
    .map((job) => (job.do === 'spark' ? { ...job, spot: null } : job));

/** Before everybody travels: take the guardians out of this place. Trapped ones stay in their trap. */
export function takeAlong() {
  const leaving = E.mobs.filter(
    (creature) => creature.owner && !creature.trap && !creature.domain && !creature.life,
  );
  removeCreatures(leaving);
  return leaving.map((guardian) => {
    const { k, id, soul, owner, hp, s, slot, born, group } = guardian;
    const jobs = jobsToTake(guardian);
    return {
      k,
      id,
      soul,
      owner,
      hp,
      s,
      slot,
      born,
      group,
      jobs,
      tasked: !!guardian.tasked && jobs.length > 0,
    };
  });
}

/** After travelling: they rise around the point of arrival and go on with what they were told. */
export function arriveWith(travellers, position) {
  travellers.forEach(({ k, id, owner, hp, s, born, ...rest }, i) => {
    const spot = spotAround(position, i);
    const { x, y, z } = standingSpot(spot.x, spot.y, spot.z) || position;
    Object.assign(spawnCreature(k, x, y, z, { id, owner, hp, s, born }), rest);
  });
}

/** All of one player's Cairnroots go, and with `servants` those are set free. Returns how many went. */
export function dismissGuardians(owner, servants = false) {
  const leaving = golemsOf(owner);
  sendOff(leaving);
  if (servants) {
    letGo(owner);
  }
  return leaving.length;
}

// ---- helpers for the jobs ----

const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Walk to a point. True when it is within `stop` blocks. */
export function walkTo({ guardian, plan }, point, stop, hurry = 1.7) {
  plan.goal = point;
  plan.stop = stop;
  plan.speed *= hurry;
  return flatDistance(guardian.p, point) <= stop + 0.4 && Math.abs(guardian.p.y - point.y) < 12;
}

/** Keep to a place in the rings around a point that may move, without shuffling at every small step. */
function keepPlace(context, centre, place, hurry) {
  const { guardian, plan } = context;
  const spot = spotAround(centre, place);
  const distance = flatDistance(guardian.p, spot);
  guardian.moving = distance > (guardian.moving ? 2 : 4);
  if (guardian.moving) {
    walkTo(context, spot, 1.6, hurry);
  } else {
    plan.speed = 0;
  }
}

function slotOf(guardian) {
  if (guardian.slot === undefined) {
    // After loading a world the slots are handed out again, to everybody at once.
    guardiansOf(guardian.owner).forEach((own, slot) => (own.slot = slot));
  }
  return guardian.slot;
}

export function work(guardian, seconds = 0.4) {
  guardian.st.work = seconds;
}

function strike(context, enemy) {
  const { guardian } = context;
  const reach = 1.6 + 0.5 * enemy.t.s * enemy.s;
  if (walkTo(context, enemy.p, reach) && guardian.cd < 0) {
    guardian.cd = 0.8;
    work(guardian);
    thud(95, 0.12, 'square', 55);
    hurtCreature(
      enemy,
      isHelper(guardian)
        ? HELPER_STRIKE
        : isHand(guardian)
          ? HAND_DAMAGE
          : isSnapling(guardian)
            ? SNAP_DAMAGE
            : (isServant(guardian) ? SERVANT_STRIKE : STRIKE) * (isGiant(guardian) ? 2 : 1),
      null,
      enemy.p.clone().sub(guardian.p).setY(0).normalize(),
    );
  }
}

/** The nearest creature a job is about. Never a guardian, which it couldn't hurt, or an invincible Tickler. */
function findCreature({ guardian }, { kind, hostile }, reach = 90) {
  const found = nearest(guardian.p, E.mobs, (creature) => {
    if (creature.owner || creature === guardian || (creature.k === 'tickler' && G.set.tickSafe)) {
      return false;
    }
    if (kind) {
      return creature.k === kind;
    }
    if (isHelper(guardian) && isHelper(creature)) {
      return false;
    }
    const isMonster = creature.t.hos && creature.t.hos !== 3;
    return creature.k !== 'dummy' && (!hostile || isMonster || creature.mad > 0);
  });
  return found && found.p.distanceTo(guardian.p) < reach ? found : null;
}

/** Whatever stands close to a point and can be hurt, for shadow hands that come up there. */
export const creaturesToGrab = (point, reach) =>
  E.mobs.filter(
    (creature) =>
      !creature.owner &&
      creature.t.sp > 0 &&
      !(creature.k === 'tickler' && G.set.tickSafe) &&
      creature.p.distanceTo(point) < reach,
  );

export const hasEnemy = (guardian, wanted) => !!findCreature({ guardian }, wanted);

/** Every angry creature. Hundreds of guardians ask, so the list is only made a few times a second. */
let angry = [];
let angryMade = 0;
function angryCreatures() {
  if (Math.abs(performance.now() - angryMade) > 100) {
    angryMade = performance.now();
    angry = E.mobs.filter((creature) => !creature.owner && !creature.trap && isAngry(creature));
  }
  return angry;
}

/** An angry creature close to a point, for guarding. Looking is slow in a crowd, so not every frame. */
function threatNear({ guardian }, point) {
  if (!(guardian.st.look > 0)) {
    guardian.st.look = 0.4;
    guardian.threat = nearest(point, angryCreatures(), (creature) => !creature.gone && !creature.trap);
  }
  const threat = guardian.threat;
  return threat && !threat.gone && threat.p.distanceTo(point) < 11 ? threat : null;
}

/** Run `job.left` seconds. */
function forSeconds(job, dt, seconds) {
  job.left = (job.left ?? seconds) - dt;
  return job.left <= 0;
}

function giveBlocks(owner, block, amount) {
  if (owner.id === NET.me) {
    gainItem('b:' + block, amount);
  } else {
    netSend({ k: 'gift', to: owner.id, b: block, n: amount });
  }
}

/** What the owner calls this one, or a group of them. */
export const nameFor = (guardian, count) =>
  (isHelper(guardian) ? guardian.t.n : isHand(guardian) ? 'shadow hand' : 'Cairnroot') +
  (count > 1 ? 's' : '');

/** Give the owner what this one collected. The last one of a group to finish says how much it was. */
function handOver({ load, block, got = 0 }, owner, guardian) {
  if (got) {
    giveBlocks(owner, block, got);
  }
  load.got += got;
  load.busy--;
  if (!load.busy && load.got) {
    const who = nameFor(guardian, load.team);
    const rest = load.wanted > load.got ? ' That was all there is close by.' : '';
    tellPlayer(owner.id, `Your ${who} brought you ${load.got} ${BLOCKS[block].n}.${rest}`);
  }
}

/** How many blocks a guardian looks through in one go when it has to be lucky, and how often it tries. */
const ROCKS_AT_ONCE = 40;
const LUCKY_TRIES = 6;
/**
 * How many Sparkstone one of the headmaster's carries at a time: up to ten, and more when a huge number was
 * asked for, so that they are done after about eight trips. There is no limit to how many they can bring.
 */
function shareOf({ wanted, team }) {
  const each = Math.ceil(wanted / team);
  return Number.isFinite(each) ? clamp(each, 1, Math.max(10, Math.ceil(each / 8))) : 10;
}
/** Seconds between two messages about how far they are, when they go on until they are told to stop. */
const NEWS_EVERY = 30;

const JOBS = {
  /** Just out of the moss: take a moment. */
  climb({ plan, dt }, job) {
    plan.speed = 0;
    return forSeconds(job, dt, 1.5);
  },
  guard(context) {
    const { owner, plan } = context;
    if (!owner) {
      plan.speed = 0;
      return false;
    }
    const threat = threatNear(context, owner.p);
    if (threat) {
      strike(context, threat);
    } else {
      keepPlace(context, owner.p, slotOf(context.guardian));
    }
    return false;
  },
  follow(context, job) {
    const target = job.creature || context.owner;
    if (!target || target.gone) {
      return true;
    }
    keepPlace(context, target.p, job.creature ? job.place : slotOf(context.guardian), 1.9);
    return false;
  },
  come: (context, job) =>
    !context.owner || walkTo(context, spotAround(context.owner.p, job.place, 3), 1.6, 1.9),
  /** After a task: wait at the place where it was finished, and fight what gets angry there. */
  wait(context) {
    const { guardian } = context;
    guardian.post = guardian.post || guardian.p.clone();
    const threat = threatNear(context, guardian.post);
    if (threat) {
      strike(context, threat);
    } else if (walkTo(context, guardian.post, 1)) {
      context.plan.speed = 0;
    }
    return false;
  },
  stay({ plan }) {
    plan.speed = 0;
    return false;
  },
  go: (context, job) => walkTo(context, spotAround(job.p, job.place, 0), 2),
  /** Walk round a point and fight what gets angry there. */
  patrol(context, job) {
    const threat = threatNear(context, job.p);
    if (threat) {
      strike(context, threat);
      return false;
    }
    job.angle = job.angle ?? job.place * 2.4;
    const corner = job.p.clone();
    corner.x += Math.cos(job.angle) * 8;
    corner.z += Math.sin(job.angle) * 8;
    if (walkTo(context, corner, 1.5, 1)) {
      job.angle += 0.8;
    }
    return false;
  },
  fight(context, job) {
    if (!job.enemy || job.enemy.gone) {
      if (job.count === 0) {
        return true;
      }
      job.enemy = findCreature(context, job);
      job.count = job.count && job.count - 1;
    }
    if (!job.enemy) {
      return true;
    }
    strike(context, job.enemy);
    return false;
  },
  trap(context, job) {
    const { guardian, players } = context;
    const target = job.creature;
    if (!target || target.gone || target.trap) {
      return true;
    }
    // The moss reaches it from here, unless it is far away.
    if (walkTo(context, target.p, TRAP_REACH)) {
      context.plan.speed = 0;
      work(guardian);
      trapCreature(target, guardian.owner, players);
      return true;
    }
    return false;
  },
  /** Carry a creature to the owner. */
  bring(context, job) {
    const { guardian, owner } = context;
    const target = job.creature;
    if (!owner || !target || target.gone || target.trap) {
      return true;
    }
    if (!job.holding) {
      job.holding = walkTo(context, target.p, 2);
      return false;
    }
    const there = walkTo(context, owner.p, 3);
    target.v.set(0, 0, 0);
    target.p.set(guardian.p.x, guardian.p.y + (there ? 0.3 : 3.2), guardian.p.z);
    if (there) {
      const towards = owner.p.clone().sub(guardian.p).setY(0).normalize();
      target.p.addScaledVector(towards, 1.2);
      if (isSolid(...target.p.toArray().map(Math.floor))) {
        target.p.copy(owner.p);
      }
      target.home = null;
    }
    return there;
  },
  /** Collect blocks, then hand them over. job.load is shared by the whole group: whoever is free takes the next. */
  gather(context, job) {
    const { guardian, owner, dt } = context;
    const { load } = job;
    job.cell = job.cell ?? load.cells.shift();
    load.begun = true;
    if (job.cell !== undefined) {
      const index = job.cell;
      const point = middleOf(index);
      point.y -= 0.5;
      if (readCell(index) !== job.block || W.moss.has(index)) {
        job.cell = undefined;
      } else if (walkTo(context, point, 3)) {
        work(guardian);
        if (forSeconds(job, dt, 0.35)) {
          job.left = undefined;
          job.cell = undefined;
          setBlocks([[index, 0]]);
          burst(point, [BLOCKS[job.block].c], 6, 2);
          job.got = (job.got || 0) + 1;
        }
      }
      return false;
    }
    if (!owner || (job.got && !walkTo(context, owner.p, 3))) {
      return !owner;
    }
    handOver(job, owner, guardian);
    return true;
  },
  /**
   * Bring Sparkstone, see world/sparkstone.js. The headmaster's guardians know where it is and dig it up every
   * time. Everybody else's look through rock with the same luck as a player. The holes close behind them.
   */
  spark(context, job) {
    const { guardian, owner, dt } = context;
    const { load } = job;
    if (!owner) {
      return true;
    }
    if (W.dimension !== 'emberdeep') {
      if (!load.told) {
        load.told = true;
        tellPlayer(owner.id, SPARK_PLACE);
      }
      return true;
    }
    if (job.got) {
      if (walkTo(context, owner.p, 3)) {
        giveBlocks(owner, job.block, job.got);
        load.got += job.got;
        job.got = 0;
        if (load.wanted === Infinity && performance.now() > (load.news || 0)) {
          load.news = performance.now() + NEWS_EVERY * 1000;
          tellPlayer(
            owner.id,
            `${load.got} Sparkstone so far, and your ${nameFor(guardian, 2)} go on. To end it, say: ${isHand(guardian) ? 'hands' : 'golems'}, stop`,
          );
        }
        job.spot = null;
      }
      return false;
    }
    if (!job.spot) {
      if (load.left <= 0 || job.tries >= LUCKY_TRIES) {
        load.busy--;
        if (!load.busy) {
          tellPlayer(owner.id, sparkReport(load));
        }
        return true;
      }
      if (load.known) {
        job.share = Math.min(load.left, shareOf(load));
        load.left -= job.share;
      }
      const angle = rnd(0, Math.PI * 2);
      const away = rnd(8, 20);
      const [x, z] = onLand(owner.p.x + Math.cos(angle) * away, owner.p.z + Math.sin(angle) * away, 3);
      job.spot = new THREE.Vector3(x, owner.p.y, z);
      job.left = undefined;
    }
    if (!walkTo(context, job.spot, 2)) {
      return false;
    }
    context.plan.speed = 0;
    work(guardian);
    if (!(guardian.st.dust > 0)) {
      guardian.st.dust = 0.4;
      puff(guardian.p, 5, dustFor(load.team), 3);
    }
    if (!forSeconds(job, dt, load.known ? 1 : 2.5)) {
      return false;
    }
    if (load.known) {
      job.got = job.share;
    } else {
      job.tries = (job.tries || 0) + 1;
      load.searched += ROCKS_AT_ONCE;
      job.got = luckySparkstones(ROCKS_AT_ONCE);
      load.left -= job.got;
      job.spot = job.got ? job.spot : null;
    }
    return false;
  },
  /** There was only work for a few of the group: go along with one of them and lend a hand until it is done. */
  help(context, job) {
    const lead = job.guardian;
    if (lead.gone || !lead.jobs?.includes(job.job)) {
      return true;
    }
    if (walkTo(context, spotAround(lead.p, job.place % 24, 3), 1.5)) {
      context.plan.speed = 0;
    }
    if (lead.st.work > 0) {
      work(context.guardian);
    }
    return false;
  },
  dig({ guardian, plan, dt }, job) {
    plan.speed = 0;
    work(guardian);
    if (!forSeconds(job, dt, WIND_UP)) {
      return false;
    }
    const spot = guardian.p.clone();
    placeWithUndo(digCells(job.text, guardian).map((index) => [index, 0]));
    burst(spot, EARTH_COLORS, 40, 6);
    if (!isSolid(Math.floor(spot.x), Math.floor(spot.y - 0.5), Math.floor(spot.z))) {
      riseNear(guardian, spot, 3.2);
    }
    return true;
  },
  /** Anything the command bar can do: build, spawn, change the weather, ... */
  perform({ guardian, plan, dt }, job) {
    plan.speed = 0;
    work(guardian);
    // A whole group takes a little longer, so that you see all of them at work.
    if (!forSeconds(job, dt, job.team > 1 ? GROUP_WIND_UP : WIND_UP)) {
      return false;
    }
    // Most tasks are done at once; asking Claude takes a moment.
    performForGuardian(guardian, job).then(() => getOutOfBlocks(guardian));
    getOutOfBlocks(guardian);
    return true;
  },
  dance({ guardian, plan, dt }, job) {
    plan.speed = 0;
    guardian.st.dance = 0.3;
    return forSeconds(job, dt, 8);
  },
  /** In a Gloom Domain (gloom-golems.js): go after a creature or a player, { p, id }, until the domain has another. */
  hunt(context, job) {
    const { guardian, players } = context;
    const prey = job.creature || players.find(({ id, target }) => id === job.player && target);
    const domain = W.realms.find(({ id }) => id === guardian.domain);
    if (!prey || prey.gone || isSheltered(prey.p) || isSpared(domain, prey.uid)) {
      return true;
    }
    if (job.creature) {
      strike(context, prey);
    } else if (walkTo(context, prey.p, 2.2) && Math.abs(prey.p.y - guardian.p.y) < 3 && guardian.cd < 0) {
      guardian.cd = HUNT_PAUSE;
      work(guardian);
      thud(95, 0.12, 'square', 55);
      strikePlayer(prey.id, HUNT_DAMAGE, 'a Cairnroot');
    }
    return false;
  },
  leave({ guardian }) {
    if (isServant(guardian)) {
      letOneGo(guardian);
      return true;
    }
    burst(guardian.p, EARTH_COLORS, 26, 3);
    removeCreatures([guardian]);
    return true;
  },
};

/** Jobs without an end give way to the next one after a while ("stay here then dance"). */
export const ENDLESS = ['guard', 'follow', 'stay', 'patrol'];
const ENDLESS_SECONDS = 10;

/** Notice when a guardian is stuck or very far from its goal, and let it sink and rise there. */
function helpWhenStuck(guardian, plan, dt) {
  if (!plan.goal || !plan.speed) {
    guardian.progress = null;
    return;
  }
  const distance = guardian.p.distanceTo(plan.goal);
  if (flatDistance(guardian.p, plan.goal) <= plan.stop + 0.4 && distance < 12) {
    guardian.progress = null;
    return;
  }
  const progress = guardian.progress;
  if (!progress || distance < progress.best - 1) {
    guardian.progress = { best: distance, waited: 0 };
    return;
  }
  progress.waited += dt;
  if (progress.waited > 2 || distance > 60) {
    riseNear(guardian, plan.goal, Math.max(1.5, plan.stop * 0.8));
  }
}

/** One frame of a guardian's task. Fills in `plan` for creature-ai.js. */
export function stepGuardian(guardian, dt, players, plan) {
  const jobs = (guardian.jobs = guardian.jobs || []);
  if (isSnapling(guardian)) {
    seekEnemy(guardian);
  }
  const job = jobs[0] || { do: guardian.tasked ? 'wait' : 'guard' };
  const owner = players.find((player) => player.uid === masterOf(guardian));
  const context = { guardian, owner, players, plan, dt };
  if (isHand(guardian) && stepHand(context)) {
    helpWhenStuck(guardian, plan, dt);
    return;
  }
  let done = JOBS[job.do](context, job);
  if (guardian.gone) {
    return;
  }
  if (!done && jobs.length > 1 && ENDLESS.includes(job.do)) {
    job.passed = (job.passed || 0) + dt;
    done = job.passed > ENDLESS_SECONDS;
  }
  helpWhenStuck(guardian, plan, dt);
  if (done && jobs[0] === job) {
    jobs.shift();
  }
}
