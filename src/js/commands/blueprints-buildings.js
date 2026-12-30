/*
 * Blueprints for buildings and other made things.
 *
 * What: castle, house, prank dungeon, ship, pool, bridge, stairs, tower, wall and statue.
 * How: each entry is [matches(text, context), blueprint(context)]. A blueprint places its anchor, calls
 *   context.set / facing / put for every block and returns the name used in the message. See
 *   builder.js for the context. Writing block 0 carves air, which is how rooms are hollowed out.
 * Exports: BUILDINGS, a table of name -> [matches, blueprint].
 * Careful: later set() calls overwrite earlier ones at the same spot, so the order inside a blueprint
 *   matters (floors, then clearing the inside, then walls). Doors and gates face the speaker.
 */
import {
  STONE,
  PLANK,
  BRICK,
  WATER,
  LOG,
  LAMP,
  NIGHT,
  WHITE,
  PURPLE,
  BARS,
  BOING,
  TICKLE,
  GOO,
  FAN,
  SPIN,
  PIE,
  FREEZE,
  SHRINK,
  DANCE,
} from '../data/blocks.js';
import { buildHut } from '../world/structures.js';
import { boundsOf } from './build-size.js';
import { roomDesign } from './castle-plan.js';
import { castleWish } from './castle-words.js';

const word = (pattern) => (text) => pattern.test(text);

/** The same castle that a player gets after a punch, as the sentence describes it (commands/castle-plan.js). */
function castle(c) {
  const wish = castleWish(c.text);
  const design = roomDesign('castle', wish, c.scale);
  c.anchorAhead(4 - boundsOf(design.cells).from[2]);
  const [axisX, axisZ] = c.axis;
  for (const [x, y, z, block] of design.cells) {
    c.set(x * axisZ + z * axisX, y, -x * axisX + z * axisZ, block);
  }
  return design.name;
}

function house(c) {
  c.anchorAhead(9);
  buildHut(c.anchor.x - 3, c.anchor.y - 1, c.anchor.z - 3, c.put, c.block || PLANK);
  return 'A house';
}

/** [x, z, trap block] for the eight 3 x 3 trap pads on the dungeon floor. */
const DUNGEON_TRAPS = [
  [-4, -4, BOING],
  [0, -4, TICKLE],
  [4, -4, SPIN],
  [-4, 0, FAN],
  [4, 0, DANCE],
  [-4, 4, FREEZE],
  [0, 4, SHRINK],
  [4, 4, BOING],
];

function dungeon(c) {
  c.anchorAhead(11);
  for (let x = -6; x <= 6; x++) {
    for (let z = -6; z <= 6; z++) {
      c.set(x, -1, z, (x + z) % 2 ? NIGHT : PURPLE);
      for (let y = 0; y < 5; y++) {
        const onEdge = Math.abs(x) === 6 || Math.abs(z) === 6;
        const isWindow = y > 0 && y < 4 && (x + z) % 2;
        c.set(x, y, z, onEdge ? (isWindow ? BARS : NIGHT) : 0);
      }
    }
  }
  DUNGEON_TRAPS.forEach(([x, z, trap]) => {
    for (let dx = -1; dx < 2; dx++) {
      for (let dz = -1; dz < 2; dz++) {
        c.set(x + dx, -1, z + dz, trap);
      }
    }
  });
  for (let dx = -1; dx < 2; dx++) {
    for (let dz = -1; dz < 2; dz++) {
      c.set(dx, 0, dz, GOO);
    }
  }
  c.set(-6, 2, 0, PIE);
  c.set(6, 2, 0, PIE);
  // A doorway in the wall nearest the speaker.
  const doorX = c.axis[0] ? -6 * c.axis[0] : 0;
  const doorZ = c.axis[1] ? -6 * c.axis[1] : 0;
  c.set(doorX, 0, doorZ, 0);
  c.set(doorX, 1, doorZ, 0);
  return 'A prank dungeon';
}

function ship(c) {
  c.anchorAhead(11);
  for (let along = -7; along <= 7; along++) {
    for (let across = -3; across <= 3; across++) {
      for (let y = 0; y < 4; y++) {
        const halfWidth = 3 - Math.max(0, Math.abs(along) - 4);
        const inHull = Math.abs(across) <= halfWidth - (y ? 0 : 1);
        const isKeelDeckOrSide = y === 0 || Math.abs(across) === halfWidth || y === 1;
        if (inHull && isKeelDeckOrSide) {
          c.facing(along, y, across, PLANK);
        }
      }
    }
  }
  for (let y = 2; y < 14; y++) {
    c.set(0, y, 0, LOG);
  }
  for (let y = 5; y < 12; y++) {
    for (let along = -4; along < 5; along++) {
      if (Math.abs(along) <= (12 - y) * 0.7) {
        c.facing(along, y, 1, c.block || WHITE);
      }
    }
  }
  return 'A ship';
}

