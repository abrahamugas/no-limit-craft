/*
 * Building in snow: the Z move of the Snowcrown power.
 *
 * What: Z opens a box to type anything, a see-through picture of it then follows the crosshair, and a right
 *   click starts it building itself out of snow, layer by layer. "melt my snow" takes your builds away.
 * How: planSnow(text) finds a design: the game's own (commands/snow-designs.js) when it is exactly what the
 *   words ask for, otherwise one from Claude (commands/snow-ai.js), otherwise the nearest own design, and
 *   as a last resort the words in snow letters. stepSnow() moves the picture and, while something is being
 *   built, places the next blocks ten times a second. A higher level builds faster.
 *   Every build is remembered as { index, before, after } for each block, so that melting and "undo" put
 *   back exactly what was there.
 * Exports: planSnow, placeSnow, stepSnow, forgetSnow, isMeltSnow, meltSnow.
 * Careful: the builder's own game places the blocks with setBlocks(), like any other building, so the host's
 *   rank checks apply. Chests, doors, moss and blocks that do something are never replaced. What can be
 *   melted is forgotten when you leave the world or travel; "undo" is the host's list and only works there.
 */
import { WORLD_X, WORLD_Z } from '../core/constants.js';
import { G, P, S, W, NET } from '../core/state.js';
import { tone } from '../core/audio.js';
import { scene } from '../core/renderer.js';
import { BLOCKS, CHEST, BERRYSNOW, SNOWGLASS, SNOWLAMP } from '../data/blocks.js';
import { canBuild } from '../ranks.js';
import { voxelIndex, inWorld } from '../world/voxels.js';
import { setBlocks, rememberForUndo } from '../world/edits.js';
import { cubeGeometry } from '../entities/models.js';
import { burst } from '../entities/particles.js';
import { findDesign, letterDesign } from '../commands/snow-designs.js';
import { askForSnow, canAskForSnow } from '../commands/snow-ai.js';
import { say } from '../ui/log.js';
import { activePower, gainXp } from './abilities.js';
import { buttonsDown } from './input.js';
import { raycastBlock } from './tools.js';

const REACH = 70;
const STEP_SECONDS = 0.1;
const FLAKES = ['#ffffff', '#eef0f2', '#e9c6cf'];

/** The design waiting for a place: { name, cells, mesh }. */
let plan = null;
/** The build going on: { name, cells left [index, block], perStep, timer, record, owned }. */
let job = null;
/** Finished and running builds: lists of [index, before, after]. */
let builds = [];
/** Goes up with every new wish and world, so that a late answer from Claude is ignored. */
let wish = 0;

const ghostMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.38, depthWrite: false });
const GHOST_COLORS = { [BERRYSNOW]: '#c9607a', [SNOWGLASS]: '#a9d6cc', [SNOWLAMP]: '#ffcf80' };

function dropPlan() {
  if (plan) {
    scene.remove(plan.mesh);
    plan.mesh.dispose();
    plan = null;
  }
}

/** The picture of a design: only blocks with a free side, because the others can't be seen. */
function ghostOf(cells) {
  const filled = new Set(cells.filter(([, , , block]) => block).map((cell) => cell.slice(0, 3).join()));
  const sides = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  const shown = cells.filter(
    ([x, y, z, block]) =>
      block && sides.some(([dx, dy, dz]) => !filled.has([x + dx, y + dy, z + dz].join())),
  );
  const mesh = new THREE.InstancedMesh(cubeGeometry, ghostMaterial, shown.length);
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  shown.forEach(([x, y, z, block], i) => {
    mesh.setMatrixAt(i, matrix.makeScale(0.94, 0.94, 0.94).setPosition(x, y + 0.5, z));
    mesh.setColorAt(i, color.set(GHOST_COLORS[block] || '#ffffff'));
  });
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
}

/** The compass direction the player faces, as [x, z]. */
function facing() {
  const x = Math.sin(P.yaw);
  const z = Math.cos(P.yaw);
  return Math.abs(x) > Math.abs(z) ? [Math.sign(x), 0] : [0, Math.sign(z) || 1];
}

/** The cell the design would stand on: against the block under the crosshair. */
function aimedCell() {
  const target = raycastBlock(REACH, true);
  return target && [target.x + target.n[0], target.y + target.n[1], target.z + target.n[2]];
}

const canPlace = () =>
  activePower()?.key === 'snowcrown' && G.mode !== 'spectator' && G.role !== 'visitor' && canBuild();

/** Find a design for the typed words and hold it ready. Tells the player what happens. */
export async function planSnow(text) {
  const words = text.replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!words) {
    return;
  }
  const mine = ++wish;
  dropPlan();
  const own = findDesign(words);
  let design = own?.exact && own.cells ? own : null;
  if (!design && canAskForSnow()) {
    say(`Dreaming up \u201c${words}\u201d in snow\u2026`);
    design = await askForSnow(words);
    if (mine !== wish || !canPlace()) {
      return;
    }
  }
  design = design || (own?.cells ? own : null) || letterDesign(words);
  if (!design) {
    say('Type something with letters in it, like: castle');
    return;
  }
  plan = { ...design, mesh: ghostOf(design.cells) };
  say(`${design.name} is ready. Right-click where you want it. Press Z to type something else.`);
}

