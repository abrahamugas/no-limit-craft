/*
 * The powers a player owns.
 *
 * What: getting, losing and levelling powers, the limit of two, choosing at the PowerSchool, and which one is active.
 * How: P.powers is a list of records:
 *     { key, level 1 to 10, xp, from, [n, c, m for typed powers], [left], [ok] }
 *     from   'school', 'shrine', 'given' (by a headmaster), 'fruit' or 'mimic' (lent by a copied player
 *            until you change back, and never saved)
 *     left   for fruit powers: seconds until it wears off
 *     ok     for Gloomroot and Mimic: a headmaster took it or gave it. Only a headmaster can have these or
 *            share them by command, so grantPower() returns null for everybody else.
 *   P.active is the position of the power that Z, X and C use. P.played counts seconds of play.
 *   grantPower() and removePowers() are the only ways the list changes, besides what Mimic borrows.
 *   Everybody but the headmaster has at most POWER_LIMIT powers, for good. mainPowers() are those that
 *   count: energy counts with its shadow and eye as one, fruit and borrowed powers don't count. Friends
 *   from before the limit choose what to keep (ui/keep-powers.js).
 *   Every move of every power has a waiting time of its own, so using one power never locks another:
 *   startWait() begins it and moveWait() says how many seconds are left. They are timers in P.fx, named like
 *   "move3:fire", which player/movement.js counts down also while another power is active.
 * Exports: FRUIT_SECONDS, findPower, hasPower, activePower, moveWait, startWait, cyclePower, grantPower,
 *   removePowers, setPowerLevel, gainXp, levelUp, isLasting, mainPowers, mayAddPower, hasTooMany,
 *   removeWhole, keepPowers, chooseSchoolPower, changePower, cleanPowers, hugeNews, mayHavePower, withEnergy,
 *   dropForbiddenPowers, returnPowers,
 *   stepAbilities.
 *   Only one player in a world can have each power (player/claims.js). grantPower() returns null for a power
 *   that somebody else has, and for a third one.
 * Careful: the list is saved with the world (or, in a friend's world, in this browser under that world's
 *   id), so cleanPowers() checks everything that is loaded. Only a headmaster may give, change or take
 *   powers by command; that check is in commands/ability-commands.js.
 */
import { clamp } from '../core/utils.js';
import { G, P } from '../core/state.js';
import { tone } from '../core/audio.js';
import {
  POWERS,
  BOOSTS,
  MAX_LEVEL,
  FULL_POWER,
  POWER_LIMIT,
  WITH_ENERGY,
  hasPlaceFor,
  isReserved,
  movesForOldPower,
  powerInfo,
  xpForNextLevel,
} from '../data/powers.js';
import { cleanMoves } from '../data/move-kinds.js';
import { burst } from '../entities/particles.js';
import { say } from '../ui/log.js';
import { takenBy, takenMessage } from './claims.js';
import { drawPowerHud } from '../ui/power-hud.js';

export const FRUIT_SECONDS = 60;
const FRUIT_LEVEL = 3;

/** Powers without moves, which Z, X, C and H skip: only the energy eye. */
const isBoost = (owned) => !!BOOSTS[owned.key] && !BOOSTS[owned.key].moves.length;
const same = (a, b) => a.key === b.key && (a.key !== 'own' || a.n.toLowerCase() === b.n.toLowerCase());

export const findPower = (power) => P.powers.find((owned) => same(owned, power));
export const hasPower = (key) => P.powers.some((owned) => owned.key === key);

/** The power that Z, X and C use, or null. */
export function activePower() {
  const owned = P.powers[P.active];
  return owned && !isBoost(owned) ? owned : P.powers.find((other) => !isBoost(other)) || null;
}

/** The timer of one move, by power. A typed "fire" is not the built-in one. */
const waitName = (owned, slot) =>
  `move${slot}:${owned.key === 'own' ? 'own:' + owned.n.toLowerCase() : owned.key}`;

/** Seconds until this power can use the move on this key (0 to 3) again. */
export const moveWait = (owned, slot) => Math.max(0, P.fx[waitName(owned, slot)] || 0);

export function startWait(owned, slot, seconds) {
  P.fx[waitName(owned, slot)] = seconds;
}

function activate(owned) {
  P.active = Math.max(0, P.powers.indexOf(owned));
  drawPowerHud();
}

export function cyclePower() {
  const usable = P.powers.filter((owned) => !isBoost(owned));
  if (!usable.length) {
    say('You have no powers yet. Eat a power fruit, or choose one at the PowerSchool.');
    return;
  }
  const next = usable[(usable.indexOf(activePower()) + 1) % usable.length];
  activate(next);
  say(`${powerInfo(next).n} is ready. Level ${next.level}.`);
}

/** Reserved powers belong to headmasters. Others only get them when a headmaster gives them by command. */
export const mayHavePower = (key) => !isReserved(key) || G.role === 'headmaster';

/**
 * Add a power. A power you already have only gets better, never worse. byHeadmaster: a headmaster's command
 * asked for it. Returns null when this player may not have it, or when somebody else has it.
 */
