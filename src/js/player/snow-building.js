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
 *   The plant power builds the same way out of plants (X). MATTERS says what differs, and "clear my plants"
 *   takes those builds away.
 *   Alchemy makes things out of the ground (Z). payWith() in player/alchemy-ground.js finds the blocks for it around
 *   the place, and taking those away is part of the same build, so undoing it fills the hole again. The words for a
 *   real weapon or suit go to makeItem() in player/alchemy.js instead.
 *   buildHere() starts a build at once in front of the player, for orders in a Frost Realm or Gloom Domain.
 * Exports: planSnow, placeSnow, buildHere, stepSnow, forgetSnow, isMeltSnow, isClearPlants, isClearAlchemy, meltSnow.
 * Careful: the builder's own game places the blocks with setBlocks(), like any other building, so the host's
 *   rank checks apply. Nothing is put where a player stands. Chests, doors, moss and blocks that do something are never replaced. What can be
 *   melted is forgotten when you leave the world or travel; "undo" is the host's list and only works there.
 */
import { G, P, S, W, NET } from '../core/state.js';
import { tone } from '../core/audio.js';
import { scene } from '../core/renderer.js';
import {
  BLOCKS,
  CHEST,
  isGloomroot,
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
import { canBuild } from '../ranks.js';
import { voxelIndex, inWorld, isSolid, cellOf, middleOf, readCell } from '../world/voxels.js';
import { holdsSomebody } from '../world/frost-realm.js';
import { everyone } from '../net/link.js';
import { putBack, setBlocks, rememberForUndo } from '../world/edits.js';
import { cubeGeometry } from '../entities/models.js';
import { burst } from '../entities/particles.js';
import { findDesign, letterDesign } from '../commands/snow-designs.js';
import { findPlantDesign, plantLetters } from '../commands/plant-designs.js';
import { askForSnow, canAskForSnow } from '../commands/snow-ai.js';
import { isCanceled } from '../world/domain-rule.js';
import { say } from '../ui/log.js';
import { activePower, gainXp } from './abilities.js';
import { drawCircle, makeItem } from './alchemy.js';
import { forgetGround, groundName, noteTaken, payWith, realItem } from './alchemy-ground.js';
import { buttonsDown } from './input.js';
import { raycastBlock } from './tools.js';

const REACH = 70;
const STEP_SECONDS = 0.1;
/** A design for alchemy: the names don't speak of snow, and windows are holes, because the ground has no glass. */
const outOfGround = (design) =>
  design && {
    ...design,
    name: design.name.replace(/^A snow /, 'A ').replace(/ in snow$/, ' out of the ground'),
    cells: design.cells?.map(([x, y, z, block]) => [x, y, z, block === SNOWGLASS ? 0 : block]),
  };

/** The things to build with. `find` and `letters` turn words into a design. */
const MATTERS = {
  snow: {
    power: 'snowcrown',
    key: 'Z',
    flakes: ['#ffffff', '#eef0f2', '#e9c6cf'],
    find: (words) => findDesign(words),
    letters: (words) => letterDesign(words),
    dreaming: 'in snow',
    busy: 'Your snow is still building',
    remove: 'melt my snow',
    gone: 'Your snow has melted, and everything is back as it was.',
    none: 'You have no snow builds here.',
  },
  plants: {
    power: 'plant',
    key: 'X',
    flakes: ['#4c7a34', '#7fae3c', '#cf6f93'],
    find: (words) => findPlantDesign(words),
    letters: (words) => plantLetters(words),
    dreaming: 'in plants',
    busy: 'Your plants are still growing',
    remove: 'clear my plants',
    gone: 'Your plants have gone back into the ground, and everything is as it was.',
    none: 'You have no plant builds here.',
  },
  // Only by order in a Gloom Domain, see buildHere().
  moss: {
    power: 'gloomroot',
    flakes: ['#7f8f35', '#a9b53c', '#ffb84a'],
    busy: 'The moss is still building',
    remove: 'clear my moss',
    gone: 'What your moss built is gone, and everything is back as it was.',
    none: '',
  },
  alchemy: {
    power: 'alchemy',
    key: 'Z',
    flakes: ['#e0a83a', '#fff0b8', '#8a6a4a'],
    ghost: '#e2b765',
    find: (words) => outOfGround(findDesign(words)),
    letters: (words) => outOfGround(letterDesign(words)),
    dreaming: 'out of the ground',
    busy: 'Your circle is still at work',
    remove: 'clear my alchemy',
    gone: 'What you made has gone back into the ground, and everything is as it was.',
    none: 'You have made nothing here.',
  },
};

/** The design waiting for a place: { name, cells, mesh }. */
let plan = null;
/** The build going on: { name, cells left [index, block], perStep, timer, record, owned }. */
let job = null;
/** Finished and running builds: lists of [index, before, after]. */
let builds = [];
/** Goes up with every new wish and world, so that a late answer from Claude is ignored. */
let wish = 0;

const ghostMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.38, depthWrite: false });
const GHOST_COLORS = {
  [BERRYSNOW]: '#c9607a',
  [SNOWGLASS]: '#a9d6cc',
  [SNOWLAMP]: '#ffcf80',
  [LIVEHEDGE]: '#6fae4a',
  [VINEWOOD]: '#9a8a50',
  [PETALS]: '#e58fb0',
  [SUNPETALS]: '#f0c050',
  [DEWPANE]: '#c8f0d0',
  [GLOWBUD]: '#ffe9a0',
};

