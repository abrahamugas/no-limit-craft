/*
 * Running a typed command.
 *
 * What: the single entry point for everything typed into the command bar (or tapped in Help).
 * How: runCommand() goes through these steps:
 *     1. the world's creator may always change their own rank ("make me headmaster"), and nobody else may,
 *     2. check that this player may use commands at all,
 *     3. split the text into parts ("spawn a cow then make it dance"),
 *     4. for each part try, in order: rank commands about other players, commands about yourself,
 *        world commands (run here when we are the host, sent to the host when we are a client),
 *        then Claude, then a best try at something to build (commands/best-try.js), or an "I didn't understand".
 *   "build hello words" is looked for before those, because the words can be anything (commands/sky-writing.js).
 *   "send hello" is chat (net/chat.js) and comes before everything else: everybody may write.
 *   "clear my moss", "melt my snow", "clear my plants", "clear my alchemy", "free sam" and Mimic's "turn me into a fox" come before the permission check too
 *   (player/gloomroot.js, player/snow-building.js, player/form.js).
 *   "mine 8 x 8" (player/mining-size.js) sets your own pickaxe and needs no permission either.
 *   "select" (player/selecting.js) neither: it only marks a space.
 *   "contracts always on" (player/contracts.js) works for everybody too, servants of the moss included.
 *   In your own private dimension (player/pockets.js) world commands need no permission, as long as they only change
 *   something in there. "go home" leads out of it.
 * Exports: runCommand.
 * Careful: step 1 comes before the permission check on purpose, so a creator who made themselves a
 *   visitor can always get back. A client gets its answer to a world command later as a "tell"
 *   message, so nothing is shown here for that case. `noAI` stops Claude's own commands from asking
 *   Claude again.
 */
import { G, P, W, NET } from '../core/state.js';
import { netSend, otherPlayers, actor } from '../net/link.js';
import { chatWords, sendChat } from '../net/chat.js';
import { canBuild, canUseCommands, setOwnRole, setRank, setCommandsAllowed } from '../ranks.js';
import { say } from '../ui/log.js';
import { drawHud } from '../ui/hud.js';
import { wantsSpawn } from './creature-commands.js';
import { stripSize } from './build-size.js';
import { buildBestTry, canPlan } from './builder.js';
import { findCreatureKey, normalize, splitCommands } from './parse.js';
import { runPlayerCommand } from './player-commands.js';
import { isAbilityCommand, runAbilityCommand } from './ability-commands.js';
import { runSpaceOrder } from './space-orders.js';
import { runTrapOrder } from './trap-orders.js';
import { isLocalCommand, runWorldCommand } from './world-commands.js';
import { wordsToWrite, writeWordInSky } from './sky-writing.js';
import { askAI } from './ai.js';
import { runFormCommand } from '../player/form.js';
import { hasPower } from '../player/abilities.js';
import { isContractCommand, runContractCommand } from '../player/contracts.js';
import { isMineCommand, runMineCommand } from '../player/mining-size.js';
import { isSelectCommand, runSelectCommand, selection } from '../player/selecting.js';
import { isDemonCommand, runDemonCommand } from '../player/demon.js';
import {
  isClearAlchemy,
  isClearBuild,
  isClearPlants,
  isMeltSnow,
  meltSnow,
  planBestTry,
  planTyped,
  planWriting,
} from '../player/snow-building.js';
import { isFreeCommand, runFreeCommand } from '../player/golden.js';
import {
  isClearMoss,
  clearOwnMoss,
  golemOrder,
  wantsToLetGo,
  giveGolemOrder,
  taskForAll,
  sendTask,
} from '../player/gloomroot.js';
import { isLeaving, leavePocket, ownPocket } from '../player/pockets.js';
import { giveHandOrder, handOrder, handTask, sendHandTask } from '../player/shadow-hands.js';

const RANK_NAMES = '(visitor|member|operator|headmaster)';
const OWN_RANK = new RegExp('\\b(?:make|set|turn) me (?:to |into |an? |the )*' + RANK_NAMES + '\\b');
const OWN_RANK_SHORT = new RegExp('^' + RANK_NAMES + '$');
const OTHER_RANK = new RegExp('^(?:make|set|turn) (.+?) (?:to |into |an? |the )*' + RANK_NAMES + '$');

