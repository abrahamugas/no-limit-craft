/*
 * What the Snowcrown power can build without asking Claude.
 *
 * What: turns typed words into a design made of snow: the power's own designs (castle, igloo, throne, ...),
 *   the shapes of the "build" command, a statue of any creature in the game, or a best try. letterDesign() writes words in snow letters.
 * How: a design is { name, cells: [[x, y, z, block]] } around the spot it stands on, y 0 is the first
 *   layer above the ground. It is drawn for somebody looking towards +z, so its front faces -z, and
 *   player/snow-building.js turns it. Block 0 clears a cell (rooms).
 *     own designs   functions in DESIGNS that call set(x, y, z, block) or box(...)
 *     blueprints    planBuild() from builder.js, with every block swapped for a kind of snow
 *     statues       the creature's own box model, sampled on a grid
 * Exports: makePen, findDesign, letterDesign, finishDesign, resizeDesign, plainStatue, MAX_CELLS.
 * Careful: designs are original to this game. Don't add places or characters from films, shows or other
 *   games.
 */
import {
  BLOCKS,
  SNOW,
  PACKEDSNOW,
  SNOWBRICK,
  BERRYSNOW,
  SNOWGLASS,
  SNOWLAMP,
  STONE,
  BRICK,
  RED,
  PINK,
  WHITE,
  GOLD,
  BLACK,
  BROWN,
  ORANGE,
  YELLOW,
  GREEN,
  BLUE,
  PURPLE,
} from '../data/blocks.js';
import { CREATURES } from '../data/creatures.js';
import { buildCreatureModel } from '../entities/creature-models.js';
import { removeModel } from '../entities/models.js';
import { cellKey, resizeCells, stripSize } from './build-size.js';
import { bestTry, closest, hasDrawing } from './best-try.js';
import { planBuild } from './builder.js';
import { letterPixels } from './sky-writing.js';
import { findCreatureKey } from './parse.js';

/** The most blocks one design of normal size may have. */
export const MAX_CELLS = 9000;
const STATUE_HEIGHT = 13;
const PLAIN_COLORS = [WHITE, STONE, BLACK, BROWN, RED, ORANGE, YELLOW, GREEN, BLUE, PURPLE, PINK];

/** A pen that collects cells. Later blocks replace earlier ones. */
export function makePen() {
  const cells = new Map();
  const set = (x, y, z, block) => {
    const cell = [Math.round(x), Math.round(y), Math.round(z), block];
    cells.set(cell.slice(0, 3).join(), cell);
  };
  const box = (x0, y0, z0, x1, y1, z1, block) => {
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) {
          set(x, y, z, block);
        }
      }
    }
  };
  const ball = (cx, cy, cz, radius, block) => {
    for (let x = -radius; x <= radius; x++) {
      for (let y = -radius; y <= radius; y++) {
        for (let z = -radius; z <= radius; z++) {
          if (x * x + y * y + z * z <= radius * radius + 0.8 && cy + y >= 0) {
            set(cx + x, cy + y, cz + z, block);
          }
        }
      }
    }
  };
  return { cells, set, box, ball };
}

/** A round tower with a lit band and a berry-coloured onion top. */
function roundTower({ set }, cx, cz, radius, height) {
  const reach = radius + 1;
  for (let x = -reach; x <= reach; x++) {
    for (let z = -reach; z <= reach; z++) {
      const distance = Math.hypot(x, z);
      for (let y = 0; y < height; y++) {
        if (distance <= radius + 0.3) {
          const shell = distance > radius - 0.7 || y === height - 1;
          const slit = shell && y % 5 === 3 && (x === 0 || z === 0);
          set(cx + x, y, cz + z, slit ? SNOWGLASS : shell ? (y % 5 === 0 ? PACKEDSNOW : SNOWBRICK) : 0);
        }
      }
      const bulge = [0.6, 1, 0.8, 0.3, 0, -0.6, -1.2];
      bulge.forEach((extra, i) => {
        if (distance <= radius + extra - 0.2) {
          set(cx + x, height + i, cz + z, i < 2 ? SNOW : BERRYSNOW);
        }
      });
    }
  }
  set(cx, height + bulgeTop(radius), cz, SNOWLAMP);
}
const bulgeTop = (radius) => (radius > 2 ? 7 : 6);

