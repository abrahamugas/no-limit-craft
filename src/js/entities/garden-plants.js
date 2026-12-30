/*
 * The giant plants that fight in a plant domain.
 *
 * What: next to an enemy a snapping plant as tall as a tree house shoots out of the ground, aims for a moment and
 *   bites. Whoever is still close is grabbed and hurt; whoever has moved away in time is not.
 * How: the host calls stepGardenFight() with all open plant domains. It picks the enemies nearest to the
 *   domain's owner, lets a plant grow beside each (a "sprout" message shows it to friends) and decides about the
 *   bite SNAP_SECONDS later. A friend who is bitten gets a "bitten" message (net/plant-messages.js).
 *   Enemies are hostile or angry creatures, and players the owner has not healed with the medicine twist in the
 *   last ALLY_SECONDS. stepSprouts() moves the models, for everybody.
 * Exports: showSprout, stepSprouts, clearSprouts, stepGardenFight, markAlly, isAlly.
 * Careful: a plant needs ground at most REACH_UP blocks below its victim. Never bites the owner, their guardians, or
 *   players who can't be hurt.
 */
import { clamp } from '../core/utils.js';
import { E, G, NET } from '../core/state.js';
import { tone } from '../core/audio.js';
import { scene } from '../core/renderer.js';
import { netSend, everyone } from '../net/link.js';
import { isSolid } from '../world/voxels.js';
import { isSheltered } from '../world/private-space.js';
import { isSpared } from '../world/immunity.js';
import { beBitten } from '../player/plants.js';
import { sharedSpeedAt } from '../player/slow-time.js';
import { hurtCreature, isAngry } from './creatures.js';
import { addPart, removeModel } from './models.js';
import { burst } from './particles.js';

const RISE_SECONDS = 0.6;
const SNAP_SECONDS = 1.3;
const HOLD_SECONDS = 1.8;
const LIFE_SECONDS = 3.8;
/** Between two plants for the same enemy. */
const REST_SECONDS = 4;
const ROUND_SECONDS = 0.5;
const MOST_AT_ONCE = 10;
const REACH_UP = 9;
const BITE_REACH = 2.2;
const BITE = 8;
const ALLY_SECONDS = 120;
const LEAVES = ['#47762c', '#7fae3c', '#d985a8'];

let sprouts = [];
/** Host: bites that are still to come: { realm, victim, isPlayer, left, spot }. */
let bites = [];
let wait = 0;
/** Seconds of play, for rests and allies. */
let clock = 0;
/** "owner:friend" -> the time until which they are allies. */
const allies = new Map();

export const markAlly = (owner, uid, seconds = ALLY_SECONDS) =>
  allies.set(`${owner}:${uid}`, clock + seconds);
export const isAlly = (owner, uid) => allies.get(`${owner}:${uid}`) > clock;

function buildJaw(color, inside) {
  const jaw = new THREE.Group();
  addPart(jaw, color, 1.5, 0.35, 1.5, 0, 0.18, 0.75);
  addPart(jaw, color, 1.1, 0.25, 1.1, 0, 0.42, 0.7);
  addPart(jaw, inside, 1.25, 0.08, 1.25, 0, -0.02, 0.75);
  for (let i = 0; i < 5; i++) {
    addPart(jaw, '#efe9cf', 0.1, 0.34, 0.1, -0.6 + i * 0.3, -0.14, 1.46);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      addPart(jaw, '#efe9cf', 0.1, 0.28, 0.1, side * 0.7, -0.12, 0.45 + i * 0.35);
    }
  }
  return jaw;
}

/** The plant stands at `spot` and bites towards yaw, at `height` blocks above it. */
export function showSprout(spot, yaw, height) {
  const model = new THREE.Group();
  const head = new THREE.Group();
  const top = Math.max(1.4, height);
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const back = -Math.sin(t * Math.PI) * 0.8;
    addPart(
      model,
      i % 2 ? '#4d7a2c' : '#3f6826',
      0.5 - t * 0.12,
      top / 6.4,
      0.5 - t * 0.12,
      0,
      t * top,
      back,
    );
  }
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Group();
    leaf.rotation.y = (i / 6) * Math.PI * 2;
    addPart(leaf, i % 2 ? '#5f9a3a' : '#4d8230', 0.6, 0.1, 1.5, 0, 0.3, 0.9).rotation.x = -0.35;
    model.add(leaf);
  }
  const upper = buildJaw('#6a9a34', '#b8395c');
  const lower = buildJaw('#5c8a2e', '#a02f50');
  lower.rotation.z = Math.PI;
  head.add(upper, lower);
  head.position.set(0, top, 0);
  model.add(head);
  model.position.copy(spot);
  model.rotation.y = yaw;
  scene.add(model);
  sprouts.push({ model, upper, lower, spot: spot.clone(), age: 0, snapped: false });
  burst(spot, ['#765638', ...LEAVES], 14, 4);
}

