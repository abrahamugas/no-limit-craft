/*
 * Headmaster commands for powers.
 *
 * What: "give me fire powers", "give sam the power of bubbles", "make me fly forever", "take away sam's
 *   powers", "remove everyone's powers", "change my power to water", "set my fire power to level 5".
 * How: isAbilityCommand() recognises the sentence. runAbilityCommand() works out who is meant (me, a
 *   friend's name or everyone) and what should happen, then calls applyAbilityChange() for the local
 *   player or sends friends a "pw" message that makes their game call it.
 *   Gloomroot and Mimic are for headmasters, and this is the only way for somebody else to get them. For
 *   Gloomroot the host keeps the
 *   player ids it was given to in G.world.gloom, because it carries out their moss and guardians. Taking
 *   it away also clears that player's moss and guardians.
 *   Words the game doesn't know are looked up first (player/word-lookup.js), so the answer comes a moment later.
 * Exports: isAbilityCommand, runAbilityCommand, applyAbilityChange.
 * Careful: always runs on the host, and only for a headmaster. Friends accept "pw" from the host only.
 *   These are tried before other commands, because "give me ice powers" would otherwise give Ice blocks.
 */
import { G, NET, P } from '../core/state.js';
import { playerId } from '../core/identity.js';
import {
  SCHOOL_POWERS,
  RESERVED_POWERS,
  BOOSTS,
  MAX_LEVEL,
  readPower,
  powerInfo,
  titleCase,
} from '../data/powers.js';
import { netSend, otherPlayers } from '../net/link.js';
import {
  cleanPowers,
  findPower,
  grantPower,
  removePowers,
  changePower,
  setPowerLevel,
  hugeNews,
} from '../player/abilities.js';
import { lookUpPower } from '../player/word-lookup.js';
import { clearMoss } from '../world/moss.js';
import { dismissGuardians, tellPlayer } from '../entities/guardians.js';
import { say } from '../ui/log.js';

const TOPIC = /\b(powers?|abilit(y|ies)|energy eye)\b/;
const VERB =
  /^(give|grant|teach|let|make|take|remove|delete|clear|strip|change|switch|set|get|i want|i need|max)\b/;
const NOT_THIS = /\b(block|weapon|school|suit|fruit)s?\b/;

export const isAbilityCommand = (text) => TOPIC.test(text) && VERB.test(text) && !NOT_THIS.test(text);

/** Who the sentence is about: a list of { id, name }. */
function findTargets(text, speaker) {
  if (/\b(everyone|everybody|all players|all the players)\b/.test(text)) {
    return [{ id: NET.me, name: 'You' }, ...otherPlayers()];
  }
  const named = otherPlayers().find((player) => {
    const name = player.name.toLowerCase().replace(/[^a-z0-9 ]/g, '.');
    return new RegExp('(^|\\W)' + name + "('s|s')?(\\W|$)").test(text);
  });
  return [named || { id: speaker.id, name: 'You' }];
}

