/*
 * One player per power.
 *
 * What: in each world no two operators, members or visitors can have the same power. The headmaster can
 *   have any power, also one that somebody else has.
 * How: the host keeps G.world.claims: { name of a power: { u player id, n nickname, o the power's first
 *   name, [t] only for a while (fruit or Mimic), [w] given by a command and not yet seen with them } }.
 *     powerNames() gives a power its names: the key, or for typed powers the word itself. Every power with
 *       moves is also known by those moves, so two words with the same four moves count as one power.
 *     A friend's game asks takenBy() before it adds a power, and sends the host its whole list ("mine")
 *       when that changes and every few seconds. checkPowers() writes down what is free, lets go of what
 *       is no longer in the list and answers "lose" for a power that somebody else has.
 *     The host sends everybody the claims ("own"), which friends keep in NET.claims.
 *   A power stays with a friend who leaves the world, but not a fruit or a power lent by Mimic. If a
 *   headmaster takes a power from somebody who is away, G.world.revoked remembers it until they are back.
 *   While the creator plays with a lower rank, their own powers count as taken too.
 * Exports: powerNames, takenBy, takenMessage, holderFor, ownsPower, ownsMoves, lastingNames, countedNames,
 *   claimFor, revokeFrom, checkPowers, dropLent,
 *   awayOwners, startClaims, stepClaims, sendClaims, readClaims, losePower.
 * Careful: the first one the host hears from wins, also in worlds from before this rule. Each game runs its
 *   own powers, so a friend who changes the game's code could still use a power without telling the host.
 *   What the host carries out itself (Gloomroot) is checked there, in net/messages.js.
 */
import { G, P, NET } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { POWERS, BOOSTS, WITH_ENERGY, placesOf, powerInfo, isReserved } from '../data/powers.js';
import { netSend, otherPlayers, nickname } from '../net/link.js';
import { dismissGuardians } from '../entities/guardians.js';
import { say } from '../ui/log.js';
import { removePowers } from './abilities.js';

const REPEAT_MS = 5000;
const MAX_POWERS = 60;
const has = (object, key) => Object.hasOwn(object, key);

let lastSent = '';
let lastSentAt = 0;

// ---- names ----

/** A short number for a list of moves. */
function movesName(moves) {
  let hash = 2166136261;
  for (const letter of JSON.stringify(moves)) {
    hash = Math.imul(hash ^ letter.codePointAt(0), 16777619);
  }
  return '#' + (hash >>> 0).toString(36);
}