export function stepSprouts(dt) {
  clock += dt;
  for (const sprout of [...sprouts]) {
    sprout.age += dt;
    const { age, model, upper, lower } = sprout;
    const up = clamp(age / RISE_SECONDS, 0, 1);
    const down = clamp((LIFE_SECONDS - age) / 0.6, 0, 1);
    model.scale.setScalar(Math.max(0.01, Math.min(up * (2 - up), down)));
    const open = age < SNAP_SECONDS ? 0.75 + Math.sin(age * 9) * 0.08 : 0.06;
    upper.rotation.x = -open;
    lower.rotation.x = open;
    if (age >= SNAP_SECONDS && !sprout.snapped) {
      sprout.snapped = true;
      tone(150, 0.12, 'square', 60);
    }
    if (age > LIFE_SECONDS) {
      removeModel(model);
      sprouts = sprouts.filter((other) => other !== sprout);
    }
  }
}

export function clearSprouts() {
  sprouts.forEach(({ model }) => removeModel(model));
  sprouts = [];
  bites = [];
}

/** Ground right beside the victim, or null when it is too high above any. */
function groundBeside(p, turn) {
  const x = p.x + Math.sin(turn) * 1.5;
  const z = p.z + Math.cos(turn) * 1.5;
  for (let y = Math.floor(p.y + 1.1); y > p.y - REACH_UP; y--) {
    if (isSolid(Math.floor(x), y - 1, Math.floor(z)) && !isSolid(Math.floor(x), y, Math.floor(z))) {
      return new THREE.Vector3(x, y, z);
    }
  }
  return null;
}

function sproutAt(realm, victim, isPlayer) {
  const start = Math.random() * 6.28;
  for (let i = 0; i < 6; i++) {
    const spot = groundBeside(victim.p, start + i);
    if (spot) {
      const yaw = Math.atan2(victim.p.x - spot.x, victim.p.z - spot.z);
      const height = clamp(victim.p.y + 1 - spot.y, 1.4, REACH_UP + 1);
      showSprout(spot, yaw, height);
      netSend({
        k: 'sprout',
        p: spot.toArray().map((value) => +value.toFixed(1)),
        y: +yaw.toFixed(2),
        h: +height.toFixed(1),
      });
      bites.push({ realm, victim, isPlayer, left: SNAP_SECONDS, spot: victim.p.clone() });
      return;
    }
  }
}

function bite({ realm, victim, isPlayer, spot }, ownerName) {
  const here = isPlayer ? everyone().find(({ id }) => id === victim.id) : victim;
  if (!here || here.gone || here.p.distanceTo(spot) > BITE_REACH || isSheltered(here.p)) {
    return;
  }
  if (!isPlayer) {
    burst(here.p, LEAVES, 12, 3);
    here.st.freeze = Math.max(here.st.freeze || 0, HOLD_SECONDS);
    hurtCreature(here, BITE, null, new THREE.Vector3(), 1);
  } else if (!here.target || isAlly(realm.uid, here.uid) || isSpared(realm, here.uid)) {
    // Healed, hidden or in creative mode by now.
  } else if (here.id === NET.me) {
    beBitten(ownerName);
  } else {
    netSend({ k: 'bitten', to: here.id, n: ownerName });
  }
}

/** Host, every frame. `realms` are the open plant domains and nameOf(uid) the nickname of an owner. */
export function stepGardenFight(realms, dt, nameOf) {
  for (const next of [...bites]) {
    next.left -= dt * sharedSpeedAt(next.spot);
    if (next.left <= 0) {
      bites = bites.filter((other) => other !== next);
      if (realms.includes(next.realm)) {
        bite(next, nameOf(next.realm.uid));
      }
    }
  }
  wait -= dt;
  if (wait > 0) {
    return;
  }
  wait = ROUND_SECONDS;
  const players = everyone();
  for (const realm of realms) {
    const owner = players.find(({ uid }) => uid === realm.uid);
    if (!owner || realm.queue.length > 1) {
      // First the garden itself grows. Only its heart may still wait, for somebody who stands in the way.
      continue;
    }
    const inside = ({ p }) => p.distanceTo(realm.p) < realm.r;
    const rested = (id) => !((realm.rests?.[id] || 0) > clock);
    const victims = [
      ...E.mobs
        .filter(
          (creature) =>
            !creature.owner &&
            !creature.gone &&
            (creature.t.hos || isAngry(creature)) &&
            !(creature.k === 'tickler' && G.set.tickSafe),
        )
        .map((who) => ({ who, key: 'c' + who.id })),
      ...players
        .filter(
          (who) =>
            who.uid !== realm.uid && who.target && !isAlly(realm.uid, who.uid) && !isSpared(realm, who.uid),
        )
        .map((who) => ({ who, key: 'p' + who.id, isPlayer: true })),
    ]
      .filter(({ who, key }) => inside(who) && !isSheltered(who.p) && rested(key))
      .sort((a, b) => a.who.p.distanceToSquared(owner.p) - b.who.p.distanceToSquared(owner.p))
      .slice(0, Math.max(0, MOST_AT_ONCE - bites.length));
    realm.rests = realm.rests || {};
    for (const { who, key, isPlayer } of victims) {
      realm.rests[key] = clock + REST_SECONDS;
      sproutAt(realm, who, isPlayer);
    }
  }
}