function pool(c) {
  c.anchorAhead(8);
  const radius = Math.round(5 * c.scale);
  for (let x = -radius; x <= radius; x++) {
    for (let z = -radius; z <= radius; z++) {
      const onEdge = Math.abs(x) === radius || Math.abs(z) === radius;
      c.set(x, -3, z, WHITE);
      for (const y of [-2, -1]) {
        c.set(x, y, z, onEdge ? WHITE : c.block || WATER);
      }
      c.set(x, 0, z, 0);
    }
  }
  return 'A pool';
}

/** A block `distance` ahead of the speaker and `sideways` to the side, whichever way they face. */
function setAhead(c, distance, sideways, y, block) {
  const [axisX, axisZ] = c.axis;
  c.set(axisX * distance + (axisX ? 0 : sideways), y, axisZ * distance + (axisX ? sideways : 0), block);
}

function bridge(c) {
  c.anchorAtFeet();
  for (let distance = 1; distance < Math.round(18 * c.scale); distance++) {
    for (let side = -1; side < 2; side++) {
      setAhead(c, distance, side, -1, c.block || PLANK);
      if (side) {
        setAhead(c, distance, side * 2, 0, c.block || PLANK);
      }
    }
  }
  return 'A bridge';
}

function stairs(c) {
  c.anchorAtFeet();
  for (let step = 1; step < Math.round(12 * c.scale); step++) {
    for (let side = -1; side < 2; side++) {
      setAhead(c, step + 1, side, step - 1, c.block || STONE);
    }
  }
  return 'Stairs';
}

function tower(c) {
  c.anchorAhead(9);
  const height = Math.round(14 * c.scale);
  for (let y = 0; y < height; y++) {
    for (let x = -3; x < 4; x++) {
      for (let z = -3; z < 4; z++) {
        const distance = Math.hypot(x, z);
        if (distance < 3.4) {
          const isDoorway = y < 2 && !x && z * c.axis[1] <= 0 && Math.abs(z) === 3;
          const isSolid = y === height - 1 || (distance > 2.3 && !isDoorway);
          c.set(x, y, z, isSolid ? c.block || STONE : 0);
        }
      }
    }
  }
  for (let x = -3; x < 4; x += 2) {
    for (const z of [-3, 3]) {
      c.set(x, height, z, c.block || STONE);
    }
  }
  c.set(0, height, 0, LAMP);
  return 'A tower';
}

function wall(c) {
  c.anchorAhead(5);
  for (let across = -6 * c.scale; across <= 6 * c.scale; across++) {
    for (let y = 0; y < 4 * c.scale; y++) {
      c.facing(across, y, 0, c.block || BRICK);
    }
  }
  return 'A wall';
}

function statue(c) {
  c.anchorAhead(9);
  const block = c.block || STONE;
  for (const x of [-1, 1]) {
    for (let y = 0; y < 4; y++) {
      c.set(x, y, 0, block);
    }
  }
  for (let x = -1; x < 2; x++) {
    for (let y = 4; y < 8; y++) {
      for (let z = 0; z < 2; z++) {
        c.set(x, y, z, block);
      }
    }
  }
  for (const x of [-2, 2]) {
    for (let y = 4; y < 8; y++) {
      c.set(x, y, 0, block);
    }
  }
  for (let x = -1; x < 2; x++) {
    for (let y = 8; y < 11; y++) {
      for (let z = -1; z < 2; z++) {
        c.set(x, y, z, block);
      }
    }
  }
  // Glowing eyes on the side facing the speaker.
  const faceZ = c.axis[1] ? -c.axis[1] : -1;
  c.set(-1, 9, faceZ * 1, LAMP);
  c.set(1, 9, faceZ * 1, LAMP);
  return 'A statue';
}

/** [matches(text, context), blueprint]. builder.js decides the order they are tried in. */
export const BUILDINGS = {
  castle: [word(/\b(castle|fort|palace)\b/), castle],
  house: [word(/\b(house|home|hut|cabin)\b/), house],
  dungeon: [
    word(
      /\b(prank|trap|torture|tickle|maze of traps)\b.*\b(room|dungeon|machine|course|house|chamber|park)\b|\bdungeon\b/,
    ),
    dungeon,
  ],
  ship: [word(/\b(ship|boat)\b/), ship],
  pool: [word(/\b(pool|pond|lake)\b/), pool],
  bridge: [word(/\bbridge\b/), bridge],
  stairs: [word(/\b(stairs?|staircase)\b/), stairs],
  tower: [word(/\btower\b/), tower],
  wall: [word(/\bwall\b/), wall],
  statue: [word(/\b(statue|person|giant man)\b/), statue],
};
