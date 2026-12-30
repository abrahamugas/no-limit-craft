/*
 * The rule of every domain: Singularity can't teleport into, out of or inside it.
 *
 * What: says whether a place is in anybody's Frost Realm, Plant Domain or Gloom Domain (W.realms, see
 *   world/frost-realm.js). Every other ability works in there, for everybody.
 * Exports: NO_TELEPORT, inDomain.
 * Careful: this only imports the state, so that every module can use it.
 */
import { W } from '../core/state.js';

export const NO_TELEPORT = 'Singularity can\u2019t teleport into, out of or inside a domain.';

/** Is this place in anybody's domain? */
export const inDomain = (position) => W.realms.some((realm) => realm.p.distanceTo(position) < realm.r);
