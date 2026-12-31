/*
 * The part of a world that everybody shares.
 *
 * What: takes out of a saved world what friends need to play it without its owner, and puts back what they
 *   changed. The owner's own things (inventory, position, powers, rank, game mode) never leave their browser.
 * How: a world record has a "place" for home (the record itself) and one for each other dimension (in dims), and one
 *   for all private dimensions together (dims[PRIVATE], world/pockets.js).
 *   sharedPart() copies the fields below. takeIn() merges three versions: `base`, which the owner last
 *   saved online, `mine`, the owner's record now, and `theirs`, what friends made of `base`. Blocks and
 *   chests come from friends, except those the owner changed since `base`: these stay the owner's.
 *   What players keep in chests is merged for every player by itself, and what was dropped one by one.
 *   Creatures, moss, time, power claims and Demons come from friends. replaceShared() goes back to an older version.
 * Exports: splitChests, sharedPart, takeIn, cleanDemons, replaceShared, buildText.
 * Careful: `theirs` was written by another browser. cleanPlace() lets only well-formed values through, and
 *   everything else about the world (name, land, rules, inventions) is always the owner's.
 */
import { DIMENSIONS } from '../data/dimensions.js';
import { CREATURES } from '../data/creatures.js';
import { DEMON_SECONDS } from '../data/effects.js';
import { cleanPockets, packPockets, movePocket } from '../world/pockets.js';
import { MOST_POCKETS, PRIVATE } from './constants.js';

const WORLD_FIELDS = [
  ...['name', 'terrain', 'mode', 'seed', 'size', 'school', 'schoolHoles', 'custom', 'weapons', 'time'],
  ...['where', 'claims', 'revoked', 'gloom', 'demons', 'ranked', 'castles', 'split'],
];
const PLACE_FIELDS = ['edits', 'chests', 'kept', 'locks', 'moss', 'mobs', 'pockets', 'drops'];

const pickFields = (from, fields) =>
  Object.fromEntries(fields.filter((key) => from[key] !== undefined).map((key) => [key, from[key]]));
const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const list = (value) => (Array.isArray(value) ? value : []);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Every dimension with something in it: [[key, place]]. */
const placesOf = (world) => [
  ['home', world],
  ...Object.entries(world.dims || {}).filter(
    ([key]) => key === PRIVATE || (key !== 'home' && Object.hasOwn(DIMENSIONS, key)),
  ),
];

function placeIn(world, key) {
  if (key === 'home') {
    return world;
  }
  world.dims = world.dims || {};
  world.dims[key] = world.dims[key] || {};
  return world.dims[key];
}

/**
 * Chests used to show everybody only their own things, and the world kept those of its owner. Now regular chests are
 * shared, so what is in them from before stays for the owner alone: under number 0, see world/chests.js.
 */
export function splitChests(world) {
  if (world.split) {
    return;
  }
  world.split = 1;
  for (const [, place] of placesOf(world)) {
    // New objects, because a copy of this world may still be using the old ones.
    const kept = { ...place.kept };
    const chests = {};
    for (const [index, items] of Object.entries(place.chests || {})) {
      chests[index] = [];
      if (Array.isArray(items) && items.length) {
        kept[index] = { ...kept[index], 0: items };
      }
    }
    Object.assign(place, { chests, kept, locks: place.locks || {} });
  }
}

export function sharedPart(world) {
  const shared = pickFields(world, [...WORLD_FIELDS, ...PLACE_FIELDS]);
  shared.dims = {};
  for (const [key, place] of placesOf(world).slice(1)) {
    shared.dims[key] = pickFields(place, PLACE_FIELDS);
  }
  return shared;
}

/** A text that changes when somebody built or moved something. Creatures and the time always change. */
export const buildText = (shared) =>
  JSON.stringify([
    placesOf(shared).map(([key, place]) => [
      ...[key, place.edits, place.chests, place.moss?.c],
      // Only when there is something, so that this text stays the same for worlds without.
      ...[place.kept, place.locks, place.drops].filter((part) => part && Object.keys(part).length),
    ]),
    ...['claims', 'where', 'custom', 'school', 'castles'].map((field) => shared[field]),
  ]);

