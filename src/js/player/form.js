/*
 * The Mimic power: turning into things.
 *
 * What: Z copies what you look at, X opens a box to type what you want to be, C changes you back. The
 *   same words work as a command ("turn me into a dragon", "change back").
 * How: become(key) reads the shape (data/forms.js), makes P.form from it and moves the camera behind you so
 *   that you can see yourself. The rest of the game asks P.form or player/body.js: movement for speed,
 *   size, flying and climbing, tools.js for hitting, status.js for health. When the shape's health runs out
 *   you are yourself again, with your own health untouched, and have to wait before the next change.
 *   Copying a player also lends you their powers (from: 'mimic' in P.powers) until you change back. Only one
 *   player can have each power, so that works for the headmaster, and for others when they copy the headmaster.
 *   Friends see the shape through presence field f, and learn each other's powers from field w.
 * Exports: canMimic, copyLooked, become, changeBack, breakForm, stepForm, findForm, runFormCommand,
 *   becomeNamed, lendablePowers.
 * Careful: a copied player's rank is never copied, and neither are the powers that only a headmaster may
 *   give (RESERVED_POWERS). Shapes are not saved: loading a world always starts as yourself.
 */
import { G, P, S } from '../core/state.js';
import { tone } from '../core/audio.js';
import { BLOCKS } from '../data/blocks.js';
import { WEAPONS, isFree } from '../data/weapons.js';
import { SUITS, isFreeSuit } from '../data/suits.js';
import { CREATURES } from '../data/creatures.js';
import { isReserved } from '../data/powers.js';
import { readForm, formAbilities, playerFormKey } from '../data/forms.js';
import { otherPlayers } from '../net/link.js';
import { collides } from '../entities/physics.js';
import { touchesMe } from '../entities/bumping.js';
import { burst } from '../entities/particles.js';
import { hitCreature, targets } from '../entities/creatures.js';
import { findCreatureKey, findItem, hasWord } from '../commands/parse.js';
import { say } from '../ui/log.js';
import { drawHud } from '../ui/hud.js';
import { drawPowerHud } from '../ui/power-hud.js';
import { CANCELED, isCanceled } from '../world/domain-rule.js';
import { cleanPowers, findPower, gainXp, hasPower, returnPowers } from './abilities.js';
import { takenBy } from './claims.js';
import { isBound } from './living-suit.js';
import { bodyHalf, bodyHeight } from './body.js';
import { aimCreature, aimPlayer, raycastBlock } from './tools.js';
import { unstickPlayer } from './status.js';

const COLORS = ['#c08ae0', '#f2d5ff', '#ffffff'];
const REACH = 24;
/** Seconds until a block shape may touch creatures again. */
let touchTimer = 0;
/** Seconds to wait after a shape was knocked out of you. */
const RECOVER_SECONDS = 8;

const NEEDS_MIMIC = 'You need the Mimic power for that. A headmaster can say: give me mimic powers';

const mimicPower = () => findPower({ key: 'mimic' });

export const canMimic = () =>
  !!mimicPower() && !P.turned && !isCanceled() && G.mode !== 'spectator' && G.role !== 'visitor';

/** The powers of mine that somebody who copies me may use, as sent in presence. */
export const lendablePowers = () =>
  P.powers
    .filter((owned) => owned.from !== 'mimic' && !isReserved(owned.key))
    .slice(0, 16)
    .map(({ key, level, n, c, m }) => (key === 'own' ? { key, level, n, c, m } : { key, level }));

/** Add the copied player's powers for as long as the shape lasts. */
function borrowPowers(list) {
  for (const power of cleanPowers(list).slice(0, 16)) {
    if (!isReserved(power.key) && !findPower(power) && !takenBy(power)) {
      P.powers.push({ ...power, from: 'mimic' });
    }
  }
}

/** "a Drakelet", "an Ember suit", but just "Gold" for a block and "Sam" for a player. */
function named(form) {
  if (form.kind === 'b' || form.kind === 'p' || /^the /i.test(form.n)) {
    return form.n;
  }
  return (/^[aeiou]/i.test(form.n) ? 'an ' : 'a ') + form.n;
}

