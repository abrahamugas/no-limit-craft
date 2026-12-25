/*
 * Reading the tasks typed for a guardian.
 *
 * What: "attack the zombies", "get me 10 gold", "trap the cow", "go to the castle then dance", "build a tower".
 * How: assignTask() splits the sentence at "then" and turns every part into jobs for entities/guardians.js.
 *   Things a guardian does itself are recognised by the rules in readPart(). Anything else becomes a
 *   "perform" job: the guardian works for a moment and then performForGuardian() runs the sentence as a
 *   world command from where it stands, and asks Claude when no command fits.
 *   A whole group can get the same task; blocks and creatures to fetch are then divided.
 *   Tasks are done where the guardian stands: digging and building start under its feet. Only fighting,
 *   fetching, following and going somewhere make it walk.
 * Exports: assignTask, performForGuardian, digCells.
 * Careful: host only. World commands still need permission (speaker.mayCommand), because members may not
 *   use commands until somebody allows it. Building and digging also need a mode that allows building.
 *   Guardians never attack players.
 */
import { WORLD_X, WORLD_Y, WORLD_Z } from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { G, W, E, NET } from '../core/state.js';
import { BLOCKS, LOG } from '../data/blocks.js';
import { otherPlayers } from '../net/link.js';
import { voxelIndex, inWorld, getBlock } from '../world/voxels.js';
import { nearest } from '../entities/creatures.js';
import { tellPlayer } from '../entities/guardians.js';
import { say } from '../ui/log.js';
import { findTarget } from '../player/eye.js';
import { normalize, splitCommands, findCreatureKey, findCount, findBlock } from './parse.js';
import { runWorldCommand } from './world-commands.js';
import { askAI } from './ai.js';
import { runCommand } from './run.js';

const SEARCH = 28;
const MOST_BLOCKS = 64;
const ANY_CREATURE = /\b(mobs?|creatures?|animals?|monsters?|enem(y|ies)|everything|everyone|them|it|all)\b/;

/** The nearest cells holding this block, not counting moss. */
function findCells(block, position, count) {
  const found = [];
  const x0 = Math.floor(position.x);
  const z0 = Math.floor(position.z);
  for (let x = Math.max(0, x0 - SEARCH); x <= Math.min(WORLD_X - 1, x0 + SEARCH); x++) {
    for (let z = Math.max(0, z0 - SEARCH); z <= Math.min(WORLD_Z - 1, z0 + SEARCH); z++) {
      for (let y = 1; y < WORLD_Y; y++) {
        const index = voxelIndex(x, y, z);
        if (W.vox[index] === block && !W.moss.has(index)) {
          found.push([Math.hypot(x - position.x, y - position.y, z - position.z), index]);
        }
      }
    }
  }
  return found
    .sort((a, b) => a[0] - b[0])
    .slice(0, count)
    .map(([, index]) => index);
}

/** A pit right where the guardian stands, or a corridor starting there when it says tunnel. */
export function digCells(text, guardian) {
  const tunnel = /\b(tunnel|corridor|cave|passage)\b/.test(text);
  const alongX = Math.abs(Math.sin(guardian.yaw)) > Math.abs(Math.cos(guardian.yaw));
  const forward = Math.sign(alongX ? Math.sin(guardian.yaw) : Math.cos(guardian.yaw)) || 1;
  const cells = [];
  const [start, end, bottom, top] = tunnel ? [0, 14, 0, 2] : [-1, 2, -4, 1];
  for (let ahead = start; ahead < end; ahead++) {
    for (let across = -1; across < 2; across++) {
      for (let dy = bottom; dy <= top; dy++) {
        const x = Math.floor(guardian.p.x) + (alongX ? ahead * forward : across);
        const z = Math.floor(guardian.p.z) + (alongX ? across : ahead * forward);
        const y = Math.floor(guardian.p.y + 0.1) + dy;
        if (y > 0 && inWorld(x, y, z) && getBlock(x, y, z)) {
          cells.push(voxelIndex(x, y, z));
        }
      }
    }
  }
  return cells;
}

/** How many creatures a whole group should fetch: "a cow" is one, "3 cows" three, "the cows" one for each. */
function wantedCreatures(text) {
  if (/\b\d+\b/.test(text)) {
    return findCount(text);
  }
  return /\b(a|an|one|nearest|closest)\b/.test(text) ? 1 : Infinity;
}

