/*
 * Snaplings: walking snapping plants that fight for whoever grew them.
 *
 * What: "grow a plant fighter" in your own plant domain or Plant Dimension makes one. They stay near you, go after
 *   monsters by themselves and wither after LIFE seconds.
 * How: a Snapling is a creature (key "snapling") with an owner. stepGuardian() in entities/guardians.js moves it like a
 *   guardian without a task, and calls seekEnemy() first, which gives it a monster to fight. It is no golem and no
 *   servant, so orders for those leave it alone.
 *   It isn't saved and doesn't travel (creature.life), and others can beat it like any creature (isFrail in creatures.js).
 * Exports: SNAP_DAMAGE, MOST_SNAPLINGS, isSnapling, growSnaplings, seekEnemy.
 * Careful: host only. They never hurt players: the big plants of the domain do that (entities/garden-plants.js).
 */
import { E, G } from '../core/state.js';
import { creaturesToGrab, riseAt, standingSpot } from './guardians.js';
import { isAngry, nearest, spawnCreature } from './creatures.js';

export const SNAP_DAMAGE = 10;
export const MOST_SNAPLINGS = 5;
const LIFE = 600;
const SEEK_REACH = 40;

export const isSnapling = (creature) => creature.k === 'snapling';

/** They come up in front of this position. Returns the message to show. */
export function growSnaplings(owner, position, yaw, wanted) {
  const own = E.mobs.filter((creature) => creature.owner === owner && isSnapling(creature));
  const count = Math.min(wanted, MOST_SNAPLINGS - own.length);
  if (count <= 0) {
    return `You have ${MOST_SNAPLINGS} Snaplings, and the garden can\u2019t feed more.`;
  }
  const taken = new Set(own.map(({ slot }) => slot));
  const slots = [...Array(MOST_SNAPLINGS).keys()].filter((slot) => !taken.has(slot));
  for (let i = 0; i < count; i++) {
    const angle = yaw + (i - (count - 1) / 2) * 0.6;
    const [x, z] = [position.x + Math.sin(angle) * 4, position.z + Math.cos(angle) * 4];
    const spot = standingSpot(x, position.y, z) || position.clone();
    const plant = spawnCreature('snapling', spot.x, spot.y, spot.z, { owner, born: 1, life: LIFE });
    Object.assign(plant, { slot: slots[i], yaw, jobs: [] });
    riseAt(plant, spot, 0.6);
  }
  return count === 1
    ? `A Snapling grows. It fights monsters for you for ${LIFE / 60} minutes.`
    : `${count} Snaplings grow. They fight monsters for you for ${LIFE / 60} minutes.`;
}

/** Without anything to do: the nearest monster is next. Looking a few times a second is enough. */
export function seekEnemy(plant) {
  if (plant.jobs.length || plant.st.seek > 0) {
    return;
  }
  plant.st.seek = 0.4;
  const isMonster = (creature) =>
    !creature.gone &&
    !creature.trap &&
    !(creature.gold > 0) &&
    ([1, 2].includes(creature.t.hos) || isAngry(creature));
  const enemy = G.on && nearest(plant.p, creaturesToGrab(plant.p, SEEK_REACH), isMonster);
  if (enemy) {
    plant.jobs.push({ do: 'fight', enemy, count: 0 });
  }
}
