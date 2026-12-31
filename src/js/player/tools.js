/*
 * What the player's two buttons do.
 *
 * What: aiming (block and creature ray casts), hitting or breaking (left button, Q) and using, placing or
 *   opening (right button, R).
 * How: raycastBlock() walks the voxel grid cell by cell along the view direction and returns the first
 *   non-liquid block with the face normal that was entered. aimCreature() tests each creature as an
 *   upright capsule. hit() selects a corner (selecting.js) or builds a waiting design (snow-building.js), or fires a ranged weapon, or strikes the creature in reach, or breaks a block
 *   (instantly in creative; survival mining is timed in stepMining()). use() tries, in order:
 *   tell a friendly creature of a private dimension what to do (ui/native-box.js), put down a waiting snow design, toggle a door, pick up a copy or put on a living suit (living-suit.js), talk to a teacher, open a chest, use a special block (register, class board, bell, portal, shrine, realm heart, crafting table), turn lone wood into a crafting table, wear the held suit, hatch the held egg, place the held block.
 *   Spectators can place, open and break too, like ghosts: when the camera is inside blocks the ray
 *   first leaves them.
 *   Mining is different for who is made of their domain (domain-powers.js) and can be inside of blocks: aimToMine() takes
 *   the block they are in first and then goes on the way they look. In the ground hit() only mines.
 *   Hits on friends only count after a golem burst or with Sparkstone (golem-burst.js), and they give a friend the
 *   potion in your hand that is for them (singularity.js).
 *   The Sparkstone pickaxe breaks as many blocks at once as you chose (mining-size.js), and use() opens the box for that.
 *   With a rocket loaded, hit() shoots it instead (rocket-fists.js).
 *   With an energy ball in your hand, hit() only strikes with that and use() throws it (energy-ball.js).
 *   Hitting a friend or creature who is a gold statue (golden.js, entities/gold.js) breaks the gold. A golden player can do nothing.
 *   Hitting your own guardian opens its task box instead of hurting it. Moss only breaks for its maker and for
 *   players with the Gloomroot power, and other Gloomroot only for them.
 * Exports: raycastBlock, aimCreature, aimPlayer, hit, breakBlockAt, showMineFrame, use, stepMining, stepHeldButtons.
 * Careful: opening doors is the one thing visitors may do, so it is handled before the rank check and
 *   writes blocks directly with its own "door" network message. Doors are two blocks tall and come in
 *   four ids (two facings, open and closed). Block placement refuses cells the player is standing in.
 */
import { G, P, S, W, NET } from '../core/state.js';
import { tone } from '../core/audio.js';
import { camera } from '../core/renderer.js';
import {
  BLOCKS,
  isChest,
  SPARKSTONE,
  DOOR,
  DOOR_O,
  DOOR2,
  DOOR2_O,
  STONE,
  BRICK,
  GOLD,
  CRYSTAL,
  NIGHT,
  isGloomroot,
} from '../data/blocks.js';
import { WEAPONS, RAW_SPARKSTONE } from '../data/weapons.js';
import { SUITS } from '../data/suits.js';
import { playerId } from '../core/identity.js';
import { netSend } from '../net/link.js';
import { canBuild } from '../ranks.js';
import { voxelIndex, inWorld, getBlock, isSolid, middleOf, writeBlock, readCell } from '../world/voxels.js';
import { putBack, setBlocks } from '../world/edits.js';
import { burst } from '../entities/particles.js';
import { collides } from '../entities/physics.js';
import { spawnCreature, hitCreature, targets } from '../entities/creatures.js';
import { shoot } from '../entities/projectiles.js';
import { say } from '../ui/log.js';
import { drawHud } from '../ui/hud.js';
import { openChest } from '../ui/chest.js';
import { gainItem, spendItem, wearSuit, isInfinite } from './inventory.js';
import { afterHit, prizeDirection, swingPrize } from './boss-prizes.js';
import { useShrine } from './power-sources.js';
import { openRegister } from '../ui/power-register.js';
import { openChallenges } from '../ui/challenge-screen.js';
import { openCraftingTable } from '../ui/crafting-screen.js';
import { openPortal } from '../ui/portal-screen.js';
import { openClassBoard, openTeacher } from '../ui/teacher-screen.js';
import { isSnapling } from '../entities/snaplings.js';
import { aimTeacher } from '../entities/teachers.js';
import { openTaskBox } from '../ui/task-box.js';
import { SPARK_PICK, hidesSparkstone, showSparkstone, takeSparkstone } from '../world/sparkstone.js';
import { drawMineFrame, mineCells } from './mining-size.js';
import { openMineBox } from '../ui/mine-box.js';
import { openNativeBox } from '../ui/native-box.js';
import { isHelper } from '../entities/natives.js';
import { pokeFriend, sipLife } from './native-gear.js';
import { makeTable } from './crafting.js';
import { bodyHalf, bodyHeight, eyeHeight } from './body.js';
import { pickBlock } from './selecting.js';
import { placeSnow } from './snow-building.js';
import { usePortal } from './pockets.js';
import { mayReach } from '../world/private-space.js';
import { mayBreakChest } from '../world/chests.js';
import { useRealmHeart } from './snowcrown.js';
import { breakOwnMoss, mayBreakGloomroot, refuseGloomroot } from './gloomroot.js';
import { rideHit, rideUse } from './storm.js';
import { aimItem } from '../entities/lying-items.js';
import { askToPickUp } from '../net/mimic-messages.js';
import { bash, relay, useFriend } from './living-suit.js';
import { blockBelow, isDiving, punchIce } from './domain-powers.js';
import { chipFriend, isGolden } from './golden.js';
import { GOLD_FLAG } from '../entities/gold.js';
import { strikePlayer } from './golem-burst.js';
import { splash } from './singularity.js';
import { ballInHand, strikeWithBall, throwBall } from './energy-ball.js';
import { rocketSlot, shootRocket } from './rocket-fists.js';
import { keysDown, buttonsDown } from './input.js';