const ASKS_TO_BUILD =
  /^(?:please )?(?:build|create|imagine|dream|make (?:me )?(?:an?|some)|i want an?)\b(?!.*\b(?:called|named|blocks?|weapons?|powers?)\b)/;
/** A friend's game sends its orders to the host, who could only answer "I didn't understand" to these. "build a robot" is a statue. */
const ONLY_A_BUILD =
  /^(?:please )?build\b(?!.*\b(?:trap|cage|lock|day|night|called|named|blocks?|weapons?|mobs?|all)\b)/;
const ASKS_TO_WRITE =
  /^(?:please )?(?:build|make|create|write|spell|put|place|add|imagine|dream|give me|i want)\b(?!.*\b(?:called|named)\b)/;

/** "make sam operator", "let sam use commands", "stop sam using commands". Returns a message or null. */
function runRankCommand(text) {
  let match;
  const findPlayer = (name) => otherPlayers().find((player) => player.name.toLowerCase() === name.trim());
  if ((match = text.match(OTHER_RANK))) {
    const player = findPlayer(match[1]);
    return player
      ? setRank(player.id, match[2])
      : `There is no \u201c${match[1]}\u201d here to give a rank to.`;
  }
  if ((match = text.match(/^(?:let|allow) (.+?) (?:to )?use commands?$/))) {
    const player = findPlayer(match[1]);
    return player ? setCommandsAllowed(player.id, true) : null;
  }
  if ((match = text.match(/^(?:block|stop) (.+?) (?:from )?(?:using )?commands?$/))) {
    const player = findPlayer(match[1]);
    return player ? setCommandsAllowed(player.id, false) : null;
  }
  return null;
}

/** Nobody understood it. Something to build gets a best try. Returns a message, or '' when that has said it all. */
function notUnderstood(text, isAlone, noAI) {
  if (noAI || !ASKS_TO_BUILD.test(text) || !canBuild()) {
    return 'I didn\u2019t understand that. Type help for ideas.';
  }
  if (isAlone || selection()) {
    planBestTry(text);
    return '';
  }
  return buildBestTry(text, actor());
}

