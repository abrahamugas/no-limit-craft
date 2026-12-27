/*
 * The shrines of the other dimensions.
 *
 * What: touching a dimension's shrine gives its power.
 * How: useShrine() gives the dimension's own power for good, at level 1. Gloomroot is only for headmasters, so the
 *   shrine leaves it out for others. The PowerSchool register is in ui/power-register.js.
 *   A power that another player has is refused (player/claims.js), and it takes one of the two places that
 *   everybody but the headmaster has.
 * Exports: useShrine.
 */
import { W } from '../core/state.js';
import { DIMENSIONS } from '../data/dimensions.js';
import { POWER_LIMIT, powerInfo } from '../data/powers.js';
import { say } from '../ui/log.js';
import { takenBy, takenMessage } from './claims.js';
import { findPower, grantPower, mayAddPower, mayHavePower } from './abilities.js';

export function useShrine() {
  const dimension = DIMENSIONS[W.dimension];
  if (!dimension?.powers) {
    say('This shrine is asleep. Shrines wake up in other dimensions.');
    return;
  }
  const fresh = dimension.powers.filter((key) => mayHavePower(key) && !findPower({ key }));
  if (!fresh.length) {
    say('You already carry this shrine\u2019s power.');
    return;
  }
  const free = fresh.filter((key) => !takenBy({ key }));
  if (!free.length) {
    say(takenMessage({ key: fresh[0] }, takenBy({ key: fresh[0] })));
    return;
  }
  // One after the other, because each one may take the last place.
  const names = free
    .map((key) => mayAddPower({ key }) && grantPower({ key }, 'shrine'))
    .filter(Boolean)
    .map((owned) => powerInfo(owned).n);
  if (!names.length) {
    say(`You already have ${POWER_LIMIT} powers, and nobody but the headmaster can have more.`);
    return;
  }
  say(`The shrine gives you ${names.join(' and ')}. It is yours to keep. Use Z, X and C.`);
}