const DOOR_TOGGLE = { [DOOR]: DOOR_O, [DOOR_O]: DOOR, [DOOR2]: DOOR2_O, [DOOR2_O]: DOOR2 };
const HARD_BLOCKS = [STONE, BRICK, GOLD, CRYSTAL, NIGHT];
const AXES = ['x', 'y', 'z'];
/** What using a special block does, by its `act`. */
const BLOCK_ACTIONS = {
  register: openRegister,
  challenge: openChallenges,
  portal: openPortal,
  shrine: useShrine,
  realmheart: useRealmHeart,
  sparkstone: ({ x, y, z }) => canBuild() && takeSparkstone(voxelIndex(x, y, z)),
  classes: openClassBoard,
  craft: openCraftingTable,
  chest: openChest,
};

/**
 * The first non-liquid block within `maxDistance` of the camera: { x, y, z, b block, n normal, t distance }.
 * With `hitLiquids` water and lava count too, unless the camera is under water.
 */
export function raycastBlock(maxDistance, hitLiquids) {
  return castRay(camera.getWorldPosition(new THREE.Vector3()), maxDistance, hitLiquids, !!P.passes);
}

/**
 * The block to break, up to `near` away, or up to `far` from the camera behind you.
 * Made of your domain it is looked for from your eyes, because there can be blocks between those and the camera, and in
 * the ground from the middle of the block you are in. As long as you are in blocks, that is the one you are in or else
 * the next one the way you look, not one far away. `inside` says it is the one you are in, `at` where the ray met it.
 */
function aimToMine(near, far) {
  if (!P.passes) {
    return raycastBlock(S.third ? far : near);
  }
  const origin = isDiving() ? blockBelow() : P.p.clone().setY(P.p.y + eyeHeight());
  const isInBlocks = isDiving() || collides(P.p, bodyHalf(), bodyHeight());
  const target = castRay(origin, isInBlocks ? IN_BLOCKS_REACH : near, false, false);
  if (!target) {
    return null;
  }
  const direction = camera.getWorldDirection(new THREE.Vector3());
  const inside = target.t === 0;
  if (inside) {
    // No side was entered, so take the one that you would see from outside, looking this way.
    const way = direction.toArray();
    const sizes = way.map(Math.abs);
    const axis = sizes.indexOf(Math.max(...sizes));
    target.n = [0, 0, 0];
    target.n[axis] = -Math.sign(way[axis]);
  }
  return { ...target, inside, at: origin.addScaledVector(direction, target.t).toArray() };
}