function describe(form) {
  const notes = [];
  if (form.fly) {
    notes.push('Press F to fly.');
  }
  if (form.climb) {
    notes.push('Walk into a wall to climb it.');
  }
  if (form.jump > 1) {
    notes.push('You jump higher.');
  }
  if (form.hides) {
    notes.push('Stand still and creatures won\u2019t notice you.');
  }
  if (['b', 'w', 'a'].includes(form.kind)) {
    notes.push('Press M to make more of yourself.');
  }
  if (form.kind === 'a') {
    notes.push('Right-click a friend to get onto them.');
  }
  if (form.weapon?.shot) {
    notes.push('Left click shoots.');
  }
  if (form.kind === 'p' && P.powers.some((owned) => owned.from === 'mimic')) {
    notes.push('Press B for their powers.');
  }
  return [`You turned into ${named(form)}.`, ...notes, 'Say \u201cchange back\u201d to be yourself.'].join(
    ' ',
  );
}

const fits = (half, height) => !collides(P.p, half, height);

/** Change shape. powers: what a copied player can do. Returns the message to show. */
export function become(key, powers) {
  const form = readForm(key);
  if (!form) {
    return 'You can\u2019t turn into that.';
  }
  if (!canMimic()) {
    return isCanceled()
      ? CANCELED
      : hasPower('mimic')
        ? 'You can\u2019t change shape right now.'
        : NEEDS_MIMIC;
  }
  if (P.fx.tired > 0) {
    return `You need ${Math.ceil(P.fx.tired)} more seconds before you can change again.`;
  }
  if (isBound()) {
    return 'Something has hold of you, so you can\u2019t change shape.';
  }
  const abilities = formAbilities(form);
  if (!fits(abilities.half, abilities.height)) {
    return `There isn\u2019t enough room here to be ${named(form)}.`;
  }
  const view = P.form ? P.form.view : S.third;
  returnPowers();
  const strength = 0.9 + mimicPower().level * 0.1;
  const weapon = abilities.weapon && { ...abilities.weapon, dmg: abilities.weapon.dmg * strength };
  P.form = { ...form, ...abilities, weapon, max: abilities.hp, view };
  P.still = 0;
  touchTimer = 0;
  if (form.kind === 'p') {
    borrowPowers(powers);
  }
  S.third = true;
  S.handKey = '';
  burst(P.p, COLORS, 50, 5);
  tone(320, 0.35, 'sine', 900);
  drawHud();
  drawPowerHud();
  return describe(P.form);
}

/** Be yourself again without asking whether there is room. */
function dropForm() {
  S.third = P.form.view;
  P.form = null;
  P.still = 0;
  S.handKey = '';
  returnPowers();
  if (G.mode !== 'spectator') {
    unstickPlayer();
  }
  burst(P.p, COLORS, 40, 5);
  tone(700, 0.3, 'sine', 260);
  drawHud();
  drawPowerHud();
}

/** Returns the message to show. */
export function changeBack() {
  const { form } = P;
  if (!form) {
    return 'You are already yourself.';
  }
  P.form = null;
  const room = G.mode === 'spectator' || fits(bodyHalf(), bodyHeight());
  P.form = form;
  if (!room) {
    return 'There isn\u2019t enough room here to change back. Move somewhere bigger first.';
  }
  dropForm();
  return 'You are yourself again.';
}

/** The shape ran out of health. */
export function breakForm(cause) {
  const { n } = P.form;
  dropForm();
  P.fx.tired = RECOVER_SECONDS;
  P.fx.safe = 1.5;
  say(`The ${n} shape was knocked out of you by ${cause}. You are yourself again.`);
}

/** Z: the nearest creature, player or block under the crosshair. */
export function copyLooked(owned) {
  const reach = REACH + owned.level * 2 + (S.third ? 4 : 0);
  const block = raycastBlock(reach, true);
  const wall = block ? block.t + 0.3 : reach;
  const creature = aimCreature(wall);
  const player = aimPlayer(creature ? creature.t : wall);
  let message;
  if (player) {
    const { m: friend } = player;
    // A friend who changed shape is copied as what they look like.
    const looksLike = friend.look || playerFormKey(friend.name, friend.a);
    message = become(looksLike, looksLike[0] === 'p' ? friend.powers : []);
  } else if (creature) {
    // A teacher in a battle is copied like a player.
    message = become(creature.m.foe ? playerFormKey(creature.m.t.n, null) : 'm:' + creature.m.k);
  } else if (block) {
    message = become('b:' + block.b);
  } else {
    message = 'Look at a creature, block or player to copy it, or press X to type what to be.';
  }
  say(message);
  return !!P.form;
}

