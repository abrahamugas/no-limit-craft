/*
 * The "build a ..." command.
 *
 * What: turns "build a big castle", "make a rainbow" or "put a gold pyramid here" into blocks.
 * How: build() prepares a drawing context and runs the first blueprint whose words match the text.
 *   The context gives a blueprint:
 *     scale    the size from commands/build-size.js: 1, 1.4 for big, 2 for giant, up to 4, 0.6 for small,
 *     block    the block named in the sentence, or 0 (each blueprint has its own default),
 *     axis     [x, z] unit step in the direction the speaker faces (one of the four compass ways),
 *     anchor   the block position that blueprint coordinates are measured from,
 *     anchorAhead(distance)  puts the anchor on the ground that far in front of the speaker,
 *                            (exactly at the speaker when it is a guardian, which builds on the spot),
 *     anchorAtFeet()         puts the anchor where the speaker stands (bridges and stairs),
 *     set(x, y, z, block)    records one block relative to the anchor (y 0 is ground level),
 *     facing(u, y, depth, block)  like set, but u runs across the speaker's view,
 *     ball(radius, x, y, z, block).
 *   Next to the PowerSchool a build goes to a side where the school is not in the way (openSide in world/indoors.js).
 *   Nothing is written until the blueprint finishes; then the whole list goes through placeWithUndo()
 *   so "undo" removes the build in one go.
 *   Most blueprints are drawn at normal size and then enlarged for giant and up (growthOf), so that walls and
 *   doorways grow too. A build that would not fit under the sky gets as big as it can.
 *   planBuild() runs a blueprint without placing it, for the Snowcrown power (commands/snow-designs.js).
 * buildBestTry() places something that has no blueprint (commands/best-try.js) at once.
 * Exports: build, buildBestTry, planBuild, canPlan.
 * Careful: BLUEPRINTS is ordered and the first match wins, so "trap house" builds a house and
 *   "rainbow wall" builds a wall. Add new blueprints with that in mind. Coordinates are rounded and
 *   anything outside the world or at bedrock level (y 0) is dropped.
 */
import { CHEST, STORAGE } from '../data/blocks.js';
import { WORLD_BOTTOM, WORLD_TOP } from '../core/constants.js';
import { voxelIndex, inWorld, onLand } from '../world/voxels.js';
import { isIndoors, openSide } from '../world/indoors.js';
import { placeWithUndo } from '../world/edits.js';
import { burst, CONFETTI } from '../entities/particles.js';
import { boundsOf, buildingLevel, cellKey, largest, resizeCells, sizedName, sizeFrom } from './build-size.js';
import { bestTry, closest, hasDrawing } from './best-try.js';
import { BIGGEST_CASTLE } from './castle-plan.js';
import { findBlock } from './parse.js';
import { BUILDINGS } from './blueprints-buildings.js';
import { SHAPES } from './blueprints-shapes.js';

/** [matches(text, context), blueprint(context) -> name], tried in this order. The first match is built. */
const BLUEPRINTS = [
  BUILDINGS.castle,
  BUILDINGS.house,
  BUILDINGS.dungeon,
  SHAPES.rainbow,
  SHAPES.pyramid,
  SHAPES.volcano,
  SHAPES.mountain,
  SHAPES.island,
  SHAPES.tree,
  SHAPES.flower,
  SHAPES.cake,
  SHAPES.heart,
  BUILDINGS.ship,
  SHAPES.sphere,
  BUILDINGS.pool,
  BUILDINGS.bridge,
  BUILDINGS.stairs,
  BUILDINGS.tower,
  BUILDINGS.wall,
  BUILDINGS.statue,
  SHAPES.box,
  SHAPES.cube,
];

/** Smooth shapes, which draw themselves at any size. */
const SMOOTH = [BUILDINGS.castle, SHAPES.pyramid, SHAPES.volcano, SHAPES.mountain, SHAPES.sphere];
/** These know only one size. */
const FIXED = [BUILDINGS.house, BUILDINGS.dungeon, BUILDINGS.ship, BUILDINGS.statue];

