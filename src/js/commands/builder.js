/*
 * The "build a ..." command.
 *
 * What: turns "build a big castle", "make a rainbow" or "put a gold pyramid here" into blocks.
 * How: build() prepares a drawing context and runs the first blueprint whose words match the text.
 *   The context gives a blueprint:
 *     scale    1, or 2 for giant/huge, 1.4 for big/large/tall, 0.6 for small/tiny,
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
 *   planBuild() runs a blueprint without placing it, for the Snowcrown power (commands/snow-designs.js).
 * Exports: build, planBuild, scaleFrom.
 * Careful: BLUEPRINTS is ordered and the first match wins, so "trap house" builds a house and
 *   "rainbow wall" builds a wall. Add new blueprints with that in mind. Coordinates are rounded and
 *   anything outside the world or at bedrock level (y 0) is dropped.
 */
import { WORLD_X, WORLD_Z } from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { voxelIndex, inWorld, groundY } from '../world/voxels.js';
import { isIndoors, openSide } from '../world/indoors.js';
import { placeWithUndo } from '../world/edits.js';
import { burst, CONFETTI } from '../entities/particles.js';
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
  SHAPES.cube,
];

export function scaleFrom(text) {
  if (/\b(giant|huge|massive|enormous|mega)\b/.test(text)) {
    return 2;
  }
  if (/\b(big|large|tall)\b/.test(text)) {
    return 1.4;
  }
  if (/\b(small|tiny|little|mini)\b/.test(text)) {
    return 0.6;
  }
  return 1;
}

function makeContext(text, origin, forwardX, forwardZ, onTheSpot) {
  const edits = [];
  const axis =
    Math.abs(forwardX) > Math.abs(forwardZ) ? [Math.sign(forwardX), 0] : [0, Math.sign(forwardZ) || 1];
  const context = {
    text,
    origin,
    axis,
    edits,
    scale: scaleFrom(text),
    block: findBlock(text),
    anchor: { x: undefined, y: undefined, z: undefined },
    has: (pattern) => pattern.test(text),
    anchorAhead(distance) {
      if (onTheSpot) {
        distance = 0;
      }
      const x = clamp(Math.floor(origin.x + axis[0] * distance), 6, WORLD_X - 7);
      const z = clamp(Math.floor(origin.z + axis[1] * distance), 6, WORLD_Z - 7);
      let y = onTheSpot || isIndoors(origin) ? Math.floor(origin.y + 0.1) : groundY(x, z);
      if (y < 1) {
        y = Math.floor(origin.y);
      }
      context.anchor = { x, y: Math.max(1, y), z };
    },
    anchorAtFeet() {
      context.anchor = { x: Math.floor(origin.x), y: Math.floor(origin.y), z: Math.floor(origin.z) };
    },
    /** Record a block at absolute world coordinates. */
    put(x, y, z, block) {
      if (inWorld(x, y, z) && y > 0) {
        edits.push([voxelIndex(x, y, z), block]);
      }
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

/** onTheSpot: at the origin, not ahead of it. Returns the message to show, or null when the text does not name anything buildable. */
export function build(text, origin, forwardX, forwardZ, onTheSpot = false) {
  const first = makeContext(text, origin, forwardX, forwardZ, onTheSpot);
  const blueprint = BLUEPRINTS.find(([matches]) => matches(text, first));
  if (!blueprint) {
    return null;
  }
  const plan = (x, z) => {
    const context = makeContext(text, origin, x, z, onTheSpot);
    return { context, edits: context.edits, name: blueprint[1](context) };
  };
  const { context, name } = onTheSpot ? plan(forwardX, forwardZ) : openSide(origin, forwardX, forwardZ, plan);
  placeWithUndo(context.edits);
  burst(new THREE.Vector3(context.anchor.x, context.anchor.y + 2, context.anchor.z), CONFETTI, 30, 8);
  return name + ' appeared. Type undo to take it back.';
}

/**
 * Run the matching blueprint around an imaginary spot, as seen by somebody looking towards +z.
 * Returns { name, cells: [[x, y, z, block]] } measured from that spot, or null.
 */
export function planBuild(text) {
  const context = makeContext(text, { x: 0, y: 0, z: 0 }, 0, 1);
  const blueprint = BLUEPRINTS.find(([matches]) => matches(text, context));
  if (!blueprint) {
    return null;
  }
  const cells = new Map();
  context.anchorAhead = () => Object.assign(context.anchor, { x: 0, y: 0, z: 0 });
  context.anchorAtFeet = context.anchorAhead;
  context.put = (x, y, z, block) => cells.set([x, y, z].join(), [x, y, z, block]);
  const name = blueprint[1](context);
  return { name, cells: [...cells.values()] };
}