const DESIGNS = [
  [
    'A snow castle',
    /\b(castle|palace|fort(ress)?)\b/,
    (pen) => {
      const { set, box } = pen;
      const half = 10;
      box(-half, 0, -half, half, 7, half, 0);
      for (let along = -half; along <= half; along++) {
        for (let y = 0; y < 7; y++) {
          const block = y === 0 || y === 6 ? PACKEDSNOW : y === 3 && along % 4 === 0 ? SNOWGLASS : SNOWBRICK;
          for (const side of [-half, half]) {
            set(along, y, side, block);
            set(side, y, along, block);
          }
        }
        if (along % 2 === 0) {
          for (const side of [-half, half]) {
            set(along, 7, side, SNOW);
            set(side, 7, along, SNOW);
          }
        }
      }
      // The gate: a pointed arch with a lantern on each side.
      for (let y = 0; y < 5; y++) {
        const wide = y < 3 ? 2 : 4 - y;
        box(-wide, y, -half, wide, y, -half, 0);
      }
      set(-3, 3, -half - 1, SNOWLAMP);
      set(3, 3, -half - 1, SNOWLAMP);
      // The keep, with a hall you can walk into.
      box(-5, 0, 0, 5, 11, 8, SNOWBRICK);
      box(-4, 0, 1, 4, 5, 7, 0);
      box(-4, 7, 1, 4, 10, 7, 0);
      box(-1, 0, 0, 1, 2, 0, 0);
      box(-5, 6, 0, 5, 6, 8, PACKEDSNOW);
      for (const x of [-3, 3]) {
        box(x, 2, 0, x, 4, 0, SNOWGLASS);
        box(x, 8, 0, x, 9, 0, SNOWGLASS);
        set(x, 5, 4, SNOWLAMP);
      }
      for (let i = 0; i < 6; i++) {
        box(-5 + i, 12 + i, 0, 5 - i, 12 + i, 8, i % 2 ? SNOW : BERRYSNOW);
      }
      box(-1, 0, 6, 1, 0, 7, BERRYSNOW);
      box(-1, 1, 7, 1, 3, 7, PACKEDSNOW);
      for (const x of [-half, half]) {
        roundTower(pen, x, -half, 2, 11);
        roundTower(pen, x, half, 3, 15);
      }
    },
  ],
  [
    'An igloo',
    /\b(igloo|snow ?(house|hut|dome))\b/,
    ({ set, box }) => {
      const radius = 5;
      for (let x = -radius; x <= radius; x++) {
        for (let z = -radius; z <= radius; z++) {
          for (let y = 0; y <= radius; y++) {
            const distance = Math.hypot(x, y, z);
            if (distance <= radius + 0.3) {
              set(x, y, z, distance > radius - 0.8 ? ((x + z + y * 2) % 3 ? SNOWBRICK : PACKEDSNOW) : 0);
            }
          }
        }
      }
      box(-2, 0, -7, 2, 3, -5, SNOWBRICK);
      box(-1, 0, -7, 1, 2, -4, 0);
      set(0, 4, 0, SNOWLAMP);
      box(-3, 0, 1, -2, 0, 3, BERRYSNOW);
    },
  ],
  [
    'A snowman',
    /\bsnow ?(man|woman|person|people|lady|friend|girl|boy)\b/,
    ({ set, box, ball }) => {
      ball(0, 3, 0, 4, SNOW);
      ball(0, 9, 0, 3, SNOW);
      ball(0, 14, 0, 2, SNOW);
      // A berry scarf, a brick top knot and lantern buttons.
      for (let x = -3; x <= 3; x++) {
        for (let z = -3; z <= 3; z++) {
          if (Math.hypot(x, z) < 3 && Math.hypot(x, z) > 1.8) {
            set(x, 12, z, BERRYSNOW);
          }
        }
      }
      box(1, 9, -4, 1, 11, -4, BERRYSNOW);
      box(-1, 17, -1, 1, 17, 1, BERRYSNOW);
      set(0, 18, 0, BERRYSNOW);
      set(-1, 15, -2, BERRYSNOW);
      set(1, 15, -2, BERRYSNOW);
      set(0, 14, -3, SNOWLAMP);
      set(0, 9, -3, SNOWLAMP);
      set(0, 4, -4, SNOWLAMP);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          set(side * (4 + i), 9 + i, 0, PACKEDSNOW);
        }
      }
    },
  ],
  [
    'A snow throne',
    /\b(throne|chair|seat)\b/,
    ({ set, box }) => {
      box(-4, 0, -4, 4, 0, 3, PACKEDSNOW);
      box(-3, 1, -2, 3, 1, 3, SNOWBRICK);
      box(-1, 2, -1, 1, 2, 1, BERRYSNOW);
      box(-2, 2, 2, 2, 9, 2, SNOWBRICK);
      box(-1, 3, 2, 1, 8, 2, SNOWGLASS);
      for (const x of [-2, 2]) {
        box(x, 2, -1, x, 3, 1, SNOWBRICK);
        set(x, 4, -1, SNOWLAMP);
      }
      // Five uneven points along the back.
      [3, 1, 4, 1, 3].forEach((height, i) => box(i - 2, 10, 2, i - 2, 9 + height, 2, SNOW));
      set(0, 14, 2, SNOWLAMP);
    },
  ],
  [
    'A snow slide',
    /\b(slide|sledd?ing hill|ramp)\b/,
    ({ set, box }) => {
      box(-2, 0, 8, 2, 9, 11, SNOWBRICK);
      for (let i = 0; i < 10; i++) {
        box(-2, i, 12 + (9 - i), 2, i, 12 + (9 - i), PACKEDSNOW);
      }
      for (let z = 7; z >= -12; z--) {
        const height = Math.max(0, Math.round((z + 12) * 0.47));
        box(-2, 0, z, 2, height, z, SNOW);
        for (const x of [-2, 2]) {
          set(x, height + 1, z, z % 5 ? PACKEDSNOW : SNOWLAMP);
        }
      }
    },
  ],
  [
    'A snow crown',
    /\bcrown\b/,
    ({ set }) => {
      const radius = 7;
      for (let x = -radius - 1; x <= radius + 1; x++) {
        for (let z = -radius - 1; z <= radius + 1; z++) {
          const distance = Math.hypot(x, z);
          if (distance > radius + 0.4 || distance < radius - 1) {
            continue;
          }
          const turn = ((Math.atan2(x, z) / Math.PI + 1) * 3.5) % 1;
          const point = Math.round(9 * (1 - Math.abs(turn - 0.5) * 2) ** 1.4);
          for (let y = 0; y < 4 + point; y++) {
            set(x, y, z, y === 1 ? BERRYSNOW : y === 3 + point && point > 7 ? SNOWLAMP : SNOW);
          }
        }
      }
    },
  ],
  [
    'A snow fountain',
    /\bfountain\b/,
    ({ set, ball }) => {
      for (const [radius, base] of [
        [6, 0],
        [3, 4],
      ]) {
        for (let x = -radius; x <= radius; x++) {
          for (let z = -radius; z <= radius; z++) {
            const distance = Math.hypot(x, z);
            if (distance <= radius + 0.3) {
              set(x, base, z, PACKEDSNOW);
              set(x, base + 1, z, distance > radius - 0.7 ? SNOWBRICK : SNOWGLASS);
            }
          }
        }
      }
      for (let y = 1; y < 9; y++) {
        set(0, y, 0, SNOWBRICK);
      }
      ball(0, 9, 0, 1, SNOWLAMP);
    },
  ],
];

