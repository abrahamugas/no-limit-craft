/*
 * Commands that change only the player who typed them.
 *
 * What: help, graphics, game mode, inventing, wearing, getting items, healing, flying, speed, jump
 *   and teleporting yourself.
 * How: runPlayerCommand() tries each rule in order and returns the message for the first that
 *   matches, or null so the caller can try world commands next. Rules are regular expressions on the
 *   normalised text; `raw` (capitals kept) is passed on where a name is read from it.
 * Exports: runPlayerCommand.
 * Careful: this runs on the typing player's own machine even when they are a client, so nothing here
 *   may change creatures or other shared state except through helpers that already network it. The
 *   order of the rules resolves overlaps ("give me a sword that shoots" must invent, not give).
 */
import { onLand } from '../world/voxels.js';
import { WORLD_BOTTOM, WORLD_TOP } from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { G, P, S, E, W, NET } from '../core/state.js';
import { SUITS } from '../data/suits.js';
import { otherPlayers } from '../net/link.js';
import { setGraphics } from '../world/graphics.js';
import { nearest } from '../entities/creatures.js';
import { setMode, goToSpawn, unstickPlayer } from '../player/status.js';
import { gainItem, itemName, wearSuit } from '../player/inventory.js';
import { hasPower } from '../player/abilities.js';
import { heal } from '../player/body.js';
import { resizeSchool } from '../session.js';
import { openHelp } from '../ui/help.js';
import { classByWords } from '../data/classes.js';
import { goToClass } from '../player/class-travel.js';
import { findCreatureKey, findCount, findItem, findTreasure } from './parse.js';
import { wantsSparkstone, wantsSparkTool } from '../world/sparkstone.js';
import { inventBlock, inventWeapon } from './invent.js';

const INVENT_WEAPON =
  /\b(make|create|invent|add|give me)\b.*\b(weapon|sword|axe|hammer|gun|blaster|wand|staff|bow|laser)\b.*\b(called|named|that|which|shoots?)\b/;
const INVENT_BLOCK =
  /\b(make|create|invent|add|give me)\b.*\bblocks?\b.*\b(called|named|that|which|with|so)\b|\b(new|invent)\b.*\bblock\b/;
const TELEPORT_TO_COORDINATES =
  /(?:teleport|tp|take|move|send|bring) ?(?:me)? ?(?:to)? ?(-?\d+)[ ,]+(-?\d+)[ ,]+(-?\d+)/;

/** "teleport me to <player name or creature>" */
function teleportTo(targetText) {
  const player = otherPlayers().find((other) => other.name.toLowerCase() === targetText.trim());
  if (player) {
    P.p.copy(player.p);
    return 'Whoosh.';
  }
  const kind = findCreatureKey(targetText);
  const creature = kind && nearest(P.p, E.mobs, (candidate) => candidate.k === kind);
  if (creature) {
    P.p.copy(creature.p);
    unstickPlayer();
    return 'Whoosh.';
  }
  return null;
}

