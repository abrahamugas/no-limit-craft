/*
 * Moss traps.
 *
 * What: grows a cage of moss around a creature, which then cannot move or attack until the maker of the
 *   moss breaks a piece. The creature itself does not change.
 * How: trapCreature() works out how much room the creature needs, then fills the empty cells around it:
 *   a floor, a low ring, pillars with gaps to look through, and a roof. The creature gets
 *   trap (the number its pieces share, see world/moss.js) and pin (where it is held). creature-ai.js
 *   keeps a creature with a trap at its pin.
 *   growCage() does the same around a player. Whoever is held long enough turns (entities/servants.js).
 *   Nothing has to stand on the ground. Moss only exists below the top of the world, so whoever flies higher than
 *   that is pulled down to where the cage fits.
 *   Where nothing is empty around a player, as in a glass box of their size, the blocks around them turn into moss.
 * Exports: trapCreature, growCage.
 * Careful: host only. Cells with a player in them stay open. A guardian cannot be trapped by its owner.
 */
import { WORLD_TOP } from '../core/constants.js';
import { W } from '../core/state.js';
import { tone } from '../core/audio.js';
import { voxelIndex, inWorld, isSolid } from '../world/voxels.js';
import { mayGrowInto, placeMoss, newTrap } from '../world/moss.js';
import { burst } from './particles.js';

const MOSS_COLORS = ['#7f8f35', '#5a3524', '#ffb84a'];

/** The cells around a creature that a trap fills. */
function cageCells(creature, players, mayFill = mayGrowInto) {
  const size = creature.t.s * creature.s;
  const upright = ['biped', 'tickler', 'cairn', 'hand'].includes(creature.t.look);
  // The ring stands this many cells from the middle; small creatures fit in a single cell.
  const ring = Math.min(4, Math.max(0, Math.ceil(0.5 * size - 0.75))) + 1;
  const height = Math.min(9, Math.max(1, Math.ceil((upright ? 1.9 : 1.4) * size)));
  const cx = Math.floor(creature.p.x);
  const feet = Math.floor(creature.p.y + 0.1);
  const cy = Math.min(feet, WORLD_TOP - 1 - height);
  const cz = Math.floor(creature.p.z);
  const cells = [];
  for (let dx = -ring; dx <= ring; dx++) {
    for (let dz = -ring; dz <= ring; dz++) {
      const onRing = Math.max(Math.abs(dx), Math.abs(dz)) === ring;
      const pillar = onRing && (dx + ring) % 2 === 0 && (dz + ring) % 2 === 0;
      for (let dy = -1; dy <= height; dy++) {
        const wanted = dy === -1 || dy === height || (dy === 0 && onRing) || pillar;
        if (wanted && mayFill(cx + dx, cy + dy, cz + dz, players)) {
          cells.push(voxelIndex(cx + dx, cy + dy, cz + dz));
        }
      }
    }
  }
  return { cells, x: cx + 0.5, y: cy < feet ? cy + 0.05 : creature.p.y, z: cz + 0.5 };
}

/** Returns true when a new trap has grown. */
export function trapCreature(creature, owner, players) {
  if (!creature || creature.gone || creature.trap || creature.owner === owner) {
    return false;
  }
  const { cells, x, y, z } = cageCells(creature, players);
  const trap = newTrap();
  if (!placeMoss(owner, cells, trap)) {
    return false;
  }
  creature.trap = trap;
  creature.trapBy = owner;
  creature.spared = 0;
  creature.wild = 0;
  creature.v.set(0, 0, 0);
  creature.p.y = y;
  if (!isSolid(Math.floor(x), Math.floor(creature.p.y + 0.1), Math.floor(z))) {
    creature.p.x = x;
    creature.p.z = z;
  }
  creature.pin = creature.p.clone();
  burst(creature.p, MOSS_COLORS, 24, 3);
  tone(130, 0.3, 'triangle', 70);
  return true;
}

/** A cage around a player who stands here: { trap, cell one of its pieces, pin where they are held }, or null. */
export function growCage(position, owner, players) {
  const body = { t: { s: 1, look: 'biped' }, s: 1, p: position };
  const fitted = cageCells(body, players);
  const { x, y, z } = fitted;
  let { cells } = fitted;
  const trap = newTrap();
  if (!placeMoss(owner, cells, trap)) {
    cells = cageCells(body, players, (...cell) => inWorld(...cell) && isSolid(...cell)).cells;
    if (!placeMoss(owner, cells, trap)) {
      return null;
    }
  }
  const free = !isSolid(Math.floor(x), Math.floor(y + 0.1), Math.floor(z));
  const pin = free ? new THREE.Vector3(x, y, z) : position.clone();
  const cell = cells.find((index) => W.moss.get(index)?.t === trap);
  return { trap, cell, pin };
}
