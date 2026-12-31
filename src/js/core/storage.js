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
 *   Browsers allow about 5 million letters, and one block somebody changed takes about 13. When the document gets too
 *   big, persist() leaves out worlds that are safe in the player's account (net/own-worlds.js says which, through
 *   spareWorlds()). They stay in `store`, and after the page is loaded again they are fetched when they are played.
 * Exports: store, persist, persistAll, spareWorlds.
 * Careful: a world that is not online as it is here must never be left out: this would be its only copy.
 *   A world record is { id, name, terrain, mode, seed, role, time, edits: [[voxelIndex, blockId]],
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

/** Given worlds, returns those that may be left out, the first to go first. */
let findSpare = () => [];
/** Worlds that did not fit the last time. */
let leftOut = new Set();

export function spareWorlds(find) {
  findSpare = find;
}

/** A refused write changes nothing: what was saved before stays. */
function write(worlds) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...store, worlds }));
    return true;
  } catch (error) {
    return false;
  }
}

/** Write `store` with every world in it to localStorage. Returns false when that does not fit. */
export const persistAll = () => write(store.worlds);

/**
 * Write `store` to localStorage, without worlds that can be fetched again if there is no room for all.
 * Returns false when the browser refuses even that.
 */
export function persist() {
  const stillOut = new Set(findSpare(store.worlds.filter((world) => leftOut.has(world))));
  let isWritten = write(store.worlds.filter((world) => !stillOut.has(world)));
  if (!isWritten) {
    for (const world of findSpare(store.worlds.filter((other) => !stillOut.has(other)))) {
      stillOut.add(world);
      isWritten = write(store.worlds.filter((other) => !stillOut.has(other)));
      if (isWritten) {
        break;
      }
    }
  }
  leftOut = stillOut;
  return isWritten;
}
