/*
 * How big something is built.
 *
 * What: the sizes to choose from, the words that mean them ("giant", "super mega giant", "10 times bigger"), and
 *   making a list of blocks bigger or smaller.
 * How: a size is a factor, 1 for normal. sizeFrom() reads it from typed words. The words go up in steps: big, giant,
 *   colossal, biggest. Saying more than one of them, or "super" and "really" before one, goes a step further.
 *   resizeCells() repeats or merges blocks, so everything grows in all three directions, walls and doorways too.
 *   largest() tries the wanted size and goes down until it fits under the sky and has at most MOST_BLOCKS.
 *   buildingLevel() says how high to put it.
 * Exports: SIZES, MOST_BLOCKS, sizeFrom, stripSize, sizedName, cellKey, resizeCells, buildingLevel, largest.
 * Careful: every block of a build is saved with the world and sent to friends, which is what MOST_BLOCKS is for.
 *   A cell is [x, y, z, block], and block 0 clears the cell.
 */
import { BLOCKS } from '../data/blocks.js';
import { groundY } from '../world/voxels.js';

export const SIZES = [
  { name: 'Small', scale: 0.6 },
  { name: 'Normal', scale: 1 },
  { name: 'Big', scale: 1.4 },
  { name: 'Giant', scale: 2 },
  { name: 'Colossal', scale: 3 },
  { name: 'Biggest', scale: 4 },
];
const NORMAL = 1;
const TOP = SIZES.length - 1;

export const MOST_BLOCKS = 30000;

const AS_BIG_AS =
  'as (?:big|large|huge|tall) as (?:possible|it gets|it can(?: be)?|you can|an? (?:mountain|planet|city|world))';
const SIZED = '(?:planet|world|mountain|titan|city|sky)[- ]?sized?';
const TIMES = '(\\d+) ?(?:x|times) (?:as )?(?:big|bigger|large|larger|tall|taller|the size)(?: as)?';
/** [step in SIZES, words], the biggest first. */
const STEPS = [
  [5, `${AS_BIG_AS}|${SIZED}|biggest|largest|infinite|endless`],
  [4, 'colossal|gigantic|gargantuan|humongous|ginormous|monumental|monstrous'],
  [3, 'giant|huge|massive|enormous|mega|immense'],
  [2, 'big|bigger|large|larger|tall|taller'],
  [0, 'small|smaller|tiny|little|mini'],
].map(([step, words]) => ({ step, words, pattern: new RegExp(`\\b(?:${words})\\b`, 'g') }));
const ANY = STEPS.map(({ words }) => words).join('|');
const STRONGER = '(?:super|ultra|extra|really|very|so|even)';
const STRONGER_SIZE = new RegExp(`\\b((?:${STRONGER} )+)(?=${ANY})`, 'g');
const TIMES_BIGGER = new RegExp(`\\b${TIMES}\\b`);
const SIZE_WORDS = new RegExp(`\\b(?:${TIMES}|(?:${STRONGER} )*(?:${ANY})(?: than)?)\\b`, 'g');

/** The factor that the words ask for, or 0 when they say nothing about size. */
export function sizeFrom(text) {
  const words = text.toLowerCase().replace(/[,!]/g, ' ').replace(/\s+/g, ' ');
  const times = words.match(TIMES_BIGGER);
  if (times) {
    return Math.min(SIZES[TOP].scale, Math.max(1, +times[1]));
  }
  let said = 0;
  let highest = null;
  for (const { step, pattern } of STEPS) {
    const count = (words.match(pattern) || []).length;
    // "a giant little house" is giant.
    if (count && !(step < NORMAL && said)) {
      said += count;
      highest ??= step;
    }
  }
  if (highest === null) {
    return 0;
  }
  if (highest < NORMAL) {
    return SIZES[highest].scale;
  }
  const stronger = (words.match(STRONGER_SIZE) || []).join('').split(' ').filter(Boolean).length;
  return SIZES[Math.min(TOP, highest + said - 1 + stronger)].scale;
}

