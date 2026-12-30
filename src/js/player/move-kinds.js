/*
 * The moves on Z, X and C.
 *
 * What: one function per kind of move. data/move-kinds.js has the numbers and says in a few words what each
 *   kind does.
 * How: every function gets the cast from player/casting.js. It returns nothing when the move happened, or a
 *   message when there was nothing to do; then the player may try again at once.
 * Exports: KINDS, columnCells, appearBeside, rollWave, standingY.
 * Careful: hurt creatures only through cast.hit(). The kinds of Shadow and Energy find their targets with cast.near()
 *   and cast.ahead(), because those powers hit players too (player/smite.js). Moves never change the world for good: anything built
 *   goes through raiseBlocks() (world/temp-blocks.js) and disappears again. Adventure mode allows no
 *   building, so there a cage only holds and walls, bridges and towers say why they can't.
 */
import { WORLD_BOTTOM } from '../core/constants.js';
import { P } from '../core/state.js';
import { camera } from '../core/renderer.js';
import { canBuild } from '../ranks.js';
import { groundY, isSolid } from '../world/voxels.js';
import { raiseBlocks } from '../world/temp-blocks.js';
import { collides } from '../entities/physics.js';
import { shoot } from '../entities/projectiles.js';
import { netSend } from '../net/link.js';
import { say } from '../ui/log.js';
import { gainXp } from './abilities.js';
import { bodyHalf, bodyHeight, heal } from './body.js';
import { creatureAhead, creaturesNear, keepGoing, spotAhead, whereIWas } from './casting.js';

const LOOK_AT_ONE = 'Look at a creature first.';
const NO_BUILDING = 'Nothing can be built in adventure mode, not even for a moment.';

const seconds = (time) => `${Math.round(time)} seconds`;

/** Safe for at least this long, without cutting a longer shield short. */
const keepSafe = (time) => {
  P.fx.safe = Math.max(P.fx.safe || 0, time);
};

const fitsAt = (point) => point.y > WORLD_BOTTOM && !collides(point, bodyHalf(), bodyHeight());

/** A stack of cells for raiseBlocks(). */
export const columnCells = (x, y, z, height) => Array.from({ length: height }, (_, i) => [x, y + i, z]);

/** Shoot forwards. The speed is held for a moment, or the ground would stop you after three steps. */
function rush({ power, direction }, speed) {
  const push = direction.clone().multiplyScalar(speed + 8 * power);
  P.v.copy(push);
  P.v.y = Math.max(P.v.y, 4);
  const hold = () => {
    P.v.x = push.x;
    P.v.z = push.z;
  };
  keepGoing(0.25, 1, () => {}, { frame: hold });
}

/** Stand next to a creature, if there is room on any side of it. */
export function appearBeside(creature) {
  for (let i = 0; i < 8; i++) {
    const angle = creature.yaw + (i * Math.PI) / 4;
    const place = creature.p.clone();
    place.x += Math.sin(angle) * 1.6;
    place.z += Math.cos(angle) * 1.6;
    place.y += 0.1;
    if (fitsAt(place)) {
      P.p.copy(place);
      P.v.set(0, 0, 0);
      return true;
    }
  }
  return false;
}