/** The kind of snow that stands for a block of a blueprint. */
export function snowFor(id) {
  const block = BLOCKS[id];
  if (!id || !block) {
    return 0;
  }
  if ([SNOW, PACKEDSNOW, SNOWBRICK, BERRYSNOW, SNOWGLASS, SNOWLAMP].includes(id)) {
    return id;
  }
  if (block.glow) {
    return SNOWLAMP;
  }
  if (block.alpha || block.cut) {
    return SNOWGLASS;
  }
  if ([RED, PINK, GOLD].includes(id)) {
    return BERRYSNOW;
  }
  return [STONE, BRICK].includes(id) ? SNOWBRICK : SNOW;
}

/** Dark details such as eyes stand out in berry snow, everything else is two shades of white. */
function snowOf({ r, g, b }, isSmall) {
  const light = r * 0.3 + g * 0.6 + b * 0.1;
  return light < 0.04 && isSmall ? BERRYSNOW : light < 0.18 ? PACKEDSNOW : SNOW;
}

/** The ordinary block with the nearest color. */
function plainOf(color) {
  const off = (block) => {
    const { r, g, b } = new THREE.Color(BLOCKS[block].c);
    return Math.hypot(r - color.r, g - color.g, b - color.b);
  };
  return PLAIN_COLORS.reduce((best, block) => (off(block) < off(best) ? block : best));
}

