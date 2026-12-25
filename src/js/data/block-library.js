/*
 * The big block library.
 *
 * What: about two thousand extra building blocks, made by combining real-world materials with finishes
 *   (raw, polished, bricks, herringbone, ...).
 * How: each family lists its materials and its finishes. buildLibrary() walks every pair in order and
 *   calls define(id, record). A record has the same fields as the hand-made blocks in blocks.js, plus
 *   `cat`, the name of its group in the Items screen. A finish is [name, pattern, options]; "%" in
 *   the name stands for the material. Patterns are drawn by world/tile-patterns.js.
 * Exports: LIBRARY_START, LIBRARY_GROUPS, buildLibrary.
 * Careful: ids are saved in worlds and follow the order of these lists. Only ever add materials or finishes
 *   as a NEW family entry at the end of FAMILIES. Inserting into an existing list renumbers everything
 *   after it and scrambles players' builds. tests/blocks.mjs guards this with a checksum.
 */

/** Library ids start here. Ids 256 to 399 are for hand-made special blocks. */
export const LIBRARY_START = 400;

const STONES = [
  ['Granite', '#9a7b6f'],
  ['Basalt', '#45474d'],
  ['Marble', '#e4e2dd'],
  ['Limestone', '#cfc5a9'],
  ['Travertine', '#d8c3a0'],
  ['Red sandstone', '#b5653c'],
  ['Yellow sandstone', '#d6b878'],
  ['Shale', '#5c5f68'],
  ['Chalk', '#eeece4'],
  ['Gneiss', '#8d8a86'],
  ['Quartzite', '#d9cfcb'],
  ['Soapstone', '#7f8c82'],
  ['Serpentine', '#4f7358'],
  ['Jade stone', '#5b9c78'],
  ['Porphyry', '#7c4048'],
  ['Pumice', '#bdb8ae'],
  ['Obsidian glassrock', '#25222e'],
  ['Bluestone', '#5b7186'],
  ['Flint', '#565149'],
  ['Mudstone', '#806c57'],
  ['Ironstone', '#7b5140'],
  ['Lava rock', '#3b3230'],
  ['Moonrock', '#a9adb8'],
  ['Rosestone', '#c98f8c'],
  ['Honeystone', '#d59f45'],
  ['Stormstone', '#4a5568'],
  ['Seastone', '#6d9a97'],
  ['Duskstone', '#5f4c6b'],
  ['Ashstone', '#8a8783'],
  ['Copper rock', '#9c6b4b'],
  ['Onyx', '#2c2b2f'],
  ['Alabaster', '#efe4d6'],
  ['Coral stone', '#cc8a76'],
  ['Mosslime', '#8a9468'],
  ['Clay stone', '#a57a62'],
  ['River stone', '#7d868a'],
];
const STONE_FINISHES = [
  ['Raw %', 'rock'],
  ['Cobbled %', 'cobble'],
  ['Smooth %', 'smooth'],
  ['Polished %', 'polished'],
  ['% bricks', 'brick'],
  ['Small % bricks', 'smallbrick'],
  ['Mossy % bricks', 'mossbrick'],
  ['Cracked % bricks', 'crackbrick'],
  ['% tiles', 'tile'],
  ['Small % tiles', 'mosaic'],
  ['% paving', 'paving'],
  ['% herringbone', 'herring'],
  ['% checks', 'checks'],
  ['% pillar', 'pillar'],
  ['Carved %', 'carved'],
  ['% panel', 'panel'],
  ['% gravel', 'gravel'],
  ['Cracked %', 'crack'],
  ['Mossy %', 'mossy'],
  ['% strata', 'strata'],
  ['% slab', 'smooth', { box: [0, 0, 0, 1, 0.5, 1] }],
  ['% brick slab', 'brick', { box: [0, 0, 0, 1, 0.5, 1] }],
];