function dropPlan() {
  if (plan) {
    scene.remove(plan.mesh);
    plan.mesh.dispose();
    plan = null;
  }
}

/** The picture of a design: only blocks with a free side, because the others can't be seen. */
function ghostOf(cells, plain = '#ffffff') {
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
    ([x, y, z, block]) => block && sides.some(([dx, dy, dz]) => !filled.has([x + dx, y + dy, z + dz].join())),
  );
  const mesh = new THREE.InstancedMesh(cubeGeometry, ghostMaterial, shown.length);
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  shown.forEach(([x, y, z, block], i) => {
    mesh.setMatrixAt(i, matrix.makeScale(0.94, 0.94, 0.94).setPosition(x, y + 0.5, z));
    mesh.setColorAt(i, color.set(GHOST_COLORS[block] || plain));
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

const canPlace = (matter) =>
  activePower()?.key === MATTERS[matter].power &&
  G.mode !== 'spectator' &&
  G.role !== 'visitor' &&
  !isCanceled() &&
  canBuild();

/** Find a design for the typed words and hold it ready. Tells the player what happens. */
export async function planSnow(text, matter = 'snow') {
  const { find, letters, dreaming, key } = MATTERS[matter];
  const words = text.replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!words) {
    return;
  }
  const mine = ++wish;
  dropPlan();
  const item = matter === 'alchemy' && realItem(words);
  if (item) {
    say(makeItem(item));
    return;
  }
  const own = find(words);
  let design = own?.exact && own.cells ? own : null;
  if (!design && canAskForSnow()) {
    say(`Dreaming up \u201c${words}\u201d ${dreaming}\u2026`);
    design = await askForSnow(words, matter);
    design = matter === 'alchemy' ? outOfGround(design) : design;
    if (mine !== wish || !canPlace(matter)) {
      return;
    }
  }
  design = design || (own?.cells ? own : null) || letters(words);
  if (!design) {
    say('Type something with letters in it, like: castle');
    return;
  }
  plan = { ...design, matter, mesh: ghostOf(design.cells, MATTERS[matter].ghost) };
  say(`${design.name} is ready. Right-click where you want it. Press ${key} to type something else.`);
}

/** Blocks that a build leaves alone. */
function isProtected(index) {
  const id = readCell(index);
  const block = BLOCKS[id];
  return W.moss.has(index) || isGloomroot(id) || id === CHEST || !!block?.door || !!block?.act;
}

/** Right click. Returns true when a design was waiting, so that nothing else is placed. */
export function placeSnow() {
  if (!plan) {
    return false;
  }
  if (!canPlace(plan.matter)) {
    dropPlan();
    return false;
  }
  // Holding the button must not go on to place the block in your hand.
  delete buttonsDown[2];
  if (job) {
    say(`${MATTERS[job.matter].busy}. Wait until it is finished.`);
    return true;
  }
  const spot = aimedCell();
  if (!spot) {
    say('Look at the ground or a wall, then right-click.');
    return true;
  }
  const problem = startBuild(plan, spot, () => true);
  if (problem) {
    say(problem);
    return true;
  }
  dropPlan();
  return true;
}

/** Turn the design the way the player faces and begin. `mayFill(cell, index)` can leave cells out.
 * Returns '' or what is wrong. */
function startBuild(design, spot, mayFill) {
  const [forwardX, forwardZ] = facing();
  const isAlchemy = design.matter === 'alchemy';
  let cells = [];
  for (const [x, y, z, block] of design.cells) {
    const cell = [spot[0] + x * forwardZ + z * forwardX, spot[1] + y, spot[2] - x * forwardX + z * forwardZ];
    const index = voxelIndex(...cell);
    const free =
      inWorld(...cell) && cell[1] > 0 && (isAlchemy || readCell(index) !== block) && !isProtected(index);
    if (free && mayFill(cell, index)) {
      cells.push([index, block]);
    }
  }
  if (!cells.some(([, block]) => block || !isAlchemy)) {
    return 'There is no room for it there.';
  }
  if (isAlchemy) {
    cells = payFor(cells, spot);
    if (!cells) {
      return 'There isn\u2019t enough loose ground around there for that. Try a wider open place, or something smaller.';
    }
  }
  const record = cells.map(([index, block]) => [index, readCell(index), block]);
  const owned = activePower();
  record.matter = design.matter || 'snow';
  job = {
    name: design.name,
    matter: record.matter,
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
  S.swing = 1;
  tone(330, 0.5, 'sine', 660);
  return '';
}

/** The build made of the ground around it, with the blocks to take away in between, or null without enough ground. */
function payFor(cells, spot) {
  const places = cells.map(([index]) => cellOf(index));
  const [xs, zs] = [places.map(([x]) => x), places.map(([, , z]) => z)];
  const box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  const paid = payWith(cells, box, spot[1]);
  if (!paid) {
    return null;
  }
  noteTaken(paid.taken);
  const middle = new THREE.Vector3((box[0] + box[2] + 1) / 2, spot[1], (box[1] + box[3] + 1) / 2);
  const r = Math.min(22, Math.max(2.5, Math.hypot(box[2] - box[0], box[3] - box[1]) / 2 + 1.5));
  drawCircle({ p: middle, r, seconds: 10, grow: 0.8 });
  say(`The circle takes ${paid.taken.length} blocks of the ground, mostly ${groundName(paid.taken)}.`);
  const mixed = [];
  paid.cells.forEach((cell, i) => {
    if (paid.taken[i]) {
      mixed.push([paid.taken[i][0], 0]);
    }
    mixed.push(cell);
  });
  return mixed;
}

/** Build in front of the player, only in free cells inside `realm`. Returns the message to show. */
export function buildHere(design, realm) {
  const matter = design.matter || 'snow';
  if (!canPlace(matter)) {
    return 'You can\u2019t build here.';
  }
  if (job) {
    return `${job.matter === 'snow' ? 'The ice is still building' : MATTERS[job.matter].busy}. Wait until it is finished.`;
  }
  const [forwardX, forwardZ] = facing();
  const nearest = Math.min(...design.cells.map(([, , z]) => z));
  const ahead = 4 - nearest;
  const x = Math.floor(P.p.x) + forwardX * ahead;
  const z = Math.floor(P.p.z) + forwardZ * ahead;
  // Stand it on the ground there, unless that is much higher or lower than the player.
  let y = Math.floor(P.p.y + 0.1);
  for (let step = 0; step < 6 && isSolid(x, y, z); step++, y++);
  for (let step = 0; step < 6 && !isSolid(x, y - 1, z); step++, y--);
  const inside = (cell, index) =>
    realm.p.distanceTo(new THREE.Vector3(cell[0] + 0.5, cell[1] + 0.5, cell[2] + 0.5)) < realm.r - 0.5 &&
    !isSolid(...cell) &&
    !W.moss.has(index);
  if (startBuild(design, [x, y, z], inside)) {
    return 'There is no room for it there. Turn around and try again.';
  }
  return `${design.name}, coming up.`;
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
  const bodies = everyone();
  const batch = job.cells.splice(0, job.perStep).filter(([index, block]) => {
    const [x, y, z] = cellOf(index);
    return !block || !holdsSomebody(x, y, z, bodies);
  });
  setBlocks(batch, 1);
  for (const [index] of batch.filter((cell, i) => i % Math.ceil(batch.length / 4 || 1) === 0)) {
    burst(middleOf(index), MATTERS[job.matter].flakes, 3, 1.6);
  }
  tone(500 + Math.random() * 500, 0.07, 'sine', 900);
  if (!job.cells.length) {
    say(`${job.name} is finished. Say \u201c${MATTERS[job.matter].remove}\u201d to take it away.`);
    gainXp(job.owned, 4);
    tone(520, 0.6, 'triangle', 1040);
    job = null;
  }
}

/** Every frame: move the picture to where you look, and go on building. */
export function stepSnow(dt) {
  if (plan) {
    if (!canPlace(plan.matter)) {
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
  forgetGround();
}

export const isMeltSnow = (text) =>
  /^(melt|clear|remove|delete|undo|erase|take away|get rid of)\b.*\b(my|the|all)\b.*\bsnow( ?(builds?|buildings?|stuff|things?))?$/.test(
    text,
  );

export const isClearPlants = (text) =>
  /^(clear|remove|delete|undo|erase|cut|take away|get rid of)\b.*\b(my|the|all)\b.*\bplants?( ?(builds?|buildings?|creations?|stuff|things?))?$/.test(
    text,
  );

/** "take away my alchemy" without "builds" means the power itself, see commands/ability-commands.js. */
export const isClearAlchemy = (text) =>
  /^(clear|undo|put back|erase)\b.*\b(my|the|all)\b.*\balchemy( ?(builds?|buildings?|creations?|stuff|things?))?$/.test(
    text,
  ) ||
  /^(remove|delete|take away|get rid of)\b.*\b(my|the|all)\b.*\balchemy ?(builds?|buildings?|creations?|stuff|things?)$/.test(
    text,
  );

/** "melt my snow", "clear my plants" or "clear my alchemy": put back what was there, except where somebody has changed it since. */
export function meltSnow(matter = 'snow') {
  if (job?.matter === matter) {
    job = null;
  }
  let count = 0;
  // Newest first, so that overlapping builds end with what was there before the first one.
  for (const record of builds.filter((build) => build.matter === matter).reverse()) {
    const edits = record
      .filter(([index, before, after]) => readCell(index) === after && before !== after)
      .map(([index, before]) => [index, before]);
    count += edits.length;
    putBack(edits, 1);
  }
  builds = builds.filter((build) => build.matter !== matter);
  return count ? MATTERS[matter].gone : MATTERS[matter].none;
}
