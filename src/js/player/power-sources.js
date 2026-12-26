/*
 * Where powers come from in the world.
 *
 * What: eating a power fruit and touching a dimension's shrine.
 * How: eatFruit() gives the fruit's power for FRUIT_SECONDS; eating another of the same kind starts the
 *   time again. useShrine() gives the dimension's own power for good, at level 1.
 *   Gloomroot is only for headmasters: for others its fruit is just food and the shrine leaves it out.
 *   The PowerSchool register is in ui/power-register.js.
 *   A power that another player has is refused (player/claims.js). A shrine's power takes one of the two
 *   places that everybody but the headmaster has, a fruit's power doesn't.
 * Exports: eatFruit, useShrine.
 */
import { W } from '../core/state.js';
import { tone } from '../core/audio.js';
import { BLOCKS } from '../data/blocks.js';
import { DIMENSIONS } from '../data/dimensions.js';
import { POWER_LIMIT, powerInfo } from '../data/powers.js';
import { say } from '../ui/log.js';
import { heal } from './body.js';
import { takenBy, takenMessage } from './claims.js';
import { findPower, grantPower, mayAddPower, mayHavePower, FRUIT_SECONDS } from './abilities.js';

export function eatFruit(blockId) {
  const block = BLOCKS[blockId];
  heal(3);
  tone(500, 0.12, 'square', 300);
  const existing = findPower({ key: block.fruit });
  if (existing && !existing.left) {
    say(`Yum! You already have ${powerInfo(existing).n}, so the ${block.n} just tastes good.`);
    return;
  }
  const name = takenBy({ key: block.fruit });
  if (name) {
    say(
      `Yum! ${name} already has ${powerInfo({ key: block.fruit }).n} in this world, so the ${block.n} just tastes good.`,
    );
    return;
  }
  const owned = grantPower({ key: block.fruit }, 'fruit');
  if (!owned) {
    say(`The ${block.n} tastes of moss. Only a headmaster can have Gloomroot.`);
    return;
  }
  const info = powerInfo(owned);
  const note = info.note ? info.note[0].toUpperCase() + info.note.slice(1) + '.' : '';
  const how = [note, info.moves.length ? 'Use Z, X and C.' : ''].filter(Boolean).join(' ');
  say(`Yum! The ${block.n} gives you ${info.n} for ${FRUIT_SECONDS} seconds. ${how}`);
}

export function useShrine() {
  const dimension = DIMENSIONS[W.dimension];
  if (!dimension?.powers) {
    say('This shrine is asleep. Shrines wake up in other dimensions.');
    return;
  }
  const fresh = dimension.powers.filter((key) => {
    if (!mayHavePower(key)) {
      return false;
    }
    const existing = findPower({ key });
    return !existing || existing.left;
  });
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