const WOODS = [
  ['Oakheart', '#a5814f'],
  ['Birchwood', '#d8c69a'],
  ['Pinewood', '#b98e56'],
  ['Cedar', '#9c5a3c'],
  ['Walnut', '#5f432e'],
  ['Cherrywood', '#a65846'],
  ['Maple', '#c99b62'],
  ['Ebony', '#33292a'],
  ['Mahogany', '#74382a'],
  ['Teak', '#96693a'],
  ['Ash wood', '#cdb896'],
  ['Willow', '#a39a6c'],
  ['Driftwood', '#a39a8e'],
  ['Redwood', '#8b4632'],
  ['Olive wood', '#8f8347'],
  ['Bamboo', '#b3a856'],
  ['Applewood', '#b17654'],
  ['Hickory', '#8d6b47'],
  ['Palmwood', '#b89568'],
  ['Charred wood', '#2f2b29'],
  ['Moonbark', '#8e96aa'],
  ['Rosewood', '#7c3a3f'],
  ['Silverbirch', '#c9c8bf'],
  ['Swampwood', '#5e5c40'],
];
const WOOD_FINISHES = [
  ['% log', 'log', { ends: 1 }],
  ['% bark', 'bark'],
  ['% planks', 'plank'],
  ['Wide % planks', 'wideplank'],
  ['Upright % planks', 'vplank'],
  ['% parquet', 'parquet'],
  ['% herringbone floor', 'herring'],
  ['% beam', 'beam'],
  ['% shingles', 'shingle'],
  ['% crate', 'crate'],
  ['% panel', 'panel'],
  ['Carved %', 'carved'],
  ['Weathered % planks', 'oldplank'],
  ['Mossy % planks', 'mossplank'],
  ['% lattice', 'lattice', { cut: 1 }],
  ['% slab', 'plank', { box: [0, 0, 0, 1, 0.5, 1] }],
];

const METALS = [
  ['Iron', '#a9abae'],
  ['Steel', '#7f8790'],
  ['Copper', '#b8703f'],
  ['Aged copper', '#5f9d86'],
  ['Bronze', '#8f6a3a'],
  ['Brass', '#c0a04e'],
  ['Tin', '#b9bdbf'],
  ['Lead', '#565a66'],
  ['Silver', '#d2d6da'],
  ['Pure gold', '#e0b13c'],
  ['Titanium', '#8b8f9e'],
  ['Blacksteel', '#33363c'],
  ['Rose gold', '#d49a85'],
  ['Cobalt', '#3f5f9e'],
];
const METAL_FINISHES = [
  ['% plate', 'polished'],
  ['Riveted %', 'rivet'],
  ['Brushed %', 'brushed'],
  ['Rusted %', 'rust'],
  ['% grate', 'lattice', { cut: 1 }],
  ['% tread', 'tread'],
  ['Corrugated %', 'corrugated'],
  ['% ingot stack', 'ingots'],
  ['% tiles', 'tile'],
  ['% trim', 'panel'],
  ['Hammered %', 'hammered'],
  ['% mesh', 'mesh', { cut: 1 }],
];

const DYES = [
  ['White', '#e9e6df'],
  ['Ivory', '#ddd0b3'],
  ['Light gray', '#a3a5a6'],
  ['Gray', '#5e6165'],
  ['Black', '#222226'],
  ['Brown', '#6d4a30'],
  ['Tan', '#b08d64'],
  ['Red', '#a5302d'],
  ['Crimson', '#7a1f2b'],
  ['Coral', '#d8705c'],
  ['Orange', '#cf6f26'],
  ['Amber', '#d49a2b'],
  ['Yellow', '#d9c04a'],
  ['Lime', '#8bab3b'],
  ['Green', '#477a38'],
  ['Forest', '#2d5034'],
  ['Teal', '#2d7d7a'],
  ['Cyan', '#3f9fb0'],
  ['Sky blue', '#7db1d4'],
  ['Blue', '#33518f'],
  ['Navy', '#232c50'],
  ['Purple', '#66408a'],
  ['Magenta', '#a23c86'],
  ['Pink', '#e08fae'],
];
const DYE_FINISHES = [
  ['% wool', 'wool'],
  ['% concrete', 'smooth'],
  ['% plaster', 'plaster'],
  ['% terracotta', 'terracotta'],
  ['% roof tiles', 'shingle'],
  ['% glazed tiles', 'glazed'],
  ['% bricks', 'brick'],
  ['% mosaic', 'mosaic'],
  ['% canvas', 'canvas'],
  ['% leather', 'leather'],
  ['% stained glass', 'pane', { alpha: 0.5 }],
  ['% lamp', 'lamp', { glow: 1 }],
  ['% painted planks', 'plank'],
  ['% checks', 'checks'],
  ['% quilt', 'quilt'],
  ['% carpet', 'wool', { box: [0, 0, 0, 1, 0.08, 1] }],
];

