/*
 * Who bumps into whom.
 *
 * What: makes a player who changed shape with Mimic solid. Creatures and players walk through each other
 *   as usual, but nobody goes through a shape, and a shape goes through nobody.
 * How: an obstacle is a box { p feet, half, height } as big as what is drawn, which is often bigger than
 *   the box used for walls and doors. refreshShapes() lists the shapes once per frame. moveAndSlide() in
 *   physics.js stops a body at the obstacles it is given: shapesFor() for a creature, obstaclesForMe()
 *   for the local player. pushAway() moves a creature aside when a shape walks into it, so a crowd can
 *   never lock you in. Every browser stops its own player; the host moves the creatures.
 *   `lifts` marks what a rising shape carries up instead of being stopped by, `low` a slab or carpet
 *   that you step onto.
 * Exports: refreshShapes, shapesFor, obstaclesForMe, creatureBox, myBox, pushAway, touchesMe.
 * Careful: a still block is drawn in the middle of its cell, so its box is there too. `real` is where the
 *   player stands. pushAway() looks at both places, or somebody who starts walking against a creature
 *   would stay stuck behind it.
 */
import { G, P, E } from '../core/state.js';
import { BLOCKS } from '../data/blocks.js';
import { readForm } from '../data/forms.js';
import { CREATURES } from '../data/creatures.js';
import { otherPlayers } from '../net/link.js';
import { lyingItems } from './lying-items.js';
import { STILL_SECONDS } from '../player/body.js';

/** Half width and height of each kind of creature model at size 1, without wing tips and tails. */
const MODEL_SIZES = {
  biped: [0.4, 1.65],
  quad: [0.5, 1.25],
  bug: [0.5, 0.65],
  blob: [0.5, 1.05],
  float: [0.35, 1.4],
  bird: [0.35, 1.2],
  fly: [0.6, 1.15],
  tickler: [0.5, 2.1],
  cairn: [0.7, 1.6],
  hand: [0.3, 1.5],
  sprig: [0.4, 1.4],
};
const PERSON = [0.3, 1.7];
const WEAPON = [0.35, 1];
/** Low blocks up to this height are stepped onto, like slabs in the world. */
const STEP_HEIGHT = 0.55;
/** A shape this close to a creature pushes it aside. */
const PUSH_GAP = 0.1;
const PUSH_SPEED = 3.5;
const TOUCH_GAP = 0.3;

let shapes = [];

export function creatureBox(creature) {
  const [half, height] = MODEL_SIZES[creature.t.look];
  const size = creature.t.s * creature.s;
  return { p: creature.p, half: half * size, height: height * size, lifts: !creature.trap };
}

const personBox = (p) => ({ p, half: PERSON[0], height: PERSON[1], lifts: true });

function formBox(form, p, still) {
  if (form.kind === 'm') {
    return creatureBox({ t: CREATURES[form.id], s: 1, p });
  }
  if (form.kind === 'b') {
    const box = BLOCKS[form.id].box;
    const centre = still > STILL_SECONDS ? { x: Math.floor(p.x) + 0.5, y: p.y, z: Math.floor(p.z) + 0.5 } : p;
    const half = box ? Math.max(box[3] - box[0], box[5] - box[2]) / 2 : 0.5;
    const height = box ? box[4] : 1;
    return { p: centre, real: p, half, height, low: height <= STEP_HEIGHT };
  }
  const [half, height] = form.kind === 'w' ? WEAPON : PERSON;
  return { p, half, height };
}

/** The box of the local player, in whatever shape they are. */
export const myBox = () => (P.form ? formBox(P.form, P.p, 0) : personBox(P.p));

/** Work out where every shape is. Call once per frame, before anything moves. */
export function refreshShapes() {
  shapes = [];
  if (!G.on) {
    return;
  }
  if (P.form && !P.wearer && G.mode !== 'spectator') {
    shapes.push({ ...formBox(P.form, P.p, P.still), mine: true });
  }
  for (const other of otherPlayers()) {
    const form = other.look && !other.on && other.mode !== 'spectator' && readForm(other.look);
    if (form) {
      shapes.push(formBox(form, other.p, other.still));
    }
  }
  // Copies are as solid as the player among them.
  for (const item of lyingItems.values()) {
    shapes.push(formBox({ kind: item.key[0] }, item.p, 0));
  }
}

const isNear = (a, b, reach) =>
  Math.abs(a.x - b.x) < reach && Math.abs(a.z - b.z) < reach && Math.abs(a.y - b.y) < reach;

/** The shapes that a creature could bump into now. Empty nearly always. */
export function shapesFor(creature) {
  return shapes.length ? shapes.filter((shape) => isNear(shape.p, creature.p, 9)) : shapes;
}

/** Everything the local player can't go through. */
export function obstaclesForMe() {
  const others = shapes.filter((shape) => !shape.mine);
  if (!P.form) {
    return others;
  }
  for (const other of otherPlayers()) {
    if (!other.look && other.mode !== 'spectator') {
      others.push(personBox(other.p));
    }
  }
  for (const creature of E.mobs) {
    if (isNear(creature.p, P.p, 9)) {
      others.push(creatureBox(creature));
    }
  }
  return others;
}

/** How far apart two boxes are along each axis. Negative numbers mean they overlap there. */
const gaps = (a, b) => ({
  x: Math.abs(a.p.x - b.p.x) - a.half - b.half,
  y: Math.max(a.p.y - b.p.y - b.height, b.p.y - a.p.y - a.height),
  z: Math.abs(a.p.z - b.p.z) - a.half - b.half,
});

/** Give a creature that a shape is pressing against some speed away from it. */
export function pushAway(creature, box, nearShapes) {
  const boxes = nearShapes.flatMap((shape) =>
    shape.real && shape.real !== shape.p ? [shape, { ...shape, p: shape.real }] : [shape],
  );
  for (const shape of boxes) {
    const gap = gaps(box, shape);
    if (shape.low || gap.x > PUSH_GAP || gap.z > PUSH_GAP || gap.y > -0.02) {
      continue;
    }
    const axis = gap.x > gap.z ? 'x' : 'z';
    const away = creature.p[axis] < shape.p[axis] ? -1 : 1;
    creature.v[axis] = away * Math.max(PUSH_SPEED, creature.v[axis] * away);
  }
}

/** Is this creature right against the local player? */
export function touchesMe(creature) {
  const gap = gaps(creatureBox(creature), myBox());
  return gap.x < TOUCH_GAP && gap.y < TOUCH_GAP && gap.z < TOUCH_GAP;
}
