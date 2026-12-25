/*
 * Who this browser is.
 *
 * What: a number that stays the same for this browser, used to remember who made a piece of moss or raised
 *   a guardian, also after leaving and coming back.
 * How: playerId() makes a random number once and keeps it in the store. Friends learn it from presence
 *   (net/sync.js, field u) and the host keeps it as `uid` in NET.others.
 * Exports: playerId.
 * Careful: this is not a password. It only has to be different for every browser. It is a number, not a
 *   text, because creature rows sent to friends may only hold numbers.
 */
import { store, persist } from './storage.js';

export function playerId() {
  if (!Number.isSafeInteger(store.player) || store.player <= 0) {
    const [high, low] = crypto.getRandomValues(new Uint32Array(2));
    store.player = (high % 0x100000) * 0x100000000 + low + 1;
    persist();
  }
  return store.player;
}