/** Blocks that a build leaves alone. */
function isProtected(index) {
  const id = W.vox[index];
  const block = BLOCKS[id];
  return W.moss.has(index) || id === CHEST || !!block?.door || !!block?.act;
}

/** Right click. Returns true when a design was waiting, so that nothing else is placed. */
export function placeSnow() {
  if (!plan) {
    return false;
  }
  if (!canPlace()) {
    dropPlan();
    return false;
  }
  // Holding the button must not go on to place the block in your hand.
  delete buttonsDown[2];
  if (job) {
    say('Your snow is still building. Wait until it is finished.');
    return true;
  }
  const spot = aimedCell();
  if (!spot) {
    say('Look at the ground or a wall, then right-click.');
    return true;
  }
  const [forwardX, forwardZ] = facing();
  const cells = [];
  const record = [];
  for (const [x, y, z, block] of plan.cells) {
    const cell = [spot[0] + x * forwardZ + z * forwardX, spot[1] + y, spot[2] - x * forwardX + z * forwardZ];
    const index = voxelIndex(...cell);
    if (inWorld(...cell) && cell[1] > 0 && W.vox[index] !== block && !isProtected(index)) {
      cells.push([index, block]);
      record.push([index, W.vox[index], block]);
    }
  }
  if (!cells.length) {
    say('There is no room for it there.');
    return true;
  }
  const owned = activePower();
  job = {
    name: plan.name,
    cells,
    perStep: Math.max(6, Math.ceil(cells.length / (100 - owned.level * 6))),
    timer: 0,
    owned,
  };
  builds.push(record);
  if (!NET.client) {
    job.undo = record.map(([index, before]) => [index, before]);
    rememberForUndo(job.undo);
  }
  dropPlan();
  S.swing = 1;
  tone(330, 0.5, 'sine', 660);
  return true;
}

function stepJob(dt) {
  // "undo" took the build back while it was still growing.
  if (job.undo && !G.undo.includes(job.undo)) {
    job = null;
    return;
  }
  job.timer -= dt;
  if (job.timer > 0) {
    return;
  }
  job.timer = STEP_SECONDS;
  const batch = job.cells.splice(0, job.perStep);
  setBlocks(batch, 1);
  for (const [index] of batch.filter((cell, i) => i % Math.ceil(batch.length / 4) === 0)) {
    const spot = new THREE.Vector3(
      (index % WORLD_X) + 0.5,
      Math.floor(index / WORLD_X / WORLD_Z) + 0.5,
      (Math.floor(index / WORLD_X) % WORLD_Z) + 0.5,
    );
    burst(spot, FLAKES, 3, 1.6);
  }
  tone(500 + Math.random() * 500, 0.07, 'sine', 900);
  if (!job.cells.length) {
    say(`${job.name} is finished. Say \u201cmelt my snow\u201d to take it away.`);
    gainXp(job.owned, 4);
    tone(520, 0.6, 'triangle', 1040);
    job = null;
  }
}

/** Every frame: move the picture to where you look, and go on building. */
export function stepSnow(dt) {
  if (plan) {
    if (!canPlace()) {
      dropPlan();
    } else {
      const spot = aimedCell();
      const [forwardX, forwardZ] = facing();
      plan.mesh.visible = !!spot;
      if (spot) {
        plan.mesh.position.set(spot[0] + 0.5, spot[1], spot[2] + 0.5);
        plan.mesh.rotation.y = Math.atan2(forwardX, forwardZ);
      }
    }
  }
  if (job) {
    stepJob(dt);
  }
}

/** Another world or dimension: nothing here belongs to it. */
export function forgetSnow() {
  wish++;
  dropPlan();
  job = null;
  builds = [];
}

export const isMeltSnow = (text) =>
  /^(melt|clear|remove|delete|undo|erase|take away|get rid of)\b.*\b(my|the|all)\b.*\bsnow( ?(builds?|buildings?|stuff|things?))?$/.test(
    text,
  );

/** "melt my snow": put back what was there, except where somebody has changed it since. */
export function meltSnow() {
  job = null;
  let count = 0;
  // Newest first, so that overlapping builds end with what was there before the first one.
  for (const record of builds.reverse()) {
    const edits = record
      .filter(([index, before, after]) => W.vox[index] === after && before !== after)
      .map(([index, before]) => [index, before]);
    count += edits.length;
    setBlocks(edits, 1);
  }
  builds = [];
  return count ? 'Your snow has melted, and everything is back as it was.' : 'You have no snow builds here.';
}
