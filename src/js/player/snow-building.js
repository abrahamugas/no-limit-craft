/*
 * Building in snow: the Z move of the Snowcrown power.
 *
 * What: Z opens a box to type anything and choose its size, a see-through picture of it then follows the crosshair,
 *   and a punch (or a right click) starts it building itself out of snow, layer by layer. "melt my snow" takes your builds away.
 * How: planSnow(text) finds a design: the game's own (commands/snow-designs.js) when it is exactly what the
 *   words ask for, otherwise one from Claude (commands/snow-ai.js), otherwise the nearest own design, and
 *   when nobody knows it, a best try (commands/best-try.js). "castle words" writes the words in snow letters (planWriting() without a power). stepSnow() moves the picture and, while something is being
 *   built, places the next blocks ten times a second. A higher level builds faster.
 *   Every build is remembered as { index, before, after } for each block, so that melting and "undo" put
 *   back exactly what was there.
 *   The plant power builds the same way out of plants (X). MATTERS says what differs, and "clear my plants"
 *   takes those builds away.
 *   Alchemy makes things out of the ground (Z). payWith() in player/alchemy-ground.js finds the blocks for it around
 *   the place, and taking those away is part of the same build, so undoing it fills the hole again. The words for a
 *   real weapon or suit go to makeItem() in player/alchemy.js instead.
 *   holdDesign() shows a design that is already there, for orders in your own domain or dimension.
 *   A size is a factor, see commands/build-size.js. fitted() makes a design as big as wanted, or as big as the sky
 *   allows. Something bigger than normal always stands in front of the player, never around them.
 *   After "select" (player/selecting.js) the design fills the selected space instead: fitSelection() stretches it. It
 *   stays there wherever you look, and once it is built the space is forgotten. "build a ..." and Claude's designs wait
 *   for a punch then as well: planTyped() and holdPlain(), made of ordinary blocks (the matter "plain").
 *   A punch first opens the box for describing it (ui/describe-box.js), except for orders to the ice and the plants. buildDescribed() then draws it
 *   again the way it was described (commands/describe.js), with its front where the picture had it.
 * Exports: planSnow, planTyped, planBestTry, planWriting, holdPlain, holdDesign, waitingDesign, dropDesign, placeSnow, stepSnow, forgetSnow, isMeltSnow, isClearPlants, isClearAlchemy, isClearBuild, meltSnow.
 * Careful: the builder's own game places the blocks with setBlocks(), like any other building, so the host's
 *   rank checks apply. Nothing is put where a player stands. Chests, doors, moss and blocks that do something are never replaced. What can be
 *   melted is forgotten when you leave the world or travel; "undo" is the host's list and only works there.
 */
