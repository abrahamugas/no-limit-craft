/*
 * Commands that change the shared world.
 *
 * What: undo, travelling between dimensions, Tickler settings, time of day, weather, gravity, spawning, turning blocks into other
 *   blocks, building, caging and ordering creatures.
 * How: runWorldCommand() tries each rule in order and returns the message for the first that matches,
 *   or null when nothing did. It always runs on the host: for a friend's command the host receives
 *   the text and calls this with that friend as `speaker`.
 * Exports: runWorldCommand.
 * Careful: the caller has already checked that the speaker may use commands. Spawning has no limit;
 *   a headmaster transforms a wider area of blocks than everyone else.
 *   Only a headmaster or the world's creator may change whether the Tickler is invincible.
 */
import { G, E, W, saveSettings } from '../core/state.js';
import { BLOCKS } from '../data/blocks.js';
import { syncEnvironment } from '../net/link.js';
import { voxelIndex, inWorld, getBlock, heightsNear, topY } from '../world/voxels.js';
import { placeWithUndo, undoLast } from '../world/edits.js';
import { DIMENSIONS, findDimension } from '../data/dimensions.js';
import { travelTo } from '../session.js';
import { findCreatureKey, selectCreatures, findBlock } from './parse.js';
import { wantsSpawn, spawnCreatures, cageCreatures, commandCreatures } from './creature-commands.js';
import { stopSpawning } from '../entities/spawn-queue.js';
import { build } from './builder.js';

