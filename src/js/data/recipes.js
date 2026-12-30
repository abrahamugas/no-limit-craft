/*
 * What the crafting table makes, and the creative starter hotbar.
 *
 * What: the shape of every craftable thing on the 3 x 3 crafting spots, and what a new creative world
 *   starts with.
 * How: a recipe is { key, amount, rows, turns }. `key` is the result's item key ("b:<block id>",
 *   "w:<weapon key>" or "a:<suit key>"). Each letter in `rows` is one item, see MATERIALS, and "." is an
 *   empty spot. A shape smaller than 3 x 3 works anywhere on the table and every shape works mirrored.
 *   With `turns` it also works on its side.
 *   player/crafting.js compares a filled table with these, ui/crafting-screen.js shows them.
 * Exports: MATERIALS, RECIPES, STARTER_ITEMS.
 * Careful: two recipes must never have the same shape, also not mirrored or on their side. tests/crafting.mjs
 *   checks that.
 */
import {
  PLANK,
  LOG,
  DOOR,
  CHEST,
  PRIVATECHEST,
  STORAGE,
  LEAF,
  STONE,
  CRYSTAL,
  GOLD,
  GLASS,
  SAND,
  BRICK,
  SOIL,
  LAMP,
  BOING,
  TICKLE,
  SPARKORE,
} from './blocks.js';

/** Letter in a shape -> the item keys that fit there, the usual one first. */
export const MATERIALS = {
  T: ['b:' + LOG],
  P: ['b:' + PLANK],
  /** Any wood. */
  W: ['b:' + LOG, 'b:' + PLANK],
  S: ['b:' + STONE],
  L: ['b:' + LEAF],
  C: ['b:' + CRYSTAL],
  G: ['b:' + GOLD],
  A: ['b:' + SAND],
  O: ['b:' + SOIL],
  K: ['b:' + SPARKORE],
  H: ['b:' + CHEST, 'b:' + STORAGE],
};

const recipe = (key, amount, shape, options = {}) => ({ key, amount, rows: shape.split('/'), ...options });

export const RECIPES = [
  recipe('w:sparksword', 1, 'K/K/K', { turns: 1 }),
  recipe('w:sparkspear', 1, '..K/.K./K..'),
  recipe('w:sparkpick', 1, 'KKK/.W./.W.'),
  recipe('b:' + PLANK, 4, 'T'),
  recipe('b:' + DOOR, 1, 'PP/PP'),
  recipe('b:' + CHEST, 1, 'PPP/PPP'),
  recipe('b:' + PRIVATECHEST, 1, 'GGG/GHG/GGG'),
  recipe('w:club', 1, 'P/P/P', { turns: 1 }),
  recipe('w:bow', 1, 'PPL/P.L/PPL'),
  recipe('w:sword', 1, 'S/S/S', { turns: 1 }),
  recipe('w:axe', 1, 'SSS/SPS/.P.'),
  recipe('w:hammer', 1, 'SSS/SSS/.P.'),
  recipe('a:bark', 1, 'T.T/TTT/.T.'),
  recipe('a:slate', 1, 'SSS/SSS/S.S'),
  recipe('a:star', 1, 'C.C/CCC/CCC'),
  recipe('a:max', 1, 'CGC/GCG/CGC'),
  recipe('b:' + GLASS, 2, 'AA'),
  recipe('b:' + BRICK, 2, 'OO'),
  recipe('b:' + LAMP, 2, 'C'),
  recipe('b:' + BOING, 1, 'LPL/LPL'),
  recipe('b:' + TICKLE, 1, 'LLL/P.P/LLL'),
];

export const STARTER_ITEMS = [
  'w:sword',
  'w:bow',
  'b:' + PLANK,
  'b:' + GLASS,
  'b:' + DOOR,
  'b:' + BOING,
  'b:' + TICKLE,
  'm:zombie',
  'a:max',
];