import { WORLD_BOTTOM, WORLD_TOP } from '../core/constants.js';
import { G, P, S, W, NET } from '../core/state.js';
import { tone } from '../core/audio.js';
import { scene } from '../core/renderer.js';
import { clamp } from '../core/utils.js';
import {
  BLOCKS,
  isChest,
  isGloomroot,
  PACKEDSNOW,
  SNOWBRICK,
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
import { canBuild, canUseCommands } from '../ranks.js';
import { voxelIndex, inWorld, isSolid, cellOf, middleOf, readCell } from '../world/voxels.js';
import { holdsSomebody } from '../world/frost-realm.js';
import { everyone } from '../net/link.js';
import { putBack, setBlocks, rememberForUndo } from '../world/edits.js';
import { cubeGeometry } from '../entities/models.js';
import { burst } from '../entities/particles.js';
import {
  boundsOf,
  cellKey,
  fillBox,
  largest,
  MOST_BLOCKS,
  sizedName,
  sizeFrom,
  stripSize,
} from '../commands/build-size.js';
import { bestTry, closest, hasDrawing, wildNote } from '../commands/best-try.js';
import { describedMaker, aboutPlan, notesFor } from '../commands/describe.js';
import { whereRooms } from '../commands/castle-plan.js';
import { canPlan, planBuild } from '../commands/builder.js';
import { findCreatureKey } from '../commands/parse.js';
import { findDesign, finishDesign, letterDesign, resizeDesign } from '../commands/snow-designs.js';
import { wordsToWrite } from '../commands/sky-writing.js';
import { findPlantDesign, inPlants, plantLetters } from '../commands/plant-designs.js';
import { askForSnow, canAskForSnow } from '../commands/snow-ai.js';
import { isStillThere, ownCells } from '../world/order-place.js';
import { say } from '../ui/log.js';
import { openDescribeBox } from '../ui/describe-box.js';
import { activePower, gainXp, hasPower } from './abilities.js';
import { drawCircle, makeItem } from './alchemy.js';
import { forgetGround, groundName, noteTaken, payWith, realItem } from './alchemy-ground.js';
import { buttonsDown, keysDown } from './input.js';
import { ownPocket } from './pockets.js';
import { forgetSelection, isSelecting, selection } from './selecting.js';
import { raycastBlock } from './tools.js';

const REACH = 70;
const STEP_SECONDS = 0.1;
/** Blocks placed in one step, so that friends' games and the drawing keep up with something colossal. */
const MOST_PER_STEP = 500;
/** Blocks between you and something bigger than normal: half its size, within these, so that you see all of it. */
const CLEAR = [3, 30];
/** Picked blocks that differ less than this in height are both on the ground, so they say nothing about the height. */
const LEAST_HEIGHT = 3;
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
    find: (words, scale) => findDesign(words, scale),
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
    find: (words, scale) => findPlantDesign(words, scale),
    letters: (words) => plantLetters(words),
    dreaming: 'in plants',
    busy: 'Your plants are still growing',
    remove: 'clear my plants',
    gone: 'Your plants have gone back into the ground, and everything is as it was.',
    none: 'You have no plant builds here.',
  },
  // Only by order in a Gloom Domain, see holdDesign().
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
    find: (words, scale) => outOfGround(findDesign(words, scale)),
    letters: (words) => outOfGround(letterDesign(words)),
    dreaming: 'out of the ground',
    busy: 'Your circle is still at work',
    remove: 'clear my alchemy',
    gone: 'What you made has gone back into the ground, and everything is as it was.',
    none: 'You have made nothing here.',
  },
  // "build a castle" after "select". It needs the right to use commands instead of a power.
  plain: {
    flakes: ['#ffe45c', '#ff7eb6', '#6ee7c0'],
    busy: 'Your last build is still going on',
    remove: 'remove my build',
    gone: 'Your build is gone, and everything is back as it was.',
    none: 'You have no builds like that here.',
  },
};

/** The design waiting for a place: { name, cells, matter, mesh, front, clear, words, scale, realm the place it has to stay in (world/order-place.js), if any,
 * fixed: { spot, way } when it fills a selected space, describe(words) -> make to change it after the punch }. */
let plan = null;
/** The build going on: { name, cells left [index, block], perStep, timer, record, owned }. */
let job = null;
/** Finished and running builds: lists of [index, before, after]. */
let builds = [];
/** Goes up with every new wish and world, so that a late answer from Claude is ignored. */
let wish = 0;

/** Drawn after ghostDepth, so that only the nearest side of the picture shows and not everything behind it on top. */
const ghostMaterial = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.72, depthWrite: false });
const ghostDepth = new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false });
const GHOST_COLORS = {
  [PACKEDSNOW]: '#b9c6d6',
  [SNOWBRICK]: '#dbe4ee',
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
    plan.mesh.children[0].dispose();
    plan.mesh.dispose();
    plan = null;
  }
}

