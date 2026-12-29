/*
 * What happens to running abilities in somebody else's domain.
 *
 * What: whatever a power was doing for the player when they got into the domain ends: riding a storm, soaring, speed,
 *   a cloak, Future Sight, loaded rockets, thorns and the boosts of Snowcrown. They hear why once per visit.
 * How: main.js calls stepCanceled() every frame, before the player moves. Mimic's shape ends by itself (canMimic in
 *   player/form.js), and so does flying with a power (mayFly in player/status.js).
 * Exports: stepCanceled.
 * Careful: potions and suits that only have to be worn are no abilities and go on.
 */
import { P } from '../core/state.js';
import { CANCELED, isCanceled } from '../world/domain-rule.js';
import { say } from '../ui/log.js';
import { endRide } from './storm.js';

const RUNNING = ['soar', 'surge', 'cloak', 'foresight', 'thorns'];

let wasCanceled = false;

export function stepCanceled() {
  const canceled = isCanceled();
  if (canceled) {
    endRide();
    P.fists = null;
    P.rush = [];
    RUNNING.forEach((name) => (P.fx[name] = 0));
    if (!wasCanceled && P.powers.length) {
      say(CANCELED);
    }
  }
  wasCanceled = canceled;
}
