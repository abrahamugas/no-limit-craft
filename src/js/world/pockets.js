/*
 * Private dimensions: a land of your own behind the portal in your domain.
 *
 * What: which ones there are, who may be in them, and how they are saved. Every player has one for each kind of domain.
 *   What happens at the portals is in player/pockets.js, and the land in world/pocket-land.js.
 * How: travelling to a dimension takes everybody along (travelTo in session.js), and here only one player goes. So
 *   private dimensions are part of the same map: lands of their own, so far beside the land that nobody can see or reach
 *   them (core/pocket-map.js). Building, creatures, chat and everything else simply work there, for everybody
 *   at the same time.
 *     W.pockets[number]   { number, uid whose it is, kind a key of REALM_KINDS, n their name, seed, time, rain, g gravity,
 *                         guests lasting ids of friends let in this once, not saved }, or nothing
 *   The host makes them and sends the list to everybody ("pockets"). Friends draw the same land from it.
 *   They belong to the world, not to the dimension it is in. A record keeps them in dims[PRIVATE], a place like that of a
 *   dimension, with the list in `pockets`. Their cells, chests, locks and moss have numbers from FIRST_POCKET_CELL up,
 *   and their creatures an x from POCKET_X up: splitPockets() and withPockets() tell them apart by that.
 * Exports: POCKET_KINDS, POCKET_NAMES, cleanPockets, pocketOf, openPocket, mayBeIn, mayRule, isPocketCell,
 *   packPockets, sendPockets, applyPocketRows, withPockets, splitPockets,
 *   pocketCreatures, movePocket.
 * Careful: never give a number to somebody else, because what is built there stays. dims[PRIVATE] is no dimension, so it is
 *   not in DIMENSIONS, and versions from before leave it alone.
 */
import { MOST_POCKETS, POCKET_X } from '../core/constants.js';
import {
  FIRST_POCKET_CELL,
  isSavedCreature,
  liveCreature,
  movePocketCell,
  pocketCorner,
  pocketNumberAt,
  savedCreature,
} from '../core/pocket-map.js';
import { clamp } from '../core/utils.js';
import { W } from '../core/state.js';
import { netSend } from '../net/link.js';

/** Append only: the position is saved. */
export const POCKET_KINDS = ['frost', 'garden', 'gloom'];
export const POCKET_NAMES = { frost: 'Frost Dimension', garden: 'Plant Dimension', gloom: 'Gloom Dimension' };
const MOST_GUESTS = 40;

/** Rows [number, uid, kind, name, seed, time, rain, gravity] as a list by number. They come from saves and from friends. */
export function cleanPockets(rows) {
  const pockets = [];
  for (const row of Array.isArray(rows) ? rows.slice(0, MOST_POCKETS) : []) {
    const [number, uid, kind, n, seed, time, rain, g] = Array.isArray(row) ? row : [];
    const isGood =
      [number, uid, seed].every(Number.isSafeInteger) &&
      number >= 0 &&
      number < MOST_POCKETS &&
      POCKET_KINDS[kind] &&
      !pockets[number];
    if (isGood) {
      pockets[number] = {
        number,
        uid,
        kind: POCKET_KINDS[kind],
        n: String(n ?? '').slice(0, 16),
        seed: seed | 0,
        time: Number.isFinite(time) ? clamp(time, 0, 1) : 0.3,
        rain: rain ? 1 : 0,
        g: Number.isFinite(g) ? clamp(g, 0.1, 3) : 1,
        guests: [],
      };
    }
  }
  return pockets;
}

export const packPockets = (pockets = W.pockets) =>
  pockets
    .filter(Boolean)
    .map(({ number, uid, kind, n, seed, time, rain, g }) => [
      number,
      uid,
      POCKET_KINDS.indexOf(kind),
      n,
      seed,
      time,
      rain,
      g,
    ]);

/** The private dimension of this player for this kind of domain, if they have been there. */
export const pocketOf = (uid, kind) =>
  W.pockets.find((pocket) => pocket?.uid === uid && pocket.kind === kind) || null;

/** Host: the same, and made the first time. Null when this world can't hold more. */
export function openPocket(uid, kind, name) {
  const old = pocketOf(uid, kind);
  if (old) {
    return old;
  }
  let number = 0;
  while (W.pockets[number]) {
    number++;
  }
  if (number >= MOST_POCKETS) {
    return null;
  }
  const seed = Math.floor(Math.random() * 1e9);
  W.pockets[number] = cleanPockets([[number, uid, POCKET_KINDS.indexOf(kind), name, seed]])[number];
  return W.pockets[number];
}

/** May this player do what they like here? */
export const mayRule = (pocket, uid, isHeadmaster) => pocket.uid === uid || !!isHeadmaster;
export const mayBeIn = (pocket, uid, isHeadmaster) =>
  mayRule(pocket, uid, isHeadmaster) || pocket.guests.includes(uid);