/** "Bubbles" and "bubble" are the same word. */
function wordName(text) {
  const word = String(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
  return 'own:' + (/[^s]s$/.test(word) && word.length > 3 ? word.slice(0, -1) : word);
}

/** Every name of a power. Two powers are the same when they share one. */
export function powerNames({ key, n, m }) {
  const moves = key === 'own' ? m : POWERS[key]?.moves;
  return [key === 'own' ? wordName(n) : key, ...(moves?.length ? [movesName(moves)] : [])];
}

/** Names come from other browsers too. */
const isName = (name) =>
  typeof name === 'string' &&
  (has(POWERS, name) || has(BOOSTS, name) || /^(own:[\p{L}\p{N}]{1,30}|#[0-9a-z]{1,8})$/u.test(name));

// ---- who has what ----

/** The host's own powers count while the creator plays with a lower rank. */
function hostClaims() {
  const claims = {};
  if (G.role !== 'headmaster') {
    for (const owned of P.powers) {
      powerNames(owned).forEach((name) => (claims[name] = { u: playerId(), n: nickname(), o: name }));
    }
  }
  return claims;
}

const allClaims = () => (NET.client ? NET.claims : { ...hostClaims(), ...G.world?.claims });

/** Host: the claim of somebody other than `uid` on this power, or null. */
export function holderFor(uid, names) {
  const claims = allClaims();
  const name = names.find((candidate) => has(claims, candidate) && claims[candidate].u !== uid);
  return name ? claims[name] : null;
}

/** Does this friend (an entry of NET.others) have the power with this key? The headmaster's powers are not in the list. */
export const ownsPower = (friend, key) =>
  (NET.client && friend.id === NET.hostId) || (!!friend.uid && allClaims()[key]?.u === friend.uid);

/** The same, also for a typed power with the very same moves, which counts as that power. */
export const ownsMoves = (friend, key) => powerNames({ key }).some((name) => ownsPower(friend, name));

/** Who has this power, when that means that the local player can't. An empty text when it is free. */
export function takenBy(power) {
  if (!NET.client && G.role === 'headmaster') {
    return '';
  }
  const holder = holderFor(playerId(), powerNames(power));
  return holder ? holder.n || 'Somebody else' : '';
}

export const takenMessage = (power, name) =>
  `${name} already has ${powerInfo(power).n}. Only one player in a world can have each power, so pick another one.`;

// ---- the host's list ----

/** After loading one of your own worlds. */
export function startClaims() {
  G.world.claims = G.world.claims || {};
  G.world.revoked = G.world.revoked || {};
  dropLent();
}

/** Fruit and lent powers are free again when their player leaves (every player without a uid). */
export function dropLent(uid) {
  const { claims } = G.world;
  for (const name in claims) {
    if (claims[name].t && (!uid || claims[name].u === uid)) {
      delete claims[name];
    }
  }
}

/** Host: write down that a player has this power. */
export function claimFor(uid, nick, names, extra) {
  for (const name of names) {
    G.world.claims[name] = { u: uid, n: nick, o: names[0], ...extra };
  }
  if (extra?.w && G.world.revoked[uid]) {
    G.world.revoked[uid] = G.world.revoked[uid].filter((name) => name !== names[0]);
  }
}

/** Host: a headmaster takes a power, or all of them, from a player who may be away. */
export function revokeFrom(uid, power) {
  const { claims, revoked } = G.world;
  const only = power && powerNames(power)[0];
  const lost = new Set(revoked[uid]);
  const goes = ({ o, t }) => !only || o === only || (only === 'energy' && !t && WITH_ENERGY.includes(o));
  for (const name in claims) {
    if (claims[name].u === uid && goes(claims[name])) {
      lost.add(claims[name].o);
      delete claims[name];
    }
  }
  revoked[uid] = [...lost];
}

/** Without Gloomroot there are no guardians either. The moss stays, as after leaving. */
function forgetGloomroot(uid) {
  if (G.world.gloom?.includes(uid)) {
    G.world.gloom = G.world.gloom.filter((id) => id !== uid);
    dismissGuardians(uid, true);
  }
}

/** Host: a friend's game says which powers they have: [[names, only for a while], ...]. */
export function checkPowers({ id, uid, name: nick }, list) {
  if (!uid || !Array.isArray(list)) {
    return;
  }
  const { claims, revoked } = G.world;
  const listed = new Set();
  const kept = new Set();
  for (const row of list.slice(0, MAX_POWERS)) {
    const names = Array.isArray(row) && Array.isArray(row[0]) ? row[0].slice(0, 2) : [];
    if (!names.length || !names.every(isName)) {
      continue;
    }
    listed.add(names[0]);
    const taken = revoked[uid]?.includes(names[0]);
    const holder = taken ? null : holderFor(uid, names);
    if (taken || holder) {
      netSend({ k: 'lose', to: id, o: names[0], n: holder ? holder.n || 'Somebody else' : '' });
      continue;
    }
    claimFor(uid, nick, names, row[1] ? { t: 1 } : undefined);
    names.forEach((name) => kept.add(name));
  }
  for (const name in claims) {
    if (claims[name].u === uid && !kept.has(name) && !claims[name].w) {
      delete claims[name];
    }
  }
  if (revoked[uid]) {
    revoked[uid] = revoked[uid].filter((name) => listed.has(name));
    if (!revoked[uid].length) {
      delete revoked[uid];
    }
  }
  if (claims.gloomroot?.u !== uid) {
    forgetGloomroot(uid);
  }
}

/** Host: the first names of a friend's lasting powers. */
export const lastingNames = (uid) => [
  ...new Set(
    Object.values(G.world.claims)
      .filter((claim) => claim.u === uid && !claim.t)
      .map((claim) => claim.o),
  ),
];

/** Those that count towards the limit: what belongs to energy doesn't. */
export const countedNames = (uid) => placesOf(lastingNames(uid));

/** Host: players who have a power here but are not in the world now, as { uid, name, away }. */
export function awayOwners() {
  const present = new Set([playerId(), ...otherPlayers().map((other) => other.uid)]);
  const away = new Map();
  for (const { u: uid, n: name } of Object.values(G.world.claims)) {
    if (name && !present.has(uid)) {
      away.set(uid, { uid, name, away: true });
    }
  }
  return [...away.values()];
}

// ---- telling each other ----

const claimRows = () => Object.entries(allClaims()).map(([name, { u, n }]) => [name, u, n]);

/** Host: to one friend, or to everybody without an id. */
export function sendClaims(peerId) {
  netSend({ k: 'own', to: peerId, l: claimRows() });
}

/** Four times a second: tell the others when something changed, and now and then anyway. */
export function stepClaims(now = performance.now()) {
  if (!NET.room || !G.on || NET.waiting) {
    return;
  }
  const message = NET.client
    ? {
        k: 'mine',
        l: P.powers.map((owned) => [powerNames(owned), owned.left || owned.from === 'mimic' ? 1 : 0]),
      }
    : { k: 'own', l: claimRows() };
  const text = JSON.stringify(message);
  if (text !== lastSent || now - lastSentAt > REPEAT_MS) {
    lastSent = text;
    lastSentAt = now;
    netSend(message);
  }
}

/** Friend: the host's list. */
export function readClaims(rows) {
  if (Array.isArray(rows)) {
    const valid = rows.filter((row) => Array.isArray(row) && isName(row[0]) && Number.isSafeInteger(row[1]));
    NET.claims = Object.fromEntries(
      valid.map(([name, u, n]) => [name, { u, n: String(n ?? '').slice(0, 16) }]),
    );
  }
}

/** Friend: the host says that this power can't stay. `name` is who has it, or empty after a headmaster took it. */
export function losePower(first, name) {
  const owned = P.powers.find((power) => powerNames(power)[0] === first);
  if (!owned) {
    return;
  }
  removePowers((power) => power === owned);
  const { n } = powerInfo(owned);
  if (!name) {
    say(`A headmaster took ${n} away.`);
    return;
  }
  const next = isReserved(owned.key) ? '' : ' You can choose another one at the PowerSchool.';
  say(`${name} has ${n} in this world, and only one player can have each power, so yours is gone.${next}`);
}
