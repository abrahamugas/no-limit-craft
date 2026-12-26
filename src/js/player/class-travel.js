/*
 * Going to a class.
 *
 * What: brings the player to the door of a classroom, from the class board or with "take me to the fire class".
 * How: goToClass(entry) puts you inside the doorway, looking at the teacher.
 * Exports: goToClass.
 */
import { P, W } from '../core/state.js';
import { tone } from '../core/audio.js';
import { CLASSES } from '../data/classes.js';
import { classCount, classSpot } from '../world/landmarks/big-school-plan.js';
import { schoolSite } from '../world/sites.js';
import { stopDuel } from './duel.js';

/** Returns the message to show. */
export function goToClass(entry) {
  const school = schoolSite();
  if (!school) {
    return W.dimension === 'home' && W.sites.length
      ? 'This world still has the small school, without classes. Say: make the powerschool bigger'
      : 'There are no classes here.';
  }
  if (!entry) {
    return 'Which class? Try: take me to the fire class';
  }
  const index = CLASSES.indexOf(entry);
  if (index >= classCount(school)) {
    return 'That class is in the basement, which this school doesn\u2019t have yet. Say: make the powerschool bigger';
  }
  stopDuel();
  const spot = classSpot(school, index);
  P.p.set(spot.x, spot.y + 0.1, spot.z - 10 * spot.way);
  P.v.set(0, 0, 0);
  P.fly = false;
  P.yaw = spot.way > 0 ? 0 : Math.PI;
  P.pitch = 0;
  tone(300, 0.3, 'triangle', 700);
  return `${entry.n}. ${entry.who} is over there.`;
}
