/*
 * What the plant power can build without asking Claude.
 *
 * What: its own designs (flower, tree house, snapping plant, hedge maze, mushroom), and every design the snow
 *   builder knows, grown out of plants instead.
 * How: findPlantDesign() and plantLetters() give the same kind of design as commands/snow-designs.js.
 *   Everything that comes from there is made of six kinds of snow, and PLANT_FOR says which plant stands for each.
 * Exports: inPlants, findPlantDesign, plantLetters, PLANT_MATERIALS.
 * Careful: designs are original to this game, see commands/snow-designs.js.
 */
import {
  SNOW,
  PACKEDSNOW,
  SNOWBRICK,
  BERRYSNOW,
  SNOWGLASS,
  SNOWLAMP,
  LIVEHEDGE,
  VINEWOOD,
  PETALS,
  SUNPETALS,
  DEWPANE,
  GLOWBUD,
} from '../data/blocks.js';
import { stripSize } from './build-size.js';
import { findDesign, finishDesign, letterDesign, makePen, resizeDesign } from './snow-designs.js';

const PLANT_FOR = {
  [SNOW]: LIVEHEDGE,
  [PACKEDSNOW]: VINEWOOD,
  [SNOWBRICK]: LIVEHEDGE,
  [BERRYSNOW]: PETALS,
  [SNOWGLASS]: DEWPANE,
  [SNOWLAMP]: GLOWBUD,
};

/** Names for Claude, see commands/snow-ai.js. */
export const PLANT_MATERIALS = {
  leaves: LIVEHEDGE,
  vines: VINEWOOD,
  petals: PETALS,
  sunpetals: SUNPETALS,
  window: DEWPANE,
  glowbud: GLOWBUD,
  air: 0,
};

