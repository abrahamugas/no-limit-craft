/*
 * Crafting.
 *
 * What: turning a piece of wood into a crafting table, and what a filled table makes.
 * How: the table holds nine item keys (or null), left to right and top to bottom. findRecipe() cuts the
 *   empty edges off and compares what is left with the shapes in data/recipes.js. Items stay in the
 *   player's bag until craft() uses them up, so closing the table never loses anything.
 *   makeTable() is asked by use() in player/tools.js. Only wood that somebody put down and that touches no
 *   other wood turns into a table, so trees, log walls and pillars stay what they are.
 * Exports: SPOTS, itemsOwned, materialKeys, canFill, fillFor, findRecipe, craft, makeTable.
 * Careful: creative and spectator mode have endless blocks, but spark ore always has to be real. That is
 *   why this doesn't use spendItem() alone.
 */
import { P, W } from '../core/state.js';
import { tone } from '../core/audio.js';
import { BLOCKS, LOG, CRAFTTABLE, SPARKORE } from '../data/blocks.js';
import { MATERIALS, RECIPES } from '../data/recipes.js';
import { setBlocks } from '../world/edits.js';
import { getBlock, voxelIndex } from '../world/voxels.js';
import { burst } from '../entities/particles.js';
import { say } from '../ui/log.js';
import { drawHud } from '../ui/hud.js';
import { gainItem, isInfinite, itemName, spendItem } from './inventory.js';

const SIZE = 3;
export const SPOTS = SIZE * SIZE;
const ALWAYS_COUNTED = ['b:' + SPARKORE];

const isEndless = (key) => isInfinite() && !ALWAYS_COUNTED.includes(key);

/** How many the player can put on the table. */
export const itemsOwned = (key) => (isEndless(key) ? Infinity : P.inv[key] || 0);

/** Every item that is part of some recipe and that the player has. */
export const materialKeys = () =>
  [...new Set(Object.values(MATERIALS).flat())].filter((key) => itemsOwned(key) > 0);

function countItems(spots) {
  const counts = new Map();
  for (const key of spots.filter(Boolean)) {
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

/** Does the player have everything that lies on the table? */
export const canFill = (spots) => [...countItems(spots)].every(([key, amount]) => itemsOwned(key) >= amount);

/** The recipe's shape on the table: nine letters, or null for an empty spot. Small shapes go in the middle. */
function lettersOf({ rows }) {
  const spots = Array(SPOTS).fill(null);
  const top = Math.floor((SIZE - rows.length) / 2);
  const left = Math.floor((SIZE - rows[0].length) / 2);
  rows.forEach((row, y) =>
    [...row].forEach((letter, x) => {
      spots[(top + y) * SIZE + left + x] = letter === '.' ? null : letter;
    }),
  );
  return spots;
}

/** The nine items a recipe needs. Where several fit, the first one the player still has enough of. */
export function fillFor(recipe) {
  const used = {};
  return lettersOf(recipe).map((letter) => {
    if (!letter) {
      return null;
    }
    const fitting = MATERIALS[letter];
    const key = fitting.find((option) => itemsOwned(option) > (used[option] || 0)) || fitting[0];
    used[key] = (used[key] || 0) + 1;
    return key;
  });
}

/** The filled part of the table as rows of item keys, without the empty rows and columns around it. */
function trimmed(spots) {
  const filled = spots.map((key, i) => (key ? i : -1)).filter((i) => i >= 0);
  const xs = filled.map((i) => i % SIZE);
  const ys = filled.map((i) => Math.floor(i / SIZE));
  const rows = [];
  for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
    rows.push(spots.slice(y * SIZE + Math.min(...xs), y * SIZE + Math.max(...xs) + 1));
  }
  return rows;
}

const mirrored = (rows) => rows.map((row) => [...row].reverse());
const turned = (rows) => rows[0].map((_, x) => rows.map((row) => row[x]));

function sameShape(items, shape) {
  return (
    items.length === shape.length &&
    items[0].length === shape[0].length &&
    items.every((row, y) =>
      row.every((key, x) => (key ? MATERIALS[shape[y][x]]?.includes(key) : shape[y][x] === '.')),
    )
  );
}

/** What the nine spots make, or null. */
export function findRecipe(spots) {
  if (!spots.some(Boolean)) {
    return null;
  }
  const items = trimmed(spots);
  return (
    RECIPES.find(
      ({ rows, turns }) =>
        sameShape(items, rows) ||
        sameShape(mirrored(items), rows) ||
        (turns && sameShape(turned(items), rows)),
    ) || null
  );
}

/** Use up what lies on the table and hand over the result. Returns the recipe, or null if nothing was made. */
export function craft(spots) {
  const recipe = findRecipe(spots);
  if (!recipe || !canFill(spots)) {
    return null;
  }
  for (const [key, amount] of countItems(spots)) {
    if (!isInfinite()) {
      spendItem(key, amount);
    } else if (!isEndless(key)) {
      P.inv[key] -= amount;
      if (P.inv[key] <= 0) {
        delete P.inv[key];
        P.bar = P.bar.map((held) => (held === key ? null : held));
      }
      drawHud();
    }
  }
  gainItem(recipe.key, recipe.amount);
  tone(520, 0.18, 'triangle', 880);
  say(`You made ${recipe.amount > 1 ? recipe.amount + ' ' : 'a '}${itemName(recipe.key)}.`);
  return recipe;
}

const NEIGHBOURS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

/**
 * Turn the wood a ray cast found into a crafting table. False when it is not that kind of wood, or when the
 * player holds another block, which they want to put against it.
 */
export function makeTable({ x, y, z, b }, itemKey) {
  const index = voxelIndex(x, y, z);
  const holdsOther = itemKey && itemKey !== 'b:' + LOG && 'bam'.includes(itemKey[0]);
  if (b !== LOG || holdsOther || !W.edits.has(index) || W.moss.has(index)) {
    return false;
  }
  if (NEIGHBOURS.some(([dx, dy, dz]) => getBlock(x + dx, y + dy, z + dz) === LOG)) {
    return false;
  }
  setBlocks([[index, CRAFTTABLE]]);
  burst(new THREE.Vector3(x + 0.5, y + 1, z + 0.5), [BLOCKS[LOG].c, BLOCKS[LOG].top], 16, 2.5);
  tone(240, 0.16, 'triangle', 420);
  say('A crafting table! Right click it to craft.');
  return true;
}