/** The picture of a design: only blocks with a free side, because the others can't be seen. */
function ghostOf(cells, plain = '#ffffff') {
  const filled = new Set(cells.filter(([, , , block]) => block).map(([x, y, z]) => cellKey(x, y, z)));
  const sides = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  const shown = cells.filter(
    ([x, y, z, block]) => block && sides.some(([dx, dy, dz]) => !filled.has(cellKey(x + dx, y + dy, z + dz))),
  );
  const mesh = new THREE.InstancedMesh(cubeGeometry, ghostMaterial, shown.length);
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  shown.forEach(([x, y, z, block], i) => {
    mesh.setMatrixAt(i, matrix.makeScale(0.97, 0.97, 0.97).setPosition(x, y + 0.5, z));
    mesh.setColorAt(i, color.set(GHOST_COLORS[block] || plain || BLOCKS[block].c));
  });
  const depth = new THREE.InstancedMesh(cubeGeometry, ghostDepth, shown.length);
  depth.instanceMatrix = mesh.instanceMatrix;
  mesh.add(depth);
  for (const [part, turn] of [
    [depth, 1],
    [mesh, 2],
  ]) {
    part.frustumCulled = false;
    part.renderOrder = turn;
  }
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

/** The ground at a column near height y, unless that is much higher or lower. */
function standOn(x, y, z) {
  for (let step = 0; step < 6 && isSolid(x, y, z); step++, y++);
  for (let step = 0; step < 6 && !isSolid(x, y - 1, z); step++, y--);
  return [x, y, z];
}

/**
 * Where the waiting design would stand, or null. Something big is moved away until you are in front of it. While you look
 * up at the sky it stays where it was, so that you can see its top.
 */
function spotForPlan() {
  if (plan.fixed) {
    return plan.fixed.spot;
  }
  const spot = aimedCell();
  const [forwardX, forwardZ] = facing();
  const way = `${forwardX} ${forwardZ}`;
  if (!spot) {
    if (plan.last?.way === way) {
      return plan.last.spot;
    }
    // "build a house" high up in the sky: level with your feet.
    const away = Math.ceil(plan.clear - plan.front);
    return plan.matter === 'plain'
      ? [Math.floor(P.p.x) + forwardX * away, Math.floor(P.p.y + 0.1), Math.floor(P.p.z) + forwardZ * away]
      : null;
  }
  const ahead = (spot[0] + 0.5 - P.p.x) * forwardX + (spot[2] + 0.5 - P.p.z) * forwardZ;
  const missing = plan.scale > 1 || plan.isRoomy ? Math.ceil(plan.clear - plan.front - ahead) : 0;
  const stands =
    missing > 0 ? standOn(spot[0] + forwardX * missing, spot[1], spot[2] + forwardZ * missing) : spot;
  plan.last = { spot: stands, way };
  return stands;
}

/** An order in your own domain or dimension works whichever of your powers is active. */
function mayMake(matter, place) {
  if (matter === 'plain') {
    return canUseCommands() || !!ownPocket();
  }
  const { power } = MATTERS[matter];
  return place ? hasPower(power) : activePower()?.key === power;
}

const canPlace = (matter, place) =>
  mayMake(matter, place) && G.mode !== 'spectator' && G.role !== 'visitor' && canBuild();

/** make(scale) gives a design. Returns { design, scale } as big as wanted, or as big as there is room under the sky. */
function fitted(make, wanted) {
  const { made, scale } = largest(
    Math.min(wanted, make.most || wanted),
    WORLD_TOP - Math.floor(P.p.y + 0.1),
    make,
  );
  return { design: made?.cells ? made : null, scale };
}

/**
 * make(scale) gives a design. Stretch it to fill the selected space. Two blocks on the ground give its width and depth,
 * and the height follows; so does whatever else is only one block wide. Returns { name, cells, size, fixed }, or null.
 */
function fitSelection(make) {
  const { from, to } = selection();
  const way = facing();
  const [forwardX, forwardZ] = way;
  const across = forwardZ ? 0 : 2;
  const along = 2 - across;
  const picked = from.map((n, i) => to[i] - n + 1);
  const rise = to[1] - from[1];
  const wanted = [picked[across], rise >= LEAST_HEIGHT ? rise : 1, picked[along]];
  // Something with rooms is drawn for the space, because stretched stairs can't be climbed.
  const drawn = make.fits?.([wanted[0], rise >= LEAST_HEIGHT ? rise : 0, wanted[2]]);
  const normal = drawn || make(1);
  const isTight = !!make.fits && !drawn;
  const bounds = normal?.cells && boundsOf(normal.cells);
  if (!bounds) {
    return null;
  }
  const factors = wanted.map((n, i) => n / bounds.size[i]).filter((n, i) => wanted[i] > 1);
  const usual = factors.reduce((all, n) => all * n, 1) ** (1 / (factors.length || 1));
  const room = WORLD_TOP - from[1] - 1;
  const sunk = drawn ? -bounds.from[1] : 0;
  let size = wanted.map((n, i) =>
    n > 1 ? n : Math.max(1, Math.round(bounds.size[i] * (drawn ? 1 : usual))),
  );
  if (drawn && rise >= LEAST_HEIGHT) {
    size[1] += sunk;
  }
  size[1] = Math.max(1, Math.min(size[1], room));
  // Something that can draw itself bigger looks better than stretched blocks.
  const near = drawn ? drawn : usual > 1 ? largest(Math.min(4, usual), Infinity, make).made : normal;
  let cells = fillBox(near.cells, size);
  let isLess = false;
  for (let count; (count = cells.filter(([, , , block]) => block).length) > MOST_BLOCKS;) {
    const shrink = Math.min(0.95, Math.sqrt(MOST_BLOCKS / count));
    size = size.map((n) => Math.max(1, Math.floor(n * shrink)));
    cells = fillBox(near.cells, size);
    isLess = true;
  }
  /** The first cell along one side of the space, seen in that direction, with the build in the middle of it. */
  const corner = (axis, length, direction) => {
    const start = from[axis] + Math.floor((picked[axis] - length) / 2);
    return direction > 0 ? start : start + length - 1;
  };
  const spot = [0, from[1] + 1 - sunk, 0];
  spot[across] = corner(across, size[0], forwardZ || -forwardX);
  spot[along] = corner(along, size[2], forwardX || forwardZ);
  return {
    ...finishDesign({ name: near.name, cells }, 2),
    placed: near.placed,
    size,
    isLess,
    isTight,
    fixed: { spot, way },
  };
}

/**
 * make(scale) gives a design. Show it until the player punches, `wanted` times as big as normal, or as big as the
 * selected space. `realm` keeps it inside your own domain or dimension. With `describe` the punch asks how you want it. Returns false when there is nothing to show.
 */
export function holdDesign(make, { matter, words, wanted = 1, realm, describe }) {
  dropPlan();
  if (!canPlace(matter, realm)) {
    say('You can\u2019t build here.');
    return true;
  }
  const filled = selection() && fitSelection(make);
  const { design, scale } = filled ? { design: filled, scale: 1 } : fitted(make, wanted);
  const bounds = design && boundsOf(design.cells);
  if (!bounds) {
    return false;
  }
  const [wide, , deep] = bounds.size;
  const top = bounds.from[1] + bounds.size[1];
  // Big castles have so many rooms that they grow less than other things. They are called what they look like.
  const name = sizedName(
    design.name,
    make.rooms && wanted >= 2 && scale > 1.6 ? (scale > 2.5 ? 3 : 2) : scale,
  );
  plan = {
    name,
    cells: design.cells,
    matter,
    mesh: ghostOf(design.cells, matter === 'plain' ? null : MATTERS[matter].ghost),
    front: bounds.from[2],
    clear: clamp(Math.max(wide - 1, top) / 2, ...CLEAR),
    words,
    scale: wanted,
    describe,
    isRoomy: !!make.rooms,
    isTight: filled?.isTight,
    placed: design.placed,
    realm,
    fixed: filled?.fixed,
  };
  const { key } = MATTERS[matter];
  const change = realm || !key ? 'To change it, just ask again.' : `Press ${key} to change it.`;
  if (filled) {
    const less = filled.isLess ? ' The space is bigger than anything can be built.' : '';
    say(
      `${name} fills your space, ${wide} blocks wide, ${deep} deep and ${top} high.${less} If you like it, punch to build it. ${change}`,
    );
  } else {
    const limit = scale < wanted ? ' That is as big as it can get here.' : '';
    say(
      `${name} is ready, ${wide} blocks wide and ${top} high.${limit} Look where you want it, then punch to build it. ${change}`,
    );
  }
  return true;
}

/** Words that ask for a build, or just name one: "castle", "a gold pyramid". */
const ASKS = /\b(build|make|create|put|place|add|imagine|give me|i want|dream)\b|^(an? )|^[a-z]+$/;

/** Without a selected space only a real order counts, and only for something to build. */
const BUILDS = /\b(build|make|create|put|place|add|imagine|give me|i want|dream)\b/;
const NO_BUILD =
  /\b(called|named|weapon|suit|armou?r|powers?|night|dark|day|gravity|invisible)\b|\b(ground|floor|grass|everything) (into|to|with)\b|\bmake (me|the|it|them|all)\b(?! an? )/;

/** The only one of the snow designs that needs no power. */
const IGLOO = /\bigloo\b/;

/** Something typed to build. Returns true when it is held ready. */
export function planTyped(text) {
  const asks = selection() ? ASKS : BUILDS;
  if (
    !asks.test(text) ||
    NO_BUILD.test(text) ||
    findCreatureKey(text) ||
    !(canPlan(text) || IGLOO.test(text))
  ) {
    return false;
  }
  return holdDescribed(text, 'plain', (scale) => planBuild(text, scale) || findDesign(text, scale));
}

/** Hold a best try at something that nobody designed. `text` is a whole order: "build a car". */
export function planBestTry(text) {
  const near = hasDrawing(text) ? null : closest(text);
  if (near && planTyped(near.text)) {
    if (!near.isTypo) {
      say(
        `I have no ${near.said} yet, so this is a ${near.instead}. After the punch you can say how you want it.`,
      );
    }
    return;
  }
  if (!holdDescribed(text, 'plain', (scale) => bestTry(text, scale))) {
    say('Say what to build, like: build a castle');
  } else if (bestTry(text)?.isWild && plan) {
    say(wildNote(text));
  }
}

/** Hold words in letters of ordinary blocks, for "build hello words". */
export function planWriting(typed) {
  const words = stripSize(typed) || typed;
  // Without a base, because "castle" written in letters has no rooms.
  const make = (scale) => resizeDesign(letterDesign(words, false), scale);
  holdDescribed('', 'plain', make, { wanted: sizeFrom(typed) || 1 });
}

/** Hold a design that can be described after the punch. `usual(scale)` is what it is without any description. */
function holdDescribed(text, matter, usual, { words, wanted } = {}) {
  const turnInto = matter === 'plants' ? inPlants : matter === 'alchemy' ? outOfGround : undefined;
  const describe = (more) => describedMaker(text, more, matter, usual, turnInto);
  const make = describe('');
  return holdDesign(make, { matter, words, wanted: wanted ?? (make.scale || 1), describe });
}

/** Cells of ordinary blocks that Claude designed, for the selected space. */
export const holdPlain = (name, cells) =>
  holdDescribed('', 'plain', (scale) => resizeDesign({ name, cells }, scale));

/** What waits for a punch: { words, scale } of that matter, or null. */
export const waitingDesign = (matter) => (plan?.matter === matter && plan.words ? plan : null);

/** The player doesn't like it. */
export function dropDesign() {
  dropPlan();
  say('It is gone. Nothing was built.');
}

/** Find a design for the typed words and hold it ready. Tells the player what happens. `size` counts unless the words name one. */
export async function planSnow(text, matter = 'snow', size = 1) {
  const { find, letters, dreaming } = MATTERS[matter];
  const typed = text.replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!typed) {
    return;
  }
  const wanted = sizeFrom(typed) || size;
  const words = stripSize(typed) || typed;
  const mine = ++wish;
  dropPlan();
  const written = wordsToWrite(words);
  if (written) {
    const make = (scale) => resizeDesign(letters(written), scale);
    holdDescribed('', matter, make, { words, wanted });
    return;
  }
  const item = matter === 'alchemy' && wanted === 1 && realItem(words);
  if (item) {
    say(makeItem(item));
    return;
  }
  const own = find(typed, 1);
  let make = own?.exact && own.cells ? (scale) => find(typed, scale) : null;
  if (!make && canAskForSnow()) {
    say(`Dreaming up \u201c${words}\u201d ${dreaming}\u2026`);
    let dreamed = await askForSnow(words, matter);
    dreamed = matter === 'alchemy' ? outOfGround(dreamed) : dreamed;
    if (mine !== wish || !canPlace(matter)) {
      return;
    }
    make = dreamed && ((scale) => resizeDesign(dreamed, scale));
  }
  const isGuess = !make && own?.isWild;
  make ||= own?.cells && ((scale) => find(typed, scale));
  if (!make || !holdDescribed(words, matter, make, { words, wanted })) {
    say('Type what it should become, like: castle');
  } else if (isGuess) {
    say(wildNote(words));
  }
}

