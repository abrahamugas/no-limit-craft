/*
 * Cairnroots: the two guardians of the Gloomroot power.
 *
 * What: raises them, brings them back, and carries out the tasks their owner types.
 * How: a guardian is a creature (key "cairnroot") with
 *     owner  the player id of whoever raised it (core/identity.js),
 *     jobs   a list of jobs, done one after the other: { do, ...details },
 *     tasked true once it was given a task, and post, the place where it finished that.
 *   commands/guardian-tasks.js turns typed words into jobs. stepGuardian() runs the first job every frame:
 *   each function in JOBS fills in the plan (goal, speed, stop) that creature-ai.js then walks, and
 *   returns true when the job is finished. A guardian without a task stays near its owner and fights
 *   angry creatures that come close. After a task it waits where it finished, until X calls it back. One that makes no progress sinks into the ground and rises near
 *   its goal, so walls and water never stop a task.
 *   st.work and st.rise are short timers that only drive the animation (flag bits 64 and 128).
 * Exports: GUARDIANS, isGuardian, guardiansOf, raiseGuardians, dismissGuardians, stepGuardian, tellPlayer.
 * Careful: host only. There are never more than GUARDIANS per owner. They never hurt players or each
 *   other. Digging and gathering go through world/edits.js, so moss stays whole and undo works.
 */
import { WORLD_X, WORLD_Y, WORLD_Z } from '../core/constants.js';
import { clamp, rnd } from '../core/utils.js';
import { G, W, E, NET } from '../core/state.js';
import { tone } from '../core/audio.js';
import { BLOCKS } from '../data/blocks.js';
import { netSend } from '../net/link.js';
import { isSolid } from '../world/voxels.js';
import { setBlocks, placeWithUndo } from '../world/edits.js';
import { gainItem } from '../player/inventory.js';
import { performForGuardian, digCells } from '../commands/guardian-tasks.js';
import { say } from '../ui/log.js';
import { burst } from './particles.js';
import { spawnCreature, removeCreatures, hurtCreature, nearest, isAngry } from './creatures.js';
import { trapCreature } from './moss-trap.js';

export const GUARDIANS = 2;
const STRIKE = 9;
const TRAP_REACH = 40;
/** A short wind-up, so that you see who does it. */
const WIND_UP = 0.25;
const EARTH_COLORS = ['#6f6a5e', '#5a3524', '#7f8f35'];

export const isGuardian = (creature) => !!creature.t.owned;
export const guardiansOf = (owner) => E.mobs.filter((creature) => creature.owner === owner);

/** Show a line to one player, wherever they are. */
export function tellPlayer(peerId, text) {
  if (peerId === NET.me) {
    say(text);
  } else {
    netSend({ k: 'tell', to: peerId, t: text });
  }
}

/** Somewhere to stand in this column, close to height y, or null. */
function standingSpot(x, y, z) {
  x = clamp(x, 2, WORLD_X - 3);
  z = clamp(z, 2, WORLD_Z - 3);
  const free = (cy) => !isSolid(Math.floor(x), cy, Math.floor(z));
  for (let cy = Math.min(WORLD_Y, Math.floor(y) + 3); cy > 0; cy--) {
    if (!free(cy - 1) && free(cy) && free(cy + 1)) {
      return new THREE.Vector3(x, cy + 0.02, z);
    }
  }
  return null;
}

/** Sink into the ground here and rise there. */
function riseAt(guardian, position) {
  burst(guardian.p, EARTH_COLORS, 14, 3);
  guardian.p.copy(position);
  guardian.v.set(0, 0, 0);
  guardian.st.rise = 0.8;
  guardian.progress = null;
  burst(guardian.p, EARTH_COLORS, 26, 4);
  tone(70, 0.6, 'triangle', 130);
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
  for (let cy = y; cy < WORLD_Y; cy++) {
    if (isSolid(x, cy - 1, z) && !isSolid(x, cy, z) && !isSolid(x, cy + 1, z)) {
      riseAt(guardian, new THREE.Vector3(guardian.p.x, cy + 0.02, guardian.p.z));
      return;
    }
  }
}

/** X: raise what is missing and bring the others back. Returns the message to show. */
export function raiseGuardians(owner, position, yaw) {
  const before = guardiansOf(owner).length;
  while (guardiansOf(owner).length < GUARDIANS) {
    spawnCreature('cairnroot', position.x, position.y, position.z, { owner });
  }
  guardiansOf(owner).forEach((guardian, i) => {
    if (guardian.trap) {
      return;
    }
    const side = i ? 1 : -1;
    const x = position.x + Math.sin(yaw) * 3.5 + Math.cos(yaw) * 2.4 * side;
    const z = position.z + Math.cos(yaw) * 3.5 - Math.sin(yaw) * 2.4 * side;
    guardian.jobs = [];
    guardian.tasked = false;
    guardian.post = null;
    guardian.order = null;
    guardian.yaw = yaw + Math.PI;
    riseAt(guardian, standingSpot(x, position.y, z) || position.clone());
  });
  return before < GUARDIANS
    ? 'Your Cairnroots rise. Punch one to give it a task.'
    : 'Your Cairnroots are back. Punch one to give it a task.';
}

