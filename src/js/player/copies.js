/*
 * Making more of yourself with Mimic (the M key).
 *
 * What: somebody who is a block leaves real blocks of that kind, and somebody who is a weapon or a suit leaves
 *   ones that everybody can pick up (entities/lying-items.js). Hidden among them they are hard to find.
 * How: pressing M puts one next to you, behind you if there is room. Keeping it down leaves one wherever you have
 *   been. A block goes into the cell you just left as soon as you are out of it.
 * Exports: canCopySelf, copySelf, stepCopies.
 * Careful: M opens the menu for everybody else. Liquids, doors and blocks that do something when used can't be
 *   copied: no water without end, no second PowerSchool register and no Sparkstone for nothing.
 */
import { E, G, P } from '../core/state.js';
import { tone } from '../core/audio.js';
import { BLOCKS, GLOOMROOT } from '../data/blocks.js';
import { canBuild } from '../ranks.js';
import { otherPlayers } from '../net/link.js';
import { askForCopy } from '../net/mimic-messages.js';
import { getBlock, inWorld, voxelIndex } from '../world/voxels.js';
import { rememberForUndo, setBlocks } from '../world/edits.js';
import { burst } from '../entities/particles.js';
import { collides } from '../entities/physics.js';
import { say } from '../ui/log.js';
import { bodyHalf, bodyHeight } from './body.js';
import { canMimic } from './form.js';
import { keysDown } from './input.js';

const KINDS = ['b', 'w', 'a'];
/** Weapons and suits stand this far apart. */
const ITEM_GAP = 1.2;
const DEEPEST_DROP = 20;

/** While M is down: { last where you were, cells left but not free yet, undo record }. */
let trail = null;

export const canCopySelf = () => KINDS.includes(P.form?.kind) && canMimic() && !P.wearer;

const cellNow = () => [Math.floor(P.p.x), Math.floor(P.p.y + 0.01), Math.floor(P.p.z)];

/** Directions to try: behind you, the two sides, in front of you. */
function directions() {
  const back = [-Math.sin(P.yaw), -Math.cos(P.yaw)];
  const [x, z] = Math.abs(back[0]) > Math.abs(back[1]) ? [Math.sign(back[0]), 0] : [0, Math.sign(back[1])];
  return [
    [x, z],
    [z, -x],
    [-z, x],
    [-x, -z],
  ];
}

const inCell = (p, half, height, [x, y, z]) =>
  p.x + half > x &&
  p.x - half < x + 1 &&
  p.z + half > z &&
  p.z - half < z + 1 &&
  p.y + height > y &&
  p.y < y + 1;

const amIn = (cell) => inCell(P.p, bodyHalf(), bodyHeight(), cell);

/** Put a block of my kind there, for everybody. Nobody gets walled in. */
function leaveBlock(cell) {
  const current = getBlock(...cell);
  const taken =
    otherPlayers().some((other) => other.mode !== 'spectator' && inCell(other.p, 0.3, 1.7, cell)) ||
    E.mobs.some(({ p, t, s }) => inCell(p, 0.35 * t.s * s, t.s * s, cell));
  if (!inWorld(...cell) || (current && !BLOCKS[current]?.liquid) || taken || amIn(cell)) {
    return false;
  }
  const index = voxelIndex(...cell);
  trail.undo.push([index, current]);
  if (trail.undo.length === 1) {
    rememberForUndo(trail.undo);
  }
  setBlocks([[index, P.form.id]]);
  tone(220, 0.06, 'triangle', 260);
  return true;
}

/** Put a weapon or suit like me there, on the ground below. */
function leaveItem(x, y, z) {
  const spot = new THREE.Vector3(x, y, z);
  const height = P.form.kind === 'w' ? 0.95 : 1.7;
  if (collides(spot, 0.3, height)) {
    return false;
  }
  while (y - spot.y < DEEPEST_DROP) {
    spot.y -= 0.05;
    if (collides(spot, 0.3, height)) {
      spot.y += 0.05;
      askForCopy(P.form.key, spot, P.yaw);
      burst(spot, ['#c08ae0', '#f2d5ff', '#ffffff'], 10, 2);
      tone(520, 0.1, 'sine', 760);
      return true;
    }
  }
  return false;
}

/** M goes down. */
export function copySelf() {
  const { form } = P;
  trail = { last: P.p.clone(), cell: cellNow(), waiting: [], undo: [], key: form.key };
  if (form.kind !== 'b') {
    if (!directions().some(([x, z]) => leaveItem(P.p.x + x * ITEM_GAP, P.p.y, P.p.z + z * ITEM_GAP))) {
      say('There is no room for another one of you here.');
    }
    return;
  }
  const block = BLOCKS[form.id];
  const special = block.liquid || block.door || block.act || block.hide || form.id === GLOOMROOT;
  if (special || !canBuild()) {
    trail = null;
    say(special ? `You can\u2019t make more of ${block.n}.` : 'You can\u2019t place blocks here.');
    return;
  }
  const [x, y, z] = trail.cell;
  // A still block is drawn in the middle of its cell. Standing there too leaves the cells around it free.
  const middle = new THREE.Vector3(x + 0.5, P.p.y, z + 0.5);
  if (!collides(middle, bodyHalf(), bodyHeight()) && !P.wall) {
    P.p.copy(middle);
  }
  if (!directions().some(([dx, dz]) => leaveBlock([x + dx, y, z + dz]))) {
    say('There is no room for another one of you here.');
  }
}

/** Every frame: leave copies behind while M is down. */
export function stepCopies() {
  if (!trail) {
    return;
  }
  if (!canCopySelf() || P.form.key !== trail.key || !G.on) {
    trail = null;
    return;
  }
  const holding = !!keysDown.KeyM;
  if (P.form.kind !== 'b') {
    if (!holding) {
      trail = null;
    } else if (P.p.distanceTo(trail.last) > ITEM_GAP) {
      const { x, y, z } = trail.last;
      leaveItem(x, y, z);
      trail.last.copy(P.p);
    }
    return;
  }
  const cell = cellNow();
  if (holding && cell.some((value, axis) => value !== trail.cell[axis])) {
    trail.waiting.push(trail.cell);
    trail.cell = cell;
  }
  trail.waiting = trail.waiting.filter((left) => {
    if (amIn(left)) {
      return true;
    }
    leaveBlock(left);
    return false;
  });
  if (!holding && !trail.waiting.length) {
    trail = null;
  }
}