/** The part of the sentence that names the power. */
function powerWords(text, targets) {
  let words = ' ' + text + ' ';
  for (const target of targets) {
    words = words.replace(target.name.toLowerCase(), ' ');
  }
  return words
    .replace(/'s\b/g, ' ')
    .replace(/\blevel \d+\b|\b\d+\b/g, ' ')
    .replace(VERB, ' ')
    .replace(
      /\b(give|grant|teach|let|make|take|remove|delete|clear|strip|change|switch|set|get|i|want|need|me|my|away|from|into|to|all|every|everyone|everybody|players|of|with|have|full|max|level|and|his|her|their|for|ever|forever)\b/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
}

/** Do one change to the local player's powers. `change` is { a action, p power, l level }. */
export function applyAbilityChange(change) {
  const [power] = cleanPowers([{ ...change.p, from: 'given' }]);
  const pureKey = power && { ...power };
  if (change.a === 'take') {
    const gone = removePowers((owned) => !pureKey || owned === findPower(pureKey));
    say(gone ? 'A headmaster took your power away.' : 'You had no such power.');
  } else if (change.a === 'every') {
    [...Object.keys(BOOSTS), ...RESERVED_POWERS, ...SCHOOL_POWERS].forEach((key) =>
      grantPower({ key }, 'given', change.l || 1),
    );
    say('You have every power now. B switches between them.');
  } else if (power && change.a === 'give') {
    const owned = grantPower(barePower(power), 'given', change.l || 1);
    const info = powerInfo(owned);
    const keys = info.moves.length ? 'Use Z, X and C.' : 'It is always on.';
    const huge = owned.level >= MAX_LEVEL ? hugeNews(info.moves) : '';
    say(`You have the power of ${info.n}. ${keys} ${huge}`.trim());
  } else if (power && change.a === 'change') {
    changePower(barePower(power));
    say(`Your power is ${powerInfo(power).n} now.`);
  } else if (change.a === 'level') {
    const owned = power ? findPower(power) : P.powers[P.active];
    if (owned) {
      setPowerLevel(owned, change.l);
      say(`${powerInfo(owned).n} is level ${owned.level} now.`);
    }
  }
}

const barePower = ({ key, n, c, m }) => (key === 'own' ? { key, n, c, m } : { key });

/**
 * What the sentence asks for: { a action, p power, l level }, plus look: the words, when they have to be
 * looked up first. Taking away and setting a level only need the name of a typed power.
 */
function readChange(text, targets) {
  const words = powerWords(text, targets);
  const found = readPower(words);
  const power = found?.power || (found && { key: 'own', n: titleCase(found.unknown) });
  const look = found?.unknown || found?.rough ? words : '';
  const wantedLevel = text.match(/\blevel (\d+)\b/);
  const level = /\b(max|full)\b/.test(text) ? MAX_LEVEL : wantedLevel ? +wantedLevel[1] : 0;
  if (/^(take|remove|delete|clear|strip)\b/.test(text)) {
    return { a: 'take', p: power };
  }
  if (/^(change|switch)\b/.test(text)) {
    return power && { a: 'change', p: power, look };
  }
  if (/^(set|max)\b/.test(text) && level) {
    return { a: 'level', p: power, l: level };
  }
  if (/\b(all|every)\b/.test(text) && !power) {
    return { a: 'every', l: level };
  }
  return power && { a: 'give', p: power, l: level, look };
}

/** Remember who may use Gloomroot in this world, and clean up after somebody who lost it. */
function rememberGloomroot(change, target) {
  const uid = target.id === NET.me ? playerId() : target.uid;
  const concerned = change.p?.key === 'gloomroot';
  const without = (G.world.gloom || []).filter((id) => id !== uid);
  if (change.a === 'every' || (concerned && ['give', 'change'].includes(change.a))) {
    G.world.gloom = uid ? [...without, uid] : without;
  } else if (change.a === 'take' && (concerned || !change.p)) {
    G.world.gloom = without;
    if (uid) {
      clearMoss(uid);
      dismissGuardians(uid);
    }
  }
}

/** Returns the message to show, or null when the sentence names no power. */
export function runAbilityCommand(text, speaker) {
  if (speaker.role !== 'headmaster') {
    return 'Only a headmaster can give or take powers. Everyone can earn them at the PowerSchool, from fruit and in other dimensions.';
  }
  const targets = findTargets(text, speaker);
  const change = readChange(text, targets);
  if (!change) {
    return 'Say which power, like: give me fire powers';
  }
  const { look, ...known } = change;
  if (!look) {
    return carryOut(known, targets);
  }
  lookUpPower(look).then(({ power, message }) => {
    const answer = power ? carryOut({ ...known, p: power }, targets) : message;
    if (answer) {
      tellPlayer(speaker.id, answer);
    }
  });
  return `Looking up \u201c${look}\u201d\u2026`;
}

/** Do the change for everybody it is meant for. Returns the message to show. */
function carryOut(change, targets) {
  for (const target of targets) {
    rememberGloomroot(change, target);
    if (target.id === NET.me) {
      applyAbilityChange(change);
    } else {
      netSend({ k: 'pw', to: target.id, ...change });
    }
  }
  const others = targets.filter((target) => target.id !== NET.me);
  return others.length ? `Done for ${others.map((target) => target.name || 'them').join(', ')}.` : '';
}