// ---- typed words ----

/** The form key that some words name, with a player's powers: { key, powers }, or null. */
export function findForm(words) {
  const text = words
    .toLowerCase()
    .replace(/[\u2019]/g, "'")
    .replace(/^(?:an?|the|my|some)\s+/, '')
    .replace(/[.!?]+$/, '')
    .trim();
  if (!text) {
    return null;
  }
  const friend = otherPlayers().find((other) => other.name.toLowerCase() === text);
  if (friend) {
    return { key: playerFormKey(friend.name, friend.a), powers: friend.powers };
  }
  // The longest name in the sentence wins, so "ice staff" is not an ice block.
  let best = null;
  const offer = (key, name) => {
    if (name && hasWord(text, name.toLowerCase()) && name.length > (best?.length || 0)) {
      best = { key, length: name.length };
    }
  };
  const creature = findCreatureKey(text);
  if (creature) {
    best = { key: 'm:' + creature, length: text.match(CREATURES[creature].re)[1].length };
  }
  Object.entries(CREATURES).forEach(([key, type]) => offer('m:' + key, type.n));
  Object.keys(WEAPONS)
    .filter(isFree)
    .forEach((key) => offer('w:' + key, WEAPONS[key].n));
  Object.keys(SUITS)
    .filter(isFreeSuit)
    .forEach((key) => offer('a:' + key, SUITS[key].n));
  for (const id of Object.keys(BLOCKS)) {
    if (BLOCKS[id] && !BLOCKS[id].hide) {
      offer('b:' + id, BLOCKS[id].n);
    }
  }
  if (best) {
    return { key: best.key };
  }
  // Everyday words such as "wood" or "red block". Longer sentences would only match by accident.
  const item = text.split(' ').length <= 2 && findItem(text);
  return item && readForm(item) ? { key: item } : null;
}

const CHANGE_BACK =
  /^(?:(?:change|turn|transform|morph|switch)(?: me)? back(?: (?:in)?to (?:me|myself|normal|a person|human))?|(?:be|become) (?:me|myself|normal|human)(?: again)?|turn (?:in)?to (?:me|myself)|stop mimick?ing)$/;
const CHANGE_INTO =
  /^(?:(?:turn|change|transform|morph|make|shape ?shift)(?: me| myself)? ?in ?to|become|mimic|transform to|morph to|disguise(?: me| myself)? as) (.+)$/;

/** "turn me into a fox", "change back". Returns the message to show, or null for any other sentence. */
export function runFormCommand(text) {
  if (CHANGE_BACK.test(text)) {
    return P.form || hasPower('mimic') ? changeBack() : null;
  }
  const words = text.match(CHANGE_INTO)?.[1];
  return words ? becomeNamed(words) : null;
}

/** What the box on X sends, too. */
export function becomeNamed(words) {
  if (!hasPower('mimic')) {
    return NEEDS_MIMIC;
  }
  if (/^(me|myself|my ?self|normal|human)$/i.test(words.trim())) {
    return changeBack();
  }
  const found = findForm(words);
  if (!found) {
    return `There is no \u201c${words.trim().slice(0, 40)}\u201d in this world. Try a creature, block, weapon, suit or a friend\u2019s name.`;
  }
  const message = become(found.key, found.powers);
  if (P.form?.key === found.key) {
    gainXp(mimicPower(), 1);
  }
  return message;
}

// ---- every frame ----

export function stepForm(dt) {
  const { form } = P;
  if (!form) {
    return;
  }
  if (!canMimic()) {
    dropForm();
    say('You are yourself again.');
    return;
  }
  const moving = Math.hypot(P.v.x, P.v.z) > 0.15 || Math.abs(P.v.y) > 1.5;
  P.still = moving ? 0 : P.still + dt;
  touchTimer -= dt;
  if (!form.touch || touchTimer > 0) {
    return;
  }
  for (const creature of [...targets()]) {
    if (touchesMe(creature)) {
      touchTimer = 1;
      const away = creature.p.clone().sub(P.p).setY(0).normalize();
      hitCreature(creature, form.touch.dmg, form.touch.fx, away, 'form');
    }
  }
}
