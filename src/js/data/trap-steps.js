/*
 * What a typed trap can do, step by step.
 *
 * What: every step that somebody can put into a trap of their own (player/order-traps.js), with how long it goes on.
 * How: TRAP_STEPS[key] is { n what the game calls it, wait seconds until the next step begins }. The ones with `lasts`
 *   go on for that many seconds, or as many as the player types, up to `most`. The ones with `moves` need somebody who can
 *   move: they wait until a hold or a freeze before them is over. All others happen during it.
 *   A trap is a list of [key, seconds]. scheduleOf() says when each of them begins, the same in every player's game.
 * Exports: TRAP_STEPS, MOST_STEPS, PIT_SECONDS, PIT_DEEP, cleanSteps, scheduleOf, tellSteps.
 * Careful: keys are sent to friends, so never rename them. To add one: a line here, its words in commands/trap-words.js,
 *   and what it does to creatures and to players in player/order-traps.js.
 */
import { clamp } from '../core/utils.js';

export const TRAP_STEPS = {
  suck: { n: 'suck in', wait: 1.3, moves: 1 },
  hold: { n: 'hold', wait: 0.6, lasts: 4, most: 10 },
  freeze: { n: 'freeze', wait: 0.6, lasts: 4, most: 10 },
  squeeze: { n: 'squeeze', wait: 0.8 },
  hurt: { n: 'hit', wait: 0.7 },
  throw: { n: 'throw up', wait: 1.3, moves: 1 },
  explode: { n: 'explode', wait: 1, moves: 1 },
  pit: { n: 'drop into a pit', wait: 1.2, moves: 1 },
  burn: { n: 'burn', wait: 0.5, lasts: 6, most: 20 },
  poison: { n: 'poison', wait: 0.5, lasts: 6, most: 20 },
  infect: { n: 'infect', wait: 0.5 },
  slow: { n: 'slow down', wait: 0.4, lasts: 6, most: 20 },
  dizzy: { n: 'make dizzy', wait: 0.4, lasts: 6, most: 20 },
  blind: { n: 'blind', wait: 0.4, lasts: 6, most: 20 },
};
export const MOST_STEPS = 8;
/** A pit is open this long, unless somebody is still in it. */
export const PIT_SECONDS = 6;
export const PIT_DEEP = 5;

/** Only known steps with sensible times. The list may come from a friend or from Claude. */
export const cleanSteps = (list) =>
  (Array.isArray(list) ? list : [])
    .filter((row) => Array.isArray(row) && typeof row[0] === 'string' && Object.hasOwn(TRAP_STEPS, row[0]))
    .slice(0, MOST_STEPS)
    .map(([key, seconds]) => {
      const { lasts = 0, most = 0 } = TRAP_STEPS[key];
      return [key, lasts && Number.isFinite(seconds) && seconds > 0 ? clamp(seconds, 1, most) : lasts];
    });

/** [{ key, seconds, at }], where `at` is when it begins. */
export function scheduleOf(steps) {
  let at = 0;
  let heldUntil = 0;
  return steps.map(([key, seconds]) => {
    const { wait, moves } = TRAP_STEPS[key];
    if (moves) {
      at = Math.max(at, heldUntil);
    }
    const step = { key, seconds, at };
    if (key === 'hold' || key === 'freeze') {
      heldUntil = Math.max(heldUntil, at + seconds);
    }
    at += wait;
    return step;
  });
}

/** "suck in, then explode, then burn" */
export const tellSteps = (steps) => steps.map(([key]) => TRAP_STEPS[key].n).join(', then ');
