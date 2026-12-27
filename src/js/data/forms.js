/*
 * What Mimic can turn you into, and what each shape can do.
 *
 * What: a "form" describes one shape: a creature, a block, a weapon, a suit or another player.
 * How: a form is written as a short text (its key), which is also what friends receive:
 *     m:fox     a creature        b:14   a block        w:sword  a weapon        a:comet  a suit
 *     p:comet:Sam   a player called Sam wearing the comet suit (p::Sam without a suit)
 *   readForm(key) checks such a text and returns { key, kind, id, n name, suit }, or null.
 *   formAbilities(form) works out what you can do in that shape:
 *     { hp, half, height, eye body size, speed, jump multipliers, fly, climb, fire (lava is harmless),
 *       hides (unseen by creatures while standing still), touch { fx, dmg } for creatures that touch you,
 *       weapon { dmg, r, cd, fx, shot, col } used by the hit button, digs (a shooter that can still dig),
 *       bare (no hand is drawn) }.
 *   Most of it is worked out from the catalogues, so new creatures, blocks and weapons can be copied
 *   without adding anything here. CREATURE_EXTRAS lists only what a catalogue row cannot say.
 * Exports: readForm, formAbilities, playerFormKey.
 * Careful: keys arrive from other browsers, so readForm() must accept only what exists here. A weapon this
 *   browser does not know (a friend invented it) is shown as a sword. A player's rank is never part of a form.
 */
import { clamp } from '../core/utils.js';
import { BLOCKS, LAVA } from './blocks.js';
import { WEAPONS, isFree } from './weapons.js';
import { SUITS } from './suits.js';
import { CREATURES } from './creatures.js';

const CREATURE_EXTRAS = {
  rabbit: { jump: 1.6 },
  frog: { jump: 1.7 },
  goat: { jump: 1.4 },
  deer: { jump: 1.3 },
  owl: { fly: true },
  dragon: { fire: true, shot: 'fire' },
  cinderpup: { fire: true, shot: 'fire' },
  frostimp: { shot: 'freeze' },
  tickler: { hit: 'tickle' },
};

/** Block effects that a block-shaped player passes on to creatures that touch them. */
const TOUCH_EFFECTS = ['launch', 'bounce', 'fan', 'spin', 'freeze', 'dance', 'tickle', 'shrink'];
const HARD_PATTERNS = /brick|stone|granite|marble|metal|plate|gold|crystal|ore|cobble|tile/i;

const cleanName = (name) =>
  String(name)
    .replace(/[\u0000-\u001f:]/g, ' ')
    .trim()
    .slice(0, 16) || 'Someone';

export const playerFormKey = (name, suitKey) => `p:${suitKey || ''}:${cleanName(name)}`;

export function readForm(key) {
  if (typeof key !== 'string' || key.length > 60 || key[1] !== ':') {
    return null;
  }
  const kind = key[0];
  const id = key.slice(2);
  const has = (catalogue) => Object.hasOwn(catalogue, id);
  if (kind === 'm' && has(CREATURES)) {
    return { key, kind, id, n: CREATURES[id].n };
  }
  if (kind === 'b' && /^\d+$/.test(id) && BLOCKS[+id]) {
    return { key, kind, id: +id, n: BLOCKS[+id].n };
  }
  if (kind === 'w') {
    const known = has(WEAPONS) && isFree(id) ? id : 'sword';
    return { key, kind, id: known, n: WEAPONS[known].n };
  }
  if (kind === 'a' && has(SUITS)) {
    return { key, kind, id, n: SUITS[id].n, suit: id };
  }
  if (kind === 'p') {
    const [suitKey, ...name] = id.split(':');
    const suit = Object.hasOwn(SUITS, suitKey) ? suitKey : null;
    return { key, kind, id: '', n: cleanName(name.join(' ')), suit };
  }
  return null;
}

const PERSON = { hp: 20, half: 0.3, height: 1.7, eye: 1.6, speed: 1, jump: 1 };

function creatureAbilities(key) {
  const type = CREATURES[key];
  const extra = CREATURE_EXTRAS[key] || {};
  const upright = ['biped', 'tickler', 'cairn', 'hand'].includes(type.look);
  // Never wider or taller than a doorway needs, except for the really big ones.
  const height = clamp((upright ? 1.6 : 0.95) * type.s, 0.45, 2.6);
  const shoots = extra.shot || type.hos === 2;
  return {
    hp: type.hp,
    half: clamp(0.32 * type.s, 0.18, 0.45),
    height,
    eye: height * 0.9,
    speed: clamp(0.55 + type.sp * 0.25, 0.65, 1.5),
    jump: extra.jump || (type.look === 'blob' ? 1.3 : 1),
    fly: type.look === 'fly' || type.look === 'float' || !!extra.fly,
    climb: type.look === 'bug',
    fire: !!extra.fire,
    digs: !!shoots,
    bare: true,
    weapon: {
      // Bigger, tougher creatures hit harder: a Cluckle about 3, a Mumbler 4, a Boulderback 9.
      dmg: Math.round(clamp(2 + type.hp / 8, 2, 16)),
      r: shoots ? 26 : 3.5 + type.s * 0.7,
      cd: shoots ? 0.6 : 0.35,
      fx: extra.shot || extra.hit,
      shot: !!shoots,
      col: extra.shot === 'fire' ? '#ff6a1f' : type.c2,
    },
  };
}

function blockAbilities(id) {
  const block = BLOCKS[id];
  const effects = block.fx || [];
  const hard = HARD_PATTERNS.test(block.pat || '') || HARD_PATTERNS.test(block.n);
  const touch = effects.find((effect) => TOUCH_EFFECTS.includes(effect));
  const burns = effects.includes('hurt');
  const explodes = effects.includes('boom');
  const springy = effects.includes('launch') || effects.includes('bounce');
  return {
    hp: hard ? 40 : 20,
    half: 0.3,
    height: 0.95,
    eye: 0.8,
    speed: effects.includes('speed') ? 1.9 : 1,
    jump: springy ? 1.6 : 1,
    fire: id === LAVA,
    hides: true,
    bare: true,
    touch: touch || burns ? { fx: touch, dmg: burns ? 2 : 0 } : null,
    digs: explodes,
    weapon: explodes
      ? { dmg: 8, r: 20, cd: 1, fx: 'boom', shot: true, col: block.c }
      : { dmg: hard ? 6 : 3, r: 3.5, cd: 0.4 },
  };
}

export function formAbilities(form) {
  if (form.kind === 'm') {
    return { ...PERSON, ...creatureAbilities(form.id) };
  }
  if (form.kind === 'b') {
    return { ...PERSON, ...blockAbilities(form.id) };
  }
  if (form.kind === 'w') {
    const weapon = WEAPONS[form.id];
    return { ...PERSON, height: 0.95, eye: 0.8, hides: true, bare: true, weapon, digs: !!weapon.shot };
  }
  return { ...PERSON };
}
