/*
 * Builds the way somebody describes them.
 *
 * What: puts what was asked for first ("build an igloo") and the description that is typed after the punch ("blue, with
 *   3 chest rooms") together into something to build.
 * How: describedMaker(base, words, matter, usual) returns make(scale) for holdDesign() in player/snow-building.js, with
 *     make.fits    draws it for a selected space (only with rooms)
 *     make.wish    what was understood (commands/castle-words.js)
 *     make.rooms   the style of commands/castle-plan.js, or null when the build has no rooms
 *   Castles always have rooms. Houses, igloos, pyramids and towers get them when somebody asks for floors or rooms.
 *   Everything else is the design that `usual(scale)` gives, and dress() changes its colors and puts chests into it.
 *   aboutPlan() says what it is going to be, for the box, and notesFor() what the game can't do.
 * Exports: describedMaker, aboutPlan, notesFor.
 * Careful: chests of builds always start empty: dress() swaps every CHEST for a STORAGE chest. With a power everything
 *   is made of its own material, so colors only count for ordinary blocks.
 */
import { BLOCKS, CHEST, isChest } from '../data/blocks.js';
import { boundsOf, cellKey, sizeFrom } from './build-size.js';
import { blockFor } from './castle-materials.js';
import {
  BIGGEST_CASTLE,
  chestFor,
  describePlan,
  designInBox,
  listOf,
  nameOfRoom,
  roomDesign,
  styleOf,
} from './castle-plan.js';
import { castleWish, joinWishes } from './castle-words.js';

const USUAL_CHESTS = 1;

/** Free places on a floor inside, lowest first; under a roof before those in the open. */
function placesInside(cells) {
  const blocks = new Map(cells.map(([x, y, z, block]) => [cellKey(x, y, z), block]));
  const heights = new Map();
  for (const [x, y, z, block] of cells) {
    if (block) {
      const key = cellKey(x, 0, z);
      heights.set(key, Math.max(heights.get(key) ?? -Infinity, y));
    }
  }
  const isSolid = (x, y, z) => {
    const block = BLOCKS[blocks.get(cellKey(x, y, z))];
    return !!block && !block.soft;
  };
  const places = [];
  for (const [x, y, z, block] of cells) {
    // Under y 0 there is ground.
    const isFree = !block && y >= 0 && (y === 0 ? blocks.get(cellKey(x, -1, z)) !== 0 : isSolid(x, y - 1, z));
    if (isFree && blocks.get(cellKey(x, y + 1, z)) === 0) {
      const walls = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].filter(([dx, dz]) => isSolid(x + dx, y, z + dz)).length;
      const isUnderRoof = (heights.get(cellKey(x, 0, z)) ?? -1) > y;
      places.push({
        cell: [x, y, z],
        worth: (isUnderRoof ? 10 : 0) + Math.min(walls, 2) * 2 - y * 0.1 + z * 0.01,
      });
    }
  }
  return places.sort((a, b) => b.worth - a.worth).map(({ cell }) => cell);
}

/** The design with the colors and chests of the wish. */
function dress(design, wish, matter) {
  if (!design?.cells) {
    return design;
  }
  const chest = chestFor(wish);
  const change = new Map([[CHEST, chest]]);
  if (matter === 'plain') {
    const counts = new Map();
    for (const [, , , block] of design.cells) {
      const { glow, soft, box, door, trap, pat } = BLOCKS[block] || {};
      if (block && !glow && !soft && !box && !door && !trap && pat !== 'pane') {
        counts.set(block, (counts.get(block) || 0) + 1);
      }
    }
    const [main, second] = [...counts].sort((a, b) => b[1] - a[1]).map(([block]) => block);
    const { wall, roof, floor, tower } = wish.colors;
    if (main && wall) {
      change.set(main, blockFor('wall', wall, main));
    }
    const other = roof || floor || tower;
    if (second && other) {
      change.set(second, blockFor('roof', other, second));
    } else if (main && other && !wall) {
      change.set(main, blockFor('roof', other, main));
    }
  }
  const cells = design.cells.map(([x, y, z, block]) => [x, y, z, change.get(block) ?? block]);
  if (wish.wantsChests || wish.rooms.some(({ kind }) => kind === 'chest')) {
    const had = cells.filter(([, , , block]) => isChest(block)).length;
    const wanted = (wish.chests || USUAL_CHESTS) - had;
    let places = placesInside(cells).slice(0, Math.max(0, wanted));
    if (places.length < wanted) {
      // Nothing to walk into: a row in front of it.
      const front = boundsOf(cells).from[2] - 2;
      const missing = wanted - places.length;
      const across = Math.min(missing, 9);
      places = [
        ...places,
        ...Array.from({ length: missing }, (_, i) => [
          (i % across) - Math.floor(across / 2),
          0,
          front - 2 * Math.floor(i / across),
        ]),
      ];
    }
    const byPlace = new Map(cells.map((cell) => [cellKey(...cell), cell]));
    for (const [x, y, z] of places) {
      byPlace.set(cellKey(x, y, z), [x, y, z, chest]);
    }
    return { ...design, cells: [...byPlace.values()].sort((a, b) => a[1] - b[1]) };
  }
  return { ...design, cells };
}