/**
 * One part of the sentence as { jobs } or { error }. A group that gets the same task shares the work:
 * place is this guardian's number in the group, team its size, and shared what the group agreed on.
 */
function readPart(raw, text, guardian, speaker, { place, team, shared }) {
  const mayChangeBlocks = G.mode !== 'adventure';
  const kind = findCreatureKey(text);
  const pickCreature = () =>
    nearest(
      guardian.p,
      E.mobs,
      (creature) =>
        (kind ? creature.k === kind : creature.k !== 'dummy') && creature.owner !== guardian.owner,
    );
  const perform = () =>
    speaker.mayCommand
      ? { jobs: [{ do: 'perform', raw, text, speaker }] }
      : {
          error:
            'That task is a command, and you can\u2019t use commands until the headmaster or operator allows it.',
        };

  // Building and making come first, so that "build a trap dungeon" is not read as "trap".
  if (/^(build|make|create|put|place|spawn|summon|turn|change|replace|undo)\b/.test(text)) {
    return perform();
  }
  if (/^(go away|leave|disappear|vanish|goodbye|bye|sink|sleep)\b/.test(text)) {
    return { jobs: [{ do: 'leave' }] };
  }
  if (/\b(guard|protect|defend)\b/.test(text)) {
    if (/\b(me|us)\b/.test(text)) {
      return { jobs: [{ do: 'guard' }] };
    }
    const place = findTarget(text);
    const p = (place && !place.creature && place.p) || guardian.p;
    return { jobs: [{ do: 'patrol', p: p.clone() }] };
  }
  if (/\bfollow\b/.test(text)) {
    return { jobs: [{ do: 'follow', creature: kind && !/\bme\b/.test(text) ? pickCreature() : null }] };
  }
  if (/^(stay|stop|wait|halt|sit|stand|don't move|be still|freeze$)/.test(text)) {
    return { jobs: [{ do: 'stay' }] };
  }
  if (/\b(trap|catch|capture|cage)\b/.test(text) && (kind || ANY_CREATURE.test(text))) {
    if (!mayChangeBlocks) {
      return { error: 'Moss can\u2019t grow in adventure mode.' };
    }
    const count = findCount(text, /\b(all|every|everything|\w+s)$/.test(text) && kind ? 6 : 1);
    const targets = E.mobs
      .filter(
        (creature) => (!kind || creature.k === kind) && !creature.trap && creature.owner !== guardian.owner,
      )
      .sort((a, b) => a.p.distanceTo(guardian.p) - b.p.distanceTo(guardian.p))
      .slice(0, clamp(count, 1, 12));
    return targets.length
      ? { jobs: targets.map((creature) => ({ do: 'trap', creature })) }
      : { error: 'There are none of those here to trap.' };
  }
  if (/\b(attack|kill|fight|destroy|hurt|beat|hit|smash|defeat|get rid of)\b/.test(text)) {
    if (
      otherPlayers().some((player) => text.includes(player.name.toLowerCase())) ||
      /\b(me|players?)\b/.test(text)
    ) {
      return { error: 'Cairnroots don\u2019t attack players.' };
    }
    if (kind || ANY_CREATURE.test(text)) {
      if (kind && !pickCreature()) {
        return { error: 'There are none of those here to fight.' };
      }
      const hostile = !kind && /\b(monsters?|enem(y|ies))\b/.test(text);
      const one = /\b(nearest|closest|this|that|a|an)\b/.test(text) ? 1 : undefined;
      return { jobs: [{ do: 'fight', kind, hostile, count: /\b\d+\b/.test(text) ? findCount(text) : one }] };
    }
  }
  const fetches = /\b(bring|fetch|get|carry|find|gather|collect|mine|chop|pick|harvest|grab)\b/.test(text);
  if (fetches && kind) {
    shared.taken = shared.taken || new Set();
    const creature =
      shared.taken.size < wantedCreatures(text)
        ? nearest(
            guardian.p,
            E.mobs,
            (other) => other.k === kind && other.owner !== guardian.owner && !shared.taken.has(other),
          )
        : null;
    if (!creature && place) {
      return { jobs: [] };
    }
    shared.taken.add(creature);
    return creature
      ? { jobs: [{ do: 'bring', creature }] }
      : { error: 'There are none of those here to bring.' };
  }
  const block = fetches && (/\b(wood|logs?|trees?)\b/.test(text) ? LOG : findBlock(text));
  if (block) {
    if (!mayChangeBlocks) {
      return { error: 'Blocks can\u2019t be collected in adventure mode.' };
    }
    shared.cells = shared.cells || findCells(block, guardian.p, clamp(findCount(text, 8), 1, MOST_BLOCKS));
    shared.load = shared.load || { got: 0, busy: Math.min(team, shared.cells.length), team };
    const cells = shared.cells.filter((_, i) => i % team === place);
    if (!cells.length && place) {
      return { jobs: [] };
    }
    return cells.length
      ? { jobs: [{ do: 'gather', block, cells, load: shared.load }] }
      : { error: `There is no ${BLOCKS[block].n} close by.` };
  }
  if (/\b(dig|tunnel|excavate)\b/.test(text)) {
    return mayChangeBlocks ? { jobs: [{ do: 'dig', text }] } : { error: 'Nobody can dig in adventure mode.' };
  }
  if (/^(come|return|back)\b|\b(come|get over) here\b/.test(text)) {
    return { jobs: [{ do: 'come' }] };
  }
  if (/\b(patrol|look around|walk around|explore|wander)\b/.test(text)) {
    return { jobs: [{ do: 'patrol', p: guardian.p.clone() }] };
  }
  if (/^(go|walk|run|move|head)\b/.test(text)) {
    const place = kind ? pickCreature() : findTarget(text);
    if (place) {
      return { jobs: [{ do: 'go', p: place.p.clone() }] };
    }
    if (/\b(forward|ahead|straight|over there|that way)\b/.test(text)) {
      const p = speaker.p.clone();
      p.x += Math.sin(speaker.yaw) * 14;
      p.z += Math.cos(speaker.yaw) * 14;
      return { jobs: [{ do: 'go', p }] };
    }
  }
  if (/^(dance|party|jump|hop|spin|celebrate)\b/.test(text)) {
    return { jobs: [{ do: 'dance' }] };
  }
  return perform();
}

/**
 * Give these guardians a task. speaker is { id, uid, p, yaw, role, mayCommand }.
 * Returns the message to show.
 */
export function assignTask(guardians, raw, speaker) {
  if (!guardians.length) {
    return 'That Cairnroot is gone. Press X to raise it again.';
  }
  let error = null;
  let started = 0;
  const team = guardians.length;
  const parts = splitCommands(raw).map((part) => ({ part, shared: {} }));
  guardians.forEach((guardian, place) => {
    const jobs = [];
    for (const { part, shared } of parts) {
      const read = readPart(part, normalize(part), guardian, speaker, { place, team, shared });
      error = error || read.error;
      // World commands run once, however many guardians were told.
      jobs.push(...(read.jobs || []).filter((job) => job.do !== 'perform' || place === 0));
    }
    if (jobs.at(-1)?.do === 'go') {
      jobs.push({ do: 'stay' });
    }
    jobs.forEach((job) => (job.place = place));
    if (jobs.length) {
      guardian.jobs = jobs;
      guardian.order = null;
      guardian.progress = null;
      guardian.tasked = true;
      guardian.post = null;
      started++;
    }
  });
  return error || (started > 1 ? 'Your Cairnroots are on it.' : 'Your Cairnroot is on it.');
}

/** The end of a "perform" job: run the sentence as a command from where the guardian stands. */
export async function performForGuardian(guardian, { raw, text, speaker }) {
  const here = { ...speaker, p: guardian.p.clone(), yaw: guardian.yaw, onTheSpot: true };
  const message = runWorldCommand(raw, text, here);
  if (message) {
    tellPlayer(speaker.id, message);
    return;
  }
  const runHere = (command) => {
    const answer = runWorldCommand(command, normalize(command), here);
    return answer ? say(answer) : runCommand(command, true);
  };
  if (message === null && !(speaker.id === NET.me && (await askAI(raw, here.p, runHere)))) {
    tellPlayer(
      speaker.id,
      'The Cairnroot doesn\u2019t understand that. Try: attack the zombies, get me 5 gold, follow me, build a tower.',
    );
  }
}
