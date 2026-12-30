/*
 * Which PowerSchool a world has.
 *
 * What: worlds from before teachers came have a small school. This gives them the big one, without touching
 *   anything that players built.
 * How: a world record has `school`, 1 for the small school, 2 for the big one and 3 for the big one
 *   with a basement, 4 the one with a class under the entrance hall as well, 5 the one with a class beside that; new worlds start with 5. The
 *   first time an older world opens, chooseSchool() looks for changed blocks where the big school would stand:
 *     nothing there         it gets the big school. Doors left open and fruit picked in older versions don't count.
 *     somebody built there  it keeps the small school, and the player hears how to change that.
 *   Version 3 adds a basement and versions 4 and 5 a class in it each. A world with version 2, 3 or 4 gets what it misses the same way:
 *   by itself, unless somebody dug or built down there.
 *   "make the powerschool bigger" calls growSchool(): every block that somebody placed stays exactly where it is,
 *   and the holes somebody dug are put aside in world.schoolHoles, so that they don't cut the new building open.
 *   shrinkSchool() brings the small school and the holes back.
 * Exports: chooseSchool, growSchool, shrinkSchool.
 * Careful: these change the saved record only. session.js loads the world again afterwards.
 */
import { BIG_WORLD } from '../core/constants.js';
import { BLOCKS, CHEST } from '../data/blocks.js';
import { CIRCLE, MAIN, STOREY, VAULT, WING } from './landmarks/big-school-plan.js';
import { SCHOOL_VERSION, sitesFor, siteEdge } from './sites.js';

/** The land changes up to 12 blocks around a site, and trees reach a little further. */
const AROUND = 15;
const FRONT_DOOR = [192.5, 17.2, 206.5];

const schoolOf = (version) => sitesFor(true, 'home', version).find((site) => site.type === 'school');
const isInTheWay = (x, z, margin = AROUND) =>
  [1, SCHOOL_VERSION].some((version) => siteEdge(schoolOf(version), x, z) < margin);

/** Positions in a saved list count in big-world cells, because small worlds have no school. */
function inSchoolArea(index) {
  const side = BIG_WORLD[0];
  // Higher numbers are cells of the land around the middle.
  return index < side * side * BIG_WORLD[1] && isInTheWay(index % side, Math.floor(index / side) % side);
}

/** Changes that nobody would miss: doors that were opened, and fruit that was picked from the school's trees. */
function isUnimportant([index, block]) {
  const side = BIG_WORLD[0];
  const y = Math.floor(index / side / side);
  const z = Math.floor(index / side) % side;
  const small = schoolOf(1);
  const atFruitTrees = !block && y === small.y + 3 && z === small.z - 19;
  const atDoor = !!BLOCKS[block]?.door && z === small.z - 11 && index % side === small.x;
  return atFruitTrees || atDoor;
}

/** Saved creatures are [key, x, y, z, ...]. */
function putOutside(mob) {
  [mob[1], mob[2], mob[3]] = [FRONT_DOOR[0] - 12 + Math.random() * 24, FRONT_DOOR[1], FRONT_DOOR[2] - 5];
}

/** Keep chests that hold something, and bring creatures and the player out of the walls. */
function makeRoom(world) {
  const edits = new Map(world.edits || []);
  const used = [
    ...Object.entries(world.chests || {}).filter(([, items]) => items?.length),
    ...Object.entries(world.kept || {}),
  ];
  for (const [index] of used) {
    if (inSchoolArea(+index) && !edits.has(+index)) {
      edits.set(+index, CHEST);
    }
  }
  world.edits = [...edits];
  const walled = (x, y, z) => y < 64 && siteEdge(schoolOf(world.school), x, z) < 1;
  if (world.pos && walled(...world.pos)) {
    world.pos = [...FRONT_DOOR];
  }
  for (const mob of world.mobs || []) {
    if (walled(mob[1], mob[2], mob[3])) {
      putOutside(mob);
    }
  }
}