export function grantPower(power, from, level = 1, byHeadmaster = from === 'given') {
  const reserved = isReserved(power.key);
  if (!byHeadmaster && !mayHavePower(power.key)) {
    return null;
  }
  const existing = findPower(power);
  if (!existing && takenBy(power)) {
    return null;
  }
  const newForGood = from !== 'fruit' && !(existing && isLasting(existing));
  if (newForGood && !byHeadmaster && !mayAddPower(power)) {
    return null;
  }
  if (existing?.from === 'mimic') {
    // Until now it was only lent by the player you copied.
    existing.from = from;
    existing.level = level;
    if (from === 'fruit') {
      existing.left = FRUIT_SECONDS;
    }
  }
  if (existing) {
    existing.level = Math.max(existing.level, level);
    if (existing.left) {
      if (from === 'fruit') {
        existing.left = FRUIT_SECONDS;
      } else {
        existing.from = from;
        delete existing.left;
      }
    }
    if (reserved) {
      existing.ok = 1;
    }
    activate(existing);
    return existing;
  }
  const owned = { ...power, level: isBoost(power) ? 1 : level, xp: 0, from };
  if (reserved) {
    owned.ok = 1;
  }
  if (from === 'fruit') {
    owned.left = FRUIT_SECONDS;
    owned.level = FRUIT_LEVEL;
  }
  P.powers.push(owned);
  if (!isBoost(owned)) {
    activate(owned);
  }
  burst(P.p, [powerInfo(owned).c, '#ffffff'], 40, 6);
  tone(300, 0.4, 'triangle', 1200);
  drawPowerHud();
  return owned;
}

/** Remove every power that passes the test (all of them without one). Returns how many went. */
export function removePowers(test = () => true) {
  const active = activePower();
  const before = P.powers.length;
  P.powers = P.powers.filter((owned) => !test(owned));
  P.active = Math.max(0, P.powers.indexOf(active));
  if (!hasPower('fly')) {
    P.fly = P.fly && (G.mode === 'creative' || G.mode === 'spectator' || P.canFly);
  }
  drawPowerHud();
  return before - P.powers.length;
}

/** Tell the player about the move that just opened. */
export const hugeNews = (moves) => (moves[3] ? `Press H for your huge move: ${moves[3].n}!` : '');

export function setPowerLevel(owned, level) {
  owned.level = clamp(Math.round(level), 1, MAX_LEVEL);
  owned.xp = 0;
  drawPowerHud();
}

export function levelUp(owned) {
  if (owned.level >= MAX_LEVEL) {
    return false;
  }
  setPowerLevel(owned, owned.level + 1);
  burst(P.p, [powerInfo(owned).c, '#ffffff'], 50, 7);
  tone(420, 0.5, 'triangle', 1400);
  const { n, moves } = powerInfo(owned);
  const huge = owned.level === MAX_LEVEL ? ` ${hugeNews(moves)}` : '';
  say(`${n} is now level ${owned.level}.${huge}`);
  return true;
}

/** Using a power and hitting creatures with it makes it stronger. */
export function gainXp(owned, points) {
  if (!P.powers.includes(owned) || owned.level >= MAX_LEVEL || owned.left || owned.from === 'mimic') {
    return;
  }
  owned.xp += points;
  if (owned.xp >= xpForNextLevel(owned.level)) {
    levelUp(owned);
  }
  drawPowerHud();
}

/** Is this power here to stay, unlike one from fruit or a copied player? */
export const isLasting = (owned) => !owned.left && owned.from !== 'mimic';

/** Does `other` belong to this energy? For the headmaster, who has no limit, only when they came together. */
const cameWith = (owned, other) =>
  owned.key === 'energy' &&
  isLasting(owned) &&
  isLasting(other) &&
  (G.role === 'headmaster'
    ? FULL_POWER.includes(other.key) && owned.from === 'school' && other.from === 'school'
    : WITH_ENERGY.includes(other.key));

/** The lasting powers that take up a place, without what belongs to energy. */
export function mainPowers() {
  const lasting = P.powers.filter(isLasting);
  return lasting.filter((other) => !lasting.some((owned) => owned !== other && cameWith(owned, other)));
}

/** Two powers each, except for the headmaster. */
export const mayAddPower = (power) =>
  G.role === 'headmaster' ||
  hasPlaceFor(
    P.powers.filter(isLasting).map(({ key }) => key),
    power.key,
  );

/** Friends who have more powers than they may, from before the limit. The creator only gets no new ones. */
export const hasTooMany = () => G.role !== 'headmaster' && !G.owner && mainPowers().length > POWER_LIMIT;

/** Remove a power and what belongs to it. */
export const removeWhole = (owned) => removePowers((other) => other === owned || cameWith(owned, other));

/** Keep only these of mainPowers(), with what belongs to them. Fruit powers stay until they wear off. */
export function keepPowers(kept) {
  removePowers(
    (other) => isLasting(other) && !kept.some((owned) => owned === other || cameWith(owned, other)),
  );
}

