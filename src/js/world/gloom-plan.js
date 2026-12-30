/*
 * What grows in the middle of a Gloom Domain.
 *
 * What: seven roots as thick as trees claw out of the ground and close above a ring of standing stones, with a
 *   cairn of glowing rock between them.
 * How: gloomCells() gives [x, y, z, block, 1 if it belongs to the cairn] around the middle, drawn once. world/frost-realm.js grows it and takes it
 *   away again, the same way as the ice castle. `cairn` is where the cairn stands on the z axis. It heals the
 *   maker of the domain until others have broken it (stepCairn there); the glow that winds up its sides shows that it lives.
 * Exports: gloomCells.
 * Careful: stay within CASTLE_REACH of world/frost-realm.js. This is plain Gloomroot, not moss that belongs to
 *   somebody (world/moss.js), so golems don't climb out of it by themselves.
 */
import { GLOOMROOT, GLOOMGLOW } from '../data/blocks.js';
import { lib } from './landmarks/shapes.js';

const ROOTS = 7;
const STONES = 9;
const RING = 12;
const TURN = Math.PI * 2;

let plan = null;

export function gloomCells(cairn) {
  if (plan) {
    return plan;
  }
  const rock = lib('Raw duskstone');
  const cells = new Map();
  let part = 0;
  const set = (x, y, z, block) => {
    const cell = [Math.round(x), Math.round(y), Math.round(z), block, part];
    cells.set(cell.slice(0, 3).join(), cell);
  };
  /** A lump of blocks. Its skin is `outside`. */
  const lump = (x, y, z, radius, inside, outside) => {
    const reach = Math.ceil(radius);
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dz = -reach; dz <= reach; dz++) {
          const distance = Math.hypot(dx, dy, dz);
          if (distance <= radius && y + dy >= 0) {
            set(x + dx, y + dy, z + dz, distance > radius - 1 ? outside : inside);
          }
        }
      }
    }
  };
  // The roots: out of the ground at the edge, up, and in over the middle, thinner and thinner.
  for (let i = 0; i < ROOTS; i++) {
    const angle = ((i + 0.5) / ROOTS) * TURN;
    const tall = 17 + ((i * 5) % 4);
    for (let step = 0; step <= 44; step++) {
      const t = step / 44;
      const out = 19 + 2 * Math.sin(t * Math.PI) - 16 * t * t;
      const y = tall * Math.sin((t * Math.PI) / 1.75);
      const twist = angle + 0.35 * Math.sin(t * 5 + i);
      const bud = step % 11 === 8;
      lump(
        Math.sin(twist) * out,
        y,
        Math.cos(twist) * out,
        2.3 * (1 - t) + 0.6,
        rock,
        bud ? GLOOMGLOW : GLOOMROOT,
      );
    }
  }
  // Standing stones of uneven height, each with a cap of moss.
  for (let i = 0; i < STONES; i++) {
    const angle = (i / STONES) * TURN;
    const [x, z] = [Math.sin(angle) * RING, Math.cos(angle) * RING];
    const tall = 4 + ((i * 7) % 5);
    for (let y = 0; y <= tall; y++) {
      const lean = y * 0.12;
      for (const [dx, dz] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ]) {
        set(
          x - Math.sin(angle) * lean + dx,
          y,
          z - Math.cos(angle) * lean + dz,
          y === tall ? GLOOMROOT : rock,
        );
      }
    }
    set(x, tall + 1, z, i % 3 ? GLOOMROOT : GLOOMGLOW);
  }
  // The cairn: three stones on top of each other, with light in the gaps.
  part = 1;
  for (const [y, radius] of [
    [1.5, 3.2],
    [5.5, 2.4],
    [8.5, 1.7],
  ]) {
    lump(0, y, cairn, radius, GLOOMGLOW, rock);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        set(dx, Math.floor(y + radius), cairn + dz, GLOOMGLOW);
      }
    }
  }
  // Glowing Gloomroot winds up its sides.
  for (const cell of cells.values()) {
    const [x, y, z, block, isCairn] = cell;
    const turn = Math.atan2(x, z - cairn) / TURN + y * 0.11 + 1;
    if (isCairn && block === rock && (turn * 2) % 1 < 0.24) {
      cell[3] = GLOOMGLOW;
    }
  }
  plan = [...cells.values()];
  return plan;
}