/** How much to enlarge a finished blueprint. Otherwise it draws itself at that size. */
const growthOf = (blueprint, scale) =>
  FIXED.includes(blueprint) ? Math.max(1, scale) : scale >= 2 && !SMOOTH.includes(blueprint) ? scale : 1;

function makeContext(text, origin, forwardX, forwardZ, onTheSpot, scale = 1, grow = 1) {
  const cells = new Map();
  const axis =
    Math.abs(forwardX) > Math.abs(forwardZ) ? [Math.sign(forwardX), 0] : [0, Math.sign(forwardZ) || 1];
  const context = {
    text,
    origin,
    axis,
    cells,
    scale: grow > 1 ? 1 : scale,
    block: findBlock(text),
    anchor: { x: undefined, y: undefined, z: undefined },
    /** Where the anchor stood on the ground, before a blueprint moved it. */
    base: { x: 0, y: 0, z: 0 },
    has: (pattern) => pattern.test(text),
    anchorAhead(distance) {
      if (onTheSpot) {
        distance = 0;
      }
      const [x, z] = onLand(
        Math.floor(origin.x + axis[0] * distance * grow),
        Math.floor(origin.z + axis[1] * distance * grow),
        6,
      );
      const y = onTheSpot || isIndoors(origin) ? Math.floor(origin.y + 0.1) : buildingLevel(x, z, origin);
      context.anchor = { x, y: Math.max(WORLD_BOTTOM + 1, y), z };
      context.base = { ...context.anchor };
    },
    anchorAtFeet() {
      context.anchor = { x: Math.floor(origin.x), y: Math.floor(origin.y), z: Math.floor(origin.z) };
      context.base = { ...context.anchor };
    },
    /** Record a block at absolute world coordinates. */
    put(x, y, z, block) {
      cells.set(cellKey(x, y, z), [x, y, z, block]);
    },
    set(x, y, z, block) {
      context.put(
        Math.round(context.anchor.x + x),
        Math.round(context.anchor.y + y),
        Math.round(context.anchor.z + z),
        block,
      );
    },
    facing(across, y, depth, block) {
      if (axis[0]) {
        context.set(depth, y, across, block);
      } else {
        context.set(across, y, depth, block);
      }
    },
    ball(radius, centreX, centreY, centreZ, block) {
      for (let x = -radius; x <= radius; x++) {
        for (let y = -radius; y <= radius; y++) {
          for (let z = -radius; z <= radius; z++) {
            if (x * x + y * y + z * z <= radius * radius + 0.5) {
              context.set(centreX + x, centreY + y, centreZ + z, block);
            }
          }
        }
      }
    },
  };
  return context;
}

/** Run a blueprint and return { name, cells } measured from its place on the ground, enlarged when it has to be. */
function draw(blueprint, context, grow) {
  const name = blueprint[1](context);
  // Chests of builds start empty.
  for (const cell of context.cells.values()) {
    cell[3] = cell[3] === CHEST ? STORAGE : cell[3];
  }
  const { base } = context;
  const cells = [...context.cells.values()].map(([x, y, z, block]) => [
    x - base.x,
    y - base.y,
    z - base.z,
    block,
  ]);
  return { name, cells: resizeCells(cells, grow) };
}

/** Do these words name something that build() knows? */
export const canPlan = (text) =>
  BLUEPRINTS.some(([matches]) => matches(text, makeContext(text, { x: 0, y: 0, z: 0 }, 0, 1)));

