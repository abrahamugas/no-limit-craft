/*
 * Saving to the browser.
 *
 * What: loads everything the game remembers (settings, nickname, the list of worlds) and writes it back.
 * How: one JSON document in localStorage under STORAGE_KEY, shaped
 *   { set: settings, nick: string, worlds: [world, ...], history: [commands], visits: { world id:
 *   { powers, played } } for worlds of friends, invites: worlds this player was
 *   invited to (net/invites.js), player: this browser's number (core/identity.js), last: { id, t } the world played last,
 *   account: { a account, n user name } when logged in (net/account.js), saved and gone: what is online of that
 *   account's worlds (net/own-worlds.js) }. `store` is that document in memory; other
 *   modules change it and then call persist().
 * Exports: store, persist.
 * Careful: a world record is { id, name, terrain, mode, seed, role, time, edits: [[voxelIndex, blockId]],
 *   custom: [invented blocks], weapons: {invented weapons}, chests, inv, bar, armor, pos, mobs,
 *   size, start, powers, active, played, where, moss, gloom: [player ids a headmaster gave Gloomroot],
 *   claims and revoked: who has which power (player/claims.js), ranked: 1 once the creator is headmaster,
 *   guests: [{ u player id, n nickname, a account, b 1 when they may build while the owner is away }] invited
 *   for good (net/invites.js), online: { o account, v, old backups } when it is also saved online (net/away.js),
 *   split: 1 once chests are shared (core/world-parts.js),
 *   kept and locks: what is whose in chests (world/chests.js),
 *   dims: { dimension: { edits, chests, kept, locks, pos, mobs, moss } } }.
 *   dims.private holds the private dimensions, with their list in `pockets` (world/pockets.js).
 *   session.js writes it; keep the shape so old saves still load. localStorage can be missing or
 *   full, so both reading and writing are wrapped and persist() reports failure instead of throwing.
 */
import { STORAGE_KEY } from './constants.js';

function loadStore() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch (error) {
    // No storage, or unreadable data: start with nothing saved.
  }
  saved.worlds = Array.isArray(saved.worlds) ? saved.worlds : [];
  return saved;
}

export const store = loadStore();

/** Write `store` to localStorage. Returns false when the browser refuses. */
export function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch (error) {
    return false;
  }
}
