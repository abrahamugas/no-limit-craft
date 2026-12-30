/*
 * Selecting a space with two blocks.
 *
 * What: say "select" and punch two blocks. They are opposite corners of a box, and the next thing you build is as big as
 *   that. "unselect" forgets it.
 * How: startSelecting(onDone) begins. hit() and use() in player/tools.js give every punch and right click to
 *   pickBlock() first, which takes the block in the crosshair, up to REACH away. With no block there, such as in the
 *   sky, the corner is where you are: the cell right under your feet. After the second one onDone gets
 *   { from: [x, y, z], to: [x, y, z] }, the lowest and the highest corner, both picked blocks included. Without onDone
 *   the box is kept for the next build, which player/snow-building.js fits into it.
 *   drawBox(name, box, color) shows an outline until drawBox(name, null). Every name is an outline of its own.
 * Exports: startSelecting, cancelSelecting, isSelecting, pickBlock, selection, keepSelection, forgetSelection, drawBox,
 *   stepSelecting, isSelectCommand, runSelectCommand.
 * Careful: a build stands on top of the lowest corner, like on a block of the ground, so the cell under your feet makes
 *   it start at your feet. This is only in the game of whoever selects, nothing is sent to friends. It must not import
 *   player/snow-building.js, which uses this.
 */
import { WORLD_BOTTOM, WORLD_TOP } from '../core/constants.js';
import { P } from '../core/state.js';
import { tone } from '../core/audio.js';
import { scene } from '../core/renderer.js';
import { clamp } from '../core/utils.js';
import { say } from '../ui/log.js';
import { buttonsDown, keysDown } from './input.js';
import { raycastBlock } from './tools.js';

const REACH = 90;
const PICK_COLOR = '#ffe45c';
const KEPT_COLOR = '#6ee7c0';

/** While somebody selects: { first: [x, y, z] or null, onDone }. */
let picking = null;
/** The box for the next build, or null. */
let kept = null;

const boxOf = (a, b) => ({
  from: a.map((n, i) => Math.min(n, b[i])),
  to: a.map((n, i) => Math.max(n, b[i])),
});

/** The corner you would pick now: the block you look at, or else where you are. */
function aimedCorner() {
  const target = raycastBlock(REACH);
  if (target) {
    return { cell: [target.x, target.y, target.z], isHere: false };
  }
  const under = clamp(Math.floor(P.p.y + 0.1) - 1, WORLD_BOTTOM, WORLD_TOP - 1);
  return { cell: [Math.floor(P.p.x), under, Math.floor(P.p.z)], isHere: true };
}

export function startSelecting(onDone = null) {
  forgetSelection();
  picking = { first: null, onDone };
  say(
    'Punch the first block, then the one in the opposite corner. With no block in view, the corner is where you are. To stop, say \u201cunselect\u201d.',
  );
}

export function cancelSelecting() {
  picking = null;
  drawBox('picking', null);
}

export const isSelecting = () => !!picking;

/** The box that the next build has to fill, or null. */
export const selection = () => kept;

export function keepSelection(box) {
  kept = box;
  drawBox('kept', box, KEPT_COLOR);
}

/** Forget the box and stop selecting. */
export function forgetSelection() {
  cancelSelecting();
  keepSelection(null);
}

/** A punch or a right click. Returns true while somebody selects, so that it does nothing else. */
export function pickBlock() {
  if (!picking) {
    return false;
  }
  // Holding the button must not go on to break something.
  delete buttonsDown[0];
  delete buttonsDown[2];
  delete keysDown.KeyQ;
  const { cell, isHere } = aimedCorner();
  const { first, onDone } = picking;
  if (!first) {
    picking.first = cell;
    tone(520, 0.1, 'sine', 700);
    say(
      isHere
        ? 'No block in view, so this corner is where you are. Now go to the opposite corner, or look at a block there, and punch.'
        : 'Now punch the block in the opposite corner.',
    );
    return true;
  }
  if (first.join() === cell.join()) {
    say(
      isHere
        ? 'That is the same corner. Go somewhere else, or look at another block, and punch.'
        : 'That is the same block. Punch another one.',
    );
    return true;
  }
  const box = boxOf(first, cell);
  cancelSelecting();
  tone(700, 0.15, 'sine', 1040);
  if (onDone) {
    onDone(box);
  } else {
    keepSelection(box);
    say('Selected. Now say what to build, like \u201cbuild a castle\u201d, and it gets that big.');
  }
  return true;
}

/** Every frame: outline the corner you would pick now, or the box up to it. */
export function stepSelecting() {
  if (!picking) {
    return;
  }
  if (P.turned) {
    cancelSelecting();
    return;
  }
  const { cell } = aimedCorner();
  drawBox('picking', boxOf(picking.first || cell, cell), PICK_COLOR);
}

const SELECT = /^select(?: (?:an? |the |my |2 |two )?(?:space|area|place|spot|size|blocks?|corners?))?$/;
const UNSELECT =
  /^(?:unselect|deselect|(?:stop|cancel|clear|forget)(?: (?:the|my))? (?:select|selecting|selection|selected space))$/;

export const isSelectCommand = (text) => SELECT.test(text) || UNSELECT.test(text);

export function runSelectCommand(text) {
  if (SELECT.test(text)) {
    startSelecting();
    return;
  }
  const had = picking || kept;
  forgetSelection();
  say(had ? 'Nothing is selected any more.' : 'Nothing was selected.');
}

// ---- outlines ----

const outlines = new Map();
const barGeometry = new THREE.BoxGeometry(1, 1, 1);

function makeOutline() {
  // It shows through blocks, so that the ground can't hide it.
  const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthTest: false });
  const outline = new THREE.Group();
  for (let i = 0; i < 12; i++) {
    const bar = new THREE.Mesh(barGeometry, material);
    bar.renderOrder = 5;
    outline.add(bar);
  }
  scene.add(outline);
  return outline;
}

/** Outline a box, or hide the outline of that name when `box` is null. */
export function drawBox(name, box, color = KEPT_COLOR) {
  let outline = outlines.get(name);
  if (!box) {
    if (outline) {
      outline.visible = false;
    }
    return;
  }
  if (!outline) {
    outline = makeOutline();
    outlines.set(name, outline);
  }
  outline.visible = true;
  outline.children[0].material.color.set(color);
  const size = box.from.map((n, i) => box.to[i] - n + 1);
  // Thicker around something big, so that it can be seen from its other end.
  const thick = Math.min(0.3, 0.05 + Math.max(...size) * 0.003);
  outline.children.forEach((bar, i) => {
    // Four bars along each of the three axes.
    const along = Math.floor(i / 4);
    const [u, v] = [0, 1, 2].filter((axis) => axis !== along);
    const place = [0, 0, 0];
    const scale = [thick, thick, thick];
    place[along] = box.from[along] + size[along] / 2;
    place[u] = box.from[u] + (i % 2) * size[u];
    place[v] = box.from[v] + ((i >> 1) % 2) * size[v];
    scale[along] = size[along] + thick;
    bar.position.set(...place);
    bar.scale.set(...scale);
  });
}
