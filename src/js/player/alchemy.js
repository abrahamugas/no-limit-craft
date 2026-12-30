/*
 * Using the alchemy power: X, C and H. Z, making things, is in player/snow-building.js and player/alchemy-ground.js.
 *
 * What: X slaps the ground, and a giant fist and spikes of it shoot up under whoever you look at. C draws a circle
 *   that heals everybody in it and puts back what was broken lately. The huge move spreads a golden circle that turns
 *   every creature and player it reaches into a statue. Also what these do to you when somebody else uses them.
 * How: creatures are hurt by the game of whoever has the power, like with every other move. Everything that touches
 *   another player goes through the host, who checks the power (net/alchemy-messages.js):
 *     poundForPlayer()   the fist came up under this player. Their own game takes the damage (bePounded).
 *     mendForPlayer()    a mending circle is there now. Each player's own game heals its player while they stand in it.
 *     gildForPlayer()    starts a wave. stepAlchemy() lets it grow, and whatever it reaches turns to gold. An energy
 *                        eye's slow motion holds the wave back, and its owner hears of it just before it touches them.
 *   The blocks that C puts back come from world/broken.js and are placed like any other building.
 * Exports: alchemyLevel, drawCircle, makeItem, groundFist, mendingCircle, goldenCircle, poundForPlayer, bePounded, mendForPlayer, startMending,
 *   gildForPlayer, beGilded, stepAlchemy, clearAlchemy, MEND_REACH, GILD_REACH.
 * Careful: the fists are pictures (entities/ground-fists.js), so they work in adventure mode and never leave a hole.
 *   Fists and gold go through seeComing() in the game of the one who is hit, so the energy eye notices them.
 */
import { WORLD_BOTTOM } from '../core/constants.js';
import { clamp } from '../core/utils.js';
import { E, G, NET, P, S } from '../core/state.js';
import { tone } from '../core/audio.js';
import { actor, everyone, netSend, nickname, otherPlayers } from '../net/link.js';
import { canBuild } from '../ranks.js';
import { brokenNear } from '../world/broken.js';
import { setBlocks } from '../world/edits.js';
import { holdsSomebody } from '../world/frost-realm.js';
import { cellOf, getBlock, isSolid, middleOf } from '../world/voxels.js';
import { scene } from '../core/renderer.js';
import { SUITS } from '../data/suits.js';
import { WEAPONS } from '../data/weapons.js';
import { disposeOwnMesh } from '../entities/block-model.js';
import { buildWeaponMesh } from '../entities/weapon-art.js';
import { ITEM_PRICE, groundName, noteTaken, takeGround } from './alchemy-ground.js';
import { gainItem } from './inventory.js';
import { clearCircles, showCircle } from '../entities/circles.js';
import { GOLD_COLORS, turnToGold } from '../entities/gold.js';
import { clearFists, showFists } from '../entities/ground-fists.js';
import { burst } from '../entities/particles.js';
import { say } from '../ui/log.js';
import { activePower, gainXp, hasPower } from './abilities.js';
import { heal } from './body.js';
import { ownsPower } from './claims.js';
import { creatureAhead, creaturesNear, keepGoing, spotAhead } from './casting.js';
import { hitFoe } from './duel.js';
import { seeComing } from './eye.js';
import { turnMeToGold } from './golden.js';
import { sharedSpeedAt } from './slow-time.js';
import { hurtPlayer } from './status.js';
import { aimPlayer, raycastBlock } from './tools.js';

const FIST_REACH = 3;
/** Whoever floats higher than this over the ground is out of reach. */
const TALLEST = 12;
const MOST_SPIKES = 14;
export const MEND_REACH = 8;
const MEND_SECONDS = 5;
export const GILD_REACH = 24;
const GILD_SECONDS = 2;
/** The energy eye sees the gold coming when it is this many blocks away, a quarter of a second. */
const GILD_WARNING = 3;
/** How far up and down the golden circle works. */
const GILD_HIGH = 14;

const rounded = (vector) => vector.toArray().map((value) => +value.toFixed(2));

/** The level of your active alchemy power, 0 without it. */
export const alchemyLevel = () => {
  const owned = activePower();
  return owned?.key === 'alchemy' ? owned.level : 0;
};