/** Everything is snow until here. `turnInto(design)` makes something else of it, such as plants. */
export function describedMaker(base, words, matter, usual, turnInto = (design) => design) {
  const text = base.toLowerCase();
  const wish = joinWishes(castleWish(text), castleWish(words));
  // "build an igloo of ice": what the thing itself is called says nothing about its walls.
  const style = styleOf(text);
  const asksForRooms = wish.floors > 0 || wish.rooms.length > 0;
  // Alchemy pays for every block with one out of the ground, so it only makes big things when asked.
  const isRoomy = !!style && (asksForRooms || (style === 'castle' && matter !== 'alchemy'));
  if (isRoomy && wish.wantsChests && !wish.rooms.some(({ kind }) => kind === 'chest')) {
    wish.rooms.unshift({ kind: 'chest' });
  }
  const own = matter === 'plain' ? 'plain' : 'snow';
  const make = isRoomy
    ? (scale) => turnInto(roomDesign(style, wish, scale, own))
    : (scale) => dress(usual(scale), wish, matter);
  if (isRoomy) {
    make.fits = ([wide, tall, deep]) => turnInto(designInBox(style, wish, wide, deep, tall, own));
    make.most = BIGGEST_CASTLE;
  }
  make.rooms = isRoomy ? style : null;
  make.wish = wish;
  make.scale = sizeFrom(text) || 0;
  make.matter = matter;
  return make;
}

/** What it is going to be, in a sentence. */
export function aboutPlan({ rooms, wish, matter }, scale = 1) {
  const parts = [];
  if (rooms) {
    parts.push(describePlan(rooms, wish, scale).text);
  } else if (wish.wantsChests || wish.rooms.some(({ kind }) => kind === 'chest')) {
    const count = wish.chests || USUAL_CHESTS;
    parts.push(`With ${count} ${wish.isPrivate ? 'private ' : ''}chest${count > 1 ? 's' : ''}.`);
  }
  const colors = Object.entries(wish.colors).filter(() => matter === 'plain');
  if (colors.length) {
    const names = {
      wall: 'walls',
      roof: 'roof',
      tower: 'towers',
      floor: 'floors',
      glass: 'windows',
      carpet: 'carpets',
    };
    const looks = {
      wall: 'wall',
      tower: 'wall',
      roof: 'roof',
      floor: 'floor',
      glass: 'glass',
      carpet: 'carpet',
    };
    parts.push(
      `${colors.map(([part, words]) => `${names[part]}: ${BLOCKS[blockFor(looks[part], words, 1)].n.toLowerCase()}`).join(', ')}.`,
    );
  }
  if (rooms && wish.moat) {
    parts.push(`Around it a moat of ${wish.moat}.`);
  }
  return parts.map((part) => part[0].toUpperCase() + part.slice(1)).join(' ');
}

/** What the game has to say about a wish: everything it can't do. */
export function notesFor({ rooms, wish, matter }, scale = 1) {
  const notes = [];
  if (wish.filled) {
    notes.push('Chests always start empty. You can put your own things in.');
  }
  if (rooms) {
    const { left } = describePlan(rooms, wish, scale);
    if (left.length) {
      const names = [...new Set(left.map(nameOfRoom))];
      notes.push(`There is no room for ${listOf(names.map((name) => `another ${name}`))}.`);
    }
  } else if (wish.floors || wish.rooms.some(({ kind }) => kind !== 'chest')) {
    notes.push('I can put rooms into castles, houses, igloos, towers and pyramids.');
  }
  if (wish.isPrivate && !BLOCKS.some((block) => block?.n === 'Private chest')) {
    notes.push('There are no private chests yet, so these are regular ones.');
  }
  if (matter !== 'plain' && Object.keys(wish.colors).length) {
    notes.push('With a power it is always made of what the power is made of.');
  }
  if (wish.unknown.length) {
    notes.push(
      `I don\u2019t know how to do ${listOf(
        wish.unknown.slice(0, 3).map((words) => `\u201c${words}\u201d`),
        'or',
      )}.`,
    );
  }
  return notes;
}