/** With `leavesWalls` a ray that starts inside of blocks first leaves them. */
function castRay(origin, maxDistance, hitLiquids, leavesWalls) {
  const direction = camera.getWorldDirection(new THREE.Vector3());
  const cell = [Math.floor(origin.x), Math.floor(origin.y), Math.floor(origin.z)];
  const stepSign = AXES.map((axis) => Math.sign(direction[axis]) || 1);
  const distancePerCell = AXES.map((axis) => Math.abs(1 / (direction[axis] || 1e-9)));
  const nextCrossing = AXES.map((axis, i) => {
    const toBoundary = stepSign[i] > 0 ? cell[i] + 1 - origin[axis] : origin[axis] - cell[i];
    return toBoundary * distancePerCell[i];
  });
  let normal = [0, 0, 0];
  let distance = 0;
  const seesLiquids = hitLiquids && !BLOCKS[getBlock(...cell)]?.liquid;
  let insideWall = (G.mode === 'spectator' || leavesWalls) && isSolid(...cell);
  while (distance < maxDistance) {
    const block = getBlock(cell[0], cell[1], cell[2]);
    insideWall = insideWall && isSolid(...cell);
    if (block && !insideWall && (seesLiquids || !BLOCKS[block]?.liquid)) {
      return { x: cell[0], y: cell[1], z: cell[2], b: block, n: normal, t: distance };
    }
    let axis;
    if (nextCrossing[0] < nextCrossing[1]) {
      axis = nextCrossing[0] < nextCrossing[2] ? 0 : 2;
    } else {
      axis = nextCrossing[1] < nextCrossing[2] ? 1 : 2;
    }
    distance = nextCrossing[axis];
    nextCrossing[axis] += distancePerCell[axis];
    normal = [0, 0, 0];
    normal[axis] = -stepSign[axis];
    cell[axis] += stepSign[axis];
  }
  return null;
}

/**
 * The nearest creature under the crosshair within `maxDistance`: { m creature, t distance } or null.
 * `loose` makes aiming easier far away: you may miss by this much more for each block of distance.
 */
export function aimCreature(maxDistance, loose = 0) {
  const origin = camera.getWorldPosition(new THREE.Vector3());
  const direction = camera.getWorldDirection(new THREE.Vector3());
  let best = null;
  let bestDistance = maxDistance;
  for (const creature of targets()) {
    const size = creature.t.s * creature.s;
    const halfHeight = 0.75 * size;
    const centre = creature.p.clone();
    centre.y += halfHeight;
    const along = centre.sub(origin).dot(direction);
    if (along < 0 || along > bestDistance) {
      continue;
    }
    const miss = origin.clone().addScaledVector(direction, along).sub(creature.p);
    miss.y -= halfHeight;
    const spare = along * loose;
    if (
      Math.hypot(miss.x, miss.z) < 0.5 * size + 0.25 + spare &&
      Math.abs(miss.y) < halfHeight + 0.35 + spare
    ) {
      best = creature;
      bestDistance = along;
    }
  }
  return best && { m: best, t: bestDistance };
}

/**
 * The nearest visible friend under the crosshair within `maxDistance`, as aimCreature(): { m friend, t distance } or null.
 * `lead` allows for people who move: you may miss by this much more for each block that they are ahead of where they
 * are drawn. `accept(friend, distance)` can turn somebody down.
 */
export function aimPlayer(maxDistance, loose = 0, lead = 0, accept = () => true) {
  const origin = camera.getWorldPosition(new THREE.Vector3());
  const direction = camera.getWorldDirection(new THREE.Vector3());
  let best = null;
  for (const friend of NET.others.values()) {
    const centre = friend.p.clone();
    centre.y += 0.85;
    const along = centre.clone().sub(origin).dot(direction);
    if (!friend.g.visible || along < 0 || along > (best?.t ?? maxDistance)) {
      continue;
    }
    const miss = origin.clone().addScaledVector(direction, along).sub(centre);
    const spare = along * loose + Math.min(1.2, friend.p.distanceTo(friend.to) * lead);
    const isHit = Math.hypot(miss.x, miss.z) < 0.6 + spare && Math.abs(miss.y) < 1.1 + spare;
    if (isHit && accept(friend, along)) {
      best = { m: friend, t: along };
    }
  }
  return best;
}

/** The Sparkstone pickaxe breaks any block in one hit, also in survival. Seconds until the next one: */
const PICK_PAUSE = 0.2;
const PICK_REACH = WEAPONS.sparkpick.r + 1.5;
const HAND_REACH = 5;
/** Far enough for the block next to the one you are in, and from the eyes to below the feet. */
const IN_BLOCKS_REACH = 2.5;
const minesAtOnce = () => P.bar[P.sel] === SPARK_PICK && !P.form?.weapon;