/** "make the tickler invincible", "let the tickler roam", ... Returns a message or null. */
function ticklerSettings(text, speaker, isHeadmaster) {
  const aboutSafety =
    /invincib|immortal|protect|vincib|kill|hurt/.test(text) &&
    /setting|let|make|turn|can|not|n't|invincib/.test(text) &&
    !/^kill/.test(text);
  if (aboutSafety) {
    if (!isHeadmaster && !speaker.owner) {
      return 'Only the headmaster can change that.';
    }
    const turnOff =
      /\b(not|n't|no longer|stop|off|un|vincible|killable|let me (kill|hurt)|can (kill|hurt))\b/.test(text) ||
      /n't/.test(text);
    G.set.tickSafe = turnOff ? false : true;
    saveSettings();
    return G.set.tickSafe ? 'The Tickler is invincible.' : 'The Tickler can be beaten now.';
  }
  const aboutRoaming =
    /\b(roam|move|walk|wander|go|tortur\w* the|start|chase|stop|still|stay)\b/.test(text) &&
    !/toward|to me|spawn|summon/.test(text);
  if (aboutRoaming) {
    G.set.tickRoam = !/stop|still|stay|don't|dont/.test(text);
    saveSettings();
    for (const creature of E.mobs) {
      if (creature.k === 'tickler') {
        creature.order = null;
      }
    }
    return G.set.tickRoam ? 'The Tickler is on the loose.' : 'The Tickler stands still.';
  }
  return null;
}

/** Time of day, weather and gravity. Returns a message or null. */
function environmentCommand(text) {
  if (/\b(day|morning|noon|sunny|sunrise)\b/.test(text) && !findCreatureKey(text)) {
    G.time = 0.3;
    G.rain = 0;
    syncEnvironment();
    return 'Good morning.';
  }
  if (/\b(night|midnight|dark)\b/.test(text) && !/build|block|make a/.test(text)) {
    G.time = 0.8;
    syncEnvironment();
    return 'Night falls.';
  }
  if (/\b(sunset|evening)\b/.test(text)) {
    G.time = 0.5;
    syncEnvironment();
    return 'The sun is setting.';
  }
  if (/\b(rain|snow|storm)(ing|y)?\b/.test(text) && !/stop|clear/.test(text) && !/block|build/.test(text)) {
    G.rain = 1;
    syncEnvironment();
    return 'Here comes the weather.';
  }
  if (/clear (the )?(sky|weather)|stop (the )?(rain|snow|storm)/.test(text)) {
    G.rain = 0;
    syncEnvironment();
    return 'Clear skies.';
  }
  if (/\bgravity\b/.test(text)) {
    G.g = /low|less|moon|no|off/.test(text) ? 0.25 : /high|more|strong/.test(text) ? 1.8 : 1;
    syncEnvironment();
    return 'Gravity changed.';
  }
  return null;
}

/** "turn the ground into gold", "replace all sand with glass". Returns a message or null. */
function transformBlocks(match, origin, isHeadmaster) {
  const toBlock = findBlock(match[2]);
  if (!toBlock) {
    return null;
  }
  const fromBlock = /ground|floor/.test(match[1]) ? 0 : findBlock(match[1]);
  const radius = isHeadmaster ? 22 : 10;
  const [low, high] = heightsNear(origin.y, radius);
  const edits = [];
  for (let x = Math.floor(origin.x) - radius; x <= origin.x + radius; x++) {
    for (let z = Math.floor(origin.z) - radius; z <= origin.z + radius; z++) {
      if (fromBlock) {
        for (let y = low; y <= high; y++) {
          if (getBlock(x, y, z) === fromBlock) {
            edits.push([voxelIndex(x, y, z), toBlock]);
          }
        }
      } else {
        // No source block named: change the surface.
        const y = topY(x, z);
        if (inWorld(x, y, z) && getBlock(x, y, z)) {
          edits.push([voxelIndex(x, y, z), toBlock]);
        }
      }
    }
  }
  const count = placeWithUndo(edits);
  return `Changed ${count} blocks to ${BLOCKS[toBlock].n}.`;
}

export function runWorldCommand(raw, text, speaker) {
  let match;
  const isHeadmaster = speaker.role === 'headmaster';
  if (/^stop (the )?(spawning|summoning)/.test(text)) {
    return stopSpawning() ? 'No more are coming.' : 'Nothing is on its way.';
  }

  if (/^undo\b/.test(text)) {
    return undoLast() ? 'Undone.' : 'Nothing to undo.';
  }
  if (/\b(tickler|torture|tortur\w+|prankster)\b/.test(text)) {
    const message = ticklerSettings(text, speaker, isHeadmaster);
    if (message) {
      return message;
    }
  }
  if (/^(go|travel|take|teleport|tp|warp|visit|enter|bring|send|open)\b/.test(text)) {
    const names = Object.values(DIMENSIONS).slice(1);
    const named = names.some((dimension) => text.includes(dimension.n.toLowerCase()));
    const wantsTrip = named || /\b(dimension|realm|world)\b/.test(text) || /\b(home|back)\b/.test(text);
    const place = wantsTrip && findDimension(text);
    if (place && !(place === 'home' && W.dimension === 'home')) {
      return travelTo(place);
    }
    if (/\bdimensions?\b/.test(text)) {
      return `The dimensions are ${names.map((dimension) => dimension.n).join(', ')}. Say: travel to ${names[0].n}`;
    }
  }
  const environmentMessage = environmentCommand(text);
  if (environmentMessage) {
    return environmentMessage;
  }

  const origin = speaker.p.clone();
  const forwardX = Math.sin(speaker.yaw);
  const forwardZ = Math.cos(speaker.yaw);
  const kind = findCreatureKey(text);
  if (kind && wantsSpawn(text)) {
    return spawnCreatures(text, kind, speaker);
  }
  if (
    (match = text.match(
      /\b(?:turn|change|replace|make)\b (?:all )?(?:the )?(ground|floor|grass|everything|.+?) (?:into|to|with) (.+)/,
    )) &&
    !kind
  ) {
    const message = transformBlocks(match, origin, isHeadmaster);
    if (message) {
      return message;
    }
  }
  if (/\b(build|make|create|put|place|add|imagine|give me|i want|dream)\b/.test(text)) {
    const message = build(text, origin, forwardX, forwardZ, speaker.onTheSpot);
    if (message) {
      return message;
    }
  }
  if (/\b(trap|cage|lock)\b/.test(text)) {
    const creatures = selectCreatures(text, speaker);
    if (creatures) {
      return cageCreatures(creatures);
    }
  }
  const creatures = selectCreatures(text, speaker);
  if (creatures) {
    return commandCreatures(text, creatures, speaker);
  }
  return null;
}