/** Where the newest school differs from an older one, always in the basement: all of it, or rooms in the wing. */
const roomInWing = ({ x0, x1 }) => [x0 - 1, 0, x1 + 1, WING[3] + 1];
const PARTS = {
  2: [MAIN, WING],
  3: [roomInWing(VAULT), roomInWing(CIRCLE)],
  4: [roomInWing(CIRCLE)],
};
const lacksCellarPart = (world) => Object.hasOwn(PARTS, world.school);
const cellarTest = (version) => {
  const { x: left, y: ground, z: front } = schoolOf(SCHOOL_VERSION);
  const parts = PARTS[version];
  return (x, y, z) =>
    y >= ground - STOREY - 1 &&
    y < ground &&
    parts.some(
      ([x0, z0, x1, z1]) =>
        x >= left + x0 - 1 && x <= left + x1 + 1 && z >= front + z0 - 1 && z <= front + z1 + 1,
    );
};

/** Is a position in a saved list in the part that a world of this version doesn't have yet? */
function newPartTest(version) {
  const inPart = cellarTest(version);
  const side = BIG_WORLD[0];
  return (index) => inPart(index % side, Math.floor(index / side / side), Math.floor(index / side) % side);
}

/** From version 2, 3 or 4: only the basement changes, so everything above it is left alone. */
function addCellar(world) {
  const inCellar = cellarTest(world.school);
  const isNewPart = newPartTest(world.school);
  const edits = world.edits || [];
  const isHole = ([index, block]) => !block && isNewPart(index);
  world.schoolHoles = [...(world.schoolHoles || []), ...edits.filter(isHole)];
  world.edits = edits.filter((edit) => !isHole(edit));
  world.school = SCHOOL_VERSION;
  if (world.pos && inCellar(...world.pos.map(Math.floor))) {
    world.pos = [...FRONT_DOOR];
  }
  for (const mob of world.mobs || []) {
    if (inCellar(...mob.slice(1, 4).map(Math.floor))) {
      putOutside(mob);
    }
  }
}

function chooseCellar(world) {
  const isNewPart = newPartTest(world.school);
  /** What is new: [when it was added, what a world where somebody dug there can have]. */
  const [added, possible] = {
    2: [
      'The PowerSchool has a basement now, with five new classes. Take the stairs down, or use a class board.',
      'a basement with five new classes',
    ],
    3: [
      'The PowerSchool has two new classes in the basement: Singularity and Alchemy.',
      'two new classes in the basement',
    ],
    4: [
      'The PowerSchool has a new class: Alchemy, in the basement at the foot of the stairs.',
      'a new class in the basement',
    ],
  }[world.school];
  const used = [...(world.edits || []), ...(world.moss?.c || [])].some(([index]) => isNewPart(index));
  if (!used) {
    addCellar(world);
    return added;
  }
  if (world.schoolAsked === SCHOOL_VERSION) {
    return '';
  }
  world.schoolAsked = SCHOOL_VERSION;
  return `The PowerSchool can have ${possible}. You built down there, so nothing changed. Say: make the powerschool bigger`;
}

/** Decide once for an older world. Returns a message for the player, or an empty text. */
export function chooseSchool(world) {
  if (lacksCellarPart(world)) {
    return chooseCellar(world);
  }
  if (world.school || !world.size || world.size[0] < BIG_WORLD[0]) {
    return '';
  }
  const near = (world.edits || []).filter(([index]) => inSchoolArea(index));
  if (near.some((edit) => !isUnimportant(edit)) || world.moss?.c?.some(([index]) => inSchoolArea(index))) {
    world.school = 1;
    return 'There is a much bigger PowerSchool with teachers now. You built near yours, so it stayed as it is. Say: make the powerschool bigger';
  }
  world.edits = (world.edits || []).filter(([index]) => !inSchoolArea(index));
  world.school = SCHOOL_VERSION;
  makeRoom(world);
  return 'The PowerSchool is much bigger now, and every class has a teacher. Go and say hello!';
}

export function growSchool(world) {
  if (lacksCellarPart(world)) {
    addCellar(world);
    return;
  }
  const holes = (world.edits || []).filter(([index, block]) => !block && inSchoolArea(index));
  const aside = new Set(holes.map(([index]) => index));
  world.schoolHoles = holes;
  world.edits = (world.edits || []).filter(([index]) => !aside.has(index));
  world.school = SCHOOL_VERSION;
  makeRoom(world);
}

export function shrinkSchool(world) {
  const edits = new Map(world.edits || []);
  for (const [index, block] of world.schoolHoles || []) {
    if (!edits.has(index)) {
      edits.set(index, block);
    }
  }
  delete world.schoolHoles;
  world.edits = [...edits];
  world.school = 1;
  makeRoom(world);
}
