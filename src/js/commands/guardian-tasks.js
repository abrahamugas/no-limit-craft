/*
 * Reading the tasks typed for a guardian.
 *
 * What: "attack the zombies", "get me 10 gold", "trap the cow", "go to the castle then dance", "build a tower".
 * How: assignTask() splits the sentence at "then" and turns every part into jobs for entities/guardians.js.
 *   Things a guardian does itself are recognised by the rules in readPart(). Anything else becomes a
 *   "perform" job: the guardian works for a moment and then performForGuardian() runs the sentence as a
 *   world command from where it stands, and asks Claude when no command fits.
 *   A whole group can get the same task; blocks and creatures to fetch are then divided, and one of them
 *   carries out a world command for all.
 *   Tasks are done where the guardian stands: digging and building start under its feet. Only fighting,
 *   fetching, following and going somewhere make it walk.
 *   groupTasks remembers what a player told all of them, so that a guardian that climbs out of the moss later
 *   joins in while the others are still at it.
 * Exports: assignTask, joinTask, performForGuardian, digCells.
 * Careful: host only. World commands still need permission (speaker.mayCommand), because members may not
 *   use commands until somebody allows it. Building and digging also need a mode that allows building.
 *   Cairnroots never attack players when told to. Shadow hands do, and always go for them first.
 */
import { WORLD_BOTTOM } from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { G, W, E, NET } from '../core/state.js';
import { BLOCKS, LOG } from '../data/blocks.js';
import { SPARKSTONE, isGloomroot } from '../data/blocks.js';
import { everyone, otherPlayers } from '../net/link.js';
import { voxelIndex, inWorld, getBlock, heightsNear, onLand } from '../world/voxels.js';
import { nearest } from '../entities/creatures.js';
import { isHelper } from '../entities/natives.js';
import { tellPlayer, hasEnemy, nameFor } from '../entities/guardians.js';
import { say } from '../ui/log.js';
import { findTarget } from '../player/eye.js';
import { normalize, splitCommands, findCreatureKey, findCount, findBlock, findItem } from './parse.js';
import { isLocalCommand, runWorldCommand } from './world-commands.js';
import { runPlayerCommand } from './player-commands.js';
import { isAbilityCommand, runAbilityCommand } from './ability-commands.js';
import { spellSparkstone, wantsSparkstone, SPARK_PLACE } from '../world/sparkstone.js';
import { askAI } from './ai.js';
import { runCommand } from './run.js';

const SEARCH = 48;
const MOST_BLOCKS = 999;
const ENDLESSLY =
  /\b(keep|unlimited|infinite(ly)?|infinity|endless(ly)?|forever|non ?stop|no limit|without (a )?(limit|end|stopping)|as (much|many) as|all|every|everything)\b/;