const cleanItems = (items, most) =>
  items
    .filter((item) => Array.isArray(item) && /^[bwam]:[\w -]{1,40}$/.test(item[0]) && item[1] > 0)
    .slice(0, most)
    .map(([key, amount]) => [key, Math.min(Math.floor(amount) || 1, 9999)]);

function cleanChests(chests) {
  const good = {};
  for (const [index, items] of Object.entries(isObject(chests) ? chests : {})) {
    if (/^\d+$/.test(index) && Array.isArray(items)) {
      good[index] = cleanItems(items, 60);
    }
  }
  return good;
}

/** "index/player number" -> items, so that two players' things in one chest are merged one by one. */
function keptRows(kept) {
  const rows = new Map();
  for (const [index, players] of Object.entries(isObject(kept) ? kept : {})) {
    for (const [uid, items] of Object.entries(isObject(players) ? players : {})) {
      if (/^(\d+|w)$/.test(index) && /^\d+$/.test(uid) && Array.isArray(items)) {
        rows.set(`${index}/${uid}`, cleanItems(items, 600));
      }
    }
  }
  return rows;
}

function keptFrom(rows) {
  const kept = {};
  for (const [place, items] of rows) {
    const [index, uid] = place.split('/');
    kept[index] = { ...kept[index], [uid]: items };
  }
  return kept;
}

const lockRows = (locks) =>
  new Map(
    Object.entries(isObject(locks) ? locks : {})
      .filter(([index, lock]) => /^\d+$/.test(index) && Array.isArray(lock) && Number.isSafeInteger(lock[0]))
      .map(([index, [uid, name]]) => [index, [uid, String(name ?? '').slice(0, 16)]]),
  );

/** What was dropped, by its id, so that picking up and dropping are merged one by one. */
const dropRows = (drops) =>
  new Map(
    list(drops)
      .filter(
        (row) =>
          Array.isArray(row) &&
          /^[\w-]{1,60}$/.test(row[0]) &&
          cleanItems([[row[1], row[2]]], 1).length &&
          row.length === 6 &&
          row.slice(2).every(Number.isFinite),
      )
      .slice(0, 300)
      .map((row) => [row[0], row]),
  );

function cleanPlace(place) {
  const from = isObject(place) ? place : {};
  const numbers = (row, size) => Array.isArray(row) && row.length >= size && row.every(Number.isFinite);
  const isCreature = (row) =>
    Array.isArray(row) && Object.hasOwn(CREATURES, row[0]) && row.slice(1, 5).every(Number.isFinite);
  const moss = isObject(from.moss) ? from.moss : {};
  return {
    edits: list(from.edits).filter((row) => numbers(row, 2) && row.every(Number.isInteger)),
    chests: cleanChests(from.chests),
    moss: {
      o: list(moss.o).filter(Number.isSafeInteger),
      c: list(moss.c).filter((row) => numbers(row, 3)),
    },
    mobs: Array.isArray(from.mobs) ? from.mobs.filter(isCreature).slice(0, 4000) : undefined,
  };
}

function cleanClaims(claims) {
  const isClaim = ([name, claim]) =>
    name.length <= 40 && name !== '__proto__' && isObject(claim) && Number.isSafeInteger(claim.u);
  return Object.fromEntries(
    Object.entries(isObject(claims) ? claims : {})
      .filter(isClaim)
      .slice(0, 300)
      .map(([name, { u, n, o, t, w }]) => [
        name,
        {
          u,
          n: String(n ?? '').slice(0, 16),
          o: String(o ?? name).slice(0, 40),
          ...(t ? { t: 1 } : {}),
          ...(w ? { w: 1 } : {}),
        },
      ]),
  );
}

