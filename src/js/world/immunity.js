/*
 * Who is immune to somebody's domain.
 *
 * What: whoever has a domain can press K on another player, anywhere. The next domain of that maker leaves them alone:
 *   it doesn't catch, freeze, infect or hurt them, its golems and plants don't go after them, its ice and moss can't be
 *   told to, and they walk in and out. K again takes it back, also while they are inside.
 * How: the host keeps `given`. A domain has realm.immune, the lasting ids of everybody its maker has made immune, and
 *   friends get it along with the realms (world/frost-realm.js). Everything that a domain does to a player asks isSpared().
 *   It is good for one domain: useUp() takes it from everybody who has been in it when the domain ends. Whoever never went in
 *   keeps it for the next one.
 *   The key and the messages are in player/immunity.js.
 * Exports: isSpared, immuneTo, switchImmunity, noteVisitors, useUp, forgetImmunity, readImmune.
 * Careful: this imports only the state, so that every module can use it. It is about the domain, not about its maker:
 *   their other moves still hit, and abilities of others still don't work in there.
 */
import { W } from '../core/state.js';

const MOST_IMMUNE = 40;

/** Host: lasting id of the maker -> lasting ids of the immune players. */
const given = new Map();

/** Does this domain, an entry of W.realms or undefined, leave the player with this lasting id alone? */
export const isSpared = (realm, uid) => !!realm?.immune?.includes(uid);

/** Host: everybody who is immune to the next domain of this maker. */
export const immuneTo = (maker) => [...(given.get(maker) || [])];

function changed(maker) {
  W.realms.filter(({ uid }) => uid === maker).forEach((realm) => (realm.immune = immuneTo(maker)));
}

/** Host: make somebody immune, or take it back. Returns whether they are immune now, or null when there are too many. */
export function switchImmunity(maker, uid) {
  const list = given.get(maker) || new Set();
  given.set(maker, list);
  const isNew = !list.delete(uid);
  if (isNew && list.size >= MOST_IMMUNE) {
    return null;
  }
  if (isNew) {
    list.add(uid);
  }
  changed(maker);
  return isNew;
}

/** Host, every frame: remember which immune players { uid, p } have been in this domain. */
export function noteVisitors(realm, players) {
  for (const { uid, p } of realm.immune?.length ? players : []) {
    if (isSpared(realm, uid) && p.distanceTo(realm.p) < realm.r) {
      realm.visitors = (realm.visitors || new Set()).add(uid);
    }
  }
}

/** Host: this domain has ended. Returns the lasting ids of those whose immunity is used up. */
export function useUp(realm) {
  const used = [...(realm.visitors || [])].filter((uid) => isSpared(realm, uid));
  used.forEach((uid) => given.get(realm.uid)?.delete(uid));
  return used;
}

/** When another world begins. */
export const forgetImmunity = () => given.clear();

/** Client: the immune players of the realm with this id, out of rows [realm id, ...lasting ids]. */
export function readImmune(rows, realmId) {
  const row = Array.isArray(rows) && rows.find((one) => Array.isArray(one) && one[0] === realmId);
  return row && row.every(Number.isFinite) ? row.slice(1, 1 + MOST_IMMUNE) : [];
}