export async function runCommand(raw, noAI) {
  const whole = normalize(raw);
  if (!whole) {
    return;
  }
  // Claude's own commands never speak for the player.
  const words = noAI ? null : chatWords(raw);
  if (words !== null) {
    sendChat(words);
    return;
  }
  // Whether you may be teleported is up to you, whatever your rank.
  if (!noAI && isContractCommand(whole)) {
    say(runContractCommand(whole));
    return;
  }
  // The headmaster still runs the world, so nobody can lock them out of it.
  if (P.turned && G.role !== 'headmaster') {
    say(
      `You are ${P.turned.name}\u2019s servant. You can only watch until you are free. To leave the world, press M.`,
    );
    return;
  }
  if (isLeaving(whole)) {
    leavePocket();
    return;
  }
  const ownRank = whole.match(OWN_RANK) || whole.match(OWN_RANK_SHORT);
  if (ownRank) {
    if (G.owner) {
      setOwnRole(ownRank[1]);
      say(`You are ${ownRank[1] === 'operator' ? 'an' : 'a'} ${ownRank[1]}. You can always switch back.`);
    } else {
      say(
        ownRank[1] === 'headmaster'
          ? 'Only the person who made this world can be headmaster.'
          : 'You can\u2019t change your own rank here. Ask the headmaster.',
      );
    }
    return;
  }
  if (isMineCommand(whole) && G.role !== 'visitor') {
    say(runMineCommand(whole));
    drawHud();
    return;
  }
  if (isSelectCommand(whole) && G.role !== 'visitor') {
    runSelectCommand(whole);
    return;
  }
  // Neither does your own private space, in your own domain.
  if (!noAI && G.role !== 'visitor' && runSpaceOrder(whole)) {
    return;
  }
  // Before the words are split at "then", which joins the steps of a trap.
  if (!noAI && G.role !== 'visitor' && runTrapOrder(whole)) {
    return;
  }
  // Taking back your own moss needs no permission: nobody else can do it.
  if (isClearMoss(whole) && G.role !== 'visitor') {
    const built = meltSnow('moss');
    const answer = clearOwnMoss();
    if (built) {
      say(built);
      return;
    }
    if (answer) {
      say(answer);
    }
    return;
  }
  const order = hasPower('gloomroot') && G.role !== 'visitor' && golemOrder(whole);
  if (order) {
    giveGolemOrder(order);
    return;
  }
  if (G.role !== 'visitor') {
    const forHands = handOrder(whole);
    const handJob = forHands ? null : handTask(raw);
    if (forHands) {
      giveHandOrder(forHands);
      return;
    }
    if (handJob) {
      sendHandTask(0, handJob, true);
      return;
    }
  }
  const captive = G.role !== 'visitor' && wantsToLetGo(whole);
  if (captive) {
    giveGolemOrder('free', captive);
    return;
  }
  const task = hasPower('gloomroot') && G.role !== 'visitor' && taskForAll(raw);
  if (task) {
    sendTask(0, task, true);
    return;
  }
  if (isMeltSnow(whole) && G.role !== 'visitor') {
    say(meltSnow());
    return;
  }
  if (isClearPlants(whole) && G.role !== 'visitor') {
    say(meltSnow('plants'));
    return;
  }
  if (isClearAlchemy(whole) && G.role !== 'visitor') {
    say(meltSnow('alchemy'));
    return;
  }
  if (isClearBuild(whole) && G.role !== 'visitor') {
    say(meltSnow('plain'));
    return;
  }
  if (isFreeCommand(whole)) {
    const answer = runFreeCommand(whole);
    if (answer) {
      say(answer);
    }
    return;
  }
  if (isDemonCommand(whole)) {
    const answer = runDemonCommand(whole);
    if (answer) {
      say(answer);
    }
    return;
  }
  // Using your own power in words needs no permission either.
  if (splitCommands(raw).length === 1) {
    const answer = runFormCommand(whole);
    if (answer) {
      say(answer);
      return;
    }
  }
  const mayOnlyHere = !canUseCommands();
  if (mayOnlyHere && (G.role === 'visitor' || !ownPocket())) {
    say(
      G.role === 'visitor'
        ? 'Visitors can only open doors.'
        : 'You can\u2019t use commands until the headmaster or operator allows it.',
    );
    return;
  }
  const parts = splitCommands(raw);
  // In a chain of commands nobody can punch in between, so builds appear at once there.
  const isAlone = parts.length === 1;
  for (const part of parts) {
    const text = normalize(part);
    let message = null;
    const written = !noAI && ASKS_TO_WRITE.test(text) ? wordsToWrite(text) : null;
    if (written) {
      if (!canBuild()) {
        say('You can\u2019t build here.');
      } else if (isAlone || selection()) {
        planWriting(written);
      } else {
        writeWordInSky(stripSize(written) || written, actor());
      }
      continue;
    }
    if (mayOnlyHere && !isLocalCommand(text)) {
      say(
        'That would change more than your own dimension, so you need the headmaster\u2019s permission for it.',
      );
      continue;
    }
    if (isAbilityCommand(text)) {
      if (NET.client) {
        netSend({ k: 'cmd', t: part.slice(0, 200) });
        continue;
      }
      message = runAbilityCommand(text, actor());
      if (message) {
        say(message);
      }
      continue;
    }
    if (!mayOnlyHere && /^(?:make|set|turn|let|allow|block|stop|kick)\s+(.+)/.test(text)) {
      message = runRankCommand(text);
    }
    if (!message) {
      message = runFormCommand(text);
    }
    if (!message && !mayOnlyHere) {
      message = runPlayerCommand(part, text);
    }
    if (!message && !noAI && (isAlone || selection()) && planTyped(text)) {
      continue;
    }
    const isStrange = !message && !noAI && isAlone && ONLY_A_BUILD.test(text) && !canPlan(text) && canBuild();
    if (isStrange && (findCreatureKey(text) ? !wantsSpawn(text) : NET.client)) {
      planBestTry(text);
      continue;
    }
    if (!message) {
      if (NET.client) {
        netSend({ k: 'cmd', t: part.slice(0, 200) });
        message = '';
      } else {
        message = runWorldCommand(part, text, actor());
      }
    }
    if (message === null) {
      if (!noAI && (await askAI(part))) {
        continue;
      }
      message = notUnderstood(text, isAlone, noAI);
    }
    if (message) {
      say(message);
    }
  }
}