/** Host: the list, to one friend or to everybody. */
export const sendPockets = (to) =>
  netSend({
    k: 'pockets',
    ...(to ? { to } : {}),
    l: packPockets(),
    g: W.pockets.filter((pocket) => pocket?.guests.length).map(({ number, guests }) => [number, ...guests]),
  });

/** Friend: the host's list. */
export function applyPocketRows(rows, guestRows) {
  W.pockets = cleanPockets(rows);
  for (const row of Array.isArray(guestRows) ? guestRows.slice(0, MOST_POCKETS) : []) {
    if (Array.isArray(row) && row.every(Number.isSafeInteger) && W.pockets[row[0]]) {
      W.pockets[row[0]].guests = row.slice(1, MOST_GUESTS);
    }
  }
}

// ---- saving ----

export const isPocketCell = (index) => +index >= FIRST_POCKET_CELL;

const keysWhere = (object, test) =>
  Object.fromEntries(Object.entries(object || {}).filter(([index]) => test(index)));
const isLandCell = (index) => !isPocketCell(index);

const mossWhere = (moss, test) => ({
  o: moss?.o || [],
  c: (moss?.c || []).filter(([index]) => test(index)),
});

function partOf(place, test, isCreature) {
  return {
    edits: (place.edits || []).filter(([index]) => test(index)),
    chests: keysWhere(place.chests, test),
    kept: keysWhere(place.kept, test),
    locks: keysWhere(place.locks, test),
    moss: mossWhere(place.moss, test),
    drops: rowsOf(place.drops).filter((row) => row[3] >= POCKET_X === test(FIRST_POCKET_CELL)),
    ...(place.mobs ? { mobs: place.mobs.filter(isCreature) } : {}),
  };
}

const toSave = (part) => (part.mobs ? { ...part, mobs: part.mobs.map(savedCreature) } : part);

/** The creatures of the saved private dimensions, where they are now. */
export const pocketCreatures = (pockets) => rowsOf(pockets?.mobs).map(liveCreature);

/** One place with everything that is loaded, as { land, pockets }. */
export const splitPockets = (place) => ({
  land: partOf(place, isLandCell, (row) => !isSavedCreature(row)),
  pockets: toSave(partOf(place, isPocketCell, isSavedCreature)),
});

function joinMoss(a, b) {
  const owners = [...(a?.o || []), ...(b?.o || [])];
  const shift = a?.o?.length || 0;
  return {
    o: owners,
    c: [
      ...(a?.c || []),
      ...(b?.c || []).map(([index, block, owner, trap]) => [index, block, owner + shift, trap]),
    ],
  };
}

/** The other way around: a place of the record, together with the private dimensions, to load. */
export function withPockets(place, pockets) {
  const land = partOf(place, isLandCell, (row) => !isSavedCreature(row));
  if (!pockets) {
    return land;
  }
  return {
    edits: [...land.edits, ...(pockets.edits || [])],
    chests: { ...land.chests, ...pockets.chests },
    kept: { ...land.kept, ...pockets.kept },
    locks: { ...land.locks, ...pockets.locks },
    moss: joinMoss(land.moss, pockets.moss),
    drops: [...land.drops, ...rowsOf(pockets.drops)],
    // Without a list the wild creatures of a new place are still to come.
    mobs: place.mobs && [...land.mobs, ...pocketCreatures(pockets)],
  };
}

const rowsOf = (list) => (Array.isArray(list) ? list.filter(Array.isArray) : []);

/** The saved private dimensions with number `from` moved to the free number `to`. They may come from another browser. */
export function movePocket(place, from, to) {
  const moved = (index) => movePocketCell(+index, from, to);
  const movedKeys = (object) =>
    Object.fromEntries(Object.entries(object || {}).map(([index, value]) => [moved(index), value]));
  const [[fromX, fromZ], [toX, toZ]] = [pocketCorner(from), pocketCorner(to)];
  const movedCreature = ([key, x, y, z, ...rest]) =>
    pocketNumberAt(x, z) === from
      ? [key, x + toX - fromX, y, z + toZ - fromZ, ...rest]
      : [key, x, y, z, ...rest];
  return {
    ...place,
    pockets: rowsOf(place.pockets).map((row) => (row[0] === from ? [to, ...row.slice(1)] : row)),
    edits: rowsOf(place.edits).map(([index, block]) => [moved(index), block]),
    chests: movedKeys(place.chests),
    kept: movedKeys(place.kept),
    locks: movedKeys(place.locks),
    moss: {
      o: place.moss?.o || [],
      c: rowsOf(place.moss?.c).map(([index, ...rest]) => [moved(index), ...rest]),
    },
    drops: rowsOf(place.drops).map(([id, key, n, x, y, z]) =>
      pocketNumberAt(x, z) === from
        ? [id, key, n, x + toX - fromX, y, z + toZ - fromZ]
        : [id, key, n, x, y, z],
    ),
    mobs: pocketCreatures(place).map(movedCreature).map(savedCreature),
  };
}