/** [[player id, name, seconds left], ...], see player/demon.js. Older worlds have no seconds: those start now. */
export const cleanDemons = (rows) =>
  list(rows)
    .filter((row) => Array.isArray(row) && Number.isSafeInteger(row[0]))
    .slice(0, 200)
    .map(([uid, name, left]) => [
      uid,
      String(name ?? '').slice(0, 16),
      Number.isFinite(left) ? Math.max(0, Math.min(DEMON_SECONDS, left)) : DEMON_SECONDS,
    ]);

/** `theirs`, with everything that differs between `base` and `mine` put on top. */
function mergeMaps(base, mine, theirs) {
  const merged = new Map(theirs);
  for (const [key, value] of mine) {
    if (!same(base.get(key), value)) {
      merged.set(key, value);
    }
  }
  for (const key of base.keys()) {
    if (!mine.has(key)) {
      merged.delete(key);
    }
  }
  return merged;
}

const pocketRows = (place) => new Map(packPockets(cleanPockets(place?.pockets)).map((row) => [row[0], row]));

/** A friend and the owner may both have opened a new private dimension under the same number. Theirs gets another one. */
function makeRoom(mine, theirs) {
  const taken = pocketRows(mine);
  const others = pocketRows(theirs);
  const isSame = (a, b) => a[1] === b[1] && a[2] === b[2];
  let place = theirs;
  for (const [number, row] of others) {
    if (!taken.has(number) || isSame(taken.get(number), row)) {
      continue;
    }
    const own = [...taken.values()].find((candidate) => isSame(candidate, row));
    let to = own ? own[0] : 0;
    while (!own && (taken.has(to) || others.has(to))) {
      to++;
    }
    if (to < MOST_POCKETS) {
      place = movePocket(place, number, to);
    }
  }
  return place;
}

/** Change `mine`, the owner's world record, into one with everything that friends did to `base`. */
export function takeIn(mine, base, theirs) {
  [mine, base, theirs].forEach(splitChests);
  const editsOf = (place) => new Map(list(place?.edits));
  const chestsOf = (place) => new Map(Object.entries(place?.chests || {}));
  for (const [key, sentPlace] of placesOf(theirs)) {
    const place = placeIn(mine, key);
    const theirPlace = key === PRIVATE ? makeRoom(place, sentPlace) : sentPlace;
    const basePlace = key === 'home' ? base : base.dims?.[key];
    const clean = cleanPlace(theirPlace);
    place.edits = [...mergeMaps(editsOf(basePlace), editsOf(place), editsOf(clean))];
    place.chests = Object.fromEntries(mergeMaps(chestsOf(basePlace), chestsOf(place), chestsOf(clean)));
    place.kept = keptFrom(
      mergeMaps(keptRows(basePlace?.kept), keptRows(place.kept), keptRows(theirPlace.kept)),
    );
    place.locks = Object.fromEntries(
      mergeMaps(lockRows(basePlace?.locks), lockRows(place.locks), lockRows(theirPlace.locks)),
    );
    place.drops = [
      ...mergeMaps(dropRows(basePlace?.drops), dropRows(place.drops), dropRows(theirPlace.drops)).values(),
    ];
    if (key === PRIVATE) {
      place.pockets = [
        ...mergeMaps(pocketRows(basePlace), pocketRows(place), pocketRows(theirPlace)).values(),
      ];
    }
    place.moss = clean.moss;
    place.mobs = clean.mobs || place.mobs;
  }
  mine.claims = cleanClaims(theirs.claims);
  mine.demons = cleanDemons(theirs.demons);
  if (Number.isFinite(theirs.time)) {
    mine.time = Math.abs(theirs.time) % 1;
  }
}

/** Go back to an earlier shared part, keeping the owner's own things. */
export function replaceShared(world, shared) {
  splitChests(shared);
  // Versions from before things could be dropped have none.
  Object.assign(world, { drops: [] }, pickFields(shared, WORLD_FIELDS), pickFields(shared, PLACE_FIELDS));
  for (const key of Object.keys(world.dims || {})) {
    PLACE_FIELDS.forEach((field) => delete world.dims[key][field]);
  }
  for (const [key, place] of placesOf(shared).slice(1)) {
    Object.assign(placeIn(world, key), pickFields(place, PLACE_FIELDS));
  }
}
