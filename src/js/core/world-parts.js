/*
 * The part of a world that everybody shares.
 *
 * What: takes out of a saved world what friends need to play it without its owner, and puts back what they
 *   changed. The owner's own things (inventory, position, powers, rank, game mode) never leave their browser.
 * How: a world record has a "place" for home (the record itself) and one for each other dimension (in dims).
 *   sharedPart() copies the fields below. takeIn() merges three versions: `base`, which the owner last
 *   saved online, `mine`, the owner's record now, and `theirs`, what friends made of `base`. Blocks and
 *   chests come from friends, except those the owner changed since `base`: these stay the owner's.
 *   Creatures, moss, time, power claims and Demons come from friends. replaceShared() goes back to an older version.
 * Exports: sharedPart, takeIn, cleanDemons, replaceShared, buildText.
 * Careful: `theirs` was written by another browser. cleanPlace() lets only well-formed values through, and
 *   everything else about the world (name, land, rules, inventions) is always the owner's.
 */
import { DIMENSIONS } from '../data/dimensions.js';
import { CREATURES } from '../data/creatures.js';
import { DEMON_SECONDS } from '../data/effects.js';

const WORLD_FIELDS = [
  ...['name', 'terrain', 'mode', 'seed', 'size', 'school', 'schoolHoles', 'custom', 'weapons', 'time'],
  ...['where', 'claims', 'revoked', 'gloom', 'demons', 'ranked', 'castles'],
];
const PLACE_FIELDS = ['edits', 'chests', 'moss', 'mobs'];

const pickFields = (from, fields) =>
  Object.fromEntries(fields.filter((key) => from[key] !== undefined).map((key) => [key, from[key]]));
const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const list = (value) => (Array.isArray(value) ? value : []);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Every dimension with something in it: [[key, place]]. */
const placesOf = (world) => [
  ['home', world],
  ...Object.entries(world.dims || {}).filter(([key]) => key !== 'home' && Object.hasOwn(DIMENSIONS, key)),
];

function placeIn(world, key) {
  if (key === 'home') {
    return world;
  }
  world.dims = world.dims || {};
  world.dims[key] = world.dims[key] || {};
  return world.dims[key];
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
    placesOf(shared).map(([key, place]) => [key, place.edits, place.chests, place.moss?.c]),
    ...['claims', 'where', 'custom', 'school', 'castles'].map((field) => shared[field]),
  ]);

function cleanChests(chests) {
  const good = {};
  for (const [index, items] of Object.entries(isObject(chests) ? chests : {})) {
    if (/^\d+$/.test(index) && Array.isArray(items)) {
      good[index] = items
        .filter((item) => Array.isArray(item) && /^[bwam]:[\w -]{1,40}$/.test(item[0]) && item[1] > 0)
        .slice(0, 60)
        .map(([key, amount]) => [key, Math.min(Math.floor(amount) || 1, 9999)]);
    }
  }
  return good;
}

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

/** Change `mine`, the owner's world record, into one with everything that friends did to `base`. */
export function takeIn(mine, base, theirs) {
  const editsOf = (place) => new Map(list(place?.edits));
  const chestsOf = (place) => new Map(Object.entries(place?.chests || {}));
  for (const [key, theirPlace] of placesOf(theirs)) {
    const place = placeIn(mine, key);
    const basePlace = key === 'home' ? base : base.dims?.[key];
    const clean = cleanPlace(theirPlace);
    place.edits = [...mergeMaps(editsOf(basePlace), editsOf(place), editsOf(clean))];
    place.chests = Object.fromEntries(mergeMaps(chestsOf(basePlace), chestsOf(place), chestsOf(clean)));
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
  Object.assign(world, pickFields(shared, WORLD_FIELDS), pickFields(shared, PLACE_FIELDS));
  for (const key of Object.keys(world.dims || {})) {
    PLACE_FIELDS.forEach((field) => delete world.dims[key][field]);
  }
  for (const [key, place] of placesOf(shared).slice(1)) {
    Object.assign(placeIn(world, key), pickFields(place, PLACE_FIELDS));
  }
}
