/*
 * What castles and other described builds are made of.
 *
 * What: turns words like "dark blue", "marble" or "gold" into the right block for a wall, a roof, a window and so on.
 * How: the library (data/block-library.js) has every material in several finishes. LOOKS lists the finishes that suit
 *   each part, the best first. Colors come after real materials, so "white marble" is marble. Other words can name any
 *   ordinary full block ("candy", "ice").
 *   snowPalette() is the same castle made of snow; the plant power swaps that for plants. mossPalette() is the one of
 *   Gloomroot: living walls, dark wood, glowing lights and real bookshelves.
 * Exports: hasMaterial, blockFor, castlePalette, snowPalette, mossPalette.
 * Careful: nothing here may be a block that does something, or one that isn't a whole cube.
 */
import {
  BLOCKS,
  BERRYSNOW,
  BOOKSHELF,
  GLOOMGLOW,
  GLOOMROOT,
  GOLD,
  LAMP,
  LOG,
  PACKEDSNOW,
  SNOW,
  SNOWBRICK,
  SNOWGLASS,
  SNOWLAMP,
  WATER,
} from '../data/blocks.js';
import { lib } from '../world/landmarks/shapes.js';
import { findBlock, hasWord } from './parse.js';

const LOOKS = {
  wall: ['% bricks', '% planks', '% plate', 'Dense %'],
  roof: ['% roof tiles', '% tiles', '% shingles', '% plate', 'Dense %'],
  floor: ['% parquet', '% checks', '% tiles', '% plate'],
  glass: ['% stained glass', '% glass'],
  carpet: ['% wool', '% tiles', '% parquet'],
};
const ALIASES = [
  [/\b(?:golden|gold)\b/g, 'pure gold'],
  [/\b(?:silvery)\b/g, 'silver'],
  [/\bgrey\b/g, 'gray'],
  [/\bviolet\b/g, 'purple'],
  [/\bdark blue\b/g, 'navy'],
  [/\blight blue\b/g, 'sky blue'],
  [/\bdark green\b/g, 'forest'],
  [/\bdark red\b/g, 'crimson'],
  [/\blight green\b/g, 'lime'],
  [/\bwood(?:en)?\b/g, 'oakheart'],
  [/\b(?:stone|rock)\b/g, 'ashstone'],
  [/\bdiamonds?\b/g, 'aquamarine'],
];

/** Materials by their lower-case name: { name, color true for a plain color }. Filled when first needed. */
let materials = null;
function allMaterials() {
  if (!materials) {
    materials = new Map();
    for (const block of BLOCKS) {
      const match =
        block?.cat &&
        block.n.match(
          /^(?!Small |Mossy |Cracked |Wide |Upright |Weathered )(.+?) (?:bricks|parquet|plate|roof tiles)$/,
        );
      if (match && block.cat !== 'Special') {
        materials.set(match[1].toLowerCase(), { name: match[1], color: block.cat === 'Color' });
      }
    }
  }
  return materials;
}

const plainWords = (words) => ALIASES.reduce((text, [pattern, name]) => text.replace(pattern, name), words);

function findMaterial(words) {
  const text = plainWords(words);
  const found = [...allMaterials()].filter(([name]) => hasWord(text, name));
  found.sort(([a, x], [b, y]) => x.color - y.color || b.length - a.length);
  return found[0]?.[1];
}

/** Another whole, harmless block that the words name, or 0. */
function findPlainBlock(words) {
  const id = findBlock(words.replace(/\b(?:castles?|chests?|doors?|lamps?)\b/g, ' '));
  const block = BLOCKS[id];
  const isPlain =
    block && !block.soft && !block.box && !block.door && !block.act && !block.trap && !block.custom;
  return isPlain ? id : 0;
}

export const hasMaterial = (words) => !!findMaterial(words) || !!findPlainBlock(words);

/** The block for this part of the castle, or `usual`. */
export function blockFor(part, words, usual) {
  const material = words && findMaterial(words);
  if (material) {
    for (const look of LOOKS[part]) {
      const id = BLOCKS.findIndex((block) => block?.n === look.replace('%', material.name));
      if (id > 0) {
        return id;
      }
    }
  }
  return (words && findPlainBlock(words)) || usual;
}

/** The blocks for a wish of commands/castle-words.js. Gray stone and a blue roof unless the words say something else. */
export function castlePalette(colors) {
  const wall = blockFor('wall', colors.wall, lib('Ashstone bricks'));
  const roof = blockFor(
    'roof',
    colors.roof,
    colors.wall ? blockFor('roof', colors.wall, wall) : lib('Blue roof tiles'),
  );
  return {
    wall,
    roof,
    tower: blockFor('wall', colors.tower, wall),
    trim: lib(
      colors.wall && /white|marble|ivory|chalk/.test(colors.wall) ? 'Carved gneiss' : 'Carved limestone',
    ),
    floor: blockFor('floor', colors.floor, lib('Oakheart parquet')),
    glass: blockFor('glass', colors.glass, lib('Sky blue stained glass')),
    carpet: blockFor('carpet', colors.carpet, lib('Crimson wool')),
    carpetFor: (words, usual) => blockFor('carpet', words, usual),
    wallFor: (words) => blockFor('wall', words, wall),
    path: lib('Limestone paving'),
    grass: lib('Meadow grass'),
    leaf: lib('Oakheart leaves'),
    flower: lib('Flowering hedge'),
    trunk: LOG,
    light: LAMP,
    gold: GOLD,
    pillow: lib('White wool'),
    wood: lib('Walnut planks'),
    crate: lib('Oakheart crate'),
    stove: lib('Small basalt bricks'),
    metal: lib('Riveted iron'),
    books: BOOKSHELF,
    water: WATER,
  };
}

/** Everything that is not a chest, water or bars is snow. */
export const snowPalette = () => ({
  wall: SNOWBRICK,
  roof: BERRYSNOW,
  tower: SNOWBRICK,
  trim: PACKEDSNOW,
  floor: PACKEDSNOW,
  glass: SNOWGLASS,
  carpet: BERRYSNOW,
  carpetFor: (words, usual) => usual,
  wallFor: () => BERRYSNOW,
  path: PACKEDSNOW,
  grass: SNOW,
  leaf: SNOW,
  flower: BERRYSNOW,
  trunk: PACKEDSNOW,
  light: SNOWLAMP,
  gold: BERRYSNOW,
  pillow: SNOW,
  wood: PACKEDSNOW,
  crate: SNOWBRICK,
  stove: PACKEDSNOW,
  metal: PACKEDSNOW,
  books: SNOWBRICK,
  water: WATER,
});

/** Gloomroot outside, dark wood inside. */
export const mossPalette = () => ({
  wall: GLOOMROOT,
  roof: lib('Ebony shingles'),
  tower: GLOOMROOT,
  trim: lib('Ebony planks'),
  floor: lib('Walnut parquet'),
  glass: lib('Amber stained glass'),
  carpet: lib('Forest wool'),
  carpetFor: (words, usual) => usual,
  wallFor: () => lib('Ebony planks'),
  path: lib('Raw duskstone'),
  grass: GLOOMROOT,
  leaf: GLOOMROOT,
  flower: GLOOMGLOW,
  trunk: lib('Ebony planks'),
  light: GLOOMGLOW,
  gold: GLOOMGLOW,
  pillow: lib('Forest wool'),
  wood: lib('Walnut planks'),
  crate: lib('Walnut crate'),
  stove: lib('Small basalt bricks'),
  metal: lib('Riveted iron'),
  books: BOOKSHELF,
  water: WATER,
});
