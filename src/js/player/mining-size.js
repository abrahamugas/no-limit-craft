/*
 * How much the Sparkstone pickaxe mines at once.
 *
 * What: any size from 1 x 1 to 10 x 10 blocks, wide x high and always one block deep, and a frame in the world
 *   around what the next hit takes.
 * How: the size is G.set.mine, [wide, high], so each browser remembers its own. mineCells() lays the square on the side of
 *   the block you look at. An even size has no middle block, so it leans towards the half that you point at.
 *   On a wall it doesn't go below your feet while you walk, so a tunnel keeps its floor.
 *   On floors and ceilings "high" is how far it goes in front of you.
 *   Set in ui/mine-box.js (right click with the pickaxe) or in words: "mine 8 x 8".
 * Exports: MOST_WIDE, mineSize, sizeName, readSize, setMineSize, isMineCommand, runMineCommand, mineCells, drawMineFrame.
 * Careful: only plain blocks go along with the one you hit. Doors, chests, moss, liquids and blocks that do something
 *   stay, and hitting one of those takes only that one. Gloomroot goes along only for players with its power.
 */
import { G, P, W, saveSettings } from '../core/state.js';
import { camera, scene } from '../core/renderer.js';
import { BLOCKS, isChest, isGloomroot } from '../data/blocks.js';
import { inWorld, readCell, voxelIndex } from '../world/voxels.js';
import { mayBreakGloomroot } from './gloomroot.js';

export const MOST_WIDE = 10;

const isSize = (n) => Number.isInteger(n) && n >= 1 && n <= MOST_WIDE;

export function mineSize() {
  const size = G.set.mine;
  return Array.isArray(size) && size.length === 2 && size.every(isSize) ? size : [1, 1];
}

export const sizeName = ([wide, high]) => `${wide} x ${high}`;

const SIZE = String.raw`(\d+)\s*(?:x|\u00d7|\*|by)\s*(\d+)`;
const WHOLE_SIZE = new RegExp(`^\\s*${SIZE}\\s*$`, 'i');
const COMMAND = new RegExp(
  '^(?:mine|(?:(?:set|make|change) )?(?:my |the )?(?:(?:spark ?stone |spark )?pick ?axe|mining)(?: size)?(?: mine)?(?: to)?)' +
    ` ${SIZE}(?: blocks?)?$`,
  'i',
);

/** "8 x 8", "3 by 5" or just "4" as [wide, high], or null. It can still be too big. */
export function readSize(text) {
  const match = text.match(WHOLE_SIZE) || text.match(/^\s*(\d+)\s*$/);
  return match && [+match[1], +(match[2] ?? match[1])];
}

/** Returns false, and changes nothing, when that size isn't allowed. */
export function setMineSize(size) {
  if (!size.every(isSize)) {
    return false;
  }
  G.set.mine = size;
  saveSettings();
  return true;
}

export const isMineCommand = (text) => COMMAND.test(text);

export function runMineCommand(text) {
  const [, wide, high] = text.match(COMMAND);
  return setMineSize([+wide, +high])
    ? `Your Sparkstone pickaxe mines ${sizeName(mineSize())} blocks at once.`
    : `The pickaxe can mine from 1 x 1 up to ${MOST_WIDE} x ${MOST_WIDE}.`;
}

function isPlain(index) {
  const block = readCell(index);
  const record = BLOCKS[block];
  return (
    !!record &&
    !record.liquid &&
    !record.door &&
    !record.act &&
    !isChest(block) &&
    !W.moss.has(index) &&
    (!isGloomroot(block) || mayBreakGloomroot())
  );
}

/** The first of `size` cells in a row around `cell`, when `point` is where on that line you look. */
const firstOf = (cell, size, point) =>
  cell - Math.floor(size / 2) + (size % 2 === 0 && point - cell >= 0.5 ? 1 : 0);

/** The square on the side that a ray cast hit: { from: [x, y, z], size: [x, y, z], axis: 0 to 2 across the depth }. */
function mineArea(target) {
  const cell = [target.x, target.y, target.z];
  const axis = target.n.findIndex((n) => n !== 0);
  const [wide, high] = mineSize();
  const size = [1, 1, 1];
  const from = [...cell];
  if (axis < 0) {
    return { from, size, axis: 0 };
  }
  // On a floor or ceiling, "wide" is from left to right as you see it.
  const looksAlongX = Math.abs(Math.sin(P.yaw)) > 0.7;
  const across = axis === 1 ? (looksAlongX ? 2 : 0) : 2 - axis;
  const other = axis === 1 ? 2 - across : 1;
  size[across] = wide;
  size[other] = high;
  const direction = camera.getWorldDirection(new THREE.Vector3());
  const point =
    target.at || camera.getWorldPosition(new THREE.Vector3()).addScaledVector(direction, target.t).toArray();
  for (const i of [across, other]) {
    from[i] = firstOf(cell[i], size[i], point[i]);
  }
  const feet = Math.floor(P.p.y + 0.01);
  if (axis !== 1 && !P.fly && G.mode !== 'spectator' && cell[1] >= feet) {
    from[1] = Math.max(from[1], feet);
  }
  return { from, size, axis };
}

/** The cells that break together with the one a ray cast hit, without that one itself. */
export function mineCells(target) {
  const hit = voxelIndex(target.x, target.y, target.z);
  if (!isPlain(hit)) {
    return [];
  }
  const { from, size } = mineArea(target);
  const cells = [];
  for (let x = from[0]; x < from[0] + size[0]; x++) {
    for (let y = from[1]; y < from[1] + size[1]; y++) {
      for (let z = from[2]; z < from[2] + size[2]; z++) {
        const index = inWorld(x, y, z) ? voxelIndex(x, y, z) : hit;
        if (index !== hit && isPlain(index)) {
          cells.push(index);
        }
      }
    }
  }
  return cells;
}

// ---- the frame ----

const THICK = 0.05;
let frame = null;

function makeFrame() {
  // It shows through blocks, so that uneven ground can't hide it.
  const material = new THREE.MeshBasicMaterial({
    color: '#9df3ff',
    transparent: true,
    opacity: 0.8,
    depthTest: false,
  });
  frame = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    bar.renderOrder = 5;
    frame.add(bar);
  }
  scene.add(frame);
}

/** Every frame. `target` is what the pickaxe would hit, or null to show nothing. */
export function drawMineFrame(target) {
  const shown =
    !!target && mineSize().some((n) => n > 1) && isPlain(voxelIndex(target.x, target.y, target.z));
  if (frame) {
    frame.visible = shown;
  }
  if (!shown) {
    return;
  }
  if (!frame) {
    makeFrame();
  }
  const { from, size, axis } = mineArea(target);
  const flat = [0, 1, 2].filter((i) => i !== axis);
  frame.children.forEach((bar, i) => {
    const along = flat[i >> 1];
    const side = flat[1 - (i >> 1)];
    const place = [0, 0, 0];
    const scale = [THICK, THICK, THICK];
    place[axis] = from[axis] + (target.n[axis] > 0 ? 1 : 0);
    place[along] = from[along] + size[along] / 2;
    place[side] = from[side] + (i % 2) * size[side];
    scale[along] = size[along] + THICK;
    bar.position.set(...place);
    bar.scale.set(...scale);
  });
}