/** Left button: shoot, strike a creature, or (in creative) break a block. */
export function hit() {
  if (relay('hit') || P.turned || isGolden() || P.fx.dread > 0 || rideHit()) {
    return;
  }
  if (isDiving()) {
    mineFromGround();
    return;
  }
  if (pickBlock() || placeSnow()) {
    S.swing = 1;
    P.cool = 0.25;
    return;
  }
  if (P.cool > 0) {
    return;
  }
  const itemKey = P.bar[P.sel] || '';
  // A shape from Mimic fights in its own way, whatever is in the hotbar.
  const inHand = itemKey[0] === 'w' ? WEAPONS[itemKey.slice(2)] : null;
  const weapon = P.form?.weapon || (itemKey === 'b:' + SPARKSTONE ? RAW_SPARKSTONE : inHand);
  P.cool = weapon ? weapon.cd : 0.25;
  S.swing = 1;
  if (G.role === 'visitor') {
    return;
  }
  if (rocketSlot() >= 0) {
    shootRocket();
    return;
  }
  if (ballInHand()) {
    strikeWithBall();
    return;
  }
  const close = aimCreature(3.5 + (S.third ? 4 : 0));
  // Your own guardian as a statue is hit like any other, to break it free.
  if (close && close.m.owner === playerId() && !(close.m.flags & GOLD_FLAG)) {
    if (isSnapling(close.m)) {
      say('Your Snapling looks for monsters by itself.');
    } else {
      openTaskBox(close.m);
    }
    return;
  }
  const direction = camera.getWorldDirection(new THREE.Vector3());
  if (weapon?.shot && !(P.form?.digs && canBuild() && raycastBlock(S.third ? 8 : 4.5))) {
    const origin = camera.getWorldPosition(new THREE.Vector3()).addScaledVector(direction, S.third ? 4 : 0.7);
    const sentOrigin = origin.toArray().map((value) => +value.toFixed(1));
    shoot(origin, direction, weapon.r, {
      dmg: weapon.dmg,
      fx: weapon.fx,
      col: weapon.col,
      byPower: P.form ? 'form' : false,
    });
    netSend({
      k: 'shot',
      p: sentOrigin,
      v: direction.toArray().map((value) => +value.toFixed(2)),
      s: weapon.r,
      c: weapon.col,
      x: weapon.fx === 'boom' ? 1 : 0,
    });
    tone(420, 0.1, 'triangle', 200);
    return;
  }
  if (swingPrize(weapon, direction)) {
    return;
  }
  const near = weapon && !weapon.shot ? weapon.r : 3.5;
  const reach = near + (S.third ? 4 : 0);
  const aimed = aimCreature(reach);
  const target = raycastBlock(reach + 1.5);
  const friend = aimPlayer(Math.min(reach, aimed?.t ?? reach, target ? target.t + 0.3 : reach));
  if (friend) {
    punchIce(friend.m);
    pokeFriend(friend.m, weapon?.fx);
    sipLife(weapon);
    bash(friend.m);
    const splashed = splash(friend.m);
    if (chipFriend(friend.m) || strikePlayer(friend.m, weapon ? weapon.dmg : 2, weapon?.fx) || splashed) {
      return;
    }
  }
  if (aimed && (!target || aimed.t < target.t + 0.3)) {
    hitCreature(
      aimed.m,
      weapon ? weapon.dmg : 2,
      weapon?.fx,
      prizeDirection(weapon, direction.clone().setY(0).normalize()),
      P.form ? 'form' : false,
    );
    sipLife(weapon);
    afterHit(weapon, aimed.m, direction);
    return;
  }
  const mined = P.passes ? aimToMine(near + 1.5) : target;
  // A punch from inside of a wall must not open the wall.
  if (!(friend && mined?.inside)) {
    mineAtOnce(mined);
  }
}

/** What one hit breaks: anything in creative, and with the Sparkstone pickaxe. Survival mining is in stepMining(). */
function mineAtOnce(target) {
  if (!target || !canBuild()) {
    return;
  }
  if (minesAtOnce()) {
    breakWithPick(target);
    if (!isInfinite()) {
      P.cool = PICK_PAUSE;
    }
  } else if (isInfinite()) {
    breakBlockAt(target);
  }
}