/** Sample the creature's box model on a grid and turn it around, because models face +z. */
function statue(key, scale, blockFor = snowOf) {
  const model = buildCreatureModel(key);
  const pen = makePen();
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const cell = Math.max(0.05 / scale, (bounds.max.y - bounds.min.y) / (STATUE_HEIGHT * scale));
  const point = new THREE.Vector3();
  const inverse = new THREE.Matrix4();
  const size = new THREE.Vector3();
  const color = {};
  model.traverse((part) => {
    if (!part.isMesh) {
      return;
    }
    const box = new THREE.Box3().setFromObject(part);
    inverse.copy(part.matrixWorld).invert();
    part.getWorldScale(size);
    const small = Math.max(size.x, size.y, size.z) < 0.4;
    const block = blockFor(part.material.color || { r: 1, g: 1, b: 1 }, small);
    color[block] = 1;
    const from = box.min.clone().divideScalar(cell).floor();
    const to = box.max.clone().divideScalar(cell).ceil();
    for (let x = from.x; x <= to.x; x++) {
      for (let y = from.y; y <= to.y; y++) {
        for (let z = from.z; z <= to.z; z++) {
          point.set(x * cell, y * cell, z * cell).applyMatrix4(inverse);
          const inside = ['x', 'y', 'z'].every(
            (axis) => Math.abs(point[axis]) * size[axis] <= Math.max(size[axis] / 2, cell * 0.55),
          );
          if (inside) {
            pen.set(-x, y - Math.round(bounds.min.y / cell), -z, block);
          }
        }
      }
    }
  });
  removeModel(model);
  const { n } = CREATURES[key];
  return { name: `A snow ${n.replace(/^The /, '')}`, cells: [...pen.cells.values()] };
}

/** A statue of the creature in its own colors, for "build a robot" without a power. */
export const plainStatue = (key, scale) => ({
  ...finishDesign(statue(key, scale, plainOf), scale),
  name: `A ${CREATURES[key].n.replace(/^The /, '')} statue`,
});

/** Only the blocks with a free side. Nobody sees the others, and there are very many of them in something big. */
function hollow(cells) {
  const solid = new Set(cells.filter(([, , , block]) => block).map(([x, y, z]) => cellKey(x, y, z)));
  return cells.filter(
    ([x, y, z, block]) =>
      !block ||
      !(
        solid.has(cellKey(x + 1, y, z)) &&
        solid.has(cellKey(x - 1, y, z)) &&
        solid.has(cellKey(x, y + 1, z)) &&
        solid.has(cellKey(x, y - 1, z)) &&
        solid.has(cellKey(x, y, z + 1)) &&
        solid.has(cellKey(x, y, z - 1))
      ),
  );
}

/** Lowest cells first. Something normal has at most MAX_CELLS, something bigger is hollow. Returns null when nothing is left to see. */
export function finishDesign({ name, cells }, scale = 1) {
  const sorted = [...cells].sort((a, b) => a[1] - b[1]);
  if (!sorted.some(([, , , block]) => block)) {
    return null;
  }
  return { name, cells: scale > 1 ? hollow(sorted) : sorted.slice(0, MAX_CELLS) };
}