/** The words without those for a size. */
export const stripSize = (text) =>
  text.replace(new RegExp(SIZE_WORDS, 'gi'), ' ').replace(/\s+/g, ' ').trim();

/** "A snow castle" becomes "A giant snow castle". */
export function sizedName(name, scale) {
  const { name: size } = [...SIZES].reverse().find((one) => one.scale <= scale + 0.01) || SIZES[0];
  if (size === 'Normal' || !/^An? /.test(name)) {
    return name;
  }
  return size === 'Biggest'
    ? name.replace(/^An? /, 'The biggest ')
    : name.replace(/^An? /, `A ${size.toLowerCase()} `);
}

/** A number for a cell of a design, faster than text for tens of thousands of them. */
export const cellKey = (x, y, z) => (x + 2048) * 16777216 + (y + 2048) * 4096 + (z + 2048);

/** The same thing, `factor` times as big around the middle of its floor. */
export function resizeCells(cells, factor) {
  if (factor === 1) {
    return [...cells];
  }
  if (factor < 1) {
    return shrinkCells(cells, factor);
  }
  const across = (n) => [Math.ceil((n - 0.5) * factor), Math.ceil((n + 0.5) * factor)];
  const result = [];
  for (const [x, y, z, block] of cells) {
    const [x0, x1] = across(x);
    const [z0, z1] = across(z);
    const [y0, y1] = [Math.ceil(y * factor), Math.ceil((y + 1) * factor)];
    // A door is always two blocks high. Something bigger gets an open doorway.
    const now = BLOCKS[block]?.door ? 0 : block;
    for (let tx = x0; tx < x1; tx++) {
      for (let ty = y0; ty < y1; ty++) {
        for (let tz = z0; tz < z1; tz++) {
          result.push([tx, ty, tz, now]);
        }
      }
    }
  }
  return result;
}

/** Several cells become one. It is filled when at least half of them are, so that thin walls stay. */
function shrinkCells(cells, factor) {
  const merged = new Map();
  for (const [x, y, z, block] of cells) {
    const cell = [Math.round(x * factor), Math.floor(y * factor), Math.round(z * factor)];
    const key = cellKey(...cell);
    const found = merged.get(key) || { cell, blocks: [] };
    found.blocks.push(block);
    merged.set(key, found);
  }
  return [...merged.values()].map(({ cell, blocks }) => {
    const solid = blocks.filter(Boolean);
    return [...cell, solid.length * 2 >= blocks.length ? solid[0] : 0];
  });
}

/** Further than this above or below the ground, builds appear at your own height. */
const FAR_FROM_GROUND = 70;

/** The height to build at in this column for somebody at `p`: on the ground, or level with them when that is far away. */
export function buildingLevel(x, z, p) {
  const ground = groundY(x, z);
  const isFar = ground < 1 || p.y < 0 || Math.abs(p.y - ground) > FAR_FROM_GROUND;
  return isFar ? Math.floor(p.y + 0.1) : ground;
}

/**
 * make(scale) returns something with `cells`, or null. Returns { made, scale } for the biggest scale up to `wanted` that
 * is at most `room` blocks high. Normal size is always allowed.
 */
export function largest(wanted, room, make) {
  let scale = wanted;
  for (;;) {
    const made = make(scale);
    if (!made?.cells || scale <= 1) {
      return { made, scale };
    }
    let top = 0;
    let solid = 0;
    for (const [, y, , block] of made.cells) {
      if (block) {
        top = Math.max(top, y + 1);
        solid++;
      }
    }
    if (top <= room && solid <= MOST_BLOCKS) {
      return { made, scale };
    }
    const shrink = Math.min(Math.max(0, room) / top, Math.sqrt(MOST_BLOCKS / solid), 0.96);
    scale = Math.max(1, Math.floor(scale * shrink * 20) / 20);
  }
}