/** In the ground of your domain you can't fight, only mine. */
function mineFromGround() {
  if (P.cool > 0 || G.role === 'visitor' || handsFull()) {
    return;
  }
  P.cool = 0.25;
  S.swing = 1;
  mineAtOnce(aimToMine(minesAtOnce() ? PICK_REACH : HAND_REACH));
}

/** Rockets or an energy ball are in front of whatever the slot holds, and neither breaks a block by hand. */
const handsFull = () => rocketSlot() >= 0 || ballInHand();

/** Every frame: what the Sparkstone pickaxe would break, as far as hit() reaches with it. */
export function showMineFrame() {
  const ready = G.on && minesAtOnce() && canBuild() && !handsFull() && !P.turned && !isGolden();
  drawMineFrame(ready ? aimToMine(PICK_REACH, PICK_REACH + 4) : null);
}

/** The block a ray cast found and the ones around it that go along. The pickaxe stays in its slot. */
function breakWithPick(target) {
  const slot = P.sel;
  // Before the first one breaks, because that decides what else may.
  const others = mineCells(target).filter((index) => mayReach(playerId(), middleOf(index)));
  breakBlockAt(target);
  const edits = [];
  const loot = new Map();
  for (const index of others) {
    if (hidesSparkstone(index)) {
      showSparkstone(index);
      continue;
    }
    const block = readCell(index);
    edits.push([index, 0]);
    loot.set(block, (loot.get(block) || 0) + 1);
  }
  // mineCells() already left out the Gloomroot that this player may not break.
  putBack(edits, false, true);
  if (G.mode === 'survival') {
    for (const [block, amount] of loot) {
      gainItem('b:' + block, amount);
    }
    P.bar[slot] = SPARK_PICK;
    P.sel = slot;
    drawHud();
  }
}

/** Blocks in somebody else's private space can't be touched from outside. Says so, and returns true. */
function refusesHere({ x, y, z, n = [0, 0, 0] }) {
  const isOpen = (...cell) => mayReach(playerId(), new THREE.Vector3(...cell).addScalar(0.5));
  if (isOpen(x, y, z) && isOpen(x + n[0], y + n[1], z + n[2])) {
    return false;
  }
  if (!(P.fx.spaceNote > 0)) {
    P.fx.spaceNote = 5;
    say('That is in somebody\u2019s private space.');
  }
  return true;
}

/** Remove the block a ray cast found (both halves of a door), with effects and survival loot. */
export function breakBlockAt(target) {
  if (refusesHere(target)) {
    return;
  }
  const index = voxelIndex(target.x, target.y, target.z);
  const block = readCell(index);
  const moss = W.moss.get(index);
  if (moss && !breakOwnMoss(target)) {
    return;
  }
  if (!moss && isGloomroot(block) && !mayBreakGloomroot()) {
    refuseGloomroot();
    return;
  }
  if (!mayBreakChest(index, playerId())) {
    const { n } = W.locks.get(index);
    say(`This is ${n}\u2019s private chest. Only ${n} can break it.`);
    return;
  }
  if (block === SPARKSTONE) {
    takeSparkstone(index);
    return;
  }
  if (!moss && hidesSparkstone(index)) {
    showSparkstone(index);
    return;
  }
  const edits = [[index, 0]];
  if (BLOCKS[block]?.door) {
    for (const dy of [-1, 1]) {
      if (BLOCKS[getBlock(target.x, target.y + dy, target.z)]?.door) {
        edits.push([voxelIndex(target.x, target.y + dy, target.z), 0]);
      }
    }
  }
  if (!moss) {
    putBack(edits, false, true);
  }
  burst(
    new THREE.Vector3(target.x + 0.5, target.y + 0.3, target.z + 0.5),
    [BLOCKS[block].c, BLOCKS[block].top || BLOCKS[block].c],
    8,
    2.5,
  );
  tone(150, 0.08, 'triangle', 80);
  if (G.mode === 'survival' && !moss?.t) {
    const heldSlot = P.sel;
    // Any of the four door ids drops the plain door item.
    gainItem('b:' + (BLOCKS[block].door ? DOOR : block), 1);
    P.sel = heldSlot;
    drawHud();
  }
}