const GEMS = [
  ['Ruby', '#b3203c'],
  ['Sapphire', '#2a55b5'],
  ['Emerald', '#1f9a5a'],
  ['Topaz', '#dd9a2e'],
  ['Amethyst', '#8650b8'],
  ['Opal', '#cfdbe0'],
  ['Garnet', '#7b1f2f'],
  ['Aquamarine', '#6cc3c9'],
  ['Rose quartz', '#e3a7b4'],
  ['Citrine', '#e4c14f'],
  ['Peridot', '#97b843'],
  ['Turquoise', '#3fb0a5'],
  ['Moonstone', '#c4cbe0'],
  ['Sunstone', '#e07a3b'],
  ['Tourmaline', '#c0477d'],
  ['Stargem', '#6c6fd8'],
];
const GEM_FINISHES = [
  ['% ore', 'ore'],
  ['% cluster', 'facets', { glow: 1 }],
  ['Cut %', 'gem'],
  ['% tiles', 'tile'],
  ['% bricks', 'brick'],
  ['% glass', 'pane', { alpha: 0.5 }],
  ['% lantern', 'lamp', { glow: 1 }],
];

const EARTHS = [
  ['Loam', '#5d4431'],
  ['Red clay', '#9a5139'],
  ['Peat', '#3d3028'],
  ['Silt', '#8f8069'],
  ['White sand', '#e9e0c9'],
  ['Black sand', '#3b3a3d'],
  ['Red sand', '#b9683a'],
  ['Pink sand', '#dcb0a2'],
  ['Ash', '#77736f'],
  ['Salt', '#ece9e6'],
  ['Meadow grass', '#6d9a3e'],
  ['Dry grass', '#b3a052'],
  ['Autumn grass', '#b4702e'],
  ['Blue grass', '#4d8a80'],
  ['Thick moss', '#56752f'],
  ['Heather', '#8a6590'],
];
const EARTH_FINISHES = [
  ['%', 'soil'],
  ['Packed %', 'smooth'],
  ['Rocky %', 'gravel'],
  ['Rippled %', 'ripple'],
  ['% with roots', 'roots'],
  ['Frosted %', 'frosted'],
];

const FOLIAGE = [
  ['Oakheart leaves', '#4c7a34'],
  ['Birch leaves', '#7f9f45'],
  ['Pine needles', '#35593a'],
  ['Maple leaves', '#c0532a'],
  ['Golden leaves', '#d0a032'],
  ['Blossom leaves', '#e6a5bd'],
  ['White blossom', '#ece3e6'],
  ['Willow leaves', '#87a05a'],
  ['Palm leaves', '#5b8f3a'],
  ['Silver leaves', '#9aafa0'],
  ['Plum leaves', '#6b3b57'],
  ['Hedge', '#3f6b2f'],
  ['Ivy', '#3c6a35'],
  ['Flowering hedge', '#4d7a3d'],
  ['Hay', '#c9a548'],
  ['Thatch', '#a98c52'],
  ['Reeds', '#8d9450'],
  ['Mushroom cap', '#a5382f'],
  ['Mushroom stem', '#ddd2bd'],
  ['Cactus flesh', '#5e8c46'],
];
const FOLIAGE_FINISHES = [
  ['%', 'leaf'],
  ['Dense %', 'denseleaf'],
  ['Berried %', 'berryleaf'],
  ['Glowing %', 'leaf', { glow: 1 }],
];

/** [group name in the Items screen, materials, finishes]. Append only. */
const FAMILIES = [
  ['Stone', STONES, STONE_FINISHES],
  ['Wood', WOODS, WOOD_FINISHES],
  ['Metal', METALS, METAL_FINISHES],
  ['Color', DYES, DYE_FINISHES],
  ['Gems', GEMS, GEM_FINISHES],
  ['Earth', EARTHS, EARTH_FINISHES],
  ['Plants', FOLIAGE, FOLIAGE_FINISHES],
];

export const LIBRARY_GROUPS = FAMILIES.map(([group]) => group);

const capitalize = (text) => text[0].toUpperCase() + text.slice(1);

/** Call define(id, record) for every library block. Returns how many there are. */
export function buildLibrary(define) {
  let id = LIBRARY_START;
  for (const [group, materials, finishes] of FAMILIES) {
    for (const [material, color] of materials) {
      for (const [template, pattern, options = {}] of finishes) {
        const startsName = template[0] === '%';
        const name = capitalize(template.replace('%', startsName ? material : material.toLowerCase()));
        define(id, { n: name, c: color, pat: pattern, fx: [], cat: group, ...options });
        id++;
      }
    }
  }
  return id - LIBRARY_START;
}