/** Add a power as the PowerSchool does. Returns its record, or null. */
function addSchoolPower(power, byHeadmaster) {
  // Energy is the special one: it comes at full power and brings shadow and the eye, and Gloomroot for a
  // headmaster.
  const bundle = FULL_POWER.filter(mayHavePower);
  const keys = power.key === 'energy' ? bundle.map((key) => ({ key })) : [power];
  const added = keys
    .map((entry) => grantPower(entry, 'school', power.key === 'energy' ? MAX_LEVEL : 1, byHeadmaster))
    .filter(Boolean);
  if (!added.length) {
    return null;
  }
  added.forEach((owned) => (owned.from = 'school'));
  activate(added[0]);
  return added[0];
}

/** What comes with energy, as words: ", with shadow and the energy eye". `test` says which ones do. */
export function withEnergy(test) {
  const names = FULL_POWER.filter((key) => key !== 'energy' && test(key)).map(
    (key) => ({ shadow: 'shadow', eye: 'the energy eye' })[key] || powerInfo({ key }).n,
  );
  const last = names.pop();
  return last ? `, with ${names.length ? names.join(', ') + ' and ' : ''}${last}` : '';
}

/** Sign the PowerSchool register: one more power, for good. Returns the message to show. */
export function chooseSchoolPower(power) {
  const existing = findPower(power);
  if (existing && isLasting(existing)) {
    return `You already have ${powerInfo(existing).n}.`;
  }
  if (!mayAddPower(power)) {
    return `You have ${POWER_LIMIT} powers, and they are permanent. Only the headmaster can switch them.`;
  }
  if (!mayHavePower(power.key)) {
    const { n } = powerInfo(power);
    return `Only a headmaster can have ${n}. A headmaster can share it with: give sam ${n.toLowerCase()} powers`;
  }
  const name = takenBy(power);
  if (name) {
    return takenMessage(power, name);
  }
  const owned = addSchoolPower(power);
  const { n } = powerInfo(owned);
  return power.key === 'energy'
    ? `Energy is yours at full power${withEnergy(hasPower)}.${hasPower('eye') ? ' Press I to find things.' : ''} ${hugeNews(powerInfo(owned).moves)}`
    : `${n} is yours. It starts at level 1. Use Z, X and C, and it grows as you use it. At level ${MAX_LEVEL}, H does something huge.`;
}

/** A headmaster switches somebody's power: `old` (a record, or nothing) goes and the new one comes. */
export function changePower(power, old) {
  if (old) {
    removeWhole(old);
  }
  return addSchoolPower(power, true);
}

/**
 * After loading: worlds from before Gloomroot was for headmasters may hold it from school, a shrine or fruit.
 * Returns true when it was taken out.
 */
export function dropForbiddenPowers() {
  const forbidden = (owned) => !mayHavePower(owned.key) && !owned.ok && owned.from !== 'given';
  return P.powers.some(forbidden) && removePowers(forbidden) > 0;
}

/** Give back what a copied player lent (player/form.js). */
export function returnPowers() {
  const lent = (owned) => owned.from === 'mimic';
  if (P.powers.some(lent)) {
    removePowers(lent);
  }
}

/** Before Mimic existed, typing its name made an ordinary shooting power. Those become the real one. */
function wasTypedMimic(owned) {
  return (
    owned.key === 'own' && owned.from === 'given' && POWERS.mimic.alias.test(String(owned.n).toLowerCase())
  );
}

/** Check a saved list. */
export function cleanPowers(list) {
  const valid = (Array.isArray(list) ? list : []).filter(
    (owned) =>
      owned &&
      owned.from !== 'mimic' &&
      (POWERS[owned.key] || BOOSTS[owned.key] || (owned.key === 'own' && owned.n)),
  );
  return valid.map((saved) => {
    const owned = wasTypedMimic(saved) ? { ...saved, key: 'mimic', ok: 1 } : saved;
    const clean = {
      key: owned.key,
      level: clamp(Math.round(+owned.level) || 1, 1, MAX_LEVEL),
      xp: Math.max(0, +owned.xp || 0),
      from: ['school', 'shrine', 'fruit'].includes(owned.from) ? owned.from : 'given',
    };
    if (owned.key === 'own') {
      clean.n = String(owned.n).slice(0, 20);
      const base = POWERS[owned.base] && !isReserved(owned.base) ? owned.base : 'energy';
      clean.c = /^#[0-9a-f]{6}$/i.test(owned.c) ? owned.c : POWERS[base].c;
      // Powers typed before every word had its own moves only know their base.
      clean.m = cleanMoves(owned.m) || movesForOldPower(clean.n, base);
    }
    if (owned.ok) {
      clean.ok = 1;
    }
    if (clean.from === 'fruit') {
      clean.left = clamp(+owned.left || 1, 1, FRUIT_SECONDS);
    }
    return clean;
  });
}

/** Per frame: count play time and let fruit powers wear off. */
export function stepAbilities(dt) {
  P.played += dt;
  for (const owned of P.powers) {
    if (owned.left) {
      owned.left -= dt;
      if (owned.left <= 0) {
        say(`${powerInfo(owned).n} from the fruit wore off.`);
        removePowers((other) => other === owned);
        return;
      }
    }
  }
}
