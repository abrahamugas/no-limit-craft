/*
 * Headmaster commands for powers.
 *
 * What: "give me fire powers", "give sam the power of bubbles", "make me fly forever", "take away sam's
 *   powers", "remove everyone's powers", "change sam's fire power to water", "set my fire power to level 5".
 * How: isAbilityCommand() recognises the sentence. runAbilityCommand() works out who is meant (me, a
 *   friend's name or everyone) and what should happen, then calls applyAbilityChange() for the local
 *   player or sends friends a "pw" message that makes their game call it.
 *   Gloomroot, Mimic, Singularity and Alchemy are for headmasters, and this is the only way for somebody else to get them. For
 *   Gloomroot the host keeps the
 *   player ids it was given to in G.world.gloom, because it carries out their moss and guardians. Taking
 *   it away also clears that player's moss and guardians.
 *   Words the game doesn't know are looked up first (player/word-lookup.js), so the answer comes a moment later.
 *   Only one friend can have each power (player/claims.js). The host writes that down before it tells them.
 *   A friend can have two powers, so giving a third one is refused. "change" switches one power for another:
 *   `from` is the first name of the old one, which only has to be said when there are several.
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
  POWER_LIMIT,
  hasPlaceFor,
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
  mainPowers,
  removeWhole,
  setPowerLevel,
  hugeNews,
} from '../player/abilities.js';
import {
  awayOwners,
  claimFor,
  countedNames,
  holderFor,
  lastingNames,
  powerNames,
  revokeFrom,
  sendClaims,
  takenBy,
  takenMessage,
} from '../player/claims.js';
import { lookUpPower } from '../player/word-lookup.js';
import { clearMoss } from '../world/moss.js';
import { dismissGuardians, tellPlayer } from '../entities/guardians.js';
import { say } from '../ui/log.js';

const ALL_POWERS = [...Object.keys(BOOSTS), ...RESERVED_POWERS, ...SCHOOL_POWERS];
const TOPIC = /\b(powers?|abilit(y|ies)|energy eye|singularity|alchemy)\b/;
const VERB =
  /^(give|grant|teach|let|make|take|remove|delete|clear|strip|change|switch|swap|replace|set|get|i want|i need|max)\b/;
const NOT_THIS = /\b(block|weapon|school|suit|fruit|class|classe|teacher|professor)s?\b/;

export const isAbilityCommand = (text) => TOPIC.test(text) && VERB.test(text) && !NOT_THIS.test(text);

/** Who the sentence is about: a list of { id, uid, name }, with away: true for somebody who left. */
function findTargets(text, speaker) {
  if (/\b(everyone|everybody|all players|all the players)\b/.test(text)) {
    return [{ id: NET.me, name: 'You' }, ...otherPlayers()];
  }
  const named = [...otherPlayers(), ...awayOwners()].find((player) => {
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
      /\b(give|grant|teach|let|make|take|remove|delete|clear|strip|change|switch|swap|replace|set|get|i|want|need|me|my|away|from|into|to|for|with|all|every|everyone|everybody|players|of|with|have|full|max|level|and|his|her|their|for|ever|forever)\b/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
}

/** Do one change to the local player's powers. `change` is { a action, p power, l level, from old power }. */
export function applyAbilityChange(change) {
  const [power] = cleanPowers([{ ...change.p, from: 'given' }]);
  const pureKey = power && { ...power };
  if (change.a === 'take') {
    const owned = pureKey && findPower(pureKey);
    const gone = !pureKey ? removePowers() : owned ? removeWhole(owned) : 0;
    say(gone ? 'A headmaster took your power away.' : 'You had no such power.');
  } else if (change.a === 'every') {
    ALL_POWERS.forEach((key) => grantPower({ key }, 'given', change.l || 1));
    say('You have every power now. B switches between them.');
  } else if (power && ['give', 'change'].includes(change.a) && !findPower(power) && takenBy(power)) {
    say(takenMessage(power, takenBy(power)));
  } else if (power && change.a === 'give') {
    const owned = grantPower(barePower(power), 'given', change.l || 1);
    const info = powerInfo(owned);
    const keys = info.moves.length ? 'Use Z, X and C.' : 'It is always on.';
    const huge = owned.level >= MAX_LEVEL ? hugeNews(info.moves) : '';
    say(`You have the power of ${info.n}. ${keys} ${huge}`.trim());
  } else if (power && change.a === 'change') {
    const old = change.from && P.powers.find((owned) => powerNames(owned)[0] === change.from);
    changePower(barePower(power), old);
    say(
      old
        ? `Your ${powerInfo(old).n} power is ${powerInfo(power).n} now.`
        : `You have the power of ${powerInfo(power).n} now.`,
    );
  } else if (change.a === 'level') {
    const owned = power ? findPower(power) : P.powers[P.active];
    if (owned) {
      setPowerLevel(owned, change.l);
      say(`${powerInfo(owned).n} is level ${owned.level} now.`);
    }
  }
}

const barePower = ({ key, n, c, m }) => (key === 'own' ? { key, n, c, m } : { key });

/** "change sam's fire power to ice": also has `old`, what the old power was called, or an empty text. */
function readSwitch(text, targets) {
  const [, before, after] =
    text.match(/^(.*?)\b(?:to|into)\b(.*)$/) || text.match(/^(.*?)\b(?:for|with)\b(.*)$/) || [];
  const words = after && powerWords(after, targets);
  const found = words && readPower(words);
  if (!found) {
    return null;
  }
  return {
    a: 'change',
    p: found.power || { key: 'own', n: titleCase(found.unknown) },
    look: found.unknown || found.rough ? words : '',
    old: powerWords(before, targets)
      .replace(/\b(powers?|abilit(y|ies))\b/g, '')
      .trim(),
  };
}

/**
 * What the sentence asks for: { a action, p power, l level }, plus look: the words, when they have to be
 * looked up first. Taking away and setting a level only need the name of a typed power.
 */
function readChange(text, targets) {
  if (/^(change|switch|swap|replace)\b/.test(text)) {
    return readSwitch(text, targets);
  }
  const words = powerWords(text, targets);
  const found = readPower(words);
  const power = found?.power || (found && { key: 'own', n: titleCase(found.unknown) });
  const look = found?.unknown || found?.rough ? words : '';
  const wantedLevel = text.match(/\blevel (\d+)\b/);
  const level = /\b(max|full)\b/.test(text) ? MAX_LEVEL : wantedLevel ? +wantedLevel[1] : 0;
  if (/^(take|remove|delete|clear|strip)\b/.test(text)) {
    return { a: 'take', p: power };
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
  } else if (change.from === 'gloomroot' || (change.a === 'take' && (concerned || !change.p))) {
    G.world.gloom = without;
    if (uid) {
      clearMoss(uid);
      dismissGuardians(uid, true);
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
    return /^(change|switch|swap|replace)\b/.test(text)
      ? 'Say which power and what it becomes, like: change sam\u2019s fire power to ice'
      : 'Say which power, like: give me fire powers';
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

/** A power's name from its first name in the claims: "Fire", or "Bubble" for a typed one. */
const nameOf = (first) =>
  first.startsWith('own:') ? titleCase(first.slice(4)) : powerInfo({ key: first }).n;
const listNames = (firsts) => firsts.map(nameOf).join(' and ');

/**
 * Check one change for one player. Returns { change } with everything filled in, or { no } with the reason.
 * The headmaster has no limit and can have what friends have.
 */
function planFor(change, target) {
  const me = target.id === NET.me;
  if (!me && !target.uid) {
    return { no: `${target.name || 'That player'} is still coming in. Try again in a moment.` };
  }
  const { old, ...plan } = change;
  if (plan.a === 'take' || plan.a === 'level') {
    return { change: plan };
  }
  const who = me ? 'You' : target.name || 'They';
  const have = me ? 'have' : 'has';
  if (plan.a === 'every') {
    return me
      ? { change: plan }
      : { no: `${who} can only have ${POWER_LIMIT} powers, so give them one at a time.` };
  }
  const names = powerNames(plan.p);
  const lasting = me ? mainPowers().map((owned) => powerNames(owned)[0]) : lastingNames(target.uid);
  const counted = me ? lasting : countedNames(target.uid);
  const holder = me ? null : holderFor(target.uid, names);
  if (holder) {
    return {
      no: `${who} can\u2019t have ${powerInfo(plan.p).n}, because ${holder.n || 'somebody else'} has it and only one player can have each power.`,
    };
  }
  if (plan.a === 'give') {
    if (me || lasting.includes(names[0]) || hasPlaceFor(lasting, plan.p.key)) {
      return { change: plan };
    }
    const whose = `${target.name.toLowerCase()}\u2019s`;
    return {
      no: `${who} already has ${listNames(counted)}, and only you can have more than ${POWER_LIMIT}. Switch one with: change ${whose} ${nameOf(counted[0]).toLowerCase()} power to ${powerInfo(plan.p).n.toLowerCase()}`,
    };
  }
  if (lasting.includes(names[0])) {
    return { no: `${who} already ${have} ${powerInfo(plan.p).n}.` };
  }
  if (old) {
    const found = readPower(old);
    const first = powerNames(found?.power || { key: 'own', n: old })[0];
    if (!counted.includes(first)) {
      const instead = counted.length ? ` ${who} ${have} ${listNames(counted)}.` : '';
      return { no: `${who} ${me ? 'don\u2019t' : 'doesn\u2019t'} have ${titleCase(old)}.${instead}` };
    }
    return { change: { ...plan, from: first } };
  }
  if (counted.length > 1) {
    return {
      no: `${who} ${have} ${listNames(counted)}. Say which one to switch, like: change ${me ? 'my' : `${target.name.toLowerCase()}\u2019s`} ${nameOf(counted[0]).toLowerCase()} power to ${powerInfo(plan.p).n.toLowerCase()}`,
    };
  }
  return { change: { ...plan, from: counted[0] || '' } };
}

/** Write down what a friend has now. */
function claimForTarget({ a, p, from }, { uid, name }) {
  if (a === 'take') {
    revokeFrom(uid, p);
  }
  if (from) {
    revokeFrom(uid, from.startsWith('own:') ? { key: 'own', n: from.slice(4) } : { key: from });
  }
  if (a === 'give' || a === 'change') {
    claimFor(uid, name, powerNames(p), { w: 1 });
  }
}

/** Do the change for everybody it is meant for. Returns the message to show. */
function carryOut(change, targets) {
  const away = targets.find((target) => target.away);
  if (away && change.a !== 'take') {
    return `${away.name} isn\u2019t here now. You can only take powers from somebody who is away.`;
  }
  const refused = [];
  const done = [];
  for (const target of targets) {
    const { change: plan, no } = planFor(change, target);
    if (no) {
      refused.push(no);
      continue;
    }
    if (target.id !== NET.me) {
      claimForTarget(plan, target);
    }
    done.push([target, plan]);
  }
  // Friends check this list themselves, so it has to arrive first.
  sendClaims();
  for (const [target, plan] of done) {
    rememberGloomroot(plan, target);
    if (target.id === NET.me) {
      applyAbilityChange(plan);
    } else if (!target.away) {
      netSend({ k: 'pw', to: target.id, ...plan });
    }
  }
  const others = done.map(([target]) => target).filter((target) => target.id !== NET.me);
  const names = others.map((target) => target.name || 'them').join(', ');
  return [others.length ? `Done for ${names}.` : '', ...refused].filter(Boolean).join(' ');
}