/** Blocks that a build leaves alone. In your own dimension Gloomroot is only the ground. */
function isProtected(index) {
  const id = readCell(index);
  const block = BLOCKS[id];
  return (
    W.moss.has(index) || (isGloomroot(id) && !ownPocket()) || isChest(id) || !!block?.door || !!block?.act
  );
}

/** A punch or a right click. Returns true when a design was waiting, so that nothing else is placed. */
export function placeSnow() {
  if (!plan) {
    return false;
  }
  const { realm } = plan;
  if (!canPlace(plan.matter, realm)) {
    dropPlan();
    return false;
  }
  // Holding the button must not go on to break something or to place the block in your hand.
  delete buttonsDown[0];
  delete buttonsDown[2];
  delete keysDown.KeyQ;
  if (job) {
    say(`${MATTERS[job.matter].busy}. Wait until it is finished.`);
    return true;
  }
  const spot = spotForPlan();
  if (!spot) {
    say('Look at the ground or a wall, then punch.');
    return true;
  }
  if (plan.describe) {
    describePlaced(spot);
    return true;
  }
  const problem = startBuild(plan, spot, realm ? insideOf(realm) : () => true);
  if (problem) {
    say(problem);
    return true;
  }
  if (plan.fixed) {
    forgetSelection();
  }
  dropPlan();
  return true;
}