/** onTheSpot: at the origin, not ahead of it. Returns the message to show, or null when the text does not name anything buildable. */
export function build(text, origin, forwardX, forwardZ, onTheSpot = false) {
  const first = makeContext(text, origin, forwardX, forwardZ, onTheSpot);
  const blueprint = BLUEPRINTS.find(([matches]) => matches(text, first));
  if (!blueprint) {
    return null;
  }
  const most = blueprint === BUILDINGS.castle ? BIGGEST_CASTLE : Infinity;
  const wanted = Math.min(most, sizeFrom(text) || 1);
  const plan = (x, z) => {
    let context;
    const { made, scale } = largest(wanted, WORLD_TOP - Math.floor(origin.y), (size) => {
      const grow = growthOf(blueprint, size);
      context = makeContext(text, origin, x, z, onTheSpot, size, grow);
      return draw(blueprint, context, grow);
    });
    const { base } = context;
    const edits = [];
    for (const [cx, cy, cz, block] of made.cells) {
      const cell = [base.x + cx, base.y + cy, base.z + cz];
      if (inWorld(...cell) && cell[1] > WORLD_BOTTOM) {
        edits.push([voxelIndex(...cell), block]);
      }
    }
    return { context, edits, name: made.name, scale };
  };
  const { context, edits, name, scale } = onTheSpot
    ? plan(forwardX, forwardZ)
    : openSide(origin, forwardX, forwardZ, plan);
  placeWithUndo(edits);
  burst(new THREE.Vector3(context.anchor.x, context.anchor.y + 2, context.anchor.z), CONFETTI, 30, 8);
  return `${scale >= 2 ? sizedName(name, scale) : name} appeared. Type undo to take it back.`;
}

/** At once, in front of the speaker, for a chain of commands. Returns the message to show. */
export function buildBestTry(text, speaker) {
  const [forwardX, forwardZ] = [Math.sin(speaker.yaw), Math.cos(speaker.yaw)];
  const near = hasDrawing(text) ? null : closest(text);
  const built = near && build(near.text, speaker.p, forwardX, forwardZ);
  if (built) {
    return built;
  }
  const { made } = largest(sizeFrom(text) || 1, WORLD_TOP - Math.floor(speaker.p.y), (size) =>
    bestTry(text, size),
  );
  if (!made?.cells) {
    return 'Say what to build, like: build a castle';
  }
  const front = Math.min(0, boundsOf(made.cells).from[2]);
  const plan = (x, z) => {
    const { axis } = makeContext(text, speaker.p, x, z);
    const base = [0, 1].map((i) => Math.floor([speaker.p.x, speaker.p.z][i]) + axis[i] * (6 - front));
    const level = isIndoors(speaker.p) ? Math.floor(speaker.p.y + 0.1) : buildingLevel(...base, speaker.p);
    const edits = made.cells
      .map(([cx, cy, cz, block]) => [
        base[0] + cx * axis[1] + cz * axis[0],
        level + cy,
        base[1] - cx * axis[0] + cz * axis[1],
        block,
      ])
      .filter(([cx, cy, cz]) => inWorld(cx, cy, cz) && cy > WORLD_BOTTOM);
    return { edits: edits.map(([cx, cy, cz, block]) => [voxelIndex(cx, cy, cz), block]) };
  };
  placeWithUndo(openSide(speaker.p, forwardX, forwardZ, plan).edits);
  return `${made.name} appeared. Type undo to take it back.`;
}

/**
 * Run the matching blueprint around an imaginary spot, as seen by somebody looking towards +z.
 * Returns { name, cells: [[x, y, z, block]] } measured from that spot, or null.
 */
export function planBuild(text, scale = 1) {
  const origin = { x: 0, y: 0, z: 0 };
  const blueprint = BLUEPRINTS.find(([matches]) => matches(text, makeContext(text, origin, 0, 1)));
  if (!blueprint) {
    return null;
  }
  const grow = growthOf(blueprint, scale);
  const context = makeContext(text, origin, 0, 1, false, scale, grow);
  context.anchorAhead = () => Object.assign(context.anchor, { x: 0, y: 0, z: 0 });
  context.anchorAtFeet = context.anchorAhead;
  return draw(blueprint, context, grow);
}
