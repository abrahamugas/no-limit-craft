/*
 * Survival crafting recipes and the creative starter hotbar.
 *
 * What: what can be crafted in survival mode, and what a new creative world starts with.
 * How: a recipe is [result item key, amount made, { ingredient item key: amount needed }].
 *   Item keys are "b:<block id>", "w:<weapon key>", "a:<suit key>" or "m:<creature key>".
 *   An ingredient amount of 0 is ignored (it neither blocks crafting nor is listed).
 * Exports: RECIPES, STARTER_ITEMS.
 */
import {
  PLANK,
  LOG,
  DOOR,
  CHEST,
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
  GOO,
  TICKLE,
} from './blocks.js';

export const RECIPES = [
  ['b:' + PLANK, 4, { ['b:' + LOG]: 1 }],
  ['b:' + DOOR, 1, { ['b:' + PLANK]: 4 }],
  ['b:' + CHEST, 1, { ['b:' + PLANK]: 6 }],
  ['w:club', 1, { ['b:' + PLANK]: 3 }],
  ['w:bow', 1, { ['b:' + PLANK]: 4, ['b:' + LEAF]: 3 }],
  ['w:sword', 1, { ['b:' + PLANK]: 1, ['b:' + STONE]: 4 }],
  ['w:axe', 1, { ['b:' + PLANK]: 2, ['b:' + STONE]: 5 }],
  ['w:hammer', 1, { ['b:' + PLANK]: 2, ['b:' + STONE]: 12 }],
  ['a:bark', 1, { ['b:' + LOG]: 6 }],
  ['a:slate', 1, { ['b:' + STONE]: 20 }],
  ['a:star', 1, { ['b:' + CRYSTAL]: 10 }],
  ['a:max', 1, { ['b:' + CRYSTAL]: 20, ['b:' + GOLD]: 10 }],
  ['b:' + GLASS, 2, { ['b:' + SAND]: 2 }],
  ['b:' + BRICK, 2, { ['b:' + SOIL]: 2 }],
  ['b:' + LAMP, 2, { ['b:' + CRYSTAL]: 1 }],
  ['b:' + BOING, 1, { ['b:' + GOO]: 0, ['b:' + PLANK]: 2, ['b:' + LEAF]: 4 }],
  ['b:' + TICKLE, 1, { ['b:' + PLANK]: 2, ['b:' + LEAF]: 6 }],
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