const STOP = /^(stop|enough|no more|don'?t|do not|quit)\b/;
/** "and" starts something new when one of these follows: "go to the camp and get me 5 wood". */
const NEXT_TASK =
  /\s*,?\s+and\s+(?=(?:go|come|get|bring|fetch|find|gather|collect|mine|chop|dig|build|make|attack|kill|fight|trap|catch|guard|protect|follow|stay|wait|dance|travel|spawn|patrol)\b)/i;
const ANY_CREATURE = /\b(mobs?|creatures?|animals?|monsters?|enem(y|ies)|everything|everyone|them|it|all)\b/;

/** The nearest cells holding this block, not counting moss. */
function findCells(block, position, count) {
  const found = [];
  const x0 = Math.floor(position.x);
  const z0 = Math.floor(position.z);
  const [low, high] = heightsNear(position.y, SEARCH);
  const [fromX, fromZ] = onLand(x0 - SEARCH, z0 - SEARCH);
  const [toX, toZ] = onLand(x0 + SEARCH, z0 + SEARCH);
  for (let x = fromX; x <= toX; x++) {
    for (let z = fromZ; z <= toZ; z++) {
      for (let y = low; y <= high; y++) {
        if (getBlock(x, y, z) !== block) {
          continue;
        }
        const index = voxelIndex(x, y, z);
        if (!W.moss.has(index)) {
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
        if (y > WORLD_BOTTOM && inWorld(x, y, z) && getBlock(x, y, z)) {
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

/** Any number, or no end at all. Without a number everybody brings one. */
function wantedSparkstone(text, team) {
  if (ENDLESSLY.test(text)) {
    return Infinity;
  }
  const count = /\b(a|one|this|that) spark/.test(text) ? 1 : findCount(text, team);
  return Math.max(1, /\bmillions?\b/.test(text) ? (Number(text.match(/\d+/)?.[0]) || 1) * 1e6 : count);
}

/**
 * "get me 100 sparkstone". The headmaster's guardians know where it is, the others need luck. Only in
 * Emberdeep, but "travel to emberdeep and get me 100 sparkstone" is fine: the job looks where it is.
 */
function readSparkstone(text, speaker, team, shared) {
  if (W.dimension !== 'emberdeep' && !shared.later) {
    return { error: SPARK_PLACE };
  }
  const wanted = wantedSparkstone(text, team);
  const known = speaker.role === 'headmaster';
  shared.load = shared.load || { known, left: wanted, wanted, got: 0, busy: 0, searched: 0, team };
  if (known && (shared.load.busy >= wanted || shared.load.left <= 0)) {
    return { jobs: [] };
  }
  shared.load.busy++;
  return { jobs: [{ do: 'spark', block: SPARKSTONE, load: shared.load }] };
}

/**
 * One part of the sentence as { jobs } or { error }. A group that gets the same task shares the work:
 * place is this guardian's number in the group, team its size, and shared what the group agreed on.
 */
function readPart(raw, text, guardian, speaker, { place, team, shared }) {
  const mayChangeBlocks = G.mode !== 'adventure';
  const isHelping = isHelper(guardian);
  /** Itself, or one that has the same owner. */
  const isOwn = (creature) =>
    creature === guardian ||
    (!isHelping && creature.owner === guardian.owner) ||
    (isHelping && !!creature.owner);
  const kind = findCreatureKey(text);
  const pickCreature = () =>
    nearest(
      guardian.p,
      E.mobs,
      (creature) => (kind ? creature.k === kind : creature.k !== 'dummy') && !isOwn(creature),
    );
  // World commands run once, however many guardians were told. The others work along.
  const perform = () =>
    speaker.mayCommand || (speaker.mayHere && isLocalCommand(text))
      ? { jobs: place ? [] : [{ do: 'perform', raw, text, speaker, team }] }
      : {
          error:
            'That task is a command, and you can\u2019t use commands until the headmaster or operator allows it.',
        };

  if (wantsSparkstone(text)) {
    if (isHelping) {
      return { error: 'Only golems can look for Sparkstone.' };
    }
    if (STOP.test(text)) {
      return { jobs: [{ do: 'stay' }] };
    }
    return readSparkstone(spellSparkstone(text), speaker, team, shared);
  }
  // Building and making come first, so that "build a trap dungeon" is not read as "trap".
  if (/^(build|make|create|put|place|spawn|summon|turn|change|replace|undo)\b/.test(text)) {
    return perform();
  }
  if (/^(go away|leave|disappear|vanish|goodbye|bye|sink)( now| please)?$/.test(text)) {
    if (isHelping) {
      const p = guardian.p.clone().multiplyScalar(2).sub(speaker.p).setY(guardian.p.y);
      return { jobs: [{ do: 'go', p }] };
    }
    return { jobs: [{ do: 'leave' }] };
  }
  if (/\b(guard|protect|defend|help)\b/.test(text)) {
    if (/\b(me|us|help)\b/.test(text)) {
      return { jobs: [{ do: 'guard' }] };
    }
    const place = findTarget(text);
    const p = (place && !place.creature && place.p) || guardian.p;
    return { jobs: [{ do: 'patrol', p: p.clone() }] };
  }
  if (/\bfollow\b/.test(text)) {
    return { jobs: [{ do: 'follow', creature: kind && !/\bme\b/.test(text) ? pickCreature() : null }] };
  }
  if (/^(stay|stop|wait|halt|sit|stand|sleep|rest|relax|don't move|be still|freeze$)/.test(text)) {
    return { jobs: [{ do: 'stay' }] };
  }
  if (/\b(trap|catch|capture|cage)\b/.test(text) && (kind || ANY_CREATURE.test(text))) {
    if (guardian.k === 'shadowhand') {
      return { error: 'Hands can\u2019t grow moss. Tell them to attack it.' };
    }
    if (isHelping) {
      return { error: `A ${guardian.t.n} can\u2019t grow moss. Tell it to attack or to bring you one.` };
    }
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
      if (guardian.k !== 'shadowhand') {
        return { error: `${nameFor(guardian, 2)} don\u2019t attack players.` };
      }
      // They go after players anyway. This is about whom first.
      const wanted = everyone().find(
        ({ id }) => id !== speaker.id && text.includes(NET.others.get(id)?.name.toLowerCase() ?? '\n'),
      );
      return { jobs: [wanted ? { do: 'hunt', player: wanted.id } : { do: 'guard' }] };
    }
    const justFight = /^\w+( now| them| it| something| stuff)?$/.test(text);
    if (kind || justFight || ANY_CREATURE.test(text)) {
      const hostile = !kind && (justFight || /\b(monsters?|enem(y|ies))\b/.test(text));
      if (!hasEnemy(guardian, { kind, hostile })) {
        return {
          error: `There are no ${kind || !hostile ? 'creatures like that' : 'monsters'} close by to fight.`,
        };
      }
      const one = /\b(nearest|closest|this|that|a|an)\b/.test(text) ? 1 : undefined;
      return { jobs: [{ do: 'fight', kind, hostile, count: /\b\d+\b/.test(text) ? findCount(text) : one }] };
    }
  }
  // "a gold sword" is a sword, not gold. Weapons and suits are handed out by the ordinary command.
  const isThing = /^[wa]:/.test(findItem(text) || '');
  const fetches =
    !isThing &&
    /\b(bring|fetch|get|carry|find|gather|collect|mine|chop|pick|harvest|grab|give|need|want|look for|search|hunt|dig (up|out|for|me))\b/.test(
      text,
    );
  if (fetches && kind) {
    shared.taken = shared.taken || new Set();
    const creature =
      shared.taken.size < wantedCreatures(text)
        ? nearest(
            guardian.p,
            E.mobs,
            (other) => other.k === kind && !isOwn(other) && !shared.taken.has(other),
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
    if (isGloomroot(block)) {
      return { error: 'Golems can\u2019t break Gloomroot.' };
    }
    if (!shared.load) {
      const wanted = clamp(findCount(text, /\b(all|every)\b/.test(text) ? MOST_BLOCKS : 8), 1, MOST_BLOCKS);
      const cells = findCells(block, guardian.p, wanted);
      shared.load = { cells, got: 0, busy: 0, team, wanted: /\b\d+\b/.test(text) ? wanted : 0 };
      if (!cells.length) {
        return { error: `There is no ${BLOCKS[block].n} close by.` };
      }
    }
    const { begun, busy, cells } = shared.load;
    if (begun ? !cells.length : busy >= cells.length) {
      return { jobs: [] };
    }
    shared.load.busy++;
    return { jobs: [{ do: 'gather', block, load: shared.load }] };
  }
  if (/\b(dig|tunnel|excavate)\b|^(go )?mine$|^break (the )?(blocks?|ground|stuff)$/.test(text)) {
    return mayChangeBlocks ? { jobs: [{ do: 'dig', text }] } : { error: 'Nobody can dig in adventure mode.' };
  }
  if (/^(come|return|back|gather|line up|make a circle)\b|\b(come|get over) here\b/.test(text)) {
    return { jobs: [{ do: 'come' }] };
  }
  if (/\b(patrol|look around|(walk|run|fly) around|explore|wander)\b/.test(text)) {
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
  if (
    /^((do|have) (a|some) )?(dance|dancing|party|jump|hop|spin|celebrate|cheer|clap|sing|wave|fly|play)\b/.test(
      text,
    )
  ) {
    return { jobs: [{ do: 'dance' }] };
  }
  return perform();
}

/** "make them dance", "golems dance", "all of you dance": in the box it is clear who is meant. */
const NAMED =
  /^\s*(?:please\s+)?(?:(?:tell|make|have|let|ask|order|get|i want|i need|can|could|will)\s+)?(?:all\s+)?(?:(?:of\s+)?(?:(?:my|the|these|those)\s+)?(?:golems|guardians|cairn ?roots|(?:shadow |dark )?hands)|(?:of\s+)?(?:them|you)(?:\s+(?:all|guys))?|every(?:one|body)|y'?all)\b\s*[,:]?\s*(?:(?:to|should|must|will|please|now|all|go and)\s+)*(\S.*)$/i;
/** Changing how they look is an ordinary command. */
const ABOUT_LOOKS = /^(?:big|small|tiny|giant|huge|fast|slow|normal|little)/i;

function withoutNames(raw) {
  const task = raw.match(NAMED)?.[1];
  return task && !ABOUT_LOOKS.test(task) ? task : raw;
}

/** The last task each player gave to all of their guardians, so that new ones out of the moss can join in. */
const groupTasks = new Map();

function giveJobs(guardian, place, { parts, speaker, team, id }) {
  const jobs = [];
  let error = null;
  for (const { part, shared } of parts) {
    const read = readPart(part, normalize(part), guardian, speaker, { place, team, shared });
    error = error || read.error;
    if (read.jobs?.length) {
      const [job] = read.jobs;
      (shared.leads = shared.leads || []).push({ guardian, job });
      jobs.push(...read.jobs);
    } else if (shared.leads && !read.error) {
      // There was only work for a few. The others go along with one of those.
      const lead = shared.leads[place % shared.leads.length];
      jobs.push({ do: 'help', guardian: lead.guardian, job: lead.job });
    }
  }
  if (jobs.at(-1)?.do === 'go') {
    jobs.push({ do: 'stay' });
  }
  jobs.forEach((job) => (job.place = place));
  if (jobs.length) {
    // A new one still has to climb out first.
    guardian.jobs = [...(guardian.jobs || []).filter((job) => job.do === 'climb'), ...jobs];
    guardian.group = id;
    guardian.order = null;
    guardian.progress = null;
    guardian.tasked = true;
    guardian.post = null;
  }
  return { error, started: jobs.length > 0 };
}

/**
 * Give these guardians a task. speaker is { id, uid, p, yaw, role, mayCommand, mayHere when it is their own private dimension }; all is true when it is for
 * everyone they have. Returns the message to show.
 */
export function assignTask(guardians, raw, speaker, all = false) {
  if (!guardians.length) {
    return all
      ? 'You have no Cairnroots. Press X to raise two.'
      : 'That Cairnroot is gone. Press X to raise it again.';
  }
  const parts = splitCommands(raw)
    .flatMap((part) => withoutNames(part).split(NEXT_TASK))
    .slice(0, 6)
    .map((part, i) => ({ part, shared: { later: i > 0 } }));
  const task = { parts, speaker, team: guardians.length, id: Math.random() };
  // Nothing joins the hands later.
  if (all && guardians[0].k !== 'shadowhand') {
    groupTasks.set(speaker.uid, task);
  }
  const results = guardians.map((guardian, place) => giveJobs(guardian, place, task));
  const started = results.filter((result) => result.started).length;
  const error = results.find((result) => result.error)?.error;
  if (!error && parts.every(({ shared }) => shared.leads?.[0].job.do === 'perform')) {
    // The command itself has an answer, and it may turn out that they can't do it.
    return '';
  }
  const name = nameFor(guardians[0], started);
  return error || (started > 1 ? `${started} of your ${name} are on it.` : `Your ${name} is on it.`);
}

/** A new one from the moss helps with what all the others are still doing. */
export function joinTask(guardian) {
  const task = groupTasks.get(guardian.owner);
  const isBusy = (other) =>
    other !== guardian && other.owner === guardian.owner && other.group === task.id && other.jobs?.length;
  if (task && E.mobs.some(isBusy)) {
    task.team++;
    task.parts.forEach(({ shared }) => shared.load && (shared.load.team = task.team));
    giveJobs(guardian, task.team - 1, task);
  }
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
  const isMe = speaker.id === NET.me;
  // Things for the player: "give me star suit", "make me fly", "give sam fire powers".
  const answer = isAbilityCommand(text)
    ? runAbilityCommand(text, speaker)
    : isMe && runPlayerCommand(raw, text);
  if (answer) {
    tellPlayer(speaker.id, answer);
    return;
  }
  if (!(isMe && (await askAI(raw, here.p, runHere)))) {
    tellPlayer(
      speaker.id,
      `Your ${nameFor(guardian, 2)} don\u2019t understand that. Try: attack the zombies, get me 5 gold, follow me, build a tower.`,
    );
  }
}