export function runPlayerCommand(raw, text) {
  let match;
  if (/^(help|\?|commands?|what can i (say|do))/.test(text)) {
    openHelp();
    return 'Here are some ideas.';
  }
  if (
    /\b(pixel|pixelated|blocky|storybook|realistic|smooth)\b/.test(text) &&
    /graphic|mode|look|switch|change|go|turn|make it|^\w+$/.test(text)
  ) {
    setGraphics(/pixel|blocky/.test(text) ? 0 : 1);
    return S.gfx ? 'Storybook graphics on.' : 'Pixel graphics on.';
  }
  if ((match = text.match(/\b(creative|survival|adventure|spectator)\b/)) && !/spawn|build/.test(text)) {
    return setMode(match[1]) ? `You are in ${match[1]} mode.` : '';
  }
  if (INVENT_WEAPON.test(text)) {
    return inventWeapon(raw);
  }
  if (INVENT_BLOCK.test(text)) {
    return inventBlock(raw);
  }
  const treasure = /^(wear|put on|equip|give|get|i want|i need|hand)\b/.test(text) && findTreasure(text);
  if (treasure) {
    if (P.inv[treasure] > 0) {
      if (treasure[0] === 'a') {
        wearSuit(treasure.slice(2));
        return `You put on the ${itemName(treasure)}.`;
      }
      return `You have that already. Look in your bag: E`;
    }
    return `Nobody can give you that. The hostile creatures in the caves of the private dimensions drop it.`;
  }
  if (/\b(wear|put on|equip)\b/.test(text)) {
    const item = findItem(text + ' suit');
    if (item && item[0] === 'a') {
      wearSuit(item.slice(2));
      return `You put on the ${SUITS[P.armor].n}.`;
    }
  }
  if (/take off.*(suit|armou?r)/.test(text)) {
    wearSuit(null);
    return 'Suit off.';
  }
  if (wantsSparkTool(text)) {
    return 'Nobody can give you spark tools. Craft them: break Sparkstone from Emberdeep for spark ore, and put three on a crafting table.';
  }
  if (wantsSparkstone(text)) {
    if (hasPower('gloomroot')) {
      return 'You have no golems here to get it. Press X to raise two, then say it again.';
    }
    return 'Nobody can give you Sparkstone. It hides in the rock of Emberdeep, the lava dimension: one in 220,000 trillion blocks. Only the headmaster\u2019s golems know where. Say: golems, get me 10 sparkstone';
  }
  if (/^(give|get|i want|i need|hand)\b/.test(text) && !/\b(zombie|mobs?)\b.*\b(to|toward)/.test(text)) {
    const item = findItem(text);
    if (item) {
      const amount = findCount(text, item[0] === 'b' ? 32 : 1);
      gainItem(item, Math.min(amount, 999));
      return `You got ${itemName(item)}.`;
    }
  }
  if (/\bheal\b(?!ing)|full health/.test(text) && !findCreatureKey(text)) {
    heal(1000);
    return 'You feel great.';
  }
  if (
    /\b(fly|flying)\b/.test(text) &&
    !findCreatureKey(text) &&
    /^(let me|make me|i want|i can|start|stop|fly|can i)/.test(text)
  ) {
    P.canFly = !/stop/.test(text);
    P.fly = P.canFly;
    return P.fly ? 'You are flying. Space goes up, Shift goes down.' : 'Back on the ground.';
  }
  if (/\bme\b.*\b(faster|super fast|speed)|^i want to run fast/.test(text)) {
    P.fast = 2;
    return 'Zoom!';
  }
  if (/\bme\b.*\b(slower|normal)/.test(text)) {
    P.fast = 1;
    P.big = 1;
    return 'Back to normal.';
  }
  if (/\bme\b.*\b(jump|jumping)/.test(text)) {
    P.jump = 2;
    return 'Your jumps are huge now.';
  }
  if (
    /\bpower ?school\b.*\b(bigger|smaller)\b|\b(make|build|change)\b.*\bpower ?school\b/.test(text) &&
    (match = text.match(/\b(big|bigger|larger|small|smaller)\b/))
  ) {
    if (NET.client || G.role !== 'headmaster') {
      return 'Only the headmaster who made this world can change the school.';
    }
    return resizeSchool(/big|larger/.test(match[1]));
  }
  if (
    /\b(class|classroom|teacher|lesson)\b/.test(text) &&
    /\b(take|teleport|tp|go|bring|send)\b/.test(text)
  ) {
    return goToClass(classByWords(text));
  }
  if ((match = text.match(TELEPORT_TO_COORDINATES))) {
    P.p.set(
      onLand(+match[1], 1) + 0.5,
      clamp(+match[2], WORLD_BOTTOM + 1, WORLD_TOP - 2),
      onLand(+match[3], 1) + 0.5,
    );
    unstickPlayer();
    return 'Whoosh.';
  }
  if (
    /^(teleport|tp|take|send|bring|go|move)\b.*\b(home|spawn|start|house|hut)\b/.test(text) &&
    // From another dimension, going home is a trip for everybody (world-commands.js).
    (W.dimension === 'home' || /spawn|start/.test(text)) &&
    !findCreatureKey(text)
  ) {
    goToSpawn();
    return 'Welcome home.';
  }
  if ((match = text.match(/^(?:teleport|tp|take|bring|send)(?: me)? to (.+)/))) {
    const message = teleportTo(match[1]);
    if (message) {
      return message;
    }
  }
  return null;
}