export const KINDS = {
  // ---- things that reach out ----
  breath({ hit, look, reach }) {
    keepGoing(0.7, 0.3, () => {
      const ahead = camera.getWorldDirection(new THREE.Vector3());
      const mouth = P.p.clone();
      mouth.y += 1.3;
      look('cone', mouth.clone().addScaledVector(ahead, 0.6), { v: ahead, s: reach });
      hit(
        creaturesNear(mouth, reach).filter((creature) => {
          const towards = creature.p.clone().sub(mouth);
          towards.y += 0.6;
          return towards.length() < 2 || towards.normalize().dot(ahead) > 0.8;
        }),
      );
    });
  },
  patch({ hit, look, reach, time }) {
    const spot = spotAhead(28);
    look('field', spot, { s: reach, d: time });
    keepGoing(time, 0.7, () => hit(creaturesNear(spot, reach), { from: spot }));
  },
  rain({ hit, look, reach, time }) {
    const spot = spotAhead(32);
    look('rain', spot, { s: reach, d: time });
    keepGoing(time, 0.8, () => hit(creaturesNear(spot, reach), { from: spot }));
  },
  twister({ hit, look, reach, time, flat }) {
    const speed = 5;
    const centre = P.p.clone().addScaledVector(flat, 3);
    look('swirl', centre, { v: flat, s: reach, d: time, speed });
    keepGoing(time, 0.5, () => hit(creaturesNear(centre, reach + 0.5), { towards: centre }), {
      frame: (dt) => centre.addScaledVector(flat, speed * dt),
    });
  },
  surf({ hit, look, reach, flat }) {
    rollWave({ hit, look, reach, flat }, P.p.clone());
  },
  spikes({ hit, look, reach, flat }) {
    const start = P.p.clone().addScaledVector(flat, 1);
    look('spikes', start, { v: flat, s: reach });
    hit(
      creaturesNear(start, reach).filter((creature) => {
        const way = creature.p.clone().sub(start);
        const along = way.dot(flat);
        way.addScaledVector(flat, -along);
        return along > -0.5 && Math.hypot(way.x, way.z) < 1.8 && Math.abs(way.y) < 4;
      }),
    );
  },
  burst({ hit, look, reach }) {
    look('ring', P.p, { s: reach });
    hit(creaturesNear(P.p, reach));
  },
  chain({ hit, look, reach, near, ahead }) {
    let from = P.p.clone();
    from.y += 1.2;
    let target = ahead(reach) || near(P.p, reach * 0.5)[0];
    if (!target) {
      return 'There is no creature close enough.';
    }
    const done = new Set();
    while (target && done.size < 7) {
      done.add(target);
      const to = target.p.clone();
      to.y += 0.6;
      const way = to.clone().sub(from);
      look('beam', from, { v: way.clone().normalize(), s: way.length(), d: 0.45 });
      from = to;
      target = near(to, 7).find((creature) => !done.has(creature));
    }
    hit([...done]);
  },
  toss({ move, info, owned, power, direction }) {
    const from = camera.getWorldPosition(new THREE.Vector3()).addScaledVector(direction, 0.9);
    const start = P.p.clone();
    start.y += 1.4;
    const origin = from.distanceTo(start) > 2 ? start.addScaledVector(direction, 0.9) : from;
    const speed = 34;
    shoot(origin, direction, speed, {
      dmg: move.dmg * power,
      fx: move.fx || null,
      col: info.c,
      size: 1.6,
      onHit: () => gainXp(owned, 3),
    });
    const short = (vector, digits) => vector.toArray().map((value) => +value.toFixed(digits));
    netSend({
      k: 'shot',
      p: short(origin, 1),
      v: short(direction, 2),
      s: speed,
      c: info.c,
      x: move.fx === 'boom' ? 1 : 0,
    });
  },

  // ---- one creature ----
  grab({ hit, look, reach, time, power }) {
    const creature = creatureAhead(reach);
    if (!creature) {
      return LOOK_AT_ONE;
    }
    look('pull', creature.p, { s: 2.2, d: time });
    keepGoing(time, 0.6, () => {
      if (!creature.gone) {
        hit([creature]);
        heal(0.7 * power);
      }
    });
  },
  cage({ move, hit, look, reach, time }) {
    const creature = creatureAhead(reach);
    if (!creature) {
      return LOOK_AT_ONE;
    }
    const wide = Math.min(3, Math.ceil(creature.t.s * creature.s * 0.6)) + 1;
    const tall = Math.min(5, Math.ceil(creature.t.s * creature.s * 1.7)) + 1;
    const cells = [];
    for (let dx = -wide; dx <= wide; dx++) {
      for (let dz = -wide; dz <= wide; dz++) {
        const edge = Math.max(Math.abs(dx), Math.abs(dz)) === wide;
        for (let dy = 0; dy < tall; dy++) {
          if (dy === tall - 1 || (edge && ((dx + dz) % 2 === 0 || dy === 0))) {
            cells.push([creature.p.x + dx, creature.p.y + dy + 0.1, creature.p.z + dz]);
          }
        }
      }
    }
    if (canBuild()) {
      raiseBlocks(cells, move.block || 'ice', time);
    }
    look('ring', creature.p, { s: wide + 1 });
    keepGoing(time, 2, () => !creature.gone && hit([creature]));
  },
  zip({ hit, look, reach }) {
    const creature = creatureAhead(reach);
    if (!creature) {
      return LOOK_AT_ONE;
    }
    const from = P.p.clone();
    if (!appearBeside(creature)) {
      return 'There is no room next to it.';
    }
    const way = P.p.clone().sub(from);
    from.y += 1;
    look('beam', from, { v: way.clone().normalize(), s: way.length(), d: 0.4 });
    keepSafe(0.6);
    hit([creature]);
  },

  // ---- several creatures ----
  whirl({ hit, look, reach, time }) {
    const spot = spotAhead(26);
    look('pull', spot, { s: reach, d: time });
    keepGoing(time, 0.5, () => hit(creaturesNear(spot, reach), { fx: 'shove', towards: spot }), {
      end: () => hit(creaturesNear(spot, 2.5)),
    });
  },
  pull({ hit, look, reach }) {
    look('pull', P.p, { s: reach, d: 0.7 });
    hit(creaturesNear(P.p, reach), { fx: 'shove', towards: P.p.clone() });
  },
  hex({ hit, look, reach }) {
    const spot = spotAhead(28);
    look('ring', spot, { s: reach });
    look('field', spot, { s: reach, d: 0.8 });
    hit(creaturesNear(spot, reach), { from: spot });
  },
  charm({ hit, look, reach, time }) {
    const spot = spotAhead(28);
    const friends = creaturesNear(spot, reach);
    if (!friends.length) {
      return LOOK_AT_ONE;
    }
    look('dome', spot, { s: reach, d: 1.2 });
    hit(friends, { from: spot });
    say(
      `${friends.length === 1 ? 'It fights' : `${friends.length} creatures fight`} for you for ${seconds(time)}.`,
    );
  },

  // ---- around you ----
  repel({ hit, look, reach, time, near }) {
    look('dome', P.p, { s: reach * 0.7, d: time, follow: true });
    keepGoing(time, 0.5, () => {
      keepSafe(0.6);
      hit(near(P.p, reach));
    });
  },
  orbit({ hit, look, reach, time }) {
    look('orbit', P.p, { s: reach * 0.8, d: time, follow: true });
    keepGoing(time, 0.6, () => hit(creaturesNear(P.p, reach)));
  },
  slam({ hit, look, reach }) {
    P.v.y = 15;
    P.ground = false;
    let air = 0;
    keepGoing(4, 9, () => {}, {
      frame(dt, entry) {
        air += dt;
        if (air > 0.45 && !P.ground) {
          P.v.y = Math.min(P.v.y, -26);
        }
        if (air > 0.3 && P.ground) {
          look('ring', P.p, { s: reach });
          hit(creaturesNear(P.p, reach));
          entry.left = 0;
        }
      },
    });
    keepSafe(1.5);
  },

  // ---- getting around ----
  ram(cast) {
    const { hit, look, reach } = cast;
    rush(cast, 22);
    keepSafe(0.9);
    const knocked = new Set();
    keepGoing(0.7, 0.15, () => {
      const fresh = creaturesNear(P.p, reach).filter((creature) => !knocked.has(creature));
      fresh.forEach((creature) => knocked.add(creature));
      hit(fresh);
    });
    look('cone', P.p.clone().setY(P.p.y + 0.8), { v: cast.direction, s: 5 });
  },
  dash(cast) {
    rush(cast, 24);
    keepSafe(0.8);
    cast.look('orbit', P.p, { s: 1, d: 0.6, follow: true });
  },
  trail(cast) {
    const { hit, look, reach, time } = cast;
    rush(cast, 24);
    keepSafe(0.8);
    const places = [];
    keepGoing(0.8, 0.2, () => {
      const place = P.p.clone();
      places.push(place);
      look('field', place, { s: reach * 0.7, d: time });
    });
    keepGoing(time, 0.7, () => {
      const burning = new Set(places.flatMap((place) => creaturesNear(place, reach)));
      hit([...burning]);
    });
  },
  leap({ look, power }) {
    P.v.y = 20 + 5 * power;
    P.ground = false;
    P.fx.glide = 7;
    look('ring', P.p, { s: 3 });
    say('Up you go! You float down slowly.');
  },
  blink({ look, owned, direction, flat }) {
    look('ring', P.p, { s: 1.6 });
    const probe = P.p.clone();
    for (let i = 0; i < 28 + owned.level * 5; i++) {
      probe.addScaledVector(direction, 0.25);
      if (!fitsAt(probe)) {
        // Looking down at the ground: go along it instead.
        probe.copy(P.p).addScaledVector(flat, 0.25);
        if (!fitsAt(probe)) {
          break;
        }
      }
      P.p.copy(probe);
    }
    P.v.y = Math.max(0, P.v.y);
    look('ring', P.p, { s: 1.6 });
  },
  rewind({ look }) {
    const before = whereIWas();
    if (!before || !fitsAt(before.p)) {
      return 'There is nothing to go back to.';
    }
    look('ring', P.p, { s: 1.6 });
    P.p.copy(before.p);
    P.v.set(0, 0, 0);
    P.hp = Math.max(P.hp, before.hp);
    keepSafe(0.8);
    look('orbit', P.p, { s: 1, d: 0.8, follow: true });
  },
  soar({ time }) {
    P.fx.soar = time;
    P.v.y = 12;
    say(`You fly for ${seconds(time)}. Space goes up, Shift goes down.`);
  },
  surge({ look, time }) {
    P.fx.surge = time;
    P.fx.soar = time;
    look('orbit', P.p, { s: 1, d: time, follow: true });
    say(`You are faster and can fly for ${seconds(time)}.`);
  },

  // ---- looking after yourself ----
  cloak({ look, time }) {
    P.fx.cloak = time;
    look('ring', P.p, { s: 2 });
    say(`Creatures can\u2019t see you for ${seconds(time)}.`);
  },
  shield({ move, look, time }) {
    keepSafe(time);
    look('dome', P.p, { s: 1.7, d: time, follow: true });
    say(`${move.n}: nothing hurts for ${seconds(time)}.`);
  },
  mend({ look, power }) {
    heal(9 * power);
    look('rain', P.p, { s: 2, d: 1.2, follow: true });
    say('That feels better.');
  },
  regen({ look, power, time }) {
    look('field', P.p, { s: 1.4, d: time, follow: true });
    keepGoing(time, 0.5, () => heal(0.9 * power));
    say(`You heal for ${seconds(time)}.`);
  },

  // ---- things that stand for a while ----
  wall({ move, flat, time, owned }) {
    if (!canBuild()) {
      return NO_BUILDING;
    }
    const middle = P.p.clone().addScaledVector(flat, 3.4);
    const half = 3 + Math.floor(owned.level / 4);
    const cells = new Map();
    for (let across = -half; across <= half; across += 0.5) {
      const x = Math.floor(middle.x + flat.z * across);
      const z = Math.floor(middle.z - flat.x * across);
      let y = Math.floor(P.p.y + 0.1);
      // Follow the ground, a little up or down.
      for (let i = 0; i < 3 && isSolid(x, y, z); i++) y++;
      for (let i = 0; i < 4 && !isSolid(x, y - 1, z); i++) y--;
      columnCells(x, y, z, 4).forEach((cell) => cells.set(cell.join(), cell));
    }
    return raiseBlocks([...cells.values()], move.block, time) ? undefined : 'There is no room for it here.';
  },
  bridge({ move, flat, reach, time }) {
    if (!canBuild()) {
      return NO_BUILDING;
    }
    const cells = new Map();
    const y = Math.floor(P.p.y + 0.1) - 1;
    for (let along = -1; along < reach; along += 0.5) {
      for (let across = -1; across <= 1; across += 0.5) {
        const x = Math.floor(P.p.x + flat.x * along + flat.z * across);
        const z = Math.floor(P.p.z + flat.z * along - flat.x * across);
        cells.set(x + ',' + z, [x, y, z]);
      }
    }
    return raiseBlocks([...cells.values()], move.block, time)
      ? undefined
      : 'You are on solid ground. Use it at an edge or over water.';
  },
  pillar({ move, look, reach, time }) {
    if (!canBuild()) {
      return NO_BUILDING;
    }
    const base = P.p.clone();
    let height = 0;
    while (height < reach && fitsAt(P.p.clone().setY(base.y + height + 1))) {
      height++;
    }
    if (height < 2) {
      return 'There is no room above you.';
    }
    P.p.y = base.y + height + 0.05;
    P.v.set(0, 0, 0);
    const cells = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        cells.push(...columnCells(base.x + dx, base.y + 0.1, base.z + dz, height));
      }
    }
    raiseBlocks(cells, move.block, time);
    look('ring', base, { s: 3 });
  },
};

/** One wide wave that rolls away from `start` and hits each creature once. Also used by the huge moves. */
export function rollWave({ hit, look, reach, flat }, start, half = 5) {
  const speed = 15;
  const side = new THREE.Vector3(flat.z, 0, -flat.x);
  const washed = new Set();
  let front = 0;
  look('wave', start, { v: flat, s: reach, d: reach / speed });
  keepGoing(
    reach / speed,
    0.2,
    () => {
      const crest = start.clone().addScaledVector(flat, front);
      const caught = creaturesNear(crest, half + 2).filter((creature) => {
        const way = creature.p.clone().sub(crest);
        const inWave = Math.abs(way.dot(flat)) < 2.4 && Math.abs(way.dot(side)) < half && Math.abs(way.y) < 4;
        return inWave && !washed.has(creature);
      });
      caught.forEach((creature) => washed.add(creature));
      if (caught.length) {
        hit(caught, { from: crest.addScaledVector(flat, -6) });
      }
    },
    { frame: (dt) => (front += speed * dt) },
  );
}

/** The surface near a height, for things that stand on uneven ground. */
export const standingY = (x, z, near) => {
  const top = groundY(x, z);
  return Math.abs(top - near) < 8 ? top : Math.floor(near);
};