function toggleDoor(target) {
  const edits = [];
  for (const dy of [-1, 0, 1]) {
    const block = getBlock(target.x, target.y + dy, target.z);
    if (block === target.b) {
      edits.push([voxelIndex(target.x, target.y + dy, target.z), DOOR_TOGGLE[block]]);
    }
  }
  for (const [index, block] of edits) {
    writeBlock(index, block);
  }
  netSend({ k: 'door', e: edits });
  tone(300, 0.1, 'triangle', 220);
}

function toggleSuit(suitKey) {
  if (P.armor === suitKey) {
    wearSuit(null);
    say('Suit off.');
    return;
  }
  wearSuit(suitKey);
  const suit = SUITS[suitKey];
  const note = suit.note ? ' It has: ' + suit.note + '.' : '';
  const powerHint = suit.pw ? ' Press G to use the power.' : '';
  say(`You put on the ${suit.n}.${note}${powerHint}`);
}

function playerOverlapsCell(x, y, z) {
  return (
    x + 1 > P.p.x - bodyHalf() &&
    x < P.p.x + bodyHalf() &&
    z + 1 > P.p.z - bodyHalf() &&
    z < P.p.z + bodyHalf() &&
    y + 1 > P.p.y &&
    y < P.p.y + bodyHeight() + 0.05
  );
}

function placeBlock(itemKey, x, y, z) {
  let block = +itemKey.slice(2);
  if (!BLOCKS[block]) {
    return;
  }
  const current = getBlock(x, y, z);
  if (current && !BLOCKS[current].liquid) {
    return;
  }
  if (G.mode !== 'spectator' && !BLOCKS[block].soft && playerOverlapsCell(x, y, z)) {
    return;
  }
  if (!spendItem(itemKey)) {
    return;
  }
  const edits = [[voxelIndex(x, y, z), block]];
  if (block === DOOR) {
    // Doors face the way the player is looking and fill the cell above when it is free.
    block = Math.abs(Math.sin(P.yaw)) > 0.7 ? DOOR2 : DOOR;
    edits[0][1] = block;
    if (getBlock(x, y + 1, z) === 0) {
      edits.push([voxelIndex(x, y + 1, z), block]);
    }
  }
  setBlocks(edits);
  tone(220, 0.06, 'triangle', 260);
}

/** Mimic: pick up what lies there, put on a living suit, or get onto somebody as one. Returns true if that happened. */
function usePlayerOrItem(target) {
  const reach = Math.min(S.third ? 10 : 6, target ? target.t + 0.3 : Infinity);
  const item = aimItem(reach);
  const friend = aimPlayer(item?.t ?? reach);
  if (friend) {
    return useFriend(friend.m);
  }
  if (item) {
    askToPickUp(item.m);
  }
  return !!item;
}

/**
 * A friendly creature of a private dimension under the crosshair: whatever is in your hand, nothing is placed and you can
 * tell it what to do. Returns true when there was one.
 */
function useHelper(target, held) {
  if (G.role === 'visitor' || G.mode === 'spectator') {
    return false;
  }
  const aimed = aimCreature(S.third ? 10 : 6);
  if (!aimed || !isHelper(aimed.m) || (target && aimed.t > target.t + 0.3)) {
    return false;
  }
  if (!held) {
    delete buttonsDown[2];
    openNativeBox(aimed.m);
  }
  return true;
}