/** Put what is on its own mesh out of the ground: it rises, turns, and is yours. */
export function makeItem(key) {
  const ahead = spotAhead(5);
  const ground = groundUnder(ahead.setY(P.p.y + 1.5), 8);
  const [x, z] = [Math.floor(ahead.x), Math.floor(ahead.z)];
  const taken = ground && takeGround([x, z, x, z], ground.y, ITEM_PRICE);
  if (!taken) {
    return 'There isn\u2019t enough loose ground in front of you for that.';
  }
  const owned = activePower();
  const p = new THREE.Vector3(x + 0.5, ground.y, z + 0.5);
  noteTaken(taken);
  drawCircle({ p, r: 2.6, seconds: 2.6, grow: 0.3 });
  setBlocks(
    taken.map(([index]) => [index, 0]),
    1,
  );
  taken.forEach(([index]) => burst(middleOf(index), GOLD_COLORS, 3, 2));
  tone(330, 0.8, 'triangle', 880);
  const isWeapon = key.startsWith('w:');
  const name = (isWeapon ? WEAPONS : SUITS)[key.slice(2)].n;
  if (isWeapon) {
    riseUp(buildWeaponMesh(WEAPONS[key.slice(2)], S.gfx), p);
  }
  gainItem(key, 1);
  gainXp(owned, 3);
  return `${name}, made out of ${ITEM_PRICE} blocks of ${groundName(taken)}. It is in your bag.`;
}

/** The thing that is rising now, a mesh. */
let rising = null;
function dropRising() {
  if (rising) {
    scene.remove(rising);
    disposeOwnMesh(rising);
    rising = null;
  }
}

/** Only a picture for the maker: the thing comes out of the circle. */
function riseUp(mesh, p) {
  dropRising();
  rising = mesh;
  mesh.scale.setScalar(1.3);
  mesh.position.copy(p);
  scene.add(mesh);
  let age = 0;
  keepGoing(2, 5, () => {}, {
    frame: (dt) => {
      age += dt;
      mesh.position.set(p.x, p.y - 0.6 + Math.min(1, age / 0.8) * 1.7, p.z);
      mesh.rotation.y = age * 3;
    },
    end: () => rising === mesh && dropRising(),
  });
}

/** A circle here and for friends. */
export function drawCircle(circle) {
  showCircle(circle);
  const { p, r, seconds, grow = 0.4 } = circle;
  netSend({ k: 'circle', p: rounded(p), r: +r.toFixed(1), d: +seconds.toFixed(1), g: grow });
}

// ---- X: fists out of the ground ----

/** The first solid block under a point: { y its top, block }, or null when there is none near. */
function groundUnder({ x, y, z }, down) {
  const [cx, cz] = [Math.floor(x), Math.floor(z)];
  for (let cy = Math.floor(y + 0.1); cy >= Math.max(WORLD_BOTTOM, y - down); cy--) {
    if (isSolid(cx, cy, cz)) {
      return { y: cy + 1, block: getBlock(cx, cy, cz) };
    }
  }
  return null;
}

/** Places for the spikes, from your feet towards the fist, on the ground. */
function spikesTowards(p) {
  const way = p.clone().sub(P.p).setY(0);
  const far = way.length();
  const count = Math.min(MOST_SPIKES, Math.floor((far - 2.5) / 1.5));
  const spots = [];
  for (let i = 0; i < count; i++) {
    const along = 2.5 + ((far - 4) * i) / count;
    const spot = P.p.clone().addScaledVector(way, along / far);
    spot.y = Math.max(P.p.y, p.y) + 1;
    const ground = groundUnder(spot, 14);
    if (ground) {
      spots.push([+(spot.x + Math.sin(i * 2.3) * 0.35).toFixed(2), ground.y, +spot.z.toFixed(2)]);
    }
  }
  return spots;
}