/** Send guardians away: one player's, or everybody's without an owner. */
export function dismissGuardians(owner) {
  const leaving = E.mobs.filter((creature) => isGuardian(creature) && (!owner || creature.owner === owner));
  leaving.forEach((guardian) => burst(guardian.p, EARTH_COLORS, 20, 3));
  removeCreatures(leaving);
}

// ---- helpers for the jobs ----

const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Walk to a point. True when it is within `stop` blocks. */
function walkTo({ guardian, plan }, point, stop, hurry = 1.7) {
  plan.goal = point;
  plan.stop = stop;
  plan.speed *= hurry;
  return flatDistance(guardian.p, point) <= stop + 0.4 && Math.abs(guardian.p.y - point.y) < 12;
}

function work(guardian, seconds = 0.4) {
  guardian.st.work = seconds;
}

function strike(context, enemy) {
  const { guardian } = context;
  const reach = 1.6 + 0.5 * enemy.t.s * enemy.s;
  if (walkTo(context, enemy.p, reach) && guardian.cd < 0) {
    guardian.cd = 0.8;
    work(guardian);
    tone(95, 0.12, 'square', 55);
    hurtCreature(enemy, STRIKE, null, enemy.p.clone().sub(guardian.p).setY(0).normalize());
  }
}

/** The nearest creature a job is about. Never the owner's own guardians or an invincible Tickler. */
function findCreature({ guardian }, { kind, hostile }, reach = 90) {
  const found = nearest(guardian.p, E.mobs, (creature) => {
    if (creature.owner === guardian.owner || (creature.k === 'tickler' && G.set.tickSafe)) {
      return false;
    }
    if (kind) {
      return creature.k === kind;
    }
    const isMonster = creature.t.hos && creature.t.hos !== 3;
    return creature.k !== 'dummy' && (!hostile || isMonster || creature.mad > 0);
  });
  return found && found.p.distanceTo(guardian.p) < reach ? found : null;
}

/** An angry creature close to a point, for guarding. Looking is slow in a crowd, so not every frame. */
function threatNear({ guardian }, point) {
  if (!(guardian.st.look > 0)) {
    guardian.st.look = 0.4;
    guardian.threat = nearest(
      point,
      E.mobs,
      (creature) => creature.owner !== guardian.owner && !creature.trap && isAngry(creature),
    );
  }
  const threat = guardian.threat;
  return threat && !threat.gone && threat.p.distanceTo(point) < 11 ? threat : null;
}

/** Run `job.left` seconds. */
function forSeconds(job, dt, seconds) {
  job.left = (job.left ?? seconds) - dt;
  return job.left <= 0;
}

const JOBS = {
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
      walkTo(context, owner.p, 4.5);
    }
    return false;
  },
  follow(context, job) {
    const target = job.creature || context.owner;
    if (!target || target.gone) {
      return true;
    }
    walkTo(context, target.p, 3, 1.9);
    return false;
  },
  come: (context) => !context.owner || walkTo(context, context.owner.p, 3, 1.9),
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
  go: (context, job) => walkTo(context, job.p, 2),
  /** Walk round a point and fight what gets angry there. */
  patrol(context, job) {
    const threat = threatNear(context, job.p);
    if (threat) {
      strike(context, threat);
      return false;
    }
    job.angle = job.angle ?? 0;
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
  /** Collect blocks one by one, then hand them over. */
  gather(context, job) {
    const { guardian, owner, dt } = context;
    if (job.cells.length) {
      const index = job.cells[0];
      const point = new THREE.Vector3(
        (index % WORLD_X) + 0.5,
        Math.floor(index / WORLD_X / WORLD_Z),
        (Math.floor(index / WORLD_X) % WORLD_Z) + 0.5,
      );
      if (W.vox[index] !== job.block || W.moss.has(index)) {
        job.cells.shift();
      } else if (walkTo(context, point, 3)) {
        work(guardian);
        if (forSeconds(job, dt, 0.35)) {
          job.left = undefined;
          setBlocks([[index, 0]]);
          burst(point, [BLOCKS[job.block].c], 6, 2);
          job.cells.shift();
          job.got = (job.got || 0) + 1;
        }
      }
      return false;
    }
    if (!owner || !job.got) {
      return true;
    }
    if (!walkTo(context, owner.p, 3)) {
      return false;
    }
    if (owner.id === NET.me) {
      gainItem('b:' + job.block, job.got);
    } else {
      netSend({ k: 'gift', to: owner.id, b: job.block, n: job.got });
    }
    tellPlayer(owner.id, `Your Cairnroot brought you ${job.got} ${BLOCKS[job.block].n}.`);
    return true;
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
    if (!forSeconds(job, dt, WIND_UP)) {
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
  leave({ guardian }) {
    burst(guardian.p, EARTH_COLORS, 26, 3);
    removeCreatures([guardian]);
    return true;
  },
};

/** Jobs without an end give way to the next one after a while ("stay here then dance"). */
const ENDLESS = ['guard', 'follow', 'stay', 'patrol'];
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
  const job = jobs[0] || { do: guardian.tasked ? 'wait' : 'guard' };
  const owner = players.find((player) => player.uid === guardian.owner);
  let done = JOBS[job.do]({ guardian, owner, players, plan, dt }, job);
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
