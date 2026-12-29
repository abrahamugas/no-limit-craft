/*
 * Commands aimed at creatures.
 *
 * What: spawning ("spawn 5 zombies"), caging ("cage the nearest spider") and telling a group what to
 *   do ("have zombies move towards me", "make all the cows dance", "zombies fight skeletons").
 * How: spawnCreatures() puts new creatures in a patch in front of the speaker, any number of them.
 *   cageCreatures() builds a cage of bars around each selected creature. commandCreatures() picks the
 *   first matching verb and either sets an order (handled each frame by entities/creature-ai.js),
 *   applies a one-off effect, or changes the creatures directly.
 * Exports: wantsSpawn, spawnCreatures, cageCreatures, commandCreatures.
 * Careful: these run on the host for whoever typed the command; `speaker` is that player
 *   ({ id, p, yaw, role, owner }), not necessarily the local one. The verb rules are tried in a
 *   fixed order and the catch-all "move/come/go" must stay last. Killing the Tickler respects the
 *   "invincible" setting.
 */
import { rnd } from '../core/utils.js';
import { G } from '../core/state.js';
import { BARS } from '../data/blocks.js';
import { CREATURES } from '../data/creatures.js';
import { voxelIndex, inWorld, isSolid } from '../world/voxels.js';
import { placeWithUndo } from '../world/edits.js';
import { applyEffect, removeCreatures as removeAll } from '../entities/creatures.js';
import { queueSpawn, stopSpawning } from '../entities/spawn-queue.js';
import { sizeFrom, stripSize } from './build-size.js';
import { findCreatureKey, findCount, describeCount } from './parse.js';

/** Creatures can't get bigger than this many times their size. */
const MOST_GROWN = 4;

const SPAWN_VERBS = /\b(spawn|summon|add|create|make|bring in|give me|i want|more)\b/;
const ACTION_WORDS =
  /\b(dance|move|come|go|follow|jump|fight|stay|stop|bigger|smaller|giant|huge|colossal|gigantic|enormous|massive|tiny|big|small|fly|laugh|spin|freeze|faster|slower|attack|run)\b.*$/;

/**
 * True when a sentence that names a creature asks for new ones rather than ordering existing ones.
 * "make the zombies dance" is an order; anything with the words spawn or summon is always a spawn.
 */
export function wantsSpawn(text) {
  // "make a giant zombie" is a new one, "make the zombie giant" isn't.
  if (/\b(make|create|add|give me|i want)( me)? an? /.test(text)) {
    text = stripSize(text);
  }
  const withoutExplicitSpawn = text.replace(/^.*?\b(spawn|summon)\b.*/, '');
  return SPAWN_VERBS.test(text) && !ACTION_WORDS.test(withoutExplicitSpawn);
}

export function spawnCreatures(text, kind, speaker) {
  if (CREATURES[kind].owned) {
    return `Only the Gloomroot power can raise a ${CREATURES[kind].n}. Press X when you have it.`;
  }
  const origin = speaker.p.clone();
  const forwardX = Math.sin(speaker.yaw);
  const forwardZ = Math.cos(speaker.yaw);
  const wanted = Math.max(1, findCount(text));
  const said = sizeFrom(text);
  const size =
    said > 1 ? Math.min(MOST_GROWN, Math.max(2.2, said * 1.1)) : /tiny|baby|small|mini/.test(text) ? 0.45 : 1;
  // A guardian makes them appear around itself, a player a little further away.
  const ahead = speaker.onTheSpot ? 0 : 5 + Math.sqrt(wanted / 3);
  queueSpawn(kind, wanted, origin.x + forwardX * ahead, origin.y, origin.z + forwardZ * ahead, size);
  const countText = kind === 'tickler' && wanted === 1 ? '' : wanted.toLocaleString('en-US') + ' ';
  const plural = wanted > 1 ? 's' : '';
  const patience = wanted > 1000 ? ' They keep arriving. Say \u201cstop spawning\u201d to end it.' : '';
  return `${countText}${CREATURES[kind].n}${plural} appeared.${patience}`;
}

/** Build a 3 x 3 cage of bars, four high with a roof, around each creature. */
export function cageCreatures(creatures) {
  for (const creature of creatures) {
    const edits = [];
    const x = Math.floor(creature.p.x);
    const y = Math.floor(creature.p.y);
    const z = Math.floor(creature.p.z);
    for (let dx = -1; dx < 2; dx++) {
      for (let dz = -1; dz < 2; dz++) {
        for (let dy = -1; dy < 4; dy++) {
          const isWall = dx || dz;
          const isRoof = dy === 3;
          if (
            (isWall || isRoof) &&
            inWorld(x + dx, y + dy, z + dz) &&
            !isSolid(x + dx, y + dy, z + dz) &&
            dy >= 0
          ) {
            edits.push([voxelIndex(x + dx, y + dy, z + dz), BARS]);
          }
        }
      }
    }
    creature.p.x = x + 0.5;
    creature.p.z = z + 0.5;
    placeWithUndo(edits);
  }
  return describeCount(creatures, 'caged.');
}