export function groundFist({ owned, reach, hit }) {
  const wall = raycastBlock(reach);
  const aimed = aimPlayer(reach);
  const friend = aimed && (!wall || aimed.t < wall.t + 0.3) ? aimed.m : null;
  const target = friend || creatureAhead(reach);
  const p = (target?.p || spotAhead(reach)).clone();
  const ground = groundUnder(p, TALLEST + 1);
  if (!ground) {
    return target ? 'They are too high above the ground.' : 'There is no ground there.';
  }
  const height = clamp(p.y - ground.y + 2.6, 3.2, TALLEST);
  const foot = new THREE.Vector3(p.x, ground.y, p.z);
  const spikes = spikesTowards(foot);
  const yaw = Math.atan2(P.p.x - p.x, P.p.z - p.z);
  const look = { block: ground.block, p: foot, height, yaw, spikes };
  showFists(look);
  netSend({
    k: 'fists',
    b: look.block,
    p: rounded(foot),
    h: +height.toFixed(1),
    y: +yaw.toFixed(2),
    l: spikes,
  });
  drawCircle({ p: P.p.clone(), r: 1.6, seconds: 0.9, grow: 0.12 });
  tone(70, 0.5, 'square', 45);
  // Everything that the spikes run through as well.
  const row = spikes.flatMap((spot) => creaturesNear(new THREE.Vector3(...spot), 1.3));
  const caught = new Set([...creaturesNear(p, FIST_REACH), ...row]);
  hit([...caught], { from: P.p });
  const players = otherPlayers().filter(
    (other) => other.mode !== 'spectator' && (other === friend || other.p.distanceTo(p) < FIST_REACH),
  );
  if (players.length) {
    const ids = players.map(({ id }) => id);
    if (NET.client) {
      netSend({ k: 'pound', l: ids });
    } else {
      poundForPlayer({ ...actor(), name: nickname() }, ids, owned.level);
    }
    gainXp(owned, 3);
  }
  return undefined;
}

const poundDamage = (level) => 4.5 + level * 0.35;

/** Host: `who` { id, p, name } brings the ground up under these players. */
export function poundForPlayer(who, peerIds, level) {
  for (const player of everyone()) {
    if (player.id === who.id || !peerIds.includes(player.id) || player.p.distanceTo(who.p) > 48) {
      continue;
    }
    if (player.id === NET.me) {
      bePounded(who.name, poundDamage(level));
    } else {
      netSend({ k: 'pounded', to: player.id, n: who.name, d: poundDamage(level) });
    }
  }
}

export function bePounded(name, damage) {
  seeComing(name, () => {
    if (G.mode === 'spectator' || P.gold || P.turned) {
      return;
    }
    if (!P.fly) {
      P.v.y = Math.max(P.v.y, 13);
    }
    hurtPlayer(damage, `${name}\u2019s fists of earth`, 'player');
  });
}

// ---- C: the mending circle ----

/** Circles that heal the local player: { p, left, rate }. */
let mending = [];

/** Each player's own game: a circle of somebody's is on the ground here. */
export function startMending(p, level) {
  mending.push({ p, left: MEND_SECONDS, rate: (10 + level) / MEND_SECONDS });
}

/** Host: `who` { id } draws a mending circle at p. */
export function mendForPlayer(who, p, level) {
  netSend({ k: 'mending', p: rounded(p), l: level, b: who.id });
  if (who.id !== NET.me) {
    startMending(p, level);
  }
}

export function mendingCircle({ owned }) {
  const p = P.p.clone();
  const ground = groundUnder(p, 6);
  p.y = ground ? ground.y : p.y;
  drawCircle({ p, r: MEND_REACH, seconds: MEND_SECONDS + 0.6, grow: 0.5 });
  startMending(p, owned.level);
  if (NET.client) {
    netSend({ k: 'mend', p: rounded(p) });
  } else {
    mendForPlayer(actor(), p, owned.level);
  }
  tone(440, 0.8, 'sine', 880);
  const friends = otherPlayers().filter((friend) => friend.p.distanceTo(p) < MEND_REACH).length;
  gainXp(owned, 3 * Math.min(3, friends));
  const waiting = canBuild() ? brokenNear(p, MEND_REACH + 2).length : 0;
  if (waiting) {
    repair(p, waiting, owned);
  }
  say(
    waiting
      ? `The circle heals you and puts back ${waiting} broken ${waiting > 1 ? 'blocks' : 'block'}.`
      : 'The circle heals everybody who stands in it.',
  );
  return undefined;
}