/** A finished design in another size. */
export const resizeDesign = (design, scale) =>
  design?.cells && scale !== 1
    ? { ...design, ...finishDesign({ name: design.name, cells: resizeCells(design.cells, scale) }, scale) }
    : design;

const FILLERS =
  /\b(a|an|the|my|me|some|please|make|build|create|want|i|of|out|in|from|made|with|and|snow|snowy|ice|icy|statue|princess)\b/g;

/** Nobody designed it: the nearest thing, a simple drawing or a made-up creature, see commands/best-try.js. */
function guess(words, scale) {
  const near = hasDrawing(words) ? null : closest(words);
  const found = near && findDesign(near.text, scale);
  if (found) {
    return { ...found, exact: false, isGuess: true };
  }
  const drawn = bestTry(words, scale);
  return (
    drawn && {
      ...drawn,
      name: drawn.isWild ? drawn.name : drawn.name.replace(/^An? /, 'A snow '),
      cells: drawn.cells.map(([x, y, z, block]) => [x, y, z, snowFor(block)]),
      exact: false,
      isGuess: true,
    }
  );
}

/**
 * The best design for the words, or null, `scale` times as big as normal. Words for a size are skipped: see
 * commands/build-size.js. `exact` says that the words ask for nothing more than this
 * design, so that "castle" is built at once while "castle riding a whale" is worth a question to Claude. `isGuess` marks a best try at something that nobody designed.
 */
export function findDesign(text, scale = 1) {
  const words = stripSize(text.toLowerCase());
  const left = words
    .replace(FILLERS, ' ')
    .replace(/[^a-z0-9' ]/g, ' ')
    .trim();
  const oneThing = !/\s/.test(left);
  const own = DESIGNS.find(([, pattern]) => pattern.test(words));
  if (own) {
    const pen = makePen();
    own[2](pen);
    const design = finishDesign({ name: own[0], cells: pen.cells.values() });
    return { ...resizeDesign(design, scale), exact: oneThing };
  }
  const plan = planBuild(text.toLowerCase(), scale);
  if (plan) {
    const cells = plan.cells.map(([x, y, z, block]) => [x, y, z, snowFor(block)]);
    const name = plan.name.replace(/^(An?|The) /, '');
    return { ...finishDesign({ name: `A snow ${name}`, cells }, scale), exact: oneThing };
  }
  const key = findCreatureKey(words);
  if (key) {
    const named = words.match(CREATURES[key].re)[1];
    return { ...finishDesign(statue(key, scale), scale), exact: oneThing || left === named };
  }
  return guess(words, scale);
}

/** The words themselves in letters on a low wall, at most four lines. `inSnow` false makes them of ordinary blocks. */
export function letterDesign(text, inSnow = true) {
  const [front, back, base] = inSnow ? [SNOW, BERRYSNOW, PACKEDSNOW] : [RED, RED, WHITE];
  const { cells, set, box } = makePen();
  const lines = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (lines.length && (lines.at(-1) + ' ' + word).length <= 9) {
      lines[lines.length - 1] += ' ' + word;
    } else {
      lines.push(word.slice(0, 9));
    }
  }
  const shown = lines.slice(0, 4);
  shown.forEach((line, i) => {
    for (const [across, up] of letterPixels(line)) {
      // Somebody looking towards +z has -x on their right.
      for (const z of [0, 1]) {
        set(-across, up + 1 + (shown.length - 1 - i) * 12, z, z ? back : front);
      }
    }
  });
  const xs = [...cells.values()].map(([x]) => x);
  if (xs.length) {
    box(Math.min(...xs) - 1, 0, -1, Math.max(...xs) + 1, 0, 2, base);
  }
  return finishDesign({
    name: `\u201c${shown.join(' ')}\u201d in ${inSnow ? 'snow' : 'letters'}`,
    cells: cells.values(),
  });
}