function removeCreatures(creatures, text, speaker) {
  stopSpawning();
  // Somebody else's Cairnroots only break under a Sparkstone pickaxe. The headmaster can still tidy up.
  if (speaker.role !== 'headmaster') {
    const others = (creature) => creature.owner && creature.owner !== speaker.uid;
    if (creatures.length && creatures.every(others)) {
      return 'Only a Sparkstone pickaxe breaks somebody else\u2019s Cairnroots.';
    }
    creatures = creatures.filter((creature) => !others(creature));
  }
  const protectedOnes = (creature) => creature.k === 'tickler' && G.set.tickSafe && /kill|destroy/.test(text);
  const removable = creatures.filter((creature) => !protectedOnes(creature));
  removeAll(removable, true);
  return removable.length < creatures.length
    ? 'The Tickler is invincible. You can change that in Settings.'
    : describeCount(creatures, 'popped into confetti.');
}

/** Returns the message for the first verb that matches, or null. */
export function commandCreatures(text, creatures, speaker) {
  const forwardX = Math.sin(speaker.yaw);
  const forwardZ = Math.cos(speaker.yaw);
  const giveOrder = (action, doing, extra) => {
    creatures.forEach((creature) => {
      creature.order = { do: action, who: 'me', by: speaker.id, ...extra };
    });
    return describeCount(creatures, doing);
  };
  const giveEffect = (effect, doing) => {
    creatures.forEach((creature) => applyEffect(creature, effect));
    return describeCount(creatures, doing);
  };
  const change = (doing, update) => {
    creatures.forEach(update);
    return describeCount(creatures, doing);
  };

  if (/\b(kill|remove|delete|despawn|destroy|clear|get rid)\b/.test(text)) {
    return removeCreatures(creatures, text, speaker);
  }
  if (/\b(teleport|tp|bring|warp)\b/.test(text)) {
    return change('arrived.', (creature) => {
      creature.p.set(
        speaker.p.x + forwardX * 3 + rnd(-1.5, 1.5),
        speaker.p.y + 1,
        speaker.p.z + forwardZ * 3 + rnd(-1.5, 1.5),
      );
    });
  }
  if (/\b(away|leave|flee|run off|back off)\b/.test(text)) {
    return giveOrder('away', 'running away.');
  }
  if (/\bfollow\b/.test(text)) {
    return giveOrder('follow', 'following you.');
  }
  if (/\b(dance|party)\b/.test(text)) {
    return giveOrder('dance', 'dancing.');
  }
  if (/\b(launch|throw|yeet|fling)\b/.test(text)) {
    return giveEffect('launch', 'launched.');
  }
  if (/\b(tickle|torture|laugh)\w*\b/.test(text)) {
    return giveEffect('tickle', 'giggling.');
  }
  if (/\bfreeze\b/.test(text)) {
    return giveEffect('freeze', 'frozen.');
  }
  if (/\bspin/.test(text)) {
    return giveEffect('spin', 'spinning.');
  }
  if (/\b(pie)\b/.test(text)) {
    return giveEffect('pie', 'covered in pie.');
  }
  if (/\b(fight|attack|battle)\b/.test(text)) {
    const afterVerb = text.split(/fight|attack|battle/)[1] || '';
    return giveOrder('fight', 'fighting.', { kind: findCreatureKey(afterVerb) });
  }
  if (/\b(jump|hop)\b/.test(text)) {
    return change('jumping.', (creature) => {
      creature.v.y = 9;
    });
  }
  const size = sizeFrom(text);
  if (size > 1 || /\bgrow\b/.test(text)) {
    return change('growing.', (creature) => {
      creature.s = size >= 2 ? Math.min(MOST_GROWN, size + 0.8) : Math.min(MOST_GROWN, creature.s * 1.5);
    });
  }
  if (/\b(small|smaller|tiny|shrink|little)\b/.test(text)) {
    return change('shrinking.', (creature) => {
      creature.s = /tiny/.test(text) ? 0.4 : Math.max(0.35, creature.s * 0.65);
    });
  }
  if (/\b(fast|faster)\b/.test(text)) {
    return change('speeding up.', (creature) => {
      creature.fast = 2;
    });
  }
  if (/\b(slow|slower)\b/.test(text)) {
    return change('slowing down.', (creature) => {
      creature.fast = 0.4;
    });
  }
  if (/\bheal\b/.test(text)) {
    return change('healed.', (creature) => {
      creature.hp = creature.t.hp;
    });
  }
  if (/\b(stay|stop|still|wait|sit|halt)\b/.test(text)) {
    return giveOrder('stay', 'staying put.');
  }
  if (/\b(free|normal|wander|roam|whatever)\b/.test(text)) {
    return change('free to roam.', (creature) => {
      creature.order = null;
      creature.fast = 1;
    });
  }
  if (/\b(move|come|walk|go|run|towards?|here|to me|gather)\b/.test(text)) {
    return giveOrder('come', 'moving towards you.');
  }
  return null;
}
