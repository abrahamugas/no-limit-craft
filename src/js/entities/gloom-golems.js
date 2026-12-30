/*
 * The golems of a Gloom Domain, Gloomroot's huge move.
 *
 * What: as long as a domain is open, Cairnroots climb out of the ground next to everybody who is caught in it, and
 *   go after them.
 * How: the host calls stepGloomFight() with all open Gloom Domains. Every ROUND_SECONDS each of the MOST_PREY
 *   enemies nearest to the domain's maker gets one more golem, up to EACH, and golems whose prey is gone get a
 *   new one. A golem belongs to the maker like any other and has `domain`, the id of its realm, and a "hunt" job
 *   (guardians.js). They all go when the realm ends. The moss that drains everybody is part of the realm itself
 *   (world/frost-realm.js for creatures, player/snowcrown.js for players).
 *   Enemies are players who can be hurt, and hostile or angry creatures. Peaceful animals are only drained.
 * Exports: stepGloomFight, sendGolemsAway.
 * Careful: host only. Never hunts the maker, their golems, or a safe Tickler.
 */
import { E, G } from '../core/state.js';
import { everyone } from '../net/link.js';
import { isSheltered } from '../world/private-space.js';
import { isSpared } from '../world/immunity.js';
import { isAngry, removeCreatures } from './creatures.js';
import { raiseHunter } from './guardians.js';

const ROUND_SECONDS = 2.5;
const MOST_PREY = 10;
/** Golems per enemy. */
const EACH = 4;

let wait = 0;

const golemsOf = (realm) => E.mobs.filter((creature) => creature.domain === realm.id);

/** Everybody to hunt, nearest to the maker first: { key, p, prey } with what the "hunt" job needs. */
function findPrey(realm, players) {
  const inside = ({ p }) => p.distanceTo(realm.p) < realm.r && !isSheltered(p);
  const maker = players.find(({ uid }) => uid === realm.uid);
  const isEnemy = (creature) =>
    !creature.owner &&
    !creature.gone &&
    (creature.t.hos || isAngry(creature)) &&
    !(creature.k === 'tickler' && G.set.tickSafe);
  return [
    ...players
      .filter(
        (player) =>
          player.uid !== realm.uid && player.target && !isSpared(realm, player.uid) && inside(player),
      )
      .map(({ id, p }) => ({ key: 'p' + id, p, prey: { player: id }, first: 0 })),
    ...E.mobs
      .filter((creature) => isEnemy(creature) && inside(creature))
      .map((creature) => ({ key: 'c' + creature.id, p: creature.p, prey: { creature }, first: 1 })),
  ]
    .sort((a, b) => a.first - b.first || a.p.distanceTo(maker.p) - b.p.distanceTo(maker.p))
    .slice(0, MOST_PREY);
}

const keyOf = (golem) => {
  const job = golem.jobs?.find((one) => one.do === 'hunt');
  return job && (job.creature ? 'c' + job.creature.id : 'p' + job.player);
};

export function stepGloomFight(realms, dt) {
  wait -= dt;
  if (!realms.length || wait > 0) {
    return;
  }
  wait = ROUND_SECONDS;
  const players = everyone();
  for (const realm of realms) {
    if (!players.some(({ uid }) => uid === realm.uid) || realm.queue.length) {
      continue;
    }
    const golems = golemsOf(realm);
    const idle = golems.filter((golem) => !keyOf(golem) && !golem.trap);
    for (const { key, p, prey } of findPrey(realm, players)) {
      const hunting = golems.filter((golem) => keyOf(golem) === key).length;
      if (hunting >= EACH) {
        continue;
      }
      const free = idle.pop();
      if (free) {
        free.jobs = [{ do: 'hunt', ...prey }];
      } else {
        raiseHunter(realm.uid, realm.id, prey, p);
      }
    }
  }
}

/** The realm has ended. */
export const sendGolemsAway = (realm) => removeCreatures(golemsOf(realm));