/** The place is chosen. Ask how it should be, and build that. */
function describePlaced(spot) {
  const held = plan;
  const way = held.fixed?.way || facing();
  const isPlain = held.matter === 'plain';
  const sizeOf = (make) => make.wish.scale || held.scale;
  openDescribeBox({
    name: held.name,
    words: held.described,
    hasRooms: held.isRoomy || !!held.describe('2 floors').rooms,
    understand(words) {
      const make = held.describe(words);
      const notes = notesFor(make, sizeOf(make));
      return { about: aboutPlan(make, sizeOf(make)), notes };
    },
    onBuild(words) {
      if (plan === held) {
        held.described = words;
        buildDescribed(held, words, spot, way);
      }
    },
    onDrop() {
      if (plan === held) {
        if (isPlain && held.fixed) {
          forgetSelection();
        }
        dropDesign();
      }
    },
  });
}

function buildDescribed(held, words, spot, way) {
  const { realm } = held;
  if (!canPlace(held.matter, realm) || (realm && !isStillThere(realm))) {
    dropPlan();
    say('You can\u2019t build here.');
    return;
  }
  if (job) {
    say(`${MATTERS[job.matter].busy}. Wait until it is finished, then punch again.`);
    return;
  }
  const make = held.describe(words);
  const scale = make.wish.scale || held.scale;
  const filled = held.fixed && selection() && fitSelection(make);
  const design = filled || fitted(make, scale).design;
  if (!design) {
    say('There is nothing to build.');
    return;
  }
  // Its front stays where the picture had it, so that something bigger doesn't come closer.
  const shift = filled ? 0 : held.front - boundsOf(design.cells).from[2];
  const at = filled ? filled.fixed.spot : [spot[0] + way[0] * shift, spot[1], spot[2] + way[1] * shift];
  const problem = startBuild(
    {
      name: design.name,
      cells: design.cells,
      matter: held.matter,
      fixed: { way: filled ? filled.fixed.way : way },
    },
    at,
    realm ? (make.rooms ? diggingIn(realm) : insideOf(realm)) : () => true,
  );
  if (problem) {
    say(problem);
    return;
  }
  if (filled) {
    forgetSelection();
  }
  dropPlan();
  const tight = filled?.isTight ? 'This space is too small for rooms that you can walk through.' : '';
  const where = design.placed && !tight ? whereRooms(make.wish, design.placed) : '';
  for (const line of [tight, ...notesFor(make, scale), where].filter(Boolean)) {
    say(line);
  }
}