/** Right button: open, wear, hatch or place. `held` is true when a button that stays down repeats it. */
export function use(held = false) {
  if (relay('use') || P.turned || isGolden() || isDiving() || P.fx.dread > 0 || rideUse()) {
    return;
  }
  S.swing = 1;
  if (pickBlock() || placeSnow()) {
    return;
  }
  if (ballInHand()) {
    if (!held) {
      throwBall();
      // Holding the button on would use what the slot holds.
      delete buttonsDown[2];
    }
    return;
  }
  if (!held && usePortal()) {
    delete buttonsDown[2];
    return;
  }
  const target = raycastBlock(S.third ? 10 : 6);
  if (useHelper(target, held)) {
    return;
  }
  if (target && refusesHere(target)) {
    return;
  }
  const itemKey = P.bar[P.sel] || '';
  const id = itemKey.slice(2);
  if (target && BLOCKS[target.b]?.door) {
    toggleDoor(target);
    return;
  }
  if (G.role === 'visitor') {
    say('Visitors can only open doors.');
    return;
  }
  if (!held && usePlayerOrItem(target)) {
    // Holding the button on would put on what was just picked up.
    delete buttonsDown[2];
    return;
  }
  const teacher = aimTeacher(S.third ? 9 : 5.5);
  if (teacher && (!target || teacher.t < target.t + 0.3)) {
    openTeacher(teacher.m);
    return;
  }
  if (target && isChest(target.b)) {
    openChest(target);
    return;
  }
  const action = target && BLOCK_ACTIONS[BLOCKS[target.b]?.act];
  if (action) {
    // The click that made a crafting table must not open it as well.
    if (!held || action !== openCraftingTable) {
      action(target);
    }
    return;
  }
  if (target && !held && !keysDown.ShiftLeft && canBuild() && makeTable(target, itemKey)) {
    return;
  }
  if (itemKey[0] === 'a') {
    toggleSuit(id);
    return;
  }
  if (!canBuild()) {
    if (target && (itemKey[0] === 'b' || itemKey[0] === 'm')) {
      say('Adventure mode only lets you open doors and chests.');
    }
    return;
  }
  if (minesAtOnce()) {
    if (!held) {
      openMineBox();
    }
    return;
  }
  if (!target) {
    return;
  }
  const x = target.x + target.n[0];
  const y = target.y + target.n[1];
  const z = target.z + target.n[2];
  if (!inWorld(x, y, z)) {
    return;
  }
  if (itemKey[0] === 'm') {
    if (NET.client) {
      netSend({ k: 'egg', m: id, p: [x + 0.5, y, z + 0.5] });
    } else {
      spawnCreature(id, x + 0.5, y + 0.05, z + 0.5);
    }
    spendItem(itemKey);
    return;
  }
  if (itemKey[0] === 'b') {
    placeBlock(itemKey, x, y, z);
  }
}

/** Survival mining progress: { i voxel index, t seconds held }. */
let mining = null;
/** Seconds between two blocks that a pickaxe breaks at once (`melts` in data/weapons.js). */
const MELT_PAUSE = 0.15;
let meltPause = 0;

/** Survival: holding the hit button on a block breaks it after a while (faster with an axe or hammer). */
export function stepMining(dt, typing) {
  meltPause -= dt;
  const holding = buttonsDown[0] || keysDown.KeyQ;
  if (
    typing ||
    isGolden() ||
    handsFull() ||
    !canBuild() ||
    G.mode !== 'survival' ||
    !holding ||
    minesAtOnce()
  ) {
    mining = null;
    return;
  }
  const target = aimToMine(HAND_REACH, HAND_REACH + 4);
  // From inside of a wall you can hit creatures without opening the wall.
  if (!target || (target.inside && !isDiving() && aimCreature(S.third ? 7.5 : 3.5))) {
    mining = null;
    return;
  }
  const index = voxelIndex(target.x, target.y, target.z);
  if (mining?.i !== index) {
    mining = { i: index, t: 0 };
  }
  mining.t += dt;
  S.swing = Math.max(S.swing, 0.5);
  const hardness = HARD_BLOCKS.includes(target.b) ? 1 : 0.35;
  const held = P.bar[P.sel];
  const goodTool = held && held[0] === 'w' && /axe|hammer|hatchet|multitool/.test(held);
  const { digs, melts } = (held?.[0] === 'w' && WEAPONS[held.slice(2)]) || {};
  if (melts?.test(BLOCKS[target.b].n)) {
    if (meltPause <= 0) {
      meltPause = MELT_PAUSE;
      breakBlockAt(target);
    }
    mining = null;
    return;
  }
  if (mining.t > hardness * (digs ? 1 / digs : goodTool ? 0.35 : 1)) {
    breakBlockAt(target);
    mining = null;
  }
}

/** Holding a button repeats its action: hits as fast as the cooldown allows, uses every 0.22 s. */
export function stepHeldButtons(dt, typing) {
  const holdingWeapon = !!P.form?.weapon || handsFull() || (P.bar[P.sel] || '')[0] === 'w';
  if (!typing && buttonsDown[0] && P.cool <= 0 && (isInfinite() || holdingWeapon)) {
    hit();
  }
  if (!typing && buttonsDown[2]) {
    buttonsDown.t -= dt;
    if (buttonsDown.t < 0) {
      buttonsDown.t = 0.22;
      use(true);
    }
  }
}