const DESIGNS = [
  [
    'A tree house',
    /\btree ?house\b/,
    ({ set, box, ball }) => {
      box(-1, 0, -1, 1, 13, 1, VINEWOOD);
      for (const [x, z] of [
        [0, 5],
        [5, 0],
        [-5, 0],
      ]) {
        ball(x, 16, z, 4, LIVEHEDGE);
      }
      ball(0, 18, 0, 4, LIVEHEDGE);
      box(-5, 7, -5, 5, 7, 5, VINEWOOD);
      box(-4, 8, -4, 4, 11, 4, LIVEHEDGE);
      box(-3, 8, -3, 3, 11, 3, 0);
      box(-1, 8, -1, 1, 12, 1, VINEWOOD);
      box(-1, 8, -4, 1, 10, -4, 0);
      for (const x of [-4, 4]) {
        box(x, 9, -1, x, 10, 1, DEWPANE);
      }
      set(-3, 11, -3, GLOWBUD);
      set(3, 11, 3, GLOWBUD);
      // A stair of leaves up to the door.
      for (let i = 0; i < 7; i++) {
        box(-1, i, -12 + i, 1, i, -12 + i, i % 2 ? PETALS : LIVEHEDGE);
      }
    },
  ],
  [
    'A flower',
    /\b(flower|rose|daisy|tulip|blossom|sunflower)s?\b/,
    ({ set, box }) => {
      box(0, 0, 0, 0, 11, 0, VINEWOOD);
      for (let i = 1; i <= 4; i++) {
        box(-i, 3 + i, -1, -i, 3 + i, 1, LIVEHEDGE);
        box(i, 5 + i, -1, i, 5 + i, 1, LIVEHEDGE);
      }
      for (let x = -6; x <= 6; x++) {
        for (let y = -6; y <= 6; y++) {
          const distance = Math.hypot(x, y);
          if (distance <= 4.6 + 1.6 * Math.cos(Math.atan2(x, y) * 6)) {
            set(x, 15 + y, 0, distance < 2 ? SUNPETALS : PETALS);
          }
          if (distance < 1.3) {
            set(x, 15 + y, -1, GLOWBUD);
          }
        }
      }
    },
  ],
  [
    'A snapping plant',
    /\b(fly ?trap|(snapping|biting|man.?eating|hungry) plant|snapper)s?\b/,
    ({ set, box, ball }) => {
      box(-1, 0, 0, 0, 8, 1, VINEWOOD);
      for (const side of [-1, 1]) {
        for (let i = 1; i <= 5; i++) {
          box(side * i, Math.round(i * 0.6), -1, side * i, Math.round(i * 0.6), 1, LIVEHEDGE);
        }
      }
      ball(0, 12, 0, 4, LIVEHEDGE);
      box(-4, 11, -4, 4, 13, 1, 0);
      box(-3, 10, -3, 3, 10, 1, PETALS);
      box(-3, 14, -3, 3, 14, 1, PETALS);
      for (let x = -3; x <= 3; x += 2) {
        set(x, 11, -3, SUNPETALS);
        set(x + (x < 3 ? 1 : 0), 13, -3, SUNPETALS);
      }
      set(-2, 16, -2, GLOWBUD);
      set(2, 16, -2, GLOWBUD);
    },
  ],
  [
    'A hedge maze',
    /\b(maze|labyrinth)\b/,
    ({ box, set }) => {
      const half = 11;
      box(-half, 0, -half, half, 2, half, LIVEHEDGE);
      // Carved with a fixed walk, so that everybody gets the same maze and every corner can be reached.
      const seen = new Set();
      let dice = 7;
      const visit = (x, z) => {
        seen.add(x + ',' + z);
        box(x, 0, z, x, 2, z, 0);
        const ways = [
          [2, 0],
          [-2, 0],
          [0, 2],
          [0, -2],
        ];
        while (ways.length) {
          dice = (dice * 73 + 41) % 1009;
          const [[dx, dz]] = ways.splice(dice % ways.length, 1);
          const [nextX, nextZ] = [x + dx, z + dz];
          if (Math.max(Math.abs(nextX), Math.abs(nextZ)) < half && !seen.has(nextX + ',' + nextZ)) {
            box(x + dx / 2, 0, z + dz / 2, x + dx / 2, 2, z + dz / 2, 0);
            visit(nextX, nextZ);
          }
        }
      };
      visit(0, 0);
      box(0, 0, -half, 0, 2, -half + 1, 0);
      set(-1, 3, -half, GLOWBUD);
      set(1, 3, -half, GLOWBUD);
      set(0, 0, 0, SUNPETALS);
    },
  ],
  [
    'A mushroom',
    /\b(mushroom|toadstool)s?\b/,
    ({ set, box }) => {
      box(-1, 0, -1, 1, 7, 1, VINEWOOD);
      for (let x = -6; x <= 6; x++) {
        for (let z = -6; z <= 6; z++) {
          const distance = Math.hypot(x, z);
          for (let y = 0; y < 5; y++) {
            const edge = 6.3 * Math.sqrt(1 - (y / 5) ** 2);
            if (distance <= edge && (distance > edge - 1.8 || y === 4)) {
              set(x, 7 + y, z, (x * 3 + z * 5 + y) % 9 === 0 ? SUNPETALS : PETALS);
            }
          }
          if (distance <= 5) {
            set(x, 7, z, distance < 1.6 ? VINEWOOD : (x + z) % 4 ? LIVEHEDGE : GLOWBUD);
          }
        }
      }
    },
  ],
];

const GREEN_WORDS =
  /\b(plants?|leaf|leaves|leafy|vines?|green|living|growing|made|out|of|from|with|a|an|the|me|my|make|build|grow|create|please)\b/g;

/** The same design, grown instead of frozen. */
export function inPlants(design) {
  if (!design?.cells) {
    return null;
  }
  const name = design.name
    .replace(/\bsnowman\b/, 'hedge man')
    .replace(/^An? igloo$/, 'A leaf hut')
    .replace(/\bsnow\b/g, 'plant');
  return {
    ...design,
    name,
    cells: design.cells.map(([x, y, z, block]) => [x, y, z, PLANT_FOR[block] ?? block]),
  };
}

/** Like findDesign() in commands/snow-designs.js: the best design for the words, or null. */
export function findPlantDesign(text, scale = 1) {
  const words = stripSize(text.toLowerCase());
  const own = DESIGNS.find(([, pattern]) => pattern.test(words));
  if (own) {
    const pen = makePen();
    own[2](pen);
    const left = words
      .replace(own[1], ' ')
      .replace(GREEN_WORDS, ' ')
      .replace(/[^a-z0-9]/g, '');
    const design = finishDesign({ name: own[0], cells: pen.cells.values() });
    return { ...resizeDesign(design, scale), exact: !left };
  }
  const bare = words.replace(/\b(plants?|leaf|leaves|leafy|vines?)\b/g, ' ').trim();
  return bare ? inPlants(findDesign(bare, scale)) : null;
}

export const plantLetters = (text) => inPlants(letterDesign(text));