/** Turn the design the way the player faces and begin. `mayFill(cell, index)` can leave cells out.
 * Returns '' or what is wrong. */
function startBuild(design, spot, mayFill) {
  const [forwardX, forwardZ] = design.fixed?.way || facing();
  const isAlchemy = design.matter === 'alchemy';
  let cells = [];
  for (const [x, y, z, block] of design.cells) {
    const cell = [spot[0] + x * forwardZ + z * forwardX, spot[1] + y, spot[2] - x * forwardX + z * forwardZ];
    const index = voxelIndex(...cell);
    const free =
      inWorld(...cell) &&
      cell[1] > WORLD_BOTTOM &&
      (isAlchemy || readCell(index) !== block) &&
      !isProtected(index);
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
  // Ordinary builds are no work for a power.
  const { power } = MATTERS[design.matter];
  const owned = power ? P.powers.find(({ key }) => key === power) : null;
  record.matter = design.matter;
  job = {
    name: design.name,
    matter: record.matter,
    cells,
    perStep: Math.min(MOST_PER_STEP, Math.max(6, Math.ceil(cells.length / (100 - (owned?.level ?? 10) * 6)))),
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

/** Only free cells inside the realm or dimension, so that its castle stays. */
const insideOf = (realm) => (cell, index) =>
  realm.has(new THREE.Vector3(cell[0] + 0.5, cell[1] + 0.5, cell[2] + 0.5)) &&
  !isSolid(...cell) &&
  !W.moss.has(index);

/** The same for something with rooms: a hill may not fill them, so it makes way. The roots and the portal stay. */
function diggingIn(realm) {
  const kept = ownCells(realm);
  return (cell, index) =>
    realm.has(new THREE.Vector3(cell[0] + 0.5, cell[1] + 0.5, cell[2] + 0.5)) &&
    !W.moss.has(index) &&
    !kept.has(index);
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
    if (job.owned) {
      gainXp(job.owned, 4);
    }
    tone(520, 0.6, 'triangle', 1040);
    job = null;
  }
}

/** Every frame: move the picture to where you look, and go on building. */
export function stepSnow(dt) {
  if (plan) {
    const { matter, realm } = plan;
    if (!canPlace(matter, realm) || (realm && !isStillThere(realm)) || isSelecting()) {
      dropPlan();
    } else {
      const spot = spotForPlan();
      const [forwardX, forwardZ] = plan.fixed?.way || facing();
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

/** What was built in a selected space without a power. */
export const isClearBuild = (text) =>
  /^(remove|undo|clear|delete|erase|take away|get rid of) (my|the) (last )?builds?$/.test(text);

/** "melt my snow", "clear my plants" or "clear my alchemy": put back what was there, except where somebody has changed it since. */
export function meltSnow(matter = 'snow') {
  if (job?.matter === matter) {
    job = null;
  }
  if (plan?.matter === matter) {
    dropPlan();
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
