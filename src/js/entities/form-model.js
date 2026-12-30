/*
 * What a player looks like after changing shape with Mimic.
 *
 * What: builds and moves the model of any form: creature, block, weapon, suit or another player.
 * How: buildFormBody(key) returns { key, gfx, g group, draw(state, dt, clock) }. Creatures use the real
 *   creature model and its animation, so a copy looks exactly like the original. A block turns with you
 *   while it moves and settles into the block grid when it keeps still. Weapons float and turn slowly.
 *   showOwnForm() keeps the local player's own body.
 *   state is { p feet, yaw, speed blocks per second, still seconds without moving }.
 * Exports: buildFormBody, showOwnForm, swingLimbs.
 * Careful: the group is in the scene already; removeModel() takes it out and frees its textures. Forms from
 *   friends must go through readForm() first (net/peers.js does).
 */
import { P, S } from '../core/state.js';
import { scene } from '../core/renderer.js';
import { BLOCKS } from '../data/blocks.js';
import { WEAPONS } from '../data/weapons.js';
import { SUITS } from '../data/suits.js';
import { CREATURES } from '../data/creatures.js';
import { readForm } from '../data/forms.js';
import { STILL_SECONDS } from '../player/body.js';
import { removeModel, makeLabel } from './models.js';
import { buildPersonModel } from './person-model.js';
import { buildCreatureModel } from './creature-models.js';
import { drawCreature } from './creature-draw.js';
import { drawGold } from './gold.js';
import { buildBlockMesh, disposeOwnMesh } from './block-model.js';
import { buildWeaponMesh } from './weapon-art.js';

export const swingLimbs = (model, phase, amount) => {
  model.userData.legs.forEach((limb, i) => {
    limb.rotation.x = Math.sin(phase + (i % 2 ? 3.14 : 0) + (i > 1 ? 3.14 : 0)) * amount;
  });
};

function creatureBody(form) {
  const g = buildCreatureModel(form.id);
  const record = {
    id: 1,
    k: form.id,
    t: CREATURES[form.id],
    g,
    p: null,
    v: { x: 0, z: 0 },
    s: 1,
    yaw: 0,
    walk: 0,
    flags: 0,
  };
  return {
    g,
    draw({ p, yaw, speed }, dt, clock) {
      record.p = p;
      record.yaw = yaw;
      record.v.x = speed;
      record.walk += speed * dt * 5;
      drawCreature(record, dt, clock);
    },
  };
}

function thingBody(mesh, place) {
  const g = new THREE.Group();
  mesh.castShadow = true;
  g.add(mesh);
  g.userData.legs = [];
  g.userData.dispose = () => disposeOwnMesh(mesh);
  scene.add(g);
  return { g, draw: (state, dt, clock) => place(g, mesh, state, clock) };
}

function blockBody(form) {
  const mesh = buildBlockMesh(form.id);
  const box = BLOCKS[form.id].box;
  // Where the middle of the block's shape is, seen from the middle of the cell's floor.
  mesh.position.set(
    box ? (box[0] + box[3]) / 2 - 0.5 : 0,
    box ? (box[1] + box[4]) / 2 : 0.5,
    box ? (box[2] + box[5]) / 2 - 0.5 : 0,
  );
  return thingBody(mesh, (g, unused, { p, yaw, speed, still }, clock) => {
    if (still > STILL_SECONDS) {
      g.position.set(Math.floor(p.x) + 0.5, p.y, Math.floor(p.z) + 0.5);
      g.rotation.set(0, 0, 0);
    } else {
      g.position.copy(p);
      g.position.y += Math.abs(Math.sin(clock * 9)) * Math.min(0.12, speed * 0.03);
      g.rotation.set(0, yaw, 0);
    }
  });
}

function weaponBody(form) {
  const mesh = buildWeaponMesh(WEAPONS[form.id], S.gfx);
  return thingBody(mesh, (g, unused, { p, yaw, speed }, clock) => {
    g.position.copy(p);
    g.position.y += 0.62 + Math.sin(clock * 2) * 0.05;
    g.rotation.set(Math.min(0.5, speed * 0.08), speed > 0.2 ? yaw + Math.PI / 2 : clock * 0.9, 0);
  });
}

function personBody(form, withLabel) {
  const suit = SUITS[form.suit];
  const g = buildPersonModel(suit ? suit.col : '#74b8c9', suit);
  if (withLabel && form.kind === 'p') {
    const label = makeLabel(form.n);
    label.position.y = 2.3;
    g.add(label);
  }
  let walked = 0;
  return {
    g,
    draw({ p, yaw, speed }, dt) {
      g.position.copy(p);
      g.rotation.y = yaw;
      walked += speed * dt * 3;
      swingLimbs(g, walked, Math.min(0.8, speed * 0.2));
    },
  };
}

/** withLabel: show a copied player's name above them (for friends). Returns null for an unknown key. */
export function buildFormBody(key, withLabel) {
  const form = readForm(key);
  if (!form) {
    return null;
  }
  const build = { m: creatureBody, b: blockBody, w: weaponBody }[form.kind] || personBody;
  return { key, gfx: S.gfx, ...build(form, withLabel) };
}

let own = null;

/** Draw the local player's shape, also the block they blend in as (player/domain-powers.js), or put it away with visible false. */
export function showOwnForm(visible, dt, clock) {
  const key = P.form?.key || P.blend;
  if (own && (own.key !== key || own.gfx !== S.gfx)) {
    removeModel(own.g);
    own = null;
  }
  if (!key) {
    return;
  }
  own = own || buildFormBody(key);
  own.g.visible = visible;
  if (visible) {
    own.draw({ p: P.p, yaw: P.yaw, speed: Math.hypot(P.v.x, P.v.z), still: P.still }, dt, clock);
    drawGold(own.g, !!P.gold);
  }
}
