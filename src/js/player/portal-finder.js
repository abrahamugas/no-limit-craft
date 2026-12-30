/*
 * Finding the portals of the private dimensions with the energy eye.
 *
 * What: "gloomroot portal", "ice portal" and "plant portal", typed in the finder (I). Only there, not as a command (T).
 * How: in a private dimension that is the portal back, where the player arrived. Everywhere else it is the portal of an
 *   open domain of that kind, the player's own one first. findPortal() gives a target like findTarget() in
 *   player/eye.js, with stays(): whether the portal can still be reached from where the player is.
 * Exports: findPortal, whyNoPortal.
 * Careful: the lists of realms and private dimensions are made anew when the host sends them, so compare numbers.
 */
import { P, W, pocketAt } from '../core/state.js';
import { playerId } from '../core/identity.js';
import { pocketDoor } from '../world/pocket-land.js';
import { POCKET_NAMES } from '../world/pockets.js';
import { doorMiddle } from '../world/portal-ring.js';

/** Also what voice typing makes of the names. */
const KINDS = {
  gloom: /\bgloom(y|s)?\b|\bgloom ?roots?\b/,
  frost: /\b(ice|icy|frost|frosty|frozen|snow|snowy|snow ?crown)\b/,
  garden: /\b(plants?|gardens?|flowers?|thorn ?blooms?)\b/,
};
const WORDS = { gloom: 'gloomroot portal', frost: 'ice portal', garden: 'plant portal' };
const DOMAINS = { gloom: 'Gloom Domain', frost: 'Frost Realm', garden: 'Plant Domain' };
/** In a private dimension these mean where you came in: the start of the world can't be reached from there. */
const START = /\b(start(ed)?|spawn|home)\b/;

const kindIn = (text) => Object.keys(KINDS).find((kind) => KINDS[kind].test(text)) || null;

/** The kind of private dimension whose portal this asks for, 'any' for the one of the dimension around you, or null. */
function kindWanted(text) {
  const isPortal = /\b(portals?|dimensions?)\b/.test(text);
  const kind = isPortal ? kindIn(text) : null;
  return kind || (pocketAt(P.p) && (isPortal || START.test(text)) ? 'any' : null);
}

/** { n name, p position, stays() } or null. */
export function findPortal(text) {
  const wanted = kindWanted(text);
  if (!wanted) {
    return null;
  }
  const pocket = pocketAt(P.p);
  if (pocket) {
    const { number, kind } = pocket;
    return wanted === 'any' || wanted === kind
      ? {
          n: `${POCKET_NAMES[kind]} portal`,
          p: doorMiddle(pocketDoor(pocket)),
          stays: () => pocketAt(P.p)?.number === number,
        }
      : null;
  }
  const isMine = ({ uid }) => uid === playerId();
  const away = ({ door }) => doorMiddle(door).distanceTo(P.p);
  const [realm] = W.realms
    .filter(({ door, kind }) => door && kind === wanted)
    .sort((a, b) => isMine(b) - isMine(a) || away(a) - away(b));
  return realm
    ? {
        n: `${POCKET_NAMES[wanted]} portal`,
        p: doorMiddle(realm.door),
        stays: () => !pocketAt(P.p) && W.realms.some(({ id }) => id === realm.id),
      }
    : null;
}

/** What to do about a portal that findPortal() didn't find, or '' when the text is about something else. */
export function whyNoPortal(text) {
  const wanted = kindWanted(text);
  if (!wanted) {
    return '';
  }
  const pocket = pocketAt(P.p);
  return pocket
    ? `You are in the ${POCKET_NAMES[pocket.kind]}. Type \u201c${WORDS[pocket.kind]}\u201d to find the way back.`
    : `No ${POCKET_NAMES[wanted]} portal is open. Open your ${DOMAINS[wanted]} and it appears.`;
}
