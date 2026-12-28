/*
 * The rule of every domain: inside it only its maker's abilities work.
 *
 * What: says whether a player stands in somebody else's Frost Realm, Plant Domain or Gloom Domain (W.realms, see
 *   world/frost-realm.js), where none of their abilities work, and whether a place is in any domain at all, where
 *   Singularity can't teleport.
 * How: every game asks isCanceled() about its own player, before a move and before anything a power does by itself
 *   (hasWorkingPower in player/abilities.js). The host asks inOthersDomain() about friends (net/messages.js).
 *   player/canceled.js ends what was running already.
 *   The energy eye works a little longer: until the domain has caught its owner (isEyeCanceled), because its slow
 *   motion is their chance to get out.
 * Exports: CANCELED, NO_TELEPORT, inDomain, inOthersDomain, isCanceled, isEyeCanceled.
 * Careful: this only imports the state, so that every module can use it.
 */
import { G, P, W } from '../core/state.js';
import { playerId } from '../core/identity.js';

export const CANCELED = 'You are in somebody else\u2019s domain. Only their abilities work in here.';
export const NO_TELEPORT = 'Singularity can\u2019t teleport into, out of or inside a domain.';

const isInside = (realm, position) => realm.p.distanceTo(position) < realm.r;

/** Is this place in anybody's domain? */
export const inDomain = (position) => W.realms.some((realm) => isInside(realm, position));

const othersDomain = (uid, position) =>
  W.realms.find((realm) => realm.uid !== uid && isInside(realm, position));

/** Is the player with this lasting id at a place where their abilities don't work? */
export const inOthersDomain = (uid, position) => !!othersDomain(uid, position);

/** Do the abilities of the local player not work here? */
export const isCanceled = () => G.mode !== 'spectator' && inOthersDomain(playerId(), P.p);

/** The same for their energy eye. P.caught and P.freed: see player/snowcrown.js. */
export function isEyeCanceled() {
  const realm = G.mode !== 'spectator' && othersDomain(playerId(), P.p);
  return !!realm && (realm.id === P.caught || realm.id === P.freed);
}