/** Put back what was broken, from the bottom up, while the circle lasts. */
function repair(p, count, owned) {
  const each = Math.ceil(count / (MEND_SECONDS / 0.25 - 2));
  keepGoing(MEND_SECONDS, 0.25, () => {
    const bodies = everyone();
    const batch = brokenNear(p, MEND_REACH + 2)
      .filter(([index]) => !holdsSomebody(...cellOf(index), bodies))
      .slice(0, each);
    if (!batch.length) {
      return;
    }
    setBlocks(batch, 1);
    batch.filter((cell, i) => i % 6 === 0).forEach(([index]) => burst(middleOf(index), GOLD_COLORS, 3, 1.5));
    tone(500 + Math.random() * 400, 0.06, 'sine', 800);
  });
  gainXp(owned, 3);
}

// ---- H: the golden circle ----

/** Host: circles that are still spreading: { who, p, age, seen }. */
let waves = [];

/** Host: `who` { id, uid, name } turns everything around p to gold. */
export function gildForPlayer(who, p) {
  waves.push({ who, p: p.clone(), age: 0, seen: new Set() });
}

export function goldenCircle({ owned }) {
  const p = P.p.clone();
  p.y = groundUnder(p, 14)?.y ?? p.y;
  drawCircle({ p, r: GILD_REACH, seconds: 7, grow: GILD_SECONDS });
  burst(P.p, GOLD_COLORS, 60, 9);
  if (NET.client) {
    netSend({ k: 'gild', p: rounded(p) });
  } else {
    gildForPlayer({ ...actor(), name: nickname() }, p);
  }
  if (E.duel) {
    // A teacher is no creature. The gold only holds them for a moment.
    hitFoe(24, 'freeze', null, true);
  }
  const reached = creaturesNear(p, GILD_REACH).length;
  gainXp(owned, 3 * Math.min(5, reached));
  return undefined;
}

const inWave = (place, p, r) =>
  Math.hypot(place.x - p.x, place.z - p.z) < r && Math.abs(place.y - p.y) < GILD_HIGH;

const hasEye = (player) =>
  player.id === NET.me ? hasPower('eye') : ownsPower(NET.others.get(player.id), 'eye');

function stepWave(wave, dt) {
  // Whoever is in the circle is near enough to its middle for their slow motion to reach it.
  wave.age += dt * sharedSpeedAt(wave.p);
  const { who, p, seen } = wave;
  const r = GILD_REACH * Math.min(1, wave.age / GILD_SECONDS);
  for (const creature of E.mobs) {
    if (!(who.uid && creature.owner === who.uid) && inWave(creature.p, p, r)) {
      turnToGold(creature);
    }
  }
  for (const player of everyone()) {
    const near = hasEye(player) ? Math.min(GILD_REACH, r + GILD_WARNING) : r;
    if (player.id === who.id || seen.has(player.id) || !inWave(player.p, p, near)) {
      continue;
    }
    seen.add(player.id);
    if (player.id === NET.me) {
      beGilded(who.name, p);
    } else {
      netSend({ k: 'gilded', to: player.id, n: who.name, p: rounded(p) });
    }
  }
}

/** The golden circle reached the local player, or is about to. The energy eye gives them time to get out of it. */
export function beGilded(name, p) {
  if (P.gold || P.turned || G.mode === 'spectator') {
    return;
  }
  seeComing(name, () => turnMeToGold(name), { p, isHit: () => inWave(P.p, p, GILD_REACH) });
}

// ---- every frame ----

export function stepAlchemy(dt) {
  for (const circle of mending) {
    circle.left -= dt;
    if (Math.hypot(P.p.x - circle.p.x, P.p.z - circle.p.z) < MEND_REACH && Math.abs(P.p.y - circle.p.y) < 5) {
      heal(circle.rate * dt);
    }
  }
  mending = mending.filter(({ left }) => left > 0);
  if (!NET.client) {
    waves.forEach((wave) => stepWave(wave, dt));
    waves = waves.filter(({ age }) => age < GILD_SECONDS);
  }
}

export function clearAlchemy() {
  mending = [];
  waves = [];
  dropRising();
  clearCircles();
  clearFists();
}
