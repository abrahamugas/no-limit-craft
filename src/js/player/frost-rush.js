/*
 * The boosts for freezing somebody with Snowcrown.
 *
 * What: every creature or player you freeze makes you stronger for one minute: 2% more damage, 5% more speed
 *   and 10% higher jumps. Several boosts add up, and each one has its own minute.
 * How: P.rush is a list with the seconds that each boost has left. frostRush() turns it into multipliers,
 *   which creatures.js (damage), movement.js (speed and jumping) read.
 * Exports: addRush, stepRush, frostRush, rushText.
 * Careful: at most MAX_BOOSTS count at once, or freezing a crowd would make you too fast to steer. A new one
 *   then replaces the oldest. Boosts are not saved.
 */
import { P } from '../core/state.js';

const SECONDS = 60;
const MAX_BOOSTS = 20;
const DAMAGE = 0.02;
const SPEED = 0.05;
const JUMP = 0.1;

export function addRush() {
  P.rush = [...P.rush, SECONDS].slice(-MAX_BOOSTS);
}

export function stepRush(dt) {
  if (P.rush.length) {
    P.rush = P.rush.map((left) => left - dt).filter((left) => left > 0);
  }
}

/** jump is about height, so the jumping speed grows with its square root. */
export const frostRush = () => ({
  damage: 1 + P.rush.length * DAMAGE,
  speed: 1 + P.rush.length * SPEED,
  jump: 1 + P.rush.length * JUMP,
});

const percent = (share) => Math.round(P.rush.length * share * 100) + '%';

/** The line in the power panel, or an empty text. */
export const rushText = () =>
  P.rush.length
    ? `Frost rush x${P.rush.length}: +${percent(DAMAGE)} damage, +${percent(SPEED)} speed, +${percent(JUMP)} jump. Next ends in ${Math.ceil(P.rush[0])} s`
    : '';
